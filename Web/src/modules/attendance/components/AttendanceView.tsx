import React, {useMemo, useState} from 'react';
import {CalendarCheck2, CheckCircle2, XCircle} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  AttendanceStatus,
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
} from '../../../shared/types/erp';
import {
  formatShortDate,
  formatTime12,
  getDistinctClasses,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  KpiCard,
  PageHeader,
  PastelSelect,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Absent'];

export const AttendanceView: React.FC = () => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    parentStudentId,
    branches,
    divisions,
    students,
    attendance,
    getBranchName,
    markAttendance,
  } = useERP();

  const fixedBranch =
    role === 'teacher'
      ? teacherScope.branchId
      : role === 'branch_head'
        ? branchHeadBranchId
        : selectedBranchId !== 'ALL'
          ? selectedBranchId
          : null;

  const [branchId, setBranchId] = useState(fixedBranch || branches[0]?.id || 'br-main');
  const [className, setClassName] = useState<ClassName>(
    hasRole('teacher') ? teacherScope.className : 'Nursery',
  );
  const [divisionName, setDivisionName] = useState<DivisionName>(
    hasRole('teacher') ? teacherScope.divisionName : 'Division A',
  );
  const [date, setDate] = useState(TODAY_ISO);

  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    if (!child) return null;
    const rawHistory = attendance
      .filter((a) => a.studentId === child.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const hasTodayRecord = rawHistory.some((a) => a.date === TODAY_ISO);
    const history =
      child.status === 'Active' && !hasTodayRecord
        ? [
            {
              id: `att-${child.id}-${TODAY_ISO}`,
              ownerId: child.ownerId,
              studentId: child.id,
              branchId: child.branchId,
              className: child.className,
              divisionName: child.divisionName,
              date: TODAY_ISO,
              status: 'Present' as AttendanceStatus,
              markedBy: 'Class Teacher',
            },
            ...rawHistory,
          ]
        : rawHistory;

    return (
      <div>
        <PageHeader
          eyebrow="Attendance"
          title="Attendance Record"
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
        />
        <div className="luxury-card rounded-3xl divide-y divide-[#F2EEF7] overflow-hidden">
          {history.map((rec) => (
            <div key={rec.id} className="px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{formatShortDate(rec.date)}</p>
                <p className="text-xs text-slate-500">
                  Taken by {rec.markedBy}
                  {rec.checkInTime ? ` · In ${formatTime12(rec.checkInTime)}` : ''}
                  {rec.checkOutTime ? ` · Out ${formatTime12(rec.checkOutTime)}` : ''}
                </p>
              </div>
              <StatusLabel label={rec.status} tone={getToneForStatus(rec.status)} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const activeBranch = fixedBranch || branchId;
  const activeClass = role === 'teacher' ? teacherScope.className : className;
  const activeDiv = role === 'teacher' ? teacherScope.divisionName : divisionName;

  const roster = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status === 'Active' &&
          s.branchId === activeBranch &&
          s.className === activeClass &&
          s.divisionName === activeDiv,
      ),
    [students, activeBranch, activeClass, activeDiv],
  );

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    roster.forEach((stu) => {
      const rec = attendance.find((a) => a.studentId === stu.id && a.date === date);
      const effectiveStatus: AttendanceStatus = rec?.status === 'Absent' ? 'Absent' : 'Present';
      if (effectiveStatus === 'Present') present++;
      else absent++;
    });
    return {present, absent};
  }, [roster, attendance, date]);

  return (
    <div>
      <PageHeader
        eyebrow="Daily Attendance"
        title="Class Attendance"
        subtitle="Daily student attendance by branch, class, and division"
      />

      <div className="luxury-card rounded-3xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Branch</label>
          <PastelSelect
            ariaLabel="Branch"
            disabled={!!fixedBranch}
            value={activeBranch}
            onChange={setBranchId}
            options={branches.map((b) => ({value: b.id, label: b.name}))}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Class</label>
          <PastelSelect
            ariaLabel="Class"
            disabled={role === 'teacher'}
            value={activeClass}
            onChange={(v) => setClassName(v as ClassName)}
            options={getDistinctClasses(divisions, activeBranch, CLASS_NAMES).map((cls) => ({
              value: cls,
              label: cls,
            }))}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Division</label>
          <PastelSelect
            ariaLabel="Division"
            disabled={role === 'teacher'}
            value={activeDiv}
            onChange={(v) => setDivisionName(v as DivisionName)}
            options={DIVISION_NAMES.map((div) => ({value: div, label: div}))}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClassName}
          />
        </div>
      </div>

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <KpiCard
          tone="emerald"
          icon={CheckCircle2}
          label="Present"
          value={summary.present}
          compact
        />
        <KpiCard
          tone="rose"
          icon={XCircle}
          label="Absent"
          value={summary.absent}
          compact
        />
      </div>

      {roster.length === 0 ? (
        <EmptyState
          icon={CalendarCheck2}
          title="No students in this Class & Division"
          description={`Switch to another Class or Division for ${getBranchName(activeBranch)}.`}
        />
      ) : (
        <div className="space-y-3">
          {roster.map((stu) => {
            const rec = attendance.find((a) => a.studentId === stu.id && a.date === date);
            const effectiveStatus: AttendanceStatus = rec?.status === 'Absent' ? 'Absent' : 'Present';
            return (
              <div
                key={stu.id}
                className="luxury-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stu.id)}`}
                  >
                    {getInitials(stu.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                    <p className="text-xs text-slate-500">
                      <span>{stu.admissionNo}</span> · {stu.parentName}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {STATUS_OPTIONS.map((st) => {
                      const active = effectiveStatus === st;
                      const activeStyles =
                        st === 'Present'
                          ? 'bg-[#D1FAE5] text-[#065F46] border-[#6EE7B7] shadow-2xs'
                          : 'bg-[#FFE4E8] text-[#9F1239] border-[#FDA4AF] shadow-2xs';
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={role === 'owner'}
                          onClick={() => {
                            if (role !== 'owner') {
                              markAttendance({student: stu, date, status: st});
                            }
                          }}
                          className={`min-h-[36px] px-3.5 py-1.5 rounded-2xl border text-xs font-semibold transition-all whitespace-nowrap ${
                            role === 'owner' ? 'cursor-default' : ''
                          } ${
                            active
                              ? activeStyles
                              : 'bg-white text-slate-600 border-[#EAE6F0] hover:bg-[#FAF9FC]'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
