import React, {useMemo, useState} from 'react';
import {
  Briefcase,
  Minus,
  Package,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  EXPENSE_APPROVAL_THRESHOLD,
  ExpenseCategory,
  InventoryCategory,
  StaffAttendanceStatus,
} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const EXP_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Snacks',
  'Stationery',
  'Utilities',
  'Maintenance',
];
const INV_CATEGORIES: InventoryCategory[] = [
  'Uniforms',
  'Books',
  'Bags',
  'Stationery Kits',
];
const STAFF_STATUSES: StaffAttendanceStatus[] = ['Present', 'Half-Day', 'Absent', 'On Leave'];

export const OperationsView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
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
    deleteInventoryItem,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [tab, setTab] = useState<'expenses' | 'inventory' | 'staff'>('expenses');
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [invModalOpen, setInvModalOpen] = useState(false);

  const [eBranch, setEBranch] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [eCategory, setECategory] = useState<ExpenseCategory>('Snacks');
  const [eDesc, setEDesc] = useState('');
  const [eAmount, setEAmount] = useState('');
  const [eMode, setEMode] = useState<'Petty Cash' | 'UPI' | 'Bank Transfer'>('UPI');

  const [iBranch, setIBranch] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [iName, setIName] = useState('');
  const [iCategory, setICategory] = useState<InventoryCategory>('Uniforms');
  const [iQty, setIQty] = useState('20');
  const [iReorder, setIReorder] = useState('10');
  const [iPrice, setIPrice] = useState('800');

  const scopedStaff = useMemo(
    () => staff.filter((s) => effectiveBranch === 'ALL' || s.branchId === effectiveBranch),
    [staff, effectiveBranch],
  );
  const scopedExpenses = useMemo(
    () => expenses.filter((e) => effectiveBranch === 'ALL' || e.branchId === effectiveBranch),
    [expenses, effectiveBranch],
  );
  const scopedInventory = useMemo(
    () => inventory.filter((i) => effectiveBranch === 'ALL' || i.branchId === effectiveBranch),
    [inventory, effectiveBranch],
  );

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(eAmount);
    if (!eDesc.trim() || !Number.isFinite(amt) || amt <= 0) return;
    await addExpense({
      branchId: role === 'branch_head' ? branchHeadBranchId : eBranch,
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
      branchId: role === 'branch_head' ? branchHeadBranchId : iBranch,
      itemName: iName,
      category: iCategory,
      stockQty: Number(iQty) || 0,
      reorderLevel: Number(iReorder) || 10,
      unitPrice: Number(iPrice) || 500,
    });
    setIName('');
    setInvModalOpen(false);
  };

  const canDecideLeaves =
    role === 'super_admin' || role === 'admin' || role === 'branch_head';

  return (
    <div>
      <PageHeader
        eyebrow="Expenses & Store"
        title="Branch Expenses & School Store"
        subtitle="Track branch expenses, approvals, school store stock, and quick staff attendance"
        actions={
          <>
            {tab === 'expenses' && (
              <button
                type="button"
                onClick={() => {
                  setEBranch(
                    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
                  );
                  setExpModalOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Expense</span>
              </button>
            )}
            {tab === 'inventory' && (
              <button
                type="button"
                onClick={() => {
                  setIBranch(
                    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
                  );
                  setInvModalOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            )}
          </>
        }
      />

      <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-[#F2EFF8] border border-[#E6E0F2] mb-6 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'expenses'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-4 h-4 text-[#C2410C]" />
          <span>Expenses ({scopedExpenses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'inventory'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4 text-[#6D28D9]" />
          <span>School Store ({scopedInventory.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'staff'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-4 h-4 text-[#047857]" />
          <span>Staff Attendance ({scopedStaff.length})</span>
        </button>
      </div>

      {/* TAB 1: STAFF ATTENDANCE */}
      {tab === 'staff' && (
        <div className="space-y-3">
          {scopedStaff.map((stf) => (
            <div
              key={stf.id}
              className="luxury-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
                >
                  {getInitials(stf.name)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{stf.name}</h3>
                    <span className="text-xs font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded-full">
                      {stf.employeeCode}
                    </span>
                    <StatusLabel label={stf.todayStatus} tone={getToneForStatus(stf.todayStatus)} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {stf.designation} · {getBranchName(stf.branchId)} · {stf.phone}
                  </p>
                  {stf.leaveStatus === 'Pending' && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-[#B45309] bg-[#FEF9E7] border border-[#FDE68A] px-2.5 py-1 rounded-xl font-semibold">
                        Leave Request: {stf.leaveReason}
                      </span>
                      {canDecideLeaves && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateStaffLeave(stf.id, 'Approved')}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#86EFAC] text-[#065F46] text-xs font-semibold hover:bg-[#A7F3D0]"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStaffLeave(stf.id, 'Rejected')}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FECDD6] text-[#9F1239] text-xs font-semibold hover:bg-[#FECDD6]"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <div className="w-full sm:w-44">
                  <PastelSelect
                    ariaLabel={`Attendance for ${stf.name}`}
                    value={stf.todayStatus}
                    onChange={(v) => updateStaffAttendance(stf.id, v as StaffAttendanceStatus)}
                    size="sm"
                    options={STAFF_STATUSES.map((st) => ({value: st, label: `Today: ${st}`}))}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: BRANCH EXPENSES */}
      {tab === 'expenses' && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Date &amp; Branch</th>
                  <th className="py-3.5 px-4">Category &amp; Description</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4">Approval Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {scopedExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#FAF8FF]">
                    <td className="py-3.5 px-5">
                      <p className="font-bold text-slate-900">{getBranchName(exp.branchId)}</p>
                      <p className="text-xs text-slate-500">{formatShortDate(exp.date)}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-900 font-semibold">{exp.description}</p>
                      <p className="text-xs text-slate-500">
                        {exp.category} · {exp.paymentMode} · By {exp.loggedBy}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900">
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
                                className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#86EFAC] text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0]"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => decideExpenseApproval(exp.id, 'Rejected')}
                                className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FECDD6] text-xs font-semibold text-[#9F1239] hover:bg-[#FECDD6]"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        <button
                          type="button"
                          aria-label={`Delete expense ${exp.description}`}
                          onClick={() => deleteExpense(exp.id)}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#EAE6F0] text-slate-500 hover:text-[#BE123C] hover:bg-[#FFF1F3]"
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

          <div className="md:hidden divide-y divide-[#F2EEF7]">
            {scopedExpenses.map((exp) => (
              <div key={exp.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{exp.description}</p>
                    <p className="text-xs text-slate-500">
                      {getBranchName(exp.branchId)} · {exp.category} · {formatShortDate(exp.date)}
                    </p>
                  </div>
                  <span className="tabular-nums text-sm font-bold text-slate-900 shrink-0">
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
                          className={primaryButtonClassName}
                        >
                          Approve
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#EAE6F0] text-slate-600"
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
                className={`luxury-card luxury-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4 border-t-[3px] ${
                  isLow ? 'border-t-[#FDA4AF]' : 'border-t-[#86EFAC]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{item.itemName}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {getBranchName(item.branchId)}
                      </p>
                    </div>
                    <StatusLabel
                      label={isLow ? 'Low Stock' : 'In Stock'}
                      tone={isLow ? 'rose' : 'emerald'}
                    />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between text-xs text-slate-500 tabular-nums">
                    <span>Price: {formatINR(item.unitPrice)} each</span>
                    <span>Low Alert At: {item.reorderLevel}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F2EEF7] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-slate-500 block">Current Stock</span>
                    <span className="text-xl font-bold tabular-nums text-slate-900">
                      {item.stockQty}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Issue 1 ${item.itemName}`}
                      onClick={() => adjustInventoryStock(item.id, -1)}
                      className="h-9 w-9 flex items-center justify-center rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] text-slate-700 hover:bg-[#FFF1F3]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Restock 1 ${item.itemName}`}
                      onClick={() => adjustInventoryStock(item.id, 1)}
                      className="h-9 w-9 flex items-center justify-center rounded-2xl bg-[#D1FAE5] border border-[#86EFAC] text-[#065F46] hover:bg-[#A7F3D0]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.itemName}`}
                      onClick={() => {
                        if (window.confirm(`Delete "${item.itemName}" from School Store?`)) {
                          deleteInventoryItem(item.id);
                        }
                      }}
                      className="h-9 w-9 flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Log Expense Modal */}
      <Modal
        open={expModalOpen}
        onClose={() => setExpModalOpen(false)}
        title="Add Branch Expense"
        subtitle={`Expenses over ${formatINR(EXPENSE_APPROVAL_THRESHOLD)} need Super Admin approval`}
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : eBranch}
                onChange={setEBranch}
                options={branches.map((b) => ({value: b.id, label: b.name}))}
              />
            </div>
            <div>
              <FieldLabel label="Category" required />
              <PastelSelect
                ariaLabel="Category"
                value={eCategory}
                onChange={(v) => setECategory(v as ExpenseCategory)}
                options={EXP_CATEGORIES.map((c) => ({value: c, label: c}))}
              />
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
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Payment Mode" />
              <PastelSelect
                ariaLabel="Payment Mode"
                value={eMode}
                onChange={(v) => setEMode(v as 'Petty Cash' | 'UPI' | 'Bank Transfer')}
                options={[
                  {value: 'Petty Cash', label: 'Petty Cash'},
                  {value: 'UPI', label: 'UPI'},
                  {value: 'Bank Transfer', label: 'Bank Transfer'},
                ]}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="What was this spent on?" required />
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
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Save Expense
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
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : iBranch}
                onChange={setIBranch}
                options={branches.map((b) => ({value: b.id, label: b.name}))}
              />
            </div>
            <div>
              <FieldLabel label="Category" required />
              <PastelSelect
                ariaLabel="Category"
                value={iCategory}
                onChange={(v) => setICategory(v as InventoryCategory)}
                options={INV_CATEGORIES.map((c) => ({value: c, label: c}))}
              />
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
              <FieldLabel label="Starting Stock" />
              <input
                type="number"
                min={0}
                value={iQty}
                onChange={(e) => setIQty(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Low Stock Alert At" />
              <input
                type="number"
                min={0}
                value={iReorder}
                onChange={(e) => setIReorder(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Price Each (₹)" />
              <input
                type="number"
                min={0}
                value={iPrice}
                onChange={(e) => setIPrice(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Save Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
