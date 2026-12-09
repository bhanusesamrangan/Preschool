import React, {useMemo, useState} from 'react';
import {Calendar, CheckCircle2, Phone, Plus, UserCheck} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  Enquiry,
  EnquirySource,
  EnquiryStatus,
} from '../../../shared/types/erp';
import {formatShortDate} from '../../../shared/utils/formatters';
import {
  EmptyState,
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

const PIPELINE_STATUSES: EnquiryStatus[] = [
  'New',
  'Tour Scheduled',
  'Follow-Up',
  'Converted',
  'Lost',
];
const SOURCES: EnquirySource[] = ['Walk-in', 'Website', 'Referral', 'Instagram', 'Google Maps'];

const STAGE_ACTIVE_PILLS: Record<EnquiryStatus, string> = {
  New: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
  'Tour Scheduled': 'bg-[#EDE9FE] text-[#5B21B6] border-[#C4B5FD]',
  'Follow-Up': 'bg-[#FEF0C7] text-[#92400E] border-[#FDE047]',
  Converted: 'bg-[#D1FAE5] text-[#065F46] border-[#86EFAC]',
  Lost: 'bg-[#FFE4E8] text-[#9F1239] border-[#FDA4AF]',
};

const CARD_ACCENTS: Record<EnquiryStatus, string> = {
  New: 'border-t-[3px] border-t-[#93C5FD]',
  'Tour Scheduled': 'border-t-[3px] border-t-[#C4B5FD]',
  'Follow-Up': 'border-t-[3px] border-t-[#FDE047]',
  Converted: 'border-t-[3px] border-t-[#86EFAC]',
  Lost: 'border-t-[3px] border-t-[#FDA4AF]',
};

export const AdmissionsView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    enquiries,
    feeStructures,
    getBranchName,
    addEnquiry,
    updateEnquiryStatus,
    addStudent,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [convertingEnquiry, setConvertingEnquiry] = useState<Enquiry | null>(null);

  const [childName, setChildName] = useState('');
  const [dob, setDob] = useState('2022-06-15');
  const [targetClass, setTargetClass] = useState<ClassName>('Playgroup');
  const [branchId, setBranchId] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [source, setSource] = useState<EnquirySource>('Walk-in');
  const [followUpDate, setFollowUpDate] = useState('2026-12-10');
  const [notes, setNotes] = useState('');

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

  const scopedEnquiries = useMemo(
    () =>
      enquiries.filter(
        (e) =>
          (effectiveBranch === 'ALL' || e.branchId === effectiveBranch) &&
          (statusFilter === 'ALL' || e.status === statusFilter),
      ),
    [enquiries, effectiveBranch, statusFilter],
  );

  const openConvertModal = (enq: Enquiry) => {
    const fs = feeStructures.find(
      (f) => f.branchId === enq.branchId && f.className === enq.targetClass,
    );
    const totalFee = fs
      ? fs.admissionFee + fs.tuitionFee + fs.termFee + fs.kitActivityFee
      : 54000;
    setConvertingEnquiry(enq);
    setAdmDivision('Division A');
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

  const countsByStatus = useMemo(() => {
    const base = enquiries.filter(
      (e) => effectiveBranch === 'ALL' || e.branchId === effectiveBranch,
    );
    return PIPELINE_STATUSES.map((st) => ({
      status: st,
      count: base.filter((e) => e.status === st).length,
    }));
  }, [enquiries, effectiveBranch]);

  return (
    <div>
      <PageHeader
        eyebrow="New Admissions"
        title="Enquiries & Admissions"
        subtitle="Save parent enquiries, schedule school visits, and confirm student admissions in one click"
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

      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
            statusFilter === 'ALL'
              ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
              : 'bg-white text-slate-700 border-[#EAE6F0] hover:bg-[#FAF8FF]'
          }`}
        >
          All Enquiries (
          {
            enquiries.filter((e) => effectiveBranch === 'ALL' || e.branchId === effectiveBranch)
              .length
          }
          )
        </button>
        {countsByStatus.map(({status, count}) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
              statusFilter === status
                ? STAGE_ACTIVE_PILLS[status]
                : 'bg-white text-slate-700 border-[#EAE6F0] hover:bg-[#FAF8FF]'
            }`}
          >
            {status} ({count})
          </button>
        ))}
      </div>

      {scopedEnquiries.length === 0 ? (
        <EmptyState
          title="No enquiries found"
          description="Add a new parent enquiry or choose a different filter above."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedEnquiries.map((enq) => (
            <div
              key={enq.id}
              className={`luxury-card luxury-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4 ${CARD_ACCENTS[enq.status]}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{enq.childName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Class: <strong className="text-slate-800">{enq.targetClass}</strong> ·{' '}
                      {getBranchName(enq.branchId)}
                    </p>
                  </div>
                  <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                    <span>
                      {enq.parentName} · <span className="font-semibold">{enq.parentPhone}</span>
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                    <span>
                      Follow-up:{' '}
                      <strong className="text-slate-800">
                        {formatShortDate(enq.followUpDate)}
                      </strong>{' '}
                      · Via: {enq.source}
                    </span>
                  </p>
                </div>

                {enq.notes && (
                  <p className="mt-3 text-xs text-slate-600 bg-[#FAF8FF] border border-[#EAE6F0] rounded-2xl p-3 leading-relaxed">
                    {enq.notes}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#F2EEF7] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <PastelSelect
                    ariaLabel={`Status for ${enq.childName}`}
                    value={enq.status}
                    onChange={(v) => updateEnquiryStatus(enq.id, v as EnquiryStatus)}
                    size="sm"
                    options={PIPELINE_STATUSES.map((st) => ({value: st, label: st}))}
                  />
                </div>

                {enq.status !== 'Converted' && enq.status !== 'Lost' ? (
                  <button
                    type="button"
                    onClick={() => openConvertModal(enq)}
                    className={primaryButtonClassName}
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Admit Child</span>
                  </button>
                ) : enq.status === 'Converted' ? (
                  <span className="min-h-[38px] inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-3.5 py-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Admitted
                  </span>
                ) : null}
              </div>
            </div>
          ))}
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
                options={CLASS_NAMES.map((cls) => ({value: cls, label: cls}))}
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

      {/* One-Click Convert to Admission Modal */}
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
                  options={DIVISION_NAMES.map((d) => ({value: d, label: d}))}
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
    </div>
  );
};
