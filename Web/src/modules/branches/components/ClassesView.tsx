import React, { useEffect, useState } from 'react';
import { ArrowRight, GraduationCap, Plus, UserCog } from 'lucide-react';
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
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

const SHIFTS: ShiftTiming[] = [
  'Morning (9:00 AM - 12:30 PM)',
  'Afternoon (1:00 PM - 4:30 PM)',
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
  } = useERP();

  const canManageClasses = hasRole('super_admin') || hasRole('admin');
  const activeBranchId =
    role === 'branch_head'
      ? branchHeadBranchId
      : selectedSetupBranchId || branches[0]?.id || '';

  const [divModalOpen, setDivModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [dBranchId, setDBranchId] = useState(activeBranchId);
  const [dClass, setDClass] = useState<ClassName>('Playgroup');
  const [dDivision, setDDivision] = useState<string>('');
  const [dShift, setDShift] = useState<ShiftTiming>(SHIFTS[0]);

  useEffect(() => {
    if (activeBranchId) {
      setDBranchId(activeBranchId);
    }
  }, [activeBranchId]);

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

  const handleCreateDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dBranchId || submitting) return;
    setSubmitting(true);
    try {
      await addDivision({
        branchId: role === 'branch_head' ? branchHeadBranchId : dBranchId,
        className: dClass,
        divisionName: dDivision.trim(),
        shift: dShift,
      });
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
                onClick={() => onNavigate('staff')}
                className={secondaryButtonClassName}
              >
                <UserCog className="w-4 h-4 text-[#047857]" />
                <span>Next: Add Staff</span>
                <ArrowRight className="w-4 h-4 text-[#047857]" />
              </button>
            )}
            {canManageClasses && (
              <button
                type="button"
                onClick={() => {
                  setDBranchId(activeBranchId || branches[0]?.id || '');
                  setDivModalOpen(true);
                }}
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
                onClick={() => {
                  setDBranchId(activeBranchId);
                  setDivModalOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add First Class</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Branch</th>
                  <th className="py-3.5 px-4">Class &amp; Division</th>
                  <th className="py-3.5 px-4">Timing</th>
                  <th className="py-3.5 px-4">Assigned Teacher (Staff)</th>
                  <th className="py-3.5 px-5 text-right">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {filteredDivisions.map((div) => {
                  const enrolled = countEnrolledStudents(div);
                  const teacherNames = findAssignedTeachers(div);
                  return (
                    <tr key={div.id} className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-slate-900">
                        {getBranchName(div.branchId)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-900">{div.className}</span>
                        {div.divisionName ? (
                          <>
                            <span className="text-slate-400 mx-1.5">·</span>
                            <span className="text-slate-600">{div.divisionName}</span>
                          </>
                        ) : (
                          <span className="ml-2 text-[11px] font-medium text-slate-400">
                            (No Division)
                          </span>
                        )}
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
                      <td className="py-3.5 px-5 text-right tabular-nums font-bold text-slate-900">
                        {enrolled}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#F2EEF7]">
            {filteredDivisions.map((div) => {
              const enrolled = countEnrolledStudents(div);
              const teacherNames = findAssignedTeachers(div);
              return (
                <div key={div.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900">
                      {div.className}
                      {div.divisionName ? ` · ${div.divisionName}` : ''}
                    </p>
                    <span className="text-xs tabular-nums font-bold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                      {enrolled} students
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {getBranchName(div.branchId)} · {div.shift}
                  </p>
                  <p className="text-xs text-slate-500">
                    Teacher: {teacherNames || 'Assign from Staff & Roles'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Class Modal (Division Optional; Teachers assigned via Staff menu) */}
      <Modal
        open={divModalOpen}
        onClose={() => setDivModalOpen(false)}
        title="Add Class"
        subtitle="Division is optional. Class Teachers are assigned separately from the Staff & Roles menu."
      >
        <form onSubmit={handleCreateDivision} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <FieldLabel label="Class" required />
              <PastelSelect
                ariaLabel="Class"
                value={dClass}
                onChange={(v) => setDClass(v as ClassName)}
                options={CLASS_NAMES.map((c) => ({ value: c, label: c }))}
              />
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
                {value: '', label: 'No Division'},
                ...Array.from(
                  new Set([
                    ...DIVISION_NAMES,
                    ...divisions
                      .filter((d) => d.branchId === dBranchId && d.divisionName)
                      .map((d) => d.divisionName),
                  ]),
                ).map((name) => ({value: name, label: name})),
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDDivision(preset.value)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
                    dDivision.trim() === preset.value
                      ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                      : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <FieldLabel label="Timing" required />
            <PastelSelect
              ariaLabel="Timing"
              value={dShift}
              onChange={(v) => setDShift(v as ShiftTiming)}
              options={SHIFTS.map((s) => ({ value: s, label: s }))}
            />
          </div>

          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46]">
            Class Teachers and Assistant Teachers can be assigned to this class from{' '}
            <strong>School Setup → Staff &amp; Roles</strong>.
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDivModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Saving...' : 'Save Class'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
