import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Coffee,
  Copy,
  Edit3,
  GraduationCap,
  MapPin,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  User,
  Users,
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
import { formatTime12, getDistinctClasses } from '../../../shared/utils/formatters';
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
    copyTimetableDay,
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
  const [viewBy, setViewBy] = useState<'class' | 'teacher'>('class');
  const [layoutMode, setLayoutMode] = useState<'week' | 'day'>('week');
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

  const [filterTeacherId, setFilterTeacherId] = useState<string>('');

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

  const branchStaffOptions = useMemo(
    () => staff.filter((s) => s.branchId === effectiveBranchId),
    [staff, effectiveBranchId],
  );

  useEffect(() => {
    if (viewBy === 'teacher' && branchStaffOptions.length > 0 && !branchStaffOptions.some((s) => s.id === filterTeacherId)) {
      setFilterTeacherId(branchStaffOptions[0].id);
    }
  }, [viewBy, branchStaffOptions, filterTeacherId]);

  // Visible entries for active filters
  const visibleEntries = useMemo(() => {
    return timetableEntries.filter((entry) => {
      if (effectiveBranchId && entry.branchId !== effectiveBranchId) return false;
      if (viewBy === 'teacher') {
        return filterTeacherId ? entry.staffId === filterTeacherId : true;
      }
      if (entry.className.trim().toLowerCase() !== filterClass.trim().toLowerCase()) {
        return false;
      }
      if (filterDivision.trim()) {
        const entryDiv = (entry.divisionName || '').trim().toLowerCase();
        return entryDiv === '' || entryDiv === filterDivision.trim().toLowerCase();
      }
      return true;
    });
  }, [timetableEntries, effectiveBranchId, viewBy, filterTeacherId, filterClass, filterDivision]);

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

  // Copy Day Modal State
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copySourceDay, setCopySourceDay] = useState<TimetableDay>('Mon');
  const [copyTargetDays, setCopyTargetDays] = useState<TimetableDay[]>(['Tue', 'Wed', 'Thu', 'Fri']);
  const [copyReplace, setCopyReplace] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [copying, setCopying] = useState(false);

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

  const openAddSlot = (preset?: {
    day?: TimetableDay;
    startTime?: string;
    endTime?: string;
  }) => {
    const start = preset?.startTime || '09:00';
    const end = preset?.endTime || addMinutesToTime24(start, 45);
    setEditingSlotId(null);
    setMBranchId(effectiveBranchId || branches[0]?.id || '');
    setMClassName(filterClass || branchClassOptions[0] || 'Nursery');
    setMDivisionName(filterDivision || '');
    setMDays([preset?.day || (layoutMode === 'day' ? selectedDayTab : 'Mon')]);
    setMStartTime(start);
    setMEndTime(end);
    setMEntryType('Period');
    setMSubjectId('');
    setMSubjectName('');
    setMStaffId(viewBy === 'teacher' ? filterTeacherId : '');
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

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSlot) return;
    setFormError('');

    if (mEndTime <= mStartTime) {
      setFormError('End time must be later than start time.');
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
      setSlotModalOpen(false);
      setEditingSlotId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    } finally {
      setSavingSlot(false);
    }
  };

  const daysWithEntries = useMemo(() => {
    const set = new Set<TimetableDay>();
    for (const e of visibleEntries) set.add(e.dayOfWeek);
    return TIMETABLE_DAYS.filter((d) => set.has(d));
  }, [visibleEntries]);

  const openCopyDayModal = () => {
    const firstDay = daysWithEntries[0] || 'Mon';
    setCopySourceDay(firstDay);
    setCopyTargetDays(TIMETABLE_DAYS.filter((d) => d !== firstDay && d !== 'Sat'));
    setCopyReplace(false);
    setCopyError('');
    setCopyModalOpen(true);
  };

  const handleCopyDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (copying) return;
    setCopyError('');
    const targets = copyTargetDays.filter((d) => d !== copySourceDay);
    if (targets.length === 0) {
      setCopyError('Select at least one target day different from the source day.');
      return;
    }
    setCopying(true);
    try {
      await copyTimetableDay({
        branchId: effectiveBranchId,
        className: filterClass,
        divisionName: filterDivision,
        sourceDay: copySourceDay,
        targetDays: targets,
        replaceExisting: copyReplace,
      });
      setCopyModalOpen(false);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Could not copy schedule.');
    } finally {
      setCopying(false);
    }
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
          {viewBy === 'teacher' ? (
            <p className="font-semibold text-[#1D4ED8] flex items-center gap-1">
              <GraduationCap className="w-3 h-3 shrink-0" />
              <span>
                {entry.className}
                {entry.divisionName ? ` · ${entry.divisionName}` : ''}
              </span>
            </p>
          ) : entry.teacherName ? (
            <p className="flex items-center gap-1 truncate">
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{entry.teacherName}</span>
            </p>
          ) : null}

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

  const activeTeacherName =
    staff.find((s) => s.id === filterTeacherId)?.name || 'Selected Teacher';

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
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {visibleEntries.length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className={secondaryButtonClassName}
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>Print</span>
              </button>
            )}
            {canEdit && viewBy === 'class' && daysWithEntries.length > 0 && (
              <button
                type="button"
                onClick={openCopyDayModal}
                className={secondaryButtonClassName}
              >
                <Copy className="w-4 h-4 text-[#6D28D9]" />
                <span>Copy Day</span>
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => openAddSlot()}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Slot</span>
              </button>
            )}
          </div>
        }
      />

      {/* Filter & View Controls */}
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

          {!isParent && viewBy === 'class' && (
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

          {!isParent && viewBy === 'teacher' && (
            <div className="sm:col-span-2">
              <FieldLabel label="Select Teacher" />
              <PastelSelect
                ariaLabel="Teacher"
                value={filterTeacherId}
                onChange={setFilterTeacherId}
                icon={User}
                options={
                  branchStaffOptions.length > 0
                    ? branchStaffOptions.map((s) => ({
                        value: s.id,
                        label: `${s.name} (${s.designation})`,
                      }))
                    : [{ value: '', label: 'No staff in this branch' }]
                }
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2">
            {!isParent && (
              <div className="inline-flex rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-1">
                <button
                  type="button"
                  onClick={() => setViewBy('class')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    viewBy === 'class'
                      ? 'bg-white text-[#5B21B6] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  By Class
                </button>
                <button
                  type="button"
                  onClick={() => setViewBy('teacher')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    viewBy === 'teacher'
                      ? 'bg-white text-[#5B21B6] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  By Teacher
                </button>
              </div>
            )}

            <div className="hidden md:inline-flex rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-1">
              <button
                type="button"
                onClick={() => setLayoutMode('week')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  layoutMode === 'week'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Week Grid
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('day')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  layoutMode === 'day'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Day View
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Print Header Banner */}
      <div className="hidden print:block rounded-2xl border border-slate-300 p-4 mb-4">
        <h2 className="text-lg font-bold text-slate-900">
          Sanskar Pre-school — Weekly Time Table ({viewingSession})
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          {getBranchName(effectiveBranchId)} ·{' '}
          {viewBy === 'teacher'
            ? `Teacher: ${activeTeacherName}`
            : `${filterClass}${filterDivision ? ` (${filterDivision})` : ''}`}
        </p>
      </div>

      {visibleEntries.length === 0 ? (
        <EmptyState
          title="No timetable slots created yet"
          description={
            canEdit
              ? viewBy === 'teacher'
                ? `${activeTeacherName} has no periods assigned yet in ${getBranchName(effectiveBranchId)}.`
                : `Add periods, breaks, or activity slots for ${filterClass}${
                    filterDivision ? ` (${filterDivision})` : ''
                  } under ${getBranchName(effectiveBranchId)}.`
              : 'The weekly timetable for this class has not been published yet.'
          }
          action={
            canEdit ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openAddSlot()}
                  className={primaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Slot</span>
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
          {/* Desktop Weekly Grid */}
          {layoutMode === 'week' && (
            <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[920px]">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-700">
                      <th className="py-3.5 px-4 w-36">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                          <span>Time</span>
                        </span>
                      </th>
                      {TIMETABLE_DAYS.map((day) => (
                        <th key={day} className="py-3.5 px-3 min-w-[140px]">
                          <div className="flex items-center justify-between gap-1">
                            <span>{DAY_LABELS[day]}</span>
                            {canEdit && viewBy === 'class' && (
                              <button
                                type="button"
                                onClick={() => openAddSlot({ day })}
                                title={`Add slot to ${DAY_LABELS[day]}`}
                                className="print:hidden w-6 h-6 rounded-lg border border-[#DDD6FE] bg-white text-[#6D28D9] hover:bg-[#F5F3FF] inline-flex items-center justify-center"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7]">
                    {timeSlotRows.map((row) => (
                      <tr key={`${row.startTime}-${row.endTime}`} className="align-top">
                        <td className="py-3 px-4 bg-[#FAF9FC]/70 border-r border-[#F2EEF7]">
                          <div className="text-xs font-bold text-slate-900 whitespace-nowrap">
                            {formatTime12(row.startTime)}
                          </div>
                          <div className="text-[11px] text-slate-500 whitespace-nowrap">
                            to {formatTime12(row.endTime)}
                          </div>
                        </td>
                        {TIMETABLE_DAYS.map((day) => {
                          const cellSlots = visibleEntries.filter(
                            (e) =>
                              e.dayOfWeek === day &&
                              e.startTime === row.startTime &&
                              e.endTime === row.endTime,
                          );
                          return (
                            <td key={day} className="p-2 border-r border-[#F6F3FA] last:border-r-0">
                              {cellSlots.length > 0 ? (
                                <div className="space-y-2">
                                  {cellSlots.map((slot) => renderSlotCard(slot, true))}
                                </div>
                              ) : canEdit && viewBy === 'class' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAddSlot({
                                      day,
                                      startTime: row.startTime,
                                      endTime: row.endTime,
                                    })
                                  }
                                  className="print:hidden w-full min-h-[64px] rounded-2xl border border-dashed border-transparent hover:border-[#DDD6FE] hover:bg-[#FAF8FF] text-slate-300 hover:text-[#6D28D9] flex items-center justify-center transition-all"
                                  title={`Add slot on ${DAY_LABELS[day]} (${formatTime12(row.startTime)} – ${formatTime12(row.endTime)})`}
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              ) : (
                                <div className="min-h-[48px]" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Day View (Desktop Day Mode + Always on Mobile) */}
          <div className={layoutMode === 'day' ? 'space-y-4' : 'md:hidden space-y-4'}>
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
                {canEdit && viewBy === 'class' && (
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel label="From Time" required />
                <TimePicker12
                  ariaLabel="From Time"
                  value={mStartTime}
                  onChange={(val) => {
                    setMStartTime(val);
                    if (mEndTime <= val) {
                      setMEndTime(addMinutesToTime24(val, 45));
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
              {[20, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setMEndTime(addMinutesToTime24(mStartTime, mins))}
                  className="px-2.5 py-0.5 rounded-full border border-[#E5E0EE] bg-[#FAF9FC] text-[11px] font-semibold text-slate-600 hover:bg-white"
                >
                  +{mins}m
                </button>
              ))}
            </div>
          </div>

          {/* Subject / Title & Teacher */}
          {mEntryType === 'Period' || mEntryType === 'Activity' ? (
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

          <div className="flex justify-end gap-2 pt-2">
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
            <button type="submit" disabled={savingSlot} className={primaryButtonClassName}>
              {savingSlot ? 'Saving...' : editingSlotId ? 'Update Slot' : 'Save Slot'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Copy Day Schedule Modal */}
      <Modal
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Copy Day Schedule"
        subtitle={`Copy all slots from one day to other days for ${filterClass}${
          filterDivision ? ` (${filterDivision})` : ''
        }.`}
      >
        <form onSubmit={handleCopyDay} className="space-y-4">
          {copyError && (
            <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{copyError}</span>
            </div>
          )}

          <div>
            <FieldLabel label="Copy From Day" required />
            <PastelSelect
              ariaLabel="Copy From Day"
              value={copySourceDay}
              onChange={(val) => setCopySourceDay(val as TimetableDay)}
              options={daysWithEntries.map((d) => ({ value: d, label: DAY_LABELS[d] }))}
            />
          </div>

          <div>
            <FieldLabel label="Copy To Days" required />
            <div className="flex flex-wrap gap-1.5 mt-1">
              {TIMETABLE_DAYS.filter((d) => d !== copySourceDay).map((day) => {
                const selected = copyTargetDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setCopyTargetDays((prev) =>
                        prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day],
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#5B21B6]'
                        : 'border-[#E5E0EE] bg-white text-slate-600'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{DAY_LABELS[day]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={copyReplace}
              onChange={(e) => setCopyReplace(e.target.checked)}
              className="rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
            />
            <span>Replace existing slots on selected target days</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCopyModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={copying} className={primaryButtonClassName}>
              {copying ? 'Copying...' : 'Copy Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
