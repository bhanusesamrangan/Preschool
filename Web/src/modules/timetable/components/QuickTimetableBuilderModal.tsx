import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  BookOpen,
  Coffee,
  Copy,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import {
  ClassName,
  ClassSubject,
  StaffMember,
  TIMETABLE_DAYS,
  TimetableDay,
  TimetableEntryType,
} from '../../../shared/types/erp';
import {
  formatTime12,
  ParsedClassShift,
} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  TimePicker12,
} from '../../../shared/components/SharedUI';

interface BuilderRow {
  uid: string;
  durationMins: number;
  entryType: TimetableEntryType;
  subjectId: string;
  subjectName: string;
  staffId: string;
}

interface SlotPayloadItem {
  startTime: string;
  endTime: string;
  entryType: TimetableEntryType;
  subjectId?: string | null;
  subjectName: string;
  staffId?: string | null;
  teacherName?: string;
}

const DAY_LABELS: Record<TimetableDay, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
};

const DURATION_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90];

function addMinutes(time24: string, mins: number): string {
  const [hhStr, mmStr] = (time24 || '09:00').split(':');
  const total = Number(hhStr) * 60 + Number(mmStr) + mins;
  const clamped = Math.min(Math.max(total, 0), 23 * 60 + 59);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function makeUid(): string {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function cloneRows(src: BuilderRow[]): BuilderRow[] {
  return src.map((r) => ({...r, uid: makeUid()}));
}

/**
 * Distributes `targetTotal` minutes across `rows` cleanly (in 5-min steps when possible)
 * so the sum ALWAYS equals `targetTotal` down to the exact minute.
 */
function distributeDurationsToFit(
  weights: number[],
  targetTotal: number,
  lockedIndices: Set<number> = new Set(),
  lockedValues: Record<number, number> = {},
): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const safeTarget = Math.max(n * 5, Math.round(targetTotal));

  const result = new Array<number>(n).fill(5);
  let lockedSum = 0;
  const flexIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (lockedIndices.has(i) && typeof lockedValues[i] === 'number') {
      const v = Math.max(5, Math.round(lockedValues[i]));
      result[i] = v;
      lockedSum += v;
    } else {
      flexIndices.push(i);
    }
  }

  if (flexIndices.length === 0 || lockedSum >= safeTarget - flexIndices.length * 5) {
    const totalWeight = weights.reduce((a, b) => a + b, 0) || n;
    let allocated = 0;
    for (let i = 0; i < n; i += 1) {
      if (i === n - 1) {
        result[i] = Math.max(5, safeTarget - allocated);
      } else {
        const raw = (safeTarget * weights[i]) / totalWeight;
        const snapped = Math.max(5, Math.round(raw / 5) * 5);
        result[i] = snapped;
        allocated += snapped;
      }
    }
    const diff = safeTarget - result.reduce((a, b) => a + b, 0);
    if (diff !== 0) {
      result[n - 1] = Math.max(5, result[n - 1] + diff);
    }
    return result;
  }

  const remaining = safeTarget - lockedSum;
  const flexWeightSum =
    flexIndices.reduce((s, idx) => s + (weights[idx] || 1), 0) || flexIndices.length;

  let allocated = 0;
  for (let k = 0; k < flexIndices.length; k += 1) {
    const idx = flexIndices[k];
    if (k === flexIndices.length - 1) {
      result[idx] = Math.max(5, remaining - allocated);
    } else {
      const raw = (remaining * (weights[idx] || 1)) / flexWeightSum;
      const maxHere = remaining - allocated - (flexIndices.length - 1 - k) * 5;
      const snapped = Math.min(Math.max(5, Math.round(raw / 5) * 5), Math.max(5, maxHere));
      result[idx] = snapped;
      allocated += snapped;
    }
  }

  const finalDiff = safeTarget - result.reduce((a, b) => a + b, 0);
  if (finalDiff !== 0) {
    const adjustIdx = flexIndices[flexIndices.length - 1];
    result[adjustIdx] = Math.max(5, result[adjustIdx] + finalDiff);
  }
  return result;
}

function buildRoutineForDuration(
  totalMinutes: number,
  isAfternoon: boolean,
  availableSubjects: ClassSubject[],
  defaultStaffId: string,
  subjectOffset = 0,
): BuilderRow[] {
  const safeTotal = Math.max(60, totalMinutes);
  const isLongDay = safeTotal >= 300;
  const isShortSession = safeTotal <= 135;

  const greetingLabel = isAfternoon ? 'Welcome & Circle Time' : 'Morning Assembly';
  const snackLabel = isAfternoon ? 'Evening Snack Break' : 'Fruit & Snack Break';

  interface BlueprintItem {
    entryType: TimetableEntryType;
    label: string;
    weight: number;
    fixedMins?: number;
  }

  let blueprint: BlueprintItem[];

  if (isShortSession) {
    blueprint = [
      {entryType: 'Assembly', label: greetingLabel, weight: 0.5, fixedMins: 15},
      {entryType: 'Period', label: 'Language & Rhymes', weight: 1},
      {entryType: 'Break', label: snackLabel, weight: 0.6, fixedMins: 15},
      {entryType: 'Period', label: 'Numbers & Shapes', weight: 1},
      {entryType: 'Activity', label: 'Art & Free Play', weight: 0.9},
    ];
  } else if (isLongDay) {
    blueprint = [
      {entryType: 'Assembly', label: greetingLabel, weight: 0.5, fixedMins: 15},
      {entryType: 'Period', label: 'English Phonics', weight: 1},
      {entryType: 'Period', label: 'Numbers & Counting', weight: 1},
      {entryType: 'Break', label: snackLabel, weight: 0.6, fixedMins: 25},
      {entryType: 'Period', label: 'General Awareness', weight: 1},
      {entryType: 'Break', label: 'Lunch Break', weight: 0.8, fixedMins: 35},
      {entryType: 'Break', label: 'Nap / Quiet Rest', weight: 1.4},
      {entryType: 'Activity', label: 'Art & Outdoor Play', weight: 1.1},
    ];
  } else {
    const includeFourPeriods = safeTotal >= 200;
    blueprint = includeFourPeriods
      ? [
          {entryType: 'Assembly', label: greetingLabel, weight: 0.5, fixedMins: 15},
          {entryType: 'Period', label: 'Language & Stories', weight: 1},
          {entryType: 'Period', label: 'Numbers & Shapes', weight: 1},
          {entryType: 'Break', label: snackLabel, weight: 0.6, fixedMins: 25},
          {entryType: 'Period', label: 'General Awareness', weight: 1},
          {entryType: 'Period', label: 'Rhymes & Music', weight: 1},
          {entryType: 'Activity', label: 'Outdoor / Art Play', weight: 0.9},
        ]
      : [
          {entryType: 'Assembly', label: greetingLabel, weight: 0.5, fixedMins: 15},
          {entryType: 'Period', label: 'Language & Rhymes', weight: 1},
          {entryType: 'Period', label: 'Numbers & Shapes', weight: 1},
          {entryType: 'Break', label: snackLabel, weight: 0.6, fixedMins: 25},
          {entryType: 'Period', label: 'General Awareness', weight: 1},
          {entryType: 'Activity', label: 'Art & Free Play', weight: 1},
        ];
  }

  const locked = new Set<number>();
  const lockedValues: Record<number, number> = {};
  blueprint.forEach((b, idx) => {
    if (b.fixedMins) {
      locked.add(idx);
      lockedValues[idx] = b.fixedMins;
    }
  });

  const durations = distributeDurationsToFit(
    blueprint.map((b) => b.weight),
    safeTotal,
    locked,
    lockedValues,
  );

  let subIdx = subjectOffset;
  return blueprint.map((item, idx) => {
    let subjectId = '';
    let subjectName = item.label;
    if (item.entryType === 'Period' && availableSubjects.length > 0) {
      const sub = availableSubjects[subIdx % availableSubjects.length];
      subjectId = sub.id;
      subjectName = sub.name;
      subIdx += 1;
    }
    const staffId =
      item.entryType === 'Period' || item.entryType === 'Activity' ? defaultStaffId : '';
    return {
      uid: makeUid(),
      durationMins: durations[idx],
      entryType: item.entryType,
      subjectId,
      subjectName,
      staffId,
    };
  });
}

function makeTimedRows(rows: BuilderRow[], startTime: string) {
  let cursor = startTime;
  return rows.map((row) => {
    const slotStart = cursor;
    const slotEnd = addMinutes(cursor, row.durationMins);
    cursor = slotEnd;
    return {...row, startTime: slotStart, endTime: slotEnd};
  });
}

export const QuickTimetableBuilderModal: React.FC<{
  open: boolean;
  onClose: () => void;
  branchId: string;
  branchName: string;
  className: ClassName;
  divisionName: string;
  classShift: ParsedClassShift | null;
  mixedShifts?: boolean;
  availableSubjects: ClassSubject[];
  branchStaff: StaffMember[];
  defaultStaffId: string;
  hasExistingSlots: boolean;
  onBuild: (input: {
    branchId: string;
    className: ClassName;
    divisionName?: string;
    daysOfWeek?: TimetableDay[];
    replaceExisting: boolean;
    slots?: SlotPayloadItem[];
    dayEntries?: Array<{dayOfWeek: TimetableDay; slots: SlotPayloadItem[]}>;
  }) => Promise<void>;
}> = ({
  open,
  onClose,
  branchId,
  branchName,
  className,
  divisionName,
  classShift,
  mixedShifts = false,
  availableSubjects,
  branchStaff,
  defaultStaffId,
  hasExistingSlots,
  onBuild,
}) => {
  const [activeDay, setActiveDay] = useState<TimetableDay>('Mon');
  const [manualStartTime, setManualStartTime] = useState('09:00');
  const [daysOfWeek, setDaysOfWeek] = useState<TimetableDay[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
  ]);
  const [bulkTeacherId, setBulkTeacherId] = useState(defaultStaffId);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [dayRowsMap, setDayRowsMap] = useState<Partial<Record<TimetableDay, BuilderRow[]>>>({});
  const [error, setError] = useState('');
  const [building, setBuilding] = useState(false);

  const effectiveStartTime = classShift ? classShift.startTime : manualStartTime;
  const isAfternoon = Number((effectiveStartTime || '09:00').split(':')[0]) >= 12;

  useEffect(() => {
    if (!open) return;
    const defaultDays: TimetableDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const totalMins = classShift ? classShift.totalMinutes : 210;
    const afternoon = Number((classShift?.startTime || '09:00').split(':')[0]) >= 12;
    const nextMap: Partial<Record<TimetableDay, BuilderRow[]>> = {};
    defaultDays.forEach((day, idx) => {
      nextMap[day] = buildRoutineForDuration(
        totalMins,
        afternoon,
        availableSubjects,
        defaultStaffId,
        availableSubjects.length > 1 ? idx : 0,
      );
    });
    setActiveDay('Mon');
    setManualStartTime(classShift?.startTime || '09:00');
    setDaysOfWeek(defaultDays);
    setBulkTeacherId(defaultStaffId);
    setReplaceExisting(true);
    setDayRowsMap(nextMap);
    setError('');
  }, [open, classShift?.startTime, classShift?.totalMinutes, defaultStaffId, availableSubjects]);

  // Keep ordered selected days
  const orderedSelectedDays = useMemo(
    () => TIMETABLE_DAYS.filter((d) => daysOfWeek.includes(d)),
    [daysOfWeek],
  );

  // Current rows being edited for the active day
  const rows = dayRowsMap[activeDay] || [];

  const setCurrentRows = (updater: (prev: BuilderRow[]) => BuilderRow[]) => {
    setDayRowsMap((prev) => ({
      ...prev,
      [activeDay]: updater(prev[activeDay] || []),
    }));
  };

  const timedRows = useMemo(
    () => makeTimedRows(rows, effectiveStartTime),
    [rows, effectiveStartTime],
  );

  const usedMinutes = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(r.durationMins) || 0), 0),
    [rows],
  );
  const diffMinutes = classShift ? classShift.totalMinutes - usedMinutes : 0;

  // Check if any selected day is over class end time
  const overLimitDay = useMemo(() => {
    if (!classShift) return null;
    for (const day of orderedSelectedDays) {
      const list = dayRowsMap[day] || [];
      const sum = list.reduce((acc, r) => acc + (Number(r.durationMins) || 0), 0);
      if (sum > classShift.totalMinutes) return day;
    }
    return null;
  }, [classShift, orderedSelectedDays, dayRowsMap]);

  const toggleDay = (day: TimetableDay) => {
    setDaysOfWeek((prev) => {
      let next: TimetableDay[];
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        next = prev.filter((d) => d !== day);
      } else {
        next = [...prev, day];
      }
      if (!prev.includes(day) && !dayRowsMap[day]) {
        const seed = dayRowsMap[activeDay] || [];
        const cloned =
          seed.length > 0
            ? cloneRows(seed)
            : buildRoutineForDuration(
                classShift ? classShift.totalMinutes : 210,
                isAfternoon,
                availableSubjects,
                bulkTeacherId,
              );
        setDayRowsMap((m) => ({...m, [day]: cloned}));
      }
      if (prev.includes(day) && activeDay === day) {
        const ordered = TIMETABLE_DAYS.filter((d) => next.includes(d));
        setActiveDay(ordered[0] || 'Mon');
      }
      return next;
    });
    setError('');
  };

  const applyQuickDaysPreset = (targetDays: TimetableDay[]) => {
    setDaysOfWeek(targetDays);
    const seed = dayRowsMap[activeDay] || [];
    setDayRowsMap((prev) => {
      const next = {...prev};
      for (const d of targetDays) {
        if (!next[d] || next[d]!.length === 0) {
          next[d] =
            seed.length > 0
              ? cloneRows(seed)
              : buildRoutineForDuration(
                  classShift ? classShift.totalMinutes : 210,
                  isAfternoon,
                  availableSubjects,
                  bulkTeacherId,
                );
        }
      }
      return next;
    });
    if (!targetDays.includes(activeDay)) {
      setActiveDay(targetDays[0] || 'Mon');
    }
    setError('');
  };

  const updateRow = (uid: string, patch: Partial<BuilderRow>) => {
    setCurrentRows((prev) => prev.map((r) => (r.uid === uid ? {...r, ...patch} : r)));
    setError('');
  };

  const removeRow = (uid: string) => {
    setCurrentRows((prev) => prev.filter((r) => r.uid !== uid));
    setError('');
  };

  const appendRow = (entryType: TimetableEntryType) => {
    const label =
      entryType === 'Break'
        ? isAfternoon
          ? 'Evening Snack Break'
          : 'Fruit & Snack Break'
        : entryType === 'Assembly'
          ? isAfternoon
            ? 'Welcome & Circle Time'
            : 'Morning Assembly'
          : entryType === 'Activity'
            ? 'Art & Free Play'
            : '';
    const defaultDur = entryType === 'Assembly' ? 15 : entryType === 'Break' ? 20 : 30;
    const durationMins =
      classShift && diffMinutes > 0 ? Math.min(defaultDur, Math.max(5, diffMinutes)) : defaultDur;
    setCurrentRows((prev) => [
      ...prev,
      {
        uid: makeUid(),
        durationMins,
        entryType,
        subjectId: '',
        subjectName: label,
        staffId: entryType === 'Period' || entryType === 'Activity' ? bulkTeacherId : '',
      },
    ]);
    setError('');
  };

  const handleAutoFitToClassTime = () => {
    if (!classShift || rows.length === 0) return;
    const locked = new Set<number>();
    const lockedValues: Record<number, number> = {};
    rows.forEach((r, idx) => {
      if (r.entryType === 'Assembly' && r.durationMins <= 20) {
        locked.add(idx);
        lockedValues[idx] = r.durationMins;
      }
    });
    const fitted = distributeDurationsToFit(
      rows.map((r) => (r.entryType === 'Break' ? 0.7 : 1)),
      classShift.totalMinutes,
      locked,
      lockedValues,
    );
    setCurrentRows((prev) => prev.map((r, idx) => ({...r, durationMins: fitted[idx]})));
    setError('');
  };

  const handleApplyTeacherToAll = (staffId: string) => {
    setBulkTeacherId(staffId);
    const applyPatch = (list: BuilderRow[]) =>
      list.map((r) =>
        r.entryType === 'Period' || r.entryType === 'Activity' ? {...r, staffId} : r,
      );
    setDayRowsMap((prev) => {
      const next = {...prev};
      for (const d of orderedSelectedDays) {
        if (next[d]) next[d] = applyPatch(next[d]!);
      }
      return next;
    });
  };

  const handleAutoFillSubjects = () => {
    if (availableSubjects.length === 0) return;
    const dayIdx = Math.max(0, orderedSelectedDays.indexOf(activeDay));
    let idx = dayIdx;
    setCurrentRows((prev) =>
      prev.map((r) => {
        if (r.entryType !== 'Period') return r;
        const sub = availableSubjects[idx % availableSubjects.length];
        idx += 1;
        return {...r, subjectId: sub.id, subjectName: sub.name};
      }),
    );
  };

  const handleCopyActiveDayToAll = () => {
    const source = dayRowsMap[activeDay] || [];
    if (source.length === 0) return;
    setDayRowsMap((prev) => {
      const next = {...prev};
      for (const d of orderedSelectedDays) {
        if (d !== activeDay) {
          next[d] = cloneRows(source);
        }
      }
      return next;
    });
    setError('');
  };

  const toSlotPayloads = (list: BuilderRow[]): SlotPayloadItem[] => {
    return makeTimedRows(list, effectiveStartTime).map((r) => {
      const staffObj = branchStaff.find((s) => s.id === r.staffId);
      return {
        startTime: r.startTime,
        endTime: r.endTime,
        entryType: r.entryType,
        subjectId:
          r.entryType === 'Period' || r.entryType === 'Activity'
            ? r.subjectId || null
            : null,
        subjectName: r.subjectName.trim(),
        staffId: r.staffId || null,
        teacherName: staffObj?.name || '',
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (building) return;
    setError('');

    if (orderedSelectedDays.length === 0) {
      setError('Select at least one day.');
      return;
    }

    for (const day of orderedSelectedDays) {
      const list = dayRowsMap[day] || [];
      if (list.length === 0) {
        setActiveDay(day);
        setError(`Add at least one slot for ${DAY_LABELS[day]}.`);
        return;
      }
      const sum = list.reduce((acc, r) => acc + (Number(r.durationMins) || 0), 0);
      if (classShift && sum > classShift.totalMinutes) {
        setActiveDay(day);
        setError(
          `${DAY_LABELS[day]} exceeds class end time (${formatTime12(
            classShift.endTime,
          )}) by ${sum - classShift.totalMinutes} min. Click "Auto-Fit" to adjust.`,
        );
        return;
      }
      const missing = list.find((r) => !r.subjectName.trim());
      if (missing) {
        setActiveDay(day);
        setError(`Please enter a subject or label for every row on ${DAY_LABELS[day]}.`);
        return;
      }
      const timed = makeTimedRows(list, effectiveStartTime);
      const badRange = timed.find((r) => r.endTime <= r.startTime);
      if (badRange) {
        setActiveDay(day);
        setError(
          `${DAY_LABELS[day]}: "${badRange.subjectName}" extends past midnight. Adjust durations.`,
        );
        return;
      }
    }

    setBuilding(true);
    try {
      await onBuild({
        branchId,
        className,
        divisionName,
        replaceExisting,
        dayEntries: orderedSelectedDays.map((day) => ({
          dayOfWeek: day,
          slots: toSlotPayloads(dayRowsMap[day] || []),
        })),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build timetable.');
    } finally {
      setBuilding(false);
    }
  };

  const totalEntries = orderedSelectedDays.reduce(
    (sum, d) => sum + (dayRowsMap[d]?.length || 0),
    0,
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Easy Timetable Builder"
      subtitle={`Routine auto-fitted for ${className}${
        divisionName ? ` (${divisionName})` : ''
      } · ${branchName}`}
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {mixedShifts && !classShift && (
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-4 py-3 text-xs text-[#92400E] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
            <span>
              Divisions under <strong>{className}</strong> have different class timings. Close this
              and pick a specific <strong>Division</strong> first so the routine locks to that
              division’s exact decided time.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Days, Start Time (locked when class shift exists) & Default Teacher */}
        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-3">
            <FieldLabel label={classShift ? 'Class Start (Fixed)' : 'School Starts At'} />
            {classShift ? (
              <div className="h-[42px] rounded-xl border border-[#DDD6FE] bg-white px-3 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Lock className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                <span>
                  {formatTime12(classShift.startTime)} – {formatTime12(classShift.endTime)}
                </span>
              </div>
            ) : (
              <TimePicker12
                ariaLabel="Start Time"
                value={manualStartTime}
                onChange={setManualStartTime}
              />
            )}
          </div>

          <div className="lg:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel label="Apply To Days" />
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => applyQuickDaysPreset(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])}
                  className="text-[#6D28D9] hover:underline"
                >
                  Mon–Fri
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickDaysPreset([...TIMETABLE_DAYS])}
                  className="text-[#1D4ED8] hover:underline"
                >
                  Mon–Sat
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIMETABLE_DAYS.map((day) => {
                const active = daysOfWeek.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-2.5 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#5B21B6]'
                        : 'border-[#E5E0EE] bg-white text-slate-500 hover:bg-white'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4">
            <FieldLabel label="Default Teacher (All Periods)" />
            <PastelSelect
              ariaLabel="Default Teacher"
              value={bulkTeacherId}
              onChange={handleApplyTeacherToAll}
              options={[
                {value: '', label: 'Unassigned'},
                ...branchStaff.map((s) => ({value: s.id, label: s.name})),
              ]}
            />
          </div>
        </div>

        {/* Day-wise Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {orderedSelectedDays.map((day) => {
              const isSelected = activeDay === day;
              const dList = dayRowsMap[day] || [];
              const dMins = dList.reduce((acc, r) => acc + (Number(r.durationMins) || 0), 0);
              const isOver = Boolean(classShift && dMins > classShift.totalMinutes);
              const isExact = Boolean(classShift && dMins === classShift.totalMinutes);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    setActiveDay(day);
                    setError('');
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    isSelected
                      ? isOver
                        ? 'bg-[#FFF1F3] border-[#FB7185] text-[#BE123C] shadow-2xs'
                        : 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6] shadow-2xs'
                      : isOver
                        ? 'bg-[#FFF1F3]/60 border-[#FECDD6] text-[#BE123C]'
                        : 'bg-white border-[#EAE6F0] text-slate-600 hover:bg-[#FAF9FC]'
                  }`}
                >
                  <span>{DAY_LABELS[day]}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isOver
                        ? 'bg-[#FFE4E8] text-[#BE123C]'
                        : isExact
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#F1EFF7] text-slate-600'
                    }`}
                  >
                    {dList.length}
                  </span>
                </button>
              );
            })}
          </div>

          {orderedSelectedDays.length > 1 && (
            <button
              type="button"
              onClick={handleCopyActiveDayToAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-white px-3 py-1 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>Copy {activeDay} to All Days</span>
            </button>
          )}
        </div>

        {/* Auto-Chained Editable Schedule Rows */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {DAY_LABELS[activeDay]} Slots (Times Auto-Chain)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {classShift && diffMinutes !== 0 && (
                <button
                  type="button"
                  onClick={handleAutoFitToClassTime}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FEF9E7] px-3 py-1 text-[11px] font-semibold text-[#B45309] hover:bg-[#FEF0C7] cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Auto-Fit to {formatTime12(classShift.endTime)}</span>
                </button>
              )}
              {availableSubjects.length > 0 && (
                <button
                  type="button"
                  onClick={handleAutoFillSubjects}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Fill Subjects</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {timedRows.map((row, idx) => {
              const overEnd = Boolean(classShift && row.endTime > classShift.endTime);
              return (
                <div
                  key={row.uid}
                  className={`rounded-2xl border p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center ${
                    overEnd
                      ? 'border-[#FB7185] bg-[#FFF1F3]'
                      : row.entryType === 'Break'
                        ? 'border-[#FDE68A] bg-[#FFFBEB]/70'
                        : row.entryType === 'Assembly'
                          ? 'border-[#FECDD6] bg-[#FFF1F3]/70'
                          : row.entryType === 'Activity'
                            ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                            : 'border-[#EAE6F0] bg-white'
                  }`}
                >
                  {/* Auto-chained time pill */}
                  <div className="md:col-span-3 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-white border border-[#E5E0EE] text-[10px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-bold whitespace-nowrap tabular-nums ${
                          overEnd ? 'text-[#BE123C]' : 'text-slate-900'
                        }`}
                      >
                        {formatTime12(row.startTime)} – {formatTime12(row.endTime)}
                      </p>
                      <select
                        aria-label={`Duration for row ${idx + 1}`}
                        value={row.durationMins}
                        onChange={(e) =>
                          updateRow(row.uid, {durationMins: Number(e.target.value)})
                        }
                        className="mt-0.5 text-[11px] font-semibold text-[#6D28D9] bg-transparent border-0 p-0 focus:outline-none cursor-pointer"
                      >
                        {!DURATION_OPTIONS.includes(row.durationMins) && (
                          <option value={row.durationMins}>{row.durationMins} min</option>
                        )}
                        {DURATION_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Slot Type */}
                  <div className="md:col-span-2">
                    <select
                      aria-label={`Type for row ${idx + 1}`}
                      value={row.entryType}
                      onChange={(e) => {
                        const nextType = e.target.value as TimetableEntryType;
                        updateRow(row.uid, {
                          entryType: nextType,
                          subjectId:
                            nextType === 'Break' || nextType === 'Assembly' ? '' : row.subjectId,
                          staffId:
                            nextType === 'Break' || nextType === 'Assembly'
                              ? ''
                              : row.staffId || bulkTeacherId,
                        });
                      }}
                      className="w-full h-9 rounded-xl border border-[#E5E0EE] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#C4B5FD]"
                    >
                      <option value="Period">Period</option>
                      <option value="Activity">Activity</option>
                      <option value="Break">Break</option>
                      <option value="Assembly">Assembly</option>
                    </select>
                  </div>

                  {/* Subject / Title */}
                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={row.subjectName}
                      onChange={(e) =>
                        updateRow(row.uid, {subjectName: e.target.value, subjectId: ''})
                      }
                      placeholder="Subject or activity name"
                      maxLength={100}
                      className={`${inputClassName} h-9 text-xs py-1.5`}
                      list={`builder-subjects-${row.uid}`}
                    />
                    {availableSubjects.length > 0 &&
                      (row.entryType === 'Period' || row.entryType === 'Activity') && (
                        <datalist id={`builder-subjects-${row.uid}`}>
                          {availableSubjects.map((s) => (
                            <option key={s.id} value={s.name} />
                          ))}
                        </datalist>
                      )}
                  </div>

                  {/* Teacher + Delete */}
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    {row.entryType === 'Period' || row.entryType === 'Activity' ? (
                      <select
                        aria-label={`Teacher for row ${idx + 1}`}
                        value={row.staffId}
                        onChange={(e) => updateRow(row.uid, {staffId: e.target.value})}
                        className="flex-1 min-w-0 h-9 rounded-xl border border-[#E5E0EE] bg-white px-2 text-xs text-slate-700 focus:outline-none focus:border-[#C4B5FD]"
                      >
                        <option value="">No teacher</option>
                        {branchStaff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="flex-1 text-[11px] text-slate-400 italic px-2">
                        Whole class
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeRow(row.uid)}
                      disabled={rows.length <= 1}
                      aria-label="Remove row"
                      className="h-9 w-9 rounded-xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] inline-flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 1-click Add Row Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => appendRow('Period')}
              className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>+ Period</span>
            </button>
            <button
              type="button"
              onClick={() => appendRow('Break')}
              className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF9E7] px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#FEF0C7] cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>+ Break</span>
            </button>
            <button
              type="button"
              onClick={() => appendRow('Activity')}
              className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Activity</span>
            </button>
            <button
              type="button"
              onClick={() => appendRow('Assembly')}
              className="inline-flex items-center gap-1 rounded-full border border-[#FECDD6] bg-[#FFF1F3] px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>+ Assembly</span>
            </button>
          </div>
        </div>

        {hasExistingSlots && (
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 rounded-xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
            />
            <span>
              Replace existing slots on {orderedSelectedDays.join(', ')} (uncheck to only fill
              empty times)
            </span>
          </label>
        )}

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#EFEBF5]">
          <p className="text-xs text-slate-600">
            <strong className="text-slate-900">{orderedSelectedDays.length}</strong> days ·{' '}
            <strong className="text-[#6D28D9]">{totalEntries} entries</strong>
            {overLimitDay && (
              <span className="ml-1.5 font-semibold text-[#BE123C]">
                · {overLimitDay} exceeds end time
              </span>
            )}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className={secondaryButtonClassName}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={building || Boolean(overLimitDay)}
              className={`${primaryButtonClassName} disabled:opacity-50`}
            >
              <Wand2 className="w-4 h-4" />
              <span>{building ? 'Building...' : 'Build Weekly Timetable'}</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
