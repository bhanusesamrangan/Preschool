import React, { useMemo, useState } from 'react';
import { AlertCircle, Phone, Search, Shield, Trash2, User } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { CLASS_NAMES, DIVISION_NAMES, Student } from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  getDistinctClasses,
  getFeeStatus,
  getInitials,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  getDivisionTone,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export const StudentsView: React.FC = () => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    branches,
    divisions,
    students,
    getBranchName,
    deleteStudent,
  } = useERP();
  const canDeleteStudent = role === 'super_admin' || role === 'admin' || role === 'branch_head';
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [divFilter, setDivFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [myClassOnly, setMyClassOnly] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const effectiveBranch =
    role === 'teacher'
      ? teacherScope.branchId
      : role === 'branch_head'
        ? branchHeadBranchId
        : selectedBranchId !== 'ALL'
          ? selectedBranchId
          : branchFilter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
      if (role === 'teacher' || (role === 'branch_head' && hasRole('teacher') && myClassOnly)) {
        if (s.className !== teacherScope.className || s.divisionName !== teacherScope.divisionName) {
          return false;
        }
      } else {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (divFilter !== 'ALL' && s.divisionName !== divFilter) return false;
      }
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q) ||
          s.parentPhone.includes(q)
        );
      }
      return true;
    });
  }, [students, effectiveBranch, role, hasRole, myClassOnly, teacherScope, classFilter, divFilter, search]);

  return (
    <div>
      <PageHeader
        eyebrow="Students"
        title="All Students"
        subtitle={
          role === 'teacher'
            ? `Showing ${teacherScope.className} · ${teacherScope.divisionName} · ${getBranchName(teacherScope.branchId)}`
            : `${filtered.length} students · Filter by Branch, Class, and Division`
        }
      />

      <div className="luxury-card rounded-3xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, roll no., parent..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        {role !== 'teacher' && role !== 'branch_head' && selectedBranchId === 'ALL' && (
          <PastelSelect
            ariaLabel="Filter by Branch"
            value={branchFilter}
            onChange={setBranchFilter}
            options={[
              { value: 'ALL', label: 'All Branches' },
              ...branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
        )}

        {role !== 'teacher' && (
          <>
            <PastelSelect
              ariaLabel="Filter by Class"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'ALL', label: 'All Classes' },
                ...getDistinctClasses(divisions, effectiveBranch, CLASS_NAMES).map((cls) => ({
                  value: cls,
                  label: cls,
                })),
              ]}
            />

            <PastelSelect
              ariaLabel="Filter by Division"
              value={divFilter}
              onChange={setDivFilter}
              options={[
                { value: 'ALL', label: 'All Divisions' },
                ...DIVISION_NAMES.map((div) => ({ value: div, label: div })),
              ]}
            />
          </>
        )}
        {role === 'branch_head' && hasRole('teacher') && (
          <button
            type="button"
            onClick={() => setMyClassOnly(!myClassOnly)}
            className={`min-h-[40px] rounded-2xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${myClassOnly
              ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#047857]'
              : 'border-[#E5E0EE] bg-[#FCFBFE] text-slate-700 hover:bg-[#FAF8FF]'
              }`}
          >
            {myClassOnly
              ? `Showing My Class (${teacherScope.className} · ${teacherScope.divisionName})`
              : `My Class Only (${teacherScope.className})`}
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No students found"
          description="Try clearing your search or selecting another Branch, Class, or Division."
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3.5 px-5">Student</th>
                    <th className="py-3.5 px-4">Branch</th>
                    <th className="py-3.5 px-4">Class &amp; Division</th>
                    <th className="py-3.5 px-4">Parent / Guardian</th>
                    <th className="py-3.5 px-4 text-right">Fee Balance</th>
                    <th className="py-3.5 px-5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {filtered.map((stu) => {
                    const balance = Math.max(0, stu.annualFee - stu.discountAmount - stu.paidAmount);
                    const feeState = getFeeStatus(
                      stu.annualFee,
                      stu.discountAmount,
                      stu.paidAmount,
                      stu.dueDate,
                    );
                    return (
                      <tr
                        key={stu.id}
                        onClick={() => setSelectedStudent(stu)}
                        className="hover:bg-[#FAF8FF] cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stu.id)}`}
                            >
                              {getInitials(stu.name)}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{stu.name}</p>
                              <p className="text-xs text-slate-500">{stu.admissionNo}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{getBranchName(stu.branchId)}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900">{stu.className}</span>
                            {stu.divisionName && (
                              <StatusLabel
                                label={stu.divisionName}
                                tone={getDivisionTone(stu.divisionName)}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-slate-800">{stu.parentName}</p>
                          <p className="text-xs text-slate-500">{stu.parentPhone}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <p className="tabular-nums font-bold text-slate-900">
                            {formatINR(balance)}
                          </p>
                          <div className="mt-0.5">
                            <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStudent(stu);
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]"
                            >
                              View Details
                            </button>
                            {canDeleteStudent && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (window.confirm(`Remove student "${stu.name}" (${stu.admissionNo})?`)) {
                                    deleteStudent(stu.id);
                                  }
                                }}
                                aria-label={`Delete ${stu.name}`}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map((stu) => {
              const balance = Math.max(0, stu.annualFee - stu.discountAmount - stu.paidAmount);
              const feeState = getFeeStatus(
                stu.annualFee,
                stu.discountAmount,
                stu.paidAmount,
                stu.dueDate,
              );
              return (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => setSelectedStudent(stu)}
                  className="w-full text-left luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#A7F3D0]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stu.id)}`}
                      >
                        {getInitials(stu.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                        <p className="text-xs text-slate-500 truncate flex items-center gap-1.5 flex-wrap">
                          <span>{stu.className}</span>
                          {stu.divisionName && (
                            <StatusLabel
                              label={stu.divisionName}
                              tone={getDivisionTone(stu.divisionName)}
                            />
                          )}
                          <span>· {getBranchName(stu.branchId)}</span>
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-[#F4F0F9]">
                    <span>{stu.admissionNo}</span>
                    <span className="tabular-nums font-bold text-slate-800">
                      Due: {formatINR(balance)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Student Profile Modal */}
      <Modal
        open={!!selectedStudent}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent?.name || 'Student Profile'}
        subtitle={
          selectedStudent
            ? `${selectedStudent.admissionNo} · ${selectedStudent.className} · ${selectedStudent.divisionName} · ${getBranchName(selectedStudent.branchId)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {selectedStudent && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-3">
                <span className="text-[#1D4ED8] font-semibold block">Date of Birth</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {formatShortDate(selectedStudent.dob)}
                </span>
              </div>
              <div className="rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] p-3">
                <span className="text-[#BE123C] font-semibold block">Blood Group</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {selectedStudent.bloodGroup}
                </span>
              </div>
              <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] p-3">
                <span className="text-[#6D28D9] font-semibold block">Yearly Fee</span>
                <span className="font-bold tabular-nums text-slate-900 mt-0.5 block">
                  {formatINR(selectedStudent.annualFee - selectedStudent.discountAmount)}
                </span>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                <span className="text-[#047857] font-semibold block">Paid / Due</span>
                <span className="font-bold tabular-nums text-slate-900 mt-0.5 block">
                  {formatINR(selectedStudent.paidAmount)} /{' '}
                  {formatINR(
                    Math.max(
                      0,
                      selectedStudent.annualFee -
                      selectedStudent.discountAmount -
                      selectedStudent.paidAmount,
                    ),
                  )}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#B45309]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Health &amp; Allergy Notes</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-800">{selectedStudent.medicalNotes}</p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#6D28D9]" />
                Parent / Guardian Details
              </h3>
              <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] p-4 text-sm space-y-2">
                <div>
                  <p className="font-bold text-slate-900">
                    {selectedStudent.parentName}
                    {selectedStudent.parentRelation ? (
                      <span className="font-normal text-xs text-slate-500">
                        {' '}
                        · {selectedStudent.parentRelation}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-slate-600 text-xs">{selectedStudent.parentPhone}</p>
                  <p className="text-slate-600 text-xs">{selectedStudent.parentEmail}</p>
                </div>
                {selectedStudent.secondaryParentName && (
                  <div className="pt-2 border-t border-[#EFEBF5]">
                    <p className="font-semibold text-slate-800 text-xs">
                      {selectedStudent.secondaryParentName}
                      {selectedStudent.secondaryParentRelation ? (
                        <span className="font-normal text-slate-500">
                          {' '}
                          · {selectedStudent.secondaryParentRelation}
                        </span>
                      ) : null}
                    </p>
                    {selectedStudent.secondaryParentPhone && (
                      <p className="text-slate-600 text-xs">{selectedStudent.secondaryParentPhone}</p>
                    )}
                    {selectedStudent.secondaryParentEmail && (
                      <p className="text-slate-600 text-xs">{selectedStudent.secondaryParentEmail}</p>
                    )}
                  </div>
                )}
                <p className="text-slate-500 text-xs pt-1">{selectedStudent.address}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#047857]" />
                People Allowed to Pick Up Child ({selectedStudent.authorizedPickups.length})
              </h3>
              <div className="divide-y divide-[#F2EEF7] rounded-2xl border border-[#EAE6F0] overflow-hidden">
                {selectedStudent.authorizedPickups.map((person, idx) => (
                  <div
                    key={`${person.name}-${idx}`}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {person.name}{' '}
                        <span className="font-normal text-slate-500">· {person.relation}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-[#1D4ED8]" />
                        {person.phone}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#047857] bg-[#ECFDF5] px-2.5 py-1 rounded-full">
                      ID Ending {person.idProofLast4}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {canDeleteStudent && (
              <div className="pt-3 border-t border-[#EFEBF5] flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      window.confirm(
                        `Remove student "${selectedStudent.name}" (${selectedStudent.admissionNo})?`,
                      )
                    ) {
                      await deleteStudent(selectedStudent.id);
                      setSelectedStudent(null);
                    }
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Student</span>
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
