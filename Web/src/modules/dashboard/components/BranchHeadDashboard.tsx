import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Package,
  Phone,
  ReceiptIndianRupee,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {NavSection} from '../../../shared/types/erp';
import {
  daysOverdue,
  formatINR,
  formatShortDate,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  getDivisionTone,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export const BranchHeadDashboard: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const {
    hasRole,
    branchHeadBranchId,
    teacherScope,
    branches,
    divisions,
    students,
    attendance,
    transactions,
    expenses,
    enquiries,
    staff,
    inventory,
    updateStaffLeave,
  } = useERP();

  const isAlsoClassTeacher = hasRole('teacher');

  const branch = branches.find((b) => b.id === branchHeadBranchId) || branches[0];
  const branchStudents = students.filter(
    (s) => s.branchId === branchHeadBranchId && s.status === 'Active',
  );
  const branchDivisions = divisions.filter((d) => d.branchId === branchHeadBranchId);
  const todayAtt = attendance.filter(
    (a) => a.date === TODAY_ISO && a.branchId === branchHeadBranchId,
  );
  const presentToday = todayAtt.filter(
    (a) => a.status === 'Present' || a.status === 'Half-Day',
  ).length;
  const attPct = branchStudents.length
    ? Math.round((presentToday / branchStudents.length) * 100)
    : 0;

  const collected = transactions
    .filter((t) => t.branchId === branchHeadBranchId && t.status !== 'Cancelled')
    .reduce((sum, t) => sum + t.amount, 0);

  const overdueStudents = branchStudents
    .map((s) => {
      const net = Math.max(0, s.annualFee - s.discountAmount);
      const balance = Math.max(0, net - s.paidAmount);
      return {...s, balance, overdueDays: balance > 0 ? daysOverdue(s.dueDate) : 0};
    })
    .filter((s) => s.balance > 0)
    .sort((a, b) => b.overdueDays - a.overdueDays);

  const pendingDues = overdueStudents.reduce((sum, s) => sum + s.balance, 0);

  const openEnquiries = enquiries.filter(
    (e) =>
      e.branchId === branchHeadBranchId &&
      (e.status === 'New' || e.status === 'Tour Scheduled' || e.status === 'Follow-Up'),
  );

  const pendingLeaves = staff.filter(
    (st) => st.branchId === branchHeadBranchId && st.leaveStatus === 'Pending',
  );
  const staffPresentCount = staff.filter(
    (st) =>
      st.branchId === branchHeadBranchId &&
      (st.todayStatus === 'Present' || st.todayStatus === 'Half-Day'),
  ).length;
  const branchStaffTotal = staff.filter((st) => st.branchId === branchHeadBranchId).length;

  const lowStockItems = inventory.filter(
    (i) => i.branchId === branchHeadBranchId && i.stockQty <= i.reorderLevel,
  );
  const pendingSuperAdminExpenses = expenses.filter(
    (e) =>
      e.branchId === branchHeadBranchId && e.approvalStatus === 'Pending Super Admin Approval',
  );

  const myClassStudents = isAlsoClassTeacher
    ? branchStudents.filter(
        (s) =>
          s.className === teacherScope.className && s.divisionName === teacherScope.divisionName,
      )
    : [];
  const myClassTodayAtt = isAlsoClassTeacher
    ? todayAtt.filter(
        (a) =>
          a.className === teacherScope.className && a.divisionName === teacherScope.divisionName,
      )
    : [];
  const myClassPresent = myClassTodayAtt.filter(
    (a) => a.status === 'Present' || a.status === 'Half-Day',
  ).length;

  return (
    <div className="space-y-5">
      {/* Mobile-First Luminous Pastel Campus Hero Card */}
      <section className="pastel-hero-surface rounded-3xl overflow-hidden relative">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/85 border border-[#FED3B8] px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-[#C2410C] mb-2 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
              <span>
                {isAlsoClassTeacher ? 'Branch Head & Class Teacher' : 'Branch Head View'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {branch?.name || 'Main Branch'}
            </h1>
            <p className="mt-1 text-xs sm:text-[13px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-[#BE123C]">{branch?.code || 'SK-MAIN'}</span>
              <span>·</span>
              <span>{formatShortDate(TODAY_ISO)}</span>
              <span>·</span>
              <span>{branchStudents.length} Students</span>
              {isAlsoClassTeacher && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-[#047857]">
                    My Class: {teacherScope.className} · {teacherScope.divisionName}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className={secondaryButtonClassName}
            >
              <CalendarCheck2 className="w-4 h-4 text-[#047857]" />
              <span>Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className={primaryButtonClassName}
            >
              <ReceiptIndianRupee className="w-4 h-4" />
              <span>Collect Fee</span>
            </button>
          </div>
        </div>
      </section>

      {/* Mobile-First Multicolor Pastel 2x2 KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="luxury-card luxury-card-hover rounded-3xl p-4 text-left border-t-[3px] border-t-[#86EFAC]"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Attendance</span>
            <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
              <CalendarCheck2 className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{attPct}%</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {presentToday}/{branchStudents.length} present today
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fees')}
          className="luxury-card luxury-card-hover rounded-3xl p-4 text-left border-t-[3px] border-t-[#FDE047]"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Fees Received</span>
            <span className="w-8 h-8 rounded-xl bg-[#FEF0C7] text-[#B45309] flex items-center justify-center">
              <ReceiptIndianRupee className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-xl font-bold tabular-nums text-slate-900 truncate">
            {formatINR(collected)}
          </p>
          <p className="mt-1 text-xs text-[#B45309] font-semibold tabular-nums truncate">
            Balance due: {formatINR(pendingDues)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admissions')}
          className="luxury-card luxury-card-hover rounded-3xl p-4 text-left border-t-[3px] border-t-[#93C5FD]"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Enquiries</span>
            <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {openEnquiries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {openEnquiries.filter((e) => e.status === 'Tour Scheduled').length} visits booked
          </p>
        </button>

        <div className="luxury-card rounded-3xl p-4 text-left border-t-[3px] border-t-[#C4B5FD]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Branch Staff</span>
            <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center">
              <UsersRound className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {staffPresentCount}/{branchStaffTotal}
          </p>
          <p className="mt-1 text-xs text-[#BE123C] font-semibold">
            {pendingLeaves.length} leave requests
          </p>
        </div>
      </section>

      {/* Multi-Role Class Teacher Section when Branch Head is also a Class Teacher */}
      {isAlsoClassTeacher && (
        <section className="luxury-card rounded-3xl overflow-hidden border-t-[3px] border-t-[#86EFAC]">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#F4FBF7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857]">
                My Class (Class Teacher Role)
              </span>
              <h2 className="text-sm font-bold text-slate-900">
                {teacherScope.className} · {teacherScope.divisionName} ({myClassPresent}/
                {myClassStudents.length} present today)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className={secondaryButtonClassName}
              >
                <CalendarCheck2 className="w-4 h-4 text-[#047857]" />
                <span>Mark My Class</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className={primaryButtonClassName}
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>Write Daily Diary</span>
              </button>
            </div>
          </div>
          {myClassStudents.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">
              No students found in {teacherScope.className} · {teacherScope.divisionName} for{' '}
              {branch?.name}.
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {myClassStudents.slice(0, 5).map((stu) => {
                const rec = myClassTodayAtt.find((a) => a.studentId === stu.id);
                const statusText = rec?.status || 'Not Marked';
                return (
                  <div
                    key={stu.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{stu.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {stu.admissionNo} · Parent: {stu.parentName} ({stu.parentPhone})
                      </p>
                    </div>
                    <StatusLabel
                      label={statusText}
                      tone={
                        statusText === 'Present' || statusText === 'Half-Day'
                          ? 'emerald'
                          : statusText === 'Absent'
                            ? 'rose'
                            : 'amber'
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Main Mobile-First Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pending Staff Leave Approvals */}
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFFDF8] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Staff Leave Requests</h2>
              <p className="text-xs text-slate-500">Approve or reject leave for {branch?.name}</p>
            </div>
            <StatusLabel
              label={`${pendingLeaves.length} pending`}
              tone={pendingLeaves.length > 0 ? 'amber' : 'emerald'}
            />
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {pendingLeaves.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <span className="w-10 h-10 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </span>
                <span>No pending leave requests right now.</span>
              </div>
            ) : (
              pendingLeaves.map((st) => (
                <div key={st.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{st.name}</p>
                      <p className="text-xs text-slate-500">{st.designation}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                      {st.employeeCode}
                    </span>
                  </div>
                  <p className="text-xs text-[#92400E] bg-[#FEF9E7] border border-[#FDE68A] rounded-2xl px-3.5 py-2.5">
                    {st.leaveReason}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateStaffLeave(st.id, 'Rejected')}
                      className={secondaryButtonClassName}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStaffLeave(st.id, 'Approved')}
                      className={primaryButtonClassName}
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Division-Wise Attendance Progress */}
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#F6FCF9] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Today&apos;s Class Attendance</h2>
              <p className="text-xs text-slate-500">Students present in each class</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-bold text-[#047857] hover:underline inline-flex items-center gap-1"
            >
              <span>Mark Attendance</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {branchDivisions.map((div) => {
              const divStudents = branchStudents.filter(
                (s) =>
                  s.className === div.className &&
                  (!div.divisionName || s.divisionName === div.divisionName),
              );
              const divPresent = todayAtt.filter(
                (a) =>
                  a.className === div.className &&
                  (!div.divisionName || a.divisionName === div.divisionName) &&
                  (a.status === 'Present' || a.status === 'Half-Day'),
              ).length;
              const pct = divStudents.length
                ? Math.round((divPresent / divStudents.length) * 100)
                : 0;
              return (
                <div key={div.id} className="p-4 sm:px-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                        <span>{div.className}</span>
                        {div.divisionName && (
                          <StatusLabel
                            label={div.divisionName}
                            tone={getDivisionTone(div.divisionName)}
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {div.teacherName || div.shift}
                        {div.roomNumber ? ` · Room ${div.roomNumber}` : ''}
                      </p>
                    </div>
                    <span className="text-xs tabular-nums font-bold text-slate-800 shrink-0">
                      {divPresent}/{divStudents.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F4F3F8] overflow-hidden">
                    <div
                      className="h-full rounded-full pastel-ribbon transition-all duration-300"
                      style={{width: `${pct}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Overdue Fee Follow-Ups */}
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFF6F7] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Pending Fee Reminders</h2>
              <p className="text-xs text-slate-500">Call parents or collect fee balance</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="text-xs font-bold text-[#BE123C] hover:underline"
            >
              See All ({overdueStudents.length})
            </button>
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {overdueStudents.slice(0, 4).map((stu) => (
              <div key={stu.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {stu.className} · {stu.parentName}
                  </p>
                  <p className="text-xs tabular-nums font-bold text-[#BE123C] mt-0.5">
                    {formatINR(stu.balance)}
                    {stu.overdueDays > 0 ? ` · ${stu.overdueDays}d overdue` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:${stu.parentPhone.replace(/\s+/g, '')}`}
                    aria-label={`Call ${stu.parentName}`}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('fees')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
                  >
                    Collect
                  </button>
                </div>
              </div>
            ))}
            {overdueStudents.length === 0 && (
              <div className="p-6 text-center text-sm text-slate-500">
                No pending fee balances in this branch.
              </div>
            )}
          </div>
        </div>

        {/* Store Alerts & Escalations */}
        <div className="luxury-card rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Store &amp; Approval Alerts</h2>

            <div className="rounded-2xl bg-[#FFF5EE] border border-[#FED3B8] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white text-[#C2410C] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">Items Running Low</p>
                  <p className="text-xs text-slate-600 truncate">
                    {lowStockItems.length > 0
                      ? lowStockItems.map((i) => i.itemName).join(', ')
                      : 'All store items are in stock'}
                  </p>
                </div>
              </div>
              <StatusLabel
                label={`${lowStockItems.length}`}
                tone={lowStockItems.length > 0 ? 'peach' : 'emerald'}
              />
            </div>

            <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white text-[#B45309] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Expenses Waiting for Approval
                  </p>
                  <p className="text-xs text-slate-600">
                    Expenses over ₹10,000 sent to Super Admin
                  </p>
                </div>
              </div>
              <StatusLabel
                label={`${pendingSuperAdminExpenses.length} pending`}
                tone={pendingSuperAdminExpenses.length > 0 ? 'amber' : 'slate'}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#EFEBF5]">
            <button
              type="button"
              onClick={() => onNavigate('diary')}
              className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
            >
              <Building2 className="w-4 h-4" />
              <span>Diary &amp; Notices</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Activity History</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
