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

export const staffAttendanceSchema = z.object({
  todayStatus: z.enum(['Present', 'Absent', 'Half-Day', 'On Leave']),
});

export const createLeaveRequestSchema = z.object({
  branchId: z.string().optional(),
  leaveType: z.enum([
    'Casual Leave',
    'Sick Leave',
    'Earned Leave',
    'Emergency Leave',
    'Half-Day Leave',
    'Short Leave',
  ]),
  durationType: z.enum(['Full Day', 'First Half', 'Second Half']).default('Full Day'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid start date is required'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid end date is required'),
  reason: z.string().trim().min(3, 'Enter a reason for leave').max(400),
});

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
  `);
  leaveTableEnsured = true;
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

const STAFF_RETURNING_COLS = `sm.id, sm.owner_id AS "ownerId", sm.employee_code AS "employeeCode", sm.name, sm.email, sm.designation, sm.branch_id AS "branchId", sm.phone, sm.roles, sm.assigned_class AS "assignedClass", sm.assigned_division AS "assignedDivision", COALESCE(sm.assigned_subjects, '[]'::jsonb) AS "assignedSubjects", sm.login_username AS "loginUsername", sm.temp_password AS "tempPassword", sm.credentials_sent_at AS "credentialsSentAt", sm.photo_url AS "photoUrl", COALESCE(NULLIF(sm.staff_type, ''), 'teaching') AS "staffType", COALESCE(sm.has_app_access, TRUE) AS "hasAppAccess", COALESCE(sm.bank_account_holder, '') AS "bankAccountHolder", COALESCE(sm.bank_name, '') AS "bankName", COALESCE(sm.bank_account_number, '') AS "bankAccountNumber", COALESCE(sm.bank_ifsc, '') AS "bankIfsc", COALESCE(sm.bank_branch_name, '') AS "bankBranchName", COALESCE(sm.upi_id, '') AS "upiId", COALESCE(sm.monthly_salary, 0)::int AS "monthlySalary", sm.salary_updated_at AS "salaryUpdatedAt", COALESCE(sm.salary_updated_by, '') AS "salaryUpdatedBy", COALESCE(sss.today_status, 'Not Marked') AS "todayStatus", COALESCE(sss.leave_status, 'None') AS "leaveStatus", COALESCE(sss.leave_reason, '') AS "leaveReason", COALESCE(NULLIF(TRIM(sm.joined_session), ''), '2026-27') AS "joinedSession"`;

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
});

export const createInventorySchema = z.object({
  branchId: z.string().min(1),
  itemName: z.string().min(2).max(100),
  category: z.enum(['Uniforms', 'Books', 'Bags', 'Stationery Kits']),
  stockQty: z.number().int().min(0),
  reorderLevel: z.number().int().min(0),
  unitPrice: z.number().min(0),
});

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
      await client.query(
        `UPDATE staff_members
         SET has_app_access = $1,
             email = $2,
             login_username = CASE WHEN $1 THEN $2 ELSE login_username END,
             temp_password = $3,
             credentials_sent_at = CASE WHEN $1 THEN COALESCE(credentials_sent_at, $4) ELSE credentials_sent_at END
         WHERE id = $5`,
        [input.hasAppAccess, nextEmail, nextTempPass, sentAt, id],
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
          details: `${actor.roleLabel} turned app access ${input.hasAppAccess ? 'ON' : 'OFF'} for ${stf.name} (${stf.staff_type === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}).`,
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
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", item_name AS "itemName", category, stock_qty AS "stockQty", reorder_level AS "reorderLevel", unit_price AS "unitPrice"
       FROM inventory_items ${isBranchScoped ? 'WHERE branch_id = $1' : ''} ORDER BY created_at DESC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async adjustInventory(id: string, delta: number, actor: ActorContext) {
    const existing = await pool.query<{branch_id: string; stock_qty: number}>(
      'SELECT branch_id, stock_qty FROM inventory_items WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Inventory item not found');
    if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head cannot adjust stock of another branch.');
    }
    const nextQty = Math.max(0, existing.rows[0].stock_qty + delta);
    const res = await pool.query(
      `UPDATE inventory_items SET stock_qty = $1 WHERE id = $2
       RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", item_name AS "itemName", category, stock_qty AS "stockQty", reorder_level AS "reorderLevel", unit_price AS "unitPrice"`,
      [nextQty, id],
    );
    return res.rows[0];
  },

  async createInventory(input: z.infer<typeof createInventorySchema>) {
    const id = sanitizeId(`inv-${Date.now()}`);
    const res = await pool.query(
      `INSERT INTO inventory_items (id, owner_id, branch_id, item_name, category, stock_qty, reorder_level, unit_price)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7)
       RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", item_name AS "itemName", category, stock_qty AS "stockQty", reorder_level AS "reorderLevel", unit_price AS "unitPrice"`,
      [
        id,
        input.branchId,
        clampStr(input.itemName, 100),
        input.category,
        Math.max(0, input.stockQty),
        Math.max(0, input.reorderLevel),
        Math.max(0, Math.round(input.unitPrice)),
      ],
    );
    return res.rows[0];
  },

  async deleteInventory(id: string, actor: ActorContext) {
    const existing = await pool.query<{id: string; branch_id: string; item_name: string}>(
      'SELECT id, branch_id, item_name FROM inventory_items WHERE id = $1',
      [id],
    );
    const target = existing.rows[0];
    if (!target) throw new HttpError(404, 'Inventory item not found');
    if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head cannot delete store items of another branch.');
    }
    await pool.query('DELETE FROM inventory_items WHERE id = $1', [id]);
    return {id: target.id};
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

      const userRes = await client.query<{email: string; display_name: string}>(
        `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
        [actor.userId],
      );
      const userEmail = userRes.rows[0]?.email || '';
      const displayName = userRes.rows[0]?.display_name || actor.name;
      const stRes = await client.query<{
        id: string;
        name: string;
        employee_code: string;
        designation: string;
        branch_id: string;
      }>(
        `SELECT id, name, employee_code, designation, branch_id
         FROM staff_members
         WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
            OR LOWER(name) = LOWER($2)
         LIMIT 1`,
        [userEmail, displayName],
      );
      const targetStaff = stRes.rows[0] || null;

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

      const activeSession = await getActiveAcademicSessionName(client, actor);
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
};
