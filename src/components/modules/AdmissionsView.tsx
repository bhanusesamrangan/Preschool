import React, {useMemo, useState} from 'react';
import {Calendar, CheckCircle2, Phone, Plus, UserCheck} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  Enquiry,
  EnquirySource,
  EnquiryStatus,
} from '../../types/erp';
import {formatShortDate} from '../../lib/formatters';
import {
  EmptyState,
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

const PIPELINE_STATUSES: EnquiryStatus[] = ['New', 'Tour Scheduled', 'Follow-Up', 'Converted', 'Lost'];
const SOURCES: EnquirySource[] = ['Walk-in', 'Website', 'Referral', 'Instagram', 'Google Maps'];

export const AdmissionsView: React.FC = () => {
  const {
    selectedBranchId,
    branches,
    enquiries,
    feeStructures,
    getBranchName,
    addEnquiry,
    updateEnquiryStatus,
    addStudent,
  } = useERP();

  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [convertingEnquiry, setConvertingEnquiry] = useState<Enquiry | null>(null);

  // Enquiry form state
  const [childName, setChildName] = useState('');
  const [dob, setDob] = useState('2022-06-15');
  const [targetClass, setTargetClass] = useState<ClassName>('Playgroup');
  const [branchId, setBranchId] = useState(
    selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId,
  );
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [source, setSource] = useState<EnquirySource>('Walk-in');
  const [followUpDate, setFollowUpDate] = useState('2026-12-10');
  const [notes, setNotes] = useState('');

  // Admission conversion form state (pre-filled on one-click convert)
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
          (selectedBranchId === 'ALL' || e.branchId === selectedBranchId) &&
          (statusFilter === 'ALL' || e.status === statusFilter),
      ),
    [enquiries, selectedBranchId, statusFilter],
  );

  const openConvertModal = (enq: Enquiry) => {
    const fs = feeStructures.find(
      (f) => f.branchId === enq.branchId && f.className === enq.targetClass,
    );
    const totalFee = fs
      ? fs.admissionFee + fs.tuitionFee + fs.termFee + fs.daycareFee + fs.kitActivityFee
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
      branchId,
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
    const base = enquiries.filter((e) => selectedBranchId === 'ALL' || e.branchId === selectedBranchId);
    return PIPELINE_STATUSES.map((st) => ({
      status: st,
      count: base.filter((e) => e.status === st).length,
    }));
  }, [enquiries, selectedBranchId]);

  return (
    <div>
      <PageHeader
        title="Admissions & Enquiry CRM"
        subtitle="Capture prospective parent leads, schedule campus tours, and convert enquiries in one click"
        actions={
          <button
            type="button"
            onClick={() => {
              setBranchId(selectedBranchId === 'ALL' ? branches[0]?.id || 'br-main' : selectedBranchId);
              setEnquiryModalOpen(true);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Capture Enquiry</span>
          </button>
        }
      />

      {/* Status Pipeline Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
            statusFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Leads ({enquiries.filter((e) => selectedBranchId === 'ALL' || e.branchId === selectedBranchId).length})
        </button>
        {countsByStatus.map(({status, count}) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === status
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {status} ({count})
          </button>
        ))}
      </div>

      {scopedEnquiries.length === 0 ? (
        <EmptyState
          title="No enquiries match this filter"
          description="Capture a new prospective parent enquiry or select a different pipeline stage."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedEnquiries.map((enq) => (
            <div
              key={enq.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900 truncate">{enq.childName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Target: <strong className="text-slate-700">{enq.targetClass}</strong> ·{' '}
                      {getBranchName(enq.branchId)}
                    </p>
                  </div>
                  <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {enq.parentName} · <span className="font-mono">{enq.parentPhone}</span>
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Follow-up: <strong className="text-slate-800">{formatShortDate(enq.followUpDate)}</strong> · Source: {enq.source}
                    </span>
                  </p>
                </div>

                {enq.notes && (
                  <p className="mt-3 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 leading-relaxed">
                    {enq.notes}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <select
                  aria-label={`Pipeline status for ${enq.childName}`}
                  value={enq.status}
                  onChange={(e) => updateEnquiryStatus(enq.id, e.target.value as EnquiryStatus)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-600"
                >
                  {PIPELINE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                {enq.status !== 'Converted' && enq.status !== 'Lost' ? (
                  <button
                    type="button"
                    onClick={() => openConvertModal(enq)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Convert to Admission</span>
                  </button>
                ) : enq.status === 'Converted' ? (
                  <span className="min-h-[44px] inline-flex items-center justify-center gap-1 text-xs font-medium text-emerald-700 px-3">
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
        title="Capture New Enquiry"
        subtitle="Add a prospective child to the admissions CRM pipeline"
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
              <FieldLabel label="Target Class" required />
              <select
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value as ClassName)}
                className={selectClassName}
              >
                {CLASS_NAMES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Preferred Branch" required />
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className={selectClassName}
              >
                {branches.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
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
              <FieldLabel label="Enquiry Source" />
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as EnquirySource)}
                className={selectClassName}
              >
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Follow-Up Reminder Date" />
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Counsellor Notes" />
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shift preference, daycare requirement, transport request..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEnquiryModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Save Enquiry
            </button>
          </div>
        </form>
      </Modal>

      {/* One-Click Convert to Admission Modal */}
      <Modal
        open={!!convertingEnquiry}
        onClose={() => setConvertingEnquiry(null)}
        title="Convert Enquiry to Student Admission"
        subtitle={
          convertingEnquiry
            ? `Pre-filled from enquiry for ${convertingEnquiry.childName} (${convertingEnquiry.targetClass} · ${getBranchName(convertingEnquiry.branchId)})`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {convertingEnquiry && (
          <form onSubmit={handleConfirmAdmission} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-slate-500 block">Child</span>
                <strong className="text-slate-900">{convertingEnquiry.childName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Class</span>
                <strong className="text-slate-900">{convertingEnquiry.targetClass}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Branch</span>
                <strong className="text-slate-900">{getBranchName(convertingEnquiry.branchId)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Parent Phone</span>
                <strong className="font-mono text-slate-900">{convertingEnquiry.parentPhone}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabel label="Assign Division" required />
                <select
                  value={admDivision}
                  onChange={(e) => setAdmDivision(e.target.value as DivisionName)}
                  className={selectClassName}
                >
                  {DIVISION_NAMES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel label="Gender" />
                <select
                  value={admGender}
                  onChange={(e) => setAdmGender(e.target.value as 'Female' | 'Male' | 'Other')}
                  className={selectClassName}
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <FieldLabel label="Class-Wise Annual Fee (₹)" required />
                <input
                  type="number"
                  value={admFee}
                  onChange={(e) => setAdmFee(e.target.value)}
                  required
                  className={`${inputClassName} font-mono`}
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
              <FieldLabel label="Residential Address" />
              <input
                value={admAddress}
                onChange={(e) => setAdmAddress(e.target.value)}
                placeholder="Flat, Society, Locality"
                className={inputClassName}
              />
            </div>

            <div>
              <FieldLabel label="Medical / Allergy Notes" />
              <input
                value={admMedical}
                onChange={(e) => setAdmMedical(e.target.value)}
                className={inputClassName}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div>
                <FieldLabel label="Authorized Pickup Person" required />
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
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Confirm Student Admission
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
