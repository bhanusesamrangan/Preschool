import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  Expense,
  SalarySheetDetail,
  SalarySheetSummary,
} from '../../../shared/types/erp';
import {formatINR, formatShortDate} from '../../../shared/utils/formatters';
import {
  EmptyState,
  KpiCard,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';
import {SalaryManagementPanel} from '../../operations/components/SalaryManagementPanel';
import {GenerateSalarySheetPage} from './GenerateSalarySheetPage';

export type OwnerSalaryTab = 'sheets' | 'staff';

export const OwnerSalaryView: React.FC<{
  selectedSheetId?: string | null; // null = list view, 'generate' = new sheet, else sheetId
  activeTab?: OwnerSalaryTab;
  onChangeTab?: (tab: OwnerSalaryTab) => void;
  onOpenGenerate?: () => void;
  onOpenSheet?: (sheetId: string) => void;
  onCloseSheet?: () => void;
  onNavigateExpenses?: () => void;
}> = ({
  selectedSheetId,
  activeTab,
  onChangeTab,
  onOpenGenerate,
  onOpenSheet,
  onCloseSheet,
  onNavigateExpenses,
}) => {
  const {selectedBranchId, refreshData, showToast} = useERP();

  const [localTab, setLocalTab] = useState<OwnerSalaryTab>('sheets');
  const tab: OwnerSalaryTab = activeTab ?? localTab;
  const setTab = (next: OwnerSalaryTab) => {
    if (onChangeTab) {
      onChangeTab(next);
    } else {
      setLocalTab(next);
    }
  };

  const [sheets, setSheets] = useState<SalarySheetSummary[]>([]);
  const [loadingSheets, setLoadingSheets] = useState(true);
  const [busySheetId, setBusySheetId] = useState<string | null>(null);

  const loadSheets = useCallback(async () => {
    setLoadingSheets(true);
    try {
      const data = await apiRequest<SalarySheetSummary[]>('/operations/salary-sheets');
      setSheets(data || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load saved salary sheets');
    } finally {
      setLoadingSheets(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!selectedSheetId) {
      void loadSheets();
    }
  }, [selectedSheetId, loadSheets]);

  const totals = useMemo(() => {
    const draftCount = sheets.filter((s) => s.status === 'Draft').length;
    const doneCount = sheets.filter((s) => s.status === 'Done').length;
    const finalizedTotal = sheets
      .filter((s) => s.status === 'Done')
      .reduce((sum, s) => sum + s.totalAmount, 0);
    return {draftCount, doneCount, finalizedTotal};
  }, [sheets]);

  const handleMarkDoneFromList = async (sheet: SalarySheetSummary) => {
    if (busySheetId) return;
    const confirmed = window.confirm(
      `Mark "${sheet.title}" (${formatINR(sheet.totalAmount)}) as Done?\nThis will post ${formatINR(sheet.totalAmount)} to Expenses for today.`,
    );
    if (!confirmed) return;
    setBusySheetId(sheet.id);
    try {
      await apiRequest<{sheet: SalarySheetDetail; expense: Expense; auditLog?: AuditLog}>(
        `/operations/salary-sheets/${encodeURIComponent(sheet.id)}/mark-done`,
        {method: 'POST'},
      );
      await Promise.all([loadSheets(), refreshData()]);
      showToast(`"${sheet.title}" marked Done and added to Expenses`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark salary sheet Done');
    } finally {
      setBusySheetId(null);
    }
  };

  const handleDeleteDraft = async (sheet: SalarySheetSummary) => {
    if (busySheetId) return;
    if (!window.confirm(`Delete draft salary template "${sheet.title}"?`)) return;
    setBusySheetId(sheet.id);
    try {
      await apiRequest(`/operations/salary-sheets/${encodeURIComponent(sheet.id)}`, {
        method: 'DELETE',
      });
      setSheets((prev) => prev.filter((s) => s.id !== sheet.id));
      showToast(`Deleted "${sheet.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete draft salary sheet');
    } finally {
      setBusySheetId(null);
    }
  };

  if (selectedSheetId) {
    return (
      <GenerateSalarySheetPage
        sheetId={selectedSheetId === 'generate' ? null : selectedSheetId}
        onBack={() => {
          if (onCloseSheet) {
            onCloseSheet();
          }
        }}
        onSavedSheet={(savedId) => {
          if (onOpenSheet) {
            onOpenSheet(savedId);
          }
        }}
        onSavedTemplateRedirect={() => {
          if (onChangeTab) {
            onChangeTab('sheets');
          } else {
            setLocalTab('sheets');
          }
          if (onCloseSheet) {
            onCloseSheet();
          }
        }}
        onNavigateExpenses={() => {
          if (onNavigateExpenses) {
            onNavigateExpenses();
          }
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Owner Exclusive"
        title="Salary Management"
        subtitle="Generate date-range salary sheets with auto-calculated attendance (incl. Sat & Sun), save templates, and post finalized reports to Expenses"
        actions={
          <button
            type="button"
            onClick={() => onOpenGenerate?.()}
            className={primaryButtonClassName}
          >
            <Plus className="w-4 h-4" />
            <span>Generate Salary</span>
          </button>
        }
      />

      <TabMenuBar
        activeKey={tab}
        onChange={setTab}
        tabs={[
          {
            key: 'sheets',
            label: 'Saved Salary Sheets',
            count: sheets.length,
            icon: FileSpreadsheet,
            activeTone: 'lavender',
          },
          {
            key: 'staff',
            label: 'Staff Base Salary',
            icon: UsersRound,
            activeTone: 'emerald',
          },
        ]}
      />

      {tab === 'staff' ? (
        <SalaryManagementPanel effectiveBranch={selectedBranchId} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiCard
              tone="lavender"
              icon={FileSpreadsheet}
              label="Total Salary Sheets"
              value={sheets.length}
              subtitle="Stored in database"
            />
            <KpiCard
              tone="amber"
              icon={Pencil}
              label="Draft Templates"
              value={totals.draftCount}
              subtitle="Editable anytime"
            />
            <KpiCard
              tone="emerald"
              icon={CheckCircle2}
              label="Marked Done"
              value={totals.doneCount}
              subtitle="Posted to Expenses"
            />
            <KpiCard
              tone="sky"
              icon={Wallet}
              label="Total Finalized Payout"
              value={formatINR(totals.finalizedTotal)}
              subtitle="Across Done salary sheets"
            />
          </div>

          {loadingSheets ? (
            <div className="luxury-card rounded-3xl p-8 text-center text-xs text-slate-500">
              Loading saved salary sheets...
            </div>
          ) : sheets.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title="No salary sheets generated yet"
              description="Click Generate Salary to select a date range, auto-calculate staff attendance days (incl. Sat & Sun), save a template, and post to Expenses when Done."
              action={
                <button
                  type="button"
                  onClick={() => onOpenGenerate?.()}
                  className={primaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Generate Salary</span>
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
                        <th className="py-3.5 px-5">Sheet Title</th>
                        <th className="py-3.5 px-4">Date Range &amp; Days</th>
                        <th className="py-3.5 px-4 text-right">Staff</th>
                        <th className="py-3.5 px-4 text-right">Total Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {sheets.map((s) => (
                        <tr
                          key={s.id}
                          onClick={() => onOpenSheet?.(s.id)}
                          className="cursor-pointer hover:bg-[#FAF8FF] transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-bold text-slate-900">{s.title}</p>
                            <p className="text-xs text-slate-500">
                              Created {formatShortDate(s.createdAt.slice(0, 10))}
                              {s.finalizedAt
                                ? ` · Done ${formatShortDate(s.finalizedAt.slice(0, 10))}`
                                : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            <p className="font-semibold">
                              {formatShortDate(s.fromDate)} – {formatShortDate(s.toDate)}
                            </p>
                            <p className="text-slate-500">{s.totalCalendarDays} days (incl. Sat/Sun)</p>
                          </td>
                          <td className="py-3.5 px-4 text-right text-xs font-semibold text-slate-700 tabular-nums">
                            {s.paidStaffCount ?? 0}/{s.staffCount ?? 0}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900">
                            {formatINR(s.totalAmount)}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusLabel
                              label={s.status === 'Done' ? 'Done · In Expenses' : 'Draft Template'}
                              tone={s.status === 'Done' ? 'emerald' : 'amber'}
                            />
                          </td>
                          <td
                            className="py-3.5 px-5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenSheet?.(s.id)}
                                className="min-h-[34px] inline-flex items-center gap-1 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]"
                              >
                                {s.status === 'Done' ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View</span>
                                  </>
                                ) : (
                                  <>
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </>
                                )}
                              </button>
                              {s.status === 'Draft' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busySheetId === s.id || s.totalAmount <= 0}
                                    onClick={() => void handleMarkDoneFromList(s)}
                                    className="min-h-[34px] inline-flex items-center gap-1 rounded-2xl border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Done</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busySheetId === s.id}
                                    onClick={() => void handleDeleteDraft(s)}
                                    aria-label={`Delete ${s.title}`}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-2xl border border-[#EAE6F0] text-slate-500 hover:text-[#BE123C] hover:bg-[#FFF1F3]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {sheets.map((s) => (
                  <div
                    key={s.id}
                    className="luxury-card rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#DDD6FE]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{s.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatShortDate(s.fromDate)} – {formatShortDate(s.toDate)} ·{' '}
                          {s.totalCalendarDays}d
                        </p>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-slate-900 shrink-0">
                        {formatINR(s.totalAmount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F4F0F9]">
                      <StatusLabel
                        label={s.status === 'Done' ? 'Done · In Expenses' : 'Draft Template'}
                        tone={s.status === 'Done' ? 'emerald' : 'amber'}
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenSheet?.(s.id)}
                          className={secondaryButtonClassName}
                        >
                          {s.status === 'Done' ? 'View' : 'Edit'}
                        </button>
                        {s.status === 'Draft' && (
                          <button
                            type="button"
                            disabled={busySheetId === s.id || s.totalAmount <= 0}
                            onClick={() => void handleMarkDoneFromList(s)}
                            className="min-h-[36px] px-3 rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] text-xs font-semibold"
                          >
                            Mark Done
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
