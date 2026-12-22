import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  Baby,
  Building2,
  CheckCircle2,
  MapPin,
  MessageSquareText,
  Phone,
  Plus,
  Send,
} from 'lucide-react';
import {apiPublicGet, apiPublicPost} from '../../../shared/api/client';
import {EnquirySource} from '../../../shared/types/erp';
import {joinFullName} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

interface PublicBranchInfo {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  academicYear: string;
  daycareAvailable: boolean;
}

interface PublicEnquiryFormConfig {
  branches: PublicBranchInfo[];
  classesByBranch: Record<string, string[]>;
  defaultBranchId: string | null;
  requestedBranchUnavailable: boolean;
  academicSessionYear: string;
}

interface PublicEnquiryChildReceipt {
  id: string;
  referenceNo: string;
  childName: string;
  targetClass: string;
}

interface PublicEnquiryReceipt {
  id: string;
  referenceNo: string;
  childName: string;
  targetClass: string;
  children?: PublicEnquiryChildReceipt[];
  branch: {
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
  };
  academicSessionYear: string;
  status: 'New';
  submittedAt: string;
}

const PUBLIC_SOURCES: Array<{value: EnquirySource; label: string}> = [
  {value: 'QR Scan', label: 'Select an option'},
  {value: 'Walk-in', label: 'Passing by / Walk-in'},
  {value: 'Google Maps', label: 'Google Maps'},
  {value: 'Instagram', label: 'Instagram'},
  {value: 'Referral', label: 'Parent / Friend Referral'},
  {value: 'Website', label: 'School Website'},
];

export const PublicEnquiryFormPage: React.FC<{
  initialBranchId?: string | null;
}> = ({initialBranchId}) => {
  const [config, setConfig] = useState<PublicEnquiryFormConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [childFirstName, setChildFirstName] = useState('');
  const [childMiddleName, setChildMiddleName] = useState('');
  const [childSurname, setChildSurname] = useState('');
  const [dob, setDob] = useState('');
  const [branchId, setBranchId] = useState('');
  const [targetClass, setTargetClass] = useState('');
  const [showSecondChild, setShowSecondChild] = useState(false);
  const [secondChildFirstName, setSecondChildFirstName] = useState('');
  const [secondChildMiddleName, setSecondChildMiddleName] = useState('');
  const [secondChildSurname, setSecondChildSurname] = useState('');
  const [secondChildDob, setSecondChildDob] = useState('');
  const [secondChildTargetClass, setSecondChildTargetClass] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentOccupation, setParentOccupation] = useState('');
  const [source, setSource] = useState<EnquirySource>('QR Scan');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PublicEnquiryReceipt | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    const query = initialBranchId
      ? `?branch=${encodeURIComponent(initialBranchId)}`
      : '';
    apiPublicGet<PublicEnquiryFormConfig>(`/public/enquiry-form${query}`)
      .then((res) => {
        if (cancelled) return;
        setConfig(res);
        const pickedBranch =
          res.defaultBranchId || res.branches[0]?.id || '';
        setBranchId(pickedBranch);
        const classList = pickedBranch ? res.classesByBranch[pickedBranch] || [] : [];
        setTargetClass(classList[0] || '');
        setSecondChildTargetClass(classList[0] || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load the enquiry form right now. Please try again.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialBranchId]);

  const selectedBranch = useMemo(
    () => config?.branches.find((b) => b.id === branchId) || null,
    [config, branchId],
  );

  const availableClasses = useMemo(
    () => (branchId && config ? config.classesByBranch[branchId] || [] : []),
    [config, branchId],
  );

  const handleBranchChange = (nextBranchId: string) => {
    setBranchId(nextBranchId);
    const nextClasses = config?.classesByBranch[nextBranchId] || [];
    if (!nextClasses.includes(targetClass)) {
      setTargetClass(nextClasses[0] || '');
    }
    if (!nextClasses.includes(secondChildTargetClass)) {
      setSecondChildTargetClass(nextClasses[0] || '');
    }
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const fullChildName = joinFullName(childFirstName, childMiddleName, childSurname);
    if (!childFirstName.trim() || !childSurname.trim() || fullChildName.length < 2) {
      setSubmitError('Please enter your child’s first name and surname.');
      return;
    }
    if (!dob || dob > todayIso) {
      setSubmitError('Please select a valid date of birth.');
      return;
    }
    if (!branchId) {
      setSubmitError('Please select a campus branch.');
      return;
    }
    if (!targetClass) {
      setSubmitError('Please select the class you are enquiring for.');
      return;
    }

    let secondChildPayload:
      | {childName: string; dob: string; targetClass: string}
      | undefined;
    if (showSecondChild) {
      const fullSecondChildName = joinFullName(
        secondChildFirstName,
        secondChildMiddleName,
        secondChildSurname,
      );
      if (
        !secondChildFirstName.trim() ||
        !secondChildSurname.trim() ||
        fullSecondChildName.length < 2
      ) {
        setSubmitError('Please enter the 2nd child’s first name and surname.');
        return;
      }
      if (!secondChildDob || secondChildDob > todayIso) {
        setSubmitError('Please select a valid date of birth for the 2nd child.');
        return;
      }
      if (!secondChildTargetClass) {
        setSubmitError('Please select the class for the 2nd child.');
        return;
      }
      secondChildPayload = {
        childName: fullSecondChildName,
        dob: secondChildDob,
        targetClass: secondChildTargetClass,
      };
    }

    if (parentName.trim().length < 2) {
      setSubmitError('Please enter the parent or guardian name.');
      return;
    }
    const phoneDigits = parentPhone.replace(/\D/g, '');
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setSubmitError('Please enter a valid mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiPublicPost<PublicEnquiryReceipt>('/public/enquiries', {
        childName: fullChildName,
        dob,
        targetClass,
        branchId,
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        parentOccupation: parentOccupation.trim(),
        source,
        notes: notes.trim(),
        ...(secondChildPayload ? {secondChild: secondChildPayload} : {}),
      });
      setReceipt(created);
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not submit your enquiry. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAnotherChild = () => {
    setChildFirstName('');
    setChildMiddleName('');
    setChildSurname('');
    setDob('');
    setShowSecondChild(false);
    setSecondChildFirstName('');
    setSecondChildMiddleName('');
    setSecondChildSurname('');
    setSecondChildDob('');
    setNotes('');
    setSubmitError(null);
    setReceipt(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-3 py-6 flex items-center justify-center">
        <div className="w-full max-w-[460px] rounded-2xl border border-[#DDD6FE] bg-white p-7 shadow-sm text-center space-y-2.5">
          <div className="h-9 w-9 mx-auto rounded-full border-2 border-[#DDD6FE] border-t-[#6D28D9] animate-spin" />
          <p className="text-sm font-bold text-slate-900">Loading Enquiry Form...</p>
          <p className="text-xs text-slate-500">Sanskar Pre-school &amp; Daycare</p>
        </div>
      </div>
    );
  }

  if (loadError || !config || config.branches.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-3 py-6 flex items-center justify-center">
        <div className="w-full max-w-[460px] rounded-2xl border border-[#FECDD6] bg-white overflow-hidden shadow-sm">
          <div className="h-[5px] w-full pastel-ribbon" />
          <div className="p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] text-[#BE123C] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="text-base font-bold text-slate-900">Enquiry Form Unavailable</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {loadError || 'No active campus branches are available right now. Please contact the school office directly.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Success confirmation state after parent submits
  if (receipt) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-3 py-6 flex items-center justify-center">
        <div className="w-full max-w-[480px] rounded-3xl border border-[#A7F3D0] bg-white overflow-hidden shadow-[0_18px_46px_-18px_rgba(4,120,87,0.18)]">
          <div className="h-[6px] w-full pastel-ribbon" />
          <div className="p-6 sm:p-7 space-y-5 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-slate-900">Enquiry Submitted!</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Thank you for visiting Sanskar Pre-school &amp; Daycare. Your enquiry is now with
                our admissions desk—please meet our counsellor at reception and our team will assist
                you right away.
              </p>
            </div>

            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-4 text-left space-y-2.5 text-xs">
              {receipt.children && receipt.children.length > 1 ? (
                <div className="space-y-2 pb-2 border-b border-[#EFEBF5]">
                  {receipt.children.map((child, idx) => (
                    <div
                      key={child.id}
                      className="rounded-xl bg-white border border-[#EFEBF5] px-3 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Child {idx + 1}
                        </span>
                        <span className="font-bold text-[#6D28D9] tabular-nums">
                          {child.referenceNo}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{child.childName}</span>
                        <span className="text-slate-600">{child.targetClass}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFEBF5]">
                    <span className="text-slate-500">Reference No.</span>
                    <span className="font-bold text-[#6D28D9] tabular-nums">
                      {receipt.referenceNo}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Child Name</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {receipt.childName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Class</span>
                    <span className="font-semibold text-slate-900">{receipt.targetClass}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Campus</span>
                <span className="font-semibold text-slate-900 text-right">
                  {receipt.branch.name}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Session</span>
                <span className="font-semibold text-slate-900">
                  {receipt.academicSessionYear}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 text-left text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900 flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                <span>{receipt.branch.address}</span>
              </p>
              {receipt.branch.phone && (
                <p className="font-semibold text-[#1D4ED8] flex items-center gap-1.5 tabular-nums">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <a href={`tel:${receipt.branch.phone}`} className="hover:underline">
                    {receipt.branch.phone}
                  </a>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleSubmitAnotherChild}
              className={`${secondaryButtonClassName} w-full`}
            >
              <Plus className="w-4 h-4 text-[#6D28D9]" />
              <span>Submit Another Enquiry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] px-2.5 py-4 sm:py-6 flex justify-center items-start">
      <div className="w-full max-w-[540px] mx-auto rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_18px_46px_-18px_rgba(30,27,75,0.16)] overflow-hidden">
        <div className="h-[6px] w-full pastel-ribbon" />

        {/* School Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#FFF5F7] via-[#FAF8FF] to-[#EFFBF6] border-b border-[#EFEBF5] space-y-2.5">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Sanskar Pre-school and Daycare"
              className="h-12 w-auto object-contain shrink-0 mix-blend-multiply"
            />
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-[#BE123C]">
                <MessageSquareText className="w-3 h-3" />
                <span>Welcome · Visitor Enquiry Form</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 leading-tight">
                Sanskar Pre-school &amp; Daycare
              </h1>
              <p className="text-[11px] font-medium text-slate-600">
                Session <strong className="text-slate-900">{config.academicSessionYear}</strong>
                {selectedBranch ? ` · ${selectedBranch.name}` : ''}
              </p>
            </div>
          </div>

          {selectedBranch && (
            <div className="pt-2 border-t border-[#EFEBF5]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-700">
              <p className="flex items-start gap-1.5 leading-snug">
                <MapPin className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                <span>{selectedBranch.address}</span>
              </p>
              {selectedBranch.phone && (
                <a
                  href={`tel:${selectedBranch.phone}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline shrink-0 tabular-nums"
                >
                  <Phone className="w-3 h-3 shrink-0" />
                  <span>{selectedBranch.phone}</span>
                </a>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          {config.requestedBranchUnavailable && (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2.5 text-xs text-[#92400E] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
              <span>
                The campus linked in this QR code is currently unavailable. Please select an active
                campus below.
              </span>
            </div>
          )}

          {/* Section 1: Child & Campus Details */}
          <section className="rounded-2xl border border-[#FECDD6] overflow-hidden">
            <div className="bg-[#FFF1F3] border-b border-[#FECDD6] px-4 py-2.5 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-white text-[#BE123C] flex items-center justify-center shrink-0">
                <Baby className="w-4 h-4" />
              </span>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">Child &amp; Class Details</h2>
            </div>

            <div className="bg-[#FCFBFE] p-4 space-y-3.5">
              <div
                className={
                  showSecondChild
                    ? 'rounded-xl border border-[#EFEBF5] bg-white p-3.5 space-y-3'
                    : 'space-y-3.5'
                }
              >
                {showSecondChild && (
                  <p className="text-[11px] font-bold text-slate-500">
                    Child 1 (Primary Applicant)
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <FieldLabel label="First Name" required />
                    <input
                      type="text"
                      required
                      value={childFirstName}
                      onChange={(e) => setChildFirstName(e.target.value)}
                      placeholder="Child first name"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Middle Name" />
                    <input
                      type="text"
                      value={childMiddleName}
                      onChange={(e) => setChildMiddleName(e.target.value)}
                      placeholder="Optional"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Surname" required />
                    <input
                      type="text"
                      required
                      value={childSurname}
                      onChange={(e) => setChildSurname(e.target.value)}
                      placeholder="Surname"
                      className={inputClassName}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Date of Birth" required />
                    <input
                      type="date"
                      required
                      max={todayIso}
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label={showSecondChild ? 'Class (Child 1)' : 'Class Looking For'} required />
                    <PastelSelect
                      ariaLabel="Class Looking For"
                      value={targetClass}
                      onChange={setTargetClass}
                      placeholder="Select Class"
                      options={availableClasses.map((cls) => ({value: cls, label: cls}))}
                    />
                  </div>
                </div>
              </div>

              {!showSecondChild && (
                <button
                  type="button"
                  onClick={() => {
                    setSecondChildFirstName('');
                    setSecondChildMiddleName('');
                    setSecondChildSurname(childSurname);
                    setSecondChildDob(dob);
                    setSecondChildTargetClass(targetClass || availableClasses[0] || '');
                    setShowSecondChild(true);
                  }}
                  className="w-full h-9 rounded-xl border border-dashed border-[#FDA4AF] bg-white/75 hover:bg-white text-xs font-semibold text-[#BE123C] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add 2nd Child Details (Optional)</span>
                </button>
              )}

              {showSecondChild && (
                <div className="rounded-xl border border-[#FECDD6] bg-white/90 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-[#BE123C]">
                      Child 2 (Optional Sibling / Twin)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSecondChild(false);
                        setSecondChildFirstName('');
                        setSecondChildMiddleName('');
                        setSecondChildSurname('');
                        setSecondChildDob('');
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-[#BE123C] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <FieldLabel label="First Name" required />
                      <input
                        type="text"
                        required
                        value={secondChildFirstName}
                        onChange={(e) => setSecondChildFirstName(e.target.value)}
                        placeholder="Child first name"
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Middle Name" />
                      <input
                        type="text"
                        value={secondChildMiddleName}
                        onChange={(e) => setSecondChildMiddleName(e.target.value)}
                        placeholder="Optional"
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Surname" required />
                      <input
                        type="text"
                        required
                        value={secondChildSurname}
                        onChange={(e) => setSecondChildSurname(e.target.value)}
                        placeholder="Surname"
                        className={inputClassName}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <FieldLabel label="Date of Birth" required />
                      <input
                        type="date"
                        required
                        max={todayIso}
                        value={secondChildDob}
                        onChange={(e) => setSecondChildDob(e.target.value)}
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Class (Child 2)" required />
                      <PastelSelect
                        ariaLabel="2nd Child Class"
                        value={secondChildTargetClass}
                        onChange={setSecondChildTargetClass}
                        placeholder="Select Class"
                        options={availableClasses.map((cls) => ({value: cls, label: cls}))}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <FieldLabel label="Campus Branch" required />
                <PastelSelect
                  ariaLabel="Campus Branch"
                  value={branchId}
                  onChange={handleBranchChange}
                  disabled={config.branches.length === 1}
                  icon={Building2}
                  options={config.branches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.code})`,
                  }))}
                />
              </div>
            </div>
          </section>

          {/* Section 2: Parent Details */}
          <section className="rounded-2xl border border-[#DDD6FE] overflow-hidden">
            <div className="bg-[#F5F3FF] border-b border-[#DDD6FE] px-4 py-2.5 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-white text-[#6D28D9] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </span>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">Parent Details</h2>
            </div>

            <div className="bg-[#FAF9FC] p-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Parent / Guardian Name" required />
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Your full name"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Mobile Number" required />
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Occupation (Optional)" />
                <input
                  type="text"
                  value={parentOccupation}
                  onChange={(e) => setParentOccupation(e.target.value)}
                  placeholder="e.g. Engineer, Business, Doctor"
                  className={inputClassName}
                />
              </div>
            </div>
          </section>

          {/* Section 3: Additional Details */}
          <section className="rounded-2xl border border-[#BFDBFE] overflow-hidden">
            <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 py-2.5 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-white text-[#1D4ED8] flex items-center justify-center shrink-0">
                <MessageSquareText className="w-4 h-4" />
              </span>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">Additional Information</h2>
            </div>

            <div className="bg-[#F8FAFC] p-4 space-y-3.5">
              <div>
                <FieldLabel label="How Did You Hear About Us? (Optional)" />
                <PastelSelect
                  ariaLabel="How Did You Hear About Us?"
                  value={source}
                  onChange={(v) => setSource(v as EnquirySource)}
                  options={PUBLIC_SOURCES}
                />
              </div>
              <div>
                <FieldLabel label="Questions / Requirements (Optional)" />
                <textarea
                  rows={3}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred batch timing, daycare requirement, transport need, or questions for our counsellor..."
                  className="w-full rounded-lg border border-[#E5E0EE] bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
                />
              </div>
            </div>
          </section>

          {submitError && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`${primaryButtonClassName} w-full min-h-[44px] text-sm disabled:opacity-60`}
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting Enquiry...' : 'Submit Enquiry'}</span>
          </button>

          <p className="text-center text-[11px] text-slate-500">
            Fields marked <span className="text-[#BE123C] font-bold">*</span> are required · Your
            details go straight to our reception enquiry list.
          </p>
        </form>
      </div>
    </div>
  );
};
