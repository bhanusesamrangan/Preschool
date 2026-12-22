import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {nowTimeHHMM, sanitizeId} from '../../shared/utils.js';
import {ActorContext, ROLE_LABELS} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';
import {auditRepository} from '../audit/audit.repository.js';
import {FIXED_ATTENDANCE_RADIUS_METERS} from '../branches/branches.service.js';
import {upsertStaffSessionStatus} from '../operations/operations.service.js';
import {
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';

export const markAttendanceSchema = z.object({
  studentId: z.string().min(1),
  date: z.string().min(4).max(24),
  status: z.enum(['Present', 'Absent']),
});

export const daycareLogSchema = z.object({
  studentId: z.string().min(1),
  date: z.string().min(4).max(24),
  type: z.enum(['checkIn', 'checkOut']),
});

export const staffCheckInSchema = z.object({
  action: z.enum(['punchIn', 'punchOut']).default('punchIn'),
  qrPayload: z.string().trim().min(3, 'QR code data is required'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const regularizeAttendanceSchema = z.object({
  requestedInTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid In Time (HH:MM)'),
  requestedOutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid Out Time (HH:MM)'),
  reason: z.string().trim().max(400).optional().default(''),
});

export const decideRegularizationSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  reviewNote: z.string().trim().max(400).optional().default(''),
});

let staffAttendanceTableEnsured = false;
async function ensureStaffAttendanceTable() {
  if (staffAttendanceTableEnsured) return;
  await pool.query(`
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '';
  `);
  staffAttendanceTableEnsured = true;
}

function todayDateStr(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatTime12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return hhmm;
  const hh = Number(m[1]);
  const mm = m[2];
  if (Number.isNaN(hh) || hh < 0 || hh > 23) return hhmm;
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${period}`;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadiusMeters = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

function parseQrPayload(rawPayload: string): {token: string; branchIdFromQr: string | null} {
  const trimmed = String(rawPayload || '').trim();
  if (!trimmed) return {token: '', branchIdFromQr: null};

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const hashPart = trimmed.slice(hashIdx + 1);
    const qIdx = hashPart.indexOf('?');
    if (qIdx >= 0) {
      const hashParams = new URLSearchParams(hashPart.slice(qIdx + 1));
      const token = (hashParams.get('qr') || '').trim();
      const branchIdFromQr = (hashParams.get('branch') || '').trim() || null;
      if (token) return {token, branchIdFromQr};
    }
  }

  try {
    const url = new URL(trimmed);
    const token = (url.searchParams.get('qr') || '').trim();
    const branchIdFromQr = (url.searchParams.get('branch') || '').trim() || null;
    if (token) return {token, branchIdFromQr};
  } catch {
    // Raw token string fallback
  }

  const rawQueryIdx = trimmed.indexOf('?');
  if (rawQueryIdx >= 0) {
    const params = new URLSearchParams(trimmed.slice(rawQueryIdx + 1));
    const token = (params.get('qr') || '').trim();
    const branchIdFromQr = (params.get('branch') || '').trim() || null;
    if (token) return {token, branchIdFromQr};
  }

  return {token: trimmed, branchIdFromQr: null};
}

export interface StaffAttendanceRegularizationRow {
  id: string;
  attendanceLogId: string;
  userId: string;
  staffId: string | null;
  userName: string;
  userRole: string;
  branchId: string;
  branchName: string;
  date: string;
  originalInTime: string;
  originalOutTime: string | null;
  requestedInTime: string;
  requestedOutTime: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedByRole: string | null;
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffSelfAttendanceRow {
  id: string;
  userId: string;
  staffId: string | null;
  userName: string;
  userRole: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  punchOutBranchId: string | null;
  punchOutBranchName: string | null;
  punchOutBranchCode: string | null;
  date: string;
  status: 'Present';
  checkInTime: string;
  checkOutTime: string | null;
  verificationMethod: string;
  createdAt: string;
  latestRegularization?: StaffAttendanceRegularizationRow | null;
  regularizations?: StaffAttendanceRegularizationRow[];
}

let studentAttColumnsEnsured = false;
async function ensureStudentAttendanceColumns() {
  if (studentAttColumnsEnsured) return;
  await pool.query(
    `ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';`,
  );
  studentAttColumnsEnsured = true;
}

export const attendanceService = {
  async list(actor: ActorContext) {
    await ensureStudentAttendanceColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE student_id = ANY($1::text[]) AND academic_year = $2 ORDER BY date DESC`,
        [parentIds, activeSession],
      );
      return res.rows;
    }
    if (actor.role === 'teacher') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE branch_id = $1 AND class_name = $2 AND division_name = $3 AND academic_year = $4`,
        [actor.teacherScope.branchId, actor.teacherScope.className, actor.teacherScope.divisionName, activeSession],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE branch_id = $1 AND academic_year = $2`,
        [actor.assignedBranchId, activeSession],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
       FROM attendance_records WHERE academic_year = $1`,
      [activeSession],
    );
    return res.rows;
  },

  async mark(input: z.infer<typeof markAttendanceSchema>, actor: ActorContext) {
    await ensureStudentAttendanceColumns();
    const stuRes = await pool.query<{
      id: string;
      branch_id: string;
      class_name: string;
      division_name: string;
      academic_year: string;
    }>(
      `SELECT s.id, s.branch_id, s.class_name, s.division_name, COALESCE(NULLIF(TRIM(s.academic_year), ''), b.academic_year, '2026-27') AS academic_year
       FROM students s
       LEFT JOIN branches b ON b.id = s.branch_id
       WHERE s.id = $1`,
      [input.studentId],
    );
    const stu = stuRes.rows[0];
    if (!stu) throw new HttpError(404, 'Student not found');
    if (actor.role === 'branch_head' && stu.branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head cannot mark attendance for another branch.');
    }

    const id = sanitizeId(`att-${stu.id}-${input.date}`);
    const res = await pool.query(
      `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, academic_year, date, status, marked_by)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (student_id, date, academic_year) DO UPDATE
       SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by
       RETURNING id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"`,
      [
        id,
        stu.id,
        stu.branch_id,
        stu.class_name,
        stu.division_name,
        stu.academic_year,
        input.date,
        input.status,
        actor.name,
      ],
    );

    // Since all active students start as Present by default, persist any unrecorded classmates as Present
    // whenever attendance is marked on a date for this class & division in the same session.
    await pool.query(
      `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, academic_year, date, status, marked_by)
       SELECT
         'att-' || s.id || '-' || $5,
         'demo-owner',
         s.id,
         s.branch_id,
         s.class_name,
         s.division_name,
         $7,
         $5,
         'Present',
         $6
       FROM students s
       WHERE s.status = 'Active'
         AND s.id <> $1
         AND s.branch_id = $2
         AND s.class_name = $3
         AND COALESCE(s.division_name, '') = COALESCE($4, '')
         AND s.academic_year = $7
       ON CONFLICT (student_id, date, academic_year) DO NOTHING`,
      [stu.id, stu.branch_id, stu.class_name, stu.division_name || '', input.date, actor.name, stu.academic_year],
    );

    return res.rows[0];
  },

  async logDaycare(input: z.infer<typeof daycareLogSchema>, actor: ActorContext) {
    const stuRes = await pool.query<{
      id: string;
      branch_id: string;
      class_name: string;
      division_name: string;
      academic_year: string;
    }>('SELECT id, branch_id, class_name, division_name, COALESCE(NULLIF(TRIM(academic_year), \'\'), \'2026-27\') AS academic_year FROM students WHERE id = $1', [
      input.studentId,
    ]);
    const stu = stuRes.rows[0];
    if (!stu) throw new HttpError(404, 'Student not found');
    if (actor.role === 'branch_head' && stu.branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head cannot update daycare logs for another branch.');
    }

    const time = nowTimeHHMM();
    const id = sanitizeId(`att-${stu.id}-${input.date}`);
    const existing = await pool.query<{check_in_time: string | null; check_out_time: string | null; status: string}>(
      'SELECT check_in_time, check_out_time, status FROM attendance_records WHERE student_id = $1 AND date = $2 AND academic_year = $3',
      [stu.id, input.date, stu.academic_year],
    );
    const prev = existing.rows[0];
    const checkIn = input.type === 'checkIn' ? time : prev?.check_in_time || time;
    const checkOut = input.type === 'checkOut' ? time : prev?.check_out_time || null;
    const status = prev?.status || 'Present';

    const res = await pool.query(
      `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, academic_year, date, status, check_in_time, check_out_time, marked_by)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (student_id, date, academic_year) DO UPDATE
       SET status = EXCLUDED.status, check_in_time = EXCLUDED.check_in_time, check_out_time = EXCLUDED.check_out_time, marked_by = EXCLUDED.marked_by
       RETURNING id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", COALESCE(academic_year, '') AS "academicYear", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"`,
      [id, stu.id, stu.branch_id, stu.class_name, stu.division_name, stu.academic_year, input.date, status, checkIn, checkOut, actor.name],
    );
    return {record: res.rows[0], time};
  },

  async listMyStaffAttendance(actor: ActorContext) {
    await ensureStaffAttendanceTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const today = todayDateStr();
    const [historyRes, regRes] = await Promise.all([
      pool.query<StaffSelfAttendanceRow>(
        `SELECT l.id,
                l.user_id AS "userId",
                l.staff_id AS "staffId",
                l.user_name AS "userName",
                l.user_role AS "userRole",
                l.branch_id AS "branchId",
                b.name AS "branchName",
                b.code AS "branchCode",
                l.punch_out_branch_id AS "punchOutBranchId",
                pb.name AS "punchOutBranchName",
                pb.code AS "punchOutBranchCode",
                l.date,
                l.status,
                l.check_in_time AS "checkInTime",
                l.check_out_time AS "checkOutTime",
                l.verification_method AS "verificationMethod",
                l.created_at::text AS "createdAt"
         FROM staff_attendance_logs l
         JOIN branches b ON b.id = l.branch_id
         LEFT JOIN branches pb ON pb.id = l.punch_out_branch_id
         WHERE l.user_id = $1 AND l.academic_year = $2
         ORDER BY l.date DESC, l.created_at DESC
         LIMIT 60`,
        [actor.userId, activeSession],
      ),
      pool.query<StaffAttendanceRegularizationRow>(
        `SELECT r.id,
                r.attendance_log_id AS "attendanceLogId",
                r.user_id AS "userId",
                r.staff_id AS "staffId",
                r.user_name AS "userName",
                r.user_role AS "userRole",
                r.branch_id AS "branchId",
                b.name AS "branchName",
                r.date,
                r.original_in_time AS "originalInTime",
                r.original_out_time AS "originalOutTime",
                r.requested_in_time AS "requestedInTime",
                r.requested_out_time AS "requestedOutTime",
                r.reason,
                r.status,
                r.reviewed_by_id AS "reviewedById",
                r.reviewed_by_name AS "reviewedByName",
                r.reviewed_by_role AS "reviewedByRole",
                r.review_note AS "reviewNote",
                r.reviewed_at::text AS "reviewedAt",
                r.created_at::text AS "createdAt"
         FROM staff_attendance_regularizations r
         JOIN branches b ON b.id = r.branch_id
         WHERE r.user_id = $1 AND r.academic_year = $2
         ORDER BY r.created_at DESC`,
        [actor.userId, activeSession],
      ),
    ]);

    const regsByLog = new Map<string, StaffAttendanceRegularizationRow[]>();
    for (const reg of regRes.rows) {
      const bucket = regsByLog.get(reg.attendanceLogId) || [];
      bucket.push(reg);
      regsByLog.set(reg.attendanceLogId, bucket);
    }

    const history = historyRes.rows.map((item) => {
      const regs = regsByLog.get(item.id) || [];
      return {
        ...item,
        latestRegularization: regs[0] || null,
        regularizations: regs,
      };
    });
    const todayRecord = history.find((item) => item.date === today) || null;
    return {
      today,
      todayRecord,
      history,
    };
  },

  async requestStaffAttendanceRegularization(
    logId: string,
    input: z.infer<typeof regularizeAttendanceSchema>,
    actor: ActorContext,
  ) {
    await ensureStaffAttendanceTable();
    if (input.requestedOutTime <= input.requestedInTime) {
      throw new HttpError(400, 'Out Time must be later than In Time.');
    }

    return withTransaction(async (client) => {
      const logRes = await client.query<{
        id: string;
        user_id: string;
        staff_id: string | null;
        user_name: string;
        user_role: string;
        branch_id: string;
        branch_name: string;
        date: string;
        check_in_time: string;
        check_out_time: string | null;
        academic_year: string;
      }>(
        `SELECT l.id, l.user_id, l.staff_id, l.user_name, l.user_role, l.branch_id, b.name AS branch_name, l.date, l.check_in_time, l.check_out_time, COALESCE(NULLIF(TRIM(l.academic_year), ''), '2026-27') AS academic_year
         FROM staff_attendance_logs l
         JOIN branches b ON b.id = l.branch_id
         WHERE l.id = $1
         LIMIT 1`,
        [logId],
      );
      const logRow = logRes.rows[0];
      if (!logRow) {
        throw new HttpError(404, 'Attendance history record not found.');
      }
      if (logRow.user_id !== actor.userId) {
        throw new HttpError(403, 'You can only request regularisation for your own attendance records.');
      }

      const pendingRes = await client.query<{id: string}>(
        `SELECT id FROM staff_attendance_regularizations WHERE attendance_log_id = $1 AND status = 'Pending' LIMIT 1`,
        [logId],
      );
      if (pendingRes.rows[0]) {
        throw new HttpError(409, 'A regularisation request is already pending approval for this date.');
      }

      const reqId = sanitizeId(`staff-reg-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const inserted = await client.query<StaffAttendanceRegularizationRow>(
        `INSERT INTO staff_attendance_regularizations (
           id, owner_id, attendance_log_id, user_id, staff_id, user_name, user_role, branch_id, date,
           original_in_time, original_out_time, requested_in_time, requested_out_time, reason, status, academic_year
         )
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'Pending', $15)
         RETURNING id,
                   attendance_log_id AS "attendanceLogId",
                   user_id AS "userId",
                   staff_id AS "staffId",
                   user_name AS "userName",
                   user_role AS "userRole",
                   branch_id AS "branchId",
                   $14::text AS "branchName",
                   date,
                   original_in_time AS "originalInTime",
                   original_out_time AS "originalOutTime",
                   requested_in_time AS "requestedInTime",
                   requested_out_time AS "requestedOutTime",
                   reason,
                   status,
                   reviewed_by_id AS "reviewedById",
                   reviewed_by_name AS "reviewedByName",
                   reviewed_by_role AS "reviewedByRole",
                   review_note AS "reviewNote",
                   reviewed_at::text AS "reviewedAt",
                   created_at::text AS "createdAt"`,
        [
          reqId,
          logRow.id,
          logRow.user_id,
          logRow.staff_id,
          logRow.user_name || actor.name,
          logRow.user_role || actor.role,
          logRow.branch_id,
          logRow.date,
          logRow.check_in_time,
          logRow.check_out_time,
          input.requestedInTime,
          input.requestedOutTime,
          input.reason || '',
          logRow.branch_name,
        ],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'REQUEST_STAFF_REGULARIZATION',
          module: 'Attendance',
          actorName: logRow.user_name || actor.name,
          actorRole: actor.role,
          branchId: logRow.branch_id,
          details: `${logRow.user_name || actor.name} (${ROLE_LABELS[actor.role]}) requested attendance regularisation for ${logRow.date} (${formatTime12(input.requestedInTime)} - ${formatTime12(input.requestedOutTime)}). Sent to Super Admin, Admin, Principal & Vice Principal.`,
        },
        client,
      );

      return {
        request: inserted.rows[0],
        auditLog,
      };
    });
  },

  async listTodayStaffAttendanceOverview(branchId?: string, actor?: ActorContext) {
    await ensureStaffAttendanceTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const today = todayDateStr();
    const hasBranchFilter = Boolean(branchId && branchId !== 'ALL');
    const queryParams = hasBranchFilter ? [today, activeSession, branchId] : [today, activeSession];
    const branchClause = hasBranchFilter
      ? 'AND (l.branch_id = $3 OR l.punch_out_branch_id = $3)'
      : '';

    const res = await pool.query<
      StaffSelfAttendanceRow & {
        employeeCode: string | null;
        designation: string | null;
        photoUrl: string | null;
      }
    >(
      `SELECT l.id,
              l.user_id AS "userId",
              l.staff_id AS "staffId",
              l.user_name AS "userName",
              l.user_role AS "userRole",
              sm.employee_code AS "employeeCode",
              sm.designation AS "designation",
              COALESCE(NULLIF(sm.photo_url, ''), NULLIF(du.photo_url, '')) AS "photoUrl",
              l.branch_id AS "branchId",
              b.name AS "branchName",
              b.code AS "branchCode",
              l.punch_out_branch_id AS "punchOutBranchId",
              pb.name AS "punchOutBranchName",
              pb.code AS "punchOutBranchCode",
              l.date,
              l.status,
              l.check_in_time AS "checkInTime",
              l.check_out_time AS "checkOutTime",
              l.verification_method AS "verificationMethod",
              l.created_at::text AS "createdAt"
       FROM staff_attendance_logs l
       JOIN branches b ON b.id = l.branch_id
       LEFT JOIN branches pb ON pb.id = l.punch_out_branch_id
       LEFT JOIN staff_members sm ON sm.id = l.staff_id
       LEFT JOIN demo_users du ON du.id = l.user_id
       WHERE l.date = $1 AND l.academic_year = $2 ${branchClause}
       ORDER BY l.check_in_time ASC, l.created_at ASC`,
      queryParams,
    );

    return {
      today,
      records: res.rows,
    };
  },

  async listStaffAttendanceHistory(
    params: {
      staffId?: string;
      branchId?: string;
      from?: string;
      to?: string;
    },
    actor: ActorContext,
  ) {
    await ensureStaffAttendanceTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const today = todayDateStr();
    const defaultFrom = `${today.slice(0, 7)}-01`;
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    const fromDate = params.from && dateRe.test(params.from) ? params.from : defaultFrom;
    const toDate = params.to && dateRe.test(params.to) ? params.to : today;
    if (fromDate > toDate) {
      throw new HttpError(400, 'Start date must be on or before end date.');
    }

    const conditions: string[] = [
      'l.academic_year = $1',
      'l.date >= $2',
      'l.date <= $3',
    ];
    const values: unknown[] = [activeSession, fromDate, toDate];

    const effectiveBranchId =
      actor.role === 'branch_head'
        ? actor.assignedBranchId
        : params.branchId && params.branchId !== 'ALL'
          ? params.branchId
          : '';
    if (effectiveBranchId) {
      values.push(effectiveBranchId);
      const idx = values.length;
      conditions.push(`(l.branch_id = $${idx} OR l.punch_out_branch_id = $${idx})`);
    }

    if (params.staffId) {
      const staffRes = await pool.query<{id: string; name: string; email: string}>(
        `SELECT id, name, COALESCE(email, '') AS email FROM staff_members WHERE id = $1 LIMIT 1`,
        [params.staffId],
      );
      const stf = staffRes.rows[0];
      if (!stf) {
        return {from: fromDate, to: toDate, records: []};
      }
      values.push(stf.id);
      const idIdx = values.length;
      values.push(stf.name);
      const nameIdx = values.length;
      if (stf.email) {
        values.push(stf.email);
        const emailIdx = values.length;
        conditions.push(
          `(l.staff_id = $${idIdx} OR LOWER(l.user_name) = LOWER($${nameIdx}) OR LOWER(COALESCE(du.email, '')) = LOWER($${emailIdx}))`,
        );
      } else {
        conditions.push(`(l.staff_id = $${idIdx} OR LOWER(l.user_name) = LOWER($${nameIdx}))`);
      }
    }

    const res = await pool.query<
      StaffSelfAttendanceRow & {
        employeeCode: string | null;
        designation: string | null;
        photoUrl: string | null;
        staffType: string | null;
      }
    >(
      `SELECT l.id,
              l.user_id AS "userId",
              l.staff_id AS "staffId",
              l.user_name AS "userName",
              l.user_role AS "userRole",
              sm.employee_code AS "employeeCode",
              sm.designation AS "designation",
              COALESCE(NULLIF(sm.staff_type, ''), 'teaching') AS "staffType",
              COALESCE(NULLIF(sm.photo_url, ''), NULLIF(du.photo_url, '')) AS "photoUrl",
              l.branch_id AS "branchId",
              b.name AS "branchName",
              b.code AS "branchCode",
              l.punch_out_branch_id AS "punchOutBranchId",
              pb.name AS "punchOutBranchName",
              pb.code AS "punchOutBranchCode",
              l.date,
              l.status,
              l.check_in_time AS "checkInTime",
              l.check_out_time AS "checkOutTime",
              l.verification_method AS "verificationMethod",
              l.created_at::text AS "createdAt"
       FROM staff_attendance_logs l
       JOIN branches b ON b.id = l.branch_id
       LEFT JOIN branches pb ON pb.id = l.punch_out_branch_id
       LEFT JOIN staff_members sm ON sm.id = l.staff_id
       LEFT JOIN demo_users du ON du.id = l.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY l.date DESC, l.check_in_time ASC, l.created_at ASC
       LIMIT 1000`,
      values,
    );

    return {
      from: fromDate,
      to: toDate,
      records: res.rows,
    };
  },

  async listStaffRegularizations(actor: ActorContext): Promise<StaffAttendanceRegularizationRow[]> {
    await ensureStaffAttendanceTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const res = await pool.query<StaffAttendanceRegularizationRow>(
      `SELECT r.id,
              r.attendance_log_id AS "attendanceLogId",
              r.user_id AS "userId",
              r.staff_id AS "staffId",
              r.user_name AS "userName",
              r.user_role AS "userRole",
              r.branch_id AS "branchId",
              b.name AS "branchName",
              r.date,
              r.original_in_time AS "originalInTime",
              r.original_out_time AS "originalOutTime",
              r.requested_in_time AS "requestedInTime",
              r.requested_out_time AS "requestedOutTime",
              r.reason,
              r.status,
              r.reviewed_by_id AS "reviewedById",
              r.reviewed_by_name AS "reviewedByName",
              r.reviewed_by_role AS "reviewedByRole",
              r.review_note AS "reviewNote",
              r.reviewed_at::text AS "reviewedAt",
              r.created_at::text AS "createdAt"
       FROM staff_attendance_regularizations r
       JOIN branches b ON b.id = r.branch_id
       WHERE r.academic_year = $1
       ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 100`,
      [activeSession],
    );
    return res.rows;
  },

  async decideStaffRegularization(
    requestId: string,
    input: z.infer<typeof decideRegularizationSchema>,
    actor: ActorContext,
  ) {
    await ensureStaffAttendanceTable();
    if (input.decision === 'Rejected' && !input.reviewNote.trim()) {
      throw new HttpError(400, 'Please enter a reason when rejecting a regularisation request.');
    }

    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        attendance_log_id: string;
        user_name: string;
        branch_id: string;
        branch_name: string;
        date: string;
        requested_in_time: string;
        requested_out_time: string;
        status: 'Pending' | 'Approved' | 'Rejected';
      }>(
        `SELECT r.id, r.attendance_log_id, r.user_name, r.branch_id, b.name AS branch_name, r.date, r.requested_in_time, r.requested_out_time, r.status
         FROM staff_attendance_regularizations r
         JOIN branches b ON b.id = r.branch_id
         WHERE r.id = $1
         LIMIT 1`,
        [requestId],
      );
      const reqRow = existingRes.rows[0];
      if (!reqRow) {
        throw new HttpError(404, 'Regularisation request not found.');
      }
      if (reqRow.status !== 'Pending') {
        throw new HttpError(409, `This regularisation request has already been ${reqRow.status.toLowerCase()}.`);
      }

      const updatedReqRes = await client.query<StaffAttendanceRegularizationRow>(
        `UPDATE staff_attendance_regularizations
         SET status = $1,
             reviewed_by_id = $2,
             reviewed_by_name = $3,
             reviewed_by_role = $4,
             review_note = $5,
             reviewed_at = NOW()
         WHERE id = $6
         RETURNING id,
                   attendance_log_id AS "attendanceLogId",
                   user_id AS "userId",
                   staff_id AS "staffId",
                   user_name AS "userName",
                   user_role AS "userRole",
                   branch_id AS "branchId",
                   $7::text AS "branchName",
                   date,
                   original_in_time AS "originalInTime",
                   original_out_time AS "originalOutTime",
                   requested_in_time AS "requestedInTime",
                   requested_out_time AS "requestedOutTime",
                   reason,
                   status,
                   reviewed_by_id AS "reviewedById",
                   reviewed_by_name AS "reviewedByName",
                   reviewed_by_role AS "reviewedByRole",
                   review_note AS "reviewNote",
                   reviewed_at::text AS "reviewedAt",
                   created_at::text AS "createdAt"`,
        [
          input.decision,
          actor.userId,
          actor.name,
          actor.role,
          input.reviewNote.trim(),
          requestId,
          reqRow.branch_name,
        ],
      );

      if (input.decision === 'Approved') {
        await client.query(
          `UPDATE staff_attendance_logs
           SET check_in_time = $1,
               check_out_time = $2,
               verification_method = 'regularized'
           WHERE id = $3`,
          [reqRow.requested_in_time, reqRow.requested_out_time, reqRow.attendance_log_id],
        );
      }

      const auditLog = await auditRepository.append(
        {
          action: input.decision === 'Approved' ? 'APPROVE_STAFF_REGULARIZATION' : 'REJECT_STAFF_REGULARIZATION',
          module: 'Attendance',
          actorName: actor.name,
          actorRole: actor.role,
          branchId: reqRow.branch_id,
          details: `${actor.name} (${ROLE_LABELS[actor.role]}) ${input.decision.toLowerCase()} attendance regularisation for ${reqRow.user_name} (${reqRow.date}: ${formatTime12(reqRow.requested_in_time)} - ${formatTime12(reqRow.requested_out_time)})${input.reviewNote.trim() ? ` · Note: ${input.reviewNote.trim()}` : ''}.`,
        },
        client,
      );

      return {
        request: updatedReqRes.rows[0],
        auditLog,
      };
    });
  },

  async markStaffQrAttendance(input: z.infer<typeof staffCheckInSchema>, actor: ActorContext) {
    await ensureStaffAttendanceTable();
    const action = input.action || 'punchIn';
    const {token, branchIdFromQr} = parseQrPayload(input.qrPayload);
    if (!token) {
      throw new HttpError(400, 'Invalid Attendance QR code. Please scan an official branch QR code.');
    }

    return withTransaction(async (client) => {
      const branchRes = await client.query<{
        id: string;
        name: string;
        code: string;
        status: string;
        attendance_lat: number | null;
        attendance_lng: number | null;
        attendance_radius_meters: number | null;
      }>(
        `SELECT id, name, code, status, attendance_lat, attendance_lng, attendance_radius_meters
         FROM branches
         WHERE attendance_qr_token = $1
         LIMIT 1`,
        [token],
      );

      const branch = branchRes.rows[0];
      if (!branch) {
        throw new HttpError(400, 'Invalid or outdated Attendance QR code. Please scan an active branch QR code.');
      }

      if (branchIdFromQr && branchIdFromQr !== branch.id) {
        throw new HttpError(400, 'Scanned QR details do not match this branch. Please scan the official branch QR.');
      }

      if (branch.status !== 'Active') {
        throw new HttpError(400, `${branch.name} is currently inactive and cannot accept attendance punches.`);
      }

      if (
        branch.attendance_lat === null ||
        branch.attendance_lng === null ||
        !Number.isFinite(branch.attendance_lat) ||
        !Number.isFinite(branch.attendance_lng)
      ) {
        throw new HttpError(
          400,
          `Campus geolocation is not configured yet for ${branch.name}. Please ask an administrator to set the location pin first.`,
        );
      }

      const distance = haversineMeters(
        input.latitude,
        input.longitude,
        branch.attendance_lat,
        branch.attendance_lng,
      );
      const allowedRadius = branch.attendance_radius_meters || FIXED_ATTENDANCE_RADIUS_METERS;
      if (distance > allowedRadius) {
        throw new HttpError(
          403,
          `Location verification failed. Your current location does not match ${branch.name}'s campus zone.`,
        );
      }

      const activeSession = await getActiveAcademicSessionName(client, actor);
      const today = todayDateStr();
      const existingRes = await client.query<{
        id: string;
        staff_id: string | null;
        branch_id: string;
        branch_name: string;
        branch_code: string;
        check_in_time: string;
        check_out_time: string | null;
        punch_out_branch_name: string | null;
      }>(
        `SELECT l.id,
                l.staff_id,
                l.branch_id,
                b.name AS branch_name,
                b.code AS branch_code,
                l.check_in_time,
                l.check_out_time,
                pb.name AS punch_out_branch_name
         FROM staff_attendance_logs l
         JOIN branches b ON b.id = l.branch_id
         LEFT JOIN branches pb ON pb.id = l.punch_out_branch_id
         WHERE l.user_id = $1 AND l.date = $2 AND l.academic_year = $3
         LIMIT 1`,
        [actor.userId, today, activeSession],
      );
      const existing = existingRes.rows[0];

      const userRes = await client.query<{email: string; display_name: string}>(
        `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
        [actor.userId],
      );
      const userEmail = userRes.rows[0]?.email || '';
      const displayName = userRes.rows[0]?.display_name || actor.name;

      if (action === 'punchOut') {
        if (!existing) {
          throw new HttpError(400, 'Please punch in first before punching out for today.');
        }
        if (existing.check_out_time) {
          throw new HttpError(
            409,
            `You have already punched out today at ${existing.punch_out_branch_name || existing.branch_name} (${formatTime12(existing.check_out_time)}).`,
          );
        }

        const punchOutTime = nowTimeHHMM();
        const updated = await client.query<StaffSelfAttendanceRow>(
          `UPDATE staff_attendance_logs
           SET check_out_time = $1,
               punch_out_branch_id = $2,
               punch_out_latitude = $3,
               punch_out_longitude = $4
           WHERE id = $5
           RETURNING id,
                     user_id AS "userId",
                     staff_id AS "staffId",
                     user_name AS "userName",
                     user_role AS "userRole",
                     branch_id AS "branchId",
                     $6::text AS "branchName",
                     $7::text AS "branchCode",
                     punch_out_branch_id AS "punchOutBranchId",
                     $8::text AS "punchOutBranchName",
                     $9::text AS "punchOutBranchCode",
                     date,
                     status,
                     check_in_time AS "checkInTime",
                     check_out_time AS "checkOutTime",
                     verification_method AS "verificationMethod",
                     created_at::text AS "createdAt"`,
          [
            punchOutTime,
            branch.id,
            input.latitude,
            input.longitude,
            existing.id,
            existing.branch_name,
            existing.branch_code,
            branch.name,
            branch.code,
          ],
        );

        const auditLog = await auditRepository.append(
          {
            action: 'STAFF_PUNCH_OUT',
            module: 'Attendance',
            actorName: displayName,
            actorRole: actor.role,
            branchId: branch.id,
            details: `${displayName} (${ROLE_LABELS[actor.role]}) punched out at ${branch.name} via verified QR & location (${formatTime12(punchOutTime)}).`,
          },
          client,
        );

        return {
          action: 'punchOut' as const,
          record: updated.rows[0],
          matchedStaffId: existing.staff_id,
          auditLog,
        };
      }

      // Punch In
      if (existing) {
        throw new HttpError(
          409,
          `Already punched in today at ${existing.branch_name} (${formatTime12(existing.check_in_time)}). Use Punch Out when leaving.`,
        );
      }

      const staffRes = await client.query<{id: string}>(
        `SELECT id
         FROM staff_members
         WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
            OR LOWER(name) = LOWER($2)
         LIMIT 1`,
        [userEmail, displayName],
      );
      const matchedStaffId = staffRes.rows[0]?.id || null;

      if (matchedStaffId) {
        await upsertStaffSessionStatus(client, matchedStaffId, activeSession, {
          todayStatus: 'Present',
        });
      }

      const checkInTime = nowTimeHHMM();
      const logId = sanitizeId(`staff-att-${actor.userId}-${today}`);
      const inserted = await client.query<StaffSelfAttendanceRow>(
        `INSERT INTO staff_attendance_logs (
           id, owner_id, user_id, staff_id, user_name, user_role, branch_id, punch_out_branch_id, date, status, check_in_time, check_out_time, latitude, longitude, verification_method, academic_year
         )
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, NULL, $7, 'Present', $8, NULL, $9, $10, 'qr_geo', $13)
         RETURNING id,
                   user_id AS "userId",
                   staff_id AS "staffId",
                   user_name AS "userName",
                   user_role AS "userRole",
                   branch_id AS "branchId",
                   $11::text AS "branchName",
                   $12::text AS "branchCode",
                   punch_out_branch_id AS "punchOutBranchId",
                   NULL::text AS "punchOutBranchName",
                   NULL::text AS "punchOutBranchCode",
                   date,
                   status,
                   check_in_time AS "checkInTime",
                   check_out_time AS "checkOutTime",
                   verification_method AS "verificationMethod",
                   created_at::text AS "createdAt"`,
        [
          logId,
          actor.userId,
          matchedStaffId,
          displayName,
          actor.role,
          branch.id,
          today,
          checkInTime,
          input.latitude,
          input.longitude,
          branch.name,
          branch.code,
          activeSession,
        ],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'STAFF_PUNCH_IN',
          module: 'Attendance',
          actorName: displayName,
          actorRole: actor.role,
          branchId: branch.id,
          details: `${displayName} (${ROLE_LABELS[actor.role]}) punched in Present at ${branch.name} via verified QR & location (${formatTime12(checkInTime)}).`,
        },
        client,
      );

      return {
        action: 'punchIn' as const,
        record: inserted.rows[0],
        matchedStaffId,
        auditLog,
      };
    });
  },
};
