export type UserRole = 'super_admin' | 'admin' | 'branch_head' | 'teacher' | 'parent';

export const CLASS_NAMES = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG'] as const;
export type ClassName = string;

export const DIVISION_NAMES = ['Division A', 'Division B'] as const;
export type DivisionName = string;

export type ShiftTiming = string;

export type BranchStatus = 'Active' | 'Inactive';

export interface AcademicSession {
  id: string;
  ownerId: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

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
  daycareAvailable: boolean;
}

export interface ClassDivision {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  divisionName: string;
  shift: ShiftTiming;
  capacity?: number;
  teacherName?: string;
  roomNumber?: string;
}

export type EnquiryStatus = 'New' | 'Tour Scheduled' | 'Follow-Up' | 'Converted' | 'Lost';
export type EnquirySource = 'Walk-in' | 'Website' | 'Referral' | 'Instagram' | 'Google Maps';

export type EnquiryParentDecision =
  | 'Interested'
  | 'Tour Scheduled'
  | 'Needs Time'
  | 'Fee / Budget Concern'
  | 'Joined Elsewhere'
  | 'Not Interested'
  | 'Admission Confirmed';

export interface EnquiryFollowUp {
  id: string;
  date: string;
  nextFollowUpDate?: string | null;
  callDone: boolean;
  parentDecision: EnquiryParentDecision;
  statusAfter: EnquiryStatus;
  reason: string;
  notes: string;
  loggedBy: string;
  createdAt: string;
}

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
  followUps?: EnquiryFollowUp[];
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
  parentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
  parentPhone: string;
  parentEmail: string;
  secondaryParentName?: string;
  secondaryParentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
  secondaryParentPhone?: string;
  secondaryParentEmail?: string;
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
  date: string;
  status: AttendanceStatus;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  markedBy: string;
}

export type FeeHeadFrequency = 'One-Time' | 'Annual' | 'Term' | 'Monthly';

export interface FeeHead {
  id: string;
  ownerId: string;
  name: string;
  frequency: FeeHeadFrequency;
  isOptional: boolean;
  isActive: boolean;
  sortOrder: number;
  description: string;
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
  headAmounts?: Record<string, number>;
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
  studentId?: string | null;
  date: string;
  meals: string;
  napTime: string;
  mood: MoodOption;
  activityNote: string;
  photoUrl?: string | null;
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
  targetBranchId: string;
  targetClass: string;
  targetDivision: string;
  publishedBy: string;
  publishedDate: string;
  priority: 'Standard' | 'Important';
}

export type StaffAttendanceStatus = 'Present' | 'Absent' | 'Half-Day' | 'On Leave';
export type LeaveStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';
export type StaffRoleAssignment = 'branch_head' | 'class_teacher' | 'assistant_teacher';

export const STAFF_ROLE_LABELS: Record<StaffRoleAssignment, string> = {
  branch_head: 'Branch Head',
  class_teacher: 'Class Teacher',
  assistant_teacher: 'Assistant Teacher',
};

export interface StaffEmailDispatch {
  to: string;
  staffName: string;
  appUrl: string;
  username: string;
  tempPassword: string;
  roles: StaffRoleAssignment[];
  branchName: string;
  assignedClass?: string | null;
  assignedDivision?: string | null;
  dispatchedVia: 'smtp' | 'prepared';
  note: string;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  branchId: string;
  phone: string;
  roles: StaffRoleAssignment[];
  assignedClass?: ClassName | null;
  assignedDivision?: DivisionName | null;
  loginUsername?: string;
  tempPassword?: string;
  credentialsSentAt?: string | null;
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
  actorRole:
    | 'Super Admin'
    | 'Branch Head'
    | 'Branch Head & Class Teacher'
    | 'Admin'
    | 'Class Teacher'
    | 'Parent';
  branchName: string;
  details: string;
  timestamp: string;
}

export type DaycareBillingType = 'hourly' | 'monthly';

export interface DaycareChild {
  id: string;
  ownerId: string;
  enrollmentNo: string;
  childName: string;
  dob: string;
  branchId: string;
  parentName: string;
  parentPhone: string;
  emergencyContact: string;
  medicalNotes: string;
  scheduledInTime: string;
  scheduledOutTime: string;
  billingType: DaycareBillingType;
  hourlyRate: number;
  monthlyFee: number;
  billingMonth: string;
  dueDate: string;
  totalBilled: number;
  paidAmount: number;
  status: 'Active' | 'Inactive';
}

export interface DaycarePayment {
  id: string;
  ownerId: string;
  receiptNo: string;
  childId: string;
  branchId: string;
  billingType: DaycareBillingType;
  hoursBilled: number;
  amount: number;
  paymentMode: PaymentMode;
  periodLabel: string;
  date: string;
  remarks: string;
}

export type NavSection =
  | 'dashboard'
  | 'sessions'
  | 'branches'
  | 'classes'
  | 'fee-setup'
  | 'staff'
  | 'daycare'
  | 'admissions'
  | 'students'
  | 'attendance'
  | 'fees'
  | 'diary'
  | 'operations'
  | 'audit';

export const ROLE_LABELS: Record<
  UserRole,
  'Super Admin' | 'Admin' | 'Branch Head' | 'Class Teacher' | 'Parent'
> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  branch_head: 'Branch Head',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
