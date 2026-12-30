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
  parentPhotoUrl?: string | null;
  secondaryParentName?: string;
  secondaryParentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
  secondaryParentPhone?: string;
  secondaryParentEmail?: string;
  secondaryParentOccupation?: string;
  secondaryParentPhotoUrl?: string | null;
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
  isStoreCoupon?: boolean;
  qtyPerStudent?: number;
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

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card' | 'Net Banking' | 'Coupon Transfer';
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
  headAllocations?: Record<string, number>;
  txType?: 'payment' | 'coupon_transfer' | string;
}

export interface StudyNoteAttachment {
  url: string;
  name: string;
  kind: 'image' | 'document';
  mimeType?: string;
}

export interface DiaryEntry {
  id: string;
  ownerId: string;
  branchId: string;
  className: ClassName;
  divisionName: DivisionName;
  studentId?: string | null;
  subject?: string;
  date: string;
  activityNote: string;
  attachments?: StudyNoteAttachment[];
  externalLink?: string;
  teacherName: string;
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
  publishedByRole?: string;
  audience?: 'all' | 'staff_only';
  photos?: string[];
  publishedDate: string;
  priority: 'Standard' | 'Important';
}

export interface SchoolActivity {
  id: string;
  ownerId: string;
  branchId: string;
  className: string;
  divisionName: string;
  title: string;
  description: string;
  activityDate: string;
  photos: string[];
  createdBy: string;
  createdByRole?: string;
  createdAt?: string;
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
  canScanStoreQr?: boolean;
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

export interface InventorySizeVariant {
  id: string;
  itemId: string;
  sizeLabel: string;
  stockQty: number;
  sortOrder: number;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  branchId: string;
  isCommon?: boolean;
  feeHeadId?: string | null;
  itemName: string;
  category: InventoryCategory;
  stockQty: number;
  reorderLevel: number;
  unitPrice: number;
  hasSizes?: boolean;
  sizes?: InventorySizeVariant[];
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
  sizeLabel?: string;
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
  sizeLabel?: string;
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
  sizeLabel?: string;
  issuedDate: string;
  note: string;
  issuedBy: string;
  couponId?: string | null;
  couponCode?: string;
  receiptNo?: string;
  createdAt: string;
}

export type StoreCouponStatus = 'Active' | 'Collected' | 'Transferred to Fee' | 'Cancelled';

export interface StoreCoupon {
  id: string;
  ownerId: string;
  couponCode: string;
  qrToken: string;
  studentId: string;
  studentName: string;
  studentAdmissionNo: string;
  className: string;
  divisionName: string;
  branchId: string;
  branchName?: string;
  academicYear: string;
  feeHeadId: string;
  feeHeadName: string;
  quantity: number;
  paidAmount: number;
  source?: 'fee_head' | 'store_purchase';
  paymentMode?: 'UPI' | 'Card' | 'Net Banking' | 'Cash on Delivery' | 'Fee Head' | string;
  paymentStatus?: 'Paid' | 'Pending Cash' | string;
  cashDueAmount?: number;
  cashCollectedAt?: string | null;
  cashCollectedBy?: string;
  transactionId: string | null;
  receiptNo: string;
  status: StoreCouponStatus;
  deliveredBranchId: string | null;
  deliveredBranchName?: string | null;
  deliveredItemId: string | null;
  deliveredBy: string;
  deliveredByRole: string;
  deliveredNote: string;
  collectedAt: string | null;
  createdAt: string;
  pendingTransferRequestId?: string | null;
  latestTransferStatus?: 'Pending' | 'Approved' | 'Rejected' | null;
  latestTransferNote?: string | null;
  hasPendingTransfer?: boolean;
}

export interface StoreCouponStockLocation {
  itemId: string;
  branchId: string;
  branchName: string;
  isCommon: boolean;
  itemName: string;
  stockQty: number;
  hasSizes?: boolean;
  sizes?: InventorySizeVariant[];
}

export interface StoreCatalogItem {
  feeHeadId: string;
  itemName: string;
  category: InventoryCategory;
  unitPrice: number;
  qtyPerStudent: number;
  totalStockQty: number;
  mainStoreStockQty: number;
  branchStockQty: number;
  inStock: boolean;
  hasPrice: boolean;
}

export interface StorePurchaseReceipt {
  id: string;
  ownerId: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  branchId: string;
  branchName?: string;
  academicYear: string;
  paymentMode: 'UPI' | 'Card' | 'Net Banking' | 'Cash on Delivery' | string;
  paymentStatus?: 'Paid' | 'Pending Cash' | 'Partial Cash' | string;
  totalAmount: number;
  paidAmount?: number;
  cashDueAmount?: number;
  collectionType?: string;
  forwardedToParent?: boolean;
  forwardedAt?: string | null;
  cashCollectedAt?: string | null;
  cashCollectedBy?: string;
  items: {
    feeHeadId: string;
    itemName: string;
    category: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    paidAmount?: number;
    cashDueAmount?: number;
    paymentStatus?: string;
    cashCollectedAt?: string;
    cashCollectedBy?: string;
  }[];
  status: string;
  purchasedBy: string;
  createdAt: string;
}

export interface StoreAuditItem {
  id: string;
  auditId: string;
  inventoryItemId: string;
  itemName: string;
  category: string;
  sizeLabel?: string;
  unitPrice: number;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  varianceValue: number;
  remark: string;
}

export interface StoreAuditReport {
  id: string;
  ownerId: string;
  auditNo: string;
  scopeType: 'COMMON' | 'BRANCH';
  branchId: string;
  branchName: string;
  academicYear: string;
  auditDate: string;
  status: 'Submitted' | 'Reviewed';
  totalItems: number;
  matchedItems: number;
  shortageItems: number;
  excessItems: number;
  totalSystemQty: number;
  totalPhysicalQty: number;
  totalVarianceQty: number;
  totalVarianceValue: number;
  summaryNote: string;
  submittedBy: string;
  submittedByRole: string;
  submittedAt: string;
  updatedBy?: string;
  updatedByRole?: string;
  updatedAt?: string | null;
  reviewedBy: string;
  reviewedByNote: string;
  reviewedAt: string | null;
  createdAt: string;
  items: StoreAuditItem[];
}

export interface CouponFeeTransferRequest {
  id: string;
  ownerId: string;
  couponId: string;
  couponCode: string;
  studentId: string;
  studentName: string;
  studentAdmissionNo: string;
  className: string;
  divisionName: string;
  branchId: string;
  branchName: string;
  academicYear: string;
  feeHeadId: string;
  feeHeadName: string;
  amount: number;
  reason: string;
  requestedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy: string;
  reviewedByRole: string;
  reviewNote: string;
  reviewedAt: string | null;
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

export const STANDARD_LEAVE_TYPES = [
  'Paid Leave',
  'Casual Leave',
  'Sick Leave',
  'Earned Leave',
  'Emergency Leave',
  'Half-Day Leave',
  'Short Leave',
] as const;

export type LeaveAllotmentPeriod = 'monthly' | 'yearly';

export interface StaffLeaveAllotmentItem {
  id: string;
  staffId: string;
  academicYear: string;
  leaveType: 'Paid Leave';
  period: LeaveAllotmentPeriod;
  allottedDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
  periodLabel: string;
  note: string;
  updatedBy: string;
  updatedAt: string;
}

export interface StaffLeaveMonthlyTrackItem {
  monthKey: string;
  label: string;
  allottedDays: number | null;
  usedDays: number;
  pendingDays: number;
  remainingDays: number | null;
}

export interface StaffLeaveHistoryTrackItem {
  id: string;
  leaveType: string;
  durationType: 'Full Day' | 'First Half' | 'Second Half';
  startDate: string;
  endDate: string;
  daysCount: number;
  countedDaysInCycle: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  reviewedByName: string | null;
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffLeaveAllotmentResponse {
  staffId: string | null;
  staffName: string;
  employeeCode: string;
  hasAppAccess: boolean;
  academicYear: string;
  currentMonth: string;
  allotment: StaffLeaveAllotmentItem | null;
  monthlyBreakdown?: StaffLeaveMonthlyTrackItem[];
  history?: StaffLeaveHistoryTrackItem[];
}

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
  leaveType:
    | 'Paid Leave'
    | 'Casual Leave'
    | 'Sick Leave'
    | 'Earned Leave'
    | 'Emergency Leave'
    | 'Half-Day Leave'
    | 'Short Leave'
    | (string & {});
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
  | 'owner-profile'
  | 'staff'
  | 'daycare'
  | 'admissions'
  | 'students'
  | 'student-profile'
  | 'attendance'
  | 'my-attendance'
  | 'fees'
  | 'diary'
  | 'activities-notices'
  | 'timetable'
  | 'operations'
  | 'store-scanner'
  | 'expenses'
  | 'salary'
  | 'leaves'
  | 'audit'
  | 'notifications';

export type StudentProfileTab = 'profile' | 'parent-profile' | 'id-card' | 'fees';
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
