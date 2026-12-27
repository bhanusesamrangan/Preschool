-- Sanskar ERP PostgreSQL Schema

CREATE TABLE IF NOT EXISTS academic_sessions (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(32) NOT NULL UNIQUE,
  start_date VARCHAR(24) NOT NULL,
  end_date VARCHAR(24) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  carried_from_session VARCHAR(32) NOT NULL DEFAULT '',
  prerequisites_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE academic_sessions ADD COLUMN IF NOT EXISTS carried_from_session VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE academic_sessions ADD COLUMN IF NOT EXISTS prerequisites_summary JSONB NOT NULL DEFAULT '{}'::jsonb;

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
  attendance_qr_token VARCHAR(120) NOT NULL DEFAULT '',
  attendance_qr_generated_at TIMESTAMPTZ,
  attendance_lat DOUBLE PRECISION,
  attendance_lng DOUBLE PRECISION,
  attendance_radius_meters INTEGER NOT NULL DEFAULT 50,
  attendance_geo_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE branches ADD COLUMN IF NOT EXISTS daycare_available BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_qr_token VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_qr_generated_at TIMESTAMPTZ;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_lat DOUBLE PRECISION;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_lng DOUBLE PRECISION;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_radius_meters INTEGER NOT NULL DEFAULT 50;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_geo_updated_at TIMESTAMPTZ;
ALTER TABLE branches ALTER COLUMN attendance_radius_meters SET DEFAULT 50;
UPDATE branches SET attendance_radius_meters = 50 WHERE attendance_radius_meters IS DISTINCT FROM 50;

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

CREATE TABLE IF NOT EXISTS class_subjects (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) REFERENCES branches(id) ON DELETE SET NULL,
  class_name VARCHAR(32) NOT NULL DEFAULT 'All Classes',
  name VARCHAR(80) NOT NULL,
  code VARCHAR(24) NOT NULL DEFAULT '',
  assigned_branches JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE class_subjects ALTER COLUMN branch_id DROP NOT NULL;
ALTER TABLE class_subjects ADD COLUMN IF NOT EXISTS assigned_branches JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE class_subjects ADD COLUMN IF NOT EXISTS assigned_classes JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS uq_class_subjects_owner_name
  ON class_subjects (owner_id, LOWER(TRIM(name)));

CREATE TABLE IF NOT EXISTS enquiries (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS follow_ups JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS parent_occupation VARCHAR(120) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS students (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  admission_no VARCHAR(40) NOT NULL,
  name VARCHAR(100) NOT NULL,
  dob VARCHAR(24) NOT NULL,
  gender VARCHAR(16) NOT NULL,
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  parent_name VARCHAR(100) NOT NULL,
  parent_phone VARCHAR(32) NOT NULL,
  parent_email VARCHAR(160) NOT NULL,
  parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
  parent_photo_url TEXT,
  secondary_parent_occupation VARCHAR(120) NOT NULL DEFAULT '',
  secondary_parent_photo_url TEXT,
  address VARCHAR(280) NOT NULL,
  blood_group VARCHAR(16) NOT NULL,
  medical_notes TEXT NOT NULL DEFAULT 'No known allergies.',
  annual_fee INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  due_date VARCHAR(24) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Withdrawn')),
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fee_heads (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(80) NOT NULL UNIQUE,
  frequency VARCHAR(24) NOT NULL DEFAULT 'Annual' CHECK (frequency IN ('One-Time', 'Annual', 'Term', 'Monthly')),
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_store_coupon BOOLEAN NOT NULL DEFAULT FALSE,
  qty_per_student INTEGER NOT NULL DEFAULT 1 CHECK (qty_per_student >= 1),
  sort_order INTEGER NOT NULL DEFAULT 100,
  description VARCHAR(240) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE fee_heads ADD COLUMN IF NOT EXISTS is_store_coupon BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE fee_heads ADD COLUMN IF NOT EXISTS qty_per_student INTEGER NOT NULL DEFAULT 1;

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

ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';

ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_structure_id VARCHAR(64) REFERENCES fee_structures(id) ON DELETE SET NULL;
ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_override BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_head_amounts JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_head_discounts JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_photo_url TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_photo_url TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS promotion_history JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS fee_transactions (
  id VARCHAR(64) PRIMARY KEY,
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
  head_allocations JSONB NOT NULL DEFAULT '{}'::jsonb,
  tx_type VARCHAR(32) NOT NULL DEFAULT 'payment',
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS head_allocations JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS tx_type VARCHAR(32) NOT NULL DEFAULT 'payment';

ALTER TABLE fee_transactions ALTER COLUMN fee_head TYPE TEXT;
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS screenshot_url TEXT;
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS forwarded_to_parent BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS diary_entries (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  class_name VARCHAR(32) NOT NULL,
  division_name VARCHAR(32) NOT NULL,
  student_id VARCHAR(64) REFERENCES students(id) ON DELETE SET NULL,
  subject VARCHAR(100) NOT NULL DEFAULT '',
  date VARCHAR(24) NOT NULL,
  meals TEXT NOT NULL DEFAULT '',
  nap_time VARCHAR(80) NOT NULL DEFAULT '',
  mood VARCHAR(32) NOT NULL DEFAULT 'Cheerful',
  activity_note TEXT NOT NULL,
  photo_url TEXT,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  external_link TEXT NOT NULL DEFAULT '',
  teacher_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS subject VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS external_link TEXT NOT NULL DEFAULT '';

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
  published_by_role VARCHAR(32) NOT NULL DEFAULT '',
  audience VARCHAR(32) NOT NULL DEFAULT 'all',
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  published_date VARCHAR(24) NOT NULL,
  priority VARCHAR(24) NOT NULL CHECK (priority IN ('Standard', 'Important')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE circulars ADD COLUMN IF NOT EXISTS published_by_role VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS audience VARCHAR(32) NOT NULL DEFAULT 'all';
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS school_activities (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64) NOT NULL,
  class_name VARCHAR(32) NOT NULL DEFAULT 'ALL',
  division_name VARCHAR(32) NOT NULL DEFAULT 'ALL',
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  activity_date VARCHAR(24) NOT NULL,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by VARCHAR(100) NOT NULL,
  created_by_role VARCHAR(32) NOT NULL DEFAULT '',
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_school_activities_session_date
  ON school_activities(academic_year, activity_date DESC);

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
  assigned_subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
  login_username VARCHAR(160) NOT NULL DEFAULT '',
  temp_password VARCHAR(80) NOT NULL DEFAULT '',
  credentials_sent_at TIMESTAMPTZ,
  photo_url TEXT,
  today_status VARCHAR(24) NOT NULL,
  leave_status VARCHAR(24) NOT NULL DEFAULT 'None',
  leave_reason TEXT NOT NULL DEFAULT '',
  joined_session VARCHAR(32) NOT NULL DEFAULT '2026-27',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe incremental migrations for existing PostgreSQL volumes
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS joined_session VARCHAR(32) NOT NULL DEFAULT '2026-27';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS roles JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_class VARCHAR(32);
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_division VARCHAR(32);
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS assigned_subjects JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS login_username VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS temp_password VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS credentials_sent_at TIMESTAMPTZ;
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS photo_url TEXT;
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

CREATE INDEX IF NOT EXISTS idx_salary_sheets_created ON salary_sheets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_salary_sheet_items_sheet ON salary_sheet_items(sheet_id);

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE expenses ALTER COLUMN branch_id DROP NOT NULL;
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_branch_id_fkey;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_url TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_file_name VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_mime_type VARCHAR(120) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS inventory_items (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  branch_id VARCHAR(64),
  is_common BOOLEAN NOT NULL DEFAULT FALSE,
  item_name VARCHAR(120) NOT NULL,
  category VARCHAR(48) NOT NULL,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 10,
  unit_price INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE inventory_items ALTER COLUMN branch_id DROP NOT NULL;
ALTER TABLE inventory_items DROP CONSTRAINT IF EXISTS inventory_items_branch_id_fkey;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS fee_head_id VARCHAR(64);
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS can_scan_store_qr BOOLEAN NOT NULL DEFAULT FALSE;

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

CREATE TABLE IF NOT EXISTS store_coupons (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  coupon_code VARCHAR(40) NOT NULL UNIQUE,
  qr_token VARCHAR(120) NOT NULL UNIQUE,
  student_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(120) NOT NULL,
  student_admission_no VARCHAR(48) NOT NULL DEFAULT '',
  class_name VARCHAR(40) NOT NULL DEFAULT '',
  division_name VARCHAR(40) NOT NULL DEFAULT '',
  branch_id VARCHAR(64) NOT NULL,
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  fee_head_id VARCHAR(64) NOT NULL,
  fee_head_name VARCHAR(100) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  paid_amount INTEGER NOT NULL DEFAULT 0,
  source VARCHAR(32) NOT NULL DEFAULT 'fee_head',
  transaction_id VARCHAR(64),
  receipt_no VARCHAR(64) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Active', 'Collected', 'Transferred to Fee', 'Cancelled')),
  delivered_branch_id VARCHAR(64),
  delivered_item_id VARCHAR(64),
  delivered_by VARCHAR(100) NOT NULL DEFAULT '',
  delivered_by_role VARCHAR(48) NOT NULL DEFAULT '',
  delivered_note TEXT NOT NULL DEFAULT '',
  collected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'fee_head';
ALTER TABLE store_coupons DROP CONSTRAINT IF EXISTS store_coupons_student_id_fee_head_id_academic_year_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_store_coupons_fee_head
  ON store_coupons(student_id, fee_head_id, academic_year)
  WHERE source = 'fee_head';

CREATE TABLE IF NOT EXISTS store_purchases (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  receipt_no VARCHAR(64) NOT NULL UNIQUE,
  student_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(120) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  payment_mode VARCHAR(32) NOT NULL DEFAULT 'UPI',
  total_amount INTEGER NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'Completed',
  purchased_by VARCHAR(120) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_purchases_student ON store_purchases(student_id, academic_year);

CREATE INDEX IF NOT EXISTS idx_store_coupons_student ON store_coupons(student_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_store_coupons_status ON store_coupons(status, created_at DESC);

CREATE TABLE IF NOT EXISTS coupon_fee_transfer_requests (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  coupon_id VARCHAR(64) NOT NULL REFERENCES store_coupons(id) ON DELETE CASCADE,
  student_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(120) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
  fee_head_id VARCHAR(64) NOT NULL,
  fee_head_name VARCHAR(100) NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  requested_by VARCHAR(120) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by VARCHAR(120) NOT NULL DEFAULT '',
  reviewed_by_role VARCHAR(48) NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coupon_transfer_status ON coupon_fee_transfer_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupon_transfer_branch ON coupon_fee_transfer_requests(branch_id, status);

CREATE INDEX IF NOT EXISTS idx_inventory_student_issues_item_created
  ON inventory_student_issues(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_student_issues_student
  ON inventory_student_issues(student_id);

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
  role VARCHAR(32) NOT NULL CHECK (role IN ('super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent')),
  branch_id VARCHAR(64),
  class_name VARCHAR(32),
  division_name VARCHAR(32),
  student_id VARCHAR(64),
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  bank_account_holder VARCHAR(120) NOT NULL DEFAULT '',
  bank_name VARCHAR(120) NOT NULL DEFAULT '',
  bank_account_number VARCHAR(48) NOT NULL DEFAULT '',
  bank_ifsc VARCHAR(24) NOT NULL DEFAULT '',
  bank_branch_name VARCHAR(120) NOT NULL DEFAULT '',
  upi_id VARCHAR(120) NOT NULL DEFAULT ''
);

ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS phone VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(48) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(24) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_branch_name VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS upi_id VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE demo_users DROP CONSTRAINT IF EXISTS demo_users_role_check;
ALTER TABLE demo_users ADD CONSTRAINT demo_users_role_check CHECK (role IN ('super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'));

-- Separate Daycare Entity (independent from academic preschool classes)
CREATE TABLE IF NOT EXISTS daycare_children (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS billing_month VARCHAR(24) NOT NULL DEFAULT '2026-12';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS due_date VARCHAR(24) NOT NULL DEFAULT '2026-12-10';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS days_of_week JSONB NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri"]'::jsonb;
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS blood_group VARCHAR(16) NOT NULL DEFAULT '';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS gate_pass_token VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS gate_pass_generated_at TIMESTAMPTZ;
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS parent_email VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS parent_occupation VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS student_id VARCHAR(64);
ALTER TABLE daycare_children ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27';
DROP INDEX IF EXISTS idx_daycare_children_gate_pass_token;
CREATE UNIQUE INDEX IF NOT EXISTS idx_daycare_children_gate_pass_token ON daycare_children(gate_pass_token, academic_year) WHERE gate_pass_token <> '';

CREATE TABLE IF NOT EXISTS daycare_payments (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daycare_attendance_logs (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_daycare_att_date ON daycare_attendance_logs(date);
CREATE INDEX IF NOT EXISTS idx_daycare_att_child ON daycare_attendance_logs(child_id);

-- Clean up any legacy 'Daycare' academic class records on existing DBs
DELETE FROM class_divisions WHERE class_name = 'Daycare';
DELETE FROM fee_structures WHERE class_name = 'Daycare';
DELETE FROM syllabus_items WHERE class_name = 'Daycare';
UPDATE students SET class_name = 'Playgroup' WHERE class_name = 'Daycare';
UPDATE enquiries SET target_class = 'Playgroup' WHERE target_class = 'Daycare';
UPDATE attendance_records SET class_name = 'Playgroup' WHERE class_name = 'Daycare';
UPDATE staff_members SET assigned_class = 'Playgroup' WHERE assigned_class = 'Daycare';

-- Remove legacy student Half-Day status on existing DBs
UPDATE attendance_records SET status = 'Present' WHERE status = 'Half-Day';
ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS attendance_records_status_check;
ALTER TABLE attendance_records ADD CONSTRAINT attendance_records_status_check CHECK (status IN ('Present', 'Absent'));

CREATE INDEX IF NOT EXISTS idx_students_branch ON students(branch_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(date);
CREATE INDEX IF NOT EXISTS idx_transactions_branch ON fee_transactions(branch_id);
CREATE INDEX IF NOT EXISTS idx_expenses_branch ON expenses(branch_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS staff_attendance_logs (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE staff_attendance_logs ADD COLUMN IF NOT EXISTS punch_out_branch_id VARCHAR(64) REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE staff_attendance_logs ADD COLUMN IF NOT EXISTS check_out_time VARCHAR(16);
ALTER TABLE staff_attendance_logs ADD COLUMN IF NOT EXISTS punch_out_latitude DOUBLE PRECISION;
ALTER TABLE staff_attendance_logs ADD COLUMN IF NOT EXISTS punch_out_longitude DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_staff_attendance_user_date ON staff_attendance_logs(user_id, date DESC);

CREATE TABLE IF NOT EXISTS staff_attendance_regularizations (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_reg_status ON staff_attendance_regularizations(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_reg_log ON staff_attendance_regularizations(attendance_log_id, created_at DESC);

CREATE TABLE IF NOT EXISTS staff_leave_requests (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE staff_leave_requests ADD COLUMN IF NOT EXISTS duration_type VARCHAR(24) NOT NULL DEFAULT 'Full Day';

CREATE INDEX IF NOT EXISTS idx_staff_leave_status ON staff_leave_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_leave_branch ON staff_leave_requests(branch_id, created_at DESC);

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

CREATE TABLE IF NOT EXISTS student_document_requirements (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
  name VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_documents (
  id VARCHAR(64) PRIMARY KEY,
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
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS timetable_entries (
  id VARCHAR(64) PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_docs_student ON student_documents(student_id, uploaded_at DESC);

ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27';
ALTER TABLE students ADD COLUMN IF NOT EXISTS promotion_history JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_from_student_id VARCHAR(64) NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_to_session VARCHAR(32) NOT NULL DEFAULT '';
ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27';
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27';
