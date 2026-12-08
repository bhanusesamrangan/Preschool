import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Ban,
  IndianRupee,
  Printer,
  Receipt,
  Settings2,
} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  CLASS_NAMES,
  DIVISION_NAMES,
  FeeStructure,
  FeeTransaction,
  PaymentMode,
} from '../../types/erp';
import {
  daysOverdue,
  formatINR,
  formatShortDate,
  getFeeStatus,
} from '../../lib/formatters';
import {
  EmptyState,
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque'];

export const FeesView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    parentStudentId,
    branches,
    students,
    feeStructures,
    transactions,
    getBranchName,
    collectFeePayment,
    updateFeeStructure,
    requestOrApproveReceiptCancel,
  } = useERP();

  const [tab, setTab] = useState<'collection' | 'defaulters' | 'structure'>('collection');
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<FeeTransaction | null>(null);
  const [editingStructure, setEditingStructure] = useState<FeeStructure | null>(null);

  // Defaulters filter state
  const [defClass, setDefClass] = useState<string>('ALL');
  const [defDiv, setDefDiv] = useState<string>('ALL');
  const [minOverdueDays, setMinOverdueDays] = useState<number>(0);

  // Payment form state
  const [payStudentId, setPayStudentId] = useState(students[0]?.id || 'stu-01');
  const [payAmount, setPayAmount] = useState('');
  const [payDiscount, setPayDiscount] = useState('0');
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [payFeeHead, setPayFeeHead] = useState('Term 2 Tuition Fee');
  const [payRemarks, setPayRemarks] = useState('');

  // Parent Read-Only Fee Portal
  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    const netFee = Math.max(0, child.annualFee - child.discountAmount);
    const pendingDue = Math.max(0, netFee - child.paidAmount);
    const status = getFeeStatus(child.annualFee, child.discountAmount, child.paidAmount, child.dueDate);
    const childTxs = transactions.filter((t) => t.studentId === child.id && t.status !== 'Cancelled');

    return (
      <div>
        <PageHeader
          title="Fee Ledger & Receipts"
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <span className="text-xs text-slate-500">Net Annual Fee</span>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(netFee)}
            </p>
            {child.discountAmount > 0 && (
              <p className="mt-1 text-xs text-teal-700 font-mono tabular-nums">
                Includes {formatINR(child.discountAmount)} discount
              </p>
            )}
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <span className="text-xs text-slate-500">Total Paid</span>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {formatINR(child.paidAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{childTxs.length} paid receipts</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Pending Balance</span>
              <StatusLabel label={status} tone={getToneForStatus(status)} />
            </div>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(pendingDue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Due date: {formatShortDate(child.dueDate)}</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">Paid Receipts</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {childTxs.map((tx) => (
              <div
                key={tx.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 font-mono">{tx.receiptNo}</p>
                  <p className="text-xs text-slate-500">
                    {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {formatINR(tx.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptTx(tx)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Receipt</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <ReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
      </div>
    );
  }

  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'Active' && (selectedBranchId === 'ALL' || s.branchId === selectedBranchId),
      ),
    [students, selectedBranchId],
  );

  const scopedTransactions = useMemo(
    () =>
      transactions.filter(
        (t) => selectedBranchId === 'ALL' || t.branchId === selectedBranchId,
      ),
    [transactions, selectedBranchId],
  );

  const scopedStructures = useMemo(
    () =>
      feeStructures.filter(
        (f) => selectedBranchId === 'ALL' || f.branchId === selectedBranchId,
      ),
    [feeStructures, selectedBranchId],
  );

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
    <div>
      <PageHeader
        title="Class-Wise Fee Management & Receipts"
        subtitle="Configure Class-Wise Fee Structures, record payments with discounts, print branded receipts, and track overdue dues"
        actions={
          <button
            type="button"
            onClick={() => openCollectForStudent(scopedStudents[0]?.id || 'stu-02')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <IndianRupee className="w-4 h-4" />
            <span>Collect Fee</span>
          </button>
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 mb-6 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setTab('collection')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'collection' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Receipts ({scopedTransactions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('defaulters')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'defaulters' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Overdue Dues ({defaulters.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('structure')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'structure' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Settings2 className="w-4 h-4" />
          <span>Class-Wise Fee Structure</span>
        </button>
      </div>

      {/* TAB 1: RECEIPTS */}
      {tab === 'collection' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Receipt No.</th>
                  <th className="py-3 px-4">Student &amp; Class</th>
                  <th className="py-3 px-4">Fee Head &amp; Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedTransactions.map((tx) => {
                  const stu = students.find((s) => s.id === tx.studentId);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-mono font-semibold text-slate-900">{tx.receiptNo}</p>
                        <p className="text-xs text-slate-500">{formatShortDate(tx.date)}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{stu?.name || 'Student'}</p>
                        <p className="text-xs text-slate-500">
                          {stu ? `${stu.className} · ${stu.divisionName}` : ''} · {getBranchName(tx.branchId)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-800">{tx.feeHead}</p>
                        <p className="text-xs text-slate-500">
                          {tx.paymentMode}
                          {tx.discount > 0 ? ` · Discount ${formatINR(tx.discount)}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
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
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>
                          {tx.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => requestOrApproveReceiptCancel(tx.id)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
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

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {scopedTransactions.map((tx) => {
              const stu = students.find((s) => s.id === tx.studentId);
              return (
                <div key={tx.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{stu?.name || 'Student'}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {tx.receiptNo} · {formatShortDate(tx.date)}
                      </p>
                    </div>
                    <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {tx.feeHead} · {tx.paymentMode}
                    </span>
                    <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {formatINR(tx.amount)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setReceiptTx(tx)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>View Receipt</span>
                    </button>
                    {tx.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => requestOrApproveReceiptCancel(tx.id)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50"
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
        </div>
      )}

      {/* TAB 2: OVERDUE DEFAULTERS */}
      {tab === 'defaulters' && (
        <div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              aria-label="Filter overdue by Class"
              value={defClass}
              onChange={(e) => setDefClass(e.target.value)}
              className={selectClassName}
            >
              <option value="ALL">All Classes</option>
              {CLASS_NAMES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter overdue by Division"
              value={defDiv}
              onChange={(e) => setDefDiv(e.target.value)}
              className={selectClassName}
            >
              <option value="ALL">All Divisions</option>
              {DIVISION_NAMES.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Overdue Days"
              value={String(minOverdueDays)}
              onChange={(e) => setMinOverdueDays(Number(e.target.value))}
              className={selectClassName}
            >
              <option value="0">All Pending Balances</option>
              <option value="15">Overdue 15+ Days</option>
              <option value="30">Overdue 30+ Days</option>
              <option value="45">Overdue 45+ Days</option>
            </select>
          </div>

          {defaulters.length === 0 ? (
            <EmptyState
              title="No pending dues match this filter"
              description="All students in this selection are up to date on fee payments."
            />
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Student</th>
                      <th className="py-3 px-4">Branch · Class · Division</th>
                      <th className="py-3 px-4 text-right">Pending Due</th>
                      <th className="py-3 px-4 text-right">Overdue Days</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {defaulters.map((stu) => (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-slate-900">{stu.name}</p>
                          <p className="text-xs text-slate-500">
                            {stu.parentName} · <span className="font-mono">{stu.parentPhone}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {getBranchName(stu.branchId)} · {stu.className} · {stu.divisionName}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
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
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
                          >
                            Record Payment
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-slate-100">
                {defaulters.map((stu) => (
                  <div key={stu.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{stu.name}</p>
                        <p className="text-xs text-slate-500">
                          {stu.className} · {stu.divisionName} · {getBranchName(stu.branchId)}
                        </p>
                      </div>
                      <StatusLabel
                        label={stu.overdueDays > 0 ? `${stu.overdueDays}d overdue` : 'Pending'}
                        tone={stu.overdueDays > 0 ? 'rose' : 'amber'}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono tabular-nums text-sm font-bold text-rose-700">
                        {formatINR(stu.balance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCollectForStudent(stu.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Collect Fee
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLASS-WISE FEE STRUCTURE */}
      {tab === 'structure' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Branch &amp; Class</th>
                  <th className="py-3 px-3 text-right">Admission</th>
                  <th className="py-3 px-3 text-right">Tuition</th>
                  <th className="py-3 px-3 text-right">Term</th>
                  <th className="py-3 px-3 text-right">Daycare</th>
                  <th className="py-3 px-3 text-right">Kit/Activity</th>
                  <th className="py-3 px-3 text-right">Transport</th>
                  <th className="py-3 px-4 text-right">Annual Total</th>
                  {role === 'super_admin' && <th className="py-3 px-5 text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedStructures.map((fs) => {
                  const total =
                    fs.admissionFee +
                    fs.tuitionFee +
                    fs.termFee +
                    fs.daycareFee +
                    fs.kitActivityFee +
                    fs.transportFee;
                  return (
                    <tr key={fs.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{fs.className}</p>
                        <p className="text-xs text-slate-500">{getBranchName(fs.branchId)}</p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.admissionFee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.tuitionFee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.termFee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.daycareFee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.kitActivityFee)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(fs.transportFee)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatINR(total)}
                      </td>
                      {role === 'super_admin' && (
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingStructure({...fs})}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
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

          {/* Mobile & Tablet Stacked Cards */}
          <div className="lg:hidden divide-y divide-slate-100">
            {scopedStructures.map((fs) => {
              const total =
                fs.admissionFee +
                fs.tuitionFee +
                fs.termFee +
                fs.daycareFee +
                fs.kitActivityFee +
                fs.transportFee;
              return (
                <div key={fs.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{fs.className}</p>
                      <p className="text-xs text-slate-500">{getBranchName(fs.branchId)}</p>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-teal-800">
                      {formatINR(total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Admission</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.admissionFee)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Tuition</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.tuitionFee)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Term</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.termFee)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Daycare</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.daycareFee)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Kit/Activity</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.kitActivityFee)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <span className="text-slate-500 block">Transport</span>
                      <span className="font-mono tabular-nums font-medium">{formatINR(fs.transportFee)}</span>
                    </div>
                  </div>
                  {role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => setEditingStructure({...fs})}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit Class-Wise Fee Structure
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collect Fee Modal */}
      <Modal
        open={collectModalOpen}
        onClose={() => setCollectModalOpen(false)}
        title="Collect Fee Payment"
        subtitle="Record full or partial payment and generate a branded receipt"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <FieldLabel label="Select Student" required />
            <select
              value={payStudentId}
              onChange={(e) => setPayStudentId(e.target.value)}
              className={selectClassName}
            >
              {scopedStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.className} · {s.divisionName} · {getBranchName(s.branchId)})
                </option>
              ))}
            </select>
            {selectedPayStudent && (
              <p className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
                Current Pending Balance: <strong>{formatINR(selectedStudentBalance)}</strong>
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
                className={`${inputClassName} font-mono`}
              />
            </div>
            <div>
              <FieldLabel label="Sibling / Early-Bird Discount (₹)" />
              <input
                type="number"
                min={0}
                value={payDiscount}
                onChange={(e) => setPayDiscount(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Payment Mode" required />
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                className={selectClassName}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Fee Head" required />
              <select
                value={payFeeHead}
                onChange={(e) => setPayFeeHead(e.target.value)}
                className={selectClassName}
              >
                <option value="Admission + Term 1">Admission + Term 1</option>
                <option value="Term 2 Tuition Fee">Term 2 Tuition Fee</option>
                <option value="Daycare Monthly Fee">Daycare Monthly Fee</option>
                <option value="Kit & Activity Fee">Kit &amp; Activity Fee</option>
                <option value="Transport Fee">Transport Fee</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Reference / Remarks" />
            <input
              value={payRemarks}
              onChange={(e) => setPayRemarks(e.target.value)}
              placeholder="UPI UTR, Cheque No., or discount justification..."
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCollectModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Generate Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Fee Structure Modal (Super Admin) */}
      <Modal
        open={!!editingStructure}
        onClose={() => setEditingStructure(null)}
        title="Edit Class-Wise Fee Structure"
        subtitle={
          editingStructure
            ? `${editingStructure.className} · ${getBranchName(editingStructure.branchId)}`
            : undefined
        }
      >
        {editingStructure && (
          <form onSubmit={handleSaveStructure} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ['admissionFee', 'Admission Fee (₹)'],
                  ['tuitionFee', 'Tuition Fee (₹)'],
                  ['termFee', 'Term Fee (₹)'],
                  ['daycareFee', 'Daycare Fee (₹)'],
                  ['kitActivityFee', 'Kit / Activity Fee (₹)'],
                  ['transportFee', 'Transport Fee (₹)'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <FieldLabel label={label} />
                  <input
                    type="number"
                    min={0}
                    value={editingStructure[field]}
                    onChange={(e) =>
                      setEditingStructure({
                        ...editingStructure,
                        [field]: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={`${inputClassName} font-mono`}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStructure(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Save Structure
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Branded Fee Receipt Modal */}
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
      <div className="printable-document bg-white rounded-xl border border-slate-200 p-5 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-lg font-bold text-teal-800">KinderNest Preschool</p>
            <p className="text-xs font-semibold text-slate-800">{branch?.name || 'Main Branch'}</p>
            <p className="text-xs text-slate-500 mt-0.5">{branch?.address}</p>
            <p className="text-xs text-slate-500 font-mono">{branch?.phone}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Receipt No.</p>
            <p className="text-sm font-bold font-mono text-slate-900">{tx.receiptNo}</p>
            <p className="text-xs text-slate-500 mt-1">{formatShortDate(tx.date)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-500 block">Student Name</span>
            <span className="font-semibold text-slate-900 text-sm">{stu?.name || 'Student'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Admission No.</span>
            <span className="font-mono font-semibold text-slate-900">{stu?.admissionNo || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Class &amp; Division</span>
            <span className="font-medium text-slate-900">
              {stu?.className} · {stu?.divisionName}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Parent / Guardian</span>
            <span className="font-medium text-slate-900">{stu?.parentName}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">{tx.feeHead}</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatINR(tx.amount)}
            </span>
          </div>
          {tx.discount > 0 && (
            <div className="flex items-center justify-between text-xs text-teal-800">
              <span>Approved Discount</span>
              <span className="font-mono tabular-nums">- {formatINR(tx.discount)}</span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-bold text-slate-900">
            <span>Total Paid ({tx.paymentMode})</span>
            <span className="font-mono tabular-nums text-base">{formatINR(tx.amount)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Remaining Annual Balance: {formatINR(netBalance)}</span>
          <span>Academic Year {branch?.academicYear || '2026-27'}</span>
        </div>

        {tx.remarks && <p className="text-xs text-slate-500">Remarks: {tx.remarks}</p>}

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Computer-generated receipt · KinderNest ERP</span>
          <span>Authorized Signatory</span>
        </div>
      </div>

      <div className="no-print flex justify-end gap-2 mt-4">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF</span>
        </button>
      </div>
    </Modal>
  );
};
