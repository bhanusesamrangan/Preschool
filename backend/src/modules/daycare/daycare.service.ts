import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM time format (e.g. 09:00)');

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const weekdaySchema = z.enum(WEEKDAY_ORDER);
const DEFAULT_DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

function normalizeDaysOfWeek(days?: readonly string[]): string[] {
  if (!days || days.length === 0) return [...DEFAULT_DAYS_OF_WEEK];
  const set = new Set(days);
  const ordered = WEEKDAY_ORDER.filter((d) => set.has(d));
  return ordered.length > 0 ? ordered : [...DEFAULT_DAYS_OF_WEEK];
}

export const createDaycareChildSchema = z.object({
  childName: z.string().min(2).max(100),
  dob: z.string().min(4).max(24),
  branchId: z.string().min(1),
  parentName: z.string().min(2).max(100),
  parentPhone: z.string().min(5).max(32),
  emergencyContact: z.string().max(100).default(''),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  scheduledInTime: timeStringSchema.default('09:00'),
  scheduledOutTime: timeStringSchema.default('17:30'),
  daysOfWeek: z.array(weekdaySchema).min(1).default([...DEFAULT_DAYS_OF_WEEK]),
  billingType: z.enum(['hourly', 'monthly']).default('monthly'),
  hourlyRate: z.number().min(0).default(0),
  monthlyFee: z.number().min(0).default(0),
  estimatedHours: z.number().min(0).default(0),
  billingMonth: z.string().min(4).max(24).default('2026-12'),
  dueDate: z.string().min(4).max(24).default('2026-12-10'),
});

export const updateDaycareChildSchema = z.object({
  childName: z.string().min(2).max(100),
  dob: z.string().min(4).max(24),
  branchId: z.string().min(1),
  parentName: z.string().min(2).max(100),
  parentPhone: z.string().min(5).max(32),
  emergencyContact: z.string().max(100).default(''),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  scheduledInTime: timeStringSchema,
  scheduledOutTime: timeStringSchema,
  daysOfWeek: z.array(weekdaySchema).min(1).default([...DEFAULT_DAYS_OF_WEEK]),
  billingType: z.enum(['hourly', 'monthly']),
  hourlyRate: z.number().min(0).default(0),
  monthlyFee: z.number().min(0).default(0),
  hoursBilled: z.number().min(0).default(0),
  totalBilled: z.number().min(0).optional(),
  billingMonth: z.string().min(4).max(24).default('2026-12'),
  dueDate: z.string().min(4).max(24).default('2026-12-10'),
  status: z.enum(['Active', 'Inactive']),
});

export const collectDaycarePaymentSchema = z.object({
  childId: z.string().min(1),
  amount: z.number().min(1),
  hoursBilled: z.number().min(0).default(0),
  paymentMode: z.enum(['UPI', 'Bank Transfer', 'Cash', 'Cheque']),
  periodLabel: z.string().min(2).max(80),
  remarks: z.string().max(240).default('Daycare fee collected'),
});

const CHILD_SELECT_SQL = `SELECT d.id, d.owner_id AS "ownerId", d.enrollment_no AS "enrollmentNo", d.child_name AS "childName", d.dob, d.branch_id AS "branchId", d.parent_name AS "parentName", d.parent_phone AS "parentPhone", d.emergency_contact AS "emergencyContact", d.medical_notes AS "medicalNotes", d.scheduled_in_time AS "scheduledInTime", d.scheduled_out_time AS "scheduledOutTime", COALESCE(d.days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", d.billing_type AS "billingType", d.hourly_rate AS "hourlyRate", d.monthly_fee AS "monthlyFee", d.billing_month AS "billingMonth", d.due_date AS "dueDate", d.total_billed AS "totalBilled", d.paid_amount AS "paidAmount", d.status FROM daycare_children d INNER JOIN branches b ON b.id = d.branch_id`;

function formatTime12Backend(time24: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec((time24 || '').trim());
  if (!m) return time24 || '';
  const hh = Number(m[1]);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

function assertValidTimeRange(inTime: string, outTime: string) {
  if (outTime <= inTime) {
    throw new HttpError(400, 'Out Time must be later than In Time.');
  }
}

function assertBranchAccess(actor: ActorContext, branchId: string) {
  if (actor.role === 'branch_head' && branchId !== actor.assignedBranchId) {
    throw new HttpError(403, 'Branch Head can only manage daycare children in their branch.');
  }
}

export const daycareService = {
  async listChildren(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `${CHILD_SELECT_SQL} WHERE b.daycare_available = TRUE ${isBranchScoped ? 'AND d.branch_id = $1' : ''} ORDER BY d.enrollment_no ASC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async listPayments(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT p.id, p.owner_id AS "ownerId", p.receipt_no AS "receiptNo", p.child_id AS "childId", p.branch_id AS "branchId", p.billing_type AS "billingType", p.hours_billed::float AS "hoursBilled", p.amount, p.payment_mode AS "paymentMode", p.period_label AS "periodLabel", p.date, p.remarks
       FROM daycare_payments p
       INNER JOIN branches b ON b.id = p.branch_id
       WHERE b.daycare_available = TRUE ${isBranchScoped ? 'AND p.branch_id = $1' : ''}
       ORDER BY p.date DESC, p.id DESC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async admitChild(input: z.infer<typeof createDaycareChildSchema>, actor: ActorContext) {
    const branchId = actor.role === 'branch_head' ? actor.assignedBranchId : input.branchId;
    assertValidTimeRange(input.scheduledInTime, input.scheduledOutTime);

    const hourlyRate = input.billingType === 'hourly' ? Math.round(input.hourlyRate) : 0;
    const monthlyFee = input.billingType === 'monthly' ? Math.round(input.monthlyFee) : 0;
    const totalBilled =
      input.billingType === 'monthly'
        ? monthlyFee
        : Math.round(hourlyRate * (input.estimatedHours || 0));

    return withTransaction(async (client) => {
      const brRes = await client.query<{name: string; daycare_available: boolean}>(
        'SELECT name, daycare_available FROM branches WHERE id = $1',
        [branchId],
      );
      if (!brRes.rows[0]) throw new HttpError(404, 'Selected branch not found');
      if (!brRes.rows[0].daycare_available) {
        throw new HttpError(
          400,
          `Daycare is not enabled for ${brRes.rows[0].name}. Enable Daycare in Branches first.`,
        );
      }

      const countRes = await client.query<{cnt: string}>(
        'SELECT COUNT(*)::text AS cnt FROM daycare_children',
      );
      const nextNum = String(Number(countRes.rows[0]?.cnt || 0) + 1).padStart(3, '0');
      const enrollmentNo = `DC-2026-${nextNum}`;
      const id = sanitizeId(`dc-${Date.now()}`);

      const daysOfWeek = normalizeDaysOfWeek(input.daysOfWeek);

      const res = await client.query(
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, days_of_week, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17,$18,0,'Active')
         RETURNING id, owner_id AS "ownerId", enrollment_no AS "enrollmentNo", child_name AS "childName", dob, branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", emergency_contact AS "emergencyContact", medical_notes AS "medicalNotes", scheduled_in_time AS "scheduledInTime", scheduled_out_time AS "scheduledOutTime", COALESCE(days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", billing_type AS "billingType", hourly_rate AS "hourlyRate", monthly_fee AS "monthlyFee", billing_month AS "billingMonth", due_date AS "dueDate", total_billed AS "totalBilled", paid_amount AS "paidAmount", status`,
        [
          id,
          enrollmentNo,
          clampStr(input.childName, 100),
          clampStr(input.dob, 24),
          branchId,
          clampStr(input.parentName, 100),
          clampStr(input.parentPhone, 32),
          clampStr(input.emergencyContact || input.parentPhone, 100),
          clampStr(input.medicalNotes || 'No known allergies.', 400),
          input.scheduledInTime,
          input.scheduledOutTime,
          JSON.stringify(daysOfWeek),
          input.billingType,
          hourlyRate,
          monthlyFee,
          input.billingMonth,
          input.dueDate,
          totalBilled,
        ],
      );
      const child = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Child Admitted',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `Admitted ${child.childName} (${enrollmentNo}) to Daycare (${formatTime12Backend(input.scheduledInTime)}–${formatTime12Backend(input.scheduledOutTime)}, ${input.billingType === 'hourly' ? `₹${hourlyRate}/hr` : `₹${monthlyFee}/month`}).`,
        },
        client,
      );

      return {child, auditLog};
    });
  },

  async updateChild(
    id: string,
    input: z.infer<typeof updateDaycareChildSchema>,
    actor: ActorContext,
  ) {
    assertValidTimeRange(input.scheduledInTime, input.scheduledOutTime);

    return withTransaction(async (client) => {
      const existing = await client.query<{child_name: string; branch_id: string}>(
        'SELECT child_name, branch_id FROM daycare_children WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, existing.rows[0].branch_id);

      const branchId =
        actor.role === 'branch_head' ? actor.assignedBranchId : input.branchId;
      const brRes = await client.query<{name: string; daycare_available: boolean}>(
        'SELECT name, daycare_available FROM branches WHERE id = $1',
        [branchId],
      );
      if (!brRes.rows[0]) throw new HttpError(404, 'Selected branch not found');
      if (!brRes.rows[0].daycare_available) {
        throw new HttpError(
          400,
          `Daycare is not enabled for ${brRes.rows[0].name}. Enable Daycare in Branches first.`,
        );
      }

      const hourlyRate = input.billingType === 'hourly' ? Math.round(input.hourlyRate) : 0;
      const monthlyFee = input.billingType === 'monthly' ? Math.round(input.monthlyFee) : 0;
      const totalBilled =
        input.totalBilled !== undefined
          ? Math.round(input.totalBilled)
          : input.billingType === 'monthly'
            ? monthlyFee
            : Math.round(hourlyRate * input.hoursBilled);

      const daysOfWeek = normalizeDaysOfWeek(input.daysOfWeek);

      const res = await client.query(
        `UPDATE daycare_children
         SET child_name = $1,
             dob = $2,
             branch_id = $3,
             parent_name = $4,
             parent_phone = $5,
             emergency_contact = $6,
             medical_notes = $7,
             scheduled_in_time = $8,
             scheduled_out_time = $9,
             days_of_week = $10::jsonb,
             billing_type = $11,
             hourly_rate = $12,
             monthly_fee = $13,
             total_billed = $14,
             billing_month = $15,
             due_date = $16,
             status = $17
         WHERE id = $18
         RETURNING id, owner_id AS "ownerId", enrollment_no AS "enrollmentNo", child_name AS "childName", dob, branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", emergency_contact AS "emergencyContact", medical_notes AS "medicalNotes", scheduled_in_time AS "scheduledInTime", scheduled_out_time AS "scheduledOutTime", COALESCE(days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", billing_type AS "billingType", hourly_rate AS "hourlyRate", monthly_fee AS "monthlyFee", billing_month AS "billingMonth", due_date AS "dueDate", total_billed AS "totalBilled", paid_amount AS "paidAmount", status`,
        [
          clampStr(input.childName, 100),
          clampStr(input.dob, 24),
          branchId,
          clampStr(input.parentName, 100),
          clampStr(input.parentPhone, 32),
          clampStr(input.emergencyContact || input.parentPhone, 100),
          clampStr(input.medicalNotes || 'No known allergies.', 400),
          input.scheduledInTime,
          input.scheduledOutTime,
          JSON.stringify(daysOfWeek),
          input.billingType,
          hourlyRate,
          monthlyFee,
          totalBilled,
          input.billingMonth,
          input.dueDate,
          input.status,
          id,
        ],
      );
      const child = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Child Updated',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: child.branchId,
          details: `Updated ${child.childName} (${input.status}) — Timing ${formatTime12Backend(input.scheduledInTime)}–${formatTime12Backend(input.scheduledOutTime)}, ${
            input.billingType === 'hourly' ? `₹${hourlyRate}/hr` : `₹${monthlyFee}/month`
          }.`,
        },
        client,
      );

      return {child, auditLog};
    });
  },

  async collectPayment(input: z.infer<typeof collectDaycarePaymentSchema>, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        child_name: string;
        branch_id: string;
        billing_type: 'hourly' | 'monthly';
        total_billed: number;
        paid_amount: number;
      }>(
        'SELECT id, child_name, branch_id, billing_type, total_billed, paid_amount FROM daycare_children WHERE id = $1 FOR UPDATE',
        [input.childId],
      );
      const row = existing.rows[0];
      if (!row) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, row.branch_id);

      const brRes = await client.query<{name: string; daycare_available: boolean}>(
        'SELECT name, daycare_available FROM branches WHERE id = $1',
        [row.branch_id],
      );
      if (!brRes.rows[0]?.daycare_available) {
        throw new HttpError(
          400,
          `Daycare is not enabled for ${brRes.rows[0]?.name || 'this branch'}. Enable Daycare in Branches first.`,
        );
      }

      const countRes = await client.query<{cnt: string}>(
        'SELECT COUNT(*)::text AS cnt FROM daycare_payments',
      );
      const nextNum = String(Number(countRes.rows[0]?.cnt || 0) + 1).padStart(3, '0');
      const receiptNo = `DC-REC-${nextNum}`;
      const paymentId = sanitizeId(`dcp-${Date.now()}`);
      const today = new Date().toISOString().slice(0, 10);
      const amount = Math.round(input.amount);

      const payRes = await client.query(
        `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", child_id AS "childId", branch_id AS "branchId", billing_type AS "billingType", hours_billed::float AS "hoursBilled", amount, payment_mode AS "paymentMode", period_label AS "periodLabel", date, remarks`,
        [
          paymentId,
          receiptNo,
          row.id,
          row.branch_id,
          row.billing_type,
          input.hoursBilled,
          amount,
          input.paymentMode,
          clampStr(input.periodLabel, 80),
          today,
          clampStr(input.remarks, 240),
        ],
      );

      const newPaid = row.paid_amount + amount;
      const newTotalBilled = Math.max(row.total_billed, newPaid);
      const childRes = await client.query(
        `UPDATE daycare_children
         SET paid_amount = $1, total_billed = $2
         WHERE id = $3
         RETURNING id, owner_id AS "ownerId", enrollment_no AS "enrollmentNo", child_name AS "childName", dob, branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", emergency_contact AS "emergencyContact", medical_notes AS "medicalNotes", scheduled_in_time AS "scheduledInTime", scheduled_out_time AS "scheduledOutTime", COALESCE(days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", billing_type AS "billingType", hourly_rate AS "hourlyRate", monthly_fee AS "monthlyFee", billing_month AS "billingMonth", due_date AS "dueDate", total_billed AS "totalBilled", paid_amount AS "paidAmount", status`,
        [newPaid, newTotalBilled, row.id],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Fee Collected',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: row.branch_id,
          details: `Collected ₹${amount} from ${row.child_name} (${receiptNo}, ${input.paymentMode}) for ${input.periodLabel}.`,
        },
        client,
      );

      return {payment: payRes.rows[0], child: childRes.rows[0], auditLog};
    });
  },

  async removeChild(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{child_name: string; enrollment_no: string; branch_id: string}>(
        'SELECT child_name, enrollment_no, branch_id FROM daycare_children WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, target.branch_id);
      await client.query('DELETE FROM daycare_children WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Child Deleted',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Removed ${target.child_name} (${target.enrollment_no}) from Daycare.`,
        },
        client,
      );
      return {id, auditLog};
    });
  },
};
