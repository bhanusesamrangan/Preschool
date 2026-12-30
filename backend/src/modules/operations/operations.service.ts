import {z} from 'zod';
import {PoolClient} from 'pg';
import ExcelJS from 'exceljs';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext, EXPENSE_APPROVAL_THRESHOLD} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';
import {storageService} from '../storage/storage.service.js';
import {
  ensurePartitionsForSession,
  getActiveAcademicSessionName,
  getGlobalActiveSessionName,
} from '../../db/sessionPartitions.js';
import {ensureStoreCouponSchema} from '../fees/storeCoupons.service.js';
import {
  attachInventorySizes,
  ensureInventorySizeTables,
  normalizeSizesInput,
  upsertItemSizeDelta,
} from './inventorySizes.helper.js';

export const staffAttendanceSchema = z.object({
  todayStatus: z.enum(['Present', 'Absent', 'Half-Day', 'On Leave']),
});

export const STANDARD_LEAVE_TYPES = [
  'Paid Leave',
  'Casual Leave',
  'Sick Leave',
  'Earned Leave',
  'Emergency Leave',
  'Half-Day Leave',
  'Short Leave',
] as const;

export const leaveAllotmentPeriodSchema = z.enum(['monthly', 'yearly']);

export const createLeaveRequestSchema = z.object({
  branchId: z.string().optional(),
  leaveType: z.string().trim().min(2, 'Select a leave type').max(64),
  durationType: z.enum(['Full Day', 'First Half', 'Second Half']).default('Full Day'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid start date is required'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid end date is required'),
  reason: z.string().trim().min(3, 'Enter a reason for leave').max(400),
});

export const saveStaffLeaveAllotmentsSchema = z
  .object({
    academicYear: z.string().trim().min(4).max(32).optional(),
    enabled: z.boolean().optional().default(true),
    period: leaveAllotmentPeriodSchema.default('monthly'),
    allottedDays: z
      .number()
      .min(0, 'Paid leave days cannot be negative')
      .max(366, 'Paid leave days cannot exceed 366')
      .refine(
        (n) => Math.round(n * 2) === n * 2,
        'Use whole or half days (e.g. 0.5, 1, 2.5).',
      ),
    note: z.string().trim().max(240).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.enabled && val.period === 'monthly' && val.allottedDays > 31) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allottedDays'],
        message: 'Monthly paid leave cannot exceed 31 days.',
      });
    }
  });

export interface StaffLeaveAllotmentRow {
  id: string;
  staffId: string;
  academicYear: string;
  leaveType: 'Paid Leave';
  period: 'monthly' | 'yearly';
  allottedDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
  periodLabel: string;
  note: string;
  updatedBy: string;
  updatedAt: string;
}

export interface StaffLeaveMonthlyTrackItem {
  monthKey: string;
  label: string;
  allottedDays: number | null;
  usedDays: number;
  pendingDays: number;
  remainingDays: number | null;
}

export interface StaffLeaveHistoryTrackItem {
  id: string;
  leaveType: string;
  durationType: 'Full Day' | 'First Half' | 'Second Half';
  startDate: string;
  endDate: string;
  daysCount: number;
  countedDaysInCycle: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  reviewedByName: string | null;
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffLeaveAllotmentResponse {
  staffId: string | null;
  staffName: string;
  employeeCode: string;
  hasAppAccess: boolean;
  academicYear: string;
  currentMonth: string;
  allotment: StaffLeaveAllotmentRow | null;
  monthlyBreakdown?: StaffLeaveMonthlyTrackItem[];
  history?: StaffLeaveHistoryTrackItem[];
}

export const leaveDecisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  reviewNote: z.string().trim().max(300).optional().default(''),
});

export interface StaffLeaveRequestRow {
  id: string;
  userId: string | null;
  staffId: string | null;
  applicantName: string;
  applicantRole: string;
  employeeCode: string;
  designation: string;
  branchId: string;
  branchName: string;
  leaveType: string;
  durationType: 'Full Day' | 'First Half' | 'Second Half';
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  reviewedByName: string | null;
  reviewedByRole: string | null;
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
}

let leaveTableEnsured = false;
async function ensureLeaveRequestsTable() {
  if (leaveTableEnsured) return;
  await pool.query(`
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS staff_leave_allotments (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      staff_id VARCHAR(64) NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
      academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
      leave_type VARCHAR(64) NOT NULL DEFAULT 'Paid Leave',
      period VARCHAR(16) NOT NULL DEFAULT 'yearly' CHECK (period IN ('monthly', 'yearly')),
      allotted_days NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (allotted_days >= 0),
      note VARCHAR(240) NOT NULL DEFAULT '',
      updated_by VARCHAR(120) NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (staff_id, academic_year, leave_type)
    );
    ALTER TABLE staff_leave_allotments
      ADD COLUMN IF NOT EXISTS period VARCHAR(16) NOT NULL DEFAULT 'yearly';
    CREATE INDEX IF NOT EXISTS idx_staff_leave_allotments_staff_year
      ON staff_leave_allotments(staff_id, academic_year);
  `);
  leaveTableEnsured = true;
}

function roundHalf(value: number): number {
  return Math.round(value * 10) / 10;
}

function getMonthBounds(monthKey: string): {start: string; end: string; label: string} {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const startDate = new Date(Date.UTC(y, m - 1, 1));
  const endDate = new Date(Date.UTC(y, m, 0));
  const endDay = String(endDate.getUTCDate()).padStart(2, '0');
  const label = startDate.toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return {
    start: `${yStr}-${mStr}-01`,
    end: `${yStr}-${mStr}-${endDay}`,
    label,
  };
}

function countLeaveDaysInMonth(
  req: {start_date: string; end_date: string; days_count: number},
  monthStart: string,
  monthEnd: string,
): number {
  if (req.end_date < monthStart || req.start_date > monthEnd) return 0;
  if (req.start_date >= monthStart && req.end_date <= monthEnd) {
    return roundHalf(Number(req.days_count || 0));
  }
  const overlapStart = req.start_date > monthStart ? req.start_date : monthStart;
  const overlapEnd = req.end_date < monthEnd ? req.end_date : monthEnd;
  const diff =
    Math.round((Date.parse(overlapEnd) - Date.parse(overlapStart)) / 86_400_000) + 1;
  return roundHalf(Math.max(0, diff));
}

async function findStaffForActor(
  runner: Pick<PoolClient, 'query'>,
  actor: ActorContext,
): Promise<{
  id: string;
  name: string;
  employee_code: string;
  designation: string;
  branch_id: string;
  has_app_access: boolean;
} | null> {
  const userRes = await runner.query<{email: string; display_name: string}>(
    `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
    [actor.userId],
  );
  const userEmail = userRes.rows[0]?.email || '';
  const displayName = userRes.rows[0]?.display_name || actor.name;
  const stRes = await runner.query<{
    id: string;
    name: string;
    employee_code: string;
    designation: string;
    branch_id: string;
    has_app_access: boolean;
  }>(
    `SELECT id, name, employee_code, designation, branch_id, COALESCE(has_app_access, TRUE) AS has_app_access
     FROM staff_members
     WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
        OR LOWER(name) = LOWER($2)
     ORDER BY CASE
       WHEN NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)) THEN 0
       ELSE 1
     END
     LIMIT 1`,
    [userEmail, displayName],
  );
  return stRes.rows[0] || null;
}

async function buildStaffLeaveAllotmentResponse(
  runner: Pick<PoolClient, 'query'>,
  staffRow: {
    id: string;
    name: string;
    employee_code: string;
    has_app_access: boolean;
  },
  academicYear: string,
): Promise<StaffLeaveAllotmentResponse> {
  const monthKey = currentMonthKey();
  const monthBounds = getMonthBounds(monthKey);

  const [allotmentRes, usageRes] = await Promise.all([
    runner.query<{
      id: string;
      staffId: string;
      academicYear: string;
      period: string;
      allottedDays: number;
      note: string;
      updatedBy: string;
      updatedAt: string;
    }>(
      `SELECT
         id,
         staff_id AS "staffId",
         academic_year AS "academicYear",
         COALESCE(NULLIF(period, ''), 'yearly') AS period,
         allotted_days::float AS "allottedDays",
         COALESCE(note, '') AS note,
         COALESCE(updated_by, '') AS "updatedBy",
         updated_at::text AS "updatedAt"
       FROM staff_leave_allotments
       WHERE staff_id = $1
         AND academic_year = $2
         AND LOWER(leave_type) = 'paid leave'
       LIMIT 1`,
      [staffRow.id, academicYear],
    ),
    runner.query<{
      id: string;
      leave_type: string;
      duration_type: string;
      status: string;
      start_date: string;
      end_date: string;
      days_count: number;
      reason: string;
      reviewed_by_name: string | null;
      review_note: string;
      reviewed_at: string | null;
      created_at: string;
    }>(
      `SELECT
         id,
         leave_type,
         COALESCE(NULLIF(duration_type, ''), 'Full Day') AS duration_type,
         status,
         start_date,
         end_date,
         days_count::float AS days_count,
         COALESCE(reason, '') AS reason,
         reviewed_by_name,
         COALESCE(review_note, '') AS review_note,
         reviewed_at::text AS reviewed_at,
         created_at::text AS created_at
       FROM staff_leave_requests
       WHERE academic_year = $3
         AND (staff_id = $1 OR (staff_id IS NULL AND LOWER(applicant_name) = LOWER($2)))
       ORDER BY created_at DESC`,
      [staffRow.id, staffRow.name, academicYear],
    ),
  ]);

  const rawAllotment = allotmentRes.rows[0] || null;
  const period: 'monthly' | 'yearly' =
    rawAllotment?.period === 'monthly' ? 'monthly' : 'yearly';
  const allottedDays = rawAllotment ? roundHalf(Number(rawAllotment.allottedDays || 0)) : 0;

  // Build month-by-month tracking covering currentMonth + any month with leave activity
  const activeMonths = new Set<string>([monthKey]);
  for (const row of usageRes.rows) {
    if (row.status !== 'Approved' && row.status !== 'Pending') continue;
    const sYm = (row.start_date || '').slice(0, 7);
    const eYm = (row.end_date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(sYm)) activeMonths.add(sYm);
    if (/^\d{4}-\d{2}$/.test(eYm)) activeMonths.add(eYm);
  }
  const sortedMonths = Array.from(activeMonths).sort((a, b) => b.localeCompare(a));

  const monthlyBreakdown: StaffLeaveMonthlyTrackItem[] = sortedMonths.map((mk) => {
    const b = getMonthBounds(mk);
    let mUsed = 0;
    let mPending = 0;
    for (const row of usageRes.rows) {
      if (row.status !== 'Approved' && row.status !== 'Pending') continue;
      const d = countLeaveDaysInMonth(row, b.start, b.end);
      if (d <= 0) continue;
      if (row.status === 'Approved') mUsed = roundHalf(mUsed + d);
      else mPending = roundHalf(mPending + d);
    }
    return {
      monthKey: mk,
      label: b.label,
      allottedDays: rawAllotment && period === 'monthly' ? allottedDays : null,
      usedDays: mUsed,
      pendingDays: mPending,
      remainingDays:
        rawAllotment && period === 'monthly' ? roundHalf(allottedDays - mUsed) : null,
    };
  });

  const history: StaffLeaveHistoryTrackItem[] = usageRes.rows.map((row) => {
    const countedDaysInCycle =
      row.status !== 'Approved' && row.status !== 'Pending'
        ? 0
        : rawAllotment && period === 'monthly'
          ? countLeaveDaysInMonth(row, monthBounds.start, monthBounds.end)
          : roundHalf(Number(row.days_count || 0));
    return {
      id: row.id,
      leaveType: row.leave_type,
      durationType:
        row.duration_type === 'First Half' || row.duration_type === 'Second Half'
          ? row.duration_type
          : 'Full Day',
      startDate: row.start_date,
      endDate: row.end_date,
      daysCount: roundHalf(Number(row.days_count || 0)),
      countedDaysInCycle,
      reason: row.reason,
      status:
        row.status === 'Approved' ||
        row.status === 'Rejected' ||
        row.status === 'Cancelled'
          ? row.status
          : 'Pending',
      reviewedByName: row.reviewed_by_name,
      reviewNote: row.review_note,
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
    };
  });

  if (!rawAllotment) {
    return {
      staffId: staffRow.id,
      staffName: staffRow.name,
      employeeCode: staffRow.employee_code || '',
      hasAppAccess: staffRow.has_app_access !== false,
      academicYear,
      currentMonth: monthKey,
      allotment: null,
      monthlyBreakdown,
      history,
    };
  }

  let usedDays = 0;
  let pendingDays = 0;
  for (const row of usageRes.rows) {
    if (row.status !== 'Approved' && row.status !== 'Pending') continue;
    const days =
      period === 'monthly'
        ? countLeaveDaysInMonth(row, monthBounds.start, monthBounds.end)
        : roundHalf(Number(row.days_count || 0));
    if (days <= 0) continue;
    if (row.status === 'Approved') {
      usedDays = roundHalf(usedDays + days);
    } else if (row.status === 'Pending') {
      pendingDays = roundHalf(pendingDays + days);
    }
  }

  const allotment: StaffLeaveAllotmentRow = {
    id: rawAllotment.id,
    staffId: rawAllotment.staffId,
    academicYear: rawAllotment.academicYear,
    leaveType: 'Paid Leave',
    period,
    allottedDays,
    usedDays,
    pendingDays,
    remainingDays: roundHalf(allottedDays - usedDays),
    periodLabel: period === 'monthly' ? monthBounds.label : `Session ${academicYear}`,
    note: rawAllotment.note,
    updatedBy: rawAllotment.updatedBy,
    updatedAt: rawAllotment.updatedAt,
  };

  return {
    staffId: staffRow.id,
    staffName: staffRow.name,
    employeeCode: staffRow.employee_code || '',
    hasAppAccess: staffRow.has_app_access !== false,
    academicYear,
    currentMonth: monthKey,
    allotment,
    monthlyBreakdown,
    history,
  };
}

function normalizeLeaveApplicantRole(rawRole: string, rolesJson?: unknown): string {
  if (Array.isArray(rolesJson)) {
    if (rolesJson.includes('principal')) return 'principal';
    if (rolesJson.includes('vice_principal')) return 'vice_principal';
    if (rolesJson.includes('admin')) return 'admin';
    if (rolesJson.includes('branch_head')) return 'branch_head';
    if (rolesJson.includes('class_teacher') || rolesJson.includes('assistant_teacher')) {
      return 'teacher';
    }
  }
  const lower = String(rawRole || '').trim().toLowerCase();
  if (lower === 'super_admin' || lower === 'super admin') return 'super_admin';
  if (lower === 'vice_principal' || lower.includes('vice principal')) return 'vice_principal';
  if (lower === 'principal' || lower.includes('principal')) return 'principal';
  if (lower === 'admin' || lower === 'administrator') return 'admin';
  if (lower === 'branch_head' || lower.includes('branch head')) return 'branch_head';
  return 'teacher';
}

function assertCanDecideLeaveRequest(
  target: {
    applicant_role: string;
    designation: string;
    user_id: string | null;
    applicant_name: string;
    branch_id: string;
  },
  actor: ActorContext,
) {
  const isSelf =
    (target.user_id && target.user_id === actor.userId) ||
    target.applicant_name.trim().toLowerCase() === actor.name.trim().toLowerCase();
  if (isSelf) {
    throw new HttpError(403, 'You cannot approve or reject your own leave request.');
  }

  if (actor.role === 'owner') {
    return;
  }

  const applicantKey = normalizeLeaveApplicantRole(target.applicant_role || target.designation);
  if (applicantKey === 'principal') {
    if (actor.role !== 'super_admin') {
      throw new HttpError(403, 'Principal leave requests can only be approved or rejected by Super Admin.');
    }
    return;
  }
  if (applicantKey === 'admin') {
    if (actor.role !== 'super_admin' && actor.role !== 'principal') {
      throw new HttpError(403, 'Admin leave requests can only be approved or rejected by Principal or Super Admin.');
    }
    return;
  }
  if (applicantKey === 'vice_principal') {
    if (actor.role !== 'super_admin' && actor.role !== 'principal') {
      throw new HttpError(403, 'Vice Principal leave requests can only be approved or rejected by Principal or Super Admin.');
    }
    return;
  }
  if (applicantKey === 'super_admin') {
    if (actor.role !== 'super_admin') {
      throw new HttpError(403, 'Super Admin leave requests can only be managed by Super Admin.');
    }
    return;
  }
  if (applicantKey === 'branch_head') {
    if (
      actor.role !== 'super_admin' &&
      actor.role !== 'admin' &&
      actor.role !== 'principal' &&
      actor.role !== 'vice_principal'
    ) {
      throw new HttpError(403, 'Branch Head leave requests require Admin, Principal, Vice Principal, or Super Admin approval.');
    }
    return;
  }

  if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
    throw new HttpError(403, 'Branch Head can only review leaves for their assigned branch.');
  }
  if (actor.role === 'teacher' || actor.role === 'parent') {
    throw new HttpError(403, 'You are not permitted to approve or reject leave requests.');
  }
}

const LEAVE_SELECT_COLS = `r.id,
  r.user_id AS "userId",
  r.staff_id AS "staffId",
  r.applicant_name AS "applicantName",
  r.applicant_role AS "applicantRole",
  r.employee_code AS "employeeCode",
  r.designation,
  r.branch_id AS "branchId",
  b.name AS "branchName",
  r.leave_type AS "leaveType",
  COALESCE(NULLIF(r.duration_type, ''), 'Full Day') AS "durationType",
  r.start_date AS "startDate",
  r.end_date AS "endDate",
  r.days_count::float AS "daysCount",
  r.reason,
  r.status,
  r.reviewed_by_name AS "reviewedByName",
  r.reviewed_by_role AS "reviewedByRole",
  r.review_note AS "reviewNote",
  r.reviewed_at::text AS "reviewedAt",
  r.created_at::text AS "createdAt"`;

export const staffRoleEnum = z.enum([
  'principal',
  'vice_principal',
  'branch_head',
  'class_teacher',
  'assistant_teacher',
]);

const validRolesArraySchema = z
  .array(staffRoleEnum)
  .min(1, 'Select at least one role')
  .refine(
    (roles) => {
      const unique = Array.from(new Set(roles));
      return !(unique.includes('assistant_teacher') && unique.length > 1);
    },
    'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
  );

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

const bankDetailsInputSchema = z
  .object({
    accountHolderName: z.string().max(120).optional().default(''),
    bankName: z.string().max(120).optional().default(''),
    accountNumber: z.string().max(48).optional().default(''),
    ifscCode: z.string().max(24).optional().default(''),
    bankBranchName: z.string().max(120).optional().default(''),
    upiId: z.string().max(120).optional().default(''),
  })
  .optional();

function normalizeBankDetails(raw?: z.infer<typeof bankDetailsInputSchema>) {
  return {
    accountHolderName: clampStr((raw?.accountHolderName || '').trim(), 120),
    bankName: clampStr((raw?.bankName || '').trim(), 120),
    accountNumber: clampStr((raw?.accountNumber || '').replace(/\s+/g, ''), 48),
    ifscCode: clampStr((raw?.ifscCode || '').trim().toUpperCase(), 24),
    bankBranchName: clampStr((raw?.bankBranchName || '').trim(), 120),
    upiId: clampStr((raw?.upiId || '').trim(), 120),
  };
}

function isBankDetailsComplete(b: {
  accountHolderName?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
}): boolean {
  return Boolean(
    b.accountHolderName?.trim() &&
      b.bankName?.trim() &&
      b.accountNumber?.trim() &&
      b.ifscCode?.trim(),
  );
}

function currentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const createStaffSchema = z
  .object({
    name: z.string().min(2).max(100),
    staffType: z.enum(['teaching', 'non_teaching']).optional().default('teaching'),
    hasAppAccess: z.boolean().optional(),
    email: z.string().trim().max(160).optional().default(''),
    phone: z.string().min(5).max(24),
    branchId: z.string().min(1),
    roles: z.array(staffRoleEnum).optional().default([]),
    assignedClass: z.string().optional().nullable(),
    assignedDivision: z.string().optional().nullable(),
    assignedSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
    designation: z.string().max(120).optional(),
    photoUrl: photoUrlSchema,
    bankDetails: bankDetailsInputSchema,
    appBaseUrl: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    const isNonTeaching = val.staffType === 'non_teaching';
    const effectiveAccess = val.hasAppAccess ?? !isNonTeaching;
    if (effectiveAccess && (!val.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.email))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'A valid email address is required when app access is enabled.',
      });
    }
    if (!effectiveAccess && val.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Please enter a valid email address or leave it blank.',
      });
    }
    if (!isNonTeaching && val.roles.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['roles'],
        message: 'Select at least one role for teaching staff.',
      });
    }
    const unique = Array.from(new Set(val.roles));
    if (unique.includes('assistant_teacher') && unique.length > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['roles'],
        message:
          'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
      });
    }
  });

export const updateStaffProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().min(5).max(24),
    designation: z.string().trim().max(120).optional(),
    staffType: z.enum(['teaching', 'non_teaching']).optional(),
    photoUrl: photoUrlSchema,
    bankDetails: bankDetailsInputSchema,
  })
  .superRefine((val, ctx) => {
    if (val.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Please enter a valid email address.',
      });
    }
  });

export const updateStaffAccessSchema = z.object({
  hasAppAccess: z.boolean(),
  canScanStoreQr: z.boolean().optional(),
  email: z.string().trim().max(160).optional(),
  appBaseUrl: z.string().optional(),
});

export const updateStaffSalarySchema = z.object({
  monthlySalary: z.number().min(0).max(5_000_000),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Month must be in YYYY-MM format')
    .optional(),
});

export const updateStaffRolesSchema = z.object({
  branchId: z.string().min(1),
  roles: validRolesArraySchema,
  assignedClass: z.string().optional().nullable(),
  assignedDivision: z.string().optional().nullable(),
  assignedSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  designation: z.string().max(120).optional(),
});

export const bulkStaffRowSchema = z.object({
  employeeCode: z.string().max(32).optional().default(''),
  name: z.string().min(2).max(100),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().min(5).max(24),
  branchId: z.string().min(1),
  roles: validRolesArraySchema,
  assignedClass: z.string().optional().nullable(),
  assignedDivision: z.string().optional().nullable(),
  assignedSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
});

export const bulkStaffSchema = z.object({
  rows: z.array(bulkStaffRowSchema).min(1, 'Upload at least 1 valid staff row').max(200),
  appBaseUrl: z.string().optional(),
});

const STAFF_RETURNING_COLS = `sm.id, sm.owner_id AS "ownerId", sm.employee_code AS "employeeCode", sm.name, sm.email, sm.designation, sm.branch_id AS "branchId", sm.phone, sm.roles, sm.assigned_class AS "assignedClass", sm.assigned_division AS "assignedDivision", COALESCE(sm.assigned_subjects, '[]'::jsonb) AS "assignedSubjects", sm.login_username AS "loginUsername", sm.temp_password AS "tempPassword", sm.credentials_sent_at AS "credentialsSentAt", sm.photo_url AS "photoUrl", COALESCE(NULLIF(sm.staff_type, ''), 'teaching') AS "staffType", COALESCE(sm.has_app_access, TRUE) AS "hasAppAccess", COALESCE(sm.can_scan_store_qr, FALSE) AS "canScanStoreQr", COALESCE(sm.bank_account_holder, '') AS "bankAccountHolder", COALESCE(sm.bank_name, '') AS "bankName", COALESCE(sm.bank_account_number, '') AS "bankAccountNumber", COALESCE(sm.bank_ifsc, '') AS "bankIfsc", COALESCE(sm.bank_branch_name, '') AS "bankBranchName", COALESCE(sm.upi_id, '') AS "upiId", COALESCE(sm.monthly_salary, 0)::int AS "monthlySalary", sm.salary_updated_at AS "salaryUpdatedAt", COALESCE(sm.salary_updated_by, '') AS "salaryUpdatedBy", COALESCE(sss.today_status, 'Not Marked') AS "todayStatus", COALESCE(sss.leave_status, 'None') AS "leaveStatus", COALESCE(sss.leave_reason, '') AS "leaveReason", COALESCE(NULLIF(TRIM(sm.joined_session), ''), '2026-27') AS "joinedSession"`;

function mapStaffRowForActor(row: Record<string, unknown>, actor: ActorContext) {
  const isOwner = actor.role === 'owner';
  const bankDetails = {
    accountHolderName: String(row.bankAccountHolder || ''),
    bankName: String(row.bankName || ''),
    accountNumber: String(row.bankAccountNumber || ''),
    ifscCode: String(row.bankIfsc || ''),
    bankBranchName: String(row.bankBranchName || ''),
    upiId: String(row.upiId || ''),
  };
  const {
    bankAccountHolder: _h,
    bankName: _n,
    bankAccountNumber: _a,
    bankIfsc: _i,
    bankBranchName: _b,
    upiId: _u,
    monthlySalary,
    salaryUpdatedAt,
    salaryUpdatedBy,
    ...rest
  } = row;
  return {
    ...rest,
    staffType: row.staffType === 'non_teaching' ? 'non_teaching' : 'teaching',
    hasAppAccess: row.hasAppAccess !== false,
    bankDetails,
    ...(isOwner
      ? {
          monthlySalary: Number(monthlySalary || 0),
          salaryUpdatedAt: salaryUpdatedAt || null,
          salaryUpdatedBy: String(salaryUpdatedBy || ''),
        }
      : {}),
  };
}

function buildStaffSelectSql(sessionParamIdx = 1): string {
  return `SELECT ${STAFF_RETURNING_COLS}
          FROM staff_members sm
          LEFT JOIN staff_session_status sss
            ON sss.staff_id = sm.id AND sss.academic_year = $${sessionParamIdx}`;
}

export async function upsertStaffSessionStatus(
  runner: Pick<PoolClient, 'query'>,
  staffId: string,
  academicYear: string,
  patch: {
    todayStatus?: string | null;
    leaveStatus?: string | null;
    leaveReason?: string | null;
  },
): Promise<void> {
  await ensurePartitionsForSession(runner, academicYear);
  await runner.query(
    `INSERT INTO staff_session_status (
       id, owner_id, staff_id, today_status, leave_status, leave_reason, academic_year, updated_at
     )
     VALUES (
       $1, 'demo-owner', $1,
       COALESCE($2, 'Not Marked'),
       COALESCE($3, 'None'),
       COALESCE($4, ''),
       $5,
       NOW()
     )
     ON CONFLICT (id, academic_year) DO UPDATE SET
       today_status = COALESCE($2, staff_session_status.today_status),
       leave_status = COALESCE($3, staff_session_status.leave_status),
       leave_reason = COALESCE($4, staff_session_status.leave_reason),
       updated_at = NOW()`,
    [
      staffId,
      patch.todayStatus ?? null,
      patch.leaveStatus ?? null,
      patch.leaveReason ?? null,
      academicYear,
    ],
  );
}

async function getStaffByIdForSession(
  runner: Pick<PoolClient, 'query'>,
  staffId: string,
  academicYear: string,
  actor?: ActorContext,
) {
  const res = await runner.query(`${buildStaffSelectSql(1)} WHERE sm.id = $2`, [
    academicYear,
    staffId,
  ]);
  if (!res.rows[0]) return null;
  return actor ? mapStaffRowForActor(res.rows[0], actor) : res.rows[0];
}

let staffColumnsEnsured = false;
async function ensureStaffColumns() {
  if (staffColumnsEnsured) return;
  await pool.query(`
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS photo_url TEXT;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_subjects JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS joined_session VARCHAR(32) NOT NULL DEFAULT '2026-27';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS staff_type VARCHAR(24) NOT NULL DEFAULT 'teaching';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS has_app_access BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS can_scan_store_qr BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(48) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(24) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_branch_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS upi_id VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS monthly_salary INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS salary_updated_at TIMESTAMPTZ;
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS salary_updated_by VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members DROP COLUMN IF EXISTS basic_salary;
    ALTER TABLE staff_members DROP COLUMN IF EXISTS allowances;
    ALTER TABLE staff_members DROP COLUMN IF EXISTS deductions;

    CREATE TABLE IF NOT EXISTS staff_salary_history (
      id VARCHAR(64) PRIMARY KEY,
      staff_id VARCHAR(64) NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
      month_key VARCHAR(7) NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      updated_by VARCHAR(120) NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (staff_id, month_key)
    );

    ALTER TABLE expenses ALTER COLUMN branch_id DROP NOT NULL;
    ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_branch_id_fkey;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_url TEXT;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_file_name VARCHAR(200) NOT NULL DEFAULT '';
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_mime_type VARCHAR(120) NOT NULL DEFAULT '';
  `);
  staffColumnsEnsured = true;
}

function normalizeAssignedSubjects(raw?: string[] | null): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = clampStr((item || '').trim(), 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 30) break;
  }
  return out;
}

const ROLE_TEXT: Record<z.infer<typeof staffRoleEnum>, string> = {
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  branch_head: 'Branch Head',
  class_teacher: 'Class Teacher',
  assistant_teacher: 'Assistant Teacher',
};

function buildDesignation(
  roles: z.infer<typeof staffRoleEnum>[],
  assignedClass?: string | null,
  custom?: string,
): string {
  if (custom && custom.trim()) return clampStr(custom, 120);
  const roleNames = roles.map((r) => ROLE_TEXT[r]).join(' & ');
  return assignedClass ? `${roleNames} (${assignedClass})` : roleNames;
}

function resolveStaffClassPlacement(
  roles: z.infer<typeof staffRoleEnum>[],
  rawClass?: string | null,
  rawDivision?: string | null,
): {assignedClass: string | null; assignedDivision: string | null} {
  const allowsClass = roles.includes('class_teacher') || roles.includes('assistant_teacher');
  const trimmedClass = rawClass ? rawClass.trim() : '';
  const isNoClass =
    !trimmedClass ||
    trimmedClass.toLowerCase() === 'no class' ||
    trimmedClass.toLowerCase() === 'independent';
  const assignedClass = allowsClass && !isNoClass ? clampStr(trimmedClass, 32) : null;
  const trimmedDiv = rawDivision ? rawDivision.trim() : '';
  const assignedDivision =
    assignedClass && trimmedDiv && trimmedDiv.toLowerCase() !== 'no division'
      ? clampStr(trimmedDiv, 32)
      : null;
  return {assignedClass, assignedDivision};
}

function generateTempPassword(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Sanskar@${num}`;
}

export const staffLeaveSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  reason: z.string().max(300).optional(),
});

export const expenseCategoryEnum = z.enum([
  'Rent',
  'Snacks',
  'Stationery',
  'Utilities',
  'Maintenance',
  'Salary',
  'Other',
]);

const billUrlSchema = z
  .string()
  .max(2_000)
  .refine(
    (v) => v === '' || v.startsWith('/api/storage/') || /^https?:\/\//i.test(v),
    'Invalid bill attachment URL',
  )
  .optional()
  .nullable();

export const createExpenseSchema = z.object({
  branchId: z.string().optional().nullable(),
  isCommon: z.boolean().optional().default(false),
  category: expenseCategoryEnum,
  description: z.string().min(2).max(240),
  amount: z.number().positive('Amount must be greater than zero'),
  date: z.string().min(4).max(24),
  paymentMode: z.enum(['Petty Cash', 'UPI', 'Bank Transfer']),
  billUrl: billUrlSchema,
  billDataUrl: z.string().max(10_500_000).optional().nullable(),
  billFileName: z.string().max(200).optional().default(''),
  billMimeType: z.string().max(120).optional().default(''),
});

export const updateExpenseSchema = createExpenseSchema.partial();

export const expenseDecisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  reason: z.string().max(300).optional(),
});

export const adjustInventorySchema = z.object({
  delta: z.number().int(),
  note: z.string().max(300).optional().default(''),
});

export const addInventoryStockSchema = z.object({
  quantity: z.number().int().min(1, 'Quantity to add must be at least 1'),
  sizeLabel: z.string().trim().max(40).optional().default(''),
  note: z.string().max(300).optional().default(''),
});

export const updateInventoryPriceSchema = z.object({
  unitPrice: z.number().min(0, 'Item cost cannot be negative'),
});

export const issueInventorySchema = z.object({
  studentId: z.string().min(1, 'Please select a student'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
  sizeLabel: z.string().trim().max(40).optional().default(''),
  issuedDate: z.string().max(24).optional(),
  note: z.string().max(300).optional().default(''),
});

export const createInventorySchema = z.object({
  branchId: z.string().optional().nullable(),
  isCommon: z.boolean().optional().default(false),
  feeHeadId: z.string().min(1, 'Please select a Store Item fee head'),
  category: z.enum(['Uniforms', 'Books', 'Bags', 'Stationery Kits']).optional().default('Uniforms'),
  stockQty: z.number().int().min(0).optional().default(0),
  hasSizes: z.boolean().optional().default(false),
  sizes: z
    .array(
      z.object({
        sizeLabel: z.string().trim().min(1).max(40),
        stockQty: z.number().int().min(0),
      }),
    )
    .optional()
    .default([]),
  reorderLevel: z.number().int().min(0),
  unitPrice: z.number().min(0),
});

export const transferInventorySchema = z.object({
  sourceItemId: z.string().min(1),
  toBranchId: z.string().min(1),
  quantity: z.number().int().min(1, 'Transfer quantity must be at least 1'),
  sizeLabel: z.string().trim().max(40).optional().default(''),
  note: z.string().max(300).optional().default(''),
});

export const verifyInventoryTransferSchema = z.object({
  note: z.string().max(300).optional().default(''),
});

export const rejectInventoryTransferSchema = z.object({
  reason: z.string().min(2, 'Please enter a rejection reason').max(300),
});

let inventoryColumnsEnsured = false;
async function ensureInventoryColumns() {
  if (inventoryColumnsEnsured) return;
  await pool.query(`
    ALTER TABLE inventory_items ALTER COLUMN branch_id DROP NOT NULL;
    ALTER TABLE inventory_items DROP CONSTRAINT IF EXISTS inventory_items_branch_id_fkey;
    ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS fee_head_id VARCHAR(64);

    CREATE TABLE IF NOT EXISTS inventory_transfers (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      source_item_id VARCHAR(64) NOT NULL,
      target_item_id VARCHAR(64),
      item_name VARCHAR(120) NOT NULL,
      category VARCHAR(48) NOT NULL,
      from_branch_id VARCHAR(64),
      to_branch_id VARCHAR(64) NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      status VARCHAR(24) NOT NULL DEFAULT 'Pending',
      note TEXT NOT NULL DEFAULT '',
      transferred_by VARCHAR(100) NOT NULL,
      verified_by VARCHAR(100) NOT NULL DEFAULT '',
      verified_at TIMESTAMPTZ,
      rejection_reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS from_branch_id VARCHAR(64);
    ALTER TABLE inventory_transfers ALTER COLUMN target_item_id DROP NOT NULL;
    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS status VARCHAR(24) NOT NULL DEFAULT 'Collected';
    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS verified_by VARCHAR(100) NOT NULL DEFAULT '';
    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS rejection_reason TEXT NOT NULL DEFAULT '';
    CREATE INDEX IF NOT EXISTS idx_inventory_transfers_created ON inventory_transfers(created_at DESC);

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      item_id VARCHAR(64) NOT NULL,
      movement_type VARCHAR(32) NOT NULL,
      quantity_delta INTEGER NOT NULL,
      stock_after INTEGER NOT NULL,
      from_branch_id VARCHAR(64),
      to_branch_id VARCHAR(64),
      student_id VARCHAR(64),
      student_name VARCHAR(120) NOT NULL DEFAULT '',
      student_admission_no VARCHAR(48) NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      performed_by VARCHAR(100) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_inventory_movements_item_created
      ON inventory_movements(item_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS inventory_student_issues (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      item_id VARCHAR(64) NOT NULL,
      branch_id VARCHAR(64),
      student_id VARCHAR(64) NOT NULL,
      student_name VARCHAR(120) NOT NULL,
      student_admission_no VARCHAR(48) NOT NULL DEFAULT '',
      class_name VARCHAR(40) NOT NULL DEFAULT '',
      division_name VARCHAR(40) NOT NULL DEFAULT '',
      student_branch_id VARCHAR(64),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      issued_date VARCHAR(24) NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      issued_by VARCHAR(100) NOT NULL,
      coupon_id VARCHAR(64),
      coupon_code VARCHAR(40) NOT NULL DEFAULT '',
      receipt_no VARCHAR(64) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS coupon_id VARCHAR(64);
    ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40) NOT NULL DEFAULT '';
    ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS receipt_no VARCHAR(64) NOT NULL DEFAULT '';

    CREATE INDEX IF NOT EXISTS idx_inventory_student_issues_item_created
      ON inventory_student_issues(item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inventory_student_issues_student
      ON inventory_student_issues(student_id);
  `);
  await ensureInventorySizeTables();
  inventoryColumnsEnsured = true;
}

const INVENTORY_SELECT_COLS = `id, owner_id AS "ownerId", CASE WHEN COALESCE(is_common, FALSE) OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId", COALESCE(is_common, FALSE) OR branch_id IS NULL AS "isCommon", fee_head_id AS "feeHeadId", item_name AS "itemName", category, stock_qty AS "stockQty", reorder_level AS "reorderLevel", unit_price AS "unitPrice", COALESCE(has_sizes, FALSE) AS "hasSizes"`;
const INVENTORY_TRANSFER_SELECT_COLS = `t.id, t.owner_id AS "ownerId", t.source_item_id AS "sourceItemId", t.target_item_id AS "targetItemId", t.item_name AS "itemName", t.category, COALESCE(t.size_label, '') AS "sizeLabel", CASE WHEN t.from_branch_id IS NULL OR t.from_branch_id = 'COMMON' THEN 'COMMON' ELSE t.from_branch_id END AS "fromBranchId", CASE WHEN t.from_branch_id IS NULL OR t.from_branch_id = 'COMMON' THEN 'Main Store' ELSE COALESCE(fb.name, t.from_branch_id) END AS "fromBranchName", t.to_branch_id AS "toBranchId", CASE WHEN t.to_branch_id = 'COMMON' THEN 'Main Store' ELSE COALESCE(tb.name, t.to_branch_id) END AS "toBranchName", t.quantity, COALESCE(t.status, 'Collected') AS status, t.note, t.transferred_by AS "transferredBy", COALESCE(t.verified_by, '') AS "verifiedBy", t.verified_at AS "verifiedAt", COALESCE(t.rejection_reason, '') AS "rejectionReason", t.created_at AS "createdAt"`;

async function appendInventoryMovement(
  client: PoolClient,
  params: {
    itemId: string;
    movementType:
      | 'initial'
      | 'add'
      | 'transfer_in'
      | 'transfer_out'
      | 'transfer_return'
      | 'issue_student'
      | 'adjustment';
    quantityDelta: number;
    stockAfter: number;
    sizeLabel?: string;
    fromBranchId?: string | null;
    toBranchId?: string | null;
    studentId?: string | null;
    studentName?: string;
    studentAdmissionNo?: string;
    note?: string;
    performedBy: string;
  },
) {
  const id = sanitizeId(`mov-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
  const res = await client.query(
    `INSERT INTO inventory_movements (
       id, owner_id, item_id, movement_type, quantity_delta, stock_after, size_label,
       from_branch_id, to_branch_id, student_id, student_name, student_admission_no,
       note, performed_by
     )
     VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING
       id, owner_id AS "ownerId", item_id AS "itemId",
       movement_type AS "movementType", quantity_delta AS "quantityDelta",
       stock_after AS "stockAfter",
       COALESCE(size_label, '') AS "sizeLabel",
       CASE WHEN from_branch_id = 'COMMON' THEN 'COMMON' ELSE from_branch_id END AS "fromBranchId",
       CASE WHEN to_branch_id = 'COMMON' THEN 'COMMON' ELSE to_branch_id END AS "toBranchId",
       student_id AS "studentId", student_name AS "studentName",
       student_admission_no AS "studentAdmissionNo",
       note, performed_by AS "performedBy", created_at AS "createdAt"`,
    [
      id,
      params.itemId,
      params.movementType,
      params.quantityDelta,
      params.stockAfter,
      clampStr((params.sizeLabel || '').trim(), 40),
      params.fromBranchId ?? null,
      params.toBranchId ?? null,
      params.studentId ?? null,
      clampStr(params.studentName || '', 120),
      clampStr(params.studentAdmissionNo || '', 48),
      clampStr((params.note || '').trim(), 300),
      clampStr(params.performedBy, 100),
    ],
  );
  return res.rows[0];
}

function resolveExpenseBillAttachment(input: {
  billUrl?: string | null;
  billDataUrl?: string | null;
  billFileName?: string;
  billMimeType?: string;
  fallbackName?: string;
}): {billUrl: string | null; billFileName: string; billMimeType: string} {
  if (input.billDataUrl && input.billDataUrl.trim().startsWith('data:')) {
    const dataUrl = input.billDataUrl.trim();
    const isPdf = dataUrl.startsWith('data:application/pdf');
    const saved = storageService.saveBase64File({
      category: isPdf ? 'documents' : 'images',
      folder: 'expenses',
      fileName: input.billFileName || input.fallbackName || 'expense-bill',
      dataUrl,
    });
    return {
      billUrl: saved.url,
      billFileName: clampStr(input.billFileName || saved.fileName, 200),
      billMimeType: clampStr(input.billMimeType || saved.mimeType, 120),
    };
  }
  const cleanUrl = input.billUrl ? input.billUrl.trim() : '';
  return {
    billUrl: cleanUrl || null,
    billFileName: cleanUrl ? clampStr(input.billFileName || '', 200) : '',
    billMimeType: cleanUrl ? clampStr(input.billMimeType || '', 120) : '',
  };
}

const EXPENSE_SELECT_COLS = `id, owner_id AS "ownerId", CASE WHEN COALESCE(is_common, FALSE) OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId", COALESCE(is_common, FALSE) OR branch_id IS NULL AS "isCommon", category, description, amount, date, payment_mode AS "paymentMode", approval_status AS "approvalStatus", logged_by AS "loggedBy", bill_url AS "billUrl", COALESCE(bill_file_name, '') AS "billFileName", COALESCE(bill_mime_type, '') AS "billMimeType"`;

export const operationsService = {
  async listStaff(actor: ActorContext) {
    await ensureStaffColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `${buildStaffSelectSql(1)} ${isBranchScoped ? 'WHERE sm.branch_id = $2' : ''} ORDER BY sm.employee_code ASC`,
      isBranchScoped ? [activeSession, actor.assignedBranchId] : [activeSession],
    );
    return res.rows.map((r) => mapStaffRowForActor(r, actor));
  },

  async createStaff(input: z.infer<typeof createStaffSchema>, actor: ActorContext) {
    await ensureStaffColumns();
    const id = sanitizeId(`stf-${Date.now()}`);
    const staffType = input.staffType === 'non_teaching' ? 'non_teaching' : 'teaching';
    const hasAppAccess = input.hasAppAccess ?? staffType === 'teaching';
    const cleanEmail = clampStr((input.email || '').trim().toLowerCase(), 160);
    const roles = Array.from(new Set(input.roles || []));
    if (roles.includes('assistant_teacher') && roles.length > 1) {
      throw new HttpError(
        400,
        'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
      );
    }
    const {assignedClass, assignedDivision} =
      staffType === 'non_teaching'
        ? {assignedClass: null, assignedDivision: null}
        : resolveStaffClassPlacement(roles, input.assignedClass, input.assignedDivision);
    const assignedSubjects =
      staffType === 'non_teaching' ? [] : normalizeAssignedSubjects(input.assignedSubjects);
    const designation =
      input.designation && input.designation.trim()
        ? clampStr(input.designation.trim(), 120)
        : staffType === 'non_teaching'
          ? 'Support Staff'
          : buildDesignation(roles, assignedClass);
    const bank = normalizeBankDetails(input.bankDetails);
    const tempPassword = hasAppAccess ? generateTempPassword() : '';
    const sentAt = hasAppAccess ? new Date().toISOString() : null;
    const appUrl = input.appBaseUrl || 'http://localhost:3001';

    return withTransaction(async (client) => {
      if (cleanEmail) {
        const existingEmail = await client.query(
          'SELECT id FROM staff_members WHERE LOWER(email) = LOWER($1)',
          [cleanEmail],
        );
        if (existingEmail.rows[0]) {
          throw new HttpError(409, `A staff account with email "${cleanEmail}" already exists.`);
        }
      }

      const branchRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        input.branchId,
      ]);
      const branchName = branchRes.rows[0]?.name || 'Branch';

      const codeRes = await client.query<{employee_code: string}>('SELECT employee_code FROM staff_members');
      let nextNum = 101 + codeRes.rows.length;
      for (const r of codeRes.rows) {
        const m = /^EMP-(\d+)$/i.exec(r.employee_code);
        if (m) nextNum = Math.max(nextNum, Number(m[1]) + 1);
      }
      const employeeCode = `EMP-${nextNum}`;

      const cleanPhotoInput = input.photoUrl?.trim() ? input.photoUrl.trim() : null;
      const storedPhotoUrl =
        cleanPhotoInput && cleanPhotoInput.startsWith('data:image/')
          ? storageService.saveBase64File({
              category: 'images',
              folder: 'staff',
              fileName: `${input.name}-profile`,
              dataUrl: cleanPhotoInput,
            }).url
          : cleanPhotoInput;

      const joinedSession = await getGlobalActiveSessionName(client);
      await client.query(
        `INSERT INTO staff_members (
           id, owner_id, employee_code, name, email, designation, branch_id, phone, roles,
           assigned_class, assigned_division, assigned_subjects, login_username, temp_password,
           credentials_sent_at, photo_url, staff_type, has_app_access,
           bank_account_holder, bank_name, bank_account_number, bank_ifsc, bank_branch_name, upi_id,
           today_status, leave_status, leave_reason, joined_session
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,'Not Marked','None','',$24)`,
        [
          id,
          employeeCode,
          clampStr(input.name, 100),
          cleanEmail,
          designation,
          input.branchId,
          clampStr(input.phone, 24),
          JSON.stringify(roles),
          assignedClass,
          assignedDivision,
          JSON.stringify(assignedSubjects),
          hasAppAccess ? cleanEmail : '',
          tempPassword,
          sentAt,
          storedPhotoUrl,
          staffType,
          hasAppAccess,
          bank.accountHolderName,
          bank.bankName,
          bank.accountNumber,
          bank.ifscCode,
          bank.bankBranchName,
          bank.upiId,
          joinedSession,
        ],
      );
      const staff = await getStaffByIdForSession(client, id, joinedSession, actor);
      const roleLabels =
        roles.length > 0 ? roles.map((r) => ROLE_TEXT[r]).join(', ') : designation;

      const auditLog = await auditRepository.append(
        {
          action:
            staffType === 'non_teaching'
              ? 'Non-Teaching Staff Added'
              : hasAppAccess
                ? 'Staff Added & Credentials Prepared'
                : 'Staff Added (No App Access)',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Added ${staff.name} (${staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'} · ${roleLabels}${hasAppAccess ? ` · App Access ON` : ` · App Access OFF`}${bank.bankName ? ` · Bank: ${bank.bankName}` : ''}).`,
        },
        client,
      );

      const emailDispatch = hasAppAccess && cleanEmail
        ? {
            to: cleanEmail,
            staffName: staff.name,
            appUrl,
            username: cleanEmail,
            tempPassword,
            roles,
            branchName,
            assignedClass,
            assignedDivision,
            assignedSubjects,
            dispatchedVia: 'prepared' as const,
            note: 'Credentials saved in database. Email preview ready to copy or open in your mail app.',
          }
        : null;

      return {staff, auditLog, emailDispatch};
    });
  },

  async updateStaffProfile(
    id: string,
    input: z.infer<typeof updateStaffProfileSchema>,
    actor: ActorContext,
  ) {
    await ensureStaffColumns();
    const cleanEmail = clampStr((input.email || '').trim().toLowerCase(), 160);
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        name: string;
        designation: string;
        photo_url: string | null;
        staff_type: string;
        has_app_access: boolean;
        bank_account_holder: string;
        bank_name: string;
        bank_account_number: string;
        bank_ifsc: string;
        bank_branch_name: string;
        upi_id: string;
      }>(
        `SELECT branch_id, name, designation, photo_url,
                COALESCE(NULLIF(staff_type, ''), 'teaching') AS staff_type,
                COALESCE(has_app_access, TRUE) AS has_app_access,
                COALESCE(bank_account_holder, '') AS bank_account_holder,
                COALESCE(bank_name, '') AS bank_name,
                COALESCE(bank_account_number, '') AS bank_account_number,
                COALESCE(bank_ifsc, '') AS bank_ifsc,
                COALESCE(bank_branch_name, '') AS bank_branch_name,
                COALESCE(upi_id, '') AS upi_id
         FROM staff_members WHERE id = $1`,
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Staff member not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only update staff in their assigned branch.');
      }

      if (target.has_app_access && !cleanEmail) {
        throw new HttpError(400, 'Email ID is required while app access is enabled.');
      }
      if (cleanEmail) {
        const dupEmail = await client.query(
          'SELECT id FROM staff_members WHERE LOWER(email) = LOWER($1) AND id <> $2',
          [cleanEmail, id],
        );
        if (dupEmail.rows[0]) {
          throw new HttpError(409, `Another staff account with email "${cleanEmail}" already exists.`);
        }
      }

      let nextPhotoUrl: string | null = target.photo_url;
      if (input.photoUrl !== undefined) {
        const trimmed = input.photoUrl ? input.photoUrl.trim() : '';
        if (!trimmed) {
          nextPhotoUrl = null;
        } else if (trimmed.startsWith('data:image/')) {
          nextPhotoUrl = storageService.saveBase64File({
            category: 'images',
            folder: 'staff',
            fileName: `${input.name}-profile`,
            dataUrl: trimmed,
          }).url;
        } else {
          nextPhotoUrl = trimmed;
        }
        if (target.photo_url && target.photo_url !== nextPhotoUrl) {
          storageService.deleteByUrl(target.photo_url);
        }
      }

      const nextDesignation =
        input.designation !== undefined && input.designation.trim()
          ? clampStr(input.designation.trim(), 120)
          : target.designation;
      const nextStaffType = input.staffType || target.staff_type;
      const nextBank = input.bankDetails
        ? normalizeBankDetails(input.bankDetails)
        : {
            accountHolderName: target.bank_account_holder,
            bankName: target.bank_name,
            accountNumber: target.bank_account_number,
            ifscCode: target.bank_ifsc,
            bankBranchName: target.bank_branch_name,
            upiId: target.upi_id,
          };

      const activeSession = await getActiveAcademicSessionName(client, actor);
      await client.query(
        `UPDATE staff_members
         SET name = $1,
             email = $2,
             login_username = CASE WHEN COALESCE(has_app_access, TRUE) THEN $2 ELSE login_username END,
             phone = $3,
             designation = $4,
             photo_url = $5,
             staff_type = $6,
             bank_account_holder = $7,
             bank_name = $8,
             bank_account_number = $9,
             bank_ifsc = $10,
             bank_branch_name = $11,
             upi_id = $12
         WHERE id = $13`,
        [
          clampStr(input.name, 100),
          cleanEmail,
          clampStr(input.phone, 24),
          nextDesignation,
          nextPhotoUrl,
          nextStaffType,
          nextBank.accountHolderName,
          nextBank.bankName,
          nextBank.accountNumber,
          nextBank.ifscCode,
          nextBank.bankBranchName,
          nextBank.upiId,
          id,
        ],
      );
      const staff = await getStaffByIdForSession(client, id, activeSession, actor);
      const auditLog = await auditRepository.append(
        {
          action: 'Staff Profile Updated',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: staff.branchId,
          details: `Updated profile details${input.bankDetails ? ' and bank details' : ''} for ${staff.name} (${staff.employeeCode}).`,
        },
        client,
      );

      return {staff, auditLog};
    });
  },

  async updateStaffAccess(
    id: string,
    input: z.infer<typeof updateStaffAccessSchema>,
    actor: ActorContext,
  ) {
    if (actor.role !== 'super_admin' && actor.role !== 'admin') {
      throw new HttpError(403, 'Only Admin and Super Admin can edit app access for staff.');
    }
    await ensureStaffColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        name: string;
        email: string;
        branch_id: string;
        roles: z.infer<typeof staffRoleEnum>[];
        assigned_class: string | null;
        assigned_division: string | null;
        assigned_subjects: string[] | null;
        temp_password: string;
        staff_type: string;
      }>(
        `SELECT id, name, COALESCE(email, '') AS email, branch_id, roles, assigned_class, assigned_division, assigned_subjects, COALESCE(temp_password, '') AS temp_password, COALESCE(NULLIF(staff_type, ''), 'teaching') AS staff_type
         FROM staff_members WHERE id = $1`,
        [id],
      );
      const stf = existing.rows[0];
      if (!stf) throw new HttpError(404, 'Staff member not found');

      const nextEmail = clampStr((input.email !== undefined ? input.email : stf.email).trim().toLowerCase(), 160);
      if (input.hasAppAccess) {
        if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          throw new HttpError(400, 'Enter a valid email address before enabling app access.');
        }
        const dup = await client.query(
          'SELECT id FROM staff_members WHERE LOWER(email) = LOWER($1) AND id <> $2',
          [nextEmail, id],
        );
        if (dup.rows[0]) {
          throw new HttpError(409, `Another staff account with email "${nextEmail}" already exists.`);
        }
      }

      const nextTempPass = input.hasAppAccess ? stf.temp_password || generateTempPassword() : stf.temp_password;
      const sentAt = input.hasAppAccess ? new Date().toISOString() : null;

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const nextCanScan = input.hasAppAccess ? Boolean(input.canScanStoreQr ?? false) : false;
      await client.query(
        `UPDATE staff_members
         SET has_app_access = $1,
             can_scan_store_qr = $2,
             email = $3,
             login_username = CASE WHEN $1 THEN $3 ELSE login_username END,
             temp_password = $4,
             credentials_sent_at = CASE WHEN $1 THEN COALESCE(credentials_sent_at, $5) ELSE credentials_sent_at END
         WHERE id = $6`,
        [input.hasAppAccess, nextCanScan, nextEmail, nextTempPass, sentAt, id],
      );

      const branchRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        stf.branch_id,
      ]);
      const branchName = branchRes.rows[0]?.name || 'Branch';

      const staff = await getStaffByIdForSession(client, id, activeSession, actor);
      const auditLog = await auditRepository.append(
        {
          action: input.hasAppAccess ? 'Staff App Access Enabled' : 'Staff App Access Disabled',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: stf.branch_id,
          details: `${actor.roleLabel} turned app access ${input.hasAppAccess ? 'ON' : 'OFF'}${input.hasAppAccess ? ` (Store QR Scanner: ${nextCanScan ? 'ON' : 'OFF'})` : ''} for ${stf.name} (${stf.staff_type === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}).`,
        },
        client,
      );

      const emailDispatch = input.hasAppAccess && nextEmail
        ? {
            to: nextEmail,
            staffName: stf.name,
            appUrl: input.appBaseUrl || 'http://localhost:3001',
            username: nextEmail,
            tempPassword: nextTempPass,
            roles: stf.roles || [],
            branchName,
            assignedClass: stf.assigned_class,
            assignedDivision: stf.assigned_division,
            assignedSubjects: stf.assigned_subjects || [],
            dispatchedVia: 'prepared' as const,
            note: 'App access enabled and credentials ready to share.',
          }
        : null;

      return {staff, auditLog, emailDispatch};
    });
  },

  async updateStaffSalary(
    id: string,
    input: z.infer<typeof updateStaffSalarySchema>,
    actor: ActorContext,
  ) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can set or edit staff salary.');
    }
    await ensureStaffColumns();
    const amount = Math.max(0, Math.round(input.monthlySalary));
    const monthKey = input.month || currentMonthKey();

    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        name: string;
        employee_code: string;
        branch_id: string;
        monthly_salary: number;
      }>(
        'SELECT id, name, employee_code, branch_id, COALESCE(monthly_salary, 0)::int AS monthly_salary FROM staff_members WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Staff member not found');

      const activeSession = await getActiveAcademicSessionName(client, actor);
      await client.query(
        `UPDATE staff_members
         SET monthly_salary = $1,
             salary_updated_at = NOW(),
             salary_updated_by = $2
         WHERE id = $3`,
        [amount, actor.name, id],
      );

      const histId = sanitizeId(`sal-${id}-${monthKey}`);
      await client.query(
        `INSERT INTO staff_salary_history (id, staff_id, month_key, amount, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (staff_id, month_key) DO UPDATE SET
           amount = EXCLUDED.amount,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [histId, id, monthKey, amount, actor.name],
      );

      const staff = await getStaffByIdForSession(client, id, activeSession, actor);
      const auditLog = await auditRepository.append(
        {
          action: 'Staff Salary Updated',
          module: 'Salary',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Updated monthly salary for ${target.name} (${target.employee_code}) from ₹${target.monthly_salary.toLocaleString('en-IN')} to ₹${amount.toLocaleString('en-IN')} (Month: ${monthKey}).`,
        },
        client,
      );

      return {staff, month: monthKey, monthlySalary: amount, auditLog};
    });
  },

  async getSalaryReport(monthKey: string, actor: ActorContext) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can access the bank salary report.');
    }
    await ensureStaffColumns();
    const cleanMonth = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : currentMonthKey();
    const res = await pool.query<{
      id: string;
      employeeCode: string;
      name: string;
      designation: string;
      staffType: string;
      hasAppAccess: boolean;
      branchId: string;
      branchName: string;
      phone: string;
      bankAccountHolder: string;
      bankName: string;
      bankAccountNumber: string;
      bankIfsc: string;
      bankBranchName: string;
      upiId: string;
      monthlySalary: number;
      salaryUpdatedAt: string | null;
      salaryUpdatedBy: string;
    }>(
      `SELECT sm.id,
              sm.employee_code AS "employeeCode",
              sm.name,
              sm.designation,
              COALESCE(NULLIF(sm.staff_type, ''), 'teaching') AS "staffType",
              COALESCE(sm.has_app_access, TRUE) AS "hasAppAccess",
              sm.branch_id AS "branchId",
              COALESCE(b.name, 'Main Branch') AS "branchName",
              sm.phone,
              COALESCE(sm.bank_account_holder, '') AS "bankAccountHolder",
              COALESCE(sm.bank_name, '') AS "bankName",
              COALESCE(sm.bank_account_number, '') AS "bankAccountNumber",
              COALESCE(sm.bank_ifsc, '') AS "bankIfsc",
              COALESCE(sm.bank_branch_name, '') AS "bankBranchName",
              COALESCE(sm.upi_id, '') AS "upiId",
              COALESCE(ssh.amount, sm.monthly_salary, 0)::int AS "monthlySalary",
              COALESCE(ssh.updated_at, sm.salary_updated_at)::text AS "salaryUpdatedAt",
              COALESCE(NULLIF(ssh.updated_by, ''), sm.salary_updated_by, '') AS "salaryUpdatedBy"
       FROM staff_members sm
       LEFT JOIN branches b ON b.id = sm.branch_id
       LEFT JOIN staff_salary_history ssh
         ON ssh.staff_id = sm.id AND ssh.month_key = $1
       ORDER BY b.name ASC, sm.employee_code ASC`,
      [cleanMonth],
    );

    const rows = res.rows.map((r) => {
      const bankDetails = {
        accountHolderName: r.bankAccountHolder,
        bankName: r.bankName,
        accountNumber: r.bankAccountNumber,
        ifscCode: r.bankIfsc,
        bankBranchName: r.bankBranchName,
        upiId: r.upiId,
      };
      const hasCompleteBankDetails = isBankDetailsComplete(bankDetails);
      return {
        id: r.id,
        employeeCode: r.employeeCode,
        name: r.name,
        designation: r.designation,
        staffType: r.staffType === 'non_teaching' ? 'non_teaching' : 'teaching',
        hasAppAccess: r.hasAppAccess !== false,
        branchId: r.branchId,
        branchName: r.branchName,
        phone: r.phone,
        bankDetails,
        hasCompleteBankDetails,
        monthlySalary: Number(r.monthlySalary || 0),
        salaryUpdatedAt: r.salaryUpdatedAt,
        salaryUpdatedBy: r.salaryUpdatedBy,
      };
    });

    const totalAmount = rows.reduce((sum, r) => sum + r.monthlySalary, 0);
    const readyCount = rows.filter((r) => r.monthlySalary > 0 && r.hasCompleteBankDetails).length;
    const missingBankCount = rows.filter((r) => r.monthlySalary > 0 && !r.hasCompleteBankDetails).length;

    return {
      month: cleanMonth,
      generatedAt: new Date().toISOString(),
      totalStaff: rows.length,
      totalAmount,
      readyCount,
      missingBankCount,
      rows,
    };
  },

  async updateStaffRoles(
    id: string,
    input: z.infer<typeof updateStaffRolesSchema>,
    actor: ActorContext,
  ) {
    await ensureStaffColumns();
    const roles = Array.from(new Set(input.roles));
    if (roles.includes('assistant_teacher') && roles.length > 1) {
      throw new HttpError(
        400,
        'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
      );
    }
    const {assignedClass, assignedDivision} = resolveStaffClassPlacement(
      roles,
      input.assignedClass,
      input.assignedDivision,
    );
    const assignedSubjects = normalizeAssignedSubjects(input.assignedSubjects);
    const designation = buildDesignation(roles, assignedClass, input.designation);

    return withTransaction(async (client) => {
      const existing = await client.query<{name: string}>(
        'SELECT name FROM staff_members WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');

      const activeSession = await getActiveAcademicSessionName(client, actor);
      await client.query(
        `UPDATE staff_members
         SET branch_id = $1, roles = $2::jsonb, assigned_class = $3, assigned_division = $4, assigned_subjects = $5::jsonb, designation = $6
         WHERE id = $7`,
        [
          input.branchId,
          JSON.stringify(roles),
          assignedClass,
          assignedDivision,
          JSON.stringify(assignedSubjects),
          designation,
          id,
        ],
      );
      const staff = await getStaffByIdForSession(client, id, activeSession);
      const roleLabels = roles.map((r) => ROLE_TEXT[r]).join(', ');

      const auditLog = await auditRepository.append(
        {
          action: 'Staff Roles Updated',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Updated ${staff.name} role(s) to: ${roleLabels}${assignedClass ? ` (${assignedClass} ${assignedDivision || ''})` : ''}${assignedSubjects.length > 0 ? ` · Subjects: ${assignedSubjects.join(', ')}` : ''}.`,
        },
        client,
      );

      return {staff, auditLog};
    });
  },

  async resendCredentials(id: string, appBaseUrl: string, actor: ActorContext) {
    await ensureStaffColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        name: string;
        email: string;
        branch_id: string;
        roles: z.infer<typeof staffRoleEnum>[];
        assigned_class: string | null;
        assigned_division: string | null;
        assigned_subjects: string[] | null;
        temp_password: string;
      }>(
        'SELECT id, name, email, branch_id, roles, assigned_class, assigned_division, assigned_subjects, temp_password FROM staff_members WHERE id = $1',
        [id],
      );
      const stf = existing.rows[0];
      if (!stf) throw new HttpError(404, 'Staff member not found');
      if (!stf.email) throw new HttpError(400, 'No email address saved for this staff member');

      const branchRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        stf.branch_id,
      ]);
      const branchName = branchRes.rows[0]?.name || 'Branch';
      const tempPassword = stf.temp_password || generateTempPassword();
      const sentAt = new Date().toISOString();

      const activeSession = await getActiveAcademicSessionName(client, actor);
      await client.query(
        `UPDATE staff_members
         SET login_username = $1, temp_password = $2, credentials_sent_at = $3
         WHERE id = $4`,
        [stf.email, tempPassword, sentAt, id],
      );
      const updatedStaff = await getStaffByIdForSession(client, id, activeSession);

      const auditLog = await auditRepository.append(
        {
          action: 'Staff Login Invite Prepared',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: stf.branch_id,
          details: `Prepared app link and login credentials email for ${stf.name} (${stf.email}).`,
        },
        client,
      );

      return {
        staff: updatedStaff,
        auditLog,
        emailDispatch: {
          to: stf.email,
          staffName: stf.name,
          appUrl: appBaseUrl || 'http://localhost:3001',
          username: stf.email,
          tempPassword,
          roles: stf.roles || [],
          branchName,
          assignedClass: stf.assigned_class,
          assignedDivision: stf.assigned_division,
          assignedSubjects: stf.assigned_subjects || [],
          dispatchedVia: 'prepared' as const,
          note: 'Credentials saved in database. Email preview ready to copy or open in your mail app.',
        },
      };
    });
  },

  async bulkUpsertStaff(input: z.infer<typeof bulkStaffSchema>, actor: ActorContext) {
    const appUrl = input.appBaseUrl || 'http://localhost:3001';
    const sentAt = new Date().toISOString();

    return withTransaction(async (client) => {
      const branchRows = await client.query<{id: string; name: string}>(
        'SELECT id, name FROM branches',
      );
      const branchNameById = new Map(branchRows.rows.map((b) => [b.id, b.name]));

      const existingStaffRows = await client.query<{
        id: string;
        employee_code: string;
        email: string;
      }>('SELECT id, employee_code, email FROM staff_members');

      const byCode = new Map(
        existingStaffRows.rows.map((r) => [r.employee_code.toUpperCase(), r.id]),
      );
      const byEmail = new Map(
        existingStaffRows.rows
          .filter((r) => Boolean(r.email))
          .map((r) => [r.email.toLowerCase(), r.id]),
      );

      let nextNum = 101 + existingStaffRows.rows.length;
      for (const r of existingStaffRows.rows) {
        const m = /^EMP-(\d+)$/i.exec(r.employee_code);
        if (m) nextNum = Math.max(nextNum, Number(m[1]) + 1);
      }

      let createdCount = 0;
      let updatedCount = 0;
      const emailDispatches: Array<{
        to: string;
        staffName: string;
        appUrl: string;
        username: string;
        tempPassword: string;
        roles: z.infer<typeof staffRoleEnum>[];
        branchName: string;
        assignedClass?: string | null;
        assignedDivision?: string | null;
        assignedSubjects?: string[];
        dispatchedVia: 'prepared';
        note: string;
      }> = [];

      for (let i = 0; i < input.rows.length; i += 1) {
        const row = input.rows[i];
        const branchName = branchNameById.get(row.branchId);
        if (!branchName) {
          throw new HttpError(400, `Row ${i + 1} (${row.name}): Invalid branch selected.`);
        }

        const roles = Array.from(new Set(row.roles));
        if (roles.includes('assistant_teacher') && roles.length > 1) {
          throw new HttpError(
            400,
            `Row ${i + 1} (${row.name}): Assistant Teacher is an independent role and cannot be combined.`,
          );
        }

        const cleanEmail = clampStr(row.email.toLowerCase(), 160);
        const {assignedClass, assignedDivision} = resolveStaffClassPlacement(
          roles,
          row.assignedClass,
          row.assignedDivision,
        );
        const assignedSubjects = normalizeAssignedSubjects(row.assignedSubjects);
        const designation = buildDesignation(roles, assignedClass);

        const matchId = byEmail.get(cleanEmail);

        if (matchId) {
          await client.query(
            `UPDATE staff_members
             SET name = $1,
                 email = $2,
                 login_username = $2,
                 phone = $3,
                 branch_id = $4,
                 roles = $5::jsonb,
                 assigned_class = $6,
                 assigned_division = $7,
                 assigned_subjects = $8::jsonb,
                 designation = $9
             WHERE id = $10`,
            [
              clampStr(row.name, 100),
              cleanEmail,
              clampStr(row.phone, 24),
              row.branchId,
              JSON.stringify(roles),
              assignedClass,
              assignedDivision,
              JSON.stringify(assignedSubjects),
              designation,
              matchId,
            ],
          );
          byEmail.set(cleanEmail, matchId);
          updatedCount += 1;
        } else {
          const id = sanitizeId(`stf-${Date.now()}-${i}`);
          let employeeCode = `EMP-${nextNum}`;
          while (byCode.has(employeeCode)) {
            nextNum += 1;
            employeeCode = `EMP-${nextNum}`;
          }
          nextNum += 1;
          const tempPassword = generateTempPassword();

          const bulkJoinedSession = await getGlobalActiveSessionName(client);
          await client.query(
            `INSERT INTO staff_members (id, owner_id, employee_code, name, email, designation, branch_id, phone, roles, assigned_class, assigned_division, assigned_subjects, login_username, temp_password, credentials_sent_at, today_status, leave_status, leave_reason, joined_session)
             VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,$12,$13,$14,'Not Marked','None','',$15)`,
            [
              id,
              employeeCode,
              clampStr(row.name, 100),
              cleanEmail,
              designation,
              row.branchId,
              clampStr(row.phone, 24),
              JSON.stringify(roles),
              assignedClass,
              assignedDivision,
              JSON.stringify(assignedSubjects),
              cleanEmail,
              tempPassword,
              sentAt,
              bulkJoinedSession,
            ],
          );
          byCode.set(employeeCode.toUpperCase(), id);
          byEmail.set(cleanEmail, id);
          createdCount += 1;
          emailDispatches.push({
            to: cleanEmail,
            staffName: clampStr(row.name, 100),
            appUrl,
            username: cleanEmail,
            tempPassword,
            roles,
            branchName,
            assignedClass,
            assignedDivision,
            assignedSubjects,
            dispatchedVia: 'prepared',
            note: 'Credentials saved in database. Ready to share.',
          });
        }
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const listRes = await client.query(`${buildStaffSelectSql(1)} ORDER BY sm.employee_code ASC`, [
        activeSession,
      ]);
      const auditLog = await auditRepository.append(
        {
          action: 'Bulk Staff Excel Upload',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Bulk uploaded Excel sheet: ${createdCount} new staff added, ${updatedCount} existing staff updated.`,
        },
        client,
      );

      return {
        createdCount,
        updatedCount,
        staffList: listRes.rows,
        auditLog,
        emailDispatches,
      };
    });
  },

  async buildStaffBulkTemplate(): Promise<Buffer> {
    const [branchRes, classRes, divRes] = await Promise.all([
      pool.query<{name: string}>('SELECT name FROM branches ORDER BY name ASC'),
      pool.query<{class_name: string}>(
        "SELECT DISTINCT class_name FROM class_divisions WHERE class_name <> '' ORDER BY class_name ASC",
      ),
      pool.query<{division_name: string}>(
        "SELECT DISTINCT division_name FROM class_divisions WHERE division_name <> '' ORDER BY division_name ASC",
      ),
    ]);

    const branchNames = branchRes.rows.map((r) => r.name);
    if (branchNames.length === 0) branchNames.push('Main Branch');

    const roleOptions = [
      'Principal',
      'Vice Principal',
      'Branch Head',
      'Class Teacher',
      'Branch Head + Class Teacher',
      'Assistant Teacher',
    ];
    const classOptions = Array.from(
      new Set(['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG', ...classRes.rows.map((r) => r.class_name)]),
    );
    const divisionOptions = Array.from(
      new Set(['No Division', 'Division A', 'Division B', ...divRes.rows.map((r) => r.division_name)]),
    );

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sanskar ERP';
    wb.created = new Date();

    const wsData = wb.addWorksheet('Staff Data', {
      views: [{state: 'frozen', ySplit: 1}],
    });

    wsData.columns = [
      {header: 'Full Name', key: 'name', width: 24},
      {header: 'Email ID', key: 'email', width: 34},
      {header: 'Mobile Number', key: 'phone', width: 18},
      {header: 'Branch Name', key: 'branchName', width: 24},
      {header: 'Role(s)', key: 'roles', width: 30},
      {header: 'Assigned Class', key: 'assignedClass', width: 18},
      {header: 'Assigned Division', key: 'assignedDivision', width: 20},
      {header: 'Assigned Subjects', key: 'assignedSubjects', width: 28},
    ];

    const headerRow = wsData.getRow(1);
    headerRow.font = {bold: true, size: 11, color: {argb: 'FF5B21B6'}};
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFF5F3FF'},
    };
    headerRow.height = 24;

    wsData.addRow({
      name: 'Kavita Joshi',
      email: 'kavita.joshi@sanskarpreschool.in',
      phone: '+91 98220 55441',
      branchName: branchNames[0],
      roles: 'Branch Head + Class Teacher',
      assignedClass: 'Nursery',
      assignedDivision: 'Division A',
      assignedSubjects: 'English Phonics, Number Work',
    });

    wsData.addRow({
      name: 'Sneha Pawar',
      email: 'sneha.pawar@sanskarpreschool.in',
      phone: '+91 98220 55442',
      branchName: branchNames[1] || branchNames[0],
      roles: 'Assistant Teacher',
      assignedClass: '',
      assignedDivision: '',
    });

    const wsOptions = wb.addWorksheet('Options');
    wsOptions.columns = [
      {header: 'Branch Name', key: 'branch', width: 26},
      {header: 'Role(s)', key: 'role', width: 30},
      {header: 'Assigned Class', key: 'cls', width: 18},
      {header: 'Assigned Division', key: 'div', width: 22},
      {header: 'Field Notes', key: 'note', width: 68},
    ];

    const optHeader = wsOptions.getRow(1);
    optHeader.font = {bold: true, color: {argb: 'FF065F46'}};
    optHeader.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFECFDF5'},
    };

    const notes = [
      'Employee Code: Auto-generated by the system (e.g. EMP-101) when adding new staff.',
      'Email ID: Required. Used to match existing staff for updates, or as login & invite email for new staff.',
      'Role(s): Select from dropdown. Principal & Vice Principal have Admin access; Assistant Teacher is standalone.',
      'Assigned Class & Division: Required for Class Teacher; optional for Assistant Teacher (leave blank for independent).',
      'Assigned Subjects (Optional): Comma-separated subject names configured in Classes & Divisions (e.g. English Phonics, Art & Craft).',
    ];

    const maxRows = Math.max(
      branchNames.length,
      roleOptions.length,
      classOptions.length,
      divisionOptions.length,
      notes.length,
    );
    for (let i = 0; i < maxRows; i += 1) {
      wsOptions.addRow({
        branch: branchNames[i] || '',
        role: roleOptions[i] || '',
        cls: classOptions[i] || '',
        div: divisionOptions[i] || '',
        note: notes[i] || '',
      });
    }

    const branchFormula = `'Options'!$A$2:$A$${branchNames.length + 1}`;
    const roleFormula = `'Options'!$B$2:$B$${roleOptions.length + 1}`;
    const classFormula = `'Options'!$C$2:$C$${classOptions.length + 1}`;
    const divisionFormula = `'Options'!$D$2:$D$${divisionOptions.length + 1}`;

    for (let r = 2; r <= 200; r += 1) {
      wsData.getCell(`D${r}`).dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: [branchFormula],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Invalid Branch',
        error: 'Please select a branch from the dropdown list.',
      };
      wsData.getCell(`E${r}`).dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: [roleFormula],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Invalid Role',
        error: 'Please select a valid role from the dropdown list.',
      };
      wsData.getCell(`F${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [classFormula],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Invalid Class',
        error: 'Please select a class from the dropdown list.',
      };
      wsData.getCell(`G${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [divisionFormula],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Invalid Division',
        error: 'Please select a division or No Division from the dropdown list.',
      };
    }

    const out = await wb.xlsx.writeBuffer();
    return Buffer.from(out);
  },

  async updateStaffAttendance(id: string, todayStatus: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{branch_id: string}>(
        'SELECT branch_id FROM staff_members WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');
      if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only manage staff in their assigned branch.');
      }
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await upsertStaffSessionStatus(client, id, activeSession, {todayStatus});
      return getStaffByIdForSession(client, id, activeSession);
    });
  },

  async updateStaffLeave(id: string, decision: string, actor: ActorContext, reason?: string) {
    return withTransaction(async (client) => {
      const existing = await client.query<{branch_id: string; name: string}>(
        'SELECT branch_id, name FROM staff_members WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');
      if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only decide leaves for their assigned branch.');
      }
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await upsertStaffSessionStatus(client, id, activeSession, {leaveStatus: decision});
      const updatedStaff = await getStaffByIdForSession(client, id, activeSession);
      const cleanReason = reason ? clampStr(reason, 300) : '';
      const auditLog = await auditRepository.append(
        {
          action: `Staff Leave ${decision}`,
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.rows[0].branch_id,
          details: `${actor.roleLabel} ${decision.toLowerCase()} leave request for ${existing.rows[0].name}.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        },
        client,
      );
      return {staff: updatedStaff, auditLog};
    });
  },

  async deleteStaff(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; name: string; employee_code: string; branch_id: string; photo_url: string | null}>(
        'SELECT id, name, employee_code, branch_id, photo_url FROM staff_members WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Staff member not found');
      await client.query('DELETE FROM staff_members WHERE id = $1', [id]);
      if (target.photo_url) {
        storageService.deleteByUrl(target.photo_url);
      }
      const auditLog = await auditRepository.append(
        {
          action: 'Staff Removed',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Removed staff ${target.name} (${target.employee_code}).`,
        },
        client,
      );
      return {id: target.id, auditLog};
    });
  },

  async listExpenses(actor: ActorContext) {
    if (actor.role !== 'owner') {
      return [];
    }
    await ensureStaffColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const res = await pool.query(
      `SELECT ${EXPENSE_SELECT_COLS}
       FROM expenses
       WHERE academic_year = $1
       ORDER BY date DESC, created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async createExpense(input: z.infer<typeof createExpenseSchema>, actor: ActorContext) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can add or manage expenses.');
    }
    await ensureStaffColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`exp-${Date.now()}`);
    const amount = Math.max(0, Math.round(input.amount));
    const isCommon = Boolean(input.isCommon || !input.branchId || input.branchId === 'COMMON' || input.branchId === 'ALL');
    const branchIdVal = isCommon ? null : String(input.branchId);
    const approvalStatus = 'Approved';
    const bill = resolveExpenseBillAttachment({
      billUrl: input.billUrl,
      billDataUrl: input.billDataUrl,
      billFileName: input.billFileName,
      billMimeType: input.billMimeType,
      fallbackName: input.description,
    });

    return withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO expenses (
           id, owner_id, branch_id, is_common, category, description, amount, date,
           payment_mode, approval_status, logged_by, bill_url, bill_file_name, bill_mime_type, academic_year
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         RETURNING ${EXPENSE_SELECT_COLS}`,
        [
          id,
          branchIdVal,
          isCommon,
          input.category,
          clampStr(input.description, 240),
          amount,
          input.date,
          input.paymentMode,
          approvalStatus,
          actor.name,
          bill.billUrl,
          bill.billFileName,
          bill.billMimeType,
          activeSession,
        ],
      );
      const expense = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: isCommon ? 'Common Expense Added' : 'Branch Expense Added',
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: isCommon ? 'ALL' : String(branchIdVal),
          details: `Owner logged ₹${amount.toLocaleString('en-IN')} (${expense.category}${isCommon ? ' · Common Expense' : ''})${bill.billUrl ? ' with bill attached' : ''}.`,
        },
        client,
      );
      return {expense, auditLog};
    });
  },

  async updateExpense(id: string, input: z.infer<typeof updateExpenseSchema>, actor: ActorContext) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can edit expenses.');
    }
    await ensureStaffColumns();
    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        branch_id: string | null;
        is_common: boolean;
        category: string;
        description: string;
        amount: number;
        date: string;
        payment_mode: string;
        bill_url: string | null;
        bill_file_name: string;
        bill_mime_type: string;
      }>(
        `SELECT branch_id, COALESCE(is_common, FALSE) AS is_common, category, description, amount, date, payment_mode, bill_url, COALESCE(bill_file_name, '') AS bill_file_name, COALESCE(bill_mime_type, '') AS bill_mime_type
         FROM expenses WHERE id = $1`,
        [id],
      );
      const target = existingRes.rows[0];
      if (!target) throw new HttpError(404, 'Expense not found');

      const nextIsCommon =
        input.isCommon !== undefined
          ? input.isCommon
          : input.branchId !== undefined
            ? !input.branchId || input.branchId === 'COMMON' || input.branchId === 'ALL'
            : target.is_common;
      const nextBranchId = nextIsCommon
        ? null
        : input.branchId !== undefined
          ? String(input.branchId)
          : target.branch_id;
      const nextAmount = input.amount !== undefined ? Math.max(0, Math.round(input.amount)) : target.amount;
      const nextCategory = input.category || target.category;
      const nextDesc = input.description !== undefined ? clampStr(input.description, 240) : target.description;
      const nextDate = input.date || target.date;
      const nextMode = input.paymentMode || target.payment_mode;

      let nextBillUrl = target.bill_url;
      let nextBillFileName = target.bill_file_name;
      let nextBillMimeType = target.bill_mime_type;
      if (input.billDataUrl !== undefined || input.billUrl !== undefined) {
        const resolved = resolveExpenseBillAttachment({
          billUrl: input.billUrl,
          billDataUrl: input.billDataUrl,
          billFileName: input.billFileName,
          billMimeType: input.billMimeType,
          fallbackName: nextDesc,
        });
        if (target.bill_url && target.bill_url !== resolved.billUrl) {
          storageService.deleteByUrl(target.bill_url);
        }
        nextBillUrl = resolved.billUrl;
        nextBillFileName = resolved.billFileName;
        nextBillMimeType = resolved.billMimeType;
      }

      const res = await client.query(
        `UPDATE expenses
         SET branch_id = $1,
             is_common = $2,
             category = $3,
             description = $4,
             amount = $5,
             date = $6,
             payment_mode = $7,
             bill_url = $8,
             bill_file_name = $9,
             bill_mime_type = $10
         WHERE id = $11
         RETURNING ${EXPENSE_SELECT_COLS}`,
        [
          nextBranchId,
          nextIsCommon,
          nextCategory,
          nextDesc,
          nextAmount,
          nextDate,
          nextMode,
          nextBillUrl,
          nextBillFileName,
          nextBillMimeType,
          id,
        ],
      );
      const expense = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Expense Updated',
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: nextIsCommon ? 'ALL' : String(nextBranchId || 'ALL'),
          details: `Owner updated ₹${nextAmount.toLocaleString('en-IN')} ${nextCategory} entry (${nextDesc}).`,
        },
        client,
      );
      return {expense, auditLog};
    });
  },

  async decideExpense(
    id: string,
    decision: 'Approved' | 'Rejected',
    actor: ActorContext,
    reason?: string,
  ) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string | null;
        is_common: boolean;
        amount: number;
        description: string;
      }>('SELECT branch_id, COALESCE(is_common, FALSE) AS is_common, amount, description FROM expenses WHERE id = $1', [id]);
      if (!existing.rows[0]) throw new HttpError(404, 'Expense not found');

      const res = await client.query(
        `UPDATE expenses SET approval_status = $1 WHERE id = $2
         RETURNING ${EXPENSE_SELECT_COLS}`,
        [decision, id],
      );
      const cleanReason = reason ? clampStr(reason, 300) : '';
      const auditLog = await auditRepository.append(
        {
          action: `Expense ${decision}`,
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.rows[0].is_common || !existing.rows[0].branch_id ? 'ALL' : existing.rows[0].branch_id,
          details: `Super Admin ${decision.toLowerCase()} ₹${existing.rows[0].amount.toLocaleString('en-IN')} expense (${existing.rows[0].description}).${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        },
        client,
      );
      return {expense: res.rows[0], auditLog};
    });
  },

  async deleteExpense(id: string, actor: ActorContext) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can delete expenses.');
    }
    await ensureStaffColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string | null;
        is_common: boolean;
        amount: number;
        category: string;
        description: string;
        bill_url: string | null;
      }>('SELECT branch_id, COALESCE(is_common, FALSE) AS is_common, amount, category, description, bill_url FROM expenses WHERE id = $1', [id]);
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Expense not found');

      await client.query('DELETE FROM expenses WHERE id = $1', [id]);
      if (target.bill_url) {
        storageService.deleteByUrl(target.bill_url);
      }
      const auditLog = await auditRepository.append(
        {
          action: 'Expense Deleted',
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.is_common || !target.branch_id ? 'ALL' : target.branch_id,
          details: `Owner deleted ₹${target.amount.toLocaleString('en-IN')} ${target.category} entry (${target.description}).`,
        },
        client,
      );
      return {deletedId: id, auditLog};
    });
  },

  async listInventory(actor: ActorContext) {
    await ensureStoreCouponSchema();
    await ensureInventoryColumns();
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT ${INVENTORY_SELECT_COLS}
       FROM inventory_items
       ${isBranchScoped ? 'WHERE branch_id = $1 OR COALESCE(is_common, FALSE) = TRUE OR branch_id IS NULL' : ''}
       ORDER BY created_at DESC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return attachInventorySizes(pool, res.rows);
  },

  async adjustInventory(id: string, delta: number, actor: ActorContext, note = '') {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string | null;
        is_common: boolean;
        stock_qty: number;
      }>(
        'SELECT branch_id, COALESCE(is_common, FALSE) AS is_common, stock_qty FROM inventory_items WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Inventory item not found');
      const isCommon = Boolean(existing.rows[0].is_common || !existing.rows[0].branch_id);
      if (
        actor.role === 'branch_head' &&
        (isCommon || existing.rows[0].branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          isCommon
            ? 'Only Super Admin or Admin can adjust Main Store stock.'
            : 'Branch Head cannot adjust stock of another branch.',
        );
      }
      if (!isCommon && delta > 0) {
        throw new HttpError(
          400,
          'Stock can only be added in the Main Store. Transfer stock from Main Store to branches.',
        );
      }
      const nextQty = Math.max(0, existing.rows[0].stock_qty + delta);
      const actualDelta = nextQty - existing.rows[0].stock_qty;
      const res = await client.query(
        `UPDATE inventory_items SET stock_qty = $1 WHERE id = $2
         RETURNING ${INVENTORY_SELECT_COLS}`,
        [nextQty, id],
      );
      if (actualDelta !== 0) {
        await appendInventoryMovement(client, {
          itemId: id,
          movementType: 'adjustment',
          quantityDelta: actualDelta,
          stockAfter: nextQty,
          note: note || (actualDelta > 0 ? 'Quick restock' : 'Quick stock deduction'),
          performedBy: actor.name,
        });
      }
      return res.rows[0];
    });
  },

  async addInventoryStock(
    id: string,
    input: z.infer<typeof addInventoryStockSchema>,
    actor: ActorContext,
  ) {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        branch_id: string | null;
        is_common: boolean;
        has_sizes: boolean;
        item_name: string;
        category: string;
        stock_qty: number;
      }>(
        `SELECT id, branch_id, COALESCE(is_common, FALSE) AS is_common, COALESCE(has_sizes, FALSE) AS has_sizes, item_name, category, stock_qty
         FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Inventory item not found');
      const isCommon = Boolean(target.is_common || !target.branch_id);
      if (
        actor.role === 'branch_head' &&
        (isCommon || target.branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          isCommon
            ? 'Only Super Admin or Admin can add stock to Main Store.'
            : 'Branch Head cannot add stock to another branch.',
        );
      }
      if (!isCommon) {
        throw new HttpError(
          400,
          'Stock can only be added in the Main Store. Transfer stock from Main Store to branches.',
        );
      }

      const cleanSize = clampStr((input.sizeLabel || '').trim(), 40);
      let nextQty = target.stock_qty + input.quantity;
      if (target.has_sizes) {
        if (!cleanSize) {
          throw new HttpError(400, `Please select or enter a size for "${target.item_name}".`);
        }
        const {newItemTotal, sizeRow} = await upsertItemSizeDelta(client, {
          itemId: target.id,
          sizeLabel: cleanSize,
          delta: input.quantity,
          allowCreate: true,
          itemLabel: target.item_name,
          storeLabel: 'Main Store',
        });
        nextQty = newItemTotal;
        const upd = await client.query(
          `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
          [target.id],
        );
        const [item] = await attachInventorySizes(client, upd.rows);
        const cleanNote = clampStr((input.note || '').trim(), 300);

        const movement = await appendInventoryMovement(client, {
          itemId: target.id,
          movementType: 'add',
          quantityDelta: input.quantity,
          stockAfter: nextQty,
          sizeLabel: sizeRow.sizeLabel,
          toBranchId: isCommon ? 'COMMON' : target.branch_id,
          note: cleanNote || `Stock added (Size ${sizeRow.sizeLabel})`,
          performedBy: actor.name,
        });

        const auditLog = await auditRepository.append(
          {
            action: 'Store Stock Added',
            module: 'School Store',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: isCommon ? 'ALL' : String(target.branch_id),
            details: `Added ${input.quantity} × ${target.item_name} [Size ${sizeRow.sizeLabel}] (${target.category}) to Main Store. Size stock: ${sizeRow.stockQty}, Total stock: ${nextQty}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
          },
          client,
        );

        return {item, movement, auditLog};
      }

      const upd = await client.query(
        `UPDATE inventory_items SET stock_qty = $1 WHERE id = $2
         RETURNING ${INVENTORY_SELECT_COLS}`,
        [nextQty, target.id],
      );
      const [item] = await attachInventorySizes(client, upd.rows);
      const cleanNote = clampStr((input.note || '').trim(), 300);

      const movement = await appendInventoryMovement(client, {
        itemId: target.id,
        movementType: 'add',
        quantityDelta: input.quantity,
        stockAfter: nextQty,
        toBranchId: isCommon ? 'COMMON' : target.branch_id,
        note: cleanNote || 'Stock added',
        performedBy: actor.name,
      });

      const auditLog = await auditRepository.append(
        {
          action: 'Store Stock Added',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: isCommon ? 'ALL' : String(target.branch_id),
          details: `Added ${input.quantity} × ${target.item_name} (${target.category}) to Main Store. New stock: ${nextQty}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      return {item, movement, auditLog};
    });
  },

  async updateInventoryPrice(
    id: string,
    input: z.infer<typeof updateInventoryPriceSchema>,
    actor: ActorContext,
  ) {
    await ensureStoreCouponSchema();
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        item_name: string;
        fee_head_id: string | null;
        unit_price: number;
      }>(
        'SELECT id, item_name, fee_head_id, unit_price FROM inventory_items WHERE id = $1 FOR UPDATE',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Inventory item not found.');

      const nextPrice = Math.max(0, Math.round(input.unitPrice));
      const updatedRes = target.fee_head_id
        ? await client.query(
            `UPDATE inventory_items SET unit_price = $1 WHERE fee_head_id = $2
             RETURNING ${INVENTORY_SELECT_COLS}`,
            [nextPrice, target.fee_head_id],
          )
        : await client.query(
            `UPDATE inventory_items SET unit_price = $1 WHERE id = $2
             RETURNING ${INVENTORY_SELECT_COLS}`,
            [nextPrice, target.id],
          );

      const primaryItem =
        updatedRes.rows.find((r) => r.id === target.id) || updatedRes.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Store Item Cost Updated',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated cost for ${target.item_name} from ₹${target.unit_price.toLocaleString('en-IN')} to ₹${nextPrice.toLocaleString('en-IN')} (${updatedRes.rows.length} store record(s) synced).`,
        },
        client,
      );
      return {item: primaryItem, updatedItems: updatedRes.rows, auditLog};
    });
  },

  async createInventory(input: z.infer<typeof createInventorySchema>, actor: ActorContext) {
    await ensureStoreCouponSchema();
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const id = sanitizeId(`inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const rawBranch = (input.branchId || '').trim();
      const isCommon = Boolean(
        input.isCommon || !rawBranch || rawBranch === 'COMMON' || rawBranch === 'ALL',
      );
      if (!isCommon) {
        throw new HttpError(
          400,
          'New items can only be added in the Main Store. Transfer stock from Main Store to branches.',
        );
      }

      const fhRes = await client.query<{
        id: string;
        name: string;
        is_active: boolean;
        is_store_coupon: boolean;
      }>(
        `SELECT id, name, is_active, COALESCE(is_store_coupon, FALSE) AS is_store_coupon
         FROM fee_heads WHERE id = $1 LIMIT 1`,
        [input.feeHeadId.trim()],
      );
      const feeHead = fhRes.rows[0];
      if (!feeHead) {
        throw new HttpError(404, 'Selected fee head not found.');
      }
      if (!feeHead.is_store_coupon) {
        throw new HttpError(
          400,
          `"${feeHead.name}" is not marked as a Store Item / Coupon fee head in Fee Setup.`,
        );
      }
      if (!feeHead.is_active) {
        throw new HttpError(400, `"${feeHead.name}" is inactive.`);
      }

      const dupRes = await client.query<{id: string}>(
        `SELECT id FROM inventory_items
         WHERE (COALESCE(is_common, FALSE) = TRUE OR branch_id IS NULL)
           AND fee_head_id = $1
         LIMIT 1`,
        [feeHead.id],
      );
      if (dupRes.rows[0]) {
        throw new HttpError(
          409,
          `"${feeHead.name}" already exists in Main Store. Use Add Stock to increase its quantity.`,
        );
      }

      const branchIdVal = null;
      const hasSizes = Boolean(input.hasSizes);
      const normalizedSizes = hasSizes ? normalizeSizesInput(input.sizes || []) : [];
      const openingQty = hasSizes
        ? normalizedSizes.reduce((s, r) => s + r.stockQty, 0)
        : Math.max(0, Number(input.stockQty) || 0);
      const res = await client.query(
        `INSERT INTO inventory_items (id, owner_id, branch_id, is_common, has_sizes, fee_head_id, item_name, category, stock_qty, reorder_level, unit_price)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING ${INVENTORY_SELECT_COLS}`,
        [
          id,
          branchIdVal,
          true,
          hasSizes,
          feeHead.id,
          clampStr(feeHead.name, 100),
          input.category,
          openingQty,
          Math.max(0, input.reorderLevel),
          Math.max(0, Math.round(input.unitPrice)),
        ],
      );
      if (hasSizes) {
        let runningTotal = 0;
        for (const sz of normalizedSizes) {
          const szId = sanitizeId(`isz-${Date.now()}-${Math.floor(Math.random() * 100000)}`);
          await client.query(
            `INSERT INTO inventory_item_sizes (id, owner_id, item_id, size_label, stock_qty, sort_order)
             VALUES ($1, 'demo-owner', $2, $3, $4, $5)`,
            [szId, res.rows[0].id, sz.sizeLabel, sz.stockQty, sz.sortOrder],
          );
          runningTotal += sz.stockQty;
          await appendInventoryMovement(client, {
            itemId: res.rows[0].id,
            movementType: 'initial',
            quantityDelta: sz.stockQty,
            stockAfter: runningTotal,
            sizeLabel: sz.sizeLabel,
            toBranchId: 'COMMON',
            note: `Opening stock recorded · Size ${sz.sizeLabel} (Fee Head: ${feeHead.name})`,
            performedBy: actor.name,
          });
        }
      } else {
        await appendInventoryMovement(client, {
          itemId: res.rows[0].id,
          movementType: 'initial',
          quantityDelta: openingQty,
          stockAfter: openingQty,
          toBranchId: 'COMMON',
          note: `Opening stock recorded (Fee Head: ${feeHead.name})`,
          performedBy: actor.name,
        });
      }
      const [item] = await attachInventorySizes(client, res.rows);
      return item;
    });
  },

  async deleteInventory(id: string, actor: ActorContext) {
    await ensureInventoryColumns();
    const existing = await pool.query<{
      id: string;
      branch_id: string | null;
      is_common: boolean;
      item_name: string;
    }>(
      'SELECT id, branch_id, COALESCE(is_common, FALSE) AS is_common, item_name FROM inventory_items WHERE id = $1',
      [id],
    );
    const target = existing.rows[0];
    if (!target) throw new HttpError(404, 'Inventory item not found');
    const isCommon = Boolean(target.is_common || !target.branch_id);
    if (
      actor.role === 'branch_head' &&
      (isCommon || target.branch_id !== actor.assignedBranchId)
    ) {
      throw new HttpError(
        403,
        isCommon
          ? 'Only Super Admin or Admin can delete Main Store items.'
          : 'Branch Head cannot delete store items of another branch.',
      );
    }
    await pool.query('DELETE FROM inventory_items WHERE id = $1', [id]);
    return {id: target.id};
  },

  async listInventoryTransfers(actor: ActorContext) {
    await ensureInventoryColumns();
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT ${INVENTORY_TRANSFER_SELECT_COLS}
       FROM inventory_transfers t
       LEFT JOIN branches fb ON fb.id = t.from_branch_id
       LEFT JOIN branches tb ON tb.id = t.to_branch_id
       ${isBranchScoped ? 'WHERE t.to_branch_id = $1 OR t.from_branch_id = $1' : ''}
       ORDER BY t.created_at DESC
       LIMIT 200`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async transferInventory(input: z.infer<typeof transferInventorySchema>, actor: ActorContext) {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const destRaw = input.toBranchId.trim();
      const destIsCommon = destRaw === 'COMMON';

      let targetBranchId: string | null = null;
      let targetStoreName = 'Main Store';
      if (!destIsCommon) {
        const branchRes = await client.query<{id: string; name: string}>(
          'SELECT id, name FROM branches WHERE id = $1',
          [destRaw],
        );
        const targetBranch = branchRes.rows[0];
        if (!targetBranch) {
          throw new HttpError(404, 'Target branch not found.');
        }
        targetBranchId = targetBranch.id;
        targetStoreName = targetBranch.name;
      }

      const srcRes = await client.query<{
        id: string;
        branch_id: string | null;
        is_common: boolean;
        has_sizes: boolean;
        item_name: string;
        category: string;
        stock_qty: number;
        reorder_level: number;
        unit_price: number;
      }>(
        `SELECT id, branch_id, COALESCE(is_common, FALSE) AS is_common, COALESCE(has_sizes, FALSE) AS has_sizes, item_name, category, stock_qty, reorder_level, unit_price
         FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [input.sourceItemId.trim()],
      );
      const source = srcRes.rows[0];
      if (!source) {
        throw new HttpError(404, 'Store item not found.');
      }

      const sourceIsCommon = Boolean(source.is_common || !source.branch_id);
      if (
        actor.role === 'branch_head' &&
        (sourceIsCommon || source.branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          sourceIsCommon
            ? 'Only Super Admin or Admin can transfer stock from Main Store.'
            : 'Branch Head can only transfer stock from their assigned branch.',
        );
      }

      if (
        (sourceIsCommon && destIsCommon) ||
        (!sourceIsCommon && !destIsCommon && source.branch_id === targetBranchId)
      ) {
        throw new HttpError(400, 'Please select a different destination store.');
      }

      let sourceStoreName = 'Main Store';
      if (!sourceIsCommon && source.branch_id) {
        const srcBrRes = await client.query<{name: string}>(
          'SELECT name FROM branches WHERE id = $1',
          [source.branch_id],
        );
        sourceStoreName = srcBrRes.rows[0]?.name || source.branch_id;
      }

      const requestedSize = clampStr((input.sizeLabel || '').trim(), 40);
      let usedSizeLabel = '';
      let sourceItem;

      if (source.has_sizes) {
        if (!requestedSize) {
          throw new HttpError(400, `Please select a size to transfer for "${source.item_name}".`);
        }
        const {sizeRow} = await upsertItemSizeDelta(client, {
          itemId: source.id,
          sizeLabel: requestedSize,
          delta: -input.quantity,
          allowCreate: false,
          itemLabel: source.item_name,
          storeLabel: sourceStoreName,
        });
        usedSizeLabel = sizeRow.sizeLabel;
        const srcRefreshRes = await client.query(
          `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
          [source.id],
        );
        [sourceItem] = await attachInventorySizes(client, srcRefreshRes.rows);
      } else {
        if (input.quantity > source.stock_qty) {
          throw new HttpError(
            400,
            `Insufficient stock. Available: ${source.stock_qty}.`,
          );
        }
        const updatedSourceRes = await client.query(
          `UPDATE inventory_items SET stock_qty = stock_qty - $1 WHERE id = $2
           RETURNING ${INVENTORY_SELECT_COLS}`,
          [input.quantity, source.id],
        );
        [sourceItem] = await attachInventorySizes(client, updatedSourceRes.rows);
      }

      const fromBranchVal = sourceIsCommon ? 'COMMON' : String(source.branch_id);
      const toBranchVal = destIsCommon ? 'COMMON' : String(targetBranchId);
      const cleanNote = clampStr((input.note || '').trim(), 300);

      await appendInventoryMovement(client, {
        itemId: source.id,
        movementType: 'transfer_out',
        quantityDelta: -input.quantity,
        stockAfter: sourceItem.stockQty,
        sizeLabel: usedSizeLabel,
        fromBranchId: fromBranchVal,
        toBranchId: toBranchVal,
        note: cleanNote
          ? `${cleanNote} (Pending receiver verification)`
          : 'Pending receiver verification',
        performedBy: actor.name,
      });

      const transferId = sanitizeId(`trf-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const trfRes = await client.query(
        `INSERT INTO inventory_transfers (
           id, owner_id, source_item_id, target_item_id, item_name, category, size_label,
           from_branch_id, to_branch_id, quantity, status, note, transferred_by
         )
         VALUES ($1,'demo-owner',$2,NULL,$3,$4,$5,$6,$7,$8,'Pending',$9,$10)
         RETURNING
           id, owner_id AS "ownerId", source_item_id AS "sourceItemId",
           target_item_id AS "targetItemId", item_name AS "itemName", category,
           COALESCE(size_label, '') AS "sizeLabel",
           to_branch_id AS "toBranchId", quantity, status, note,
           transferred_by AS "transferredBy",
           COALESCE(verified_by, '') AS "verifiedBy",
           verified_at AS "verifiedAt",
           COALESCE(rejection_reason, '') AS "rejectionReason",
           created_at AS "createdAt"`,
        [
          transferId,
          source.id,
          source.item_name,
          source.category,
          usedSizeLabel,
          sourceIsCommon ? null : source.branch_id,
          toBranchVal,
          input.quantity,
          cleanNote,
          clampStr(actor.name, 100),
        ],
      );
      const transfer = {
        ...trfRes.rows[0],
        fromBranchId: fromBranchVal,
        fromBranchName: sourceStoreName,
        toBranchName: targetStoreName,
      };

      const auditLog = await auditRepository.append(
        {
          action: 'Store Transfer Initiated',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: destIsCommon ? (sourceIsCommon ? 'ALL' : String(source.branch_id)) : String(targetBranchId),
          details: `Sent ${input.quantity} × ${source.item_name}${usedSizeLabel ? ` [Size ${usedSizeLabel}]` : ''} (${source.category}) from ${sourceStoreName} to ${targetStoreName} (awaiting receiver verification).${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      return {sourceItem, transfer, auditLog};
    });
  },

  async verifyInventoryTransfer(
    transferId: string,
    input: z.infer<typeof verifyInventoryTransferSchema>,
    actor: ActorContext,
  ) {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const trfLockRes = await client.query<{
        id: string;
        source_item_id: string;
        item_name: string;
        category: string;
        size_label: string;
        from_branch_id: string | null;
        to_branch_id: string;
        quantity: number;
        status: string;
        note: string;
      }>(
        `SELECT id, source_item_id, item_name, category, COALESCE(size_label, '') AS size_label, from_branch_id, to_branch_id, quantity, COALESCE(status, 'Collected') AS status, note
         FROM inventory_transfers WHERE id = $1 FOR UPDATE`,
        [transferId],
      );
      const trf = trfLockRes.rows[0];
      if (!trf) throw new HttpError(404, 'Stock transfer not found.');
      if (trf.status !== 'Pending') {
        throw new HttpError(400, `This transfer is already ${trf.status.toLowerCase()}.`);
      }

      const destIsCommon = trf.to_branch_id === 'COMMON';
      if (
        actor.role === 'branch_head' &&
        (destIsCommon || trf.to_branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          'Only the receiving store can verify and collect this stock transfer.',
        );
      }
      if (actor.role === 'owner' || actor.role === 'teacher' || actor.role === 'parent') {
        throw new HttpError(403, 'You are not permitted to collect store stock.');
      }

      const srcMetaRes = await client.query<{
        reorder_level: number;
        unit_price: number;
        fee_head_id: string | null;
      }>(
        'SELECT reorder_level, unit_price, fee_head_id FROM inventory_items WHERE id = $1',
        [trf.source_item_id],
      );
      const defaultReorder = srcMetaRes.rows[0]?.reorder_level ?? 10;
      const defaultPrice = srcMetaRes.rows[0]?.unit_price ?? 0;
      const sourceFeeHeadId = srcMetaRes.rows[0]?.fee_head_id || null;

      const destRes = destIsCommon
        ? await client.query<{id: string}>(
            `SELECT id FROM inventory_items
             WHERE (COALESCE(is_common, FALSE) = TRUE OR branch_id IS NULL)
               AND ((NULLIF($3, '') IS NOT NULL AND fee_head_id = $3) OR (LOWER(TRIM(item_name)) = LOWER(TRIM($1)) AND LOWER(TRIM(category)) = LOWER(TRIM($2))))
             ORDER BY created_at ASC
             LIMIT 1
             FOR UPDATE`,
            [trf.item_name, trf.category, sourceFeeHeadId || ''],
          )
        : await client.query<{id: string}>(
            `SELECT id FROM inventory_items
             WHERE branch_id = $1
               AND COALESCE(is_common, FALSE) = FALSE
               AND ((NULLIF($4, '') IS NOT NULL AND fee_head_id = $4) OR (LOWER(TRIM(item_name)) = LOWER(TRIM($2)) AND LOWER(TRIM(category)) = LOWER(TRIM($3))))
             ORDER BY created_at ASC
             LIMIT 1
             FOR UPDATE`,
            [trf.to_branch_id, trf.item_name, trf.category, sourceFeeHeadId || ''],
          );

      const trfSize = clampStr((trf.size_label || '').trim(), 40);
      let targetItem;
      if (destRes.rows[0]) {
        if (trfSize) {
          await client.query(
            `UPDATE inventory_items SET fee_head_id = COALESCE(NULLIF(fee_head_id, ''), $2), has_sizes = TRUE WHERE id = $1`,
            [destRes.rows[0].id, sourceFeeHeadId],
          );
          await upsertItemSizeDelta(client, {
            itemId: destRes.rows[0].id,
            sizeLabel: trfSize,
            delta: trf.quantity,
            allowCreate: true,
            itemLabel: trf.item_name,
          });
          const refDest = await client.query(
            `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
            [destRes.rows[0].id],
          );
          [targetItem] = await attachInventorySizes(client, refDest.rows);
        } else {
          const updDest = await client.query(
            `UPDATE inventory_items SET stock_qty = stock_qty + $1, fee_head_id = COALESCE(NULLIF(fee_head_id, ''), $3) WHERE id = $2
             RETURNING ${INVENTORY_SELECT_COLS}`,
            [trf.quantity, destRes.rows[0].id, sourceFeeHeadId],
          );
          [targetItem] = await attachInventorySizes(client, updDest.rows);
        }
      } else {
        const newDestId = sanitizeId(`inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
        const insDest = await client.query(
          `INSERT INTO inventory_items (id, owner_id, branch_id, is_common, has_sizes, fee_head_id, item_name, category, stock_qty, reorder_level, unit_price)
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10)
           RETURNING ${INVENTORY_SELECT_COLS}`,
          [
            newDestId,
            destIsCommon ? null : trf.to_branch_id,
            destIsCommon,
            Boolean(trfSize),
            sourceFeeHeadId,
            trf.item_name,
            trf.category,
            trf.quantity,
            defaultReorder,
            defaultPrice,
          ],
        );
        if (trfSize) {
          await upsertItemSizeDelta(client, {
            itemId: newDestId,
            sizeLabel: trfSize,
            delta: trf.quantity,
            allowCreate: true,
            itemLabel: trf.item_name,
          });
        }
        [targetItem] = await attachInventorySizes(client, insDest.rows);
      }

      const fromBranchVal =
        !trf.from_branch_id || trf.from_branch_id === 'COMMON' ? 'COMMON' : trf.from_branch_id;
      const cleanNote = clampStr((input.note || '').trim(), 300);

      await appendInventoryMovement(client, {
        itemId: targetItem.id,
        movementType: 'transfer_in',
        quantityDelta: trf.quantity,
        stockAfter: targetItem.stockQty,
        sizeLabel: trfSize,
        fromBranchId: fromBranchVal,
        toBranchId: trf.to_branch_id,
        note: cleanNote
          ? `${cleanNote} (Verified & collected)`
          : trf.note
            ? `${trf.note} (Verified & collected)`
            : 'Verified & collected',
        performedBy: actor.name,
      });

      await client.query(
        `UPDATE inventory_transfers
         SET status = 'Collected', target_item_id = $1, verified_by = $2, verified_at = NOW()
         WHERE id = $3`,
        [targetItem.id, clampStr(actor.name, 100), trf.id],
      );

      const fullTrfRes = await client.query(
        `SELECT ${INVENTORY_TRANSFER_SELECT_COLS}
         FROM inventory_transfers t
         LEFT JOIN branches fb ON fb.id = t.from_branch_id
         LEFT JOIN branches tb ON tb.id = t.to_branch_id
         WHERE t.id = $1`,
        [trf.id],
      );
      const transfer = fullTrfRes.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Store Transfer Collected',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: destIsCommon ? 'ALL' : trf.to_branch_id,
          details: `Verified and collected ${trf.quantity} × ${trf.item_name} (${trf.category}) from ${transfer.fromBranchName} into ${transfer.toBranchName}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      return {targetItem, transfer, auditLog};
    });
  },

  async rejectInventoryTransfer(
    transferId: string,
    input: z.infer<typeof rejectInventoryTransferSchema>,
    actor: ActorContext,
  ) {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const trfLockRes = await client.query<{
        id: string;
        source_item_id: string;
        item_name: string;
        category: string;
        size_label: string;
        from_branch_id: string | null;
        to_branch_id: string;
        quantity: number;
        status: string;
      }>(
        `SELECT id, source_item_id, item_name, category, COALESCE(size_label, '') AS size_label, from_branch_id, to_branch_id, quantity, COALESCE(status, 'Collected') AS status
         FROM inventory_transfers WHERE id = $1 FOR UPDATE`,
        [transferId],
      );
      const trf = trfLockRes.rows[0];
      if (!trf) throw new HttpError(404, 'Stock transfer not found.');
      if (trf.status !== 'Pending') {
        throw new HttpError(400, `This transfer is already ${trf.status.toLowerCase()}.`);
      }

      const destIsCommon = trf.to_branch_id === 'COMMON';
      if (
        actor.role === 'branch_head' &&
        (destIsCommon || trf.to_branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(403, 'Only the receiving store can reject this stock transfer.');
      }
      if (actor.role === 'owner' || actor.role === 'teacher' || actor.role === 'parent') {
        throw new HttpError(403, 'You are not permitted to reject store transfers.');
      }

      const srcIsCommon = !trf.from_branch_id || trf.from_branch_id === 'COMMON';
      const srcCheckRes = await client.query<{id: string}>(
        'SELECT id FROM inventory_items WHERE id = $1 FOR UPDATE',
        [trf.source_item_id],
      );

      const trfSize = clampStr((trf.size_label || '').trim(), 40);
      let sourceItem;
      if (srcCheckRes.rows[0]) {
        if (trfSize) {
          await upsertItemSizeDelta(client, {
            itemId: srcCheckRes.rows[0].id,
            sizeLabel: trfSize,
            delta: trf.quantity,
            allowCreate: true,
            itemLabel: trf.item_name,
          });
          const refSrc = await client.query(
            `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
            [srcCheckRes.rows[0].id],
          );
          [sourceItem] = await attachInventorySizes(client, refSrc.rows);
        } else {
          const updSrc = await client.query(
            `UPDATE inventory_items SET stock_qty = stock_qty + $1 WHERE id = $2
             RETURNING ${INVENTORY_SELECT_COLS}`,
            [trf.quantity, srcCheckRes.rows[0].id],
          );
          [sourceItem] = await attachInventorySizes(client, updSrc.rows);
        }
      } else {
        const restoredId = sanitizeId(`inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
        const insSrc = await client.query(
          `INSERT INTO inventory_items (id, owner_id, branch_id, is_common, has_sizes, item_name, category, stock_qty, reorder_level, unit_price)
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,10,0)
           RETURNING ${INVENTORY_SELECT_COLS}`,
          [
            restoredId,
            srcIsCommon ? null : trf.from_branch_id,
            srcIsCommon,
            Boolean(trfSize),
            trf.item_name,
            trf.category,
            trf.quantity,
          ],
        );
        if (trfSize) {
          await upsertItemSizeDelta(client, {
            itemId: restoredId,
            sizeLabel: trfSize,
            delta: trf.quantity,
            allowCreate: true,
            itemLabel: trf.item_name,
          });
        }
        [sourceItem] = await attachInventorySizes(client, insSrc.rows);
      }

      const reason = clampStr(input.reason.trim(), 300);
      await appendInventoryMovement(client, {
        itemId: sourceItem.id,
        movementType: 'transfer_return',
        quantityDelta: trf.quantity,
        stockAfter: sourceItem.stockQty,
        sizeLabel: trfSize,
        fromBranchId: trf.to_branch_id,
        toBranchId: srcIsCommon ? 'COMMON' : trf.from_branch_id,
        note: `Transfer rejected — returned to sender. Reason: ${reason}`,
        performedBy: actor.name,
      });

      await client.query(
        `UPDATE inventory_transfers
         SET status = 'Rejected', verified_by = $1, verified_at = NOW(), rejection_reason = $2
         WHERE id = $3`,
        [clampStr(actor.name, 100), reason, trf.id],
      );

      const fullTrfRes = await client.query(
        `SELECT ${INVENTORY_TRANSFER_SELECT_COLS}
         FROM inventory_transfers t
         LEFT JOIN branches fb ON fb.id = t.from_branch_id
         LEFT JOIN branches tb ON tb.id = t.to_branch_id
         WHERE t.id = $1`,
        [trf.id],
      );
      const transfer = fullTrfRes.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Store Transfer Rejected',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: destIsCommon ? 'ALL' : trf.to_branch_id,
          details: `Rejected transfer of ${trf.quantity} × ${trf.item_name} (${transfer.fromBranchName} → ${transfer.toBranchName}). Stock returned to ${transfer.fromBranchName}. Reason: ${reason}`,
        },
        client,
      );

      return {sourceItem, transfer, auditLog};
    });
  },

  async issueInventoryToStudent(
    id: string,
    input: z.infer<typeof issueInventorySchema>,
    actor: ActorContext,
  ) {
    await ensureInventoryColumns();
    return withTransaction(async (client) => {
      const srcRes = await client.query<{
        id: string;
        branch_id: string | null;
        is_common: boolean;
        has_sizes: boolean;
        item_name: string;
        category: string;
        stock_qty: number;
      }>(
        `SELECT id, branch_id, COALESCE(is_common, FALSE) AS is_common, COALESCE(has_sizes, FALSE) AS has_sizes, item_name, category, stock_qty
         FROM inventory_items WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const source = srcRes.rows[0];
      if (!source) throw new HttpError(404, 'Inventory item not found.');

      const isCommon = Boolean(source.is_common || !source.branch_id);
      if (
        actor.role === 'branch_head' &&
        (isCommon || source.branch_id !== actor.assignedBranchId)
      ) {
        throw new HttpError(
          403,
          isCommon
            ? 'Only Super Admin or Admin can issue stock from Main Store.'
            : 'Branch Head cannot issue stock from another branch.',
        );
      }
      if (!source.has_sizes && input.quantity > source.stock_qty) {
        throw new HttpError(400, `Insufficient stock. Available: ${source.stock_qty}.`);
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const stuRes = await client.query<{
        id: string;
        name: string;
        admission_no: string;
        class_name: string;
        division_name: string;
        branch_id: string;
      }>(
        `SELECT id, name, admission_no, class_name, division_name, branch_id
         FROM students
         WHERE id = $1
         ORDER BY (academic_year = $2) DESC, created_at DESC
         LIMIT 1`,
        [input.studentId.trim(), activeSession],
      );
      const student = stuRes.rows[0];
      if (!student) throw new HttpError(404, 'Student not found.');
      if (!isCommon && student.branch_id !== source.branch_id) {
        throw new HttpError(
          400,
          'This student belongs to a different branch than this store item.',
        );
      }

      const reqSize = clampStr((input.sizeLabel || '').trim(), 40);
      let usedSizeLabel = '';
      let nextQty = source.stock_qty - input.quantity;
      let item;
      if (source.has_sizes) {
        if (!reqSize) {
          throw new HttpError(400, `Please select a size for "${source.item_name}".`);
        }
        const {sizeRow, newItemTotal} = await upsertItemSizeDelta(client, {
          itemId: source.id,
          sizeLabel: reqSize,
          delta: -input.quantity,
          allowCreate: false,
          itemLabel: source.item_name,
        });
        usedSizeLabel = sizeRow.sizeLabel;
        nextQty = newItemTotal;
        const refRes = await client.query(
          `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
          [source.id],
        );
        [item] = await attachInventorySizes(client, refRes.rows);
      } else {
        const upd = await client.query(
          `UPDATE inventory_items SET stock_qty = $1 WHERE id = $2
           RETURNING ${INVENTORY_SELECT_COLS}`,
          [nextQty, source.id],
        );
        [item] = await attachInventorySizes(client, upd.rows);
      }

      const stuBrRes = await client.query<{name: string}>(
        'SELECT name FROM branches WHERE id = $1',
        [student.branch_id],
      );
      const studentBranchName = stuBrRes.rows[0]?.name || student.branch_id;

      const cleanNote = clampStr((input.note || '').trim(), 300);
      const issuedDate =
        input.issuedDate && /^\d{4}-\d{2}-\d{2}$/.test(input.issuedDate.trim())
          ? input.issuedDate.trim()
          : new Date().toISOString().slice(0, 10);

      const issueId = sanitizeId(`iss-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const issueRes = await client.query(
        `INSERT INTO inventory_student_issues (
           id, owner_id, item_id, branch_id, student_id, student_name, student_admission_no,
           class_name, division_name, student_branch_id, quantity, size_label, issued_date, note, issued_by
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         RETURNING
           id, owner_id AS "ownerId", item_id AS "itemId",
           CASE WHEN branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId",
           student_id AS "studentId", student_name AS "studentName",
           student_admission_no AS "studentAdmissionNo",
           class_name AS "className", division_name AS "divisionName",
           student_branch_id AS "studentBranchId",
           quantity, COALESCE(size_label, '') AS "sizeLabel", issued_date AS "issuedDate", note,
           issued_by AS "issuedBy", created_at AS "createdAt"`,
        [
          issueId,
          source.id,
          isCommon ? null : source.branch_id,
          student.id,
          clampStr(student.name, 120),
          clampStr(student.admission_no || '', 48),
          clampStr(student.class_name || '', 40),
          clampStr(student.division_name || '', 40),
          student.branch_id,
          input.quantity,
          usedSizeLabel,
          issuedDate,
          cleanNote,
          clampStr(actor.name, 100),
        ],
      );
      const issue = {...issueRes.rows[0], studentBranchName};

      const movement = await appendInventoryMovement(client, {
        itemId: source.id,
        movementType: 'issue_student',
        quantityDelta: -input.quantity,
        stockAfter: nextQty,
        sizeLabel: usedSizeLabel,
        fromBranchId: isCommon ? 'COMMON' : source.branch_id,
        studentId: student.id,
        studentName: student.name,
        studentAdmissionNo: student.admission_no,
        note: cleanNote,
        performedBy: actor.name,
      });

      const auditLog = await auditRepository.append(
        {
          action: 'Store Item Provided to Student',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: student.branch_id,
          details: `Provided ${input.quantity} × ${source.item_name}${usedSizeLabel ? ` [Size ${usedSizeLabel}]` : ''} to ${student.name} (${student.admission_no || student.class_name}).${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      return {item, issue, movement, auditLog};
    });
  },

  async getInventoryItemDetail(id: string, actor: ActorContext) {
    await ensureInventoryColumns();
    const itemRes = await pool.query(
      `SELECT ${INVENTORY_SELECT_COLS} FROM inventory_items WHERE id = $1`,
      [id],
    );
    const [item] = await attachInventorySizes(pool, itemRes.rows);
    if (!item) throw new HttpError(404, 'Inventory item not found.');
    const isCommon = Boolean(item.isCommon || item.branchId === 'COMMON');
    if (
      actor.role === 'branch_head' &&
      !isCommon &&
      item.branchId !== actor.assignedBranchId
    ) {
      throw new HttpError(403, 'Branch Head cannot view store items of another branch.');
    }

    const [movementsRes, issuesRes, movStatsRes, issueStatsRes] = await Promise.all([
      pool.query(
        `SELECT
           m.id, m.owner_id AS "ownerId", m.item_id AS "itemId",
           m.movement_type AS "movementType", m.quantity_delta AS "quantityDelta",
           m.stock_after AS "stockAfter",
           COALESCE(m.size_label, '') AS "sizeLabel",
           m.from_branch_id AS "fromBranchId",
           CASE WHEN m.from_branch_id = 'COMMON' THEN 'Main Store' ELSE COALESCE(fb.name, m.from_branch_id) END AS "fromBranchName",
           m.to_branch_id AS "toBranchId",
           CASE WHEN m.to_branch_id = 'COMMON' THEN 'Main Store' ELSE COALESCE(tb.name, m.to_branch_id) END AS "toBranchName",
           m.student_id AS "studentId", m.student_name AS "studentName",
           m.student_admission_no AS "studentAdmissionNo",
           m.note, m.performed_by AS "performedBy", m.created_at AS "createdAt"
         FROM inventory_movements m
         LEFT JOIN branches fb ON fb.id = m.from_branch_id
         LEFT JOIN branches tb ON tb.id = m.to_branch_id
         WHERE m.item_id = $1
         ORDER BY m.created_at DESC
         LIMIT 300`,
        [id],
      ),
      pool.query(
        `SELECT
           i.id, i.owner_id AS "ownerId", i.item_id AS "itemId",
           CASE WHEN i.branch_id IS NULL THEN 'COMMON' ELSE i.branch_id END AS "branchId",
           i.student_id AS "studentId", i.student_name AS "studentName",
           i.student_admission_no AS "studentAdmissionNo",
           i.class_name AS "className", i.division_name AS "divisionName",
           i.student_branch_id AS "studentBranchId",
           COALESCE(b.name, i.student_branch_id) AS "studentBranchName",
           i.quantity, COALESCE(i.size_label, '') AS "sizeLabel", i.issued_date AS "issuedDate", i.note,
           i.issued_by AS "issuedBy",
           i.coupon_id AS "couponId",
           COALESCE(i.coupon_code, '') AS "couponCode",
           COALESCE(i.receipt_no, '') AS "receiptNo",
           i.created_at AS "createdAt"
         FROM inventory_student_issues i
         LEFT JOIN branches b ON b.id = i.student_branch_id
         WHERE i.item_id = $1
         ORDER BY i.issued_date DESC, i.created_at DESC
         LIMIT 300`,
        [id],
      ),
      pool.query<{
        total_added: string;
        total_transfer_in: string;
        total_transfer_out: string;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN movement_type IN ('initial', 'add') OR (movement_type = 'adjustment' AND quantity_delta > 0) THEN quantity_delta ELSE 0 END), 0)::text AS total_added,
           COALESCE(SUM(CASE WHEN movement_type = 'transfer_in' THEN quantity_delta ELSE 0 END), 0)::text AS total_transfer_in,
           COALESCE(SUM(CASE WHEN movement_type = 'transfer_out' THEN ABS(quantity_delta) ELSE 0 END), 0)::text AS total_transfer_out
         FROM inventory_movements
         WHERE item_id = $1`,
        [id],
      ),
      pool.query<{total_issued: string; unique_students: string}>(
        `SELECT
           COALESCE(SUM(quantity), 0)::text AS total_issued,
           COUNT(DISTINCT student_id)::text AS unique_students
         FROM inventory_student_issues
         WHERE item_id = $1`,
        [id],
      ),
    ]);

    return {
      item,
      summary: {
        totalAdded: Number(movStatsRes.rows[0]?.total_added || 0),
        totalTransferredIn: Number(movStatsRes.rows[0]?.total_transfer_in || 0),
        totalTransferredOut: Number(movStatsRes.rows[0]?.total_transfer_out || 0),
        totalIssuedToStudents: Number(issueStatsRes.rows[0]?.total_issued || 0),
        uniqueStudentsCount: Number(issueStatsRes.rows[0]?.unique_students || 0),
      },
      movements: movementsRes.rows,
      studentIssues: issuesRes.rows,
    };
  },

  async listLeaveRequests(actor: ActorContext): Promise<StaffLeaveRequestRow[]> {
    await ensureLeaveRequestsTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'teacher') {
      const userRes = await pool.query<{email: string; display_name: string}>(
        `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
        [actor.userId],
      );
      const userEmail = userRes.rows[0]?.email || '';
      const displayName = userRes.rows[0]?.display_name || actor.name;
      const res = await pool.query<StaffLeaveRequestRow>(
        `SELECT ${LEAVE_SELECT_COLS}
         FROM staff_leave_requests r
         JOIN branches b ON b.id = r.branch_id
         LEFT JOIN staff_members sm ON sm.id = r.staff_id
         WHERE r.academic_year = $4
            AND (
              r.user_id = $1
              OR LOWER(r.applicant_name) = LOWER($2)
              OR (NULLIF($3, '') IS NOT NULL AND (LOWER(sm.email) = LOWER($3) OR LOWER(sm.login_username) = LOWER($3)))
            )
         ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 100`,
        [actor.userId, displayName, userEmail, activeSession],
      );
      return res.rows;
    }

    if (actor.role === 'branch_head') {
      const res = await pool.query<StaffLeaveRequestRow>(
        `SELECT ${LEAVE_SELECT_COLS}
         FROM staff_leave_requests r
         JOIN branches b ON b.id = r.branch_id
         WHERE r.academic_year = $3
            AND ((r.branch_id = $1 AND r.applicant_role NOT IN ('super_admin', 'admin', 'principal', 'vice_principal'))
            OR r.user_id = $2)
         ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 150`,
        [actor.assignedBranchId, actor.userId, activeSession],
      );
      return res.rows;
    }

    const res = await pool.query<StaffLeaveRequestRow>(
      `SELECT ${LEAVE_SELECT_COLS}
       FROM staff_leave_requests r
       JOIN branches b ON b.id = r.branch_id
       WHERE r.academic_year = $3 AND (r.applicant_role <> 'super_admin' OR $1 IN ('super_admin', 'owner') OR r.user_id = $2)
       ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 200`,
      [actor.role, actor.userId, activeSession],
    );
    return res.rows;
  },

  async createLeaveRequest(input: z.infer<typeof createLeaveRequestSchema>, actor: ActorContext) {
    if (actor.role === 'super_admin') {
      throw new HttpError(403, 'Super Admin does not need to apply for leave.');
    }
    await ensureLeaveRequestsTable();
    const isHalfDay =
      input.durationType === 'First Half' || input.durationType === 'Second Half';
    if (input.leaveType === 'Half-Day Leave' && !isHalfDay) {
      throw new HttpError(400, 'Select First Half or Second Half for Half-Day Leave.');
    }
    const effectiveEndDate = isHalfDay ? input.startDate : input.endDate;
    if (effectiveEndDate < input.startDate) {
      throw new HttpError(400, 'End date must be on or after the start date.');
    }
    const diffDays =
      Math.round((Date.parse(effectiveEndDate) - Date.parse(input.startDate)) / 86_400_000) + 1;
    const daysCount = isHalfDay ? 0.5 : Math.max(1, diffDays);

    return withTransaction(async (client) => {
      const applicantRole: string = actor.role;
      const applicantUserId: string = actor.userId;

      const targetStaff = await findStaffForActor(client, actor);
      const activeSession = await getActiveAcademicSessionName(client, actor);

      const isStandardType = (STANDARD_LEAVE_TYPES as readonly string[]).some(
        (t) => t.toLowerCase() === input.leaveType.trim().toLowerCase(),
      );
      if (!isStandardType) {
        throw new HttpError(400, `Leave type "${input.leaveType}" is not valid.`);
      }

      let branchId =
        targetStaff?.branch_id ||
        input.branchId ||
        (actor.role === 'branch_head'
          ? actor.assignedBranchId
          : actor.role === 'teacher'
            ? actor.teacherScope.branchId
            : '');
      if (!branchId) {
        const brFallback = await client.query<{id: string}>(
          `SELECT id FROM branches WHERE status = 'Active' ORDER BY name ASC LIMIT 1`,
        );
        branchId = brFallback.rows[0]?.id || 'br-main';
      }

      const brRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        branchId,
      ]);
      const branchName = brRes.rows[0]?.name || 'Main Branch';

      const applicantName = targetStaff?.name || actor.name;
      const employeeCode = targetStaff?.employee_code || '';
      const designation = targetStaff?.designation || '';
      const leaveId = sanitizeId(`lv-${Date.now()}-${Math.floor(Math.random() * 1000)}`);

      const inserted = await client.query<StaffLeaveRequestRow>(
        `INSERT INTO staff_leave_requests (
           id, owner_id, user_id, staff_id, applicant_name, applicant_role, employee_code, designation,
           branch_id, leave_type, duration_type, start_date, end_date, days_count, reason, status, academic_year
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'Pending',$16)
         RETURNING id,
                   user_id AS "userId",
                   staff_id AS "staffId",
                   applicant_name AS "applicantName",
                   applicant_role AS "applicantRole",
                   employee_code AS "employeeCode",
                   designation,
                   branch_id AS "branchId",
                   $15::text AS "branchName",
                   leave_type AS "leaveType",
                   COALESCE(NULLIF(duration_type, ''), 'Full Day') AS "durationType",
                   start_date AS "startDate",
                   end_date AS "endDate",
                   days_count::float AS "daysCount",
                   reason,
                   status,
                   reviewed_by_name AS "reviewedByName",
                   reviewed_by_role AS "reviewedByRole",
                   review_note AS "reviewNote",
                   reviewed_at::text AS "reviewedAt",
                   created_at::text AS "createdAt"`,
        [
          leaveId,
          applicantUserId,
          targetStaff?.id || null,
          applicantName,
          applicantRole,
          employeeCode,
          designation,
          branchId,
          input.leaveType,
          input.durationType,
          input.startDate,
          effectiveEndDate,
          daysCount,
          clampStr(input.reason, 400),
          branchName,
          activeSession,
        ],
      );

      if (targetStaff?.id) {
        await upsertStaffSessionStatus(client, targetStaff.id, activeSession, {
          leaveStatus: 'Pending',
          leaveReason: clampStr(input.reason, 280),
        });
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Staff Leave Applied',
          module: 'Leave Management',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `${applicantName} applied for ${input.leaveType} (${input.durationType}, ${input.startDate}${effectiveEndDate !== input.startDate ? ` to ${effectiveEndDate}` : ''}, ${daysCount} day(s)).`,
        },
        client,
      );

      return {
        leaveRequest: inserted.rows[0],
        auditLog,
      };
    });
  },

  async decideLeaveRequest(
    leaveId: string,
    input: z.infer<typeof leaveDecisionSchema>,
    actor: ActorContext,
  ) {
    await ensureLeaveRequestsTable();
    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        user_id: string | null;
        staff_id: string | null;
        applicant_name: string;
        applicant_role: string;
        designation: string;
        branch_id: string;
        branch_name: string;
        status: string;
        leave_type: string;
        start_date: string;
        end_date: string;
        academic_year: string;
      }>(
        `SELECT r.id, r.user_id, r.staff_id, r.applicant_name, r.applicant_role, r.designation, r.branch_id, b.name AS branch_name, r.status, r.leave_type, r.start_date, r.end_date, COALESCE(NULLIF(TRIM(r.academic_year), ''), '2026-27') AS academic_year
         FROM staff_leave_requests r
         JOIN branches b ON b.id = r.branch_id
         WHERE r.id = $1 LIMIT 1`,
        [leaveId],
      );
      const target = existingRes.rows[0];
      if (!target) throw new HttpError(404, 'Leave request not found.');
      if (target.status !== 'Pending') {
        throw new HttpError(409, `This leave request is already ${target.status.toLowerCase()}.`);
      }
      assertCanDecideLeaveRequest(target, actor);

      const cleanNote = input.reviewNote ? clampStr(input.reviewNote, 300) : '';
      const updatedRes = await client.query<StaffLeaveRequestRow>(
        `UPDATE staff_leave_requests
         SET status = $1,
             reviewed_by_name = $2,
             reviewed_by_role = $3,
             review_note = $4,
             reviewed_at = NOW()
         WHERE id = $5
         RETURNING id,
                   user_id AS "userId",
                   staff_id AS "staffId",
                   applicant_name AS "applicantName",
                   applicant_role AS "applicantRole",
                   employee_code AS "employeeCode",
                   designation,
                   branch_id AS "branchId",
                   $6::text AS "branchName",
                   leave_type AS "leaveType",
                   COALESCE(NULLIF(duration_type, ''), 'Full Day') AS "durationType",
                   start_date AS "startDate",
                   end_date AS "endDate",
                   days_count::float AS "daysCount",
                   reason,
                   status,
                   reviewed_by_name AS "reviewedByName",
                   reviewed_by_role AS "reviewedByRole",
                   review_note AS "reviewNote",
                   reviewed_at::text AS "reviewedAt",
                   created_at::text AS "createdAt"`,
        [input.decision, actor.name, actor.role, cleanNote, leaveId, target.branch_name],
      );

      if (target.staff_id) {
        await upsertStaffSessionStatus(client, target.staff_id, target.academic_year, {
          leaveStatus: input.decision,
        });
      }

      const auditLog = await auditRepository.append(
        {
          action: `Staff Leave ${input.decision}`,
          module: 'Leave Management',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `${actor.roleLabel} ${input.decision.toLowerCase()} ${target.leave_type} for ${target.applicant_name} (${target.start_date} to ${target.end_date}).${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      return {
        leaveRequest: updatedRes.rows[0],
        auditLog,
      };
    });
  },

  async cancelLeaveRequest(leaveId: string, actor: ActorContext) {
    await ensureLeaveRequestsTable();
    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        user_id: string | null;
        staff_id: string | null;
        applicant_name: string;
        branch_id: string;
        branch_name: string;
        status: string;
        academic_year: string;
      }>(
        `SELECT r.id, r.user_id, r.staff_id, r.applicant_name, r.branch_id, b.name AS branch_name, r.status, COALESCE(NULLIF(TRIM(r.academic_year), ''), '2026-27') AS academic_year
         FROM staff_leave_requests r
         JOIN branches b ON b.id = r.branch_id
         WHERE r.id = $1 LIMIT 1`,
        [leaveId],
      );
      const target = existingRes.rows[0];
      if (!target) throw new HttpError(404, 'Leave request not found.');
      if (target.status !== 'Pending') {
        throw new HttpError(409, 'Only pending leave requests can be cancelled.');
      }
      const isOwnRequest =
        target.user_id === actor.userId ||
        target.applicant_name.trim().toLowerCase() === actor.name.trim().toLowerCase();
      if (actor.role !== 'super_admin' && !isOwnRequest) {
        throw new HttpError(403, 'You can only cancel your own pending leave requests.');
      }

      const updated = await client.query<StaffLeaveRequestRow>(
        `UPDATE staff_leave_requests
         SET status = 'Cancelled'
         WHERE id = $1
         RETURNING id,
                   user_id AS "userId",
                   staff_id AS "staffId",
                   applicant_name AS "applicantName",
                   applicant_role AS "applicantRole",
                   employee_code AS "employeeCode",
                   designation,
                   branch_id AS "branchId",
                   $2::text AS "branchName",
                   leave_type AS "leaveType",
                   COALESCE(NULLIF(duration_type, ''), 'Full Day') AS "durationType",
                   start_date AS "startDate",
                   end_date AS "endDate",
                   days_count::float AS "daysCount",
                   reason,
                   status,
                   reviewed_by_name AS "reviewedByName",
                   reviewed_by_role AS "reviewedByRole",
                   review_note AS "reviewNote",
                   reviewed_at::text AS "reviewedAt",
                   created_at::text AS "createdAt"`,
        [leaveId, target.branch_name],
      );

      if (target.staff_id) {
        await upsertStaffSessionStatus(client, target.staff_id, target.academic_year, {
          leaveStatus: 'None',
          leaveReason: '',
        });
      }

      return {leaveRequest: updated.rows[0]};
    });
  },

  async getStaffLeaveAllotments(
    staffId: string,
    actor: ActorContext,
    requestedSession?: string,
  ): Promise<StaffLeaveAllotmentResponse> {
    await ensureLeaveRequestsTable();
    const stRes = await pool.query<{
      id: string;
      name: string;
      employee_code: string;
      branch_id: string;
      has_app_access: boolean;
    }>(
      `SELECT id, name, employee_code, branch_id, COALESCE(has_app_access, TRUE) AS has_app_access
       FROM staff_members WHERE id = $1 LIMIT 1`,
      [staffId],
    );
    const staffRow = stRes.rows[0];
    if (!staffRow) throw new HttpError(404, 'Staff member not found.');
    if (actor.role === 'branch_head' && staffRow.branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only view leave allotments of their assigned branch.');
    }
    const academicYear =
      requestedSession?.trim() || (await getActiveAcademicSessionName(pool, actor));
    return buildStaffLeaveAllotmentResponse(pool, staffRow, academicYear);
  },

  async getMyLeaveAllotments(actor: ActorContext): Promise<StaffLeaveAllotmentResponse> {
    await ensureLeaveRequestsTable();
    const academicYear = await getActiveAcademicSessionName(pool, actor);
    const currentMonth = currentMonthKey();
    const staffRow = await findStaffForActor(pool, actor);
    if (!staffRow) {
      return {
        staffId: null,
        staffName: actor.name,
        employeeCode: '',
        hasAppAccess: true,
        academicYear,
        currentMonth,
        allotment: null,
      };
    }
    if (staffRow.has_app_access === false) {
      return {
        staffId: staffRow.id,
        staffName: staffRow.name,
        employeeCode: staffRow.employee_code || '',
        hasAppAccess: false,
        academicYear,
        currentMonth,
        allotment: null,
        monthlyBreakdown: [],
        history: [],
      };
    }
    return buildStaffLeaveAllotmentResponse(pool, staffRow, academicYear);
  },

  async saveStaffLeaveAllotments(
    staffId: string,
    input: z.infer<typeof saveStaffLeaveAllotmentsSchema>,
    actor: ActorContext,
  ) {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can manage staff paid leave allotment.');
    }
    await ensureLeaveRequestsTable();

    return withTransaction(async (client) => {
      const stRes = await client.query<{
        id: string;
        name: string;
        employee_code: string;
        branch_id: string;
        has_app_access: boolean;
      }>(
        `SELECT id, name, employee_code, branch_id, COALESCE(has_app_access, TRUE) AS has_app_access
         FROM staff_members WHERE id = $1 LIMIT 1`,
        [staffId],
      );
      const staffRow = stRes.rows[0];
      if (!staffRow) throw new HttpError(404, 'Staff member not found.');

      const academicYear =
        input.academicYear?.trim() || (await getActiveAcademicSessionName(client, actor));

      // Keep only the single Paid Leave allotment row per staff + academic year
      await client.query(
        `DELETE FROM staff_leave_allotments
         WHERE staff_id = $1 AND academic_year = $2 AND LOWER(leave_type) <> 'paid leave'`,
        [staffRow.id, academicYear],
      );

      let summaryText = 'Cleared paid leave allotment';
      if (!input.enabled) {
        await client.query(
          `DELETE FROM staff_leave_allotments
           WHERE staff_id = $1 AND academic_year = $2 AND LOWER(leave_type) = 'paid leave'`,
          [staffRow.id, academicYear],
        );
      } else {
        const allottedDays = roundHalf(Math.max(0, input.allottedDays));
        const cleanNote = clampStr((input.note || '').trim(), 240);
        const existingRow = await client.query<{id: string}>(
          `SELECT id FROM staff_leave_allotments
           WHERE staff_id = $1 AND academic_year = $2 AND LOWER(leave_type) = 'paid leave'
           LIMIT 1`,
          [staffRow.id, academicYear],
        );
        if (existingRow.rows[0]) {
          await client.query(
            `UPDATE staff_leave_allotments
             SET leave_type = 'Paid Leave',
                 period = $1,
                 allotted_days = $2,
                 note = $3,
                 updated_by = $4,
                 updated_at = NOW()
             WHERE id = $5`,
            [input.period, allottedDays, cleanNote, clampStr(actor.name, 120), existingRow.rows[0].id],
          );
        } else {
          const id = sanitizeId(`la-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
          await client.query(
            `INSERT INTO staff_leave_allotments (
               id, owner_id, staff_id, academic_year, leave_type, period, allotted_days, note, updated_by, updated_at
             )
             VALUES ($1,'demo-owner',$2,$3,'Paid Leave',$4,$5,$6,$7,NOW())`,
            [
              id,
              staffRow.id,
              academicYear,
              input.period,
              allottedDays,
              cleanNote,
              clampStr(actor.name, 120),
            ],
          );
        }
        summaryText = `Paid Leave: ${allottedDays} day(s) / ${input.period === 'monthly' ? 'month' : 'year'}`;
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Paid Leave Allotment Updated',
          module: 'Leave Management',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: staffRow.branch_id,
          details: `Owner updated paid leave allotment for ${staffRow.name} (${staffRow.employee_code}, ${academicYear}): ${summaryText}.`,
        },
        client,
      );

      const response = await buildStaffLeaveAllotmentResponse(client, staffRow, academicYear);
      return {...response, auditLog};
    });
  },
};
