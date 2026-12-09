import {z} from 'zod';
import {pool} from '../../config/db.js';
import {nowTimeHHMM, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';

export const markAttendanceSchema = z.object({
  studentId: z.string().min(1),
  date: z.string().min(4).max(24),
  status: z.enum(['Present', 'Absent', 'Half-Day']),
});

export const daycareLogSchema = z.object({
  studentId: z.string().min(1),
  date: z.string().min(4).max(24),
  type: z.enum(['checkIn', 'checkOut']),
});

export const attendanceService = {
  async list(actor: ActorContext) {
    if (actor.role === 'parent') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE student_id = $1 ORDER BY date DESC`,
        [actor.parentStudentId],
      );
      return res.rows;
    }
    if (actor.role === 'teacher') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE branch_id = $1 AND class_name = $2 AND division_name = $3`,
        [actor.teacherScope.branchId, actor.teacherScope.className, actor.teacherScope.divisionName],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
         FROM attendance_records WHERE branch_id = $1`,
        [actor.assignedBranchId],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"
       FROM attendance_records`,
    );
    return res.rows;
  },

  async mark(input: z.infer<typeof markAttendanceSchema>, actor: ActorContext) {
    const stuRes = await pool.query<{
      id: string;
      branch_id: string;
      class_name: string;
      division_name: string;
    }>('SELECT id, branch_id, class_name, division_name FROM students WHERE id = $1', [
      input.studentId,
    ]);
    const stu = stuRes.rows[0];
    if (!stu) throw new HttpError(404, 'Student not found');
    if (actor.role === 'branch_head' && stu.branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head cannot mark attendance for another branch.');
    }

    const id = sanitizeId(`att-${stu.id}-${input.date}`);
    const res = await pool.query(
      `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, date, status, marked_by)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (student_id, date) DO UPDATE
       SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by
       RETURNING id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"`,
      [id, stu.id, stu.branch_id, stu.class_name, stu.division_name, input.date, input.status, actor.name],
    );
    return res.rows[0];
  },

  async logDaycare(input: z.infer<typeof daycareLogSchema>, actor: ActorContext) {
    const stuRes = await pool.query<{
      id: string;
      branch_id: string;
      class_name: string;
      division_name: string;
    }>('SELECT id, branch_id, class_name, division_name FROM students WHERE id = $1', [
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
      'SELECT check_in_time, check_out_time, status FROM attendance_records WHERE student_id = $1 AND date = $2',
      [stu.id, input.date],
    );
    const prev = existing.rows[0];
    const checkIn = input.type === 'checkIn' ? time : prev?.check_in_time || time;
    const checkOut = input.type === 'checkOut' ? time : prev?.check_out_time || null;
    const status = prev?.status || 'Present';

    const res = await pool.query(
      `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, date, status, check_in_time, check_out_time, marked_by)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (student_id, date) DO UPDATE
       SET status = EXCLUDED.status, check_in_time = EXCLUDED.check_in_time, check_out_time = EXCLUDED.check_out_time, marked_by = EXCLUDED.marked_by
       RETURNING id, owner_id AS "ownerId", student_id AS "studentId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", date, status, check_in_time AS "checkInTime", check_out_time AS "checkOutTime", marked_by AS "markedBy"`,
      [id, stu.id, stu.branch_id, stu.class_name, stu.division_name, input.date, status, checkIn, checkOut, actor.name],
    );
    return {record: res.rows[0], time};
  },
};
