import ExcelJS from 'exceljs';
import {PoolClient} from 'pg';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';
import {storageService} from '../storage/storage.service.js';
import {
  ensurePartitionsForSession,
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';
import {
  backfillStudentFeeStructureLinks,
  computeHeadDiscountRupees,
  computeHeadDiscountTotal,
  computeStructureTotal,
  ensureStudentAllColumns,
  FeeHeadDiscountRule,
  findStructureForBranchClass,
  getActiveHeadIds,
  getStructureHeadAmountsMap,
  STUDENT_RETURNING_COLS,
} from '../fees/feeStructureSync.js';

async function ensureStudentParentColumns() {
  await ensureStudentAllColumns();
}

function sanitizeHeadDiscounts(
  raw?: Record<string, FeeHeadDiscountRule>,
): Record<string, FeeHeadDiscountRule> {
  if (!raw) return {};
  const clean: Record<string, FeeHeadDiscountRule> = {};
  for (const [hId, rule] of Object.entries(raw)) {
    const val =
      rule.type === 'percent'
        ? Math.min(100, Math.max(0, Number(rule.value) || 0))
        : Math.max(0, Math.round(Number(rule.value) || 0));
    if (val > 0) {
      clean[hId] = {type: rule.type, value: val};
    }
  }
  return clean;
}

const headDiscountSchema = z
  .record(
    z.string(),
    z.object({
      type: z.enum(['percent', 'fixed']),
      value: z.number().min(0),
    }),
  )
  .optional();

export const createStudentSchema = z.object({
  name: z.string().min(2).max(80),
  dob: z.string().min(4).max(20),
  gender: z.enum(['Female', 'Male', 'Other']),
  branchId: z.string().min(1),
  className: z.string().min(1).max(32),
  divisionName: z.string().max(32).optional().default(''),
  parentName: z.string().min(2).max(80),
  parentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
  parentPhone: z.string().min(5).max(24),
  parentEmail: z.string().trim().email('Valid parent email is required').max(160),
  parentOccupation: z.string().max(120).optional().default(''),
  secondaryParentName: z.string().max(80).optional().default(''),
  secondaryParentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
  secondaryParentPhone: z.string().max(24).optional().default(''),
  secondaryParentEmail: z.string().trim().email().max(160).optional().or(z.literal('')).default(''),
  secondaryParentOccupation: z.string().max(120).optional().default(''),
  address: z.string().max(240).default('Pune'),
  bloodGroup: z.string().max(16).default('O+'),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  feeStructureId: z.string().nullable().optional(),
  feeOverride: z.boolean().optional(),
  feeHeadDiscounts: headDiscountSchema,
  annualFee: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).default(0),
  dueDate: z.string().default('2027-03-31'),
  status: z.enum(['Active', 'Withdrawn']).default('Active'),
  sourceEnquiryId: z.string().optional(),
});

export const updateStudentSchema = createStudentSchema.omit({
  paidAmount: true,
  sourceEnquiryId: true,
});

export const updateStudentPhotoSchema = z.object({
  dataUrl: z.string().min(10).max(10_500_000).nullable().optional(),
});

export const updateParentProfileSchema = z
  .object({
    parentMode: z.enum(['single', 'both']).default('single'),
    parentName: z.string().trim().min(2, 'Primary parent name is required').max(80),
    parentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
    parentPhone: z.string().trim().min(5, 'Primary parent mobile number is required').max(24),
    parentEmail: z.string().trim().email('Valid primary parent email is required').max(160),
    parentOccupation: z.string().trim().max(120).optional().default(''),
    parentPhotoDataUrl: z.string().max(10_500_000).nullable().optional(),
    secondaryParentName: z.string().trim().max(80).optional().default(''),
    secondaryParentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
    secondaryParentPhone: z.string().trim().max(24).optional().default(''),
    secondaryParentEmail: z
      .string()
      .trim()
      .email('Valid secondary parent email is required')
      .max(160)
      .optional()
      .or(z.literal(''))
      .default(''),
    secondaryParentOccupation: z.string().trim().max(120).optional().default(''),
    secondaryParentPhotoDataUrl: z.string().max(10_500_000).nullable().optional(),
    address: z.string().trim().max(240).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.parentMode === 'both') {
      if (val.secondaryParentName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['secondaryParentName'],
          message: 'Second parent name is required.',
        });
      }
      if (val.secondaryParentPhone.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['secondaryParentPhone'],
          message: 'Second parent mobile number is required.',
        });
      }
      if (!val.secondaryParentEmail.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['secondaryParentEmail'],
          message: 'Second parent email address is required.',
        });
      }
    }
  });

export const promoteStudentSchema = z.object({
  academicYear: z.string().trim().min(4).max(32),
  branchId: z.string().min(1),
  className: z.string().trim().min(1).max(32),
  divisionName: z.string().trim().max(32).optional().default(''),
  dueDate: z.string().trim().max(24).optional(),
  remarks: z.string().trim().max(240).optional().default(''),
});

export const shiftStudentsBranchSchema = z.object({
  studentIds: z.array(z.string().min(1)).min(1, 'Select at least one student').max(200),
  targetBranchId: z.string().min(1, 'Select a target branch'),
  className: z.string().trim().max(32).optional().default(''),
  divisionName: z.string().trim().max(32).optional().default(''),
  syncFeeStructure: z.boolean().optional().default(true),
  remarks: z.string().trim().max(240).optional().default(''),
});

export const updateStudentFeeSchema = z.object({
  feeMode: z.enum(['structure', 'custom']),
  feeStructureId: z.string().nullable().optional(),
  feeHeadAmounts: z.record(z.string(), z.number().min(0)).optional(),
  feeHeadDiscounts: headDiscountSchema,
  annualFee: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  dueDate: z.string().min(4).max(24).default('2027-03-31'),
});

export const bulkStudentRowSchema = z.object({
  name: z.string().trim().min(2).max(80),
  dob: z.string().trim().min(4).max(20),
  gender: z.enum(['Female', 'Male', 'Other']).default('Female'),
  branchId: z.string().min(1),
  className: z.string().trim().min(1).max(32),
  divisionName: z.string().trim().max(32).optional().default(''),
  parentName: z.string().trim().min(2).max(80),
  parentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
  parentPhone: z.string().trim().min(5).max(24),
  parentEmail: z.string().trim().email('Valid parent email is required').max(160),
  parentOccupation: z.string().trim().max(120).optional().default(''),
  secondaryParentName: z.string().trim().max(80).optional().default(''),
  secondaryParentRelation: z.enum(['Father', 'Mother', 'Guardian', '']).optional().default(''),
  secondaryParentPhone: z.string().trim().max(24).optional().default(''),
  secondaryParentEmail: z.string().trim().email().max(160).optional().or(z.literal('')).default(''),
  secondaryParentOccupation: z.string().trim().max(120).optional().default(''),
  address: z.string().trim().max(240).optional().default('Pune'),
  bloodGroup: z.string().trim().max(16).optional().default('O+'),
  medicalNotes: z.string().trim().max(400).optional().default('No known allergies.'),
  annualFee: z.number().min(0).optional(),
  discountAmount: z.number().min(0).optional().default(0),
  dueDate: z.string().trim().max(20).optional().default('2027-03-31'),
});

export const bulkStudentsSchema = z.object({
  rows: z.array(bulkStudentRowSchema).min(1).max(500),
});

export const bulkDryRunRowSchema = z.object({
  rowKey: z.string().min(1),
  sheetName: z.string().optional().default(''),
  rowNum: z.number().int().min(1),
  name: z.string().optional().default(''),
  dob: z.string().optional().default(''),
  gender: z.string().optional().default(''),
  branchId: z.string().optional().default(''),
  branchInput: z.string().optional().default(''),
  className: z.string().optional().default(''),
  divisionName: z.string().optional().default(''),
  parentName: z.string().optional().default(''),
  parentRelation: z.string().optional().default(''),
  parentPhone: z.string().optional().default(''),
  parentEmail: z.string().optional().default(''),
  secondaryParentName: z.string().optional().default(''),
  secondaryParentRelation: z.string().optional().default(''),
  secondaryParentPhone: z.string().optional().default(''),
  secondaryParentEmail: z.string().optional().default(''),
  address: z.string().optional().default(''),
  bloodGroup: z.string().optional().default(''),
  medicalNotes: z.string().optional().default(''),
  annualFeeRaw: z.union([z.number(), z.string()]).optional().default(''),
  discountRaw: z.union([z.number(), z.string()]).optional().default(''),
  dueDate: z.string().optional().default(''),
});

export const bulkDryRunStudentsSchema = z.object({
  rows: z.array(bulkDryRunRowSchema).min(1).max(500),
});

async function loadBulkContextData(client: PoolClient, targetSession: string) {
  const [branchRes, feeHeadRes, feeStructRes, existingStuRes, divisionRes] = await Promise.all([
    client.query<{id: string; name: string; code: string; receipt_prefix: string; academic_year: string}>(
      `SELECT id, name, code, receipt_prefix, COALESCE(NULLIF(TRIM(academic_year), ''), '2026-27') AS academic_year FROM branches`,
    ),
    client.query<{id: string}>('SELECT id FROM fee_heads WHERE is_active = true'),
    client.query<{
      id: string;
      branch_id: string;
      class_name: string;
      admission_fee: number;
      tuition_fee: number;
      term_fee: number;
      kit_activity_fee: number;
      transport_fee: number;
      head_amounts: Record<string, number> | null;
    }>(
      `SELECT id, branch_id, class_name, admission_fee, tuition_fee, term_fee, kit_activity_fee, transport_fee, COALESCE(head_amounts, '{}'::jsonb) AS head_amounts
       FROM fee_structures`,
    ),
    client.query<{
      branch_id: string;
      admission_no: string;
      name: string;
      dob: string;
      parent_phone: string;
    }>(
      'SELECT branch_id, admission_no, name, dob, parent_phone FROM students WHERE academic_year = $1',
      [targetSession],
    ),
    client.query<{branch_id: string; class_name: string; division_name: string}>(
      'SELECT branch_id, class_name, COALESCE(division_name, \'\') AS division_name FROM class_divisions',
    ),
  ]);

  const branchMap = new Map(branchRes.rows.map((b) => [b.id, b]));
  const activeHeadIds = feeHeadRes.rows.map((h) => h.id);

  const structureMap = new Map<string, {id: string; total: number}>();
  const structureTotalMap = new Map<string, number>();
  for (const fs of feeStructRes.rows) {
    const key = `${fs.branch_id}::${fs.class_name.trim().toLowerCase()}`;
    const total = computeStructureTotal(
      {
        admissionFee: fs.admission_fee,
        tuitionFee: fs.tuition_fee,
        termFee: fs.term_fee,
        kitActivityFee: fs.kit_activity_fee,
        transportFee: fs.transport_fee,
        headAmounts: fs.head_amounts,
      },
      activeHeadIds,
    );
    structureMap.set(key, {id: fs.id, total});
    structureTotalMap.set(key, total);
  }

  const takenAdmissionNos = new Set(existingStuRes.rows.map((r) => r.admission_no.toUpperCase()));
  const branchSeqMap = new Map<string, number>();
  for (const row of existingStuRes.rows) {
    branchSeqMap.set(row.branch_id, (branchSeqMap.get(row.branch_id) || 0) + 1);
  }

  const yrMatch = /^(\d{4})/.exec(targetSession);
  const yearPrefix = yrMatch ? yrMatch[1] : '2026';

  const allocateAdmissionNo = (branchId: string, prefix: string): string => {
    const shortPrefix = (prefix || 'SK-26').split('-')[0];
    let num = (branchSeqMap.get(branchId) || 0) + 1;
    let candidate = `${shortPrefix}-${yearPrefix}-${String(num).padStart(3, '0')}`;
    while (takenAdmissionNos.has(candidate.toUpperCase())) {
      num += 1;
      candidate = `${shortPrefix}-${yearPrefix}-${String(num).padStart(3, '0')}`;
    }
    branchSeqMap.set(branchId, num);
    takenAdmissionNos.add(candidate.toUpperCase());
    return candidate;
  };

  return {
    branches: branchRes.rows,
    branchMap,
    structureMap,
    structureTotalMap,
    existingStudents: existingStuRes.rows,
    divisions: divisionRes.rows,
    allocateAdmissionNo,
  };
}

export const studentsRepository = {
  async list(actor: ActorContext) {
    await ensureStudentParentColumns();
    await withTransaction(backfillStudentFeeStructureLinks);
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const selectCols = STUDENT_RETURNING_COLS;
    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `SELECT ${selectCols}
         FROM students
         WHERE academic_year = $1 AND id = ANY($2::text[])
         ORDER BY created_at DESC`,
        [activeSession, parentIds],
      );
      return res.rows;
    }
    if (actor.role === 'teacher') {
      const res = await pool.query(
        `SELECT ${selectCols}
         FROM students
         WHERE academic_year = $1 AND branch_id = $2 AND class_name = $3 AND division_name = $4
         ORDER BY created_at DESC`,
        [activeSession, actor.teacherScope.branchId, actor.teacherScope.className, actor.teacherScope.divisionName],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT ${selectCols}
         FROM students WHERE academic_year = $1 AND branch_id = $2 ORDER BY created_at DESC`,
        [activeSession, actor.assignedBranchId],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT ${selectCols}
       FROM students WHERE academic_year = $1 ORDER BY created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async listPromotableFromPrevious(actor: ActorContext, sourceSessionParam?: string) {
    await ensureStudentParentColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head';
    const params: unknown[] = [activeSession];
    const clauses = [
      'academic_year <> $1',
      `status = 'Active'`,
      `(COALESCE(TRIM(promoted_to_session), '') = '' OR LOWER(TRIM(promoted_to_session)) <> LOWER(TRIM($1)))`,
    ];
    if (sourceSessionParam?.trim()) {
      params.push(sourceSessionParam.trim());
      clauses.push(`LOWER(TRIM(academic_year)) = LOWER(TRIM($${params.length}))`);
    }
    if (isBranchScoped) {
      params.push(actor.assignedBranchId);
      clauses.push(`branch_id = $${params.length}`);
    }
    const res = await pool.query(
      `SELECT ${STUDENT_RETURNING_COLS}
       FROM students
       WHERE ${clauses.join(' AND ')}
       ORDER BY academic_year DESC, branch_id ASC, class_name ASC, name ASC`,
      params,
    );
    return res.rows;
  },

  async createInTx(
    client: PoolClient,
    input: z.infer<typeof createStudentSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentParentColumns();
    const activeSession = await getActiveAcademicSessionName(client, actor);
    const id = sanitizeId(`stu-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
    const branchRes = await client.query<{receipt_prefix: string; academic_year: string}>(
      `SELECT receipt_prefix, COALESCE(NULLIF(TRIM(academic_year), ''), $2) AS academic_year FROM branches WHERE id = $1`,
      [input.branchId, activeSession],
    );
    const prefix = branchRes.rows[0]?.receipt_prefix || 'SK-26';
    const branchAcademicYear = activeSession;
    await ensurePartitionsForSession(client, branchAcademicYear);
    const countRes = await client.query<{cnt: string}>(
      'SELECT COUNT(*)::text AS cnt FROM students WHERE branch_id = $1 AND academic_year = $2',
      [input.branchId, branchAcademicYear],
    );
    const count = Number(countRes.rows[0]?.cnt || 0) + 1;
    const yrMatch = /^(\d{4})/.exec(branchAcademicYear);
    const yearPrefix = yrMatch ? yrMatch[1] : '2026';
    const admissionNo = `${prefix.split('-')[0]}-${yearPrefix}-${String(count).padStart(3, '0')}`;
    const matchedFs = await findStructureForBranchClass(client, input.branchId, input.className);
    const resolvedStructureId = matchedFs?.id ?? null;
    const resolvedOverride =
      typeof input.feeOverride === 'boolean'
        ? Boolean(matchedFs && input.feeOverride)
        : Boolean(matchedFs && Math.round(input.annualFee) !== matchedFs.total);
    const resolvedAnnualFee =
      !resolvedOverride && matchedFs ? matchedFs.total : Math.round(input.annualFee);
    const activeHeadIds = await getActiveHeadIds(client);
    const resolvedHeadDiscounts = sanitizeHeadDiscounts(input.feeHeadDiscounts);
    const resolvedDiscountAmount = input.feeHeadDiscounts
      ? computeHeadDiscountTotal(
          matchedFs?.headAmounts || {},
          resolvedHeadDiscounts,
          activeHeadIds,
        )
      : Math.round(input.discountAmount);

    const res = await client.query(
      `INSERT INTO students (id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name, academic_year, parent_name, parent_relation, parent_phone, parent_email, parent_occupation, secondary_parent_name, secondary_parent_relation, secondary_parent_phone, secondary_parent_email, secondary_parent_occupation, address, blood_group, medical_notes, fee_structure_id, fee_override, fee_head_discounts, annual_fee, discount_amount, paid_amount, due_date, status)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25::jsonb,$26,$27,$28,$29,$30)
       RETURNING ${STUDENT_RETURNING_COLS}`,
      [
        id,
        admissionNo,
        clampStr(input.name, 80),
        clampStr(input.dob, 20),
        input.gender,
        input.branchId,
        input.className,
        input.divisionName,
        branchAcademicYear,
        clampStr(input.parentName, 80),
        clampStr(input.parentRelation || '', 24),
        clampStr(input.parentPhone, 24),
        clampStr(input.parentEmail, 160),
        clampStr(input.parentOccupation || '', 120),
        clampStr(input.secondaryParentName || '', 80),
        clampStr(input.secondaryParentRelation || '', 24),
        clampStr(input.secondaryParentPhone || '', 24),
        clampStr(input.secondaryParentEmail || '', 160),
        clampStr(input.secondaryParentOccupation || '', 120),
        clampStr(input.address, 240),
        clampStr(input.bloodGroup, 16),
        clampStr(input.medicalNotes || 'No known allergies.', 400),
        resolvedStructureId,
        resolvedOverride,
        JSON.stringify(resolvedHeadDiscounts),
        resolvedAnnualFee,
        resolvedDiscountAmount,
        input.paidAmount,
        input.dueDate,
        input.status,
      ],
    );
    const student = res.rows[0];
    let convertedEnquiry = null;
    if (input.sourceEnquiryId) {
      const enqRes = await client.query<{follow_ups: unknown[]}>(
        `SELECT COALESCE(follow_ups, '[]'::jsonb) AS follow_ups FROM enquiries WHERE id = $1`,
        [input.sourceEnquiryId],
      );
      if (enqRes.rows[0]) {
        const prevTimeline = Array.isArray(enqRes.rows[0].follow_ups)
          ? enqRes.rows[0].follow_ups
          : [];
        const today = new Date().toISOString().slice(0, 10);
        const conversionEntry = {
          id: sanitizeId(`fu-conv-${Date.now()}`),
          date: today,
          nextFollowUpDate: null,
          callDone: true,
          parentDecision: 'Admission Confirmed',
          statusAfter: 'Converted',
          reason: 'Ready to pay admission fee',
          notes: `Converted to admission: ${student.name} enrolled (${admissionNo}) in ${student.className} — ${student.divisionName}.`,
          loggedBy: actor.name,
          createdAt: new Date().toISOString(),
        };
        const updatedEnq = await client.query(
          `UPDATE enquiries
           SET status = 'Converted',
               notes = $1,
               follow_ups = $2::jsonb
           WHERE id = $3
           RETURNING id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", COALESCE(parent_occupation, '') AS "parentOccupation", source, status, follow_up_date AS "followUpDate", notes, COALESCE(follow_ups, '[]'::jsonb) AS "followUps"`,
          [
            `Admitted to ${student.className} ${student.divisionName} (${admissionNo}).`,
            JSON.stringify([...prevTimeline, conversionEntry]),
            input.sourceEnquiryId,
          ],
        );
        convertedEnquiry = updatedEnq.rows[0] || null;
      }
    }
    const auditLog = await auditRepository.append(
      {
        action: 'Student Admitted',
        module: 'Admissions',
        actorName: actor.name,
        actorRole: actor.roleLabel,
        branchId: student.branchId,
        details: `Admitted ${student.name} (${admissionNo}) to ${student.className} — ${student.divisionName}.`,
      },
      client,
    );
    return {student, convertedEnquiry, auditLog};
  },

  /**
   * Public read-only student profile lookup for scannable ID Card QR codes.
   * Intentionally excludes fee ledger financials and attendance records.
   */
  async getPublicProfile(idOrAdmissionNo: string) {
    await ensureStudentParentColumns();
    const lookup = String(idOrAdmissionNo || '').trim();
    if (!lookup) {
      throw new HttpError(404, 'Student profile not found');
    }

    const activeSession = await getActiveAcademicSessionName(pool);
    const stuRes = await pool.query(
      `SELECT id,
              admission_no AS "admissionNo",
              name,
              dob,
              gender,
              branch_id AS "branchId",
              class_name AS "className",
              COALESCE(division_name, '') AS "divisionName",
              parent_name AS "parentName",
              COALESCE(parent_relation, '') AS "parentRelation",
              parent_phone AS "parentPhone",
              COALESCE(parent_email, '') AS "parentEmail",
              COALESCE(parent_occupation, '') AS "parentOccupation",
              COALESCE(secondary_parent_name, '') AS "secondaryParentName",
              COALESCE(secondary_parent_relation, '') AS "secondaryParentRelation",
              COALESCE(secondary_parent_phone, '') AS "secondaryParentPhone",
              COALESCE(secondary_parent_email, '') AS "secondaryParentEmail",
              COALESCE(secondary_parent_occupation, '') AS "secondaryParentOccupation",
              COALESCE(address, '') AS address,
              COALESCE(blood_group, '') AS "bloodGroup",
              COALESCE(medical_notes, '') AS "medicalNotes",
              COALESCE(photo_url, '') AS "photoUrl",
              COALESCE(academic_year, '') AS "academicYear",
              status
       FROM students
       WHERE LOWER(id) = LOWER($1) OR LOWER(admission_no) = LOWER($1)
       ORDER BY (academic_year = $2) DESC, created_at DESC
       LIMIT 1`,
      [lookup, activeSession],
    );

    const student = stuRes.rows[0];
    if (!student) {
      throw new HttpError(404, 'Student profile not found');
    }

    const [branchRes, sessionRes] = await Promise.all([
      pool.query(
        `SELECT id, name, code, address, phone, academic_year AS "academicYear"
         FROM branches WHERE id = $1 LIMIT 1`,
        [student.branchId],
      ),
      pool.query(
        `SELECT name FROM academic_sessions WHERE is_active = true ORDER BY name DESC LIMIT 1`,
      ),
    ]);

    const branch = branchRes.rows[0] || null;
    const academicSessionYear =
      student.academicYear?.trim() || branch?.academicYear || sessionRes.rows[0]?.name || '2026-27';

    return {
      student,
      branch,
      academicSessionYear,
    };
  },
};

export const studentsService = {
  async create(input: z.infer<typeof createStudentSchema>, actor: ActorContext) {
    return withTransaction((client) => studentsRepository.createInTx(client, input, actor));
  },

  async update(id: string, input: z.infer<typeof updateStudentSchema>, actor: ActorContext) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        class_name: string;
        admission_no: string;
        fee_override: boolean;
        fee_head_discounts: Record<string, FeeHeadDiscountRule> | null;
      }>(
        'SELECT branch_id, class_name, admission_no, COALESCE(fee_override, FALSE) AS fee_override, COALESCE(fee_head_discounts, \'{}\'::jsonb) AS fee_head_discounts FROM students WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Student not found');
      if (
        actor.role === 'branch_head' &&
        (target.branch_id !== actor.assignedBranchId || input.branchId !== actor.assignedBranchId)
      ) {
        throw new HttpError(403, 'Branch Head can only update admissions in their branch.');
      }

      const matchedFs = await findStructureForBranchClass(client, input.branchId, input.className);
      const placementChanged =
        target.branch_id !== input.branchId ||
        target.class_name.trim().toLowerCase() !== input.className.trim().toLowerCase();
      const resolvedOverride =
        typeof input.feeOverride === 'boolean'
          ? input.feeOverride
          : placementChanged && !target.fee_override && matchedFs
            ? false
            : matchedFs
              ? Math.round(input.annualFee) !== matchedFs.total
              : true;
      const resolvedAnnualFee =
        !resolvedOverride && matchedFs ? matchedFs.total : Math.round(input.annualFee);
      const resolvedStructureId = matchedFs?.id ?? null;
      const activeHeadIds = await getActiveHeadIds(client);
      const resolvedHeadDiscounts =
        input.feeHeadDiscounts !== undefined
          ? sanitizeHeadDiscounts(input.feeHeadDiscounts)
          : target.fee_head_discounts || {};
      const resolvedDiscountAmount =
        input.feeHeadDiscounts !== undefined && matchedFs
          ? computeHeadDiscountTotal(matchedFs.headAmounts, resolvedHeadDiscounts, activeHeadIds)
          : Math.round(input.discountAmount);

      const res = await client.query(
        `UPDATE students
         SET name = $1,
             dob = $2,
             gender = $3,
             branch_id = $4,
             class_name = $5,
             division_name = $6,
             parent_name = $7,
             parent_relation = $8,
             parent_phone = $9,
             parent_email = $10,
             parent_occupation = $11,
             secondary_parent_name = $12,
             secondary_parent_relation = $13,
             secondary_parent_phone = $14,
             secondary_parent_email = $15,
             secondary_parent_occupation = $16,
             address = $17,
             blood_group = $18,
             medical_notes = $19,
             fee_structure_id = $20,
             fee_override = $21,
             fee_head_discounts = $22::jsonb,
             annual_fee = $23,
             discount_amount = $24,
             due_date = $25,
             status = $26
         WHERE id = $27
         RETURNING ${STUDENT_RETURNING_COLS}`,
        [
          clampStr(input.name, 80),
          clampStr(input.dob, 20),
          input.gender,
          input.branchId,
          input.className,
          input.divisionName,
          clampStr(input.parentName, 80),
          clampStr(input.parentRelation || '', 24),
          clampStr(input.parentPhone, 24),
          clampStr(input.parentEmail, 160),
          clampStr(input.parentOccupation || '', 120),
          clampStr(input.secondaryParentName || '', 80),
          clampStr(input.secondaryParentRelation || '', 24),
          clampStr(input.secondaryParentPhone || '', 24),
          clampStr(input.secondaryParentEmail || '', 160),
          clampStr(input.secondaryParentOccupation || '', 120),
          clampStr(input.address, 240),
          clampStr(input.bloodGroup, 16),
          clampStr(input.medicalNotes || 'No known allergies.', 400),
          resolvedStructureId,
          resolvedOverride,
          JSON.stringify(resolvedHeadDiscounts),
          resolvedAnnualFee,
          resolvedDiscountAmount,
          input.dueDate,
          input.status,
          id,
        ],
      );
      const student = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Admission Updated',
          module: 'Admissions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: student.branchId,
          details: `Updated admission for ${student.name} (${target.admission_no}) in ${student.className} — ${student.divisionName || 'No Division'}.`,
        },
        client,
      );
      return {student, auditLog};
    });
  },

  async updateFee(id: string, input: z.infer<typeof updateStudentFeeSchema>, actor: ActorContext) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        name: string;
        admission_no: string;
        branch_id: string;
        class_name: string;
      }>('SELECT id, name, admission_no, branch_id, class_name FROM students WHERE id = $1', [id]);
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Student not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only modify student fees in their assigned branch.');
      }

      const matchedFs = await findStructureForBranchClass(
        client,
        target.branch_id,
        target.class_name,
      );

      let resolvedStructureId: string | null = matchedFs?.id ?? null;
      const resolvedOverride = input.feeMode === 'custom';
      let resolvedAnnualFee = Math.round(input.annualFee);
      let resolvedHeadAmounts: Record<string, number> = {};
      const activeHeadIds = await getActiveHeadIds(client);

      if (input.feeMode === 'structure') {
        if (!matchedFs) {
          throw new HttpError(
            400,
            `No Fee Structure is configured for ${target.class_name} in this branch yet. Set a class fee structure or use Custom Fee Override.`,
          );
        }
        resolvedStructureId = matchedFs.id;
        resolvedAnnualFee = matchedFs.total;
        resolvedHeadAmounts = {};
      } else if (input.feeHeadAmounts && Object.keys(input.feeHeadAmounts).length > 0) {
        const cleanHeads = Object.fromEntries(
          Object.entries(input.feeHeadAmounts).map(([k, v]) => [
            k,
            Math.max(0, Math.round(Number(v) || 0)),
          ]),
        );
        resolvedHeadAmounts = cleanHeads;
        resolvedAnnualFee =
          activeHeadIds.length > 0
            ? activeHeadIds.reduce((sum, hId) => sum + (cleanHeads[hId] ?? 0), 0)
            : Object.values(cleanHeads).reduce((sum, v) => sum + v, 0);
      }

      const effectiveHeads =
        input.feeMode === 'structure' && matchedFs
          ? matchedFs.headAmounts
          : resolvedHeadAmounts;

      let resolvedHeadDiscounts: Record<string, FeeHeadDiscountRule> = {};
      let resolvedDiscountAmount = Math.round(input.discountAmount);
      if (input.feeHeadDiscounts) {
        const cleanDiscounts = sanitizeHeadDiscounts(input.feeHeadDiscounts);
        resolvedHeadDiscounts = cleanDiscounts;
        resolvedDiscountAmount = computeHeadDiscountTotal(
          effectiveHeads,
          cleanDiscounts,
          activeHeadIds,
        );
      }

      const res = await client.query(
        `UPDATE students
         SET fee_structure_id = $1,
             fee_override = $2,
             fee_head_amounts = $3::jsonb,
             fee_head_discounts = $4::jsonb,
             annual_fee = $5,
             discount_amount = $6,
             due_date = $7
         WHERE id = $8
         RETURNING ${STUDENT_RETURNING_COLS}`,
        [
          resolvedStructureId,
          resolvedOverride,
          JSON.stringify(resolvedHeadAmounts),
          JSON.stringify(resolvedHeadDiscounts),
          resolvedAnnualFee,
          resolvedDiscountAmount,
          clampStr(input.dueDate, 24),
          id,
        ],
      );
      const student = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Student Fee Modified',
          module: 'Fees',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: student.branchId,
          details: `Updated fee for ${student.name} (${target.admission_no}): ${
            resolvedOverride ? 'Custom Override' : 'Class Structure Synced'
          } — Annual ₹${resolvedAnnualFee.toLocaleString('en-IN')}, Discount ₹${resolvedDiscountAmount.toLocaleString('en-IN')}.`,
        },
        client,
      );
      return {student, auditLog};
    });
  },

  async getFeeDetails(id: string, actor: ActorContext) {
    await ensureStudentParentColumns();
    await withTransaction(backfillStudentFeeStructureLinks);

    const stuRes = await pool.query(
      `SELECT ${STUDENT_RETURNING_COLS} FROM students WHERE id = $1`,
      [id],
    );
    const student = stuRes.rows[0];
    if (!student) throw new HttpError(404, 'Student not found');

    if (actor.role === 'parent') {
      const allowedIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        student.academicYear || (await getActiveAcademicSessionName(pool, actor)),
      );
      if (!allowedIds.includes(student.id) && student.id !== actor.parentStudentId) {
        throw new HttpError(403, 'Parents can only view their own child fee details.');
      }
    }
    if (actor.role === 'branch_head' && student.branchId !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only view student fees in their assigned branch.');
    }
    if (
      actor.role === 'teacher' &&
      (student.branchId !== actor.teacherScope.branchId ||
        student.className !== actor.teacherScope.className ||
        student.divisionName !== actor.teacherScope.divisionName)
    ) {
      throw new HttpError(403, 'Class Teacher can only view students in their assigned class.');
    }

    const [headsRes, structRes, txRes, branchSesRes] = await Promise.all([
      pool.query<{
        id: string;
        ownerId: string;
        name: string;
        frequency: string;
        isOptional: boolean;
        isActive: boolean;
        sortOrder: number;
        description: string;
      }>(
        `SELECT id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", sort_order AS "sortOrder", description
         FROM fee_heads
         ORDER BY sort_order ASC, created_at ASC, name ASC`,
      ),
      pool.query(
        `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", daycare_fee AS "daycareFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee", COALESCE(head_amounts, '{}'::jsonb) AS "headAmounts"
         FROM fee_structures
         WHERE id = $1
            OR (branch_id = $2 AND LOWER(TRIM(class_name)) = LOWER(TRIM($3)))
         ORDER BY CASE WHEN id = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [student.feeStructureId || '', student.branchId, student.className],
      ),
      pool.query(
        `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", COALESCE(academic_year, '') AS "academicYear", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl", COALESCE(forwarded_to_parent, TRUE) AS "forwardedToParent", forwarded_at::text AS "forwardedAt"
         FROM fee_transactions
         WHERE student_id = $1
         ORDER BY date DESC, created_at DESC`,
        [id],
      ),
      pool.query<{
        startDate: string | null;
        endDate: string | null;
      }>(
        `SELECT s.start_date AS "startDate", s.end_date AS "endDate"
         FROM branches b
         LEFT JOIN academic_sessions s
           ON LOWER(TRIM(s.name)) = LOWER(TRIM(COALESCE(NULLIF($2, ''), b.academic_year)))
         WHERE b.id = $1
         LIMIT 1`,
        [student.branchId, student.academicYear || ''],
      ),
    ]);

    const sesRow = branchSesRes.rows[0];
    const sessionEndDate = sesRow?.endDate || '2027-03-31';
    const endYrMatch = /^(\d{4})-/.exec(sessionEndDate);
    const defaultStartYear = (endYrMatch ? Number(endYrMatch[1]) : 2027) - 1;
    const sessionStartDate = sesRow?.startDate || `${defaultStartYear}-04-01`;
    const startMatch = /^(\d{4})-(\d{2})/.exec(sessionStartDate);
    const startYear = startMatch ? Number(startMatch[1]) : defaultStartYear;
    const startMonth = startMatch ? Number(startMatch[2]) : 4;
    const term1Year = startMonth >= 11 ? startYear + 1 : startYear;
    const term1EndDate = `${term1Year}-10-31`;
    const term2StartDate = `${term1Year}-11-01`;

    const splitTerm = (total: number) => {
      const safe = Math.max(0, Math.round(Number(total) || 0));
      const term1 = Math.ceil(safe / 2);
      return {term1, term2: Math.max(0, safe - term1)};
    };

    const feeHeads = headsRes.rows;
    const activeHeads = feeHeads.filter((h) => h.isActive);
    const feeStructure = structRes.rows[0]
      ? {
          ...structRes.rows[0],
          headAmounts: getStructureHeadAmountsMap(structRes.rows[0]),
        }
      : null;

    const customHeadAmounts: Record<string, number> =
      student.feeOverride &&
      student.feeHeadAmounts &&
      Object.keys(student.feeHeadAmounts).length > 0
        ? student.feeHeadAmounts
        : {};
    const customHeadDiscounts: Record<string, FeeHeadDiscountRule> =
      student.feeHeadDiscounts && typeof student.feeHeadDiscounts === 'object'
        ? student.feeHeadDiscounts
        : {};

    const headBreakdown = activeHeads.map((head) => {
      const classAmount = feeStructure
        ? Math.max(0, Math.round(Number(feeStructure.headAmounts?.[head.id]) || 0))
        : 0;
      const studentAmount =
        Object.keys(customHeadAmounts).length > 0
          ? Math.max(0, Math.round(Number(customHeadAmounts[head.id]) || 0))
          : classAmount;
      const rule = customHeadDiscounts[head.id];
      const discountRupees = computeHeadDiscountRupees(studentAmount, rule);
      const netAmount = Math.max(0, studentAmount - discountRupees);
      const grossSplit = head.frequency === 'Term' ? splitTerm(studentAmount) : null;
      const netSplit = head.frequency === 'Term' ? splitTerm(netAmount) : null;
      return {
        headId: head.id,
        name: head.name,
        frequency: head.frequency,
        isOptional: head.isOptional,
        classAmount,
        studentAmount,
        discountType: rule?.type ?? 'fixed',
        discountValue: rule?.value ?? 0,
        discountRupees,
        netAmount,
        termSplit:
          grossSplit && netSplit
            ? {
                term1Gross: grossSplit.term1,
                term2Gross: grossSplit.term2,
                term1Net: netSplit.term1,
                term2Net: netSplit.term2,
                term1EndDate,
                term2StartDate,
                term2EndDate: sessionEndDate,
              }
            : null,
      };
    });

    const netPayable = Math.max(
      0,
      Number(student.annualFee || 0) - Number(student.discountAmount || 0),
    );
    const pendingBalance = Math.max(0, netPayable - Number(student.paidAmount || 0));

    return {
      student,
      feeStructure,
      feeHeads,
      transactions: txRes.rows,
      summary: {
        grossAnnualFee: Number(student.annualFee || 0),
        totalDiscount: Number(student.discountAmount || 0),
        netPayable,
        paidAmount: Number(student.paidAmount || 0),
        pendingBalance,
        headBreakdown,
      },
    };
  },

  async remove(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        name: string;
        admission_no: string;
        academic_year: string;
      }>(
        `SELECT branch_id, name, admission_no, COALESCE(NULLIF(TRIM(academic_year), ''), '2026-27') AS academic_year
         FROM students WHERE id = $1`,
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Student not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only delete students in their branch.');
      }
      await Promise.all([
        client.query('DELETE FROM attendance_records WHERE student_id = $1 AND academic_year = $2', [
          id,
          target.academic_year,
        ]),
        client.query('DELETE FROM fee_transactions WHERE student_id = $1 AND academic_year = $2', [
          id,
          target.academic_year,
        ]),
        client.query('DELETE FROM student_documents WHERE student_id = $1 AND academic_year = $2', [
          id,
          target.academic_year,
        ]),
        client.query(
          'UPDATE daycare_children SET student_id = NULL WHERE student_id = $1 AND academic_year = $2',
          [id, target.academic_year],
        ),
        client.query(
          'UPDATE diary_entries SET student_id = NULL WHERE student_id = $1 AND academic_year = $2',
          [id, target.academic_year],
        ),
      ]);
      await client.query('DELETE FROM students WHERE id = $1 AND academic_year = $2', [
        id,
        target.academic_year,
      ]);
      const auditLog = await auditRepository.append(
        {
          action: 'Student Deleted',
          module: 'Admissions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Removed student ${target.name} (${target.admission_no}).`,
        },
        client,
      );
      return {id, auditLog};
    });
  },

  async dryRunBulk(input: z.infer<typeof bulkDryRunStudentsSchema>, actor: ActorContext) {
    const client = await pool.connect();
    try {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      const ctx = await loadBulkContextData(client, activeSession);
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

      const existingDobKeys = new Map<string, string>();
      for (const s of ctx.existingStudents) {
        const k = `${s.branch_id}::${s.name.trim().toLowerCase()}::${s.dob.trim()}`;
        existingDobKeys.set(k, s.admission_no);
      }
      const seenBatchKeys = new Map<string, number>();

      const results = input.rows.map((row) => {
        const errors: string[] = [];
        const name = (row.name || '').trim();
        const dob = (row.dob || '').trim();
        const genderRaw = (row.gender || '').trim().toLowerCase();
        const classNameInput = (row.className || '').trim();
        const rawDivInput = (row.divisionName || '').trim();
        const divisionName =
          rawDivInput.toLowerCase() === 'no division' ? '' : rawDivInput;
        const parentName = (row.parentName || '').trim();
        const parentPhone = (row.parentPhone || '').trim();
        const parentEmail = (row.parentEmail || '').trim().toLowerCase();
        const secondaryParentEmail = (row.secondaryParentEmail || '').trim().toLowerCase();
        const dueDate = (row.dueDate || '').trim() || '2027-03-31';

        // Match branch by ID or branchInput name/code
        let matchedBranch = row.branchId ? ctx.branchMap.get(row.branchId) : undefined;
        if (!matchedBranch && row.branchInput) {
          const bNorm = row.branchInput.trim().toLowerCase();
          matchedBranch = ctx.branches.find(
            (b) =>
              b.id.toLowerCase() === bNorm ||
              b.code.toLowerCase() === bNorm ||
              b.name.toLowerCase() === bNorm,
          );
        }

        if (!name) {
          errors.push('Missing mandatory field: Student Full Name');
        } else if (name.length < 2) {
          errors.push('Student Full Name must be at least 2 characters');
        }

        if (!dob) {
          errors.push('Missing mandatory field: Date of Birth (YYYY-MM-DD)');
        } else if (!dateRegex.test(dob)) {
          errors.push('Date of Birth must be in YYYY-MM-DD format');
        }

        let gender: 'Female' | 'Male' | 'Other' = 'Female';
        if (!genderRaw) {
          errors.push('Missing mandatory field: Gender (Female, Male, or Other)');
        } else if (genderRaw === 'female' || genderRaw === 'f' || genderRaw === 'girl') {
          gender = 'Female';
        } else if (genderRaw === 'male' || genderRaw === 'm' || genderRaw === 'boy') {
          gender = 'Male';
        } else if (genderRaw === 'other') {
          gender = 'Other';
        } else {
          errors.push(`Invalid Gender "${row.gender}" (must be Female, Male, or Other)`);
        }

        if (!matchedBranch) {
          errors.push(
            `Missing or unknown Branch "${row.branchInput || row.branchId || 'blank'}"`,
          );
        } else if (actor.role === 'branch_head' && matchedBranch.id !== actor.assignedBranchId) {
          errors.push('Branch Head can only upload students in their assigned branch');
        }

        let resolvedClass = classNameInput;
        let resolvedDivision = divisionName;
        if (!classNameInput) {
          errors.push('Missing mandatory field: Class');
        } else if (matchedBranch) {
          const branchDivs = ctx.divisions.filter((d) => d.branch_id === matchedBranch.id);
          if (branchDivs.length > 0) {
            const classMatches = branchDivs.filter(
              (d) => d.class_name.trim().toLowerCase() === classNameInput.toLowerCase(),
            );
            if (classMatches.length > 0) {
              resolvedClass = classMatches[0].class_name;
              const configuredDivs = classMatches
                .map((d) =>
                  d.division_name.trim().toLowerCase() === 'no division'
                    ? ''
                    : d.division_name.trim(),
                )
                .filter(Boolean);
              if (configuredDivs.length > 0) {
                if (!divisionName) {
                  errors.push(
                    `Missing Division for ${resolvedClass} (available: ${configuredDivs.join(', ')})`,
                  );
                } else {
                  const divMatch = configuredDivs.find(
                    (dv) => dv.toLowerCase() === divisionName.toLowerCase(),
                  );
                  if (!divMatch) {
                    errors.push(
                      `Division "${divisionName}" not found in ${resolvedClass} (available: ${configuredDivs.join(', ')})`,
                    );
                  } else {
                    resolvedDivision = divMatch;
                  }
                }
              } else {
                resolvedDivision = '';
              }
            }
          }
        }

        if (!parentName) {
          errors.push('Missing mandatory field: Primary Parent Name');
        } else if (parentName.length < 2) {
          errors.push('Primary Parent Name must be at least 2 characters');
        }

        if (!parentPhone) {
          errors.push('Missing mandatory field: Primary Mobile');
        } else if (parentPhone.length < 5) {
          errors.push('Primary Mobile must be at least 5 digits');
        }

        if (!parentEmail) {
          errors.push('Missing mandatory field: Primary Email');
        } else if (!emailRegex.test(parentEmail)) {
          errors.push(`Invalid Primary Email "${row.parentEmail}"`);
        }

        if (secondaryParentEmail && !emailRegex.test(secondaryParentEmail)) {
          errors.push(`Invalid Secondary Email "${row.secondaryParentEmail}"`);
        }

        let annualFee = 0;
        const matchedStructTotal =
          matchedBranch && resolvedClass
            ? ctx.structureTotalMap.get(`${matchedBranch.id}::${resolvedClass.toLowerCase()}`)
            : undefined;
        const annualFeeText = String(row.annualFeeRaw ?? '').trim().replace(/,/g, '');
        if (matchedStructTotal !== undefined) {
          annualFee = matchedStructTotal;
        } else if (annualFeeText !== '') {
          const num = Number(annualFeeText);
          if (Number.isNaN(num) || num < 0) {
            errors.push('Annual Fee must be a valid non-negative number');
          } else {
            annualFee = num;
          }
        }

        let discountAmount = 0;
        const discountText = String(row.discountRaw ?? '').trim().replace(/,/g, '');
        if (discountText !== '') {
          const dNum = Number(discountText);
          if (Number.isNaN(dNum) || dNum < 0) {
            errors.push('Discount must be a valid non-negative number');
          } else {
            discountAmount = dNum;
          }
        }

        if (dueDate && !dateRegex.test(dueDate)) {
          errors.push('Due Date must be in YYYY-MM-DD format');
        }

        if (matchedBranch && name && dob && dateRegex.test(dob)) {
          const dupKey = `${matchedBranch.id}::${name.toLowerCase()}::${dob}`;
          const existingAdmNo = existingDobKeys.get(dupKey);
          if (existingAdmNo) {
            errors.push(`Student already enrolled (${existingAdmNo})`);
          } else if (seenBatchKeys.has(dupKey)) {
            errors.push(`Duplicate entry in Excel (also at Row #${seenBatchKeys.get(dupKey)})`);
          } else {
            seenBatchKeys.set(dupKey, row.rowNum);
          }
        }

        const isValid = errors.length === 0;
        const predictedAdmissionNo =
          isValid && matchedBranch
            ? ctx.allocateAdmissionNo(matchedBranch.id, matchedBranch.receipt_prefix)
            : '';

        const normalizeRel = (v: string): 'Father' | 'Mother' | 'Guardian' | '' => {
          const n = v.trim().toLowerCase();
          if (n === 'father' || n === 'dad') return 'Father';
          if (n === 'mother' || n === 'mom') return 'Mother';
          if (n === 'guardian') return 'Guardian';
          return '';
        };

        return {
          rowKey: row.rowKey,
          sheetName: row.sheetName || '',
          rowNum: row.rowNum,
          valid: isValid,
          errors,
          predictedAdmissionNo,
          resolved: {
            name,
            dob,
            gender,
            branchId: matchedBranch?.id || '',
            branchName: matchedBranch?.name || row.branchInput || '—',
            className: resolvedClass,
            divisionName: resolvedDivision,
            parentName,
            parentRelation: normalizeRel(row.parentRelation || ''),
            parentPhone,
            parentEmail,
            secondaryParentName: (row.secondaryParentName || '').trim(),
            secondaryParentRelation: normalizeRel(row.secondaryParentRelation || ''),
            secondaryParentPhone: (row.secondaryParentPhone || '').trim(),
            secondaryParentEmail,
            address: (row.address || '').trim() || 'Pune',
            bloodGroup: (row.bloodGroup || '').trim() || 'O+',
            medicalNotes: (row.medicalNotes || '').trim() || 'No known allergies.',
            annualFee,
            discountAmount,
            dueDate,
          },
        };
      });

      const validCount = results.filter((r) => r.valid).length;
      return {
        totalCount: results.length,
        validCount,
        errorCount: results.length - validCount,
        results,
      };
    } finally {
      client.release();
    }
  },

  async bulkCreate(input: z.infer<typeof bulkStudentsSchema>, actor: ActorContext) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);
      const ctx = await loadBulkContextData(client, activeSession);

      const createdStudents = [];
      const baseTs = Date.now();
      for (let i = 0; i < input.rows.length; i += 1) {
        const row = input.rows[i];
        const branch = ctx.branchMap.get(row.branchId);
        if (!branch) {
          throw new HttpError(400, `Row ${i + 1}: Unknown branch ID "${row.branchId}".`);
        }
        if (actor.role === 'branch_head' && row.branchId !== actor.assignedBranchId) {
          throw new HttpError(403, 'Branch Head can only bulk upload students in their assigned branch.');
        }

        const id = sanitizeId(`stu-${baseTs}-${i}-${Math.floor(Math.random() * 900 + 100)}`);
        const admissionNo = ctx.allocateAdmissionNo(row.branchId, branch.receipt_prefix);
        const matchedFs = ctx.structureMap.get(
          `${row.branchId}::${row.className.trim().toLowerCase()}`,
        );
        const structFee = matchedFs?.total ?? 0;
        const hasManualFee =
          typeof row.annualFee === 'number' && !Number.isNaN(row.annualFee);
        const annualFee = matchedFs
          ? structFee
          : hasManualFee
            ? Math.round(row.annualFee as number)
            : 0;
        const feeStructureId = matchedFs?.id ?? null;
        const feeOverride = false;

        const inserted = await client.query(
          `INSERT INTO students (id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name, academic_year, parent_name, parent_relation, parent_phone, parent_email, secondary_parent_name, secondary_parent_relation, secondary_parent_phone, secondary_parent_email, address, blood_group, medical_notes, fee_structure_id, fee_override, annual_fee, discount_amount, paid_amount, due_date, status)
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,0,$25,'Active')
           RETURNING ${STUDENT_RETURNING_COLS}`,
          [
            id,
            admissionNo,
            clampStr(row.name, 80),
            clampStr(row.dob, 20),
            row.gender,
            row.branchId,
            clampStr(row.className, 32),
            clampStr(row.divisionName || '', 32),
            branch.academic_year || activeSession,
            clampStr(row.parentName, 80),
            clampStr(row.parentRelation || '', 24),
            clampStr(row.parentPhone, 24),
            clampStr(row.parentEmail, 160),
            clampStr(row.secondaryParentName || '', 80),
            clampStr(row.secondaryParentRelation || '', 24),
            clampStr(row.secondaryParentPhone || '', 24),
            clampStr(row.secondaryParentEmail || '', 160),
            clampStr(row.address || 'Pune', 240),
            clampStr(row.bloodGroup || 'O+', 16),
            clampStr(row.medicalNotes || 'No known allergies.', 400),
            feeStructureId,
            feeOverride,
            annualFee,
            row.discountAmount ?? 0,
            clampStr(row.dueDate || '2027-03-31', 20),
          ],
        );
        createdStudents.push(inserted.rows[0]);
      }

      const uniqueBranchIds = Array.from(new Set(input.rows.map((r) => r.branchId)));
      const auditBranchId = uniqueBranchIds.length === 1 ? uniqueBranchIds[0] : 'ALL';
      const auditLog = await auditRepository.append(
        {
          action: 'Bulk Student Excel Upload',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: auditBranchId,
          details: `Bulk uploaded ${createdStudents.length} student(s) via Excel sheet.`,
        },
        client,
      );

      return {
        createdCount: createdStudents.length,
        students: createdStudents,
        auditLog,
      };
    });
  },

  async buildBulkTemplate(
    actor: ActorContext,
    requestedBranchId?: string,
  ): Promise<{buffer: Buffer; filename: string}> {
    const branchRes = await pool.query<{id: string; name: string; code: string}>(
      'SELECT id, name, code FROM branches ORDER BY created_at ASC, name ASC',
    );
    const effectiveBranchId =
      actor.role === 'branch_head' ? actor.assignedBranchId : requestedBranchId;

    const targetBranch = effectiveBranchId
      ? branchRes.rows.find((b) => b.id === effectiveBranchId)
      : branchRes.rows[0];

    if (!targetBranch) {
      throw new HttpError(404, 'Branch not found for Excel template');
    }

    const [divRes, allClassRes, allDivRes] = await Promise.all([
      pool.query<{className: string; divisionName: string}>(
        `SELECT class_name AS "className", COALESCE(division_name, '') AS "divisionName"
         FROM class_divisions
         WHERE branch_id = $1
         ORDER BY created_at ASC`,
        [targetBranch.id],
      ),
      pool.query<{class_name: string}>(
        "SELECT DISTINCT class_name FROM class_divisions WHERE class_name <> '' ORDER BY class_name ASC",
      ),
      pool.query<{division_name: string}>(
        "SELECT DISTINCT division_name FROM class_divisions WHERE division_name <> '' ORDER BY division_name ASC",
      ),
    ]);

    const CLASS_ORDER = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG'];
    const dedupMap = new Map<string, {className: string; divisionName: string}>();
    for (const row of divRes.rows) {
      const cls = (row.className || '').trim();
      const rawDiv = (row.divisionName || '').trim();
      const div = rawDiv.toLowerCase() === 'no division' ? '' : rawDiv;
      if (!cls) continue;
      const key = `${cls.toLowerCase()}::${div.toLowerCase()}`;
      if (!dedupMap.has(key)) {
        dedupMap.set(key, {className: cls, divisionName: div});
      }
    }

    const configuredTabs = Array.from(dedupMap.values()).sort((a, b) => {
      const ia = CLASS_ORDER.indexOf(a.className);
      const ib = CLASS_ORDER.indexOf(b.className);
      if (ia !== -1 && ib !== -1 && ia !== ib) return ia - ib;
      if (ia !== -1 && ib === -1) return -1;
      if (ia === -1 && ib !== -1) return 1;
      const clsCmp = a.className.localeCompare(b.className);
      if (clsCmp !== 0) return clsCmp;
      if (!a.divisionName && b.divisionName) return -1;
      if (a.divisionName && !b.divisionName) return 1;
      return a.divisionName.localeCompare(b.divisionName);
    });

    const genderOptions = ['Female', 'Male', 'Other'];
    const relationOptions = ['Father', 'Mother', 'Guardian'];
    const bloodGroupOptions = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
    const classOptions = Array.from(
      new Set(['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG', ...allClassRes.rows.map((r) => r.class_name)]),
    );
    const divisionOptions = Array.from(
      new Set(['No Division', 'Division A', 'Division B', ...allDivRes.rows.map((r) => r.division_name)]),
    );

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sanskar ERP';
    wb.created = new Date();

    const usedSheetNames = new Set<string>(['options', 'sample guide']);
    const makeSheetName = (className: string, divisionName: string): string => {
      const clean = (str: string) => str.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim();
      const clsClean = clean(className) || 'Class';
      const divClean = clean(divisionName);
      let candidate = divClean ? `${clsClean} - ${divClean}` : clsClean;
      if (candidate.length > 31 && divClean) {
        const shortDiv = divClean.replace(/^Division\s+/i, 'Div ');
        candidate = `${clsClean} - ${shortDiv}`;
      }
      if (candidate.length > 31) {
        candidate = candidate.slice(0, 31).trim();
      }
      let finalName = candidate;
      let counter = 2;
      while (usedSheetNames.has(finalName.toLowerCase())) {
        const suffix = ` ${counter}`;
        finalName = `${candidate.slice(0, Math.max(1, 31 - suffix.length)).trim()}${suffix}`;
        counter += 1;
      }
      usedSheetNames.add(finalName.toLowerCase());
      return finalName;
    };

    const sheetMappings: Array<{
      sheetName: string;
      branchId: string;
      branchName: string;
      className: string;
      divisionName: string;
    }> = [];

    const studentColumns: Partial<ExcelJS.Column>[] = [
      {header: 'Student Full Name *', key: 'name', width: 24},
      {header: 'Date of Birth (YYYY-MM-DD) *', key: 'dob', width: 24},
      {header: 'Gender *', key: 'gender', width: 12},
      {header: 'Primary Parent Name *', key: 'parentName', width: 24},
      {header: 'Primary Relation', key: 'parentRelation', width: 16},
      {header: 'Primary Mobile *', key: 'parentPhone', width: 18},
      {header: 'Primary Email *', key: 'parentEmail', width: 28},
      {header: 'Secondary Parent Name', key: 'secondaryParentName', width: 22},
      {header: 'Secondary Relation', key: 'secondaryParentRelation', width: 18},
      {header: 'Secondary Mobile', key: 'secondaryParentPhone', width: 18},
      {header: 'Secondary Email', key: 'secondaryParentEmail', width: 26},
      {header: 'Blood Group', key: 'bloodGroup', width: 14},
      {header: 'Medical Notes', key: 'medicalNotes', width: 26},
      {header: 'Address', key: 'address', width: 28},
      {header: 'Annual Fee (Rs)', key: 'annualFee', width: 16},
      {header: 'Discount (Rs)', key: 'discountAmount', width: 14},
      {header: 'Due Date (YYYY-MM-DD)', key: 'dueDate', width: 22},
    ];

    const styleHeader = (ws: ExcelJS.Worksheet) => {
      const headerRow = ws.getRow(1);
      headerRow.font = {bold: true, size: 11, color: {argb: 'FF5B21B6'}};
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {argb: 'FFF5F3FF'},
      };
      headerRow.height = 24;
    };

    const genderFormula = `'Options'!$A$2:$A$${genderOptions.length + 1}`;
    const relationFormula = `'Options'!$B$2:$B$${relationOptions.length + 1}`;
    const bloodFormula = `'Options'!$C$2:$C$${bloodGroupOptions.length + 1}`;
    const classFormula = `'Options'!$D$2:$D$${classOptions.length + 1}`;
    const divisionFormula = `'Options'!$E$2:$E$${divisionOptions.length + 1}`;

    if (configuredTabs.length > 0) {
      for (const tab of configuredTabs) {
        const sheetName = makeSheetName(tab.className, tab.divisionName);
        const ws = wb.addWorksheet(sheetName, {
          views: [{state: 'frozen', ySplit: 1}],
        });
        ws.columns = studentColumns;
        styleHeader(ws);

        for (let r = 2; r <= 200; r += 1) {
          ws.getCell(`C${r}`).dataValidation = {
            type: 'list',
            allowBlank: false,
            formulae: [genderFormula],
            showErrorMessage: true,
            errorStyle: 'stop',
            errorTitle: 'Invalid Gender',
            error: 'Please select Female, Male, or Other.',
          };
          ws.getCell(`E${r}`).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [relationFormula],
          };
          ws.getCell(`I${r}`).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [relationFormula],
          };
          ws.getCell(`L${r}`).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [bloodFormula],
          };
        }

        sheetMappings.push({
          sheetName,
          branchId: targetBranch.id,
          branchName: targetBranch.name,
          className: tab.className,
          divisionName: tab.divisionName || 'No Division',
        });
      }
    } else {
      const wsFallback = wb.addWorksheet('Student Data', {
        views: [{state: 'frozen', ySplit: 1}],
      });
      wsFallback.columns = [
        studentColumns[0],
        studentColumns[1],
        studentColumns[2],
        {header: 'Class *', key: 'className', width: 16},
        {header: 'Division', key: 'divisionName', width: 16},
        ...studentColumns.slice(3),
      ];
      styleHeader(wsFallback);

      for (let r = 2; r <= 200; r += 1) {
        wsFallback.getCell(`C${r}`).dataValidation = {
          type: 'list',
          allowBlank: false,
          formulae: [genderFormula],
        };
        wsFallback.getCell(`D${r}`).dataValidation = {
          type: 'list',
          allowBlank: false,
          formulae: [classFormula],
        };
        wsFallback.getCell(`E${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [divisionFormula],
        };
        wsFallback.getCell(`G${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [relationFormula],
        };
        wsFallback.getCell(`K${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [relationFormula],
        };
        wsFallback.getCell(`N${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [bloodFormula],
        };
      }

      sheetMappings.push({
        sheetName: 'Student Data',
        branchId: targetBranch.id,
        branchName: targetBranch.name,
        className: '',
        divisionName: '',
      });
    }

    // Sample Guide sheet (for reference only — skipped automatically during upload)
    const wsSample = wb.addWorksheet('Sample Guide', {
      views: [{state: 'frozen', ySplit: 1}],
    });
    wsSample.columns = studentColumns;
    styleHeader(wsSample);
    wsSample.addRow({
      name: 'Aarav Kulkarni',
      dob: '2022-08-14',
      gender: 'Male',
      parentName: 'Rohan Kulkarni',
      parentRelation: 'Father',
      parentPhone: '+91 98220 11223',
      parentEmail: 'rohan.kulkarni@example.com',
      secondaryParentName: 'Sneha Kulkarni',
      secondaryParentRelation: 'Mother',
      secondaryParentPhone: '+91 98220 11224',
      secondaryParentEmail: 'sneha.kulkarni@example.com',
      bloodGroup: 'O+',
      medicalNotes: 'No known allergies.',
      address: 'Kothrud, Pune',
      annualFee: '',
      discountAmount: 0,
      dueDate: '2027-03-31',
    });
    wsSample.addRow({
      name: 'Ananya Deshmukh',
      dob: '2023-03-22',
      gender: 'Female',
      parentName: 'Pooja Deshmukh',
      parentRelation: 'Mother',
      parentPhone: '+91 98230 44556',
      parentEmail: 'pooja.deshmukh@example.com',
      secondaryParentName: '',
      secondaryParentRelation: '',
      secondaryParentPhone: '',
      secondaryParentEmail: '',
      bloodGroup: 'B+',
      medicalNotes: 'Mild peanut sensitivity',
      address: 'Baner, Pune',
      annualFee: 45000,
      discountAmount: 2000,
      dueDate: '2027-03-31',
    });

    const wsOptions = wb.addWorksheet('Options');
    wsOptions.columns = [
      {header: 'Gender', key: 'gender', width: 12},
      {header: 'Relation', key: 'rel', width: 14},
      {header: 'Blood Group', key: 'blood', width: 14},
      {header: 'Class', key: 'cls', width: 16},
      {header: 'Division', key: 'div', width: 18},
      {header: 'Sheet Name', key: 'sheetName', width: 26},
      {header: 'Branch ID', key: 'branchId', width: 20},
      {header: 'Branch Name', key: 'branchName', width: 24},
      {header: 'Sheet Class', key: 'sheetClass', width: 16},
      {header: 'Sheet Division', key: 'sheetDiv', width: 18},
      {header: 'Field Notes', key: 'note', width: 70},
    ];

    const optHeader = wsOptions.getRow(1);
    optHeader.font = {bold: true, color: {argb: 'FF065F46'}};
    optHeader.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFECFDF5'},
    };

    const notes = [
      `Selected Branch: ${targetBranch.name} (${targetBranch.code}). Each class/division created in Classes has its own sheet tab.`,
      'Enter student rows starting at Row 2 inside the corresponding Class & Division tab.',
      'Admission No is auto-generated by the system per branch when uploading.',
      'Date of Birth & Due Date: Enter as YYYY-MM-DD (e.g. 2022-08-14) or DD/MM/YYYY.',
      'Annual Fee (Rs): Leave blank to automatically apply the Fee Structure configured for that Branch & Class.',
      'Sample Guide & Options tabs are for reference only and are automatically skipped during upload.',
    ];

    const maxRows = Math.max(
      genderOptions.length,
      relationOptions.length,
      bloodGroupOptions.length,
      classOptions.length,
      divisionOptions.length,
      sheetMappings.length,
      notes.length,
    );
    for (let i = 0; i < maxRows; i += 1) {
      wsOptions.addRow({
        gender: genderOptions[i] || '',
        rel: relationOptions[i] || '',
        blood: bloodGroupOptions[i] || '',
        cls: classOptions[i] || '',
        div: divisionOptions[i] || '',
        sheetName: sheetMappings[i]?.sheetName || '',
        branchId: sheetMappings[i]?.branchId || '',
        branchName: sheetMappings[i]?.branchName || '',
        sheetClass: sheetMappings[i]?.className || '',
        sheetDiv: sheetMappings[i]?.divisionName || '',
        note: notes[i] || '',
      });
    }

    const safeCode = (targetBranch.code || 'BRANCH').replace(/[^A-Za-z0-9-_]/g, '');
    const out = await wb.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(out),
      filename: `Sanskar_${safeCode}_Students_Bulk_Template.xlsx`,
    };
  },

  async updatePhoto(
    id: string,
    input: z.infer<typeof updateStudentPhotoSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const curRes = await client.query<{
        id: string;
        name: string;
        admission_no: string;
        branch_id: string;
        photo_url: string | null;
      }>('SELECT id, name, admission_no, branch_id, photo_url FROM students WHERE id = $1', [id]);
      const existing = curRes.rows[0];
      if (!existing) throw new HttpError(404, 'Student not found');

      if (actor.role === 'parent') {
        if (actor.parentStudentId !== existing.id) {
          throw new HttpError(403, 'Parents can only update photo for their own enrolled child.');
        }
      } else if (actor.role === 'branch_head') {
        if (existing.branch_id !== actor.assignedBranchId) {
          throw new HttpError(403, 'Branch Head can only update students in their assigned branch.');
        }
      } else if (actor.role === 'teacher') {
        throw new HttpError(403, 'Class Teacher cannot modify student photos.');
      }

      let nextPhotoUrl: string | null = existing.photo_url;
      if (input.dataUrl === null) {
        nextPhotoUrl = null;
      } else if (input.dataUrl) {
        const saved = storageService.saveBase64File({
          category: 'images',
          folder: 'students',
          fileName: `${existing.admission_no}-photo`,
          dataUrl: input.dataUrl,
        });
        nextPhotoUrl = saved.url;
      }

      const updRes = await client.query(
        `UPDATE students SET photo_url = $1 WHERE id = $2 RETURNING ${STUDENT_RETURNING_COLS}`,
        [nextPhotoUrl, id],
      );
      const student = updRes.rows[0];

      if (
        existing.photo_url &&
        existing.photo_url !== nextPhotoUrl &&
        existing.photo_url.startsWith('/api/storage/')
      ) {
        storageService.deleteByUrl(existing.photo_url);
      }

      const auditLog = await auditRepository.append(
        {
          action: nextPhotoUrl ? 'Student Photo Updated' : 'Student Photo Removed',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.branch_id,
          details: `${actor.name} (${actor.roleLabel}) ${nextPhotoUrl ? 'updated' : 'removed'} photo for ${existing.name} (${existing.admission_no}).`,
        },
        client,
      );

      return {student, auditLog};
    });
  },

  async updateParentProfile(
    id: string,
    input: z.infer<typeof updateParentProfileSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const curRes = await client.query<{
        id: string;
        name: string;
        admission_no: string;
        branch_id: string;
        academic_year: string;
        address: string;
        parent_photo_url: string | null;
        secondary_parent_photo_url: string | null;
      }>(
        `SELECT id, name, admission_no, branch_id, COALESCE(academic_year, '') AS academic_year,
                COALESCE(address, '') AS address,
                parent_photo_url, secondary_parent_photo_url
         FROM students WHERE id = $1`,
        [id],
      );
      const existing = curRes.rows[0];
      if (!existing) throw new HttpError(404, 'Student not found');

      if (actor.role === 'parent') {
        const activeSession = existing.academic_year || (await getActiveAcademicSessionName(client, actor));
        const allowedIds = await resolveParentStudentIdsForSession(
          client,
          actor.parentStudentId,
          activeSession,
        );
        if (!allowedIds.includes(existing.id) && existing.id !== actor.parentStudentId) {
          throw new HttpError(403, 'Parents can only update parent profile for their own enrolled child.');
        }
      } else if (actor.role === 'branch_head') {
        if (existing.branch_id !== actor.assignedBranchId) {
          throw new HttpError(403, 'Branch Head can only update students in their assigned branch.');
        }
      } else if (actor.role === 'teacher' || actor.role === 'owner') {
        throw new HttpError(403, 'You do not have permission to edit parent profiles.');
      }

      const filesToDelete: string[] = [];
      const resolvePhoto = (
        currentUrl: string | null,
        incoming: string | null | undefined,
        fileStem: string,
      ): string | null => {
        if (incoming === undefined) return currentUrl;
        if (incoming === null || incoming.trim() === '') {
          if (currentUrl && currentUrl.startsWith('/api/storage/')) {
            filesToDelete.push(currentUrl);
          }
          return null;
        }
        const trimmed = incoming.trim();
        if (trimmed.startsWith('data:')) {
          const saved = storageService.saveBase64File({
            category: 'images',
            folder: 'profiles',
            fileName: fileStem,
            dataUrl: trimmed,
          });
          if (currentUrl && currentUrl !== saved.url && currentUrl.startsWith('/api/storage/')) {
            filesToDelete.push(currentUrl);
          }
          return saved.url;
        }
        if (trimmed.startsWith('/api/storage/')) {
          return trimmed;
        }
        throw new HttpError(400, 'Invalid parent photo payload.');
      };

      const isBoth = input.parentMode === 'both';
      const nextPrimaryPhoto = resolvePhoto(
        existing.parent_photo_url,
        input.parentPhotoDataUrl,
        `${existing.admission_no}-parent-primary`,
      );
      const nextSecondaryPhoto = isBoth
        ? resolvePhoto(
            existing.secondary_parent_photo_url,
            input.secondaryParentPhotoDataUrl,
            `${existing.admission_no}-parent-secondary`,
          )
        : resolvePhoto(existing.secondary_parent_photo_url, null, `${existing.admission_no}-parent-secondary`);

      const nextAddress = input.address.trim() || existing.address || 'Pune';
      const updRes = await client.query(
        `UPDATE students
         SET parent_name = $1,
             parent_relation = $2,
             parent_phone = $3,
             parent_email = $4,
             parent_occupation = $5,
             parent_photo_url = $6,
             secondary_parent_name = $7,
             secondary_parent_relation = $8,
             secondary_parent_phone = $9,
             secondary_parent_email = $10,
             secondary_parent_occupation = $11,
             secondary_parent_photo_url = $12,
             address = $13
         WHERE id = $14
         RETURNING ${STUDENT_RETURNING_COLS}`,
        [
          clampStr(input.parentName, 80),
          clampStr(input.parentRelation || '', 24),
          clampStr(input.parentPhone, 24),
          clampStr(input.parentEmail, 160),
          clampStr(input.parentOccupation || '', 120),
          nextPrimaryPhoto,
          isBoth ? clampStr(input.secondaryParentName, 80) : '',
          isBoth ? clampStr(input.secondaryParentRelation || '', 24) : '',
          isBoth ? clampStr(input.secondaryParentPhone || '', 24) : '',
          isBoth ? clampStr(input.secondaryParentEmail || '', 160) : '',
          isBoth ? clampStr(input.secondaryParentOccupation || '', 120) : '',
          nextSecondaryPhoto,
          clampStr(nextAddress, 240),
          id,
        ],
      );
      const student = updRes.rows[0];

      for (const oldUrl of filesToDelete) {
        storageService.deleteByUrl(oldUrl);
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Parent Profile Updated',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.branch_id,
          details: `${actor.name} (${actor.roleLabel}) updated ${isBoth ? 'both parents' : 'single parent'} profile for ${existing.name} (${existing.admission_no}).`,
        },
        client,
      );

      return {student, auditLog};
    });
  },

  async promote(
    id: string,
    input: z.infer<typeof promoteStudentSchema>,
    actor: ActorContext,
  ) {
    await ensureStudentParentColumns();
    return withTransaction(async (client) => {
      const curRes = await client.query<{
        id: string;
        owner_id: string;
        name: string;
        dob: string;
        gender: string;
        admission_no: string;
        branch_id: string;
        class_name: string;
        division_name: string;
        parent_name: string;
        parent_relation: string;
        parent_phone: string;
        parent_email: string;
        parent_occupation: string;
        parent_photo_url: string | null;
        secondary_parent_name: string;
        secondary_parent_relation: string;
        secondary_parent_phone: string;
        secondary_parent_email: string;
        secondary_parent_occupation: string;
        secondary_parent_photo_url: string | null;
        address: string;
        blood_group: string;
        medical_notes: string;
        photo_url: string | null;
        academic_year: string | null;
        annual_fee: number;
        paid_amount: number;
        promotion_history: unknown[] | null;
        promoted_to_session: string;
      }>(
        `SELECT id, owner_id, name, dob, gender, admission_no, branch_id, class_name, division_name,
                parent_name, COALESCE(parent_relation, '') AS parent_relation, parent_phone, parent_email,
                COALESCE(parent_occupation, '') AS parent_occupation,
                parent_photo_url,
                COALESCE(secondary_parent_name, '') AS secondary_parent_name,
                COALESCE(secondary_parent_relation, '') AS secondary_parent_relation,
                COALESCE(secondary_parent_phone, '') AS secondary_parent_phone,
                COALESCE(secondary_parent_email, '') AS secondary_parent_email,
                COALESCE(secondary_parent_occupation, '') AS secondary_parent_occupation,
                secondary_parent_photo_url,
                address, blood_group, medical_notes, photo_url, academic_year,
                annual_fee, paid_amount, COALESCE(promotion_history, '[]'::jsonb) AS promotion_history,
                COALESCE(promoted_to_session, '') AS promoted_to_session
         FROM students WHERE id = $1
         ORDER BY created_at DESC LIMIT 1`,
        [id],
      );
      const existing = curRes.rows[0];
      if (!existing) throw new HttpError(404, 'Student not found');

      if (
        actor.role === 'branch_head' &&
        (existing.branch_id !== actor.assignedBranchId || input.branchId !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          'Branch Head can only promote students within their assigned branch.',
        );
      }

      const [branchRes, sessionRes] = await Promise.all([
        client.query<{id: string; academic_year: string}>(
          'SELECT id, academic_year FROM branches WHERE id = $1 LIMIT 1',
          [existing.branch_id],
        ),
        client.query<{name: string; end_date: string}>(
          'SELECT name, end_date FROM academic_sessions WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 1',
          [input.academicYear],
        ),
      ]);

      const prevSession =
        existing.academic_year?.trim() || branchRes.rows[0]?.academic_year || '2026-27';
      const targetAcademicYear = sessionRes.rows[0]?.name || clampStr(input.academicYear, 32);
      const targetDueDate =
        input.dueDate?.trim() || sessionRes.rows[0]?.end_date || '2028-03-31';

      if (targetAcademicYear.toLowerCase() === prevSession.toLowerCase()) {
        throw new HttpError(400, 'Target academic session must be a forward session.');
      }

      await ensurePartitionsForSession(client, targetAcademicYear);

      const alreadyPromotedRes = await client.query<{id: string}>(
        `SELECT id FROM students
         WHERE academic_year = $1
           AND (promoted_from_student_id = $2 OR LOWER(admission_no) = LOWER($3))
         LIMIT 1`,
        [targetAcademicYear, existing.id, existing.admission_no],
      );
      if (
        alreadyPromotedRes.rows[0] ||
        existing.promoted_to_session.trim().toLowerCase() === targetAcademicYear.toLowerCase()
      ) {
        throw new HttpError(
          409,
          `${existing.name} (${existing.admission_no}) has already been promoted to ${targetAcademicYear}.`,
        );
      }

      const mappedStruct = await findStructureForBranchClass(
        client,
        input.branchId,
        input.className,
      );
      const nextAnnualFee = mappedStruct ? mappedStruct.total : 0;

      const prevHistory = Array.isArray(existing.promotion_history)
        ? existing.promotion_history
        : [];
      const historyEntry = {
        id: sanitizeId(`promo-${Date.now()}`),
        fromAcademicYear: prevSession,
        toAcademicYear: targetAcademicYear,
        fromClass: existing.class_name,
        toClass: clampStr(input.className, 32),
        fromDivision: existing.division_name || '',
        toDivision: clampStr(input.divisionName || '', 32),
        previousAnnualFee: Number(existing.annual_fee || 0),
        previousPaidAmount: Number(existing.paid_amount || 0),
        newAnnualFee: nextAnnualFee,
        promotedAt: new Date().toISOString(),
        promotedBy: actor.name,
        remarks: clampStr(input.remarks || 'Promoted to next class', 240),
      };
      const nextHistory = [historyEntry, ...prevHistory];

      // Mark source session enrollment as promoted WITHOUT mutating its class, fee ledger, receipts, or attendance partition!
      await client.query(
        `UPDATE students
         SET promoted_to_session = $1
         WHERE id = $2 AND academic_year = $3`,
        [targetAcademicYear, existing.id, prevSession],
      );

      const newStudentId = sanitizeId(`stu-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
      const insRes = await client.query(
        `INSERT INTO students (
           id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name,
           parent_name, parent_relation, parent_phone, parent_email, parent_occupation, parent_photo_url,
           secondary_parent_name, secondary_parent_relation, secondary_parent_phone,
           secondary_parent_email, secondary_parent_occupation, secondary_parent_photo_url,
           address, blood_group, medical_notes, photo_url,
           fee_structure_id, fee_override, fee_head_amounts, fee_head_discounts,
           annual_fee, discount_amount, paid_amount, due_date, status,
           academic_year, promotion_history, promoted_from_student_id, promoted_to_session
         )
         VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,
           $10,$11,$12,$13,$14,$15,
           $16,$17,$18,$19,$20,$21,
           $22,$23,$24,$25,
           $26,FALSE,'{}'::jsonb,'{}'::jsonb,
           $27,0,0,$28,'Active',
           $29,$30::jsonb,$31,''
         )
         RETURNING ${STUDENT_RETURNING_COLS}`,
        [
          newStudentId,
          existing.owner_id || 'demo-owner',
          existing.admission_no,
          existing.name,
          existing.dob,
          existing.gender,
          input.branchId,
          clampStr(input.className, 32),
          clampStr(input.divisionName || '', 32),
          existing.parent_name,
          existing.parent_relation || '',
          existing.parent_phone,
          existing.parent_email,
          existing.parent_occupation || '',
          existing.parent_photo_url || null,
          existing.secondary_parent_name || '',
          existing.secondary_parent_relation || '',
          existing.secondary_parent_phone || '',
          existing.secondary_parent_email || '',
          existing.secondary_parent_occupation || '',
          existing.secondary_parent_photo_url || null,
          existing.address,
          existing.blood_group,
          existing.medical_notes,
          existing.photo_url || null,
          mappedStruct?.id || null,
          nextAnnualFee,
          targetDueDate,
          targetAcademicYear,
          JSON.stringify(nextHistory),
          existing.id,
        ],
      );
      const student = insRes.rows[0];

      // Copy existing verified student documents into the new session partition for the promoted student
      const prevDocsRes = await client.query<{
        requirement_id: string;
        file_url: string;
        file_name: string;
        mime_type: string;
        file_size: number;
        uploaded_by: string;
        uploaded_by_role: string;
        remarks: string;
      }>(
        `SELECT requirement_id, file_url, file_name, mime_type, file_size, uploaded_by, uploaded_by_role, remarks
         FROM student_documents
         WHERE student_id = $1 AND academic_year = $2`,
        [existing.id, prevSession],
      );
      for (const doc of prevDocsRes.rows) {
        const docCopyId = sanitizeId(`sdoc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
        await client.query(
          `INSERT INTO student_documents (
             id, owner_id, student_id, requirement_id, file_url, file_name, mime_type, file_size,
             uploaded_by, uploaded_by_role, remarks, academic_year, uploaded_at
           )
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
           ON CONFLICT (student_id, requirement_id, academic_year) DO NOTHING`,
          [
            docCopyId,
            student.id,
            doc.requirement_id,
            doc.file_url,
            doc.file_name,
            doc.mime_type,
            doc.file_size,
            doc.uploaded_by,
            doc.uploaded_by_role,
            doc.remarks,
            targetAcademicYear,
          ],
        );
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const [txRes, attRes] = await Promise.all([
        client.query(
          `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", COALESCE(academic_year, '') AS "academicYear", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl", COALESCE(forwarded_to_parent, TRUE) AS "forwardedToParent", forwarded_at::text AS "forwardedAt"
           FROM fee_transactions WHERE academic_year = $1 ORDER BY date DESC, created_at DESC`,
          [activeSession],
        ),
        client.query(
          `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
           FROM attendance_records WHERE academic_year = $1 ORDER BY date DESC`,
          [activeSession],
        ),
      ]);

      const auditLog = await auditRepository.append(
        {
          action: 'Student Promoted to Next Class',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Promoted ${existing.name} (${existing.admission_no}) from ${existing.class_name}${existing.division_name ? ` (${existing.division_name})` : ''} [AY ${prevSession}] to ${student.className}${student.divisionName ? ` (${student.divisionName})` : ''} [AY ${targetAcademicYear}] (prior session preserved intact). New annual fee: ₹${nextAnnualFee.toLocaleString('en-IN')}.`,
        },
        client,
      );

      return {
        student,
        sourceStudentId: existing.id,
        targetAcademicYear,
        activeSession,
        transactions: txRes.rows,
        attendance: attRes.rows,
        auditLog,
      };
    });
  },

  async shiftBranch(
    input: z.infer<typeof shiftStudentsBranchSchema>,
    actor: ActorContext,
  ) {
    if (
      actor.role !== 'super_admin' &&
      actor.role !== 'admin' &&
      actor.role !== 'principal' &&
      actor.role !== 'vice_principal'
    ) {
      throw new HttpError(403, 'Only Super Admin, Admin, Principal, or Vice Principal can shift students across branches.');
    }

    await ensureStudentParentColumns();
    const uniqueIds = Array.from(new Set(input.studentIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new HttpError(400, 'Select at least one student to shift.');
    }

    return withTransaction(async (client) => {
      const targetBranchRes = await client.query<{id: string; name: string}>(
        'SELECT id, name FROM branches WHERE id = $1 LIMIT 1',
        [input.targetBranchId.trim()],
      );
      const targetBranch = targetBranchRes.rows[0];
      if (!targetBranch) {
        throw new HttpError(404, 'Target branch not found.');
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const [studentsRes, targetDivRes, allBranchesRes, activeHeadIds] = await Promise.all([
        client.query<{
          id: string;
          name: string;
          admission_no: string;
          branch_id: string;
          class_name: string;
          division_name: string;
          fee_structure_id: string | null;
          fee_override: boolean;
          fee_head_discounts: Record<string, FeeHeadDiscountRule> | null;
          annual_fee: number;
          discount_amount: number;
        }>(
          `SELECT
             id, name, admission_no, branch_id, class_name,
             COALESCE(division_name, '') AS division_name,
             fee_structure_id,
             COALESCE(fee_override, FALSE) AS fee_override,
             COALESCE(fee_head_discounts, '{}'::jsonb) AS fee_head_discounts,
             annual_fee, discount_amount
           FROM students
           WHERE academic_year = $1 AND id = ANY($2::text[])
           FOR UPDATE`,
          [activeSession, uniqueIds],
        ),
        client.query<{class_name: string; division_name: string}>(
          `SELECT class_name, COALESCE(division_name, '') AS division_name
           FROM class_divisions
           WHERE branch_id = $1
           ORDER BY division_name ASC`,
          [targetBranch.id],
        ),
        client.query<{id: string; name: string}>('SELECT id, name FROM branches'),
        getActiveHeadIds(client),
      ]);

      if (studentsRes.rows.length === 0) {
        throw new HttpError(404, 'No matching students found in the active session.');
      }

      const branchNameById = new Map(allBranchesRes.rows.map((b) => [b.id, b.name]));
      const divisionsByClass = new Map<string, string[]>();
      for (const div of targetDivRes.rows) {
        const key = div.class_name.trim().toLowerCase();
        const existingList = divisionsByClass.get(key) || [];
        if (div.division_name && !existingList.includes(div.division_name)) {
          existingList.push(div.division_name);
        }
        divisionsByClass.set(key, existingList);
      }

      const toShift = studentsRes.rows.filter((s) => s.branch_id !== targetBranch.id);
      const skippedCount = studentsRes.rows.length - toShift.length;
      if (toShift.length === 0) {
        throw new HttpError(
          400,
          `Selected student(s) are already in ${targetBranch.name}.`,
        );
      }

      const requestedClass = input.className?.trim() || '';
      const requestedDivision = input.divisionName?.trim() || '';
      const structureCache = new Map<
        string,
        Awaited<ReturnType<typeof findStructureForBranchClass>>
      >();

      const shiftedStudents: unknown[] = [];
      const shiftedIds: string[] = [];
      const sourceBranchNames = new Set<string>();

      for (const stu of toShift) {
        sourceBranchNames.add(branchNameById.get(stu.branch_id) || stu.branch_id);
        const nextClassName = requestedClass || stu.class_name;
        const availableDivs = divisionsByClass.get(nextClassName.trim().toLowerCase()) || [];

        let nextDivisionName = '';
        if (requestedDivision) {
          nextDivisionName = requestedDivision;
        } else if (availableDivs.length > 0) {
          const match = availableDivs.find(
            (d) => d.trim().toLowerCase() === stu.division_name.trim().toLowerCase(),
          );
          nextDivisionName = match || availableDivs[0];
        } else {
          nextDivisionName = stu.division_name;
        }

        const cacheKey = nextClassName.trim().toLowerCase();
        if (!structureCache.has(cacheKey)) {
          structureCache.set(
            cacheKey,
            await findStructureForBranchClass(client, targetBranch.id, nextClassName),
          );
        }
        const matchedFs = structureCache.get(cacheKey) ?? null;

        let nextStructureId = stu.fee_structure_id;
        let nextFeeOverride = stu.fee_override;
        let nextAnnualFee = stu.annual_fee;
        let nextDiscountAmount = stu.discount_amount;

        if (input.syncFeeStructure && matchedFs) {
          nextStructureId = matchedFs.id;
          if (!stu.fee_override) {
            nextFeeOverride = false;
            nextAnnualFee = matchedFs.total;
            nextDiscountAmount = computeHeadDiscountTotal(
              matchedFs.headAmounts,
              stu.fee_head_discounts || {},
              activeHeadIds,
            );
          }
        }

        const updRes = await client.query(
          `UPDATE students
           SET branch_id = $1,
               class_name = $2,
               division_name = $3,
               fee_structure_id = $4,
               fee_override = $5,
               annual_fee = $6,
               discount_amount = $7
           WHERE id = $8 AND academic_year = $9
           RETURNING ${STUDENT_RETURNING_COLS}`,
          [
            targetBranch.id,
            nextClassName,
            nextDivisionName,
            nextStructureId,
            nextFeeOverride,
            nextAnnualFee,
            nextDiscountAmount,
            stu.id,
            activeSession,
          ],
        );
        if (updRes.rows[0]) {
          shiftedStudents.push(updRes.rows[0]);
          shiftedIds.push(stu.id);
        }
      }

      const daycareSyncRes = await client.query<{id: string}>(
        `UPDATE daycare_children
         SET branch_id = $1
         WHERE student_id = ANY($2::text[]) AND academic_year = $3
         RETURNING id`,
        [targetBranch.id, shiftedIds, activeSession],
      );
      const shiftedDaycareIds = daycareSyncRes.rows.map((r) => r.id);

      const cleanRemarks = clampStr((input.remarks || '').trim(), 240);
      const fromLabels = Array.from(sourceBranchNames).join(', ');
      const sampleNames = toShift
        .slice(0, 5)
        .map((s) => `${s.name} (${s.admission_no})`)
        .join(', ');
      const moreSuffix = toShift.length > 5 ? ` and ${toShift.length - 5} more` : '';

      const auditLog = await auditRepository.append(
        {
          action:
            toShift.length === 1
              ? 'Student Shifted to Branch'
              : 'Students Shifted to Branch',
          module: 'Students',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: targetBranch.id,
          details: `Shifted ${toShift.length} student(s) [${sampleNames}${moreSuffix}] from ${fromLabels} to ${targetBranch.name}${requestedClass ? ` (Class: ${requestedClass})` : ''}${shiftedDaycareIds.length > 0 ? ` · ${shiftedDaycareIds.length} linked daycare record(s) moved` : ''}${cleanRemarks ? ` · Note: ${cleanRemarks}` : ''}.`,
        },
        client,
      );

      return {
        students: shiftedStudents,
        shiftedCount: shiftedStudents.length,
        skippedCount,
        targetBranchId: targetBranch.id,
        targetBranchName: targetBranch.name,
        shiftedDaycareIds,
        auditLog,
      };
    });
  },
};
