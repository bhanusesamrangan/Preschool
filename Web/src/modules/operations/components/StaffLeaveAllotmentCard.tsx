import React, {useCallback, useEffect, useState} from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  ChevronDown,
  History,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  LeaveAllotmentPeriod,
  StaffLeaveAllotmentResponse,
  StaffMember,
} from '../../../shared/types/erp';
import {formatShortDate} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export function formatLeaveDays(value: number): string {
  const rounded = Math.round(Number(value || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export const LeaveTrackingDetails: React.FC<{
  data: StaffLeaveAllotmentResponse;
  defaultOpen?: boolean;
}> = ({data, defaultOpen = false}) => {
  const [open, setOpen] = useState(defaultOpen);
  const monthly = data.monthlyBreakdown || [];
  const history = data.history || [];

  if (monthly.length === 0 && history.length === 0) return null;

  return (
    <div className="pt-3 border-t border-[#EFEBF5]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8FF] transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <History className="w-3.5 h-3.5 text-[#6D28D9]" />
          <span>Leave Tracking &amp; Usage History</span>
          <span className="rounded-full bg-[#F1EFF7] px-2 py-0.5 text-[10px] font-bold text-slate-600 tabular-nums">
            {history.length}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#6D28D9]' : ''
          }`}
        />
      </button>

      {open && (
        <div className="mt-2.5 space-y-3.5">
          {monthly.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide px-1">
                Monthly Summary
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {monthly.map((m) => (
                  <div
                    key={m.monthKey}
                    className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 tabular-nums ${
                      m.monthKey === data.currentMonth
                        ? 'border-[#DDD6FE] bg-[#FAF8FF]'
                        : 'border-[#EFEBF5] bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {m.label}
                        {m.monthKey === data.currentMonth && (
                          <span className="ml-1.5 text-[9.5px] font-semibold text-[#6D28D9]">
                            Current
                          </span>
                        )}
                      </p>
                      <p className="text-[10.5px] text-slate-500">
                        Used <strong>{formatLeaveDays(m.usedDays)}</strong>
                        {m.pendingDays > 0
                          ? ` · Pending ${formatLeaveDays(m.pendingDays)}`
                          : ''}
                      </p>
                    </div>
                    {m.allottedDays !== null && m.remainingDays !== null ? (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                          m.remainingDays < 0
                            ? 'bg-[#FFF1F3] border-[#FECDD6] text-[#BE123C]'
                            : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                        }`}
                      >
                        {formatLeaveDays(m.remainingDays)} left
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                        {formatLeaveDays(m.usedDays)}d
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide px-1">
              Leave Records ({history.length})
            </p>
            {history.length === 0 ? (
              <p className="rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] px-3.5 py-3 text-xs text-slate-500">
                No leaves applied in session {data.academicYear} yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F2EEF7] rounded-2xl border border-[#EFEBF5] bg-white overflow-hidden">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{item.leaveType}</span>
                        <StatusLabel label={item.status} tone={getToneForStatus(item.status)} />
                        <span className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                          {formatLeaveDays(item.daysCount)} day
                          {item.daysCount === 1 ? '' : 's'} ({item.durationType})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        {formatShortDate(item.startDate)}
                        {item.endDate !== item.startDate
                          ? ` – ${formatShortDate(item.endDate)}`
                          : ''}
                        {item.reason ? ` · ${item.reason}` : ''}
                      </p>
                      {(item.reviewedByName || item.reviewNote) && (
                        <p className="text-[10.5px] text-slate-500">
                          {item.reviewedByName ? `${item.status} by ${item.reviewedByName}` : ''}
                          {item.reviewNote ? ` · Note: ${item.reviewNote}` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const MyPaidLeaveWidget: React.FC<{onOpenLeaves: () => void}> = ({onOpenLeaves}) => {
  const {role, viewingSession} = useERP();
  const [data, setData] = useState<StaffLeaveAllotmentResponse | null>(null);

  useEffect(() => {
    if (role === 'owner' || role === 'super_admin' || role === 'parent') {
      setData(null);
      return;
    }
    let cancelled = false;
    void apiRequest<StaffLeaveAllotmentResponse>('/operations/leaves/allotments/me')
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [role, viewingSession]);

  if (!data || !data.hasAppAccess || !data.allotment) return null;

  const a = data.allotment;
  const pct =
    a.allottedDays > 0
      ? Math.min(100, Math.round((a.usedDays / a.allottedDays) * 100))
      : a.usedDays > 0
        ? 100
        : 0;
  const exceeded = a.remainingDays < 0;

  return (
    <div className="luxury-card rounded-3xl overflow-hidden border border-[#DDD6FE]">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF8FF] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-sm font-bold text-slate-900">My Paid Leaves</h2>
              <StatusLabel
                label={a.period === 'monthly' ? 'Monthly' : 'Yearly'}
                tone={a.period === 'monthly' ? 'sky' : 'lavender'}
              />
            </div>
            <p className="text-[11px] text-slate-500 truncate">{a.periodLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenLeaves}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#6D28D9] hover:underline shrink-0"
        >
          <span>Track Leaves</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
          <div className="rounded-xl bg-[#FAF9FC] border border-[#EFEBF5] px-3 py-2">
            <span className="text-[10.5px] text-slate-500 block">Allotted</span>
            <strong className="text-base font-bold text-slate-900">
              {formatLeaveDays(a.allottedDays)}
            </strong>
          </div>
          <div className="rounded-xl bg-[#EFF6FF]/70 border border-[#BFDBFE] px-3 py-2">
            <span className="text-[10.5px] text-[#1D4ED8] block">Used</span>
            <strong className="text-base font-bold text-[#1D4ED8]">
              {formatLeaveDays(a.usedDays)}
            </strong>
          </div>
          <div className="rounded-xl bg-[#FEF9E7] border border-[#FDE68A] px-3 py-2">
            <span className="text-[10.5px] text-[#B45309] block">Pending</span>
            <strong className="text-base font-bold text-[#B45309]">
              {formatLeaveDays(a.pendingDays)}
            </strong>
          </div>
          <div
            className={`rounded-xl border px-3 py-2 ${
              exceeded ? 'bg-[#FFF1F3] border-[#FECDD6]' : 'bg-[#ECFDF5] border-[#A7F3D0]'
            }`}
          >
            <span className={`text-[10.5px] block ${exceeded ? 'text-[#BE123C]' : 'text-[#047857]'}`}>
              Remaining
            </span>
            <strong className={`text-base font-bold ${exceeded ? 'text-[#BE123C]' : 'text-[#047857]'}`}>
              {formatLeaveDays(a.remainingDays)}
            </strong>
          </div>
        </div>

        <div className="h-1.5 rounded-full bg-[#EFEBF5] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              exceeded ? 'bg-[#E11D48]' : pct >= 80 ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
            }`}
            style={{width: `${pct}%`}}
          />
        </div>
      </div>
    </div>
  );
};

export const StaffLeaveAllotmentCard: React.FC<{
  staff: StaffMember;
  canManage: boolean;
  refreshTrigger?: number;
}> = ({staff, canManage, refreshTrigger = 0}) => {
  const {viewingSession, refreshData, showToast} = useERP();

  const [data, setData] = useState<StaffLeaveAllotmentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [period, setPeriod] = useState<LeaveAllotmentPeriod>('monthly');
  const [allottedDays, setAllottedDays] = useState('1');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadAllotments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = viewingSession
        ? `?academicYear=${encodeURIComponent(viewingSession)}`
        : '';
      const res = await apiRequest<StaffLeaveAllotmentResponse>(
        `/operations/staff/${encodeURIComponent(staff.id)}/leave-allotments${qs}`,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load paid leave allotment.');
    } finally {
      setLoading(false);
    }
  }, [staff.id, viewingSession]);

  useEffect(() => {
    void loadAllotments();
  }, [loadAllotments, refreshTrigger]);

  const allotment = data?.allotment || null;
  const hasAppAccess = staff.hasAppAccess !== false;
  const sessionLabel = data?.academicYear || viewingSession || 'Current Session';

  const openManageModal = () => {
    setSaveError(null);
    if (allotment) {
      setPeriod(allotment.period);
      setAllottedDays(String(allotment.allottedDays));
      setNote(allotment.note || '');
    } else {
      setPeriod('monthly');
      setAllottedDays('1');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaveError(null);

    const num = Number(allottedDays === '' ? 0 : allottedDays);
    const maxDays = period === 'monthly' ? 31 : 366;
    if (!Number.isFinite(num) || num < 0 || num > maxDays) {
      setSaveError(
        period === 'monthly'
          ? 'Monthly paid leave must be between 0 and 31 days.'
          : 'Yearly paid leave must be between 0 and 366 days.',
      );
      return;
    }
    if (Math.round(num * 2) !== num * 2) {
      setSaveError('Use whole or half days (e.g. 0.5, 1, 2.5).');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<StaffLeaveAllotmentResponse & {auditLog?: AuditLog}>(
        `/operations/staff/${encodeURIComponent(staff.id)}/leave-allotments`,
        {
          method: 'PUT',
          body: JSON.stringify({
            academicYear: data?.academicYear || viewingSession || undefined,
            enabled: true,
            period,
            allottedDays: Math.round(num * 10) / 10,
            note: note.trim(),
          }),
        },
      );
      setData(res);
      setModalOpen(false);
      showToast(`Paid leave allotment updated for ${staff.name}`);
      void refreshData();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save paid leave allotment.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (saving || !window.confirm(`Remove paid leave allotment for ${staff.name}?`)) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await apiRequest<StaffLeaveAllotmentResponse & {auditLog?: AuditLog}>(
        `/operations/staff/${encodeURIComponent(staff.id)}/leave-allotments`,
        {
          method: 'PUT',
          body: JSON.stringify({
            academicYear: data?.academicYear || viewingSession || undefined,
            enabled: false,
            period,
            allottedDays: 0,
            note: '',
          }),
        },
      );
      setData(res);
      setModalOpen(false);
      showToast(`Paid leave allotment removed for ${staff.name}`);
      void refreshData();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to remove paid leave allotment.');
    } finally {
      setSaving(false);
    }
  };

  const pct = allotment
    ? allotment.allottedDays > 0
      ? Math.min(100, Math.round((allotment.usedDays / allotment.allottedDays) * 100))
      : allotment.usedDays > 0
        ? 100
        : 0
    : 0;
  const exceeded = allotment ? allotment.remainingDays < 0 : false;

  return (
    <div className="luxury-card rounded-3xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF8FF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Paid Leave Allotment</h2>
              {allotment && (
                <StatusLabel
                  label={allotment.period === 'monthly' ? 'Monthly' : 'Yearly'}
                  tone={allotment.period === 'monthly' ? 'sky' : 'lavender'}
                />
              )}
              <StatusLabel
                label={hasAppAccess ? 'Visible in Staff App' : 'No App Access'}
                tone={hasAppAccess ? 'emerald' : 'amber'}
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {canManage
                ? hasAppAccess
                  ? `Set monthly or yearly paid leave for ${staff.name} — shown in their app under Leave Management.`
                  : `Set monthly or yearly paid leave for ${staff.name}. Visible in their app once access is enabled.`
                : 'Managed by Owner · Shows paid leave balance for this staff member'}
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={loading}
            onClick={openManageModal}
            className={primaryButtonClassName}
          >
            {allotment ? (
              <>
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Paid Leave</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Allot Paid Leave</span>
              </>
            )}
          </button>
        )}
      </div>

      {!hasAppAccess && (
        <div className="px-5 py-2.5 bg-[#FEF9E7] border-b border-[#FDE68A] text-[11px] font-medium text-[#92400E] flex items-center gap-2">
          <ShieldOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            App access is currently disabled for {staff.name}. Paid leave allotment will automatically become visible in their app once access is enabled.
          </span>
        </div>
      )}

      {error ? (
        <p className="p-6 text-center text-xs font-medium text-[#BE123C]">{error}</p>
      ) : loading && !data ? (
        <p className="p-6 text-center text-xs text-slate-500">Loading paid leave allotment...</p>
      ) : !allotment ? (
        <div className="p-6 text-center space-y-2.5">
          <p className="text-xs text-slate-500">
            No paid leave allotted for {staff.name} in session {sessionLabel} yet.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openManageModal}
              className={secondaryButtonClassName}
            >
              <Plus className="w-4 h-4 text-[#6D28D9]" />
              <span>Set Paid Leave</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] px-3.5 py-3">
              <span className="text-[11px] text-slate-500 block">
                Allotted ({allotment.period === 'monthly' ? 'Monthly' : 'Yearly'})
              </span>
              <strong className="text-lg font-bold text-slate-900">
                {formatLeaveDays(allotment.allottedDays)}
              </strong>
              <span className="text-[11px] text-slate-400 ml-1">
                {allotment.period === 'monthly' ? 'days/mo' : 'days/yr'}
              </span>
            </div>
            <div className="rounded-2xl bg-[#EFF6FF]/70 border border-[#BFDBFE] px-3.5 py-3">
              <span className="text-[11px] text-[#1D4ED8] block">Used</span>
              <strong className="text-lg font-bold text-[#1D4ED8]">
                {formatLeaveDays(allotment.usedDays)}
              </strong>
              <span className="text-[11px] text-slate-500 ml-1">days</span>
            </div>
            <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] px-3.5 py-3">
              <span className="text-[11px] text-[#B45309] block">Pending</span>
              <strong className="text-lg font-bold text-[#B45309]">
                {formatLeaveDays(allotment.pendingDays)}
              </strong>
              <span className="text-[11px] text-slate-500 ml-1">days</span>
            </div>
            <div
              className={`rounded-2xl border px-3.5 py-3 ${
                exceeded
                  ? 'bg-[#FFF1F3] border-[#FECDD6]'
                  : 'bg-[#ECFDF5] border-[#A7F3D0]'
              }`}
            >
              <span
                className={`text-[11px] block ${
                  exceeded ? 'text-[#BE123C]' : 'text-[#047857]'
                }`}
              >
                Remaining
              </span>
              <strong
                className={`text-lg font-bold ${
                  exceeded ? 'text-[#BE123C]' : 'text-[#047857]'
                }`}
              >
                {formatLeaveDays(allotment.remainingDays)}
              </strong>
              <span className="text-[11px] text-slate-500 ml-1">days</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>
                Cycle: <strong className="text-slate-700">{allotment.periodLabel}</strong>
              </span>
              <span>
                {allotment.allottedDays > 0
                  ? `${pct}% used`
                  : allotment.usedDays > 0
                    ? 'Over limit'
                    : '0% used'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#EFEBF5] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  exceeded
                    ? 'bg-[#E11D48]'
                    : pct >= 80
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#10B981]'
                }`}
                style={{width: `${pct}%`}}
              />
            </div>
          </div>

          {(allotment.note || allotment.updatedAt) && (
            <div className="pt-2.5 border-t border-[#EFEBF5] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>{allotment.note || ''}</span>
              {allotment.updatedAt && (
                <span className="inline-flex items-center gap-1 ml-auto">
                  {hasAppAccess && <ShieldCheck className="w-3 h-3 text-[#047857]" />}
                  Updated {formatShortDate(allotment.updatedAt.slice(0, 10))}
                  {allotment.updatedBy ? ` by ${allotment.updatedBy}` : ''}
                </span>
              )}
            </div>
          )}

          {data && <LeaveTrackingDetails data={data} />}
        </div>
      )}

      {/* Manage Paid Leave Modal (Owner only) */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) {
            setModalOpen(false);
            setSaveError(null);
          }
        }}
        title="Manage Paid Leave"
        subtitle={`${staff.name} (${staff.employeeCode}) · Session ${sessionLabel}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {saveError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {saveError}
            </div>
          )}

          <div
            className={`rounded-2xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              hasAppAccess
                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#FDE68A] bg-[#FEF9E7] text-[#92400E]'
            }`}
          >
            {hasAppAccess ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldOff className="w-4 h-4 shrink-0" />
            )}
            <span>
              {hasAppAccess
                ? 'Visible to this staff member in their app under Leave Management.'
                : 'App access is OFF. Balance will appear in their app once access is enabled.'}
            </span>
          </div>

          <div>
            <FieldLabel label="Paid Leave Period" required />
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {value: 'monthly', label: 'Monthly', hint: 'Resets every month'},
                  {value: 'yearly', label: 'Yearly', hint: `For session ${sessionLabel}`},
                ] as const
              ).map((opt) => {
                const active = period === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setPeriod(opt.value);
                      if (opt.value === 'monthly' && Number(allottedDays) > 31) {
                        setAllottedDays('31');
                      }
                    }}
                    className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#4C1D95] shadow-2xs'
                        : 'border-[#EAE6F0] bg-[#FAF9FC] text-slate-700 hover:border-[#DDD6FE]'
                    }`}
                  >
                    <span className="block text-xs font-bold">{opt.label}</span>
                    <span className="block text-[10.5px] opacity-75">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <FieldLabel
              label={
                period === 'monthly'
                  ? 'Paid Leave Days (Per Month)'
                  : 'Paid Leave Days (Per Year)'
              }
              required
            />
            <input
              type="number"
              min={0}
              max={period === 'monthly' ? 31 : 366}
              step={0.5}
              required
              value={allottedDays}
              onChange={(e) => setAllottedDays(e.target.value)}
              placeholder={period === 'monthly' ? 'e.g. 1 or 1.5' : 'e.g. 12'}
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel label="Note (Optional)" />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="e.g. Carry-forward not applicable"
              className={inputClassName}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEBF5]">
            {allotment ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClear()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setModalOpen(false);
                  setSaveError(null);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={primaryButtonClassName}>
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Paid Leave'}</span>
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
