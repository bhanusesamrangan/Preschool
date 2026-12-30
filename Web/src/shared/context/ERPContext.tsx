import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {apiRequest, setApiActorHeaders} from '../api/client';
import {formatTime12} from '../utils/formatters';
import {
  AcademicSession,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  BankDetails,
  Branch,
  Circular,
  ClassDivision,
  ClassName,
  ClassSubject,
  DaycareAttendanceLog,
  DaycareBillingType,
  DaycareChild,
  DaycarePayment,
  DaycareWeekday,
  DiaryEntry,
  DivisionName,
  SchoolActivity,
  Enquiry,
  EnquiryParentDecision,
  EnquiryStatus,
  EXPENSE_APPROVAL_THRESHOLD,
  Expense,
  FeeHead,
  FeeHeadDiscount,
  FeeHeadFrequency,
  FeeStructure,
  FeeTransaction,
  InventoryItem,
  InventoryMovement,
  InventoryStudentIssue,
  InventoryTransfer,
  StoreCoupon,
  StoreCatalogItem,
  StoreCouponStockLocation,
  StorePurchaseReceipt,
  CouponFeeTransferRequest,
  PaymentMode,
  SalaryReportResponse,
  StaffAttendanceRegularizationRequest,
  StaffAttendanceStatus,
  StaffEmailDispatch,
  StaffMember,
  StaffRoleAssignment,
  StaffType,
  Student,
  StudentDocumentRecord,
  StudentDocumentRequirement,
  TimetableDay,
  TimeTableEntry,
  TimetableEntryType,
  UserRole,
} from '../types/erp';

interface ERPState {
  academicSessions: AcademicSession[];
  branches: Branch[];
  divisions: ClassDivision[];
  subjects: ClassSubject[];
  enquiries: Enquiry[];
  students: Student[];
  attendance: AttendanceRecord[];
  feeHeads: FeeHead[];
  feeStructures: FeeStructure[];
  transactions: FeeTransaction[];
  diaryEntries: DiaryEntry[];
  circulars: Circular[];
  schoolActivities: SchoolActivity[];
  timetableEntries: TimeTableEntry[];
  staff: StaffMember[];
  expenses: Expense[];
  inventory: InventoryItem[];
  inventoryTransfers: InventoryTransfer[];
  storeCoupons: StoreCoupon[];
  storePurchases: StorePurchaseReceipt[];
  couponTransferRequests: CouponFeeTransferRequest[];
  auditLogs: AuditLog[];
  daycareChildren: DaycareChild[];
  daycarePayments: DaycarePayment[];
  daycareAttendance: DaycareAttendanceLog[];
  staffRegularizations: StaffAttendanceRegularizationRequest[];
  documentRequirements: StudentDocumentRequirement[];
  studentDocuments: StudentDocumentRecord[];
}

const EMPTY_STATE: ERPState = {
  academicSessions: [],
  branches: [],
  divisions: [],
  subjects: [],
  enquiries: [],
  students: [],
  attendance: [],
  feeHeads: [],
  feeStructures: [],
  transactions: [],
  diaryEntries: [],
  circulars: [],
  schoolActivities: [],
  timetableEntries: [],
  staff: [],
  expenses: [],
  inventory: [],
  inventoryTransfers: [],
  storeCoupons: [],
  storePurchases: [],
  couponTransferRequests: [],
  auditLogs: [],
  daycareChildren: [],
  daycarePayments: [],
  daycareAttendance: [],
  staffRegularizations: [],
  documentRequirements: [],
  studentDocuments: [],
};

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  phone: string;
  photoUrl?: string | null;
  role: UserRole;
  roleLabel: string;
  hasCustomPassword: boolean;
  bankDetails?: BankDetails;
}

interface BootstrapResponse extends ERPState {
  actor: {
    userId: string;
    name: string;
    role: UserRole;
    branchId: string;
    assignedBranchId: string;
    canScanStoreQr?: boolean;
  };
  profile?: UserProfile;
  globalActiveSession?: string;
  viewingSession?: string;
  accessibleSessionNames?: string[];
}

export interface BulkStudentDryRunRowInput {
  rowKey: string;
  sheetName: string;
  rowNum: number;
  name: string;
  dob: string;
  gender: string;
  branchId: string;
  branchInput: string;
  className: string;
  divisionName: string;
  parentName: string;
  parentRelation: string;
  parentPhone: string;
  parentEmail: string;
  secondaryParentName: string;
  secondaryParentRelation: string;
  secondaryParentPhone: string;
  secondaryParentEmail: string;
  address: string;
  bloodGroup: string;
  medicalNotes: string;
  annualFeeRaw: string;
  discountRaw: string;
  dueDate: string;
}

export interface BulkStudentDryRunRowResult {
  rowKey: string;
  sheetName: string;
  rowNum: number;
  valid: boolean;
  errors: string[];
  predictedAdmissionNo: string;
  resolved: {
    name: string;
    dob: string;
    gender: 'Female' | 'Male' | 'Other';
    branchId: string;
    branchName: string;
    className: ClassName;
    divisionName: DivisionName;
    parentName: string;
    parentRelation: 'Father' | 'Mother' | 'Guardian' | '';
    parentPhone: string;
    parentEmail: string;
    secondaryParentName: string;
    secondaryParentRelation: 'Father' | 'Mother' | 'Guardian' | '';
    secondaryParentPhone: string;
    secondaryParentEmail: string;
    address: string;
    bloodGroup: string;
    medicalNotes: string;
    annualFee: number;
    discountAmount: number;
    dueDate: string;
  };
}

export interface BulkStudentDryRunResponse {
  totalCount: number;
  validCount: number;
  errorCount: number;
  results: BulkStudentDryRunRowResult[];
}

interface ERPContextValue extends ERPState {
  loading: boolean;
  error: string | null;
  profile: UserProfile | null;
  isLoggedOut: boolean;
  login: (password?: string) => Promise<void>;
  logout: () => void;
  updateProfile: (input: {
    displayName: string;
    email?: string;
    phone?: string;
    photoUrl?: string | null;
    currentPassword?: string;
    newPassword?: string;
    bankDetails?: BankDetails;
  }) => Promise<UserProfile>;
  baseRole: UserRole;
  isSuperAdminViewingOwner: boolean;
  enterOwnerView: () => void;
  exitOwnerView: () => void;
  fetchOwnerProfile: () => Promise<{profile: UserProfile; recentLogs: AuditLog[]}>;
  updateOwnerProfile: (input: {
    displayName: string;
    email?: string;
    phone?: string;
    photoUrl?: string | null;
    newPassword?: string;
    clearPassword?: boolean;
  }) => Promise<{profile: UserProfile; auditLog?: AuditLog}>;
  role: UserRole;
  roles: UserRole[];
  hasRole: (r: UserRole) => boolean;
  setRole: (role: UserRole) => void;
  branchHeadAlsoTeacher: boolean;
  setBranchHeadAlsoTeacher: (enabled: boolean) => void;
  branchHeadClassName: ClassName;
  setBranchHeadClassName: (cls: ClassName) => void;
  branchHeadDivisionName: DivisionName;
  setBranchHeadDivisionName: (div: DivisionName) => void;
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  selectedSetupBranchId: string;
  setSelectedSetupBranchId: (id: string) => void;
  branchHeadBranchId: string;
  setBranchHeadBranchId: (id: string) => void;
  teacherScope: {branchId: string; className: ClassName; divisionName: DivisionName; teacherName: string};
  parentStudentId: string;
  setParentStudentId: (id: string) => void;
  selectedSessionName: string;
  setSelectedSessionName: (sessionName: string) => void;
  globalActiveSession: string;
  viewingSession: string;
  accessibleSessionNames: string[];
  isViewingPreviousSession: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  refreshData: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  getBranchName: (branchId: string) => string;
  // Mutations
  addAcademicSession: (input: {
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
    carryForwardPrerequisites?: boolean;
    sourceSessionId?: string;
  }) => Promise<AcademicSession>;
  updateAcademicSession: (
    sessionId: string,
    input: {
      name: string;
      startDate: string;
      endDate: string;
      isActive: boolean;
    },
  ) => Promise<AcademicSession>;
  activateAcademicSession: (sessionId: string) => Promise<void>;
  deleteAcademicSession: (sessionId: string) => Promise<void>;
  addBranch: (branch: Omit<Branch, 'id' | 'ownerId'>) => Promise<Branch>;
  updateBranch: (branchId: string, branch: Omit<Branch, 'id' | 'ownerId'>) => Promise<Branch>;
  toggleBranchStatus: (branchId: string) => Promise<void>;
  toggleBranchDaycare: (branchId: string) => Promise<void>;
  regenerateBranchAttendanceQr: (branchId: string) => Promise<Branch>;
  updateBranchAttendanceGeolocation: (
    branchId: string,
    input: {latitude: number | null; longitude: number | null},
  ) => Promise<Branch>;
  deleteBranch: (branchId: string) => Promise<void>;
  addDivision: (div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
  updateDivision: (id: string, div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
  deleteDivision: (id: string) => Promise<void>;
  addSubject: (subject: {
    branchId?: string | null;
    className?: ClassName;
    name: string;
    code?: string;
    assignedBranches?: string[];
    assignedClasses?: ClassName[];
  }) => Promise<ClassSubject>;
  updateSubject: (
    id: string,
    subject: {
      branchId?: string | null;
      className?: ClassName;
      name: string;
      code?: string;
      assignedBranches?: string[];
      assignedClasses?: ClassName[];
    },
  ) => Promise<ClassSubject>;
  assignSubjectClasses: (
    id: string,
    input: {assignedBranches?: string[]; assignedClasses?: ClassName[]} | ClassName[],
  ) => Promise<ClassSubject>;
  deleteSubject: (id: string) => Promise<void>;
  addStaffMember: (input: {
    name: string;
    staffType?: StaffType;
    hasAppAccess?: boolean;
    email?: string;
    phone: string;
    branchId: string;
    roles: StaffRoleAssignment[];
    assignedClass?: ClassName | null;
    assignedDivision?: DivisionName | null;
    assignedSubjects?: string[];
    designation?: string;
    photoUrl?: string | null;
    bankDetails?: BankDetails;
  }) => Promise<StaffEmailDispatch | null>;
  updateStaffProfile: (
    staffId: string,
    input: {
      name: string;
      email?: string;
      phone: string;
      designation?: string;
      staffType?: StaffType;
      photoUrl?: string | null;
      bankDetails?: BankDetails;
    },
  ) => Promise<StaffMember>;
  updateStaffAccess: (
    staffId: string,
    input: {hasAppAccess: boolean; canScanStoreQr?: boolean; email?: string},
  ) => Promise<{staff: StaffMember; emailDispatch: StaffEmailDispatch | null}>;
  updateStaffSalary: (
    staffId: string,
    input: {monthlySalary: number; month?: string},
  ) => Promise<StaffMember>;
  fetchSalaryReport: (month: string) => Promise<SalaryReportResponse>;
  updateStaffRoles: (
    staffId: string,
    input: {
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
      assignedSubjects?: string[];
      designation?: string;
    },
  ) => Promise<void>;
  resendStaffCredentials: (staffId: string) => Promise<StaffEmailDispatch>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  bulkUploadStaff: (
    rows: Array<{
      employeeCode?: string;
      name: string;
      email: string;
      phone: string;
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
      assignedSubjects?: string[];
    }>,
  ) => Promise<{
    createdCount: number;
    updatedCount: number;
    emailDispatches: StaffEmailDispatch[];
  }>;
  refreshEnquiries: () => Promise<void>;
  addEnquiry: (enq: Omit<Enquiry, 'id' | 'ownerId'>) => Promise<void>;
  updateEnquiryStatus: (enquiryId: string, status: EnquiryStatus) => Promise<void>;
  deleteEnquiry: (enquiryId: string) => Promise<void>;
  addEnquiryFollowUp: (
    enquiryId: string,
    input: {
      date: string;
      nextFollowUpDate?: string | null;
      callDone: boolean;
      parentDecision: EnquiryParentDecision;
      statusAfter: EnquiryStatus;
      reason: string;
      notes: string;
    },
  ) => Promise<Enquiry>;
  deleteEnquiryFollowUp: (enquiryId: string, followUpId: string) => Promise<Enquiry>;
  addStudent: (
    student: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>,
    sourceEnquiryId?: string,
  ) => Promise<Student>;
  dryRunBulkStudents: (
    rows: BulkStudentDryRunRowInput[],
  ) => Promise<BulkStudentDryRunResponse>;
  bulkUploadStudents: (
    rows: Array<{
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
      address?: string;
      bloodGroup?: string;
      medicalNotes?: string;
      annualFee?: number;
      discountAmount?: number;
      dueDate?: string;
    }>,
  ) => Promise<{createdCount: number; students: Student[]}>;
  updateStudent: (
    studentId: string,
    student: Omit<Student, 'id' | 'ownerId' | 'admissionNo' | 'paidAmount'>,
  ) => Promise<Student>;
  updateStudentFee: (
    studentId: string,
    input: {
      feeMode: 'structure' | 'custom';
      feeStructureId?: string | null;
      feeHeadAmounts?: Record<string, number>;
      feeHeadDiscounts?: Record<string, FeeHeadDiscount>;
      annualFee: number;
      discountAmount: number;
      dueDate: string;
    },
  ) => Promise<Student>;
  fetchStudentFeeDetails: (studentId: string) => Promise<void>;
  updateStudentPhoto: (studentId: string, dataUrl: string | null) => Promise<Student>;
  updateParentProfile: (
    studentId: string,
    input: {
      parentMode: 'single' | 'both';
      parentName: string;
      parentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
      parentPhone: string;
      parentEmail: string;
      parentOccupation?: string;
      parentPhotoDataUrl?: string | null;
      secondaryParentName?: string;
      secondaryParentRelation?: 'Father' | 'Mother' | 'Guardian' | '';
      secondaryParentPhone?: string;
      secondaryParentEmail?: string;
      secondaryParentOccupation?: string;
      secondaryParentPhotoDataUrl?: string | null;
      address?: string;
    },
  ) => Promise<Student>;
  promoteStudent: (
    studentId: string,
    input: {
      academicYear: string;
      branchId: string;
      className: ClassName;
      divisionName: DivisionName;
      dueDate?: string;
      remarks?: string;
    },
  ) => Promise<Student>;
  shiftStudentsBranch: (input: {
    studentIds: string[];
    targetBranchId: string;
    className?: string;
    divisionName?: string;
    syncFeeStructure?: boolean;
    remarks?: string;
  }) => Promise<{
    students: Student[];
    shiftedCount: number;
    skippedCount: number;
    targetBranchId: string;
    targetBranchName: string;
    shiftedDaycareIds: string[];
  }>;
  fetchPromotableStudents: (sourceSession?: string) => Promise<Student[]>;
  deleteStudent: (studentId: string) => Promise<void>;
  createDocumentRequirement: (input: {
    name: string;
    description?: string;
    isMandatory?: boolean;
    isActive?: boolean;
  }) => Promise<StudentDocumentRequirement>;
  updateDocumentRequirement: (
    reqId: string,
    input: {
      name?: string;
      description?: string;
      isMandatory?: boolean;
      isActive?: boolean;
    },
  ) => Promise<StudentDocumentRequirement>;
  deleteDocumentRequirement: (reqId: string) => Promise<void>;
  uploadStudentDocument: (input: {
    studentId: string;
    requirementId: string;
    fileName: string;
    dataUrl: string;
    mimeType?: string;
    fileSize?: number;
    remarks?: string;
  }) => Promise<StudentDocumentRecord>;
  deleteStudentDocument: (studentId: string, docId: string) => Promise<void>;
  markAttendance: (params: {
    student: Student;
    date: string;
    status: AttendanceStatus;
  }) => Promise<void>;
  logDaycareTime: (params: {
    student: Student;
    date: string;
    type: 'checkIn' | 'checkOut';
  }) => Promise<void>;
  addFeeHead: (input: {
    name: string;
    frequency: FeeHeadFrequency;
    isOptional: boolean;
    isActive: boolean;
    isStoreCoupon?: boolean;
    qtyPerStudent?: number;
    description: string;
  }) => Promise<FeeHead>;
  updateFeeHead: (
    id: string,
    input: {
      name: string;
      frequency: FeeHeadFrequency;
      isOptional: boolean;
      isActive: boolean;
      isStoreCoupon?: boolean;
      qtyPerStudent?: number;
      description: string;
    },
  ) => Promise<FeeHead>;
  deleteFeeHead: (id: string) => Promise<void>;
  updateFeeStructure: (structure: Omit<FeeStructure, 'id' | 'ownerId'> & {id?: string}) => Promise<FeeStructure>;
  deleteFeeStructure: (structureId: string) => Promise<void>;
  collectFeePayment: (params: {
    studentId: string;
    amount: number;
    discount: number;
    paymentMode: PaymentMode;
    feeHead: string;
    feeHeads?: string[];
    headAllocations?: Record<string, number>;
    remarks: string;
    screenshotUrl?: string | null;
  }) => Promise<FeeTransaction | null>;
  payOnlineFeeGateway: (params: {
    studentId: string;
    amount: number;
    feeHead: string;
    feeHeads?: string[];
    headAllocations?: Record<string, number>;
    gatewayChannel: 'UPI' | 'Card' | 'Net Banking';
    gatewayReference?: string;
  }) => Promise<FeeTransaction | null>;
  requestOrApproveReceiptCancel: (txId: string, reason?: string) => Promise<void>;
  rejectReceiptCancel: (txId: string, reason?: string) => Promise<void>;
  addDiaryEntry: (entry: Omit<DiaryEntry, 'id' | 'ownerId'>) => Promise<void>;
  deleteDiaryEntry: (entryId: string) => Promise<void>;
  addCircular: (circular: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>) => Promise<void>;
  deleteCircular: (circularId: string) => Promise<void>;
  addSchoolActivity: (
    activity: Omit<SchoolActivity, 'id' | 'ownerId' | 'createdBy' | 'createdByRole' | 'createdAt'>,
  ) => Promise<void>;
  deleteSchoolActivity: (activityId: string) => Promise<void>;
  addTimetableSlots: (input: {
    branchId: string;
    className: ClassName;
    divisionName?: DivisionName;
    daysOfWeek: TimetableDay[];
    startTime: string;
    endTime: string;
    entryType: TimetableEntryType;
    subjectId?: string | null;
    subjectName: string;
    staffId?: string | null;
    teacherName?: string;
    roomNumber?: string;
    notes?: string;
  }) => Promise<TimeTableEntry[]>;
  updateTimetableSlot: (
    id: string,
    input: {
      branchId: string;
      className: ClassName;
      divisionName?: DivisionName;
      dayOfWeek: TimetableDay;
      startTime: string;
      endTime: string;
      entryType: TimetableEntryType;
      subjectId?: string | null;
      subjectName: string;
      staffId?: string | null;
      teacherName?: string;
      roomNumber?: string;
      notes?: string;
    },
  ) => Promise<TimeTableEntry>;
  copyTimetableDay: (input: {
    branchId: string;
    className: ClassName;
    divisionName?: DivisionName;
    sourceDay: TimetableDay;
    targetDays: TimetableDay[];
    replaceExisting?: boolean;
  }) => Promise<{createdCount: number; skippedCount: number}>;
  bulkBuildTimetable: (input: {
    branchId: string;
    className: ClassName;
    divisionName?: DivisionName;
    daysOfWeek?: TimetableDay[];
    replaceExisting?: boolean;
    slots?: Array<{
      startTime: string;
      endTime: string;
      entryType: TimetableEntryType;
      subjectId?: string | null;
      subjectName: string;
      staffId?: string | null;
      teacherName?: string;
      roomNumber?: string;
      notes?: string;
    }>;
    dayEntries?: Array<{
      dayOfWeek: TimetableDay;
      slots: Array<{
        startTime: string;
        endTime: string;
        entryType: TimetableEntryType;
        subjectId?: string | null;
        subjectName: string;
        staffId?: string | null;
        teacherName?: string;
        roomNumber?: string;
        notes?: string;
      }>;
    }>;
  }) => Promise<{createdCount: number; skippedCount: number; unassignedTeacherCount: number}>;
  copyTimetableFromClass: (input: {
    branchId: string;
    sourceClassName: ClassName;
    sourceDivisionName?: DivisionName;
    targetClassName: ClassName;
    targetDivisionName?: DivisionName;
    replaceExisting?: boolean;
  }) => Promise<{createdCount: number; skippedCount: number; unassignedTeacherCount: number}>;
  clearTimetable: (input: {
    branchId: string;
    className: ClassName;
    divisionName?: DivisionName;
    dayOfWeek?: TimetableDay;
  }) => Promise<number>;
  deleteTimetableSlot: (id: string) => Promise<void>;
  updateStaffAttendance: (staffId: string, status: StaffAttendanceStatus) => Promise<void>;
  updateStaffLeave: (
    staffId: string,
    decision: 'Approved' | 'Rejected',
    reason?: string,
  ) => Promise<void>;
  addExpense: (
    exp: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'> & {
      billDataUrl?: string | null;
    },
  ) => Promise<void>;
  updateExpense: (
    expenseId: string,
    exp: Partial<Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>> & {
      billDataUrl?: string | null;
    },
  ) => Promise<void>;
  decideExpenseApproval: (
    expenseId: string,
    decision: 'Approved' | 'Rejected',
    reason?: string,
  ) => Promise<void>;
  decideStaffRegularization: (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string,
  ) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  adjustInventoryStock: (itemId: string, delta: number) => Promise<void>;
  canScanStoreQr: boolean;
  fetchStoreCatalog: () => Promise<StoreCatalogItem[]>;
  purchaseStoreItems: (input: {
    items: {feeHeadId: string; quantity: number}[];
    paymentMode: 'UPI' | 'Card' | 'Net Banking' | 'Cash on Delivery';
  }) => Promise<{purchase: StorePurchaseReceipt; coupons: StoreCoupon[]}>;
  lookupStoreCoupon: (code: string) => Promise<{
    coupon: StoreCoupon;
    defaultBranchId: string | null;
    stockLocations: StoreCouponStockLocation[];
  }>;
  redeemStoreCoupon: (input: {
    qrPayload: string;
    branchId?: string;
    sizeLabel?: string;
    note?: string;
    cashCollected?: boolean;
  }) => Promise<{coupon: StoreCoupon; item: InventoryItem; purchase?: StorePurchaseReceipt | null}>;
  requestCouponFeeTransfer: (
    couponId: string,
    reason?: string,
  ) => Promise<CouponFeeTransferRequest>;
  decideCouponFeeTransfer: (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string,
  ) => Promise<CouponFeeTransferRequest>;
  addInventoryItem: (item: {
    branchId?: string;
    isCommon?: boolean;
    feeHeadId: string;
    category?: InventoryItem['category'];
    stockQty: number;
    hasSizes?: boolean;
    sizes?: {sizeLabel: string; stockQty: number}[];
    reorderLevel: number;
    unitPrice: number;
  }) => Promise<void>;
  updateInventoryPrice: (itemId: string, unitPrice: number) => Promise<InventoryItem>;
  addInventoryStock: (
    itemId: string,
    quantity: number,
    note?: string,
    sizeLabel?: string,
  ) => Promise<{item: InventoryItem; movement: InventoryMovement}>;
  transferInventoryStock: (input: {
    sourceItemId: string;
    toBranchId: string;
    quantity: number;
    sizeLabel?: string;
    note?: string;
  }) => Promise<InventoryTransfer>;
  verifyInventoryTransfer: (transferId: string, note?: string) => Promise<InventoryTransfer>;
  rejectInventoryTransfer: (transferId: string, reason: string) => Promise<InventoryTransfer>;
  issueInventoryToStudent: (
    itemId: string,
    input: {
      studentId: string;
      quantity: number;
      sizeLabel?: string;
      issuedDate?: string;
      note?: string;
    },
  ) => Promise<{item: InventoryItem; issue: InventoryStudentIssue; movement: InventoryMovement}>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  admitDaycareChild: (input: {
    childName: string;
    dob: string;
    branchId: string;
    parentName: string;
    parentPhone: string;
    parentEmail?: string;
    parentOccupation?: string;
    studentId?: string | null;
    emergencyContact?: string;
    medicalNotes?: string;
    photoUrl?: string | null;
    bloodGroup?: string;
    scheduledInTime: string;
    scheduledOutTime: string;
    daysOfWeek?: DaycareWeekday[];
    billingType: DaycareBillingType;
    hourlyRate?: number;
    monthlyFee?: number;
    estimatedHours?: number;
    billingMonth?: string;
    dueDate?: string;
  }) => Promise<DaycareChild>;
  updateDaycareChild: (
    childId: string,
    input: {
      childName: string;
      dob: string;
      branchId: string;
      parentName: string;
      parentPhone: string;
      parentEmail?: string;
      parentOccupation?: string;
      emergencyContact?: string;
      medicalNotes?: string;
      photoUrl?: string | null;
      bloodGroup?: string;
      scheduledInTime: string;
      scheduledOutTime: string;
      daysOfWeek?: DaycareWeekday[];
      billingType: DaycareBillingType;
      hourlyRate: number;
      monthlyFee: number;
      hoursBilled?: number;
      totalBilled?: number;
      billingMonth: string;
      dueDate: string;
      status: 'Active' | 'Inactive';
    },
  ) => Promise<DaycareChild>;
  regenerateDaycareGatePass: (childId: string) => Promise<DaycareChild>;
  deleteDaycareChild: (childId: string) => Promise<void>;
  collectDaycarePayment: (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    paymentMode: 'Cash' | 'Cheque';
    periodLabel: string;
    remarks?: string;
  }) => Promise<DaycarePayment>;
  payDaycareOnlineGateway: (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    gatewayChannel: 'UPI' | 'Card' | 'Net Banking';
    periodLabel: string;
    gatewayReference?: string;
  }) => Promise<DaycarePayment>;
  saveDaycareAttendance: (input: {
    childId: string;
    date: string;
    status: 'Present' | 'Absent';
    inTime?: string | null;
    outTime?: string | null;
    notes?: string;
  }) => Promise<{log: DaycareAttendanceLog; child: DaycareChild}>;
  scanDaycareGatePass: (input: {
    qrPayload: string;
    mode?: 'auto' | 'in' | 'out';
    date?: string;
    time?: string;
    notes?: string;
  }) => Promise<{
    action: 'checkIn' | 'checkOut';
    log: DaycareAttendanceLog;
    child: DaycareChild;
  }>;
  deleteDaycareAttendance: (logId: string) => Promise<void>;
}

const ERPContext = createContext<ERPContextValue | null>(null);

export const ERPProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [state, setState] = useState<ERPState>(EMPTY_STATE);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem('sanskar_logged_out') === '1' : false,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleState, setRoleState] = useState<UserRole>('super_admin');
  const [isSuperAdminViewingOwner, setIsSuperAdminViewingOwner] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('sanskar_viewing_as_owner') === '1'
      : false,
  );
  const baseRole = roleState;
  const role: UserRole =
    baseRole === 'super_admin' && isSuperAdminViewingOwner ? 'owner' : baseRole;
  const [branchHeadAlsoTeacher, setBranchHeadAlsoTeacher] = useState<boolean>(true);
  const [branchHeadClassName, setBranchHeadClassName] = useState<ClassName>('Playgroup');
  const [branchHeadDivisionName, setBranchHeadDivisionName] = useState<DivisionName>('Division A');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [selectedSetupBranchId, setSelectedSetupBranchId] = useState<string>('br-main');
  const [branchHeadBranchId, setBranchHeadBranchIdState] = useState<string>('br-main');
  const [parentStudentId, setParentStudentIdState] = useState<string>('stu-01');
  const [selectedSessionName, setSelectedSessionNameState] = useState<string>('');
  const [globalActiveSession, setGlobalActiveSession] = useState<string>('2026-27');
  const [viewingSession, setViewingSession] = useState<string>('2026-27');
  const [accessibleSessionNames, setAccessibleSessionNames] = useState<string[]>([]);
  const [canScanStoreQr, setCanScanStoreQr] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const setParentStudentId = (id: string) => {
    setSelectedSessionNameState('');
    setParentStudentIdState(id);
  };

  const setSelectedSessionName = (sessionName: string) => {
    setSelectedSessionNameState(sessionName);
  };

  const isViewingPreviousSession =
    Boolean(viewingSession && globalActiveSession) &&
    viewingSession.trim().toLowerCase() !== globalActiveSession.trim().toLowerCase();

  const roles = useMemo<UserRole[]>(() => {
    if (role === 'branch_head' && branchHeadAlsoTeacher) {
      return ['branch_head', 'teacher'];
    }
    return [role];
  }, [role, branchHeadAlsoTeacher]);

  const hasRole = useCallback(
    (r: UserRole) =>
      roles.includes(r) ||
      (r === 'admin' && (roles.includes('principal') || roles.includes('vice_principal'))),
    [roles],
  );

  const teacherScope = useMemo(() => {
    if (role === 'branch_head' && branchHeadAlsoTeacher) {
      return {
        branchId: branchHeadBranchId,
        className: branchHeadClassName,
        divisionName: branchHeadDivisionName,
        teacherName: branchHeadBranchId === 'br-main' ? 'Meera Kulkarni' : 'Branch Head',
      };
    }
    return {
      branchId: 'br-main',
      className: 'Nursery' as ClassName,
      divisionName: 'Division A' as DivisionName,
      teacherName: 'Ananya Deshmukh',
    };
  }, [role, branchHeadAlsoTeacher, branchHeadBranchId, branchHeadClassName, branchHeadDivisionName]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const effectiveHeaderBranch =
    role === 'branch_head'
      ? branchHeadBranchId
      : role === 'teacher'
        ? teacherScope.branchId
        : selectedBranchId;

  useEffect(() => {
    setApiActorHeaders({
      role,
      roles,
      branchId: effectiveHeaderBranch,
      studentId: parentStudentId,
      teacherClass: teacherScope.className,
      teacherDivision: teacherScope.divisionName,
      academicSession: selectedSessionName || undefined,
      viewAs: baseRole === 'super_admin' && isSuperAdminViewingOwner ? 'owner' : undefined,
    });
  }, [
    role,
    roles,
    effectiveHeaderBranch,
    parentStudentId,
    teacherScope.className,
    teacherScope.divisionName,
    selectedSessionName,
    baseRole,
    isSuperAdminViewingOwner,
  ]);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setApiActorHeaders({
      role,
      roles,
      branchId: effectiveHeaderBranch,
      studentId: parentStudentId,
      teacherClass: teacherScope.className,
      teacherDivision: teacherScope.divisionName,
      academicSession: selectedSessionName || undefined,
      viewAs: baseRole === 'super_admin' && isSuperAdminViewingOwner ? 'owner' : undefined,
    });
    try {
      const data = await apiRequest<BootstrapResponse>('/bootstrap');
      if (data.profile) {
        setProfile(data.profile);
      }
      if (data.globalActiveSession) {
        setGlobalActiveSession(data.globalActiveSession);
      }
      if (data.viewingSession) {
        setViewingSession(data.viewingSession);
      }
      if (Array.isArray(data.accessibleSessionNames)) {
        setAccessibleSessionNames(data.accessibleSessionNames);
      }
      setCanScanStoreQr(Boolean(data.actor?.canScanStoreQr));
      setState({
        academicSessions: data.academicSessions || [],
        branches: data.branches,
        divisions: data.divisions,
        subjects: data.subjects || [],
        enquiries: data.enquiries,
        students: data.students,
        attendance: data.attendance,
        feeHeads: data.feeHeads || [],
        feeStructures: data.feeStructures,
        transactions: data.transactions,
        diaryEntries: data.diaryEntries,
        circulars: data.circulars,
        schoolActivities: data.schoolActivities || [],
        timetableEntries: data.timetableEntries || [],
        staff: data.staff,
        expenses: data.expenses,
        inventory: data.inventory,
        inventoryTransfers: data.inventoryTransfers || [],
        storeCoupons: data.storeCoupons || [],
        storePurchases: data.storePurchases || [],
        couponTransferRequests: data.couponTransferRequests || [],
        auditLogs: data.auditLogs,
        daycareChildren: data.daycareChildren || [],
        daycarePayments: data.daycarePayments || [],
        daycareAttendance: data.daycareAttendance || [],
        staffRegularizations: data.staffRegularizations || [],
        documentRequirements: data.documentRequirements || [],
        studentDocuments: data.studentDocuments || [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not connect to the school server.';
      if (selectedSessionName && /access denied/i.test(msg)) {
        setSelectedSessionNameState('');
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [
    role,
    roles,
    effectiveHeaderBranch,
    parentStudentId,
    teacherScope.className,
    teacherScope.divisionName,
    selectedSessionName,
  ]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const setRole = (nextRole: UserRole) => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('sanskar_viewing_as_owner');
    }
    setIsSuperAdminViewingOwner(false);
    setSelectedSessionNameState('');
    setRoleState(nextRole);
    if (nextRole === 'branch_head') {
      setSelectedBranchId(branchHeadBranchId);
    } else if (nextRole === 'teacher') {
      setSelectedBranchId(teacherScope.branchId);
    } else if (nextRole === 'parent') {
      const stu = state.students.find((s) => s.id === parentStudentId) || state.students[0];
      if (stu) setSelectedBranchId(stu.branchId);
    } else {
      setSelectedBranchId('ALL');
    }
  };

  const enterOwnerView = () => {
    if (baseRole !== 'super_admin') return;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('sanskar_viewing_as_owner', '1');
    }
    setSelectedSessionNameState('');
    setSelectedBranchId('ALL');
    setIsSuperAdminViewingOwner(true);
    showToast('Switched to Owner View');
  };

  const exitOwnerView = () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('sanskar_viewing_as_owner');
    }
    setSelectedSessionNameState('');
    setSelectedBranchId('ALL');
    setIsSuperAdminViewingOwner(false);
    showToast('Returned to Super Admin view');
  };

  const setBranchHeadBranchId = (id: string) => {
    setBranchHeadBranchIdState(id);
    if (role === 'branch_head') {
      setSelectedBranchId(id);
    }
  };

  const getBranchName = (branchId: string) => {
    if (branchId === 'ALL') return 'All Branches';
    if (branchId === 'COMMON' || !branchId) return 'Common Expense';
    return state.branches.find((b) => b.id === branchId)?.name || 'Main Branch';
  };

  const resetDemoData = async () => {
    await apiRequest('/system/reset-demo', {method: 'POST'});
    await refreshData();
    showToast('Sample data has been reset');
  };

  const logout = () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('sanskar_logged_out', '1');
      window.sessionStorage.removeItem('sanskar_viewing_as_owner');
    }
    setIsSuperAdminViewingOwner(false);
    setIsLoggedOut(true);
    showToast('You have been logged out');
  };

  const login = async (password?: string) => {
    await apiRequest('/auth/verify-login', {
      method: 'POST',
      body: JSON.stringify({role, password: password || ''}),
    });
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('sanskar_logged_out');
    }
    setIsLoggedOut(false);
    await refreshData();
    showToast('Signed in successfully');
  };

  const updateProfile = async (input: {
    displayName: string;
    email?: string;
    phone?: string;
    photoUrl?: string | null;
    currentPassword?: string;
    newPassword?: string;
    bankDetails?: BankDetails;
  }): Promise<UserProfile> => {
    const res = await apiRequest<{profile: UserProfile; auditLog?: AuditLog}>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setProfile(res.profile);
    if (res.auditLog) {
      setState((prev) => ({
        ...prev,
        auditLogs: [res.auditLog!, ...prev.auditLogs],
      }));
    }
    showToast(
      input.newPassword?.trim()
        ? 'Profile and password updated'
        : input.bankDetails
          ? 'Profile and bank details updated'
          : 'Profile updated successfully',
    );
    return res.profile;
  };

  const fetchOwnerProfile = useCallback(async (): Promise<{
    profile: UserProfile;
    recentLogs: AuditLog[];
  }> => {
    return apiRequest<{profile: UserProfile; recentLogs: AuditLog[]}>('/auth/owner-profile');
  }, []);

  const updateOwnerProfile = async (input: {
    displayName: string;
    email?: string;
    phone?: string;
    photoUrl?: string | null;
    newPassword?: string;
    clearPassword?: boolean;
  }): Promise<{profile: UserProfile; auditLog?: AuditLog}> => {
    const res = await apiRequest<{profile: UserProfile; auditLog?: AuditLog}>(
      '/auth/owner-profile',
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    if (res.auditLog) {
      setState((prev) => ({
        ...prev,
        auditLogs: [res.auditLog!, ...prev.auditLogs],
      }));
    }
    showToast(
      input.newPassword?.trim()
        ? 'Owner profile and password updated'
        : input.clearPassword
          ? 'Owner password cleared'
          : 'Owner profile updated successfully',
    );
    return res;
  };

  const addAcademicSession = async (input: {
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
    carryForwardPrerequisites?: boolean;
    sourceSessionId?: string;
  }): Promise<AcademicSession> => {
    const res = await apiRequest<{
      session: AcademicSession;
      updatedBranchesCount?: number;
      preservedStudentsCount?: number;
      auditLog?: AuditLog;
    }>('/sessions', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        carryForwardPrerequisites: input.carryForwardPrerequisites ?? true,
      }),
    });
    await refreshData();
    const carried = Boolean(res.session.carriedFromSession);
    showToast(
      carried
        ? `Academic session ${res.session.name} created with setup & staff carried forward (student records excluded)`
        : `Academic session ${res.session.name} created`,
    );
    return res.session;
  };

  const updateAcademicSession = async (
    sessionId: string,
    input: {
      name: string;
      startDate: string;
      endDate: string;
      isActive: boolean;
    },
  ): Promise<AcademicSession> => {
    const res = await apiRequest<{session: AcademicSession; auditLog?: AuditLog}>(
      `/sessions/${sessionId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    await refreshData();
    showToast(`Academic session ${res.session.name} updated`);
    return res.session;
  };

  const activateAcademicSession = async (sessionId: string) => {
    const res = await apiRequest<{session: AcademicSession; auditLog?: AuditLog}>(
      `/sessions/${sessionId}/activate`,
      {method: 'PATCH'},
    );
    await refreshData();
    showToast(`${res.session.name} is now the active session`);
  };

  const addBranch = async (branchInput: Omit<Branch, 'id' | 'ownerId'>): Promise<Branch> => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>('/branches', {
      method: 'POST',
      body: JSON.stringify(branchInput),
    });
    setState((prev) => ({
      ...prev,
      branches: [...prev.branches, res.branch],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    setSelectedSetupBranchId(res.branch.id);
    showToast(`${res.branch.name} added`);
    return res.branch;
  };

  const updateBranch = async (
    branchId: string,
    branchInput: Omit<Branch, 'id' | 'ownerId'>,
  ): Promise<Branch> => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>(`/branches/${branchId}`, {
      method: 'PATCH',
      body: JSON.stringify(branchInput),
    });
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branchId ? res.branch : b)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.branch.name} updated`);
    return res.branch;
  };

  const toggleBranchStatus = async (branchId: string) => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>(
      `/branches/${branchId}/toggle-status`,
      {method: 'PATCH'},
    );
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branchId ? res.branch : b)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.branch.name} is now ${res.branch.status}`);
  };

  const regenerateBranchAttendanceQr = async (branchId: string): Promise<Branch> => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>(
      `/branches/${branchId}/attendance-qr/regenerate`,
      {method: 'POST'},
    );
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branchId ? res.branch : b)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Attendance QR regenerated for ${res.branch.name}`);
    return res.branch;
  };

  const updateBranchAttendanceGeolocation = async (
    branchId: string,
    input: {latitude: number | null; longitude: number | null},
  ): Promise<Branch> => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>(
      `/branches/${branchId}/attendance-geolocation`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branchId ? res.branch : b)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      input.latitude === null || input.longitude === null
        ? `Cleared campus geolocation for ${res.branch.name}`
        : `Saved campus geolocation for ${res.branch.name}`,
    );
    return res.branch;
  };

  const toggleBranchDaycare = async (branchId: string) => {
    const res = await apiRequest<{branch: Branch; auditLog?: AuditLog}>(
      `/branches/${branchId}/toggle-daycare`,
      {method: 'PATCH'},
    );
    await refreshData();
    showToast(
      `${res.branch.name}: Daycare ${res.branch.daycareAvailable ? 'Enabled' : 'Disabled'}`,
    );
  };

  const addDivision = async (divInput: Omit<ClassDivision, 'id' | 'ownerId'>) => {
    const res = await apiRequest<{division: ClassDivision; auditLog?: AuditLog}>(
      '/branches/divisions',
      {method: 'POST', body: JSON.stringify(divInput)},
    );
    setState((prev) => ({
      ...prev,
      divisions: [...prev.divisions, res.division],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.division.className} ${res.division.divisionName} saved`);
  };

  const updateDivision = async (id: string, divInput: Omit<ClassDivision, 'id' | 'ownerId'>) => {
    const res = await apiRequest<{division: ClassDivision; auditLog?: AuditLog}>(
      `/branches/divisions/${id}`,
      {method: 'PATCH', body: JSON.stringify(divInput)},
    );
    setState((prev) => ({
      ...prev,
      divisions: prev.divisions.map((d) => (d.id === id ? res.division : d)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.division.className} ${res.division.divisionName || ''} updated`.trim());
  };

  const addSubject = async (subjectInput: {
    branchId?: string | null;
    className?: ClassName;
    name: string;
    code?: string;
    assignedBranches?: string[];
    assignedClasses?: ClassName[];
  }): Promise<ClassSubject> => {
    const res = await apiRequest<{subject: ClassSubject; auditLog?: AuditLog}>(
      '/branches/subjects',
      {method: 'POST', body: JSON.stringify(subjectInput)},
    );
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, res.subject],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Added "${res.subject.name}"`);
    return res.subject;
  };

  const updateSubject = async (
    id: string,
    subjectInput: {
      branchId?: string | null;
      className?: ClassName;
      name: string;
      code?: string;
      assignedBranches?: string[];
      assignedClasses?: ClassName[];
    },
  ): Promise<ClassSubject> => {
    const res = await apiRequest<{subject: ClassSubject; auditLog?: AuditLog}>(
      `/branches/subjects/${id}`,
      {method: 'PATCH', body: JSON.stringify(subjectInput)},
    );
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? res.subject : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated subject "${res.subject.name}"`);
    return res.subject;
  };

  const assignSubjectClasses = async (
    id: string,
    input: {assignedBranches?: string[]; assignedClasses?: ClassName[]} | ClassName[],
  ): Promise<ClassSubject> => {
    const body = Array.isArray(input) ? {assignedClasses: input} : input;
    const res = await apiRequest<{subject: ClassSubject; auditLog?: AuditLog}>(
      `/branches/subjects/${id}/classes`,
      {method: 'PATCH', body: JSON.stringify(body)},
    );
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? res.subject : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated tags for "${res.subject.name}"`);
    return res.subject;
  };

  const addStaffMember = async (input: {
    name: string;
    staffType?: StaffType;
    hasAppAccess?: boolean;
    email?: string;
    phone: string;
    branchId: string;
    roles: StaffRoleAssignment[];
    assignedClass?: ClassName | null;
    assignedDivision?: DivisionName | null;
    assignedSubjects?: string[];
    designation?: string;
    photoUrl?: string | null;
    bankDetails?: BankDetails;
  }): Promise<StaffEmailDispatch | null> => {
    const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await apiRequest<{
      staff: StaffMember;
      auditLog?: AuditLog;
      emailDispatch: StaffEmailDispatch | null;
    }>('/operations/staff', {
      method: 'POST',
      body: JSON.stringify({...input, appBaseUrl}),
    });
    setState((prev) => ({
      ...prev,
      staff: [...prev.staff, res.staff],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      res.emailDispatch
        ? `Added ${res.staff.name} & prepared login invite for ${res.staff.email}`
        : `Added ${res.staff.name} (${res.staff.staffType === 'non_teaching' ? 'Non-Teaching' : 'No App Access'})`,
    );
    return res.emailDispatch;
  };

  const updateStaffProfile = async (
    staffId: string,
    input: {
      name: string;
      email?: string;
      phone: string;
      designation?: string;
      staffType?: StaffType;
      photoUrl?: string | null;
      bankDetails?: BankDetails;
    },
  ): Promise<StaffMember> => {
    const res = await apiRequest<{staff: StaffMember; auditLog?: AuditLog}>(
      `/operations/staff/${staffId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated profile for ${res.staff.name}`);
    return res.staff;
  };

  const updateStaffAccess = async (
    staffId: string,
    input: {hasAppAccess: boolean; canScanStoreQr?: boolean; email?: string},
  ): Promise<{staff: StaffMember; emailDispatch: StaffEmailDispatch | null}> => {
    const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await apiRequest<{
      staff: StaffMember;
      auditLog?: AuditLog;
      emailDispatch: StaffEmailDispatch | null;
    }>(`/operations/staff/${staffId}/access`, {
      method: 'PATCH',
      body: JSON.stringify({...input, appBaseUrl}),
    });
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      input.hasAppAccess
        ? `App access enabled for ${res.staff.name}`
        : `App access disabled for ${res.staff.name}`,
    );
    return {staff: res.staff, emailDispatch: res.emailDispatch};
  };

  const updateStaffSalary = async (
    staffId: string,
    input: {monthlySalary: number; month?: string},
  ): Promise<StaffMember> => {
    const res = await apiRequest<{
      staff: StaffMember;
      month: string;
      monthlySalary: number;
      auditLog?: AuditLog;
    }>(`/operations/staff/${staffId}/salary`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Salary updated for ${res.staff.name}`);
    return res.staff;
  };

  const fetchSalaryReport = async (month: string): Promise<SalaryReportResponse> => {
    return apiRequest<SalaryReportResponse>(
      `/operations/salaries/report?month=${encodeURIComponent(month)}`,
    );
  };

  const updateStaffRoles = async (
    staffId: string,
    input: {
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
      assignedSubjects?: string[];
      designation?: string;
    },
  ) => {
    const res = await apiRequest<{staff: StaffMember; auditLog?: AuditLog}>(
      `/operations/staff/${staffId}/roles`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated roles for ${res.staff.name}`);
  };

  const resendStaffCredentials = async (staffId: string): Promise<StaffEmailDispatch> => {
    const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await apiRequest<{
      staff: StaffMember;
      auditLog?: AuditLog;
      emailDispatch: StaffEmailDispatch;
    }>(`/operations/staff/${staffId}/resend-credentials`, {
      method: 'POST',
      body: JSON.stringify({appBaseUrl}),
    });
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Login invite ready for ${res.emailDispatch.to}`);
    return res.emailDispatch;
  };

  const bulkUploadStaff = async (
    rows: Array<{
      employeeCode?: string;
      name: string;
      email: string;
      phone: string;
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
      assignedSubjects?: string[];
    }>,
  ) => {
    const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await apiRequest<{
      createdCount: number;
      updatedCount: number;
      staffList: StaffMember[];
      auditLog?: AuditLog;
      emailDispatches: StaffEmailDispatch[];
    }>('/operations/staff/bulk', {
      method: 'POST',
      body: JSON.stringify({rows, appBaseUrl}),
    });
    setState((prev) => ({
      ...prev,
      staff: res.staffList,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Staff Excel uploaded: ${res.createdCount} added, ${res.updatedCount} updated`);
    return {
      createdCount: res.createdCount,
      updatedCount: res.updatedCount,
      emailDispatches: res.emailDispatches || [],
    };
  };

  const refreshEnquiries = useCallback(async () => {
    const canSeeCRM =
      role === 'super_admin' ||
      role === 'admin' ||
      role === 'principal' ||
      role === 'vice_principal' ||
      role === 'branch_head';
    if (!canSeeCRM) return;
    try {
      const rows = await apiRequest<Enquiry[]>('/admissions/enquiries');
      setState((prev) => ({...prev, enquiries: rows}));
    } catch {
      // Keep current list on transient background refresh failures
    }
  }, [role]);

  const addEnquiry = async (enqInput: Omit<Enquiry, 'id' | 'ownerId'>) => {
    const newEnq = await apiRequest<Enquiry>('/admissions/enquiries', {
      method: 'POST',
      body: JSON.stringify(enqInput),
    });
    setState((prev) => ({...prev, enquiries: [newEnq, ...prev.enquiries]}));
    showToast(`Enquiry saved for ${newEnq.childName}`);
  };

  const updateEnquiryStatus = async (enquiryId: string, status: EnquiryStatus) => {
    const updated = await apiRequest<Enquiry>(`/admissions/enquiries/${enquiryId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    });
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? updated : e)),
    }));
    showToast(`${updated.childName} updated to ${status}`);
  };

  const addEnquiryFollowUp: ERPContextValue['addEnquiryFollowUp'] = async (enquiryId, input) => {
    const res = await apiRequest<{enquiry: Enquiry; auditLog?: AuditLog}>(
      `/admissions/enquiries/${enquiryId}/follow-ups`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? res.enquiry : e)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Follow-up updated for ${res.enquiry.childName}`);
    return res.enquiry;
  };

  const deleteEnquiryFollowUp: ERPContextValue['deleteEnquiryFollowUp'] = async (
    enquiryId,
    followUpId,
  ) => {
    const res = await apiRequest<{enquiry: Enquiry; auditLog?: AuditLog}>(
      `/admissions/enquiries/${enquiryId}/follow-ups/${encodeURIComponent(followUpId)}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? res.enquiry : e)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Follow-up update removed for ${res.enquiry.childName}`);
    return res.enquiry;
  };

  const addStudent = async (
    studentInput: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>,
    sourceEnquiryId?: string,
  ): Promise<Student> => {
    const res = await apiRequest<{
      student: Student;
      convertedEnquiry?: Enquiry | null;
      auditLog?: AuditLog;
    }>('/students', {
      method: 'POST',
      body: JSON.stringify({...studentInput, sourceEnquiryId}),
    });
    setState((prev) => ({
      ...prev,
      students: [res.student, ...prev.students],
      enquiries: sourceEnquiryId
        ? prev.enquiries.map((e) =>
            e.id === sourceEnquiryId
              ? res.convertedEnquiry || {...e, status: 'Converted'}
              : e,
          )
        : prev.enquiries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.student.name} admitted (${res.student.admissionNo})`);
    return res.student;
  };

  const dryRunBulkStudents = async (
    rows: BulkStudentDryRunRowInput[],
  ): Promise<BulkStudentDryRunResponse> => {
    return apiRequest<BulkStudentDryRunResponse>('/students/bulk-dry-run', {
      method: 'POST',
      body: JSON.stringify({rows}),
    });
  };

  const bulkUploadStudents = async (
    rows: Array<{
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
      address?: string;
      bloodGroup?: string;
      medicalNotes?: string;
      annualFee?: number;
      discountAmount?: number;
      dueDate?: string;
    }>,
  ) => {
    const res = await apiRequest<{
      createdCount: number;
      students: Student[];
      auditLog?: AuditLog;
    }>('/students/bulk', {
      method: 'POST',
      body: JSON.stringify({rows}),
    });
    setState((prev) => ({
      ...prev,
      students: [...res.students, ...prev.students],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.createdCount} student(s) added from Excel`);
    return {
      createdCount: res.createdCount,
      students: res.students,
    };
  };

  const updateStudent = async (
    studentId: string,
    studentInput: Omit<Student, 'id' | 'ownerId' | 'admissionNo' | 'paidAmount'>,
  ): Promise<Student> => {
    const res = await apiRequest<{
      student: Student;
      auditLog?: AuditLog;
    }>(`/students/${studentId}`, {
      method: 'PATCH',
      body: JSON.stringify(studentInput),
    });
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? res.student : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated admission for ${res.student.name}`);
    return res.student;
  };

  const mergeUpdatedStudents = (prevStudents: Student[], updatedStudents?: Student[]): Student[] => {
    if (!updatedStudents || updatedStudents.length === 0) return prevStudents;
    const byId = new Map(updatedStudents.map((s) => [s.id, s]));
    return prevStudents.map((s) => byId.get(s.id) || s);
  };

  const updateStudentFee: ERPContextValue['updateStudentFee'] = async (studentId, input) => {
    const res = await apiRequest<{
      student: Student;
      auditLog?: AuditLog;
    }>(`/students/${studentId}/fee`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? res.student : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      `Fee updated for ${res.student.name} (${res.student.feeOverride ? 'Custom Override' : 'Class Structure Synced'})`,
    );
    return res.student;
  };

  const fetchStudentFeeDetails = useCallback(async (studentId: string) => {
    const res = await apiRequest<{
      student: Student;
      feeStructure: FeeStructure | null;
      feeHeads: FeeHead[];
      transactions: FeeTransaction[];
    }>(`/students/${encodeURIComponent(studentId)}/fees`);

    setState((prev) => {
      const nextStructures = res.feeStructure
        ? prev.feeStructures.some((f) => f.id === res.feeStructure!.id)
          ? prev.feeStructures.map((f) =>
              f.id === res.feeStructure!.id ? res.feeStructure! : f,
            )
          : [...prev.feeStructures, res.feeStructure]
        : prev.feeStructures;

      const otherTransactions = prev.transactions.filter((t) => t.studentId !== studentId);

      return {
        ...prev,
        students: prev.students.some((s) => s.id === res.student.id)
          ? prev.students.map((s) => (s.id === res.student.id ? res.student : s))
          : [res.student, ...prev.students],
        feeHeads: res.feeHeads.length > 0 ? res.feeHeads : prev.feeHeads,
        feeStructures: nextStructures,
        transactions: [...res.transactions, ...otherTransactions],
      };
    });
  }, []);

  const createDocumentRequirement: ERPContextValue['createDocumentRequirement'] = async (input) => {
    const res = await apiRequest<{
      requirement: StudentDocumentRequirement;
      auditLog?: AuditLog;
    }>('/students/document-requirements', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      documentRequirements: [...prev.documentRequirements, res.requirement],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Added document requirement "${res.requirement.name}"`);
    return res.requirement;
  };

  const updateDocumentRequirement: ERPContextValue['updateDocumentRequirement'] = async (
    reqId,
    input,
  ) => {
    const res = await apiRequest<{
      requirement: StudentDocumentRequirement;
      auditLog?: AuditLog;
    }>(`/students/document-requirements/${reqId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      documentRequirements: prev.documentRequirements.map((r) =>
        r.id === reqId ? res.requirement : r,
      ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated "${res.requirement.name}" requirement`);
    return res.requirement;
  };

  const deleteDocumentRequirement: ERPContextValue['deleteDocumentRequirement'] = async (reqId) => {
    const res = await apiRequest<{deletedId: string; auditLog?: AuditLog}>(
      `/students/document-requirements/${reqId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      documentRequirements: prev.documentRequirements.filter((r) => r.id !== reqId),
      studentDocuments: prev.studentDocuments.filter((d) => d.requirementId !== reqId),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Document requirement removed');
  };

  const uploadStudentDocument: ERPContextValue['uploadStudentDocument'] = async ({
    studentId,
    requirementId,
    fileName,
    dataUrl,
    mimeType,
    fileSize,
    remarks,
  }) => {
    const res = await apiRequest<{
      document: StudentDocumentRecord;
      auditLog?: AuditLog;
    }>(`/students/${studentId}/documents`, {
      method: 'POST',
      body: JSON.stringify({
        requirementId,
        fileName,
        dataUrl,
        mimeType,
        fileSize,
        remarks,
      }),
    });
    setState((prev) => {
      const idx = prev.studentDocuments.findIndex(
        (d) =>
          d.studentId === res.document.studentId &&
          d.requirementId === res.document.requirementId,
      );
      const nextDocs =
        idx >= 0
          ? prev.studentDocuments.map((d, i) => (i === idx ? res.document : d))
          : [res.document, ...prev.studentDocuments];
      return {
        ...prev,
        studentDocuments: nextDocs,
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    showToast(`Document "${res.document.fileName}" uploaded`);
    return res.document;
  };

  const deleteStudentDocument: ERPContextValue['deleteStudentDocument'] = async (
    studentId,
    docId,
  ) => {
    const res = await apiRequest<{deletedId: string; auditLog?: AuditLog}>(
      `/students/${studentId}/documents/${docId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      studentDocuments: prev.studentDocuments.filter((d) => d.id !== docId),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Uploaded document removed');
  };

  const updateStudentPhoto: ERPContextValue['updateStudentPhoto'] = async (
    studentId,
    dataUrl,
  ) => {
    const res = await apiRequest<{student: Student; auditLog?: AuditLog}>(
      `/students/${studentId}/photo`,
      {
        method: 'PATCH',
        body: JSON.stringify({dataUrl}),
      },
    );
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === res.student.id ? res.student : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(dataUrl ? 'Student photo updated' : 'Student photo removed');
    return res.student;
  };

  const updateParentProfile: ERPContextValue['updateParentProfile'] = async (
    studentId,
    input,
  ) => {
    const res = await apiRequest<{student: Student; auditLog?: AuditLog}>(
      `/students/${studentId}/parent-profile`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === res.student.id ? res.student : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Parent profile updated');
    return res.student;
  };

  const promoteStudent: ERPContextValue['promoteStudent'] = async (studentId, input) => {
    const res = await apiRequest<{
      student: Student;
      auditLog?: AuditLog;
    }>(`/students/${studentId}/promote`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    await refreshData();
    showToast(
      `Promoted ${res.student.name} to ${res.student.className} (AY ${res.student.academicYear || input.academicYear})`,
    );
    return res.student;
  };

  const fetchPromotableStudents: ERPContextValue['fetchPromotableStudents'] = async (
    sourceSession?: string,
  ) => {
    const query = sourceSession ? `?sourceSession=${encodeURIComponent(sourceSession)}` : '';
    return apiRequest<Student[]>(`/students/promotable${query}`);
  };

  const markAttendance = async ({
    student,
    date,
    status,
  }: {
    student: Student;
    date: string;
    status: AttendanceStatus;
  }) => {
    const updated = await apiRequest<AttendanceRecord>('/attendance/mark', {
      method: 'POST',
      body: JSON.stringify({studentId: student.id, date, status}),
    });
    setState((prev) => {
      const exists = prev.attendance.some((a) => a.studentId === student.id && a.date === date);
      const nextAttendance = exists
        ? prev.attendance.map((a) =>
            a.studentId === student.id && a.date === date ? updated : a,
          )
        : [...prev.attendance, updated];

      const recordedIdsForDate = new Set(
        nextAttendance.filter((a) => a.date === date).map((a) => a.studentId),
      );
      const defaultPresentClassmates: AttendanceRecord[] = prev.students
        .filter(
          (s) =>
            s.status === 'Active' &&
            s.id !== student.id &&
            s.branchId === student.branchId &&
            s.className === student.className &&
            (s.divisionName || '') === (student.divisionName || '') &&
            !recordedIdsForDate.has(s.id),
        )
        .map((s) => ({
          id: `att-${s.id}-${date}`,
          ownerId: s.ownerId,
          studentId: s.id,
          branchId: s.branchId,
          className: s.className,
          divisionName: s.divisionName,
          date,
          status: 'Present',
          markedBy: updated.markedBy,
        }));

      return {
        ...prev,
        attendance: [...nextAttendance, ...defaultPresentClassmates],
      };
    });
  };

  const logDaycareTime = async ({
    student,
    date,
    type,
  }: {
    student: Student;
    date: string;
    type: 'checkIn' | 'checkOut';
  }) => {
    const res = await apiRequest<{record: AttendanceRecord; time: string}>('/attendance/daycare', {
      method: 'POST',
      body: JSON.stringify({studentId: student.id, date, type}),
    });
    setState((prev) => {
      const exists = prev.attendance.some((a) => a.studentId === student.id && a.date === date);
      return {
        ...prev,
        attendance: exists
          ? prev.attendance.map((a) =>
              a.studentId === student.id && a.date === date ? res.record : a,
            )
          : [...prev.attendance, res.record],
      };
    });
    showToast(
      `${student.name} ${type === 'checkIn' ? 'checked in' : 'checked out'} at ${formatTime12(res.time)}`,
    );
  };

  const addTimetableSlots: ERPContextValue['addTimetableSlots'] = async (input) => {
    const res = await apiRequest<{entries: TimeTableEntry[]; auditLog?: AuditLog}>('/timetable', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: [...prev.timetableEntries, ...res.entries],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Added ${res.entries.length} timetable slot${res.entries.length === 1 ? '' : 's'}`);
    return res.entries;
  };

  const updateTimetableSlot: ERPContextValue['updateTimetableSlot'] = async (id, input) => {
    const res = await apiRequest<{entry: TimeTableEntry; auditLog?: AuditLog}>(`/timetable/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: prev.timetableEntries.map((item) => (item.id === id ? res.entry : item)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated "${res.entry.subjectName}" slot`);
    return res.entry;
  };

  const copyTimetableDay: ERPContextValue['copyTimetableDay'] = async (input) => {
    const res = await apiRequest<{
      entries: TimeTableEntry[];
      createdCount: number;
      skippedCount: number;
      auditLog?: AuditLog;
    }>('/timetable/copy-day', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: res.entries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      `Copied ${res.createdCount} slot${res.createdCount === 1 ? '' : 's'}${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}`,
    );
    return {createdCount: res.createdCount, skippedCount: res.skippedCount};
  };

  const bulkBuildTimetable: ERPContextValue['bulkBuildTimetable'] = async (input) => {
    const res = await apiRequest<{
      entries: TimeTableEntry[];
      createdCount: number;
      skippedCount: number;
      unassignedTeacherCount: number;
      auditLog?: AuditLog;
    }>('/timetable/bulk-build', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: res.entries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const notes: string[] = [];
    if (res.skippedCount > 0) notes.push(`${res.skippedCount} skipped`);
    if (res.unassignedTeacherCount > 0) {
      notes.push(`${res.unassignedTeacherCount} teacher conflict${res.unassignedTeacherCount === 1 ? '' : 's'} left unassigned`);
    }
    showToast(
      `Built ${res.createdCount} timetable slot${res.createdCount === 1 ? '' : 's'}${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`,
    );
    return {
      createdCount: res.createdCount,
      skippedCount: res.skippedCount,
      unassignedTeacherCount: res.unassignedTeacherCount,
    };
  };

  const copyTimetableFromClass: ERPContextValue['copyTimetableFromClass'] = async (input) => {
    const res = await apiRequest<{
      entries: TimeTableEntry[];
      createdCount: number;
      skippedCount: number;
      unassignedTeacherCount: number;
      auditLog?: AuditLog;
    }>('/timetable/copy-class', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: res.entries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const notes: string[] = [];
    if (res.skippedCount > 0) notes.push(`${res.skippedCount} skipped`);
    if (res.unassignedTeacherCount > 0) {
      notes.push(`${res.unassignedTeacherCount} teacher conflict${res.unassignedTeacherCount === 1 ? '' : 's'} left unassigned`);
    }
    showToast(
      `Copied ${res.createdCount} slot${res.createdCount === 1 ? '' : 's'} from ${input.sourceClassName}${input.sourceDivisionName ? ` (${input.sourceDivisionName})` : ''}${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`,
    );
    return {
      createdCount: res.createdCount,
      skippedCount: res.skippedCount,
      unassignedTeacherCount: res.unassignedTeacherCount,
    };
  };

  const clearTimetable: ERPContextValue['clearTimetable'] = async (input) => {
    const res = await apiRequest<{
      entries: TimeTableEntry[];
      deletedCount: number;
      auditLog?: AuditLog;
    }>('/timetable/clear', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: res.entries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Cleared ${res.deletedCount} slot${res.deletedCount === 1 ? '' : 's'}`);
    return res.deletedCount;
  };

  const deleteTimetableSlot: ERPContextValue['deleteTimetableSlot'] = async (id) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/timetable/${id}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      timetableEntries: prev.timetableEntries.filter((item) => item.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Time table slot removed');
  };

  const addFeeHead: ERPContextValue['addFeeHead'] = async (input) => {
    const res = await apiRequest<{feeHead: FeeHead; auditLog?: AuditLog}>('/fees/heads', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      feeHeads: [...prev.feeHeads, res.feeHead],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Fee head "${res.feeHead.name}" added`);
    return res.feeHead;
  };

  const updateFeeHead: ERPContextValue['updateFeeHead'] = async (id, input) => {
    const res = await apiRequest<{
      feeHead: FeeHead;
      updatedStudents?: Student[];
      auditLog?: AuditLog;
    }>(`/fees/heads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      feeHeads: prev.feeHeads.map((h) => (h.id === id ? res.feeHead : h)),
      students: mergeUpdatedStudents(prev.students, res.updatedStudents),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const syncNote =
      res.updatedStudents && res.updatedStudents.length > 0
        ? ` · synced ${res.updatedStudents.length} tagged student(s)`
        : '';
    showToast(`Fee head "${res.feeHead.name}" updated${syncNote}`);
    return res.feeHead;
  };

  const updateFeeStructure: ERPContextValue['updateFeeStructure'] = async (structure) => {
    const res = await apiRequest<{
      structure: FeeStructure;
      updatedStudents?: Student[];
      auditLog?: AuditLog;
    }>('/fees/structures', {
      method: 'PUT',
      body: JSON.stringify(structure),
    });
    setState((prev) => {
      const exists = prev.feeStructures.some((f) => f.id === res.structure.id);
      return {
        ...prev,
        feeStructures: exists
          ? prev.feeStructures.map((f) => (f.id === res.structure.id ? res.structure : f))
          : [...prev.feeStructures, res.structure],
        students: mergeUpdatedStudents(prev.students, res.updatedStudents),
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    const syncNote =
      res.updatedStudents && res.updatedStudents.length > 0
        ? ` · synced ${res.updatedStudents.length} student(s)`
        : '';
    showToast(`Fee structure saved for ${res.structure.className}${syncNote}`);
    return res.structure;
  };

  const deleteFeeStructure: ERPContextValue['deleteFeeStructure'] = async (structureId) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/fees/structures/${structureId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      feeStructures: prev.feeStructures.filter((f) => f.id !== res.id),
      students: prev.students.map((s) =>
        s.feeStructureId === res.id ? {...s, feeStructureId: null} : s,
      ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Fee structure removed');
  };

  const applyFeeTransactionResult = (
    res: {
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number};
      issuedCoupons?: StoreCoupon[];
      auditLog?: AuditLog | null;
    },
    toastPrefix?: string,
  ): FeeTransaction => {
    const targetStu = state.students.find((s) => s.id === res.studentUpdate.id);
    const issued = res.issuedCoupons || [];
    setState((prev) => {
      const nextCoupons = [...prev.storeCoupons];
      for (const cpn of issued) {
        const idx = nextCoupons.findIndex((c) => c.id === cpn.id);
        if (idx >= 0) nextCoupons[idx] = cpn;
        else nextCoupons.unshift(cpn);
      }
      return {
        ...prev,
        transactions: [res.transaction, ...prev.transactions],
        students: prev.students.map((s) =>
          s.id === res.studentUpdate.id
            ? {
                ...s,
                paidAmount: res.studentUpdate.paidAmount,
                discountAmount: res.studentUpdate.discountAmount,
              }
            : s,
        ),
        storeCoupons: nextCoupons,
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    const cpnSuffix =
      issued.length > 0 ? ` · ${issued.length} store coupon${issued.length === 1 ? '' : 's'} generated` : '';
    showToast(
      `${toastPrefix || ''}Receipt ${res.transaction.receiptNo} generated & forwarded to ${targetStu?.parentName || 'parent'}${cpnSuffix}`,
    );
    return res.transaction;
  };

  const collectFeePayment = async (params: {
    studentId: string;
    amount: number;
    discount: number;
    paymentMode: PaymentMode;
    feeHead: string;
    feeHeads?: string[];
    headAllocations?: Record<string, number>;
    remarks: string;
    screenshotUrl?: string | null;
  }): Promise<FeeTransaction | null> => {
    const res = await apiRequest<{
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number};
      issuedCoupons?: StoreCoupon[];
      auditLog?: AuditLog | null;
    }>('/fees/payments', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return applyFeeTransactionResult(res);
  };

  const payOnlineFeeGateway = async (params: {
    studentId: string;
    amount: number;
    feeHead: string;
    feeHeads?: string[];
    headAllocations?: Record<string, number>;
    gatewayChannel: 'UPI' | 'Card' | 'Net Banking';
    gatewayReference?: string;
  }): Promise<FeeTransaction | null> => {
    const res = await apiRequest<{
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number};
      issuedCoupons?: StoreCoupon[];
      auditLog?: AuditLog | null;
    }>('/fees/online-payment', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return applyFeeTransactionResult(res, 'Online payment confirmed · ');
  };

  const requestOrApproveReceiptCancel = async (txId: string, reason?: string) => {
    const trimmedReason = reason?.trim();
    const res = await apiRequest<{
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number} | null;
      auditLog?: AuditLog;
    }>(`/fees/transactions/${txId}/cancel`, {
      method: 'POST',
      body: JSON.stringify(trimmedReason ? {reason: trimmedReason} : {}),
    });

    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === txId ? res.transaction : t)),
      students: res.studentUpdate
        ? prev.students.map((s) =>
            s.id === res.studentUpdate!.id
              ? {
                  ...s,
                  paidAmount: res.studentUpdate!.paidAmount,
                  discountAmount: res.studentUpdate!.discountAmount,
                }
              : s,
          )
        : prev.students,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      res.transaction.status === 'Cancelled'
        ? `Receipt ${res.transaction.receiptNo} cancelled`
        : 'Cancel request sent to Super Admin',
    );
    if (res.transaction.status === 'Cancelled') {
      void refreshData();
    }
  };

  const rejectReceiptCancel = async (txId: string, reason?: string) => {
    const res = await apiRequest<{
      transaction: FeeTransaction;
      auditLog?: AuditLog;
    }>(`/fees/transactions/${txId}/reject-cancel`, {
      method: 'POST',
      body: JSON.stringify({reason}),
    });
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === txId ? res.transaction : t)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Cancellation request for ${res.transaction.receiptNo} rejected`);
  };

  const addDiaryEntry: ERPContextValue['addDiaryEntry'] = async (entryInput) => {
    const entry = await apiRequest<DiaryEntry>('/diary/entries', {
      method: 'POST',
      body: JSON.stringify(entryInput),
    });
    setState((prev) => ({...prev, diaryEntries: [entry, ...prev.diaryEntries]}));
    showToast('Study note saved');
  };

  const addCircular = async (
    circularInput: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>,
  ) => {
    const circular = await apiRequest<Circular>('/diary/circulars', {
      method: 'POST',
      body: JSON.stringify(circularInput),
    });
    setState((prev) => ({...prev, circulars: [circular, ...prev.circulars]}));
    showToast(
      circular.audience === 'staff_only'
        ? 'Notice sent to staff & admins'
        : 'Notice sent successfully',
    );
  };

  const addSchoolActivity: ERPContextValue['addSchoolActivity'] = async (activityInput) => {
    const activity = await apiRequest<SchoolActivity>('/diary/activities', {
      method: 'POST',
      body: JSON.stringify(activityInput),
    });
    setState((prev) => ({...prev, schoolActivities: [activity, ...prev.schoolActivities]}));
    showToast('Activity posted');
  };

  const deleteSchoolActivity = async (activityId: string) => {
    await apiRequest<{id: string}>(`/diary/activities/${activityId}`, {method: 'DELETE'});
    setState((prev) => ({
      ...prev,
      schoolActivities: prev.schoolActivities.filter((a) => a.id !== activityId),
    }));
    showToast('Activity deleted');
  };

  const updateStaffAttendance = async (staffId: string, todayStatus: StaffAttendanceStatus) => {
    const updated = await apiRequest<StaffMember>(`/operations/staff/${staffId}/attendance`, {
      method: 'PATCH',
      body: JSON.stringify({todayStatus}),
    });
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
    }));
  };

  const updateStaffLeave = async (
    staffId: string,
    decision: 'Approved' | 'Rejected',
    reason?: string,
  ) => {
    const res = await apiRequest<{staff: StaffMember; auditLog?: AuditLog}>(
      `/operations/staff/${staffId}/leave`,
      {
        method: 'PATCH',
        body: JSON.stringify({decision, reason}),
      },
    );
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? res.staff : s)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.staff.name}'s leave ${decision.toLowerCase()}`);
  };

  const addExpense = async (
    expInput: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'> & {
      billDataUrl?: string | null;
    },
  ) => {
    const res = await apiRequest<{expense: Expense; auditLog?: AuditLog | null}>(
      '/operations/expenses',
      {
        method: 'POST',
        body: JSON.stringify(expInput),
      },
    );
    setState((prev) => ({
      ...prev,
      expenses: [res.expense, ...prev.expenses],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const needsApproval =
      role !== 'owner' &&
      role !== 'super_admin' &&
      expInput.amount > EXPENSE_APPROVAL_THRESHOLD;
    showToast(needsApproval ? 'Expense sent to Super Admin for approval' : 'Expense saved');
  };

  const updateExpense = async (
    expenseId: string,
    expInput: Partial<Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>> & {
      billDataUrl?: string | null;
    },
  ) => {
    const res = await apiRequest<{expense: Expense; auditLog?: AuditLog | null}>(
      `/operations/expenses/${expenseId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(expInput),
      },
    );
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? res.expense : e)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Expense updated');
  };

  const decideExpenseApproval = async (
    expenseId: string,
    decision: 'Approved' | 'Rejected',
    reason?: string,
  ) => {
    const res = await apiRequest<{expense: Expense; auditLog?: AuditLog}>(
      `/operations/expenses/${expenseId}/decision`,
      {
        method: 'PATCH',
        body: JSON.stringify({decision, reason}),
      },
    );
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? res.expense : e)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Expense ${decision.toLowerCase()}`);
  };

  const decideStaffRegularization = async (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string,
  ) => {
    const res = await apiRequest<{
      request: StaffAttendanceRegularizationRequest;
      auditLog?: AuditLog;
    }>(`/attendance/staff/regularizations/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify({decision, reviewNote: reviewNote || ''}),
    });
    setState((prev) => ({
      ...prev,
      staffRegularizations: prev.staffRegularizations.map((r) =>
        r.id === requestId ? res.request : r,
      ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Attendance regularisation ${decision.toLowerCase()}`);
  };

  const deleteExpense = async (expenseId: string) => {
    const res = await apiRequest<{deletedId: string; auditLog?: AuditLog}>(
      `/operations/expenses/${expenseId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Expense deleted');
  };

  const adjustInventoryStock = async (itemId: string, delta: number) => {
    const updated = await apiRequest<InventoryItem>(`/operations/inventory/${itemId}/adjust`, {
      method: 'PATCH',
      body: JSON.stringify({delta}),
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === itemId ? updated : i)),
    }));
  };

  const addInventoryItem: ERPContextValue['addInventoryItem'] = async (itemInput) => {
    const item = await apiRequest<InventoryItem>('/operations/inventory', {
      method: 'POST',
      body: JSON.stringify(itemInput),
    });
    setState((prev) => ({...prev, inventory: [item, ...prev.inventory]}));
    showToast(`${item.itemName} added to Main Store`);
  };

  const updateInventoryPrice: ERPContextValue['updateInventoryPrice'] = async (
    itemId,
    unitPrice,
  ) => {
    const res = await apiRequest<{
      item: InventoryItem;
      updatedItems: InventoryItem[];
      auditLog?: AuditLog;
    }>(`/operations/inventory/${encodeURIComponent(itemId)}/price`, {
      method: 'PATCH',
      body: JSON.stringify({unitPrice}),
    });
    const byId = new Map(res.updatedItems.map((i) => [i.id, i]));
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => byId.get(i.id) || i),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Updated cost for ${res.item.itemName}`);
    return res.item;
  };

  const fetchStoreCatalog: ERPContextValue['fetchStoreCatalog'] = async () => {
    return apiRequest<StoreCatalogItem[]>('/operations/store-coupons/catalog');
  };

  const purchaseStoreItems: ERPContextValue['purchaseStoreItems'] = async (input) => {
    const res = await apiRequest<{
      purchase: StorePurchaseReceipt;
      coupons: StoreCoupon[];
      auditLog?: AuditLog;
    }>('/operations/store-coupons/purchase', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => {
      const newIds = new Set(res.coupons.map((c) => c.id));
      return {
        ...prev,
        storeCoupons: [
          ...res.coupons,
          ...prev.storeCoupons.filter((c) => !newIds.has(c.id)),
        ],
        storePurchases: [
          res.purchase,
          ...prev.storePurchases.filter((p) => p.id !== res.purchase.id),
        ],
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    const isCod = input.paymentMode === 'Cash on Delivery';
    showToast(
      isCod
        ? `COD order placed! ${res.coupons.length} cash coupon${res.coupons.length === 1 ? '' : 's'} ready.`
        : `${res.coupons.length} store coupon${res.coupons.length === 1 ? '' : 's'} ready · Receipt sent!`,
    );
    return {purchase: res.purchase, coupons: res.coupons};
  };

  const lookupStoreCoupon: ERPContextValue['lookupStoreCoupon'] = async (code) => {
    return apiRequest<{
      coupon: StoreCoupon;
      defaultBranchId: string | null;
      stockLocations: StoreCouponStockLocation[];
    }>(`/operations/store-coupons/lookup?code=${encodeURIComponent(code.trim())}`);
  };

  const redeemStoreCoupon: ERPContextValue['redeemStoreCoupon'] = async (input) => {
    const res = await apiRequest<{
      coupon: StoreCoupon;
      item: InventoryItem;
      purchase?: StorePurchaseReceipt | null;
      auditLog?: AuditLog;
    }>('/operations/store-coupons/redeem', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === res.item.id ? res.item : i)),
      storeCoupons: prev.storeCoupons.some((c) => c.id === res.coupon.id)
        ? prev.storeCoupons.map((c) => (c.id === res.coupon.id ? res.coupon : c))
        : [res.coupon, ...prev.storeCoupons],
      storePurchases: res.purchase
        ? prev.storePurchases.some((p) => p.id === res.purchase!.id)
          ? prev.storePurchases.map((p) => (p.id === res.purchase!.id ? res.purchase! : p))
          : [res.purchase, ...prev.storePurchases]
        : prev.storePurchases,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      input.cashCollected
        ? `Cash collected & ${res.coupon.quantity} × ${res.coupon.feeHeadName} delivered · Receipt sent!`
        : `Delivered ${res.coupon.quantity} × ${res.coupon.feeHeadName} to ${res.coupon.studentName}`,
    );
    return {coupon: res.coupon, item: res.item, purchase: res.purchase};
  };

  const requestCouponFeeTransfer: ERPContextValue['requestCouponFeeTransfer'] = async (
    couponId,
    reason,
  ) => {
    const res = await apiRequest<{
      transferRequest: CouponFeeTransferRequest;
      auditLog?: AuditLog;
    }>(`/operations/store-coupons/${encodeURIComponent(couponId)}/transfer-to-fee`, {
      method: 'POST',
      body: JSON.stringify({reason: reason || ''}),
    });
    setState((prev) => ({
      ...prev,
      couponTransferRequests: [res.transferRequest, ...prev.couponTransferRequests],
      storeCoupons: prev.storeCoupons.map((c) =>
        c.id === couponId
          ? {
              ...c,
              pendingTransferRequestId: res.transferRequest.id,
              latestTransferStatus: 'Pending',
              hasPendingTransfer: true,
            }
          : c,
      ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Transfer to Academic Fee request submitted');
    return res.transferRequest;
  };

  const decideCouponFeeTransfer: ERPContextValue['decideCouponFeeTransfer'] = async (
    requestId,
    decision,
    reviewNote,
  ) => {
    const res = await apiRequest<{
      transferRequest: CouponFeeTransferRequest;
      coupon: StoreCoupon;
      transaction: FeeTransaction | null;
      studentUpdate: {
        id: string;
        discountAmount: number;
        feeHeadDiscounts?: Record<string, FeeHeadDiscount>;
      } | null;
      auditLog?: AuditLog;
    }>(`/operations/store-coupons/transfer-requests/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({decision, reviewNote: reviewNote || ''}),
    });
    setState((prev) => ({
      ...prev,
      couponTransferRequests: prev.couponTransferRequests.map((r) =>
        r.id === res.transferRequest.id ? res.transferRequest : r,
      ),
      storeCoupons: prev.storeCoupons.map((c) =>
        c.id === res.coupon.id ? res.coupon : c,
      ),
      transactions: res.transaction
        ? [res.transaction, ...prev.transactions]
        : prev.transactions,
      students: res.studentUpdate
        ? prev.students.map((s) =>
            s.id === res.studentUpdate!.id
              ? {
                  ...s,
                  discountAmount: res.studentUpdate!.discountAmount,
                  feeHeadDiscounts: res.studentUpdate!.feeHeadDiscounts ?? s.feeHeadDiscounts,
                }
              : s,
          )
        : prev.students,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      decision === 'Approved'
        ? `Approved · ${res.transferRequest.feeHeadName} credited to Academic Fee`
        : 'Coupon transfer request rejected',
    );
    return res.transferRequest;
  };

  const addInventoryStock = async (
    itemId: string,
    quantity: number,
    note?: string,
    sizeLabel?: string,
  ) => {
    const res = await apiRequest<{
      item: InventoryItem;
      movement: InventoryMovement;
      auditLog?: AuditLog;
    }>(`/operations/inventory/${itemId}/add`, {
      method: 'POST',
      body: JSON.stringify({quantity, note: note || '', sizeLabel: sizeLabel || ''}),
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === itemId ? res.item : i)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Added ${quantity} × ${res.item.itemName}`);
    return {item: res.item, movement: res.movement};
  };

  const issueInventoryToStudent = async (
    itemId: string,
    input: {
      studentId: string;
      quantity: number;
      sizeLabel?: string;
      issuedDate?: string;
      note?: string;
    },
  ) => {
    const res = await apiRequest<{
      item: InventoryItem;
      issue: InventoryStudentIssue;
      movement: InventoryMovement;
      auditLog?: AuditLog;
    }>(`/operations/inventory/${itemId}/issue`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === itemId ? res.item : i)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      `Provided ${res.issue.quantity} × ${res.item.itemName} to ${res.issue.studentName}`,
    );
    return {item: res.item, issue: res.issue, movement: res.movement};
  };

  const transferInventoryStock = async (input: {
    sourceItemId: string;
    toBranchId: string;
    quantity: number;
    sizeLabel?: string;
    note?: string;
  }) => {
    const res = await apiRequest<{
      sourceItem: InventoryItem;
      transfer: InventoryTransfer;
      auditLog?: AuditLog;
    }>('/operations/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === res.sourceItem.id ? res.sourceItem : i)),
      inventoryTransfers: [res.transfer, ...prev.inventoryTransfers],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      `Sent ${res.transfer.quantity} × ${res.transfer.itemName} to ${res.transfer.toBranchName} — awaiting verification`,
    );
    return res.transfer;
  };

  const verifyInventoryTransfer = async (transferId: string, note?: string) => {
    const res = await apiRequest<{
      targetItem: InventoryItem;
      transfer: InventoryTransfer;
      auditLog?: AuditLog;
    }>(`/operations/inventory/transfers/${transferId}/verify`, {
      method: 'POST',
      body: JSON.stringify({note: note || ''}),
    });
    setState((prev) => {
      const targetExists = prev.inventory.some((i) => i.id === res.targetItem.id);
      const nextInventory = targetExists
        ? prev.inventory.map((i) => (i.id === res.targetItem.id ? res.targetItem : i))
        : [res.targetItem, ...prev.inventory];
      return {
        ...prev,
        inventory: nextInventory,
        inventoryTransfers: prev.inventoryTransfers.map((t) =>
          t.id === res.transfer.id ? res.transfer : t,
        ),
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    showToast(
      `Verified & collected ${res.transfer.quantity} × ${res.transfer.itemName} into ${res.transfer.toBranchName}`,
    );
    return res.transfer;
  };

  const rejectInventoryTransfer = async (transferId: string, reason: string) => {
    const res = await apiRequest<{
      sourceItem: InventoryItem;
      transfer: InventoryTransfer;
      auditLog?: AuditLog;
    }>(`/operations/inventory/transfers/${transferId}/reject`, {
      method: 'POST',
      body: JSON.stringify({reason}),
    });
    setState((prev) => {
      const sourceExists = prev.inventory.some((i) => i.id === res.sourceItem.id);
      const nextInventory = sourceExists
        ? prev.inventory.map((i) => (i.id === res.sourceItem.id ? res.sourceItem : i))
        : [res.sourceItem, ...prev.inventory];
      return {
        ...prev,
        inventory: nextInventory,
        inventoryTransfers: prev.inventoryTransfers.map((t) =>
          t.id === res.transfer.id ? res.transfer : t,
        ),
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    showToast(
      `Rejected transfer of ${res.transfer.quantity} × ${res.transfer.itemName} — returned to ${res.transfer.fromBranchName || 'sender'}`,
    );
    return res.transfer;
  };

  const deleteAcademicSession = async (sessionId: string) => {
    const res = await apiRequest<{
      id: string;
      promotedSessionId?: string | null;
      auditLog?: AuditLog;
    }>(`/sessions/${sessionId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      academicSessions: prev.academicSessions
        .filter((s) => s.id !== res.id)
        .map((s) =>
          res.promotedSessionId && s.id === res.promotedSessionId ? {...s, isActive: true} : s,
        ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Academic session deleted');
  };

  const deleteBranch = async (branchId: string) => {
    await apiRequest<{id: string; auditLog?: AuditLog}>(`/branches/${branchId}`, {
      method: 'DELETE',
    });
    await refreshData();
    showToast('Branch deleted');
  };

  const deleteDivision = async (divisionId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(
      `/branches/divisions/${divisionId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      divisions: prev.divisions.filter((d) => d.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Class deleted');
  };

  const deleteSubject = async (subjectId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(
      `/branches/subjects/${subjectId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Subject deleted');
  };

  const deleteFeeHead = async (headId: string) => {
    const res = await apiRequest<{
      id: string;
      updatedStudents?: Student[];
      auditLog?: AuditLog;
    }>(`/fees/heads/${headId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      feeHeads: prev.feeHeads.filter((h) => h.id !== res.id),
      feeStructures: prev.feeStructures.map((fs) => {
        if (!fs.headAmounts || !(res.id in fs.headAmounts)) return fs;
        const nextAmounts = {...fs.headAmounts};
        delete nextAmounts[res.id];
        return {...fs, headAmounts: nextAmounts};
      }),
      students: mergeUpdatedStudents(prev.students, res.updatedStudents),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const syncNote =
      res.updatedStudents && res.updatedStudents.length > 0
        ? ` · synced ${res.updatedStudents.length} tagged student(s)`
        : '';
    showToast(`Fee head deleted${syncNote}`);
  };

  const deleteStaffMember = async (staffId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(
      `/operations/staff/${staffId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      staff: prev.staff.filter((s) => s.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Staff member removed');
  };

  const deleteEnquiry = async (enquiryId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(
      `/admissions/enquiries/${enquiryId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.filter((e) => e.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Enquiry deleted');
  };

  const shiftStudentsBranch: ERPContextValue['shiftStudentsBranch'] = async (input) => {
    const res = await apiRequest<{
      students: Student[];
      shiftedCount: number;
      skippedCount: number;
      targetBranchId: string;
      targetBranchName: string;
      shiftedDaycareIds: string[];
      auditLog?: AuditLog;
    }>('/students/shift-branch', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const shiftedMap = new Map(res.students.map((s) => [s.id, s]));
    const shiftedDaycareSet = new Set(res.shiftedDaycareIds || []);
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => shiftedMap.get(s.id) || s),
      daycareChildren:
        shiftedDaycareSet.size > 0
          ? prev.daycareChildren.map((dc) =>
              shiftedDaycareSet.has(dc.id)
                ? {...dc, branchId: res.targetBranchId}
                : dc,
            )
          : prev.daycareChildren,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    const skippedSuffix =
      res.skippedCount > 0 ? ` (${res.skippedCount} already in branch skipped)` : '';
    showToast(
      `Shifted ${res.shiftedCount} student${res.shiftedCount === 1 ? '' : 's'} to ${res.targetBranchName}${skippedSuffix}`,
    );
    return {
      students: res.students,
      shiftedCount: res.shiftedCount,
      skippedCount: res.skippedCount,
      targetBranchId: res.targetBranchId,
      targetBranchName: res.targetBranchName,
      shiftedDaycareIds: res.shiftedDaycareIds || [],
    };
  };

  const deleteStudent = async (studentId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/students/${studentId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Student removed');
  };

  const deleteDiaryEntry = async (entryId: string) => {
    await apiRequest<{id: string}>(`/diary/entries/${entryId}`, {method: 'DELETE'});
    setState((prev) => ({
      ...prev,
      diaryEntries: prev.diaryEntries.filter((d) => d.id !== entryId),
    }));
    showToast('Study note deleted');
  };

  const deleteCircular = async (circularId: string) => {
    await apiRequest<{id: string}>(`/diary/circulars/${circularId}`, {method: 'DELETE'});
    setState((prev) => ({
      ...prev,
      circulars: prev.circulars.filter((c) => c.id !== circularId),
    }));
    showToast('Notice deleted');
  };

  const deleteInventoryItem = async (itemId: string) => {
    await apiRequest<{id: string}>(`/operations/inventory/${itemId}`, {method: 'DELETE'});
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== itemId),
    }));
    showToast('Store item deleted');
  };

  const deleteDaycareChild = async (childId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/daycare/children/${childId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.filter((c) => c.id !== res.id),
      daycarePayments: prev.daycarePayments.filter((p) => p.childId !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Daycare child deleted');
  };

  const admitDaycareChild = async (input: {
    childName: string;
    dob: string;
    branchId: string;
    parentName: string;
    parentPhone: string;
    parentEmail?: string;
    parentOccupation?: string;
    studentId?: string | null;
    emergencyContact?: string;
    medicalNotes?: string;
    photoUrl?: string | null;
    bloodGroup?: string;
    scheduledInTime: string;
    scheduledOutTime: string;
    daysOfWeek?: DaycareWeekday[];
    billingType: DaycareBillingType;
    hourlyRate?: number;
    monthlyFee?: number;
    estimatedHours?: number;
    billingMonth?: string;
    dueDate?: string;
  }) => {
    const res = await apiRequest<{child: DaycareChild; auditLog: AuditLog}>('/daycare/children', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: [res.child, ...prev.daycareChildren],
      auditLogs: [res.auditLog, ...prev.auditLogs],
    }));
    showToast(`${res.child.childName} admitted to Daycare (${res.child.enrollmentNo})`);
    return res.child;
  };

  const updateDaycareChild = async (
    childId: string,
    input: {
      childName: string;
      dob: string;
      branchId: string;
      parentName: string;
      parentPhone: string;
      parentEmail?: string;
      parentOccupation?: string;
      emergencyContact?: string;
      medicalNotes?: string;
      photoUrl?: string | null;
      bloodGroup?: string;
      scheduledInTime: string;
      scheduledOutTime: string;
      daysOfWeek?: DaycareWeekday[];
      billingType: DaycareBillingType;
      hourlyRate: number;
      monthlyFee: number;
      hoursBilled?: number;
      totalBilled?: number;
      billingMonth: string;
      dueDate: string;
      status: 'Active' | 'Inactive';
    },
  ) => {
    const res = await apiRequest<{child: DaycareChild; auditLog: AuditLog}>(
      `/daycare/children/${childId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) => (c.id === childId ? res.child : c)),
      auditLogs: [res.auditLog, ...prev.auditLogs],
    }));
    showToast(`Saved Daycare changes for ${res.child.childName}`);
    return res.child;
  };

  const regenerateDaycareGatePass = async (childId: string) => {
    const res = await apiRequest<{child: DaycareChild; auditLog: AuditLog}>(
      `/daycare/children/${childId}/regenerate-gate-pass`,
      {method: 'POST'},
    );
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) => (c.id === childId ? res.child : c)),
      auditLogs: [res.auditLog, ...prev.auditLogs],
    }));
    showToast(`Gate Pass QR regenerated for ${res.child.childName}`);
    return res.child;
  };

  const collectDaycarePayment = async (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    paymentMode: 'Cash' | 'Cheque';
    periodLabel: string;
    remarks?: string;
  }) => {
    const res = await apiRequest<{
      payment: DaycarePayment;
      child: DaycareChild;
      auditLog: AuditLog;
    }>('/daycare/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) =>
        c.id === input.childId ? res.child : c,
      ),
      daycarePayments: [res.payment, ...prev.daycarePayments],
      auditLogs: [res.auditLog, ...prev.auditLogs],
    }));
    showToast(`Daycare receipt ${res.payment.receiptNo} saved`);
    return res.payment;
  };

  const payDaycareOnlineGateway = async (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    gatewayChannel: 'UPI' | 'Card' | 'Net Banking';
    periodLabel: string;
    gatewayReference?: string;
  }) => {
    const res = await apiRequest<{
      payment: DaycarePayment;
      child: DaycareChild;
      auditLog: AuditLog;
    }>('/daycare/payments/online', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) =>
        c.id === input.childId ? res.child : c,
      ),
      daycarePayments: [res.payment, ...prev.daycarePayments],
      auditLogs: [res.auditLog, ...prev.auditLogs],
    }));
    showToast(`Dummy online payment confirmed (${res.payment.receiptNo})`);
    return res.payment;
  };

  const saveDaycareAttendance = async (input: {
    childId: string;
    date: string;
    status: 'Present' | 'Absent';
    inTime?: string | null;
    outTime?: string | null;
    notes?: string;
  }) => {
    const res = await apiRequest<{
      log: DaycareAttendanceLog;
      child: DaycareChild;
      auditLog?: AuditLog;
    }>('/daycare/attendance', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) =>
        c.id === res.child.id ? res.child : c,
      ),
      daycareAttendance: [
        res.log,
        ...prev.daycareAttendance.filter(
          (a) => !(a.childId === res.log.childId && a.date === res.log.date),
        ),
      ],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      res.log.status === 'Absent'
        ? `${res.child.childName} marked Absent (${res.log.date})`
        : res.log.outTime
          ? `${res.child.childName}: ${res.log.durationHours} hrs logged`
          : `${res.child.childName} In Time saved`,
    );
    return {log: res.log, child: res.child};
  };

  const scanDaycareGatePass = async (input: {
    qrPayload: string;
    mode?: 'auto' | 'in' | 'out';
    date?: string;
    time?: string;
    notes?: string;
  }) => {
    const res = await apiRequest<{
      action: 'checkIn' | 'checkOut';
      log: DaycareAttendanceLog;
      child: DaycareChild;
      auditLog?: AuditLog;
    }>('/daycare/attendance/scan', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      daycareChildren: prev.daycareChildren.map((c) =>
        c.id === res.child.id ? res.child : c,
      ),
      daycareAttendance: [
        res.log,
        ...prev.daycareAttendance.filter(
          (a) => !(a.childId === res.log.childId && a.date === res.log.date),
        ),
      ],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(
      res.action === 'checkIn'
        ? `Gate Pass Checked In: ${res.child.childName} (${res.log.inTime || ''})`
        : `Gate Pass Checked Out: ${res.child.childName} (${res.log.durationHours} hrs)`,
    );
    return {action: res.action, log: res.log, child: res.child};
  };

  const deleteDaycareAttendance = async (logId: string) => {
    const res = await apiRequest<{id: string; child: DaycareChild | null}>(
      `/daycare/attendance/${logId}`,
      {method: 'DELETE'},
    );
    setState((prev) => ({
      ...prev,
      daycareAttendance: prev.daycareAttendance.filter((a) => a.id !== res.id),
      daycareChildren: res.child
        ? prev.daycareChildren.map((c) => (c.id === res.child!.id ? res.child! : c))
        : prev.daycareChildren,
    }));
    showToast('Daycare attendance entry cleared');
  };

  const value: ERPContextValue = {
    ...state,
    loading,
    error,
    profile,
    isLoggedOut,
    login,
    logout,
    updateProfile,
    baseRole,
    isSuperAdminViewingOwner: baseRole === 'super_admin' && isSuperAdminViewingOwner,
    enterOwnerView,
    exitOwnerView,
    fetchOwnerProfile,
    updateOwnerProfile,
    role,
    roles,
    hasRole,
    setRole,
    branchHeadAlsoTeacher,
    setBranchHeadAlsoTeacher,
    branchHeadClassName,
    setBranchHeadClassName,
    branchHeadDivisionName,
    setBranchHeadDivisionName,
    selectedBranchId,
    setSelectedBranchId,
    selectedSetupBranchId,
    setSelectedSetupBranchId,
    branchHeadBranchId,
    setBranchHeadBranchId,
    teacherScope,
    parentStudentId,
    setParentStudentId,
    selectedSessionName,
    setSelectedSessionName,
    globalActiveSession,
    viewingSession,
    accessibleSessionNames,
    isViewingPreviousSession,
    toastMessage,
    showToast,
    refreshData,
    resetDemoData,
    getBranchName,
    addAcademicSession,
    updateAcademicSession,
    activateAcademicSession,
    deleteAcademicSession,
    addBranch,
    updateBranch,
    toggleBranchStatus,
    toggleBranchDaycare,
    regenerateBranchAttendanceQr,
    updateBranchAttendanceGeolocation,
    deleteBranch,
    addDivision,
    updateDivision,
    deleteDivision,
    addSubject,
    updateSubject,
    assignSubjectClasses,
    deleteSubject,
    addStaffMember,
    updateStaffProfile,
    updateStaffAccess,
    updateStaffSalary,
    fetchSalaryReport,
    updateStaffRoles,
    resendStaffCredentials,
    deleteStaffMember,
    bulkUploadStaff,
    refreshEnquiries,
    addEnquiry,
    updateEnquiryStatus,
    deleteEnquiry,
    addEnquiryFollowUp,
    deleteEnquiryFollowUp,
    addStudent,
    dryRunBulkStudents,
    bulkUploadStudents,
    updateStudent,
    updateStudentFee,
    fetchStudentFeeDetails,
    updateStudentPhoto,
    updateParentProfile,
    promoteStudent,
    shiftStudentsBranch,
    fetchPromotableStudents,
    deleteStudent,
    createDocumentRequirement,
    updateDocumentRequirement,
    deleteDocumentRequirement,
    uploadStudentDocument,
    deleteStudentDocument,
    markAttendance,
    logDaycareTime,
    addFeeHead,
    updateFeeHead,
    deleteFeeHead,
    updateFeeStructure,
    deleteFeeStructure,
    collectFeePayment,
    payOnlineFeeGateway,
    requestOrApproveReceiptCancel,
    rejectReceiptCancel,
    addDiaryEntry,
    deleteDiaryEntry,
    addCircular,
    deleteCircular,
    addSchoolActivity,
    deleteSchoolActivity,
    addTimetableSlots,
    updateTimetableSlot,
    copyTimetableDay,
    bulkBuildTimetable,
    copyTimetableFromClass,
    clearTimetable,
    deleteTimetableSlot,
    updateStaffAttendance,
    updateStaffLeave,
    addExpense,
    updateExpense,
    decideExpenseApproval,
    decideStaffRegularization,
    deleteExpense,
    adjustInventoryStock,
    addInventoryItem,
    updateInventoryPrice,
    canScanStoreQr,
    fetchStoreCatalog,
    purchaseStoreItems,
    lookupStoreCoupon,
    redeemStoreCoupon,
    requestCouponFeeTransfer,
    decideCouponFeeTransfer,
    addInventoryStock,
    transferInventoryStock,
    verifyInventoryTransfer,
    rejectInventoryTransfer,
    issueInventoryToStudent,
    deleteInventoryItem,
    admitDaycareChild,
    updateDaycareChild,
    regenerateDaycareGatePass,
    deleteDaycareChild,
    collectDaycarePayment,
    payDaycareOnlineGateway,
    saveDaycareAttendance,
    scanDaycareGatePass,
    deleteDaycareAttendance,
  };

  return <ERPContext.Provider value={value}>{children}</ERPContext.Provider>;
};

export function useERP() {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
