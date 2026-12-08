import React, {useMemo, useState} from 'react';
import {Clock, LogIn, LogOut} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  AttendanceStatus,
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
} from '../../types/erp';
import {TODAY_ISO} from '../../data/seedData';
import {formatShortDate, getInitials} from '../../lib/formatters';
import {
  EmptyState,
  getToneForStatus,
  inputClassName,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Absent', 'Half-Day'];

export const AttendanceView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    teacherScope,
    parentStudentId,
    branches,
    students,
    attendance,
    getBranchName,
    markAttendance,
    logDaycareTime,
  } = useERP();

  const [branchId, setBranchId] = useState(
    role === 'teacher'
      ? teacherScope.branchId
      : selectedBranchId === 'ALL'
        ? branches[0]?.id || 'br-main'
        : selectedBranchId,
  );
  const [className, setClassName] = useState<ClassName>(
    role === 'teacher' ? teacherScope.className : 'Nursery',
  );
  const [divisionName, setDivisionName] = useState<DivisionName>(
    role === 'teacher' ? teacherScope.divisionName : 'Division A',
  );
  const [date, setDate] = useState(TODAY_ISO);

  // Parent Read-Only History View
  if (role === 'parent') {
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    const history = attendance
      .filter((a) => a.studentId === child.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    return (
      <div>
        <PageHeader
          title="Attendance History"
          subtitle={`${child.name} · ${child.className} · ${child.divisionName} · ${getBranchName(child.branchId)}`}
        />
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {history.map((rec) => (
            <div
              key={rec.id}
              className="px-5 py-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {formatShortDate(rec.date)}
                </p>
                <p className="text-xs text-slate-500">
                  Marked by {rec.markedBy}
                  {rec.checkInTime ? ` · In ${rec.checkInTime}` : ''}
                  {rec.checkOutTime ? ` · Out ${rec.checkOutTime}` : ''}
                </p>
              </div>
              <StatusLabel label={rec.status} tone={getToneForStatus(rec.status)} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const activeBranch =
    role === 'teacher'
      ? teacherScope.branchId
      : selectedBranchId !== 'ALL'
        ? selectedBranchId
        : branchId;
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
    let halfDay = 0;
    roster.forEach((stu) => {
      const rec = attendance.find((a) => a.studentId === stu.id && a.date === date);
      if (rec?.status === 'Present') present++;
      else if (rec?.status === 'Absent') absent++;
      else if (rec?.status === 'Half-Day') halfDay++;
    });
    return {present, absent, halfDay};
  }, [roster, attendance, date]);

  return (
    <div>
      <PageHeader
        title="Daily Attendance & Daycare Check-In/Out"
        subtitle="Select Branch, Class, Division, and Date — one-tap Present, Absent, or Half-Day controls"
      />

      {/* Selector Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Branch</label>
          <select
            disabled={role === 'teacher' || selectedBranchId !== 'ALL'}
            value={activeBranch}
            onChange={(e) => setBranchId(e.target.value)}
            className={`${selectClassName} disabled:bg-slate-50 disabled:text-slate-500`}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Class</label>
          <select
            disabled={role === 'teacher'}
            value={activeClass}
            onChange={(e) => setClassName(e.target.value as ClassName)}
            className={`${selectClassName} disabled:bg-slate-50 disabled:text-slate-500`}
          >
            {CLASS_NAMES.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Division</label>
          <select
            disabled={role === 'teacher'}
            value={activeDiv}
            onChange={(e) => setDivisionName(e.target.value as DivisionName)}
            className={`${selectClassName} disabled:bg-slate-50 disabled:text-slate-500`}
          >
            {DIVISION_NAMES.map((div) => (
              <option key={div} value={div}>
                {div}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClassName}
          />
        </div>
      </div>

      {/* Live Attendance Summary Strip */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center">
          <span className="text-xs text-slate-500 block">Present</span>
          <span className="text-xl font-bold font-mono tabular-nums text-emerald-700">
            {summary.present}
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center">
          <span className="text-xs text-slate-500 block">Half-Day</span>
          <span className="text-xl font-bold font-mono tabular-nums text-amber-700">
            {summary.halfDay}
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-center">
          <span className="text-xs text-slate-500 block">Absent</span>
          <span className="text-xl font-bold font-mono tabular-nums text-rose-700">
            {summary.absent}
          </span>
        </div>
      </div>

      {roster.length === 0 ? (
        <EmptyState
          title="No students in this Class & Division"
          description={`Switch to another Class (e.g., Daycare or Playgroup) or Division for ${getBranchName(activeBranch)}.`}
        />
      ) : (
        <div className="space-y-3">
          {roster.map((stu) => {
            const rec = attendance.find((a) => a.studentId === stu.id && a.date === date);
            return (
              <div
                key={stu.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-teal-50 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
                    {getInitials(stu.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{stu.name}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{stu.admissionNo}</span> · {stu.parentName}
                    </p>
                    {stu.className === 'Daycare' && (
                      <p className="mt-1 text-xs font-mono text-teal-800 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          In: {rec?.checkInTime || '—'} · Out: {rec?.checkOutTime || '—'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  {/* One-tap 44px+ Attendance Buttons */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {STATUS_OPTIONS.map((st) => {
                      const active = rec?.status === st;
                      const activeStyles =
                        st === 'Present'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : st === 'Half-Day'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-rose-600 text-white border-rose-600';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => markAttendance({student: stu, date, status: st})}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? activeStyles
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>

                  {/* Daycare Check-In / Check-Out Timestamps */}
                  {stu.className === 'Daycare' && (
                    <div className="grid grid-cols-2 gap-1.5 sm:pl-2 sm:border-l sm:border-slate-200">
                      <button
                        type="button"
                        onClick={() => logDaycareTime({student: stu, date, type: 'checkIn'})}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-900 text-xs font-semibold hover:bg-teal-100 transition-colors whitespace-nowrap"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Check In</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => logDaycareTime({student: stu, date, type: 'checkOut'})}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Check Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
