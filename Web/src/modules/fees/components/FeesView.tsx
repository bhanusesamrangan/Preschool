import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Camera,
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  Filter,
  IndianRupee,
  Printer,
  Receipt,
  Search,
  Settings2,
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
} from '../../../shared/types/erp';
import {
  computeFeeHeadDiscountRupees,
  daysOverdue,
  DEFAULT_ANNUAL_DUE_DATE,
  formatINR,
  formatShortDate,
  getDistinctClasses,
  getInitials,
  getStructureHeadAmount,
  getStructureTotal,
  resolveStudentFeeSnapshot,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {StudentFeeModifyModal} from '../../../shared/components/StudentFeeModifyModal';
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
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque'];

type QuickFeeFilter = 'ALL' | 'overdue' | 'due_today' | 'due_month' | 'paid';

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
    getBranchName,
    collectFeePayment,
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
  const [quickFilter, setQuickFilter] = useState<QuickFeeFilter>('ALL');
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

  // Collect Fee modal & detail form state
  const [payStudentId, setPayStudentId] = useState(students[0]?.id || 'stu-01');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [payFeeHead, setPayFeeHead] = useState(
    feeHeads.find((h) => h.isActive)?.name || 'Academic Fee',
  );
  const [payRemarks, setPayRemarks] = useState('');
  const [pendingScreenshotDataUrl, setPendingScreenshotDataUrl] = useState<string | null>(null);
  const [confirmedScreenshotUrl, setConfirmedScreenshotUrl] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [confirmingScreenshot, setConfirmingScreenshot] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);

  const resetPaymentScreenshot = () => {
    setPendingScreenshotDataUrl(null);
    setConfirmedScreenshotUrl(null);
    setScreenshotError(null);
    setConfirmingScreenshot(false);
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
  }, [scopedStudents, feeStructures, activeFeeHeads, academicSessions, branches]);

  const filteredStudentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const currentMonth = TODAY_ISO.slice(0, 7);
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
      if (quickFilter === 'overdue' && !(stu.balance > 0 && stu.overdueDays > 0)) {
        return false;
      }
      if (quickFilter === 'due_today' && !(stu.balance > 0 && stu.effectiveDueDate === TODAY_ISO)) {
        return false;
      }
      if (
        quickFilter === 'due_month' &&
        !(stu.balance > 0 && stu.effectiveDueDate.slice(0, 7) === currentMonth)
      ) {
        return false;
      }
      if (quickFilter === 'paid' && stu.balance > 0) {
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
    quickFilter,
    fromDate,
    toDate,
  ]);

  const hasActiveStudentFilters =
    quickFilter !== 'ALL' ||
    studentSearch.trim() !== '' ||
    branchFilter !== 'ALL' ||
    classFilter !== 'ALL' ||
    divisionFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    fromDate !== '' ||
    toDate !== '';

  const resetStudentFilters = () => {
    setQuickFilter('ALL');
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
      if (q) {
        const stu = students.find((s) => s.id === tx.studentId);
        const hay = `${tx.receiptNo} ${stu?.name || ''} ${stu?.admissionNo || ''} ${tx.feeHead} ${tx.remarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedTransactions, receiptSearch, receiptModeFilter, receiptStatusFilter, students]);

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
      );
      setPayStudentId(target.id);
      setPayAmount(snap.balance > 0 ? String(snap.balance) : '');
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
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    if (!child) return null;
    const {
      netFee,
      discountAmount,
      balance: pendingDue,
      feeState: status,
      effectiveDueDate,
      isAnnualDueWholeYear,
    } = resolveStudentFeeSnapshot(
      child,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
    );
    const childBranch = branches.find((b) => b.id === child.branchId);
    const childTxs = transactions.filter(
      (t) => t.studentId === child.id && t.status !== 'Cancelled',
    );
    const paidPct = netFee > 0 ? Math.min(100, Math.round((child.paidAmount / netFee) * 100)) : 100;

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="School Fees"
          title="Fee Details & Receipts"
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            tone="lavender"
            icon={Receipt}
            label="Total Yearly Fee"
            value={formatINR(netFee)}
            subtitle={
              discountAmount > 0 ? (
                <span className="text-[#6D28D9] font-semibold">
                  Includes {formatINR(discountAmount)} discount
                </span>
              ) : (
                'Decided annual fee'
              )
            }
          />
          <KpiCard
            tone="emerald"
            icon={CheckCircle2}
            label="Total Paid"
            value={formatINR(child.paidAmount)}
            subtitle={`${childTxs.length} paid receipt${childTxs.length === 1 ? '' : 's'}`}
          />
          <KpiCard
            tone="amber"
            icon={Wallet}
            label="Balance Due"
            value={formatINR(pendingDue)}
            badge={<StatusLabel label={status} tone={getToneForStatus(status)} />}
            subtitle={
              isAnnualDueWholeYear
                ? `Payable anytime in ${childBranch?.academicYear || '2026-27'} (till ${formatShortDate(effectiveDueDate)})`
                : `Due date: ${formatShortDate(effectiveDueDate)}`
            }
          />
        </div>

        {/* Fee Payment Progress Bar */}
        <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Annual Fee Progress</span>
            <span className="font-bold text-[#047857] tabular-nums">{paidPct}% Paid</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#F2EEF7] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#059669] transition-all"
              style={{width: `${paidPct}%`}}
            />
          </div>
        </div>

        {childTxs.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No fee receipts recorded yet"
            description="Once a school fee payment is collected, your official digital receipts will appear here."
          />
        ) : (
          <>
            <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Paid Receipts</h2>
                <span className="text-xs font-medium text-slate-500">
                  {childTxs.length} receipt{childTxs.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="divide-y divide-[#F2EEF7]">
                {childTxs.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FAF8FF]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-2xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                        <Receipt className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{tx.receiptNo}</p>
                        <p className="text-xs text-slate-500">
                          {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-3">
                      <span className="text-sm font-bold tabular-nums text-slate-900">
                        {formatINR(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReceiptTx(tx)}
                        className={secondaryButtonClassName}
                      >
                        <Printer className="w-4 h-4 text-[#BE123C]" />
                        <span>Receipt</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="md:hidden space-y-3">
              {childTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#A7F3D0]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{tx.receiptNo}</p>
                      <p className="text-xs text-slate-500">
                        {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                      </p>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-slate-900">
                      {formatINR(tx.amount)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptTx(tx)}
                    className={`w-full ${secondaryButtonClassName}`}
                  >
                    <Printer className="w-4 h-4 text-[#BE123C]" />
                    <span>View Receipt</span>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <ReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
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
    );
    setPayStudentId(stu.id);
    setPayAmount(String(snap.balance > 0 ? snap.balance : 15000));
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
      );
      if (snap.balance > 0) {
        setPayAmount(String(snap.balance));
      }
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(payAmount);
    if (!payStudentId || !Number.isFinite(amount) || amount <= 0 || submittingPay) return;
    if (pendingScreenshotDataUrl && !confirmedScreenshotUrl) {
      setScreenshotError('Please click Confirm Screenshot or remove the captured image first.');
      return;
    }
    setSubmittingPay(true);
    try {
      const tx = await collectFeePayment({
        studentId: payStudentId,
        amount,
        discount: 0,
        paymentMode: payMode,
        feeHead: payFeeHead,
        remarks: payRemarks,
        screenshotUrl: confirmedScreenshotUrl,
      });
      setCollectModalOpen(false);
      setPayRemarks('');
      resetPaymentScreenshot();
      const nextBalance = Math.max(0, selectedStudentBalance - amount);
      setPayAmount(nextBalance > 0 ? String(nextBalance) : '');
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
      )
    : null;
  const selectedStudentBalance = selectedPaySnapshot?.balance ?? 0;
  const enteredAmountNum = Math.max(0, Number(payAmount) || 0);
  const balanceAfterPay = Math.max(0, selectedStudentBalance - enteredAmountNum);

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
    );
    const branchObj = branches.find((b) => b.id === activeDetailStudent.branchId);
    const branchName = getBranchName(activeDetailStudent.branchId);
    const academicSessionYear = branchObj?.academicYear || '2026-27';
    const hasDivision =
      Boolean(activeDetailStudent.divisionName?.trim()) &&
      activeDetailStudent.divisionName.trim().toLowerCase() !== 'no division';

    const customHeads =
      activeDetailStudent.feeOverride &&
      activeDetailStudent.feeHeadAmounts &&
      Object.keys(activeDetailStudent.feeHeadAmounts).length > 0
        ? activeDetailStudent.feeHeadAmounts
        : null;
    const headAmountsMap: Record<string, number> = Object.fromEntries(
      activeFeeHeads.map((h) => [
        h.id,
        customHeads
          ? Math.max(0, Math.round(Number(customHeads[h.id]) || 0))
          : detailSnap.mappedStructure
            ? getStructureHeadAmount(detailSnap.mappedStructure, h.id)
            : 0,
      ]),
    );
    const hasHeadDiscounts = Boolean(
      activeDetailStudent.feeHeadDiscounts &&
        Object.values(activeDetailStudent.feeHeadDiscounts).some((d) => Number(d?.value) > 0),
    );

    const headBreakdownRows = activeFeeHeads.map((h) => {
      const gross = headAmountsMap[h.id] ?? 0;
      const rule = activeDetailStudent.feeHeadDiscounts?.[h.id];
      const discountRupees = hasHeadDiscounts ? computeFeeHeadDiscountRupees(gross, rule) : 0;
      const net = Math.max(0, gross - discountRupees);
      return {
        head: h,
        gross,
        rule,
        discountRupees,
        net,
      };
    });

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

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeStudentDetail}
            className={secondaryButtonClassName}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Fees &amp; Receipts</span>
          </button>

          <div className="flex items-center gap-2">
            {detailFeeRefreshing && (
              <span className="text-xs font-medium text-slate-500 px-2.5 py-1 rounded-xl bg-white border border-[#EAE6F0]">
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
          </div>
        </div>

        {/* Student Header Summary */}
        <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span
              className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-bold shrink-0 ${getPastelAvatarClass(
                activeDetailStudent.id,
              )}`}
            >
              {getInitials(activeDetailStudent.name)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 truncate">
                  {activeDetailStudent.name}
                </h2>
                <StatusLabel
                  label={detailSnap.feeState}
                  tone={getToneForStatus(detailSnap.feeState)}
                />
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {activeDetailStudent.admissionNo} · {activeDetailStudent.className}
                {hasDivision ? ` (${activeDetailStudent.divisionName})` : ''} · {branchName} · AY{' '}
                {academicSessionYear}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                Parent: {activeDetailStudent.parentName} ({activeDetailStudent.parentPhone})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs border-t sm:border-t-0 pt-3 sm:pt-0 border-[#EFEBF5] shrink-0">
            <div>
              <span className="text-slate-400 block">Decided Fee</span>
              <strong className="text-base font-bold text-[#5B21B6] tabular-nums">
                {formatINR(detailSnap.netFee)}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Paid So Far</span>
              <strong className="text-base font-bold text-[#047857] tabular-nums">
                {formatINR(detailSnap.paidAmount)}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Balance Due</span>
              <strong
                className={`text-base font-bold tabular-nums ${
                  detailSnap.balance > 0 ? 'text-[#BE123C]' : 'text-slate-700'
                }`}
              >
                {formatINR(detailSnap.balance)}
              </strong>
            </div>
          </div>
        </div>

        {/* Top Workspace: Compact KPI Cards (Left) & Collect Fee Payment Box (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 sm:gap-3 content-start">
            <KpiCard
              size="xs"
              tone="sky"
              icon={Receipt}
              label="Class Fee"
              value={formatINR(detailSnap.grossAnnualFee)}
              subtitle={
                detailSnap.mappedStructure
                  ? `${detailSnap.mappedStructure.className} structure`
                  : 'Annual base fee'
              }
            />
            <KpiCard
              size="xs"
              tone="amber"
              icon={Sparkles}
              label="Approved Discount"
              value={formatINR(detailSnap.discountAmount)}
              subtitle={detailSnap.discountAmount > 0 ? 'Concession applied' : 'No concession'}
            />
            <KpiCard
              size="xs"
              highlighted
              tone="lavender"
              icon={CreditCard}
              label="Decided Fee"
              value={formatINR(detailSnap.netFee)}
              subtitle={`${paidPct}% collected`}
            />
            <KpiCard
              size="xs"
              tone="emerald"
              icon={CheckCircle2}
              label="Total Paid"
              value={formatINR(detailSnap.paidAmount)}
              subtitle={`${activeReceiptCount} active receipt${activeReceiptCount === 1 ? '' : 's'}`}
            />
            <div className="col-span-2">
              <KpiCard
                size="xs"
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

          {/* Right: Collect Fee Payment Box */}
          <div className="lg:col-span-7 luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Collect Fee Payment</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Record full or partial payment and issue a receipt
                </p>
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
                className="space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Fee Head" required />
                    <PastelSelect
                      ariaLabel="Fee Head"
                      value={payFeeHead}
                      onChange={setPayFeeHead}
                      options={[
                        ...activeFeeHeads.map((h) => ({value: h.name, label: h.name})),
                        {value: 'Full Annual Fee', label: 'Full Annual Fee'},
                      ]}
                    />
                  </div>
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
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPayStudentId(activeDetailStudent.id);
                          setPayAmount(String(formStudentBalance));
                        }}
                        className="rounded-lg bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                      >
                        Full ({formatINR(formStudentBalance)})
                      </button>
                      {formStudentBalance > 2000 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayStudentId(activeDetailStudent.id);
                            setPayAmount(String(Math.round(formStudentBalance / 2)));
                          }}
                          className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          50% ({formatINR(Math.round(formStudentBalance / 2))})
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <FieldLabel label="Mode of Payment" required />
                  <PastelSelect
                    ariaLabel="Mode of Payment"
                    value={payMode}
                    onChange={(v) => setPayMode(v as PaymentMode)}
                    options={PAYMENT_MODES.map((m) => ({value: m, label: m}))}
                  />
                </div>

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

                <div>
                  <FieldLabel label="Note / Reference" />
                  <input
                    type="text"
                    value={payRemarks}
                    onChange={(e) => setPayRemarks(e.target.value)}
                    placeholder="UTR / Cheque no. / installment reference"
                    className={inputClassName}
                  />
                </div>

                <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">Remaining Balance</span>
                  <strong className="text-[#5B21B6] font-bold tabular-nums">
                    {formatINR(formRemainingAfterPay)}
                  </strong>
                </div>

                <button
                  type="submit"
                  disabled={
                    submittingPay ||
                    confirmingScreenshot ||
                    formAmountNum <= 0 ||
                    Boolean(pendingScreenshotDataUrl && !confirmedScreenshotUrl)
                  }
                  className={`w-full ${primaryButtonClassName}`}
                >
                  <IndianRupee className="w-4 h-4" />
                  <span>
                    {submittingPay ? 'Submitting Payment...' : 'Submit Payment & Generate Receipt'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Bottom Workspace: Mapped Fee Structure (Left) & Previous Receipts (Right) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5">
            {/* Mapped Fee Structure Card */}
            <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFEBF5] flex items-center justify-between gap-3">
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
                    className="min-h-[34px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#E11D48] via-[#DB2777] to-[#7C3AED] text-xs font-semibold text-white hover:opacity-95 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modify Fee</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#F2EEF7]">
                {headBreakdownRows.map((row) => (
                  <div
                    key={row.head.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{row.head.name}</p>
                      <p className="text-[11px] text-slate-500">{row.head.frequency}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 tabular-nums">{formatINR(row.net)}</p>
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
                  <div className="px-5 py-3 flex items-center justify-between gap-3 text-xs bg-[#FFFBEB]">
                    <span className="font-semibold text-[#B45309]">Additional / Flat Discount</span>
                    <span className="font-bold text-[#047857] tabular-nums">
                      -{formatINR(detailSnap.discountAmount)}
                    </span>
                  </div>
                )}

                <div className="px-5 py-3.5 bg-[#FAF8FF] flex items-center justify-between gap-3 text-xs">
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

          {/* Right Column: Previous Receipts */}
          <div className="xl:col-span-7 luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEBF5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Previous Receipts ({studentTransactions.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Payment history and digital receipts for {activeDetailStudent.name}
                </p>
              </div>
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#047857] tabular-nums">
                {activeReceiptCount} active · {formatINR(detailSnap.paidAmount)}
              </div>
            </div>

            {studentTransactions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Receipt}
                  title="No previous receipts yet"
                  description="Record a payment from the Collect Fee panel to generate the first numbered receipt for this student."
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
                        <span className="text-[11px] text-slate-400">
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
                            ? 'text-slate-400 line-through'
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
                          onClick={() => requestOrApproveReceiptCancel(tx.id)}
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
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-2xl border border-[#EAE6F0] bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setTab('students')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'students'
                    ? 'bg-[#6D28D9] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UsersRound className="w-3.5 h-3.5" />
                <span>Students</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('receipts')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'receipts'
                    ? 'bg-[#6D28D9] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Receipts ({scopedTransactions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('structure')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'structure'
                    ? 'bg-[#6D28D9] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Fee Rates</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => openCollectForStudent(scopedStudents[0]?.id || 'stu-02')}
              className={primaryButtonClassName}
            >
              <IndianRupee className="w-4 h-4" />
              <span>Collect Fee</span>
            </button>
          </div>
        }
      />

      {/* Financial Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <KpiCard
          tone="emerald"
          icon={CheckCircle2}
          label="Total Collected"
          value={formatINR(totalCollected)}
          subtitle={`${paidReceipts.length} paid receipt${paidReceipts.length === 1 ? '' : 's'}`}
          compact
        />
        <KpiCard
          tone="amber"
          icon={Wallet}
          label="Pending Balance"
          value={formatINR(pendingBalanceTotal)}
          subtitle={`${pendingStudentsCount} student${pendingStudentsCount === 1 ? '' : 's'} with due`}
          compact
        />
        <KpiCard
          tone="rose"
          icon={AlertTriangle}
          label="Overdue Dues"
          value={formatINR(overdueAmountTotal)}
          subtitle={`${overdueRows.length} student${overdueRows.length === 1 ? '' : 's'} overdue`}
          compact
        />
        <KpiCard
          tone="lavender"
          icon={CreditCard}
          label="Cancellation Requests"
          value={pendingCancellationCount}
          subtitle="Awaiting approval"
          compact
        />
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

            {/* Quick Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {key: 'overdue', label: 'Overdue now'},
                  {key: 'due_today', label: 'Due today'},
                  {key: 'due_month', label: 'Due this month'},
                  {key: 'paid', label: 'Fully paid'},
                ] as const
              ).map((chip) => {
                const active = quickFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setQuickFilter(active ? 'ALL' : chip.key)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#4C1D95] font-semibold shadow-2xs'
                        : 'border-[#EAE6F0] bg-white text-slate-600 hover:border-[#DDD6FE] hover:text-slate-900'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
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
          <div className="luxury-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Search receipt no., student name, admission no., or fee head..."
                className={`${inputClassName} pl-10`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-40">
                <PastelSelect
                  ariaLabel="Filter by payment mode"
                  value={receiptModeFilter}
                  onChange={setReceiptModeFilter}
                  size="sm"
                  options={[
                    {value: 'ALL', label: 'All Modes'},
                    ...PAYMENT_MODES.map((m) => ({value: m, label: m})),
                  ]}
                />
              </div>
              <div className="w-44">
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
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#047857] tabular-nums">
                {filteredTransactions.length} · {formatINR(filteredReceiptsTotal)}
              </div>
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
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
                                    onClick={() => requestOrApproveReceiptCancel(tx.id)}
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
                            onClick={() => requestOrApproveReceiptCancel(tx.id)}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Fee Head" required />
              <PastelSelect
                ariaLabel="Fee Head"
                value={payFeeHead}
                onChange={setPayFeeHead}
                options={[
                  ...activeFeeHeads.map((h) => ({value: h.name, label: h.name})),
                  {value: 'Full Annual Fee', label: 'Full Annual Fee'},
                ]}
              />
            </div>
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
              {selectedStudentBalance > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(selectedStudentBalance))}
                    className="rounded-lg bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                  >
                    Full ({formatINR(selectedStudentBalance)})
                  </button>
                  {selectedStudentBalance > 2000 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPayAmount(String(Math.round(selectedStudentBalance / 2)))
                      }
                      className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      50% ({formatINR(Math.round(selectedStudentBalance / 2))})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <FieldLabel label="Mode of Payment" required />
            <PastelSelect
              ariaLabel="Mode of Payment"
              value={payMode}
              onChange={(v) => setPayMode(v as PaymentMode)}
              options={PAYMENT_MODES.map((m) => ({value: m, label: m}))}
            />
          </div>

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

          <div>
            <FieldLabel label="Note / Reference" />
            <input
              value={payRemarks}
              onChange={(e) => setPayRemarks(e.target.value)}
              placeholder="Transaction ID, cheque number, or payment note..."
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
                Boolean(pendingScreenshotDataUrl && !confirmedScreenshotUrl)
              }
              className={primaryButtonClassName}
            >
              {submittingPay ? 'Submitting...' : 'Submit Payment & Generate Receipt'}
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
                    value={
                      editingStructure.headAmounts?.[head.id] ??
                      getStructureHeadAmount(editingStructure, head.id)
                    }
                    onChange={(e) => {
                      const amt = Math.max(0, Number(e.target.value) || 0);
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

  return (
    <Modal open={!!tx} onClose={onClose} title="Official Fee Receipt" maxWidth="max-w-lg">
      <div className="printable-document bg-white rounded-3xl border border-[#EAE6F0] overflow-hidden">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 sm:p-6 space-y-5">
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
              <p className="text-xs text-slate-500">{branch?.phone}</p>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#047857] mb-1.5">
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
              <span className="tabular-nums font-bold text-slate-900">{formatINR(tx.amount)}</span>
            </div>
            {tx.discount > 0 && (
              <div className="flex items-center justify-between text-xs text-[#6D28D9]">
                <span>Approved Discount</span>
                <span className="tabular-nums">- {formatINR(tx.discount)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-[#E5E0EE] flex items-center justify-between font-bold text-slate-900">
              <span>Total Paid ({tx.paymentMode})</span>
              <span className="tabular-nums text-base text-[#047857]">{formatINR(tx.amount)}</span>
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
                  <p className="font-semibold text-slate-800">Payment Screenshot</p>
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
      <FieldLabel label="Capture / Upload Payment Screenshot" />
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
