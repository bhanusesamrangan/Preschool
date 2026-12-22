import {PoolClient} from 'pg';
import {HttpError} from '../middleware/requireRole.js';
import {ActorContext} from '../shared/types.js';

export const DEFAULT_SESSION_NAME = '2026-27';

export interface PartitionedTableSpec {
  table: string;
  createPartitionedSql: string;
  uniqueIndexesSql: string[];
  selectExprMap?: Record<string, string>;
}

/**
 * Normalizes a session name (e.g. "2027-28") to a safe PostgreSQL identifier suffix ("2027_28").
 */
export function toPartitionSuffix(sessionName: string): string {
  const cleaned = String(sessionName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'default_ses';
}

export function buildPartitionName(table: string, sessionName: string): string {
  // Keep well under PostgreSQL's 63-char identifier limit
  const suffix = toPartitionSuffix(sessionName).slice(0, 20);
  const tblPrefix = table.slice(0, 38);
  return `${tblPrefix}__p_${suffix}`;
}

export const SESSION_PARTITIONED_SPECS: PartitionedTableSpec[] = [
  {
    table: 'enquiries',
    createPartitionedSql: `
      CREATE TABLE enquiries (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        child_name VARCHAR(100) NOT NULL,
        dob VARCHAR(24) NOT NULL,
        target_class VARCHAR(32) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        parent_name VARCHAR(100) NOT NULL,
        parent_phone VARCHAR(32) NOT NULL,
        parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
        source VARCHAR(32) NOT NULL,
        status VARCHAR(32) NOT NULL,
        follow_up_date VARCHAR(24) NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        follow_ups JSONB NOT NULL DEFAULT '[]'::jsonb,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_enquiries_ay_branch ON enquiries(academic_year, branch_id)`,
    ],
  },
  {
    table: 'students',
    createPartitionedSql: `
      CREATE TABLE students (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        admission_no VARCHAR(40) NOT NULL,
        name VARCHAR(100) NOT NULL,
        dob VARCHAR(24) NOT NULL,
        gender VARCHAR(16) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        class_name VARCHAR(32) NOT NULL,
        division_name VARCHAR(32) NOT NULL,
        parent_name VARCHAR(100) NOT NULL,
        parent_relation VARCHAR(24) NOT NULL DEFAULT '',
        parent_phone VARCHAR(32) NOT NULL,
        parent_email VARCHAR(160) NOT NULL,
        parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
        secondary_parent_name VARCHAR(80) NOT NULL DEFAULT '',
        secondary_parent_relation VARCHAR(24) NOT NULL DEFAULT '',
        secondary_parent_phone VARCHAR(24) NOT NULL DEFAULT '',
        secondary_parent_email VARCHAR(160) NOT NULL DEFAULT '',
        secondary_parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
        address VARCHAR(280) NOT NULL,
        blood_group VARCHAR(16) NOT NULL,
        medical_notes TEXT NOT NULL DEFAULT 'No known allergies.',
        photo_url TEXT,
        fee_structure_id VARCHAR(64) REFERENCES fee_structures(id) ON DELETE SET NULL,
        fee_override BOOLEAN NOT NULL DEFAULT FALSE,
        fee_head_amounts JSONB NOT NULL DEFAULT '{}'::jsonb,
        fee_head_discounts JSONB NOT NULL DEFAULT '{}'::jsonb,
        annual_fee INTEGER NOT NULL DEFAULT 0,
        discount_amount INTEGER NOT NULL DEFAULT 0,
        paid_amount INTEGER NOT NULL DEFAULT 0,
        due_date VARCHAR(24) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Withdrawn')),
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        promotion_history JSONB NOT NULL DEFAULT '[]'::jsonb,
        promoted_from_student_id VARCHAR(64) NOT NULL DEFAULT '',
        promoted_to_session VARCHAR(32) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (admission_no, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_students_branch ON students(branch_id)`,
      `CREATE INDEX IF NOT EXISTS idx_students_ay ON students(academic_year, branch_id)`,
    ],
  },
  {
    table: 'attendance_records',
    createPartitionedSql: `
      CREATE TABLE attendance_records (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        student_id VARCHAR(64) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        class_name VARCHAR(32) NOT NULL,
        division_name VARCHAR(32) NOT NULL,
        date VARCHAR(24) NOT NULL,
        status VARCHAR(24) NOT NULL CHECK (status IN ('Present', 'Absent')),
        check_in_time VARCHAR(16),
        check_out_time VARCHAR(16),
        marked_by VARCHAR(100) NOT NULL,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (student_id, date, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(date)`,
      `CREATE INDEX IF NOT EXISTS idx_attendance_ay ON attendance_records(academic_year, branch_id)`,
    ],
  },
  {
    table: 'fee_transactions',
    createPartitionedSql: `
      CREATE TABLE fee_transactions (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        receipt_no VARCHAR(40) NOT NULL,
        student_id VARCHAR(64) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL DEFAULT 0,
        discount INTEGER NOT NULL DEFAULT 0,
        payment_mode VARCHAR(32) NOT NULL,
        fee_head TEXT NOT NULL,
        date VARCHAR(24) NOT NULL,
        status VARCHAR(32) NOT NULL CHECK (status IN ('Completed', 'Pending Cancellation', 'Cancelled')),
        remarks TEXT NOT NULL DEFAULT '',
        screenshot_url TEXT,
        forwarded_to_parent BOOLEAN NOT NULL DEFAULT TRUE,
        forwarded_at TIMESTAMPTZ,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (receipt_no, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_transactions_branch ON fee_transactions(branch_id)`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_ay ON fee_transactions(academic_year, student_id)`,
    ],
  },
  {
    table: 'student_documents',
    createPartitionedSql: `
      CREATE TABLE student_documents (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        student_id VARCHAR(64) NOT NULL,
        requirement_id VARCHAR(64) NOT NULL REFERENCES student_document_requirements(id) ON DELETE CASCADE,
        file_url TEXT NOT NULL,
        file_name VARCHAR(200) NOT NULL DEFAULT '',
        mime_type VARCHAR(120) NOT NULL DEFAULT '',
        file_size INTEGER NOT NULL DEFAULT 0,
        uploaded_by VARCHAR(120) NOT NULL DEFAULT '',
        uploaded_by_role VARCHAR(40) NOT NULL DEFAULT '',
        remarks VARCHAR(240) NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (student_id, requirement_id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_student_docs_student ON student_documents(student_id, uploaded_at DESC)`,
    ],
  },
  {
    table: 'diary_entries',
    createPartitionedSql: `
      CREATE TABLE diary_entries (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        class_name VARCHAR(32) NOT NULL,
        division_name VARCHAR(32) NOT NULL,
        student_id VARCHAR(64),
        date VARCHAR(24) NOT NULL,
        meals TEXT NOT NULL,
        nap_time VARCHAR(80) NOT NULL,
        mood VARCHAR(32) NOT NULL,
        activity_note TEXT NOT NULL,
        photo_url TEXT,
        teacher_name VARCHAR(100) NOT NULL,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_diary_ay ON diary_entries(academic_year, branch_id)`,
    ],
  },
  {
    table: 'syllabus_items',
    createPartitionedSql: `
      CREATE TABLE syllabus_items (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        class_name VARCHAR(32) NOT NULL,
        month VARCHAR(40) NOT NULL,
        domain VARCHAR(64) NOT NULL,
        topic VARCHAR(200) NOT NULL,
        completed BOOLEAN NOT NULL DEFAULT FALSE,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_syllabus_ay ON syllabus_items(academic_year, class_name)`,
    ],
  },
  {
    table: 'circulars',
    createPartitionedSql: `
      CREATE TABLE circulars (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        title VARCHAR(160) NOT NULL,
        body TEXT NOT NULL,
        target_branch_id VARCHAR(64) NOT NULL,
        target_class VARCHAR(32) NOT NULL,
        target_division VARCHAR(32) NOT NULL,
        published_by VARCHAR(100) NOT NULL,
        published_date VARCHAR(24) NOT NULL,
        priority VARCHAR(24) NOT NULL CHECK (priority IN ('Standard', 'Important')),
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_circulars_ay ON circulars(academic_year, published_date DESC)`,
    ],
  },
  {
    table: 'expenses',
    createPartitionedSql: `
      CREATE TABLE expenses (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        branch_id VARCHAR(64),
        is_common BOOLEAN NOT NULL DEFAULT FALSE,
        category VARCHAR(48) NOT NULL,
        description TEXT NOT NULL,
        amount INTEGER NOT NULL DEFAULT 0,
        date VARCHAR(24) NOT NULL,
        payment_mode VARCHAR(32) NOT NULL,
        approval_status VARCHAR(48) NOT NULL,
        logged_by VARCHAR(100) NOT NULL,
        bill_url TEXT,
        bill_file_name VARCHAR(200) NOT NULL DEFAULT '',
        bill_mime_type VARCHAR(120) NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_expenses_branch ON expenses(branch_id)`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_ay ON expenses(academic_year, branch_id)`,
    ],
  },
  {
    table: 'daycare_children',
    createPartitionedSql: `
      CREATE TABLE daycare_children (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        enrollment_no VARCHAR(40) NOT NULL,
        child_name VARCHAR(100) NOT NULL,
        dob VARCHAR(24) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        parent_name VARCHAR(100) NOT NULL,
        parent_phone VARCHAR(32) NOT NULL,
        parent_email VARCHAR(160) NOT NULL DEFAULT '',
        parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
        student_id VARCHAR(64),
        emergency_contact VARCHAR(100) NOT NULL DEFAULT '',
        medical_notes TEXT NOT NULL DEFAULT 'No known allergies.',
        photo_url TEXT,
        blood_group VARCHAR(16) NOT NULL DEFAULT '',
        gate_pass_token VARCHAR(120) NOT NULL DEFAULT '',
        gate_pass_generated_at TIMESTAMPTZ,
        scheduled_in_time VARCHAR(16) NOT NULL DEFAULT '09:00',
        scheduled_out_time VARCHAR(16) NOT NULL DEFAULT '17:30',
        days_of_week JSONB NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri"]'::jsonb,
        billing_type VARCHAR(16) NOT NULL CHECK (billing_type IN ('hourly', 'monthly')),
        hourly_rate INTEGER NOT NULL DEFAULT 0,
        monthly_fee INTEGER NOT NULL DEFAULT 0,
        billing_month VARCHAR(24) NOT NULL DEFAULT '2026-12',
        due_date VARCHAR(24) NOT NULL DEFAULT '2026-12-10',
        total_billed INTEGER NOT NULL DEFAULT 0,
        paid_amount INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (enrollment_no, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_daycare_children_gate_pass_token ON daycare_children(gate_pass_token, academic_year) WHERE gate_pass_token <> ''`,
      `CREATE INDEX IF NOT EXISTS idx_daycare_children_ay ON daycare_children(academic_year, branch_id)`,
    ],
  },
  {
    table: 'daycare_payments',
    createPartitionedSql: `
      CREATE TABLE daycare_payments (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        receipt_no VARCHAR(40) NOT NULL,
        child_id VARCHAR(64) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        billing_type VARCHAR(16) NOT NULL CHECK (billing_type IN ('hourly', 'monthly')),
        hours_billed NUMERIC(6,2) NOT NULL DEFAULT 0,
        amount INTEGER NOT NULL DEFAULT 0,
        payment_mode VARCHAR(32) NOT NULL,
        period_label VARCHAR(80) NOT NULL,
        date VARCHAR(24) NOT NULL,
        remarks TEXT NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (receipt_no, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_daycare_payments_ay ON daycare_payments(academic_year, child_id)`,
    ],
  },
  {
    table: 'daycare_attendance_logs',
    createPartitionedSql: `
      CREATE TABLE daycare_attendance_logs (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        child_id VARCHAR(64) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        date VARCHAR(24) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'Present' CHECK (status IN ('Present', 'Absent')),
        in_time VARCHAR(16),
        out_time VARCHAR(16),
        duration_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
        hourly_fee INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        marked_by VARCHAR(100) NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (child_id, date, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_daycare_att_date ON daycare_attendance_logs(date)`,
      `CREATE INDEX IF NOT EXISTS idx_daycare_att_child ON daycare_attendance_logs(child_id)`,
      `CREATE INDEX IF NOT EXISTS idx_daycare_att_ay ON daycare_attendance_logs(academic_year, child_id)`,
    ],
  },
  {
    table: 'staff_attendance_logs',
    createPartitionedSql: `
      CREATE TABLE staff_attendance_logs (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        user_id VARCHAR(64) NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
        staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
        user_name VARCHAR(120) NOT NULL,
        user_role VARCHAR(32) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        punch_out_branch_id VARCHAR(64) REFERENCES branches(id) ON DELETE SET NULL,
        date VARCHAR(24) NOT NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'Present' CHECK (status IN ('Present')),
        check_in_time VARCHAR(16) NOT NULL,
        check_out_time VARCHAR(16),
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        punch_out_latitude DOUBLE PRECISION,
        punch_out_longitude DOUBLE PRECISION,
        verification_method VARCHAR(32) NOT NULL DEFAULT 'qr_geo',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (user_id, date, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_staff_attendance_user_date ON staff_attendance_logs(user_id, date DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_staff_attendance_ay ON staff_attendance_logs(academic_year, branch_id)`,
    ],
  },
  {
    table: 'staff_attendance_regularizations',
    createPartitionedSql: `
      CREATE TABLE staff_attendance_regularizations (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        attendance_log_id VARCHAR(64) NOT NULL,
        user_id VARCHAR(64) NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
        staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
        user_name VARCHAR(120) NOT NULL,
        user_role VARCHAR(32) NOT NULL,
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        date VARCHAR(24) NOT NULL,
        original_in_time VARCHAR(16) NOT NULL,
        original_out_time VARCHAR(16),
        requested_in_time VARCHAR(16) NOT NULL,
        requested_out_time VARCHAR(16) NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
        reviewed_by_id VARCHAR(64),
        reviewed_by_name VARCHAR(120),
        reviewed_by_role VARCHAR(32),
        review_note TEXT NOT NULL DEFAULT '',
        reviewed_at TIMESTAMPTZ,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_staff_reg_status ON staff_attendance_regularizations(status, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_staff_reg_log ON staff_attendance_regularizations(attendance_log_id, created_at DESC)`,
    ],
  },
  {
    table: 'staff_leave_requests',
    createPartitionedSql: `
      CREATE TABLE staff_leave_requests (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        user_id VARCHAR(64) REFERENCES demo_users(id) ON DELETE SET NULL,
        staff_id VARCHAR(64) REFERENCES staff_members(id) ON DELETE SET NULL,
        applicant_name VARCHAR(120) NOT NULL,
        applicant_role VARCHAR(32) NOT NULL,
        employee_code VARCHAR(32) NOT NULL DEFAULT '',
        designation VARCHAR(120) NOT NULL DEFAULT '',
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        leave_type VARCHAR(32) NOT NULL DEFAULT 'Casual Leave',
        duration_type VARCHAR(24) NOT NULL DEFAULT 'Full Day',
        start_date VARCHAR(24) NOT NULL,
        end_date VARCHAR(24) NOT NULL,
        days_count NUMERIC(4,1) NOT NULL DEFAULT 1,
        reason TEXT NOT NULL DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
        reviewed_by_name VARCHAR(120),
        reviewed_by_role VARCHAR(32),
        review_note TEXT NOT NULL DEFAULT '',
        reviewed_at TIMESTAMPTZ,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_staff_leave_status ON staff_leave_requests(status, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_staff_leave_branch ON staff_leave_requests(branch_id, created_at DESC)`,
    ],
  },
  {
    table: 'staff_session_status',
    createPartitionedSql: `
      CREATE TABLE staff_session_status (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        staff_id VARCHAR(64) NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
        today_status VARCHAR(24) NOT NULL DEFAULT 'Not Marked',
        leave_status VARCHAR(24) NOT NULL DEFAULT 'None',
        leave_reason TEXT NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year),
        UNIQUE (staff_id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_staff_session_status_ay ON staff_session_status(academic_year, staff_id)`,
    ],
  },
  {
    table: 'timetable_entries',
    createPartitionedSql: `
      CREATE TABLE timetable_entries (
        id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        class_name VARCHAR(32) NOT NULL,
        division_name VARCHAR(32) NOT NULL DEFAULT '',
        day_of_week VARCHAR(8) NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
        start_time VARCHAR(16) NOT NULL,
        end_time VARCHAR(16) NOT NULL,
        entry_type VARCHAR(24) NOT NULL DEFAULT 'Period' CHECK (entry_type IN ('Period', 'Break', 'Activity', 'Assembly')),
        subject_id VARCHAR(64),
        subject_name VARCHAR(100) NOT NULL,
        staff_id VARCHAR(64),
        teacher_name VARCHAR(100) NOT NULL DEFAULT '',
        room_number VARCHAR(32) NOT NULL DEFAULT '',
        notes VARCHAR(240) NOT NULL DEFAULT '',
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, academic_year)
      ) PARTITION BY LIST (academic_year)
    `,
    uniqueIndexesSql: [
      `CREATE INDEX IF NOT EXISTS idx_timetable_ay_class_day ON timetable_entries(academic_year, branch_id, class_name, division_name, day_of_week, start_time)`,
      `CREATE INDEX IF NOT EXISTS idx_timetable_ay_staff ON timetable_entries(academic_year, staff_id, day_of_week, start_time)`,
    ],
  },
];

const PARTITIONED_TABLE_SET = new Set(SESSION_PARTITIONED_SPECS.map((s) => s.table));

function quoteLiteral(val: string): string {
  return `'${String(val).replace(/'/g, "''")}'`;
}

function quoteIdent(name: string): string {
  return `"${String(name).replace(/"/g, '""')}"`;
}

async function getKnownSessionNames(client: Pick<PoolClient, 'query'>): Promise<string[]> {
  const res = await client.query<{name: string}>(
    `SELECT name FROM academic_sessions ORDER BY start_date ASC, created_at ASC`,
  );
  const names = new Set<string>(res.rows.map((r) => r.name.trim()).filter(Boolean));
  if (names.size === 0) {
    names.add(DEFAULT_SESSION_NAME);
  }
  return Array.from(names);
}

export async function getGlobalActiveSessionName(
  runner: Pick<PoolClient, 'query'>,
): Promise<string> {
  const res = await runner.query<{name: string}>(
    `SELECT name FROM academic_sessions ORDER BY is_active DESC, start_date DESC, created_at DESC LIMIT 1`,
  );
  return res.rows[0]?.name?.trim() || DEFAULT_SESSION_NAME;
}

/**
 * Computes which academic session names an actor is allowed to view.
 * - Super Admin / Management without a later joined_session restriction can access all sessions.
 * - Staff (Branch Head, Class Teacher, or staff records with joined_session) only see sessions
 *   from their joined_session onward (or sessions where they have prior activity logs).
 * - Parents only see sessions where their child/daycare enrollment actually exists.
 */
export async function getActorAccessibleSessionNames(
  runner: Pick<PoolClient, 'query'>,
  actor?: Pick<ActorContext, 'userId' | 'name' | 'role' | 'assignedBranchId' | 'parentStudentId' | 'teacherScope'>,
): Promise<string[]> {
  const sessionsRes = await runner.query<{name: string; start_date: string; is_active: boolean}>(
    `SELECT name, start_date, is_active FROM academic_sessions ORDER BY start_date DESC, created_at DESC`,
  );
  const allSessions = sessionsRes.rows;
  if (allSessions.length === 0) return [DEFAULT_SESSION_NAME];

  if (!actor) {
    return allSessions.map((s) => s.name);
  }

  if (actor.role === 'parent') {
    const allowedSet = new Set<string>();
    const targetId = String(actor.parentStudentId || '').trim();
    if (targetId) {
      const stuSeedRes = await runner.query<{
        id: string;
        admission_no: string;
        promoted_from_student_id: string;
      }>(
        `SELECT id, admission_no, COALESCE(promoted_from_student_id, '') AS promoted_from_student_id
         FROM students
         WHERE id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [targetId],
      );
      const stuSeed = stuSeedRes.rows[0];
      if (stuSeed) {
        const stuYearsRes = await runner.query<{academic_year: string}>(
          `SELECT DISTINCT academic_year
           FROM students
           WHERE id = $1
              OR promoted_from_student_id = $1
              OR (NULLIF($2, '') IS NOT NULL AND id = $2)
              OR (NULLIF($3, '') IS NOT NULL AND LOWER(admission_no) = LOWER($3))`,
          [stuSeed.id, stuSeed.promoted_from_student_id, stuSeed.admission_no],
        );
        for (const r of stuYearsRes.rows) {
          if (r.academic_year?.trim()) allowedSet.add(r.academic_year.trim());
        }

        const dcYearsRes = await runner.query<{academic_year: string}>(
          `SELECT DISTINCT d.academic_year
           FROM daycare_children d
           WHERE d.student_id = $1
              OR (NULLIF($2, '') IS NOT NULL AND d.student_id = $2)
              OR d.student_id IN (
                SELECT s.id FROM students s
                WHERE NULLIF($3, '') IS NOT NULL AND LOWER(s.admission_no) = LOWER($3)
              )`,
          [stuSeed.id, stuSeed.promoted_from_student_id, stuSeed.admission_no],
        );
        for (const r of dcYearsRes.rows) {
          if (r.academic_year?.trim()) allowedSet.add(r.academic_year.trim());
        }
      } else {
        const dcSeedRes = await runner.query<{
          id: string;
          enrollment_no: string;
          student_id: string | null;
        }>(
          `SELECT id, enrollment_no, student_id
           FROM daycare_children
           WHERE id = $1
           ORDER BY created_at DESC
           LIMIT 1`,
          [targetId],
        );
        const dcSeed = dcSeedRes.rows[0];
        if (dcSeed) {
          const dcYearsRes = await runner.query<{academic_year: string}>(
            `SELECT DISTINCT academic_year
             FROM daycare_children
             WHERE id = $1 OR (NULLIF($2, '') IS NOT NULL AND LOWER(enrollment_no) = LOWER($2))`,
            [dcSeed.id, dcSeed.enrollment_no],
          );
          for (const r of dcYearsRes.rows) {
            if (r.academic_year?.trim()) allowedSet.add(r.academic_year.trim());
          }
          if (dcSeed.student_id) {
            const stuYearsRes = await runner.query<{academic_year: string}>(
              `SELECT DISTINCT academic_year FROM students WHERE id = $1`,
              [dcSeed.student_id],
            );
            for (const r of stuYearsRes.rows) {
              if (r.academic_year?.trim()) allowedSet.add(r.academic_year.trim());
            }
          }
        }
      }
    }

    if (allowedSet.size === 0) {
      const activeRow = allSessions.find((s) => s.is_active) || allSessions[0];
      return activeRow ? [activeRow.name] : [DEFAULT_SESSION_NAME];
    }
    return allSessions.filter((s) => allowedSet.has(s.name)).map((s) => s.name);
  }

  if (actor.role === 'super_admin') {
    return allSessions.map((s) => s.name);
  }

  // Staff access resolution: check joined_session in staff_members + historical staff activity
  const userRes = await runner.query<{email: string; display_name: string}>(
    `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
    [actor.userId],
  );
  const lookupEmail = userRes.rows[0]?.email?.trim() || '';
  const lookupName = userRes.rows[0]?.display_name?.trim() || actor.name || '';

  const staffRes = await runner.query<{
    id: string;
    joined_session: string;
  }>(
    `SELECT id, COALESCE(NULLIF(TRIM(joined_session), ''), $3) AS joined_session
     FROM staff_members
     WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
        OR (NULLIF($2, '') IS NOT NULL AND LOWER(name) = LOWER($2))
     ORDER BY created_at ASC
     LIMIT 1`,
    [lookupEmail, lookupName, DEFAULT_SESSION_NAME],
  );

  const staffRow = staffRes.rows[0];
  if (!staffRow) {
    // Non-branch/admin staff without a later staff_members restriction (e.g., executive demo user)
    return allSessions.map((s) => s.name);
  }

  const joinedSessionRow = allSessions.find(
    (s) => s.name.toLowerCase() === staffRow.joined_session.trim().toLowerCase(),
  );
  const minStartDate = joinedSessionRow?.start_date || '';

  const [attYearsRes, leaveYearsRes] = await Promise.all([
    runner.query<{academic_year: string}>(
      `SELECT DISTINCT academic_year FROM staff_attendance_logs WHERE staff_id = $1 OR user_id = $2`,
      [staffRow.id, actor.userId],
    ),
    runner.query<{academic_year: string}>(
      `SELECT DISTINCT academic_year FROM staff_leave_requests WHERE staff_id = $1 OR user_id = $2`,
      [staffRow.id, actor.userId],
    ),
  ]);
  const activityYears = new Set<string>(
    [...attYearsRes.rows, ...leaveYearsRes.rows]
      .map((r) => r.academic_year?.trim())
      .filter(Boolean),
  );

  const accessible = allSessions
    .filter((s) => {
      if (activityYears.has(s.name)) return true;
      if (joinedSessionRow && s.start_date && joinedSessionRow.start_date) {
        return s.start_date >= minStartDate;
      }
      return s.name.toLowerCase() === staffRow.joined_session.trim().toLowerCase();
    })
    .map((s) => s.name);

  if (accessible.length === 0) {
    const activeRow = allSessions.find((s) => s.is_active) || allSessions[0];
    return activeRow ? [activeRow.name] : [DEFAULT_SESSION_NAME];
  }
  return accessible;
}

export async function getActiveAcademicSessionName(
  runner: Pick<PoolClient, 'query'>,
  actor?: ActorContext,
): Promise<string> {
  const globalActive = await getGlobalActiveSessionName(runner);
  if (!actor) {
    return globalActive;
  }

  const allowed = await getActorAccessibleSessionNames(runner, actor);
  const requested = actor.requestedAcademicYear?.trim();
  if (requested) {
    const match = allowed.find((s) => s.toLowerCase() === requested.toLowerCase());
    if (!match) {
      throw new HttpError(
        403,
        `Access denied: you were not active or enrolled in academic session "${requested}".`,
      );
    }
    return match;
  }

  if (allowed.includes(globalActive)) {
    return globalActive;
  }
  return allowed[0] || globalActive;
}

export async function assertWritableSessionForActor(
  runner: Pick<PoolClient, 'query'>,
  actor: ActorContext,
): Promise<string> {
  const globalActive = await getGlobalActiveSessionName(runner);
  const targetSession = await getActiveAcademicSessionName(runner, actor);
  if (
    targetSession.toLowerCase() !== globalActive.toLowerCase() &&
    (actor.role === 'parent' || actor.role === 'teacher' || actor.role === 'branch_head')
  ) {
    throw new HttpError(
      403,
      `Academic session "${targetSession}" is in read-only history view. Switch back to "${globalActive}" to make changes.`,
    );
  }
  return targetSession;
}

/**
 * Resolves all student row IDs belonging to a parent's child within a specific session partition,
 * handling cross-session promotions where row IDs differ across partitions while admission_no matches.
 */
export async function resolveParentStudentIdsForSession(
  runner: Pick<PoolClient, 'query'>,
  parentStudentId: string,
  sessionName: string,
): Promise<string[]> {
  const targetId = String(parentStudentId || '').trim();
  if (!targetId) return [];

  const seedRes = await runner.query<{
    id: string;
    admission_no: string;
    promoted_from_student_id: string;
  }>(
    `SELECT id, admission_no, COALESCE(promoted_from_student_id, '') AS promoted_from_student_id
     FROM students WHERE id = $1 LIMIT 1`,
    [targetId],
  );
  const seed = seedRes.rows[0];
  if (!seed) return [];

  const matchesRes = await runner.query<{id: string}>(
    `SELECT id FROM students
     WHERE academic_year = $1
       AND (
         id = $2
         OR promoted_from_student_id = $2
         OR (NULLIF($3, '') IS NOT NULL AND id = $3)
         OR (NULLIF($4, '') IS NOT NULL AND LOWER(admission_no) = LOWER($4))
       )`,
    [sessionName, seed.id, seed.promoted_from_student_id, seed.admission_no],
  );
  return matchesRes.rows.map((r) => r.id);
}

/**
 * Ensures dedicated list partitions exist across all 15 session-partitioned tables for the given session.
 */
export async function ensurePartitionsForSession(
  client: Pick<PoolClient, 'query'>,
  sessionName: string,
): Promise<string[]> {
  const cleanSession = String(sessionName || '').trim() || DEFAULT_SESSION_NAME;
  const createdPartitions: string[] = [];

  for (const spec of SESSION_PARTITIONED_SPECS) {
    const relRes = await client.query<{relkind: string}>(
      `SELECT c.relkind
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = current_schema() AND c.relname = $1
       LIMIT 1`,
      [spec.table],
    );
    if (relRes.rows[0]?.relkind !== 'p') {
      continue;
    }

    const defaultPart = `${spec.table}__p_default`;
    await client.query(
      `CREATE TABLE IF NOT EXISTS ${quoteIdent(defaultPart)} PARTITION OF ${quoteIdent(spec.table)} DEFAULT`,
    );

    const existingForVal = await client.query<{relname: string}>(
      `SELECT child.relname
       FROM pg_inherits inh
       JOIN pg_class parent ON parent.oid = inh.inhparent
       JOIN pg_class child ON child.oid = inh.inhrelid
       JOIN pg_namespace n ON n.oid = parent.relnamespace
       WHERE n.nspname = current_schema()
         AND parent.relname = $1
         AND pg_get_expr(child.relpartbound, child.oid) = $2
       LIMIT 1`,
      [spec.table, `FOR VALUES IN (${quoteLiteral(cleanSession)})`],
    );

    if (existingForVal.rows[0]) {
      createdPartitions.push(existingForVal.rows[0].relname);
      continue;
    }

    const partName = buildPartitionName(spec.table, cleanSession);
    await client.query(
      `CREATE TABLE IF NOT EXISTS ${quoteIdent(partName)} PARTITION OF ${quoteIdent(spec.table)} FOR VALUES IN (${quoteLiteral(cleanSession)})`,
    );
    createdPartitions.push(partName);
  }

  return createdPartitions;
}

/**
 * Drops a session's dedicated DB partitions when an academic session is deleted.
 */
export async function dropPartitionsForSession(
  client: Pick<PoolClient, 'query'>,
  sessionName: string,
): Promise<void> {
  const cleanSession = String(sessionName || '').trim();
  if (!cleanSession) return;
  for (const spec of SESSION_PARTITIONED_SPECS) {
    const existing = await client.query<{relname: string}>(
      `SELECT child.relname
       FROM pg_inherits inh
       JOIN pg_class parent ON parent.oid = inh.inhparent
       JOIN pg_class child ON child.oid = inh.inhrelid
       JOIN pg_namespace n ON n.oid = parent.relnamespace
       WHERE n.nspname = current_schema()
         AND parent.relname = $1
         AND pg_get_expr(child.relpartbound, child.oid) = $2`,
      [spec.table, `FOR VALUES IN (${quoteLiteral(cleanSession)})`],
    );
    for (const row of existing.rows) {
      await client.query(`DROP TABLE IF EXISTS ${quoteIdent(row.relname)} CASCADE`);
    }
  }
}

/**
 * Migrates data when a session's name is renamed by creating new bound partitions and dropping old ones.
 */
export async function renamePartitionsForSession(
  client: Pick<PoolClient, 'query'>,
  oldName: string,
  newName: string,
): Promise<void> {
  if (!oldName || !newName || oldName === newName) return;
  await ensurePartitionsForSession(client, newName);
  for (const spec of SESSION_PARTITIONED_SPECS) {
    const relRes = await client.query<{relkind: string}>(
      `SELECT c.relkind
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = current_schema() AND c.relname = $1`,
      [spec.table],
    );
    if (relRes.rows[0]?.relkind !== 'p') continue;
    await client.query(
      `UPDATE ${quoteIdent(spec.table)} SET academic_year = $1 WHERE academic_year = $2`,
      [newName, oldName],
    );
  }
  await dropPartitionsForSession(client, oldName);
}

/**
 * Drops all foreign key constraints that point into any of the tables being converted to LIST partitions.
 */
async function dropCrossPartitionForeignKeys(client: PoolClient): Promise<void> {
  const fkRes = await client.query<{
    constraint_name: string;
    table_name: string;
    ref_table_name: string;
  }>(
    `SELECT con.conname AS constraint_name,
            cls.relname AS table_name,
            ref.relname AS ref_table_name
     FROM pg_constraint con
     JOIN pg_class cls ON cls.oid = con.conrelid
     JOIN pg_class ref ON ref.oid = con.confrelid
     JOIN pg_namespace n ON n.oid = cls.relnamespace
     WHERE n.nspname = current_schema()
       AND con.contype = 'f'`,
  );

  for (const fk of fkRes.rows) {
    if (PARTITIONED_TABLE_SET.has(fk.ref_table_name)) {
      await client.query(
        `ALTER TABLE ${quoteIdent(fk.table_name)} DROP CONSTRAINT IF EXISTS ${quoteIdent(fk.constraint_name)}`,
      );
    }
  }
}

async function resolveFallbackAcademicYearExpr(
  client: PoolClient,
  table: string,
  defaultSessionName: string,
): Promise<void> {
  const colsRes = await client.query<{column_name: string}>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1`,
    [table],
  );
  const cols = new Set(colsRes.rows.map((r) => r.column_name));

  if (!cols.has('academic_year')) {
    await client.query(
      `ALTER TABLE ${quoteIdent(table)} ADD COLUMN academic_year VARCHAR(32) NOT NULL DEFAULT ${quoteLiteral(defaultSessionName)}`,
    );
  }

  if (table === 'students') {
    await client.query(
      `ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_from_student_id VARCHAR(64) NOT NULL DEFAULT ''`,
    );
    await client.query(
      `ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_to_session VARCHAR(32) NOT NULL DEFAULT ''`,
    );
  }

  if (cols.has('branch_id')) {
    await client.query(
      `UPDATE ${quoteIdent(table)} t
       SET academic_year = COALESCE(NULLIF(TRIM(b.academic_year), ''), $1)
       FROM branches b
       WHERE b.id = t.branch_id
         AND COALESCE(TRIM(t.academic_year), '') = ''`,
      [defaultSessionName],
    );
  }

  await client.query(
    `UPDATE ${quoteIdent(table)}
     SET academic_year = $1
     WHERE COALESCE(TRIM(academic_year), '') = ''`,
    [defaultSessionName],
  );
}

/**
 * Ensures every session-scoped academic/daycare/activity table uses native PostgreSQL
 * `PARTITION BY LIST (academic_year)`, converting legacy unpartitioned tables losslessly.
 */
export async function ensureAllSessionPartitions(client: PoolClient): Promise<void> {
  const activeSession = await getActiveAcademicSessionName(client);
  const knownSessions = await getKnownSessionNames(client);
  if (!knownSessions.includes(activeSession)) {
    knownSessions.push(activeSession);
  }

  const relStatusRes = await client.query<{relname: string; relkind: string}>(
    `SELECT c.relname, c.relkind
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = current_schema()
       AND c.relname = ANY($1::text[])`,
    [SESSION_PARTITIONED_SPECS.map((s) => s.table)],
  );
  const relMap = new Map(relStatusRes.rows.map((r) => [r.relname, r.relkind]));

  const needsConversion = SESSION_PARTITIONED_SPECS.some((spec) => {
    const rk = relMap.get(spec.table);
    return !rk || rk === 'r';
  });

  if (needsConversion) {
    await dropCrossPartitionForeignKeys(client);
  }

  for (const spec of SESSION_PARTITIONED_SPECS) {
    const relkind = relMap.get(spec.table);

    if (relkind === 'p') {
      if (spec.table === 'students') {
        await client.query(
          `ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_from_student_id VARCHAR(64) NOT NULL DEFAULT ''`,
        );
        await client.query(
          `ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_to_session VARCHAR(32) NOT NULL DEFAULT ''`,
        );
      }
      continue;
    }

    if (relkind === 'r') {
      await resolveFallbackAcademicYearExpr(client, spec.table, activeSession);

      // Find all distinct academic_year values already present so partitions exist for all of them
      const distinctRes = await client.query<{ay: string}>(
        `SELECT DISTINCT academic_year AS ay FROM ${quoteIdent(spec.table)}`,
      );
      const allYears = new Set<string>(knownSessions);
      for (const row of distinctRes.rows) {
        if (row.ay?.trim()) allYears.add(row.ay.trim());
      }

      const legacyTable = `${spec.table}__legacy`;
      await client.query(`DROP TABLE IF EXISTS ${quoteIdent(legacyTable)} CASCADE`);
      await client.query(`ALTER TABLE ${quoteIdent(spec.table)} RENAME TO ${quoteIdent(legacyTable)}`);

      await client.query(spec.createPartitionedSql);
      for (const idxSql of spec.uniqueIndexesSql) {
        await client.query(idxSql);
      }

      const defaultPart = `${spec.table}__p_default`;
      await client.query(
        `CREATE TABLE IF NOT EXISTS ${quoteIdent(defaultPart)} PARTITION OF ${quoteIdent(spec.table)} DEFAULT`,
      );
      for (const yr of allYears) {
        const partName = buildPartitionName(spec.table, yr);
        await client.query(
          `CREATE TABLE IF NOT EXISTS ${quoteIdent(partName)} PARTITION OF ${quoteIdent(spec.table)} FOR VALUES IN (${quoteLiteral(yr)})`,
        );
      }

      const [legacyColsRes, targetColsRes] = await Promise.all([
        client.query<{column_name: string}>(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`,
          [legacyTable],
        ),
        client.query<{column_name: string}>(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`,
          [spec.table],
        ),
      ]);
      const legacySet = new Set(legacyColsRes.rows.map((r) => r.column_name));
      const sharedCols = targetColsRes.rows
        .map((r) => r.column_name)
        .filter((c) => legacySet.has(c));

      const colList = sharedCols.map(quoteIdent).join(', ');
      await client.query(
        `INSERT INTO ${quoteIdent(spec.table)} (${colList})
         SELECT ${colList} FROM ${quoteIdent(legacyTable)}`,
      );
      await client.query(`DROP TABLE ${quoteIdent(legacyTable)} CASCADE`);
      continue;
    }

    // Table does not exist yet: create partitioned from scratch
    await client.query(spec.createPartitionedSql);
    for (const idxSql of spec.uniqueIndexesSql) {
      await client.query(idxSql);
    }
  }

  for (const yr of knownSessions) {
    await ensurePartitionsForSession(client, yr);
  }

  await client.query(
    `ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS joined_session VARCHAR(32) NOT NULL DEFAULT '2026-27'`,
  );

  // One-time migration: copy existing staff today_status/leave_status/leave_reason into initial session partition
  if (!relMap.get('staff_session_status')) {
    const initialSessionRes = await client.query<{name: string}>(
      `SELECT name FROM academic_sessions ORDER BY start_date ASC, created_at ASC LIMIT 1`,
    );
    const initialSession = initialSessionRes.rows[0]?.name?.trim() || DEFAULT_SESSION_NAME;
    await ensurePartitionsForSession(client, initialSession);
    await client.query(
      `INSERT INTO staff_session_status (id, owner_id, staff_id, today_status, leave_status, leave_reason, academic_year)
       SELECT id, owner_id, id, COALESCE(NULLIF(TRIM(today_status), ''), 'Present'), COALESCE(NULLIF(TRIM(leave_status), ''), 'None'), COALESCE(leave_reason, ''), $1
       FROM staff_members
       ON CONFLICT (id, academic_year) DO NOTHING`,
      [initialSession],
    );
  }
}
