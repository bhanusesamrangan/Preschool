import {PoolClient} from 'pg';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

export const createStudentSchema = z.object({
  name: z.string().min(2).max(80),
  dob: z.string().min(4).max(20),
  gender: z.enum(['Female', 'Male', 'Other']),
  branchId: z.string().min(1),
  className: z.string().min(1).max(32),
  divisionName: z.string().max(32).optional().default(''),
  parentName: z.string().min(2).max(80),
  parentPhone: z.string().min(5).max(24),
  parentEmail: z.string().max(160).default('parent@example.com'),
  address: z.string().max(240).default('Pune'),
  bloodGroup: z.string().max(16).default('O+'),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  authorizedPickups: z
    .array(
      z.object({
        name: z.string(),
        relation: z.string(),
        phone: z.string(),
        idProofLast4: z.string(),
      }),
    )
    .max(5)
    .default([]),
  annualFee: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).default(0),
  dueDate: z.string().default('2026-12-20'),
  status: z.enum(['Active', 'Withdrawn']).default('Active'),
  sourceEnquiryId: z.string().optional(),
});

export const studentsRepository = {
  async list(actor: ActorContext) {
    if (actor.role === 'parent') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", parent_phone AS "parentPhone", parent_email AS "parentEmail", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", authorized_pickups AS "authorizedPickups", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status
         FROM students WHERE id = $1`,
        [actor.parentStudentId],
      );
      return res.rows;
    }
    if (actor.role === 'teacher') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", parent_phone AS "parentPhone", parent_email AS "parentEmail", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", authorized_pickups AS "authorizedPickups", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status
         FROM students WHERE branch_id = $1 AND class_name = $2 AND division_name = $3
         ORDER BY created_at DESC`,
        [actor.teacherScope.branchId, actor.teacherScope.className, actor.teacherScope.divisionName],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", parent_phone AS "parentPhone", parent_email AS "parentEmail", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", authorized_pickups AS "authorizedPickups", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status
         FROM students WHERE branch_id = $1 ORDER BY created_at DESC`,
        [actor.assignedBranchId],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", parent_phone AS "parentPhone", parent_email AS "parentEmail", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", authorized_pickups AS "authorizedPickups", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status
       FROM students ORDER BY created_at DESC`,
    );
    return res.rows;
  },

  async createInTx(
    client: PoolClient,
    input: z.infer<typeof createStudentSchema>,
    actor: ActorContext,
  ) {
    const id = sanitizeId(`stu-${Date.now()}`);
    const branchRes = await client.query<{receipt_prefix: string}>(
      'SELECT receipt_prefix FROM branches WHERE id = $1',
      [input.branchId],
    );
    const prefix = branchRes.rows[0]?.receipt_prefix || 'SK-26';
    const countRes = await client.query<{cnt: string}>(
      'SELECT COUNT(*)::text AS cnt FROM students WHERE branch_id = $1',
      [input.branchId],
    );
    const count = Number(countRes.rows[0]?.cnt || 0) + 1;
    const admissionNo = `${prefix.split('-')[0]}-2026-${String(count).padStart(3, '0')}`;

    const res = await client.query(
      `INSERT INTO students (id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name, parent_name, parent_phone, parent_email, address, blood_group, medical_notes, authorized_pickups, annual_fee, discount_amount, paid_amount, due_date, status)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19,$20)
       RETURNING id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", parent_phone AS "parentPhone", parent_email AS "parentEmail", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", authorized_pickups AS "authorizedPickups", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status`,
      [
        id,
        admissionNo,
        clampStr(input.name, 80),
        clampStr(input.dob, 20),
        input.gender,
        input.branchId,
        input.className,
        input.divisionName,
        clampStr(input.parentName, 80),
        clampStr(input.parentPhone, 24),
        clampStr(input.parentEmail, 160),
        clampStr(input.address, 240),
        clampStr(input.bloodGroup, 16),
        clampStr(input.medicalNotes || 'No known allergies.', 400),
        JSON.stringify(input.authorizedPickups.slice(0, 5)),
        input.annualFee,
        input.discountAmount,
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
           RETURNING id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", source, status, follow_up_date AS "followUpDate", notes, COALESCE(follow_ups, '[]'::jsonb) AS "followUps"`,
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
};

export const studentsService = {
  async create(input: z.infer<typeof createStudentSchema>, actor: ActorContext) {
    return withTransaction((client) => studentsRepository.createInTx(client, input, actor));
  },

  async remove(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{branch_id: string; name: string; admission_no: string}>(
        'SELECT branch_id, name, admission_no FROM students WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Student not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only delete students in their branch.');
      }
      await client.query('DELETE FROM students WHERE id = $1', [id]);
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
};
