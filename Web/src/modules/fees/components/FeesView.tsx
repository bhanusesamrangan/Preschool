import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  Filter,
  IndianRupee,
  Printer,
  ReceiptIndianRupee,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {uploadStorageFile} from '../../../shared/api/client';
import {readCompressedImageDataUrl} from '../../../shared/utils/media';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  FeeHeadDiscount,
  FeeStructure,
  FeeTransaction,
  isSuperOrAdminRole,
  PaymentMode,
  StorePurchaseReceipt,
  Student,
} from '../../../shared/types/erp';
import {
  allocateCurrentPaymentLowestFirst,
  buildStudentHeadLedger,
  computeDaycareHourlyChargeSnapshot,
  daysOverdue,
  DEFAULT_ANNUAL_DUE_DATE,
  formatINR,
  formatShortDate,
  formatTime12,
  getDistinctClasses,
  getInitials,
  getStructureHeadAmount,
  getStructureTotal,
  resolveStudentFeeSnapshot,
  StudentHeadLedgerRow,
} from '../../../shared/utils/formatters';
import {StudentFeeModifyModal} from '../../../shared/components/StudentFeeModifyModal';
import {StoreCouponsPanel} from '../../students/components/StoreCouponsPanel';
import {
  getStoreReceiptDisplayMeta,
  StorePurchaseReceiptModal,
} from '../../students/components/StorePurchaseReceiptModal';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const COLLECTION_PAYMENT_MODES: PaymentMode[] = ['Cash', 'Cheque'];
const RECEIPT_FILTER_PAYMENT_MODES: PaymentMode[] = [
  'Cash',
  'Cheque',
  'UPI',
  'Card',
  'Net Banking',
  'Bank Transfer',
];

function buildMultiSelectOptions(
  ledgerRows: StudentHeadLedgerRow[],
  selectedNames: string[],
  effectiveDueByHead: Record<string, number>,
  displayAllocatedByHead: Record<string, number>,
): FeeHeadMultiSelectOption[] {
  const directSelectedIds = new Set(
    ledgerRows.filter((r) => selectedNames.includes(r.head.name)).map((r) => r.head.id),
  );
  return ledgerRows.map((row) => {
    const includeCarryNote =
      Boolean(row.carryForwardFromId) &&
      row.carryForwardAmount > 0 &&
      !directSelectedIds.has(row.carryForwardFromId!);
    const effectiveDue = effectiveDueByHead[row.head.id] ?? row.remaining;
    return {
      id: row.head.id,
      name: row.head.name,
      amount: effectiveDue,
      netAmount: row.net + (includeCarryNote ? row.carryForwardAmount : 0),
      alreadyPaid: row.alreadyPaid,
      allocatedAmount: displayAllocatedByHead[row.head.id] ?? 0,
      periodLabel: row.termPhase ? row.periodLabel : undefined,
      carryForwardNote: includeCarryNote
        ? `Nov Onwards · +${formatINR(row.carryForwardAmount)} 1st Term C/F`
        : undefined,
      carriedForwardToTerm2: row.carriedForwardToTerm2,
    };
  });
}

function computeSelectedHeadsDue(
  ledgerRows: StudentHeadLedgerRow[],
  selectedNames: string[],
): number {
  const selectedSet = new Set(selectedNames);
  const directSelectedIds = new Set(
    ledgerRows.filter((r) => selectedSet.has(r.head.name)).map((r) => r.head.id),
  );
  return ledgerRows.reduce((sum, row) => {
    if (!selectedSet.has(row.head.name)) return sum;
    const carry =
      row.carryForwardFromId &&
      row.carryForwardAmount > 0 &&
      !directSelectedIds.has(row.carryForwardFromId)
        ? row.carryForwardAmount
        : 0;
    return sum + Math.max(0, row.remaining + carry);
  }, 0);
}

interface FeesViewProps {
  selectedDetailStudentId?: string | null;
  onSelectStudent?: (studentId: string) => void;
  onCloseStudent?: () => void;
}

export const FeesView: React.FC<FeesViewProps> = ({
  selectedDetailStudentId,
  onSelectStudent,
  onCloseStudent,
}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    parentStudentId,
    academicSessions,
    branches,
    students,
    divisions,
    feeHeads,
    feeStructures,
    transactions,
    storePurchases,
    daycareChildren,
    daycareAttendance,
    getBranchName,
    collectFeePayment,
    payOnlineFeeGateway,
    updateFeeStructure,
    updateStudentFee,
    fetchStudentFeeDetails,
    requestOrApproveReceiptCancel,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const canModifyStudentFee = isSuperOrAdminRole(role) || role === 'branch_head';

  const [tab, setTab] = useState<'students' | 'receipts' | 'structure'>('students');
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<FeeTransaction | null>(null);
  const [selectedStoreReceipt, setSelectedStoreReceipt] = useState<StorePurchaseReceipt | null>(
    null,
  );
  const [localDetailStudentId, setLocalDetailStudentId] = useState<string | null>(null);
  const [detailFeeRefreshing, setDetailFeeRefreshing] = useState(false);
  const [modifyFeeModalOpen, setModifyFeeModalOpen] = useState(false);
  const [modifyHeadDiscounts, setModifyHeadDiscounts] = useState<Record<string, FeeHeadDiscount>>(
    {},
  );
  const [savingFeeEdit, setSavingFeeEdit] = useState(false);
  const [feeEditError, setFeeEditError] = useState<string | null>(null);
  const [editingStructure, setEditingStructure] = useState<FeeStructure | null>(null);

  // Students Ledger Filters
  const [studentSearch, setStudentSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Receipts filters
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptModeFilter, setReceiptModeFilter] = useState<string>('ALL');
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<string>('ALL');
  const [receiptFromDate, setReceiptFromDate] = useState<string>('');
  const [receiptToDate, setReceiptToDate] = useState<string>('');

  // Collect Fee modal & detail form state
  const [payStudentId, setPayStudentId] = useState(students[0]?.id || 'stu-01');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('Cash');
  const [payFeeHeads, setPayFeeHeads] = useState<string[]>(() => {
    const first = feeHeads.find((h) => h.isActive)?.name;
    return first ? [first] : ['Academic Fee'];
  });
  const [parentSelectedFeeHeads, setParentSelectedFeeHeads] = useState<string[] | null>(null);
  const [parentGatewayOpen, setParentGatewayOpen] = useState(false);
  const [parentGatewayChannel, setParentGatewayChannel] = useState<'UPI' | 'Card' | 'Net Banking'>(
    'UPI',
  );
  const [parentPayAmount, setParentPayAmount] = useState<string | null>(null);
  const [parentGatewayProcessing, setParentGatewayProcessing] = useState(false);
  const [parentGatewayError, setParentGatewayError] = useState<string | null>(null);
  const [payRemarks, setPayRemarks] = useState('');
  const [pendingScreenshotDataUrl, setPendingScreenshotDataUrl] = useState<string | null>(null);
  const [confirmedScreenshotUrl, setConfirmedScreenshotUrl] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [confirmingScreenshot, setConfirmingScreenshot] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [cancelTargetTx, setCancelTargetTx] = useState<FeeTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const openCancelReceiptModal = (tx: FeeTransaction) => {
    setCancelTargetTx(tx);
    setCancelReason('');
    setCancelError(null);
  };

  const handleConfirmReceiptCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetTx || submittingCancel) return;
    const trimmed = cancelReason.trim();
    const isApprovingExistingRequest =
      role === 'super_admin' && cancelTargetTx.status === 'Pending Cancellation';
    if (!trimmed && !isApprovingExistingRequest) {
      setCancelError('Please enter a cancellation reason.');
      return;
    }
    setSubmittingCancel(true);
    setCancelError(null);
    try {
      await requestOrApproveReceiptCancel(cancelTargetTx.id, trimmed || undefined);
      setCancelTargetTx(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Unable to submit cancellation request.',
      );
    } finally {
      setSubmittingCancel(false);
    }
  };

  const resetPaymentScreenshot = () => {
    setPendingScreenshotDataUrl(null);
    setConfirmedScreenshotUrl(null);
    setScreenshotError(null);
    setConfirmingScreenshot(false);
  };

  const handlePaymentModeChange = (nextMode: PaymentMode) => {
    setPayMode(nextMode);
    if (nextMode !== 'Cheque') {
      resetPaymentScreenshot();
    }
  };

  const activeFeeHeads = useMemo(
    () => feeHeads.filter((h) => h.isActive),
    [feeHeads],
  );

  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status === 'Active' && (effectiveBranch === 'ALL' || s.branchId === effectiveBranch),
      ),
    [students, effectiveBranch],
  );

  const scopedTransactions = useMemo(
    () =>
      transactions.filter(
        (t) => effectiveBranch === 'ALL' || t.branchId === effectiveBranch,
      ),
    [transactions, effectiveBranch],
  );

  const scopedStructures = useMemo(
    () =>
      feeStructures.filter(
        (f) => effectiveBranch === 'ALL' || f.branchId === effectiveBranch,
      ),
    [feeStructures, effectiveBranch],
  );

  const activeFilterBranch = effectiveBranch !== 'ALL' ? effectiveBranch : branchFilter;

  const classOptions = useMemo(
    () => getDistinctClasses(divisions, activeFilterBranch, CLASS_NAMES),
    [divisions, activeFilterBranch],
  );

  const anyDivisionsExist = useMemo(() => {
    return divisions.some(
      (d) =>
        (activeFilterBranch === 'ALL' || d.branchId === activeFilterBranch) &&
        Boolean(d.divisionName?.trim()) &&
        d.divisionName.trim().toLowerCase() !== 'no division',
    );
  }, [divisions, activeFilterBranch]);

  const availableDivisionsForClass = useMemo(() => {
    if (classFilter === 'ALL') return [];
    const set = new Set<string>();
    divisions.forEach((d) => {
      if (
        (activeFilterBranch === 'ALL' || d.branchId === activeFilterBranch) &&
        d.className === classFilter &&
        d.divisionName?.trim() &&
        d.divisionName.trim().toLowerCase() !== 'no division'
      ) {
        set.add(d.divisionName.trim());
      }
    });
    scopedStudents.forEach((s) => {
      if (
        (activeFilterBranch === 'ALL' || s.branchId === activeFilterBranch) &&
        s.className === classFilter &&
        s.divisionName?.trim() &&
        s.divisionName.trim().toLowerCase() !== 'no division'
      ) {
        set.add(s.divisionName.trim());
      }
    });
    return Array.from(set);
  }, [divisions, scopedStudents, activeFilterBranch, classFilter]);

  const studentFeeRows = useMemo(() => {
    return scopedStudents.map((s) => {
      const snap = resolveStudentFeeSnapshot(
        s,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
        transactions,
      );
      const overdue = snap.balance > 0 ? daysOverdue(snap.effectiveDueDate) : 0;
      const paidPercent =
        snap.netFee > 0 ? Math.min(100, Math.round((s.paidAmount / snap.netFee) * 100)) : 100;
      return {
        ...s,
        netFee: snap.netFee,
        balance: snap.balance,
        feeState: snap.feeState,
        overdueDays: overdue,
        effectiveDueDate: snap.effectiveDueDate,
        isAnnualDueWholeYear: snap.isAnnualDueWholeYear,
        paidPercent,
      };
    });
  }, [scopedStudents, feeStructures, activeFeeHeads, academicSessions, branches, transactions]);

  const filteredStudentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return studentFeeRows.filter((stu) => {
      if (effectiveBranch === 'ALL' && branchFilter !== 'ALL' && stu.branchId !== branchFilter) {
        return false;
      }
      if (classFilter !== 'ALL' && stu.className !== classFilter) {
        return false;
      }
      if (divisionFilter !== 'ALL' && stu.divisionName !== divisionFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && stu.feeState !== statusFilter) {
        return false;
      }
      if (fromDate && stu.effectiveDueDate < fromDate) {
        return false;
      }
      if (toDate && stu.effectiveDueDate > toDate) {
        return false;
      }
      if (q) {
        const hay = `${stu.name} ${stu.admissionNo} ${stu.parentName} ${stu.parentPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    studentFeeRows,
    studentSearch,
    effectiveBranch,
    branchFilter,
    classFilter,
    divisionFilter,
    statusFilter,
    fromDate,
    toDate,
  ]);

  const hasActiveStudentFilters =
    studentSearch.trim() !== '' ||
    branchFilter !== 'ALL' ||
    classFilter !== 'ALL' ||
    divisionFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    fromDate !== '' ||
    toDate !== '';

  const resetStudentFilters = () => {
    setStudentSearch('');
    setBranchFilter('ALL');
    setClassFilter('ALL');
    setDivisionFilter('ALL');
    setStatusFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  const filteredTransactions = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return scopedTransactions.filter((tx) => {
      if (receiptModeFilter !== 'ALL' && tx.paymentMode !== receiptModeFilter) return false;
      if (receiptStatusFilter !== 'ALL' && tx.status !== receiptStatusFilter) return false;
      const txDate = (tx.date || '').slice(0, 10);
      if (receiptFromDate && (!txDate || txDate < receiptFromDate)) return false;
      if (receiptToDate && (!txDate || txDate > receiptToDate)) return false;
      if (q) {
        const stu = students.find((s) => s.id === tx.studentId);
        const hay = `${tx.receiptNo} ${stu?.name || ''} ${stu?.admissionNo || ''} ${tx.feeHead} ${tx.remarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    scopedTransactions,
    receiptSearch,
    receiptModeFilter,
    receiptStatusFilter,
    receiptFromDate,
    receiptToDate,
    students,
  ]);

  const hasActiveReceiptFilters =
    receiptSearch.trim() !== '' ||
    receiptModeFilter !== 'ALL' ||
    receiptStatusFilter !== 'ALL' ||
    receiptFromDate !== '' ||
    receiptToDate !== '';

  const resetReceiptFilters = () => {
    setReceiptSearch('');
    setReceiptModeFilter('ALL');
    setReceiptStatusFilter('ALL');
    setReceiptFromDate('');
    setReceiptToDate('');
  };

  const filteredReceiptsTotal = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.status !== 'Cancelled')
        .reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions],
  );

  // Executive KPIs
  const paidReceipts = useMemo(
    () => scopedTransactions.filter((t) => t.status === 'Completed'),
    [scopedTransactions],
  );
  const totalCollected = useMemo(
    () => paidReceipts.reduce((sum, t) => sum + t.amount, 0),
    [paidReceipts],
  );
  const pendingBalanceTotal = useMemo(
    () => studentFeeRows.reduce((sum, s) => sum + s.balance, 0),
    [studentFeeRows],
  );
  const pendingStudentsCount = useMemo(
    () => studentFeeRows.filter((s) => s.balance > 0).length,
    [studentFeeRows],
  );
  const overdueRows = useMemo(
    () => studentFeeRows.filter((s) => s.balance > 0 && s.overdueDays > 0),
    [studentFeeRows],
  );
  const overdueAmountTotal = useMemo(
    () => overdueRows.reduce((sum, s) => sum + s.balance, 0),
    [overdueRows],
  );
  const pendingCancellationCount = useMemo(
    () => scopedTransactions.filter((t) => t.status === 'Pending Cancellation').length,
    [scopedTransactions],
  );

  const activeDetailStudentId =
    selectedDetailStudentId !== undefined ? selectedDetailStudentId : localDetailStudentId;

  const openStudentDetail = (studentId: string) => {
    if (onSelectStudent) {
      onSelectStudent(studentId);
    } else {
      setLocalDetailStudentId(studentId);
    }
  };

  const closeStudentDetail = () => {
    if (onCloseStudent) {
      onCloseStudent();
    } else {
      setLocalDetailStudentId(null);
    }
  };

  const activeDetailStudent = useMemo(
    () =>
      activeDetailStudentId ? students.find((s) => s.id === activeDetailStudentId) || null : null,
    [students, activeDetailStudentId],
  );

  useEffect(() => {
    if (!activeDetailStudentId || role === 'parent') return;
    let cancelled = false;
    setModifyFeeModalOpen(false);
    setFeeEditError(null);
    setDetailFeeRefreshing(true);

    const target = students.find((s) => s.id === activeDetailStudentId);
    if (target) {
      const snap = resolveStudentFeeSnapshot(
        target,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
        transactions,
      );
      const ledger = buildStudentHeadLedger(
        target,
        snap.mappedStructure,
        activeFeeHeads,
        snap.discountAmount,
        transactions,
        snap.termSchedule,
      );
      const defaultHeads = ledger.rows
        .filter((r) => r.remaining > 0)
        .map((r) => r.head.name);
      const initialHeads =
        defaultHeads.length > 0
          ? defaultHeads
          : ledger.rows.map((r) => r.head.name);
      const initialSum = computeSelectedHeadsDue(ledger.rows, initialHeads);
      const initialAmount = initialSum > 0 ? initialSum : snap.balance;
      setPayStudentId(target.id);
      setPayFeeHeads(initialHeads);
      setPayAmount(initialAmount > 0 ? String(initialAmount) : '');
      setPayRemarks('');
      resetPaymentScreenshot();
    }

    fetchStudentFeeDetails(activeDetailStudentId)
      .catch(() => {
        // Keep current cached state on transient failure
      })
      .finally(() => {
        if (!cancelled) setDetailFeeRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDetailStudentId, role, fetchStudentFeeDetails]);

  // =========================================================================
  // PARENT PORTAL VIEW
  // =========================================================================
  if (role === 'parent') {
    const matchedStudent =
      students.find(
        (s) => s.id === parentStudentId || s.promotedFromStudentId === parentStudentId,
      ) ||
      (students.length > 0 && !daycareChildren.some((d) => d.id === parentStudentId)
        ? students[0]
        : null);
    const daycareOnlyChild = !matchedStudent
      ? daycareChildren.find((d) => d.id === parentStudentId) || null
      : null;

    if (daycareOnlyChild) {
      const dcSnap = computeDaycareHourlyChargeSnapshot(daycareOnlyChild, daycareAttendance);
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Parent Fee Portal · Daycare"
            title={`${daycareOnlyChild.childName} (${daycareOnlyChild.enrollmentNo})`}
            subtitle={`${getBranchName(daycareOnlyChild.branchId)} · ${
              daycareOnlyChild.billingType === 'hourly'
                ? `Per Hour Plan (${formatINR(daycareOnlyChild.hourlyRate)}/hr)`
                : `Fixed Monthly Plan (${formatINR(daycareOnlyChild.monthlyFee)}/mo)`
            }`}
          />
          <div className="luxury-card rounded-3xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#ECFDF5] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
                Daycare Fee Summary
              </p>
              <h3 className="text-lg font-bold text-slate-900">
                Balance Due: {formatINR(dcSnap.balanceTillNow)}
              </h3>
              <p className="text-xs text-slate-600 tabular-nums">
                Charged till now: {formatINR(dcSnap.chargedTillNow)} · Paid so far:{' '}
                {formatINR(daycareOnlyChild.paidAmount)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/daycare';
              }}
              className={primaryButtonClassName}
            >
              <CreditCard className="w-4 h-4" />
              <span>Pay Online via Daycare Portal</span>
            </button>
          </div>
        </div>
      );
    }

    const child = matchedStudent || students[0];
    if (!child) return null;
    const {
      mappedStructure: parentStructure,
      netFee,
      discountAmount,
      balance: pendingDue,
      feeState: status,
      effectiveDueDate,
      isAnnualDueWholeYear,
      termSchedule: parentTermSchedule,
    } = resolveStudentFeeSnapshot(
      child,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
      transactions,
    );
    const childBranch = branches.find((b) => b.id === child.branchId);
    const childTxs = transactions.filter(
      (t) => t.studentId === child.id && t.status !== 'Cancelled',
    );
    const childStorePurchases = storePurchases
      .filter((p) => p.studentId === child.id)
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const paidPct = netFee > 0 ? Math.min(100, Math.round((child.paidAmount / netFee) * 100)) : 100;
    const parentLedger = buildStudentHeadLedger(
      child,
      parentStructure,
      activeFeeHeads,
      discountAmount,
      transactions,
      parentTermSchedule,
    );
    const normalizedParentSelected = (() => {
      if (parentSelectedFeeHeads === null) {
        const defaultDue = parentLedger.rows.filter((r) => r.remaining > 0).map((r) => r.head.name);
        return defaultDue.length > 0 ? defaultDue : parentLedger.rows.map((r) => r.head.name);
      }
      const dueNames = new Set(
        parentLedger.rows.filter((r) => r.remaining > 0 || r.net === 0).map((r) => r.head.name),
      );
      return parentSelectedFeeHeads.filter((n) => dueNames.has(n));
    })();
    const parentSelectedHeadTotal = computeSelectedHeadsDue(
      parentLedger.rows,
      normalizedParentSelected,
    );
    const parentSuggestedAmount =
      parentSelectedHeadTotal > 0
        ? Math.min(pendingDue > 0 ? pendingDue : parentSelectedHeadTotal, parentSelectedHeadTotal)
        : 0;
    const displayedParentPayAmount =
      parentPayAmount !== null
        ? parentPayAmount
        : parentSuggestedAmount > 0
          ? String(parentSuggestedAmount)
          : '';
    const resolvedParentPayAmount = Math.max(
      0,
      Math.round(Number(displayedParentPayAmount) || 0),
    );
    const parentRemainingAfterPay = Math.max(0, pendingDue - resolvedParentPayAmount);
    const parentAllocation = allocateCurrentPaymentLowestFirst(
      parentLedger.rows,
      normalizedParentSelected,
      resolvedParentPayAmount,
    );
    const parentHeadOptions = buildMultiSelectOptions(
      parentLedger.rows,
      normalizedParentSelected,
      parentAllocation.effectiveDueByHead,
      parentAllocation.displayAllocatedByHead,
    );
    const parentAmountInvalid =
      pendingDue <= 0 ||
      normalizedParentSelected.length === 0 ||
      resolvedParentPayAmount <= 0 ||
      (pendingDue > 0 && resolvedParentPayAmount > pendingDue);

    const handleParentHeadsChange = (nextHeads: string[]) => {
      setParentSelectedFeeHeads(nextHeads);
      const nextSum = computeSelectedHeadsDue(parentLedger.rows, nextHeads);
      const nextSuggested =
        nextSum > 0 ? Math.min(pendingDue > 0 ? pendingDue : nextSum, nextSum) : 0;
      setParentPayAmount(nextSuggested > 0 ? String(nextSuggested) : '');
    };

    const handleOpenParentGateway = () => {
      if (parentAmountInvalid) return;
      setParentGatewayError(null);
      setParentGatewayOpen(true);
    };

    const handleConfirmDummyGatewayPayment = async () => {
      if (parentAmountInvalid || parentGatewayProcessing) return;
      setParentGatewayProcessing(true);
      setParentGatewayError(null);
      try {
        await new Promise((resolve) => setTimeout(resolve, 450));
        const effectiveParentHeads =
          parentAllocation.allocatedRows.length > 0
            ? parentAllocation.allocatedRows.map((r) => r.head.name)
            : normalizedParentSelected;
        const tx = await payOnlineFeeGateway({
          studentId: child.id,
          amount: resolvedParentPayAmount,
          feeHead: effectiveParentHeads.join(' + '),
          feeHeads: effectiveParentHeads,
          headAllocations: parentAllocation.allocatedByHead,
          gatewayChannel: parentGatewayChannel,
        });
        setParentGatewayOpen(false);
        setParentSelectedFeeHeads(null);
        setParentPayAmount(null);
        if (tx) {
          setReceiptTx(tx);
        }
      } catch (err) {
        setParentGatewayError(
          err instanceof Error ? err.message : 'Unable to complete dummy online payment.',
        );
      } finally {
        setParentGatewayProcessing(false);
      }
    };

    return (
      <div className="space-y-3.5">
        <PageHeader
          eyebrow="School Fees"
          title="Fee Details & Receipts"
          subtitle={`${child.name} · ${child.className}${
            child.divisionName && child.divisionName.trim().toLowerCase() !== 'no division'
              ? ` (${child.divisionName})`
              : ''
          } · ${getBranchName(child.branchId)} · AY ${child.academicYear || childBranch?.academicYear || '2026-27'}`}
        />

        {/* Compact 2-Column Top Workspace: Left = KPIs + Fee Breakdown | Right = Online Payment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* LEFT: Compact KPI Cards Above + Progress & Fee Breakdown Below */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="grid grid-cols-3 gap-2">
              <KpiCard
                size="xxs"
                tone="lavender"
                icon={ReceiptIndianRupee}
                label="Yearly Fee"
                value={formatINR(netFee)}
                subtitle={
                  discountAmount > 0 ? `-${formatINR(discountAmount)} disc.` : 'Decided fee'
                }
              />
              <KpiCard
                size="xxs"
                tone="emerald"
                icon={CheckCircle2}
                label="Total Paid"
                value={formatINR(child.paidAmount)}
                subtitle={`${childTxs.length} receipt${childTxs.length === 1 ? '' : 's'}`}
              />
              <KpiCard
                size="xxs"
                highlighted
                tone={pendingDue > 0 ? 'amber' : 'emerald'}
                icon={Wallet}
                label="Balance Due"
                value={formatINR(pendingDue)}
                badge={<StatusLabel label={status} tone={getToneForStatus(status)} />}
                subtitle={
                  isAnnualDueWholeYear
                    ? `Till ${formatShortDate(effectiveDueDate)}`
                    : `Due ${formatShortDate(effectiveDueDate)}`
                }
              />
            </div>

            <div className="flex-1 flex flex-col luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#EFEBF5] bg-[#FAF9FC] space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">Fee Breakdown &amp; Progress</span>
                  <span className="font-bold text-[#047857] tabular-nums">{paidPct}% Paid</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EFEBF5] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#059669] transition-all"
                    style={{width: `${paidPct}%`}}
                  />
                </div>
              </div>

              <div className="flex-1 flex flex-col divide-y divide-[#F2EEF7]">
                {parentLedger.rows.map((row) => (
                  <div
                    key={row.head.id}
                    className={`px-4 py-2 flex items-center justify-between gap-2 text-xs ${
                      row.carriedForwardToTerm2 ? 'bg-[#FFFBEB]/60' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{row.head.name}</p>
                      <p className="text-[10.5px] text-slate-500">
                        {row.termPhase ? row.periodLabel : row.head.frequency}
                        {row.carriedForwardToTerm2 && (
                          <span className="ml-1 font-semibold text-[#B45309]">
                            · C/F {formatINR(row.remaining)} to 2nd Term
                          </span>
                        )}
                        {row.carryForwardAmount > 0 && (
                          <span className="ml-1 font-semibold text-[#5B21B6]">
                            · +{formatINR(row.carryForwardAmount)} 1st Term C/F
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 tabular-nums">{formatINR(row.net)}</p>
                      {row.remaining === 0 && row.net > 0 ? (
                        <p className="text-[10px] font-semibold text-[#047857]">Settled</p>
                      ) : row.alreadyPaid > 0 ? (
                        <p className="text-[10px] text-slate-500 tabular-nums">
                          Paid {formatINR(row.alreadyPaid)} · Bal {formatINR(row.remaining)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Compact Online Fee Payment */}
          <div className="lg:col-span-7 flex flex-col luxury-card rounded-3xl border border-[#DDD6FE] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBF5] pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Online Fee Payment</h2>
                <StatusLabel label="Dummy Gateway · Test Mode" tone="sky" />
              </div>
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8]"
                title="Simulated gateway active until live provider is finalised; receipts generate instantly."
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Instant official receipt</span>
              </span>
            </div>

            {pendingDue <= 0 ? (
              <div className="flex-1 flex flex-col justify-center rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-[#047857] mx-auto" />
                <p className="text-sm font-bold text-[#047857]">All School Fees Paid</p>
                <p className="text-xs text-[#065F46]">
                  The decided yearly fee of {formatINR(netFee)} has been paid in full.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between gap-3">
                <FeeHeadMultiSelect
                  label="Select Fee Heads for Online Payment"
                  heads={parentHeadOptions}
                  selected={normalizedParentSelected}
                  onChange={handleParentHeadsChange}
                  enteredAmount={resolvedParentPayAmount}
                  unallocatedAmount={parentAllocation.unallocatedAmount}
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-2.5 border-t border-[#EFEBF5]">
                  <div className="sm:col-span-4">
                    <FieldLabel label="Amount to Pay (₹)" />
                    <input
                      type="number"
                      min={1}
                      max={pendingDue > 0 ? pendingDue : undefined}
                      value={displayedParentPayAmount}
                      onChange={(e) => setParentPayAmount(e.target.value)}
                      disabled={pendingDue <= 0}
                      placeholder="Enter amount"
                      className={`${inputClassName} h-10 tabular-nums font-bold`}
                    />
                  </div>

                  <div className="sm:col-span-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 h-10 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 font-medium truncate">Remaining</span>
                    <strong className="text-[#5B21B6] font-bold tabular-nums shrink-0">
                      {formatINR(parentRemainingAfterPay)}
                    </strong>
                  </div>

                  <div className="sm:col-span-4">
                    <button
                      type="button"
                      disabled={parentAmountInvalid}
                      onClick={handleOpenParentGateway}
                      className={`w-full ${primaryButtonClassName} h-10 px-3 disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span className="truncate">Pay {formatINR(resolvedParentPayAmount)}</span>
                    </button>
                  </div>
                </div>

                {pendingDue > 0 && resolvedParentPayAmount > pendingDue && (
                  <p className="text-[11px] text-[#BE123C] font-medium">
                    Cannot exceed balance due ({formatINR(pendingDue)}).
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* FULL WIDTH BOTTOM: Compact Paid Receipts */}
        <div className="luxury-card rounded-3xl border border-[#EAE6F0] border-t-[3px] border-t-[#10B981] bg-white overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Paid Receipts</h2>
            <span className="rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-bold text-[#047857] tabular-nums">
              {childTxs.length} receipt{childTxs.length === 1 ? '' : 's'}
            </span>
          </div>

          {childTxs.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={ReceiptIndianRupee}
                title="No fee receipts recorded yet"
                description="Once a school fee payment is collected, your official digital receipts will appear here."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {childTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 hover:bg-[#FAF8FF] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                      <ReceiptIndianRupee className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-bold text-slate-900">{tx.receiptNo}</p>
                        {tx.forwardedToParent !== false && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                            <Send className="w-2.5 h-2.5" />
                            <span>Forwarded</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2.5 ml-auto shrink-0">
                    <span className="text-xs sm:text-sm font-bold tabular-nums text-slate-900">
                      {formatINR(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptTx(tx)}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#BE123C]" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Other Collections: Store Purchase Receipts (separate from regular school fees) */}
        <div className="luxury-card rounded-3xl border border-[#FED7AA] border-t-[3px] border-t-[#EA580C] bg-white overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#FFEDD5] bg-[#FFF8F1] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingBag className="w-4 h-4 text-[#C2410C] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Other Collections · Store Receipts
                </h2>
                <p className="text-[11px] text-slate-500">
                  Extra school store purchases kept separate from regular school fees
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#FFEDD5] border border-[#FDBA74] px-2.5 py-0.5 text-[11px] font-bold text-[#9A3412] tabular-nums">
              {childStorePurchases.length} order{childStorePurchases.length === 1 ? '' : 's'}
            </span>
          </div>

          {childStorePurchases.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={ShoppingBag}
                title="No store purchase receipts yet"
                description="When you buy uniforms, books, bags, or stationery from the School Store, your receipts appear here."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {childStorePurchases.map((pur) => {
                const meta = getStoreReceiptDisplayMeta(pur);
                const itemSummary = (pur.items || [])
                  .map((it) => `${it.quantity} × ${it.itemName}`)
                  .join(', ');
                return (
                  <div
                    key={pur.id}
                    className={`px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-colors ${
                      meta.isPendingCash
                        ? 'bg-[#FFFDF5] hover:bg-[#FFFBEB]'
                        : 'hover:bg-[#FAF8FF]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          meta.isPendingCash
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : meta.isPartialCash
                              ? 'bg-[#FFEDD5] text-[#C2410C]'
                              : 'bg-[#ECFDF5] text-[#047857]'
                        }`}
                      >
                        {meta.isCod ? (
                          <IndianRupee className="w-4 h-4" />
                        ) : (
                          <ShoppingBag className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs sm:text-sm font-bold text-slate-900">
                            {pur.receiptNo}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              meta.isPendingCash
                                ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#B45309]'
                                : meta.isPartialCash
                                  ? 'bg-[#FFF7ED] border-[#FDBA74] text-[#C2410C]'
                                  : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                            }`}
                          >
                            {meta.isPendingCash
                              ? `COD · Pay ${formatINR(meta.cashDueAmount)} on Pickup`
                              : meta.isPartialCash
                                ? `Partial Cash · Due ${formatINR(meta.cashDueAmount)}`
                                : meta.isCod
                                  ? 'Cash Paid'
                                  : 'Paid'}
                          </span>
                          {meta.isForwarded && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                              <Send className="w-2.5 h-2.5" />
                              <span>Receipt Sent</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {itemSummary || 'School Store Items'} ·{' '}
                          {pur.createdAt ? formatShortDate(pur.createdAt.slice(0, 10)) : '—'} ·{' '}
                          {pur.paymentMode}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2.5 ml-auto shrink-0">
                      <div className="text-right tabular-nums">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                          {formatINR(pur.totalAmount)}
                        </span>
                        {meta.cashDueAmount > 0 && (
                          <span className="text-[10px] font-semibold text-[#B45309] block">
                            Due {formatINR(meta.cashDueAmount)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedStoreReceipt(pur)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                          meta.isPendingCash
                            ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                            : 'border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                        }`}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <StoreCouponsPanel
          student={child}
          isParentView
          filter="history"
          hideWhenEmpty
          className=""
        />

        {daycareChildren.some((dc) => dc.billingType === 'hourly') && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider px-1">
              Daycare Per-Hour Charges (Till Current Time)
            </h3>
            {daycareChildren
              .filter((dc) => dc.billingType === 'hourly')
              .map((dc) => {
                const snap = computeDaycareHourlyChargeSnapshot(dc, daycareAttendance);
                return (
                  <div
                    key={dc.id}
                    className="luxury-card rounded-2xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] via-[#FAF8FF] to-white px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {dc.childName} ({dc.enrollmentNo}) · {getBranchName(dc.branchId)}
                      </p>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        {formatINR(dc.hourlyRate)}/hr · {snap.totalHoursTillNow} hrs
                        {snap.liveSessionInTime
                          ? ` · Checked In ${formatTime12(snap.liveSessionInTime)}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 tabular-nums shrink-0">
                      <div>
                        <span className="text-[10.5px] text-slate-500 block">Charged</span>
                        <strong className="text-sm font-bold text-[#047857]">
                          {formatINR(snap.chargedTillNow)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-slate-500 block">Paid</span>
                        <strong className="text-sm font-bold text-slate-900">
                          {formatINR(dc.paidAmount)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-slate-500 block">Balance</span>
                        <strong className="text-sm font-bold text-[#BE123C]">
                          {formatINR(snap.balanceTillNow)}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        <Modal
          open={parentGatewayOpen}
          onClose={() => {
            if (!parentGatewayProcessing) {
              setParentGatewayOpen(false);
            }
          }}
          title="SanskarPay · Dummy Payment Gateway"
          subtitle="Simulated test checkout · No real bank or card charges are made"
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] to-white p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600">Student</span>
                <span className="font-bold text-slate-900">
                  {child.name} ({child.className})
                </span>
              </div>
              <div className="flex items-start justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600 shrink-0">Fee Heads</span>
                <span className="font-semibold text-slate-800 text-right">
                  {(parentAllocation.allocatedRows.length > 0
                    ? parentAllocation.allocatedRows.map((r) => r.head.name)
                    : normalizedParentSelected
                  ).join(' + ')}
                </span>
              </div>
              <div className="pt-2 border-t border-[#EFEBF5] flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Payable Amount</span>
                <strong className="text-xl font-bold text-[#4C1D95] tabular-nums">
                  {formatINR(resolvedParentPayAmount)}
                </strong>
              </div>
            </div>

            <div className="space-y-2">
              <FieldLabel label="Choose Dummy Payment Method" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      channel: 'UPI' as const,
                      title: 'UPI',
                      detail: 'parent@okaxis',
                    },
                    {
                      channel: 'Card' as const,
                      title: 'Card',
                      detail: '•••• 4242 (Test)',
                    },
                    {
                      channel: 'Net Banking' as const,
                      title: 'Net Banking',
                      detail: 'Demo Bank Ltd.',
                    },
                  ] as const
                ).map((opt) => {
                  const active = parentGatewayChannel === opt.channel;
                  return (
                    <button
                      key={opt.channel}
                      type="button"
                      onClick={() => setParentGatewayChannel(opt.channel)}
                      className={`rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? 'border-[#6D28D9] bg-[#F5F3FF] ring-2 ring-[#EDE9FE]'
                          : 'border-[#EAE6F0] bg-white hover:border-[#DDD6FE]'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{opt.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[11.5px] text-[#047857] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Test Mode: Clicking Pay Now confirms a dummy transaction, auto-generates your
                receipt, and forwards it to your parent login.
              </span>
            </div>

            {parentGatewayError && (
              <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                {parentGatewayError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={parentGatewayProcessing}
                onClick={() => setParentGatewayOpen(false)}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parentGatewayProcessing || parentAmountInvalid}
                onClick={handleConfirmDummyGatewayPayment}
                className={`${primaryButtonClassName} disabled:opacity-60`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {parentGatewayProcessing
                    ? 'Processing Dummy Payment...'
                    : `Complete Dummy Payment (${formatINR(resolvedParentPayAmount)})`}
                </span>
              </button>
            </div>
          </div>
        </Modal>

        <ReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
        <StorePurchaseReceiptModal
          receipt={selectedStoreReceipt}
          onClose={() => setSelectedStoreReceipt(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // STAFF / ADMIN ACTIONS
  // =========================================================================
  const openCollectForStudent = (studentId: string) => {
    const stu = students.find((s) => s.id === studentId) || scopedStudents[0];
    if (!stu) return;
    const snap = resolveStudentFeeSnapshot(
      stu,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
      transactions,
    );
    const ledger = buildStudentHeadLedger(
      stu,
      snap.mappedStructure,
      activeFeeHeads,
      snap.discountAmount,
      transactions,
      snap.termSchedule,
    );
    const defaultHeads = ledger.rows.filter((r) => r.remaining > 0).map((r) => r.head.name);
    const initialHeads =
      defaultHeads.length > 0 ? defaultHeads : ledger.rows.map((r) => r.head.name);
    const initialSum = computeSelectedHeadsDue(ledger.rows, initialHeads);
    const initialAmount = initialSum > 0 ? initialSum : snap.balance;
    setPayStudentId(stu.id);
    setPayFeeHeads(initialHeads);
    setPayAmount(initialAmount > 0 ? String(initialAmount) : '15000');
    setPayRemarks('');
    resetPaymentScreenshot();
    setCollectModalOpen(true);
  };

  const handleSelectPayStudent = (nextId: string) => {
    setPayStudentId(nextId);
    const stu = students.find((s) => s.id === nextId);
    if (stu) {
      const snap = resolveStudentFeeSnapshot(
        stu,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
        transactions,
      );
      const ledger = buildStudentHeadLedger(
        stu,
        snap.mappedStructure,
        activeFeeHeads,
        snap.discountAmount,
        transactions,
        snap.termSchedule,
      );
      const defaultHeads = ledger.rows.filter((r) => r.remaining > 0).map((r) => r.head.name);
      const initialHeads =
        defaultHeads.length > 0 ? defaultHeads : ledger.rows.map((r) => r.head.name);
      const initialSum = computeSelectedHeadsDue(ledger.rows, initialHeads);
      const initialAmount = initialSum > 0 ? initialSum : snap.balance;
      setPayFeeHeads(initialHeads);
      setPayAmount(initialAmount > 0 ? String(initialAmount) : '');
    }
  };

  const handleFeeHeadsSelectionChange = (
    nextHeads: string[],
    ledgerRows: StudentHeadLedgerRow[],
    studentIdOverride?: string,
  ) => {
    if (studentIdOverride && payStudentId !== studentIdOverride) {
      setPayStudentId(studentIdOverride);
    }
    setPayFeeHeads(nextHeads);
    const nextSum = computeSelectedHeadsDue(ledgerRows, nextHeads);
    setPayAmount(nextSum > 0 ? String(nextSum) : '');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(payAmount);
    if (!payStudentId || !Number.isFinite(amount) || amount <= 0 || submittingPay) return;
    if (payFeeHeads.length === 0) {
      setScreenshotError('Please select at least one fee head before submitting.');
      return;
    }
    if (payMode === 'Cheque' && pendingScreenshotDataUrl && !confirmedScreenshotUrl) {
      setScreenshotError('Please click Confirm Screenshot or remove the captured cheque photo first.');
      return;
    }
    const targetStu = students.find((s) => s.id === payStudentId);
    const targetSnap = targetStu
      ? resolveStudentFeeSnapshot(
          targetStu,
          feeStructures,
          activeFeeHeads,
          academicSessions,
          branches,
          transactions,
        )
      : null;
    const targetLedger = targetStu
      ? buildStudentHeadLedger(
          targetStu,
          targetSnap?.mappedStructure ?? null,
          activeFeeHeads,
          targetSnap?.discountAmount ?? 0,
          transactions,
          targetSnap?.termSchedule,
        )
      : null;
    const allocation = targetLedger
      ? allocateCurrentPaymentLowestFirst(targetLedger.rows, payFeeHeads, amount)
      : null;
    const effectiveFeeHeads =
      allocation && allocation.allocatedRows.length > 0
        ? allocation.allocatedRows.map((r) => r.head.name)
        : payFeeHeads;
    const joinedFeeHeads = effectiveFeeHeads.join(' + ');

    setSubmittingPay(true);
    try {
      const tx = await collectFeePayment({
        studentId: payStudentId,
        amount,
        discount: 0,
        paymentMode: payMode,
        feeHead: joinedFeeHeads,
        feeHeads: effectiveFeeHeads,
        headAllocations: allocation?.allocatedByHead,
        remarks: payRemarks,
        screenshotUrl: payMode === 'Cheque' ? confirmedScreenshotUrl : null,
      });
      setCollectModalOpen(false);
      setPayRemarks('');
      resetPaymentScreenshot();
      const nextBalance = Math.max(0, (targetSnap?.balance ?? selectedStudentBalance) - amount);
      setPayAmount(nextBalance > 0 ? String(nextBalance) : '');
      if (targetLedger && allocation) {
        const nextRemainingHeads = targetLedger.rows
          .filter((r) => r.remaining - (allocation.allocatedByHead[r.head.id] ?? 0) > 0)
          .map((r) => r.head.name);
        if (nextRemainingHeads.length > 0) {
          setPayFeeHeads(nextRemainingHeads);
        }
      }
      if (tx) setReceiptTx(tx);
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStructure) return;
    await updateFeeStructure(editingStructure);
    setEditingStructure(null);
  };

  const selectedPayStudent = students.find((s) => s.id === payStudentId);
  const selectedPaySnapshot = selectedPayStudent
    ? resolveStudentFeeSnapshot(
        selectedPayStudent,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
        transactions,
      )
    : null;
  const selectedStudentBalance = selectedPaySnapshot?.balance ?? 0;
  const enteredAmountNum = Math.max(0, Number(payAmount) || 0);
  const balanceAfterPay = Math.max(0, selectedStudentBalance - enteredAmountNum);
  const modalHeadLedger = selectedPayStudent
    ? buildStudentHeadLedger(
        selectedPayStudent,
        selectedPaySnapshot?.mappedStructure ?? null,
        activeFeeHeads,
        selectedPaySnapshot?.discountAmount ?? 0,
        transactions,
        selectedPaySnapshot?.termSchedule,
      )
    : null;
  const modalAllocation = modalHeadLedger
    ? allocateCurrentPaymentLowestFirst(modalHeadLedger.rows, payFeeHeads, enteredAmountNum)
    : null;

  const cancelReceiptModal = (
    <Modal
      open={!!cancelTargetTx}
      onClose={() => {
        if (!submittingCancel) {
          setCancelTargetTx(null);
          setCancelError(null);
        }
      }}
      title={
        role === 'super_admin'
          ? cancelTargetTx?.status === 'Pending Cancellation'
            ? 'Approve Receipt Cancellation'
            : 'Cancel Fee Receipt'
          : 'Request Receipt Cancellation'
      }
      subtitle={
        cancelTargetTx
          ? `${cancelTargetTx.receiptNo} · ${formatINR(cancelTargetTx.amount)} · ${cancelTargetTx.paymentMode}`
          : undefined
      }
      maxWidth="max-w-md"
    >
      {cancelTargetTx && (() => {
        const stu = students.find((s) => s.id === cancelTargetTx.studentId);
        const isApprovingPending =
          role === 'super_admin' && cancelTargetTx.status === 'Pending Cancellation';
        return (
          <form onSubmit={handleConfirmReceiptCancel} className="space-y-4">
            <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Student</span>
                <strong className="text-slate-900">{stu?.name || 'Student'}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Receipt Date · Mode</span>
                <strong className="text-slate-900">
                  {formatShortDate(cancelTargetTx.date)} · {cancelTargetTx.paymentMode}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Amount</span>
                <strong className="text-[#BE123C] tabular-nums">
                  {formatINR(cancelTargetTx.amount)}
                </strong>
              </div>
              {cancelTargetTx.remarks && (
                <div className="pt-1.5 border-t border-[#EAE6F0]">
                  <span className="text-slate-500 block">Receipt Remarks</span>
                  <p className="text-slate-800 font-medium mt-0.5">{cancelTargetTx.remarks}</p>
                </div>
              )}
            </div>

            <div>
              <FieldLabel
                label={isApprovingPending ? 'Approval Note (Optional)' : 'Cancellation Reason'}
                required={!isApprovingPending}
              />
              <textarea
                rows={3}
                required={!isApprovingPending}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  if (cancelError) setCancelError(null);
                }}
                placeholder={
                  isApprovingPending
                    ? 'Optional approval note...'
                    : 'Enter reason (e.g., Duplicate payment entry, cheque bounced, wrong fee head)...'
                }
                className="w-full rounded-xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70 transition-all"
              />
            </div>

            {cancelError && (
              <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3 py-2 text-xs font-medium text-[#BE123C]">
                {cancelError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingCancel}
                onClick={() => setCancelTargetTx(null)}
                className={secondaryButtonClassName}
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submittingCancel}
                className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BE123C] hover:bg-[#9F1239] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition-all disabled:opacity-60"
              >
                <Ban className="w-4 h-4" />
                <span>
                  {submittingCancel
                    ? 'Submitting...'
                    : role === 'super_admin'
                      ? isApprovingPending
                        ? 'Approve Cancellation'
                        : 'Confirm Cancellation'
                      : 'Submit Cancel Request'}
                </span>
              </button>
            </div>
          </form>
        );
      })()}
    </Modal>
  );

  // =========================================================================
  // STUDENT FEE & PREVIOUS RECEIPTS DETAIL VIEW
  // =========================================================================
  if (activeDetailStudentId) {
    if (!activeDetailStudent) {
      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={closeStudentDetail}
            className={secondaryButtonClassName}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Fees &amp; Receipts</span>
          </button>
          <EmptyState
            icon={UsersRound}
            title="Student record not found"
            description="This student may have been moved or removed from the active roster."
            action={
              <button
                type="button"
                onClick={closeStudentDetail}
                className={primaryButtonClassName}
              >
                Return to Fees &amp; Receipts
              </button>
            }
          />
        </div>
      );
    }

    const detailSnap = resolveStudentFeeSnapshot(
      activeDetailStudent,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
      transactions,
    );
    const branchObj = branches.find((b) => b.id === activeDetailStudent.branchId);
    const branchName = getBranchName(activeDetailStudent.branchId);
    const academicSessionYear =
      activeDetailStudent.academicYear?.trim() || branchObj?.academicYear || '2026-27';
    const hasDivision =
      Boolean(activeDetailStudent.divisionName?.trim()) &&
      activeDetailStudent.divisionName.trim().toLowerCase() !== 'no division';

    const {rows: headBreakdownRows, hasHeadDiscounts} = buildStudentHeadLedger(
      activeDetailStudent,
      detailSnap.mappedStructure,
      activeFeeHeads,
      detailSnap.discountAmount,
      transactions,
      detailSnap.termSchedule,
    );
    const headAmountsMap: Record<string, number> = {};
    for (const row of headBreakdownRows) {
      headAmountsMap[row.baseHeadId] = (headAmountsMap[row.baseHeadId] ?? 0) + row.gross;
    }

    const studentTransactions = transactions.filter((t) => t.studentId === activeDetailStudent.id);
    const activeReceiptCount = studentTransactions.filter((t) => t.status !== 'Cancelled').length;
    const paidPct =
      detailSnap.netFee > 0
        ? Math.min(100, Math.round((detailSnap.paidAmount / detailSnap.netFee) * 100))
        : 100;

    const openModifyFee = () => {
      setFeeEditError(null);
      const savedDiscounts = activeDetailStudent.feeHeadDiscounts || {};
      const hasSaved = Object.values(savedDiscounts).some((d) => Number(d?.value) > 0);
      if (hasSaved) {
        setModifyHeadDiscounts(
          Object.fromEntries(
            Object.entries(savedDiscounts).map(([k, v]) => [
              k,
              {type: v.type === 'percent' ? 'percent' : 'fixed', value: Number(v.value) || 0},
            ]),
          ),
        );
      } else if ((activeDetailStudent.discountAmount ?? 0) > 0 && activeFeeHeads.length > 0) {
        const preferredHead =
          activeFeeHeads.find((h) => h.id === 'fh-academic' && (headAmountsMap[h.id] ?? 0) > 0) ||
          activeFeeHeads.find((h) => (headAmountsMap[h.id] ?? 0) > 0) ||
          activeFeeHeads[0];
        setModifyHeadDiscounts(
          preferredHead
            ? {
                [preferredHead.id]: {
                  type: 'fixed',
                  value: Math.round(activeDetailStudent.discountAmount),
                },
              }
            : {},
        );
      } else {
        setModifyHeadDiscounts({});
      }
      setModifyFeeModalOpen(true);
    };

    const formStudentBalance = detailSnap.balance;
    const formAmountNum = Math.max(0, Number(payAmount) || 0);
    const formRemainingAfterPay = Math.max(0, formStudentBalance - formAmountNum);
    const detailAllocation = allocateCurrentPaymentLowestFirst(
      headBreakdownRows,
      payFeeHeads,
      formAmountNum,
    );
    const detailHeadSelectOptions = buildMultiSelectOptions(
      headBreakdownRows,
      payFeeHeads,
      detailAllocation.effectiveDueByHead,
      detailAllocation.displayAllocatedByHead,
    );

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Fees & Receipts · Student Fee Ledger"
          title={activeDetailStudent.name}
          subtitle={`${activeDetailStudent.admissionNo} · ${activeDetailStudent.className}${
            hasDivision ? ` (${activeDetailStudent.divisionName})` : ''
          } · ${branchName} · AY ${academicSessionYear} · Parent: ${activeDetailStudent.parentName} (${activeDetailStudent.parentPhone})`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {detailFeeRefreshing && (
                <span className="text-xs font-medium text-slate-500 px-2.5 py-1.5 rounded-xl bg-white border border-[#EAE6F0]">
                  Syncing fee details...
                </span>
              )}
              {canModifyStudentFee && (
                <button
                  type="button"
                  onClick={openModifyFee}
                  disabled={detailFeeRefreshing}
                  className={primaryButtonClassName}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Modify Fee</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeStudentDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Fees &amp; Receipts</span>
              </button>
            </div>
          }
        />

        {/* 2-Column Top Workspace: Left (5 cols) = KPI Cards Above + Mapped Fee Structure Below | Right (7 cols) = Collect Fee Payment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT: Compact KPI Cards Above + Mapped Fee Structure Below */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <KpiCard
                size="xxs"
                tone="sky"
                icon={ReceiptIndianRupee}
                label="Class Fee"
                value={formatINR(detailSnap.grossAnnualFee)}
                subtitle={
                  detailSnap.mappedStructure
                    ? `${detailSnap.mappedStructure.className} structure`
                    : 'Annual base fee'
                }
              />
              <KpiCard
                size="xxs"
                tone="amber"
                icon={Sparkles}
                label="Discount"
                value={formatINR(detailSnap.discountAmount)}
                subtitle={detailSnap.discountAmount > 0 ? 'Concession applied' : 'No concession'}
              />
              <KpiCard
                size="xxs"
                highlighted
                tone="lavender"
                icon={CreditCard}
                label="Decided Fee"
                value={formatINR(detailSnap.netFee)}
                subtitle={`${paidPct}% collected`}
              />
              <KpiCard
                size="xxs"
                tone="emerald"
                icon={CheckCircle2}
                label="Total Paid"
                value={formatINR(detailSnap.paidAmount)}
                subtitle={`${activeReceiptCount} active receipt${activeReceiptCount === 1 ? '' : 's'}`}
              />
              <div className="col-span-2 sm:col-span-2">
                <KpiCard
                  size="xxs"
                  highlighted
                  tone={detailSnap.balance > 0 ? 'rose' : 'emerald'}
                  icon={Wallet}
                  label="Balance Due"
                  value={formatINR(detailSnap.balance)}
                  badge={
                    <StatusLabel
                      label={detailSnap.feeState}
                      tone={getToneForStatus(detailSnap.feeState)}
                    />
                  }
                  subtitle={
                    detailSnap.isAnnualDueWholeYear
                      ? `Payable in ${academicSessionYear} (till ${formatShortDate(detailSnap.effectiveDueDate)})`
                      : `Due ${formatShortDate(detailSnap.effectiveDueDate)}`
                  }
                />
              </div>
            </div>

            {/* Mapped Fee Structure Card */}
            <div className="flex-1 flex flex-col luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Mapped Fee Structure</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeDetailStudent.className} · {branchName}
                  </p>
                </div>
                {canModifyStudentFee && (
                  <button
                    type="button"
                    onClick={openModifyFee}
                    disabled={detailFeeRefreshing}
                    className="min-h-[30px] px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-white text-xs font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              <div className="flex-1 flex flex-col divide-y divide-[#F2EEF7]">
                {headBreakdownRows.map((row) => (
                  <div
                    key={row.head.id}
                    className={`px-4 py-2 flex items-center justify-between gap-2 text-xs ${
                      row.carriedForwardToTerm2 ? 'bg-[#FFFBEB]/60' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{row.head.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.termPhase ? row.periodLabel : row.head.frequency}
                        {row.carriedForwardToTerm2 && (
                          <span className="ml-1.5 font-semibold text-[#B45309]">
                            · Carry Fwd {formatINR(row.remaining)} to 2nd Term
                          </span>
                        )}
                        {row.carryForwardAmount > 0 && (
                          <span className="ml-1.5 font-semibold text-[#5B21B6]">
                            · Incl. {formatINR(row.carryForwardAmount)} 1st Term C/F
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 tabular-nums">{formatINR(row.net)}</p>
                      {row.carryForwardAmount > 0 && (
                        <p className="text-[10.5px] font-semibold text-[#5B21B6] tabular-nums">
                          Payable w/ C/F: {formatINR(row.effectiveRemaining)}
                        </p>
                      )}
                      {row.alreadyPaid > 0 && row.remaining > 0 && (
                        <p className="text-[10.5px] text-slate-500 tabular-nums">
                          Paid {formatINR(row.alreadyPaid)} · Bal {formatINR(row.remaining)}
                        </p>
                      )}
                      {row.remaining === 0 && row.net > 0 && (
                        <p className="text-[10.5px] font-semibold text-[#047857]">Settled</p>
                      )}
                      {row.discountRupees > 0 && (
                        <p className="text-[10.5px] text-[#047857] font-semibold tabular-nums">
                          {formatINR(row.gross)} - {formatINR(row.discountRupees)}
                          {row.rule?.type === 'percent' ? ` (${row.rule.value}%)` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                ))}

                {!hasHeadDiscounts && detailSnap.discountAmount > 0 && (
                  <div className="px-4 py-2 flex items-center justify-between gap-2 text-xs bg-[#FFFBEB]">
                    <span className="font-semibold text-[#B45309]">Additional / Flat Discount</span>
                    <span className="font-bold text-[#047857] tabular-nums">
                      -{formatINR(detailSnap.discountAmount)}
                    </span>
                  </div>
                )}

                <div className="mt-auto px-4 py-2.5 bg-[#FAF8FF] flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                    Decided Annual Fee
                  </span>
                  <div className="text-right">
                    <span className="text-sm font-bold text-[#5B21B6] tabular-nums">
                      {formatINR(detailSnap.netFee)}
                    </span>
                    {detailSnap.discountAmount > 0 && (
                      <p className="text-[10.5px] text-slate-500 tabular-nums">
                        Base {formatINR(detailSnap.grossAnnualFee)} · Concession{' '}
                        {formatINR(detailSnap.discountAmount)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Collect Fee Payment Box */}
          <div className="lg:col-span-7 flex flex-col luxury-card rounded-3xl border border-[#EAE6F0] border-t-[3px] border-t-[#6D28D9] bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#EFEBF5] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                    <IndianRupee className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Collect Fee Payment</h3>
                    <p className="text-xs text-slate-500">
                      Record full or partial payment and forward digital receipt
                    </p>
                  </div>
                </div>
                {detailSnap.balance > 0 && (
                  <span className="rounded-xl bg-[#FFF1F3] border border-[#FECDD6] px-2.5 py-1 text-[11px] font-bold text-[#BE123C] tabular-nums shrink-0">
                    Due {formatINR(detailSnap.balance)}
                  </span>
                )}
              </div>

              {detailSnap.balance === 0 ? (
                <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#047857]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>All Fees Settled · Balance ₹0</span>
                  </div>
                  <p className="text-xs text-[#065F46]">
                    The decided annual fee of {formatINR(detailSnap.netFee)} has been paid in full.
                    {canModifyStudentFee ? ' Use Modify Fee above if adjustments are needed.' : ''}
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    if (payStudentId !== activeDetailStudent.id) {
                      setPayStudentId(activeDetailStudent.id);
                    }
                    void handleRecordPayment(e);
                  }}
                  className="flex-1 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                  {/* Row 1: Fee Heads Above */}
                  <FeeHeadMultiSelect
                    label="Select Fee Heads (Multiple Allowed)"
                    required
                    heads={detailHeadSelectOptions}
                    selected={payFeeHeads}
                    onChange={(nextHeads) =>
                      handleFeeHeadsSelectionChange(
                        nextHeads,
                        headBreakdownRows,
                        activeDetailStudent.id,
                      )
                    }
                    enteredAmount={formAmountNum}
                    unallocatedAmount={detailAllocation.unallocatedAmount}
                  />

                  {/* Row 2: Amount Received (Left) & Mode of Payment (Right) Horizontally */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <FieldLabel label="Amount Received (₹)" required />
                      <input
                        type="number"
                        min={1}
                        value={payAmount}
                        onChange={(e) => {
                          if (payStudentId !== activeDetailStudent.id) {
                            setPayStudentId(activeDetailStudent.id);
                          }
                          setPayAmount(e.target.value);
                        }}
                        required
                        className={inputClassName}
                      />
                    </div>

                    <div>
                      <FieldLabel label="Mode of Payment (Cash / Cheque)" required />
                      <PastelSelect
                        ariaLabel="Mode of Payment"
                        value={payMode}
                        onChange={(v) => handlePaymentModeChange(v as PaymentMode)}
                        options={COLLECTION_PAYMENT_MODES.map((m) => ({value: m, label: m}))}
                      />
                    </div>
                  </div>

                  {payMode === 'Cheque' && (
                    <PaymentScreenshotField
                      studentName={activeDetailStudent.name}
                      pendingDataUrl={pendingScreenshotDataUrl}
                      confirmedUrl={confirmedScreenshotUrl}
                      confirming={confirmingScreenshot}
                      error={screenshotError}
                      onPendingChange={(dataUrl) => {
                        setScreenshotError(null);
                        setConfirmedScreenshotUrl(null);
                        setPendingScreenshotDataUrl(dataUrl);
                      }}
                      onConfirmedChange={setConfirmedScreenshotUrl}
                      onConfirmingChange={setConfirmingScreenshot}
                      onError={setScreenshotError}
                    />
                  )}

                  {/* Row 2: Note / Reference (Left) | Remaining Balance (Right) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                    <div className="md:col-span-7">
                      <FieldLabel label="Note / Reference" />
                      <input
                        type="text"
                        value={payRemarks}
                        onChange={(e) => setPayRemarks(e.target.value)}
                        placeholder={
                          payMode === 'Cheque'
                            ? 'Cheque no., bank name, or installment note'
                            : 'Cash receipt note or installment reference'
                        }
                        className={inputClassName}
                      />
                    </div>

                    <div className="md:col-span-5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 h-10 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 font-medium truncate">
                        Remaining Balance
                      </span>
                      <strong className="text-[#5B21B6] font-bold tabular-nums shrink-0">
                        {formatINR(formRemainingAfterPay)}
                      </strong>
                    </div>
                  </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submittingPay ||
                      confirmingScreenshot ||
                      payFeeHeads.length === 0 ||
                      formAmountNum <= 0 ||
                      (payMode === 'Cheque' &&
                        Boolean(pendingScreenshotDataUrl && !confirmedScreenshotUrl))
                    }
                    className={`w-full ${primaryButtonClassName}`}
                  >
                    <IndianRupee className="w-4 h-4" />
                    <span>
                      {submittingPay
                        ? 'Generating & Forwarding Receipt...'
                        : 'Submit Payment & Forward Receipt'}
                    </span>
                  </button>
                </form>
              )}
          </div>
        </div>

        {/* FULL WIDTH BOTTOM: Previous Receipts History Section */}
        <div className="luxury-card rounded-3xl border border-[#EAE6F0] border-t-[3px] border-t-[#10B981] bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Previous Receipts ({studentTransactions.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Payment history and printable receipts for {activeDetailStudent.name}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-3 py-1.5 text-xs font-bold text-white shadow-2xs tabular-nums">
                  <ReceiptIndianRupee className="w-3.5 h-3.5 text-white/90 shrink-0" />
                  <span>
                    {activeReceiptCount} Receipt{activeReceiptCount === 1 ? '' : 's'} · Total{' '}
                    {formatINR(detailSnap.paidAmount)}
                  </span>
                </div>
              </div>

              {studentTransactions.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={ReceiptIndianRupee}
                    title="No previous receipts yet"
                    description="Record a payment from the Collect Fee panel above to generate the first numbered receipt for this student."
                  />
                </div>
              ) : (
                <div className="divide-y divide-[#F2EEF7]">
                  {studentTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8FF] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-lg bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-bold text-[#5B21B6]">
                            {tx.receiptNo}
                          </span>
                          <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                          <span className="text-[11px] text-slate-500 font-medium">
                            {formatShortDate(tx.date)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">{tx.feeHead}</span>
                          <span className="text-slate-400"> · </span>
                          <span>{tx.paymentMode}</span>
                          {tx.discount > 0 && (
                            <span className="ml-2 text-[#047857] font-semibold">
                              ({formatINR(tx.discount)} discount)
                            </span>
                          )}
                        </p>
                        {tx.remarks && <p className="text-[11px] text-slate-500">{tx.remarks}</p>}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <span
                          className={`text-sm font-bold tabular-nums mr-1 ${
                            tx.status === 'Cancelled'
                              ? 'text-[#BE123C] line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {formatINR(tx.amount)}
                        </span>
                        {tx.screenshotUrl && (
                          <a
                            href={tx.screenshotUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[34px] px-2.5 py-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Proof</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptTx(tx)}
                          className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>View Receipt</span>
                        </button>
                        {tx.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => openCancelReceiptModal(tx)}
                            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{role === 'super_admin' ? 'Cancel' : 'Req. Cancel'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
        </div>

        <StudentFeeModifyModal
          open={modifyFeeModalOpen}
          onClose={() => {
            setModifyFeeModalOpen(false);
            setFeeEditError(null);
          }}
          subtitle={`${activeDetailStudent.name} (${activeDetailStudent.admissionNo}) · ${branchName} · ${activeDetailStudent.className}`}
          branchId={activeDetailStudent.branchId}
          branchName={branchName}
          className={activeDetailStudent.className}
          feeStructureId={activeDetailStudent.feeStructureId}
          paidAmount={activeDetailStudent.paidAmount}
          fallbackAnnualFee={activeDetailStudent.annualFee ?? 0}
          fallbackHeadAmounts={headAmountsMap}
          initialHeadDiscounts={modifyHeadDiscounts}
          initialFlatDiscount={activeDetailStudent.discountAmount ?? 0}
          feeHeads={feeHeads}
          feeStructures={feeStructures}
          saving={savingFeeEdit}
          error={feeEditError}
          onSave={async (result) => {
            setFeeEditError(null);
            setSavingFeeEdit(true);
            try {
              await updateStudentFee(activeDetailStudent.id, {
                feeMode: result.feeMode,
                feeStructureId: result.feeStructureId,
                feeHeadAmounts: result.feeHeadAmounts,
                feeHeadDiscounts: result.feeHeadDiscounts,
                annualFee: result.annualFee,
                discountAmount: result.discountAmount,
                dueDate: activeDetailStudent.dueDate || DEFAULT_ANNUAL_DUE_DATE,
              });
              setModifyFeeModalOpen(false);
            } catch (err) {
              setFeeEditError(
                err instanceof Error ? err.message : 'Unable to update student fee.',
              );
            } finally {
              setSavingFeeEdit(false);
            }
          }}
        />

        <ReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
        {cancelReceiptModal}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Fees & Receipts"
        title="Fees & Receipts"
        subtitle="Student fee ledger, collections, digital receipts, and class fee rates"
        actions={
          <button
            type="button"
            onClick={() => openCollectForStudent(scopedStudents[0]?.id || 'stu-02')}
            className={primaryButtonClassName}
          >
            <IndianRupee className="w-4 h-4" />
            <span>Collect Fee</span>
          </button>
        }
      />

      {/* Top Row: Left = Reduced-size Financial KPI Cards | Right = Students, Receipts & Fee Rates Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Side: Reduced-size KPI Cards */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <KpiCard
            tone="emerald"
            icon={CheckCircle2}
            label="Total Collected"
            value={formatINR(totalCollected)}
            subtitle={`${paidReceipts.length} paid receipt${paidReceipts.length === 1 ? '' : 's'}`}
            size="xs"
          />
          <KpiCard
            tone="amber"
            icon={Wallet}
            label="Pending Balance"
            value={formatINR(pendingBalanceTotal)}
            subtitle={`${pendingStudentsCount} student${pendingStudentsCount === 1 ? '' : 's'} with due`}
            size="xs"
          />
          <KpiCard
            tone="rose"
            icon={AlertTriangle}
            label="Overdue Dues"
            value={formatINR(overdueAmountTotal)}
            subtitle={`${overdueRows.length} student${overdueRows.length === 1 ? '' : 's'} overdue`}
            size="xs"
          />
          <KpiCard
            tone="lavender"
            icon={CreditCard}
            label="Cancellations"
            value={pendingCancellationCount}
            subtitle="Awaiting approval"
            size="xs"
          />
        </div>

        {/* Right Side: Bold Action Toggle Cards (Distinct from White KPI Stat Cards) */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            aria-pressed={tab === 'students'}
            onClick={() => setTab('students')}
            className={`group rounded-2xl bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-3.5 text-left text-white transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
              tab === 'students'
                ? 'ring-2 ring-[#C4B5FD] ring-offset-2 shadow-[0_14px_26px_-10px_rgba(109,40,217,0.7)] -translate-y-0.5'
                : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5 shadow-[0_10px_22px_-10px_rgba(109,40,217,0.5)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <UsersRound className="w-4 h-4" />
              </span>
              {tab === 'students' ? (
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white">
                  Active
                </span>
              ) : (
                <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
              )}
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">Students</p>
              <p className="text-[10.5px] text-white/85 leading-tight mt-0.5">
                {scopedStudents.length} fee ledger{scopedStudents.length === 1 ? '' : 's'}
              </p>
            </div>
          </button>

          <button
            type="button"
            aria-pressed={tab === 'receipts'}
            onClick={() => setTab('receipts')}
            className={`group rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#1E40AF] p-3.5 text-left text-white transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
              tab === 'receipts'
                ? 'ring-2 ring-[#93C5FD] ring-offset-2 shadow-[0_14px_26px_-10px_rgba(37,99,235,0.7)] -translate-y-0.5'
                : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5 shadow-[0_10px_22px_-10px_rgba(37,99,235,0.5)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <ReceiptIndianRupee className="w-4 h-4" />
              </span>
              {tab === 'receipts' ? (
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white">
                  Active
                </span>
              ) : (
                <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
              )}
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">
                Receipts ({scopedTransactions.length})
              </p>
              <p className="text-[10.5px] text-white/85 leading-tight mt-0.5">
                Payments &amp; printables
              </p>
            </div>
          </button>

          <button
            type="button"
            aria-pressed={tab === 'structure'}
            onClick={() => setTab('structure')}
            className={`group rounded-2xl bg-gradient-to-br from-[#059669] via-[#047857] to-[#065F46] p-3.5 text-left text-white transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
              tab === 'structure'
                ? 'ring-2 ring-[#6EE7B7] ring-offset-2 shadow-[0_14px_26px_-10px_rgba(5,150,105,0.7)] -translate-y-0.5'
                : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5 shadow-[0_10px_22px_-10px_rgba(5,150,105,0.5)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <Settings2 className="w-4 h-4" />
              </span>
              {tab === 'structure' ? (
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white">
                  Active
                </span>
              ) : (
                <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
              )}
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">Fee Rates</p>
              <p className="text-[10.5px] text-white/85 leading-tight mt-0.5">
                Class fee matrix
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* DEFAULT VIEW: SEARCH & FILTERS + STUDENTS LIST TABLE */}
      {tab === 'students' && (
        <div className="space-y-4">
          {/* Filters Card */}
          <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Filter className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Filters</span>
              </span>
              {hasActiveStudentFilters && (
                <button
                  type="button"
                  onClick={resetStudentFilters}
                  className="text-xs font-semibold text-[#6D28D9] hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>

            {/* Search + Branch + Class + Division (if available) + Status + Dates */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search by name, admission no..."
                  className={`${inputClassName} pl-10 h-10`}
                />
              </div>

              {effectiveBranch === 'ALL' && branches.length > 1 && (
                <div className="w-full sm:w-44">
                  <PastelSelect
                    ariaLabel="Filter by branch"
                    value={branchFilter}
                    onChange={(val) => {
                      setBranchFilter(val);
                      setClassFilter('ALL');
                      setDivisionFilter('ALL');
                    }}
                    options={[
                      {value: 'ALL', label: 'All branches'},
                      ...branches.map((b) => ({value: b.id, label: b.name})),
                    ]}
                  />
                </div>
              )}

              <div className="w-full sm:w-40">
                <PastelSelect
                  ariaLabel="Filter by class"
                  value={classFilter}
                  onChange={(val) => {
                    setClassFilter(val);
                    setDivisionFilter('ALL');
                  }}
                  options={[
                    {value: 'ALL', label: 'All classes'},
                    ...classOptions.map((cls) => ({value: cls, label: cls})),
                  ]}
                />
              </div>

              {anyDivisionsExist && (
                <div className="w-full sm:w-44">
                  {classFilter === 'ALL' ? (
                    <PastelSelect
                      ariaLabel="Division"
                      value=""
                      onChange={() => undefined}
                      disabled
                      tone="peach"
                      placeholder="Division (pick class)"
                      options={[]}
                    />
                  ) : availableDivisionsForClass.length > 0 ? (
                    <PastelSelect
                      ariaLabel="Filter by division"
                      value={divisionFilter}
                      onChange={setDivisionFilter}
                      options={[
                        {value: 'ALL', label: 'All divisions'},
                        ...availableDivisionsForClass.map((div) => ({
                          value: div,
                          label: div,
                        })),
                      ]}
                    />
                  ) : null}
                </div>
              )}

              <div className="w-full sm:w-44">
                <PastelSelect
                  ariaLabel="Filter by fee status"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    {value: 'ALL', label: 'All fee statuses'},
                    {value: 'Overdue', label: 'Overdue'},
                    {value: 'Pending', label: 'Pending'},
                    {value: 'Paid', label: 'Paid'},
                  ]}
                />
              </div>

              <div className="w-[148px]">
                <input
                  type="date"
                  aria-label="From due date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className={`${inputClassName} h-10 text-xs`}
                />
              </div>

              <div className="w-[148px]">
                <input
                  type="date"
                  aria-label="To due date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => setToDate(e.target.value)}
                  className={`${inputClassName} h-10 text-xs`}
                />
              </div>
            </div>
          </div>

          {/* Students Fee List Table */}
          {filteredStudentRows.length === 0 ? (
            <EmptyState
              icon={UsersRound}
              title="No students match your filters"
              description="Try adjusting your search or clearing the active filters."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] bg-[#FFFBF6] text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th className="py-3.5 px-5">Student</th>
                        <th className="py-3.5 px-4">Branch</th>
                        <th className="py-3.5 px-4">Class</th>
                        <th className="py-3.5 px-4 text-right">Billed</th>
                        <th className="py-3.5 px-4 text-right">Paid</th>
                        <th className="py-3.5 px-4 text-right">Outstanding</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {filteredStudentRows.map((stu) => {
                        const hasDivision =
                          Boolean(stu.divisionName?.trim()) &&
                          stu.divisionName.trim().toLowerCase() !== 'no division';

                        return (
                          <tr key={stu.id} className="hover:bg-[#FAF8FF] transition-colors">
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${getPastelAvatarClass(
                                    stu.id,
                                  )}`}
                                >
                                  {getInitials(stu.name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">
                                    {stu.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {stu.admissionNo} · {stu.parentName}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700">
                              {getBranchName(stu.branchId)}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700">
                              <span className="font-medium text-slate-900">{stu.className}</span>
                              {hasDivision && (
                                <span className="text-slate-500"> · {stu.divisionName}</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums font-medium text-slate-900">
                              {formatINR(stu.netFee)}
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#047857]">
                              {formatINR(stu.paidAmount)}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right tabular-nums font-bold ${
                                stu.balance > 0 ? 'text-[#BE123C]' : 'text-slate-500'
                              }`}
                            >
                              {formatINR(stu.balance)}
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusLabel
                                label={stu.feeState}
                                tone={getToneForStatus(stu.feeState)}
                              />
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <button
                                type="button"
                                onClick={() => openStudentDetail(stu.id)}
                                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#E11D48] via-[#DB2777] to-[#7C3AED] text-xs font-semibold text-white hover:opacity-95 shadow-2xs"
                              >
                                Manage
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Student Fee Cards */}
              <div className="md:hidden space-y-3">
                {filteredStudentRows.map((stu) => {
                  const hasDivision =
                    Boolean(stu.divisionName?.trim()) &&
                    stu.divisionName.trim().toLowerCase() !== 'no division';
                  return (
                    <div
                      key={stu.id}
                      className="luxury-card rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#DDD6FE]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {stu.admissionNo} · {getBranchName(stu.branchId)} · {stu.className}
                            {hasDivision ? ` · ${stu.divisionName}` : ''}
                          </p>
                        </div>
                        <StatusLabel label={stu.feeState} tone={getToneForStatus(stu.feeState)} />
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3 text-xs">
                        <div>
                          <span className="text-[10.5px] text-slate-500 block">Billed</span>
                          <strong className="text-slate-900 tabular-nums">
                            {formatINR(stu.netFee)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[10.5px] text-slate-500 block">Paid</span>
                          <strong className="text-[#047857] tabular-nums">
                            {formatINR(stu.paidAmount)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[10.5px] text-slate-500 block">Outstanding</span>
                          <strong
                            className={`tabular-nums ${
                              stu.balance > 0 ? 'text-[#BE123C]' : 'text-slate-600'
                            }`}
                          >
                            {formatINR(stu.balance)}
                          </strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openStudentDetail(stu.id)}
                        className={`w-full ${primaryButtonClassName}`}
                      >
                        Manage
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* RECEIPTS VIEW */}
      {tab === 'receipts' && (
        <div className="space-y-4">
          <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Filter className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Filters</span>
              </span>
              {hasActiveReceiptFilters && (
                <button
                  type="button"
                  onClick={resetReceiptFilters}
                  className="text-xs font-semibold text-[#6D28D9] hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder="Search receipt no., student name, admission no., or fee head..."
                  className={`${inputClassName} pl-10 h-10`}
                />
              </div>

              <div className="w-36">
                <PastelSelect
                  ariaLabel="Filter by payment mode"
                  value={receiptModeFilter}
                  onChange={setReceiptModeFilter}
                  size="sm"
                  options={[
                    {value: 'ALL', label: 'All Modes'},
                    ...RECEIPT_FILTER_PAYMENT_MODES.map((m) => ({value: m, label: m})),
                  ]}
                />
              </div>
              <div className="w-40">
                <PastelSelect
                  ariaLabel="Filter by receipt status"
                  value={receiptStatusFilter}
                  onChange={setReceiptStatusFilter}
                  size="sm"
                  options={[
                    {value: 'ALL', label: 'All Statuses'},
                    {value: 'Completed', label: 'Completed'},
                    {value: 'Pending Cancellation', label: 'Pending Cancellation'},
                    {value: 'Cancelled', label: 'Cancelled'},
                  ]}
                />
              </div>
              <div className="w-[144px]">
                <input
                  type="date"
                  aria-label="Receipt from date"
                  title="From Date"
                  value={receiptFromDate}
                  onChange={(e) => setReceiptFromDate(e.target.value)}
                  className={`${inputClassName} h-10 text-xs`}
                />
              </div>
              <div className="w-[144px]">
                <input
                  type="date"
                  aria-label="Receipt to date"
                  title="To Date"
                  value={receiptToDate}
                  min={receiptFromDate || undefined}
                  onChange={(e) => setReceiptToDate(e.target.value)}
                  className={`${inputClassName} h-10 text-xs`}
                />
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-3.5 py-2 text-xs font-bold text-white shadow-[0_6px_16px_-6px_rgba(5,150,105,0.55)] tabular-nums">
                <ReceiptIndianRupee className="w-3.5 h-3.5 text-white/90 shrink-0" />
                <span>
                  {filteredTransactions.length} Receipt
                  {filteredTransactions.length === 1 ? '' : 's'} · Total{' '}
                  {formatINR(filteredReceiptsTotal)}
                </span>
              </div>
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={ReceiptIndianRupee}
              title={
                scopedTransactions.length === 0
                  ? 'No fee receipts recorded'
                  : 'No receipts match your filters'
              }
              description={
                scopedTransactions.length === 0
                  ? 'Collect a fee payment using the button above to generate a numbered official receipt.'
                  : 'Try clearing the search query or changing the payment mode or status filter.'
              }
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                        <th className="py-3.5 px-5">Receipt</th>
                        <th className="py-3.5 px-4">Student &amp; Class</th>
                        <th className="py-3.5 px-4">Fee Head &amp; Mode</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {filteredTransactions.map((tx) => {
                        const stu = students.find((s) => s.id === tx.studentId);
                        const studentName = stu?.name || 'Student';
                        return (
                          <tr key={tx.id} className="hover:bg-[#FAF8FF] transition-colors">
                            <td className="py-3.5 px-5">
                              <span className="inline-flex items-center rounded-lg bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-bold text-[#5B21B6]">
                                {tx.receiptNo}
                              </span>
                              <p className="text-[11px] text-slate-500 mt-1">
                                {formatShortDate(tx.date)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${getPastelAvatarClass(
                                    tx.studentId,
                                  )}`}
                                >
                                  {getInitials(studentName)}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">
                                    {studentName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {stu ? `${stu.className} · ${stu.divisionName}` : ''} ·{' '}
                                    {getBranchName(tx.branchId)}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-medium text-slate-800">{tx.feeHead}</p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-700">
                                  {tx.paymentMode}
                                </span>
                                {tx.discount > 0 && (
                                  <span className="inline-flex items-center rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-medium text-[#6D28D9]">
                                    Disc. {formatINR(tx.discount)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900">
                              {formatINR(tx.amount)}
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setReceiptTx(tx)}
                                  className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>Receipt</span>
                                </button>
                                {tx.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => openCancelReceiptModal(tx)}
                                    className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>
                                      {role === 'super_admin'
                                        ? tx.status === 'Pending Cancellation'
                                          ? 'Approve Cancel'
                                          : 'Cancel'
                                        : 'Req. Cancel'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {filteredTransactions.map((tx) => {
                  const stu = students.find((s) => s.id === tx.studentId);
                  return (
                    <div
                      key={tx.id}
                      className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#A7F3D0]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {stu?.name || 'Student'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {tx.receiptNo} · {formatShortDate(tx.date)}
                          </p>
                        </div>
                        <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                      </div>
                      <div className="flex items-center justify-between rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] px-3.5 py-2.5 text-xs">
                        <span className="text-slate-700 font-medium">
                          {tx.feeHead} · {tx.paymentMode}
                        </span>
                        <span className="tabular-nums text-sm font-bold text-slate-900">
                          {formatINR(tx.amount)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReceiptTx(tx)}
                          className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>View Receipt</span>
                        </button>
                        {tx.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => openCancelReceiptModal(tx)}
                            className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C]"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{role === 'super_admin' ? 'Cancel' : 'Req. Cancel'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* CLASS FEE RATES VIEW */}
      {tab === 'structure' &&
        (scopedStructures.length === 0 ? (
          <EmptyState
            icon={Settings2}
            title="No class fee rates configured"
            description="Configure class-wise fee structures under School Setup → Fee Management."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {scopedStructures.map((fs) => {
              const total = getStructureTotal(fs, activeFeeHeads);
              const taggedCount = students.filter(
                (s) =>
                  !s.feeOverride &&
                  (s.feeStructureId === fs.id ||
                    (!s.feeStructureId &&
                      s.branchId === fs.branchId &&
                      s.className === fs.className)),
              ).length;
              return (
                <div
                  key={fs.id}
                  className="luxury-card luxury-card-hover rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-[3px] w-full bg-gradient-to-r from-[#DDD6FE] via-[#FBCFE8] to-[#A7F3D0]" />
                    <div className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">{fs.className}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {getBranchName(fs.branchId)} · {taggedCount} tagged student
                            {taggedCount === 1 ? '' : 's'}
                          </p>
                        </div>
                        <span className="tabular-nums text-sm font-bold text-[#5B21B6] bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 rounded-full">
                          {formatINR(total)}
                        </span>
                      </div>

                      <div className="space-y-2 rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5 text-xs">
                        {activeFeeHeads.map((head) => (
                          <div
                            key={head.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="text-slate-600 truncate">{head.name}</span>
                            <span className="tabular-nums font-semibold text-slate-900">
                              {formatINR(getStructureHeadAmount(fs, head.id))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {isSuperOrAdminRole(role) && (
                    <div className="px-5 py-3 border-t border-[#EFEBF5] bg-[#FAF9FC]">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingStructure({
                            ...fs,
                            headAmounts: Object.fromEntries(
                              activeFeeHeads.map((h) => [
                                h.id,
                                getStructureHeadAmount(fs, h.id),
                              ]),
                            ),
                          })
                        }
                        className={`w-full ${secondaryButtonClassName}`}
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#6D28D9]" />
                        <span>Edit Fee Rates</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* Collect Fee Modal */}
      <Modal
        open={collectModalOpen}
        onClose={() => !submittingPay && setCollectModalOpen(false)}
        title="Collect Fee Payment"
        subtitle="Record full or partial payment and generate receipt"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <FieldLabel label="Select Student" required />
            <PastelSelect
              ariaLabel="Select Student"
              value={payStudentId}
              onChange={handleSelectPayStudent}
              options={scopedStudents.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.className} · ${s.divisionName} · ${getBranchName(s.branchId)})`,
              }))}
            />
            {selectedPayStudent && selectedPaySnapshot && (
              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Decided Fee</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatINR(selectedPaySnapshot.netFee)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Paid So Far</span>
                  <strong className="text-[#047857] tabular-nums">
                    {formatINR(selectedPayStudent.paidAmount)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Balance Due</span>
                  <strong className="text-[#6D28D9] tabular-nums">
                    {formatINR(selectedStudentBalance)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          <FeeHeadMultiSelect
            label="Select Fee Heads (Multiple Allowed)"
            required
            heads={
              modalHeadLedger && modalAllocation
                ? buildMultiSelectOptions(
                    modalHeadLedger.rows,
                    payFeeHeads,
                    modalAllocation.effectiveDueByHead,
                    modalAllocation.displayAllocatedByHead,
                  )
                : activeFeeHeads.map((h) => ({
                    id: h.id,
                    name: h.name,
                    amount: selectedPaySnapshot?.mappedStructure
                      ? getStructureHeadAmount(selectedPaySnapshot.mappedStructure, h.id)
                      : undefined,
                  }))
            }
            selected={payFeeHeads}
            onChange={(nextHeads) =>
              modalHeadLedger
                ? handleFeeHeadsSelectionChange(nextHeads, modalHeadLedger.rows)
                : setPayFeeHeads(nextHeads)
            }
            enteredAmount={enteredAmountNum}
            unallocatedAmount={modalAllocation?.unallocatedAmount ?? 0}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Amount Received (₹)" required />
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
                className={inputClassName}
              />
            </div>

            <div>
              <FieldLabel label="Mode of Payment (Cash / Cheque)" required />
              <PastelSelect
                ariaLabel="Mode of Payment"
                value={payMode}
                onChange={(v) => handlePaymentModeChange(v as PaymentMode)}
                options={COLLECTION_PAYMENT_MODES.map((m) => ({value: m, label: m}))}
              />
            </div>
          </div>

          {payMode === 'Cheque' && (
            <PaymentScreenshotField
              studentName={selectedPayStudent?.name || 'Student'}
              pendingDataUrl={pendingScreenshotDataUrl}
              confirmedUrl={confirmedScreenshotUrl}
              confirming={confirmingScreenshot}
              error={screenshotError}
              onPendingChange={(dataUrl) => {
                setScreenshotError(null);
                setConfirmedScreenshotUrl(null);
                setPendingScreenshotDataUrl(dataUrl);
              }}
              onConfirmedChange={setConfirmedScreenshotUrl}
              onConfirmingChange={setConfirmingScreenshot}
              onError={setScreenshotError}
            />
          )}

          <div>
            <FieldLabel label="Note / Reference" />
            <input
              value={payRemarks}
              onChange={(e) => setPayRemarks(e.target.value)}
              placeholder={
                payMode === 'Cheque'
                  ? 'Cheque number, bank name, or payment note...'
                  : 'Cash receipt note or installment reference...'
              }
              className={inputClassName}
            />
          </div>

          {selectedPayStudent && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/80 px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#065F46]">
                <Sparkles className="w-3.5 h-3.5" />
                Remaining Balance
              </span>
              <strong className="tabular-nums text-sm text-[#047857]">
                {formatINR(balanceAfterPay)}
              </strong>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
            <button
              type="button"
              disabled={submittingPay}
              onClick={() => setCollectModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submittingPay ||
                confirmingScreenshot ||
                payFeeHeads.length === 0 ||
                (payMode === 'Cheque' &&
                  Boolean(pendingScreenshotDataUrl && !confirmedScreenshotUrl))
              }
              className={primaryButtonClassName}
            >
              {submittingPay ? 'Generating & Forwarding...' : 'Submit Payment & Forward Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Fee Structure Modal */}
      <Modal
        open={!!editingStructure}
        onClose={() => setEditingStructure(null)}
        title="Edit Fee Rates"
        subtitle={
          editingStructure
            ? `${editingStructure.className} · ${getBranchName(editingStructure.branchId)}`
            : undefined
        }
      >
        {editingStructure && (
          <form onSubmit={handleSaveStructure} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {activeFeeHeads.map((head) => (
                <div key={head.id}>
                  <FieldLabel label={`${head.name} (₹)`} />
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={
                      (editingStructure.headAmounts?.[head.id] ??
                        getStructureHeadAmount(editingStructure, head.id)) ||
                      ''
                    }
                    onChange={(e) => {
                      const amt = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0);
                      setEditingStructure({
                        ...editingStructure,
                        headAmounts: {
                          ...(editingStructure.headAmounts || {}),
                          [head.id]: amt,
                        },
                      });
                    }}
                    className={inputClassName}
                  />
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-600">
                Updates all tagged students without custom fee overrides.
              </span>
              <span className="text-sm font-bold tabular-nums text-[#5B21B6] shrink-0">
                {formatINR(
                  activeFeeHeads.reduce(
                    (sum, h) =>
                      sum +
                      (Number(
                        editingStructure.headAmounts?.[h.id] ??
                          getStructureHeadAmount(editingStructure, h.id),
                      ) || 0),
                    0,
                  ),
                )}
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStructure(null)}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" className={primaryButtonClassName}>
                Save Structure
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
      {cancelReceiptModal}
    </div>
  );
};

const ReceiptModal: React.FC<{tx: FeeTransaction | null; onClose: () => void}> = ({
  tx,
  onClose,
}) => {
  const {branches, students, feeStructures, feeHeads, academicSessions} = useERP();
  if (!tx) return null;
  const branch = branches.find((b) => b.id === tx.branchId);
  const stu = students.find((s) => s.id === tx.studentId);
  const activeFeeHeads = feeHeads.filter((h) => h.isActive);
  const netBalance = stu
    ? resolveStudentFeeSnapshot(
        stu,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
      ).balance
    : 0;

  const isCancelled = tx.status === 'Cancelled';
  const isPendingCancellation = tx.status === 'Pending Cancellation';

  return (
    <Modal open={!!tx} onClose={onClose} title="Official Fee Receipt" maxWidth="max-w-lg">
      <div
        className={`printable-document relative bg-white rounded-3xl border overflow-hidden ${
          isCancelled ? 'border-[#FECDD6]' : 'border-[#EAE6F0]'
        }`}
      >
        {isCancelled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden select-none"
          >
            <span className="-rotate-[26deg] rounded-2xl border-4 border-[#BE123C]/25 bg-white/35 px-6 py-2 text-3xl sm:text-5xl font-black tracking-[0.22em] text-[#BE123C]/22 uppercase">
              CANCELLED
            </span>
          </div>
        )}
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="relative z-10 p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#EFEBF5] pb-4">
            <div>
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-10 w-auto object-contain mb-1.5"
              />
              <p className="text-sm font-bold text-slate-900">Sanskar Pre-school and Daycare</p>
              <p className="text-xs font-semibold text-slate-700">{branch?.name || 'Main Branch'}</p>
              <p className="text-xs text-slate-500 mt-0.5">{branch?.address}</p>
              <p className="text-xs text-slate-500">
                <PhoneLink phone={branch?.phone} fallback="" />
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold mb-1.5 ${
                  isCancelled
                    ? 'bg-[#FFF1F3] border-[#FECDD6] text-[#BE123C]'
                    : isPendingCancellation
                      ? 'bg-[#FEF9E7] border-[#FDE68A] text-[#B45309]'
                      : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                }`}
              >
                {tx.status}
              </span>
              <p className="text-[11px] font-bold text-slate-400">Receipt No.</p>
              <p className="text-sm font-bold text-[#BE123C]">{tx.receiptNo}</p>
              <p className="text-xs text-slate-500 mt-1">{formatShortDate(tx.date)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
            <div>
              <span className="text-slate-500 block">Student Name</span>
              <span className="font-bold text-slate-900 text-sm">{stu?.name || 'Student'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Admission No.</span>
              <span className="font-bold text-slate-900">{stu?.admissionNo || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Class &amp; Division</span>
              <span className="font-semibold text-slate-900">
                {stu?.className} · {stu?.divisionName}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Parent / Guardian</span>
              <span className="font-semibold text-slate-900">{stu?.parentName}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">{tx.feeHead}</span>
              <span
                className={`tabular-nums font-bold ${
                  isCancelled ? 'text-slate-400 line-through' : 'text-slate-900'
                }`}
              >
                {formatINR(tx.amount)}
              </span>
            </div>
            {tx.discount > 0 && (
              <div className="flex items-center justify-between text-xs text-[#6D28D9]">
                <span>Approved Discount</span>
                <span className="tabular-nums">- {formatINR(tx.discount)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-[#E5E0EE] flex items-center justify-between font-bold text-slate-900">
              <span>{isCancelled ? `Cancelled (${tx.paymentMode})` : `Total Paid (${tx.paymentMode})`}</span>
              <span
                className={`tabular-nums text-base ${
                  isCancelled ? 'text-[#BE123C] line-through' : 'text-[#047857]'
                }`}
              >
                {formatINR(tx.amount)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Remaining Annual Balance: {formatINR(netBalance)}</span>
            <span>Academic Year {branch?.academicYear || '2026-27'}</span>
          </div>

          {tx.remarks && <p className="text-xs text-slate-500">Remarks: {tx.remarks}</p>}

          {tx.screenshotUrl && (
            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={tx.screenshotUrl}
                  alt={`Payment screenshot for ${tx.receiptNo}`}
                  className="w-12 h-12 rounded-xl object-cover border border-[#EAE6F0] bg-white shrink-0"
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-slate-800">
                    {tx.paymentMode === 'Cheque' ? 'Cheque Photo' : 'Payment Proof'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">Attached proof</p>
                </div>
              </div>
              <a
                href={tx.screenshotUrl}
                target="_blank"
                rel="noreferrer"
                className="no-print px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1 shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View</span>
              </a>
            </div>
          )}

          {tx.forwardedToParent !== false && stu && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#047857]">
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>
                Auto-forwarded to parent <strong>{stu.parentName}</strong> (
                {stu.parentEmail ? stu.parentEmail : <PhoneLink phone={stu.parentPhone} />})
              </span>
            </div>
          )}

          <div className="pt-4 border-t border-[#F2EEF7] flex items-center justify-between text-xs text-slate-400">
            <span>Digital receipt · Sanskar Pre-school and Daycare</span>
            <span>Authorized Signature</span>
          </div>
        </div>
      </div>

      <div className="no-print flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={secondaryButtonClassName}>
          Close
        </button>
        <button type="button" onClick={() => window.print()} className={primaryButtonClassName}>
          <Printer className="w-4 h-4" />
          <span>Print Receipt</span>
        </button>
      </div>
    </Modal>
  );
};

interface FeeHeadMultiSelectOption {
  id: string;
  name: string;
  amount?: number;
  netAmount?: number;
  alreadyPaid?: number;
  allocatedAmount?: number;
  periodLabel?: string;
  carryForwardNote?: string;
  carriedForwardToTerm2?: boolean;
}

interface FeeHeadMultiSelectProps {
  label: string;
  required?: boolean;
  heads: FeeHeadMultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  enteredAmount?: number;
  unallocatedAmount?: number;
}

const FeeHeadMultiSelect: React.FC<FeeHeadMultiSelectProps> = ({
  label,
  required,
  heads,
  selected,
  onChange,
  enteredAmount,
  unallocatedAmount = 0,
}) => {
  const hasLiveAllocation = typeof enteredAmount === 'number';
  const liveAmountNum = hasLiveAllocation ? Math.max(0, Math.round(enteredAmount)) : 0;
  const selectableHeads = hasLiveAllocation
    ? heads.filter((h) => (h.amount ?? 0) > 0 || (h.netAmount ?? 0) === 0)
    : heads;
  const allSelected =
    selectableHeads.length > 0 && selectableHeads.every((h) => selected.includes(h.name));

  const toggleHead = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((n) => n !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  const toggleAll = () => {
    if (allSelected) {
      const firstTarget = selectableHeads[0] || heads[0];
      onChange(firstTarget ? [firstTarget.name] : []);
    } else {
      onChange((selectableHeads.length > 0 ? selectableHeads : heads).map((h) => h.name));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label={label} required={required} />
        <button
          type="button"
          onClick={toggleAll}
          className="text-[11px] font-semibold text-[#5B21B6] hover:underline mb-1"
        >
          {allSelected ? 'Select Single' : 'Select All Heads'}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {heads.map((h) => {
          const checked = selected.includes(h.name);
          const due = h.amount ?? 0;
          const net = h.netAmount ?? due;
          const alreadyPaid = h.alreadyPaid ?? 0;
          const allocated = h.allocatedAmount ?? 0;
          const paidPreviously = hasLiveAllocation && net > 0 && due === 0;
          const isFullAllocated = checked && liveAmountNum > 0 && due > 0 && allocated >= due;
          const isPartialAllocated =
            checked && liveAmountNum > 0 && due > 0 && allocated > 0 && allocated < due;
          const isZeroAllocated = checked && liveAmountNum > 0 && due > 0 && allocated === 0;

          return (
            <button
              key={h.id}
              type="button"
              disabled={paidPreviously}
              onClick={() => toggleHead(h.name)}
              className={`min-h-[38px] px-3 py-2 rounded-2xl border text-left text-xs flex items-center justify-between gap-2 transition-all ${
                paidPreviously
                  ? 'border-[#A7F3D0] bg-[#ECFDF5]/60 text-[#065F46] opacity-80 cursor-not-allowed'
                  : checked
                    ? 'border-[#8B5CF6] bg-[#F5F3FF] text-[#5B21B6] font-semibold shadow-2xs'
                    : 'border-[#EAE6F0] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                    paidPreviously
                      ? 'bg-[#059669] border-[#059669] text-white'
                      : checked
                        ? 'bg-[#6D28D9] border-[#6D28D9] text-white'
                        : 'border-slate-300 bg-white'
                  }`}
                >
                  {(checked || paidPreviously) && <Check className="w-3 h-3" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{h.name}</span>
                  {h.carryForwardNote ? (
                    <span className="block text-[9.5px] font-medium text-[#B45309] leading-tight">
                      {h.carryForwardNote}
                    </span>
                  ) : h.carriedForwardToTerm2 ? (
                    <span className="block text-[9.5px] font-medium text-[#B45309] leading-tight">
                      Till 31 Oct · Pending C/F to 2nd Term
                    </span>
                  ) : h.periodLabel ? (
                    <span className="block text-[9.5px] font-normal text-slate-500 leading-tight">
                      {h.periodLabel}
                    </span>
                  ) : null}
                  {alreadyPaid > 0 && due > 0 && (
                    <span className="block text-[9.5px] font-normal text-slate-500 tabular-nums leading-tight">
                      Paid {formatINR(alreadyPaid)} of {formatINR(net)}
                    </span>
                  )}
                </span>
              </span>

              {paidPreviously ? (
                <span className="inline-flex items-center rounded-full bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-bold text-[#047857] shrink-0">
                  Paid
                </span>
              ) : isFullAllocated ? (
                <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-bold text-[#047857] shrink-0">
                  <span>{formatINR(allocated)}</span>
                  <span className="rounded bg-[#D1FAE5] px-1 py-0.5 text-[9px] uppercase">Full</span>
                </span>
              ) : isPartialAllocated ? (
                <span className="tabular-nums text-[11px] font-bold text-[#6D28D9] shrink-0">
                  {formatINR(allocated)}{' '}
                  <span className="font-medium text-slate-400">/ {formatINR(due)}</span>
                </span>
              ) : isZeroAllocated ? (
                <span className="tabular-nums text-[11px] font-medium text-slate-400 shrink-0">
                  ₹0 / {formatINR(due)}
                </span>
              ) : (
                typeof h.amount === 'number' &&
                h.amount > 0 && (
                  <span className="tabular-nums text-[11px] opacity-85 shrink-0">
                    {formatINR(h.amount)}
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>
      {selected.length === 0 ? (
        <p className="text-[11px] font-medium text-[#BE123C]">
          Select at least one fee head.
        </p>
      ) : hasLiveAllocation ? (
        liveAmountNum > 0 && unallocatedAmount > 0 ? (
          <p className="text-[11px] text-[#B45309] font-semibold tabular-nums">
            {formatINR(unallocatedAmount)} exceeds the remaining due of selected fee heads.
          </p>
        ) : null
      ) : (
        <p className="text-[11px] text-slate-500">
          Selected ({selected.length}): <strong className="text-slate-700">{selected.join(' + ')}</strong>
        </p>
      )}
    </div>
  );
};

interface PaymentScreenshotFieldProps {
  studentName: string;
  pendingDataUrl: string | null;
  confirmedUrl: string | null;
  confirming: boolean;
  error: string | null;
  onPendingChange: (next: string | null) => void;
  onConfirmedChange: (next: string | null) => void;
  onConfirmingChange: (next: boolean) => void;
  onError: (msg: string | null) => void;
}

const PaymentScreenshotField: React.FC<PaymentScreenshotFieldProps> = ({
  studentName,
  pendingDataUrl,
  confirmedUrl,
  confirming,
  error,
  onPendingChange,
  onConfirmedChange,
  onConfirmingChange,
  onError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Live camera is unavailable in this browser context. Use Device Camera / File Picker below.',
        );
        return;
      }
      setCameraStarting(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {facingMode: {ideal: 'environment'}},
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
        }
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Camera access blocked or unavailable (${err.message}).`
            : 'Camera access blocked or unavailable.',
        );
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError(null);
    try {
      const compressed = await readCompressedImageDataUrl(file, 1080);
      onPendingChange(compressed);
      setCameraOpen(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to read the selected screenshot.');
    }
  };

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is not ready yet. Please wait a moment and try again.');
      return;
    }
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Unable to capture frame from camera.');
      return;
    }
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    onError(null);
    onPendingChange(dataUrl);
    setCameraOpen(false);
  };

  const handleConfirmScreenshot = async () => {
    if (!pendingDataUrl || confirming) return;
    onError(null);
    onConfirmingChange(true);
    try {
      const uploaded = await uploadStorageFile({
        category: 'images',
        folder: 'fees',
        fileName: `${studentName}-fee-proof`,
        dataUrl: pendingDataUrl,
      });
      onConfirmedChange(uploaded.url);
      onPendingChange(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save payment screenshot.');
    } finally {
      onConfirmingChange(false);
    }
  };

  return (
    <div className="space-y-2">
      <FieldLabel label="Cheque Photo (Open Camera or Upload)" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFilePicked}
      />
      <input
        ref={cameraFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFilePicked}
      />

      {confirmedUrl ? (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={confirmedUrl}
              alt="Confirmed payment screenshot"
              className="w-14 h-14 rounded-xl object-cover border border-[#A7F3D0] bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 text-xs font-bold text-[#047857]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Screenshot Confirmed</span>
              </p>
              <a
                href={confirmedUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                <span>View Full Image</span>
              </a>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onConfirmedChange(null);
              onPendingChange(null);
              onError(null);
            }}
            className="px-2.5 py-1.5 rounded-xl border border-[#FECDD6] bg-white text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F3] inline-flex items-center gap-1 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove</span>
          </button>
        </div>
      ) : pendingDataUrl ? (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2.5">
          <div className="flex items-start gap-3">
            <img
              src={pendingDataUrl}
              alt="Captured payment screenshot preview"
              className="w-20 h-20 rounded-xl object-cover border border-[#FDE68A] bg-white shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-xs font-bold text-slate-900">Confirm Screenshot</p>
                <p className="text-[11px] text-slate-600">
                  Verify the captured image clearly shows the transaction details before saving.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmScreenshot}
                  disabled={confirming}
                  className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{confirming ? 'Confirming...' : 'Confirm Screenshot'}</span>
                </button>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => onPendingChange(null)}
                  className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Retake / Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onError(null);
              setCameraOpen(true);
            }}
            className="min-h-[40px] px-3 py-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] hover:bg-[#F3EFFE] text-xs font-semibold text-[#5B21B6] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Open Camera</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onError(null);
              fileInputRef.current?.click();
            }}
            className="min-h-[40px] px-3 py-2 rounded-2xl border border-[#EAE6F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Upload Local Storage</span>
          </button>
        </div>
      )}

      {error && (
        <p className="text-[11px] font-medium text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-1.5">
          {error}
        </p>
      )}

      <Modal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        title="Capture Payment Screenshot"
        subtitle="Take a clear photo of the payment receipt or confirmation screen"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {cameraError ? (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] p-4 space-y-3 text-xs text-[#BE123C]">
              <p className="font-medium">{cameraError}</p>
              <button
                type="button"
                onClick={() => cameraFallbackInputRef.current?.click()}
                className={primaryButtonClassName}
              >
                <Camera className="w-4 h-4" />
                <span>Use Device Camera / Choose Image</span>
              </button>
            </div>
          ) : (
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {cameraStarting && (
                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-xs font-medium text-white">
                  Starting camera...
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCameraOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            {!cameraError && (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={handleTakePhoto}
                className={primaryButtonClassName}
              >
                <Camera className="w-4 h-4" />
                <span>Take Photo</span>
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
