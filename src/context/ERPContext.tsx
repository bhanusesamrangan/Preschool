import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import {
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Branch,
  Circular,
  ClassDivision,
  ClassName,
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
  ROLE_LABELS,
  StaffAttendanceStatus,
  StaffMember,
  Student,
  SyllabusItem,
  UserRole,
} from '../types/erp';
import {
  SEED_ATTENDANCE,
  SEED_AUDIT_LOGS,
  SEED_BRANCHES,
  SEED_CIRCULARS,
  SEED_DIARY,
  SEED_DIVISIONS,
  SEED_ENQUIRIES,
  SEED_EXPENSES,
  SEED_FEE_STRUCTURES,
  SEED_INVENTORY,
  SEED_STAFF,
  SEED_STUDENTS,
  SEED_SYLLABUS,
  SEED_TRANSACTIONS,
  TODAY_ISO,
} from '../data/seedData';
import {clampStr, nowTimeHHMM, nowTimestamp, sanitizeId} from '../lib/formatters';

const STORAGE_KEY = 'kindernest_erp_state_v1';

interface PersistedState {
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
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        branches: parsed.branches?.length ? parsed.branches : SEED_BRANCHES,
        divisions: parsed.divisions?.length ? parsed.divisions : SEED_DIVISIONS,
        enquiries: parsed.enquiries?.length ? parsed.enquiries : SEED_ENQUIRIES,
        students: parsed.students?.length ? parsed.students : SEED_STUDENTS,
        attendance: parsed.attendance?.length ? parsed.attendance : SEED_ATTENDANCE,
        feeStructures: parsed.feeStructures?.length ? parsed.feeStructures : SEED_FEE_STRUCTURES,
        transactions: parsed.transactions?.length ? parsed.transactions : SEED_TRANSACTIONS,
        diaryEntries: parsed.diaryEntries?.length ? parsed.diaryEntries : SEED_DIARY,
        syllabusItems: parsed.syllabusItems?.length ? parsed.syllabusItems : SEED_SYLLABUS,
        circulars: parsed.circulars?.length ? parsed.circulars : SEED_CIRCULARS,
        staff: parsed.staff?.length ? parsed.staff : SEED_STAFF,
        expenses: parsed.expenses?.length ? parsed.expenses : SEED_EXPENSES,
        inventory: parsed.inventory?.length ? parsed.inventory : SEED_INVENTORY,
        auditLogs: parsed.auditLogs?.length ? parsed.auditLogs : SEED_AUDIT_LOGS,
      };
    }
  } catch {
    // Fallback to seed data
  }
  return {
    branches: SEED_BRANCHES,
    divisions: SEED_DIVISIONS,
    enquiries: SEED_ENQUIRIES,
    students: SEED_STUDENTS,
    attendance: SEED_ATTENDANCE,
    feeStructures: SEED_FEE_STRUCTURES,
    transactions: SEED_TRANSACTIONS,
    diaryEntries: SEED_DIARY,
    syllabusItems: SEED_SYLLABUS,
    circulars: SEED_CIRCULARS,
    staff: SEED_STAFF,
    expenses: SEED_EXPENSES,
    inventory: SEED_INVENTORY,
    auditLogs: SEED_AUDIT_LOGS,
  };
}

interface ERPContextValue extends PersistedState {
  role: UserRole;
  setRole: (role: UserRole) => void;
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  // Scoped demo contexts for Teacher and Parent
  teacherScope: {branchId: string; className: ClassName; divisionName: DivisionName; teacherName: string};
  parentStudentId: string;
  setParentStudentId: (id: string) => void;
  // Auth & Cloud status
  user: User | null;
  authReady: boolean;
  cloudConnected: boolean;
  isSyncingCloud: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  // Helpers
  getBranchName: (branchId: string) => string;
  // Mutations
  addBranch: (branch: Omit<Branch, 'id' | 'ownerId'>) => Promise<void>;
  toggleBranchStatus: (branchId: string) => Promise<void>;
  addDivision: (div: Omit<ClassDivision, 'id' | 'ownerId'>) => Promise<void>;
  addEnquiry: (enq: Omit<Enquiry, 'id' | 'ownerId'>) => Promise<void>;
  updateEnquiryStatus: (enquiryId: string, status: EnquiryStatus) => Promise<void>;
  addStudent: (student: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>, sourceEnquiryId?: string) => Promise<Student>;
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
}

const ERPContext = createContext<ERPContextValue | null>(null);

export const ERPProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [role, setRoleState] = useState<UserRole>('super_admin');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [parentStudentId, setParentStudentId] = useState<string>('stu-01');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const teacherScope = useMemo(
    () => ({
      branchId: 'br-main',
      className: 'Nursery' as ClassName,
      divisionName: 'Division A' as DivisionName,
      teacherName: 'Ananya Deshmukh',
    }),
    [],
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Persist locally so offline / demo sessions stay smooth
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Startup Firestore connection test + Auth listener
  useEffect(() => {
    testConnection().then((ok) => setCloudConnected(ok));
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        // Ensure user profile doc exists in Firestore
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          await setDoc(
            userRef,
            {
              uid: firebaseUser.uid,
              displayName: clampStr(firebaseUser.displayName || 'ERP User', 100),
              email: clampStr(firebaseUser.email || 'user@kindernest.edu', 160),
              role: 'parent',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            {merge: true},
          );
        } catch {
          // Profile may already exist with protected role; ignore benign merge conflicts
        }
        // Load user's saved cloud records (bounded one-time getDocs, merging on top of seed)
        setIsSyncingCloud(true);
        try {
          const uid = firebaseUser.uid;
          const fetchCollection = async <T extends {id: string}>(colName: string): Promise<T[]> => {
            try {
              const q = query(collection(db, colName), where('ownerId', '==', uid), limit(100));
              const snap = await getDocs(q);
              return snap.docs.map((d) => ({...(d.data() as T), id: d.id}));
            } catch (error) {
              handleFirestoreError(error, OperationType.LIST, colName);
            }
          };

          const [
            cloudBranches,
            cloudDivisions,
            cloudEnquiries,
            cloudStudents,
            cloudAttendance,
            cloudFeeStructures,
            cloudTransactions,
            cloudDiary,
            cloudSyllabus,
            cloudCirculars,
            cloudStaff,
            cloudExpenses,
            cloudInventory,
            cloudAuditLogs,
          ] = await Promise.all([
            fetchCollection<Branch>('branches'),
            fetchCollection<ClassDivision>('divisions'),
            fetchCollection<Enquiry>('enquiries'),
            fetchCollection<Student>('students'),
            fetchCollection<AttendanceRecord>('attendance'),
            fetchCollection<FeeStructure>('feeStructures'),
            fetchCollection<FeeTransaction>('feeTransactions'),
            fetchCollection<DiaryEntry>('diaryEntries'),
            fetchCollection<SyllabusItem>('syllabusItems'),
            fetchCollection<Circular>('circulars'),
            fetchCollection<StaffMember>('staff'),
            fetchCollection<Expense>('expenses'),
            fetchCollection<InventoryItem>('inventory'),
            fetchCollection<AuditLog>('auditLogs'),
          ]);

          const mergeById = <T extends {id: string}>(base: T[], incoming: T[]): T[] => {
            if (!incoming.length) return base;
            const map = new Map<string, T>();
            base.forEach((item) => map.set(item.id, item));
            incoming.forEach((item) => map.set(item.id, item));
            return Array.from(map.values());
          };

          setState((prev) => ({
            branches: mergeById(prev.branches, cloudBranches),
            divisions: mergeById(prev.divisions, cloudDivisions),
            enquiries: mergeById(prev.enquiries, cloudEnquiries),
            students: mergeById(prev.students, cloudStudents),
            attendance: mergeById(prev.attendance, cloudAttendance),
            feeStructures: mergeById(prev.feeStructures, cloudFeeStructures),
            transactions: mergeById(prev.transactions, cloudTransactions),
            diaryEntries: mergeById(prev.diaryEntries, cloudDiary),
            syllabusItems: mergeById(prev.syllabusItems, cloudSyllabus),
            circulars: mergeById(prev.circulars, cloudCirculars),
            staff: mergeById(prev.staff, cloudStaff),
            expenses: mergeById(prev.expenses, cloudExpenses),
            inventory: mergeById(prev.inventory, cloudInventory),
            auditLogs: mergeById(prev.auditLogs, cloudAuditLogs),
          }));
        } catch (err) {
          console.error('Cloud load error:', err);
        } finally {
          setIsSyncingCloud(false);
        }
      }
    });
    return () => unsub();
  }, []);

  const currentActorName = () => {
    if (user?.displayName) return user.displayName;
    switch (role) {
      case 'super_admin':
        return 'Dr. Radhika Deshmukh';
      case 'admin':
        return 'Suresh Nair';
      case 'teacher':
        return teacherScope.teacherName;
      case 'parent':
        return 'Rohan Kulkarni';
    }
  };

  const getBranchName = (branchId: string) => {
    if (branchId === 'ALL') return 'All Branches';
    return state.branches.find((b) => b.id === branchId)?.name || 'Main Branch';
  };

  const persistCreate = async (colName: string, docId: string, payload: Record<string, unknown>) => {
    if (!user) return;
    const safeId = sanitizeId(docId);
    try {
      await setDoc(doc(db, colName, safeId), {
        ...payload,
        id: safeId,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${colName}/${safeId}`);
    }
  };

  const persistUpdate = async (
    colName: string,
    docId: string,
    fullDoc: Record<string, unknown>,
    patch: Record<string, unknown>,
  ) => {
    if (!user) return;
    const safeId = sanitizeId(docId);
    try {
      await updateDoc(doc(db, colName, safeId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Document may be a seed item not yet in Firestore; upsert it cleanly under current owner
      try {
        await setDoc(doc(db, colName, safeId), {
          ...fullDoc,
          ...patch,
          id: safeId,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${colName}/${safeId}`);
      }
    }
  };

  const appendAuditLog = async (action: string, module: string, branchId: string, details: string) => {
    const id = sanitizeId(`aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const entry: AuditLog = {
      id,
      ownerId: user?.uid || 'demo-owner',
      action: clampStr(action, 80),
      module: clampStr(module, 48),
      actorName: clampStr(currentActorName(), 80),
      actorRole: ROLE_LABELS[role],
      branchName: clampStr(getBranchName(branchId), 80),
      details: clampStr(details, 400),
      timestamp: nowTimestamp(),
    };
    setState((prev) => ({...prev, auditLogs: [entry, ...prev.auditLogs]}));
    if (user) {
      try {
        await setDoc(doc(db, 'auditLogs', id), {
          ...entry,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
      }
    }
  };

  const setRole = (nextRole: UserRole) => {
    setRoleState(nextRole);
    if (nextRole === 'teacher') {
      setSelectedBranchId(teacherScope.branchId);
    } else if (nextRole === 'parent') {
      const stu = state.students.find((s) => s.id === parentStudentId) || state.students[0];
      if (stu) setSelectedBranchId(stu.branchId);
    }
  };

  const loginWithGoogle = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in with Google — cloud sync active');
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      showToast('Sign-in popup closed or blocked');
    }
  };

  const logout = async () => {
    await signOutUser();
    showToast('Signed out — local workspace mode');
  };

  const addBranch = async (branchInput: Omit<Branch, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`br-${Date.now()}`);
    const newBranch: Branch = {
      id,
      ownerId: user?.uid || 'demo-owner',
      name: clampStr(branchInput.name, 100),
      code: clampStr(branchInput.code.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 16),
      address: clampStr(branchInput.address, 240),
      phone: clampStr(branchInput.phone, 24),
      receiptPrefix: clampStr(branchInput.receiptPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 16),
      academicYear: clampStr(branchInput.academicYear || '2026-27', 20),
      status: branchInput.status,
    };
    setState((prev) => ({...prev, branches: [...prev.branches, newBranch]}));
    await persistCreate('branches', id, newBranch as unknown as Record<string, unknown>);
    await appendAuditLog('Branch Created', 'Branches', id, `Created branch ${newBranch.name} (${newBranch.code}).`);
    showToast(`${newBranch.name} added`);
  };

  const toggleBranchStatus = async (branchId: string) => {
    const target = state.branches.find((b) => b.id === branchId);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branchId ? {...b, status: nextStatus} : b)),
    }));
    await persistUpdate('branches', branchId, target as unknown as Record<string, unknown>, {
      status: nextStatus,
    });
    await appendAuditLog('Branch Status Changed', 'Branches', branchId, `${target.name} marked ${nextStatus}.`);
    showToast(`${target.name} is now ${nextStatus}`);
  };

  const addDivision = async (divInput: Omit<ClassDivision, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`div-${Date.now()}`);
    const newDiv: ClassDivision = {
      id,
      ownerId: user?.uid || 'demo-owner',
      branchId: divInput.branchId,
      className: divInput.className,
      divisionName: divInput.divisionName,
      shift: divInput.shift,
      capacity: Math.max(5, Math.min(40, Number(divInput.capacity) || 18)),
      teacherName: clampStr(divInput.teacherName, 80),
      roomNumber: clampStr(divInput.roomNumber || 'R-01', 32),
    };
    setState((prev) => ({...prev, divisions: [...prev.divisions, newDiv]}));
    await persistCreate('divisions', id, newDiv as unknown as Record<string, unknown>);
    await appendAuditLog(
      'Division Configured',
      'Branches',
      newDiv.branchId,
      `Added ${newDiv.className} — ${newDiv.divisionName} (${newDiv.teacherName}).`,
    );
    showToast(`${newDiv.className} ${newDiv.divisionName} saved`);
  };

  const addEnquiry = async (enqInput: Omit<Enquiry, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`enq-${Date.now()}`);
    const newEnq: Enquiry = {
      id,
      ownerId: user?.uid || 'demo-owner',
      childName: clampStr(enqInput.childName, 80),
      dob: clampStr(enqInput.dob, 20),
      targetClass: enqInput.targetClass,
      branchId: enqInput.branchId,
      parentName: clampStr(enqInput.parentName, 80),
      parentPhone: clampStr(enqInput.parentPhone, 24),
      source: enqInput.source,
      status: enqInput.status,
      followUpDate: clampStr(enqInput.followUpDate, 20),
      notes: clampStr(enqInput.notes, 400),
    };
    setState((prev) => ({...prev, enquiries: [newEnq, ...prev.enquiries]}));
    await persistCreate('enquiries', id, newEnq as unknown as Record<string, unknown>);
    showToast(`Enquiry logged for ${newEnq.childName}`);
  };

  const updateEnquiryStatus = async (enquiryId: string, status: EnquiryStatus) => {
    const target = state.enquiries.find((e) => e.id === enquiryId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? {...e, status} : e)),
    }));
    await persistUpdate('enquiries', enquiryId, target as unknown as Record<string, unknown>, {status});
    showToast(`${target.childName} moved to ${status}`);
  };

  const addStudent = async (
    studentInput: Omit<Student, 'id' | 'ownerId' | 'admissionNo'>,
    sourceEnquiryId?: string,
  ): Promise<Student> => {
    const id = sanitizeId(`stu-${Date.now()}`);
    const branch = state.branches.find((b) => b.id === studentInput.branchId);
    const prefix = branch?.receiptPrefix || 'KN-26';
    const count = state.students.filter((s) => s.branchId === studentInput.branchId).length + 1;
    const admissionNo = `${prefix.split('-')[0]}-2026-${String(count).padStart(3, '0')}`;

    const newStudent: Student = {
      ...studentInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      admissionNo,
      name: clampStr(studentInput.name, 80),
      parentName: clampStr(studentInput.parentName, 80),
      parentPhone: clampStr(studentInput.parentPhone, 24),
      parentEmail: clampStr(studentInput.parentEmail, 160),
      address: clampStr(studentInput.address, 240),
      medicalNotes: clampStr(studentInput.medicalNotes || 'No known allergies.', 400),
      authorizedPickups: studentInput.authorizedPickups.slice(0, 5),
    };

    setState((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
      enquiries: sourceEnquiryId
        ? prev.enquiries.map((e) => (e.id === sourceEnquiryId ? {...e, status: 'Converted'} : e))
        : prev.enquiries,
    }));

    await persistCreate('students', id, newStudent as unknown as Record<string, unknown>);
    if (sourceEnquiryId) {
      const enq = state.enquiries.find((e) => e.id === sourceEnquiryId);
      if (enq) {
        await persistUpdate('enquiries', sourceEnquiryId, enq as unknown as Record<string, unknown>, {
          status: 'Converted',
        });
      }
    }
    await appendAuditLog(
      'Student Admitted',
      'Admissions',
      newStudent.branchId,
      `Admitted ${newStudent.name} (${admissionNo}) to ${newStudent.className} — ${newStudent.divisionName}.`,
    );
    showToast(`${newStudent.name} admitted (${admissionNo})`);
    return newStudent;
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
    const id = sanitizeId(`att-${student.id}-${date}`);
    const existing = state.attendance.find((a) => a.studentId === student.id && a.date === date);
    const updated: AttendanceRecord = {
      id: existing?.id || id,
      ownerId: user?.uid || 'demo-owner',
      studentId: student.id,
      branchId: student.branchId,
      className: student.className,
      divisionName: student.divisionName,
      date,
      status,
      checkInTime: existing?.checkInTime,
      checkOutTime: existing?.checkOutTime,
      markedBy: currentActorName(),
    };

    setState((prev) => ({
      ...prev,
      attendance: existing
        ? prev.attendance.map((a) => (a.id === existing.id ? updated : a))
        : [...prev.attendance, updated],
    }));

    if (existing) {
      await persistUpdate('attendance', updated.id, updated as unknown as Record<string, unknown>, {
        status,
        markedBy: updated.markedBy,
      });
    } else {
      await persistCreate('attendance', updated.id, updated as unknown as Record<string, unknown>);
    }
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
    const time = nowTimeHHMM();
    const id = sanitizeId(`att-${student.id}-${date}`);
    const existing = state.attendance.find((a) => a.studentId === student.id && a.date === date);
    const updated: AttendanceRecord = {
      id: existing?.id || id,
      ownerId: user?.uid || 'demo-owner',
      studentId: student.id,
      branchId: student.branchId,
      className: student.className,
      divisionName: student.divisionName,
      date,
      status: existing?.status || 'Present',
      checkInTime: type === 'checkIn' ? time : existing?.checkInTime || time,
      checkOutTime: type === 'checkOut' ? time : existing?.checkOutTime,
      markedBy: currentActorName(),
    };

    setState((prev) => ({
      ...prev,
      attendance: existing
        ? prev.attendance.map((a) => (a.id === existing.id ? updated : a))
        : [...prev.attendance, updated],
    }));

    await persistUpdate('attendance', updated.id, updated as unknown as Record<string, unknown>, {
      status: updated.status,
      checkInTime: updated.checkInTime || '',
      checkOutTime: updated.checkOutTime || '',
      markedBy: updated.markedBy,
    });
    showToast(
      `${student.name} ${type === 'checkIn' ? 'checked in' : 'checked out'} at ${time}`,
    );
  };

  const updateFeeStructure = async (structure: FeeStructure) => {
    const exists = state.feeStructures.some((f) => f.id === structure.id);
    setState((prev) => ({
      ...prev,
      feeStructures: exists
        ? prev.feeStructures.map((f) => (f.id === structure.id ? structure : f))
        : [...prev.feeStructures, structure],
    }));
    await persistUpdate('feeStructures', structure.id, structure as unknown as Record<string, unknown>, {
      admissionFee: structure.admissionFee,
      tuitionFee: structure.tuitionFee,
      termFee: structure.termFee,
      daycareFee: structure.daycareFee,
      kitActivityFee: structure.kitActivityFee,
      transportFee: structure.transportFee,
    });
    await appendAuditLog(
      'Class-Wise Fee Structure Updated',
      'Fees',
      structure.branchId,
      `Updated Class-Wise Fee Structure for ${structure.className} (Tuition ₹${structure.tuitionFee.toLocaleString('en-IN')}).`,
    );
    showToast(`Saved ${structure.className} Class-Wise Fee Structure`);
  };

  const collectFeePayment = async (params: {
    studentId: string;
    amount: number;
    discount: number;
    paymentMode: PaymentMode;
    feeHead: string;
    remarks: string;
  }): Promise<FeeTransaction | null> => {
    const student = state.students.find((s) => s.id === params.studentId);
    if (!student) return null;

    const branch = state.branches.find((b) => b.id === student.branchId);
    const prefix = branch?.receiptPrefix || 'KN-26';
    const seq = state.transactions.length + 151;
    const receiptNo = `${prefix}-${String(seq).padStart(4, '0')}`;
    const id = sanitizeId(`tx-${Date.now()}`);

    const tx: FeeTransaction = {
      id,
      ownerId: user?.uid || 'demo-owner',
      receiptNo,
      studentId: student.id,
      branchId: student.branchId,
      amount: Math.max(0, Number(params.amount)),
      discount: Math.max(0, Number(params.discount)),
      paymentMode: params.paymentMode,
      feeHead: clampStr(params.feeHead, 64),
      date: TODAY_ISO,
      status: 'Completed',
      remarks: clampStr(params.remarks || 'Fee payment recorded', 240),
    };

    const nextPaid = student.paidAmount + tx.amount;
    const nextDiscount = student.discountAmount + tx.discount;

    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      students: prev.students.map((s) =>
        s.id === student.id ? {...s, paidAmount: nextPaid, discountAmount: nextDiscount} : s,
      ),
    }));

    await persistCreate('feeTransactions', id, tx as unknown as Record<string, unknown>);
    await persistUpdate('students', student.id, student as unknown as Record<string, unknown>, {
      paidAmount: nextPaid,
      discountAmount: nextDiscount,
    });

    if (tx.discount > 0) {
      await appendAuditLog(
        'Fee Discount Applied',
        'Fees',
        student.branchId,
        `Applied ₹${tx.discount.toLocaleString('en-IN')} discount on ${student.name} (${receiptNo}).`,
      );
    }
    showToast(`Receipt ${receiptNo} generated`);
    return tx;
  };

  const requestOrApproveReceiptCancel = async (txId: string) => {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const student = state.students.find((s) => s.id === tx.studentId);

    if (role === 'super_admin') {
      const nextStatus = 'Cancelled';
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === txId ? {...t, status: nextStatus} : t)),
        students: student
          ? prev.students.map((s) =>
              s.id === student.id
                ? {
                    ...s,
                    paidAmount: Math.max(0, s.paidAmount - tx.amount),
                    discountAmount: Math.max(0, s.discountAmount - tx.discount),
                  }
                : s,
            )
          : prev.students,
      }));
      await persistUpdate('feeTransactions', txId, tx as unknown as Record<string, unknown>, {
        status: nextStatus,
      });
      await appendAuditLog(
        'Receipt Cancelled',
        'Fees',
        tx.branchId,
        `Super Admin approved cancellation of receipt ${tx.receiptNo} (₹${tx.amount.toLocaleString('en-IN')}).`,
      );
      showToast(`Receipt ${tx.receiptNo} cancelled`);
    } else {
      const nextStatus = 'Pending Cancellation';
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === txId ? {...t, status: nextStatus} : t)),
      }));
      await persistUpdate('feeTransactions', txId, tx as unknown as Record<string, unknown>, {
        status: nextStatus,
      });
      await appendAuditLog(
        'Receipt Cancellation Requested',
        'Fees',
        tx.branchId,
        `Admin requested Super Admin approval to cancel receipt ${tx.receiptNo}.`,
      );
      showToast(`Cancellation request sent to Super Admin`);
    }
  };

  const addDiaryEntry = async (entryInput: Omit<DiaryEntry, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`dia-${Date.now()}`);
    const entry: DiaryEntry = {
      ...entryInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      meals: clampStr(entryInput.meals, 200),
      napTime: clampStr(entryInput.napTime, 80),
      activityNote: clampStr(entryInput.activityNote, 500),
      teacherName: clampStr(entryInput.teacherName || currentActorName(), 80),
    };
    setState((prev) => ({...prev, diaryEntries: [entry, ...prev.diaryEntries]}));
    await persistCreate('diaryEntries', id, entry as unknown as Record<string, unknown>);
    showToast('Daily care diary posted');
  };

  const toggleSyllabusItem = async (itemId: string) => {
    const target = state.syllabusItems.find((s) => s.id === itemId);
    if (!target) return;
    const completed = !target.completed;
    setState((prev) => ({
      ...prev,
      syllabusItems: prev.syllabusItems.map((s) => (s.id === itemId ? {...s, completed} : s)),
    }));
    await persistUpdate('syllabusItems', itemId, target as unknown as Record<string, unknown>, {
      completed,
    });
  };

  const addSyllabusItem = async (itemInput: Omit<SyllabusItem, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`syl-${Date.now()}`);
    const item: SyllabusItem = {
      ...itemInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      month: clampStr(itemInput.month, 32),
      domain: clampStr(itemInput.domain, 64),
      topic: clampStr(itemInput.topic, 160),
    };
    setState((prev) => ({...prev, syllabusItems: [...prev.syllabusItems, item]}));
    await persistCreate('syllabusItems', id, item as unknown as Record<string, unknown>);
    showToast('Class-Wise syllabus milestone added');
  };

  const addCircular = async (circularInput: Omit<Circular, 'id' | 'ownerId' | 'publishedDate'>) => {
    const id = sanitizeId(`cir-${Date.now()}`);
    const circular: Circular = {
      ...circularInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      title: clampStr(circularInput.title, 140),
      body: clampStr(circularInput.body, 1200),
      publishedBy: clampStr(circularInput.publishedBy || currentActorName(), 80),
      publishedDate: TODAY_ISO,
    };
    setState((prev) => ({...prev, circulars: [circular, ...prev.circulars]}));
    await persistCreate('circulars', id, circular as unknown as Record<string, unknown>);
    showToast('Circular published');
  };

  const updateStaffAttendance = async (staffId: string, todayStatus: StaffAttendanceStatus) => {
    const target = state.staff.find((s) => s.id === staffId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? {...s, todayStatus} : s)),
    }));
    await persistUpdate('staff', staffId, target as unknown as Record<string, unknown>, {todayStatus});
  };

  const updateStaffLeave = async (staffId: string, decision: 'Approved' | 'Rejected') => {
    const target = state.staff.find((s) => s.id === staffId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? {...s, leaveStatus: decision} : s)),
    }));
    await persistUpdate('staff', staffId, target as unknown as Record<string, unknown>, {
      leaveStatus: decision,
    });
    showToast(`${target.name}'s leave ${decision.toLowerCase()}`);
  };

  const addExpense = async (
    expInput: Omit<Expense, 'id' | 'ownerId' | 'approvalStatus' | 'loggedBy'>,
  ) => {
    const id = sanitizeId(`exp-${Date.now()}`);
    const needsApproval = expInput.amount > EXPENSE_APPROVAL_THRESHOLD && role !== 'super_admin';
    const approvalStatus = needsApproval ? 'Pending Super Admin Approval' : 'Approved';
    const exp: Expense = {
      ...expInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      description: clampStr(expInput.description, 240),
      amount: Math.max(0, Number(expInput.amount)),
      approvalStatus,
      loggedBy: currentActorName(),
    };
    setState((prev) => ({...prev, expenses: [exp, ...prev.expenses]}));
    await persistCreate('expenses', id, exp as unknown as Record<string, unknown>);
    if (needsApproval) {
      await appendAuditLog(
        'High-Value Expense Submitted',
        'Expenses',
        exp.branchId,
        `Logged ₹${exp.amount.toLocaleString('en-IN')} (${exp.category}) — routed for Super Admin approval.`,
      );
      showToast('Expense submitted for Super Admin approval');
    } else {
      showToast('Branch expense recorded');
    }
  };

  const decideExpenseApproval = async (expenseId: string, decision: 'Approved' | 'Rejected') => {
    if (role !== 'super_admin') return;
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? {...e, approvalStatus: decision} : e)),
    }));
    await persistUpdate('expenses', expenseId, target as unknown as Record<string, unknown>, {
      approvalStatus: decision,
    });
    await appendAuditLog(
      `Expense ${decision}`,
      'Expenses',
      target.branchId,
      `Super Admin ${decision.toLowerCase()} ₹${target.amount.toLocaleString('en-IN')} expense (${target.description}).`,
    );
    showToast(`Expense ${decision.toLowerCase()}`);
  };

  const deleteExpense = async (expenseId: string) => {
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
    if (user) {
      try {
        await deleteDoc(doc(db, 'expenses', sanitizeId(expenseId)));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
      }
    }
    await appendAuditLog(
      'Expense Deleted',
      'Expenses',
      target.branchId,
      `Deleted ₹${target.amount.toLocaleString('en-IN')} ${target.category} entry (${target.description}).`,
    );
    showToast('Expense removed and logged');
  };

  const adjustInventoryStock = async (itemId: string, delta: number) => {
    const target = state.inventory.find((i) => i.id === itemId);
    if (!target) return;
    const stockQty = Math.max(0, target.stockQty + delta);
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === itemId ? {...i, stockQty} : i)),
    }));
    await persistUpdate('inventory', itemId, target as unknown as Record<string, unknown>, {stockQty});
  };

  const addInventoryItem = async (itemInput: Omit<InventoryItem, 'id' | 'ownerId'>) => {
    const id = sanitizeId(`inv-${Date.now()}`);
    const item: InventoryItem = {
      ...itemInput,
      id,
      ownerId: user?.uid || 'demo-owner',
      itemName: clampStr(itemInput.itemName, 100),
      stockQty: Math.max(0, Number(itemInput.stockQty)),
      reorderLevel: Math.max(0, Number(itemInput.reorderLevel)),
      unitPrice: Math.max(0, Number(itemInput.unitPrice)),
    };
    setState((prev) => ({...prev, inventory: [item, ...prev.inventory]}));
    await persistCreate('inventory', id, item as unknown as Record<string, unknown>);
    showToast(`${item.itemName} added to store inventory`);
  };

  const value: ERPContextValue = {
    ...state,
    role,
    setRole,
    selectedBranchId,
    setSelectedBranchId,
    teacherScope,
    parentStudentId,
    setParentStudentId,
    user,
    authReady,
    cloudConnected,
    isSyncingCloud,
    toastMessage,
    showToast,
    loginWithGoogle,
    logout,
    getBranchName,
    addBranch,
    toggleBranchStatus,
    addDivision,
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
  };

  return <ERPContext.Provider value={value}>{children}</ERPContext.Provider>;
};

export function useERP() {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
