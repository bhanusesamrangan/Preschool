import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileEdit,
  LocateFixed,
  LogIn,
  LogOut,
  QrCode,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  isSuperOrAdminRole,
  ROLE_LABELS,
  StaffAttendanceRegularizationRequest,
  StaffSelfAttendanceRecord,
  UserRole,
} from '../../../shared/types/erp';
import {formatShortDate, formatTime12} from '../../../shared/utils/formatters';
import {
  GeoPermissionState,
  subscribeGeoPermission,
} from '../../../shared/utils/locationPermission';
import {LocationPermissionModal} from '../../../shared/components/LocationPermissionModal';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TimePicker12,
} from '../../../shared/components/SharedUI';
import {StaffPunchMode, StaffQrScannerModal} from './StaffQrScannerModal';

interface MyAttendanceApiResponse {
  today: string;
  todayRecord: StaffSelfAttendanceRecord | null;
  history: StaffSelfAttendanceRecord[];
}

export const MyAttendanceView: React.FC<{
  selectedDetailId?: string | null;
  onSelectLog?: (logId: string) => void;
  onCloseSubView?: () => void;
}> = ({selectedDetailId, onSelectLog, onCloseSubView}) => {
  const {
    role,
    profile,
    viewingSession,
    staffRegularizations,
    decideStaffRegularization,
    refreshData,
    showToast,
  } = useERP();
  const displayName = profile?.displayName || ROLE_LABELS[role];
  const isApprover = isSuperOrAdminRole(role);

  const [loading, setLoading] = useState(true);
  const [todayDate, setTodayDate] = useState('');
  const [todayRecord, setTodayRecord] = useState<StaffSelfAttendanceRecord | null>(null);
  const [history, setHistory] = useState<StaffSelfAttendanceRecord[]>([]);
  const [localDetailId, setLocalDetailId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'my' | 'approvals'>('my');

  const [scannerMode, setScannerMode] = useState<StaffPunchMode | null>(null);
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>('prompt');
  const [geoModalOpen, setGeoModalOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Regularisation request form state on detail view
  const [regFormOpen, setRegFormOpen] = useState(false);
  const [reqInTime, setReqInTime] = useState('');
  const [reqOutTime, setReqOutTime] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Approver review modal state
  const [reviewReq, setReviewReq] = useState<StaffAttendanceRegularizationRequest | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const activeDetailId = selectedDetailId ?? localDetailId;

  const fetchMyAttendance = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<MyAttendanceApiResponse>('/attendance/staff/me');
      setTodayDate(res.today);
      setTodayRecord(res.todayRecord);
      setHistory(res.history);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load your attendance history right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMyAttendance();
  }, [fetchMyAttendance, viewingSession]);

  useEffect(() => {
    return subscribeGeoPermission((state) => setGeoPermission(state));
  }, []);

  const detailRecord = useMemo(
    () => (activeDetailId ? history.find((item) => item.id === activeDetailId) || null : null),
    [activeDetailId, history],
  );

  // Sync regularisation form defaults when opening detail view
  useEffect(() => {
    if (!detailRecord) {
      setRegFormOpen(false);
      setRegError(null);
      return;
    }
    setReqInTime(detailRecord.checkInTime || '09:00');
    setReqOutTime(detailRecord.checkOutTime || '17:00');
    setReqReason('');
    setRegError(null);
    setRegFormOpen(false);
  }, [detailRecord?.id]);

  const handleOpenDetail = (logId: string) => {
    if (onSelectLog) {
      onSelectLog(logId);
    } else {
      setLocalDetailId(logId);
    }
  };

  const handleBackToList = () => {
    setRegFormOpen(false);
    setRegError(null);
    if (onCloseSubView) {
      onCloseSubView();
    } else {
      setLocalDetailId(null);
    }
  };

  const handleVerifiedPunch = useCallback(
    (result: {
      action: StaffPunchMode;
      record: StaffSelfAttendanceRecord;
      matchedStaffId: string | null;
      auditLog?: AuditLog;
    }) => {
      setTodayRecord(result.record);
      setHistory((prev) => {
        const filtered = prev.filter((item) => item.id !== result.record.id);
        return [result.record, ...filtered];
      });
      if (result.action === 'punchOut') {
        const outBranch = result.record.punchOutBranchName || result.record.branchName;
        showToast(`Punched out at ${outBranch}`);
      } else {
        showToast(`Punched in Present at ${result.record.branchName}`);
      }
      void refreshData();
    },
    [refreshData, showToast],
  );

  const handleSubmitRegularisation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRecord || regSubmitting) return;
    setRegError(null);

    if (!reqInTime || !reqOutTime) {
      setRegError('Please enter both In Time and Out Time.');
      return;
    }
    if (reqOutTime <= reqInTime) {
      setRegError('Out Time must be later than In Time.');
      return;
    }

    setRegSubmitting(true);
    try {
      await apiRequest<{request: StaffAttendanceRegularizationRequest; auditLog?: AuditLog}>(
        `/attendance/staff/${detailRecord.id}/regularize`,
        {
          method: 'POST',
          body: JSON.stringify({
            requestedInTime: reqInTime,
            requestedOutTime: reqOutTime,
            reason: reqReason.trim(),
          }),
        },
      );
      setRegFormOpen(false);
      setReqReason('');
      showToast('Regularisation request sent to Super Admin, Admin, Principal & Vice Principal');
      await fetchMyAttendance();
      void refreshData();
    } catch (err) {
      setRegError(
        err instanceof Error ? err.message : 'Could not submit regularisation request.',
      );
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleDecideReview = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewReq || reviewSubmitting) return;
    if (decision === 'Rejected' && !rejectNote.trim()) return;
    setReviewSubmitting(true);
    try {
      await decideStaffRegularization(
        reviewReq.id,
        decision,
        decision === 'Rejected' ? rejectNote.trim() : undefined,
      );
      setReviewReq(null);
      setRejectMode(false);
      setRejectNote('');
      await fetchMyAttendance();
    } finally {
      setReviewSubmitting(false);
    }
  };

  const pendingApprovals = useMemo(
    () => staffRegularizations.filter((r) => r.status === 'Pending'),
    [staffRegularizations],
  );

  // =========================================================================
  // ATTENDANCE DETAIL VIEW (with Regularise Attendance Request)
  // =========================================================================
  if (activeDetailId) {
    if (loading && !detailRecord) {
      return (
        <div className="space-y-6">
          <PageHeader
            title="Attendance Details"
            subtitle="Loading record"
            actions={
              <button type="button" onClick={handleBackToList} className={secondaryButtonClassName}>
                <ArrowLeft className="h-4 w-4" />
                Back to My Attendance
              </button>
            }
          />
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Loading attendance record...
          </div>
        </div>
      );
    }

    if (!detailRecord) {
      return (
        <div className="space-y-6">
          <PageHeader
            title="Attendance Details"
            subtitle="Record unavailable"
            actions={
              <button type="button" onClick={handleBackToList} className={secondaryButtonClassName}>
                <ArrowLeft className="h-4 w-4" />
                Back to My Attendance
              </button>
            }
          />
          <EmptyState
            icon={Clock}
            title="Attendance Record Not Found"
            description="Return to My Attendance to select an attendance history entry."
          />
        </div>
      );
    }

    const latestReg = detailRecord.latestRegularization || null;
    const hasPendingReg = latestReg?.status === 'Pending';
    const regHistory = detailRecord.regularizations || [];

    return (
      <div className="space-y-6">
        <PageHeader
          title="Attendance Details"
          subtitle={`${formatShortDate(detailRecord.date)} · Daily attendance record`}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={handleBackToList} className={secondaryButtonClassName}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              {!hasPendingReg && !regFormOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setReqInTime(detailRecord.checkInTime || '09:00');
                    setReqOutTime(detailRecord.checkOutTime || '17:00');
                    setRegError(null);
                    setRegFormOpen(true);
                  }}
                  className={primaryButtonClassName}
                >
                  <FileEdit className="h-4 w-4" />
                  Request Regularise Attendance
                </button>
              )}
            </div>
          }
        />

        {/* Record Overview Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <CalendarCheck2 className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {formatShortDate(detailRecord.date)}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {detailRecord.userName} · {ROLE_LABELS[role]}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusLabel label={detailRecord.status} tone="emerald" />
                {detailRecord.verificationMethod === 'regularized' ? (
                  <StatusLabel label="Regularised" tone="sky" />
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    QR & Campus Location
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <LogIn className="h-4 w-4 text-indigo-600" />
                  Punch In
                </div>
                <p className="mt-2 text-lg font-semibold text-slate-900">
                  {formatTime12(detailRecord.checkInTime)}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                  <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                  {detailRecord.branchName}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <LogOut className="h-4 w-4 text-rose-600" />
                  Punch Out
                </div>
                <p className="mt-2 text-lg font-semibold text-slate-900">
                  {detailRecord.checkOutTime ? formatTime12(detailRecord.checkOutTime) : 'Pending'}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                  <Building2 className="h-3.5 w-3.5 text-rose-500" />
                  {detailRecord.checkOutTime
                    ? detailRecord.punchOutBranchName ||
                      (detailRecord.verificationMethod === 'regularized'
                        ? 'Regularised Timing'
                        : detailRecord.branchName)
                    : 'Not punched out'}
                </p>
              </div>
            </div>

            {!hasPendingReg && !regFormOpen && (
              <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3.5 sm:flex-row sm:items-center">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-indigo-950">Need to correct In or Out time?</p>
                  <p className="text-indigo-800">
                    Submit a regularisation request with manual In Time &amp; Out Time for approval by
                    Super Admin, Admin, Principal &amp; Vice Principal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReqInTime(detailRecord.checkInTime || '09:00');
                    setReqOutTime(detailRecord.checkOutTime || '17:00');
                    setRegError(null);
                    setRegFormOpen(true);
                  }}
                  className={`${primaryButtonClassName} shrink-0`}
                >
                  <FileEdit className="h-4 w-4" />
                  Request Regularise Attendance
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Manual Regularisation Form */}
        {regFormOpen && (
          <form
            onSubmit={handleSubmitRegularisation}
            className="rounded-3xl border border-indigo-200 bg-white p-5 shadow-sm sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Request Attendance Regularisation
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Enter manual In Time and Out Time for {formatShortDate(detailRecord.date)}. Requests go to
                  Super Admin, Admin, Principal &amp; Vice Principal.
                </p>
              </div>
            </div>

            {regError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {regError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel label="In Time" required />
                <TimePicker12
                  value={reqInTime}
                  onChange={setReqInTime}
                  ariaLabel="In Time"
                />
              </div>
              <div>
                <FieldLabel label="Out Time" required />
                <TimePicker12
                  value={reqOutTime}
                  onChange={setReqOutTime}
                  ariaLabel="Out Time"
                />
              </div>
            </div>

            <div>
              <FieldLabel label="Reason / Remarks" />
              <textarea
                rows={3}
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Mention why you are requesting regularisation (e.g., forgot to punch out, network issue on campus)..."
                className={`${inputClassName} h-auto py-2.5`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={regSubmitting}
                onClick={() => {
                  setRegFormOpen(false);
                  setRegError(null);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={regSubmitting}
                className={primaryButtonClassName}
              >
                <Send className="h-4 w-4" />
                {regSubmitting ? 'Sending Request...' : 'Send Regularisation Request'}
              </button>
            </div>
          </form>
        )}

        {/* Regularisation Request History for this Date */}
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h3 className="text-sm font-semibold text-slate-900">Regularisation Requests</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Requests submitted for this attendance entry
            </p>
          </div>
          {regHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No regularisation requests have been raised for this date.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {regHistory.map((reg) => (
                <div key={reg.id} className="space-y-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        Requested: {formatTime12(reg.requestedInTime)} –{' '}
                        {formatTime12(reg.requestedOutTime)}
                      </span>
                      <span className="text-slate-400">
                        (Original: {formatTime12(reg.originalInTime)} –{' '}
                        {reg.originalOutTime ? formatTime12(reg.originalOutTime) : 'Pending'})
                      </span>
                    </div>
                    <StatusLabel
                      label={reg.status}
                      tone={
                        reg.status === 'Approved'
                          ? 'emerald'
                          : reg.status === 'Rejected'
                            ? 'rose'
                            : 'amber'
                      }
                    />
                  </div>
                  {reg.reason && <p className="text-xs text-slate-600">{reg.reason}</p>}
                  {reg.status === 'Pending' && (
                    <p className="text-[11px] font-medium text-amber-700">
                      Pending approval from Super Admin, Admin, Principal &amp; Vice Principal
                    </p>
                  )}
                  {reg.reviewedByName && (
                    <p className="text-[11px] text-slate-500">
                      {reg.status} by {reg.reviewedByName}
                      {reg.reviewedByRole
                        ? ` (${ROLE_LABELS[reg.reviewedByRole as UserRole] || reg.reviewedByRole})`
                        : ''}
                      {reg.reviewNote ? ` · Note: ${reg.reviewNote}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const hasPunchedIn = Boolean(todayRecord?.checkInTime);
  const hasPunchedOut = Boolean(todayRecord?.checkOutTime);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        subtitle="Daily punch in, punch out, and check-in history"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {geoPermission !== 'granted' && (
              <button
                type="button"
                onClick={() => setGeoModalOpen(true)}
                className={secondaryButtonClassName}
              >
                <LocateFixed className="h-4 w-4 text-indigo-600" />
                Enable Location
              </button>
            )}
            <button
              type="button"
              disabled={hasPunchedIn}
              onClick={() => setScannerMode('punchIn')}
              className={
                hasPunchedIn
                  ? `${secondaryButtonClassName} opacity-60 cursor-not-allowed`
                  : primaryButtonClassName
              }
            >
              <LogIn className="h-4 w-4" />
              {hasPunchedIn ? 'Punched In' : 'Punch In'}
            </button>
            <button
              type="button"
              disabled={!hasPunchedIn || hasPunchedOut}
              onClick={() => setScannerMode('punchOut')}
              className={
                hasPunchedIn && !hasPunchedOut
                  ? primaryButtonClassName
                  : `${secondaryButtonClassName} opacity-60 cursor-not-allowed`
              }
            >
              <LogOut className="h-4 w-4" />
              {hasPunchedOut ? 'Punched Out' : 'Punch Out'}
            </button>
          </div>
        }
      />

      {isApprover && (
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('my')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              activeTab === 'my'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              activeTab === 'approvals'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Regularisation Requests
            {pendingApprovals.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeTab === 'approvals'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingApprovals.length}
              </span>
            )}
          </button>
        </div>
      )}

      {isApprover && activeTab === 'approvals' ? (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Staff Regularisation Requests
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Review and approve or reject staff timing corrections
              </p>
            </div>
            <StatusLabel
              label={`${pendingApprovals.length} pending`}
              tone={pendingApprovals.length > 0 ? 'amber' : 'emerald'}
            />
          </div>

          {staffRegularizations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Clock}
                title="No Regularisation Requests"
                description="Requests submitted by staff from their attendance history will appear here."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {staffRegularizations.map((reg) => (
                <div
                  key={reg.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{reg.userName}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {ROLE_LABELS[reg.userRole as UserRole] || reg.userRole}
                      </span>
                      <StatusLabel
                        label={reg.status}
                        tone={
                          reg.status === 'Approved'
                            ? 'emerald'
                            : reg.status === 'Rejected'
                              ? 'rose'
                              : 'amber'
                        }
                      />
                    </div>
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">
                        {formatShortDate(reg.date)}
                      </span>{' '}
                      · {reg.branchName} · Requested:{' '}
                      <span className="font-semibold text-indigo-700">
                        {formatTime12(reg.requestedInTime)} – {formatTime12(reg.requestedOutTime)}
                      </span>{' '}
                      <span className="text-slate-400">
                        (Original: {formatTime12(reg.originalInTime)} –{' '}
                        {reg.originalOutTime ? formatTime12(reg.originalOutTime) : 'Pending'})
                      </span>
                    </p>
                    {reg.reason && <p className="text-xs text-slate-500">Reason: {reg.reason}</p>}
                    {reg.reviewedByName && (
                      <p className="text-[11px] text-slate-500">
                        {reg.status} by {reg.reviewedByName}
                        {reg.reviewNote ? ` · ${reg.reviewNote}` : ''}
                      </p>
                    )}
                  </div>

                  {reg.status === 'Pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewReq(reg);
                          setRejectMode(false);
                          setRejectNote('');
                        }}
                        className={primaryButtonClassName}
                      >
                        Review Request
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Today's Status & Daily Punch Actions */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                    <CalendarCheck2 className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{displayName}</h2>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {ROLE_LABELS[role]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {todayDate ? formatShortDate(todayDate) : 'Today'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasPunchedOut ? (
                    <StatusLabel label="Completed for Today" tone="emerald" />
                  ) : hasPunchedIn ? (
                    <StatusLabel label="Punched In • Present" tone="emerald" />
                  ) : (
                    <StatusLabel label="Not Punched In Yet" tone="amber" />
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                    Any branch QR &amp; campus location
                  </span>
                </div>
              </div>

              {/* Punch In & Punch Out Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 ${
                    hasPunchedIn
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-indigo-200 bg-indigo-50/40'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <LogIn className="h-4 w-4 text-indigo-600" />
                        Punch In
                      </span>
                      {hasPunchedIn ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Recorded
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700">Pending</span>
                      )}
                    </div>

                    {todayRecord ? (
                      <div className="space-y-1 pt-1 text-xs text-slate-700">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <Clock className="h-3.5 w-3.5 text-emerald-600" />
                          {formatTime12(todayRecord.checkInTime)}
                        </p>
                        <p className="flex items-center gap-1.5 text-slate-600">
                          <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                          {todayRecord.branchName}
                        </p>
                      </div>
                    ) : (
                      <p className="pt-1 text-xs text-slate-600">
                        Scan any active branch QR code while on campus to mark your Punch In.
                      </p>
                    )}
                  </div>

                  {!hasPunchedIn && (
                    <button
                      type="button"
                      onClick={() => setScannerMode('punchIn')}
                      className={`${primaryButtonClassName} w-full justify-center`}
                    >
                      <QrCode className="h-4 w-4" />
                      Scan QR to Punch In
                    </button>
                  )}
                </div>

                <div
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 ${
                    hasPunchedOut
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : hasPunchedIn
                        ? 'border-rose-200 bg-rose-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <LogOut className="h-4 w-4 text-rose-600" />
                        Punch Out
                      </span>
                      {hasPunchedOut ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Recorded
                        </span>
                      ) : hasPunchedIn ? (
                        <span className="text-xs font-medium text-rose-700">Ready when leaving</span>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">Punch in first</span>
                      )}
                    </div>

                    {hasPunchedOut && todayRecord?.checkOutTime ? (
                      <div className="space-y-1 pt-1 text-xs text-slate-700">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <Clock className="h-3.5 w-3.5 text-emerald-600" />
                          {formatTime12(todayRecord.checkOutTime)}
                        </p>
                        <p className="flex items-center gap-1.5 text-slate-600">
                          <Building2 className="h-3.5 w-3.5 text-rose-500" />
                          {todayRecord.punchOutBranchName ||
                            (todayRecord.verificationMethod === 'regularized'
                              ? 'Regularised Timing'
                              : todayRecord.branchName)}
                        </p>
                      </div>
                    ) : (
                      <p className="pt-1 text-xs text-slate-600">
                        {hasPunchedIn
                          ? 'Scan any active branch QR code on campus to record your Punch Out.'
                          : 'Complete your Punch In first before punching out for the day.'}
                      </p>
                    )}
                  </div>

                  {!hasPunchedOut && (
                    <button
                      type="button"
                      disabled={!hasPunchedIn}
                      onClick={() => setScannerMode('punchOut')}
                      className={
                        hasPunchedIn
                          ? `${primaryButtonClassName} w-full justify-center`
                          : `${secondaryButtonClassName} w-full justify-center opacity-55 cursor-not-allowed`
                      }
                    >
                      <QrCode className="h-4 w-4" />
                      Scan QR to Punch Out
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Recorded Present Days</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{history.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Punch In</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {todayRecord ? formatTime12(todayRecord.checkInTime) : '—'}
              </p>
              {todayRecord && (
                <p className="mt-0.5 truncate text-xs text-slate-500">{todayRecord.branchName}</p>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Punch Out</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {todayRecord?.checkOutTime ? formatTime12(todayRecord.checkOutTime) : '—'}
              </p>
              {todayRecord?.checkOutTime && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {todayRecord.punchOutBranchName ||
                    (todayRecord.verificationMethod === 'regularized'
                      ? 'Regularised Timing'
                      : todayRecord.branchName)}
                </p>
              )}
            </div>
          </div>

          {/* Clickable History Table / Cards */}
          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h3 className="text-sm font-semibold text-slate-900">Attendance History</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select any entry to view details or request attendance regularisation
              </p>
            </div>

            {loadError && (
              <div className="m-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Loading attendance history...
              </div>
            ) : history.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={QrCode}
                  title="No Attendance Records Yet"
                  description="Tap Punch In above to scan any branch QR code and start your daily attendance log."
                />
              </div>
            ) : (
              <>
                {/* Mobile clickable cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {history.map((item) => {
                    const reg = item.latestRegularization;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenDetail(item.id)}
                        className="w-full space-y-2.5 p-4 text-left hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              {formatShortDate(item.date)}
                            </p>
                            {reg && (
                              <StatusLabel
                                label={
                                  reg.status === 'Pending'
                                    ? 'Reg Pending'
                                    : reg.status === 'Approved'
                                      ? 'Regularised'
                                      : 'Reg Rejected'
                                }
                                tone={
                                  reg.status === 'Approved'
                                    ? 'sky'
                                    : reg.status === 'Rejected'
                                      ? 'rose'
                                      : 'amber'
                                }
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StatusLabel label={item.status} tone="emerald" />
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                          <div className="space-y-0.5">
                            <p className="font-medium text-slate-500">Punch In</p>
                            <p className="font-semibold text-slate-900">
                              {formatTime12(item.checkInTime)}
                            </p>
                            <p className="truncate text-slate-600">{item.branchName}</p>
                          </div>
                          <div className="space-y-0.5">
                            <p className="font-medium text-slate-500">Punch Out</p>
                            <p className="font-semibold text-slate-900">
                              {item.checkOutTime ? formatTime12(item.checkOutTime) : 'Pending'}
                            </p>
                            <p className="truncate text-slate-600">
                              {item.checkOutTime
                                ? item.punchOutBranchName ||
                                  (item.verificationMethod === 'regularized'
                                    ? 'Regularised'
                                    : item.branchName)
                                : '—'}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop clickable table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500">
                        <th className="px-6 py-3 font-medium">Date</th>
                        <th className="px-6 py-3 font-medium">Punch In</th>
                        <th className="px-6 py-3 font-medium">Punch Out</th>
                        <th className="px-6 py-3 font-medium">Regularisation</th>
                        <th className="px-6 py-3 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((item) => {
                        const reg = item.latestRegularization;
                        return (
                          <tr
                            key={item.id}
                            onClick={() => handleOpenDetail(item.id)}
                            className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                          >
                            <td className="px-6 py-3.5 font-medium text-slate-900">
                              {formatShortDate(item.date)}
                            </td>
                            <td className="px-6 py-3.5">
                              <div className="font-semibold text-slate-900">
                                {formatTime12(item.checkInTime)}
                              </div>
                              <div className="text-[11px] text-slate-500">{item.branchName}</div>
                            </td>
                            <td className="px-6 py-3.5">
                              {item.checkOutTime ? (
                                <>
                                  <div className="font-semibold text-slate-900">
                                    {formatTime12(item.checkOutTime)}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {item.punchOutBranchName ||
                                      (item.verificationMethod === 'regularized'
                                        ? 'Regularised Timing'
                                        : item.branchName)}
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400">Pending</span>
                              )}
                            </td>
                            <td className="px-6 py-3.5">
                              {reg ? (
                                <StatusLabel
                                  label={reg.status}
                                  tone={
                                    reg.status === 'Approved'
                                      ? 'sky'
                                      : reg.status === 'Rejected'
                                        ? 'rose'
                                        : 'amber'
                                  }
                                />
                              ) : (
                                <span className="text-slate-400">View / Request</span>
                              )}
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <StatusLabel label={item.status} tone="emerald" />
                                <ChevronRight className="h-4 w-4 text-slate-400" />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Approver Review Modal inside My Attendance */}
      <Modal
        open={Boolean(reviewReq)}
        onClose={() => {
          if (!reviewSubmitting) {
            setReviewReq(null);
            setRejectMode(false);
            setRejectNote('');
          }
        }}
        title="Attendance Regularisation Request"
        maxWidth="max-w-lg"
      >
        {reviewReq && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <StatusLabel label={reviewReq.status} tone="amber" />
              <span className="font-semibold text-slate-700">
                {formatShortDate(reviewReq.date)}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-500 block">Staff</span>
                <strong className="text-slate-900">{reviewReq.userName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Branch</span>
                <strong className="text-slate-900">{reviewReq.branchName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Original Timing</span>
                <strong className="text-slate-900">
                  {formatTime12(reviewReq.originalInTime)} –{' '}
                  {reviewReq.originalOutTime ? formatTime12(reviewReq.originalOutTime) : 'Pending'}
                </strong>
              </div>
              <div>
                <span className="text-indigo-700 block font-medium">Requested Timing</span>
                <strong className="text-indigo-950">
                  {formatTime12(reviewReq.requestedInTime)} –{' '}
                  {formatTime12(reviewReq.requestedOutTime)}
                </strong>
              </div>
            </div>

            {reviewReq.reason && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                <span className="block font-semibold text-amber-900 mb-1">Reason</span>
                <p className="text-slate-800">{reviewReq.reason}</p>
              </div>
            )}

            {rejectMode ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <FieldLabel label="Reason for Rejection" required />
                  <textarea
                    rows={3}
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="Enter reason for rejecting this regularisation request..."
                    className={`${inputClassName} h-auto py-2.5`}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={reviewSubmitting}
                    onClick={() => {
                      setRejectMode(false);
                      setRejectNote('');
                    }}
                    className={secondaryButtonClassName}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={reviewSubmitting || !rejectNote.trim()}
                    onClick={() => void handleDecideReview('Rejected')}
                    className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BE123C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#9F1239] disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    {reviewSubmitting ? 'Rejecting...' : 'Confirm Reject'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  onClick={() => setRejectMode(true)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-[13px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  onClick={() => void handleDecideReview('Approved')}
                  className={primaryButtonClassName}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {reviewSubmitting ? 'Approving...' : 'Approve'}
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <StaffQrScannerModal
        open={scannerMode !== null}
        mode={scannerMode ?? 'punchIn'}
        onClose={() => setScannerMode(null)}
        onVerifiedPunch={handleVerifiedPunch}
      />

      <LocationPermissionModal
        open={geoModalOpen}
        permissionState={geoPermission}
        purposeText="Allow location access so the system can verify your live campus location when you scan an Attendance QR code."
        onClose={() => setGeoModalOpen(false)}
        onGranted={() => {
          setGeoPermission('granted');
          setGeoModalOpen(false);
          showToast('Location permission enabled for attendance check-in');
        }}
        onPermissionDenied={() => setGeoPermission('denied')}
      />
    </div>
  );
};
