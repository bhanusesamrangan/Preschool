export type UserRole = 'super_admin' | 'admin' | 'teacher' | 'parent';

export const CLASS_NAMES = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG', 'Daycare'] as const;
export type ClassName = (typeof CLASS_NAMES)[number];

export const DIVISION_NAMES = ['Division A', 'Division B'] as const;
export type DivisionName = (typeof DIVISION_NAMES)[number];

export type ShiftTiming =
  | 'Morning (9:00 AM - 12:30 PM)'
  | 'Afternoon (1:00 PM - 4:30 PM)'
  | 'Full-Day Daycare (8:30 AM - 6:30 PM)';

export type BranchStatus = 'Active' | 'Inactive';

export interface Branch {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  receiptPrefix: string;
  academicYear: string;
  status: BranchStatus;
}

export interface ClassDivision {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  shift: ShiftTiming;
  capacity: number;
  teacherName: string;
  roomNumber: string;
}

export type EnquiryStatus = 'New' | 'Tour Scheduled' | 'Follow-Up' | 'Converted' | 'Lost';
export type EnquirySource = 'Walk-in' | 'Website' | 'Referral' | 'Instagram' | 'Google Maps';

export interface Enquiry {
  id: string;
  ownerId: string;
  childName: string;
  dob: string;
  targetClass: ClassName;
  branchId: string;
  parentName: string;
  parentPhone: string;
  source: EnquirySource;
  status: EnquiryStatus;
  followUpDate: string;
  notes: string;
}

export interface AuthorizedPickup {
  name: string;
  relation: string;
  phone: string;
  idProofLast4: string;
}

export interface Student {
  id: string;
  ownerId: string;
  admissionNo: string;
  name: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  address: string;
  bloodGroup: string;
  medicalNotes: string;
  authorizedPickups: AuthorizedPickup[];
  annualFee: number;
  discountAmount: number;
  paidAmount: number;
  dueDate: string;
  status: 'Active' | 'Withdrawn';
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Half-Day';

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  studentId: string;
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  markedBy: string;
}

export interface FeeStructure {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  admissionFee: number;
  tuitionFee: number;
  termFee: number;
  daycareFee: number;
  kitActivityFee: number;
  transportFee: number;
}

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
export type TransactionStatus = 'Completed' | 'Pending Cancellation' | 'Cancelled';

export interface FeeTransaction {
  id: string;
  ownerId: string;
  receiptNo: string;
  studentId: string;
  branchId: string;
  amount: number;
  discount: number;
  paymentMode: PaymentMode;
  feeHead: string;
  date: string;
  status: TransactionStatus;
  remarks: string;
}

export type MoodOption = 'Cheerful' | 'Calm' | 'Curious' | 'Sleepy' | 'Needs Comfort';

export interface DiaryEntry {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  studentId?: string; // optional if class-wide post
  date: string;
  meals: string;
  napTime: string;
  mood: MoodOption;
  activityNote: string;
  photoUrl?: string;
  teacherName: string;
}

export interface SyllabusItem {
  id: string;
  ownerId: string;
  className: ClassName;
  month: string;
  domain: string;
  topic: string;
  completed: boolean;
}

export interface Circular {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  targetBranchId: string; // 'ALL' or branchId
  targetClass: string; // 'ALL' or ClassName
  targetDivision: string; // 'ALL' or DivisionName
  publishedBy: string;
  publishedDate: string;
  priority: 'Standard' | 'Important';
}

export type StaffAttendanceStatus = 'Present' | 'Absent' | 'Half-Day' | 'On Leave';
export type LeaveStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';

export interface StaffMember {
  id: string;
  ownerId: string;
  employeeCode: string;
  name: string;
  designation: string;
  branchId: string;
  phone: string;
  todayStatus: StaffAttendanceStatus;
  basicSalary: number;
  allowances: number;
  deductions: number;
  leaveStatus: LeaveStatus;
  leaveReason: string;
}

export type ExpenseCategory = 'Rent' | 'Snacks' | 'Stationery' | 'Utilities' | 'Maintenance';
export type ApprovalStatus = 'Approved' | 'Pending Super Admin Approval' | 'Rejected';

export interface Expense {
  id: string;
  ownerId: string;
  branchId: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  paymentMode: 'Petty Cash' | 'UPI' | 'Bank Transfer';
  approvalStatus: ApprovalStatus;
  loggedBy: string;
}

export type InventoryCategory = 'Uniforms' | 'Books' | 'Bags' | 'Stationery Kits';

export interface InventoryItem {
  id: string;
  ownerId: string;
  branchId: string;
  itemName: string;
  category: InventoryCategory;
  stockQty: number;
  reorderLevel: number;
  unitPrice: number;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action: string;
  module: string;
  actorName: string;
  actorRole: 'Super Admin' | 'Admin' | 'Class Teacher' | 'Parent';
  branchName: string;
  details: string;
  timestamp: string;
}

export type NavSection =
  | 'dashboard'
  | 'branches'
  | 'admissions'
  | 'students'
  | 'attendance'
  | 'fees'
  | 'diary'
  | 'operations'
  | 'audit';

export const ROLE_LABELS: Record<UserRole, 'Super Admin' | 'Admin' | 'Class Teacher' | 'Parent'> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
