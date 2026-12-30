import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  GraduationCap,
  History,
  IndianRupee,
  Package,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  InventoryItem,
  InventoryItemDetail,
  InventoryMovement,
  InventoryMovementType,
} from '../../../shared/types/erp';
import {formatINR, formatShortDate, TODAY_ISO} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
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

const MOVEMENT_META: Record<
  InventoryMovementType,
  {label: string; tone: 'lavender' | 'emerald' | 'sky' | 'peach' | 'rose' | 'slate' | 'amber'}
> = {
  initial: {label: 'Opening Stock', tone: 'lavender'},
  add: {label: 'Stock Added', tone: 'emerald'},
  transfer_in: {label: 'Transferred In', tone: 'sky'},
  transfer_out: {label: 'Transferred Out', tone: 'peach'},
  transfer_return: {label: 'Transfer Returned', tone: 'amber'},
  issue_student: {label: 'Provided to Student', tone: 'rose'},
  adjustment: {label: 'Adjustment', tone: 'slate'},
};

function formatDateTime(iso: string): {date: string; time: string} {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return {date: iso.slice(0, 10), time: ''};
  }
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;
  const timeStr = parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return {date: formatShortDate(dateStr), time: timeStr};
}

function renderMovementDetails(mov: InventoryMovement): string {
  const parts: string[] = [];
  if (mov.sizeLabel) {
    parts.push(`Size: ${mov.sizeLabel}`);
  }
  if (mov.movementType === 'transfer_in') {
    parts.push(`From ${mov.fromBranchName || 'Main Store'}`);
  } else if (mov.movementType === 'transfer_out') {
    parts.push(`To ${mov.toBranchName || 'Branch Store'}`);
  } else if (mov.movementType === 'transfer_return') {
    parts.push(`Returned from ${mov.fromBranchName || 'Receiving Store'}`);
  } else if (mov.movementType === 'issue_student') {
    const stuLabel = mov.studentAdmissionNo
      ? `${mov.studentName} (${mov.studentAdmissionNo})`
      : mov.studentName;
    if (stuLabel) parts.push(`Student: ${stuLabel}`);
  }
  if (mov.note) parts.push(mov.note);
  return parts.join(' · ') || '—';
}

export const InventoryItemDetailView: React.FC<{
  itemId: string;
  refreshKey: number;
  onBack: () => void;
  onOpenAddStock: (item: InventoryItem) => void;
  onOpenEditPrice?: (item: InventoryItem) => void;
  onOpenTransfer: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => Promise<void>;
}> = ({
  itemId,
  refreshKey,
  onBack,
  onOpenAddStock,
  onOpenEditPrice,
  onOpenTransfer,
  onDeleteItem,
}) => {
  const {
    role,
    students,
    getBranchName,
    issueInventoryToStudent,
  } = useERP();

  const [detail, setDetail] = useState<InventoryItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'history' | 'students'>('history');
  const [studentSearch, setStudentSearch] = useState('');

  // Issue to Student Modal state
  const [issueOpen, setIssueOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [issueSizeLabel, setIssueSizeLabel] = useState('');
  const [issueQty, setIssueQty] = useState('1');
  const [issueDate, setIssueDate] = useState(TODAY_ISO);
  const [issueNote, setIssueNote] = useState('');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<InventoryItemDetail>(
        `/operations/inventory/${encodeURIComponent(itemId)}/detail`,
      );
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store item details.');
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, refreshKey]);

  const item = detail?.item ?? null;
  const isCommon = item ? Boolean(item.isCommon || item.branchId === 'COMMON') : false;
  const canManage =
    role !== 'owner' && !(role === 'branch_head' && isCommon);

  const eligibleStudents = useMemo(() => {
    if (!item) return [];
    const base = students.filter((s) => {
      if (s.status === 'Withdrawn') return false;
      if (isCommon) return true;
      return s.branchId === item.branchId;
    });
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q),
    );
  }, [students, item, isCommon, pickerSearch]);

  const filteredIssues = useMemo(() => {
    if (!detail) return [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return detail.studentIssues;
    return detail.studentIssues.filter(
      (iss) =>
        iss.studentName.toLowerCase().includes(q) ||
        iss.studentAdmissionNo.toLowerCase().includes(q) ||
        iss.className.toLowerCase().includes(q) ||
        iss.divisionName.toLowerCase().includes(q) ||
        iss.note.toLowerCase().includes(q) ||
        iss.issuedBy.toLowerCase().includes(q),
    );
  }, [detail, studentSearch]);

  const openIssueModal = () => {
    setPickerSearch('');
    setIssueQty('1');
    setIssueDate(TODAY_ISO);
    setIssueNote('');
    setIssueError(null);
    const firstEligible = students.find(
      (s) => s.status !== 'Withdrawn' && (isCommon || (item && s.branchId === item.branchId)),
    );
    setSelectedStudentId(firstEligible?.id || '');
    const firstAvailSize = item?.hasSizes
      ? item.sizes?.find((sz) => sz.stockQty > 0)?.sizeLabel || item.sizes?.[0]?.sizeLabel || ''
      : '';
    setIssueSizeLabel(firstAvailSize);
    setIssueOpen(true);
  };

  useEffect(() => {
    if (!issueOpen) return;
    if (!eligibleStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(eligibleStudents[0]?.id || '');
    }
  }, [issueOpen, eligibleStudents, selectedStudentId]);

  const selectedIssueSizeObj = useMemo(() => {
    if (!item?.hasSizes) return null;
    return item.sizes?.find((s) => s.sizeLabel === issueSizeLabel) || null;
  }, [item, issueSizeLabel]);

  const maxIssueStock = item?.hasSizes
    ? selectedIssueSizeObj?.stockQty ?? 0
    : item?.stockQty ?? 0;

  const parsedIssueQty = Number(issueQty);
  const isIssueQtyValid =
    item !== null &&
    (!item.hasSizes || Boolean(selectedIssueSizeObj)) &&
    Number.isInteger(parsedIssueQty) &&
    parsedIssueQty >= 1 &&
    parsedIssueQty <= maxIssueStock;

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !selectedStudentId || !isIssueQtyValid || issuing) return;
    setIssuing(true);
    setIssueError(null);
    try {
      await issueInventoryToStudent(item.id, {
        studentId: selectedStudentId,
        quantity: parsedIssueQty,
        sizeLabel: item.hasSizes ? issueSizeLabel : undefined,
        issuedDate: issueDate || TODAY_ISO,
        note: issueNote.trim(),
      });
      setIssueOpen(false);
      await loadDetail();
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Unable to provide item to student.');
    } finally {
      setIssuing(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={secondaryButtonClassName}>
          <ArrowLeft className="w-4 h-4" />
          <span>Back to School Store</span>
        </button>
        <div className="luxury-card rounded-3xl p-10 text-center text-sm text-slate-500">
          Loading item details...
        </div>
      </div>
    );
  }

  if (error || !detail || !item) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={secondaryButtonClassName}>
          <ArrowLeft className="w-4 h-4" />
          <span>Back to School Store</span>
        </button>
        <div className="luxury-card rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#BE123C]">
            {error || 'Store item not found.'}
          </p>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className={secondaryButtonClassName}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isLow = item.stockQty <= item.reorderLevel;
  const storeName = isCommon ? 'Main Store' : getBranchName(item.branchId);

  return (
    <div className="space-y-5">
      <div>
        <button type="button" onClick={onBack} className={secondaryButtonClassName}>
          <ArrowLeft className="w-4 h-4" />
          <span>Back to School Store</span>
        </button>
      </div>

      <PageHeader
        eyebrow={`School Store · ${storeName}`}
        title={item.itemName}
        subtitle={`${item.category} · ${
          item.unitPrice > 0 ? `${formatINR(item.unitPrice)} each` : 'Cost not set (hidden from parent checkout)'
        } · Low alert at ${item.reorderLevel}`}
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {onOpenEditPrice && isCommon && (
                <button
                  type="button"
                  onClick={() => onOpenEditPrice(item)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2 text-xs font-semibold text-[#92400E] hover:bg-[#FEF0C7] transition-colors"
                >
                  <IndianRupee className="w-4 h-4" />
                  <span>Edit Cost</span>
                </button>
              )}
              {isCommon && (
                <button
                  type="button"
                  onClick={() => onOpenAddStock(item)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl border border-[#86EFAC] bg-[#D1FAE5] px-4 py-2 text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Stock</span>
                </button>
              )}
              <button
                type="button"
                disabled={item.stockQty <= 0}
                onClick={() => onOpenTransfer(item)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Transfer</span>
              </button>
              <button
                type="button"
                disabled={item.stockQty <= 0}
                onClick={openIssueModal}
                className={`${primaryButtonClassName} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Provide to Student</span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.itemName}`}
                onClick={() => void onDeleteItem(item)}
                className="h-10 w-10 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <StatusLabel label={isCommon ? 'Main Store · View Only' : 'View Only'} tone="lavender" />
          )
        }
      />

      {/* Status Row + KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          tone={isLow ? 'rose' : 'emerald'}
          icon={Package}
          label="Current Stock"
          value={`${item.stockQty}`}
          subtitle={isLow ? `Low stock (alert at ${item.reorderLevel})` : 'In stock'}
        />
        <KpiCard
          tone="sky"
          icon={Plus}
          label="Total Received"
          value={`${detail.summary.totalAdded + detail.summary.totalTransferredIn}`}
          subtitle={`Added: ${detail.summary.totalAdded} · Transferred in: ${detail.summary.totalTransferredIn}`}
        />
        <KpiCard
          tone="peach"
          icon={ArrowRightLeft}
          label="Transferred Out"
          value={`${detail.summary.totalTransferredOut}`}
          subtitle="Moved to other stores"
        />
        <KpiCard
          tone="lavender"
          icon={GraduationCap}
          label="Provided to Students"
          value={`${detail.summary.totalIssuedToStudents}`}
          subtitle={`${detail.summary.uniqueStudentsCount} student${detail.summary.uniqueStudentsCount === 1 ? '' : 's'}`}
        />
      </div>

      {/* Size Group Breakdown (when Sizes Available = Yes) */}
      {item.hasSizes && item.sizes && item.sizes.length > 0 && (
        <div className="luxury-card rounded-3xl border border-[#DDD6FE] bg-white p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Available Sizes &amp; Stock Breakdown
              </h3>
              <p className="text-xs text-slate-500">
                {item.sizes.length} size{item.sizes.length === 1 ? '' : 's'} grouped under{' '}
                <strong>{item.itemName}</strong> · Combined total: <strong>{item.stockQty}</strong> pcs
              </p>
            </div>
            {canManage && isCommon && (
              <button
                type="button"
                onClick={() => onOpenAddStock(item)}
                className="min-h-[32px] px-3 py-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add / Restock Size</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {item.sizes.map((sz) => {
              const out = sz.stockQty === 0;
              const lowSz = sz.stockQty > 0 && sz.stockQty <= 3;
              return (
                <div
                  key={sz.id}
                  className={`rounded-2xl border px-3.5 py-2.5 text-center ${
                    out
                      ? 'border-[#FECDD6] bg-[#FFF1F3]'
                      : lowSz
                        ? 'border-[#FDE68A] bg-[#FFFBEB]'
                        : 'border-[#DDD6FE] bg-[#FAF8FF]'
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Size {sz.sizeLabel}
                  </p>
                  <p
                    className={`text-lg font-black tabular-nums mt-0.5 ${
                      out ? 'text-[#BE123C]' : lowSz ? 'text-[#B45309]' : 'text-[#5B21B6]'
                    }`}
                  >
                    {sz.stockQty}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {out ? 'Out of stock' : lowSz ? 'Running low' : 'pcs available'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabs: Stock History vs Students Provided */}
      <TabMenuBar
        className="mb-1"
        activeKey={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: 'history',
            label: 'Stock History',
            count: detail.movements.length,
            icon: History,
            activeTone: 'sky',
          },
          {
            key: 'students',
            label: 'Students Provided',
            count: detail.studentIssues.length,
            icon: GraduationCap,
            activeTone: 'lavender',
          },
        ]}
      />

      {/* TAB: STOCK HISTORY */}
      {activeTab === 'history' && (
        <div>
          {detail.movements.length === 0 ? (
            <EmptyState
              icon={History}
              title="No stock history yet"
              description="All additions, transfers, adjustments, and student issues for this item will appear here."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                        <th className="py-3.5 px-5">Date &amp; Time</th>
                        <th className="py-3.5 px-4">Type</th>
                        <th className="py-3.5 px-4 text-right">Change</th>
                        <th className="py-3.5 px-4 text-right">Stock After</th>
                        <th className="py-3.5 px-4">Details / Note</th>
                        <th className="py-3.5 px-5">Done By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {detail.movements.map((mov) => {
                        const meta = MOVEMENT_META[mov.movementType] ?? {
                          label: mov.movementType,
                          tone: 'slate' as const,
                        };
                        const {date, time} = formatDateTime(mov.createdAt);
                        const isPos = mov.quantityDelta > 0;
                        const isNeg = mov.quantityDelta < 0;
                        return (
                          <tr key={mov.id} className="hover:bg-[#FAF8FF]">
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <p className="text-xs font-semibold text-slate-900">{date}</p>
                              {time && <p className="text-[11px] text-slate-400">{time}</p>}
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusLabel label={meta.label} tone={meta.tone} />
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-bold tabular-nums ${
                                isPos
                                  ? 'text-[#047857]'
                                  : isNeg
                                    ? 'text-[#BE123C]'
                                    : 'text-slate-600'
                              }`}
                            >
                              {isPos ? `+${mov.quantityDelta}` : mov.quantityDelta}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-slate-900">
                              {mov.stockAfter}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 max-w-sm">
                              {renderMovementDetails(mov)}
                            </td>
                            <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                              {mov.performedBy}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {detail.movements.map((mov) => {
                  const meta = MOVEMENT_META[mov.movementType] ?? {
                    label: mov.movementType,
                    tone: 'slate' as const,
                  };
                  const {date, time} = formatDateTime(mov.createdAt);
                  const isPos = mov.quantityDelta > 0;
                  const isNeg = mov.quantityDelta < 0;
                  return (
                    <div key={mov.id} className="luxury-card rounded-3xl p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <StatusLabel label={meta.label} tone={meta.tone} />
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            isPos
                              ? 'text-[#047857]'
                              : isNeg
                                ? 'text-[#BE123C]'
                                : 'text-slate-600'
                          }`}
                        >
                          {isPos ? `+${mov.quantityDelta}` : mov.quantityDelta}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{renderMovementDetails(mov)}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#F4F0F9]">
                        <span>
                          {date}
                          {time ? ` · ${time}` : ''} · {mov.performedBy}
                        </span>
                        <span className="font-semibold text-slate-600 tabular-nums">
                          Bal: {mov.stockAfter}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: STUDENTS PROVIDED */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          <div className="luxury-card rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search student, admission no, class..."
                className={`${inputClassName} pl-9`}
              />
            </div>
            {canManage && (
              <button
                type="button"
                disabled={item.stockQty <= 0}
                onClick={openIssueModal}
                className={`${primaryButtonClassName} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Provide to Student</span>
              </button>
            )}
          </div>

          {filteredIssues.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title={
                detail.studentIssues.length === 0
                  ? 'Not provided to any student yet'
                  : 'No matching students found'
              }
              description={
                detail.studentIssues.length === 0
                  ? 'Click Provide to Student to record which student received this item.'
                  : 'Try clearing or changing your search query.'
              }
              action={
                detail.studentIssues.length === 0 && canManage && item.stockQty > 0 ? (
                  <button
                    type="button"
                    onClick={openIssueModal}
                    className={primaryButtonClassName}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Provide to Student</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                        <th className="py-3.5 px-5">Date</th>
                        <th className="py-3.5 px-4">Student</th>
                        <th className="py-3.5 px-4">Class &amp; Branch</th>
                        <th className="py-3.5 px-4 text-right">Qty Provided</th>
                        <th className="py-3.5 px-4">Note</th>
                        <th className="py-3.5 px-5">Provided By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {filteredIssues.map((iss) => (
                        <tr key={iss.id} className="hover:bg-[#FAF8FF]">
                          <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                            {formatShortDate(iss.issuedDate)}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{iss.studentName}</p>
                            {iss.studentAdmissionNo && (
                              <p className="text-xs text-[#6D28D9] font-semibold">
                                {iss.studentAdmissionNo}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            <p className="font-semibold text-slate-800">
                              {iss.className}
                              {iss.divisionName ? ` · Div ${iss.divisionName}` : ''}
                            </p>
                            <p className="text-slate-500">
                              {iss.studentBranchName || getBranchName(iss.studentBranchId)}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold tabular-nums text-slate-900">
                            <span>{iss.quantity}</span>
                            {iss.sizeLabel && (
                              <span className="block text-[10.5px] font-semibold text-[#5B21B6]">
                                Size {iss.sizeLabel}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                            {iss.couponCode && (
                              <div className="mb-1 flex flex-wrap items-center gap-1">
                                <StatusLabel label={iss.couponCode} tone="sky" />
                                {iss.receiptNo && (
                                  <span className="text-[10.5px] text-slate-400">
                                    Rcpt: {iss.receiptNo}
                                  </span>
                                )}
                              </div>
                            )}
                            <span>{iss.note || '—'}</span>
                          </td>
                          <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                            {iss.issuedBy}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {filteredIssues.map((iss) => (
                  <div key={iss.id} className="luxury-card rounded-3xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{iss.studentName}</p>
                        <p className="text-xs text-slate-500">
                          {iss.studentAdmissionNo ? `${iss.studentAdmissionNo} · ` : ''}
                          {iss.className}
                          {iss.divisionName ? ` (${iss.divisionName})` : ''}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <StatusLabel label={`${iss.quantity} pcs`} tone="lavender" />
                        {iss.sizeLabel && (
                          <span className="text-[10px] font-bold text-[#5B21B6] bg-[#F5F3FF] border border-[#DDD6FE] rounded-full px-2 py-0.5">
                            Size {iss.sizeLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    {iss.couponCode && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusLabel label={iss.couponCode} tone="sky" />
                        {iss.receiptNo && (
                          <span className="text-[10.5px] text-slate-500">
                            Rcpt: {iss.receiptNo}
                          </span>
                        )}
                      </div>
                    )}
                    {iss.note && <p className="text-xs text-slate-600">{iss.note}</p>}
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#F4F0F9]">
                      <span>{formatShortDate(iss.issuedDate)}</span>
                      <span>By {iss.issuedBy}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Provide to Student Modal */}
      <Modal
        open={issueOpen}
        onClose={() => {
          if (!issuing) {
            setIssueOpen(false);
            setIssueError(null);
          }
        }}
        title="Provide Item to Student"
        subtitle={`Deducts stock from ${storeName} and records it under this student`}
      >
        <form onSubmit={handleIssueSubmit} className="space-y-4">
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">{item.itemName}</p>
              <p className="text-xs text-slate-500">{storeName}</p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[11px] font-semibold text-[#6D28D9] block">
                {item.hasSizes ? 'Selected Size Stock' : 'Available'}
              </span>
              <span className="text-lg font-bold tabular-nums text-slate-900">
                {maxIssueStock}
              </span>
            </div>
          </div>

          {item.hasSizes && item.sizes && item.sizes.length > 0 && (
            <div>
              <FieldLabel label="Select Size" required />
              <PastelSelect
                ariaLabel="Select Size"
                value={issueSizeLabel}
                onChange={setIssueSizeLabel}
                options={item.sizes.map((sz) => ({
                  value: sz.sizeLabel,
                  label: `Size ${sz.sizeLabel} (${sz.stockQty} available)`,
                }))}
              />
            </div>
          )}

          <div>
            <FieldLabel label="Filter Student" />
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Type student name, admission no, or class..."
                className={`${inputClassName} pl-9`}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Select Student" required />
            <PastelSelect
              ariaLabel="Select Student"
              value={selectedStudentId}
              onChange={setSelectedStudentId}
              options={
                eligibleStudents.length > 0
                  ? eligibleStudents.slice(0, 100).map((s) => ({
                      value: s.id,
                      label: `${s.name} · ${s.admissionNo} (${s.className}${isCommon ? ` · ${getBranchName(s.branchId)}` : ''})`,
                    }))
                  : [{value: '', label: 'No matching active students'}]
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Quantity" required />
              <input
                type="number"
                min={1}
                max={Math.max(1, maxIssueStock)}
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Date Provided" required />
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Note (Optional)" />
            <input
              value={issueNote}
              onChange={(e) => setIssueNote(e.target.value)}
              maxLength={300}
              placeholder="e.g. Full summer uniform kit"
              className={inputClassName}
            />
          </div>

          {issueError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {issueError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={issuing}
              onClick={() => {
                setIssueOpen(false);
                setIssueError(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedStudentId || !isIssueQtyValid || issuing}
              className={primaryButtonClassName}
            >
              <UserPlus className="w-4 h-4" />
              <span>{issuing ? 'Saving...' : 'Confirm & Provide'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
