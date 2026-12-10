import {z} from 'zod';
import ExcelJS from 'exceljs';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext, EXPENSE_APPROVAL_THRESHOLD} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

export const staffAttendanceSchema = z.object({
  todayStatus: z.enum(['Present', 'Absent', 'Half-Day', 'On Leave']),
});

export const staffRoleEnum = z.enum(['branch_head', 'class_teacher', 'assistant_teacher']);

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

export const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().min(5).max(24),
  branchId: z.string().min(1),
  roles: validRolesArraySchema,
  assignedClass: z.string().optional().nullable(),
  assignedDivision: z.string().optional().nullable(),
  designation: z.string().max(120).optional(),
  basicSalary: z.number().min(0).default(24000),
  allowances: z.number().min(0).default(3000),
  deductions: z.number().min(0).default(1200),
  appBaseUrl: z.string().optional(),
});

export const updateStaffRolesSchema = z.object({
  branchId: z.string().min(1),
  roles: validRolesArraySchema,
  assignedClass: z.string().optional().nullable(),
  assignedDivision: z.string().optional().nullable(),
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
});

export const bulkStaffSchema = z.object({
  rows: z.array(bulkStaffRowSchema).min(1, 'Upload at least 1 valid staff row').max(200),
  appBaseUrl: z.string().optional(),
});

const STAFF_SELECT_SQL = `SELECT id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason" FROM staff_members`;

const ROLE_TEXT: Record<z.infer<typeof staffRoleEnum>, string> = {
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

function generateTempPassword(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Sanskar@${num}`;
}

export const staffLeaveSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
});

export const createExpenseSchema = z.object({
  branchId: z.string().min(1),
  category: z.enum(['Rent', 'Snacks', 'Stationery', 'Utilities', 'Maintenance']),
  description: z.string().min(2).max(240),
  amount: z.number().min(0),
  date: z.string().min(4).max(24),
  paymentMode: z.enum(['Petty Cash', 'UPI', 'Bank Transfer']),
});

export const expenseDecisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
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

export const operationsService = {
  async listStaff(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `${STAFF_SELECT_SQL} ${isBranchScoped ? 'WHERE branch_id = $1' : ''} ORDER BY employee_code ASC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async createStaff(input: z.infer<typeof createStaffSchema>, actor: ActorContext) {
    const id = sanitizeId(`stf-${Date.now()}`);
    const cleanEmail = clampStr(input.email.toLowerCase(), 160);
    const roles = Array.from(new Set(input.roles));
    if (roles.includes('assistant_teacher') && roles.length > 1) {
      throw new HttpError(
        400,
        'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
      );
    }
    const needsClass = roles.includes('class_teacher') || roles.includes('assistant_teacher');
    const assignedClass = needsClass && input.assignedClass ? clampStr(input.assignedClass, 32) : null;
    const assignedDivision =
      needsClass && input.assignedDivision ? clampStr(input.assignedDivision, 32) : null;
    const designation = buildDesignation(roles, assignedClass, input.designation);
    const tempPassword = generateTempPassword();
    const sentAt = new Date().toISOString();
    const appUrl = input.appBaseUrl || 'http://localhost:3001';

    return withTransaction(async (client) => {
      const existingEmail = await client.query(
        'SELECT id FROM staff_members WHERE LOWER(email) = LOWER($1)',
        [cleanEmail],
      );
      if (existingEmail.rows[0]) {
        throw new HttpError(409, `A staff account with email "${cleanEmail}" already exists.`);
      }

      const branchRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        input.branchId,
      ]);
      const branchName = branchRes.rows[0]?.name || 'Branch';

      const countRes = await client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM staff_members');
      const nextNum = 101 + Number(countRes.rows[0]?.cnt || 0);
      const employeeCode = `EMP-${nextNum}`;

      const res = await client.query(
        `INSERT INTO staff_members (id, owner_id, employee_code, name, email, designation, branch_id, phone, roles, assigned_class, assigned_division, login_username, temp_password, credentials_sent_at, today_status, basic_salary, allowances, deductions, leave_status, leave_reason)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,'Present',$14,$15,$16,'None','')
         RETURNING id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason"`,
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
          cleanEmail,
          tempPassword,
          sentAt,
          Math.max(0, Math.round(input.basicSalary)),
          Math.max(0, Math.round(input.allowances)),
          Math.max(0, Math.round(input.deductions)),
        ],
      );
      const staff = res.rows[0];
      const roleLabels = roles.map((r) => ROLE_TEXT[r]).join(', ');

      const auditLog = await auditRepository.append(
        {
          action: 'Staff Added & Credentials Prepared',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Added ${staff.name} (${cleanEmail}) with role(s): ${roleLabels}${assignedClass ? ` — ${assignedClass} ${assignedDivision || ''}` : ''}. Login invite prepared for ${cleanEmail}.`,
        },
        client,
      );

      const emailDispatch = {
        to: cleanEmail,
        staffName: staff.name,
        appUrl,
        username: cleanEmail,
        tempPassword,
        roles,
        branchName,
        assignedClass,
        assignedDivision,
        dispatchedVia: 'prepared' as const,
        note: 'Credentials saved in database. Email preview ready to copy or open in your mail app.',
      };

      return {staff, auditLog, emailDispatch};
    });
  },

  async updateStaffRoles(
    id: string,
    input: z.infer<typeof updateStaffRolesSchema>,
    actor: ActorContext,
  ) {
    const roles = Array.from(new Set(input.roles));
    if (roles.includes('assistant_teacher') && roles.length > 1) {
      throw new HttpError(
        400,
        'Assistant Teacher is an independent role and cannot be combined with Branch Head or Class Teacher.',
      );
    }
    const needsClass = roles.includes('class_teacher') || roles.includes('assistant_teacher');
    const assignedClass = needsClass && input.assignedClass ? clampStr(input.assignedClass, 32) : null;
    const assignedDivision =
      needsClass && input.assignedDivision ? clampStr(input.assignedDivision, 32) : null;
    const designation = buildDesignation(roles, assignedClass, input.designation);

    return withTransaction(async (client) => {
      const existing = await client.query<{name: string}>(
        'SELECT name FROM staff_members WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');

      const res = await client.query(
        `UPDATE staff_members
         SET branch_id = $1, roles = $2::jsonb, assigned_class = $3, assigned_division = $4, designation = $5
         WHERE id = $6
         RETURNING id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason"`,
        [input.branchId, JSON.stringify(roles), assignedClass, assignedDivision, designation, id],
      );
      const staff = res.rows[0];
      const roleLabels = roles.map((r) => ROLE_TEXT[r]).join(', ');

      const auditLog = await auditRepository.append(
        {
          action: 'Staff Roles Updated',
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Updated ${staff.name} role(s) to: ${roleLabels}${assignedClass ? ` (${assignedClass} ${assignedDivision || ''})` : ''}.`,
        },
        client,
      );

      return {staff, auditLog};
    });
  },

  async resendCredentials(id: string, appBaseUrl: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        name: string;
        email: string;
        branch_id: string;
        roles: z.infer<typeof staffRoleEnum>[];
        assigned_class: string | null;
        assigned_division: string | null;
        temp_password: string;
      }>(
        'SELECT id, name, email, branch_id, roles, assigned_class, assigned_division, temp_password FROM staff_members WHERE id = $1',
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

      const res = await client.query(
        `UPDATE staff_members
         SET login_username = $1, temp_password = $2, credentials_sent_at = $3
         WHERE id = $4
         RETURNING id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason"`,
        [stf.email, tempPassword, sentAt, id],
      );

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
        staff: res.rows[0],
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
        const needsClass =
          roles.includes('class_teacher') || roles.includes('assistant_teacher');
        const assignedClass =
          needsClass && row.assignedClass ? clampStr(row.assignedClass, 32) : null;
        const assignedDivision =
          needsClass && row.assignedDivision ? clampStr(row.assignedDivision, 32) : null;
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
                 designation = $8
             WHERE id = $9`,
            [
              clampStr(row.name, 100),
              cleanEmail,
              clampStr(row.phone, 24),
              row.branchId,
              JSON.stringify(roles),
              assignedClass,
              assignedDivision,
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

          await client.query(
            `INSERT INTO staff_members (id, owner_id, employee_code, name, email, designation, branch_id, phone, roles, assigned_class, assigned_division, login_username, temp_password, credentials_sent_at, today_status, basic_salary, allowances, deductions, leave_status, leave_reason)
             VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,'Present',0,0,0,'None','')`,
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
              cleanEmail,
              tempPassword,
              sentAt,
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
            dispatchedVia: 'prepared',
            note: 'Credentials saved in database. Ready to share.',
          });
        }
      }

      const listRes = await client.query(`${STAFF_SELECT_SQL} ORDER BY employee_code ASC`);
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
    });

    wsData.addRow({
      name: 'Sneha Pawar',
      email: 'sneha.pawar@sanskarpreschool.in',
      phone: '+91 98220 55442',
      branchName: branchNames[1] || branchNames[0],
      roles: 'Assistant Teacher',
      assignedClass: 'Playgroup',
      assignedDivision: 'No Division',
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
      'Role(s): Select from dropdown. Assistant Teacher is independent; Branch Head + Class Teacher can be multi-role.',
      'Assigned Class & Division: Select from dropdown when assigning Class Teacher or Assistant Teacher.',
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
    const existing = await pool.query<{branch_id: string}>(
      'SELECT branch_id FROM staff_members WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');
    if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only manage staff in their assigned branch.');
    }
    const res = await pool.query(
      `UPDATE staff_members SET today_status = $1 WHERE id = $2
       RETURNING id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason"`,
      [todayStatus, id],
    );
    return res.rows[0];
  },

  async updateStaffLeave(id: string, decision: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{branch_id: string; name: string}>(
        'SELECT branch_id, name FROM staff_members WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Staff member not found');
      if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only decide leaves for their assigned branch.');
      }
      const res = await client.query(
        `UPDATE staff_members SET leave_status = $1 WHERE id = $2
         RETURNING id, owner_id AS "ownerId", employee_code AS "employeeCode", name, email, designation, branch_id AS "branchId", phone, roles, assigned_class AS "assignedClass", assigned_division AS "assignedDivision", login_username AS "loginUsername", temp_password AS "tempPassword", credentials_sent_at AS "credentialsSentAt", today_status AS "todayStatus", basic_salary AS "basicSalary", allowances, deductions, leave_status AS "leaveStatus", leave_reason AS "leaveReason"`,
        [decision, id],
      );
      const auditLog = await auditRepository.append(
        {
          action: `Staff Leave ${decision}`,
          module: 'Staff',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.rows[0].branch_id,
          details: `${actor.roleLabel} ${decision.toLowerCase()} leave request for ${existing.rows[0].name}.`,
        },
        client,
      );
      return {staff: res.rows[0], auditLog};
    });
  },

  async deleteStaff(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; name: string; employee_code: string; branch_id: string}>(
        'SELECT id, name, employee_code, branch_id FROM staff_members WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Staff member not found');
      await client.query('DELETE FROM staff_members WHERE id = $1', [id]);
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
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", category, description, amount, date, payment_mode AS "paymentMode", approval_status AS "approvalStatus", logged_by AS "loggedBy"
       FROM expenses ${isBranchScoped ? 'WHERE branch_id = $1' : ''} ORDER BY date DESC, created_at DESC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async createExpense(input: z.infer<typeof createExpenseSchema>, actor: ActorContext) {
    const id = sanitizeId(`exp-${Date.now()}`);
    const amount = Math.max(0, Math.round(input.amount));
    const needsApproval = amount > EXPENSE_APPROVAL_THRESHOLD && actor.role !== 'super_admin';
    const approvalStatus = needsApproval ? 'Pending Super Admin Approval' : 'Approved';

    return withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO expenses (id, owner_id, branch_id, category, description, amount, date, payment_mode, approval_status, logged_by)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", category, description, amount, date, payment_mode AS "paymentMode", approval_status AS "approvalStatus", logged_by AS "loggedBy"`,
        [
          id,
          input.branchId,
          input.category,
          clampStr(input.description, 240),
          amount,
          input.date,
          input.paymentMode,
          approvalStatus,
          actor.name,
        ],
      );
      const expense = res.rows[0];
      let auditLog = null;
      if (needsApproval) {
        auditLog = await auditRepository.append(
          {
            action: 'High-Value Expense Submitted',
            module: 'Expenses',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: expense.branchId,
            details: `Logged ₹${amount.toLocaleString('en-IN')} (${expense.category}) — routed for Super Admin approval.`,
          },
          client,
        );
      }
      return {expense, auditLog};
    });
  },

  async decideExpense(id: string, decision: 'Approved' | 'Rejected', actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        amount: number;
        description: string;
      }>('SELECT branch_id, amount, description FROM expenses WHERE id = $1', [id]);
      if (!existing.rows[0]) throw new HttpError(404, 'Expense not found');

      const res = await client.query(
        `UPDATE expenses SET approval_status = $1 WHERE id = $2
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", category, description, amount, date, payment_mode AS "paymentMode", approval_status AS "approvalStatus", logged_by AS "loggedBy"`,
        [decision, id],
      );
      const auditLog = await auditRepository.append(
        {
          action: `Expense ${decision}`,
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.rows[0].branch_id,
          details: `Super Admin ${decision.toLowerCase()} ₹${existing.rows[0].amount.toLocaleString('en-IN')} expense (${existing.rows[0].description}).`,
        },
        client,
      );
      return {expense: res.rows[0], auditLog};
    });
  },

  async deleteExpense(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        amount: number;
        category: string;
        description: string;
      }>('SELECT branch_id, amount, category, description FROM expenses WHERE id = $1', [id]);
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Expense not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head cannot delete expenses of another branch.');
      }

      await client.query('DELETE FROM expenses WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Expense Deleted',
          module: 'Expenses',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Deleted ₹${target.amount.toLocaleString('en-IN')} ${target.category} entry (${target.description}).`,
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
};
