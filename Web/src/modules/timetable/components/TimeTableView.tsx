import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  Coffee,
  Download,
  Edit3,
  GraduationCap,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  User,
  Users,
  Wand2,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  NavSection,
  TIMETABLE_DAYS,
  TimetableDay,
  TimeTableEntry,
  TimetableEntryType,
} from '../../../shared/types/erp';
import {
  formatDurationCompact,
  formatTime12,
  getDistinctClasses,
  parseClassShiftTimes,
  ParsedClassShift,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TimePicker12,
} from '../../../shared/components/SharedUI';
import { QuickTimetableBuilderModal } from './QuickTimetableBuilderModal';
import { PrintableTimetablePoster } from './PrintableTimetablePoster';

const DAY_LABELS: Record<TimetableDay, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
};

const ENTRY_TYPE_STYLES: Record<
  TimetableEntryType,
  {
    card: string;
    badge: 'lavender' | 'amber' | 'emerald' | 'rose';
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  Period: {
    card: 'border-[#DDD6FE] bg-gradient-to-br from-[#F9F7FF] to-white',
    badge: 'lavender',
    icon: BookOpen,
  },
  Break: {
    card: 'border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-white',
    badge: 'amber',
    icon: Coffee,
  },
  Activity: {
    card: 'border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5] to-white',
    badge: 'emerald',
    icon: Sparkles,
  },
  Assembly: {
    card: 'border-[#FECDD6] bg-gradient-to-br from-[#FFF1F3] to-white',
    badge: 'rose',
    icon: Users,
  },
};

const BREAK_PRESETS = ['Fruit & Snack Break', 'Lunch Break', 'Morning Assembly', 'Nap / Rest Time'];

function addMinutesToTime24(time24: string, mins: number): string {
  const [hhStr, mmStr] = (time24 || '09:00').split(':');
  const total = Number(hhStr) * 60 + Number(mmStr) + mins;
  const clamped = Math.min(total, 23 * 60 + 55);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const TimeTableView: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    parentStudentId,
    branches,
    divisions,
    subjects,
    staff,
    students,
    timetableEntries,
    viewingSession,
    getBranchName,
    addTimetableSlots,
    updateTimetableSlot,
    bulkBuildTimetable,
    deleteTimetableSlot,
  } = useERP();

  const canEdit =
    hasRole('super_admin') ||
    hasRole('admin') ||
    hasRole('branch_head') ||
    hasRole('teacher');
  const isParent = role === 'parent';

  const activeParentChild = useMemo(
    () =>
      students.find(
        (s) => s.id === parentStudentId || s.promotedFromStudentId === parentStudentId,
      ) || null,
    [students, parentStudentId],
  );

  const initialBranch = useMemo(() => {
    if (role === 'branch_head') return branchHeadBranchId;
    if (role === 'teacher') return teacherScope.branchId;
    if (isParent && activeParentChild) return activeParentChild.branchId;
    if (selectedBranchId && selectedBranchId !== 'ALL') return selectedBranchId;
    return branches[0]?.id || '';
  }, [role, branchHeadBranchId, teacherScope.branchId, isParent, activeParentChild, selectedBranchId, branches]);

  const [filterBranchId, setFilterBranchId] = useState(initialBranch);
  const [selectedDayTab, setSelectedDayTab] = useState<TimetableDay>('Mon');

  const effectiveBranchId =
    role === 'branch_head'
      ? branchHeadBranchId
      : role === 'teacher'
        ? teacherScope.branchId
        : isParent && activeParentChild
          ? activeParentChild.branchId
          : filterBranchId || branches[0]?.id || '';

  const branchClassOptions = useMemo(
    () => getDistinctClasses(divisions, effectiveBranchId || 'ALL', CLASS_NAMES),
    [divisions, effectiveBranchId],
  );

  const [filterClass, setFilterClass] = useState<ClassName>(() => {
    if (role === 'teacher') return teacherScope.className;
    if (isParent && activeParentChild) return activeParentChild.className;
    return 'Nursery';
  });

  const [filterDivision, setFilterDivision] = useState<string>(() => {
    if (role === 'teacher') return teacherScope.divisionName || '';
    if (isParent && activeParentChild) return activeParentChild.divisionName || '';
    return '';
  });

  useEffect(() => {
    if (initialBranch && !filterBranchId) {
      setFilterBranchId(initialBranch);
    }
  }, [initialBranch, filterBranchId]);

  useEffect(() => {
    if (isParent && activeParentChild) {
      setFilterClass(activeParentChild.className);
      setFilterDivision(activeParentChild.divisionName || '');
    } else if (role === 'teacher') {
      setFilterClass(teacherScope.className);
      setFilterDivision(teacherScope.divisionName || '');
    }
  }, [isParent, activeParentChild, role, teacherScope.className, teacherScope.divisionName]);

  useEffect(() => {
    if (!isParent && branchClassOptions.length > 0 && !branchClassOptions.includes(filterClass)) {
      setFilterClass(branchClassOptions[0]);
    }
  }, [branchClassOptions, filterClass, isParent]);

  const branchDivisionsForClass = useMemo(() => {
    const configured = divisions
      .filter(
        (d) =>
          d.branchId === effectiveBranchId &&
          d.className.trim().toLowerCase() === filterClass.trim().toLowerCase() &&
          Boolean(d.divisionName?.trim()),
      )
      .map((d) => d.divisionName.trim());
    return Array.from(new Set(configured.length > 0 ? configured : DIVISION_NAMES));
  }, [divisions, effectiveBranchId, filterClass]);

  const resolveShiftInfo = (bId: string, cls: string, div: string): {
    shift: ParsedClassShift | null;
    mixed: boolean;
  } => {
    const matchingDivs = divisions.filter(
      (d) =>
        d.branchId === bId &&
        d.className.trim().toLowerCase() === cls.trim().toLowerCase() &&
        (!div.trim() ||
          (d.divisionName || '').trim().toLowerCase() === div.trim().toLowerCase()),
    );
    const parsed = matchingDivs
      .map((d) => parseClassShiftTimes(d.shift))
      .filter((s): s is ParsedClassShift => Boolean(s));
    if (parsed.length === 0) return { shift: null, mixed: false };
    const first = parsed[0];
    const allSame = parsed.every(
      (p) => p.startTime === first.startTime && p.endTime === first.endTime,
    );
    return allSame ? { shift: first, mixed: false } : { shift: null, mixed: true };
  };

  const activeShiftInfo = useMemo(
    () => resolveShiftInfo(effectiveBranchId, filterClass, filterDivision),
    [divisions, effectiveBranchId, filterClass, filterDivision],
  );
  const activeClassShift = activeShiftInfo.shift;
  const hasMixedDivisionShifts = activeShiftInfo.mixed;

  const branchStaffOptions = useMemo(
    () => staff.filter((s) => s.branchId === effectiveBranchId),
    [staff, effectiveBranchId],
  );

  // Configured subjects applicable to the active branch & class
  const activeClassSubjects = useMemo(() => {
    return subjects.filter((sub) => {
      const taggedBranches =
        Array.isArray(sub.assignedBranches) && sub.assignedBranches.length > 0
          ? sub.assignedBranches
          : sub.branchId
            ? [sub.branchId]
            : [];
      const branchOk = taggedBranches.length === 0 || taggedBranches.includes(effectiveBranchId);
      if (!branchOk) return false;
      const taggedClasses = sub.assignedClasses || [];
      if (taggedClasses.length === 0) return true;
      return taggedClasses.some(
        (c) => c.trim().toLowerCase() === filterClass.trim().toLowerCase(),
      );
    });
  }, [subjects, effectiveBranchId, filterClass]);

  // Suggest the class division's assigned teacher as default
  const defaultClassTeacherId = useMemo(() => {
    const matchedDiv = divisions.find(
      (d) =>
        d.branchId === effectiveBranchId &&
        d.className.trim().toLowerCase() === filterClass.trim().toLowerCase() &&
        (!filterDivision ||
          (d.divisionName || '').trim().toLowerCase() === filterDivision.trim().toLowerCase()) &&
        Boolean(d.teacherName?.trim()),
    );
    if (!matchedDiv?.teacherName) return '';
    const matchedStaff = branchStaffOptions.find(
      (s) => s.name.trim().toLowerCase() === matchedDiv.teacherName!.trim().toLowerCase(),
    );
    return matchedStaff?.id || '';
  }, [divisions, effectiveBranchId, filterClass, filterDivision, branchStaffOptions]);

  // Visible entries for active filters
  const visibleEntries = useMemo(() => {
    return timetableEntries.filter((entry) => {
      if (effectiveBranchId && entry.branchId !== effectiveBranchId) return false;
      if (entry.className.trim().toLowerCase() !== filterClass.trim().toLowerCase()) {
        return false;
      }
      if (filterDivision.trim()) {
        const entryDiv = (entry.divisionName || '').trim().toLowerCase();
        return entryDiv === '' || entryDiv === filterDivision.trim().toLowerCase();
      }
      return true;
    });
  }, [timetableEntries, effectiveBranchId, filterClass, filterDivision]);

  // Sorted unique time intervals for the Week Grid matrix
  const timeSlotRows = useMemo(() => {
    const seen = new Map<string, { startTime: string; endTime: string }>();
    for (const e of visibleEntries) {
      const key = `${e.startTime}|${e.endTime}`;
      if (!seen.has(key)) {
        seen.set(key, { startTime: e.startTime, endTime: e.endTime });
      }
    }
    return Array.from(seen.values()).sort((a, b) =>
      a.startTime !== b.startTime
        ? a.startTime.localeCompare(b.startTime)
        : a.endTime.localeCompare(b.endTime),
    );
  }, [visibleEntries]);

  // Add / Edit Slot Modal State
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [mBranchId, setMBranchId] = useState(effectiveBranchId);
  const [mClassName, setMClassName] = useState<ClassName>(filterClass);
  const [mDivisionName, setMDivisionName] = useState<string>(filterDivision);
  const [mDays, setMDays] = useState<TimetableDay[]>(['Mon']);
  const [mStartTime, setMStartTime] = useState('09:00');
  const [mEndTime, setMEndTime] = useState('09:45');
  const [mEntryType, setMEntryType] = useState<TimetableEntryType>('Period');
  const [mSubjectId, setMSubjectId] = useState<string>('');
  const [mSubjectName, setMSubjectName] = useState('');
  const [mStaffId, setMStaffId] = useState<string>('');
  const [mRoomNumber, setMRoomNumber] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  // Easy Builder Modal state
  const [builderOpen, setBuilderOpen] = useState(false);

  const modalSubjects = useMemo(() => {
    return subjects.filter((sub) => {
      const taggedBranches =
        Array.isArray(sub.assignedBranches) && sub.assignedBranches.length > 0
          ? sub.assignedBranches
          : sub.branchId
            ? [sub.branchId]
            : [];
      const branchOk = taggedBranches.length === 0 || taggedBranches.includes(mBranchId);
      if (!branchOk) return false;
      const taggedClasses = sub.assignedClasses || [];
      if (taggedClasses.length === 0) return true;
      return taggedClasses.some(
        (c) => c.trim().toLowerCase() === mClassName.trim().toLowerCase(),
      );
    });
  }, [subjects, mBranchId, mClassName]);

  const modalBranchStaff = useMemo(() => {
    const selectedSubjectName =
      subjects.find((s) => s.id === mSubjectId)?.name || mSubjectName;
    const inBranch = staff.filter((s) => s.branchId === mBranchId);
    return [...inBranch].sort((a, b) => {
      const aMatch = (a.assignedSubjects || []).some(
        (sub) => sub.trim().toLowerCase() === selectedSubjectName.trim().toLowerCase(),
      );
      const bMatch = (b.assignedSubjects || []).some(
        (sub) => sub.trim().toLowerCase() === selectedSubjectName.trim().toLowerCase(),
      );
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [staff, subjects, mBranchId, mSubjectId, mSubjectName]);

  const modalDivisionsForClass = useMemo(() => {
    const configured = divisions
      .filter(
        (d) =>
          d.branchId === mBranchId &&
          d.className.trim().toLowerCase() === mClassName.trim().toLowerCase() &&
          Boolean(d.divisionName?.trim()),
      )
      .map((d) => d.divisionName.trim());
    return Array.from(new Set(configured.length > 0 ? configured : DIVISION_NAMES));
  }, [divisions, mBranchId, mClassName]);

  const modalClassShiftInfo = useMemo(
    () => resolveShiftInfo(mBranchId, mClassName, mDivisionName),
    [divisions, mBranchId, mClassName, mDivisionName],
  );
  const modalClassShift = modalClassShiftInfo.shift;

  const findLatestEndTime = (days?: TimetableDay[]): string => {
    const fallbackStart = activeClassShift?.startTime || '09:00';
    const scoped =
      days && days.length > 0
        ? visibleEntries.filter((e) => days.includes(e.dayOfWeek))
        : visibleEntries;
    if (scoped.length === 0) return fallbackStart;
    return scoped.reduce((max, cur) => (cur.endTime > max ? cur.endTime : max), fallbackStart);
  };

  const getSuggestedTeacherForSubject = (subjectName: string): string => {
    const clean = subjectName.trim().toLowerCase();
    if (clean) {
      const assigned = branchStaffOptions.find((st) =>
        (st.assignedSubjects || []).some((sub) => sub.trim().toLowerCase() === clean),
      );
      if (assigned) return assigned.id;
    }
    return defaultClassTeacherId;
  };

  const openAddSlot = (preset?: {
    day?: TimetableDay;
    days?: TimetableDay[];
    startTime?: string;
    endTime?: string;
  }) => {
    const targetDays: TimetableDay[] =
      preset?.days && preset.days.length > 0
        ? preset.days
        : preset?.day
          ? [preset.day]
          : visibleEntries.length === 0
            ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
            : ['Mon'];
    const rawStart = preset?.startTime || findLatestEndTime(preset?.day ? [preset.day] : undefined);
    const start =
      activeClassShift && rawStart >= activeClassShift.endTime
        ? activeClassShift.startTime
        : rawStart;
    const rawEnd = preset?.endTime || addMinutesToTime24(start, 35);
    const end =
      activeClassShift && rawEnd > activeClassShift.endTime && activeClassShift.endTime > start
        ? activeClassShift.endTime
        : rawEnd;
    setEditingSlotId(null);
    setMBranchId(effectiveBranchId || branches[0]?.id || '');
    setMClassName(filterClass || branchClassOptions[0] || 'Nursery');
    setMDivisionName(filterDivision || '');
    setMDays(targetDays);
    setMStartTime(start);
    setMEndTime(end);
    setMEntryType('Period');
    setMSubjectId('');
    setMSubjectName('');
    setMStaffId(defaultClassTeacherId);
    setMRoomNumber('');
    setMNotes('');
    setFormError('');
    setSlotModalOpen(true);
  };

  const openEditSlot = (entry: TimeTableEntry) => {
    setEditingSlotId(entry.id);
    setMBranchId(entry.branchId);
    setMClassName(entry.className);
    setMDivisionName(entry.divisionName || '');
    setMDays([entry.dayOfWeek]);
    setMStartTime(entry.startTime);
    setMEndTime(entry.endTime);
    setMEntryType(entry.entryType);
    setMSubjectId(entry.subjectId || '');
    setMSubjectName(entry.subjectName);
    setMStaffId(entry.staffId || '');
    setMRoomNumber(entry.roomNumber || '');
    setMNotes(entry.notes || '');
    setFormError('');
    setSlotModalOpen(true);
  };

  const saveSlotInternal = async (keepOpenForNext: boolean) => {
    if (savingSlot) return;
    setFormError('');

    if (mEndTime <= mStartTime) {
      setFormError('End time must be later than start time.');
      return;
    }
    if (
      modalClassShift &&
      (mStartTime < modalClassShift.startTime || mEndTime > modalClassShift.endTime)
    ) {
      setFormError(
        `Slot must stay within ${mClassName}${mDivisionName ? ` ${mDivisionName}` : ''}'s decided class timing (${formatTime12(modalClassShift.startTime)} – ${formatTime12(modalClassShift.endTime)}).`,
      );
      return;
    }
    if (!mSubjectName.trim()) {
      setFormError('Enter or select a subject / activity title.');
      return;
    }
    if (mDays.length === 0) {
      setFormError('Select at least one day.');
      return;
    }

    const [sh, sm] = mStartTime.split(':').map(Number);
    const [eh, em] = mEndTime.split(':').map(Number);
    const durationMins = Math.max(15, eh * 60 + em - (sh * 60 + sm));
    const teacherObj = staff.find((s) => s.id === mStaffId);
    setSavingSlot(true);
    try {
      if (editingSlotId) {
        await updateTimetableSlot(editingSlotId, {
          branchId: mBranchId,
          className: mClassName,
          divisionName: mDivisionName,
          dayOfWeek: mDays[0],
          startTime: mStartTime,
          endTime: mEndTime,
          entryType: mEntryType,
          subjectId: mEntryType === 'Period' || mEntryType === 'Activity' ? mSubjectId || null : null,
          subjectName: mSubjectName.trim(),
          staffId: mStaffId || null,
          teacherName: teacherObj?.name || '',
          roomNumber: mRoomNumber.trim(),
          notes: mNotes.trim(),
        });
      } else {
        await addTimetableSlots({
          branchId: mBranchId,
          className: mClassName,
          divisionName: mDivisionName,
          daysOfWeek: mDays,
          startTime: mStartTime,
          endTime: mEndTime,
          entryType: mEntryType,
          subjectId: mEntryType === 'Period' || mEntryType === 'Activity' ? mSubjectId || null : null,
          subjectName: mSubjectName.trim(),
          staffId: mStaffId || null,
          teacherName: teacherObj?.name || '',
          roomNumber: mRoomNumber.trim(),
          notes: mNotes.trim(),
        });
      }
      if (keepOpenForNext && !editingSlotId) {
        const nextStart = mEndTime;
        const rawNextEnd = addMinutesToTime24(nextStart, durationMins);
        if (modalClassShift && nextStart >= modalClassShift.endTime) {
          setSlotModalOpen(false);
          setEditingSlotId(null);
        } else {
          setMStartTime(nextStart);
          setMEndTime(
            modalClassShift && rawNextEnd > modalClassShift.endTime
              ? modalClassShift.endTime
              : rawNextEnd,
          );
          setMSubjectId('');
          setMSubjectName('');
          setMNotes('');
          setFormError('');
        }
      } else {
        setSlotModalOpen(false);
        setEditingSlotId(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSlotInternal(false);
  };

  const toggleDaySelection = (day: TimetableDay) => {
    if (editingSlotId) {
      setMDays([day]);
      return;
    }
    if (mDays.includes(day)) {
      if (mDays.length === 1) return;
      setMDays(mDays.filter((d) => d !== day));
    } else {
      setMDays([...mDays, day]);
    }
  };

  const renderSlotCard = (entry: TimeTableEntry, compact = false) => {
    const style = ENTRY_TYPE_STYLES[entry.entryType] || ENTRY_TYPE_STYLES.Period;
    const TypeIcon = style.icon;
    return (
      <div
        key={entry.id}
        className={`group rounded-2xl border p-3 transition-all ${style.card} ${
          compact ? 'space-y-1.5' : 'space-y-2'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <StatusLabel label={entry.entryType} tone={style.badge} />
              {entry.subjectCode && (
                <span className="text-[10px] font-bold uppercase tracking-wide rounded-full bg-white border border-[#DDD6FE] text-[#5B21B6] px-2 py-0.5">
                  {entry.subjectCode}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug flex items-center gap-1.5">
              <TypeIcon className="w-3.5 h-3.5 shrink-0 text-slate-600" />
              <span className="truncate">{entry.subjectName}</span>
            </p>
          </div>

          {canEdit && (
            <div className="inline-flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={() => openEditSlot(entry)}
                aria-label={`Edit ${entry.subjectName}`}
                className="w-6 h-6 inline-flex items-center justify-center rounded-lg border border-[#DDD6FE] bg-white text-[#5B21B6] hover:bg-[#EDE9FE]"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove "${entry.subjectName}" (${formatTime12(entry.startTime)} – ${formatTime12(entry.endTime)}) on ${DAY_LABELS[entry.dayOfWeek]}?`,
                    )
                  ) {
                    deleteTimetableSlot(entry.id);
                  }
                }}
                aria-label={`Delete ${entry.subjectName}`}
                className="w-6 h-6 inline-flex items-center justify-center rounded-lg border border-[#FECDD6] bg-white text-[#BE123C] hover:bg-[#FFF1F3]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <div className="text-[11px] text-slate-600 space-y-0.5">
          {entry.teacherName && (
            <p className="flex items-center gap-1 truncate">
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{entry.teacherName}</span>
            </p>
          )}

          {entry.roomNumber && (
            <p className="flex items-center gap-1 text-slate-500">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{entry.roomNumber}</span>
            </p>
          )}
          {entry.notes && <p className="text-[10.5px] text-slate-500 italic">{entry.notes}</p>}
        </div>
      </div>
    );
  };

  const activeBranchObj = useMemo(
    () => branches.find((b) => b.id === effectiveBranchId) || null,
    [branches, effectiveBranchId],
  );

  const activeDivisionTeacherName = useMemo(() => {
    const matched = divisions.find(
      (d) =>
        d.branchId === effectiveBranchId &&
        d.className.trim().toLowerCase() === filterClass.trim().toLowerCase() &&
        (!filterDivision ||
          (d.divisionName || '').trim().toLowerCase() === filterDivision.trim().toLowerCase()) &&
        Boolean(d.teacherName?.trim()),
    );
    return matched?.teacherName?.trim() || '';
  }, [divisions, effectiveBranchId, filterClass, filterDivision]);

  const handlePrintTimetable = () => {
    const prevTitle = document.title;
    const rawLabel = `${filterClass}${filterDivision ? `_${filterDivision}` : ''}`;
    const safeLabel = rawLabel.replace(/[^A-Za-z0-9_-]+/g, '_');
    document.title = `Sanskar_TimeTable_${safeLabel}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const handleDeleteSlotEntry = (entry: TimeTableEntry) => {
    if (
      window.confirm(
        `Remove "${entry.subjectName}" (${formatTime12(entry.startTime)} – ${formatTime12(entry.endTime)}) on ${DAY_LABELS[entry.dayOfWeek]}?`,
      )
    ) {
      deleteTimetableSlot(entry.id);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Academic & School"
        title="Time Table"
        subtitle={
          isParent && activeParentChild
            ? `${activeParentChild.name} · ${activeParentChild.className}${
                activeParentChild.divisionName ? ` (${activeParentChild.divisionName})` : ''
              } · Session ${viewingSession}`
            : `Weekly class timetable & periods · Session ${viewingSession}`
        }
        actions={
          canEdit ? (
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
                className={primaryButtonClassName}
              >
                <Wand2 className="w-4 h-4" />
                <span>Easy Builder</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Filter & Download Controls */}
      <div className="luxury-card rounded-3xl p-4 sm:p-5 border-t-[3px] border-t-[#C4B5FD] space-y-4 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <FieldLabel label="Branch" />
            <PastelSelect
              ariaLabel="Branch"
              disabled={role === 'branch_head' || role === 'teacher' || isParent}
              value={effectiveBranchId}
              onChange={(val) => setFilterBranchId(val)}
              icon={Building2}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </div>

          {!isParent && (
            <>
              <div>
                <FieldLabel label="Class" />
                <PastelSelect
                  ariaLabel="Class"
                  value={filterClass}
                  onChange={(val) => {
                    setFilterClass(val);
                    setFilterDivision('');
                  }}
                  icon={GraduationCap}
                  options={branchClassOptions.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <FieldLabel label="Division" />
                <PastelSelect
                  ariaLabel="Division"
                  value={filterDivision}
                  onChange={(val) => setFilterDivision(val)}
                  options={[
                    { value: '', label: 'All Divisions' },
                    ...branchDivisionsForClass.map((d) => ({ value: d, label: d })),
                  ]}
                />
              </div>
            </>
          )}

          <div className={`flex items-end ${isParent ? 'sm:justify-end lg:col-span-3' : 'lg:justify-end'}`}>
            <button
              type="button"
              disabled={visibleEntries.length === 0}
              onClick={handlePrintTimetable}
              className={`${primaryButtonClassName} w-full sm:w-auto disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {/* Decided Class Timing Strip */}
        {!isParent && (
          <div className="pt-3 border-t border-[#EFEBF5] flex flex-wrap items-center justify-between gap-2 text-xs">
            {activeClassShift ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1 font-semibold text-[#5B21B6]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Decided Class Time: {formatTime12(activeClassShift.startTime)} –{' '}
                  {formatTime12(activeClassShift.endTime)} (
                  {formatDurationCompact(activeClassShift.totalMinutes)})
                </span>
              </span>
            ) : hasMixedDivisionShifts ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-1 font-medium text-[#92400E]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
                <span>
                  Divisions have different class times — select a specific Division to lock the
                  routine to its exact timing.
                </span>
              </span>
            ) : null}
            {activeClassShift && visibleEntries.length > 0 && (() => {
              const lastEnd = timeSlotRows[timeSlotRows.length - 1]?.endTime || activeClassShift.startTime;
              const isFull = lastEnd >= activeClassShift.endTime;
              return (
                <span
                  className={`text-[11px] font-semibold ${
                    isFull ? 'text-[#047857]' : 'text-[#B45309]'
                  }`}
                >
                  {isFull
                    ? `✓ Full class time covered (ends ${formatTime12(lastEnd)})`
                    : `Scheduled till ${formatTime12(lastEnd)} (ends ${formatTime12(activeClassShift.endTime)})`}
                </span>
              );
            })()}
          </div>
        )}
      </div>

      {visibleEntries.length === 0 ? (
        <EmptyState
          title="No timetable slots created yet"
          description={
            canEdit
              ? `Add periods, breaks, or activity slots for ${filterClass}${
                  filterDivision ? ` (${filterDivision})` : ''
                } under ${getBranchName(effectiveBranchId)}.`
              : 'The weekly timetable for this class has not been published yet.'
          }
          action={
            canEdit ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(true)}
                  className={primaryButtonClassName}
                >
                  <Wand2 className="w-4 h-4" />
                  <span>Easy Week Builder (1 Click)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddSlot()}
                  className={secondaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Single Slot</span>
                </button>
                {onNavigate && (role === 'super_admin' || role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('subjects')}
                    className={secondaryButtonClassName}
                  >
                    <BookOpen className="w-4 h-4 text-[#6D28D9]" />
                    <span>Manage Subjects</span>
                  </button>
                )}
              </div>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Children-Friendly Landscape Weekly Wall Chart (also always used for Print/PDF) */}
          <div className="hidden md:block print:block">
            <PrintableTimetablePoster
              branch={activeBranchObj}
              branchName={getBranchName(effectiveBranchId)}
              sessionName={viewingSession}
              viewBy="class"
              classNameLabel={filterClass}
              divisionLabel={filterDivision}
              teacherNameLabel=""
              classTeacherName={activeDivisionTeacherName}
              classShift={activeClassShift}
              entries={visibleEntries}
              timeSlotRows={timeSlotRows}
              canEdit={canEdit}
              onEditSlot={openEditSlot}
              onDeleteSlot={handleDeleteSlotEntry}
              onAddSlotForDay={(day) => openAddSlot({day})}
              onClickEmptyCell={(day, startTime, endTime) => {
                openAddSlot({day, startTime, endTime});
              }}
              footerSlot={
                canEdit && timeSlotRows.length > 0
                  ? (() => {
                      const lastEnd = timeSlotRows[timeSlotRows.length - 1].endTime;
                      const classDone = Boolean(
                        activeClassShift && lastEnd >= activeClassShift.endTime,
                      );
                      const suggestedEnd = activeClassShift
                        ? addMinutesToTime24(lastEnd, 35) > activeClassShift.endTime
                          ? activeClassShift.endTime
                          : addMinutesToTime24(lastEnd, 35)
                        : addMinutesToTime24(lastEnd, 35);
                      return (
                        <div className="print:hidden px-5 py-2.5 border-t border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2 shrink-0">
                          <span className="text-[11px] text-slate-500">
                            {classDone && activeClassShift ? (
                              <span className="font-semibold text-[#047857]">
                                Full decided class time covered (
                                {formatTime12(activeClassShift.startTime)} –{' '}
                                {formatTime12(activeClassShift.endTime)})
                              </span>
                            ) : (
                              <>
                                Last slot ends at{' '}
                                <strong className="text-slate-800">
                                  {formatTime12(lastEnd)}
                                </strong>
                                {activeClassShift && (
                                  <>
                                    {' '}
                                    · class ends at{' '}
                                    <strong className="text-slate-800">
                                      {formatTime12(activeClassShift.endTime)}
                                    </strong>
                                  </>
                                )}
                              </>
                            )}
                          </span>
                          {!classDone && (
                            <button
                              type="button"
                              onClick={() =>
                                openAddSlot({
                                  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                                  startTime: lastEnd,
                                  endTime: suggestedEnd,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>
                                Add Next Time Row ({formatTime12(lastEnd)} –{' '}
                                {formatTime12(suggestedEnd)})
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })()
                  : undefined
              }
            />
          </div>

          {/* Mobile Day View */}
          <div className="md:hidden print:hidden space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 print:hidden">
              {TIMETABLE_DAYS.map((day) => {
                const count = visibleEntries.filter((e) => e.dayOfWeek === day).length;
                const active = selectedDayTab === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDayTab(day)}
                    className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6] shadow-2xs'
                        : 'bg-white border-[#EAE6F0] text-slate-600 hover:bg-[#FAF9FC]'
                    }`}
                  >
                    {DAY_LABELS[day]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="luxury-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFEBF5]">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#6D28D9]" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {DAY_LABELS[selectedDayTab]} Schedule
                  </h3>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openAddSlot({ day: selectedDayTab })}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Slot</span>
                  </button>
                )}
              </div>

              {visibleEntries.filter((e) => e.dayOfWeek === selectedDayTab).length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  No slots scheduled on {DAY_LABELS[selectedDayTab]}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {visibleEntries
                    .filter((e) => e.dayOfWeek === selectedDayTab)
                    .map((slot) => (
                      <div
                        key={slot.id}
                        className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2.5 items-stretch"
                      >
                        <div className="rounded-2xl bg-[#FAF9FC] border border-[#EAE6F0] px-3 py-2 flex sm:flex-col justify-between sm:justify-center">
                          <span className="text-xs font-bold text-slate-900">
                            {formatTime12(slot.startTime)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            to {formatTime12(slot.endTime)}
                          </span>
                        </div>
                        {renderSlotCard(slot)}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Time Table Slot Modal */}
      <Modal
        open={slotModalOpen}
        onClose={() => {
          setSlotModalOpen(false);
          setEditingSlotId(null);
        }}
        title={editingSlotId ? 'Edit Time Table Slot' : 'Add Time Table Slot'}
        subtitle="Schedule a subject period, break, or activity slot with conflict checks."
      >
        <form onSubmit={handleSaveSlot} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head' || role === 'teacher'}
                value={mBranchId}
                onChange={setMBranchId}
                options={branches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>
            <div>
              <FieldLabel label="Class" required />
              <PastelSelect
                ariaLabel="Class"
                disabled={role === 'teacher'}
                value={mClassName}
                onChange={(val) => {
                  setMClassName(val);
                  setMDivisionName('');
                }}
                options={getDistinctClasses(divisions, mBranchId || 'ALL', CLASS_NAMES).map(
                  (c) => ({ value: c, label: c }),
                )}
              />
            </div>
            <div>
              <FieldLabel label="Division" />
              <PastelSelect
                ariaLabel="Division"
                value={mDivisionName}
                onChange={setMDivisionName}
                options={[
                  { value: '', label: 'All Divisions' },
                  ...modalDivisionsForClass.map((d) => ({ value: d, label: d })),
                ]}
              />
            </div>
          </div>

          {/* Entry Type */}
          <div>
            <FieldLabel label="Slot Type" required />
            <div className="flex flex-wrap gap-2">
              {(['Period', 'Break', 'Activity', 'Assembly'] as TimetableEntryType[]).map((t) => {
                const active = mEntryType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setMEntryType(t);
                      if (t === 'Break' && !mSubjectName.trim()) {
                        setMSubjectName('Fruit & Snack Break');
                      } else if (t === 'Assembly' && !mSubjectName.trim()) {
                        setMSubjectName('Morning Assembly');
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-all ${
                      active
                        ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#5B21B6]'
                        : 'border-[#E5E0EE] bg-white text-slate-600 hover:bg-[#FAF9FC]'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day Selection */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel label={editingSlotId ? 'Day' : 'Day(s) of Week'} required />
              {!editingSlotId && (
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setMDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])}
                    className="text-[#6D28D9] hover:underline"
                  >
                    Mon–Fri
                  </button>
                  <button
                    type="button"
                    onClick={() => setMDays([...TIMETABLE_DAYS])}
                    className="text-[#1D4ED8] hover:underline"
                  >
                    Mon–Sat
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIMETABLE_DAYS.map((day) => {
                const selected = mDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDaySelection(day)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#5B21B6]'
                        : 'border-[#E5E0EE] bg-white text-slate-600 hover:bg-[#FAF9FC]'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{day}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Selection */}
          <div className="space-y-2">
            {modalClassShift && (
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] font-semibold text-[#5B21B6] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Fixed Class Timing: {formatTime12(modalClassShift.startTime)} –{' '}
                  {formatTime12(modalClassShift.endTime)} (
                  {formatDurationCompact(modalClassShift.totalMinutes)})
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel label="From Time" required />
                <TimePicker12
                  ariaLabel="From Time"
                  value={mStartTime}
                  onChange={(val) => {
                    setMStartTime(val);
                    if (mEndTime <= val) {
                      const nextEnd = addMinutesToTime24(val, 35);
                      setMEndTime(
                        modalClassShift && nextEnd > modalClassShift.endTime && modalClassShift.endTime > val
                          ? modalClassShift.endTime
                          : nextEnd,
                      );
                    }
                    setFormError('');
                  }}
                />
              </div>
              <div>
                <FieldLabel label="To Time" required />
                <TimePicker12
                  ariaLabel="To Time"
                  value={mEndTime}
                  onChange={(val) => {
                    setMEndTime(val);
                    setFormError('');
                  }}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">Quick duration:</span>
              {[15, 20, 30, 35, 45, 60].map((mins) => {
                const targetEnd = addMinutesToTime24(mStartTime, mins);
                const outOfBounds = Boolean(
                  modalClassShift && targetEnd > modalClassShift.endTime,
                );
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={outOfBounds}
                    onClick={() => setMEndTime(targetEnd)}
                    className="px-2.5 py-0.5 rounded-full border border-[#E5E0EE] bg-[#FAF9FC] text-[11px] font-semibold text-slate-600 hover:bg-white disabled:opacity-40 cursor-pointer"
                  >
                    +{mins}m
                  </button>
                );
              })}
              {modalClassShift && modalClassShift.endTime > mStartTime && (
                <button
                  type="button"
                  onClick={() => setMEndTime(modalClassShift.endTime)}
                  className="px-2.5 py-0.5 rounded-full border border-[#C4B5FD] bg-[#F5F3FF] text-[11px] font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] cursor-pointer"
                >
                  Till {formatTime12(modalClassShift.endTime)}
                </button>
              )}
            </div>
          </div>

          {/* Subject / Title & Teacher */}
          {mEntryType === 'Period' || mEntryType === 'Activity' ? (
            <div className="space-y-2.5">
              {modalSubjects.length > 0 && (
                <div>
                  <span className="text-[11px] text-slate-500 block mb-1.5">
                    Quick Pick Subject:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {modalSubjects.map((sub) => {
                      const active = mSubjectId === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setMSubjectId(sub.id);
                            setMSubjectName(sub.name);
                            const suggested = getSuggestedTeacherForSubject(sub.name);
                            if (suggested && !editingSlotId) setMStaffId(suggested);
                            setFormError('');
                          }}
                          className={`px-3 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-[#7C3AED] bg-[#EDE9FE] text-[#5B21B6]'
                              : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]'
                          }`}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Subject (Configured)" />
                  <PastelSelect
                    ariaLabel="Subject"
                    value={mSubjectId}
                    onChange={(val) => {
                      setMSubjectId(val);
                      const matched = subjects.find((s) => s.id === val);
                      if (matched) {
                        setMSubjectName(matched.name);
                        const suggested = getSuggestedTeacherForSubject(matched.name);
                        if (suggested && !editingSlotId) setMStaffId(suggested);
                      }
                    }}
                    options={[
                      { value: '', label: 'Custom / Type Title Below' },
                      ...modalSubjects.map((s) => ({
                        value: s.id,
                        label: s.code ? `${s.name} (${s.code})` : s.name,
                      })),
                    ]}
                  />
                </div>
                <div>
                  <FieldLabel label="Subject / Activity Title" required />
                  <input
                    type="text"
                    required
                    value={mSubjectName}
                    onChange={(e) => {
                      setMSubjectName(e.target.value);
                      if (mSubjectId) {
                        const cur = subjects.find((s) => s.id === mSubjectId);
                        if (cur && cur.name !== e.target.value) setMSubjectId('');
                      }
                      setFormError('');
                    }}
                    placeholder="e.g. English Phonics"
                    maxLength={100}
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <FieldLabel label="Break / Assembly Label" required />
              <input
                type="text"
                required
                value={mSubjectName}
                onChange={(e) => {
                  setMSubjectName(e.target.value);
                  setFormError('');
                }}
                placeholder="e.g. Fruit & Snack Break"
                maxLength={100}
                className={inputClassName}
              />
              <div className="flex flex-wrap gap-1.5">
                {BREAK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMSubjectName(preset)}
                    className="px-2.5 py-1 rounded-full border border-[#E5E0EE] bg-[#FAF9FC] text-[11px] font-semibold text-slate-600 hover:bg-white"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Assigned Teacher (Optional)" />
              <PastelSelect
                ariaLabel="Teacher"
                value={mStaffId}
                onChange={(val) => {
                  setMStaffId(val);
                  setFormError('');
                }}
                options={[
                  { value: '', label: 'Unassigned' },
                  ...modalBranchStaff.map((st) => ({
                    value: st.id,
                    label: st.name,
                  })),
                ]}
              />
            </div>
            <div>
              <FieldLabel label="Room / Area (Optional)" />
              <input
                type="text"
                value={mRoomNumber}
                onChange={(e) => setMRoomNumber(e.target.value)}
                placeholder="e.g. Room R-02"
                maxLength={32}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Notes (Optional)" />
            <input
              type="text"
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
              placeholder="e.g. Bring phonics workbook"
              maxLength={240}
              className={inputClassName}
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setSlotModalOpen(false);
                setEditingSlotId(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            {!editingSlotId && (
              <button
                type="button"
                disabled={savingSlot}
                onClick={() => void saveSlotInternal(true)}
                className={secondaryButtonClassName}
              >
                <Plus className="w-4 h-4 text-[#6D28D9]" />
                <span>{savingSlot ? 'Saving...' : 'Save & Add Next'}</span>
              </button>
            )}
            <button type="submit" disabled={savingSlot} className={primaryButtonClassName}>
              {savingSlot ? 'Saving...' : editingSlotId ? 'Update Slot' : 'Save Slot'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Easy One-Click Weekly Timetable Builder */}
      <QuickTimetableBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        branchId={effectiveBranchId}
        branchName={getBranchName(effectiveBranchId)}
        className={filterClass}
        divisionName={filterDivision}
        classShift={activeClassShift}
        mixedShifts={hasMixedDivisionShifts}
        availableSubjects={activeClassSubjects}
        branchStaff={branchStaffOptions}
        defaultStaffId={defaultClassTeacherId}
        hasExistingSlots={visibleEntries.length > 0}
        onBuild={async (payload) => {
          await bulkBuildTimetable(payload);
        }}
      />
    </div>
  );
};
