import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquareText,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  Enquiry,
  EnquiryFollowUp,
  EnquiryParentDecision,
  EnquirySource,
  EnquiryStatus,
} from '../../../shared/types/erp';
import {
  formatShortDate,
  getDistinctClasses,
  getInitials,
  getStructureTotal,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const PIPELINE_STATUSES: EnquiryStatus[] = [
  'New',
  'Tour Scheduled',
  'Follow-Up',
  'Converted',
  'Lost',
];

const TRACK_STEPS: EnquiryStatus[] = ['New', 'Tour Scheduled', 'Follow-Up', 'Converted'];

const SOURCES: EnquirySource[] = ['Walk-in', 'Website', 'Referral', 'Instagram', 'Google Maps'];

const PARENT_DECISIONS: EnquiryParentDecision[] = [
  'Interested',
  'Tour Scheduled',
  'Needs Time',
  'Fee / Budget Concern',
  'Joined Elsewhere',
  'Not Interested',
  'Admission Confirmed',
];

const COMMON_REASONS: string[] = [
  'Campus visit / tour booked',
  'Parent wants to discuss with spouse / family',
  'Comparing fees with nearby schools',
  'Requested discount / installment plan',
  'Looking for transport / bus route confirmation',
  'Need daycare timing flexibility',
  'Child too young right now (will join next term)',
  'Parent unreachable / call not answered',
  'Joined another preschool',
  'Ready to pay admission fee',
];

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getSuggestedStageForDecision(decision: EnquiryParentDecision): EnquiryStatus {
  switch (decision) {
    case 'Tour Scheduled':
      return 'Tour Scheduled';
    case 'Admission Confirmed':
      return 'Converted';
    case 'Joined Elsewhere':
    case 'Not Interested':
      return 'Lost';
    default:
      return 'Follow-Up';
  }
}

export const AdmissionsView: React.FC<{
  selectedEnquiryId?: string | null;
  onSelectEnquiry?: (enquiryId: string) => void;
  onCloseEnquiry?: () => void;
}> = ({selectedEnquiryId, onSelectEnquiry, onCloseEnquiry}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    divisions,
    enquiries,
    feeHeads,
    feeStructures,
    getBranchName,
    addEnquiry,
    deleteEnquiry,
    addEnquiryFollowUp,
    addStudent,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | EnquirySource>('ALL');
  const [search, setSearch] = useState('');
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeEnquiryId =
    selectedEnquiryId !== undefined ? selectedEnquiryId : localSelectedId;

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === activeEnquiryId) || null,
    [enquiries, activeEnquiryId],
  );

  const openEnquiryDetail = (id: string) => {
    if (onSelectEnquiry) {
      onSelectEnquiry(id);
    } else {
      setLocalSelectedId(id);
    }
  };

  const closeEnquiryDetail = () => {
    if (onCloseEnquiry) {
      onCloseEnquiry();
    } else {
      setLocalSelectedId(null);
    }
  };

  // New Enquiry modal state
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [childName, setChildName] = useState('');
  const [dob, setDob] = useState('2022-06-15');
  const [targetClass, setTargetClass] = useState<ClassName>('Playgroup');
  const [branchId, setBranchId] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [source, setSource] = useState<EnquirySource>('Walk-in');
  const [followUpDate, setFollowUpDate] = useState(addDaysIso(TODAY_ISO, 1));
  const [notes, setNotes] = useState('');

  // Follow-up Log Form state on Detail Page
  const [fuDate, setFuDate] = useState(TODAY_ISO);
  const [fuNextDate, setFuNextDate] = useState(addDaysIso(TODAY_ISO, 2));
  const [fuCallDone, setFuCallDone] = useState(true);
  const [fuDecision, setFuDecision] = useState<EnquiryParentDecision>('Interested');
  const [fuStage, setFuStage] = useState<EnquiryStatus>('Follow-Up');
  const [fuReason, setFuReason] = useState('');
  const [fuReasonSelect, setFuReasonSelect] = useState('');
  const [fuNotes, setFuNotes] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  useEffect(() => {
    if (!selectedEnquiry) return;
    setFuDate(TODAY_ISO);
    setFuNextDate(addDaysIso(TODAY_ISO, 2));
    setFuCallDone(true);
    const defaultDecision: EnquiryParentDecision =
      selectedEnquiry.status === 'Tour Scheduled'
        ? 'Tour Scheduled'
        : selectedEnquiry.status === 'Converted'
          ? 'Admission Confirmed'
          : selectedEnquiry.status === 'Lost'
            ? 'Not Interested'
            : 'Interested';
    setFuDecision(defaultDecision);
    setFuStage(
      selectedEnquiry.status === 'New' ? 'Follow-Up' : selectedEnquiry.status,
    );
    setFuReason('');
    setFuReasonSelect('');
    setFuNotes('');
  }, [selectedEnquiry?.id, selectedEnquiry?.status]);

  // Convert-to-Admission Modal state
  const [convertingEnquiry, setConvertingEnquiry] = useState<Enquiry | null>(null);
  const [admDivision, setAdmDivision] = useState<DivisionName>('Division A');
  const [admGender, setAdmGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [admEmail, setAdmEmail] = useState('');
  const [admAddress, setAdmAddress] = useState('');
  const [admBlood, setAdmBlood] = useState('O+');
  const [admMedical, setAdmMedical] = useState('No known allergies.');
  const [admPickupName, setAdmPickupName] = useState('');
  const [admPickupRel, setAdmPickupRel] = useState('Mother');
  const [admPickupPhone, setAdmPickupPhone] = useState('');
  const [admFee, setAdmFee] = useState('54000');

  const branchScopedEnquiries = useMemo(
    () =>
      enquiries.filter((e) => effectiveBranch === 'ALL' || e.branchId === effectiveBranch),
    [enquiries, effectiveBranch],
  );

  const scopedEnquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchScopedEnquiries.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && e.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        e.childName.toLowerCase().includes(q) ||
        e.parentName.toLowerCase().includes(q) ||
        e.parentPhone.toLowerCase().includes(q) ||
        e.targetClass.toLowerCase().includes(q) ||
        getBranchName(e.branchId).toLowerCase().includes(q)
      );
    });
  }, [branchScopedEnquiries, statusFilter, sourceFilter, search, getBranchName]);

  const countsByStatus = useMemo(
    () =>
      PIPELINE_STATUSES.map((st) => ({
        status: st,
        count: branchScopedEnquiries.filter((e) => e.status === st).length,
      })),
    [branchScopedEnquiries],
  );

  const summaryStats = useMemo(() => {
    const open = branchScopedEnquiries.filter(
      (e) => e.status !== 'Converted' && e.status !== 'Lost',
    );
    const tours = branchScopedEnquiries.filter((e) => e.status === 'Tour Scheduled').length;
    const converted = branchScopedEnquiries.filter((e) => e.status === 'Converted').length;
    const dueFollowUps = open.filter((e) => e.followUpDate && e.followUpDate <= TODAY_ISO).length;
    return {
      openCount: open.length,
      tourCount: tours,
      convertedCount: converted,
      dueFollowUpCount: dueFollowUps,
    };
  }, [branchScopedEnquiries]);

  const availableAdmDivisions = useMemo(() => {
    if (!convertingEnquiry) return [...DIVISION_NAMES];
    const matched = divisions
      .filter(
        (d) =>
          d.branchId === convertingEnquiry.branchId &&
          d.className === convertingEnquiry.targetClass,
      )
      .map((d) => d.divisionName || 'No Division');
    return matched.length > 0 ? Array.from(new Set(matched)) : [...DIVISION_NAMES];
  }, [divisions, convertingEnquiry]);

  const openConvertModal = (enq: Enquiry) => {
    const fs = feeStructures.find(
      (f) => f.branchId === enq.branchId && f.className === enq.targetClass,
    );
    const totalFee = fs
      ? getStructureTotal(
          fs,
          feeHeads.filter((h) => h.isActive),
        )
      : 54000;
    const branchDivs = divisions.filter(
      (d) => d.branchId === enq.branchId && d.className === enq.targetClass,
    );
    setConvertingEnquiry(enq);
    setAdmDivision(branchDivs[0]?.divisionName || 'Division A');
    setAdmFee(String(totalFee));
    setAdmPickupName(enq.parentName);
    setAdmPickupPhone(enq.parentPhone);
    setAdmEmail('');
    setAdmAddress('');
    setAdmMedical('No known allergies.');
  };

  const handleSaveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childName.trim() || !parentPhone.trim()) return;
    await addEnquiry({
      childName,
      dob,
      targetClass,
      branchId: role === 'branch_head' ? branchHeadBranchId : branchId,
      parentName: parentName || 'Parent',
      parentPhone,
      source,
      status: 'New',
      followUpDate,
      notes,
    });
    setChildName('');
    setParentName('');
    setParentPhone('');
    setNotes('');
    setEnquiryModalOpen(false);
  };

  const handleDecisionChange = (nextDecision: EnquiryParentDecision) => {
    setFuDecision(nextDecision);
    setFuStage(getSuggestedStageForDecision(nextDecision));
    if (nextDecision === 'Tour Scheduled' && !fuReason) {
      setFuReason('Campus visit / tour booked');
      setFuReasonSelect('Campus visit / tour booked');
    } else if (nextDecision === 'Admission Confirmed' && !fuReason) {
      setFuReason('Ready to pay admission fee');
      setFuReasonSelect('Ready to pay admission fee');
    } else if (nextDecision === 'Joined Elsewhere' && !fuReason) {
      setFuReason('Joined another preschool');
      setFuReasonSelect('Joined another preschool');
    }
  };

  const handleLogFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || savingFollowUp) return;
    const reasonText =
      fuReason.trim() ||
      (fuCallDone ? `Follow-up completed (${fuDecision})` : 'Parent unreachable / call not answered');

    setSavingFollowUp(true);
    try {
      await addEnquiryFollowUp(selectedEnquiry.id, {
        date: fuDate,
        nextFollowUpDate:
          fuStage === 'Converted' || fuStage === 'Lost' ? null : fuNextDate || null,
        callDone: fuCallDone,
        parentDecision: fuDecision,
        statusAfter: fuStage,
        reason: reasonText,
        notes: fuNotes.trim(),
      });
      setFuReason('');
      setFuReasonSelect('');
      setFuNotes('');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleConfirmAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingEnquiry) return;
    await addStudent(
      {
        name: convertingEnquiry.childName,
        dob: convertingEnquiry.dob,
        gender: admGender,
        branchId: convertingEnquiry.branchId,
        className: convertingEnquiry.targetClass,
        divisionName: admDivision,
        parentName: convertingEnquiry.parentName,
        parentPhone: convertingEnquiry.parentPhone,
        parentEmail: admEmail || 'parent@example.com',
        address: admAddress || 'Pune',
        bloodGroup: admBlood,
        medicalNotes: admMedical,
        authorizedPickups: [
          {
            name: admPickupName || convertingEnquiry.parentName,
            relation: admPickupRel,
            phone: admPickupPhone || convertingEnquiry.parentPhone,
            idProofLast4: '4420',
          },
        ],
        annualFee: Number(admFee) || 54000,
        discountAmount: 0,
        paidAmount: 0,
        dueDate: '2026-12-20',
        status: 'Active',
      },
      convertingEnquiry.id,
    );
    setConvertingEnquiry(null);
  };

  const timelineEntries: EnquiryFollowUp[] = useMemo(() => {
    if (!selectedEnquiry) return [];
    const list = selectedEnquiry.followUps || [];
    if (list.length > 0) {
      return [...list].sort((a, b) => {
        const cmp = (b.date || '').localeCompare(a.date || '');
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }
    return [
      {
        id: `fu-fallback-${selectedEnquiry.id}`,
        date: selectedEnquiry.followUpDate || TODAY_ISO,
        nextFollowUpDate: selectedEnquiry.followUpDate,
        callDone: selectedEnquiry.source === 'Walk-in',
        parentDecision:
          selectedEnquiry.status === 'Converted'
            ? 'Admission Confirmed'
            : selectedEnquiry.status === 'Lost'
              ? 'Not Interested'
              : 'Interested',
        statusAfter: selectedEnquiry.status,
        reason: `${selectedEnquiry.source} enquiry recorded`,
        notes: selectedEnquiry.notes || 'Initial parent enquiry details logged.',
        loggedBy: 'Admissions Desk',
        createdAt: '',
      },
    ];
  }, [selectedEnquiry]);

  const convertModal = (
    <Modal
      open={!!convertingEnquiry}
      onClose={() => setConvertingEnquiry(null)}
      title="Confirm Student Admission"
      subtitle={
        convertingEnquiry
          ? `Filled from enquiry for ${convertingEnquiry.childName} (${convertingEnquiry.targetClass} · ${getBranchName(convertingEnquiry.branchId)})`
          : undefined
      }
      maxWidth="max-w-2xl"
    >
      {convertingEnquiry && (
        <form onSubmit={handleConfirmAdmission} className="space-y-4">
          <div className="rounded-2xl bg-[#FFF5F7] border border-[#FECDD6] p-3.5 text-xs text-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <span className="text-[#BE123C] font-semibold block">Child</span>
              <strong className="text-slate-900">{convertingEnquiry.childName}</strong>
            </div>
            <div>
              <span className="text-[#BE123C] font-semibold block">Class</span>
              <strong className="text-slate-900">{convertingEnquiry.targetClass}</strong>
            </div>
            <div>
              <span className="text-[#BE123C] font-semibold block">Branch</span>
              <strong className="text-slate-900">{getBranchName(convertingEnquiry.branchId)}</strong>
            </div>
            <div>
              <span className="text-[#BE123C] font-semibold block">Parent Phone</span>
              <strong className="text-slate-900">{convertingEnquiry.parentPhone}</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel label="Division" required />
              <PastelSelect
                ariaLabel="Division"
                value={admDivision}
                onChange={(v) => setAdmDivision(v as DivisionName)}
                options={availableAdmDivisions.map((d) => ({value: d, label: d}))}
              />
            </div>
            <div>
              <FieldLabel label="Gender" />
              <PastelSelect
                ariaLabel="Gender"
                value={admGender}
                onChange={(v) => setAdmGender(v as 'Female' | 'Male' | 'Other')}
                options={[
                  {value: 'Female', label: 'Female'},
                  {value: 'Male', label: 'Male'},
                  {value: 'Other', label: 'Other'},
                ]}
              />
            </div>
            <div>
              <FieldLabel label="Yearly Fee (₹)" required />
              <input
                type="number"
                value={admFee}
                onChange={(e) => setAdmFee(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Parent Email" />
              <input
                type="email"
                value={admEmail}
                onChange={(e) => setAdmEmail(e.target.value)}
                placeholder="parent@example.com"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Blood Group" />
              <input
                value={admBlood}
                data-no-autocase="true"
                onChange={(e) => setAdmBlood(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Home Address" />
            <input
              value={admAddress}
              onChange={(e) => setAdmAddress(e.target.value)}
              placeholder="House / Flat, Area, City"
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel label="Health / Allergy Notes" />
            <input
              value={admMedical}
              onChange={(e) => setAdmMedical(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="rounded-2xl bg-[#ECFDF5]/60 border border-[#A7F3D0] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel label="Allowed Pickup Person" required />
              <input
                value={admPickupName}
                onChange={(e) => setAdmPickupName(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Relationship" />
              <input
                value={admPickupRel}
                onChange={(e) => setAdmPickupRel(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Pickup Phone" required />
              <input
                value={admPickupPhone}
                onChange={(e) => setAdmPickupPhone(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvertingEnquiry(null)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Confirm Student Admission
            </button>
          </div>
        </form>
      )}
    </Modal>
  );

  // ==========================================================
  // DETAIL PAGE: ENQUIRY TRACKING, FOLLOW-UP & TIMELINE
  // ==========================================================
  if (activeEnquiryId) {
    if (!selectedEnquiry) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Enquiry Details"
            title="Enquiry Not Found"
            actions={
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Enquiries</span>
              </button>
            }
          />
          <EmptyState
            title="This enquiry could not be found"
            description="It may have been removed or belongs to another branch."
          />
        </div>
      );
    }

    const activeStepIdx = TRACK_STEPS.indexOf(selectedEnquiry.status);
    const isLost = selectedEnquiry.status === 'Lost';
    const isConverted = selectedEnquiry.status === 'Converted';

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Enquiry Tracking & Follow-Ups"
          title={selectedEnquiry.childName}
          subtitle={`Applying for ${selectedEnquiry.targetClass} · ${getBranchName(selectedEnquiry.branchId)} · Source: ${selectedEnquiry.source}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Enquiries</span>
              </button>
              {!isConverted ? (
                <button
                  type="button"
                  onClick={() => openConvertModal(selectedEnquiry)}
                  className={primaryButtonClassName}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Convert to Admission</span>
                </button>
              ) : (
                <span className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-bold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-4 py-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Admission Converted</span>
                </span>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm(`Delete enquiry for "${selectedEnquiry.childName}"?`)) {
                    await deleteEnquiry(selectedEnquiry.id);
                    closeEnquiryDetail();
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          }
        />

        {/* Profile & Conversion Progress Track Card */}
        <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFEBF5] pb-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-sm font-bold shrink-0 ${getPastelAvatarClass(
                  selectedEnquiry.childName,
                )}`}
              >
                {getInitials(selectedEnquiry.childName)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedEnquiry.parentName}
                  </h2>
                  <StatusLabel
                    label={selectedEnquiry.status}
                    tone={getToneForStatus(selectedEnquiry.status)}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <a
                    href={`tel:${selectedEnquiry.parentPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{selectedEnquiry.parentPhone}</span>
                  </a>
                  <span>·</span>
                  <span>DOB: {formatShortDate(selectedEnquiry.dob)}</span>
                  <span>·</span>
                  <span>
                    Next Follow-Up:{' '}
                    <strong className="text-slate-800">
                      {isConverted || isLost
                        ? 'Closed'
                        : formatShortDate(selectedEnquiry.followUpDate)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 bg-[#FAF8FF] border border-[#EFEBF5] rounded-2xl px-3.5 py-2 shrink-0">
              <span className="font-bold text-slate-800">{timelineEntries.length}</span>{' '}
              timeline update{timelineEntries.length === 1 ? '' : 's'} logged
            </div>
          </div>

          {/* Stage Track till Conversion */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Admission Conversion Track
              </p>
              {!isLost && (
                <span className="text-[11px] font-medium text-slate-500">
                  Step {Math.max(activeStepIdx + 1, 1)} of {TRACK_STEPS.length}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TRACK_STEPS.map((step, idx) => {
                const completed = !isLost && activeStepIdx >= idx;
                const isCurrent = !isLost && activeStepIdx === idx;
                return (
                  <div
                    key={step}
                    className={`rounded-2xl border px-3.5 py-2.5 flex items-center gap-2.5 transition-all ${
                      isCurrent
                        ? 'bg-[#FAF8FF] border-[#C4B5FD] text-slate-900'
                        : completed
                          ? 'bg-white border-[#D1FAE5] text-slate-700'
                          : 'bg-[#FAF9FC]/70 border-[#EFEBF5] text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-[#6D28D9] text-white'
                          : completed
                            ? 'bg-[#D1FAE5] text-[#047857]'
                            : 'bg-white text-slate-400 border border-[#E5E0EE]'
                      }`}
                    >
                      {completed && !isCurrent ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{step}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {isCurrent ? 'Current Stage' : completed ? 'Completed' : 'Upcoming'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            {isLost && (
              <div className="mt-3 rounded-2xl bg-[#FFF8F9] border border-[#FECDD6] px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-[#9F1239]">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>
                  Marked as <strong>Lost / Not Joined</strong>. You can log a new follow-up below anytime to reopen this enquiry.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Update Follow-Up & Parent Decision Form */}
          <form
            onSubmit={handleLogFollowUp}
            className="lg:col-span-5 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#FDA4AF] space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b border-[#EFEBF5] pb-3">
              <span className="w-8 h-8 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Log Follow-Up Update</h3>
                <p className="text-xs text-slate-500">
                  Record call status, parent decision, reason &amp; date
                </p>
              </div>
            </div>

            {isConverted ? (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2 text-xs text-[#065F46]">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Enquiry Converted to Student Admission
                </p>
                <p>
                  This enquiry has completed its track and been converted into an active student record. View the full history in the timeline.
                </p>
              </div>
            ) : (
              <>
                {/* Call Done Toggle */}
                <div>
                  <FieldLabel label="Call / Contact Status" required />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFuCallDone(true)}
                      className={`min-h-[40px] px-3 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        fuCallDone
                          ? 'bg-[#D1FAE5] border-[#6EE7B7] text-[#047857] shadow-2xs'
                          : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                      }`}
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call Done</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFuCallDone(false);
                        if (!fuReason) {
                          setFuReason('Parent unreachable / call not answered');
                          setFuReasonSelect('Parent unreachable / call not answered');
                        }
                      }}
                      className={`min-h-[40px] px-3 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        !fuCallDone
                          ? 'bg-[#FEF0C7] border-[#FDE047] text-[#92400E] shadow-2xs'
                          : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                      }`}
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>Not Answered</span>
                    </button>
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Follow-Up Date" required />
                    <input
                      type="date"
                      required
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Next Follow-Up Date" />
                    <input
                      type="date"
                      disabled={fuStage === 'Converted' || fuStage === 'Lost'}
                      value={fuStage === 'Converted' || fuStage === 'Lost' ? '' : fuNextDate}
                      onChange={(e) => setFuNextDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>

                {/* Parent Decision & Stage */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Parent Decision" required />
                    <PastelSelect
                      ariaLabel="Parent Decision"
                      value={fuDecision}
                      onChange={(v) => handleDecisionChange(v as EnquiryParentDecision)}
                      options={PARENT_DECISIONS.map((d) => ({value: d, label: d}))}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Updated Stage" required />
                    <PastelSelect
                      ariaLabel="Updated Stage"
                      value={fuStage}
                      onChange={(v) => setFuStage(v as EnquiryStatus)}
                      options={PIPELINE_STATUSES.map((s) => ({value: s, label: s}))}
                    />
                  </div>
                </div>

                {/* Pre-generated Common Reasons Dropdown + Manual Input */}
                <div className="space-y-2.5">
                  <div>
                    <FieldLabel label="Common Reason" required />
                    <PastelSelect
                      ariaLabel="Common Reason"
                      value={fuReasonSelect}
                      onChange={(val) => {
                        setFuReasonSelect(val);
                        if (val === '__custom__') {
                          if (COMMON_REASONS.includes(fuReason)) {
                            setFuReason('');
                          }
                        } else {
                          setFuReason(val);
                        }
                      }}
                      options={[
                        {value: '', label: 'Select a common reason...'},
                        ...COMMON_REASONS.map((reason) => ({value: reason, label: reason})),
                        {value: '__custom__', label: 'Other (Type manually)'},
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Manual Reason / Details" />
                    <input
                      value={fuReason}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFuReason(val);
                        setFuReasonSelect(
                          COMMON_REASONS.includes(val) ? val : val ? '__custom__' : '',
                        );
                      }}
                      placeholder="Or type a custom reason manually..."
                      className={inputClassName}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <FieldLabel label="Conversation / Parent Notes" />
                  <textarea
                    rows={3}
                    value={fuNotes}
                    onChange={(e) => setFuNotes(e.target.value)}
                    placeholder="Write parent feedback, requested shift, fee discussion, or next steps..."
                    className="w-full rounded-2xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
                  />
                </div>

                {fuStage === 'Converted' && (
                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46] flex flex-col gap-2">
                    <p className="font-medium">
                      To enroll <strong>{selectedEnquiry.childName}</strong> as a student and generate an Admission No, click <strong>Convert to Admission</strong>:
                    </p>
                    <button
                      type="button"
                      onClick={() => openConvertModal(selectedEnquiry)}
                      className={primaryButtonClassName}
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Open Admission Form</span>
                    </button>
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingFollowUp}
                    className={`${primaryButtonClassName} w-full sm:w-auto`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{savingFollowUp ? 'Saving Update...' : 'Save Follow-Up Update'}</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Right Column: Follow-Up Timeline */}
          <div className="lg:col-span-7 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC] space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Follow-Up Timeline</h3>
                  <p className="text-xs text-slate-500">
                    Dated history of every call, parent decision, and stage change
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                Latest first
              </span>
            </div>

            <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#EFEBF5]">
              {timelineEntries.map((item, idx) => {
                const isLatest = idx === 0;
                return (
                  <div key={item.id} className="relative">
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-6 top-3 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-2xs ${
                        item.statusAfter === 'Converted'
                          ? 'bg-[#D1FAE5] text-[#047857]'
                          : item.statusAfter === 'Lost'
                            ? 'bg-[#FFE4E8] text-[#BE123C]'
                            : item.callDone
                              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                              : 'bg-[#FEF0C7] text-[#B45309]'
                      }`}
                    >
                      {item.statusAfter === 'Converted' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : item.callDone ? (
                        <PhoneCall className="w-3 h-3" />
                      ) : (
                        <PhoneOff className="w-3 h-3" />
                      )}
                    </span>

                    <div
                      className={`rounded-2xl border p-4 space-y-2.5 ${
                        isLatest
                          ? 'bg-[#FAF8FF]/70 border-[#DDD6FE]'
                          : 'bg-white border-[#EFEBF5]'
                      }`}
                    >
                      {/* Date + Call Status + Stage Badge */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                            <Calendar className="w-3.5 h-3.5 text-[#6D28D9]" />
                            {formatShortDate(item.date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                item.callDone ? 'bg-emerald-500' : 'bg-amber-400'
                              }`}
                            />
                            {item.callDone ? 'Call Done' : 'Not Answered'} ·{' '}
                            <strong className="text-slate-900">{item.parentDecision}</strong>
                          </span>
                        </div>
                        <StatusLabel
                          label={item.statusAfter}
                          tone={getToneForStatus(item.statusAfter)}
                        />
                      </div>

                      {/* Selected / Manual Reason */}
                      <div className="text-xs font-semibold text-slate-800">
                        Reason: <span className="font-medium text-slate-700">{item.reason}</span>
                      </div>

                      {/* Conversation Notes */}
                      {item.notes && (
                        <p className="text-xs text-slate-600 bg-white/90 border border-[#EFEBF5] rounded-xl px-3 py-2 leading-relaxed flex items-start gap-2">
                          <MessageSquareText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{item.notes}</span>
                        </p>
                      )}

                      {/* Footer Meta */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span>Updated by: <strong className="text-slate-700">{item.loggedBy || 'Admissions Desk'}</strong></span>
                        {item.nextFollowUpDate && (
                          <span>
                            Next follow-up planned:{' '}
                            <strong className="text-[#C2410C]">
                              {formatShortDate(item.nextFollowUpDate)}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {convertModal}
      </div>
    );
  }

  // ==========================================================
  // LIST VIEW: CLEAN TABLE VIEW + FILTERS
  // ==========================================================
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="New Admissions"
        title="Enquiries & Admissions"
        subtitle="Open any enquiry to log calls, parent decisions, reasons, and track progress through admission"
        actions={
          <button
            type="button"
            onClick={() => {
              setBranchId(
                effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
              );
              setEnquiryModalOpen(true);
            }}
            className={primaryButtonClassName}
          >
            <Plus className="w-4 h-4" />
            <span>Add Enquiry</span>
          </button>
        }
      />

      {/* Quiet Unified Summary Strip */}
      <div className="luxury-card rounded-3xl px-5 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x divide-[#F2EEF7]">
        <div className="lg:pr-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Open Enquiries
          </p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{summaryStats.openCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {branchScopedEnquiries.length} total recorded
          </p>
        </div>

        <div className="lg:px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Campus Visits
          </p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{summaryStats.tourCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Scheduled school tours</p>
        </div>

        <div className="lg:px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Follow-Ups Due
          </p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{summaryStats.dueFollowUpCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Due today or earlier</p>
        </div>

        <div className="lg:pl-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Admitted
          </p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{summaryStats.convertedCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Converted to students</p>
        </div>
      </div>

      {/* Clean Search & Filter Bar */}
      <div className="luxury-card rounded-3xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="relative md:col-span-6">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search child, parent, phone, class..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        <div className="md:col-span-3">
          <PastelSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as 'ALL' | EnquiryStatus)}
            ariaLabel="Filter by stage"
            options={[
              {value: 'ALL', label: `All Stages (${branchScopedEnquiries.length})`},
              ...countsByStatus.map(({status, count}) => ({
                value: status,
                label: `${status} (${count})`,
              })),
            ]}
          />
        </div>

        <div className="md:col-span-3">
          <PastelSelect
            value={sourceFilter}
            onChange={(val) => setSourceFilter(val as 'ALL' | EnquirySource)}
            ariaLabel="Filter by source"
            options={[
              {value: 'ALL', label: 'All Sources'},
              ...SOURCES.map((src) => ({value: src, label: src})),
            ]}
          />
        </div>
      </div>

      {/* Table / Mobile List */}
      {scopedEnquiries.length === 0 ? (
        <EmptyState
          title="No enquiries found"
          description="Add a new parent enquiry or adjust your search or filter selections above."
        />
      ) : (
        <div className="luxury-card rounded-3xl overflow-hidden">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Child &amp; Class</th>
                  <th className="py-3.5 px-4">Parent &amp; Source</th>
                  <th className="py-3.5 px-4">Next Follow-Up</th>
                  <th className="py-3.5 px-4">Latest Update</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {scopedEnquiries.map((enq) => {
                  const history = enq.followUps || [];
                  const latest = history[history.length - 1];
                  const isClosed = enq.status === 'Converted' || enq.status === 'Lost';
                  const isDue = !isClosed && Boolean(enq.followUpDate) && enq.followUpDate <= TODAY_ISO;
                  return (
                    <tr
                      key={enq.id}
                      onClick={() => openEnquiryDetail(enq.id)}
                      className="cursor-pointer hover:bg-[#FAF8FF]/70 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-2xl border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                              enq.childName,
                            )}`}
                          >
                            {getInitials(enq.childName)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{enq.childName}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {enq.targetClass} · {getBranchName(enq.branchId)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="text-sm font-medium text-slate-800">{enq.parentName}</p>
                        <p className="text-xs text-slate-500">
                          {enq.parentPhone} · {enq.source}
                        </p>
                      </td>

                      <td className="py-3.5 px-4">
                        <p
                          className={`text-xs font-semibold ${
                            isDue ? 'text-[#B45309]' : 'text-slate-800'
                          }`}
                        >
                          {isClosed ? 'Closed' : formatShortDate(enq.followUpDate)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {history.length} update{history.length === 1 ? '' : 's'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 max-w-[270px]">
                        {latest ? (
                          <div className="space-y-0.5">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-800 truncate">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  latest.callDone ? 'bg-emerald-500' : 'bg-amber-400'
                                }`}
                              />
                              <span>
                                {latest.callDone ? 'Call Done' : 'Not Answered'} ·{' '}
                                {latest.parentDecision}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate pl-3.5">
                              {latest.reason}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 truncate">
                            {enq.notes || 'No follow-up logged yet'}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                      </td>

                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {enq.status !== 'Converted' && enq.status !== 'Lost' && (
                            <button
                              type="button"
                              onClick={() => openConvertModal(enq)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/80 px-3 py-1.5 text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Admit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEnquiryDetail(enq.id)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-2xl border border-[#EAE6F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#DDD6FE] hover:bg-[#FAF8FF] hover:text-[#5B21B6] transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Track</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete enquiry for "${enq.childName}"?`)) {
                                deleteEnquiry(enq.id);
                              }
                            }}
                            aria-label={`Delete ${enq.childName}`}
                            className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact List */}
          <div className="md:hidden divide-y divide-[#F2EEF7]">
            {scopedEnquiries.map((enq) => {
              const history = enq.followUps || [];
              const latest = history[history.length - 1];
              const isClosed = enq.status === 'Converted' || enq.status === 'Lost';
              return (
                <div
                  key={enq.id}
                  onClick={() => openEnquiryDetail(enq.id)}
                  className="p-4 space-y-3 cursor-pointer hover:bg-[#FAF8FF]/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                          enq.childName,
                        )}`}
                      >
                        {getInitials(enq.childName)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{enq.childName}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {enq.targetClass} · {getBranchName(enq.branchId)}
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      Parent: <strong className="text-slate-800">{enq.parentName}</strong> ·{' '}
                      {enq.parentPhone} · {enq.source}
                    </p>
                    <p>
                      {isClosed
                        ? 'Enquiry Closed'
                        : `Next Follow-Up: ${formatShortDate(enq.followUpDate)}`}{' '}
                      · {history.length} update{history.length === 1 ? '' : 's'}
                    </p>
                    {latest && (
                      <p className="flex items-center gap-1.5 text-slate-700 pt-0.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            latest.callDone ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                        />
                        <span>
                          {latest.callDone ? 'Call Done' : 'Not Answered'} ·{' '}
                          <strong>{latest.parentDecision}</strong>
                        </span>
                      </p>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEnquiryDetail(enq.id)}
                      className={`${secondaryButtonClassName} flex-1`}
                    >
                      <Eye className="w-4 h-4 text-[#6D28D9]" />
                      <span>View Track &amp; Follow-Ups</span>
                    </button>
                    {enq.status !== 'Converted' && enq.status !== 'Lost' && (
                      <button
                        type="button"
                        onClick={() => openConvertModal(enq)}
                        className={primaryButtonClassName}
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Admit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete enquiry for "${enq.childName}"?`)) {
                          deleteEnquiry(enq.id);
                        }
                      }}
                      aria-label={`Delete ${enq.childName}`}
                      className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* New Enquiry Modal */}
      <Modal
        open={enquiryModalOpen}
        onClose={() => setEnquiryModalOpen(false)}
        title="Add New Enquiry"
        subtitle="Save details of a child interested in joining"
      >
        <form onSubmit={handleSaveEnquiry} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Child Name" required />
              <input
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="Full name"
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Date of Birth" required />
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Class Looking For" required />
              <PastelSelect
                ariaLabel="Class Looking For"
                value={targetClass}
                onChange={(v) => setTargetClass(v as ClassName)}
                options={getDistinctClasses(
                  divisions,
                  role === 'branch_head' ? branchHeadBranchId : branchId,
                  CLASS_NAMES,
                ).map((cls) => ({value: cls, label: cls}))}
              />
            </div>
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : branchId}
                onChange={setBranchId}
                options={branches.map((br) => ({value: br.id, label: br.name}))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Parent Name" required />
              <input
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Parent / Guardian name"
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Parent Phone" required />
              <input
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="How Did They Hear About Us?" />
              <PastelSelect
                ariaLabel="How Did They Hear About Us?"
                value={source}
                onChange={(v) => setSource(v as EnquirySource)}
                options={SOURCES.map((s) => ({value: s, label: s}))}
              />
            </div>
            <div>
              <FieldLabel label="Next Follow-Up Date" />
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Notes" />
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred timing, daycare needs, bus transport request..."
              className="w-full rounded-2xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEnquiryModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Save Enquiry
            </button>
          </div>
        </form>
      </Modal>

      {convertModal}
    </div>
  );
};
