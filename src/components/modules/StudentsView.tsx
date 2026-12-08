import React, {useMemo, useState} from 'react';
import {AlertCircle, Phone, Search, Shield, User} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {CLASS_NAMES, DIVISION_NAMES, Student} from '../../types/erp';
import {
  formatINR,
  formatShortDate,
  getFeeStatus,
  getInitials,
} from '../../lib/formatters';
import {
  EmptyState,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

export const StudentsView: React.FC = () => {
  const {role, selectedBranchId, teacherScope, branches, students, getBranchName} = useERP();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [divFilter, setDivFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const effectiveBranch =
    role === 'teacher'
      ? teacherScope.branchId
      : selectedBranchId !== 'ALL'
        ? selectedBranchId
        : branchFilter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
      if (role === 'teacher') {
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
  }, [students, effectiveBranch, role, teacherScope, classFilter, divFilter, search]);

  return (
    <div>
      <PageHeader
        title="Student Directory"
        subtitle={
          role === 'teacher'
            ? `Showing ${teacherScope.className} · ${teacherScope.divisionName} · ${getBranchName(teacherScope.branchId)}`
            : `${filtered.length} enrolled students · Filter by Branch, Class, and Division`
        }
      />

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search child, admission #, parent..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        {role !== 'teacher' && selectedBranchId === 'ALL' && (
          <select
            aria-label="Filter by Branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className={selectClassName}
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}

        {role !== 'teacher' && (
          <>
            <select
              aria-label="Filter by Class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className={selectClassName}
            >
              <option value="ALL">All Classes</option>
              {CLASS_NAMES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Division"
              value={divFilter}
              onChange={(e) => setDivFilter(e.target.value)}
              className={selectClassName}
            >
              <option value="ALL">All Divisions</option>
              {DIVISION_NAMES.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No students found"
          description="Try clearing your search or selecting another Branch, Class, or Division."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Student</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Class &amp; Division</th>
                  <th className="py-3 px-4">Parent / Guardian</th>
                  <th className="py-3 px-4 text-right">Fee Balance</th>
                  <th className="py-3 px-5 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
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
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-teal-50 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
                            {getInitials(stu.name)}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{stu.name}</p>
                            <p className="text-xs font-mono text-slate-500">{stu.admissionNo}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{getBranchName(stu.branchId)}</td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-slate-900">{stu.className}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">{stu.divisionName}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-800">{stu.parentName}</p>
                        <p className="text-xs font-mono text-slate-500">{stu.parentPhone}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <p className="font-mono tabular-nums font-medium text-slate-900">
                          {formatINR(balance)}
                        </p>
                        <div className="mt-0.5">
                          <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudent(stu);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-white hover:border-slate-300"
                        >
                          View Profile
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-slate-100">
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
                  className="w-full text-left p-4 hover:bg-slate-50 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-teal-50 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
                        {getInitials(stu.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{stu.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {stu.className} · {stu.divisionName} · {getBranchName(stu.branchId)}
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span className="font-mono">{stu.admissionNo}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800">
                      Due: {formatINR(balance)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Student Profile Drawer/Modal */}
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
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Date of Birth</span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {formatShortDate(selectedStudent.dob)}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Blood Group</span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {selectedStudent.bloodGroup}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Annual Fee (Net)</span>
                <span className="font-semibold font-mono tabular-nums text-slate-900 mt-0.5 block">
                  {formatINR(selectedStudent.annualFee - selectedStudent.discountAmount)}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Paid / Pending</span>
                <span className="font-semibold font-mono tabular-nums text-teal-800 mt-0.5 block">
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

            {/* Medical & Allergy Notes */}
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Medical &amp; Allergy Notes</span>
              </div>
              <p className="mt-1.5 text-sm text-amber-950">{selectedStudent.medicalNotes}</p>
            </div>

            {/* Parent Details */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                Primary Parent / Guardian
              </h3>
              <div className="rounded-xl border border-slate-200 p-4 text-sm space-y-1">
                <p className="font-semibold text-slate-900">{selectedStudent.parentName}</p>
                <p className="text-slate-600 font-mono text-xs">{selectedStudent.parentPhone}</p>
                <p className="text-slate-600 text-xs">{selectedStudent.parentEmail}</p>
                <p className="text-slate-500 text-xs pt-1">{selectedStudent.address}</p>
              </div>
            </div>

            {/* Authorized Pickup Persons */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-teal-700" />
                Authorized Pickup Persons ({selectedStudent.authorizedPickups.length})
              </h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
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
                      <p className="text-xs text-slate-500 font-mono mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {person.phone}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-600">
                      Govt ID ending ···· {person.idProofLast4}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
