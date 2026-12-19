import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  Edit3,
  GraduationCap,
  Layers,
  Plus,
  ReceiptIndianRupee,
  Search,
  Trash2,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { CLASS_NAMES, ClassName, ClassSubject, NavSection } from '../../../shared/types/erp';
import { getDistinctClasses } from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

function getSubjectBranchIds(sub: ClassSubject): string[] {
  if (Array.isArray(sub.assignedBranches) && sub.assignedBranches.length > 0) {
    return sub.assignedBranches;
  }
  return sub.branchId ? [sub.branchId] : [];
}

function previewSubjectCode(
  subjectName: string,
  existingSubjects: ClassSubject[],
  excludeId?: string | null,
): string {
  const tokens = subjectName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return '';

  const used = new Set(
    existingSubjects
      .filter((s) => !excludeId || s.id !== excludeId)
      .map((s) => (s.code || '').trim().toUpperCase())
      .filter(Boolean),
  );

  const candidates: string[] = [];
  if (tokens.length === 1) {
    const word = tokens[0].replace(/[0-9]/g, '') || tokens[0];
    for (let len = 3; len <= word.length; len += 1) {
      candidates.push(word.slice(0, len));
    }
    if (word.length < 3) {
      candidates.unshift(word);
    }
  } else {
    candidates.push(tokens.map((w) => w[0]).join(''));
    for (let idx = 0; idx < tokens.length; idx += 1) {
      candidates.push(tokens.map((w, i) => (i === idx ? w.slice(0, 2) : w[0])).join(''));
    }
    candidates.push(tokens.map((w) => w.slice(0, 2)).join(''));
  }

  for (const cand of candidates) {
    const clean = cand.slice(0, 12);
    if (clean && !used.has(clean)) {
      return clean;
    }
  }

  const base = (candidates[0] || 'SUB').slice(0, 10);
  for (let ch = 65; ch <= 90; ch += 1) {
    const next = `${base}${String.fromCharCode(ch)}`;
    if (!used.has(next)) {
      return next;
    }
  }
  return base;
}

export const SubjectsView: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    role,
    hasRole,
    branchHeadBranchId,
    branches,
    divisions,
    subjects,
    staff,
    getBranchName,
    addSubject,
    updateSubject,
    assignSubjectClasses,
    deleteSubject,
  } = useERP();

  const canManageSubjects = hasRole('super_admin') || hasRole('admin');
  const visibleBranches =
    role === 'branch_head'
      ? branches.filter((b) => b.id === branchHeadBranchId)
      : branches;

  const [branchFilter, setBranchFilter] = useState<string>(
    role === 'branch_head' ? branchHeadBranchId : 'ALL',
  );
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const effectiveBranchFilter = role === 'branch_head' ? branchHeadBranchId : branchFilter;

  // Create / Edit Subject Modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [sName, setSName] = useState('');
  const [sCode, setSCode] = useState('');
  const [sBranches, setSBranches] = useState<string[]>([]);
  const [sClasses, setSClasses] = useState<ClassName[]>([]);
  const [subjectError, setSubjectError] = useState('');
  const [savingSubject, setSavingSubject] = useState(false);

  // Unified Multi-Branch & Multi-Class Tagging Modal state
  const [assignTarget, setAssignTarget] = useState<ClassSubject | null>(null);
  const [assignSelectedBranches, setAssignSelectedBranches] = useState<string[]>([]);
  const [assignSelectedClasses, setAssignSelectedClasses] = useState<ClassName[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);

  const distinctClassesForBranches = (branchIds: string[], extra: ClassName[] = []): ClassName[] => {
    const scope = branchIds.length > 0 ? branchIds : ['ALL'];
    const merged = new Set<string>();
    if (scope[0] === 'ALL') {
      for (const cls of getDistinctClasses(divisions, 'ALL', CLASS_NAMES)) merged.add(cls);
    } else {
      for (const c of CLASS_NAMES) merged.add(c);
      for (const brId of scope) {
        for (const cls of getDistinctClasses(divisions, brId, CLASS_NAMES)) merged.add(cls);
      }
    }
    for (const c of extra) {
      if (c) merged.add(c);
    }
    return Array.from(merged);
  };

  const filterBranchClasses = useMemo(
    () =>
      distinctClassesForBranches(
        effectiveBranchFilter !== 'ALL' && effectiveBranchFilter !== 'UNASSIGNED'
          ? [effectiveBranchFilter]
          : [],
      ),
    [divisions, effectiveBranchFilter],
  );

  const modalClassOptions = useMemo(
    () => distinctClassesForBranches(sBranches, sClasses),
    [divisions, sBranches, sClasses],
  );

  const assignClassOptions = useMemo(
    () =>
      distinctClassesForBranches(
        assignSelectedBranches,
        assignTarget?.assignedClasses || [],
      ),
    [divisions, assignSelectedBranches, assignTarget],
  );

  const displayedSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects.filter((sub) => {
      const taggedBranches = getSubjectBranchIds(sub);
      const taggedClasses = sub.assignedClasses || [];

      if (effectiveBranchFilter === 'UNASSIGNED' && taggedBranches.length > 0) return false;
      if (
        effectiveBranchFilter !== 'ALL' &&
        effectiveBranchFilter !== 'UNASSIGNED' &&
        !taggedBranches.includes(effectiveBranchFilter)
      ) {
        return false;
      }

      if (classFilter === 'UNASSIGNED' && taggedClasses.length > 0) return false;
      if (
        classFilter !== 'ALL' &&
        classFilter !== 'UNASSIGNED' &&
        !taggedClasses.some((c) => c.trim().toLowerCase() === classFilter.trim().toLowerCase())
      ) {
        return false;
      }

      if (!q) return true;
      const branchNames = taggedBranches.map((id) => getBranchName(id).toLowerCase());
      return (
        sub.name.toLowerCase().includes(q) ||
        (sub.code || '').toLowerCase().includes(q) ||
        taggedClasses.some((c) => c.toLowerCase().includes(q)) ||
        branchNames.some((b) => b.includes(q))
      );
    });
  }, [subjects, effectiveBranchFilter, classFilter, search, getBranchName]);

  const findSubjectTeachers = (sub: ClassSubject): string[] => {
    const taggedBranches = getSubjectBranchIds(sub);
    return staff
      .filter((st) => {
        if (taggedBranches.length > 0 && !taggedBranches.includes(st.branchId)) {
          return false;
        }
        return (st.assignedSubjects || []).some(
          (name) => name.trim().toLowerCase() === sub.name.trim().toLowerCase(),
        );
      })
      .map((st) => st.name);
  };

  const toggleItemInList = (
    current: string[],
    target: string,
    setter: (next: string[]) => void,
    caseInsensitive = true,
  ) => {
    const matches = (item: string) =>
      caseInsensitive
        ? item.trim().toLowerCase() === target.trim().toLowerCase()
        : item === target;
    if (current.some(matches)) {
      setter(current.filter((item) => !matches(item)));
    } else {
      setter([...current, target]);
    }
  };

  const openAddSubject = () => {
    setEditingSubjectId(null);
    setSName('');
    setSCode('');
    setSBranches(
      effectiveBranchFilter !== 'ALL' && effectiveBranchFilter !== 'UNASSIGNED'
        ? [effectiveBranchFilter]
        : [],
    );
    setSClasses([]);
    setSubjectError('');
    setSubjectModalOpen(true);
  };

  const openEditSubject = (sub: ClassSubject) => {
    setEditingSubjectId(sub.id);
    setSName(sub.name);
    setSCode(sub.code || '');
    setSBranches(getSubjectBranchIds(sub));
    setSClasses(Array.isArray(sub.assignedClasses) ? sub.assignedClasses : []);
    setSubjectError('');
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim() || savingSubject) return;
    setSubjectError('');
    setSavingSubject(true);
    try {
      const payload = {
        branchId: sBranches[0] || null,
        className: 'All Classes',
        name: sName.trim(),
        code: editingSubjectId ? sCode.trim().toUpperCase() : '',
        assignedBranches: sBranches,
        assignedClasses: sClasses,
      };
      if (editingSubjectId) {
        await updateSubject(editingSubjectId, payload);
      } else {
        await addSubject(payload);
      }
      setEditingSubjectId(null);
      setSName('');
      setSCode('');
      setSBranches([]);
      setSClasses([]);
      setSubjectModalOpen(false);
    } catch (err) {
      setSubjectError(err instanceof Error ? err.message : 'Unable to save subject.');
    } finally {
      setSavingSubject(false);
    }
  };

  const openAssignTagsModal = (sub: ClassSubject) => {
    setAssignTarget(sub);
    setAssignSelectedBranches(getSubjectBranchIds(sub));
    setAssignSelectedClasses(Array.isArray(sub.assignedClasses) ? sub.assignedClasses : []);
  };

  const handleSaveAssignTags = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || savingAssign) return;
    setSavingAssign(true);
    try {
      await assignSubjectClasses(assignTarget.id, {
        assignedBranches: assignSelectedBranches,
        assignedClasses: assignSelectedClasses,
      });
      setAssignTarget(null);
      setAssignSelectedBranches([]);
      setAssignSelectedClasses([]);
    } finally {
      setSavingAssign(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="School Setup"
        title="Subjects"
        subtitle="Create subjects and tag them to multiple branches and classes"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('classes')}
                  className={secondaryButtonClassName}
                >
                  <GraduationCap className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Classes &amp; Divisions</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('fee-setup')}
                  className={secondaryButtonClassName}
                >
                  <ReceiptIndianRupee className="w-4 h-4 text-[#B45309]" />
                  <span>Next: Fee Management</span>
                  <ArrowRight className="w-4 h-4 text-[#B45309]" />
                </button>
              </>
            )}
            {canManageSubjects && (
              <button
                type="button"
                onClick={openAddSubject}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Subject</span>
              </button>
            )}
          </div>
        }
      />

      {subjects.length > 0 && (
        <div className="luxury-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subject, code, branch, or class..."
              className={`${inputClassName} pl-10`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: 'ALL', label: 'All Classes' },
              ...filterBranchClasses.map((cls) => ({
                value: cls,
                label: cls,
              })),
              { value: 'UNASSIGNED', label: 'No Class Tagged' },
            ].map((chip) => {
              const active = classFilter === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setClassFilter(chip.value)}
                  className={`px-3 py-1 rounded-full border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#EDE9FE] border-[#C4B5FD] text-[#5B21B6]'
                      : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subjects.length === 0 ? (
        <EmptyState
          title="No subjects created yet"
          description={
            canManageSubjects
              ? 'Create subjects once and tag them to one or multiple branches and classes.'
              : 'Ask your Admin or Super Admin to create and tag subjects.'
          }
          action={
            canManageSubjects ? (
              <button
                type="button"
                onClick={openAddSubject}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Create First Subject</span>
              </button>
            ) : undefined
          }
        />
      ) : displayedSubjects.length === 0 ? (
        <EmptyState
          title="No matching subjects"
          description="Try clearing the search query or selecting All Branches / All Classes above."
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-5">Subject</th>
                    <th className="py-3.5 px-4">Code</th>
                    <th className="py-3.5 px-4">Tagged Branches</th>
                    <th className="py-3.5 px-4">Tagged Classes</th>
                    <th className="py-3.5 px-4">Assigned Staff</th>
                    {canManageSubjects && <th className="py-3.5 px-5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {displayedSubjects.map((sub) => {
                    const taggedBranches = getSubjectBranchIds(sub);
                    const taggedClasses = sub.assignedClasses || [];
                    const assignedStaffNames = findSubjectTeachers(sub);
                    return (
                      <tr key={sub.id} className="hover:bg-[#FAF8FF]/75 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                              <BookOpen className="w-4 h-4" />
                            </span>
                            <span className="font-bold text-slate-900">{sub.name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {sub.code ? (
                            <StatusLabel label={sub.code} tone="lavender" />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {taggedBranches.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {taggedBranches.map((brId) => (
                                <span
                                  key={brId}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#FED3B8] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C]"
                                >
                                  <Building2 className="w-3 h-3" />
                                  <span>{getBranchName(brId)}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <StatusLabel label="No branch tagged" tone="slate" />
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {taggedClasses.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {taggedClasses.map((cls) => (
                                <span
                                  key={cls}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]"
                                >
                                  <GraduationCap className="w-3 h-3" />
                                  <span>{cls}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <StatusLabel label="No class tagged" tone="amber" />
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {assignedStaffNames.length > 0 ? (
                            <span className="font-medium text-slate-800">
                              {assignedStaffNames.join(', ')}
                            </span>
                          ) : onNavigate ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('staff')}
                              className="font-semibold text-[#047857] hover:underline"
                            >
                              Assign in Staff &amp; Roles →
                            </button>
                          ) : (
                            <span className="text-slate-400">Not assigned yet</span>
                          )}
                        </td>
                        {canManageSubjects && (
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openAssignTagsModal(sub)}
                                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Tag Branches &amp; Classes</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditSubject(sub)}
                                aria-label={`Edit ${sub.name}`}
                                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Delete subject "${sub.name}"?`)) {
                                    deleteSubject(sub.id);
                                  }
                                }}
                                aria-label={`Delete ${sub.name}`}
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

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {displayedSubjects.map((sub) => {
              const taggedBranches = getSubjectBranchIds(sub);
              const taggedClasses = sub.assignedClasses || [];
              const assignedStaffNames = findSubjectTeachers(sub);
              return (
                <div
                  key={sub.id}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#C4B5FD]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{sub.name}</p>
                        {sub.code && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#6D28D9]">
                            Code: {sub.code}
                          </span>
                        )}
                      </div>
                    </div>
                    {canManageSubjects && (
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditSubject(sub)}
                          aria-label={`Edit ${sub.name}`}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete subject "${sub.name}"?`)) {
                              deleteSubject(sub.id);
                            }
                          }}
                          aria-label={`Delete ${sub.name}`}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Tagged Branches
                    </span>
                    {taggedBranches.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {taggedBranches.map((brId) => (
                          <span
                            key={brId}
                            className="inline-flex items-center gap-1 rounded-full border border-[#FED3B8] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C]"
                          >
                            <Building2 className="w-3 h-3" />
                            <span>{getBranchName(brId)}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <StatusLabel label="No branch tagged" tone="slate" />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Tagged Classes
                    </span>
                    {taggedClasses.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {taggedClasses.map((cls) => (
                          <span
                            key={cls}
                            className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]"
                          >
                            <GraduationCap className="w-3 h-3" />
                            <span>{cls}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <StatusLabel label="No class tagged" tone="amber" />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F0F9]">
                    <p className="text-xs text-slate-500 truncate">
                      Staff: {assignedStaffNames.length > 0 ? assignedStaffNames.join(', ') : 'None yet'}
                    </p>
                    {canManageSubjects && (
                      <button
                        type="button"
                        onClick={() => openAssignTagsModal(sub)}
                        className="min-h-[32px] inline-flex items-center gap-1.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] shrink-0"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Tag Branches &amp; Classes</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Subject Modal (with Multi-Branch + Multi-Class Tagging) */}
      <Modal
        open={subjectModalOpen}
        onClose={() => {
          setSubjectModalOpen(false);
          setEditingSubjectId(null);
        }}
        title={editingSubjectId ? 'Edit Subject' : 'Create Subject'}
        subtitle="Create a subject and tag it to multiple branches and classes."
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          {subjectError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {subjectError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-3">
            <div>
              <FieldLabel label="Subject Name" required />
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => {
                  setSName(e.target.value);
                  setSubjectError('');
                }}
                placeholder="Enter subject name"
                maxLength={80}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Subject Code" />
              <div className="min-h-[42px] w-full rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-bold tracking-wide text-[#5B21B6] flex items-center">
                <span>
                  {editingSubjectId
                    ? sCode || previewSubjectCode(sName, subjects, editingSubjectId) || '—'
                    : previewSubjectCode(sName, subjects) || '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Multi-Branch Tagging */}
          <div className="rounded-2xl border border-[#FED3B8]/80 bg-[#FFFBF5] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel label="Tag Branches (Multi-Select, Optional)" />
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSBranches(visibleBranches.map((b) => b.id))}
                  className="text-[#C2410C] hover:underline"
                >
                  Select All Branches
                </button>
                {sBranches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSBranches([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visibleBranches.map((b) => {
                const selected = sBranches.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleItemInList(sBranches, b.id, setSBranches, false)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C]'
                        : 'border-[#E5E0EE] bg-white text-slate-600 hover:border-[#FED3B8]'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{b.name}</span>
                    <span className="text-[10px] opacity-75">({b.code})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Class Tagging */}
          <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel label="Tag Classes (Multi-Select, Optional)" />
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSClasses(modalClassOptions)}
                  className="text-[#1D4ED8] hover:underline"
                >
                  Select All Classes
                </button>
                {sClasses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSClasses([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {modalClassOptions.map((cls) => {
                const selected = sClasses.some(
                  (c) => c.trim().toLowerCase() === cls.trim().toLowerCase(),
                );
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleItemInList(sClasses, cls, setSClasses)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E5E0EE] bg-white text-slate-600 hover:border-[#BFDBFE]'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{cls}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setSubjectModalOpen(false);
                setEditingSubjectId(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingSubject}
              className={primaryButtonClassName}
            >
              {savingSubject ? 'Saving...' : editingSubjectId ? 'Update Subject' : 'Save Subject'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Dedicated Multi-Branch & Multi-Class Tagging Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => {
          setAssignTarget(null);
          setAssignSelectedBranches([]);
          setAssignSelectedClasses([]);
        }}
        title={assignTarget ? `Tag "${assignTarget.name}" to Branches & Classes` : 'Tag Subject'}
        subtitle="Select multiple branches and classes where this subject applies."
      >
        {assignTarget && (
          <form onSubmit={handleSaveAssignTags} className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white text-[#6D28D9] flex items-center justify-center shrink-0 border border-[#DDD6FE]">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{assignTarget.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {assignSelectedBranches.length} branch
                    {assignSelectedBranches.length === 1 ? '' : 'es'} · {assignSelectedClasses.length}{' '}
                    class{assignSelectedClasses.length === 1 ? '' : 'es'} selected
                  </p>
                </div>
              </div>
              {assignTarget.code && <StatusLabel label={assignTarget.code} tone="lavender" />}
            </div>

            {/* Multi-Branch Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel label="Select Branches (Multi-Select)" />
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAssignSelectedBranches(visibleBranches.map((b) => b.id))}
                    className="text-[#C2410C] hover:underline"
                  >
                    Select All Branches
                  </button>
                  {assignSelectedBranches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAssignSelectedBranches([])}
                      className="text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleBranches.map((br) => {
                  const selected = assignSelectedBranches.includes(br.id);
                  return (
                    <button
                      key={br.id}
                      type="button"
                      onClick={() =>
                        toggleItemInList(
                          assignSelectedBranches,
                          br.id,
                          setAssignSelectedBranches,
                          false,
                        )
                      }
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold transition-all text-left ${
                        selected
                          ? 'border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C] shadow-2xs'
                          : 'border-[#E5E0EE] bg-white text-slate-700 hover:bg-[#FAF9FC]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Building2 className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {br.name} ({br.code})
                        </span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#EA580C] border-[#EA580C] text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Class Section */}
            <div className="space-y-2 pt-2 border-t border-[#EFEBF5]">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel label="Select Classes (Multi-Select)" />
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAssignSelectedClasses(assignClassOptions)}
                    className="text-[#1D4ED8] hover:underline"
                  >
                    Select All Classes
                  </button>
                  {assignSelectedClasses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAssignSelectedClasses([])}
                      className="text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {assignClassOptions.map((cls) => {
                  const selected = assignSelectedClasses.some(
                    (c) => c.trim().toLowerCase() === cls.trim().toLowerCase(),
                  );
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() =>
                        toggleItemInList(
                          assignSelectedClasses,
                          cls,
                          setAssignSelectedClasses,
                        )
                      }
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold transition-all text-left ${
                        selected
                          ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-2xs'
                          : 'border-[#E5E0EE] bg-white text-slate-700 hover:bg-[#FAF9FC]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <GraduationCap className="w-4 h-4 shrink-0" />
                        <span className="truncate">{cls}</span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAssignTarget(null);
                  setAssignSelectedBranches([]);
                  setAssignSelectedClasses([]);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAssign}
                className={primaryButtonClassName}
              >
                {savingAssign ? 'Saving...' : 'Save Branch & Class Tags'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
