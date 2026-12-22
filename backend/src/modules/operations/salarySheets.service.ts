import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext} from '../../shared/types.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {getActiveAcademicSessionName} from '../../db/sessionPartitions.js';

const dateStrSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const salarySheetItemInputSchema = z.object({
  staffId: z.string().min(1),
  employeeCode: z.string().max(40).optional().default(''),
  staffName: z.string().max(120).optional().default(''),
  designation: z.string().max(120).optional().default(''),
  staffType: z.enum(['teaching', 'non_teaching']).optional().default('teaching'),
  branchId: z.string().max(64).optional().default(''),
  branchName: z.string().max(120).optional().default(''),
  totalRangeDays: z.number().int().min(0).max(366).optional().default(0),
  presentDays: z.number().int().min(0).max(366).optional().default(0),
  weekendDays: z.number().int().min(0).max(366).optional().default(0),
  attendanceDays: z.number().min(0).max(366).optional().default(0),
  baseMonthlySalary: z.number().min(0).max(5_000_000).optional().default(0),
  salaryAmount: z.number().min(0).max(5_000_000),
  bankDetails: z
    .object({
      accountHolderName: z.string().max(120).optional().default(''),
      bankName: z.string().max(120).optional().default(''),
      accountNumber: z.string().max(48).optional().default(''),
      ifscCode: z.string().max(24).optional().default(''),
      bankBranchName: z.string().max(120).optional().default(''),
      upiId: z.string().max(120).optional().default(''),
    })
    .optional(),
  remarks: z.string().max(200).optional().default(''),
});

export const createSalarySheetSchema = z.object({
  title: z.string().trim().min(2, 'Enter a title for this salary sheet').max(160),
  fromDate: dateStrSchema,
  toDate: dateStrSchema,
  notes: z.string().max(400).optional().default(''),
  items: z.array(salarySheetItemInputSchema).min(1, 'At least one staff row is required'),
});

export const updateSalarySheetSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  fromDate: dateStrSchema.optional(),
  toDate: dateStrSchema.optional(),
  notes: z.string().max(400).optional(),
  items: z.array(salarySheetItemInputSchema).min(1).optional(),
});

let tablesEnsured = false;
async function ensureSalarySheetTables() {
  if (tablesEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS salary_sheets (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(160) NOT NULL,
      from_date VARCHAR(10) NOT NULL,
      to_date VARCHAR(10) NOT NULL,
      total_calendar_days INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(24) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Done')),
      total_amount INTEGER NOT NULL DEFAULT 0,
      expense_id VARCHAR(64),
      finalized_at TIMESTAMPTZ,
      finalized_by VARCHAR(120) NOT NULL DEFAULT '',
      notes VARCHAR(400) NOT NULL DEFAULT '',
      created_by VARCHAR(120) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS salary_sheet_items (
      id VARCHAR(64) PRIMARY KEY,
      sheet_id VARCHAR(64) NOT NULL REFERENCES salary_sheets(id) ON DELETE CASCADE,
      staff_id VARCHAR(64) NOT NULL,
      employee_code VARCHAR(40) NOT NULL DEFAULT '',
      staff_name VARCHAR(120) NOT NULL DEFAULT '',
      designation VARCHAR(120) NOT NULL DEFAULT '',
      staff_type VARCHAR(24) NOT NULL DEFAULT 'teaching',
      branch_id VARCHAR(64) NOT NULL DEFAULT '',
      branch_name VARCHAR(120) NOT NULL DEFAULT '',
      total_range_days INTEGER NOT NULL DEFAULT 0,
      present_days INTEGER NOT NULL DEFAULT 0,
      weekend_days INTEGER NOT NULL DEFAULT 0,
      attendance_days NUMERIC(5,1) NOT NULL DEFAULT 0,
      base_monthly_salary INTEGER NOT NULL DEFAULT 0,
      salary_amount INTEGER NOT NULL DEFAULT 0,
      bank_account_holder VARCHAR(120) NOT NULL DEFAULT '',
      bank_name VARCHAR(120) NOT NULL DEFAULT '',
      bank_account_number VARCHAR(48) NOT NULL DEFAULT '',
      bank_ifsc VARCHAR(24) NOT NULL DEFAULT '',
      bank_branch_name VARCHAR(120) NOT NULL DEFAULT '',
      upi_id VARCHAR(120) NOT NULL DEFAULT '',
      remarks VARCHAR(200) NOT NULL DEFAULT '',
      UNIQUE (sheet_id, staff_id)
    );

    ALTER TABLE expenses ALTER COLUMN branch_id DROP NOT NULL;
    ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_branch_id_fkey;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_url TEXT;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_file_name VARCHAR(200) NOT NULL DEFAULT '';
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_mime_type VARCHAR(120) NOT NULL DEFAULT '';
  `);
  tablesEnsured = true;
}

function assertOwner(actor: ActorContext) {
  if (actor.role !== 'owner') {
    throw new HttpError(403, 'Only Owner can access or manage salary sheets.');
  }
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function enumerateRangeDates(fromDate: string, toDate: string): {
  totalCalendarDays: number;
  weekendDates: Set<string>;
} {
  if (fromDate > toDate) {
    throw new HttpError(400, 'From date must be on or before To date.');
  }
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new HttpError(400, 'Invalid date range.');
  }
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (diffDays > 366) {
    throw new HttpError(400, 'Date range cannot exceed 366 days.');
  }
  const weekendDates = new Set<string>();
  const cur = new Date(start.getTime());
  for (let i = 0; i < diffDays; i += 1) {
    const dow = cur.getUTCDay(); // 0 = Sun, 6 = Sat
    if (dow === 0 || dow === 6) {
      weekendDates.add(cur.toISOString().slice(0, 10));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return {totalCalendarDays: diffDays, weekendDates};
}

function isBankComplete(b: {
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

const SHEET_SELECT_COLS = `s.id,
  s.title,
  s.from_date AS "fromDate",
  s.to_date AS "toDate",
  s.total_calendar_days::int AS "totalCalendarDays",
  s.status,
  s.total_amount::int AS "totalAmount",
  s.expense_id AS "expenseId",
  s.finalized_at::text AS "finalizedAt",
  COALESCE(s.finalized_by, '') AS "finalizedBy",
  COALESCE(s.notes, '') AS notes,
  COALESCE(s.created_by, '') AS "createdBy",
  s.created_at::text AS "createdAt",
  s.updated_at::text AS "updatedAt"`;

const ITEM_SELECT_COLS = `i.id,
  i.sheet_id AS "sheetId",
  i.staff_id AS "staffId",
  i.employee_code AS "employeeCode",
  i.staff_name AS "staffName",
  i.designation,
  i.staff_type AS "staffType",
  i.branch_id AS "branchId",
  i.branch_name AS "branchName",
  i.total_range_days::int AS "totalRangeDays",
  i.present_days::int AS "presentDays",
  i.weekend_days::int AS "weekendDays",
  i.attendance_days::float AS "attendanceDays",
  i.base_monthly_salary::int AS "baseMonthlySalary",
  i.salary_amount::int AS "salaryAmount",
  i.bank_account_holder AS "bankAccountHolder",
  i.bank_name AS "bankName",
  i.bank_account_number AS "bankAccountNumber",
  i.bank_ifsc AS "bankIfsc",
  i.bank_branch_name AS "bankBranchName",
  i.upi_id AS "upiId",
  i.remarks`;

function mapItemRow(row: Record<string, unknown>) {
  const bankDetails = {
    accountHolderName: String(row.bankAccountHolder || ''),
    bankName: String(row.bankName || ''),
    accountNumber: String(row.bankAccountNumber || ''),
    ifscCode: String(row.bankIfsc || ''),
    bankBranchName: String(row.bankBranchName || ''),
    upiId: String(row.upiId || ''),
  };
  return {
    id: String(row.id),
    sheetId: String(row.sheetId),
    staffId: String(row.staffId),
    employeeCode: String(row.employeeCode || ''),
    staffName: String(row.staffName || ''),
    designation: String(row.designation || ''),
    staffType: row.staffType === 'non_teaching' ? 'non_teaching' : 'teaching',
    branchId: String(row.branchId || ''),
    branchName: String(row.branchName || ''),
    totalRangeDays: Number(row.totalRangeDays || 0),
    presentDays: Number(row.presentDays || 0),
    weekendDays: Number(row.weekendDays || 0),
    attendanceDays: Number(row.attendanceDays || 0),
    baseMonthlySalary: Number(row.baseMonthlySalary || 0),
    salaryAmount: Number(row.salaryAmount || 0),
    bankDetails,
    hasCompleteBankDetails: isBankComplete(bankDetails),
    remarks: String(row.remarks || ''),
  };
}

export const salarySheetsService = {
  async previewAttendance(fromDate: string, toDate: string, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    const {totalCalendarDays, weekendDates} = enumerateRangeDates(fromDate, toDate);
    const totalWeekendDays = weekendDates.size;

    const [staffRes, logsRes] = await Promise.all([
      pool.query<{
        id: string;
        employeeCode: string;
        name: string;
        email: string;
        designation: string;
        staffType: string;
        hasAppAccess: boolean;
        branchId: string;
        branchName: string;
        monthlySalary: number;
        bankAccountHolder: string;
        bankName: string;
        bankAccountNumber: string;
        bankIfsc: string;
        bankBranchName: string;
        upiId: string;
      }>(
        `SELECT sm.id,
                sm.employee_code AS "employeeCode",
                sm.name,
                COALESCE(sm.email, '') AS email,
                sm.designation,
                COALESCE(NULLIF(sm.staff_type, ''), 'teaching') AS "staffType",
                COALESCE(sm.has_app_access, TRUE) AS "hasAppAccess",
                sm.branch_id AS "branchId",
                COALESCE(b.name, 'Main Branch') AS "branchName",
                COALESCE(sm.monthly_salary, 0)::int AS "monthlySalary",
                COALESCE(sm.bank_account_holder, '') AS "bankAccountHolder",
                COALESCE(sm.bank_name, '') AS "bankName",
                COALESCE(sm.bank_account_number, '') AS "bankAccountNumber",
                COALESCE(sm.bank_ifsc, '') AS "bankIfsc",
                COALESCE(sm.bank_branch_name, '') AS "bankBranchName",
                COALESCE(sm.upi_id, '') AS "upiId"
         FROM staff_members sm
         LEFT JOIN branches b ON b.id = sm.branch_id
         ORDER BY b.name ASC, sm.employee_code ASC`,
      ),
      pool.query<{
        staff_id: string | null;
        user_name: string;
        user_email: string;
        date: string;
      }>(
        `SELECT l.staff_id, l.user_name, COALESCE(du.email, '') AS user_email, l.date
         FROM staff_attendance_logs l
         LEFT JOIN demo_users du ON du.id = l.user_id
         WHERE l.date >= $1 AND l.date <= $2`,
        [fromDate, toDate],
      ),
    ]);

    const rows = staffRes.rows.map((stf) => {
      const presentDates = new Set<string>();
      const stfNameLower = stf.name.trim().toLowerCase();
      const stfEmailLower = stf.email.trim().toLowerCase();

      for (const log of logsRes.rows) {
        const match =
          (log.staff_id && log.staff_id === stf.id) ||
          log.user_name.trim().toLowerCase() === stfNameLower ||
          (stfEmailLower && log.user_email.trim().toLowerCase() === stfEmailLower);
        if (match) {
          presentDates.add(log.date);
        }
      }

      // Count Sat & Sun not already present so weekend days are never double-counted
      let extraWeekendDays = 0;
      for (const wkDate of weekendDates) {
        if (!presentDates.has(wkDate)) extraWeekendDays += 1;
      }

      const presentDays = presentDates.size;
      const attendanceDays = presentDays + extraWeekendDays;
      const bankDetails = {
        accountHolderName: stf.bankAccountHolder,
        bankName: stf.bankName,
        accountNumber: stf.bankAccountNumber,
        ifscCode: stf.bankIfsc,
        bankBranchName: stf.bankBranchName,
        upiId: stf.upiId,
      };
      const proratedSalary =
        totalCalendarDays > 0
          ? Math.round((stf.monthlySalary * attendanceDays) / totalCalendarDays)
          : 0;

      return {
        staffId: stf.id,
        employeeCode: stf.employeeCode,
        staffName: stf.name,
        designation: stf.designation,
        staffType: stf.staffType === 'non_teaching' ? 'non_teaching' : 'teaching',
        hasAppAccess: stf.hasAppAccess !== false,
        branchId: stf.branchId,
        branchName: stf.branchName,
        totalRangeDays: totalCalendarDays,
        presentDays,
        weekendDays: extraWeekendDays,
        totalWeekendsInRange: totalWeekendDays,
        attendanceDays,
        baseMonthlySalary: stf.monthlySalary,
        proratedSalary,
        bankDetails,
        hasCompleteBankDetails: isBankComplete(bankDetails),
      };
    });

    return {
      fromDate,
      toDate,
      totalCalendarDays,
      totalWeekendDays,
      workingDays: totalCalendarDays - totalWeekendDays,
      rows,
    };
  },

  async list(actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    const res = await pool.query(
      `SELECT ${SHEET_SELECT_COLS},
              (SELECT COUNT(*)::int FROM salary_sheet_items i WHERE i.sheet_id = s.id) AS "staffCount",
              (SELECT COUNT(*)::int FROM salary_sheet_items i WHERE i.sheet_id = s.id AND i.salary_amount > 0) AS "paidStaffCount"
       FROM salary_sheets s
       ORDER BY s.created_at DESC`,
    );
    return res.rows;
  },

  async getById(id: string, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    const sheetRes = await pool.query(
      `SELECT ${SHEET_SELECT_COLS} FROM salary_sheets s WHERE s.id = $1`,
      [id],
    );
    const sheet = sheetRes.rows[0];
    if (!sheet) throw new HttpError(404, 'Salary sheet not found.');
    const itemsRes = await pool.query(
      `SELECT ${ITEM_SELECT_COLS}
       FROM salary_sheet_items i
       WHERE i.sheet_id = $1
       ORDER BY i.branch_name ASC, i.employee_code ASC`,
      [id],
    );
    return {
      ...sheet,
      items: itemsRes.rows.map(mapItemRow),
    };
  },

  async create(input: z.infer<typeof createSalarySheetSchema>, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    const {totalCalendarDays} = enumerateRangeDates(input.fromDate, input.toDate);
    const id = sanitizeId(`ss-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const totalAmount = input.items.reduce(
      (sum, item) => sum + Math.max(0, Math.round(item.salaryAmount)),
      0,
    );

    return withTransaction(async (client) => {
      await client.query(
        `INSERT INTO salary_sheets (
           id, title, from_date, to_date, total_calendar_days, status, total_amount, notes, created_by
         )
         VALUES ($1, $2, $3, $4, $5, 'Draft', $6, $7, $8)`,
        [
          id,
          clampStr(input.title, 160),
          input.fromDate,
          input.toDate,
          totalCalendarDays,
          totalAmount,
          clampStr(input.notes || '', 400),
          actor.name,
        ],
      );

      for (const item of input.items) {
        const itemId = sanitizeId(`ssi-${id}-${item.staffId}`);
        const b = item.bankDetails || {
          accountHolderName: '',
          bankName: '',
          accountNumber: '',
          ifscCode: '',
          bankBranchName: '',
          upiId: '',
        };
        await client.query(
          `INSERT INTO salary_sheet_items (
             id, sheet_id, staff_id, employee_code, staff_name, designation, staff_type,
             branch_id, branch_name, total_range_days, present_days, weekend_days, attendance_days,
             base_monthly_salary, salary_amount, bank_account_holder, bank_name,
             bank_account_number, bank_ifsc, bank_branch_name, upi_id, remarks
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
          [
            itemId,
            id,
            item.staffId,
            clampStr(item.employeeCode, 40),
            clampStr(item.staffName, 120),
            clampStr(item.designation, 120),
            item.staffType,
            clampStr(item.branchId, 64),
            clampStr(item.branchName, 120),
            item.totalRangeDays || totalCalendarDays,
            Math.max(0, Math.round(item.presentDays || 0)),
            Math.max(0, Math.round(item.weekendDays || 0)),
            Math.max(0, Number(item.attendanceDays || 0)),
            Math.max(0, Math.round(item.baseMonthlySalary || 0)),
            Math.max(0, Math.round(item.salaryAmount || 0)),
            clampStr(b.accountHolderName || '', 120),
            clampStr(b.bankName || '', 120),
            clampStr((b.accountNumber || '').replace(/\s+/g, ''), 48),
            clampStr((b.ifscCode || '').trim().toUpperCase(), 24),
            clampStr(b.bankBranchName || '', 120),
            clampStr(b.upiId || '', 120),
            clampStr(item.remarks || '', 200),
          ],
        );
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Salary Sheet Template Saved',
          module: 'Salary',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Saved draft salary sheet "${input.title}" (${input.fromDate} to ${input.toDate}) — Total ₹${totalAmount.toLocaleString('en-IN')}.`,
        },
        client,
      );

      const sheet = await this._getByIdWithClient(client, id);
      return {sheet, auditLog};
    });
  },

  async _getByIdWithClient(client: {query: typeof pool.query}, id: string) {
    const sheetRes = await client.query(
      `SELECT ${SHEET_SELECT_COLS} FROM salary_sheets s WHERE s.id = $1`,
      [id],
    );
    const itemsRes = await client.query(
      `SELECT ${ITEM_SELECT_COLS}
       FROM salary_sheet_items i
       WHERE i.sheet_id = $1
       ORDER BY i.branch_name ASC, i.employee_code ASC`,
      [id],
    );
    return {
      ...sheetRes.rows[0],
      items: itemsRes.rows.map(mapItemRow),
    };
  },

  async update(id: string, input: z.infer<typeof updateSalarySheetSchema>, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        title: string;
        from_date: string;
        to_date: string;
        total_calendar_days: number;
        status: string;
        notes: string;
        total_amount: number;
      }>('SELECT * FROM salary_sheets WHERE id = $1', [id]);
      const target = existingRes.rows[0];
      if (!target) throw new HttpError(404, 'Salary sheet not found.');
      if (target.status === 'Done') {
        throw new HttpError(400, 'This salary sheet is already marked Done and cannot be edited.');
      }

      const nextFrom = input.fromDate || target.from_date;
      const nextTo = input.toDate || target.to_date;
      const {totalCalendarDays} = enumerateRangeDates(nextFrom, nextTo);
      const nextTitle = input.title ? clampStr(input.title, 160) : target.title;
      const nextNotes = input.notes !== undefined ? clampStr(input.notes, 400) : target.notes;
      let nextTotal = target.total_amount;

      if (input.items) {
        await client.query('DELETE FROM salary_sheet_items WHERE sheet_id = $1', [id]);
        nextTotal = 0;
        for (const item of input.items) {
          const amt = Math.max(0, Math.round(item.salaryAmount || 0));
          nextTotal += amt;
          const itemId = sanitizeId(`ssi-${id}-${item.staffId}`);
          const b = item.bankDetails || {
            accountHolderName: '',
            bankName: '',
            accountNumber: '',
            ifscCode: '',
            bankBranchName: '',
            upiId: '',
          };
          await client.query(
            `INSERT INTO salary_sheet_items (
               id, sheet_id, staff_id, employee_code, staff_name, designation, staff_type,
               branch_id, branch_name, total_range_days, present_days, weekend_days, attendance_days,
               base_monthly_salary, salary_amount, bank_account_holder, bank_name,
               bank_account_number, bank_ifsc, bank_branch_name, upi_id, remarks
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
            [
              itemId,
              id,
              item.staffId,
              clampStr(item.employeeCode, 40),
              clampStr(item.staffName, 120),
              clampStr(item.designation, 120),
              item.staffType,
              clampStr(item.branchId, 64),
              clampStr(item.branchName, 120),
              item.totalRangeDays || totalCalendarDays,
              Math.max(0, Math.round(item.presentDays || 0)),
              Math.max(0, Math.round(item.weekendDays || 0)),
              Math.max(0, Number(item.attendanceDays || 0)),
              Math.max(0, Math.round(item.baseMonthlySalary || 0)),
              amt,
              clampStr(b.accountHolderName || '', 120),
              clampStr(b.bankName || '', 120),
              clampStr((b.accountNumber || '').replace(/\s+/g, ''), 48),
              clampStr((b.ifscCode || '').trim().toUpperCase(), 24),
              clampStr(b.bankBranchName || '', 120),
              clampStr(b.upiId || '', 120),
              clampStr(item.remarks || '', 200),
            ],
          );
        }
      }

      await client.query(
        `UPDATE salary_sheets
         SET title = $1,
             from_date = $2,
             to_date = $3,
             total_calendar_days = $4,
             total_amount = $5,
             notes = $6,
             updated_at = NOW()
         WHERE id = $7`,
        [nextTitle, nextFrom, nextTo, totalCalendarDays, nextTotal, nextNotes, id],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'Salary Sheet Updated',
          module: 'Salary',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated draft salary sheet "${nextTitle}" (${nextFrom} to ${nextTo}) — Total ₹${nextTotal.toLocaleString('en-IN')}.`,
        },
        client,
      );

      const sheet = await this._getByIdWithClient(client, id);
      return {sheet, auditLog};
    });
  },

  async markDone(id: string, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        title: string;
        from_date: string;
        to_date: string;
        status: string;
      }>('SELECT id, title, from_date, to_date, status FROM salary_sheets WHERE id = $1', [id]);
      const target = existingRes.rows[0];
      if (!target) throw new HttpError(404, 'Salary sheet not found.');
      if (target.status === 'Done') {
        throw new HttpError(409, 'This salary sheet is already marked Done.');
      }

      const sumRes = await client.query<{total: string; paid_count: string}>(
        `SELECT COALESCE(SUM(salary_amount), 0)::text AS total,
                COUNT(*) FILTER (WHERE salary_amount > 0)::text AS paid_count
         FROM salary_sheet_items
         WHERE sheet_id = $1`,
        [id],
      );
      const totalAmount = Math.round(Number(sumRes.rows[0]?.total || 0));
      const paidCount = Number(sumRes.rows[0]?.paid_count || 0);
      if (totalAmount <= 0) {
        throw new HttpError(
          400,
          'Enter salary amounts greater than ₹0 before marking this report Done.',
        );
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const expenseId = sanitizeId(`exp-sal-${Date.now()}`);
      const today = todayIso();
      const expDesc = clampStr(
        `${target.title} (${target.from_date} to ${target.to_date} · ${paidCount} staff)`,
        240,
      );

      const expRes = await client.query(
        `INSERT INTO expenses (
           id, owner_id, branch_id, is_common, category, description, amount, date,
           payment_mode, approval_status, logged_by, bill_url, bill_file_name, bill_mime_type, academic_year
         )
         VALUES ($1,'demo-owner',NULL,TRUE,'Salary',$2,$3,$4,'Bank Transfer','Approved',$5,NULL,'','',$6)
         RETURNING id, owner_id AS "ownerId", 'COMMON' AS "branchId", TRUE AS "isCommon", category, description, amount, date, payment_mode AS "paymentMode", approval_status AS "approvalStatus", logged_by AS "loggedBy", bill_url AS "billUrl", COALESCE(bill_file_name, '') AS "billFileName", COALESCE(bill_mime_type, '') AS "billMimeType"`,
        [expenseId, expDesc, totalAmount, today, actor.name, activeSession],
      );
      const expense = expRes.rows[0];

      await client.query(
        `UPDATE salary_sheets
         SET status = 'Done',
             total_amount = $1,
             expense_id = $2,
             finalized_at = NOW(),
             finalized_by = $3,
             updated_at = NOW()
         WHERE id = $4`,
        [totalAmount, expenseId, actor.name, id],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'Salary Sheet Finalized & Added to Expenses',
          module: 'Salary',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Marked "${target.title}" Done — posted ₹${totalAmount.toLocaleString('en-IN')} as Common Salary Expense on ${today}.`,
        },
        client,
      );

      const sheet = await this._getByIdWithClient(client, id);
      return {sheet, expense, auditLog};
    });
  },

  async remove(id: string, actor: ActorContext) {
    assertOwner(actor);
    await ensureSalarySheetTables();
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; title: string; status: string}>(
        'SELECT id, title, status FROM salary_sheets WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Salary sheet not found.');
      if (target.status === 'Done') {
        throw new HttpError(
          400,
          'Finalized salary sheets linked to expenses cannot be deleted.',
        );
      }
      await client.query('DELETE FROM salary_sheets WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Draft Salary Sheet Deleted',
          module: 'Salary',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Deleted draft salary sheet "${target.title}".`,
        },
        client,
      );
      return {deletedId: id, auditLog};
    });
  },
};
