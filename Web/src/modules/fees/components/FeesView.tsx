import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  IndianRupee,
  Printer,
  Receipt,
  Settings2,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  DIVISION_NAMES,
  FeeStructure,
  FeeTransaction,
  PaymentMode,
} from '../../../shared/types/erp';
import {
  daysOverdue,
  formatINR,
  formatShortDate,
  getDistinctClasses,
  getFeeStatus,
  getStructureHeadAmount,
  getStructureTotal,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getToneForStatus,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque'];

export const FeesView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    parentStudentId,
    students,
    divisions,
    feeHeads,
    feeStructures,
    transactions,
    getBranchName,
    collectFeePayment,
    updateFeeStructure,
    requestOrApproveReceiptCancel,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [tab, setTab] = useState<'collection' | 'defaulters' | 'structure'>('collection');
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<FeeTransaction | null>(null);
  const [editingStructure, setEditingStructure] = useState<FeeStructure | null>(null);

  const [defClass, setDefClass] = useState<string>('ALL');
  const [defDiv, setDefDiv] = useState<string>('ALL');
  const [minOverdueDays, setMinOverdueDays] = useState<number>(0);

  const [payStudentId, setPayStudentId] = useState(students[0]?.id || 'stu-01');
  const [payAmount, setPayAmount] = useState('');
  const [payDiscount, setPayDiscount] = useState('0');
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [payFeeHead, setPayFeeHead] = useState(
    feeHeads.find((h) => h.isActive)?.name || 'Tuition Fee',
  );
  const [payRemarks, setPayRemarks] = useState('');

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

  const activeFeeHeads = useMemo(
    () => feeHeads.filter((h) => h.isActive),
    [feeHeads],
  );

  const scopedStructures = useMemo(
    () =>
      feeStructures.filter(
        (f) => effectiveBranch === 'ALL' || f.branchId === effectiveBranch,
      ),
    [feeStructures, effectiveBranch],
  );

  const defDivisionOptions = useMemo(() => {
    const names = new Set<string>(DIVISION_NAMES);
    divisions.forEach((d) => {
      if (effectiveBranch === 'ALL' || d.branchId === effectiveBranch) {
        if (d.divisionName?.trim()) names.add(d.divisionName.trim());
      }
    });
    scopedStudents.forEach((s) => {
      if (s.divisionName?.trim()) names.add(s.divisionName.trim());
    });
    return Array.from(names);
  }, [divisions, scopedStudents, effectiveBranch]);

  const defaulters = useMemo(() => {
    return scopedStudents
      .map((s) => {
        const net = Math.max(0, s.annualFee - s.discountAmount);
        const balance = Math.max(0, net - s.paidAmount);
        const overdue = balance > 0 ? daysOverdue(s.dueDate) : 0;
        return {...s, netFee: net, balance, overdueDays: overdue};
      })
      .filter((s) => {
        if (s.balance <= 0) return false;
        if (defClass !== 'ALL' && s.className !== defClass) return false;
        if (defDiv !== 'ALL' && s.divisionName !== defDiv) return false;
        if (s.overdueDays < minOverdueDays) return false;
        return true;
      })
      .sort((a, b) => b.overdueDays - a.overdueDays);
  }, [scopedStudents, defClass, defDiv, minOverdueDays]);

  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    if (!child) return null;
    const netFee = Math.max(0, child.annualFee - child.discountAmount);
    const pendingDue = Math.max(0, netFee - child.paidAmount);
    const status = getFeeStatus(
      child.annualFee,
      child.discountAmount,
      child.paidAmount,
      child.dueDate,
    );
    const childTxs = transactions.filter(
      (t) => t.studentId === child.id && t.status !== 'Cancelled',
    );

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
              child.discountAmount > 0 ? (
                <span className="text-[#6D28D9] font-semibold">
                  Includes {formatINR(child.discountAmount)} discount
                </span>
              ) : (
                'Net yearly payable'
              )
            }
          />
          <KpiCard
            tone="emerald"
            icon={CheckCircle2}
            label="Total Paid"
            value={formatINR(child.paidAmount)}
            subtitle={`${childTxs.length} paid receipts`}
          />
          <KpiCard
            tone="amber"
            icon={Wallet}
            label="Balance Due"
            value={formatINR(pendingDue)}
            badge={<StatusLabel label={status} tone={getToneForStatus(status)} />}
            subtitle={`Due date: ${formatShortDate(child.dueDate)}`}
          />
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
              <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head">
                <h2 className="text-sm font-bold text-slate-900">Paid Receipts</h2>
              </div>
              <div className="divide-y divide-[#F2EEF7]">
                {childTxs.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-5 py-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{tx.receiptNo}</p>
                      <p className="text-xs text-slate-500">
                        {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                      </p>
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

  const openCollectForStudent = (studentId: string) => {
    const stu = students.find((s) => s.id === studentId) || scopedStudents[0];
    if (!stu) return;
    const balance = Math.max(0, stu.annualFee - stu.discountAmount - stu.paidAmount);
    setPayStudentId(stu.id);
    setPayAmount(String(balance > 0 ? Math.min(balance, 25000) : 15000));
    setPayDiscount('0');
    setPayRemarks('');
    setCollectModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(payAmount);
    if (!payStudentId || !Number.isFinite(amount) || amount <= 0) return;
    const tx = await collectFeePayment({
      studentId: payStudentId,
      amount,
      discount: Number(payDiscount) || 0,
      paymentMode: payMode,
      feeHead: payFeeHead,
      remarks: payRemarks,
    });
    setCollectModalOpen(false);
    if (tx) setReceiptTx(tx);
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStructure) return;
    await updateFeeStructure(editingStructure);
    setEditingStructure(null);
  };

  const selectedPayStudent = students.find((s) => s.id === payStudentId);
  const selectedStudentBalance = selectedPayStudent
    ? Math.max(
        0,
        selectedPayStudent.annualFee -
          selectedPayStudent.discountAmount -
          selectedPayStudent.paidAmount,
      )
    : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Fees & Receipts"
        title="Fees, Receipts & Class Rates"
        subtitle="Collect fees, print receipts, check pending balances, and set class-wise fees"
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

      {/* Menu Bar Tabs */}
      <TabMenuBar
        className="mb-5"
        activeKey={tab}
        onChange={setTab}
        tabs={[
          {
            key: 'collection',
            label: 'Receipts',
            count: scopedTransactions.length,
            icon: Receipt,
            activeTone: 'emerald',
          },
          {
            key: 'defaulters',
            label: 'Due Fees',
            count: defaulters.length,
            icon: AlertTriangle,
            activeTone: 'amber',
          },
          {
            key: 'structure',
            label: 'Class Fee Rates',
            icon: Settings2,
            activeTone: 'lavender',
          },
        ]}
      />

      {/* TAB 1: RECEIPTS */}
      {tab === 'collection' && (
        scopedTransactions.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No fee receipts recorded"
            description="Collect a fee payment using the button above to generate a numbered official receipt."
          />
        ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Receipt No.</th>
                  <th className="py-3.5 px-4">Student &amp; Class</th>
                  <th className="py-3.5 px-4">Fee Type &amp; Payment</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {scopedTransactions.map((tx) => {
                  const stu = students.find((s) => s.id === tx.studentId);
                  return (
                    <tr key={tx.id} className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900">{tx.receiptNo}</p>
                        <p className="text-xs text-slate-500">{formatShortDate(tx.date)}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{stu?.name || 'Student'}</p>
                        <p className="text-xs text-slate-500">
                          {stu ? `${stu.className} · ${stu.divisionName}` : ''} ·{' '}
                          {getBranchName(tx.branchId)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-800">{tx.feeHead}</p>
                        <p className="text-xs text-slate-500">
                          {tx.paymentMode}
                          {tx.discount > 0 ? ` · Discount ${formatINR(tx.discount)}` : ''}
                        </p>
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
                            className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>
                          {tx.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => requestOrApproveReceiptCancel(tx.id)}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>
                                {role === 'super_admin'
                                  ? tx.status === 'Pending Cancellation'
                                    ? 'Approve Cancel'
                                    : 'Cancel'
                                  : 'Request Cancel'}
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
            {scopedTransactions.map((tx) => {
              const stu = students.find((s) => s.id === tx.studentId);
              return (
                <div
                  key={tx.id}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#BFDBFE]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{stu?.name || 'Student'}</p>
                      <p className="text-xs text-slate-500">
                        {tx.receiptNo} · {formatShortDate(tx.date)}
                      </p>
                    </div>
                    <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {tx.feeHead} · {tx.paymentMode}
                    </span>
                    <span className="tabular-nums text-sm font-bold text-slate-900">
                      {formatINR(tx.amount)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#F4F0F9]">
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
        )
      )}

      {/* TAB 2: OVERDUE DEFAULTERS */}
      {tab === 'defaulters' && (
        <div>
          <div className="luxury-card rounded-3xl p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <PastelSelect
              ariaLabel="Filter overdue by Class"
              value={defClass}
              onChange={setDefClass}
              options={[
                {value: 'ALL', label: 'All Classes'},
                ...getDistinctClasses(divisions, effectiveBranch, CLASS_NAMES).map((cls) => ({
                  value: cls,
                  label: cls,
                })),
              ]}
            />

            <PastelSelect
              ariaLabel="Filter overdue by Division"
              value={defDiv}
              onChange={setDefDiv}
              options={[
                {value: 'ALL', label: 'All Divisions'},
                ...defDivisionOptions.map((div) => ({value: div, label: div})),
              ]}
            />

            <PastelSelect
              ariaLabel="Filter by Overdue Days"
              value={String(minOverdueDays)}
              onChange={(v) => setMinOverdueDays(Number(v))}
              options={[
                {value: '0', label: 'All Pending Balances'},
                {value: '15', label: 'Overdue 15+ Days'},
                {value: '30', label: 'Overdue 30+ Days'},
                {value: '45', label: 'Overdue 45+ Days'},
              ]}
            />
          </div>

          {defaulters.length === 0 ? (
            <EmptyState
              title="No pending dues match this filter"
              description="All students in this selection are up to date on fee payments."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-5">Student</th>
                      <th className="py-3.5 px-4">Branch · Class · Division</th>
                      <th className="py-3.5 px-4 text-right">Balance Due</th>
                      <th className="py-3.5 px-4 text-right">Days Late</th>
                      <th className="py-3.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {defaulters.map((stu) => (
                      <tr key={stu.id} className="hover:bg-[#FAF8FF]">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-900">{stu.name}</p>
                          <p className="text-xs text-slate-500">
                            {stu.parentName} · <span>{stu.parentPhone}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {getBranchName(stu.branchId)} · {stu.className} · {stu.divisionName}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#BE123C]">
                          {formatINR(stu.balance)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <StatusLabel
                            label={stu.overdueDays > 0 ? `${stu.overdueDays} days overdue` : 'Upcoming'}
                            tone={stu.overdueDays > 0 ? 'rose' : 'amber'}
                          />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => openCollectForStudent(stu.id)}
                            className={primaryButtonClassName}
                          >
                            Record Payment
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {defaulters.map((stu) => (
                  <div
                    key={stu.id}
                    className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#FECDD6]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{stu.name}</p>
                        <p className="text-xs text-slate-500">
                          {stu.className} · {stu.divisionName} · {getBranchName(stu.branchId)}
                        </p>
                      </div>
                      <StatusLabel
                        label={stu.overdueDays > 0 ? `${stu.overdueDays}d overdue` : 'Pending'}
                        tone={stu.overdueDays > 0 ? 'rose' : 'amber'}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#F4F0F9]">
                      <span className="tabular-nums text-sm font-bold text-[#BE123C]">
                        {formatINR(stu.balance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCollectForStudent(stu.id)}
                        className={primaryButtonClassName}
                      >
                        Collect Fee
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: CLASS-WISE FEE STRUCTURE */}
      {tab === 'structure' && (
        scopedStructures.length === 0 ? (
          <EmptyState
            icon={Settings2}
            title="No class fee rates configured"
            description="Configure class-wise fee structures under School Setup → Fee Management."
          />
        ) : (
        <>
          <div className="hidden lg:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Branch &amp; Class</th>
                  {activeFeeHeads.map((head) => (
                    <th key={head.id} className="py-3.5 px-3 text-right whitespace-nowrap">
                      {head.name}
                    </th>
                  ))}
                  <th className="py-3.5 px-4 text-right">Annual Total</th>
                  {(role === 'super_admin' || role === 'admin') && (
                    <th className="py-3.5 px-5 text-right">Edit</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {scopedStructures.map((fs) => {
                  const total = getStructureTotal(fs, activeFeeHeads);
                  return (
                    <tr key={fs.id} className="hover:bg-[#FAF8FF]">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900">{fs.className}</p>
                        <p className="text-xs text-slate-500">{getBranchName(fs.branchId)}</p>
                      </td>
                      {activeFeeHeads.map((head) => (
                        <td key={head.id} className="py-3.5 px-3 text-right tabular-nums text-slate-700">
                          {formatINR(getStructureHeadAmount(fs, head.id))}
                        </td>
                      ))}
                      <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#6D28D9]">
                        {formatINR(total)}
                      </td>
                      {(role === 'super_admin' || role === 'admin') && (
                        <td className="py-3.5 px-5 text-right">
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
                            className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]"
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>

          <div className="lg:hidden space-y-3">
            {scopedStructures.map((fs) => {
              const total = getStructureTotal(fs, activeFeeHeads);
              return (
                <div
                  key={fs.id}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#DDD6FE]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{fs.className}</p>
                      <p className="text-xs text-slate-500">{getBranchName(fs.branchId)}</p>
                    </div>
                    <span className="tabular-nums text-sm font-bold text-[#6D28D9] bg-[#F5F3FF] px-3 py-1 rounded-full">
                      {formatINR(total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {activeFeeHeads.map((head) => (
                      <div key={head.id} className="bg-[#FAF8FF] border border-[#EFEBF5] rounded-2xl p-2.5">
                        <span className="text-slate-600 block truncate">{head.name}</span>
                        <span className="tabular-nums font-bold text-slate-900">
                          {formatINR(getStructureHeadAmount(fs, head.id))}
                        </span>
                      </div>
                    ))}
                  </div>
                  {(role === 'super_admin' || role === 'admin') && (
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
                      Edit Fee Rates
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
        )
      )}

      {/* Collect Fee Modal */}
      <Modal
        open={collectModalOpen}
        onClose={() => setCollectModalOpen(false)}
        title="Collect Fee Payment"
        subtitle="Save full or part payment and get a printable receipt"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <FieldLabel label="Select Student" required />
            <PastelSelect
              ariaLabel="Select Student"
              value={payStudentId}
              onChange={setPayStudentId}
              options={scopedStudents.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.className} · ${s.divisionName} · ${getBranchName(s.branchId)})`,
              }))}
            />
            {selectedPayStudent && (
              <p className="mt-2 text-xs text-[#6D28D9] bg-[#F5F3FF] border border-[#DDD6FE] rounded-xl px-3 py-1.5 inline-block tabular-nums font-semibold">
                Balance Due: {formatINR(selectedStudentBalance)}
              </p>
            )}
          </div>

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
              <FieldLabel label="Discount (₹)" />
              <input
                type="number"
                min={0}
                value={payDiscount}
                onChange={(e) => setPayDiscount(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Payment Method" required />
              <PastelSelect
                ariaLabel="Payment Method"
                value={payMode}
                onChange={(v) => setPayMode(v as PaymentMode)}
                options={PAYMENT_MODES.map((m) => ({value: m, label: m}))}
              />
            </div>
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
          </div>

          <div>
            <FieldLabel label="Payment Note / Reference No." />
            <input
              value={payRemarks}
              onChange={(e) => setPayRemarks(e.target.value)}
              placeholder="Transaction ID, cheque number, or discount note..."
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCollectModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Generate Receipt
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
  const {branches, students} = useERP();
  if (!tx) return null;
  const branch = branches.find((b) => b.id === tx.branchId);
  const stu = students.find((s) => s.id === tx.studentId);
  const netBalance = stu
    ? Math.max(0, stu.annualFee - stu.discountAmount - stu.paidAmount)
    : 0;

  return (
    <Modal open={!!tx} onClose={onClose} title="Official Fee Receipt" maxWidth="max-w-lg">
      <div className="printable-document bg-white rounded-3xl border border-[#EAE6F0] overflow-hidden">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 space-y-5">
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
              <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                Receipt No.
              </p>
              <p className="text-sm font-bold text-[#BE123C]">{tx.receiptNo}</p>
              <p className="text-xs text-slate-500 mt-1">{formatShortDate(tx.date)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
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
