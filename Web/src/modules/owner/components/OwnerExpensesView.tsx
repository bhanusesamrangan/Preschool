import React, {useMemo, useRef, useState} from 'react';
import {
  Camera,
  ExternalLink,
  Eye,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {resolveStorageUrl, uploadStorageFile} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {Expense, ExpenseCategory} from '../../../shared/types/erp';
import {formatINR, formatShortDate, TODAY_ISO} from '../../../shared/utils/formatters';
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
} from '../../../shared/components/SharedUI';
import {BillPhotoCaptureModal} from '../../operations/components/BillPhotoCaptureModal';

const EXP_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Snacks',
  'Stationery',
  'Utilities',
  'Maintenance',
  'Salary',
  'Other',
];

export const OwnerExpensesView: React.FC = () => {
  const {
    selectedBranchId,
    branches,
    expenses,
    getBranchName,
    addExpense,
    updateExpense,
    deleteExpense,
    showToast,
  } = useERP();

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [billPreviewExpense, setBillPreviewExpense] = useState<Expense | null>(null);
  const [uploadingBill, setUploadingBill] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'COMMON' | 'BRANCH'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ExpenseCategory>('ALL');

  const billFileInputRef = useRef<HTMLInputElement | null>(null);

  const [eBranch, setEBranch] = useState('COMMON');
  const [eCategory, setECategory] = useState<ExpenseCategory>('Snacks');
  const [eDesc, setEDesc] = useState('');
  const [eAmount, setEAmount] = useState('');
  const [eDate, setEDate] = useState(TODAY_ISO);
  const [eMode, setEMode] = useState<'Petty Cash' | 'UPI' | 'Bank Transfer'>('UPI');
  const [eBillUrl, setEBillUrl] = useState<string | null>(null);
  const [eBillFileName, setEBillFileName] = useState('');
  const [eBillMimeType, setEBillMimeType] = useState('');
  const [eBillError, setEBillError] = useState<string | null>(null);

  const scopedExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        const isCommon = Boolean(e.isCommon || e.branchId === 'COMMON');
        if (scopeFilter === 'COMMON' && !isCommon) return false;
        if (scopeFilter === 'BRANCH' && isCommon) return false;
        if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
        if (selectedBranchId !== 'ALL') {
          return isCommon || e.branchId === selectedBranchId;
        }
        return true;
      }),
    [expenses, selectedBranchId, scopeFilter, categoryFilter],
  );

  const totalAmount = scopedExpenses.reduce((s, e) => s + e.amount, 0);
  const commonTotal = scopedExpenses
    .filter((e) => e.isCommon || e.branchId === 'COMMON')
    .reduce((s, e) => s + e.amount, 0);
  const branchTotal = totalAmount - commonTotal;
  const withBillsCount = scopedExpenses.filter((e) => Boolean(e.billUrl)).length;

  const isPdfUrl = (url?: string | null, mime?: string) =>
    Boolean(mime?.includes('pdf') || (url && url.toLowerCase().endsWith('.pdf')));

  const openAddExpenseModal = () => {
    setEditingExpense(null);
    setEBranch(selectedBranchId === 'ALL' ? 'COMMON' : selectedBranchId);
    setECategory('Snacks');
    setEDesc('');
    setEAmount('');
    setEDate(TODAY_ISO);
    setEMode('UPI');
    setEBillUrl(null);
    setEBillFileName('');
    setEBillMimeType('');
    setEBillError(null);
    setExpModalOpen(true);
  };

  const openEditExpenseModal = (exp: Expense) => {
    setEditingExpense(exp);
    setEBranch(exp.isCommon || exp.branchId === 'COMMON' ? 'COMMON' : exp.branchId);
    setECategory(exp.category);
    setEDesc(exp.description);
    setEAmount(String(exp.amount));
    setEDate(exp.date || TODAY_ISO);
    setEMode(exp.paymentMode);
    setEBillUrl(exp.billUrl || null);
    setEBillFileName(exp.billFileName || '');
    setEBillMimeType(exp.billMimeType || '');
    setEBillError(null);
    setExpModalOpen(true);
  };

  const uploadBillDataUrl = async (dataUrl: string, fileName: string, mimeType: string) => {
    setEBillError(null);
    setUploadingBill(true);
    try {
      const isPdf = mimeType === 'application/pdf' || dataUrl.startsWith('data:application/pdf');
      const saved = await uploadStorageFile({
        category: isPdf ? 'documents' : 'images',
        folder: 'expenses',
        fileName: fileName || 'expense-bill',
        dataUrl,
      });
      setEBillUrl(saved.url);
      setEBillFileName(fileName || saved.fileName);
      setEBillMimeType(mimeType || saved.mimeType);
      showToast('Bill attached');
    } catch (err) {
      setEBillError(err instanceof Error ? err.message : 'Unable to upload bill attachment.');
    } finally {
      setUploadingBill(false);
    }
  };

  const handleBillFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setEBillError('Bill file must be under 7 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void uploadBillDataUrl(reader.result, file.name, file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(eAmount);
    if (!eDesc.trim() || !Number.isFinite(amt) || amt <= 0 || savingExpense || uploadingBill) return;
    setSavingExpense(true);
    const isCommon = eBranch === 'COMMON';
    const payload = {
      branchId: isCommon ? 'COMMON' : eBranch,
      isCommon,
      category: eCategory,
      description: eDesc.trim(),
      amount: amt,
      date: eDate || TODAY_ISO,
      paymentMode: eMode,
      billUrl: eBillUrl,
      billFileName: eBillUrl ? eBillFileName : '',
      billMimeType: eBillUrl ? eBillMimeType : '',
    };
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, payload);
      } else {
        await addExpense(payload);
      }
      setExpModalOpen(false);
      setEditingExpense(null);
    } finally {
      setSavingExpense(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Owner Exclusive"
        title="Expenses Management"
        subtitle="Add branch or common expenses, take bill photos or upload bills, and track all spending"
        actions={
          <button type="button" onClick={openAddExpenseModal} className={primaryButtonClassName}>
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          tone="peach"
          icon={Wallet}
          label="Total Expenses"
          value={formatINR(totalAmount)}
          subtitle={`${scopedExpenses.length} record(s)`}
        />
        <KpiCard
          tone="lavender"
          icon={Wallet}
          label="Common Expenses"
          value={formatINR(commonTotal)}
          subtitle="Shared across all branches"
        />
        <KpiCard
          tone="sky"
          icon={Wallet}
          label="Branch Expenses"
          value={formatINR(branchTotal)}
          subtitle="Campus-specific expenses"
        />
        <KpiCard
          tone="emerald"
          icon={FileText}
          label="Bills Attached"
          value={`${withBillsCount}/${scopedExpenses.length}`}
          subtitle="Photos / PDF receipts saved"
        />
      </div>

      {/* Filters */}
      <div className="luxury-card rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="w-full sm:w-52">
          <PastelSelect
            ariaLabel="Filter by scope"
            value={scopeFilter}
            onChange={(v) => setScopeFilter(v as 'ALL' | 'COMMON' | 'BRANCH')}
            tone="peach"
            options={[
              {value: 'ALL', label: 'All (Branch + Common)'},
              {value: 'COMMON', label: 'Common Expenses Only'},
              {value: 'BRANCH', label: 'Branch Expenses Only'},
            ]}
          />
        </div>
        <div className="w-full sm:w-52">
          <PastelSelect
            ariaLabel="Filter by type"
            value={categoryFilter}
            onChange={(v) => setCategoryFilter(v as 'ALL' | ExpenseCategory)}
            tone="lavender"
            options={[
              {value: 'ALL', label: 'All Expense Types'},
              ...EXP_CATEGORIES.map((c) => ({value: c, label: c})),
            ]}
          />
        </div>
      </div>

      {scopedExpenses.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No expenses found"
          description="Click Add Expense to record a branch or common expense with an optional bill photo."
          action={
            <button type="button" onClick={openAddExpenseModal} className={primaryButtonClassName}>
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-5">Date &amp; Scope</th>
                    <th className="py-3.5 px-4">Type &amp; Description</th>
                    <th className="py-3.5 px-4">Bill</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {scopedExpenses.map((exp) => {
                    const isCommon = Boolean(exp.isCommon || exp.branchId === 'COMMON');
                    return (
                      <tr key={exp.id} className="hover:bg-[#FAF8FF]">
                        <td className="py-3.5 px-5">
                          {isCommon ? (
                            <StatusLabel label="Common Expense" tone="lavender" />
                          ) : (
                            <p className="font-bold text-slate-900">{getBranchName(exp.branchId)}</p>
                          )}
                          <p className="text-xs text-slate-500 mt-0.5">{formatShortDate(exp.date)}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-slate-900 font-semibold">{exp.description}</p>
                          <p className="text-xs text-slate-500">
                            {exp.category} · {exp.paymentMode} · By {exp.loggedBy}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          {exp.billUrl ? (
                            <button
                              type="button"
                              onClick={() => setBillPreviewExpense(exp)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                            >
                              {isPdfUrl(exp.billUrl, exp.billMimeType) ? (
                                <FileText className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              <span>View Bill</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">No bill</span>
                          )}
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
                            <button
                              type="button"
                              aria-label={`Edit expense ${exp.description}`}
                              onClick={() => openEditExpenseModal(exp)}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete expense ${exp.description}`}
                              onClick={() => {
                                if (window.confirm(`Delete expense "${exp.description}"?`)) {
                                  deleteExpense(exp.id);
                                }
                              }}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#EAE6F0] text-slate-500 hover:text-[#BE123C] hover:bg-[#FFF1F3]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
            {scopedExpenses.map((exp) => {
              const isCommon = Boolean(exp.isCommon || exp.branchId === 'COMMON');
              return (
                <div
                  key={exp.id}
                  className="luxury-card rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#FDE68A]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{exp.description}</p>
                      <p className="text-xs text-slate-500">
                        {isCommon ? 'Common Expense' : getBranchName(exp.branchId)} · {exp.category} · {formatShortDate(exp.date)}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-bold text-slate-900 shrink-0">
                      {formatINR(exp.amount)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F4F0F9]">
                    <div className="flex items-center gap-2">
                      <StatusLabel
                        label={exp.approvalStatus}
                        tone={getToneForStatus(exp.approvalStatus)}
                      />
                      {exp.billUrl && (
                        <button
                          type="button"
                          onClick={() => setBillPreviewExpense(exp)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8]"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Bill</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditExpenseModal(exp)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete expense "${exp.description}"?`)) {
                            deleteExpense(exp.id);
                          }
                        }}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#EAE6F0] text-slate-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Expense Modal */}
      <Modal
        open={expModalOpen}
        onClose={() => {
          setExpModalOpen(false);
          setEditingExpense(null);
        }}
        title={editingExpense ? 'Edit Expense' : 'Add Expense'}
        subtitle="Record a branch or common school expense and optionally capture or upload the bill"
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <input
            ref={billFileInputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleBillFileChange}
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch / Common Expense" required />
              <PastelSelect
                ariaLabel="Branch or Common Expense"
                value={eBranch}
                onChange={setEBranch}
                options={[
                  {value: 'COMMON', label: 'Common Expense (All Branches)'},
                  ...branches.map((b) => ({value: b.id, label: b.name})),
                ]}
              />
            </div>
            <div>
              <FieldLabel label="Type of Expense" required />
              <PastelSelect
                ariaLabel="Type of Expense"
                value={eCategory}
                onChange={(v) => setECategory(v as ExpenseCategory)}
                options={EXP_CATEGORIES.map((c) => ({value: c, label: c}))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel label="Amount (₹)" required />
              <input
                type="number"
                min={1}
                value={eAmount}
                onChange={(e) => setEAmount(e.target.value)}
                required
                placeholder="e.g. 2500"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Expense Date" required />
              <input
                type="date"
                value={eDate}
                onChange={(e) => setEDate(e.target.value)}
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
            <FieldLabel label="Description / Purpose" required />
            <input
              value={eDesc}
              onChange={(e) => setEDesc(e.target.value)}
              placeholder="e.g. Monthly drinking water jars & kitchen supplies"
              required
              className={inputClassName}
            />
          </div>

          <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900">Bill Photo / Receipt Attachment</p>
                <p className="text-[11px] text-slate-500">
                  Take a photo with camera or upload an image / PDF bill (max 7 MB)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingBill}
                  onClick={() => setCameraOpen(true)}
                  className={secondaryButtonClassName}
                >
                  <Camera className="w-4 h-4 text-[#BE123C]" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingBill}
                  onClick={() => billFileInputRef.current?.click()}
                  className={secondaryButtonClassName}
                >
                  <Upload className="w-4 h-4 text-[#6D28D9]" />
                  <span>{uploadingBill ? 'Uploading...' : 'Upload Bill'}</span>
                </button>
              </div>
            </div>

            {eBillError && <p className="text-xs font-medium text-[#BE123C]">{eBillError}</p>}

            {eBillUrl && (
              <div className="rounded-2xl bg-white border border-[#DDD6FE] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {isPdfUrl(eBillUrl, eBillMimeType) ? (
                    <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  ) : (
                    <img
                      src={resolveStorageUrl(eBillUrl)}
                      alt="Attached bill preview"
                      className="w-12 h-12 rounded-xl object-cover border border-[#EAE6F0] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {eBillFileName || 'Attached Bill'}
                    </p>
                    <p className="text-[11px] text-[#047857] font-medium">Ready to save with expense</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEBillUrl(null);
                    setEBillFileName('');
                    setEBillMimeType('');
                  }}
                  aria-label="Remove attached bill"
                  className="h-8 w-8 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setExpModalOpen(false);
                setEditingExpense(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingExpense || uploadingBill}
              className={primaryButtonClassName}
            >
              {savingExpense ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <BillPhotoCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl, fileName, mimeType) => {
          void uploadBillDataUrl(dataUrl, fileName, mimeType);
        }}
      />

      <Modal
        open={Boolean(billPreviewExpense)}
        onClose={() => setBillPreviewExpense(null)}
        title="Expense Bill Attachment"
        subtitle={
          billPreviewExpense
            ? `${billPreviewExpense.description} · ${formatINR(billPreviewExpense.amount)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {billPreviewExpense?.billUrl && (
          <div className="space-y-4">
            {isPdfUrl(billPreviewExpense.billUrl, billPreviewExpense.billMimeType) ? (
              <iframe
                src={resolveStorageUrl(billPreviewExpense.billUrl)}
                title={billPreviewExpense.billFileName || 'Expense Bill PDF'}
                className="w-full h-[460px] rounded-2xl border border-[#EAE6F0]"
              />
            ) : (
              <div className="rounded-2xl overflow-hidden border border-[#EAE6F0] bg-[#FAF9FC] flex items-center justify-center max-h-[500px]">
                <img
                  src={resolveStorageUrl(billPreviewExpense.billUrl)}
                  alt={billPreviewExpense.billFileName || 'Expense Bill'}
                  className="max-h-[500px] w-auto object-contain"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <a
                href={resolveStorageUrl(billPreviewExpense.billUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className={primaryButtonClassName}
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open Full File</span>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
