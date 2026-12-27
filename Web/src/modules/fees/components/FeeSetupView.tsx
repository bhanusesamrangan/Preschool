import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Building2,
  Edit3,
  GraduationCap,
  Layers,
  Plus,
  ReceiptIndianRupee,
  Trash2,
  UserCog,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  ClassName,
  FeeHead,
  FeeHeadFrequency,
  NavSection,
} from '../../../shared/types/erp';
import {
  formatINR,
  getDistinctClasses,
  getStructureHeadAmount,
  getStructureTotal,
  splitTermAmount,
} from '../../../shared/utils/formatters';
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
  TabMenuBar,
} from '../../../shared/components/SharedUI';

const FREQUENCIES: FeeHeadFrequency[] = ['One-Time', 'Annual', 'Term', 'Monthly'];

const FREQ_TONE: Record<FeeHeadFrequency, 'rose' | 'lavender' | 'sky' | 'amber'> = {
  'One-Time': 'rose',
  Annual: 'lavender',
  Term: 'sky',
  Monthly: 'amber',
};

export const FeeSetupView: React.FC<{onNavigate?: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const {
    branches,
    divisions,
    students,
    feeHeads,
    feeStructures,
    selectedSetupBranchId,
    setSelectedSetupBranchId,
    getBranchName,
    addFeeHead,
    updateFeeHead,
    deleteFeeHead,
    updateFeeStructure,
    deleteFeeStructure,
  } = useERP();

  const [tab, setTab] = useState<'heads' | 'structures'>('heads');
  const activeBranchId = selectedSetupBranchId || branches[0]?.id || '';

  // Fee Head Create/Edit Modal State
  const [headModalOpen, setHeadModalOpen] = useState(false);
  const [editingHead, setEditingHead] = useState<FeeHead | null>(null);
  const [hName, setHName] = useState('');
  const [hFrequency, setHFrequency] = useState<FeeHeadFrequency>('Annual');
  const [hOptional, setHOptional] = useState(false);
  const [hActive, setHActive] = useState(true);
  const [hStoreCoupon, setHStoreCoupon] = useState(false);
  const [hQtyPerStudent, setHQtyPerStudent] = useState('1');
  const [hDescription, setHDescription] = useState('');
  const [savingHead, setSavingHead] = useState(false);

  // Fee Structure Create/Edit Modal State
  const [structureModalOpen, setStructureModalOpen] = useState(false);
  const [structureModalMode, setStructureModalMode] = useState<'create' | 'edit'>('create');
  const [sBranchId, setSBranchId] = useState(activeBranchId);
  const [sClassName, setSClassName] = useState<ClassName>('Playgroup');
  const [sHeadAmounts, setSHeadAmounts] = useState<Record<string, number>>({});
  const [sEditingId, setSEditingId] = useState<string | undefined>(undefined);
  const [savingStructure, setSavingStructure] = useState(false);

  useEffect(() => {
    if (activeBranchId) setSBranchId(activeBranchId);
  }, [activeBranchId]);

  const activeHeads = useMemo(
    () => feeHeads.filter((h) => h.isActive),
    [feeHeads],
  );

  // Distinct classes already created for the selected branch (supports custom class names)
  const createdClassesForBranch = useMemo(
    () => getDistinctClasses(divisions, activeBranchId),
    [divisions, activeBranchId],
  );

  // Distinct classes created for modal's chosen branch (unconfigured-only in Create mode)
  const createdClassesForModalBranch = useMemo(() => {
    const branchClasses = getDistinctClasses(divisions, sBranchId);
    return branchClasses.filter(
      (c) =>
        structureModalMode === 'edit' ||
        !feeStructures.some((f) => f.branchId === sBranchId && f.className === c),
    );
  }, [divisions, feeStructures, sBranchId, structureModalMode]);

  const branchStructures = useMemo(
    () => feeStructures.filter((fs) => fs.branchId === activeBranchId),
    [feeStructures, activeBranchId],
  );

  const openCreateHead = () => {
    setEditingHead(null);
    setHName('');
    setHFrequency('Annual');
    setHOptional(false);
    setHActive(true);
    setHStoreCoupon(false);
    setHQtyPerStudent('1');
    setHDescription('');
    setHeadModalOpen(true);
  };

  const openEditHead = (head: FeeHead) => {
    setEditingHead(head);
    setHName(head.name);
    setHFrequency(head.frequency);
    setHOptional(head.isOptional);
    setHActive(head.isActive);
    setHStoreCoupon(Boolean(head.isStoreCoupon));
    setHQtyPerStudent(String(head.qtyPerStudent || 1));
    setHDescription(head.description || '');
    setHeadModalOpen(true);
  };

  const handleSaveHead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hName.trim() || savingHead) return;
    const qty = hStoreCoupon ? Math.max(1, Math.round(Number(hQtyPerStudent) || 1)) : 1;
    setSavingHead(true);
    try {
      if (editingHead) {
        await updateFeeHead(editingHead.id, {
          name: hName.trim(),
          frequency: hFrequency,
          isOptional: hOptional,
          isActive: hActive,
          isStoreCoupon: hStoreCoupon,
          qtyPerStudent: qty,
          description: hDescription.trim(),
        });
      } else {
        await addFeeHead({
          name: hName.trim(),
          frequency: hFrequency,
          isOptional: hOptional,
          isActive: hActive,
          isStoreCoupon: hStoreCoupon,
          qtyPerStudent: qty,
          description: hDescription.trim(),
        });
      }
      setHeadModalOpen(false);
    } finally {
      setSavingHead(false);
    }
  };

  const handleToggleHeadStatus = async (head: FeeHead) => {
    await updateFeeHead(head.id, {
      name: head.name,
      frequency: head.frequency,
      isOptional: head.isOptional,
      isActive: !head.isActive,
      isStoreCoupon: Boolean(head.isStoreCoupon),
      qtyPerStudent: head.qtyPerStudent || 1,
      description: head.description || '',
    });
  };

  const loadClassIntoModal = (branchId: string, cls: ClassName) => {
    const existing = feeStructures.find(
      (f) => f.branchId === branchId && f.className === cls,
    );
    setSEditingId(existing?.id);
    const nextAmounts: Record<string, number> = {};
    for (const head of activeHeads) {
      nextAmounts[head.id] = existing ? getStructureHeadAmount(existing, head.id) : 0;
    }
    setSHeadAmounts(nextAmounts);
  };

  const openCreateStructure = () => {
    const targetBranch = activeBranchId || branches[0]?.id || '';
    const classesInBranch = getDistinctClasses(divisions, targetBranch).filter(
      (c) => !feeStructures.some((f) => f.branchId === targetBranch && f.className === c),
    );
    const chosenClass = classesInBranch[0] || '';
    setStructureModalMode('create');
    setSBranchId(targetBranch);
    setSClassName(chosenClass);
    setSEditingId(undefined);
    setSHeadAmounts(Object.fromEntries(activeHeads.map((h) => [h.id, 0])));
    setStructureModalOpen(true);
  };

  const openEditStructure = (targetClass: ClassName) => {
    const targetBranch = activeBranchId || branches[0]?.id || '';
    const hasExisting = feeStructures.some(
      (f) => f.branchId === targetBranch && f.className === targetClass,
    );
    setStructureModalMode(hasExisting ? 'edit' : 'create');
    setSBranchId(targetBranch);
    setSClassName(targetClass);
    loadClassIntoModal(targetBranch, targetClass);
    setStructureModalOpen(true);
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sBranchId || !sClassName || savingStructure) return;
    setSavingStructure(true);
    try {
      await updateFeeStructure({
        id: sEditingId,
        branchId: sBranchId,
        className: sClassName,
        headAmounts: sHeadAmounts,
        admissionFee: 0,
        tuitionFee: sHeadAmounts['fh-academic'] ?? 0,
        termFee: 0,
        daycareFee: 0,
        kitActivityFee:
          (sHeadAmounts['fh-books'] ?? 0) + (sHeadAmounts['fh-bag-uniform'] ?? 0),
        transportFee: sHeadAmounts['fh-fitkids'] ?? 0,
      });
      setStructureModalOpen(false);
    } finally {
      setSavingStructure(false);
    }
  };

  const modalTotal = useMemo(
    () =>
      activeHeads.reduce((sum, h) => sum + (Number(sHeadAmounts[h.id]) || 0), 0),
    [activeHeads, sHeadAmounts],
  );

  const modalTaggedStudentsCount = useMemo(
    () =>
      students.filter(
        (s) =>
          !s.feeOverride &&
          ((sEditingId && s.feeStructureId === sEditingId) ||
            (s.branchId === sBranchId &&
              s.className.trim().toLowerCase() === sClassName.trim().toLowerCase())),
      ).length,
    [students, sEditingId, sBranchId, sClassName],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="School Setup"
        title="Fee Management"
        subtitle="School fee heads and class-wise annual fee structures"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'heads' ? (
              <>
                <button
                  type="button"
                  onClick={() => setTab('structures')}
                  className={secondaryButtonClassName}
                >
                  <ReceiptIndianRupee className="w-4 h-4 text-[#B45309]" />
                  <span>Next: Class Fee Structures</span>
                  <ArrowRight className="w-4 h-4 text-[#B45309]" />
                </button>
                <button
                  type="button"
                  onClick={openCreateHead}
                  className={primaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Fee Head</span>
                </button>
              </>
            ) : (
              <>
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
                {createdClassesForBranch.length > 0 && (
                  <button
                    type="button"
                    onClick={openCreateStructure}
                    className={primaryButtonClassName}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Fee Structure</span>
                  </button>
                )}
              </>
            )}
          </div>
        }
      />

      {/* Setup Menu Bar: Step 1 Fee Heads -> Step 2 Class Fee Structures */}
      <TabMenuBar
        className="mb-5"
        activeKey={tab}
        onChange={setTab}
        tabs={[
          {
            key: 'heads',
            label: 'Fee Heads',
            count: feeHeads.length,
            icon: Layers,
            activeTone: 'lavender',
          },
          {
            key: 'structures',
            label: 'Class Fee Structures',
            count: branchStructures.length,
            icon: ReceiptIndianRupee,
            activeTone: 'amber',
          },
        ]}
      />

      {/* TAB 1: FEE HEADS MANAGEMENT */}
      {tab === 'heads' && (
        <>
          {feeHeads.length === 0 ? (
            <div className="luxury-card rounded-3xl overflow-hidden">
              <EmptyState
                icon={Layers}
                title="No fee heads configured"
                description="Add fee heads like Academic Fee, Books, School Bag and Uniform, or Fitkids before building class structures."
                action={
                  <button
                    type="button"
                    onClick={openCreateHead}
                    className={primaryButtonClassName}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add First Fee Head</span>
                  </button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-5">Fee Head</th>
                      <th className="py-3.5 px-4">Frequency</th>
                      <th className="py-3.5 px-4">Type</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {feeHeads.map((head) => (
                      <tr key={head.id} className="hover:bg-[#FAF8FF]/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900">{head.name}</p>
                            {head.isStoreCoupon && (
                              <StatusLabel
                                label={`Store Coupon · Qty ${head.qtyPerStudent || 1}`}
                                tone="sky"
                              />
                            )}
                          </div>
                          {head.description && (
                            <p className="text-xs text-slate-500 mt-0.5">{head.description}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel
                            label={head.frequency}
                            tone={FREQ_TONE[head.frequency] || 'slate'}
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel
                            label={head.isOptional ? 'Optional' : 'Mandatory'}
                            tone={head.isOptional ? 'peach' : 'emerald'}
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel
                            label={head.isActive ? 'Active' : 'Inactive'}
                            tone={head.isActive ? 'emerald' : 'rose'}
                          />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditHead(head)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleHeadStatus(head)}
                              className={`min-h-[34px] rounded-2xl border px-3 py-1.5 text-xs font-semibold ${
                                head.isActive
                                  ? 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]'
                                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                              }`}
                            >
                              {head.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            {feeHeads.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Delete fee head "${head.name}"?`)) {
                                    deleteFeeHead(head.id);
                                  }
                                }}
                                aria-label={`Delete ${head.name}`}
                                className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {feeHeads.map((head) => (
                  <div
                    key={head.id}
                    className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#DDD6FE]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{head.name}</p>
                        {head.description && (
                          <p className="text-xs text-slate-500 mt-0.5">{head.description}</p>
                        )}
                      </div>
                      <StatusLabel
                        label={head.isActive ? 'Active' : 'Inactive'}
                        tone={head.isActive ? 'emerald' : 'rose'}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusLabel
                        label={head.frequency}
                        tone={FREQ_TONE[head.frequency] || 'slate'}
                      />
                      <StatusLabel
                        label={head.isOptional ? 'Optional' : 'Mandatory'}
                        tone={head.isOptional ? 'peach' : 'emerald'}
                      />
                      {head.isStoreCoupon && (
                        <StatusLabel
                          label={`Coupon · Qty ${head.qtyPerStudent || 1}`}
                          tone="sky"
                        />
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-[#F4F0F9]">
                      <button
                        type="button"
                        onClick={() => openEditHead(head)}
                        className={secondaryButtonClassName}
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#5B21B6]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHeadStatus(head)}
                        className={secondaryButtonClassName}
                      >
                        <span>{head.isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                      {feeHeads.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete fee head "${head.name}"?`)) {
                              deleteFeeHead(head.id);
                            }
                          }}
                          aria-label={`Delete ${head.name}`}
                          className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: CLASS-WISE FEE STRUCTURES (LINKED TO CREATED CLASSES) */}
      {tab === 'structures' && (
        <div className="space-y-4">
          {/* Branch Selector Card */}
          <div className="luxury-card rounded-3xl p-4 sm:p-5 border-t-[3px] border-t-[#FDE047] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-[#FEF0C7] text-[#B45309] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  Select Branch for Fee Structure
                </p>
                <p className="text-xs text-slate-500">
                  {createdClassesForBranch.length} class
                  {createdClassesForBranch.length === 1 ? '' : 'es'} created under{' '}
                  <strong className="text-slate-800">{getBranchName(activeBranchId)}</strong>
                </p>
              </div>
            </div>
            <div className="w-full sm:w-72 shrink-0">
              <PastelSelect
                ariaLabel="Select Branch"
                value={activeBranchId}
                onChange={setSelectedSetupBranchId}
                tone="peach"
                highlighted
                icon={Building2}
                options={branches.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                }))}
              />
            </div>
          </div>

          {createdClassesForBranch.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title={`No classes created in ${getBranchName(activeBranchId)} yet`}
              description="Fee structures are configured per class after classes are created. Add classes in Classes & Divisions first."
              action={
                onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('classes')}
                    className={primaryButtonClassName}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Go to Classes &amp; Divisions</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden lg:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-5">Created Class</th>
                      {activeHeads.map((head) => (
                        <th key={head.id} className="py-3.5 px-3 text-right whitespace-nowrap">
                          {head.name}
                        </th>
                      ))}
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Total Fee</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {createdClassesForBranch.map((cls) => {
                      const fs = branchStructures.find((s) => s.className === cls);
                      const divCount = divisions.filter(
                        (d) => d.branchId === activeBranchId && d.className === cls,
                      ).length;
                      const total = fs ? getStructureTotal(fs, activeHeads) : 0;
                      const taggedCount = fs
                        ? students.filter(
                            (s) =>
                              !s.feeOverride &&
                              (s.feeStructureId === fs.id ||
                                (!s.feeStructureId &&
                                  s.branchId === activeBranchId &&
                                  s.className === cls)),
                          ).length
                        : 0;

                      return (
                        <tr key={cls} className="hover:bg-[#FAF8FF]/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <p className="font-bold text-slate-900">{cls}</p>
                            <p className="text-xs text-slate-500">
                              {divCount} division{divCount === 1 ? '' : 's'} ·{' '}
                              {fs ? `${taggedCount} tagged student${taggedCount === 1 ? '' : 's'}` : 'Pending setup'}
                            </p>
                          </td>

                          {activeHeads.map((head) => {
                            const amt = fs ? getStructureHeadAmount(fs, head.id) : 0;
                            const termSplit = head.frequency === 'Term' && fs ? splitTermAmount(amt) : null;
                            return (
                              <td
                                key={head.id}
                                className="py-3.5 px-3 text-right tabular-nums text-slate-700"
                              >
                                {fs ? (
                                  <>
                                    <span>{formatINR(amt)}</span>
                                    {termSplit && (
                                      <span className="block text-[10px] font-medium text-slate-500">
                                        T1 {formatINR(termSplit.term1)} · T2 {formatINR(termSplit.term2)}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                            );
                          })}

                          <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#6D28D9]">
                            {fs ? formatINR(total) : 'Not set'}
                          </td>

                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditStructure(cls)}
                                className={
                                  fs
                                    ? 'min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE]'
                                    : primaryButtonClassName
                                }
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>{fs ? 'Edit' : 'Set Fees'}</span>
                              </button>
                              {fs && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Remove fee structure for "${cls}" in ${getBranchName(activeBranchId)}?`,
                                      )
                                    ) {
                                      deleteFeeStructure(fs.id);
                                    }
                                  }}
                                  aria-label={`Remove fee structure for ${cls}`}
                                  className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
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

              {/* Mobile Fee Structure Cards */}
              <div className="lg:hidden space-y-3">
                {createdClassesForBranch.map((cls) => {
                  const fs = branchStructures.find((s) => s.className === cls);
                  const total = fs ? getStructureTotal(fs, activeHeads) : 0;
                  const taggedCount = fs
                    ? students.filter(
                        (s) =>
                          !s.feeOverride &&
                          (s.feeStructureId === fs.id ||
                            (!s.feeStructureId &&
                              s.branchId === activeBranchId &&
                              s.className === cls)),
                      ).length
                    : 0;
                  return (
                    <div
                      key={cls}
                      className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#FDE047]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{cls}</p>
                          <p className="text-xs text-slate-500">
                            {getBranchName(activeBranchId)}
                            {fs
                              ? ` · ${taggedCount} tagged student${taggedCount === 1 ? '' : 's'}`
                              : ''}
                          </p>
                        </div>
                        <StatusLabel
                          label={fs ? formatINR(total) : 'Pending Setup'}
                          tone={fs ? 'lavender' : 'amber'}
                        />
                      </div>

                      {fs && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                          {activeHeads.map((head) => (
                            <div
                              key={head.id}
                              className="bg-[#FAF8FF] border border-[#EFEBF5] rounded-2xl p-2.5"
                            >
                              <span className="text-slate-500 block truncate">{head.name}</span>
                              <span className="tabular-nums font-bold text-slate-900">
                                {formatINR(getStructureHeadAmount(fs, head.id))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1 border-t border-[#F4F0F9]">
                        <button
                          type="button"
                          onClick={() => openEditStructure(cls)}
                          className={`flex-1 ${fs ? secondaryButtonClassName : primaryButtonClassName}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{fs ? 'Edit Fee Structure' : 'Create Fee Structure'}</span>
                        </button>
                        {fs && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Remove fee structure for "${cls}" in ${getBranchName(activeBranchId)}?`,
                                )
                              ) {
                                deleteFeeStructure(fs.id);
                              }
                            }}
                            aria-label={`Remove fee structure for ${cls}`}
                            className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal: Add / Edit Fee Head */}
      <Modal
        open={headModalOpen}
        onClose={() => setHeadModalOpen(false)}
        title={editingHead ? 'Edit Fee Head' : 'Add New Fee Head'}
        subtitle="Define a fee category that can be configured in class-wise fee structures and used on receipts"
      >
        <form onSubmit={handleSaveHead} className="space-y-4">
          <div>
            <FieldLabel label="Fee Head Name" required />
            <input
              required
              value={hName}
              onChange={(e) => setHName(e.target.value)}
              placeholder="e.g. Annual Day Fee, Books & Uniform, Smart Class Fee"
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Collection Frequency" required />
              <PastelSelect
                ariaLabel="Collection Frequency"
                value={hFrequency}
                onChange={(v) => setHFrequency(v as FeeHeadFrequency)}
                options={FREQUENCIES.map((f) => ({
                  value: f,
                  label:
                    f === 'Annual'
                      ? 'Annual (Full Academic Year)'
                      : f === 'Term'
                        ? 'Term (1st Term: Till 31 Oct · 2nd Term: Nov Onwards)'
                        : f,
                }))}
              />
            </div>

            <div>
              <FieldLabel label="Requirement Type" />
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((opt) => (
                  <button
                    key={String(opt)}
                    type="button"
                    onClick={() => setHOptional(opt)}
                    className={`min-h-[42px] rounded-2xl border text-xs font-semibold transition-all ${
                      hOptional === opt
                        ? opt
                          ? 'bg-[#FFE8D9] border-[#FED3B8] text-[#9A3412]'
                          : 'bg-[#D1FAE5] border-[#6EE7B7] text-[#047857]'
                        : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
                    }`}
                  >
                    {opt ? 'Optional' : 'Mandatory'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Store Item / Coupon Option */}
          <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={hStoreCoupon}
                onChange={(e) => setHStoreCoupon(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
              />
              <span className="leading-snug">
                <strong className="text-slate-900 block">Store Item (Issue QR Coupon on Full Payment)</strong>
                <span className="text-[11px] text-slate-600">
                  When checked, this fee head appears in the Main Store item dropdown and generates 1 unique QR coupon per student when paid in full.
                </span>
              </span>
            </label>

            {hStoreCoupon && (
              <div className="max-w-xs pl-6">
                <FieldLabel label="Quantity per Student" required />
                <input
                  type="number"
                  min={1}
                  max={50}
                  step={1}
                  required
                  value={hQtyPerStudent}
                  onChange={(e) => setHQtyPerStudent(e.target.value)}
                  className={inputClassName}
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Deducted from store stock when the parent&apos;s QR coupon is scanned.
                </p>
              </div>
            )}
          </div>

          <div>
            <FieldLabel label="Short Description" />
            <input
              value={hDescription}
              onChange={(e) => setHDescription(e.target.value)}
              placeholder="When this fee applies or what it covers..."
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHeadModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingHead} className={primaryButtonClassName}>
              {savingHead ? 'Saving...' : editingHead ? 'Save Fee Head' : 'Create Fee Head'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create or Edit Class-Wise Fee Structure */}
      <Modal
        open={structureModalOpen}
        onClose={() => setStructureModalOpen(false)}
        title={
          structureModalMode === 'edit'
            ? 'Edit Class Fee Structure'
            : 'Create Fee Structure'
        }
        subtitle="Amounts are configured per active Fee Head for classes created under the selected branch"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveStructure} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={structureModalMode === 'edit'}
                value={sBranchId}
                onChange={(nextBranch) => {
                  setSBranchId(nextBranch);
                  const branchClasses = getDistinctClasses(divisions, nextBranch).filter(
                    (c) =>
                      structureModalMode === 'edit' ||
                      !feeStructures.some((f) => f.branchId === nextBranch && f.className === c),
                  );
                  const nextCls = branchClasses[0] || '';
                  setSClassName(nextCls);
                  if (structureModalMode === 'edit' && nextCls) {
                    loadClassIntoModal(nextBranch, nextCls);
                  } else {
                    setSEditingId(undefined);
                    setSHeadAmounts(Object.fromEntries(activeHeads.map((h) => [h.id, 0])));
                  }
                }}
                options={branches.map((b) => ({value: b.id, label: b.name}))}
              />
            </div>

            <div>
              <FieldLabel label="Class (Created in Branch)" required />
              {createdClassesForModalBranch.length === 0 ? (
                <p className="text-xs text-[#92400E] bg-[#FEF9E7] border border-[#FDE68A] rounded-2xl px-3.5 py-2.5">
                  All created classes in {getBranchName(sBranchId)} already have a fee structure. Edit them from the table or pick another branch.
                </p>
              ) : (
                <PastelSelect
                  ariaLabel="Class"
                  disabled={structureModalMode === 'edit'}
                  value={sClassName}
                  onChange={(val) => {
                    const cls = val as ClassName;
                    setSClassName(cls);
                    if (structureModalMode === 'edit') {
                      loadClassIntoModal(sBranchId, cls);
                    }
                  }}
                  options={createdClassesForModalBranch.map((c) => ({
                    value: c,
                    label: c,
                  }))}
                />
              )}
            </div>
          </div>

          {activeHeads.length === 0 ? (
            <p className="text-xs text-[#92400E] bg-[#FEF9E7] border border-[#FDE68A] rounded-2xl p-3">
              Please activate or add at least one Fee Head in the Fee Heads tab first.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {activeHeads.map((head) => {
                const rawAmt = sHeadAmounts[head.id] ?? 0;
                const termSplit = head.frequency === 'Term' ? splitTermAmount(rawAmt) : null;
                return (
                  <div key={head.id}>
                    <FieldLabel
                      label={`${head.name} (${head.frequency}${head.isOptional ? ' · Optional' : ''})`}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={rawAmt || ''}
                      onChange={(e) =>
                        setSHeadAmounts((prev) => ({
                          ...prev,
                          [head.id]: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className={inputClassName}
                    />
                    {termSplit && (
                      <p className="mt-1 text-[11px] font-medium text-[#5B21B6] tabular-nums">
                        1st Term (Till 31 Oct): {formatINR(termSplit.term1)} · 2nd Term (Nov Onwards): {formatINR(termSplit.term2)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-[#5B21B6] block">Total Annual Fee</span>
              <span className="text-[11px] text-slate-600">
                {modalTaggedStudentsCount > 0
                  ? `Updates ${modalTaggedStudentsCount} tagged student(s) automatically (excludes custom overrides)`
                  : 'Will auto-tag to students enrolled in this branch & class'}
              </span>
            </div>
            <span className="text-base font-bold tabular-nums text-[#5B21B6] shrink-0">
              {formatINR(modalTotal)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStructureModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingStructure || createdClassesForModalBranch.length === 0 || activeHeads.length === 0}
              className={primaryButtonClassName}
            >
              {savingStructure ? 'Saving...' : 'Save Fee Structure'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
