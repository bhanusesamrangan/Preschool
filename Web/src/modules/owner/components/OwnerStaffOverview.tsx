import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Building2,
  CalendarOff,
  CheckCircle2,
  Landmark,
  Search,
  ShieldCheck,
  UserCheck,
  UsersRound,
  XCircle,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AuditLog,
  StaffLeaveRequestItem,
  StaffType,
} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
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
import {
  OwnerStaffDetailView,
  StaffAttendanceLogRow,
} from './OwnerStaffDetailView';

export type OwnerStaffTab = 'directory' | 'leaves';

export const OwnerStaffOverview: React.FC<{
  selectedStaffId?: string | null;
  onSelectStaff?: (staffId: string) => void;
  onCloseStaff?: () => void;
  activeTab?: OwnerStaffTab;
  onChangeTab?: (tab: OwnerStaffTab) => void;
}> = ({selectedStaffId, onSelectStaff, onCloseStaff, activeTab, onChangeTab}) => {
  const {
    selectedBranchId,
    branches,
    staff,
    getBranchName,
    refreshData,
    showToast,
  } = useERP();

  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeStaffId = selectedStaffId !== undefined ? selectedStaffId : localSelectedId;
  const activeStaff = useMemo(
    () => staff.find((s) => s.id === activeStaffId) || null,
    [staff, activeStaffId],
  );

  const openStaffDetail = (id: string) => {
    if (onSelectStaff) {
      onSelectStaff(id);
    } else {
      setLocalSelectedId(id);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  const closeStaffDetail = () => {
    if (onCloseStaff) {
      onCloseStaff();
    } else {
      setLocalSelectedId(null);
    }
  };

  const [localTab, setLocalTab] = useState<OwnerStaffTab>('directory');
  const tab: OwnerStaffTab = activeTab ?? localTab;
  const setTab = (next: OwnerStaffTab) => {
    if (onChangeTab) {
      onChangeTab(next);
    } else {
      setLocalTab(next);
    }
  };

  // Directory filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StaffType>('ALL');
  const [accessFilter, setAccessFilter] = useState<'ALL' | 'ON' | 'OFF'>('ALL');

  // Leave requests
  const [leaveRequests, setLeaveRequests] = useState<StaffLeaveRequestItem[]>([]);
  const [leavesLoading, setLeavesLoading] = useState(true);
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<
    'ALL' | 'Pending' | 'Approved' | 'Rejected'
  >('Pending');

  // Today punches (for live KPIs)
  const [todayLogs, setTodayLogs] = useState<StaffAttendanceLogRow[]>([]);

  // Leave Review Modal
  const [reviewItem, setReviewItem] = useState<StaffLeaveRequestItem | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLeaves = useCallback(async () => {
    setLeavesLoading(true);
    try {
      const res = await apiRequest<{requests: StaffLeaveRequestItem[]}>('/operations/leaves');
      setLeaveRequests(res.requests || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load leave requests');
    } finally {
      setLeavesLoading(false);
    }
  }, [showToast]);

  const loadTodayAttendance = useCallback(async () => {
    try {
      const qs =
        selectedBranchId && selectedBranchId !== 'ALL'
          ? `?branchId=${encodeURIComponent(selectedBranchId)}`
          : '';
      const res = await apiRequest<{today: string; records: StaffAttendanceLogRow[]}>(
        `/attendance/staff/today${qs}`,
      );
      setTodayLogs(res.records || []);
    } catch {
      // Ignore silent KPI fetch error
    }
  }, [selectedBranchId]);

  useEffect(() => {
    void loadLeaves();
  }, [loadLeaves]);

  useEffect(() => {
    void loadTodayAttendance();
  }, [loadTodayAttendance]);

  const scopedStaff = useMemo(
    () =>
      staff.filter((s) => selectedBranchId === 'ALL' || s.branchId === selectedBranchId),
    [staff, selectedBranchId],
  );

  const todayPunchByStaffId = useMemo(() => {
    const map = new Map<string, StaffAttendanceLogRow>();
    for (const log of todayLogs) {
      if (log.staffId) map.set(log.staffId, log);
    }
    return map;
  }, [todayLogs]);

  const todayPunchByName = useMemo(() => {
    const map = new Map<string, StaffAttendanceLogRow>();
    for (const log of todayLogs) {
      map.set(log.userName.trim().toLowerCase(), log);
    }
    return map;
  }, [todayLogs]);

  const getEffectiveTodayStatus = useCallback(
    (s: (typeof scopedStaff)[number]) =>
      todayPunchByStaffId.has(s.id) || todayPunchByName.has(s.name.trim().toLowerCase())
        ? 'Present'
        : s.todayStatus,
    [todayPunchByStaffId, todayPunchByName],
  );

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedStaff.filter((s) => {
      const stType: StaffType = s.staffType === 'non_teaching' ? 'non_teaching' : 'teaching';
      if (typeFilter !== 'ALL' && stType !== typeFilter) return false;
      const appOn = s.hasAppAccess !== false;
      if (accessFilter === 'ON' && !appOn) return false;
      if (accessFilter === 'OFF' && appOn) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        s.phone.includes(q)
      );
    });
  }, [scopedStaff, search, typeFilter, accessFilter]);

  const teachingCount = scopedStaff.filter((s) => s.staffType !== 'non_teaching').length;
  const nonTeachingCount = scopedStaff.filter((s) => s.staffType === 'non_teaching').length;
  const appAccessOnCount = scopedStaff.filter((s) => s.hasAppAccess !== false).length;
  const bankReadyCount = scopedStaff.filter(
    (s) =>
      s.bankDetails?.accountHolderName &&
      s.bankDetails?.bankName &&
      s.bankDetails?.accountNumber &&
      s.bankDetails?.ifscCode,
  ).length;
  const presentToday = scopedStaff.filter((s) => getEffectiveTodayStatus(s) === 'Present').length;
  const absentOrLeave = scopedStaff.filter((s) => {
    const st = getEffectiveTodayStatus(s);
    return st === 'Absent' || st === 'On Leave';
  }).length;

  const scopedLeaves = useMemo(
    () =>
      leaveRequests.filter(
        (r) => selectedBranchId === 'ALL' || r.branchId === selectedBranchId,
      ),
    [leaveRequests, selectedBranchId],
  );
  const pendingLeavesCount = scopedLeaves.filter((r) => r.status === 'Pending').length;
  const filteredLeaves = useMemo(
    () =>
      scopedLeaves.filter(
        (r) => leaveStatusFilter === 'ALL' || r.status === leaveStatusFilter,
      ),
    [scopedLeaves, leaveStatusFilter],
  );

  const handleConfirmDecision = async (e: React.FormEvent) => {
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
      await Promise.all([loadLeaves(), refreshData()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update leave request');
    } finally {
      setSubmitting(false);
    }
  };

  if (activeStaff) {
    return (
      <OwnerStaffDetailView
        staff={activeStaff}
        onBack={closeStaffDetail}
        leaveRequests={leaveRequests}
        onRefreshLeaves={loadLeaves}
      />
    );
  }

  const visibleBranches = branches.filter(
    (b) => selectedBranchId === 'ALL' || b.id === selectedBranchId,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Owner Overview · Staff, Attendance & Leaves"
        title="Staff Overview Dashboard"
        subtitle={`${getBranchName(selectedBranchId)} · Click any staff member to view profile, bank details, and date-range attendance · ${formatShortDate(TODAY_ISO)}`}
      />

      {/* Staff KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4">
        <KpiCard
          tone="emerald"
          icon={UsersRound}
          label="Total Staff"
          value={scopedStaff.length}
          subtitle={`${teachingCount} Teaching · ${nonTeachingCount} Non-Teaching`}
          onClick={() => setTab('directory')}
        />
        <KpiCard
          tone="sky"
          icon={UserCheck}
          label="Present Today"
          value={presentToday}
          subtitle={`${absentOrLeave} Absent / On Leave`}
        />
        <KpiCard
          tone={pendingLeavesCount > 0 ? 'amber' : 'emerald'}
          icon={CalendarOff}
          label="Pending Leaves"
          value={pendingLeavesCount}
          subtitle="Approve or reject requests"
          onClick={() => setTab('leaves')}
        />
        <KpiCard
          tone="lavender"
          icon={ShieldCheck}
          label="App Access ON"
          value={appAccessOnCount}
          subtitle={`${scopedStaff.length - appAccessOnCount} without app access`}
        />
        <KpiCard
          tone={bankReadyCount === scopedStaff.length ? 'emerald' : 'rose'}
          icon={Landmark}
          label="Bank Details Ready"
          value={`${bankReadyCount}/${scopedStaff.length}`}
          subtitle={`${scopedStaff.length - bankReadyCount} missing bank info`}
        />
      </div>

      <TabMenuBar
        activeKey={tab}
        onChange={setTab}
        tabs={[
          {
            key: 'directory',
            label: 'All Staff',
            count: scopedStaff.length,
            icon: UsersRound,
            activeTone: 'emerald',
          },
          {
            key: 'leaves',
            label: 'Leave Requests',
            count: pendingLeavesCount,
            icon: CalendarOff,
            activeTone: 'peach',
          },
        ]}
      />

      {/* TAB 1: ALL STAFF LIST */}
      {tab === 'directory' && (
        <div className="space-y-5">
          <div className="luxury-card rounded-3xl p-4 flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff by name, employee code, designation, or phone..."
                className={`${inputClassName} pl-10`}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 shrink-0">
              <div className="w-full md:w-44">
                <PastelSelect
                  ariaLabel="Filter by staff type"
                  value={typeFilter}
                  onChange={(v) => setTypeFilter(v as 'ALL' | StaffType)}
                  size="sm"
                  tone="lavender"
                  options={[
                    {value: 'ALL', label: 'All Types'},
                    {value: 'teaching', label: 'Teaching'},
                    {value: 'non_teaching', label: 'Non-Teaching'},
                  ]}
                />
              </div>
              <div className="w-full md:w-40">
                <PastelSelect
                  ariaLabel="Filter by app access"
                  value={accessFilter}
                  onChange={(v) => setAccessFilter(v as 'ALL' | 'ON' | 'OFF')}
                  size="sm"
                  tone="sky"
                  options={[
                    {value: 'ALL', label: 'All Access'},
                    {value: 'ON', label: 'App ON'},
                    {value: 'OFF', label: 'No App'},
                  ]}
                />
              </div>
            </div>
          </div>

          {filteredStaff.length === 0 ? (
            <EmptyState
              icon={UsersRound}
              title="No staff members match your filters"
              description="Try clearing the search query or switching branch / type filters."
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
                        <th className="py-3.5 px-4">Access &amp; Bank</th>
                        <th className="py-3.5 px-4 text-right">Salary</th>
                        <th className="py-3.5 px-4">Today</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {filteredStaff.map((stf) => {
                        const bankOk = Boolean(
                          stf.bankDetails?.accountHolderName &&
                            stf.bankDetails?.bankName &&
                            stf.bankDetails?.accountNumber &&
                            stf.bankDetails?.ifscCode,
                        );
                        const todayStatus = getEffectiveTodayStatus(stf);
                        return (
                          <tr
                            key={stf.id}
                            onClick={() => openStaffDetail(stf.id)}
                            className="cursor-pointer hover:bg-[#FAF8FF] transition-colors"
                          >
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3 min-w-0">
                                {stf.photoUrl ? (
                                  <img
                                    src={stf.photoUrl}
                                    alt={stf.name}
                                    className="w-10 h-10 rounded-full object-cover object-top border border-[#EAE6F0] shrink-0"
                                  />
                                ) : (
                                  <div
                                    className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
                                  >
                                    {getInitials(stf.name)}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">{stf.name}</p>
                                  <p className="text-xs text-slate-500">
                                    {stf.employeeCode} · {stf.designation}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusLabel
                                label={
                                  stf.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'
                                }
                                tone={stf.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                              />
                              <p className="text-xs text-slate-500 mt-1">
                                {getBranchName(stf.branchId)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusLabel
                                  label={stf.hasAppAccess !== false ? 'App ON' : 'No App'}
                                  tone={stf.hasAppAccess !== false ? 'emerald' : 'slate'}
                                />
                                <StatusLabel
                                  label={bankOk ? 'Bank Ready' : 'Bank Missing'}
                                  tone={bankOk ? 'sky' : 'rose'}
                                />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900">
                              {formatINR(stf.monthlySalary || 0)}
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusLabel
                                label={todayStatus}
                                tone={getToneForStatus(todayStatus)}
                              />
                            </td>
                            <td
                              className="py-3.5 px-5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => openStaffDetail(stf.id)}
                                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]"
                              >
                                <span>View Details</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {filteredStaff.map((stf) => {
                  const bankOk = Boolean(
                    stf.bankDetails?.accountHolderName &&
                      stf.bankDetails?.bankName &&
                      stf.bankDetails?.accountNumber &&
                      stf.bankDetails?.ifscCode,
                  );
                  const todayStatus = getEffectiveTodayStatus(stf);
                  return (
                    <button
                      key={stf.id}
                      type="button"
                      onClick={() => openStaffDetail(stf.id)}
                      className="w-full text-left luxury-card rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#A7F3D0]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{stf.name}</p>
                          <p className="text-xs text-slate-500">
                            {stf.employeeCode} · {stf.designation} · {getBranchName(stf.branchId)}
                          </p>
                        </div>
                        <StatusLabel label={todayStatus} tone={getToneForStatus(todayStatus)} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusLabel
                          label={stf.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                          tone={stf.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                        />
                        <StatusLabel
                          label={bankOk ? 'Bank Ready' : 'Bank Missing'}
                          tone={bankOk ? 'sky' : 'rose'}
                        />
                        <span className="ml-auto text-xs font-bold tabular-nums text-slate-900">
                          {formatINR(stf.monthlySalary || 0)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Branch-Wise Staff Snapshot */}
          <div className="luxury-card rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Branch-Wise Staff Snapshot</h2>
                <p className="text-xs text-slate-500">
                  Headcount breakdown by campus, attendance status, and bank readiness
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] text-xs font-bold text-slate-500 bg-[#FAF9FC]">
                    <th className="py-3 px-5">Branch</th>
                    <th className="py-3 px-4 text-right">Teaching</th>
                    <th className="py-3 px-4 text-right">Non-Teaching</th>
                    <th className="py-3 px-4 text-right">Present Today</th>
                    <th className="py-3 px-4 text-right">App Access ON</th>
                    <th className="py-3 px-5 text-right">Bank Ready</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {visibleBranches.map((br) => {
                    const brStaff = scopedStaff.filter((s) => s.branchId === br.id);
                    const brTeaching = brStaff.filter((s) => s.staffType !== 'non_teaching').length;
                    const brNonTeaching = brStaff.filter((s) => s.staffType === 'non_teaching').length;
                    const brPresent = brStaff.filter(
                      (s) => getEffectiveTodayStatus(s) === 'Present',
                    ).length;
                    const brAppOn = brStaff.filter((s) => s.hasAppAccess !== false).length;
                    const brBank = brStaff.filter(
                      (s) =>
                        s.bankDetails?.accountHolderName &&
                        s.bankDetails?.bankName &&
                        s.bankDetails?.accountNumber &&
                        s.bankDetails?.ifscCode,
                    ).length;
                    return (
                      <tr key={br.id} className="hover:bg-[#FAF8FF]">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-900">{br.name}</p>
                          <p className="text-xs text-slate-500">{br.code}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-800 font-semibold">
                          {brTeaching}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-800 font-semibold">
                          {brNonTeaching}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-[#047857] font-semibold">
                          {brPresent}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-[#6D28D9] font-semibold">
                          {brAppOn}
                        </td>
                        <td className="py-3.5 px-5 text-right tabular-nums font-semibold">
                          <StatusLabel
                            label={`${brBank}/${brStaff.length}`}
                            tone={brBank === brStaff.length ? 'emerald' : 'rose'}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LEAVE REQUESTS (ALL STAFF) */}
      {tab === 'leaves' && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
                <CalendarOff className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Staff Leave Requests (All Staff)
                </h2>
                <p className="text-xs text-slate-500">
                  Review, approve, or reject leave requests from any staff member
                </p>
              </div>
            </div>

            <div className="w-full sm:w-48 shrink-0">
              <PastelSelect
                ariaLabel="Filter leave status"
                value={leaveStatusFilter}
                onChange={(v) =>
                  setLeaveStatusFilter(v as 'ALL' | 'Pending' | 'Approved' | 'Rejected')
                }
                size="sm"
                options={[
                  {value: 'Pending', label: `Pending (${pendingLeavesCount})`},
                  {value: 'ALL', label: `All Requests (${scopedLeaves.length})`},
                  {value: 'Approved', label: 'Approved'},
                  {value: 'Rejected', label: 'Rejected'},
                ]}
              />
            </div>
          </div>

          {leavesLoading ? (
            <p className="p-6 text-center text-xs text-slate-500">Loading leave requests...</p>
          ) : filteredLeaves.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={CalendarOff}
                title={
                  leaveStatusFilter === 'Pending'
                    ? 'No pending leave requests'
                    : 'No leave requests found'
                }
                description="All staff leave requests will appear here for your review and approval."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {filteredLeaves.map((req) => (
                <div
                  key={req.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF8FF]/70 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{req.applicantName}</h3>
                      {req.employeeCode && (
                        <span className="text-[11px] font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded-full">
                          {req.employeeCode}
                        </span>
                      )}
                      <StatusLabel label={req.leaveType} tone="sky" />
                      <StatusLabel label={req.durationType} tone="lavender" />
                      <StatusLabel label={req.status} tone={getToneForStatus(req.status)} />
                    </div>
                    <p className="text-xs text-slate-600">
                      {req.designation || req.applicantRole} · {req.branchName} ·{' '}
                      <strong>
                        {formatShortDate(req.startDate)}
                        {req.endDate !== req.startDate ? ` – ${formatShortDate(req.endDate)}` : ''}
                      </strong>{' '}
                      ({req.daysCount} day{req.daysCount === 1 ? '' : 's'})
                    </p>
                    <p className="text-xs text-slate-700 bg-[#FAF9FC] border border-[#EFEBF5] rounded-xl px-3 py-1.5 inline-block">
                      {req.reason}
                    </p>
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
                        className="min-h-[38px] px-4 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#6EE7B7] text-[#065F46] text-xs font-semibold hover:bg-[#A7F3D0] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewItem(req);
                          setRejectMode(true);
                          setReviewNote('');
                        }}
                        className="min-h-[38px] px-4 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FDA4AF] text-[#9F1239] text-xs font-semibold hover:bg-[#FECDD6] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approve / Reject Leave Modal */}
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
        <form onSubmit={handleConfirmDecision} className="space-y-4">
          <div>
            <FieldLabel
              label={rejectMode ? 'Reason for Rejection (Optional)' : 'Note (Optional)'}
            />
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
              {submitting
                ? 'Saving...'
                : rejectMode
                  ? 'Confirm Reject'
                  : 'Confirm Approve'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
