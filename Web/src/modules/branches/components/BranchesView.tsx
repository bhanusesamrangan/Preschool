import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  Building2,
  Eye,
  GraduationCap,
  LayoutGrid,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Table2,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { Branch, NavSection } from '../../../shared/types/erp';
import {
  EmptyState,
  FieldLabel,
  getDivisionTone,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const BRANCH_CARD_THEMES = [
  {
    surface: 'border-[#FECDD6] bg-white shadow-[0_8px_24px_-14px_rgba(225,29,72,0.2)]',
    topBar: 'from-[#FB7185] to-[#E11D48]',
    iconBg:
      'bg-gradient-to-br from-[#FB7185] to-[#E11D48] text-white shadow-[0_6px_14px_-4px_rgba(225,29,72,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#FECDD6]/75',
    divider: 'border-[#FECDD6]/60',
  },
  {
    surface: 'border-[#BFDBFE] bg-white shadow-[0_8px_24px_-14px_rgba(37,99,235,0.2)]',
    topBar: 'from-[#60A5FA] to-[#2563EB]',
    iconBg:
      'bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#BFDBFE]/75',
    divider: 'border-[#BFDBFE]/60',
  },
  {
    surface: 'border-[#A7F3D0] bg-white shadow-[0_8px_24px_-14px_rgba(5,150,105,0.2)]',
    topBar: 'from-[#34D399] to-[#059669]',
    iconBg:
      'bg-gradient-to-br from-[#34D399] to-[#059669] text-white shadow-[0_6px_14px_-4px_rgba(5,150,105,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#A7F3D0]/75',
    divider: 'border-[#A7F3D0]/60',
  },
  {
    surface: 'border-[#DDD6FE] bg-white shadow-[0_8px_24px_-14px_rgba(124,58,237,0.2)]',
    topBar: 'from-[#A78BFA] to-[#7C3AED]',
    iconBg:
      'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#DDD6FE]/75',
    divider: 'border-[#DDD6FE]/60',
  },
  {
    surface: 'border-[#FED7AA] bg-white shadow-[0_8px_24px_-14px_rgba(234,88,12,0.2)]',
    topBar: 'from-[#FB923C] to-[#EA580C]',
    iconBg:
      'bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-[0_6px_14px_-4px_rgba(234,88,12,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#FED7AA]/75',
    divider: 'border-[#FED7AA]/60',
  },
  {
    surface: 'border-[#FDE68A] bg-white shadow-[0_8px_24px_-14px_rgba(217,119,6,0.2)]',
    topBar: 'from-[#FBBF24] to-[#D97706]',
    iconBg:
      'bg-gradient-to-br from-[#FBBF24] to-[#D97706] text-white shadow-[0_6px_14px_-4px_rgba(217,119,6,0.45)]',
    metricBg: 'bg-[#FAF9FC] border-[#FDE68A]/75',
    divider: 'border-[#FDE68A]/60',
  },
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
  selectedBranchId?: string | null;
  onSelectBranch?: (branchId: string) => void;
  onCloseBranch?: () => void;
}> = ({ onNavigate, selectedBranchId, onSelectBranch, onCloseBranch }) => {
  const {
    role,
    hasRole,
    branchHeadBranchId,
    academicSessions,
    branches,
    divisions,
    students,
    staff,
    daycareChildren,
    addBranch,
    updateBranch,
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
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeBranchId =
    selectedBranchId !== undefined ? selectedBranchId : localSelectedId;
  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) || null,
    [branches, activeBranchId],
  );

  const openBranchDetail = (id: string) => {
    if (onSelectBranch) {
      onSelectBranch(id);
    } else {
      setLocalSelectedId(id);
    }
  };

  const closeBranchDetail = () => {
    if (onCloseBranch) {
      onCloseBranch();
    } else {
      setLocalSelectedId(null);
    }
  };

  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bPrefix, setBPrefix] = useState('');
  const [bSession, setBSession] = useState(activeSessionName);
  const [bDaycareAvailable, setBDaycareAvailable] = useState(true);

  useEffect(() => {
    if (!branchModalOpen) {
      setBSession(activeSessionName);
    }
  }, [activeSessionName, branchModalOpen]);

  const openCreateBranchModal = () => {
    setEditingBranch(null);
    setBName('');
    setBCode('');
    setBAddress('');
    setBPhone('');
    setBPrefix('');
    setBSession(activeSessionName);
    setBDaycareAvailable(true);
    setBranchModalOpen(true);
  };

  const openEditBranchModal = (br: Branch) => {
    setEditingBranch(br);
    setBName(br.name);
    setBCode(br.code);
    setBAddress(br.address);
    setBPhone(br.phone);
    setBPrefix(br.receiptPrefix);
    setBSession(br.academicYear || activeSessionName);
    setBDaycareAvailable(Boolean(br.daycareAvailable));
    setBranchModalOpen(true);
  };

  const visibleBranches =
    role === 'branch_head'
      ? branches.filter((b) => b.id === branchHeadBranchId)
      : branches;

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visibleBranches;
    return visibleBranches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q),
    );
  }, [visibleBranches, search]);

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || !bCode.trim() || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        name: bName.trim(),
        code: bCode.trim(),
        address: bAddress.trim() || 'Pune Campus',
        phone: bPhone.trim() || '+91 98220 41299',
        receiptPrefix: bPrefix.trim() || bCode.trim(),
        academicYear: bSession || activeSessionName,
        status: editingBranch ? editingBranch.status : ('Active' as const),
        daycareAvailable: bDaycareAvailable,
      };
      if (editingBranch) {
        await updateBranch(editingBranch.id, payload);
        setBranchModalOpen(false);
        setEditingBranch(null);
      } else {
        const created = await addBranch(payload);
        setBName('');
        setBCode('');
        setBAddress('');
        setBPhone('');
        setBPrefix('');
        setBDaycareAvailable(true);
        setBranchModalOpen(false);
        setSelectedSetupBranchId(created.id);
        if (onNavigate) {
          onNavigate('classes');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openBranchClasses = (branchId: string) => {
    setSelectedSetupBranchId(branchId);
    onNavigate?.('classes');
  };

  const branchModal = (
    <Modal
      open={branchModalOpen}
      onClose={() => {
        setBranchModalOpen(false);
        setEditingBranch(null);
      }}
      title={editingBranch ? `Edit Branch · ${editingBranch.name}` : 'Add New Branch'}
      subtitle={
        editingBranch
          ? 'Update branch name, code, receipt prefix, address, phone, or daycare access'
          : 'After creating a branch, you can add classes for it right away'
      }
    >
      <form onSubmit={handleSaveBranch} className="space-y-4">
        <div>
          <FieldLabel label="Academic Session" required />
          <PastelSelect
            ariaLabel="Academic Session"
            value={bSession}
            onChange={(nextSession) => {
              setBSession(nextSession);
              if (!editingBranch && bName.trim()) {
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
                if (!editingBranch) {
                  setBCode(
                    generateBranchCode(
                      nextName,
                      branches.map((b) => b.code),
                    ),
                  );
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
              readOnly
              tabIndex={-1}
              data-no-autocase="true"
              placeholder="e.g. SK-KHAR"
              required
              className={`${inputClassName} bg-[#F5F3F8] text-slate-500 cursor-default`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel label="Receipt Code Prefix" required />
            <input
              value={bPrefix}
              readOnly
              tabIndex={-1}
              data-no-autocase="true"
              placeholder="e.g. SKK-26"
              required
              className={`${inputClassName} bg-[#F5F3F8] text-slate-500 cursor-default`}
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
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${bDaycareAvailable === flag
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
            onClick={() => {
              setBranchModalOpen(false);
              setEditingBranch(null);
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
            {submitting
              ? 'Saving...'
              : editingBranch
                ? 'Save Changes'
                : 'Create Branch & Add Classes'}
          </button>
        </div>
      </form>
    </Modal>
  );

  if (activeBranchId) {
    if (!activeBranch) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Branch Details"
            title="Branch Not Found"
            actions={
              <button
                type="button"
                onClick={closeBranchDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Branches</span>
              </button>
            }
          />
          <EmptyState
            title="This branch could not be found"
            description="It may have been removed or is unavailable."
          />
        </div>
      );
    }

    const branchStudents = students.filter(
      (s) => s.branchId === activeBranch.id && s.status === 'Active',
    );
    const branchDivisions = divisions.filter((d) => d.branchId === activeBranch.id);
    const branchStaff = staff.filter((st) => st.branchId === activeBranch.id);
    const branchDaycareKids = daycareChildren.filter(
      (dc) => dc.branchId === activeBranch.id && dc.status === 'Active',
    );

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Branch Details"
          title={activeBranch.name}
          subtitle={`${activeBranch.code} · Academic Session ${activeBranch.academicYear}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeBranchDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back</span>
              </button>
              {canManageBranches && (
                <button
                  type="button"
                  onClick={() => openEditBranchModal(activeBranch)}
                  className={secondaryButtonClassName}
                >
                  <Pencil className="w-4 h-4 text-[#6D28D9]" />
                  <span>Edit Branch</span>
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => openBranchClasses(activeBranch.id)}
                  className={primaryButtonClassName}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>{canManageBranches ? 'Manage Classes' : 'View Classes'}</span>
                </button>
              )}
              {canManageBranches && branches.length > 1 && (
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      window.confirm(
                        `Delete branch "${activeBranch.name}" and all its linked classes and records?`,
                      )
                    ) {
                      await deleteBranch(activeBranch.id);
                      closeBranchDetail();
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          }
        />

        {/* Quiet Unified Summary Strip */}
        <div className="luxury-card rounded-3xl px-5 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x divide-[#F2EEF7]">
          <div className="lg:pr-5">
            <p className="text-[11px] font-bold text-slate-400">
              Classes &amp; Divisions
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{branchDivisions.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">Configured under branch</p>
          </div>
          <div className="lg:px-5">
            <p className="text-[11px] font-bold text-slate-400">
              Active Students
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{branchStudents.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">Currently enrolled</p>
          </div>
          <div className="lg:px-5">
            <p className="text-[11px] font-bold text-slate-400">
              Staff Members
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{branchStaff.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">Assigned to this branch</p>
          </div>
          <div className="lg:pl-5">
            <p className="text-[11px] font-bold text-slate-400">
              Daycare Children
            </p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">
              {activeBranch.daycareAvailable ? branchDaycareKids.length : '—'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeBranch.daycareAvailable ? 'Active daycare enrollments' : 'Daycare disabled'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Branch Information */}
          <div className="lg:col-span-7 luxury-card rounded-3xl p-5 sm:p-6 border-t-[3px] border-t-[#93C5FD] space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Branch Information</h2>
                  <p className="text-xs text-slate-500">
                    Receipt Code Prefix: <strong className="text-slate-700">{activeBranch.receiptPrefix}</strong>
                  </p>
                </div>
              </div>
              <StatusLabel label={activeBranch.status} tone={getToneForStatus(activeBranch.status)} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                <p className="text-[11px] font-bold text-slate-400">
                  Branch Code &amp; Session
                </p>
                <p className="font-semibold text-slate-900 mt-1">{activeBranch.code}</p>
                <p className="text-xs text-slate-500 mt-0.5">Session: {activeBranch.academicYear}</p>
              </div>
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                <p className="text-[11px] font-bold text-slate-400">
                  Phone Number
                </p>
                <p className="font-semibold text-slate-900 mt-1">
                  <PhoneLink phone={activeBranch.phone} />
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Front desk contact</p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5 text-sm">
              <p className="text-[11px] font-bold text-slate-400">
                Campus Address
              </p>
              <p className="text-slate-800 mt-1 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{activeBranch.address}</span>
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-400">
                  Classes &amp; Divisions ({branchDivisions.length})
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => openBranchClasses(activeBranch.id)}
                    className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open Classes Setup</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {branchDivisions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No classes created under this branch yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {branchDivisions.map((div) => (
                    <div
                      key={div.id}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-[#EFEBF5] bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <span className="font-semibold text-slate-900">{div.className}</span>
                      {div.divisionName && (
                        <StatusLabel
                          label={div.divisionName}
                          tone={getDivisionTone(div.divisionName)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Daycare & Branch Controls Card */}
          <div className="lg:col-span-5 space-y-5">
            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC] space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-2xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
                    <Baby className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Daycare Facility</h3>
                    <p className="text-xs text-slate-500">Daycare availability at this branch</p>
                  </div>
                </div>
                <StatusLabel
                  label={activeBranch.daycareAvailable ? 'Enabled' : 'Disabled'}
                  tone={activeBranch.daycareAvailable ? 'emerald' : 'slate'}
                />
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {activeBranch.daycareAvailable
                  ? 'Daycare is enabled for this branch. Branch Head and Admin can enroll children, track timing, and collect daycare fees.'
                  : 'Daycare is currently disabled for this branch. Enable it to allow daycare enrollments and hide/show the Daycare menu for its Branch Head.'}
              </p>

              {canManageBranches && (
                <button
                  type="button"
                  onClick={() => toggleBranchDaycare(activeBranch.id)}
                  className={`w-full min-h-[42px] px-4 py-2 rounded-2xl border text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 ${activeBranch.daycareAvailable
                    ? 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                    }`}
                >
                  <Baby className="w-4 h-4" />
                  <span>
                    {activeBranch.daycareAvailable ? 'Disable Daycare' : 'Enable Daycare'}
                  </span>
                </button>
              )}
            </div>

            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD] space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-2xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                    <UsersRound className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Branch Operational Status</h3>
                    <p className="text-xs text-slate-500">Current operational status of this branch</p>
                  </div>
                </div>
                <StatusLabel
                  label={activeBranch.status}
                  tone={getToneForStatus(activeBranch.status)}
                />
              </div>

              {canManageBranches && (
                <button
                  type="button"
                  onClick={() => toggleBranchStatus(activeBranch.id)}
                  className="w-full min-h-[42px] px-4 py-2 rounded-2xl border border-[#E5E0EE] bg-white text-xs font-semibold text-slate-700 hover:bg-[#FAF8FF] transition-colors"
                >
                  {activeBranch.status === 'Active' ? 'Set Branch Inactive' : 'Set Branch Active'}
                </button>
              )}
            </div>
          </div>
        </div>

        {branchModal}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="School Setup"
        title="School Branches"
        subtitle="Preschool branch locations, academic sessions, and campus details"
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
                onClick={openCreateBranchModal}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Branch</span>
              </button>
            )}
          </div>
        }
      />

      {/* Search & View Switcher */}
      <div className="luxury-card rounded-3xl p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search branch by name, code, address, or phone..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        <div
          className="inline-flex items-center rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-1 shrink-0 self-start sm:self-auto"
          role="group"
          aria-label="Branches view mode"
        >
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${viewMode === 'cards'
              ? 'bg-white text-[#6D28D9] shadow-2xs border border-[#DDD6FE]'
              : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${viewMode === 'table'
              ? 'bg-white text-[#6D28D9] shadow-2xs border border-[#DDD6FE]'
              : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {filteredBranches.length === 0 ? (
        <EmptyState
          title="No branches found"
          description="Try clearing your search or create a new school branch above."
        />
      ) : viewMode === 'table' ? (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-6">Branch</th>
                  <th className="py-3.5 px-5">Location &amp; Phone</th>
                  <th className="py-3.5 px-5">Classes &amp; Kids</th>
                  <th className="py-3.5 px-5">Daycare</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {filteredBranches.map((br) => {
                  const count = students.filter(
                    (s) => s.branchId === br.id && s.status === 'Active',
                  ).length;
                  const divCount = divisions.filter((d) => d.branchId === br.id).length;
                  return (
                    <tr
                      key={br.id}
                      onClick={() => openBranchDetail(br.id)}
                      className="cursor-pointer hover:bg-[#FAF8FF]/70 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-2xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
                            <Building2 className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{br.name}</p>
                            <p className="text-xs text-slate-500">
                              {br.code} · {br.receiptPrefix} · {br.academicYear}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5 max-w-[260px]">
                        <p className="font-medium text-slate-800">
                          <PhoneLink phone={br.phone} />
                        </p>
                        <p className="text-xs text-slate-500 truncate">{br.address}</p>
                      </td>

                      <td className="py-4 px-5">
                        <p className="text-xs font-medium text-slate-700 tabular-nums">
                          {divCount} class{divCount === 1 ? '' : 'es'} · {count} student{count === 1 ? '' : 's'}
                        </p>
                      </td>

                      <td className="py-4 px-5">
                        <StatusLabel
                          label={br.daycareAvailable ? 'Enabled' : 'Disabled'}
                          tone={br.daycareAvailable ? 'emerald' : 'slate'}
                        />
                      </td>

                      <td className="py-4 px-5">
                        <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                      </td>

                      <td
                        className="py-4 px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openBranchDetail(br.id)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                          {canManageBranches && (
                            <button
                              type="button"
                              onClick={() => openEditBranchModal(br)}
                              aria-label={`Edit ${br.name}`}
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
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
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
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

          {/* Mobile Branch Cards */}
          <div className="md:hidden space-y-3">
            {filteredBranches.map((br, idx) => {
              const count = students.filter(
                (s) => s.branchId === br.id && s.status === 'Active',
              ).length;
              const divCount = divisions.filter((d) => d.branchId === br.id).length;
              const theme = BRANCH_CARD_THEMES[idx % BRANCH_CARD_THEMES.length];
              return (
                <div
                  key={br.id}
                  onClick={() => openBranchDetail(br.id)}
                  className={`relative rounded-3xl border overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5 ${theme.surface}`}
                >
                  <div className={`h-[4px] w-full bg-gradient-to-r ${theme.topBar}`} />
                  <div className="relative z-10 p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${theme.iconBg}`}
                        >
                          <Building2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{br.name}</p>
                          <p className="text-xs font-semibold text-slate-700 truncate">
                            {br.code} · {br.academicYear}
                          </p>
                        </div>
                      </div>
                      <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                    </div>

                    <div
                      className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${theme.metricBg}`}
                    >
                      <span className="font-semibold text-slate-800 tabular-nums">
                        <strong className="text-slate-900">{divCount}</strong> classes ·{' '}
                        <strong className="text-slate-900">{count}</strong> kids
                      </span>
                      <StatusLabel
                        label={`Daycare: ${br.daycareAvailable ? 'Enabled' : 'Disabled'}`}
                        tone={br.daycareAvailable ? 'emerald' : 'slate'}
                      />
                    </div>

                    <p className="text-xs font-medium text-slate-700">{br.address}</p>
                    <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <PhoneLink phone={br.phone} />
                    </p>

                    <div
                      className={`flex items-center gap-2 pt-2.5 border-t ${theme.divider}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openBranchDetail(br.id)}
                        className="min-h-[36px] flex-1 px-3 py-1 rounded-2xl border border-[#E5E0EE] bg-white text-xs font-semibold text-slate-800 hover:bg-[#FAF8FF] inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-4 h-4 text-[#6D28D9]" />
                        <span>View Details</span>
                      </button>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => openBranchClasses(br.id)}
                          className="min-h-[36px] px-3 py-1 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1 transition-colors"
                        >
                          <span>Classes</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBranches.map((br, idx) => {
            const count = students.filter(
              (s) => s.branchId === br.id && s.status === 'Active',
            ).length;
            const divCount = divisions.filter((d) => d.branchId === br.id).length;
            const theme = BRANCH_CARD_THEMES[idx % BRANCH_CARD_THEMES.length];
            return (
              <div
                key={br.id}
                role="button"
                tabIndex={0}
                onClick={() => openBranchDetail(br.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openBranchDetail(br.id);
                  }
                }}
                className={`relative text-left cursor-pointer rounded-3xl border overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${theme.surface}`}
              >
                <div className={`h-[4px] w-full bg-gradient-to-r ${theme.topBar}`} />
                <div className="relative z-10 p-5 flex flex-col justify-between gap-4 flex-1">
                  <div className="space-y-3.5">
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${theme.iconBg}`}
                        >
                          <Building2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {br.name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-700 truncate">
                            {br.code} · {br.academicYear}
                          </p>
                        </div>
                      </div>
                      <StatusLabel label={br.status} tone={getToneForStatus(br.status)} />
                    </div>

                    {/* Key Metrics & Daycare Status */}
                    <div
                      className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${theme.metricBg}`}
                    >
                      <span className="font-semibold text-slate-800 tabular-nums">
                        <strong className="text-slate-900">{divCount}</strong> class
                        {divCount === 1 ? '' : 'es'} ·{' '}
                        <strong className="text-slate-900">{count}</strong> student
                        {count === 1 ? '' : 's'}
                      </span>
                      <StatusLabel
                        label={br.daycareAvailable ? 'Daycare: Enabled' : 'Daycare: Disabled'}
                        tone={br.daycareAvailable ? 'emerald' : 'slate'}
                      />
                    </div>

                    {/* Location & Contact */}
                    <div className="space-y-1 text-xs font-medium text-slate-700">
                      <p className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span className="truncate">{br.address}</span>
                      </p>
                      <p className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Phone className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <PhoneLink phone={br.phone} />
                        </span>
                        <span className="text-[11px] font-semibold text-slate-700 shrink-0">
                          {br.receiptPrefix}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div
                    className={`pt-3 border-t flex items-center justify-between gap-2 text-xs ${theme.divider}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onNavigate ? (
                      <button
                        type="button"
                        onClick={() => openBranchClasses(br.id)}
                        className="min-h-[32px] px-3 py-1 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] transition-colors inline-flex items-center gap-1"
                      >
                        <span>{canManageBranches ? 'Classes' : 'View Classes'}</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="inline-flex items-center gap-2">
                      {canManageBranches && (
                        <button
                          type="button"
                          onClick={() => openEditBranchModal(br)}
                          aria-label={`Edit ${br.name}`}
                          className="h-7 w-7 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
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
                          className="h-7 w-7 rounded-xl border border-[#EFEBF5] bg-white text-slate-500 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openBranchDetail(br.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#5B21B6] transition-colors"
                      >
                        <span>View &amp; Manage</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {branchModal}
    </div>
  );
};
