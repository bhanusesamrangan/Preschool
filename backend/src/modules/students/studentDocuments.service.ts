import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext, isAdminEquivalentRole} from '../../shared/types.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {storageService} from '../storage/storage.service.js';
import {
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';

export interface StudentDocumentRequirementRow {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isMandatory: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface StudentDocumentRecordRow {
  id: string;
  ownerId: string;
  studentId: string;
  requirementId: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedByRole: string;
  remarks: string;
  uploadedAt: string;
}

const DEFAULT_DOCUMENT_REQUIREMENTS: Array<{
  id: string;
  name: string;
  description: string;
  isMandatory: boolean;
  sortOrder: number;
}> = [
  {
    id: 'docreq-birth-cert',
    name: 'Birth Certificate',
    description: 'Official municipal or hospital birth certificate of the child.',
    isMandatory: true,
    sortOrder: 1,
  },
  {
    id: 'docreq-photo',
    name: 'Student Passport Photo',
    description: 'Recent colour passport-size photograph of the child.',
    isMandatory: true,
    sortOrder: 2,
  },
  {
    id: 'docreq-parent-id',
    name: 'Parent ID Proof',
    description: 'Aadhaar Card, Passport, or Driving Licence of primary parent/guardian.',
    isMandatory: true,
    sortOrder: 3,
  },
  {
    id: 'docreq-aadhaar',
    name: 'Child Aadhaar Card',
    description: 'Copy of child Aadhaar card, if already issued.',
    isMandatory: false,
    sortOrder: 4,
  },
  {
    id: 'docreq-medical',
    name: 'Medical & Vaccination Record',
    description: 'Immunization chart and any doctor fitness or allergy certificate.',
    isMandatory: false,
    sortOrder: 5,
  },
];

let ensuredDocumentTables = false;

export async function ensureStudentDocumentTables(): Promise<void> {
  if (!ensuredDocumentTables) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_document_requirements (
        id VARCHAR(64) PRIMARY KEY,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        name VARCHAR(120) NOT NULL,
        description VARCHAR(300) NOT NULL DEFAULT '',
        is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 10,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS student_documents (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        student_id VARCHAR(64) NOT NULL,
        requirement_id VARCHAR(64) NOT NULL REFERENCES student_document_requirements(id) ON DELETE CASCADE,
        file_url TEXT NOT NULL,
        file_name VARCHAR(200) NOT NULL DEFAULT '',
        mime_type VARCHAR(120) NOT NULL DEFAULT '',
        file_size INTEGER NOT NULL DEFAULT 0,
        uploaded_by VARCHAR(120) NOT NULL DEFAULT '',
        uploaded_by_role VARCHAR(40) NOT NULL DEFAULT '',
        remarks VARCHAR(240) NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (student_id, requirement_id, academic_year)
      ) PARTITION BY LIST (academic_year);
      CREATE INDEX IF NOT EXISTS idx_student_docs_student ON student_documents(student_id, uploaded_at DESC);
    `);

    const countRes = await pool.query<{cnt: string}>(
      'SELECT COUNT(*)::text AS cnt FROM student_document_requirements',
    );
    if (Number(countRes.rows[0]?.cnt || 0) === 0) {
      for (const reqItem of DEFAULT_DOCUMENT_REQUIREMENTS) {
        await pool.query(
          `INSERT INTO student_document_requirements (id, owner_id, name, description, is_mandatory, is_active, sort_order)
           VALUES ($1,'demo-owner',$2,$3,$4,TRUE,$5)
           ON CONFLICT (id) DO NOTHING`,
          [
            reqItem.id,
            reqItem.name,
            reqItem.description,
            reqItem.isMandatory,
            reqItem.sortOrder,
          ],
        );
      }
    }
    ensuredDocumentTables = true;
  }
}

export const createDocRequirementSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().max(300).optional().default(''),
  isMandatory: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
});

export const updateDocRequirementSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().max(300).optional(),
  isMandatory: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const uploadStudentDocumentSchema = z.object({
  requirementId: z.string().min(1).max(64),
  fileName: z.string().trim().min(1).max(200),
  dataUrl: z.string().min(10).max(10_500_000).optional(),
  fileUrl: z.string().min(1).max(600).optional(),
  mimeType: z.string().max(120).optional().default(''),
  fileSize: z.number().int().min(0).max(10_000_000).optional().default(0),
  remarks: z.string().max(240).optional().default(''),
});

const REQ_COLS = `id, owner_id AS "ownerId", name, description, is_mandatory AS "isMandatory", is_active AS "isActive", sort_order AS "sortOrder"`;
const DOC_COLS = `id, owner_id AS "ownerId", student_id AS "studentId", requirement_id AS "requirementId", file_url AS "fileUrl", file_name AS "fileName", mime_type AS "mimeType", file_size AS "fileSize", uploaded_by AS "uploadedBy", uploaded_by_role AS "uploadedByRole", remarks, uploaded_at::text AS "uploadedAt"`;

async function assertStudentDocAccess(
  studentId: string,
  actor: ActorContext,
  mode: 'read' | 'write',
) {
  const res = await pool.query<{
    id: string;
    name: string;
    admissionNo: string;
    branchId: string;
    className: string;
    divisionName: string;
    academicYear: string;
  }>(
    `SELECT id, name, admission_no AS "admissionNo", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(NULLIF(TRIM(academic_year), ''), '2026-27') AS "academicYear"
     FROM students WHERE id = $1`,
    [studentId],
  );
  const student = res.rows[0];
  if (!student) throw new HttpError(404, 'Student not found');

  if (actor.role === 'parent') {
    const allowedIds = await resolveParentStudentIdsForSession(
      pool,
      actor.parentStudentId,
      student.academicYear,
    );
    if (!allowedIds.includes(student.id) && student.id !== actor.parentStudentId) {
      throw new HttpError(403, 'Parents can only access documents for their own enrolled child.');
    }
    return student;
  }

  if (actor.role === 'branch_head' && student.branchId !== actor.assignedBranchId) {
    throw new HttpError(403, 'Branch Head can only access student documents in their assigned branch.');
  }

  if (actor.role === 'teacher') {
    if (mode === 'write') {
      throw new HttpError(403, 'Only parents or administrators can upload or delete student documents.');
    }
    if (
      student.branchId !== actor.teacherScope.branchId ||
      student.className !== actor.teacherScope.className ||
      student.divisionName !== actor.teacherScope.divisionName
    ) {
      throw new HttpError(403, 'Class Teacher can only view documents for their assigned class.');
    }
  }

  return student;
}

export const studentDocumentsService = {
  async listRequirements(): Promise<StudentDocumentRequirementRow[]> {
    await ensureStudentDocumentTables();
    const res = await pool.query<StudentDocumentRequirementRow>(
      `SELECT ${REQ_COLS}
       FROM student_document_requirements
       ORDER BY sort_order ASC, created_at ASC, name ASC`,
    );
    return res.rows;
  },

  async createRequirement(
    input: z.infer<typeof createDocRequirementSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentDocumentTables();
    const cleanName = clampStr(input.name, 120);
    return withTransaction(async (client) => {
      const dup = await client.query<{id: string}>(
        'SELECT id FROM student_document_requirements WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))',
        [cleanName],
      );
      if (dup.rows[0]) {
        throw new HttpError(400, `Document requirement "${cleanName}" already exists.`);
      }
      const orderRes = await client.query<{next_order: number}>(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM student_document_requirements',
      );
      const id = sanitizeId(`docreq-${Date.now()}`);
      const res = await client.query<StudentDocumentRequirementRow>(
        `INSERT INTO student_document_requirements (id, owner_id, name, description, is_mandatory, is_active, sort_order)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6)
         RETURNING ${REQ_COLS}`,
        [
          id,
          cleanName,
          clampStr(input.description, 300),
          input.isMandatory,
          input.isActive,
          orderRes.rows[0]?.next_order ?? 10,
        ],
      );
      const requirement = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Document Requirement Added',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Added student document requirement "${requirement.name}" (${requirement.isMandatory ? 'Mandatory' : 'Optional'}).`,
        },
        client,
      );
      return {requirement, auditLog};
    });
  },

  async updateRequirement(
    reqId: string,
    input: z.infer<typeof updateDocRequirementSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentDocumentTables();
    return withTransaction(async (client) => {
      const existingRes = await client.query<StudentDocumentRequirementRow>(
        `SELECT ${REQ_COLS} FROM student_document_requirements WHERE id = $1`,
        [reqId],
      );
      const existing = existingRes.rows[0];
      if (!existing) throw new HttpError(404, 'Document requirement not found.');

      const nextName =
        input.name !== undefined ? clampStr(input.name, 120) : existing.name;
      if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
        const dup = await client.query<{id: string}>(
          'SELECT id FROM student_document_requirements WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) AND id <> $2',
          [nextName, reqId],
        );
        if (dup.rows[0]) {
          throw new HttpError(400, `Document requirement "${nextName}" already exists.`);
        }
      }

      const nextDesc =
        input.description !== undefined
          ? clampStr(input.description, 300)
          : existing.description;
      const nextMandatory =
        input.isMandatory !== undefined ? input.isMandatory : existing.isMandatory;
      const nextActive = input.isActive !== undefined ? input.isActive : existing.isActive;

      const updatedRes = await client.query<StudentDocumentRequirementRow>(
        `UPDATE student_document_requirements
         SET name = $1, description = $2, is_mandatory = $3, is_active = $4
         WHERE id = $5
         RETURNING ${REQ_COLS}`,
        [nextName, nextDesc, nextMandatory, nextActive, reqId],
      );
      const requirement = updatedRes.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Document Requirement Updated',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated document "${requirement.name}" (${requirement.isMandatory ? 'Mandatory' : 'Optional'}, ${requirement.isActive ? 'Active' : 'Inactive'}).`,
        },
        client,
      );
      return {requirement, auditLog};
    });
  },

  async deleteRequirement(reqId: string, actor: ActorContext) {
    await ensureStudentDocumentTables();
    return withTransaction(async (client) => {
      const urlsRes = await client.query<{fileUrl: string}>(
        'SELECT file_url AS "fileUrl" FROM student_documents WHERE requirement_id = $1',
        [reqId],
      );
      const delRes = await client.query<{id: string; name: string}>(
        'DELETE FROM student_document_requirements WHERE id = $1 RETURNING id, name',
        [reqId],
      );
      const deleted = delRes.rows[0];
      if (!deleted) throw new HttpError(404, 'Document requirement not found.');

      for (const r of urlsRes.rows) {
        if (r.fileUrl?.startsWith('/api/storage/')) {
          storageService.deleteByUrl(r.fileUrl);
        }
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Document Requirement Removed',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Removed document requirement "${deleted.name}".`,
        },
        client,
      );
      return {deletedId: deleted.id, auditLog};
    });
  },

  async listDocumentsForActor(actor: ActorContext): Promise<StudentDocumentRecordRow[]> {
    await ensureStudentDocumentTables();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'super_admin' || isAdminEquivalentRole(actor.role)) {
      const res = await pool.query<StudentDocumentRecordRow>(
        `SELECT ${DOC_COLS} FROM student_documents WHERE academic_year = $1 ORDER BY uploaded_at DESC`,
        [activeSession],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query<StudentDocumentRecordRow>(
        `SELECT d.id, d.owner_id AS "ownerId", d.student_id AS "studentId", d.requirement_id AS "requirementId", d.file_url AS "fileUrl", d.file_name AS "fileName", d.mime_type AS "mimeType", d.file_size AS "fileSize", d.uploaded_by AS "uploadedBy", d.uploaded_by_role AS "uploadedByRole", d.remarks, d.uploaded_at::text AS "uploadedAt"
         FROM student_documents d
         JOIN students s ON s.id = d.student_id AND s.academic_year = d.academic_year
         WHERE d.academic_year = $1 AND s.branch_id = $2
         ORDER BY d.uploaded_at DESC`,
        [activeSession, actor.assignedBranchId],
      );
      return res.rows;
    }
    if (actor.role === 'teacher') {
      const res = await pool.query<StudentDocumentRecordRow>(
        `SELECT d.id, d.owner_id AS "ownerId", d.student_id AS "studentId", d.requirement_id AS "requirementId", d.file_url AS "fileUrl", d.file_name AS "fileName", d.mime_type AS "mimeType", d.file_size AS "fileSize", d.uploaded_by AS "uploadedBy", d.uploaded_by_role AS "uploadedByRole", d.remarks, d.uploaded_at::text AS "uploadedAt"
         FROM student_documents d
         JOIN students s ON s.id = d.student_id AND s.academic_year = d.academic_year
         WHERE d.academic_year = $1 AND s.branch_id = $2 AND s.class_name = $3 AND s.division_name = $4
         ORDER BY d.uploaded_at DESC`,
        [activeSession, actor.teacherScope.branchId, actor.teacherScope.className, actor.teacherScope.divisionName],
      );
      return res.rows;
    }
    const parentIds = await resolveParentStudentIdsForSession(
      pool,
      actor.parentStudentId,
      activeSession,
    );
    if (parentIds.length === 0) return [];
    const res = await pool.query<StudentDocumentRecordRow>(
      `SELECT ${DOC_COLS}
       FROM student_documents
       WHERE student_id = ANY($1::text[]) AND academic_year = $2
       ORDER BY uploaded_at DESC`,
      [parentIds, activeSession],
    );
    return res.rows;
  },

  async listStudentDocuments(studentId: string, actor: ActorContext) {
    await ensureStudentDocumentTables();
    await assertStudentDocAccess(studentId, actor, 'read');
    const [requirements, docRes] = await Promise.all([
      this.listRequirements(),
      pool.query<StudentDocumentRecordRow>(
        `SELECT ${DOC_COLS}
         FROM student_documents
         WHERE student_id = $1
         ORDER BY uploaded_at DESC`,
        [studentId],
      ),
    ]);
    return {
      requirements,
      documents: docRes.rows,
    };
  },

  async uploadStudentDocument(
    studentId: string,
    input: z.infer<typeof uploadStudentDocumentSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentDocumentTables();
    const student = await assertStudentDocAccess(studentId, actor, 'write');

    const reqRes = await pool.query<{id: string; name: string}>(
      'SELECT id, name FROM student_document_requirements WHERE id = $1',
      [input.requirementId],
    );
    const requirement = reqRes.rows[0];
    if (!requirement) {
      throw new HttpError(404, 'Selected document requirement does not exist.');
    }

    let finalUrl = input.fileUrl?.trim() || '';
    let finalFileName = clampStr(input.fileName, 200);
    let finalMimeType = clampStr(input.mimeType, 120);
    let finalSize = input.fileSize ?? 0;

    if (input.dataUrl) {
      const saved = storageService.saveBase64File({
        category: 'documents',
        folder: 'students',
        fileName: `${student.admissionNo}-${requirement.name}-${finalFileName}`,
        dataUrl: input.dataUrl,
      });
      finalUrl = saved.url;
      finalMimeType = saved.mimeType;
      finalSize = saved.size;
      if (!finalFileName) {
        finalFileName = saved.fileName;
      }
    } else if (!finalUrl || !finalUrl.startsWith('/api/storage/documents/')) {
      throw new HttpError(400, 'Please provide a valid document file to upload.');
    }

    return withTransaction(async (client) => {
      const prevRes = await client.query<{fileUrl: string}>(
        'SELECT file_url AS "fileUrl" FROM student_documents WHERE student_id = $1 AND requirement_id = $2',
        [student.id, requirement.id],
      );
      const prevUrl = prevRes.rows[0]?.fileUrl;

      const docId = sanitizeId(`sdoc-${Date.now()}`);
      const upsertRes = await client.query<StudentDocumentRecordRow>(
        `INSERT INTO student_documents (id, owner_id, student_id, requirement_id, file_url, file_name, mime_type, file_size, uploaded_by, uploaded_by_role, remarks, academic_year, uploaded_at)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
         ON CONFLICT (student_id, requirement_id, academic_year) DO UPDATE SET
           file_url = EXCLUDED.file_url,
           file_name = EXCLUDED.file_name,
           mime_type = EXCLUDED.mime_type,
           file_size = EXCLUDED.file_size,
           uploaded_by = EXCLUDED.uploaded_by,
           uploaded_by_role = EXCLUDED.uploaded_by_role,
           remarks = EXCLUDED.remarks,
           uploaded_at = NOW()
         RETURNING ${DOC_COLS}`,
        [
          docId,
          student.id,
          requirement.id,
          finalUrl,
          finalFileName,
          finalMimeType,
          finalSize,
          clampStr(actor.name, 120),
          clampStr(actor.roleLabel, 40),
          clampStr(input.remarks, 240),
          student.academicYear,
        ],
      );
      const document = upsertRes.rows[0];

      if (prevUrl && prevUrl !== finalUrl && prevUrl.startsWith('/api/storage/')) {
        const refCnt = await client.query<{cnt: string}>(
          'SELECT COUNT(*)::text AS cnt FROM student_documents WHERE file_url = $1',
          [prevUrl],
        );
        if (Number(refCnt.rows[0]?.cnt || 0) === 0) {
          storageService.deleteByUrl(prevUrl);
        }
      }

      const auditLog = await auditRepository.append(
        {
          action: prevUrl ? 'Student Document Updated' : 'Student Document Uploaded',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: student.branchId,
          details: `${actor.name} (${actor.roleLabel}) uploaded "${requirement.name}" (${finalFileName}) for ${student.name} (${student.admissionNo}).`,
        },
        client,
      );

      return {document, auditLog};
    });
  },

  async deleteStudentDocument(studentId: string, docId: string, actor: ActorContext) {
    await ensureStudentDocumentTables();
    const student = await assertStudentDocAccess(studentId, actor, 'write');

    return withTransaction(async (client) => {
      const delRes = await client.query<{
        id: string;
        fileUrl: string;
        fileName: string;
        requirementId: string;
      }>(
        `DELETE FROM student_documents
         WHERE id = $1 AND student_id = $2
         RETURNING id, file_url AS "fileUrl", file_name AS "fileName", requirement_id AS "requirementId"`,
        [docId, student.id],
      );
      const deleted = delRes.rows[0];
      if (!deleted) {
        throw new HttpError(404, 'Uploaded student document not found.');
      }

      if (deleted.fileUrl?.startsWith('/api/storage/')) {
        const refCnt = await client.query<{cnt: string}>(
          'SELECT COUNT(*)::text AS cnt FROM student_documents WHERE file_url = $1',
          [deleted.fileUrl],
        );
        if (Number(refCnt.rows[0]?.cnt || 0) === 0) {
          storageService.deleteByUrl(deleted.fileUrl);
        }
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Student Document Removed',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: student.branchId,
          details: `Removed uploaded document "${deleted.fileName}" for ${student.name} (${student.admissionNo}).`,
        },
        client,
      );

      return {deletedId: deleted.id, auditLog};
    });
  },
};
