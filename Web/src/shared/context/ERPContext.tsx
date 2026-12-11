import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {apiRequest, setApiActorHeaders} from '../api/client';
import {
  AcademicSession,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Branch,
  Circular,
  ClassDivision,
  ClassName,
  DaycareBillingType,
  DaycareChild,
  DaycarePayment,
  DiaryEntry,
  DivisionName,
  Enquiry,
  EnquiryParentDecision,
  EnquiryStatus,
  EXPENSE_APPROVAL_THRESHOLD,
  Expense,
  FeeHead,
  FeeHeadFrequency,
  FeeStructure,
  FeeTransaction,
  InventoryItem,
  PaymentMode,
  StaffAttendanceStatus,
  StaffEmailDispatch,
  StaffMember,
  StaffRoleAssignment,
  Student,
  SyllabusItem,
  UserRole,
} from '../types/erp';

interface ERPState {
  academicSessions: AcademicSession[];
  branches: Branch[];
  divisions: ClassDivision[];
  enquiries: Enquiry[];
  students: Student[];
  attendance: AttendanceRecord[];
  feeHeads: FeeHead[];
  feeStructures: FeeStructure[];
  transactions: FeeTransaction[];
  diaryEntries: DiaryEntry[];
  syllabusItems: SyllabusItem[];
  circulars: Circular[];
  staff: StaffMember[];
  expenses: Expense[];
  inventory: InventoryItem[];
  auditLogs: AuditLog[];
  daycareChildren: DaycareChild[];
  daycarePayments: DaycarePayment[];
}

const EMPTY_STATE: ERPState = {
  academicSessions: [],
  branches: [],
  divisions: [],
  enquiries: [],
  students: [],
  attendance: [],
  feeHeads: [],
  feeStructures: [],
  transactions: [],
  diaryEntries: [],
  syllabusItems: [],
  circulars: [],
  staff: [],
  expenses: [],
  inventory: [],
  auditLogs: [],
  daycareChildren: [],
  daycarePayments: [],
};

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  phone: string;
  role: UserRole;
  roleLabel: string;
  hasCustomPassword: boolean;
}

interface BootstrapResponse extends ERPState {
  actor: {
    userId: string;
    name: string;
    role: UserRole;
    branchId: string;
    assignedBranchId: string;
  };
  profile?: UserProfile;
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
    currentPassword?: string;
    newPassword?: string;
  }) => Promise<UserProfile>;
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
  deleteBranch: (branchId: string) => Promise<void>;
  addDivision: (div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
  updateDivision: (id: string, div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
  deleteDivision: (id: string) => Promise<void>;
  addStaffMember: (input: {
    name: string;
    email: string;
    phone: string;
    branchId: string;
    roles: StaffRoleAssignment[];
    assignedClass?: ClassName | null;
    assignedDivision?: DivisionName | null;
    designation?: string;
    basicSalary?: number;
  }) => Promise<StaffEmailDispatch>;
  updateStaffRoles: (
    staffId: string,
    input: {
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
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
    }>,
  ) => Promise<{
    createdCount: number;
    updatedCount: number;
    emailDispatches: StaffEmailDispatch[];
  }>;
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
  updateStudent: (
    studentId: string,
    student: Omit<Student, 'id' | 'ownerId' | 'admissionNo' | 'paidAmount'>,
  ) => Promise<Student>;
  deleteStudent: (studentId: string) => Promise<void>;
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
    description: string;
  }) => Promise<FeeHead>;
  updateFeeHead: (
    id: string,
    input: {
      name: string;
      frequency: FeeHeadFrequency;
      isOptional: boolean;
      isActive: boolean;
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
    remarks: string;
  }) => Promise<FeeTransaction | null>;
  requestOrApproveReceiptCancel: (txId: string) => Promise<void>;
  addDiaryEntry: (entry: Omit<DiaryEntry, 'id' | 'ownerId'>) => Promise<void>;
  deleteDiaryEntry: (entryId: string) => Promise<void>;
  toggleSyllabusItem: (itemId: string) => Promise<void>;
  addSyllabusItem: (item: Omit<SyllabusItem, 'id' | 'ownerId'>) => Promise<void>;
  deleteSyllabusItem: (itemId: string) => Promise<void>;
  addCircular: (circular: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>) => Promise<void>;
  deleteCircular: (circularId: string) => Promise<void>;
  updateStaffAttendance: (staffId: string, status: StaffAttendanceStatus) => Promise<void>;
  updateStaffLeave: (staffId: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  addExpense: (exp: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>) => Promise<void>;
  decideExpenseApproval: (expenseId: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  adjustInventoryStock: (itemId: string, delta: number) => Promise<void>;
  addInventoryItem: (item: Omit<InventoryItem, 'id' | 'ownerId'>) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  admitDaycareChild: (input: {
    childName: string;
    dob: string;
    branchId: string;
    parentName: string;
    parentPhone: string;
    emergencyContact?: string;
    medicalNotes?: string;
    scheduledInTime: string;
    scheduledOutTime: string;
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
      emergencyContact?: string;
      medicalNotes?: string;
      scheduledInTime: string;
      scheduledOutTime: string;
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
  deleteDaycareChild: (childId: string) => Promise<void>;
  collectDaycarePayment: (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    paymentMode: PaymentMode;
    periodLabel: string;
    remarks?: string;
  }) => Promise<DaycarePayment>;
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
  const [role, setRoleState] = useState<UserRole>('super_admin');
  const [branchHeadAlsoTeacher, setBranchHeadAlsoTeacher] = useState<boolean>(true);
  const [branchHeadClassName, setBranchHeadClassName] = useState<ClassName>('Playgroup');
  const [branchHeadDivisionName, setBranchHeadDivisionName] = useState<DivisionName>('Division A');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [selectedSetupBranchId, setSelectedSetupBranchId] = useState<string>('br-main');
  const [branchHeadBranchId, setBranchHeadBranchIdState] = useState<string>('br-main');
  const [parentStudentId, setParentStudentId] = useState<string>('stu-01');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const roles = useMemo<UserRole[]>(() => {
    if (role === 'branch_head' && branchHeadAlsoTeacher) {
      return ['branch_head', 'teacher'];
    }
    return [role];
  }, [role, branchHeadAlsoTeacher]);

  const hasRole = useCallback((r: UserRole) => roles.includes(r), [roles]);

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
    });
  }, [
    role,
    roles,
    effectiveHeaderBranch,
    parentStudentId,
    teacherScope.className,
    teacherScope.divisionName,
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
    });
    try {
      const data = await apiRequest<BootstrapResponse>('/bootstrap');
      if (data.profile) {
        setProfile(data.profile);
      }
      setState({
        academicSessions: data.academicSessions || [],
        branches: data.branches,
        divisions: data.divisions,
        enquiries: data.enquiries,
        students: data.students,
        attendance: data.attendance,
        feeHeads: data.feeHeads || [],
        feeStructures: data.feeStructures,
        transactions: data.transactions,
        diaryEntries: data.diaryEntries,
        syllabusItems: data.syllabusItems,
        circulars: data.circulars,
        staff: data.staff,
        expenses: data.expenses,
        inventory: data.inventory,
        auditLogs: data.auditLogs,
        daycareChildren: data.daycareChildren || [],
        daycarePayments: data.daycarePayments || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to the school server.');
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
  ]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const setRole = (nextRole: UserRole) => {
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

  const setBranchHeadBranchId = (id: string) => {
    setBranchHeadBranchIdState(id);
    if (role === 'branch_head') {
      setSelectedBranchId(id);
    }
  };

  const getBranchName = (branchId: string) => {
    if (branchId === 'ALL') return 'All Branches';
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
    }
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
    currentPassword?: string;
    newPassword?: string;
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
        : 'Profile updated successfully',
    );
    return res.profile;
  };

  const addAcademicSession = async (input: {
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
  }): Promise<AcademicSession> => {
    const res = await apiRequest<{session: AcademicSession; auditLog?: AuditLog}>('/sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      academicSessions: [
        res.session,
        ...prev.academicSessions.map((s) => (res.session.isActive ? {...s, isActive: false} : s)),
      ],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Academic session ${res.session.name} created`);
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
    setState((prev) => ({
      ...prev,
      academicSessions: prev.academicSessions.map((s) =>
        s.id === sessionId ? res.session : {...s, isActive: false},
      ),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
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

  const addStaffMember = async (input: {
    name: string;
    email: string;
    phone: string;
    branchId: string;
    roles: StaffRoleAssignment[];
    assignedClass?: ClassName | null;
    assignedDivision?: DivisionName | null;
    designation?: string;
    basicSalary?: number;
  }): Promise<StaffEmailDispatch> => {
    const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await apiRequest<{
      staff: StaffMember;
      auditLog?: AuditLog;
      emailDispatch: StaffEmailDispatch;
    }>('/operations/staff', {
      method: 'POST',
      body: JSON.stringify({...input, appBaseUrl}),
    });
    setState((prev) => ({
      ...prev,
      staff: [...prev.staff, res.staff],
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Added ${res.staff.name} & prepared login invite for ${res.staff.email}`);
    return res.emailDispatch;
  };

  const updateStaffRoles = async (
    staffId: string,
    input: {
      branchId: string;
      roles: StaffRoleAssignment[];
      assignedClass?: ClassName | null;
      assignedDivision?: DivisionName | null;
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
      return {
        ...prev,
        attendance: exists
          ? prev.attendance.map((a) =>
              a.studentId === student.id && a.date === date ? updated : a,
            )
          : [...prev.attendance, updated],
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
    showToast(`${student.name} ${type === 'checkIn' ? 'checked in' : 'checked out'} at ${res.time}`);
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
    const res = await apiRequest<{feeHead: FeeHead; auditLog?: AuditLog}>(`/fees/heads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    setState((prev) => ({
      ...prev,
      feeHeads: prev.feeHeads.map((h) => (h.id === id ? res.feeHead : h)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Fee head "${res.feeHead.name}" updated`);
    return res.feeHead;
  };

  const updateFeeStructure: ERPContextValue['updateFeeStructure'] = async (structure) => {
    const res = await apiRequest<{structure: FeeStructure; auditLog?: AuditLog}>('/fees/structures', {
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
        auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
      };
    });
    showToast(`Fee structure saved for ${res.structure.className}`);
    return res.structure;
  };

  const deleteFeeStructure: ERPContextValue['deleteFeeStructure'] = async (structureId) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/fees/structures/${structureId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      feeStructures: prev.feeStructures.filter((f) => f.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Fee structure removed');
  };

  const collectFeePayment = async (params: {
    studentId: string;
    amount: number;
    discount: number;
    paymentMode: PaymentMode;
    feeHead: string;
    remarks: string;
  }): Promise<FeeTransaction | null> => {
    const res = await apiRequest<{
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number};
      auditLog?: AuditLog | null;
    }>('/fees/payments', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    setState((prev) => ({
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
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Receipt ${res.transaction.receiptNo} generated`);
    return res.transaction;
  };

  const requestOrApproveReceiptCancel = async (txId: string) => {
    const res = await apiRequest<{
      transaction: FeeTransaction;
      studentUpdate: {id: string; paidAmount: number; discountAmount: number} | null;
      auditLog?: AuditLog;
    }>(`/fees/transactions/${txId}/cancel`, {method: 'POST'});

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
  };

  const addDiaryEntry = async (entryInput: Omit<DiaryEntry, 'id' | 'ownerId'>) => {
    const entry = await apiRequest<DiaryEntry>('/diary/entries', {
      method: 'POST',
      body: JSON.stringify(entryInput),
    });
    setState((prev) => ({...prev, diaryEntries: [entry, ...prev.diaryEntries]}));
    showToast('Daily update shared');
  };

  const toggleSyllabusItem = async (itemId: string) => {
    const updated = await apiRequest<SyllabusItem>(`/diary/syllabus/${itemId}/toggle`, {
      method: 'PATCH',
    });
    setState((prev) => ({
      ...prev,
      syllabusItems: prev.syllabusItems.map((s) => (s.id === itemId ? updated : s)),
    }));
  };

  const addSyllabusItem = async (itemInput: Omit<SyllabusItem, 'id' | 'ownerId'>) => {
    const item = await apiRequest<SyllabusItem>('/diary/syllabus', {
      method: 'POST',
      body: JSON.stringify(itemInput),
    });
    setState((prev) => ({...prev, syllabusItems: [...prev.syllabusItems, item]}));
    showToast('New learning topic added');
  };

  const addCircular = async (
    circularInput: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>,
  ) => {
    const circular = await apiRequest<Circular>('/diary/circulars', {
      method: 'POST',
      body: JSON.stringify(circularInput),
    });
    setState((prev) => ({...prev, circulars: [circular, ...prev.circulars]}));
    showToast('Notice sent to parents and staff');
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

  const updateStaffLeave = async (staffId: string, decision: 'Approved' | 'Rejected') => {
    const res = await apiRequest<{staff: StaffMember; auditLog?: AuditLog}>(
      `/operations/staff/${staffId}/leave`,
      {
        method: 'PATCH',
        body: JSON.stringify({decision}),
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
    expInput: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>,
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
    const needsApproval = expInput.amount > EXPENSE_APPROVAL_THRESHOLD && role !== 'super_admin';
    showToast(
      needsApproval ? 'Expense sent to Super Admin for approval' : 'Expense saved',
    );
  };

  const decideExpenseApproval = async (expenseId: string, decision: 'Approved' | 'Rejected') => {
    const res = await apiRequest<{expense: Expense; auditLog?: AuditLog}>(
      `/operations/expenses/${expenseId}/decision`,
      {
        method: 'PATCH',
        body: JSON.stringify({decision}),
      },
    );
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? res.expense : e)),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`Expense ${decision.toLowerCase()}`);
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

  const addInventoryItem = async (itemInput: Omit<InventoryItem, 'id' | 'ownerId'>) => {
    const item = await apiRequest<InventoryItem>('/operations/inventory', {
      method: 'POST',
      body: JSON.stringify(itemInput),
    });
    setState((prev) => ({...prev, inventory: [item, ...prev.inventory]}));
    showToast(`${item.itemName} added to school store`);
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

  const deleteFeeHead = async (headId: string) => {
    const res = await apiRequest<{id: string; auditLog?: AuditLog}>(`/fees/heads/${headId}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      feeHeads: prev.feeHeads.filter((h) => h.id !== res.id),
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast('Fee head deleted');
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
    showToast('Diary entry deleted');
  };

  const deleteSyllabusItem = async (itemId: string) => {
    await apiRequest<{id: string}>(`/diary/syllabus/${itemId}`, {method: 'DELETE'});
    setState((prev) => ({
      ...prev,
      syllabusItems: prev.syllabusItems.filter((s) => s.id !== itemId),
    }));
    showToast('Syllabus topic deleted');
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
    emergencyContact?: string;
    medicalNotes?: string;
    scheduledInTime: string;
    scheduledOutTime: string;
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
      emergencyContact?: string;
      medicalNotes?: string;
      scheduledInTime: string;
      scheduledOutTime: string;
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

  const collectDaycarePayment = async (input: {
    childId: string;
    amount: number;
    hoursBilled?: number;
    paymentMode: PaymentMode;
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

  const value: ERPContextValue = {
    ...state,
    loading,
    error,
    profile,
    isLoggedOut,
    login,
    logout,
    updateProfile,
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
    deleteBranch,
    addDivision,
    updateDivision,
    deleteDivision,
    addStaffMember,
    updateStaffRoles,
    resendStaffCredentials,
    deleteStaffMember,
    bulkUploadStaff,
    addEnquiry,
    updateEnquiryStatus,
    deleteEnquiry,
    addEnquiryFollowUp,
    deleteEnquiryFollowUp,
    addStudent,
    updateStudent,
    deleteStudent,
    markAttendance,
    logDaycareTime,
    addFeeHead,
    updateFeeHead,
    deleteFeeHead,
    updateFeeStructure,
    deleteFeeStructure,
    collectFeePayment,
    requestOrApproveReceiptCancel,
    addDiaryEntry,
    deleteDiaryEntry,
    toggleSyllabusItem,
    addSyllabusItem,
    deleteSyllabusItem,
    addCircular,
    deleteCircular,
    updateStaffAttendance,
    updateStaffLeave,
    addExpense,
    decideExpenseApproval,
    deleteExpense,
    adjustInventoryStock,
    addInventoryItem,
    deleteInventoryItem,
    admitDaycareChild,
    updateDaycareChild,
    deleteDaycareChild,
    collectDaycarePayment,
  };

  return <ERPContext.Provider value={value}>{children}</ERPContext.Provider>;
};

export function useERP() {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
