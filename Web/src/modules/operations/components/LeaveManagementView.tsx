import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  isSuperOrAdminRole,
  LeaveDurationType,
  ROLE_LABELS,
  StaffLeaveAllotmentResponse,
  StaffLeaveRequestItem,
  STANDARD_LEAVE_TYPES,
  UserRole,
} from '../../../shared/types/erp';
import {formatLeaveDays, LeaveTrackingDetails} from './StaffLeaveAllotmentCard';
import {formatShortDate, TODAY_ISO} from '../../../shared/utils/formatters';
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

const LEAVE_TYPES: string[] = [...STANDARD_LEAVE_TYPES];

const DURATION_OPTIONS: {value: LeaveDurationType; label: string; hint: string}[] = [
  {value: 'Full Day', label: 'Full Day', hint: '1+ day'},
  {value: 'First Half', label: 'First Half', hint: '0.5 day'},
  {value: 'Second Half', label: 'Second Half', hint: '0.5 day'},
];

function normalizeApplicantRoleKey(rawRole: string, designation = ''): string {
  const lower = String(rawRole || designation || '').trim().toLowerCase();
  if (lower === 'super_admin' || lower === 'super admin') return 'super_admin';
  if (lower === 'vice_principal' || lower.includes('vice principal')) return 'vice_principal';
  if (lower === 'principal' || lower.includes('principal')) return 'principal';
  if (lower === 'admin' || lower === 'administrator') return 'admin';
  if (lower === 'branch_head' || lower.includes('branch head')) return 'branch_head';
  return 'teacher';
}

function getLeaveApprovalMeta(
  item: StaffLeaveRequestItem,
  viewerRole: UserRole,
  viewerBranchHeadBranchId: string,
  isSelf: boolean,
): {canDecide: boolean; requiredLabel: string} {
  const applicantKey = normalizeApplicantRoleKey(item.applicantRole, item.designation);
  if (isSelf) {
    return {canDecide: false, requiredLabel: 'Awaiting Approval'};
  }
  if (applicantKey === 'principal') {
    return {
      canDecide: viewerRole === 'super_admin',
      requiredLabel: 'Super Admin Approval',
    };
  }
  if (applicantKey === 'admin' || applicantKey === 'vice_principal') {
    return {
      canDecide: viewerRole === 'super_admin' || viewerRole === 'principal',
      requiredLabel: 'Principal / Super Admin',
    };
  }
  if (applicantKey === 'super_admin') {
    return {
      canDecide: viewerRole === 'super_admin',
      requiredLabel: 'Super Admin Approval',
    };
  }
  if (applicantKey === 'branch_head') {
    return {
      canDecide: isSuperOrAdminRole(viewerRole),
      requiredLabel: 'Admin / Principal Approval',
    };
  }
  return {
    canDecide:
      isSuperOrAdminRole(viewerRole) ||
      (viewerRole === 'branch_head' && item.branchId === viewerBranchHeadBranchId),
    requiredLabel: 'Branch / Admin Approval',
  };
}

export const LeaveManagementView: React.FC = () => {
  const {
    role,
    profile,
    branches,
    selectedBranchId,
    branchHeadBranchId,
    viewingSession,
    refreshData,
    showToast,
  } = useERP();

  const isOwner = role === 'owner';
  const isAdminTier = isSuperOrAdminRole(role);
  const canApprove = !isOwner && (isAdminTier || role === 'branch_head');
  const canApplyLeave = !isOwner && role !== 'super_admin' && role !== 'parent';
  const currentUserName = profile?.displayName || ROLE_LABELS[role];
  const currentUserId = profile?.id || `demo-${role}`;

  const [requests, setRequests] = useState<StaffLeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [myAllotmentData, setMyAllotmentData] = useState<StaffLeaveAllotmentResponse | null>(null);
  const [allotmentLoading, setAllotmentLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'mine'>(
    canApprove ? 'all' : 'mine',
  );
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Apply modal state
  const [applyOpen, setApplyOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<StaffLeaveRequestItem['leaveType']>('Casual Leave');
  const [durationType, setDurationType] = useState<LeaveDurationType>('Full Day');
  const [startDate, setStartDate] = useState<string>(TODAY_ISO);
  const [endDate, setEndDate] = useState<string>(TODAY_ISO);
  const [reason, setReason] = useState<string>('');
  const [submittingApply, setSubmittingApply] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  // Review modal state
  const [reviewItem, setReviewItem] = useState<StaffLeaveRequestItem | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{requests: StaffLeaveRequestItem[]}>('/operations/leaves');
      setRequests(res.requests || []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load leave requests right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMyAllotments = useCallback(async () => {
    if (!canApplyLeave) {
      setMyAllotmentData(null);
      return;
    }
    setAllotmentLoading(true);
    try {
      const res = await apiRequest<StaffLeaveAllotmentResponse>(
        '/operations/leaves/allotments/me',
      );
      setMyAllotmentData(res);
    } catch {
      // Keep UI functional even if allotment fetch fails silently
    } finally {
      setAllotmentLoading(false);
    }
  }, [canApplyLeave]);

  useEffect(() => {
    void fetchLeaves();
  }, [fetchLeaves, role, viewingSession]);

  useEffect(() => {
    void fetchMyAllotments();
  }, [fetchMyAllotments, role, viewingSession]);

  useEffect(() => {
    if (!canApprove) {
      setActiveTab('mine');
    } else if (!canApplyLeave && activeTab === 'mine') {
      setActiveTab('all');
    }
  }, [canApprove, canApplyLeave, activeTab]);

  const effectiveNavBranch =
    role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const isOwnLeave = useCallback(
    (item: StaffLeaveRequestItem) =>
      item.userId === currentUserId ||
      item.applicantName.trim().toLowerCase() === currentUserName.trim().toLowerCase(),
    [currentUserId, currentUserName],
  );

  const scopedRequests = useMemo(() => {
    return requests.filter((item) => {
      if (effectiveNavBranch !== 'ALL' && item.branchId !== effectiveNavBranch) {
        return false;
      }
      if (isAdminTier && branchFilter !== 'ALL' && item.branchId !== branchFilter) {
        return false;
      }
      if (activeTab === 'pending' && item.status !== 'Pending') {
        return false;
      }
      if (activeTab === 'mine' && !isOwnLeave(item)) {
        return false;
      }
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [
    requests,
    effectiveNavBranch,
    isAdminTier,
    branchFilter,
    activeTab,
    isOwnLeave,
    statusFilter,
  ]);

  const pendingCount = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'Pending' &&
          (effectiveNavBranch === 'ALL' || r.branchId === effectiveNavBranch),
      ).length,
    [requests, effectiveNavBranch],
  );

  const approvedCount = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'Approved' &&
          (effectiveNavBranch === 'ALL' || r.branchId === effectiveNavBranch),
      ).length,
    [requests, effectiveNavBranch],
  );

  const myRequestsCount = useMemo(
    () => requests.filter((r) => isOwnLeave(r)).length,
    [requests, isOwnLeave],
  );

  const isHalfDaySelected = durationType === 'First Half' || durationType === 'Second Half';

  const computedDays = useMemo(() => {
    if (isHalfDaySelected) return 0.5;
    if (!startDate || !endDate || endDate < startDate) return 0;
    const diff = Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) + 1;
    return Math.max(1, diff);
  }, [isHalfDaySelected, startDate, endDate]);

  const paidLeaveAllotment = myAllotmentData?.allotment || null;

  const openApplyModal = () => {
    setLeaveType('Paid Leave');
    setDurationType('Full Day');
    setStartDate(TODAY_ISO);
    setEndDate(TODAY_ISO);
    setReason('');
    setApplyError(null);
    setApplyOpen(true);
  };

  const handleSubmitApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingApply) return;
    setApplyError(null);
    const effectiveEndDate = isHalfDaySelected ? startDate : endDate;
    if (!startDate || !effectiveEndDate) {
      setApplyError('Select start and end dates.');
      return;
    }
    if (effectiveEndDate < startDate) {
      setApplyError('End date must be on or after the start date.');
      return;
    }
    if (reason.trim().length < 3) {
      setApplyError('Please enter a brief reason for leave.');
      return;
    }

    setSubmittingApply(true);
    try {
      await apiRequest<{leaveRequest: StaffLeaveRequestItem; auditLog?: AuditLog}>(
        '/operations/leaves',
        {
          method: 'POST',
          body: JSON.stringify({
            branchId: effectiveNavBranch !== 'ALL' ? effectiveNavBranch : undefined,
            leaveType,
            durationType,
            startDate,
            endDate: effectiveEndDate,
            reason: reason.trim(),
          }),
        },
      );
      setApplyOpen(false);
      showToast('Leave request submitted');
      await Promise.all([fetchLeaves(), fetchMyAllotments()]);
      void refreshData();
    } catch (err) {
      setApplyError(
        err instanceof Error ? err.message : 'Could not submit leave request.',
      );
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewItem || submittingReview) return;
    setSubmittingReview(true);
    try {
      await apiRequest<{leaveRequest: StaffLeaveRequestItem; auditLog?: AuditLog}>(
        `/operations/leaves/${reviewItem.id}/decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision,
            reviewNote: reviewNote.trim(),
          }),
        },
      );
      setReviewItem(null);
      setRejectMode(false);
      setReviewNote('');
      showToast(`Leave request ${decision.toLowerCase()}`);
      await Promise.all([fetchLeaves(), fetchMyAllotments()]);
      void refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update leave request');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCancelLeave = async (item: StaffLeaveRequestItem) => {
    if (!window.confirm('Cancel this pending leave request?')) return;
    try {
      await apiRequest<{leaveRequest: StaffLeaveRequestItem}>(
        `/operations/leaves/${item.id}/cancel`,
        {method: 'PATCH'},
      );
      showToast('Leave request cancelled');
      await Promise.all([fetchLeaves(), fetchMyAllotments()]);
      void refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel leave request');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Leave Management"
        subtitle={
          canApplyLeave
            ? 'Apply for leave, track leave status, and manage approvals'
            : 'Review and manage staff leave requests across branches'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loading || allotmentLoading}
              onClick={() => {
                void fetchLeaves();
                void fetchMyAllotments();
              }}
              className={secondaryButtonClassName}
            >
              <RefreshCw
                className={`w-4 h-4 text-[#6D28D9] ${
                  loading || allotmentLoading ? 'animate-spin' : ''
                }`}
              />
              <span>Refresh</span>
            </button>
            {canApplyLeave && (
              <button
                type="button"
                onClick={openApplyModal}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Apply for Leave</span>
              </button>
            )}
          </div>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          tone="amber"
          icon={Clock}
          label="Pending Leaves"
          value={pendingCount}
          subtitle="Awaiting approval"
          compact
        />
        <KpiCard
          tone="emerald"
          icon={CheckCircle2}
          label="Approved Leaves"
          value={approvedCount}
          subtitle="Confirmed time off"
          compact
        />
        {canApplyLeave ? (
          <KpiCard
            tone="lavender"
            icon={CalendarOff}
            label="My Requests"
            value={myRequestsCount}
            subtitle="Submitted by you"
            compact
          />
        ) : (
          <KpiCard
            tone="lavender"
            icon={CalendarOff}
            label="Total Leave Requests"
            value={requests.length}
            subtitle="Across branches"
            compact
          />
        )}
      </div>

      {/* My Paid Leave Balance (visible to staff with app access) */}
      {canApplyLeave && myAllotmentData && myAllotmentData.hasAppAccess && (
        paidLeaveAllotment ? (
          <div className="luxury-card rounded-3xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF8FF] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">My Paid Leave Balance</h2>
                    <StatusLabel
                      label={paidLeaveAllotment.period === 'monthly' ? 'Monthly' : 'Yearly'}
                      tone={paidLeaveAllotment.period === 'monthly' ? 'sky' : 'lavender'}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    {paidLeaveAllotment.periodLabel} · Allotted by Owner
                  </p>
                </div>
              </div>
              <StatusLabel
                label={`${formatLeaveDays(paidLeaveAllotment.remainingDays)} remaining`}
                tone={paidLeaveAllotment.remainingDays < 0 ? 'rose' : 'emerald'}
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] px-3.5 py-2.5">
                  <span className="text-[11px] text-slate-500 block">
                    Allotted ({paidLeaveAllotment.period === 'monthly' ? 'Monthly' : 'Yearly'})
                  </span>
                  <strong className="text-base font-bold text-slate-900">
                    {formatLeaveDays(paidLeaveAllotment.allottedDays)}
                  </strong>
                  <span className="text-[11px] text-slate-400 ml-1">
                    {paidLeaveAllotment.period === 'monthly' ? 'days/mo' : 'days/yr'}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#EFF6FF]/70 border border-[#BFDBFE] px-3.5 py-2.5">
                  <span className="text-[11px] text-[#1D4ED8] block">Used</span>
                  <strong className="text-base font-bold text-[#1D4ED8]">
                    {formatLeaveDays(paidLeaveAllotment.usedDays)}
                  </strong>
                  <span className="text-[11px] text-slate-500 ml-1">days</span>
                </div>
                <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] px-3.5 py-2.5">
                  <span className="text-[11px] text-[#B45309] block">Pending</span>
                  <strong className="text-base font-bold text-[#B45309]">
                    {formatLeaveDays(paidLeaveAllotment.pendingDays)}
                  </strong>
                  <span className="text-[11px] text-slate-500 ml-1">days</span>
                </div>
                <div
                  className={`rounded-2xl border px-3.5 py-2.5 ${
                    paidLeaveAllotment.remainingDays < 0
                      ? 'bg-[#FFF1F3] border-[#FECDD6]'
                      : 'bg-[#ECFDF5] border-[#A7F3D0]'
                  }`}
                >
                  <span
                    className={`text-[11px] block ${
                      paidLeaveAllotment.remainingDays < 0
                        ? 'text-[#BE123C]'
                        : 'text-[#047857]'
                    }`}
                  >
                    Remaining
                  </span>
                  <strong
                    className={`text-base font-bold ${
                      paidLeaveAllotment.remainingDays < 0
                        ? 'text-[#BE123C]'
                        : 'text-[#047857]'
                    }`}
                  >
                    {formatLeaveDays(paidLeaveAllotment.remainingDays)}
                  </strong>
                  <span className="text-[11px] text-slate-500 ml-1">days</span>
                </div>
              </div>

              {(() => {
                const pct =
                  paidLeaveAllotment.allottedDays > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (paidLeaveAllotment.usedDays / paidLeaveAllotment.allottedDays) * 100,
                        ),
                      )
                    : paidLeaveAllotment.usedDays > 0
                      ? 100
                      : 0;
                return (
                  <div className="h-2 rounded-full bg-[#EFEBF5] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        paidLeaveAllotment.remainingDays < 0
                          ? 'bg-[#E11D48]'
                          : pct >= 80
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#10B981]'
                      }`}
                      style={{width: `${pct}%`}}
                    />
                  </div>
                );
              })()}

              {paidLeaveAllotment.note && (
                <p className="text-[11px] text-slate-500 italic">{paidLeaveAllotment.note}</p>
              )}

              <LeaveTrackingDetails data={myAllotmentData} defaultOpen />
            </div>
          </div>
        ) : myAllotmentData.staffId ? (
          <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF8FF] px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-[#6D28D9] shrink-0" />
            <span>
              No paid leave allotment has been assigned by the Owner for session{' '}
              <strong>{myAllotmentData.academicYear}</strong> yet. Your paid leave balance will appear here once updated.
            </span>
          </div>
        ) : null
      )}

      {/* Tabs & Filters */}
      <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {canApprove && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  activeTab === 'all'
                    ? 'bg-[#6D28D9] text-white shadow-2xs'
                    : 'bg-[#FAF9FC] text-slate-600 hover:text-slate-900'
                }`}
              >
                All Requests
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  activeTab === 'pending'
                    ? 'bg-[#6D28D9] text-white shadow-2xs'
                    : 'bg-[#FAF9FC] text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Pending Approvals</span>
                {pendingCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      activeTab === 'pending'
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            </>
          )}
          {canApplyLeave && (
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                activeTab === 'mine'
                  ? 'bg-[#6D28D9] text-white shadow-2xs'
                  : 'bg-[#FAF9FC] text-slate-600 hover:text-slate-900'
              }`}
            >
              My Leaves
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdminTier && effectiveNavBranch === 'ALL' && (
            <div className="w-52">
              <PastelSelect
                ariaLabel="Filter by branch"
                value={branchFilter}
                onChange={setBranchFilter}
                size="sm"
                tone="lavender"
                icon={Building2}
                options={[
                  {value: 'ALL', label: 'All Branches'},
                  ...branches.map((b) => ({value: b.id, label: b.name})),
                ]}
              />
            </div>
          )}
          <div className="w-40">
            <PastelSelect
              ariaLabel="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              size="sm"
              options={[
                {value: 'ALL', label: 'All Statuses'},
                {value: 'Pending', label: 'Pending'},
                {value: 'Approved', label: 'Approved'},
                {value: 'Rejected', label: 'Rejected'},
                {value: 'Cancelled', label: 'Cancelled'},
              ]}
            />
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {loadError}
        </div>
      )}

      {/* Requests Table / Mobile Cards */}
      <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading leave requests...
          </div>
        ) : scopedRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={CalendarOff}
              title="No Leave Requests Found"
              description={
                canApplyLeave
                  ? 'Click Apply for Leave above to submit a leave application.'
                  : 'No leave requests match the selected filters right now.'
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[#EFEBF5] md:hidden">
              {scopedRequests.map((item) => {
                const own = isOwnLeave(item);
                const approvalMeta = getLeaveApprovalMeta(
                  item,
                  role,
                  branchHeadBranchId,
                  own,
                );
                const canDecide = item.status === 'Pending' && approvalMeta.canDecide;
                const canCancel = item.status === 'Pending' && (own || role === 'super_admin');

                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.applicantName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.designation ||
                            ROLE_LABELS[item.applicantRole as UserRole] ||
                            item.applicantRole}{' '}
                          · {item.branchName}
                        </p>
                      </div>
                      <StatusLabel label={item.status} tone={getToneForStatus(item.status)} />
                    </div>

                    <div className="rounded-xl bg-[#FAF9FC] border border-[#EFEBF5] p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#6D28D9]">
                          {item.leaveType}
                          {item.durationType && item.durationType !== 'Full Day'
                            ? ` · ${item.durationType}`
                            : ''}
                        </span>
                        <span className="font-medium text-slate-700">
                          {item.daysCount} {item.daysCount === 1 || item.daysCount === 0.5 ? 'day' : 'days'}
                        </span>
                      </div>
                      <p className="text-slate-700">
                        {formatShortDate(item.startDate)}
                        {item.endDate !== item.startDate
                          ? ` – ${formatShortDate(item.endDate)}`
                          : ''}
                      </p>
                      <p className="text-slate-600">{item.reason}</p>
                      {item.reviewedByName && (
                        <p className="text-[11px] text-slate-500 pt-1">
                          {item.status} by {item.reviewedByName}
                          {item.reviewNote ? ` · ${item.reviewNote}` : ''}
                        </p>
                      )}
                    </div>

                    {(item.status === 'Pending') && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {!canDecide && !own && (
                          <StatusLabel label={approvalMeta.requiredLabel} tone="amber" />
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => void handleCancelLeave(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#EAE6F0] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Withdraw</span>
                          </button>
                        )}
                        {canDecide && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewItem(item);
                              setRejectMode(false);
                              setReviewNote('');
                            }}
                            className={primaryButtonClassName}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Review</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EFEBF5] bg-[#FAF9FC] text-slate-500">
                    <th className="px-5 py-3.5 font-medium">Staff</th>
                    <th className="px-5 py-3.5 font-medium">Branch</th>
                    <th className="px-5 py-3.5 font-medium">Leave Type &amp; Dates</th>
                    <th className="px-5 py-3.5 font-medium">Reason</th>
                    <th className="px-5 py-3.5 font-medium">Status</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBF5]">
                  {scopedRequests.map((item) => {
                    const own = isOwnLeave(item);
                    const approvalMeta = getLeaveApprovalMeta(
                      item,
                      role,
                      branchHeadBranchId,
                      own,
                    );
                    const canDecide = item.status === 'Pending' && approvalMeta.canDecide;
                    const canCancel = item.status === 'Pending' && (own || role === 'super_admin');

                    return (
                      <tr key={item.id} className="hover:bg-[#FAF9FC]/70">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {item.applicantName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.designation ||
                              ROLE_LABELS[item.applicantRole as UserRole] ||
                              item.applicantRole}
                            {item.employeeCode ? ` · ${item.employeeCode}` : ''}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">{item.branchName}</td>
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#6D28D9]">
                            {item.leaveType}
                            {item.durationType && item.durationType !== 'Full Day' && (
                              <span className="ml-1.5 rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                                {item.durationType}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                            <CalendarDays className="w-3 h-3 text-slate-400" />
                            <span>
                              {formatShortDate(item.startDate)}
                              {item.endDate !== item.startDate
                                ? ` – ${formatShortDate(item.endDate)}`
                                : ''}{' '}
                              ({item.daysCount}{' '}
                              {item.daysCount === 1 || item.daysCount === 0.5 ? 'day' : 'days'})
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 max-w-xs">
                          <p className="text-slate-700 line-clamp-2">{item.reason}</p>
                          {item.reviewedByName && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {item.status} by {item.reviewedByName}
                              {item.reviewNote ? ` · ${item.reviewNote}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusLabel
                            label={item.status}
                            tone={getToneForStatus(item.status)}
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {item.status === 'Pending' && !canDecide && !own && (
                              <StatusLabel label={approvalMeta.requiredLabel} tone="amber" />
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => void handleCancelLeave(item)}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#EAE6F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Withdraw
                              </button>
                            )}
                            {canDecide && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewItem(item);
                                  setRejectMode(false);
                                  setReviewNote('');
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5B21B6]"
                              >
                                Review
                              </button>
                            )}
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

      {/* Apply for Leave Modal */}
      <Modal
        open={applyOpen}
        onClose={() => !submittingApply && setApplyOpen(false)}
        title="Apply for Leave"
        subtitle="Submit a leave request with dates and reason"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitApply} className="space-y-4">
          {applyError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {applyError}
            </div>
          )}

          <div className="rounded-xl border border-[#EAE6F0] bg-[#FAF9FC] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
            <span className="text-slate-500">Applying as</span>
            <span className="font-semibold text-slate-900">
              {currentUserName} ({ROLE_LABELS[role]})
            </span>
          </div>

          <div>
            <FieldLabel label="Leave Type" required />
            <PastelSelect
              ariaLabel="Leave Type"
              value={leaveType}
              onChange={(v) => {
                const nextType = v as StaffLeaveRequestItem['leaveType'];
                setLeaveType(nextType);
                if (nextType === 'Half-Day Leave' && durationType === 'Full Day') {
                  setDurationType('First Half');
                  setEndDate(startDate);
                }
              }}
              tone="peach"
              options={LEAVE_TYPES.map((t) => ({value: t, label: t}))}
            />
            {paidLeaveAllotment && (
              <div className="mt-2 rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span className="text-slate-600">
                  Paid Leave ({paidLeaveAllotment.period === 'monthly' ? 'Monthly' : 'Yearly'}):{' '}
                  <strong>{formatLeaveDays(paidLeaveAllotment.allottedDays)}</strong> allotted ·{' '}
                  <strong>{formatLeaveDays(paidLeaveAllotment.usedDays)}</strong> used
                  {paidLeaveAllotment.pendingDays > 0
                    ? ` · ${formatLeaveDays(paidLeaveAllotment.pendingDays)} pending`
                    : ''}
                </span>
                <span
                  className={`font-bold ${
                    paidLeaveAllotment.remainingDays < 0
                      ? 'text-[#BE123C]'
                      : 'text-[#047857]'
                  }`}
                >
                  Remaining: {formatLeaveDays(paidLeaveAllotment.remainingDays)} day(s)
                </span>
              </div>
            )}
          </div>

          <div>
            <FieldLabel label="Leave Duration" required />
            <div className="grid grid-cols-3 gap-2">
              {DURATION_OPTIONS.map((opt) => {
                const disabledOpt =
                  leaveType === 'Half-Day Leave' && opt.value === 'Full Day';
                const active = durationType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabledOpt}
                    onClick={() => {
                      setDurationType(opt.value);
                      if (opt.value !== 'Full Day') {
                        setEndDate(startDate);
                      }
                    }}
                    className={`rounded-xl border px-3 py-2 text-left transition-all ${
                      disabledOpt
                        ? 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
                        : active
                          ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#4C1D95] shadow-2xs'
                          : 'border-[#EAE6F0] bg-white text-slate-700 hover:border-[#DDD6FE]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{opt.label}</span>
                    <span className="block text-[10.5px] opacity-75">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label={isHalfDaySelected ? 'Leave Date' : 'From Date'} required />
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (isHalfDaySelected || endDate < val) setEndDate(val);
                }}
                className={inputClassName}
              />
            </div>
            {!isHalfDaySelected && (
              <div>
                <FieldLabel label="To Date" required />
                <input
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={inputClassName}
                />
              </div>
            )}
          </div>

          {computedDays > 0 && (
            <div className="space-y-2">
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-3.5 py-2 text-xs font-medium text-[#5B21B6]">
                Total Leave Duration: <strong>{computedDays}</strong>{' '}
                {computedDays === 1 || computedDays === 0.5 ? 'day' : 'days'} ({durationType})
              </div>
              {paidLeaveAllotment && computedDays > paidLeaveAllotment.remainingDays && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2 text-xs font-medium text-[#92400E] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Exceeds your remaining {paidLeaveAllotment.period === 'monthly' ? 'monthly' : 'yearly'} paid leave balance by{' '}
                    <strong>
                      {formatLeaveDays(computedDays - Math.max(0, paidLeaveAllotment.remainingDays))}
                    </strong>{' '}
                    day(s).
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <FieldLabel label="Reason" required />
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Write the reason for your leave request..."
              className={`${inputClassName} h-auto py-2.5`}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
            <button
              type="button"
              disabled={submittingApply}
              onClick={() => setApplyOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={submittingApply} className={primaryButtonClassName}>
              <CheckCircle2 className="w-4 h-4" />
              <span>{submittingApply ? 'Submitting...' : 'Submit Request'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Approve / Reject Leave Modal */}
      <Modal
        open={Boolean(reviewItem)}
        onClose={() => {
          if (!submittingReview) {
            setReviewItem(null);
            setRejectMode(false);
            setReviewNote('');
          }
        }}
        title="Review Leave Request"
        maxWidth="max-w-lg"
      >
        {reviewItem && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusLabel label={reviewItem.leaveType} tone="peach" />
                {reviewItem.durationType && reviewItem.durationType !== 'Full Day' && (
                  <StatusLabel label={reviewItem.durationType} tone="lavender" />
                )}
              </div>
              <span className="font-semibold text-slate-700">
                {reviewItem.daysCount}{' '}
                {reviewItem.daysCount === 1 || reviewItem.daysCount === 0.5 ? 'day' : 'days'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-4 grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-500 block">Staff</span>
                <strong className="text-slate-900">{reviewItem.applicantName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Branch</span>
                <strong className="text-slate-900">{reviewItem.branchName}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500 block">Leave Dates</span>
                <strong className="text-slate-900">
                  {formatShortDate(reviewItem.startDate)}
                  {reviewItem.endDate !== reviewItem.startDate
                    ? ` – ${formatShortDate(reviewItem.endDate)}`
                    : ''}
                </strong>
              </div>
            </div>

            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] p-3.5">
              <span className="block font-semibold text-[#B45309] mb-1">Reason</span>
              <p className="text-slate-800">{reviewItem.reason}</p>
            </div>

            {rejectMode ? (
              <div className="space-y-3 pt-2 border-t border-[#EFEBF5]">
                <div>
                  <FieldLabel label="Rejection Note" required />
                  <textarea
                    rows={3}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Provide reason for rejecting this leave..."
                    className={`${inputClassName} h-auto py-2.5`}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => {
                      setRejectMode(false);
                      setReviewNote('');
                    }}
                    className={secondaryButtonClassName}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview || !reviewNote.trim()}
                    onClick={() => void handleDecision('Rejected')}
                    className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BE123C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#9F1239] disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{submittingReview ? 'Rejecting...' : 'Confirm Reject'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={() => setRejectMode(true)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-[13px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={() => void handleDecision('Approved')}
                  className={primaryButtonClassName}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingReview ? 'Approving...' : 'Approve'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
