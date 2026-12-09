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
  EnquiryStatus,
  EXPENSE_APPROVAL_THRESHOLD,
  Expense,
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

interface BootstrapResponse extends ERPState {
  actor: {
    userId: string;
    name: string;
    role: UserRole;
    branchId: string;
    assignedBranchId: string;
  };
}

interface ERPContextValue extends ERPState {
  loading: boolean;
  error: string | null;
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
  activateAcademicSession: (sessionId: string) => Promise<void>;
  addBranch: (branch: Omit<Branch, 'id' | 'ownerId'>) => Promise<Branch>;
  toggleBranchStatus: (branchId: string) => Promise<void>;
  toggleBranchDaycare: (branchId: string) => Promise<void>;
  addDivision: (div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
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
  addStudent: (
    student: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>,
    sourceEnquiryId?: string,
  ) => Promise<Student>;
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
  updateFeeStructure: (structure: FeeStructure) => Promise<void>;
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
  toggleSyllabusItem: (itemId: string) => Promise<void>;
  addSyllabusItem: (item: Omit<SyllabusItem, 'id' | 'ownerId'>) => Promise<void>;
  addCircular: (circular: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>) => Promise<void>;
  updateStaffAttendance: (staffId: string, status: StaffAttendanceStatus) => Promise<void>;
  updateStaffLeave: (staffId: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  addExpense: (exp: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>) => Promise<void>;
  decideExpenseApproval: (expenseId: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  adjustInventoryStock: (itemId: string, delta: number) => Promise<void>;
  addInventoryItem: (item: Omit<InventoryItem, 'id' | 'ownerId'>) => Promise<void>;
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
      setState({
        academicSessions: data.academicSessions || [],
        branches: data.branches,
        divisions: data.divisions,
        enquiries: data.enquiries,
        students: data.students,
        attendance: data.attendance,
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

  const addStudent = async (
    studentInput: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>,
    sourceEnquiryId?: string,
  ): Promise<Student> => {
    const res = await apiRequest<{student: Student; auditLog?: AuditLog}>('/students', {
      method: 'POST',
      body: JSON.stringify({...studentInput, sourceEnquiryId}),
    });
    setState((prev) => ({
      ...prev,
      students: [res.student, ...prev.students],
      enquiries: sourceEnquiryId
        ? prev.enquiries.map((e) => (e.id === sourceEnquiryId ? {...e, status: 'Converted'} : e))
        : prev.enquiries,
      auditLogs: res.auditLog ? [res.auditLog, ...prev.auditLogs] : prev.auditLogs,
    }));
    showToast(`${res.student.name} admitted (${res.student.admissionNo})`);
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

  const updateFeeStructure = async (structure: FeeStructure) => {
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
    showToast(`Fee rates saved for ${res.structure.className}`);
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
    activateAcademicSession,
    addBranch,
    toggleBranchStatus,
    toggleBranchDaycare,
    addDivision,
    addStaffMember,
    updateStaffRoles,
    resendStaffCredentials,
    bulkUploadStaff,
    addEnquiry,
    updateEnquiryStatus,
    addStudent,
    markAttendance,
    logDaycareTime,
    updateFeeStructure,
    collectFeePayment,
    requestOrApproveReceiptCancel,
    addDiaryEntry,
    toggleSyllabusItem,
    addSyllabusItem,
    addCircular,
    updateStaffAttendance,
    updateStaffLeave,
    addExpense,
    decideExpenseApproval,
    deleteExpense,
    adjustInventoryStock,
    addInventoryItem,
    admitDaycareChild,
    updateDaycareChild,
    collectDaycarePayment,
  };

  return <ERPContext.Provider value={value}>{children}</ERPContext.Provider>;
};

export function useERP() {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
