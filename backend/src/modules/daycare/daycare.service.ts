import crypto from 'node:crypto';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, nowTimeHHMM, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';
import {storageService} from '../storage/storage.service.js';
import {getActiveAcademicSessionName} from '../../db/sessionPartitions.js';

const photoUrlSchema = z
  .string()
  .max(2_000_000)
  .refine(
    (v) =>
      v === '' ||
      v.startsWith('data:image/') ||
      v.startsWith('/') ||
      /^https?:\/\//i.test(v),
    'Invalid profile photo format',
  )
  .optional()
  .nullable();

function generateGatePassToken(): string {
  return `dcgp-${crypto.randomBytes(8).toString('hex')}`;
}

let daycareSchemaEnsured = false;
async function ensureDaycareColumnsAndTokens(): Promise<void> {
  if (!daycareSchemaEnsured) {
    await pool.query(`
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS photo_url TEXT;
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS blood_group VARCHAR(16) NOT NULL DEFAULT '';
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS gate_pass_token VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS gate_pass_generated_at TIMESTAMPTZ;
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS parent_email VARCHAR(160) NOT NULL DEFAULT '';
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS parent_occupation VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS student_id VARCHAR(64);
    `);
    daycareSchemaEnsured = true;
  }

  const missing = await pool.query<{id: string}>(
    `SELECT id FROM daycare_children WHERE gate_pass_token IS NULL OR TRIM(gate_pass_token) = ''`,
  );
  for (const row of missing.rows) {
    await pool.query(
      `UPDATE daycare_children
       SET gate_pass_token = $1,
           gate_pass_generated_at = COALESCE(gate_pass_generated_at, NOW())
       WHERE id = $2 AND (gate_pass_token IS NULL OR TRIM(gate_pass_token) = '')`,
      [generateGatePassToken(), row.id],
    );
  }
}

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
  parentEmail: z.string().max(160).optional().default(''),
  parentOccupation: z.string().max(120).optional().default(''),
  studentId: z.string().max(64).optional().nullable(),
  emergencyContact: z.string().max(100).default(''),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  photoUrl: photoUrlSchema,
  bloodGroup: z.string().max(16).optional().default(''),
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
  parentEmail: z.string().max(160).optional().default(''),
  parentOccupation: z.string().max(120).optional().default(''),
  emergencyContact: z.string().max(100).default(''),
  medicalNotes: z.string().max(400).default('No known allergies.'),
  photoUrl: photoUrlSchema,
  bloodGroup: z.string().max(16).optional().default(''),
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
  paymentMode: z.enum(['Cash', 'Cheque']),
  periodLabel: z.string().min(2).max(80),
  remarks: z.string().max(240).default('Daycare fee collected'),
});

export const payDaycareOnlineSchema = z.object({
  childId: z.string().min(1),
  amount: z.number().min(1),
  hoursBilled: z.number().min(0).default(0),
  gatewayChannel: z.enum(['UPI', 'Card', 'Net Banking']).default('UPI'),
  periodLabel: z.string().min(2).max(80),
  gatewayReference: z.string().max(120).optional(),
});

export const upsertDaycareAttendanceSchema = z.object({
  childId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  status: z.enum(['Present', 'Absent']).default('Present'),
  inTime: timeStringSchema.nullable().optional(),
  outTime: timeStringSchema.nullable().optional(),
  notes: z.string().max(240).optional().default(''),
});

export const scanDaycareGatePassSchema = z.object({
  qrPayload: z.string().trim().min(3, 'Gate pass QR code data is required'),
  mode: z.enum(['auto', 'in', 'out']).default('auto'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format').optional(),
  time: timeStringSchema.optional(),
  notes: z.string().max(240).optional().default(''),
});

const CHILD_RETURNING_COLS = `id, owner_id AS "ownerId", enrollment_no AS "enrollmentNo", child_name AS "childName", dob, branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", COALESCE(parent_email, '') AS "parentEmail", COALESCE(parent_occupation, '') AS "parentOccupation", student_id AS "studentId", emergency_contact AS "emergencyContact", medical_notes AS "medicalNotes", photo_url AS "photoUrl", COALESCE(blood_group, '') AS "bloodGroup", COALESCE(gate_pass_token, '') AS "gatePassToken", gate_pass_generated_at AS "gatePassGeneratedAt", scheduled_in_time AS "scheduledInTime", scheduled_out_time AS "scheduledOutTime", COALESCE(days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", billing_type AS "billingType", hourly_rate AS "hourlyRate", monthly_fee AS "monthlyFee", billing_month AS "billingMonth", due_date AS "dueDate", total_billed AS "totalBilled", paid_amount AS "paidAmount", status`;

const CHILD_SELECT_SQL = `SELECT d.id, d.owner_id AS "ownerId", d.enrollment_no AS "enrollmentNo", d.child_name AS "childName", d.dob, d.branch_id AS "branchId", d.parent_name AS "parentName", d.parent_phone AS "parentPhone", COALESCE(d.parent_email, '') AS "parentEmail", COALESCE(d.parent_occupation, '') AS "parentOccupation", d.student_id AS "studentId", d.emergency_contact AS "emergencyContact", d.medical_notes AS "medicalNotes", d.photo_url AS "photoUrl", COALESCE(d.blood_group, '') AS "bloodGroup", COALESCE(d.gate_pass_token, '') AS "gatePassToken", d.gate_pass_generated_at AS "gatePassGeneratedAt", d.scheduled_in_time AS "scheduledInTime", d.scheduled_out_time AS "scheduledOutTime", COALESCE(d.days_of_week, '["Mon","Tue","Wed","Thu","Fri"]'::jsonb) AS "daysOfWeek", d.billing_type AS "billingType", d.hourly_rate AS "hourlyRate", d.monthly_fee AS "monthlyFee", d.billing_month AS "billingMonth", d.due_date AS "dueDate", d.total_billed AS "totalBilled", d.paid_amount AS "paidAmount", d.status FROM daycare_children d INNER JOIN branches b ON b.id = d.branch_id`;

function parseDaycareGatePassPayload(rawPayload: string): string {
  const trimmed = String(rawPayload || '').trim();
  if (!trimmed) return '';

  if (/^DCGP:/i.test(trimmed)) {
    return trimmed.slice(5).trim();
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {token?: unknown; gatePassToken?: unknown};
      const tok =
        typeof parsed.gatePassToken === 'string'
          ? parsed.gatePassToken
          : typeof parsed.token === 'string'
            ? parsed.token
            : '';
      if (tok.trim()) return tok.trim();
    } catch {
      // fall through
    }
  }

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const hashPart = trimmed.slice(hashIdx + 1);
    const qIdx = hashPart.indexOf('?');
    if (qIdx >= 0) {
      const params = new URLSearchParams(hashPart.slice(qIdx + 1));
      const tok = (params.get('gatePass') || params.get('token') || params.get('qr') || '').trim();
      if (tok) return tok;
    }
  }

  try {
    const url = new URL(trimmed);
    const tok = (
      url.searchParams.get('gatePass') ||
      url.searchParams.get('token') ||
      url.searchParams.get('qr') ||
      ''
    ).trim();
    if (tok) return tok;
  } catch {
    // raw token fallback
  }

  const rawQ = trimmed.indexOf('?');
  if (rawQ >= 0) {
    const params = new URLSearchParams(trimmed.slice(rawQ + 1));
    const tok = (params.get('gatePass') || params.get('token') || params.get('qr') || '').trim();
    if (tok) return tok;
  }

  return trimmed;
}

const ATTENDANCE_SELECT_SQL = `SELECT a.id, a.owner_id AS "ownerId", a.child_id AS "childId", a.branch_id AS "branchId", a.date, a.status, a.in_time AS "inTime", a.out_time AS "outTime", a.duration_hours::float AS "durationHours", a.hourly_fee AS "hourlyFee", a.notes, a.marked_by AS "markedBy" FROM daycare_attendance_logs a INNER JOIN branches b ON b.id = a.branch_id`;

function computeAttendanceDurationHours(inTime?: string | null, outTime?: string | null): number {
  if (!inTime || !outTime) return 0;
  const [inH, inM] = inTime.split(':').map(Number);
  const [outH, outM] = outTime.split(':').map(Number);
  if ([inH, inM, outH, outM].some((n) => Number.isNaN(n))) return 0;
  const diff = outH * 60 + outM - (inH * 60 + inM);
  return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 0;
}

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

async function getParentDaycareChildIds(actor: ActorContext): Promise<string[]> {
  if (actor.role !== 'parent' || !actor.parentStudentId) return [];
  const activeSession = await getActiveAcademicSessionName(pool, actor);

  const directDcRes = await pool.query<{
    id: string;
    parent_name: string;
    parent_phone: string;
    parent_email: string;
    student_id: string | null;
  }>(
    'SELECT id, parent_name, parent_phone, COALESCE(parent_email, \'\') AS parent_email, student_id FROM daycare_children WHERE id = $1 AND academic_year = $2 LIMIT 1',
    [actor.parentStudentId, activeSession],
  );
  const directDc = directDcRes.rows[0];
  if (directDc) {
    const dcRes = await pool.query<{id: string}>(
      `SELECT d.id
       FROM daycare_children d
       INNER JOIN branches b ON b.id = d.branch_id
       WHERE d.academic_year = $5
         AND b.daycare_available = TRUE
         AND (
           d.id = $1
           OR (TRIM($2) <> '' AND LOWER(TRIM(d.parent_phone)) = LOWER(TRIM($2)))
           OR (TRIM($3) <> '' AND LOWER(TRIM(COALESCE(d.parent_email, ''))) = LOWER(TRIM($3)))
           OR (TRIM($4) <> '' AND LOWER(TRIM(d.parent_name)) = LOWER(TRIM($4)))
         )`,
      [directDc.id, directDc.parent_phone || '', directDc.parent_email || '', directDc.parent_name || '', activeSession],
    );
    return dcRes.rows.map((r) => r.id);
  }

  const stuRes = await pool.query<{
    id: string;
    parent_name: string;
    parent_phone: string;
    parent_email: string;
  }>(
    'SELECT id, parent_name, parent_phone, COALESCE(parent_email, \'\') AS parent_email FROM students WHERE id = $1 LIMIT 1',
    [actor.parentStudentId],
  );
  const stu = stuRes.rows[0];
  if (!stu) return [];
  const dcRes = await pool.query<{id: string}>(
    `SELECT d.id
     FROM daycare_children d
     INNER JOIN branches b ON b.id = d.branch_id
     WHERE d.academic_year = $5
       AND b.daycare_available = TRUE
       AND (
         d.student_id = $1
         OR (TRIM($2) <> '' AND LOWER(TRIM(d.parent_phone)) = LOWER(TRIM($2)))
         OR (TRIM($3) <> '' AND LOWER(TRIM(COALESCE(d.parent_email, ''))) = LOWER(TRIM($3)))
         OR (TRIM($4) <> '' AND LOWER(TRIM(d.parent_name)) = LOWER(TRIM($4)))
       )`,
    [stu.id, stu.parent_phone || '', stu.parent_email || '', stu.parent_name || '', activeSession],
  );
  return dcRes.rows.map((r) => r.id);
}

async function saveOrUpdateDaycarePhoto(
  rawPhotoUrl: string | null | undefined,
  childName: string,
  previousPhotoUrl?: string | null,
): Promise<string | null> {
  if (rawPhotoUrl === undefined) {
    return previousPhotoUrl ?? null;
  }
  const trimmed = rawPhotoUrl ? rawPhotoUrl.trim() : '';
  let nextPhotoUrl: string | null = null;
  if (trimmed.startsWith('data:image/')) {
    nextPhotoUrl = storageService.saveBase64File({
      category: 'images',
      folder: 'profiles',
      fileName: childName,
      dataUrl: trimmed,
    }).url;
  } else if (trimmed) {
    nextPhotoUrl = trimmed;
  }
  if (previousPhotoUrl && previousPhotoUrl !== nextPhotoUrl) {
    storageService.deleteByUrl(previousPhotoUrl);
  }
  return nextPhotoUrl;
}

async function recordDaycarePayment(
  params: {
    childId: string;
    amount: number;
    hoursBilled: number;
    paymentMode: string;
    periodLabel: string;
    remarks: string;
    auditAction: string;
  },
  actor: ActorContext,
) {
  await ensureDaycareColumnsAndTokens();
  return withTransaction(async (client) => {
    const existing = await client.query<{
      id: string;
      child_name: string;
      branch_id: string;
      billing_type: 'hourly' | 'monthly';
      total_billed: number;
      paid_amount: number;
      academic_year: string;
    }>(
      'SELECT id, child_name, branch_id, billing_type, total_billed, paid_amount, COALESCE(NULLIF(TRIM(academic_year), \'\'), \'2026-27\') AS academic_year FROM daycare_children WHERE id = $1 FOR UPDATE',
      [params.childId],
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
      'SELECT COUNT(*)::text AS cnt FROM daycare_payments WHERE academic_year = $1',
      [row.academic_year],
    );
    const nextNum = String(Number(countRes.rows[0]?.cnt || 0) + 1).padStart(3, '0');
    const receiptNo = `DC-REC-${nextNum}`;
    const paymentId = sanitizeId(`dcp-${Date.now()}`);
    const today = new Date().toISOString().slice(0, 10);
    const amount = Math.round(params.amount);

    const payRes = await client.query(
      `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks, academic_year)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", child_id AS "childId", branch_id AS "branchId", billing_type AS "billingType", hours_billed::float AS "hoursBilled", amount, payment_mode AS "paymentMode", period_label AS "periodLabel", date, remarks`,
      [
        paymentId,
        receiptNo,
        row.id,
        row.branch_id,
        row.billing_type,
        params.hoursBilled,
        amount,
        params.paymentMode,
        clampStr(params.periodLabel, 80),
        today,
        clampStr(params.remarks, 240),
        row.academic_year,
      ],
    );

    const newPaid = row.paid_amount + amount;
    const newTotalBilled = Math.max(row.total_billed, newPaid);
    const childRes = await client.query(
      `UPDATE daycare_children
       SET paid_amount = $1, total_billed = $2
       WHERE id = $3
       RETURNING ${CHILD_RETURNING_COLS}`,
      [newPaid, newTotalBilled, row.id],
    );

    const auditLog = await auditRepository.append(
      {
        action: params.auditAction,
        module: 'Daycare',
        actorName: actor.name,
        actorRole: actor.roleLabel,
        branchId: row.branch_id,
        details: `Collected ₹${amount} from ${row.child_name} (${receiptNo}, ${params.paymentMode}) for ${params.periodLabel}.`,
      },
      client,
    );

    return {payment: payRes.rows[0], child: childRes.rows[0], auditLog};
  });
}

export const daycareService = {
  async listChildren(actor: ActorContext) {
    await ensureDaycareColumnsAndTokens();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'parent') {
      const childIds = await getParentDaycareChildIds(actor);
      if (childIds.length === 0) return [];
      const res = await pool.query(
        `${CHILD_SELECT_SQL} WHERE b.daycare_available = TRUE AND d.academic_year = $1 AND d.id = ANY($2::text[]) ORDER BY d.enrollment_no ASC`,
        [activeSession, childIds],
      );
      return res.rows;
    }
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `${CHILD_SELECT_SQL} WHERE b.daycare_available = TRUE AND d.academic_year = $1 ${isBranchScoped ? 'AND d.branch_id = $2' : ''} ORDER BY d.enrollment_no ASC`,
      isBranchScoped ? [activeSession, actor.assignedBranchId] : [activeSession],
    );
    return res.rows;
  },

  async listPayments(actor: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'parent') {
      const childIds = await getParentDaycareChildIds(actor);
      if (childIds.length === 0) return [];
      const res = await pool.query(
        `SELECT p.id, p.owner_id AS "ownerId", p.receipt_no AS "receiptNo", p.child_id AS "childId", p.branch_id AS "branchId", p.billing_type AS "billingType", p.hours_billed::float AS "hoursBilled", p.amount, p.payment_mode AS "paymentMode", p.period_label AS "periodLabel", p.date, p.remarks
         FROM daycare_payments p
         INNER JOIN branches b ON b.id = p.branch_id
         WHERE b.daycare_available = TRUE AND p.academic_year = $1 AND p.child_id = ANY($2::text[])
         ORDER BY p.date DESC, p.id DESC`,
        [activeSession, childIds],
      );
      return res.rows;
    }
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT p.id, p.owner_id AS "ownerId", p.receipt_no AS "receiptNo", p.child_id AS "childId", p.branch_id AS "branchId", p.billing_type AS "billingType", p.hours_billed::float AS "hoursBilled", p.amount, p.payment_mode AS "paymentMode", p.period_label AS "periodLabel", p.date, p.remarks
       FROM daycare_payments p
       INNER JOIN branches b ON b.id = p.branch_id
       WHERE b.daycare_available = TRUE AND p.academic_year = $1 ${isBranchScoped ? 'AND p.branch_id = $2' : ''}
       ORDER BY p.date DESC, p.id DESC`,
      isBranchScoped ? [activeSession, actor.assignedBranchId] : [activeSession],
    );
    return res.rows;
  },

  async admitChild(input: z.infer<typeof createDaycareChildSchema>, actor: ActorContext) {
    await ensureDaycareColumnsAndTokens();
    const branchId = actor.role === 'branch_head' ? actor.assignedBranchId : input.branchId;
    assertValidTimeRange(input.scheduledInTime, input.scheduledOutTime);

    const hourlyRate = input.billingType === 'hourly' ? Math.round(input.hourlyRate) : 0;
    const monthlyFee = input.billingType === 'monthly' ? Math.round(input.monthlyFee) : 0;
    const totalBilled =
      input.billingType === 'monthly'
        ? monthlyFee
        : Math.round(hourlyRate * (input.estimatedHours || 0));

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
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
        'SELECT COUNT(*)::text AS cnt FROM daycare_children WHERE academic_year = $1',
        [activeSession],
      );
      const nextNum = String(Number(countRes.rows[0]?.cnt || 0) + 1).padStart(3, '0');
      const yrMatch = /^(\d{4})/.exec(activeSession);
      const yearPrefix = yrMatch ? yrMatch[1] : '2026';
      const enrollmentNo = `DC-${yearPrefix}-${nextNum}`;
      const id = sanitizeId(`dc-${Date.now()}`);
      const gatePassToken = generateGatePassToken();
      const storedPhotoUrl = await saveOrUpdateDaycarePhoto(input.photoUrl, input.childName);

      const daysOfWeek = normalizeDaysOfWeek(input.daysOfWeek);

      const res = await client.query(
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, parent_email, parent_occupation, student_id, emergency_contact, medical_notes, photo_url, blood_group, gate_pass_token, gate_pass_generated_at, scheduled_in_time, scheduled_out_time, days_of_week, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status, academic_year)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW(),$16,$17,$18::jsonb,$19,$20,$21,$22,$23,$24,0,'Active',$25)
         RETURNING ${CHILD_RETURNING_COLS}`,
        [
          id,
          enrollmentNo,
          clampStr(input.childName, 100),
          clampStr(input.dob, 24),
          branchId,
          clampStr(input.parentName, 100),
          clampStr(input.parentPhone, 32),
          clampStr(input.parentEmail || '', 160),
          clampStr(input.parentOccupation || '', 120),
          input.studentId ? clampStr(input.studentId, 64) : null,
          clampStr(input.emergencyContact || input.parentPhone, 100),
          clampStr(input.medicalNotes || 'No known allergies.', 400),
          storedPhotoUrl,
          clampStr(input.bloodGroup || '', 16),
          gatePassToken,
          input.scheduledInTime,
          input.scheduledOutTime,
          JSON.stringify(daysOfWeek),
          input.billingType,
          hourlyRate,
          monthlyFee,
          input.billingMonth,
          input.dueDate,
          totalBilled,
          activeSession,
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
    await ensureDaycareColumnsAndTokens();
    assertValidTimeRange(input.scheduledInTime, input.scheduledOutTime);

    return withTransaction(async (client) => {
      const existing = await client.query<{
        child_name: string;
        branch_id: string;
        photo_url: string | null;
      }>('SELECT child_name, branch_id, photo_url FROM daycare_children WHERE id = $1', [id]);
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
      const nextPhotoUrl = await saveOrUpdateDaycarePhoto(
        input.photoUrl,
        input.childName,
        existing.rows[0].photo_url,
      );

      const childRes = await client.query(
        `UPDATE daycare_children
         SET child_name = $1,
             dob = $2,
             branch_id = $3,
             parent_name = $4,
             parent_phone = $5,
             parent_email = $6,
             parent_occupation = $7,
             emergency_contact = $8,
             medical_notes = $9,
             photo_url = $10,
             blood_group = $11,
             scheduled_in_time = $12,
             scheduled_out_time = $13,
             days_of_week = $14::jsonb,
             billing_type = $15,
             hourly_rate = $16,
             monthly_fee = $17,
             total_billed = $18,
             billing_month = $19,
             due_date = $20,
             status = $21
         WHERE id = $22
         RETURNING ${CHILD_RETURNING_COLS}`,
        [
          clampStr(input.childName, 100),
          clampStr(input.dob, 24),
          branchId,
          clampStr(input.parentName, 100),
          clampStr(input.parentPhone, 32),
          clampStr(input.parentEmail || '', 160),
          clampStr(input.parentOccupation || '', 120),
          clampStr(input.emergencyContact || input.parentPhone, 100),
          clampStr(input.medicalNotes || 'No known allergies.', 400),
          nextPhotoUrl,
          clampStr(input.bloodGroup || '', 16),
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
      let child = childRes.rows[0];

      if (input.billingType === 'hourly') {
        await client.query(
          `UPDATE daycare_attendance_logs
           SET hourly_fee = CASE WHEN status = 'Present' THEN ROUND(duration_hours * $2)::int ELSE 0 END
           WHERE child_id = $1`,
          [id, hourlyRate],
        );
        const attAgg = await client.query<{cnt: number; feeSum: number}>(
          `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(hourly_fee), 0)::int AS "feeSum"
           FROM daycare_attendance_logs
           WHERE child_id = $1 AND date LIKE $2`,
          [id, `${input.billingMonth}%`],
        );
        if ((attAgg.rows[0]?.cnt ?? 0) > 0) {
          const syncedRes = await client.query(
            `UPDATE daycare_children
             SET total_billed = $1
             WHERE id = $2
             RETURNING ${CHILD_RETURNING_COLS}`,
            [attAgg.rows[0].feeSum, id],
          );
          if (syncedRes.rows[0]) child = syncedRes.rows[0];
        }
      } else {
        await client.query(
          'UPDATE daycare_attendance_logs SET hourly_fee = 0 WHERE child_id = $1',
          [id],
        );
      }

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

  async regenerateGatePass(id: string, actor: ActorContext) {
    await ensureDaycareColumnsAndTokens();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        child_name: string;
        enrollment_no: string;
        branch_id: string;
      }>(
        'SELECT id, child_name, enrollment_no, branch_id FROM daycare_children WHERE id = $1 FOR UPDATE',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, target.branch_id);

      const newToken = generateGatePassToken();
      const res = await client.query(
        `UPDATE daycare_children
         SET gate_pass_token = $1,
             gate_pass_generated_at = NOW()
         WHERE id = $2
         RETURNING ${CHILD_RETURNING_COLS}`,
        [newToken, id],
      );
      const child = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Gate Pass Regenerated',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Regenerated Gate Pass QR code for ${target.child_name} (${target.enrollment_no}). Previous Gate Pass QR invalidated.`,
        },
        client,
      );

      return {child, auditLog};
    });
  },

  async collectPayment(input: z.infer<typeof collectDaycarePaymentSchema>, actor: ActorContext) {
    return recordDaycarePayment(
      {
        childId: input.childId,
        amount: input.amount,
        hoursBilled: input.hoursBilled,
        paymentMode: input.paymentMode,
        periodLabel: input.periodLabel,
        remarks: input.remarks,
        auditAction: 'Daycare Fee Collected',
      },
      actor,
    );
  },

  async payOnlineViaGateway(input: z.infer<typeof payDaycareOnlineSchema>, actor: ActorContext) {
    if (actor.role === 'parent') {
      const allowedChildIds = await getParentDaycareChildIds(actor);
      if (!allowedChildIds.includes(input.childId)) {
        throw new HttpError(403, 'You can only pay daycare fees for your own child.');
      }
    }
    const gatewayRef =
      input.gatewayReference?.trim() || `DUMMY-DC-${Date.now().toString().slice(-6)}`;
    return recordDaycarePayment(
      {
        childId: input.childId,
        amount: input.amount,
        hoursBilled: input.hoursBilled,
        paymentMode: input.gatewayChannel,
        periodLabel: input.periodLabel,
        remarks: `Online payment via Dummy Gateway (${input.gatewayChannel}) · Ref ${gatewayRef}`,
        auditAction: 'Parent Daycare Fee Payment (Dummy Gateway)',
      },
      actor,
    );
  },

  async removeChild(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        child_name: string;
        enrollment_no: string;
        branch_id: string;
        photo_url: string | null;
        academic_year: string;
      }>(
        'SELECT child_name, enrollment_no, branch_id, photo_url, COALESCE(NULLIF(TRIM(academic_year), \'\'), \'2026-27\') AS academic_year FROM daycare_children WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, target.branch_id);
      if (target.photo_url) {
        storageService.deleteByUrl(target.photo_url);
      }
      await client.query('DELETE FROM daycare_payments WHERE child_id = $1 AND academic_year = $2', [
        id,
        target.academic_year,
      ]);
      await client.query(
        'DELETE FROM daycare_attendance_logs WHERE child_id = $1 AND academic_year = $2',
        [id, target.academic_year],
      );
      await client.query('DELETE FROM daycare_children WHERE id = $1 AND academic_year = $2', [
        id,
        target.academic_year,
      ]);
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

  async listAttendance(actor: ActorContext, date?: string) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head';
    const clauses = ['b.daycare_available = TRUE', 'a.academic_year = $1'];
    const params: unknown[] = [activeSession];
    if (actor.role === 'parent') {
      const childIds = await getParentDaycareChildIds(actor);
      if (childIds.length === 0) return [];
      params.push(childIds);
      clauses.push(`a.child_id = ANY($${params.length}::text[])`);
    } else if (isBranchScoped) {
      params.push(actor.assignedBranchId);
      clauses.push(`a.branch_id = $${params.length}`);
    }
    if (date) {
      params.push(date);
      clauses.push(`a.date = $${params.length}`);
    }
    const res = await pool.query(
      `${ATTENDANCE_SELECT_SQL}
       WHERE ${clauses.join(' AND ')}
       ORDER BY a.date DESC, a.in_time ASC NULLS LAST, a.id DESC`,
      params,
    );
    return res.rows;
  },

  async saveAttendance(
    input: z.infer<typeof upsertDaycareAttendanceSchema>,
    actor: ActorContext,
  ) {
    return withTransaction(async (client) => {
      const childRes = await client.query<{
        id: string;
        child_name: string;
        branch_id: string;
        billing_type: 'hourly' | 'monthly';
        hourly_rate: number;
        billing_month: string;
        academic_year: string;
      }>(
        'SELECT id, child_name, branch_id, billing_type, hourly_rate, billing_month, COALESCE(NULLIF(TRIM(academic_year), \'\'), \'2026-27\') AS academic_year FROM daycare_children WHERE id = $1 FOR UPDATE',
        [input.childId],
      );
      const target = childRes.rows[0];
      if (!target) throw new HttpError(404, 'Daycare child not found');
      assertBranchAccess(actor, target.branch_id);

      let inTime = input.status === 'Absent' ? null : input.inTime || null;
      const outTime = input.status === 'Absent' ? null : input.outTime || null;
      if (outTime && !inTime) {
        throw new HttpError(400, 'Enter In Time before recording Out Time.');
      }
      if (inTime && outTime) {
        assertValidTimeRange(inTime, outTime);
      }

      const durationHours =
        input.status === 'Present' ? computeAttendanceDurationHours(inTime, outTime) : 0;
      const hourlyFee =
        target.billing_type === 'hourly' && input.status === 'Present' && durationHours > 0
          ? Math.round(durationHours * target.hourly_rate)
          : 0;
      const logId = sanitizeId(`dca-${target.id}-${input.date}`);

      const logRes = await client.query(
        `INSERT INTO daycare_attendance_logs (id, owner_id, child_id, branch_id, date, status, in_time, out_time, duration_hours, hourly_fee, notes, marked_by, academic_year)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (child_id, date, academic_year) DO UPDATE
         SET branch_id = EXCLUDED.branch_id,
             status = EXCLUDED.status,
             in_time = EXCLUDED.in_time,
             out_time = EXCLUDED.out_time,
             duration_hours = EXCLUDED.duration_hours,
             hourly_fee = EXCLUDED.hourly_fee,
             notes = EXCLUDED.notes,
             marked_by = EXCLUDED.marked_by
         RETURNING id, owner_id AS "ownerId", child_id AS "childId", branch_id AS "branchId", date, status, in_time AS "inTime", out_time AS "outTime", duration_hours::float AS "durationHours", hourly_fee AS "hourlyFee", notes, marked_by AS "markedBy"`,
        [
          logId,
          target.id,
          target.branch_id,
          input.date,
          input.status,
          inTime,
          outTime,
          durationHours,
          hourlyFee,
          clampStr(input.notes || '', 240),
          actor.name,
          target.academic_year,
        ],
      );

      let updatedChildRes;
      if (target.billing_type === 'hourly') {
        const sumRes = await client.query<{feeSum: number}>(
          `SELECT COALESCE(SUM(hourly_fee), 0)::int AS "feeSum"
           FROM daycare_attendance_logs
           WHERE child_id = $1 AND date LIKE $2`,
          [target.id, `${target.billing_month}%`],
        );
        const nextTotalBilled = sumRes.rows[0]?.feeSum ?? 0;
        updatedChildRes = await client.query(
          `UPDATE daycare_children
           SET total_billed = $1
           WHERE id = $2
           RETURNING ${CHILD_RETURNING_COLS}`,
          [nextTotalBilled, target.id],
        );
      } else {
        updatedChildRes = await client.query(
          `${CHILD_SELECT_SQL} WHERE d.id = $1`,
          [target.id],
        );
      }

      const timeSummary =
        input.status === 'Absent'
          ? 'Absent'
          : inTime && outTime
            ? `${formatTime12Backend(inTime)}–${formatTime12Backend(outTime)} (${durationHours} hrs${target.billing_type === 'hourly' ? `, ₹${hourlyFee}` : ''})`
            : inTime
              ? `In ${formatTime12Backend(inTime)}`
              : 'Present';

      const auditLog = await auditRepository.append(
        {
          action: 'Daycare Attendance Saved',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Logged ${target.child_name} on ${input.date}: ${timeSummary}.`,
        },
        client,
      );

      return {log: logRes.rows[0], child: updatedChildRes.rows[0], auditLog};
    });
  },

  async scanGatePassAttendance(
    input: z.infer<typeof scanDaycareGatePassSchema>,
    actor: ActorContext,
  ) {
    await ensureDaycareColumnsAndTokens();
    const token = parseDaycareGatePassPayload(input.qrPayload);
    if (!token) {
      throw new HttpError(400, 'Invalid Gate Pass QR code.');
    }

    const now = new Date();
    const fallbackDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const targetDate = input.date || fallbackDate;
    const scanTime = input.time || nowTimeHHMM();

    return withTransaction(async (client) => {
      const childRes = await client.query<{
        id: string;
        child_name: string;
        enrollment_no: string;
        branch_id: string;
        billing_type: 'hourly' | 'monthly';
        hourly_rate: number;
        billing_month: string;
        status: 'Active' | 'Inactive';
        academic_year: string;
      }>(
        `SELECT d.id, d.child_name, d.enrollment_no, d.branch_id, d.billing_type, d.hourly_rate, d.billing_month, d.status, COALESCE(NULLIF(TRIM(d.academic_year), ''), '2026-27') AS academic_year
         FROM daycare_children d
         INNER JOIN branches b ON b.id = d.branch_id
         WHERE b.daycare_available = TRUE AND d.gate_pass_token = $1
         ORDER BY d.created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [token],
      );
      const target = childRes.rows[0];
      if (!target) {
        throw new HttpError(
          404,
          'Unrecognized or expired Gate Pass QR code. Please reprint the child Gate Pass.',
        );
      }
      assertBranchAccess(actor, target.branch_id);
      if (target.status !== 'Active') {
        throw new HttpError(
          400,
          `${target.child_name} (${target.enrollment_no}) is marked Inactive in Daycare.`,
        );
      }

      const existingRes = await client.query<{
        id: string;
        status: 'Present' | 'Absent';
        in_time: string | null;
        out_time: string | null;
        notes: string;
      }>(
        'SELECT id, status, in_time, out_time, notes FROM daycare_attendance_logs WHERE child_id = $1 AND date = $2 FOR UPDATE',
        [target.id, targetDate],
      );
      const existing = existingRes.rows[0];

      let action: 'checkIn' | 'checkOut';
      let nextInTime: string;
      let nextOutTime: string | null = null;

      if (input.mode === 'in') {
        if (existing?.status === 'Present' && existing.in_time && existing.out_time) {
          throw new HttpError(
            400,
            `${target.child_name} already checked in (${formatTime12Backend(existing.in_time)}) and out (${formatTime12Backend(existing.out_time)}) on ${targetDate}.`,
          );
        }
        if (existing?.status === 'Present' && existing.in_time && !existing.out_time) {
          throw new HttpError(
            400,
            `${target.child_name} is already checked in at ${formatTime12Backend(existing.in_time)}. Switch to Check Out or Auto mode.`,
          );
        }
        action = 'checkIn';
        nextInTime = scanTime;
      } else if (input.mode === 'out') {
        if (!existing || existing.status !== 'Present' || !existing.in_time) {
          throw new HttpError(
            400,
            `${target.child_name} has not checked in yet on ${targetDate}. Mark Check In first.`,
          );
        }
        if (existing.out_time) {
          throw new HttpError(
            400,
            `${target.child_name} already checked out at ${formatTime12Backend(existing.out_time)} on ${targetDate}.`,
          );
        }
        action = 'checkOut';
        nextInTime = existing.in_time;
        nextOutTime = scanTime;
      } else {
        if (!existing || existing.status === 'Absent' || !existing.in_time) {
          action = 'checkIn';
          nextInTime = scanTime;
        } else if (!existing.out_time) {
          action = 'checkOut';
          nextInTime = existing.in_time;
          nextOutTime = scanTime;
        } else {
          throw new HttpError(
            400,
            `${target.child_name} already completed Check In (${formatTime12Backend(existing.in_time)}) and Check Out (${formatTime12Backend(existing.out_time)}) on ${targetDate}.`,
          );
        }
      }

      if (nextOutTime && nextOutTime <= nextInTime) {
        throw new HttpError(
          400,
          `Check-out time (${formatTime12Backend(nextOutTime)}) must be later than check-in time (${formatTime12Backend(nextInTime)}).`,
        );
      }

      const durationHours = computeAttendanceDurationHours(nextInTime, nextOutTime);
      const hourlyFee =
        target.billing_type === 'hourly' && durationHours > 0
          ? Math.round(durationHours * target.hourly_rate)
          : 0;
      const logId = existing?.id || sanitizeId(`dca-${target.id}-${targetDate}`);
      const nextNotes = input.notes.trim()
        ? input.notes.trim()
        : existing?.notes?.trim()
          ? existing.notes
          : 'Scanned via Gate Pass QR';

      const logRes = await client.query(
        `INSERT INTO daycare_attendance_logs (id, owner_id, child_id, branch_id, date, status, in_time, out_time, duration_hours, hourly_fee, notes, marked_by, academic_year)
         VALUES ($1,'demo-owner',$2,$3,$4,'Present',$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (child_id, date, academic_year) DO UPDATE
         SET branch_id = EXCLUDED.branch_id,
             status = 'Present',
             in_time = EXCLUDED.in_time,
             out_time = EXCLUDED.out_time,
             duration_hours = EXCLUDED.duration_hours,
             hourly_fee = EXCLUDED.hourly_fee,
             notes = EXCLUDED.notes,
             marked_by = EXCLUDED.marked_by
         RETURNING id, owner_id AS "ownerId", child_id AS "childId", branch_id AS "branchId", date, status, in_time AS "inTime", out_time AS "outTime", duration_hours::float AS "durationHours", hourly_fee AS "hourlyFee", notes, marked_by AS "markedBy"`,
        [
          logId,
          target.id,
          target.branch_id,
          targetDate,
          nextInTime,
          nextOutTime,
          durationHours,
          hourlyFee,
          clampStr(nextNotes, 240),
          `${actor.name} (QR)`,
          target.academic_year,
        ],
      );

      let updatedChildRes;
      if (target.billing_type === 'hourly') {
        const sumRes = await client.query<{feeSum: number}>(
          `SELECT COALESCE(SUM(hourly_fee), 0)::int AS "feeSum"
           FROM daycare_attendance_logs
           WHERE child_id = $1 AND date LIKE $2`,
          [target.id, `${target.billing_month}%`],
        );
        const nextTotalBilled = sumRes.rows[0]?.feeSum ?? 0;
        updatedChildRes = await client.query(
          `UPDATE daycare_children
           SET total_billed = $1
           WHERE id = $2
           RETURNING ${CHILD_RETURNING_COLS}`,
          [nextTotalBilled, target.id],
        );
      } else {
        updatedChildRes = await client.query(
          `${CHILD_SELECT_SQL} WHERE d.id = $1`,
          [target.id],
        );
      }

      const auditLog = await auditRepository.append(
        {
          action: action === 'checkIn' ? 'Daycare QR Check-In' : 'Daycare QR Check-Out',
          module: 'Daycare',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details:
            action === 'checkIn'
              ? `Gate Pass QR Check-In for ${target.child_name} (${target.enrollment_no}) on ${targetDate} at ${formatTime12Backend(nextInTime)}.`
              : `Gate Pass QR Check-Out for ${target.child_name} (${target.enrollment_no}) on ${targetDate}: ${formatTime12Backend(nextInTime)}–${formatTime12Backend(nextOutTime!)} (${durationHours} hrs${target.billing_type === 'hourly' ? `, ₹${hourlyFee}` : ''}).`,
        },
        client,
      );

      return {action, log: logRes.rows[0], child: updatedChildRes.rows[0], auditLog};
    });
  },

  async deleteAttendance(logId: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        child_id: string;
        branch_id: string;
        date: string;
      }>('SELECT id, child_id, branch_id, date FROM daycare_attendance_logs WHERE id = $1', [
        logId,
      ]);
      const row = existing.rows[0];
      if (!row) throw new HttpError(404, 'Daycare attendance log not found');
      assertBranchAccess(actor, row.branch_id);

      await client.query('DELETE FROM daycare_attendance_logs WHERE id = $1', [logId]);

      const childInfo = await client.query<{
        id: string;
        child_name: string;
        billing_type: 'hourly' | 'monthly';
        billing_month: string;
      }>(
        'SELECT id, child_name, billing_type, billing_month FROM daycare_children WHERE id = $1',
        [row.child_id],
      );
      const ch = childInfo.rows[0];
      let updatedChild = null;
      if (ch) {
        if (ch.billing_type === 'hourly') {
          const sumRes = await client.query<{feeSum: number}>(
            `SELECT COALESCE(SUM(hourly_fee), 0)::int AS "feeSum"
             FROM daycare_attendance_logs
             WHERE child_id = $1 AND date LIKE $2`,
            [ch.id, `${ch.billing_month}%`],
          );
          const nextTotal = sumRes.rows[0]?.feeSum ?? 0;
          const upRes = await client.query(
            `UPDATE daycare_children
             SET total_billed = $1
             WHERE id = $2
             RETURNING ${CHILD_RETURNING_COLS}`,
            [nextTotal, ch.id],
          );
          updatedChild = upRes.rows[0] ?? null;
        } else {
          const curRes = await client.query(`${CHILD_SELECT_SQL} WHERE d.id = $1`, [ch.id]);
          updatedChild = curRes.rows[0] ?? null;
        }
      }

      return {id: logId, child: updatedChild};
    });
  },
};
