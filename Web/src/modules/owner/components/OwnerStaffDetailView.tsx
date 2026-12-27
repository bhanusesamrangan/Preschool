import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  Clock,
  GraduationCap,
  Landmark,
  Mail,
  Phone,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  STAFF_ROLE_LABELS,
  StaffLeaveRequestItem,
  StaffMember,
} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  formatTime12,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {StaffLeaveAllotmentCard} from '../../operations/components/StaffLeaveAllotmentCard';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export interface StaffAttendanceLogRow {
  id: string;
  staffId: string | null;
  userName: string;
  userRole: string;
  employeeCode: string | null;
  designation: string | null;
  staffType?: string | null;
  branchId: string;
  branchName: string;
  punchOutBranchName: string | null;
  date: string;
  status: string;
  checkInTime: string;
  checkOutTime: string | null;
  verificationMethod: string;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStartIso(baseIso = TODAY_ISO): string {
  return `${baseIso.slice(0, 7)}-01`;
}

export function getDaysAgoIso(days: number): string {
  const dt = new Date(`${TODAY_ISO}T00:00:00`);
  dt.setDate(dt.getDate() - days);
  return formatIsoDate(dt);
}

export function getLastMonthRange(): {from: string; to: string} {
  const dt = new Date(`${TODAY_ISO}T00:00:00`);
  const firstOfPrev = new Date(dt.getFullYear(), dt.getMonth() - 1, 1);
  const lastOfPrev = new Date(dt.getFullYear(), dt.getMonth(), 0);
  return {from: formatIsoDate(firstOfPrev), to: formatIsoDate(lastOfPrev)};
}

function parseMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

export function computeShiftMinutes(inTime?: string | null, outTime?: string | null): number {
  const s = parseMinutes(inTime);
  const e = parseMinutes(outTime);
  if (s === null || e === null || e <= s) return 0;
  return e - s;
}

export function formatDurationMinutes(mins: number): string {
  if (!mins || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getWeekdayLabel(iso: string): string {
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', {weekday: 'short'});
}

export const OwnerStaffDetailView: React.FC<{
  staff: StaffMember;
  onBack: () => void;
  leaveRequests: StaffLeaveRequestItem[];
  onRefreshLeaves: () => Promise<void>;
}> = ({staff, onBack, leaveRequests, onRefreshLeaves}) => {
  const {getBranchName, refreshData, showToast} = useERP();

  const [fromDate, setFromDate] = useState<string>(getMonthStartIso());
  const [toDate, setToDate] = useState<string>(TODAY_ISO);
  const [records, setRecords] = useState<StaffAttendanceLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewItem, setReviewItem] = useState<StaffLeaveRequestItem | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [allotmentRefreshKey, setAllotmentRefreshKey] = useState(0);

  const loadHistory = useCallback(async () => {
    if (!fromDate || !toDate) return;
    if (fromDate > toDate) {
      setError('Start date must be on or before end date.');
      setRecords([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        staffId: staff.id,
        from: fromDate,
        to: toDate,
      }).toString();
      const res = await apiRequest<{
        from: string;
        to: string;
        records: StaffAttendanceLogRow[];
      }>(`/attendance/staff/history?${qs}`);
      setRecords(res.records || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load attendance history.');
    } finally {
      setLoading(false);
    }
  }, [staff.id, fromDate, toDate]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const staffLeaves = useMemo(
    () =>
      leaveRequests.filter(
        (r) =>
          r.staffId === staff.id ||
          r.applicantName.trim().toLowerCase() === staff.name.trim().toLowerCase(),
      ),
    [leaveRequests, staff.id, staff.name],
  );

  const approvedLeaveDaysInRange = useMemo(
    () =>
      staffLeaves
        .filter(
          (r) =>
            r.status === 'Approved' &&
            r.endDate >= fromDate &&
            r.startDate <= toDate,
        )
        .reduce((sum, r) => sum + Number(r.daysCount || 0), 0),
    [staffLeaves, fromDate, toDate],
  );

  const summary = useMemo(() => {
    const daysPresent = records.length;
    const completedShifts = records.filter((r) => Boolean(r.checkOutTime)).length;
    const totalMinutes = records.reduce(
      (sum, r) => sum + computeShiftMinutes(r.checkInTime, r.checkOutTime),
      0,
    );
    return {daysPresent, completedShifts, totalMinutes};
  }, [records]);

  const bankComplete = Boolean(
    staff.bankDetails?.accountHolderName &&
      staff.bankDetails?.bankName &&
      staff.bankDetails?.accountNumber &&
      staff.bankDetails?.ifscCode,
  );

  const handleConfirmLeaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem || submitting) return;
    setSubmitting(true);
    try {
      const decision = rejectMode ? 'Rejected' : 'Approved';
      await apiRequest<{leaveRequest: StaffLeaveRequestItem; auditLog?: AuditLog}>(
        `/operations/leaves/${reviewItem.id}/decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({decision, reviewNote: reviewNote.trim()}),
        },
      );
      showToast(`Leave request ${decision.toLowerCase()} for ${reviewItem.applicantName}`);
      setReviewItem(null);
      setReviewNote('');
      await Promise.all([onRefreshLeaves(), refreshData()]);
      setAllotmentRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update leave request');
    } finally {
      setSubmitting(false);
    }
  };

  const roleLabels = (staff.roles || []).map((r) => STAFF_ROLE_LABELS[r]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Owner View · Staff Profile & Attendance"
        title={staff.name}
        subtitle={`${staff.employeeCode} · ${staff.designation} · ${getBranchName(staff.branchId)}`}
        actions={
          <button type="button" onClick={onBack} className={secondaryButtonClassName}>
            <ArrowLeft className="w-4 h-4 text-slate-600" />
            <span>Back to All Staff</span>
          </button>
        }
      />

      {/* Profile + Salary + Bank Details */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#DDD6FE] flex flex-col sm:flex-row gap-5 items-center sm:items-start">
          {staff.photoUrl ? (
            <img
              src={staff.photoUrl}
              alt={staff.name}
              className="w-28 h-36 rounded-2xl object-cover object-top border border-[#EAE6F0] bg-white shrink-0"
            />
          ) : (
            <div
              className={`w-28 h-36 rounded-2xl border font-bold text-2xl flex items-center justify-center shrink-0 ${getPastelAvatarClass(staff.id)}`}
            >
              {getInitials(staff.name)}
            </div>
          )}

          <div className="flex-1 min-w-0 w-full space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFEBF5] pb-3">
              <div className="space-y-1.5 min-w-0">
                <h2 className="text-lg font-bold text-slate-900 truncate">{staff.name}</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusLabel
                    label={staff.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                    tone={staff.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                  />
                  <StatusLabel
                    label={staff.hasAppAccess !== false ? 'App Access ON' : 'No App Access'}
                    tone={staff.hasAppAccess !== false ? 'emerald' : 'rose'}
                  />
                  {roleLabels.map((lbl) => (
                    <StatusLabel key={lbl} label={lbl} tone="sky" />
                  ))}
                </div>
              </div>
              <StatusLabel label={staff.todayStatus} tone={getToneForStatus(staff.todayStatus)} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                <span className="text-[11px] text-slate-400 block">Branch</span>
                <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#C2410C]" />
                  <span>{getBranchName(staff.branchId)}</span>
                </span>
              </div>
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                <span className="text-[11px] text-slate-400 block">Phone</span>
                <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <PhoneLink phone={staff.phone} fallback="Not set" />
                </span>
              </div>
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                <span className="text-[11px] text-slate-400 block">Email</span>
                <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5 break-all">
                  <Mail className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                  <span>{staff.email || 'Not set'}</span>
                </span>
              </div>
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                <span className="text-[11px] text-slate-400 block">Assigned Class</span>
                <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#047857]" />
                  <span>
                    {staff.assignedClass
                      ? `${staff.assignedClass}${staff.assignedDivision ? ` · ${staff.assignedDivision}` : ''}`
                      : 'Not assigned'}
                  </span>
                </span>
              </div>
            </div>

            {(staff.assignedSubjects || []).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <BookOpen className="w-3.5 h-3.5 text-[#6D28D9]" />
                {(staff.assignedSubjects || []).map((sub) => (
                  <StatusLabel key={sub} label={sub} tone="lavender" />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Monthly Salary & Bank Details */}
        <div className="xl:col-span-4 space-y-4 flex flex-col">
          <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#A7F3D0] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#6D28D9] inline-flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                <span>Monthly Salary</span>
              </span>
              <span className="text-[11px] text-slate-400">Edit in Salary menu</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(staff.monthlySalary || 0)}
            </p>
            {staff.salaryUpdatedAt && (
              <p className="text-[11px] text-slate-500">
                Last updated {formatShortDate(staff.salaryUpdatedAt.slice(0, 10))}
                {staff.salaryUpdatedBy ? ` by ${staff.salaryUpdatedBy}` : ''}
              </p>
            )}
          </div>

          <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#BFDBFE] flex-1 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#065F46] inline-flex items-center gap-1.5">
                <Landmark className="w-4 h-4" />
                <span>Bank Details</span>
              </span>
              <StatusLabel
                label={bankComplete ? 'Complete' : 'Missing'}
                tone={bankComplete ? 'emerald' : 'rose'}
              />
            </div>
            {staff.bankDetails?.accountNumber ? (
              <div className="space-y-1">
                <p className="font-bold text-slate-900">{staff.bankDetails.bankName || '—'}</p>
                <p className="text-slate-700 tabular-nums">
                  A/C: <strong>{staff.bankDetails.accountNumber}</strong>
                </p>
                <p className="text-slate-700">
                  IFSC: <strong>{staff.bankDetails.ifscCode || '—'}</strong>
                </p>
                <p className="text-slate-500">
                  Holder: {staff.bankDetails.accountHolderName || '—'}
                </p>
                {staff.bankDetails.bankBranchName && (
                  <p className="text-slate-500">Branch: {staff.bankDetails.bankBranchName}</p>
                )}
                {staff.bankDetails.upiId && (
                  <p className="text-slate-500">UPI: {staff.bankDetails.upiId}</p>
                )}
              </div>
            ) : (
              <p className="text-slate-500">
                {staff.staffType === 'non_teaching'
                  ? 'No bank details saved yet. Admin can add them in Staff & Roles.'
                  : 'No bank details added yet. Staff can update them in their Profile section.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Attendance by Date Range */}
      <div className="luxury-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Attendance by Date Range
                </h2>
                <p className="text-xs text-slate-500">
                  Select any From / To date range to inspect {staff.name}&apos;s QR check-in and check-out logs
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500">From</label>
                <input
                  type="date"
                  aria-label="Attendance from date"
                  value={fromDate}
                  max={toDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className={`${inputClassName} w-auto`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500">To</label>
                <input
                  type="date"
                  aria-label="Attendance to date"
                  value={toDate}
                  min={fromDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className={`${inputClassName} w-auto`}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {label: 'Today', from: TODAY_ISO, to: TODAY_ISO},
              {label: 'Last 7 Days', from: getDaysAgoIso(6), to: TODAY_ISO},
              {label: 'This Month', from: getMonthStartIso(), to: TODAY_ISO},
              {label: 'Last Month', ...getLastMonthRange()},
            ].map((preset) => {
              const active = fromDate === preset.from && toDate === preset.to;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setFromDate(preset.from);
                    setToDate(preset.to);
                  }}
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
        </div>

        {/* Range Summary KPIs */}
        <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 border-b border-[#EFEBF5] bg-[#FAF9FC]/60">
          <KpiCard
            tone="emerald"
            icon={CheckCircle2}
            label="Days Present (QR)"
            value={summary.daysPresent}
            subtitle={`${formatShortDate(fromDate)} – ${formatShortDate(toDate)}`}
            compact
          />
          <KpiCard
            tone="sky"
            icon={Clock}
            label="Completed Shifts"
            value={summary.completedShifts}
            subtitle="Check-in & check-out logged"
            compact
          />
          <KpiCard
            tone="lavender"
            icon={ShieldCheck}
            label="Total Hours Logged"
            value={formatDurationMinutes(summary.totalMinutes)}
            subtitle="Across completed shifts"
            compact
          />
          <KpiCard
            tone="amber"
            icon={CalendarOff}
            label="Approved Leave Days"
            value={approvedLeaveDaysInRange}
            subtitle="Overlapping selected range"
            compact
          />
        </div>

        {error ? (
          <p className="p-6 text-center text-xs font-medium text-[#BE123C]">{error}</p>
        ) : loading ? (
          <p className="p-6 text-center text-xs text-slate-500">
            Loading attendance records for selected date range...
          </p>
        ) : records.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={CalendarClock}
              title="No attendance logs in this date range"
              description={
                staff.hasAppAccess === false
                  ? 'This staff member does not have app access for QR attendance punches.'
                  : 'Try expanding the date range or selecting Last Month / This Month.'
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] text-xs font-bold text-slate-500 bg-[#FAF9FC]">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Check-In</th>
                    <th className="py-3 px-4">Check-Out</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Branch</th>
                    <th className="py-3 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {records.map((rec) => {
                    const mins = computeShiftMinutes(rec.checkInTime, rec.checkOutTime);
                    return (
                      <tr key={rec.id} className="hover:bg-[#FAF8FF]">
                        <td className="py-3 px-5">
                          <p className="font-semibold text-slate-900">
                            {formatShortDate(rec.date)}
                          </p>
                          <p className="text-[11px] text-slate-500">{getWeekdayLabel(rec.date)}</p>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-[#047857] tabular-nums">
                          {formatTime12(rec.checkInTime)}
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums">
                          {rec.checkOutTime ? (
                            <span className="font-semibold text-slate-800">
                              {formatTime12(rec.checkOutTime)}
                            </span>
                          ) : (
                            <span className="text-[#1D4ED8] font-medium">Not punched out</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 tabular-nums">
                          {formatDurationMinutes(mins)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {rec.branchName}
                          {rec.punchOutBranchName && rec.punchOutBranchName !== rec.branchName && (
                            <span className="block text-[11px] text-slate-400">
                              Out: {rec.punchOutBranchName}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <StatusLabel label={rec.status} tone={getToneForStatus(rec.status)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#F2EEF7]">
              {records.map((rec) => {
                const mins = computeShiftMinutes(rec.checkInTime, rec.checkOutTime);
                return (
                  <div key={rec.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        {formatShortDate(rec.date)} · {getWeekdayLabel(rec.date)}
                      </p>
                      <StatusLabel label={rec.status} tone={getToneForStatus(rec.status)} />
                    </div>
                    <p className="text-slate-600 tabular-nums">
                      In: <strong>{formatTime12(rec.checkInTime)}</strong> · Out:{' '}
                      <strong>{rec.checkOutTime ? formatTime12(rec.checkOutTime) : '—'}</strong> ·{' '}
                      {formatDurationMinutes(mins)}
                    </p>
                    <p className="text-slate-500">{rec.branchName}</p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Staff Leave Allotment (Owner can manage different leave types) */}
      <StaffLeaveAllotmentCard
        staff={staff}
        canManage
        refreshTrigger={allotmentRefreshKey}
      />

      {/* Staff Leave Request History */}
      <div className="luxury-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center gap-2.5">
          <CalendarOff className="w-4 h-4 text-[#C2410C]" />
          <h2 className="text-sm font-bold text-slate-900">
            Leave Requests ({staffLeaves.length})
          </h2>
        </div>

        {staffLeaves.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No leave requests submitted by {staff.name} yet.
          </p>
        ) : (
          <div className="divide-y divide-[#F2EEF7]">
            {staffLeaves.map((req) => (
              <div
                key={req.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusLabel label={req.leaveType} tone="sky" />
                    <StatusLabel label={req.durationType} tone="lavender" />
                    <StatusLabel label={req.status} tone={getToneForStatus(req.status)} />
                  </div>
                  <p className="text-slate-700 font-medium">
                    {formatShortDate(req.startDate)}
                    {req.endDate !== req.startDate ? ` – ${formatShortDate(req.endDate)}` : ''} (
                    {req.daysCount} day{req.daysCount === 1 ? '' : 's'})
                  </p>
                  <p className="text-slate-600">{req.reason}</p>
                  {req.reviewNote && (
                    <p className="text-[11px] text-slate-500">
                      Review note ({req.reviewedByName}): {req.reviewNote}
                    </p>
                  )}
                </div>

                {req.status === 'Pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewItem(req);
                        setRejectMode(false);
                        setReviewNote('');
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#6EE7B7] text-[#065F46] font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewItem(req);
                        setRejectMode(true);
                        setReviewNote('');
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FDA4AF] text-[#9F1239] font-semibold inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approve / Reject Modal */}
      <Modal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title={rejectMode ? 'Reject Leave Request' : 'Approve Leave Request'}
        subtitle={
          reviewItem
            ? `${reviewItem.applicantName} · ${reviewItem.leaveType} (${formatShortDate(reviewItem.startDate)})`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmLeaveDecision} className="space-y-4">
          <div>
            <FieldLabel label={rejectMode ? 'Reason for Rejection (Optional)' : 'Note (Optional)'} />
            <textarea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                rejectMode
                  ? 'Add a brief reason for rejecting this leave...'
                  : 'Add an optional approval note...'
              }
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewItem(null)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={
                rejectMode
                  ? 'min-h-[38px] px-4 py-2 rounded-2xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-[#BE123C]'
                  : primaryButtonClassName
              }
            >
              {submitting ? 'Saving...' : rejectMode ? 'Confirm Reject' : 'Confirm Approve'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
