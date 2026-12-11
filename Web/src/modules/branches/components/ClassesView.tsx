import React, { useEffect, useState } from 'react';
import { ArrowRight, Clock, Edit3, GraduationCap, Plus, ReceiptIndianRupee, Trash2 } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  NavSection,
  ShiftTiming,
} from '../../../shared/types/erp';
import {
  EmptyState,
  FieldLabel,
  getDivisionTone,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  StatusLabel,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

function formatTime12(time24: string): string {
  if (!time24 || !time24.includes(':')) return '9:00 AM';
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mmStr} ${suffix}`;
}

function parseTime12To24(time12: string): string {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(time12.trim());
  if (!m) return '09:00';
  let hh = Number(m[1]);
  const mm = m[2];
  const period = m[3].toUpperCase();
  if (period === 'PM' && hh < 12) hh += 12;
  if (period === 'AM' && hh === 12) hh = 0;
  return `${String(hh).padStart(2, '0')}:${mm}`;
}

function parseShiftToTimes(shift: string): { from: string; to: string } {
  const m = /(\d{1,2}:\d{2}\s*[AP]M)\s*[-–]\s*(\d{1,2}:\d{2}\s*[AP]M)/i.exec(shift || '');
  if (m) {
    return { from: parseTime12To24(m[1]), to: parseTime12To24(m[2]) };
  }
  const m24 = /(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/.exec(shift || '');
  if (m24) {
    return { from: m24[1], to: m24[2] };
  }
  return { from: '09:00', to: '12:30' };
}

function formatShiftLabel(from24: string, to24: string): string {
  const fromHour = Number(from24.split(':')[0] || 9);
  const period = fromHour < 12 ? 'Morning' : fromHour < 17 ? 'Afternoon' : 'Evening';
  return `${period} (${formatTime12(from24)} - ${formatTime12(to24)})`;
}

const TIME_PRESETS = [
  { label: 'Morning (9:00 AM – 12:30 PM)', from: '09:00', to: '12:30' },
  { label: 'Afternoon (1:00 PM – 4:30 PM)', from: '13:00', to: '16:30' },
];

export const ClassesView: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    role,
    hasRole,
    branchHeadBranchId,
    branches,
    divisions,
    students,
    staff,
    selectedSetupBranchId,
    setSelectedSetupBranchId,
    getBranchName,
    addDivision,
    updateDivision,
    deleteDivision,
  } = useERP();

  const canManageClasses = hasRole('super_admin') || hasRole('admin');
  const activeBranchId =
    role === 'branch_head'
      ? branchHeadBranchId
      : selectedSetupBranchId || branches[0]?.id || '';

  const [divModalOpen, setDivModalOpen] = useState(false);
  const [editingDivisionId, setEditingDivisionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [dBranchId, setDBranchId] = useState(activeBranchId);
  const [dClass, setDClass] = useState<ClassName>('Playgroup');
  const [dDivision, setDDivision] = useState<string>('');
  const [dFromTime, setDFromTime] = useState<string>('09:00');
  const [dToTime, setDToTime] = useState<string>('12:30');
  const [timeError, setTimeError] = useState<string>('');

  useEffect(() => {
    if (activeBranchId && !editingDivisionId) {
      setDBranchId(activeBranchId);
    }
  }, [activeBranchId, editingDivisionId]);

  const visibleBranches =
    role === 'branch_head'
      ? branches.filter((b) => b.id === branchHeadBranchId)
      : branches;

  const filteredDivisions = divisions.filter((d) =>
    activeBranchId ? d.branchId === activeBranchId : true,
  );

  const findAssignedTeachers = (div: {
    branchId: string;
    className: ClassName;
    divisionName: string;
    teacherName?: string;
  }): string => {
    const matched = staff.filter(
      (s) =>
        s.branchId === div.branchId &&
        s.assignedClass === div.className &&
        (s.roles?.includes('class_teacher') || s.roles?.includes('assistant_teacher')) &&
        (!div.divisionName || !s.assignedDivision || s.assignedDivision === div.divisionName),
    );
    if (matched.length > 0) {
      return matched.map((m) => m.name).join(', ');
    }
    return div.teacherName?.trim() || '';
  };

  const countEnrolledStudents = (div: {
    branchId: string;
    className: ClassName;
    divisionName: string;
  }) =>
    students.filter(
      (s) =>
        s.branchId === div.branchId &&
        s.className === div.className &&
        (!div.divisionName || s.divisionName === div.divisionName) &&
        s.status === 'Active',
    ).length;

  const openAddDivision = () => {
    setEditingDivisionId(null);
    setDBranchId(activeBranchId || branches[0]?.id || '');
    setDClass('');
    setDDivision('');
    setDFromTime('09:00');
    setDToTime('12:30');
    setTimeError('');
    setDivModalOpen(true);
  };

  const openEditDivision = (div: {
    id: string;
    branchId: string;
    className: ClassName;
    divisionName: string;
    shift: ShiftTiming;
  }) => {
    const parsed = parseShiftToTimes(div.shift);
    setEditingDivisionId(div.id);
    setDBranchId(div.branchId);
    setDClass(div.className);
    setDDivision(div.divisionName || '');
    setDFromTime(parsed.from);
    setDToTime(parsed.to);
    setTimeError('');
    setDivModalOpen(true);
  };

  const handleSaveDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dBranchId || !dClass.trim() || submitting) return;
    if (!dFromTime || !dToTime || dToTime <= dFromTime) {
      setTimeError('To Time must be later than From Time.');
      return;
    }
    setTimeError('');
    setSubmitting(true);
    try {
      const payload = {
        branchId: role === 'branch_head' ? branchHeadBranchId : dBranchId,
        className: dClass.trim(),
        divisionName: dDivision.trim(),
        shift: formatShiftLabel(dFromTime, dToTime),
      };
      if (editingDivisionId) {
        await updateDivision(editingDivisionId, payload);
      } else {
        await addDivision(payload);
      }
      setEditingDivisionId(null);
      setDDivision('');
      setDivModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="School Setup"
        title="Classes & Divisions"
        subtitle={
          canManageClasses
            ? 'Select a branch and add classes (Playgroup to Sr. KG) — Division is optional and teachers are assigned from Staff & Roles'
            : 'View classes in your branch (only Super Admin and Admin can add new classes)'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('fee-setup')}
                className={secondaryButtonClassName}
              >
                <ReceiptIndianRupee className="w-4 h-4 text-[#B45309]" />
                <span>Next: Fee Management</span>
                <ArrowRight className="w-4 h-4 text-[#B45309]" />
              </button>
            )}
            {canManageClasses && (
              <button
                type="button"
                onClick={openAddDivision}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Class</span>
              </button>
            )}
          </div>
        }
      />

      {/* Select Branch Card */}
      <div className="luxury-card rounded-3xl p-4 sm:p-5 border-t-[3px] border-t-[#93C5FD] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">Select Branch for Classes</p>
            <p className="text-xs text-slate-500">
              Showing {filteredDivisions.length} class{filteredDivisions.length === 1 ? '' : 'es'} under{' '}
              <span className="font-semibold text-slate-800">
                {getBranchName(activeBranchId)}
              </span>
            </p>
          </div>
        </div>
        <div className="w-full sm:w-72 shrink-0">
          <PastelSelect
            ariaLabel="Select Branch"
            disabled={role === 'branch_head'}
            value={activeBranchId}
            onChange={(val) => setSelectedSetupBranchId(val)}
            tone="sky"
            options={visibleBranches.map((b) => ({
              value: b.id,
              label: `${b.name} (${b.code})`,
            }))}
          />
        </div>
      </div>

      {filteredDivisions.length === 0 ? (
        <EmptyState
          title="No classes added for this branch yet"
          description={
            canManageClasses
              ? `Add Playgroup, Nursery, Jr. KG, or Sr. KG classes under ${getBranchName(activeBranchId)}.`
              : 'Ask your Admin or Super Admin to add classes for this branch.'
          }
          action={
            canManageClasses ? (
              <button
                type="button"
                onClick={openAddDivision}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add First Class</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Class</th>
                  <th className="py-3.5 px-4">Division</th>
                  <th className="py-3.5 px-4">Branch</th>
                  <th className="py-3.5 px-4">Shift &amp; Timing</th>
                  <th className="py-3.5 px-4">Assigned Teacher (Staff)</th>
                  <th className="py-3.5 px-4 text-right">Students</th>
                  {canManageClasses && <th className="py-3.5 px-5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {filteredDivisions.map((div) => {
                  const enrolled = countEnrolledStudents(div);
                  const teacherNames = findAssignedTeachers(div);
                  return (
                    <tr key={div.id} className="hover:bg-[#FAF8FF]/75 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
                            <GraduationCap className="w-4 h-4" />
                          </span>
                          <span className="font-bold text-slate-900">{div.className}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {div.divisionName ? (
                          <StatusLabel
                            label={div.divisionName}
                            tone={getDivisionTone(div.divisionName)}
                          />
                        ) : (
                          <StatusLabel label="No Division" tone="slate" />
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                        {getBranchName(div.branchId)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{div.shift}</td>
                      <td className="py-3.5 px-4 text-xs">
                        {teacherNames ? (
                          <span className="font-medium text-slate-800">{teacherNames}</span>
                        ) : onNavigate ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('staff')}
                            className="font-semibold text-[#047857] hover:underline"
                          >
                            Assign from Staff &amp; Roles →
                          </button>
                        ) : (
                          <span className="text-slate-400">Not assigned yet</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900">
                        {enrolled}
                      </td>
                      {canManageClasses && (
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditDivision(div)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Delete class "${div.className}${div.divisionName ? ` (${div.divisionName})` : ''}"?`,
                                  )
                                ) {
                                  deleteDivision(div.id);
                                }
                              }}
                              aria-label={`Delete ${div.className}`}
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredDivisions.map((div) => {
              const enrolled = countEnrolledStudents(div);
              const teacherNames = findAssignedTeachers(div);
              return (
                <div
                  key={div.id}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#DDD6FE]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-slate-900">{div.className}</p>
                      <StatusLabel
                        label={div.divisionName || 'No Division'}
                        tone={getDivisionTone(div.divisionName)}
                      />
                    </div>
                    <span className="text-xs tabular-nums font-bold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                      {enrolled} students
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {getBranchName(div.branchId)} · {div.shift}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F0F9]">
                    <p className="text-xs text-slate-500 truncate">
                      Teacher: {teacherNames || 'Assign from Staff & Roles'}
                    </p>
                    {canManageClasses && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditDivision(div)}
                          className="min-h-[32px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#5B21B6]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete class "${div.className}${div.divisionName ? ` (${div.divisionName})` : ''}"?`,
                              )
                            ) {
                              deleteDivision(div.id);
                            }
                          }}
                          aria-label={`Delete ${div.className}`}
                          className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Class Modal (Division Optional; Teachers assigned via Staff menu) */}
      <Modal
        open={divModalOpen}
        onClose={() => {
          setDivModalOpen(false);
          setEditingDivisionId(null);
        }}
        title={editingDivisionId ? 'Edit Class & Division' : 'Add Class'}
        subtitle="Division is optional. Class Teachers are assigned separately from the Staff & Roles menu."
      >
        <form onSubmit={handleSaveDivision} className="space-y-4">
          <div className="space-y-4">
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : dBranchId}
                onChange={setDBranchId}
                options={visibleBranches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>

            <div>
              <FieldLabel label="Class Name" required />
              <input
                type="text"
                required
                value={dClass}
                onChange={(e) => setDClass(e.target.value)}
                placeholder="Type class name (e.g. Pre-KG, Playgroup, LKG)"
                maxLength={32}
                className={inputClassName}
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {Array.from(
                  new Set([
                    ...CLASS_NAMES,
                    ...divisions
                      .filter((d) => d.branchId === dBranchId && d.className)
                      .map((d) => d.className),
                  ]),
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDClass(preset)}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${dClass.trim().toLowerCase() === preset.toLowerCase()
                      ? 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6]'
                      : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                      }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <FieldLabel label="Division Name (Optional)" />
            <input
              type="text"
              value={dDivision}
              onChange={(e) => setDDivision(e.target.value)}
              placeholder="Leave blank if no division, or type name (e.g. Lotus, Division A)"
              maxLength={32}
              className={inputClassName}
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[
                { value: '', label: 'No Division' },
                ...Array.from(
                  new Set([
                    ...DIVISION_NAMES,
                    ...divisions
                      .filter((d) => d.branchId === dBranchId && d.divisionName)
                      .map((d) => d.divisionName),
                  ]),
                ).map((name) => ({ value: name, label: name })),
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDDivision(preset.value)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${dDivision.trim() === preset.value
                    ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                    : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                    }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="From Time" required />
                <input
                  type="time"
                  required
                  value={dFromTime}
                  onChange={(e) => {
                    setDFromTime(e.target.value);
                    setTimeError('');
                  }}
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="To Time" required />
                <input
                  type="time"
                  required
                  value={dToTime}
                  onChange={(e) => {
                    setDToTime(e.target.value);
                    setTimeError('');
                  }}
                  className={inputClassName}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {TIME_PRESETS.map((preset) => {
                  const active = dFromTime === preset.from && dToTime === preset.to;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDFromTime(preset.from);
                        setDToTime(preset.to);
                        setTimeError('');
                      }}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${active
                        ? 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6]'
                        : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                        }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              {dFromTime && dToTime && dToTime > dFromTime && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B21B6]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatShiftLabel(dFromTime, dToTime)}</span>
                </span>
              )}
            </div>

            {timeError && (
              <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-1.5">
                {timeError}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46]">
            Class Teachers and Assistant Teachers can be assigned to this class from{' '}
            <strong>School Setup → Staff &amp; Roles</strong>.
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setDivModalOpen(false);
                setEditingDivisionId(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Saving...' : editingDivisionId ? 'Update Class' : 'Save Class'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
