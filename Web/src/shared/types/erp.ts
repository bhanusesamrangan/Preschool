export type UserRole =
  | 'super_admin'
  | 'owner'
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

export interface SessionPrerequisitesSummary {
  branches?: number;
  classes?: number;
  divisions?: number;
  subjects?: number;
  feeHeads?: number;
  feeStructures?: number;
  documentRequirements?: number;
  staff?: number;
  inventory?: number;
  studentsExcluded?: boolean;
  partitionedTables?: number;
}

export interface AcademicSession {
  id: string;
  ownerId: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  carriedFromSession?: string;
  prerequisitesSummary?: SessionPrerequisitesSummary;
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

export interface ClassSubject {
  id: string;
  ownerId: string;
  branchId?: string | null;
  className: ClassName;
  name: string;
  code: string;
  assignedBranches?: string[];
  assignedClasses?: ClassName[];
  createdAt?: string;
}

export type EnquiryStatus = 'New' | 'Tour Scheduled' | 'Follow-Up' | 'Converted' | 'Lost';
export type EnquirySource =
  | 'QR Scan'
  | 'Walk-in'
  | 'Website'
  | 'Referral'
  | 'Instagram'
  | 'Google Maps';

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
  parentOccupation?: string;
  source: EnquirySource;
  status: EnquiryStatus;
  followUpDate: string;
  notes: string;
  followUps?: EnquiryFollowUp[];
}

export interface StudentPromotionRecord {
  id: string;
  fromAcademicYear: string;
  toAcademicYear: string;
  fromClass: ClassName;
  toClass: ClassName;
  fromDivision: DivisionName;
  toDivision: DivisionName;
  previousAnnualFee: number;
  previousPaidAmount: number;
  newAnnualFee: number;
  promotedAt: string;
  promotedBy: string;
  remarks: string;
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
  parentOccupation?: string;
  secondaryParentName?: string;
  secondaryParentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
  secondaryParentPhone?: string;
  secondaryParentEmail?: string;
  secondaryParentOccupation?: string;
  address: string;
  bloodGroup: string;
  medicalNotes: string;
  photoUrl?: string | null;
  academicYear?: string;
  promotionHistory?: StudentPromotionRecord[];
  promotedFromStudentId?: string;
  promotedToSession?: string;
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
  academicYear?: string;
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

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card' | 'Net Banking';
export type TransactionStatus = 'Completed' | 'Pending Cancellation' | 'Cancelled';

export interface FeeTransaction {
  id: string;
  ownerId: string;
  receiptNo: string;
  studentId: string;
  branchId: string;
  academicYear?: string;
  amount: number;
  discount: number;
  paymentMode: PaymentMode;
  feeHead: string;
  date: string;
  status: TransactionStatus;
  remarks: string;
  screenshotUrl?: string | null;
  forwardedToParent?: boolean;
  forwardedAt?: string | null;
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

export const TIMETABLE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export type TimetableDay = (typeof TIMETABLE_DAYS)[number];
export type TimetableEntryType = 'Period' | 'Break' | 'Activity' | 'Assembly';

export interface TimeTableEntry {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  dayOfWeek: TimetableDay;
  startTime: string;
  endTime: string;
  entryType: TimetableEntryType;
  subjectId?: string | null;
  subjectName: string;
  subjectCode?: string;
  staffId?: string | null;
  teacherName?: string;
  roomNumber?: string;
  notes?: string;
  academicYear?: string;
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

export type StaffAttendanceStatus = 'Present' | 'Absent' | 'Half-Day' | 'On Leave' | 'Not Marked';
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
  assignedSubjects?: string[];
  dispatchedVia: 'smtp' | 'prepared';
  note: string;
}

export type StaffType = 'teaching' | 'non_teaching';

export interface BankDetails {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  bankBranchName: string;
  upiId?: string;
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
  assignedSubjects?: string[];
  loginUsername?: string;
  tempPassword?: string;
  credentialsSentAt?: string | null;
  photoUrl?: string | null;
  staffType?: StaffType;
  hasAppAccess?: boolean;
  bankDetails?: BankDetails;
  monthlySalary?: number;
  salaryUpdatedAt?: string | null;
  salaryUpdatedBy?: string;
  todayStatus: StaffAttendanceStatus;
  leaveStatus: LeaveStatus;
  leaveReason: string;
  joinedSession?: string;
}

export interface SalaryReportRow {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  staffType: StaffType;
  hasAppAccess: boolean;
  branchId: string;
  branchName: string;
  phone: string;
  bankDetails: BankDetails;
  hasCompleteBankDetails: boolean;
  monthlySalary: number;
  salaryUpdatedAt?: string | null;
  salaryUpdatedBy?: string;
}

export interface SalaryReportResponse {
  month: string;
  generatedAt: string;
  totalStaff: number;
  totalAmount: number;
  readyCount: number;
  missingBankCount: number;
  rows: SalaryReportRow[];
}

export type SalarySheetStatus = 'Draft' | 'Done';

export interface SalarySheetSummary {
  id: string;
  title: string;
  fromDate: string;
  toDate: string;
  totalCalendarDays: number;
  status: SalarySheetStatus;
  totalAmount: number;
  expenseId?: string | null;
  finalizedAt?: string | null;
  finalizedBy?: string;
  notes?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  staffCount?: number;
  paidStaffCount?: number;
}

export interface SalarySheetItem {
  id?: string;
  sheetId?: string;
  staffId: string;
  employeeCode: string;
  staffName: string;
  designation: string;
  staffType: StaffType;
  branchId: string;
  branchName: string;
  totalRangeDays: number;
  presentDays: number;
  weekendDays: number;
  attendanceDays: number;
  baseMonthlySalary: number;
  salaryAmount: number;
  bankDetails: BankDetails;
  hasCompleteBankDetails?: boolean;
  remarks?: string;
}

export interface SalarySheetDetail extends SalarySheetSummary {
  items: SalarySheetItem[];
}

export interface SalaryAttendancePreviewRow {
  staffId: string;
  employeeCode: string;
  staffName: string;
  designation: string;
  staffType: StaffType;
  hasAppAccess: boolean;
  branchId: string;
  branchName: string;
  totalRangeDays: number;
  presentDays: number;
  weekendDays: number;
  totalWeekendsInRange: number;
  attendanceDays: number;
  baseMonthlySalary: number;
  proratedSalary: number;
  bankDetails: BankDetails;
  hasCompleteBankDetails: boolean;
}

export interface SalaryAttendancePreviewResponse {
  fromDate: string;
  toDate: string;
  totalCalendarDays: number;
  totalWeekendDays: number;
  workingDays: number;
  rows: SalaryAttendancePreviewRow[];
}

export type ExpenseCategory =
  | 'Rent'
  | 'Snacks'
  | 'Stationery'
  | 'Utilities'
  | 'Maintenance'
  | 'Salary'
  | 'Other';
export type ApprovalStatus = 'Approved' | 'Pending Super Admin Approval' | 'Rejected';

export interface Expense {
  id: string;
  ownerId: string;
  branchId: string;
  isCommon?: boolean;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  paymentMode: 'Petty Cash' | 'UPI' | 'Bank Transfer';
  approvalStatus: ApprovalStatus;
  loggedBy: string;
  billUrl?: string | null;
  billFileName?: string;
  billMimeType?: string;
}

export type InventoryCategory = 'Uniforms' | 'Books' | 'Bags' | 'Stationery Kits';

export interface InventoryItem {
  id: string;
  ownerId: string;
  branchId: string;
  isCommon?: boolean;
  itemName: string;
  category: InventoryCategory;
  stockQty: number;
  reorderLevel: number;
  unitPrice: number;
}

export type InventoryTransferStatus = 'Pending' | 'Collected' | 'Rejected';

export interface InventoryTransfer {
  id: string;
  ownerId: string;
  sourceItemId: string;
  targetItemId: string | null;
  itemName: string;
  category: InventoryCategory;
  fromBranchId?: string;
  fromBranchName?: string;
  toBranchId: string;
  toBranchName: string;
  quantity: number;
  status: InventoryTransferStatus;
  note: string;
  transferredBy: string;
  verifiedBy: string;
  verifiedAt: string | null;
  rejectionReason: string;
  createdAt: string;
}

export type InventoryMovementType =
  | 'initial'
  | 'add'
  | 'transfer_in'
  | 'transfer_out'
  | 'transfer_return'
  | 'issue_student'
  | 'adjustment';

export interface InventoryMovement {
  id: string;
  ownerId: string;
  itemId: string;
  movementType: InventoryMovementType;
  quantityDelta: number;
  stockAfter: number;
  fromBranchId: string | null;
  fromBranchName: string | null;
  toBranchId: string | null;
  toBranchName: string | null;
  studentId: string | null;
  studentName: string;
  studentAdmissionNo: string;
  note: string;
  performedBy: string;
  createdAt: string;
}

export interface InventoryStudentIssue {
  id: string;
  ownerId: string;
  itemId: string;
  branchId: string;
  studentId: string;
  studentName: string;
  studentAdmissionNo: string;
  className: string;
  divisionName: string;
  studentBranchId: string;
  studentBranchName: string;
  quantity: number;
  issuedDate: string;
  note: string;
  issuedBy: string;
  createdAt: string;
}

export interface InventoryItemDetail {
  item: InventoryItem;
  summary: {
    totalAdded: number;
    totalTransferredIn: number;
    totalTransferredOut: number;
    totalIssuedToStudents: number;
    uniqueStudentsCount: number;
  };
  movements: InventoryMovement[];
  studentIssues: InventoryStudentIssue[];
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action: string;
  module: string;
  actorName: string;
  actorRole:
    | 'Super Admin'
    | 'Owner'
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
  parentEmail?: string;
  parentOccupation?: string;
  studentId?: string | null;
  emergencyContact: string;
  medicalNotes: string;
  photoUrl?: string | null;
  bloodGroup?: string;
  gatePassToken?: string;
  gatePassGeneratedAt?: string | null;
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

export interface DaycareAttendanceLog {
  id: string;
  ownerId: string;
  childId: string;
  branchId: string;
  date: string;
  status: 'Present' | 'Absent';
  inTime?: string | null;
  outTime?: string | null;
  durationHours: number;
  hourlyFee: number;
  notes: string;
  markedBy: string;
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

export interface StudentDocumentRequirement {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isMandatory: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface StudentDocumentRecord {
  id: string;
  ownerId: string;
  studentId: string;
  requirementId: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedByRole: string;
  remarks: string;
  uploadedAt: string;
}

export type NavSection =
  | 'dashboard'
  | 'sessions'
  | 'branches'
  | 'classes'
  | 'subjects'
  | 'fee-setup'
  | 'document-setup'
  | 'attendance-setup'
  | 'staff'
  | 'daycare'
  | 'admissions'
  | 'students'
  | 'student-profile'
  | 'attendance'
  | 'my-attendance'
  | 'fees'
  | 'diary'
  | 'timetable'
  | 'operations'
  | 'expenses'
  | 'salary'
  | 'leaves'
  | 'audit'
  | 'notifications';

export type StudentProfileTab = 'profile' | 'id-card' | 'fees';
export type DaycareDetailTab = 'profile' | 'gate-pass' | 'edit';

export const ROLE_LABELS: Record<
  UserRole,
  | 'Super Admin'
  | 'Owner'
  | 'Admin'
  | 'Principal'
  | 'Vice Principal'
  | 'Branch Head'
  | 'Class Teacher'
  | 'Parent'
> = {
  super_admin: 'Super Admin',
  owner: 'Owner',
  admin: 'Admin',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  branch_head: 'Branch Head',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
