-- Sanskar ERP PostgreSQL Schema

CREATE TABLE IF NOT EXISTS academic_sessions (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(32) NOT NULL UNIQUE,
  start_date VARCHAR(24) NOT NULL,
  end_date VARCHAR(24) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(120) NOT NULL,
  code VARCHAR(24) NOT NULL UNIQUE,
  address VARCHAR(280) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  receipt_prefix VARCHAR(24) NOT NULL,
  academic_year VARCHAR(24) NOT NULL DEFAULT '2026-27',
  status VARCHAR(24) NOT NULL CHECK (status IN ('Active', 'Inactive')),
  daycare_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE branches ADD COLUMN IF NOT EXISTS daycare_available BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS class_divisions (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  shift VARCHAR(80) NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 18,
  teacher_name VARCHAR(100) NOT NULL,
  room_number VARCHAR(32) NOT NULL DEFAULT 'R-01',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enquiries (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  child_name VARCHAR(100) NOT NULL,
  dob VARCHAR(24) NOT NULL,
  target_class VARCHAR(32) NOT NULL,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  parent_name VARCHAR(100) NOT NULL,
  parent_phone VARCHAR(32) NOT NULL,
  source VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  follow_up_date VARCHAR(24) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  follow_ups JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS follow_ups JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS students (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  admission_no VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  dob VARCHAR(24) NOT NULL,
  gender VARCHAR(16) NOT NULL,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  parent_name VARCHAR(100) NOT NULL,
  parent_phone VARCHAR(32) NOT NULL,
  parent_email VARCHAR(160) NOT NULL,
  address VARCHAR(280) NOT NULL,
  blood_group VARCHAR(16) NOT NULL,
  medical_notes TEXT NOT NULL DEFAULT 'No known allergies.',
  authorized_pickups JSONB NOT NULL DEFAULT '[]'::jsonb,
  annual_fee INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  due_date VARCHAR(24) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  student_id VARCHAR(64) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  date VARCHAR(24) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Present', 'Absent', 'Half-Day')),
  check_in_time VARCHAR(16),
  check_out_time VARCHAR(16),
  marked_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, date)
);

CREATE TABLE IF NOT EXISTS fee_heads (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(80) NOT NULL UNIQUE,
  frequency VARCHAR(24) NOT NULL DEFAULT 'Annual' CHECK (frequency IN ('One-Time', 'Annual', 'Term', 'Monthly')),
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  description VARCHAR(240) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fee_structures (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  admission_fee INTEGER NOT NULL DEFAULT 0,
  tuition_fee INTEGER NOT NULL DEFAULT 0,
  term_fee INTEGER NOT NULL DEFAULT 0,
  daycare_fee INTEGER NOT NULL DEFAULT 0,
  kit_activity_fee INTEGER NOT NULL DEFAULT 0,
  transport_fee INTEGER NOT NULL DEFAULT 0,
  head_amounts JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (branch_id, class_name)
);

ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS head_amounts JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS fee_transactions (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  student_id VARCHAR(64) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  payment_mode VARCHAR(32) NOT NULL,
  fee_head VARCHAR(80) NOT NULL,
  date VARCHAR(24) NOT NULL,
  status VARCHAR(32) NOT NULL CHECK (status IN ('Completed', 'Pending Cancellation', 'Cancelled')),
  remarks TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diary_entries (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  student_id VARCHAR(64) REFERENCES students(id) ON DELETE SET NULL,
  date VARCHAR(24) NOT NULL,
  meals TEXT NOT NULL,
  nap_time VARCHAR(80) NOT NULL,
  mood VARCHAR(32) NOT NULL,
  activity_note TEXT NOT NULL,
  photo_url TEXT,
  teacher_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS syllabus_items (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  class_name VARCHAR(32) NOT NULL,
  month VARCHAR(40) NOT NULL,
  domain VARCHAR(64) NOT NULL,
  topic VARCHAR(200) NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS circulars (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  target_branch_id VARCHAR(64) NOT NULL,
  target_class VARCHAR(32) NOT NULL,
  target_division VARCHAR(32) NOT NULL,
  published_by VARCHAR(100) NOT NULL,
  published_date VARCHAR(24) NOT NULL,
  priority VARCHAR(24) NOT NULL CHECK (priority IN ('Standard', 'Important')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_members (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  employee_code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(160) NOT NULL DEFAULT '',
  designation VARCHAR(120) NOT NULL,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  phone VARCHAR(32) NOT NULL,
  roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_class VARCHAR(32),
  assigned_division VARCHAR(32),
  login_username VARCHAR(160) NOT NULL DEFAULT '',
  temp_password VARCHAR(80) NOT NULL DEFAULT '',
  credentials_sent_at TIMESTAMPTZ,
  today_status VARCHAR(24) NOT NULL,
  basic_salary INTEGER NOT NULL DEFAULT 0,
  allowances INTEGER NOT NULL DEFAULT 0,
  deductions INTEGER NOT NULL DEFAULT 0,
  leave_status VARCHAR(24) NOT NULL DEFAULT 'None',
  leave_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe incremental migrations for existing PostgreSQL volumes
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS roles JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_class VARCHAR(32);
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_division VARCHAR(32);
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS login_username VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS temp_password VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS credentials_sent_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  category VARCHAR(48) NOT NULL,
  description TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0,
  date VARCHAR(24) NOT NULL,
  payment_mode VARCHAR(32) NOT NULL,
  approval_status VARCHAR(48) NOT NULL,
  logged_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  item_name VARCHAR(120) NOT NULL,
  category VARCHAR(48) NOT NULL,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 10,
  unit_price INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  action VARCHAR(100) NOT NULL,
  module VARCHAR(64) NOT NULL,
  actor_name VARCHAR(100) NOT NULL,
  actor_role VARCHAR(48) NOT NULL,
  branch_id VARCHAR(64),
  branch_name VARCHAR(100) NOT NULL,
  details TEXT NOT NULL,
  timestamp VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS demo_users (
  id VARCHAR(64) PRIMARY KEY,
  display_name VARCHAR(100) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('super_admin', 'branch_head', 'admin', 'teacher', 'parent')),
  branch_id VARCHAR(64),
  class_name VARCHAR(32),
  division_name VARCHAR(32),
  student_id VARCHAR(64),
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL DEFAULT ''
);

ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS phone VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT '';

-- Separate Daycare Entity (independent from academic preschool classes)
CREATE TABLE IF NOT EXISTS daycare_children (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  enrollment_no VARCHAR(40) NOT NULL UNIQUE,
  child_name VARCHAR(100) NOT NULL,
  dob VARCHAR(24) NOT NULL,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  parent_name VARCHAR(100) NOT NULL,
  parent_phone VARCHAR(32) NOT NULL,
  emergency_contact VARCHAR(100) NOT NULL DEFAULT '',
  medical_notes TEXT NOT NULL DEFAULT 'No known allergies.',
  scheduled_in_time VARCHAR(16) NOT NULL DEFAULT '09:00',
  scheduled_out_time VARCHAR(16) NOT NULL DEFAULT '17:30',
  billing_type VARCHAR(16) NOT NULL CHECK (billing_type IN ('hourly', 'monthly')),
  hourly_rate INTEGER NOT NULL DEFAULT 0,
  monthly_fee INTEGER NOT NULL DEFAULT 0,
  billing_month VARCHAR(24) NOT NULL DEFAULT '2026-12',
  due_date VARCHAR(24) NOT NULL DEFAULT '2026-12-10',
  total_billed INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS billing_month VARCHAR(24) NOT NULL DEFAULT '2026-12';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS due_date VARCHAR(24) NOT NULL DEFAULT '2026-12-10';

CREATE TABLE IF NOT EXISTS daycare_payments (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  child_id VARCHAR(64) NOT NULL REFERENCES daycare_children(id) ON DELETE CASCADE,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  billing_type VARCHAR(16) NOT NULL CHECK (billing_type IN ('hourly', 'monthly')),
  hours_billed NUMERIC(6,2) NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0,
  payment_mode VARCHAR(32) NOT NULL,
  period_label VARCHAR(80) NOT NULL,
  date VARCHAR(24) NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Clean up any legacy 'Daycare' academic class records on existing DBs
DELETE FROM class_divisions WHERE class_name = 'Daycare';
DELETE FROM fee_structures WHERE class_name = 'Daycare';
DELETE FROM syllabus_items WHERE class_name = 'Daycare';
UPDATE students SET class_name = 'Playgroup' WHERE class_name = 'Daycare';
UPDATE enquiries SET target_class = 'Playgroup' WHERE target_class = 'Daycare';
UPDATE attendance_records SET class_name = 'Playgroup' WHERE class_name = 'Daycare';
UPDATE staff_members SET assigned_class = 'Playgroup' WHERE assigned_class = 'Daycare';

CREATE INDEX IF NOT EXISTS idx_students_branch ON students(branch_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(date);
CREATE INDEX IF NOT EXISTS idx_transactions_branch ON fee_transactions(branch_id);
CREATE INDEX IF NOT EXISTS idx_expenses_branch ON expenses(branch_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
