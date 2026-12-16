export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'principal'
  | 'vice_principal'
  | 'branch_head'
  | 'teacher'
  | 'parent';

export function isAdminTierRole(role: UserRole): boolean {
  return role === 'admin' || role === 'principal' || role === 'vice_principal';
}

export function isSuperOrAdminRole(role: UserRole): boolean {
  return role === 'super_admin' || isAdminTierRole(role);
}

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
  attendanceQrToken?: string;
  attendanceQrGeneratedAt?: string | null;
  attendanceLat?: number | null;
  attendanceLng?: number | null;
  attendanceRadiusMeters?: number;
  attendanceGeoUpdatedAt?: string | null;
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
  feeStructureId?: string | null;
  feeOverride?: boolean;
  feeHeadAmounts?: Record<string, number>;
  feeHeadDiscounts?: Record<string, FeeHeadDiscount>;
  annualFee: number;
  discountAmount: number;
  paidAmount: number;
  dueDate: string;
  status: 'Active' | 'Withdrawn';
}

export type AttendanceStatus = 'Present' | 'Absent';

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

export interface FeeHeadDiscount {
  type: 'percent' | 'fixed';
  value: number;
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
  screenshotUrl?: string | null;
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
export type StaffRoleAssignment =
  | 'principal'
  | 'vice_principal'
  | 'branch_head'
  | 'class_teacher'
  | 'assistant_teacher';

export const STAFF_ROLE_LABELS: Record<StaffRoleAssignment, string> = {
  principal: 'Principal',
  vice_principal: 'Vice Principal',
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
  photoUrl?: string | null;
  todayStatus: StaffAttendanceStatus;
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
    | 'Admin'
    | 'Principal'
    | 'Vice Principal'
    | 'Branch Head'
    | 'Branch Head & Class Teacher'
    | 'Class Teacher'
    | 'Parent';
  branchName: string;
  details: string;
  timestamp: string;
}

export type DaycareBillingType = 'hourly' | 'monthly';

export type DaycareWeekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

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
  daysOfWeek?: DaycareWeekday[];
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

export interface StaffAttendanceRegularizationRequest {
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

export interface StaffSelfAttendanceRecord {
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
  latestRegularization?: StaffAttendanceRegularizationRequest | null;
  regularizations?: StaffAttendanceRegularizationRequest[];
}

export type LeaveDurationType = 'Full Day' | 'First Half' | 'Second Half';

export interface StaffLeaveRequestItem {
  id: string;
  userId: string | null;
  staffId: string | null;
  applicantName: string;
  applicantRole: string;
  employeeCode: string;
  designation: string;
  branchId: string;
  branchName: string;
  leaveType: 'Casual Leave' | 'Sick Leave' | 'Earned Leave' | 'Emergency Leave' | 'Half-Day Leave' | 'Short Leave';
  durationType: LeaveDurationType;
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

export type NavSection =
  | 'dashboard'
  | 'sessions'
  | 'branches'
  | 'classes'
  | 'fee-setup'
  | 'attendance-setup'
  | 'staff'
  | 'daycare'
  | 'admissions'
  | 'students'
  | 'attendance'
  | 'my-attendance'
  | 'fees'
  | 'diary'
  | 'operations'
  | 'leaves'
  | 'audit'
  | 'notifications';

export type StudentProfileTab = 'profile' | 'id-card' | 'fees';

export const ROLE_LABELS: Record<
  UserRole,
  'Super Admin' | 'Admin' | 'Principal' | 'Vice Principal' | 'Branch Head' | 'Class Teacher' | 'Parent'
> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  branch_head: 'Branch Head',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
