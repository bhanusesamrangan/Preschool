import React, {useMemo, useState} from 'react';
import {
  Briefcase,
  Minus,
  Package,
  Plus,
  Printer,
  Trash2,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  EXPENSE_APPROVAL_THRESHOLD,
  ExpenseCategory,
  InventoryCategory,
  StaffAttendanceStatus,
  StaffMember,
} from '../../types/erp';
import {TODAY_ISO} from '../../data/seedData';
import {formatINR, formatShortDate} from '../../lib/formatters';
import {
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

const EXP_CATEGORIES: ExpenseCategory[] = ['Rent', 'Snacks', 'Stationery', 'Utilities', 'Maintenance'];
const INV_CATEGORIES: InventoryCategory[] = ['Uniforms', 'Books', 'Bags', 'Stationery Kits'];
const STAFF_STATUSES: StaffAttendanceStatus[] = ['Present', 'Half-Day', 'Absent', 'On Leave'];

export const OperationsView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branches,
    staff,
    expenses,
    inventory,
    getBranchName,
    updateStaffAttendance,
    updateStaffLeave,
    addExpense,
    decideExpenseApproval,
    deleteExpense,
    adjustInventoryStock,
    addInventoryItem,
  } = useERP();

  const [tab, setTab] = useState<'staff' | 'expenses' | 'inventory'>('staff');
  const [salarySlipStaff, setSalarySlipStaff] = useState<StaffMember | null>(null);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [invModalOpen, setInvModalOpen] = useState(false);

  // Expense form
  const [eBranch, setEBranch] = useState(
    selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId,
  );
  const [eCategory, setECategory] = useState<ExpenseCategory>('Snacks');
  const [eDesc, setEDesc] = useState('');
  const [eAmount, setEAmount] = useState('');
  const [eMode, setEMode] = useState<'Petty Cash' | 'UPI' | 'Bank Transfer'>('UPI');

  // Inventory form
  const [iBranch, setIBranch] = useState(
    selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId,
  );
  const [iName, setIName] = useState('');
  const [iCategory, setICategory] = useState<InventoryCategory>('Uniforms');
  const [iQty, setIQty] = useState('20');
  const [iReorder, setIReorder] = useState('10');
  const [iPrice, setIPrice] = useState('800');

  const scopedStaff = useMemo(
    () => staff.filter((s) => selectedBranchId === 'ALL' || s.branchId === selectedBranchId),
    [staff, selectedBranchId],
  );
  const scopedExpenses = useMemo(
    () => expenses.filter((e) => selectedBranchId === 'ALL' || e.branchId === selectedBranchId),
    [expenses, selectedBranchId],
  );
  const scopedInventory = useMemo(
    () => inventory.filter((i) => selectedBranchId === 'ALL' || i.branchId === selectedBranchId),
    [inventory, selectedBranchId],
  );

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(eAmount);
    if (!eDesc.trim() || !Number.isFinite(amt) || amt <= 0) return;
    await addExpense({
      branchId: eBranch,
      category: eCategory,
      description: eDesc,
      amount: amt,
      date: TODAY_ISO,
      paymentMode: eMode,
    });
    setEDesc('');
    setEAmount('');
    setExpModalOpen(false);
  };

  const handleCreateInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iName.trim()) return;
    await addInventoryItem({
      branchId: iBranch,
      itemName: iName,
      category: iCategory,
      stockQty: Number(iQty) || 0,
      reorderLevel: Number(iReorder) || 10,
      unitPrice: Number(iPrice) || 500,
    });
    setIName('');
    setInvModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Staff, Payroll, Expenses & Store Inventory"
        subtitle="Manage staff attendance, salary slips, threshold-governed branch expenses, and school store stock"
        actions={
          <>
            {tab === 'expenses' && (
              <button
                type="button"
                onClick={() => {
                  setEBranch(selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId);
                  setExpModalOpen(true);
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Log Expense</span>
              </button>
            )}
            {tab === 'inventory' && (
              <button
                type="button"
                onClick={() => {
                  setIBranch(selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId);
                  setInvModalOpen(true);
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Store Item</span>
              </button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 mb-6 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'staff' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Staff &amp; Payroll ({scopedStaff.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'expenses' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Branch Expenses ({scopedExpenses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'inventory' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Store Inventory ({scopedInventory.length})</span>
        </button>
      </div>

      {/* TAB 1: STAFF & PAYROLL */}
      {tab === 'staff' && (
        <div className="space-y-3">
          {scopedStaff.map((stf) => {
            const netPay = stf.basicSalary + stf.allowances - stf.deductions;
            return (
              <div
                key={stf.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{stf.name}</h3>
                    <span className="text-xs font-mono text-slate-500">{stf.employeeCode}</span>
                    <StatusLabel label={stf.todayStatus} tone={getToneForStatus(stf.todayStatus)} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {stf.designation} · {getBranchName(stf.branchId)} ·{' '}
                    <span className="font-mono">{stf.phone}</span>
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Net Monthly Salary: <strong className="text-slate-900">{formatINR(netPay)}</strong>
                  </p>
                  {stf.leaveStatus === 'Pending' && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-amber-800 font-medium">
                        Leave Request: {stf.leaveReason}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateStaffLeave(stf.id, 'Approved')}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStaffLeave(stf.id, 'Rejected')}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 text-rose-700 text-xs font-medium hover:bg-rose-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <select
                    aria-label={`Attendance for ${stf.name}`}
                    value={stf.todayStatus}
                    onChange={(e) =>
                      updateStaffAttendance(stf.id, e.target.value as StaffAttendanceStatus)
                    }
                    className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    {STAFF_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        Today: {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSalarySlipStaff(stf)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Salary Slip</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: BRANCH EXPENSES */}
      {tab === 'expenses' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Date &amp; Branch</th>
                  <th className="py-3 px-4">Category &amp; Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Approval Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{getBranchName(exp.branchId)}</p>
                      <p className="text-xs font-mono text-slate-500">{formatShortDate(exp.date)}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-900 font-medium">{exp.description}</p>
                      <p className="text-xs text-slate-500">
                        {exp.category} · {exp.paymentMode} · By {exp.loggedBy}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel
                        label={exp.approvalStatus}
                        tone={getToneForStatus(exp.approvalStatus)}
                      />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {role === 'super_admin' &&
                          exp.approvalStatus === 'Pending Super Admin Approval' && (
                            <>
                              <button
                                type="button"
                                onClick={() => decideExpenseApproval(exp.id, 'Approved')}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => decideExpenseApproval(exp.id, 'Rejected')}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        <button
                          type="button"
                          aria-label={`Delete expense ${exp.description}`}
                          onClick={() => deleteExpense(exp.id)}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100">
            {scopedExpenses.map((exp) => (
              <div key={exp.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{exp.description}</p>
                    <p className="text-xs text-slate-500">
                      {getBranchName(exp.branchId)} · {exp.category} · {formatShortDate(exp.date)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900 shrink-0">
                    {formatINR(exp.amount)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <StatusLabel
                    label={exp.approvalStatus}
                    tone={getToneForStatus(exp.approvalStatus)}
                  />
                  <div className="flex items-center gap-1.5">
                    {role === 'super_admin' &&
                      exp.approvalStatus === 'Pending Super Admin Approval' && (
                        <button
                          type="button"
                          onClick={() => decideExpenseApproval(exp.id, 'Approved')}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 text-xs font-semibold text-white"
                        >
                          Approve
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SCHOOL STORE INVENTORY */}
      {tab === 'inventory' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedInventory.map((item) => {
            const isLow = item.stockQty <= item.reorderLevel;
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{item.itemName}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {getBranchName(item.branchId)}
                      </p>
                    </div>
                    <StatusLabel
                      label={isLow ? 'Low Stock' : 'In Stock'}
                      tone={isLow ? 'rose' : 'emerald'}
                    />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between text-xs text-slate-500 font-mono tabular-nums">
                    <span>Unit Price: {formatINR(item.unitPrice)}</span>
                    <span>Reorder at: {item.reorderLevel}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-slate-500 block">Current Stock</span>
                    <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {item.stockQty}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Issue 1 ${item.itemName}`}
                      onClick={() => adjustInventoryStock(item.id, -1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Restock 1 ${item.itemName}`}
                      onClick={() => adjustInventoryStock(item.id, 1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-teal-700 text-white hover:bg-teal-800"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Salary Slip Preview Modal */}
      <Modal
        open={!!salarySlipStaff}
        onClose={() => setSalarySlipStaff(null)}
        title="Monthly Salary Slip"
        subtitle="December 2026 · KinderNest Preschool Payroll"
      >
        {salarySlipStaff && (
          <>
            <div className="printable-document rounded-xl border border-slate-200 p-5 space-y-4 bg-white">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-base font-bold text-teal-800">KinderNest Preschool</p>
                  <p className="text-xs text-slate-500">{getBranchName(salarySlipStaff.branchId)}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold text-slate-900">December 2026</p>
                  <p className="font-mono text-slate-500">{salarySlipStaff.employeeCode}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Employee Name</span>
                  <strong className="text-slate-900 text-sm">{salarySlipStaff.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Designation</span>
                  <strong className="text-slate-900">{salarySlipStaff.designation}</strong>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Basic Salary</span>
                  <span className="font-mono tabular-nums">{formatINR(salarySlipStaff.basicSalary)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">HRA &amp; Allowances</span>
                  <span className="font-mono tabular-nums text-emerald-700">
                    + {formatINR(salarySlipStaff.allowances)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">PF &amp; Professional Tax</span>
                  <span className="font-mono tabular-nums text-rose-700">
                    - {formatINR(salarySlipStaff.deductions)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-slate-900">
                  <span>Net Payable</span>
                  <span className="font-mono tabular-nums text-base">
                    {formatINR(
                      salarySlipStaff.basicSalary +
                        salarySlipStaff.allowances -
                        salarySlipStaff.deductions,
                    )}
                  </span>
                </div>
              </div>
            </div>
            <div className="no-print flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setSalarySlipStaff(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                <Printer className="w-4 h-4" />
                <span>Print Slip</span>
              </button>
            </div>
          </>
        )}
      </Modal>

      {/* Log Expense Modal */}
      <Modal
        open={expModalOpen}
        onClose={() => setExpModalOpen(false)}
        title="Log Branch Expense"
        subtitle={`Amounts above ${formatINR(EXPENSE_APPROVAL_THRESHOLD)} automatically require Super Admin approval`}
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <select
                value={eBranch}
                onChange={(e) => setEBranch(e.target.value)}
                className={selectClassName}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Category" required />
              <select
                value={eCategory}
                onChange={(e) => setECategory(e.target.value as ExpenseCategory)}
                className={selectClassName}
              >
                {EXP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Amount (₹)" required />
              <input
                type="number"
                min={1}
                value={eAmount}
                onChange={(e) => setEAmount(e.target.value)}
                required
                className={`${inputClassName} font-mono`}
              />
            </div>
            <div>
              <FieldLabel label="Payment Mode" />
              <select
                value={eMode}
                onChange={(e) =>
                  setEMode(e.target.value as 'Petty Cash' | 'UPI' | 'Bank Transfer')
                }
                className={selectClassName}
              >
                <option value="Petty Cash">Petty Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Description / Vendor" required />
            <input
              value={eDesc}
              onChange={(e) => setEDesc(e.target.value)}
              placeholder="e.g. Monthly drinking water jars & kitchen supplies"
              required
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExpModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Submit Expense
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Inventory Modal */}
      <Modal
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        title="Add School Store Item"
      >
        <form onSubmit={handleCreateInventory} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <select
                value={iBranch}
                onChange={(e) => setIBranch(e.target.value)}
                className={selectClassName}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Category" required />
              <select
                value={iCategory}
                onChange={(e) => setICategory(e.target.value as InventoryCategory)}
                className={selectClassName}
              >
                {INV_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Item Name" required />
            <input
              value={iName}
              onChange={(e) => setIName(e.target.value)}
              placeholder="e.g. Playgroup Apron & Art Smock"
              required
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel label="Opening Qty" />
              <input
                type="number"
                min={0}
                value={iQty}
                onChange={(e) => setIQty(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </div>
            <div>
              <FieldLabel label="Reorder Level" />
              <input
                type="number"
                min={0}
                value={iReorder}
                onChange={(e) => setIReorder(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </div>
            <div>
              <FieldLabel label="Unit Price (₹)" />
              <input
                type="number"
                min={0}
                value={iPrice}
                onChange={(e) => setIPrice(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Save Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
