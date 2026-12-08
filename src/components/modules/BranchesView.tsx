import React, {useState} from 'react';
import {Building2, Layers, Plus} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  ShiftTiming,
} from '../../types/erp';
import {
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

const SHIFTS: ShiftTiming[] = [
  'Morning (9:00 AM - 12:30 PM)',
  'Afternoon (1:00 PM - 4:30 PM)',
  'Full-Day Daycare (8:30 AM - 6:30 PM)',
];

export const BranchesView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branches,
    divisions,
    students,
    getBranchName,
    addBranch,
    toggleBranchStatus,
    addDivision,
  } = useERP();

  const [tab, setTab] = useState<'branches' | 'divisions'>('branches');
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [divModalOpen, setDivModalOpen] = useState(false);

  // Branch form
  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bPrefix, setBPrefix] = useState('');

  // Division form
  const [dBranchId, setDBranchId] = useState(branches[0]?.id || 'br-main');
  const [dClass, setDClass] = useState<ClassName>('Playgroup');
  const [dDivision, setDDivision] = useState<DivisionName>('Division A');
  const [dShift, setDShift] = useState<ShiftTiming>(SHIFTS[0]);
  const [dCapacity, setDCapacity] = useState('18');
  const [dTeacher, setDTeacher] = useState('');
  const [dRoom, setDRoom] = useState('');

  const filteredDivisions = divisions.filter(
    (d) => selectedBranchId === 'ALL' || d.branchId === selectedBranchId,
  );

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || !bCode.trim()) return;
    await addBranch({
      name: bName,
      code: bCode,
      address: bAddress || 'Pune Campus',
      phone: bPhone || '+91 98220 41299',
      receiptPrefix: bPrefix || bCode,
      academicYear: '2026-27',
      status: 'Active',
    });
    setBName('');
    setBCode('');
    setBAddress('');
    setBPhone('');
    setBPrefix('');
    setBranchModalOpen(false);
  };

  const handleCreateDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTeacher.trim()) return;
    await addDivision({
      branchId: dBranchId,
      className: dClass,
      divisionName: dDivision,
      shift: dShift,
      capacity: Number(dCapacity) || 18,
      teacherName: dTeacher,
      roomNumber: dRoom || 'R-10',
    });
    setDTeacher('');
    setDRoom('');
    setDivModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Branches, Classes & Divisions"
        subtitle="Configure preschool campuses, master Classes (Playgroup to Daycare), and Divisions A & B"
        actions={
          <>
            {role === 'super_admin' && (
              <button
                type="button"
                onClick={() => setBranchModalOpen(true)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Branch</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDBranchId(selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId);
                setDivModalOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Class Division</span>
            </button>
          </>
        }
      />

      {/* Segmented Switch */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 mb-6">
        <button
          type="button"
          onClick={() => setTab('branches')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap ${
            tab === 'branches'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Branches ({branches.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('divisions')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap ${
            tab === 'divisions'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Classes &amp; Divisions ({filteredDivisions.length})</span>
        </button>
      </div>

      {tab === 'branches' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {branches.map((br) => {
            const count = students.filter((s) => s.branchId === br.id && s.status === 'Active').length;
            const divCount = divisions.filter((d) => d.branchId === br.id).length;
            return (
              <div
                key={br.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{br.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono">
                        {br.code} · Prefix {br.receiptPrefix} · AY {br.academicYear}
                      </p>
                    </div>
                    <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                  </div>
                  <p className="mt-3 text-sm text-slate-600">{br.address}</p>
                  <p className="mt-1 text-xs text-slate-500 font-mono">{br.phone}</p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">{count}</span> students ·{' '}
                    <span className="font-semibold text-slate-900">{divCount}</span> divisions
                  </div>
                  {role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => toggleBranchStatus(br.id)}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      {br.status === 'Active' ? 'Set Inactive' : 'Activate'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Branch</th>
                  <th className="py-3 px-4">Class &amp; Division</th>
                  <th className="py-3 px-4">Shift Timing</th>
                  <th className="py-3 px-4">Class Teacher</th>
                  <th className="py-3 px-4">Room</th>
                  <th className="py-3 px-5 text-right">Occupancy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDivisions.map((div) => {
                  const enrolled = students.filter(
                    (s) =>
                      s.branchId === div.branchId &&
                      s.className === div.className &&
                      s.divisionName === div.divisionName &&
                      s.status === 'Active',
                  ).length;
                  return (
                    <tr key={div.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 font-medium text-slate-900">
                        {getBranchName(div.branchId)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-900">{div.className}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">{div.divisionName}</span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{div.shift}</td>
                      <td className="py-3.5 px-4 text-slate-800">{div.teacherName}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500">{div.roomNumber}</td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900">
                        {enrolled} / {div.capacity}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredDivisions.map((div) => {
              const enrolled = students.filter(
                (s) =>
                  s.branchId === div.branchId &&
                  s.className === div.className &&
                  s.divisionName === div.divisionName &&
                  s.status === 'Active',
              ).length;
              return (
                <div key={div.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {div.className} · {div.divisionName}
                    </p>
                    <span className="text-xs font-mono tabular-nums font-semibold text-teal-800">
                      {enrolled}/{div.capacity} seats
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {getBranchName(div.branchId)} · Room {div.roomNumber}
                  </p>
                  <p className="text-xs text-slate-500">
                    Teacher: {div.teacherName} · {div.shift}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Branch Modal */}
      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title="Add New Branch"
        subtitle="Super Admin campus governance setup"
      >
        <form onSubmit={handleCreateBranch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch Name" required />
              <input
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                placeholder="e.g. Kharadi Branch"
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Branch Code" required />
              <input
                value={bCode}
                onChange={(e) => setBCode(e.target.value)}
                placeholder="e.g. KN-KHD"
                required
                className={inputClassName}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Receipt Prefix" required />
              <input
                value={bPrefix}
                onChange={(e) => setBPrefix(e.target.value)}
                placeholder="e.g. KNK-26"
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Branch Phone" />
              <input
                value={bPhone}
                onChange={(e) => setBPhone(e.target.value)}
                placeholder="+91 98220 41205"
                className={inputClassName}
              />
            </div>
          </div>
          <div>
            <FieldLabel label="Campus Address" required />
            <input
              value={bAddress}
              onChange={(e) => setBAddress(e.target.value)}
              placeholder="Street, Area, City, PIN"
              required
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBranchModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Create Branch
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Division Modal */}
      <Modal
        open={divModalOpen}
        onClose={() => setDivModalOpen(false)}
        title="Add Class Division"
        subtitle="Assign a Class, Division, shift timing, capacity, and Class Teacher"
      >
        <form onSubmit={handleCreateDivision} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <select
                value={dBranchId}
                onChange={(e) => setDBranchId(e.target.value)}
                className={selectClassName}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Class" required />
              <select
                value={dClass}
                onChange={(e) => setDClass(e.target.value as ClassName)}
                className={selectClassName}
              >
                {CLASS_NAMES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Division" required />
              <select
                value={dDivision}
                onChange={(e) => setDDivision(e.target.value as DivisionName)}
                className={selectClassName}
              >
                {DIVISION_NAMES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Shift Timing" required />
            <select
              value={dShift}
              onChange={(e) => setDShift(e.target.value as ShiftTiming)}
              className={selectClassName}
            >
              {SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <FieldLabel label="Capacity" required />
              <input
                type="number"
                min={5}
                max={40}
                value={dCapacity}
                onChange={(e) => setDCapacity(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
            <div className="sm:col-span-1">
              <FieldLabel label="Room No." />
              <input
                value={dRoom}
                onChange={(e) => setDRoom(e.target.value)}
                placeholder="e.g. F-03"
                className={inputClassName}
              />
            </div>
            <div className="sm:col-span-1">
              <FieldLabel label="Class Teacher" required />
              <input
                value={dTeacher}
                onChange={(e) => setDTeacher(e.target.value)}
                placeholder="Teacher full name"
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDivModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Save Division
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
