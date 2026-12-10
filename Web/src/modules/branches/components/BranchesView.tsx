import React, { useEffect, useState } from 'react';
import { ArrowRight, Baby, Building2, GraduationCap, MapPin, Phone, Plus, Trash2 } from 'lucide-react';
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

function extractBranchWords(name: string): string[] {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !['BRANCH', 'CAMPUS', 'CENTER', 'CENTRE', 'SCHOOL', 'PRESCHOOL'].includes(w));
}

function generateBranchCode(name: string, existingCodes: string[]): string {
  const words = extractBranchWords(name);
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

function generateReceiptPrefix(
  name: string,
  sessionName: string,
  existingPrefixes: string[],
): string {
  const words = extractBranchWords(name);
  if (words.length === 0) return '';

  const yearMatch = /\d{2}(\d{2})/.exec(sessionName || '');
  const yy = yearMatch ? yearMatch[1] : '26';
  const taken = new Set(existingPrefixes.map((p) => p.toUpperCase()));

  const shortToken =
    words.length === 1
      ? words[0][0]
      : words
          .slice(0, 2)
          .map((w) => w[0])
          .join('');
  const primary = `SK${shortToken}-${yy}`;
  if (!taken.has(primary)) return primary;

  if (words[0].length >= 2) {
    const twoChar = `SK${words[0].slice(0, 2)}-${yy}`;
    if (!taken.has(twoChar)) return twoChar;
  }

  let counter = 2;
  while (taken.has(`SK${shortToken}${counter}-${yy}`)) {
    counter += 1;
  }
  return `SK${shortToken}${counter}-${yy}`;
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
    deleteBranch,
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
  const [prefixManuallyEdited, setPrefixManuallyEdited] = useState(false);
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
      setPrefixManuallyEdited(false);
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleBranches.map((br, idx) => {
          const count = students.filter(
            (s) => s.branchId === br.id && s.status === 'Active',
          ).length;
          const divCount = divisions.filter((d) => d.branchId === br.id).length;
          return (
            <div
              key={br.id}
              className={`luxury-card luxury-card-hover rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 ${BRANCH_TOP_ACCENTS[idx % BRANCH_TOP_ACCENTS.length]}`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {br.name}
                    </h3>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      {br.code} · {br.daycareAvailable ? 'Daycare Available' : 'Preschool Only'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                  {canManageBranches && branches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete branch "${br.name}" and all its linked classes and records?`,
                          )
                        ) {
                          deleteBranch(br.id);
                        }
                      }}
                      aria-label={`Delete ${br.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Metadata Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3 text-center">
                <div>
                  <p className="text-[11px] font-medium text-slate-400">Session</p>
                  <p className="text-xs font-bold text-slate-800 mt-0.5">{br.academicYear}</p>
                </div>
                <div className="border-x border-[#EFEBF5]">
                  <p className="text-[11px] font-medium text-slate-400">Receipt Prefix</p>
                  <p className="text-xs font-bold text-slate-800 mt-0.5">{br.receiptPrefix}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-400">Classes · Kids</p>
                  <p className="text-xs font-bold text-slate-800 mt-0.5 tabular-nums">
                    {divCount} · {count}
                  </p>
                </div>
              </div>

              {/* Location & Phone */}
              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-2 truncate">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{br.address}</span>
                </p>
                <p className="flex items-center gap-2 text-slate-500">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{br.phone}</span>
                </p>
              </div>

              {/* Balanced Footer Actions */}
              <div className="pt-3.5 border-t border-[#F2EEF7] flex flex-wrap items-center justify-between gap-2">
                {canManageBranches ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleBranchDaycare(br.id)}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-2xl border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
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
                      className="min-h-[36px] px-3.5 py-1.5 rounded-2xl border border-[#E5E0EE] bg-white text-xs font-semibold text-slate-700 hover:bg-[#FAF8FF] transition-colors whitespace-nowrap"
                    >
                      {br.status === 'Active' ? 'Set Inactive' : 'Set Active'}
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">Assigned Branch</span>
                )}

                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => openBranchClasses(br.id)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ml-auto"
                  >
                    <span>{canManageBranches ? 'Manage Classes' : 'View Classes'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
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
              onChange={(nextSession) => {
                setBSession(nextSession);
                if (!prefixManuallyEdited && bName.trim()) {
                  setBPrefix(
                    generateReceiptPrefix(
                      bName,
                      nextSession,
                      branches.map((b) => b.receiptPrefix),
                    ),
                  );
                }
              }}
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
                  if (!prefixManuallyEdited) {
                    setBPrefix(
                      generateReceiptPrefix(
                        nextName,
                        bSession,
                        branches.map((b) => b.receiptPrefix),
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
              <FieldLabel label="Branch Code" required />
              <input
                value={bCode}
                data-no-autocase="true"
                onChange={(e) => {
                  const nextCode = e.target.value.toUpperCase();
                  setBCode(nextCode);
                  setCodeManuallyEdited(nextCode.trim().length > 0);
                }}
                placeholder="e.g. SK-KHAR"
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
                data-no-autocase="true"
                onChange={(e) => {
                  const nextPrefix = e.target.value.toUpperCase();
                  setBPrefix(nextPrefix);
                  setPrefixManuallyEdited(nextPrefix.trim().length > 0);
                }}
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
