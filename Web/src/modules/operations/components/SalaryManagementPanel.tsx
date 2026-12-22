import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Landmark,
  Pencil,
  Printer,
  Search,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  SalaryReportResponse,
  SalaryReportRow,
  StaffType,
} from '../../../shared/types/erp';
import {formatINR} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  KpiCard,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';
import {PrintableSalaryBankReport} from './PrintableSalaryBankReport';

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const SalaryManagementPanel: React.FC<{effectiveBranch: string}> = ({
  effectiveBranch,
}) => {
  const {branches, fetchSalaryReport, updateStaffSalary, showToast} = useERP();

  const currentMonth = useMemo(() => currentMonthKey(), []);
  const [branchFilter, setBranchFilter] = useState<string>(effectiveBranch || 'ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StaffType>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<SalaryReportResponse | null>(null);

  const [editTarget, setEditTarget] = useState<SalaryReportRow | null>(null);
  const [salaryInput, setSalaryInput] = useState('');
  const [savingSalary, setSavingSalary] = useState(false);

  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  useEffect(() => {
    setBranchFilter(effectiveBranch || 'ALL');
  }, [effectiveBranch]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSalaryReport(currentMonth);
      setReport(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load salary report');
    } finally {
      setLoading(false);
    }
  }, [fetchSalaryReport, currentMonth, showToast]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (report?.rows || []).filter((r) => {
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      if (typeFilter !== 'ALL' && r.staffType !== typeFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q) ||
        r.branchName.toLowerCase().includes(q) ||
        (r.bankDetails.bankName || '').toLowerCase().includes(q) ||
        (r.bankDetails.accountNumber || '').toLowerCase().includes(q)
      );
    });
  }, [report, branchFilter, typeFilter, search]);

  const totals = useMemo(() => {
    const totalAmount = filteredRows.reduce((sum, r) => sum + r.monthlySalary, 0);
    const teachingCount = filteredRows.filter((r) => r.staffType === 'teaching').length;
    const nonTeachingCount = filteredRows.filter((r) => r.staffType === 'non_teaching').length;
    const readyCount = filteredRows.filter(
      (r) => r.monthlySalary > 0 && r.hasCompleteBankDetails,
    ).length;
    const missingBankCount = filteredRows.filter(
      (r) => r.monthlySalary > 0 && !r.hasCompleteBankDetails,
    ).length;
    return {totalAmount, teachingCount, nonTeachingCount, readyCount, missingBankCount};
  }, [filteredRows]);

  const branchLabel =
    branchFilter === 'ALL'
      ? 'All Branches'
      : branches.find((b) => b.id === branchFilter)?.name || branchFilter;
  const staffTypeLabel =
    typeFilter === 'ALL'
      ? 'All Staff'
      : typeFilter === 'teaching'
        ? 'Teaching Staff'
        : 'Non-Teaching Staff';

  const handleSaveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingSalary) return;
    const amt = Number(salaryInput);
    if (!Number.isFinite(amt) || amt < 0) return;
    setSavingSalary(true);
    try {
      await updateStaffSalary(editTarget.id, {monthlySalary: Math.round(amt)});
      setEditTarget(null);
      await loadReport();
    } finally {
      setSavingSalary(false);
    }
  };

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    document.title = `Sanskar_Bank_Salary_Report_${currentMonth}`;
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = prevTitle;
      }, 600);
    }, 100);
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          label="Total Base Monthly Payroll"
          value={formatINR(totals.totalAmount)}
          subtitle="Default monthly base across listed staff"
          icon={Wallet}
          tone="lavender"
        />
        <KpiCard
          label="Total Staff"
          value={filteredRows.length}
          subtitle={`${totals.teachingCount} Teaching · ${totals.nonTeachingCount} Non-Teaching`}
          icon={UsersRound}
          tone="sky"
        />
        <KpiCard
          label="Bank Ready"
          value={totals.readyCount}
          subtitle="Complete bank details & salary"
          icon={CheckCircle2}
          tone="emerald"
        />
        <KpiCard
          label="Missing Bank Info"
          value={totals.missingBankCount}
          subtitle="Needs bank details before payout"
          icon={AlertTriangle}
          tone={totals.missingBankCount > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Filters & Report Button */}
      <div className="luxury-card rounded-3xl p-4 flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff, emp code, bank, or account number..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
          <PastelSelect
            ariaLabel="Filter by branch"
            value={branchFilter}
            onChange={setBranchFilter}
            tone="lavender"
            options={[
              {value: 'ALL', label: 'All Branches'},
              ...branches.map((b) => ({value: b.id, label: b.name})),
            ]}
          />
          <PastelSelect
            ariaLabel="Filter by staff type"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as 'ALL' | StaffType)}
            tone="sky"
            options={[
              {value: 'ALL', label: 'All Staff'},
              {value: 'teaching', label: 'Teaching Staff'},
              {value: 'non_teaching', label: 'Non-Teaching Staff'},
            ]}
          />
        </div>

        <button
          type="button"
          disabled={!report || filteredRows.length === 0}
          onClick={() => setPdfModalOpen(true)}
          className={`${primaryButtonClassName} shrink-0`}
        >
          <Download className="w-4 h-4" />
          <span>Bank Salary PDF</span>
        </button>
      </div>

      {/* Staff Salary Table */}
      {loading && !report ? (
        <div className="luxury-card rounded-3xl p-8 text-center text-xs text-slate-500">
          Loading staff payroll details...
        </div>
      ) : filteredRows.length === 0 ? (
        <EmptyState
          title="No staff found"
          description="Try clearing your search or changing the branch / staff type filter."
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-5">Staff Member</th>
                    <th className="py-3.5 px-4">Type &amp; Branch</th>
                    <th className="py-3.5 px-4">Bank Details</th>
                    <th className="py-3.5 px-4 text-right">Monthly Salary</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF8FF]/80">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900">{row.name}</p>
                        <p className="text-xs text-slate-500">
                          {row.employeeCode} · {row.designation}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusLabel
                            label={row.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                            tone={row.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                          />
                          {!row.hasAppAccess && <StatusLabel label="No App Access" tone="slate" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{row.branchName}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        {row.hasCompleteBankDetails ? (
                          <div className="text-xs space-y-0.5">
                            <p className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                              <Landmark className="w-3.5 h-3.5 text-[#047857]" />
                              <span>{row.bankDetails.bankName}</span>
                            </p>
                            <p className="text-slate-600 tabular-nums">
                              A/C: <strong>{row.bankDetails.accountNumber}</strong> · {row.bankDetails.ifscCode}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {row.bankDetails.accountHolderName}
                              {row.bankDetails.bankBranchName ? ` · ${row.bankDetails.bankBranchName}` : ''}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <StatusLabel label="Bank Details Missing" tone="rose" />
                            <p className="text-[11px] text-slate-500">
                              {row.staffType === 'non_teaching'
                                ? 'Admin can add bank details in Staff & Roles'
                                : 'Staff can add bank details in their Profile'}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <p className="tabular-nums font-bold text-slate-900">
                          {formatINR(row.monthlySalary)}
                        </p>
                        {row.monthlySalary === 0 && (
                          <span className="text-[11px] text-[#B45309] font-medium">Not Set</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget(row);
                            setSalaryInput(row.monthlySalary > 0 ? String(row.monthlySalary) : '');
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{row.monthlySalary > 0 ? 'Edit Salary' : 'Set Salary'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredRows.map((row) => (
              <div
                key={row.id}
                className="luxury-card rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#DDD6FE]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{row.name}</p>
                    <p className="text-xs text-slate-500">
                      {row.employeeCode} · {row.designation} · {row.branchName}
                    </p>
                  </div>
                  <span className="tabular-nums text-sm font-bold text-slate-900 shrink-0">
                    {formatINR(row.monthlySalary)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusLabel
                    label={row.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                    tone={row.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                  />
                  {row.hasCompleteBankDetails ? (
                    <StatusLabel label={row.bankDetails.bankName} tone="emerald" />
                  ) : (
                    <StatusLabel label="Bank Missing" tone="rose" />
                  )}
                </div>
                {row.hasCompleteBankDetails && (
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    A/C: {row.bankDetails.accountNumber} · IFSC: {row.bankDetails.ifscCode}
                  </p>
                )}
                <div className="pt-2 border-t border-[#F4F0F9] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(row);
                      setSalaryInput(row.monthlySalary > 0 ? String(row.monthlySalary) : '');
                    }}
                    className={secondaryButtonClassName}
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#6D28D9]" />
                    <span>{row.monthlySalary > 0 ? 'Edit Salary' : 'Set Salary'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Set / Edit Salary Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget?.monthlySalary ? 'Edit Base Monthly Salary' : 'Set Base Monthly Salary'}
        subtitle={
          editTarget
            ? `${editTarget.name} (${editTarget.employeeCode})`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveSalary} className="space-y-4">
          <div>
            <FieldLabel label="Base Monthly Salary Amount (₹)" required />
            <input
              type="number"
              min={0}
              step={1}
              required
              autoFocus
              value={salaryInput}
              onChange={(e) => setSalaryInput(e.target.value)}
              placeholder="e.g. 18000"
              className={inputClassName}
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Used as the default monthly salary when generating salary sheets. You can edit this anytime.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingSalary} className={primaryButtonClassName}>
              <span>{savingSalary ? 'Saving...' : 'Save Salary'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Bank Bulk Salary PDF Preview Modal */}
      <Modal
        open={pdfModalOpen && Boolean(report)}
        onClose={() => setPdfModalOpen(false)}
        title="Bank Bulk Salary Report (Base Salaries)"
        subtitle="Landscape A4 PDF ready to download and submit to the bank for bulk salary transfer"
        maxWidth="max-w-6xl"
      >
        {report && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <p className="text-xs text-slate-600">
                Tip: In the print dialog, select <strong>Save as PDF</strong> and <strong>Landscape</strong> orientation.
              </p>
              <button type="button" onClick={handlePrintPdf} className={primaryButtonClassName}>
                <Printer className="w-4 h-4" />
                <span>Download PDF / Print</span>
              </button>
            </div>
            <PrintableSalaryBankReport
              report={report}
              rows={filteredRows}
              branchLabel={branchLabel}
              staffTypeLabel={staffTypeLabel}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};
