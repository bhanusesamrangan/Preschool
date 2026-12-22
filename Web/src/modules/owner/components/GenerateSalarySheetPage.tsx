import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Download,
  Landmark,
  Lock,
  Printer,
  RefreshCw,
  Save,
  Search,
  Wallet,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  Expense,
  SalaryAttendancePreviewResponse,
  SalaryReportResponse,
  SalarySheetDetail,
  SalarySheetItem,
  StaffType,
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
} from '../../../shared/components/SharedUI';
import {PrintableSalaryBankReport} from '../../operations/components/PrintableSalaryBankReport';
import {
  formatIsoDate,
  getLastMonthRange,
  getMonthStartIso,
} from './OwnerStaffDetailView';

function buildDefaultTitle(fromDate: string, toDate: string): string {
  const mFrom = /^(\d{4})-(\d{2})-01$/.exec(fromDate);
  const dtTo = new Date(`${toDate}T00:00:00`);
  if (mFrom && !Number.isNaN(dtTo.getTime())) {
    const label = dtTo.toLocaleDateString('en-IN', {month: 'long', year: 'numeric'});
    return `${label} Salary`;
  }
  return `Salary Sheet (${formatShortDate(fromDate)} – ${formatShortDate(toDate)})`;
}

function getHalfMonthRange(half: 'first' | 'second'): {from: string; to: string} {
  const dt = new Date(`${TODAY_ISO}T00:00:00`);
  const y = dt.getFullYear();
  const m = dt.getMonth();
  if (half === 'first') {
    return {
      from: formatIsoDate(new Date(y, m, 1)),
      to: formatIsoDate(new Date(y, m, 15)),
    };
  }
  return {
    from: formatIsoDate(new Date(y, m, 16)),
    to: formatIsoDate(new Date(y, m + 1, 0)),
  };
}

export const GenerateSalarySheetPage: React.FC<{
  sheetId: string | null; // null = new generate mode
  onBack: () => void;
  onSavedSheet: (savedId: string) => void;
  onSavedTemplateRedirect: () => void;
  onNavigateExpenses: () => void;
}> = ({sheetId, onBack, onSavedSheet, onSavedTemplateRedirect, onNavigateExpenses}) => {
  const {branches, refreshData, showToast} = useERP();

  const isNewMode = !sheetId;
  const [currentSheetId, setCurrentSheetId] = useState<string | null>(sheetId);
  const [status, setStatus] = useState<'Draft' | 'Done'>('Draft');
  const [finalizedAt, setFinalizedAt] = useState<string | null>(null);
  const [finalizedBy, setFinalizedBy] = useState<string>('');
  const [expenseId, setExpenseId] = useState<string | null>(null);

  const [title, setTitle] = useState<string>(buildDefaultTitle(getMonthStartIso(), TODAY_ISO));
  const [fromDate, setFromDate] = useState<string>(getMonthStartIso());
  const [toDate, setToDate] = useState<string>(TODAY_ISO);
  const [notes, setNotes] = useState<string>('');

  const [totalCalendarDays, setTotalCalendarDays] = useState<number>(0);
  const [totalWeekendDays, setTotalWeekendDays] = useState<number>(0);
  const [items, setItems] = useState<SalarySheetItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [markingDone, setMarkingDone] = useState(false);
  const [confirmDoneOpen, setConfirmDoneOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StaffType>('ALL');
  const [search, setSearch] = useState('');

  const isLocked = status === 'Done';
  const titleTouchedRef = useRef<boolean>(!isNewMode);

  const loadAttendancePreview = useCallback(
    async (f: string, t: string, preserveAmounts = true) => {
      if (!f || !t || f > t) {
        setError('From date must be on or before To date.');
        return;
      }
      setPreviewing(true);
      setError(null);
      try {
        const res = await apiRequest<SalaryAttendancePreviewResponse>(
          `/operations/salary-sheets/preview-attendance?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`,
        );
        setTotalCalendarDays(res.totalCalendarDays);
        setTotalWeekendDays(res.totalWeekendDays);
        setItems((prev) => {
          const prevMap = new Map(prev.map((p) => [p.staffId, p]));
          return res.rows.map((row) => {
            const existing = preserveAmounts ? prevMap.get(row.staffId) : undefined;
            return {
              staffId: row.staffId,
              employeeCode: row.employeeCode,
              staffName: row.staffName,
              designation: row.designation,
              staffType: row.staffType,
              branchId: row.branchId,
              branchName: row.branchName,
              totalRangeDays: res.totalCalendarDays,
              presentDays: row.presentDays,
              weekendDays: row.weekendDays,
              attendanceDays: row.attendanceDays,
              baseMonthlySalary: row.baseMonthlySalary,
              salaryAmount: existing ? existing.salaryAmount : row.baseMonthlySalary,
              bankDetails: row.bankDetails,
              hasCompleteBankDetails: row.hasCompleteBankDetails,
              remarks: existing ? existing.remarks || '' : '',
            };
          });
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch staff attendance.');
      } finally {
        setPreviewing(false);
      }
    },
    [],
  );

  // Initial load: either existing DB sheet or fresh preview
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setError(null);
      if (sheetId) {
        try {
          const sheet = await apiRequest<SalarySheetDetail>(
            `/operations/salary-sheets/${encodeURIComponent(sheetId)}`,
          );
          if (!active) return;
          setCurrentSheetId(sheet.id);
          setStatus(sheet.status);
          setFinalizedAt(sheet.finalizedAt || null);
          setFinalizedBy(sheet.finalizedBy || '');
          setExpenseId(sheet.expenseId || null);
          setTitle(sheet.title);
          setFromDate(sheet.fromDate);
          setToDate(sheet.toDate);
          setNotes(sheet.notes || '');
          setTotalCalendarDays(sheet.totalCalendarDays);
          const inferredWeekends = sheet.items[0]?.weekendDays ?? 0;
          setTotalWeekendDays(inferredWeekends);
          setItems(sheet.items);
          titleTouchedRef.current = true;
        } catch (err) {
          if (active) {
            setError(err instanceof Error ? err.message : 'Unable to load salary sheet.');
          }
        } finally {
          if (active) setLoading(false);
        }
      } else {
        setCurrentSheetId(null);
        setStatus('Draft');
        setFinalizedAt(null);
        setFinalizedBy('');
        setExpenseId(null);
        titleTouchedRef.current = false;
        const f = getMonthStartIso();
        const t = TODAY_ISO;
        setFromDate(f);
        setToDate(t);
        setTitle(buildDefaultTitle(f, t));
        setNotes('');
        await loadAttendancePreview(f, t, false);
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [sheetId, loadAttendancePreview]);

  const handleDateRangeChange = (nextFrom: string, nextTo: string) => {
    if (isLocked) return;
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (!titleTouchedRef.current && nextFrom && nextTo && nextFrom <= nextTo) {
      setTitle(buildDefaultTitle(nextFrom, nextTo));
    }
    if (nextFrom && nextTo && nextFrom <= nextTo) {
      void loadAttendancePreview(nextFrom, nextTo, true);
    }
  };

  const updateItemField = (
    staffId: string,
    patch: Partial<Pick<SalarySheetItem, 'attendanceDays' | 'salaryAmount' | 'remarks'>>,
  ) => {
    if (isLocked) return;
    setItems((prev) =>
      prev.map((item) => (item.staffId === staffId ? {...item, ...patch} : item)),
    );
  };

  const handleAutoProrate = () => {
    if (isLocked || totalCalendarDays <= 0) return;
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        salaryAmount: Math.round(
          ((item.baseMonthlySalary || 0) * (item.attendanceDays || 0)) / totalCalendarDays,
        ),
      })),
    );
    showToast('Calculated salaries proportionally from attendance days (incl. Sat & Sun)');
  };

  const handleFillBase = () => {
    if (isLocked) return;
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        salaryAmount: item.baseMonthlySalary || 0,
      })),
    );
    showToast('Filled saved base monthly salaries');
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (branchFilter !== 'ALL' && item.branchId !== branchFilter) return false;
      if (typeFilter !== 'ALL' && item.staffType !== typeFilter) return false;
      if (!q) return true;
      return (
        item.staffName.toLowerCase().includes(q) ||
        item.employeeCode.toLowerCase().includes(q) ||
        item.designation.toLowerCase().includes(q) ||
        item.branchName.toLowerCase().includes(q)
      );
    });
  }, [items, branchFilter, typeFilter, search]);

  const totalAmount = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(0, Math.round(i.salaryAmount || 0)), 0),
    [items],
  );
  const paidStaffCount = useMemo(
    () => items.filter((i) => (i.salaryAmount || 0) > 0).length,
    [items],
  );
  const missingBankCount = useMemo(
    () => items.filter((i) => (i.salaryAmount || 0) > 0 && !i.hasCompleteBankDetails).length,
    [items],
  );

  const persistSheet = async (navigateToSheet = true): Promise<SalarySheetDetail | null> => {
    if (!title.trim()) {
      setError('Enter a title for this salary sheet.');
      return null;
    }
    if (!fromDate || !toDate || fromDate > toDate) {
      setError('Please select a valid date range.');
      return null;
    }
    if (items.length === 0) {
      setError('No staff rows to save.');
      return null;
    }

    const payload = {
      title: title.trim(),
      fromDate,
      toDate,
      notes: notes.trim(),
      items: items.map((i) => ({
        staffId: i.staffId,
        employeeCode: i.employeeCode,
        staffName: i.staffName,
        designation: i.designation,
        staffType: i.staffType,
        branchId: i.branchId,
        branchName: i.branchName,
        totalRangeDays: totalCalendarDays || i.totalRangeDays,
        presentDays: i.presentDays,
        weekendDays: i.weekendDays,
        attendanceDays: Number(i.attendanceDays || 0),
        baseMonthlySalary: Math.round(i.baseMonthlySalary || 0),
        salaryAmount: Math.max(0, Math.round(i.salaryAmount || 0)),
        bankDetails: i.bankDetails,
        remarks: i.remarks || '',
      })),
    };

    if (currentSheetId) {
      const res = await apiRequest<{sheet: SalarySheetDetail; auditLog?: AuditLog}>(
        `/operations/salary-sheets/${encodeURIComponent(currentSheetId)}`,
        {method: 'PATCH', body: JSON.stringify(payload)},
      );
      setItems(res.sheet.items);
      return res.sheet;
    }
    const res = await apiRequest<{sheet: SalarySheetDetail; auditLog?: AuditLog}>(
      '/operations/salary-sheets',
      {method: 'POST', body: JSON.stringify(payload)},
    );
    setCurrentSheetId(res.sheet.id);
    setItems(res.sheet.items);
    if (navigateToSheet) {
      onSavedSheet(res.sheet.id);
    }
    return res.sheet;
  };

  const handleSaveTemplate = async () => {
    if (saving || isLocked) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await persistSheet(false);
      if (saved) {
        showToast(`Saved "${saved.title}" as template`);
        onSavedTemplateRedirect();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save salary template.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmMarkDone = async () => {
    if (markingDone || isLocked) return;
    setMarkingDone(true);
    setError(null);
    try {
      const saved = await persistSheet();
      if (!saved) {
        setConfirmDoneOpen(false);
        return;
      }
      const res = await apiRequest<{
        sheet: SalarySheetDetail;
        expense: Expense;
        auditLog?: AuditLog;
      }>(`/operations/salary-sheets/${encodeURIComponent(saved.id)}/mark-done`, {
        method: 'POST',
      });
      setStatus('Done');
      setFinalizedAt(res.sheet.finalizedAt || new Date().toISOString());
      setFinalizedBy(res.sheet.finalizedBy || '');
      setExpenseId(res.sheet.expenseId || res.expense.id);
      setItems(res.sheet.items);
      setConfirmDoneOpen(false);
      await refreshData();
      showToast(
        `Salary marked Done! ₹${res.expense.amount.toLocaleString('en-IN')} added to Expenses.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark salary report as Done.');
      setConfirmDoneOpen(false);
    } finally {
      setMarkingDone(false);
    }
  };

  const pdfReport: SalaryReportResponse = useMemo(() => {
    const monthKey = toDate.slice(0, 7);
    const rows = items.map((i) => ({
      id: i.staffId,
      employeeCode: i.employeeCode,
      name: i.staffName,
      designation: `${i.designation} (${i.attendanceDays}/${totalCalendarDays || i.totalRangeDays}d)`,
      staffType: i.staffType,
      hasAppAccess: true,
      branchId: i.branchId,
      branchName: i.branchName,
      phone: '',
      bankDetails: i.bankDetails,
      hasCompleteBankDetails: Boolean(i.hasCompleteBankDetails),
      monthlySalary: Math.round(i.salaryAmount || 0),
    }));
    return {
      month: monthKey,
      generatedAt: finalizedAt || new Date().toISOString(),
      totalStaff: rows.length,
      totalAmount,
      readyCount: rows.filter((r) => r.monthlySalary > 0 && r.hasCompleteBankDetails).length,
      missingBankCount: rows.filter((r) => r.monthlySalary > 0 && !r.hasCompleteBankDetails).length,
      rows,
    };
  }, [items, toDate, totalCalendarDays, finalizedAt, totalAmount]);

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    document.title = `Sanskar_Salary_Sheet_${fromDate}_to_${toDate}`;
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = prevTitle;
      }, 600);
    }, 100);
  };

  if (loading) {
    return (
      <div className="luxury-card rounded-3xl p-10 text-center text-xs text-slate-500">
        Loading salary sheet...
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24">
      <PageHeader
        eyebrow={isLocked ? 'Finalized Salary Report' : currentSheetId ? 'Edit Saved Template' : 'Generate Salary'}
        title={isLocked ? title : currentSheetId ? `Edit: ${title}` : 'Generate Salary Sheet'}
        subtitle="Select a date range to auto-calculate attendance days (including Sat & Sun), enter salaries, save as template, and mark Done to post to Expenses."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onBack} className={secondaryButtonClassName}>
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Salary</span>
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                className={secondaryButtonClassName}
              >
                <Download className="w-4 h-4 text-[#6D28D9]" />
                <span>Bank PDF</span>
              </button>
            )}
          </div>
        }
      />

      {isLocked && (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#065F46]">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              <strong>Marked Done &amp; Added to Expenses</strong>
              {finalizedAt ? ` on ${formatShortDate(finalizedAt.slice(0, 10))}` : ''}
              {finalizedBy ? ` by ${finalizedBy}` : ''}. Total posted:{' '}
              <strong>{formatINR(totalAmount)}</strong> (Common Expense · Salary).
              {expenseId ? ` Ref: ${expenseId}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateExpenses}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#6EE7B7] font-semibold text-[#047857] hover:bg-[#D1FAE5]"
          >
            View in Expenses
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-medium text-[#BE123C]">
          {error}
        </div>
      )}

      {/* Sheet Settings & Date Range */}
      <div className="luxury-card rounded-3xl p-5 space-y-4 border-t-[3px] border-t-[#DDD6FE]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <FieldLabel label="Salary Sheet Title" required />
            <input
              value={title}
              disabled={isLocked}
              onChange={(e) => {
                titleTouchedRef.current = true;
                setTitle(e.target.value);
              }}
              placeholder="e.g. December 2026 Salary"
              className={inputClassName}
            />
          </div>
          <div className="lg:col-span-3">
            <FieldLabel label="From Date" required />
            <input
              type="date"
              disabled={isLocked}
              value={fromDate}
              max={toDate}
              onChange={(e) => handleDateRangeChange(e.target.value, toDate)}
              className={inputClassName}
            />
          </div>
          <div className="lg:col-span-3">
            <FieldLabel label="To Date" required />
            <input
              type="date"
              disabled={isLocked}
              value={toDate}
              min={fromDate}
              onChange={(e) => handleDateRangeChange(fromDate, e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="lg:col-span-1 flex items-end">
            {!isLocked && (
              <button
                type="button"
                disabled={previewing}
                onClick={() => void loadAttendancePreview(fromDate, toDate, true)}
                title="Refresh attendance counts"
                className={`${secondaryButtonClassName} w-full h-[42px] px-0`}
              >
                <RefreshCw className={`w-4 h-4 ${previewing ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {label: 'This Month', from: getMonthStartIso(), to: TODAY_ISO},
                {label: 'Last Month', ...getLastMonthRange()},
                {label: '1st – 15th', ...getHalfMonthRange('first')},
                {label: '16th – End', ...getHalfMonthRange('second')},
              ].map((preset) => {
                const active = fromDate === preset.from && toDate === preset.to;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleDateRangeChange(preset.from, preset.to)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6]'
                        : 'bg-white border-[#E5E0EE] text-slate-600 hover:bg-[#FAF8FF]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-600">
              Period: <strong>{formatShortDate(fromDate)}</strong> to{' '}
              <strong>{formatShortDate(toDate)}</strong>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-semibold">
              <CalendarDays className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
              Total Days: {totalCalendarDays}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#FEF9E7] border border-[#FDE68A] text-[#92400E] font-semibold">
              Sat &amp; Sun Included: {totalWeekendDays}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-[#F2EEF7]">
          <div className="lg:col-span-6">
            <input
              value={notes}
              disabled={isLocked}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note (e.g. Paid via HDFC bulk upload / festival bonus included)"
              className={inputClassName}
            />
          </div>
          {!isLocked && (
            <div className="lg:col-span-6 flex flex-wrap lg:justify-end items-center gap-2">
              <button
                type="button"
                onClick={handleAutoProrate}
                className={secondaryButtonClassName}
              >
                <Calculator className="w-4 h-4 text-[#6D28D9]" />
                <span>Auto-Calculate by Days</span>
              </button>
              <button
                type="button"
                onClick={handleFillBase}
                className={secondaryButtonClassName}
              >
                <Wallet className="w-4 h-4 text-[#047857]" />
                <span>Fill Base Salaries</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          tone="lavender"
          icon={Wallet}
          label="Total Sheet Payout"
          value={formatINR(totalAmount)}
          subtitle={`${paidStaffCount} of ${items.length} staff entered`}
          compact
        />
        <KpiCard
          tone="sky"
          icon={CalendarDays}
          label="Date Range Days"
          value={totalCalendarDays}
          subtitle={`Includes ${totalWeekendDays} Sat/Sun`}
          compact
        />
        <KpiCard
          tone="emerald"
          icon={CheckCircle2}
          label="Status"
          value={status}
          subtitle={currentSheetId ? 'Saved in database' : 'Unsaved draft'}
          compact
        />
        <KpiCard
          tone={missingBankCount > 0 ? 'rose' : 'emerald'}
          icon={Landmark}
          label="Missing Bank Info"
          value={missingBankCount}
          subtitle="Among staff with salary > ₹0"
          compact
        />
      </div>

      {/* Filters */}
      <div className="luxury-card rounded-3xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter staff by name, employee code, or branch..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 shrink-0">
          <PastelSelect
            ariaLabel="Filter by branch"
            value={branchFilter}
            onChange={setBranchFilter}
            size="sm"
            tone="lavender"
            options={[
              {value: 'ALL', label: 'All Branches'},
              ...branches.map((b) => ({value: b.id, label: b.name})),
            ]}
          />
          <PastelSelect
            ariaLabel="Filter by type"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as 'ALL' | StaffType)}
            size="sm"
            tone="sky"
            options={[
              {value: 'ALL', label: 'All Staff'},
              {value: 'teaching', label: 'Teaching'},
              {value: 'non_teaching', label: 'Non-Teaching'},
            ]}
          />
        </div>
      </div>

      {/* Staff Attendance & Salary Entry Table */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No staff rows found"
          description="Try clearing your search or branch filter."
        />
      ) : (
        <>
          <div className="hidden lg:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-4">Staff Member</th>
                    <th className="py-3.5 px-3">Type / Branch</th>
                    <th className="py-3.5 px-3">
                      Attendance Days
                      <span className="block text-[10px] font-normal text-slate-500">
                        Present (QR) + Sat/Sun
                      </span>
                    </th>
                    <th className="py-3.5 px-3 text-right">Base Salary</th>
                    <th className="py-3.5 px-3 w-40">Salary Amount (₹)</th>
                    <th className="py-3.5 px-4 w-48">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {filteredItems.map((item) => (
                    <tr key={item.staffId} className="hover:bg-[#FAF8FF]/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{item.staffName}</p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-[11px] text-slate-500">
                            {item.employeeCode} · {item.designation}
                          </span>
                          <StatusLabel
                            label={item.hasCompleteBankDetails ? 'Bank OK' : 'No Bank'}
                            tone={item.hasCompleteBankDetails ? 'emerald' : 'rose'}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <StatusLabel
                          label={item.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                          tone={item.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                        />
                        <p className="text-slate-500 mt-1">{item.branchName}</p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[#EAE6F0] bg-[#FAF9FC] px-3 py-1.5">
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            {item.attendanceDays}
                          </span>
                          <div className="text-[11px] leading-tight text-slate-500 tabular-nums">
                            <span className="font-semibold text-slate-700 block">
                              / {totalCalendarDays || item.totalRangeDays} days
                            </span>
                            <span>
                              {item.presentDays}P + {item.weekendDays} Sat/Sun
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-medium text-slate-600 tabular-nums">
                        {formatINR(item.baseMonthlySalary)}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          disabled={isLocked}
                          placeholder="0"
                          aria-label={`Salary amount for ${item.staffName}`}
                          value={item.salaryAmount || ''}
                          onChange={(e) =>
                            updateItemField(item.staffId, {
                              salaryAmount: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={`${inputClassName} py-1.5 text-right font-bold tabular-nums`}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={item.remarks || ''}
                          onChange={(e) =>
                            updateItemField(item.staffId, {remarks: e.target.value})
                          }
                          placeholder="Optional note..."
                          className={`${inputClassName} py-1.5 text-xs`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:hidden space-y-3">
            {filteredItems.map((item) => (
              <div
                key={item.staffId}
                className="luxury-card rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#DDD6FE]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{item.staffName}</p>
                    <p className="text-xs text-slate-500">
                      {item.employeeCode} · {item.branchName} ·{' '}
                      {item.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                    </p>
                  </div>
                  <StatusLabel
                    label={item.hasCompleteBankDetails ? 'Bank OK' : 'No Bank'}
                    tone={item.hasCompleteBankDetails ? 'emerald' : 'rose'}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <FieldLabel label="Attendance Days (View-Only)" />
                    <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] px-3 py-2 tabular-nums">
                      <span className="font-bold text-slate-900">
                        {item.attendanceDays} / {totalCalendarDays || item.totalRangeDays} days
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        {item.presentDays}P + {item.weekendDays} Sat/Sun
                      </span>
                    </div>
                  </div>
                  <div>
                    <FieldLabel label={`Salary ₹ (Base ${formatINR(item.baseMonthlySalary)})`} />
                    <input
                      type="number"
                      min={0}
                      step={1}
                      disabled={isLocked}
                      placeholder="0"
                      value={item.salaryAmount || ''}
                      onChange={(e) =>
                        updateItemField(item.staffId, {
                          salaryAmount: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`${inputClassName} py-1.5 font-bold tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Sticky Bottom Action Bar */}
      {!isLocked && (
        <div className="fixed bottom-16 lg:bottom-4 left-4 right-4 lg:left-[272px] lg:right-8 z-20">
          <div className="luxury-glass border border-[#DDD6FE] rounded-3xl px-4 sm:px-5 py-3 shadow-xl flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm">
              <span className="text-slate-600">Total Salary Payout ({paidStaffCount} staff): </span>
              <strong className="text-slate-900 text-base tabular-nums">
                {formatINR(totalAmount)}
              </strong>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving || markingDone || previewing}
                onClick={handleSaveTemplate}
                className={secondaryButtonClassName}
              >
                <Save className="w-4 h-4 text-[#6D28D9]" />
                <span>{saving ? 'Saving...' : 'Save as Template'}</span>
              </button>
              <button
                type="button"
                disabled={saving || markingDone || previewing || totalAmount <= 0}
                onClick={() => setConfirmDoneOpen(true)}
                className={primaryButtonClassName}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Mark Done &amp; Add to Expenses</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Mark Done Modal */}
      <Modal
        open={confirmDoneOpen}
        onClose={() => setConfirmDoneOpen(false)}
        title="Finalize Salary Report?"
        subtitle="Once marked Done, this report is locked and automatically saved to Expenses for today."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-slate-700">
          <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Report Title</span>
              <strong className="text-slate-900">{title}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date Range</span>
              <strong className="text-slate-900">
                {formatShortDate(fromDate)} – {formatShortDate(toDate)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Paid Staff Count</span>
              <strong className="text-slate-900">{paidStaffCount}</strong>
            </div>
            <div className="flex justify-between border-t border-[#EFEBF5] pt-2 text-sm">
              <span className="font-semibold text-slate-700">Total Posted to Expenses</span>
              <strong className="text-[#047857] tabular-nums">{formatINR(totalAmount)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Expense Date &amp; Type</span>
              <strong className="text-slate-900">
                {formatShortDate(TODAY_ISO)} · Common (Salary)
              </strong>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={markingDone}
              onClick={() => setConfirmDoneOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={markingDone}
              onClick={() => void handleConfirmMarkDone()}
              className={primaryButtonClassName}
            >
              {markingDone ? 'Finalizing...' : 'Confirm Mark Done'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Bank Bulk Salary PDF Modal */}
      <Modal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        title={`Bank Salary PDF — ${title}`}
        subtitle={`Period: ${formatShortDate(fromDate)} – ${formatShortDate(toDate)}`}
        maxWidth="max-w-6xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <p className="text-xs text-slate-600">
              Tip: Select <strong>Save as PDF</strong> and <strong>Landscape</strong> in the print dialog.
            </p>
            <button type="button" onClick={handlePrintPdf} className={primaryButtonClassName}>
              <Printer className="w-4 h-4" />
              <span>Download PDF / Print</span>
            </button>
          </div>
          <PrintableSalaryBankReport
            report={pdfReport}
            rows={pdfReport.rows}
            branchLabel="All Branches"
            staffTypeLabel="All Staff"
          />
        </div>
      </Modal>
    </div>
  );
};
