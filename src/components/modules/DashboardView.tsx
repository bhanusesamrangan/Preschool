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
  CheckCircle2,
  ClipboardCheck,
  IndianRupee,
  Receipt,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {CLASS_NAMES, NavSection} from '../../types/erp';
import {TODAY_ISO} from '../../data/seedData';
import {formatINR, formatShortDate, getFeeStatus} from '../../lib/formatters';
import {getToneForStatus, PageHeader, StatusLabel} from '../ui/SharedUI';

const CLASS_COLORS = ['#0f766e', '#0284c7', '#2563eb', '#475569', '#d97706'];

export const DashboardView: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const {
    role,
    selectedBranchId,
    teacherScope,
    parentStudentId,
    branches,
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

  // Scoped Parent Dashboard
  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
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
    const feeStatus = getFeeStatus(child.annualFee, child.discountAmount, child.paidAmount, child.dueDate);
    const presentCount = childAtt.filter((a) => a.status === 'Present' || a.status === 'Half-Day').length;
    const attRate = childAtt.length ? Math.round((presentCount / childAtt.length) * 100) : 100;

    return (
      <div>
        <PageHeader
          title={`Welcome, ${child.parentName}`}
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
          actions={
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Receipt className="w-4 h-4" />
              <span>Fee Receipts</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">Attendance Rate</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">{attRate}%</p>
              <StatusLabel
                label={childAtt[0]?.status || 'Present'}
                tone={getToneForStatus(childAtt[0]?.status || 'Present')}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Latest check: {childAtt[0] ? formatShortDate(childAtt[0].date) : 'Today'}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">Fee Ledger Status</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatINR(pendingDue)}
              </p>
              <StatusLabel label={feeStatus} tone={getToneForStatus(feeStatus)} />
            </div>
            <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              Paid {formatINR(child.paidAmount)} of {formatINR(netFee)}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">School Circulars</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {childCirculars.length}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                View all
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 truncate">
              {childCirculars[0]?.title || 'No recent notices'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 rounded-2xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Latest Daily Care Diary</h2>
                <p className="text-xs text-slate-500">
                  {latestDiary ? `${formatShortDate(latestDiary.date)} · ${latestDiary.teacherName}` : 'No updates yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 px-2"
              >
                <span>Open Diary</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {latestDiary ? (
              <div className="p-5 space-y-4">
                {latestDiary.photoUrl && (
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-100 border border-slate-100">
                    <img
                      src={latestDiary.photoUrl}
                      alt={`${child.className} classroom activity`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <p className="text-sm text-slate-700 leading-relaxed">{latestDiary.activityNote}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Meals</span>
                    <span className="font-medium text-slate-900 mt-0.5 block">{latestDiary.meals}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Nap Time</span>
                    <span className="font-medium text-slate-900 mt-0.5 block">{latestDiary.napTime}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Mood</span>
                    <span className="font-medium text-teal-800 mt-0.5 block">{latestDiary.mood}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 text-sm text-slate-500">No diary entries posted yet.</div>
            )}
          </div>

          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Circulars</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {childCirculars.slice(0, 3).map((cir) => (
                  <div key={cir.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{cir.title}</p>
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
              className="mt-5 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors"
            >
              View Full Attendance History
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
    const presentToday = todayRecs.filter((a) => a.status === 'Present' || a.status === 'Half-Day').length;

    return (
      <div>
        <PageHeader
          title={`${teacherScope.className} · ${teacherScope.divisionName}`}
          subtitle={`${teacherScope.teacherName} · ${getBranchName(teacherScope.branchId)} · ${formatShortDate(TODAY_ISO)}`}
          actions={
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Mark Attendance</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">Assigned Students</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {classStudents.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {teacherScope.className} — {teacherScope.divisionName}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">Today&apos;s Attendance</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {presentToday} / {classStudents.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {classStudents.length ? Math.round((presentToday / classStudents.length) * 100) : 0}% checked in
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">Daily Care Diary</p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {diaryEntries.filter((d) => d.className === teacherScope.className).length}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('diary')}
              className="mt-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Post care update or syllabus
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Class Roster & Allergy Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Full Directory
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {classStudents.map((stu) => {
              const rec = todayRecs.find((r) => r.studentId === stu.id);
              return (
                <div
                  key={stu.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{stu.name}</p>
                    <p className="text-xs text-slate-500">
                      {stu.admissionNo} · Parent: {stu.parentName} ({stu.parentPhone})
                    </p>
                    {stu.medicalNotes && stu.medicalNotes !== 'No allergies.' && stu.medicalNotes !== 'No known allergies.' && (
                      <p className="mt-1 text-xs text-amber-800 font-medium">
                        Medical note: {stu.medicalNotes}
                      </p>
                    )}
                  </div>
                  <StatusLabel
                    label={rec?.status || 'Unmarked'}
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

  // Super Admin & Admin Unified Dashboard
  const scopedStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'Active' && (selectedBranchId === 'ALL' || s.branchId === selectedBranchId),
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
      CLASS_NAMES.map((cls) => ({
        className: cls,
        students: scopedStudents.filter((s) => s.className === cls).length,
      })),
    [scopedStudents],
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

  const pendingExpenses = expenses.filter((e) => e.approvalStatus === 'Pending Super Admin Approval');
  const pendingCancellations = transactions.filter((t) => t.status === 'Pending Cancellation');

  return (
    <div>
      <PageHeader
        title={role === 'super_admin' ? 'Executive P&L & Governance' : 'Unified Operations Dashboard'}
        subtitle={`${getBranchName(selectedBranchId)} · Academic Year 2026-27 · ${formatShortDate(TODAY_ISO)}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('admissions')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>New Enquiry</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <IndianRupee className="w-4 h-4" />
              <span>Collect Fee</span>
            </button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Active Students</span>
            <Users className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {scopedStudents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 5 Classes · Div A &amp; B</p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Today&apos;s Attendance</span>
            <ClipboardCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {attendancePct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {presentCount} of {scopedStudents.length} present
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Fees Collected</span>
            <IndianRupee className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(monthlyCollected)}
          </p>
          <p className="mt-1 text-xs text-amber-700 font-mono tabular-nums">
            Pending dues: {formatINR(pendingDues)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Monthly Expenses</span>
            <Wallet className="w-4 h-4 text-slate-600" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(monthlyExpenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {role === 'super_admin'
              ? `Net P&L: ${netSurplus >= 0 ? '+' : ''}${formatINR(netSurplus)}`
              : `${pendingExpenses.length} awaiting approval`}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Enquiries</span>
            <UserPlus className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {scopedEnquiries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {scopedEnquiries.filter((e) => e.status === 'Tour Scheduled').length} campus tours scheduled
          </p>
        </div>
      </div>

      {/* Super Admin Governance Approval Queue */}
      {role === 'super_admin' && (pendingExpenses.length > 0 || pendingCancellations.length > 0) && (
        <div className="mb-6 rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Super Admin Approval Queue
                </h2>
                <p className="text-xs text-slate-500">
                  High-value expenses (&gt;₹10,000) and receipt cancellations requiring governance sign-off
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-amber-700">
              {pendingExpenses.length + pendingCancellations.length} pending
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {pendingExpenses.map((exp) => (
              <div
                key={exp.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{exp.description}</p>
                  <p className="text-xs text-slate-500">
                    {getBranchName(exp.branchId)} · {exp.category} · {formatShortDate(exp.date)} ·{' '}
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      {formatINR(exp.amount)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => decideExpenseApproval(exp.id, 'Rejected')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => decideExpenseApproval(exp.id, 'Approved')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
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
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      Receipt Cancellation · {tx.receiptNo} ({stu?.name || 'Student'})
                    </p>
                    <p className="text-xs text-slate-500">
                      {getBranchName(tx.branchId)} · {tx.remarks} ·{' '}
                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                        {formatINR(tx.amount)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestOrApproveReceiptCancel(tx.id)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-700 text-xs font-medium text-white hover:bg-rose-800 transition-colors shrink-0"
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
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Class-Wise Enrollment Breakdown</h2>
            <p className="text-xs text-slate-500">
              Active students distributed across Playgroup, Nursery, Jr. KG, Sr. KG &amp; Daycare
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classWiseData} margin={{top: 8, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="className" tick={{fontSize: 12, fill: '#475569'}} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{fontSize: 12, fill: '#475569'}} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{fill: '#f1f5f9'}}
                  contentStyle={{borderRadius: 12, borderColor: '#e2e8f0', fontSize: 12}}
                />
                <Bar dataKey="students" name="Students" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {classWiseData.map((entry, idx) => (
                    <Cell key={entry.className} fill={CLASS_COLORS[idx % CLASS_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Branch-Wise Fee Collection vs. Expenses
            </h2>
            <p className="text-xs text-slate-500">
              Monthly financial comparison across campuses (INR)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchFinanceData} margin={{top: 8, right: 12, left: 4, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="branch" tick={{fontSize: 12, fill: '#475569'}} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  tick={{fontSize: 12, fill: '#475569'}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => formatINR(Number(value))}
                  cursor={{fill: '#f1f5f9'}}
                  contentStyle={{borderRadius: 12, borderColor: '#e2e8f0', fontSize: 12}}
                />
                <Bar dataKey="Collected" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Expenses" fill="#94a3b8" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Branch Health Summary */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Branch Operations Summary</h2>
            <p className="text-xs text-slate-500">Live headcount, fee recovery, and expenditure per campus</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('branches')}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            Manage Branches
          </button>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-3 px-5">Branch</th>
                <th className="py-3 px-4 text-right">Students</th>
                <th className="py-3 px-4 text-right">Collected</th>
                <th className="py-3 px-4 text-right">Pending Dues</th>
                <th className="py-3 px-4 text-right">Expenses</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {branches.map((br) => {
                const brStudents = students.filter((s) => s.branchId === br.id && s.status === 'Active');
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
                  <tr key={br.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{br.name}</p>
                      <p className="text-xs text-slate-500">
                        {br.code} · Prefix {br.receiptPrefix}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {brStudents.length}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                      {formatINR(brCollected)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                      {formatINR(brDues)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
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

        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {branches.map((br) => {
            const brStudents = students.filter((s) => s.branchId === br.id && s.status === 'Active');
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
                    <p className="text-sm font-semibold text-slate-900">{br.name}</p>
                    <p className="text-xs text-slate-500">
                      {br.code} · {brStudents.length} students
                    </p>
                  </div>
                  <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <span className="text-slate-500 block">Collected</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(brCollected)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <span className="text-slate-500 block">Pending Dues</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700">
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
          <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>
            Unified Admin View — use the Branch Switcher in the header to operate across all campuses.
          </span>
        </p>
      )}
    </div>
  );
};
