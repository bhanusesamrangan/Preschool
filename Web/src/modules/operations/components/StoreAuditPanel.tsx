import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileDown,
  FileText,
  Package,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {apiDownloadBlob, apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {InventoryItem, StoreAuditReport} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  formatTimestamp12,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

function isCommonItem(item: InventoryItem): boolean {
  return Boolean(item.isCommon || item.branchId === 'COMMON');
}

function formatSignedQty(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

function formatSignedINR(n: number): string {
  if (n > 0) return `+${formatINR(n)}`;
  if (n < 0) return `-${formatINR(Math.abs(n))}`;
  return formatINR(0);
}

function safeTodayIso(): string {
  if (typeof TODAY_ISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(TODAY_ISO)) {
    return TODAY_ISO;
  }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const StoreAuditPanel: React.FC<{
  effectiveBranch: string;
  onAuditsUpdated?: () => void;
}> = ({effectiveBranch, onAuditsUpdated}) => {
  const {role, branchHeadBranchId, branches, inventory, getBranchName} = useERP();
  const isOwner = role === 'owner';
  const isBranchHead = role === 'branch_head';
  const canSubmitAudit = !isOwner;

  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [editingAudit, setEditingAudit] = useState<StoreAuditReport | null>(null);
  const [audits, setAudits] = useState<StoreAuditReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Submitted' | 'Reviewed'>('ALL');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Selected report modal state
  const [selectedReport, setSelectedReport] = useState<StoreAuditReport | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Create audit form state
  const defaultScope = isBranchHead
    ? branchHeadBranchId
    : effectiveBranch !== 'ALL'
      ? effectiveBranch
      : 'COMMON';
  const [auditScope, setAuditScope] = useState<string>(defaultScope || 'COMMON');
  const [auditDate, setAuditDate] = useState<string>(safeTodayIso());
  const [summaryNote, setSummaryNote] = useState<string>('');
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, string>>({});
  const [remarksByItem, setRemarksByItem] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAudits = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const qs =
        !isBranchHead && effectiveBranch && effectiveBranch !== 'ALL'
          ? `?branchId=${encodeURIComponent(effectiveBranch)}`
          : '';
      const rows = await apiRequest<StoreAuditReport[]>(`/operations/store-audits${qs}`);
      setAudits(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load store audit reports.',
      );
    } finally {
      setLoading(false);
    }
  }, [effectiveBranch, isBranchHead]);

  useEffect(() => {
    void loadAudits();
  }, [loadAudits]);

  useEffect(() => {
    if (isBranchHead && branchHeadBranchId) {
      setAuditScope(branchHeadBranchId);
    } else if (effectiveBranch !== 'ALL') {
      setAuditScope(effectiveBranch);
    }
  }, [isBranchHead, branchHeadBranchId, effectiveBranch]);

  const scopeOptions = useMemo(() => {
    if (isBranchHead) {
      return [{value: branchHeadBranchId, label: getBranchName(branchHeadBranchId)}];
    }
    return [
      {value: 'COMMON', label: 'Main Store (Central Stock)'},
      ...branches.map((b) => ({value: b.id, label: b.name})),
    ];
  }, [isBranchHead, branchHeadBranchId, branches, getBranchName]);

  const formItems = useMemo(() => {
    if (editingAudit) {
      return (editingAudit.items || [])
        .map((it) => {
          const sizeLabel = it.sizeLabel || '';
          const rowKey = `${it.inventoryItemId}::${sizeLabel.toLowerCase()}`;
          return {
            rowKey,
            inventoryItemId: it.inventoryItemId,
            sizeLabel,
            itemName: it.itemName,
            category: it.category,
            unitPrice: it.unitPrice,
            stockQty: it.systemQty,
          };
        })
        .sort((a, b) =>
          a.itemName.localeCompare(b.itemName) || a.sizeLabel.localeCompare(b.sizeLabel),
        );
    }
    const rows: Array<{
      rowKey: string;
      inventoryItemId: string;
      sizeLabel: string;
      itemName: string;
      category: string;
      unitPrice: number;
      stockQty: number;
    }> = [];
    for (const item of inventory) {
      const match =
        auditScope === 'COMMON'
          ? isCommonItem(item)
          : !isCommonItem(item) && item.branchId === auditScope;
      if (!match) continue;
      if (item.hasSizes && item.sizes && item.sizes.length > 0) {
        for (const sz of item.sizes) {
          rows.push({
            rowKey: `${item.id}::${sz.sizeLabel.toLowerCase()}`,
            inventoryItemId: item.id,
            sizeLabel: sz.sizeLabel,
            itemName: item.itemName,
            category: item.category,
            unitPrice: item.unitPrice,
            stockQty: sz.stockQty,
          });
        }
      } else {
        rows.push({
          rowKey: `${item.id}::`,
          inventoryItemId: item.id,
          sizeLabel: '',
          itemName: item.itemName,
          category: item.category,
          unitPrice: item.unitPrice,
          stockQty: item.stockQty,
        });
      }
    }
    return rows.sort(
      (a, b) => a.itemName.localeCompare(b.itemName) || a.sizeLabel.localeCompare(b.sizeLabel),
    );
  }, [editingAudit, inventory, auditScope]);

  const startNewAudit = () => {
    const target = isBranchHead
      ? branchHeadBranchId
      : effectiveBranch !== 'ALL'
        ? effectiveBranch
        : 'COMMON';
    setEditingAudit(null);
    setAuditScope(target || 'COMMON');
    setAuditDate(safeTodayIso());
    setSummaryNote('');
    setPhysicalCounts({});
    setRemarksByItem({});
    setSubmitError(null);
    setMode('create');
  };

  const startEditAudit = (report: StoreAuditReport) => {
    setSelectedReport(null);
    setEditingAudit(report);
    setAuditScope(report.scopeType === 'COMMON' ? 'COMMON' : report.branchId);
    setAuditDate(report.auditDate);
    setSummaryNote(report.summaryNote || '');
    const counts: Record<string, string> = {};
    const remarks: Record<string, string> = {};
    for (const item of report.items || []) {
      const rowKey = `${item.inventoryItemId}::${(item.sizeLabel || '').toLowerCase()}`;
      counts[rowKey] = String(item.physicalQty);
      remarks[rowKey] = item.remark || '';
    }
    setPhysicalCounts(counts);
    setRemarksByItem(remarks);
    setSubmitError(null);
    setMode('create');
  };

  const handleScopeChange = (nextScope: string) => {
    if (editingAudit) return;
    setAuditScope(nextScope);
    setPhysicalCounts({});
    setRemarksByItem({});
    setSubmitError(null);
  };

  const fillUncountedWithSystem = () => {
    setPhysicalCounts((prev) => {
      const next = {...prev};
      for (const item of formItems) {
        if (next[item.rowKey] === undefined || next[item.rowKey].trim() === '') {
          next[item.rowKey] = String(item.stockQty);
        }
      }
      return next;
    });
  };

  const liveStats = useMemo(() => {
    let counted = 0;
    let matched = 0;
    let shortage = 0;
    let excess = 0;
    let totalSys = 0;
    let totalPhy = 0;
    let totalVarValue = 0;
    for (const item of formItems) {
      totalSys += item.stockQty;
      const raw = physicalCounts[item.rowKey];
      if (raw !== undefined && raw.trim() !== '') {
        const parsed = Number(raw);
        if (Number.isInteger(parsed) && parsed >= 0) {
          counted += 1;
          totalPhy += parsed;
          const diff = parsed - item.stockQty;
          totalVarValue += diff * item.unitPrice;
          if (diff === 0) matched += 1;
          else if (diff < 0) shortage += 1;
          else excess += 1;
        }
      }
    }
    return {
      totalItems: formItems.length,
      counted,
      matched,
      shortage,
      excess,
      totalSys,
      totalPhy,
      allCounted: formItems.length > 0 && counted === formItems.length,
      totalVarQty: totalPhy - totalSys,
      totalVarValue,
    };
  }, [formItems, physicalCounts]);

  const handleSubmitAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || formItems.length === 0) return;

    const payloadItems: Array<{
      inventoryItemId: string;
      sizeLabel: string;
      physicalQty: number;
      remark: string;
    }> = [];
    for (const item of formItems) {
      const raw = physicalCounts[item.rowKey];
      const displayName = item.sizeLabel
        ? `${item.itemName} (Size ${item.sizeLabel})`
        : item.itemName;
      if (raw === undefined || raw.trim() === '') {
        setSubmitError(`Enter physical count for "${displayName}" (or click "Fill Uncounted = System").`);
        return;
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        setSubmitError(`Physical count for "${displayName}" must be a whole number (0 or more).`);
        return;
      }
      payloadItems.push({
        inventoryItemId: item.inventoryItemId,
        sizeLabel: item.sizeLabel,
        physicalQty: parsed,
        remark: (remarksByItem[item.rowKey] || '').trim(),
      });
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = editingAudit
        ? await apiRequest<{audit: StoreAuditReport}>(
            `/operations/store-audits/${encodeURIComponent(editingAudit.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                auditDate,
                summaryNote: summaryNote.trim(),
                items: payloadItems,
              }),
            },
          )
        : await apiRequest<{audit: StoreAuditReport}>('/operations/store-audits', {
            method: 'POST',
            body: JSON.stringify({
              branchId: auditScope,
              auditDate,
              summaryNote: summaryNote.trim(),
              items: payloadItems,
            }),
          });
      await loadAudits();
      onAuditsUpdated?.();
      setEditingAudit(null);
      setMode('list');
      setSelectedReport(res.audit);
      setReviewNote('');
      setReviewError(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : editingAudit
            ? 'Unable to update stock audit report.'
            : 'Unable to submit stock audit report.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (report: StoreAuditReport) => {
    if (downloadingId) return;
    setDownloadingId(report.id);
    setDownloadError(null);
    try {
      const safeName = report.auditNo.replace(/[^a-zA-Z0-9_-]/g, '_');
      await apiDownloadBlob(
        `/operations/store-audits/${encodeURIComponent(report.id)}/pdf`,
        `Store_Audit_${safeName}.pdf`,
      );
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to download PDF report.',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOwnerReview = async () => {
    if (!selectedReport || reviewSaving) return;
    setReviewSaving(true);
    setReviewError(null);
    try {
      const res = await apiRequest<{audit: StoreAuditReport}>(
        `/operations/store-audits/${encodeURIComponent(selectedReport.id)}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({note: reviewNote.trim()}),
        },
      );
      setSelectedReport(res.audit);
      setAudits((prev) => prev.map((a) => (a.id === res.audit.id ? res.audit : a)));
      onAuditsUpdated?.();
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Unable to mark audit as reviewed.',
      );
    } finally {
      setReviewSaving(false);
    }
  };

  const filteredAudits = useMemo(
    () =>
      audits.filter((a) => (statusFilter === 'ALL' ? true : a.status === statusFilter)),
    [audits, statusFilter],
  );

  const summaryStats = useMemo(() => {
    const awaiting = audits.filter((a) => a.status === 'Submitted').length;
    const reviewed = audits.filter((a) => a.status === 'Reviewed').length;
    const shortageTotal = audits.reduce((s, a) => s + (a.shortageItems || 0), 0);
    return {total: audits.length, awaiting, reviewed, shortageTotal};
  }, [audits]);

  // =================== CREATE AUDIT VIEW ===================
  if (mode === 'create' && canSubmitAudit) {
    return (
      <form onSubmit={handleSubmitAudit} className="space-y-4">
        <div className="luxury-card rounded-3xl border border-[#FED7AA] bg-[#FFF8F1] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingAudit
                  ? `Edit Store Audit · ${editingAudit.auditNo}`
                  : 'New Store Stock Audit'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {editingAudit
                  ? 'Update physical counts, remarks, date, or summary note. Original system count snapshot is preserved and the PDF report updates automatically.'
                  : 'Compare system stock against physical shelf count and submit a PDF report for the Owner. Submitting records a snapshot and does not alter stock counts.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingAudit(null);
              setMode('list');
            }}
            className={secondaryButtonClassName}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Reports</span>
          </button>
        </div>

        {/* Location / Date / Note Controls */}
        <div className="luxury-card rounded-3xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4">
            <FieldLabel label={editingAudit ? 'Store Location (Locked)' : 'Store Location to Audit'} />
            {editingAudit || isBranchHead ? (
              <div className="mt-1 rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] px-3.5 py-2.5 text-sm font-semibold text-slate-800">
                {editingAudit ? editingAudit.branchName : getBranchName(branchHeadBranchId)}
              </div>
            ) : (
              <div className="mt-1">
                <PastelSelect
                  value={auditScope}
                  onChange={handleScopeChange}
                  options={scopeOptions}
                />
              </div>
            )}
          </div>
          <div className="md:col-span-3">
            <FieldLabel label="Audit Date" />
            <input
              type="date"
              required
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              className={`${inputClassName} mt-1`}
            />
          </div>
          <div className="md:col-span-5">
            <FieldLabel label="Summary Note (Optional)" />
            <input
              type="text"
              maxLength={600}
              value={summaryNote}
              onChange={(e) => setSummaryNote(e.target.value)}
              placeholder="e.g., Monthly December shelf verification"
              className={`${inputClassName} mt-1`}
            />
          </div>
        </div>

        {/* Live Progress Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#EAE6F0] bg-white px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Counted Progress</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
              {liveStats.counted} / {liveStats.totalItems}
            </p>
            <p className="text-[11px] text-slate-500">
              {liveStats.allCounted ? 'All items counted' : 'Enter physical count for all items'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3">
            <p className="text-[11px] font-semibold text-[#065F46]">Matched Items</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-[#047857]">
              {liveStats.matched}
            </p>
            <p className="text-[11px] text-[#065F46]/80">System = Physical</p>
          </div>
          <div
            className={`rounded-2xl border px-4 py-3 ${
              liveStats.shortage > 0
                ? 'border-[#FECDD6] bg-[#FFF1F3]'
                : 'border-[#EAE6F0] bg-white'
            }`}
          >
            <p
              className={`text-[11px] font-semibold ${
                liveStats.shortage > 0 ? 'text-[#BE123C]' : 'text-slate-500'
              }`}
            >
              Shortage / Excess
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
              <span className={liveStats.shortage > 0 ? 'text-[#BE123C]' : ''}>
                {liveStats.shortage} short
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className={liveStats.excess > 0 ? 'text-[#1D4ED8]' : ''}>
                {liveStats.excess} excess
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              Add remarks on mismatched rows
            </p>
          </div>
          <div
            className={`rounded-2xl border px-4 py-3 ${
              liveStats.totalVarValue < 0
                ? 'border-[#FECDD6] bg-[#FFF1F3]'
                : 'border-[#FED7AA] bg-[#FFF7ED]'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-600">Net Difference Value</p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                liveStats.totalVarValue < 0
                  ? 'text-[#BE123C]'
                  : liveStats.totalVarValue > 0
                    ? 'text-[#1D4ED8]'
                    : 'text-[#047857]'
              }`}
            >
              {liveStats.counted > 0 ? formatSignedINR(liveStats.totalVarValue) : '—'}
            </p>
            <p className="text-[11px] text-slate-500">Valued at item unit cost</p>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#C2410C]" />
              <h3 className="text-sm font-bold text-slate-900">
                System Count vs Physical Count (
                {editingAudit
                  ? editingAudit.branchName
                  : auditScope === 'COMMON'
                    ? 'Main Store'
                    : getBranchName(auditScope)}
                )
              </h3>
            </div>
            {formItems.length > 0 && (
              <button
                type="button"
                onClick={fillUncountedWithSystem}
                className="min-h-[32px] px-3 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] cursor-pointer"
              >
                Fill Uncounted = System
              </button>
            )}
          </div>

          {formItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Package}
                title="No store items in this location"
                description="Add items to the Main Store or transfer stock to this branch before running an audit."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3 px-5">Item &amp; Category</th>
                    <th className="py-3 px-3 text-right">Unit Cost</th>
                    <th className="py-3 px-3 text-right">System Count</th>
                    <th className="py-3 px-3 w-[130px]">Physical Count</th>
                    <th className="py-3 px-3 text-right">Difference</th>
                    <th className="py-3 px-3 text-right">Value Diff</th>
                    <th className="py-3 px-5 min-w-[180px]">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-xs">
                  {formItems.map((item) => {
                    const raw = physicalCounts[item.rowKey] ?? '';
                    const hasVal = raw.trim() !== '' && Number.isInteger(Number(raw)) && Number(raw) >= 0;
                    const phy = hasVal ? Number(raw) : null;
                    const diff = phy !== null ? phy - item.stockQty : null;
                    const valDiff = diff !== null ? diff * item.unitPrice : null;

                    return (
                      <tr
                        key={item.rowKey}
                        className={
                          diff !== null && diff < 0
                            ? 'bg-[#FFF5F6]'
                            : diff !== null && diff > 0
                              ? 'bg-[#F4F8FF]'
                              : 'hover:bg-[#FAF8FF]'
                        }
                      >
                        <td className="py-3 px-5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-900">{item.itemName}</p>
                            {item.sizeLabel && (
                              <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                                Size {item.sizeLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{item.category}</p>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                          {formatINR(item.unitPrice)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 text-sm">
                          {item.stockQty}
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            placeholder={String(item.stockQty)}
                            value={raw}
                            onChange={(e) =>
                              setPhysicalCounts((prev) => ({
                                ...prev,
                                [item.rowKey]: e.target.value,
                              }))
                            }
                            className="w-24 rounded-xl border border-[#DDD6FE] bg-white px-3 py-1.5 text-sm font-bold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#EA580C]/30 focus:border-[#EA580C]"
                          />
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          {diff === null ? (
                            <span className="text-slate-400">Enter count</span>
                          ) : diff === 0 ? (
                            <StatusLabel label="0 Matched" tone="emerald" />
                          ) : diff < 0 ? (
                            <StatusLabel label={`${diff} Short`} tone="rose" />
                          ) : (
                            <StatusLabel label={`+${diff} Excess`} tone="sky" />
                          )}
                        </td>
                        <td
                          className={`py-3 px-3 text-right tabular-nums font-semibold whitespace-nowrap ${
                            valDiff === null
                              ? 'text-slate-400'
                              : valDiff < 0
                                ? 'text-[#BE123C]'
                                : valDiff > 0
                                  ? 'text-[#1D4ED8]'
                                  : 'text-[#047857]'
                          }`}
                        >
                          {valDiff === null ? '—' : formatSignedINR(valDiff)}
                        </td>
                        <td className="py-3 px-5">
                          <input
                            type="text"
                            maxLength={240}
                            value={remarksByItem[item.rowKey] ?? ''}
                            onChange={(e) =>
                              setRemarksByItem((prev) => ({
                                ...prev,
                                [item.rowKey]: e.target.value,
                              }))
                            }
                            placeholder={
                              diff !== null && diff !== 0
                                ? 'Reason for difference...'
                                : 'Optional remark'
                            }
                            className="w-full rounded-xl border border-[#EAE6F0] bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#EA580C]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {submitError && (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500">
            After submitting, this report is saved permanently for the Owner and can be downloaded as a PDF.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setEditingAudit(null);
                setMode('list');
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || formItems.length === 0}
              className={`${primaryButtonClassName} disabled:opacity-60`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>
                {submitting
                  ? editingAudit
                    ? 'Saving Changes...'
                    : 'Submitting Report...'
                  : editingAudit
                    ? 'Save Audit Changes'
                    : 'Submit Audit Report'}
              </span>
            </button>
          </div>
        </div>
      </form>
    );
  }

  // =================== AUDIT HISTORY LIST VIEW ===================
  return (
    <div className="space-y-4">
      {/* Top 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] px-4 py-3.5">
          <p className="text-[11px] font-semibold text-[#9A3412]">Total Audit Reports</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#C2410C]">
            {summaryStats.total}
          </p>
          <p className="text-[11px] text-[#9A3412]/80 mt-0.5">
            Downloadable as PDF anytime
          </p>
        </div>
        <div
          className={`rounded-2xl border px-4 py-3.5 ${
            summaryStats.awaiting > 0
              ? 'border-[#F59E0B] bg-[#FFFBEB] ring-1 ring-[#FDE68A]'
              : 'border-[#E5E2EE] bg-white'
          }`}
        >
          <p
            className={`text-[11px] font-semibold ${
              summaryStats.awaiting > 0 ? 'text-[#92400E]' : 'text-slate-500'
            }`}
          >
            Waiting Owner Review
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              summaryStats.awaiting > 0 ? 'text-[#B45309]' : 'text-slate-900'
            }`}
          >
            {summaryStats.awaiting}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Submitted reports not yet reviewed
          </p>
        </div>
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3.5">
          <p className="text-[11px] font-semibold text-[#065F46]">Reviewed by Owner</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#047857]">
            {summaryStats.reviewed}
          </p>
          <p className="text-[11px] text-[#065F46]/80 mt-0.5">
            Acknowledged audit reports
          </p>
        </div>
        <div
          className={`rounded-2xl border px-4 py-3.5 ${
            summaryStats.shortageTotal > 0
              ? 'border-[#FECDD6] bg-[#FFF1F3]'
              : 'border-[#E5E2EE] bg-white'
          }`}
        >
          <p
            className={`text-[11px] font-semibold ${
              summaryStats.shortageTotal > 0 ? 'text-[#BE123C]' : 'text-slate-500'
            }`}
          >
            Shortage Items Found
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              summaryStats.shortageTotal > 0 ? 'text-[#BE123C]' : 'text-slate-900'
            }`}
          >
            {summaryStats.shortageTotal}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Across submitted audits
          </p>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'Submitted', 'Reviewed'] as const).map((key) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                    : 'bg-white border-[#EAE6F0] text-slate-600 hover:bg-[#FFF8F1]'
                }`}
              >
                {key === 'ALL' ? 'All Audits' : key}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAudits()}
            disabled={loading}
            className={secondaryButtonClassName}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {canSubmitAudit && (
            <button
              type="button"
              onClick={startNewAudit}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              <span>New Stock Audit</span>
            </button>
          )}
        </div>
      </div>

      {(loadError || downloadError) && (
        <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-semibold text-[#BE123C]">
          {downloadError || loadError}
        </div>
      )}

      {loading ? (
        <div className="luxury-card rounded-3xl p-10 text-center text-xs font-medium text-slate-500">
          Loading store audit reports...
        </div>
      ) : filteredAudits.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No store audit reports yet"
          description={
            isOwner
              ? 'Once store staff submit a system vs physical stock audit, the report and downloadable PDF will appear here.'
              : 'Click "New Stock Audit" to compare system count against physical count and generate a PDF report for the Owner.'
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-5">Audit No. / Date</th>
                    <th className="py-3.5 px-4">Store Location</th>
                    <th className="py-3.5 px-4">Items Summary</th>
                    <th className="py-3.5 px-4 text-right">System vs Physical</th>
                    <th className="py-3.5 px-4 text-right">Diff Value</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-xs">
                  {filteredAudits.map((rep) => (
                    <tr key={rep.id} className="hover:bg-[#FAF8FF]">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{rep.auditNo}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatShortDate(rep.auditDate)} · By {rep.submittedBy}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{rep.branchName}</p>
                        <p className="text-[11px] text-slate-500">
                          {rep.scopeType === 'COMMON' ? 'Main Store' : 'Branch Store'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800">
                          {rep.totalItems} item{rep.totalItems === 1 ? '' : 's'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <span className="text-[#047857] font-semibold">
                            {rep.matchedItems} ok
                          </span>
                          {' · '}
                          <span className={rep.shortageItems > 0 ? 'text-[#BE123C] font-semibold' : ''}>
                            {rep.shortageItems} short
                          </span>
                          {' · '}
                          <span className={rep.excessItems > 0 ? 'text-[#1D4ED8] font-semibold' : ''}>
                            {rep.excessItems} excess
                          </span>
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-slate-700">
                          {rep.totalSystemQty} / {rep.totalPhysicalQty} pcs
                        </span>
                        <p
                          className={`text-[11px] font-bold ${
                            rep.totalVarianceQty < 0
                              ? 'text-[#BE123C]'
                              : rep.totalVarianceQty > 0
                                ? 'text-[#1D4ED8]'
                                : 'text-[#047857]'
                          }`}
                        >
                          {formatSignedQty(rep.totalVarianceQty)} pcs
                        </p>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right tabular-nums font-bold whitespace-nowrap ${
                          rep.totalVarianceValue < 0
                            ? 'text-[#BE123C]'
                            : rep.totalVarianceValue > 0
                              ? 'text-[#1D4ED8]'
                              : 'text-[#047857]'
                        }`}
                      >
                        {formatSignedINR(rep.totalVarianceValue)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusLabel
                          label={rep.status}
                          tone={rep.status === 'Reviewed' ? 'emerald' : 'amber'}
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canSubmitAudit && rep.status === 'Submitted' && (
                            <button
                              type="button"
                              onClick={() => startEditAudit(rep)}
                              className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReport(rep);
                              setReviewNote(rep.reviewedByNote || '');
                              setReviewError(null);
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === rep.id}
                            onClick={() => void handleDownloadPdf(rep)}
                            className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] text-xs font-semibold text-[#C2410C] hover:bg-[#FFEDD5] inline-flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>{downloadingId === rep.id ? 'Generating...' : 'PDF'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredAudits.map((rep) => (
              <div key={rep.id} className="luxury-card rounded-3xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{rep.auditNo}</p>
                    <p className="text-xs text-slate-500">
                      {rep.branchName} · {formatShortDate(rep.auditDate)}
                    </p>
                  </div>
                  <StatusLabel
                    label={rep.status}
                    tone={rep.status === 'Reviewed' ? 'emerald' : 'amber'}
                  />
                </div>
                <p className="text-xs text-slate-700 tabular-nums">
                  {rep.totalSystemQty} system vs {rep.totalPhysicalQty} physical ·{' '}
                  <strong
                    className={
                      rep.totalVarianceQty < 0
                        ? 'text-[#BE123C]'
                        : rep.totalVarianceQty > 0
                          ? 'text-[#1D4ED8]'
                          : 'text-[#047857]'
                    }
                  >
                    {formatSignedQty(rep.totalVarianceQty)} pcs ({formatSignedINR(rep.totalVarianceValue)})
                  </strong>
                </p>
                <div className="pt-2 border-t border-[#F2EEF7] flex flex-wrap items-center gap-2">
                  {canSubmitAudit && rep.status === 'Submitted' && (
                    <button
                      type="button"
                      onClick={() => startEditAudit(rep)}
                      className="min-h-[36px] px-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] inline-flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReport(rep);
                      setReviewNote(rep.reviewedByNote || '');
                      setReviewError(null);
                    }}
                    className="flex-1 min-h-[36px] rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#5B21B6] inline-flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Report</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === rep.id}
                    onClick={() => void handleDownloadPdf(rep)}
                    className="flex-1 min-h-[36px] rounded-xl border border-[#FDBA74] bg-[#FFF7ED] text-xs font-semibold text-[#C2410C] inline-flex items-center justify-center gap-1 disabled:opacity-60"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{downloadingId === rep.id ? 'Generating...' : 'Download PDF'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Report Detail Modal */}
      <Modal
        open={!!selectedReport}
        onClose={() => !reviewSaving && setSelectedReport(null)}
        title={
          selectedReport
            ? `Store Audit Report · ${selectedReport.auditNo}`
            : 'Store Audit Report'
        }
        subtitle={
          selectedReport
            ? `${selectedReport.branchName} · ${formatShortDate(selectedReport.auditDate)} · Submitted by ${selectedReport.submittedBy}`
            : undefined
        }
        maxWidth="max-w-4xl"
      >
        {selectedReport && (
          <div className="space-y-4">
            {/* Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FED7AA] bg-[#FFF8F1] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusLabel
                  label={selectedReport.status}
                  tone={selectedReport.status === 'Reviewed' ? 'emerald' : 'amber'}
                />
                <span className="text-slate-600">
                  Academic Year <strong>{selectedReport.academicYear}</strong>
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600">
                  Submitted {formatTimestamp12(selectedReport.submittedAt)}
                </span>
                {selectedReport.updatedBy && selectedReport.updatedAt && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="text-[#1D4ED8] font-medium">
                      Edited by {selectedReport.updatedBy} ({formatTimestamp12(selectedReport.updatedAt)})
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canSubmitAudit && selectedReport.status === 'Submitted' && (
                  <button
                    type="button"
                    onClick={() => startEditAudit(selectedReport)}
                    className={secondaryButtonClassName}
                  >
                    <Pencil className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Edit Report</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={downloadingId === selectedReport.id}
                  onClick={() => void handleDownloadPdf(selectedReport)}
                  className={`${primaryButtonClassName} disabled:opacity-60`}
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingId === selectedReport.id
                      ? 'Generating PDF...'
                      : 'Download PDF Report'}
                  </span>
                </button>
              </div>
            </div>

            {selectedReport.summaryNote && (
              <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] px-4 py-2.5 text-xs text-slate-700">
                <strong className="text-slate-900">Summary Note:</strong>{' '}
                {selectedReport.summaryNote}
              </div>
            )}

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-2xl border border-[#EAE6F0] bg-white p-3">
                <span className="text-[10.5px] font-semibold text-slate-500 block">
                  Items Audited
                </span>
                <strong className="text-base font-bold tabular-nums text-slate-900">
                  {selectedReport.totalItems}
                </strong>
                <span className="text-[10.5px] text-slate-500 block">
                  {selectedReport.matchedItems} matched · {selectedReport.shortageItems} short ·{' '}
                  {selectedReport.excessItems} excess
                </span>
              </div>
              <div className="rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] p-3">
                <span className="text-[10.5px] font-semibold text-[#9A3412] block">
                  System vs Physical
                </span>
                <strong className="text-base font-bold tabular-nums text-[#C2410C]">
                  {selectedReport.totalSystemQty} / {selectedReport.totalPhysicalQty}
                </strong>
                <span className="text-[10.5px] text-[#9A3412]/80 block">Total units</span>
              </div>
              <div className="rounded-2xl border border-[#EAE6F0] bg-white p-3">
                <span className="text-[10.5px] font-semibold text-slate-500 block">
                  Net Qty Difference
                </span>
                <strong
                  className={`text-base font-bold tabular-nums ${
                    selectedReport.totalVarianceQty < 0
                      ? 'text-[#BE123C]'
                      : selectedReport.totalVarianceQty > 0
                        ? 'text-[#1D4ED8]'
                        : 'text-[#047857]'
                  }`}
                >
                  {formatSignedQty(selectedReport.totalVarianceQty)} pcs
                </strong>
              </div>
              <div className="rounded-2xl border border-[#EAE6F0] bg-white p-3">
                <span className="text-[10.5px] font-semibold text-slate-500 block">
                  Difference Value
                </span>
                <strong
                  className={`text-base font-bold tabular-nums ${
                    selectedReport.totalVarianceValue < 0
                      ? 'text-[#BE123C]'
                      : selectedReport.totalVarianceValue > 0
                        ? 'text-[#1D4ED8]'
                        : 'text-[#047857]'
                  }`}
                >
                  {formatSignedINR(selectedReport.totalVarianceValue)}
                </strong>
              </div>
            </div>

            {/* Line Items */}
            <div className="rounded-2xl border border-[#EAE6F0] overflow-hidden max-h-[320px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#FAF9FC] z-10 border-b border-[#EFEBF5] text-slate-600 font-bold">
                  <tr>
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-3 text-right">System</th>
                    <th className="py-2.5 px-3 text-right">Physical</th>
                    <th className="py-2.5 px-3 text-right">Diff</th>
                    <th className="py-2.5 px-3 text-right">Unit Cost</th>
                    <th className="py-2.5 px-3 text-right">Diff Value</th>
                    <th className="py-2.5 px-4">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7]">
                  {(selectedReport.items || []).map((item) => (
                    <tr
                      key={item.id}
                      className={
                        item.varianceQty < 0
                          ? 'bg-[#FFF5F6]'
                          : item.varianceQty > 0
                            ? 'bg-[#F4F8FF]'
                            : 'bg-white'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-slate-900">{item.itemName}</p>
                          {item.sizeLabel && (
                            <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                              Size {item.sizeLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500">{item.category}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {item.systemQty}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                        {item.physicalQty}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right tabular-nums font-bold ${
                          item.varianceQty < 0
                            ? 'text-[#BE123C]'
                            : item.varianceQty > 0
                              ? 'text-[#1D4ED8]'
                              : 'text-[#047857]'
                        }`}
                      >
                        {formatSignedQty(item.varianceQty)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                        {formatINR(item.unitPrice)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                          item.varianceValue < 0
                            ? 'text-[#BE123C]'
                            : item.varianceValue > 0
                              ? 'text-[#1D4ED8]'
                              : 'text-[#047857]'
                        }`}
                      >
                        {formatSignedINR(item.varianceValue)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{item.remark || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Owner Review Section */}
            {selectedReport.status === 'Reviewed' ? (
              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    Reviewed by {selectedReport.reviewedBy || 'Owner'} on{' '}
                    {formatTimestamp12(selectedReport.reviewedAt)}
                  </p>
                  {selectedReport.reviewedByNote && (
                    <p className="mt-0.5 text-[#065F46]/90">
                      {selectedReport.reviewedByNote}
                    </p>
                  )}
                </div>
              </div>
            ) : isOwner ? (
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#92400E]">
                  Owner Review Acknowledgment
                </p>
                <input
                  type="text"
                  maxLength={400}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional review note (e.g., Noted shortage, please recount next week)"
                  className={inputClassName}
                />
                {reviewError && (
                  <p className="text-xs font-semibold text-[#BE123C]">{reviewError}</p>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={reviewSaving}
                    onClick={() => void handleOwnerReview()}
                    className={`${primaryButtonClassName} disabled:opacity-60`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{reviewSaving ? 'Saving Review...' : 'Mark as Reviewed'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] px-4 py-2.5 text-xs text-slate-600">
                Awaiting review from School Owner. Download the PDF anytime from this panel.
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className={secondaryButtonClassName}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
