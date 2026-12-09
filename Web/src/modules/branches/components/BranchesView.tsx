import React, { useEffect, useState } from 'react';
import { ArrowRight, Baby, Building2, GraduationCap, MapPin, Phone, Plus } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { NavSection } from '../../../shared/types/erp';
import {
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const BRANCH_TOP_ACCENTS = [
  'border-t-[3px] border-t-[#FDA4AF]',
  'border-t-[3px] border-t-[#93C5FD]',
  'border-t-[3px] border-t-[#86EFAC]',
  'border-t-[3px] border-t-[#C4B5FD]',
];

function generateBranchCode(name: string, existingCodes: string[]): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !['BRANCH', 'CAMPUS', 'CENTER', 'CENTRE', 'SCHOOL', 'PRESCHOOL'].includes(w));

  if (words.length === 0) return '';

  const token =
    words.length === 1
      ? words[0].slice(0, 4)
      : words.length === 2
        ? `${words[0].slice(0, 2)}${words[1].slice(0, 2)}`
        : words
            .slice(0, 4)
            .map((w) => w[0])
            .join('');

  const base = `SK-${token}`;
  const taken = new Set(existingCodes.map((c) => c.toUpperCase()));
  if (!taken.has(base)) return base;

  let counter = 2;
  while (taken.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

export const BranchesView: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    role,
    hasRole,
    branchHeadBranchId,
    academicSessions,
    branches,
    divisions,
    students,
    addBranch,
    toggleBranchStatus,
    toggleBranchDaycare,
    setSelectedSetupBranchId,
  } = useERP();

  const canManageBranches = hasRole('super_admin') || hasRole('admin');
  const activeSessionName =
    academicSessions.find((s) => s.isActive)?.name ||
    academicSessions[0]?.name ||
    '2026-27';

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bPrefix, setBPrefix] = useState('');
  const [bSession, setBSession] = useState(activeSessionName);
  const [bDaycareAvailable, setBDaycareAvailable] = useState(true);

  useEffect(() => {
    setBSession(activeSessionName);
  }, [activeSessionName]);

  const visibleBranches =
    role === 'branch_head'
      ? branches.filter((b) => b.id === branchHeadBranchId)
      : branches;

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || !bCode.trim() || submitting) return;
    setSubmitting(true);
    try {
      const created = await addBranch({
        name: bName.trim(),
        code: bCode.trim(),
        address: bAddress.trim() || 'Pune Campus',
        phone: bPhone.trim() || '+91 98220 41299',
        receiptPrefix: bPrefix.trim() || bCode.trim(),
        academicYear: bSession || activeSessionName,
        status: 'Active',
        daycareAvailable: bDaycareAvailable,
      });
      setBName('');
      setBCode('');
      setCodeManuallyEdited(false);
      setBAddress('');
      setBPhone('');
      setBPrefix('');
      setBDaycareAvailable(true);
      setBranchModalOpen(false);
      setSelectedSetupBranchId(created.id);
      if (onNavigate) {
        onNavigate('classes');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openBranchClasses = (branchId: string) => {
    setSelectedSetupBranchId(branchId);
    onNavigate?.('classes');
  };

  return (
    <div>
      <PageHeader
        eyebrow="School Setup"
        title="School Branches"
        subtitle={
          canManageBranches
            ? 'Create preschool branches for your active academic year, then select any branch to add its classes'
            : 'View your assigned branch details (only Super Admin and Admin can create or pause branches)'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('classes')}
                className={secondaryButtonClassName}
              >
                <GraduationCap className="w-4 h-4 text-[#6D28D9]" />
                <span>Next: Classes</span>
                <ArrowRight className="w-4 h-4 text-[#6D28D9]" />
              </button>
            )}
            {canManageBranches && (
              <button
                type="button"
                onClick={() => setBranchModalOpen(true)}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Branch</span>
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleBranches.map((br, idx) => {
          const count = students.filter(
            (s) => s.branchId === br.id && s.status === 'Active',
          ).length;
          const divCount = divisions.filter((d) => d.branchId === br.id).length;
          return (
            <div
              key={br.id}
              className={`luxury-card luxury-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4 ${BRANCH_TOP_ACCENTS[idx % BRANCH_TOP_ACCENTS.length]}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-2xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0 mt-0.5">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {br.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        {br.code} · Receipt Code: {br.receiptPrefix} · Session {br.academicYear}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                    <StatusLabel
                      label={br.daycareAvailable ? 'Daycare: Yes' : 'Preschool Only'}
                      tone={br.daycareAvailable ? 'emerald' : 'slate'}
                    />
                  </div>
                </div>
                <p className="mt-3 text-[13px] text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{br.address}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500 font-medium flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{br.phone}</span>
                </p>
              </div>

              <div className="pt-4 border-t border-[#F2EEF7] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600 tabular-nums bg-[#FAF9FC] px-3 py-1.5 rounded-full border border-[#EAE6F0]">
                  <span className="font-bold text-slate-900">{count}</span> students ·{' '}
                  <span className="font-bold text-slate-900">{divCount}</span> classes
                </div>
                <div className="flex items-center gap-2">
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => openBranchClasses(br.id)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1"
                    >
                      <span>{canManageBranches ? 'Add Classes' : 'View Classes'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canManageBranches && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleBranchDaycare(br.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-2xl border text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                          br.daycareAvailable
                            ? 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]'
                            : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                        }`}
                      >
                        <Baby className="w-3.5 h-3.5" />
                        <span>{br.daycareAvailable ? 'Disable Daycare' : 'Enable Daycare'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBranchStatus(br.id)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#E5E0EE] text-xs font-semibold text-slate-700 hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
                      >
                        {br.status === 'Active' ? 'Make Inactive' : 'Make Active'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Branch Modal */}
      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title="Add New Branch"
        subtitle="After creating a branch, you can add classes for it right away"
      >
        <form onSubmit={handleCreateBranch} className="space-y-4">
          <div>
            <FieldLabel label="Academic Session" required />
            <PastelSelect
              ariaLabel="Academic Session"
              value={bSession}
              onChange={setBSession}
              tone="lavender"
              options={
                academicSessions.length > 0
                  ? academicSessions.map((s) => ({
                      value: s.name,
                      label: `${s.name}${s.isActive ? ' (Active)' : ''}`,
                    }))
                  : [{ value: '2026-27', label: '2026-27 (Active)' }]
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch Name" required />
              <input
                value={bName}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setBName(nextName);
                  if (!codeManuallyEdited) {
                    setBCode(
                      generateBranchCode(
                        nextName,
                        branches.map((b) => b.code),
                      ),
                    );
                  }
                }}
                placeholder="e.g. Kharadi Branch"
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Branch Code (Auto-generated)" required />
              <input
                value={bCode}
                onChange={(e) => {
                  const nextCode = e.target.value.toUpperCase();
                  setBCode(nextCode);
                  setCodeManuallyEdited(nextCode.trim().length > 0);
                }}
                placeholder="Auto-generated from name"
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Receipt Code Prefix" required />
              <input
                value={bPrefix}
                onChange={(e) => setBPrefix(e.target.value)}
                placeholder="e.g. SKK-26"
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
            <FieldLabel label="Branch Address" required />
            <input
              value={bAddress}
              onChange={(e) => setBAddress(e.target.value)}
              placeholder="Street, Area, City, PIN"
              required
              className={inputClassName}
            />
          </div>

          <div className="rounded-2xl bg-[#FFF5EE] border border-[#FED3B8] p-3.5 space-y-2.5">
            <FieldLabel label="Is Daycare available at this branch?" required />
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  [true, 'Yes, Daycare Available'],
                  [false, 'No, Preschool Only'],
                ] as const
              ).map(([flag, label]) => (
                <button
                  key={String(flag)}
                  type="button"
                  onClick={() => setBDaycareAvailable(flag)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                    bDaycareAvailable === flag
                      ? 'bg-[#C2410C] border-[#C2410C] text-white'
                      : 'bg-white border-[#FED3B8] text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#9A3412]">
              If enabled, this branch links with Daycare and its Branch Head can manage daycare children and fees.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBranchModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Creating...' : 'Create Branch & Add Classes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
