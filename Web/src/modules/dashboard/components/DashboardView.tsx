import React, {useMemo, useState} from 'react';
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
  Baby,
  Bell,
  BookOpenCheck,
  CalendarCheck2,
  CheckCircle2,
  ReceiptIndianRupee,
  ShoppingBag,
  Sparkles,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  isAdminTierRole,
  NavSection,
  ROLE_LABELS,
} from '../../../shared/types/erp';
import {
  computeDaycareHourlyChargeSnapshot,
  formatINR,
  formatShortDate,
  formatTime12,
  getDistinctClasses,
  getGreeting,
  getParentHonorific,
  resolveStudentFeeSnapshot,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  getToneForStatus,
  KpiCard,
  PageHeader,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';
import {BranchHeadDashboard} from './BranchHeadDashboard';
import {StoreCouponsPanel} from '../../students/components/StoreCouponsPanel';
import {StorePurchaseModal} from '../../students/components/StorePurchaseModal';
import {MyPaidLeaveWidget} from '../../operations/components/StaffLeaveAllotmentCard';

const CLASS_PASTELS = ['#FDA4AF', '#FDBA74', '#FDE047', '#86EFAC', '#93C5FD'];

export const DashboardView: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const [storePurchaseOpen, setStorePurchaseOpen] = useState(false);
  const {
    role,
    profile,
    selectedBranchId,
    teacherScope,
    parentStudentId,
    academicSessions,
    branches,
    divisions,
    students,
    attendance,
    feeHeads,
    feeStructures,
    transactions,
    expenses,
    enquiries,
    diaryEntries,
    circulars,
    daycareChildren,
    daycareAttendance,
    getBranchName,
  } = useERP();

  if (role === 'branch_head') {
    return <BranchHeadDashboard onNavigate={onNavigate} />;
  }

  // Scoped Parent Dashboard
  if (role === 'parent') {
    const matchedStudent =
      students.find(
        (s) => s.id === parentStudentId || s.promotedFromStudentId === parentStudentId,
      ) ||
      (students.length > 0 && !daycareChildren.some((d) => d.id === parentStudentId)
        ? students[0]
        : null);
    const daycareOnlyChild = !matchedStudent
      ? daycareChildren.find((d) => d.id === parentStudentId) || null
      : null;

    if (daycareOnlyChild) {
      const snap = computeDaycareHourlyChargeSnapshot(daycareOnlyChild, daycareAttendance);
      const isHourly = daycareOnlyChild.billingType === 'hourly';
      const recentLogs = daycareAttendance
        .filter((a) => a.childId === daycareOnlyChild.id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6);

      return (
        <div>
          <PageHeader
            eyebrow="Parent View · Daycare"
            title={getGreeting(daycareOnlyChild.parentName)}
            subtitle={`${daycareOnlyChild.childName} · ${daycareOnlyChild.enrollmentNo} · ${getBranchName(daycareOnlyChild.branchId)}`}
            actions={
              <button
                type="button"
                onClick={() => onNavigate('daycare')}
                className={primaryButtonClassName}
              >
                <Baby className="w-4 h-4" />
                <span>Daycare &amp; Pay Online</span>
              </button>
            }
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
            <KpiCard
              tone="emerald"
              icon={CalendarCheck2}
              label="Today / Recent Check-In"
              value={
                snap.liveSessionInTime
                  ? `In · ${formatTime12(snap.liveSessionInTime)}`
                  : recentLogs[0]?.status || 'Not Marked'
              }
              badge={
                <StatusLabel
                  label={
                    snap.liveSessionInTime
                      ? 'Checked In'
                      : recentLogs[0]?.status || daycareOnlyChild.status
                  }
                  tone={getToneForStatus(
                    snap.liveSessionInTime
                      ? 'Present'
                      : recentLogs[0]?.status || daycareOnlyChild.status,
                  )}
                />
              }
              subtitle={
                isHourly
                  ? `Total Hours: ${snap.totalHoursTillNow} hrs @ ${formatINR(daycareOnlyChild.hourlyRate)}/hr`
                  : `Schedule: ${formatTime12(daycareOnlyChild.scheduledInTime)}–${formatTime12(daycareOnlyChild.scheduledOutTime)}`
              }
            />

            <KpiCard
              tone="amber"
              icon={ReceiptIndianRupee}
              label="Daycare Balance Due"
              value={formatINR(snap.balanceTillNow)}
              badge={
                <StatusLabel
                  label={snap.balanceTillNow > 0 ? 'Due' : 'Paid'}
                  tone={snap.balanceTillNow > 0 ? 'rose' : 'emerald'}
                />
              }
              subtitle={`Paid ${formatINR(daycareOnlyChild.paidAmount)} of ${formatINR(snap.chargedTillNow)}`}
            />

            <KpiCard
              tone="lavender"
              icon={Baby}
              label="Gate Pass & Payment"
              value="Active"
              subtitle="Download Gate Pass QR or pay via Dummy Gateway"
            />
          </div>

          <div className="luxury-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#ECFDF5]">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daycare Attendance, Gate Pass &amp; Online Fee Payment
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                View daily In/Out timings, download {daycareOnlyChild.childName}&apos;s QR Gate Pass PDF, or pay daycare fees online.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('daycare')}
              className={primaryButtonClassName}
            >
              <span>Open Daycare Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      );
    }

    const child = matchedStudent || students[0];
    if (!child) return null;
    const childAtt = attendance
      .filter((a) => a.studentId === child.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const childStudyNotes = diaryEntries.filter(
      (d) =>
        d.studentId === child.id ||
        (d.branchId === child.branchId &&
          d.className === child.className &&
          (!d.divisionName || d.divisionName === child.divisionName)),
    );
    const childCirculars = circulars.filter(
      (c) =>
        c.audience !== 'staff_only' &&
        c.publishedByRole !== 'owner' &&
        (c.targetBranchId === 'ALL' || c.targetBranchId === child.branchId) &&
        (c.targetClass === 'ALL' || c.targetClass === child.className) &&
        (c.targetDivision === 'ALL' || c.targetDivision === child.divisionName),
    );
    const activeFeeHeads = feeHeads.filter((h) => h.isActive);
    const {
      netFee,
      balance: pendingDue,
      feeState: feeStatus,
    } = resolveStudentFeeSnapshot(
      child,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
    );
    const presentCount = childAtt.filter((a) => a.status !== 'Absent').length;
    const attRate = childAtt.length ? Math.round((presentCount / childAtt.length) * 100) : 100;

    return (
      <div>
        <PageHeader
          eyebrow="Parent View"
          title={getGreeting(
            parentStudentId === 'stu-01' ? profile?.displayName || child.parentName : child.parentName,
            getParentHonorific(
              parentStudentId === 'stu-01' ? profile?.displayName || child.parentName : child.parentName,
              child,
            ),
          )}
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
          actions={
            <div className="flex flex-wrap sm:flex-nowrap w-full sm:w-auto items-center gap-2">
              <button
                type="button"
                onClick={() => setStorePurchaseOpen(true)}
                className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#9333EA] px-3 sm:px-4 py-2 text-[12.5px] sm:text-[13px] font-semibold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>Purchase Store Items</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('fees')}
                className={`${secondaryButtonClassName} flex-1 sm:flex-none px-3 sm:px-4 text-[12.5px] sm:text-[13px]`}
              >
                <ReceiptIndianRupee className="w-4 h-4 shrink-0" />
                <span>Fee Receipts</span>
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
          <KpiCard
            tone="emerald"
            compact
            icon={CalendarCheck2}
            label="Attendance"
            value={`${attRate}%`}
            badge={
              <StatusLabel
                label={childAtt[0]?.status || 'Present'}
                tone={getToneForStatus(childAtt[0]?.status || 'Present')}
              />
            }
            subtitle={`Last marked: ${childAtt[0] ? formatShortDate(childAtt[0].date) : 'Today'}`}
          />

          <KpiCard
            tone="amber"
            compact
            icon={ReceiptIndianRupee}
            label="Fee Balance"
            value={formatINR(pendingDue)}
            badge={<StatusLabel label={feeStatus} tone={getToneForStatus(feeStatus)} />}
            subtitle={`Paid ${formatINR(child.paidAmount)} / ${formatINR(netFee)}`}
          />

          <KpiCard
            tone="lavender"
            compact
            icon={Bell}
            label="School Notices"
            value={childCirculars.length}
            className="col-span-2 sm:col-span-1"
            badge={
              <span className="text-xs font-bold text-[#6D28D9] whitespace-nowrap">
                See all →
              </span>
            }
            subtitle={childCirculars[0]?.title || 'No recent notices'}
            onClick={() => onNavigate('activities-notices')}
          />
        </div>

        {daycareChildren.length > 0 && (
          <div className="mb-6 space-y-3">
            {daycareChildren.map((dc) => {
              const snap = computeDaycareHourlyChargeSnapshot(dc, daycareAttendance);
              const isHourly = dc.billingType === 'hourly';
              return (
                <div
                  key={dc.id}
                  className="luxury-card rounded-3xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] via-[#FAF8FF] to-white p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#047857]">
                        Daycare · {isHourly ? `Per Hour (${formatINR(dc.hourlyRate)}/hr)` : 'Fixed Monthly'}
                      </span>
                      {snap.liveSessionInTime && (
                        <span className="inline-flex items-center rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[10.5px] font-bold text-[#047857]">
                          Checked In since {formatTime12(snap.liveSessionInTime)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {dc.childName} ({dc.enrollmentNo}) · {getBranchName(dc.branchId)}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {isHourly
                        ? `${snap.totalHoursTillNow} hrs till current time · Paid ${formatINR(dc.paidAmount)} · Balance ${formatINR(snap.balanceTillNow)}`
                        : `Paid ${formatINR(dc.paidAmount)} · Balance ${formatINR(snap.balanceTillNow)}`}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="sm:text-right">
                      <span className="text-[11px] font-semibold text-[#065F46] block">
                        {isHourly ? 'Charged Till Current Time' : 'Monthly Fee'}
                      </span>
                      <strong className="text-lg font-bold text-[#047857] tabular-nums">
                        {formatINR(snap.chargedTillNow)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('daycare')}
                      className={secondaryButtonClassName}
                    >
                      <span>Daycare Details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <StoreCouponsPanel
          student={child}
          isParentView
          filter="active"
          hideWhenEmpty
          className="mb-6"
        />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 luxury-card rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFF9FA] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Study Notes</h2>
                <p className="text-xs text-slate-500">
                  {childStudyNotes[0]
                    ? `Latest: ${formatShortDate(childStudyNotes[0].date)} · ${childStudyNotes[0].teacherName}`
                    : 'No study notes posted yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('diary')}
                className="h-9 inline-flex items-center gap-1 text-xs font-bold text-[#BE123C] hover:underline px-2 shrink-0"
              >
                <span>Open Study Note</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {childStudyNotes.length > 0 ? (
              <div className="p-3.5 sm:p-4 space-y-2.5 bg-[#FCFBFE]">
                {childStudyNotes.slice(0, 3).map((note, idx) => {
                  const accentBars = [
                    'border-l-[#FB7185] from-[#FFF7F9] border-[#FECDD6]',
                    'border-l-[#A78BFA] from-[#FAF8FF] border-[#DDD6FE]',
                    'border-l-[#34D399] from-[#F3FDF8] border-[#A7F3D0]',
                  ];
                  const accent = accentBars[idx % accentBars.length];
                  const attCount = note.attachments?.length || 0;
                  const hasLink = Boolean(note.externalLink?.trim());
                  const linkHref = hasLink
                    ? /^https?:\/\//i.test(note.externalLink!.trim())
                      ? note.externalLink!.trim()
                      : `https://${note.externalLink!.trim()}`
                    : null;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onNavigate('diary')}
                      className={`w-full text-left rounded-2xl border border-l-4 ${accent} bg-gradient-to-r to-white p-3.5 space-y-1.5 shadow-[0_4px_14px_-10px_rgba(30,41,59,0.16)] hover:-translate-y-0.5 transition-all`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#EAE6F0] px-2.5 py-0.5 text-[10.5px] font-bold text-slate-800">
                          <span>{formatShortDate(note.date)}</span>
                          {note.date === TODAY_ISO && (
                            <span className="text-[#BE123C]">· Today</span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-500 font-semibold">
                          {note.teacherName}
                        </span>
                      </div>
                      <p className="text-[13px] text-slate-800 leading-relaxed line-clamp-2">
                        {note.activityNote}
                      </p>
                      {(attCount > 0 || linkHref) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px] font-semibold">
                          {attCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[#5B21B6]">
                              {attCount} file{attCount === 1 ? '' : 's'}
                            </span>
                          )}
                          {linkHref && /^https?:\/\//i.test(linkHref) && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 text-[#1D4ED8]">
                              Link
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-xs text-slate-500">No study notes posted yet.</div>
            )}
          </div>

          <div className="lg:col-span-2 luxury-card rounded-3xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Recent Notices</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('activities-notices')}
                  className="text-xs font-bold text-[#6D28D9] hover:underline"
                >
                  View all →
                </button>
              </div>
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

        <StorePurchaseModal
          open={storePurchaseOpen}
          student={child}
          onClose={() => setStorePurchaseOpen(false)}
        />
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
    const absentTodayIds = new Set(
      todayRecs.filter((a) => a.status === 'Absent').map((a) => a.studentId),
    );
    const presentToday = classStudents.filter((s) => !absentTodayIds.has(s.id)).length;

    return (
      <div>
        <PageHeader
          eyebrow="Teacher View"
          title={getGreeting(profile?.displayName || teacherScope.teacherName, 'Teacher')}
          subtitle={`${teacherScope.className} · ${teacherScope.divisionName} · ${getBranchName(teacherScope.branchId)} · ${formatShortDate(TODAY_ISO)}`}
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

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
          <KpiCard
            tone="lavender"
            compact
            icon={UsersRound}
            label="My Students"
            value={classStudents.length}
            subtitle={`${teacherScope.className} — ${teacherScope.divisionName}`}
            onClick={() => onNavigate('students')}
          />
          <KpiCard
            tone="emerald"
            compact
            icon={CalendarCheck2}
            label="Present Today"
            value={`${presentToday} / ${classStudents.length}`}
            subtitle={`${
              classStudents.length
                ? Math.round((presentToday / classStudents.length) * 100)
                : 0
            }% present`}
            onClick={() => onNavigate('attendance')}
          />
          <KpiCard
            tone="rose"
            compact
            icon={BookOpenCheck}
            label="Study Notes"
            className="col-span-2 sm:col-span-1"
            value={diaryEntries.filter((d) => d.className === teacherScope.className).length}
            subtitle="Add daily study note →"
            onClick={() => onNavigate('diary')}
          />
        </div>

        <div className="mb-5 sm:mb-6">
          <MyPaidLeaveWidget onOpenLeaves={() => onNavigate('leaves')} />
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
                      {stu.admissionNo} · Parent: {stu.parentName} (
                      <PhoneLink phone={stu.parentPhone} />)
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
                    label={rec?.status || 'Present'}
                    tone={getToneForStatus(rec?.status || 'Present')}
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

  const absentStudentIds = useMemo(
    () =>
      new Set(
        scopedAttendance.filter((a) => a.status === 'Absent').map((a) => a.studentId),
      ),
    [scopedAttendance],
  );
  const presentCount = scopedStudents.filter((s) => !absentStudentIds.has(s.id)).length;
  const attendancePct = scopedStudents.length
    ? Math.round((presentCount / scopedStudents.length) * 100)
    : 0;

  const activeFeeHeads = useMemo(() => feeHeads.filter((h) => h.isActive), [feeHeads]);
  const monthlyCollected = scopedTransactions.reduce((sum, t) => sum + t.amount, 0);
  const pendingDues = scopedStudents.reduce(
    (sum, s) =>
      sum +
      resolveStudentFeeSnapshot(s, feeStructures, activeFeeHeads, academicSessions, branches)
        .balance,
    0,
  );
  const isOwner = role === 'owner';
  const monthlyExpenses = isOwner ? scopedExpenses.reduce((sum, e) => sum + e.amount, 0) : 0;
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

  return (
    <div>
      {/* Luminous Pastel Silk Hero Banner */}
      <section className="pastel-hero-surface rounded-3xl overflow-hidden mb-6">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#FECDD6] px-3 py-1 text-[11px] font-bold tracking-wide text-[#BE123C] mb-2 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-[#FB7185]" />
              <span>
                {role === 'owner'
                  ? 'Owner Monitoring · View-Only & Expenses'
                  : role === 'super_admin'
                    ? 'Super Admin Overview · Income & Approvals'
                    : 'All Branches Overview'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {role === 'owner'
                ? 'School Monitoring, Expenses & Salary'
                : role === 'super_admin'
                  ? 'School Summary & Approvals'
                  : getGreeting(profile?.displayName || 'Suresh Nair')}
            </h1>
            <p className="mt-1 text-xs sm:text-[13px] text-slate-600 font-medium">
              {isAdminTierRole(role) ? 'School Overview · ' : ''}
              {getBranchName(selectedBranchId)} · Year 2026-27 ·{' '}
              {formatShortDate(TODAY_ISO)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwner ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className={secondaryButtonClassName}
                >
                  <Wallet className="w-4 h-4 text-[#C2410C]" />
                  <span>Expenses</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('salary')}
                  className={primaryButtonClassName}
                >
                  <ReceiptIndianRupee className="w-4 h-4" />
                  <span>Salary &amp; Bank PDF</span>
                </button>
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
        </div>
      </section>

      {/* Multicolor Pastel KPI Strip */}
      <div className={`grid grid-cols-2 ${isOwner ? 'xl:grid-cols-5' : 'xl:grid-cols-4'} gap-3 sm:gap-4 mb-6`}>
        <KpiCard
          tone="rose"
          icon={UsersRound}
          label="Total Students"
          value={scopedStudents.length}
          subtitle="Active enrolled students"
          onClick={isOwner ? undefined : () => onNavigate('students')}
        />

        <KpiCard
          tone="emerald"
          icon={CalendarCheck2}
          label="Present Today"
          value={`${attendancePct}%`}
          subtitle={`${presentCount} of ${scopedStudents.length} present`}
          onClick={isOwner ? undefined : () => onNavigate('attendance')}
        />

        <KpiCard
          tone="amber"
          icon={ReceiptIndianRupee}
          label="Fees Received"
          value={formatINR(monthlyCollected)}
          subtitle={
            <span className="text-[#B45309] font-semibold">
              Balance due: {formatINR(pendingDues)}
            </span>
          }
          onClick={isOwner ? undefined : () => onNavigate('fees')}
        />

        {isOwner && (
          <KpiCard
            tone="lavender"
            icon={Wallet}
            label="Expenses"
            value={formatINR(monthlyExpenses)}
            subtitle={`Net balance: ${netSurplus >= 0 ? '+' : ''}${formatINR(netSurplus)}`}
            onClick={() => onNavigate('expenses')}
          />
        )}

        <KpiCard
          tone="sky"
          icon={UserPlus}
          label="Enquiries"
          value={scopedEnquiries.length}
          subtitle={`${scopedEnquiries.filter((e) => e.status === 'Tour Scheduled').length} school visits booked`}
          onClick={isOwner ? undefined : () => onNavigate('admissions')}
        />
      </div>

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
              {isOwner ? 'Fees Received vs Expenses by Branch' : 'Fees Received by Branch'}
            </h2>
            <p className="text-xs text-slate-500">
              {isOwner
                ? 'Money received and spent at each branch (in ₹)'
                : 'Total fee collection at each branch (in ₹)'}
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
                {isOwner && (
                  <Bar dataKey="Expenses" fill="#C4B5FD" radius={[10, 10, 0, 0]} maxBarSize={32} />
                )}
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
              {isOwner
                ? 'Students, fees received, due amounts, and expenses for each branch'
                : 'Students, fees received, and due amounts for each branch'}
            </p>
          </div>
          {!isOwner && (
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="text-xs font-bold text-[#BE123C] hover:underline whitespace-nowrap"
            >
              Manage Branches
            </button>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFEBF5] text-xs font-bold text-slate-500 bg-[#FAF9FC]">
                <th className="py-3 px-5">Branch</th>
                <th className="py-3 px-4 text-right">Students</th>
                <th className="py-3 px-4 text-right">Fees Received</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                {isOwner && <th className="py-3 px-4 text-right">Expenses</th>}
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
                    {isOwner && (
                      <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                        {formatINR(brExp)}
                      </td>
                    )}
                    <td className="py-3.5 px-5 text-right">
                      <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="md:hidden p-3 space-y-3 bg-[#FAF8FF]/70">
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
              <div
                key={br.id}
                className="rounded-2xl bg-white border border-[#EAE6F0] border-t-[3px] border-t-[#FECDD6] shadow-sm p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{br.name}</p>
                    <p className="text-xs text-slate-500">
                      {br.code} · {brStudents.length} students
                    </p>
                  </div>
                  <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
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

      {isAdminTierRole(role) && (
        <p className="mt-4 text-xs text-slate-500 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" />
          <span>
            {ROLE_LABELS[role]} View — use the branch dropdown at the top to switch between branches.
          </span>
        </p>
      )}
    </div>
  );
};
