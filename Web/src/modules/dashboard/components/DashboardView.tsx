import React, {useMemo} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Receipt,
  ReceiptIndianRupee,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {CLASS_NAMES, NavSection} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  getDistinctClasses,
  getFeeStatus,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  getToneForStatus,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';
import {BranchHeadDashboard} from './BranchHeadDashboard';

const CLASS_PASTELS = ['#FDA4AF', '#FDBA74', '#FDE047', '#86EFAC', '#93C5FD'];

export const DashboardView: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const {
    role,
    selectedBranchId,
    teacherScope,
    parentStudentId,
    branches,
    divisions,
    students,
    attendance,
    transactions,
    expenses,
    enquiries,
    diaryEntries,
    circulars,
    getBranchName,
    decideExpenseApproval,
    requestOrApproveReceiptCancel,
  } = useERP();

  if (role === 'branch_head') {
    return <BranchHeadDashboard onNavigate={onNavigate} />;
  }

  // Scoped Parent Dashboard
  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    if (!child) return null;
    const childAtt = attendance
      .filter((a) => a.studentId === child.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const latestDiary = diaryEntries.find(
      (d) =>
        d.studentId === child.id ||
        (d.branchId === child.branchId &&
          d.className === child.className &&
          d.divisionName === child.divisionName),
    );
    const childCirculars = circulars.filter(
      (c) =>
        (c.targetBranchId === 'ALL' || c.targetBranchId === child.branchId) &&
        (c.targetClass === 'ALL' || c.targetClass === child.className) &&
        (c.targetDivision === 'ALL' || c.targetDivision === child.divisionName),
    );
    const netFee = Math.max(0, child.annualFee - child.discountAmount);
    const pendingDue = Math.max(0, netFee - child.paidAmount);
    const feeStatus = getFeeStatus(
      child.annualFee,
      child.discountAmount,
      child.paidAmount,
      child.dueDate,
    );
    const presentCount = childAtt.filter(
      (a) => a.status === 'Present' || a.status === 'Half-Day',
    ).length;
    const attRate = childAtt.length ? Math.round((presentCount / childAtt.length) * 100) : 100;

    return (
      <div>
        <PageHeader
          eyebrow="Parent View"
          title={`Welcome, ${child.parentName}`}
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
          actions={
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className={primaryButtonClassName}
            >
              <Receipt className="w-4 h-4" />
              <span>Fee Receipts</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Attendance
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-xl font-bold tabular-nums text-slate-900">{attRate}%</p>
              <StatusLabel
                label={childAtt[0]?.status || 'Present'}
                tone={getToneForStatus(childAtt[0]?.status || 'Present')}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Last marked: {childAtt[0] ? formatShortDate(childAtt[0].date) : 'Today'}
            </p>
          </div>

          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#FDE047]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Fee Balance
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-xl font-bold tabular-nums text-slate-900">
                {formatINR(pendingDue)}
              </p>
              <StatusLabel label={feeStatus} tone={getToneForStatus(feeStatus)} />
            </div>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Paid {formatINR(child.paidAmount)} out of {formatINR(netFee)}
            </p>
          </div>

          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              School Notices
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-xl font-bold tabular-nums text-slate-900">
                {childCirculars.length}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className="text-xs font-bold text-[#6D28D9] hover:underline whitespace-nowrap"
              >
                See all
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 truncate">
              {childCirculars[0]?.title || 'No recent notices'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 luxury-card rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFF9FA] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Today&apos;s Child Update</h2>
                <p className="text-xs text-slate-500">
                  {latestDiary
                    ? `${formatShortDate(latestDiary.date)} · ${latestDiary.teacherName}`
                    : 'No updates yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className="h-9 inline-flex items-center gap-1 text-xs font-bold text-[#BE123C] hover:underline px-2"
              >
                <span>Open Diary</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {latestDiary ? (
              <div className="p-5 space-y-4">
                {latestDiary.photoUrl && (
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#F5F3FF] border border-[#EAE6F0]">
                    <img
                      src={latestDiary.photoUrl}
                      alt={`${child.className} classroom activity`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <p className="text-[13px] text-slate-700 leading-relaxed">{latestDiary.activityNote}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#F2EEF7] text-xs">
                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                    <span className="text-[#047857] font-semibold block">Meals</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">
                      {latestDiary.meals}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-3">
                    <span className="text-[#1D4ED8] font-semibold block">Nap Time</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">
                      {latestDiary.napTime}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] p-3">
                    <span className="text-[#BE123C] font-semibold block">Mood</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">
                      {latestDiary.mood}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 text-xs text-slate-500">No diary entries posted yet.</div>
            )}
          </div>

          <div className="lg:col-span-2 luxury-card rounded-3xl p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Notices</h2>
              <div className="mt-4 divide-y divide-[#F2EEF7]">
                {childCirculars.slice(0, 3).map((cir) => (
                  <div key={cir.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{cir.title}</p>
                      <StatusLabel label={cir.priority} tone={getToneForStatus(cir.priority)} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{cir.body}</p>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {formatShortDate(cir.publishedDate)} · {cir.publishedBy}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className={`mt-5 w-full ${secondaryButtonClassName}`}
            >
              See Attendance History
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Scoped Class Teacher Dashboard
  if (role === 'teacher') {
    const classStudents = students.filter(
      (s) =>
        s.branchId === teacherScope.branchId &&
        s.className === teacherScope.className &&
        s.divisionName === teacherScope.divisionName &&
        s.status === 'Active',
    );
    const todayRecs = attendance.filter(
      (a) =>
        a.date === TODAY_ISO &&
        a.branchId === teacherScope.branchId &&
        a.className === teacherScope.className &&
        a.divisionName === teacherScope.divisionName,
    );
    const presentToday = todayRecs.filter(
      (a) => a.status === 'Present' || a.status === 'Half-Day',
    ).length;

    return (
      <div>
        <PageHeader
          eyebrow="Teacher View"
          title={`${teacherScope.className} · ${teacherScope.divisionName}`}
          subtitle={`${teacherScope.teacherName} · ${getBranchName(teacherScope.branchId)} · ${formatShortDate(TODAY_ISO)}`}
          actions={
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className={primaryButtonClassName}
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>Mark Attendance</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              My Students
            </p>
            <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
              {classStudents.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {teacherScope.className} — {teacherScope.divisionName}
            </p>
          </div>
          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Present Today
            </p>
            <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
              {presentToday} / {classStudents.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {classStudents.length
                ? Math.round((presentToday / classStudents.length) * 100)
                : 0}
              % present
            </p>
          </div>
          <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#FDA4AF]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Daily Updates
            </p>
            <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
              {diaryEntries.filter((d) => d.className === teacherScope.className).length}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diary')}
              className="mt-1 text-xs font-bold text-[#BE123C] hover:underline"
            >
              Write daily update or topic
            </button>
          </div>
        </div>

        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Student List &amp; Health Notes</h2>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-bold text-[#6D28D9] hover:underline"
            >
              All Students
            </button>
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {classStudents.map((stu) => {
              const rec = todayRecs.find((r) => r.studentId === stu.id);
              return (
                <div
                  key={stu.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{stu.name}</p>
                    <p className="text-xs text-slate-500">
                      {stu.admissionNo} · Parent: {stu.parentName} ({stu.parentPhone})
                    </p>
                    {stu.medicalNotes &&
                      stu.medicalNotes !== 'No allergies.' &&
                      stu.medicalNotes !== 'No known allergies.' && (
                        <p className="mt-1 text-xs text-[#B45309] bg-[#FEF9E7] inline-block px-2.5 py-0.5 rounded-full font-semibold">
                          Health note: {stu.medicalNotes}
                        </p>
                      )}
                  </div>
                  <StatusLabel
                    label={rec?.status || 'Not Marked'}
                    tone={getToneForStatus(rec?.status || 'Pending')}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Super Admin & Admin Executive Pastel Dashboard
  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status === 'Active' && (selectedBranchId === 'ALL' || s.branchId === selectedBranchId),
      ),
    [students, selectedBranchId],
  );

  const scopedAttendance = useMemo(
    () =>
      attendance.filter(
        (a) =>
          a.date === TODAY_ISO && (selectedBranchId === 'ALL' || a.branchId === selectedBranchId),
      ),
    [attendance, selectedBranchId],
  );

  const scopedTransactions = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.status !== 'Cancelled' &&
          (selectedBranchId === 'ALL' || t.branchId === selectedBranchId),
      ),
    [transactions, selectedBranchId],
  );

  const scopedExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          e.approvalStatus !== 'Rejected' &&
          (selectedBranchId === 'ALL' || e.branchId === selectedBranchId),
      ),
    [expenses, selectedBranchId],
  );

  const scopedEnquiries = useMemo(
    () =>
      enquiries.filter(
        (e) =>
          (e.status === 'New' || e.status === 'Tour Scheduled' || e.status === 'Follow-Up') &&
          (selectedBranchId === 'ALL' || e.branchId === selectedBranchId),
      ),
    [enquiries, selectedBranchId],
  );

  const presentCount = scopedAttendance.filter(
    (a) => a.status === 'Present' || a.status === 'Half-Day',
  ).length;
  const attendancePct = scopedStudents.length
    ? Math.round((presentCount / scopedStudents.length) * 100)
    : 0;

  const monthlyCollected = scopedTransactions.reduce((sum, t) => sum + t.amount, 0);
  const pendingDues = scopedStudents.reduce(
    (sum, s) => sum + Math.max(0, s.annualFee - s.discountAmount - s.paidAmount),
    0,
  );
  const monthlyExpenses = scopedExpenses.reduce((sum, e) => sum + e.amount, 0);
  const netSurplus = monthlyCollected - monthlyExpenses;

  const classWiseData = useMemo(
    () =>
      getDistinctClasses(divisions, selectedBranchId, CLASS_NAMES).map((cls) => ({
        className: cls,
        students: scopedStudents.filter((s) => s.className === cls).length,
      })),
    [divisions, selectedBranchId, scopedStudents],
  );

  const branchFinanceData = useMemo(
    () =>
      branches
        .filter((b) => selectedBranchId === 'ALL' || b.id === selectedBranchId)
        .map((b) => {
          const collected = transactions
            .filter((t) => t.branchId === b.id && t.status !== 'Cancelled')
            .reduce((s, t) => s + t.amount, 0);
          const spent = expenses
            .filter((e) => e.branchId === b.id && e.approvalStatus !== 'Rejected')
            .reduce((s, e) => s + e.amount, 0);
          return {
            branch: b.name.replace(' Branch', ''),
            Collected: collected,
            Expenses: spent,
          };
        }),
    [branches, transactions, expenses, selectedBranchId],
  );

  const pendingExpenses = expenses.filter(
    (e) => e.approvalStatus === 'Pending Super Admin Approval',
  );
  const pendingCancellations = transactions.filter((t) => t.status === 'Pending Cancellation');

  return (
    <div>
      {/* Luminous Pastel Silk Hero Banner */}
      <section className="pastel-hero-surface rounded-3xl overflow-hidden mb-6">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#FECDD6] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#BE123C] mb-2 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-[#FB7185]" />
              <span>
                {role === 'super_admin'
                  ? 'Owner Overview · Income & Approvals'
                  : 'All Branches Overview'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {role === 'super_admin'
                ? 'School Summary & Approvals'
                : 'School Overview'}
            </h1>
            <p className="mt-1 text-xs sm:text-[13px] text-slate-600 font-medium">
              {getBranchName(selectedBranchId)} · Year 2026-27 ·{' '}
              {formatShortDate(TODAY_ISO)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('admissions')}
              className={secondaryButtonClassName}
            >
              <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
              <span>New Enquiry</span>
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

      {/* Multicolor Pastel KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#FDA4AF]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Students</span>
            <span className="w-8 h-8 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center">
              <UsersRound className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {scopedStudents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">In 5 classes (A &amp; B)</p>
        </div>

        <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Present Today</span>
            <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
              <CalendarCheck2 className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{attendancePct}%</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {presentCount} of {scopedStudents.length} present
          </p>
        </div>

        <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#FDE047]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Fees Received</span>
            <span className="w-8 h-8 rounded-xl bg-[#FEF0C7] text-[#B45309] flex items-center justify-center">
              <ReceiptIndianRupee className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {formatINR(monthlyCollected)}
          </p>
          <p className="mt-1 text-xs text-[#B45309] tabular-nums font-semibold">
            Balance due: {formatINR(pendingDues)}
          </p>
        </div>

        <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Expenses</span>
            <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {formatINR(monthlyExpenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {role === 'super_admin'
              ? `Net balance: ${netSurplus >= 0 ? '+' : ''}${formatINR(netSurplus)}`
              : `${pendingExpenses.length} waiting for approval`}
          </p>
        </div>

        <div className="luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] border-t-[#93C5FD]">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Enquiries</span>
            <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {scopedEnquiries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {scopedEnquiries.filter((e) => e.status === 'Tour Scheduled').length} school visits booked
          </p>
        </div>
      </div>

      {/* Super Admin Approval Queue */}
      {role === 'super_admin' && (pendingExpenses.length > 0 || pendingCancellations.length > 0) && (
        <div className="mb-6 luxury-card rounded-3xl overflow-hidden">
          <div className="h-[3px] w-full pastel-ribbon" />
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFFDF8] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Waiting for Your Approval</h2>
                <p className="text-xs text-slate-500">
                  Expenses over ₹10,000 and requests to cancel fee receipts
                </p>
              </div>
            </div>
            <StatusLabel
              label={`${pendingExpenses.length + pendingCancellations.length} pending`}
              tone="amber"
            />
          </div>

          <div className="divide-y divide-[#F2EEF7]">
            {pendingExpenses.map((exp) => (
              <div
                key={exp.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{exp.description}</p>
                  <p className="text-xs text-slate-500">
                    {getBranchName(exp.branchId)} · {exp.category} · {formatShortDate(exp.date)} ·{' '}
                    <span className="tabular-nums font-bold text-slate-900">
                      {formatINR(exp.amount)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => decideExpenseApproval(exp.id, 'Rejected')}
                    className={secondaryButtonClassName}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => decideExpenseApproval(exp.id, 'Approved')}
                    className={primaryButtonClassName}
                  >
                    Approve Expense
                  </button>
                </div>
              </div>
            ))}

            {pendingCancellations.map((tx) => {
              const stu = students.find((s) => s.id === tx.studentId);
              return (
                <div
                  key={tx.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      Receipt Cancellation · {tx.receiptNo} ({stu?.name || 'Student'})
                    </p>
                    <p className="text-xs text-slate-500">
                      {getBranchName(tx.branchId)} · {tx.remarks} ·{' '}
                      <span className="tabular-nums font-bold text-slate-900">
                        {formatINR(tx.amount)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestOrApproveReceiptCancel(tx.id)}
                    className={primaryButtonClassName}
                  >
                    Approve Cancellation
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="luxury-card rounded-3xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-900">Students in Each Class</h2>
            <p className="text-xs text-slate-500">
              Total students from Playgroup to Sr. KG
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classWiseData} margin={{top: 8, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEBF5" vertical={false} />
                <XAxis
                  dataKey="className"
                  tick={{fontSize: 12, fill: '#475569'}}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{fontSize: 12, fill: '#475569'}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{fill: '#FAF8FF'}}
                  contentStyle={{
                    borderRadius: 16,
                    borderColor: '#EAE6F0',
                    fontSize: 12,
                    fontFamily: 'Poppins',
                  }}
                />
                <Bar dataKey="students" name="Students" radius={[10, 10, 0, 0]} maxBarSize={44}>
                  {classWiseData.map((entry, idx) => (
                    <Cell
                      key={entry.className}
                      fill={CLASS_PASTELS[idx % CLASS_PASTELS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="luxury-card rounded-3xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              Fees Received vs Expenses by Branch
            </h2>
            <p className="text-xs text-slate-500">
              Money received and spent at each branch (in ₹)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchFinanceData} margin={{top: 8, right: 12, left: 4, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEBF5" vertical={false} />
                <XAxis
                  dataKey="branch"
                  tick={{fontSize: 12, fill: '#475569'}}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  tick={{fontSize: 12, fill: '#475569'}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => formatINR(Number(value))}
                  cursor={{fill: '#FAF8FF'}}
                  contentStyle={{
                    borderRadius: 16,
                    borderColor: '#EAE6F0',
                    fontSize: 12,
                    fontFamily: 'Poppins',
                  }}
                />
                <Bar dataKey="Collected" fill="#86EFAC" radius={[10, 10, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Expenses" fill="#C4B5FD" radius={[10, 10, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Branch Health Summary */}
      <div className="luxury-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Branch-Wise Summary</h2>
            <p className="text-xs text-slate-500">
              Students, fees received, due amounts, and expenses for each branch
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('branches')}
            className="text-xs font-bold text-[#BE123C] hover:underline whitespace-nowrap"
          >
            Manage Branches
          </button>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFEBF5] text-xs font-bold text-slate-500 bg-[#FAF9FC]">
                <th className="py-3 px-5">Branch</th>
                <th className="py-3 px-4 text-right">Students</th>
                <th className="py-3 px-4 text-right">Fees Received</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4 text-right">Expenses</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EEF7] text-sm">
              {branches.map((br) => {
                const brStudents = students.filter(
                  (s) => s.branchId === br.id && s.status === 'Active',
                );
                const brCollected = transactions
                  .filter((t) => t.branchId === br.id && t.status !== 'Cancelled')
                  .reduce((sum, t) => sum + t.amount, 0);
                const brDues = brStudents.reduce(
                  (sum, s) => sum + Math.max(0, s.annualFee - s.discountAmount - s.paidAmount),
                  0,
                );
                const brExp = expenses
                  .filter((e) => e.branchId === br.id && e.approvalStatus !== 'Rejected')
                  .reduce((sum, e) => sum + e.amount, 0);
                return (
                  <tr key={br.id} className="hover:bg-[#FAF8FF] transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-bold text-slate-900">{br.name}</p>
                      <p className="text-xs text-slate-500">
                        {br.code} · Receipt Code: {br.receiptPrefix}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-800 font-semibold">
                      {brStudents.length}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#047857]">
                      {formatINR(brCollected)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#B45309]">
                      {formatINR(brDues)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                      {formatINR(brExp)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="md:hidden divide-y divide-[#F2EEF7]">
          {branches.map((br) => {
            const brStudents = students.filter(
              (s) => s.branchId === br.id && s.status === 'Active',
            );
            const brCollected = transactions
              .filter((t) => t.branchId === br.id && t.status !== 'Cancelled')
              .reduce((sum, t) => sum + t.amount, 0);
            const brDues = brStudents.reduce(
              (sum, s) => sum + Math.max(0, s.annualFee - s.discountAmount - s.paidAmount),
              0,
            );
            return (
              <div key={br.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{br.name}</p>
                    <p className="text-xs text-slate-500">
                      {br.code} · {brStudents.length} students
                    </p>
                  </div>
                  <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5">
                    <span className="text-[#047857] font-semibold block">Fees Received</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {formatINR(brCollected)}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-2.5">
                    <span className="text-[#B45309] font-semibold block">Balance Due</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {formatINR(brDues)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {role === 'admin' && (
        <p className="mt-4 text-xs text-slate-500 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" />
          <span>
            Admin View — use the branch dropdown at the top to switch between branches.
          </span>
        </p>
      )}
    </div>
  );
};
