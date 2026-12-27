import React, { useEffect, useState } from 'react';
import { Briefcase, Mail, MapPin, Phone, Plus, Trash2, User, Users } from 'lucide-react';
import { resolveStorageUrl } from '../../../shared/api/client';
import { useERP } from '../../../shared/context/ERPContext';
import { Student } from '../../../shared/types/erp';
import { ProfilePhotoPicker } from '../../../shared/components/ProfilePhotoPicker';
import {
  FieldLabel,
  inputClassName,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

type ParentRelationOption = 'Father' | 'Mother' | 'Guardian' | '';

const RELATION_OPTIONS: Array<{ value: ParentRelationOption; label: string }> = [
  { value: '', label: 'Select relation' },
  { value: 'Father', label: 'Father' },
  { value: 'Mother', label: 'Mother' },
  { value: 'Guardian', label: 'Guardian' },
];

export interface ParentProfileEditorModalProps {
  open: boolean;
  onClose: () => void;
  student: Student | null;
  initialExpandSecondParent?: boolean;
}

export function hasSecondaryParentDetails(student: Student): boolean {
  return Boolean(
    student.secondaryParentName?.trim() ||
      student.secondaryParentPhone?.trim() ||
      student.secondaryParentEmail?.trim() ||
      student.secondaryParentOccupation?.trim() ||
      student.secondaryParentPhotoUrl?.trim(),
  );
}

export const ParentProfileEditorModal: React.FC<ParentProfileEditorModalProps> = ({
  open,
  onClose,
  student,
  initialExpandSecondParent = false,
}) => {
  const { updateParentProfile } = useERP();

  const [showSecondParent, setShowSecondParent] = useState(false);

  const [primaryName, setPrimaryName] = useState('');
  const [primaryRelation, setPrimaryRelation] = useState<ParentRelationOption>('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [primaryOccupation, setPrimaryOccupation] = useState('');
  const [primaryPhoto, setPrimaryPhoto] = useState<string | null>(null);
  const [primaryPhotoDirty, setPrimaryPhotoDirty] = useState(false);
  const [primaryPhotoError, setPrimaryPhotoError] = useState<string | null>(null);

  const [secondaryName, setSecondaryName] = useState('');
  const [secondaryRelation, setSecondaryRelation] = useState<ParentRelationOption>('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [secondaryEmail, setSecondaryEmail] = useState('');
  const [secondaryOccupation, setSecondaryOccupation] = useState('');
  const [secondaryPhoto, setSecondaryPhoto] = useState<string | null>(null);
  const [secondaryPhotoDirty, setSecondaryPhotoDirty] = useState(false);
  const [secondaryPhotoError, setSecondaryPhotoError] = useState<string | null>(null);

  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !student) return;
    setShowSecondParent(
      hasSecondaryParentDetails(student) || Boolean(initialExpandSecondParent),
    );

    setPrimaryName(student.parentName || '');
    setPrimaryRelation((student.parentRelation as ParentRelationOption) || '');
    setPrimaryPhone(student.parentPhone || '');
    setPrimaryEmail(student.parentEmail || '');
    setPrimaryOccupation(student.parentOccupation || '');
    setPrimaryPhoto(
      student.parentPhotoUrl ? resolveStorageUrl(student.parentPhotoUrl) || null : null,
    );
    setPrimaryPhotoDirty(false);
    setPrimaryPhotoError(null);

    setSecondaryName(student.secondaryParentName || '');
    setSecondaryRelation((student.secondaryParentRelation as ParentRelationOption) || '');
    setSecondaryPhone(student.secondaryParentPhone || '');
    setSecondaryEmail(student.secondaryParentEmail || '');
    setSecondaryOccupation(student.secondaryParentOccupation || '');
    setSecondaryPhoto(
      student.secondaryParentPhotoUrl
        ? resolveStorageUrl(student.secondaryParentPhotoUrl) || null
        : null,
    );
    setSecondaryPhotoDirty(false);
    setSecondaryPhotoError(null);

    setAddress(student.address || '');
    setFormError(null);
  }, [open, student, initialExpandSecondParent]);

  if (!student) return null;

  const hadSecondary = hasSecondaryParentDetails(student);

  const handleRemoveSecondParent = () => {
    setShowSecondParent(false);
    setSecondaryName('');
    setSecondaryRelation('');
    setSecondaryPhone('');
    setSecondaryEmail('');
    setSecondaryOccupation('');
    setSecondaryPhoto(null);
    setSecondaryPhotoDirty(true);
    setSecondaryPhotoError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (primaryName.trim().length < 2) {
      setFormError('Primary parent / guardian name is required.');
      return;
    }
    if (primaryPhone.trim().length < 5) {
      setFormError('Primary parent / guardian mobile number is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primaryEmail.trim())) {
      setFormError('Please enter a valid primary parent email address.');
      return;
    }
    if (showSecondParent) {
      if (secondaryName.trim().length < 2) {
        setFormError('Please enter the second parent name or remove the second parent card.');
        return;
      }
      if (secondaryPhone.trim().length < 5) {
        setFormError('Second parent mobile number is required.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondaryEmail.trim())) {
        setFormError('Please enter a valid second parent email address.');
        return;
      }
    }

    const parentMode: 'single' | 'both' = showSecondParent ? 'both' : 'single';
    setSaving(true);
    try {
      await updateParentProfile(student.id, {
        parentMode,
        parentName: primaryName.trim(),
        parentRelation: primaryRelation,
        parentPhone: primaryPhone.trim(),
        parentEmail: primaryEmail.trim(),
        parentOccupation: primaryOccupation.trim(),
        parentPhotoDataUrl: primaryPhotoDirty ? primaryPhoto : undefined,
        secondaryParentName: showSecondParent ? secondaryName.trim() : '',
        secondaryParentRelation: showSecondParent ? secondaryRelation : '',
        secondaryParentPhone: showSecondParent ? secondaryPhone.trim() : '',
        secondaryParentEmail: showSecondParent ? secondaryEmail.trim() : '',
        secondaryParentOccupation:
          showSecondParent ? secondaryOccupation.trim() : '',
        secondaryParentPhotoDataUrl: showSecondParent
          ? secondaryPhotoDirty
            ? secondaryPhoto
            : undefined
          : null,
        address: address.trim(),
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save parent profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Parent Profile"
      subtitle={`Manage guardian details & photos for ${student.name} (${student.admissionNo})`}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
            {formError}
          </div>
        )}

        {/* Primary Parent Card */}
        <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] border border-[#E9D5FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
              <User className="w-3 h-3" />
              <span>{showSecondParent ? 'Parent 1 · Primary Contact' : 'Parent / Guardian'}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-4 items-start">
            <div className="flex justify-center sm:justify-start">
              <ProfilePhotoPicker
                idPrefix={`parent-primary-photo-${student.id}`}
                avatarKey={primaryName || `primary-${student.id}`}
                displayName={primaryName || 'Primary Parent'}
                photoUrl={primaryPhoto}
                error={primaryPhotoError}
                folder="profiles"
                variant="portrait-slot"
                uploadImmediately={false}
                onChangePhoto={(next) => {
                  setPrimaryPhoto(next);
                  setPrimaryPhotoDirty(true);
                }}
                onError={setPrimaryPhotoError}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel label="Full Name" required />
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={primaryName}
                    onChange={(e) => setPrimaryName(e.target.value)}
                    placeholder="Enter parent / guardian name"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Relation" />
                <PastelSelect
                  value={primaryRelation}
                  onChange={(val) => setPrimaryRelation(val as ParentRelationOption)}
                  options={RELATION_OPTIONS}
                  placeholder="Select relation"
                />
              </div>

              <div>
                <FieldLabel label="Occupation" />
                <div className="relative">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={primaryOccupation}
                    onChange={(e) => setPrimaryOccupation(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Mobile Number" required />
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    data-no-autocase="true"
                    required
                    value={primaryPhone}
                    onChange={(e) => setPrimaryPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Email Address" required />
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    data-no-autocase="true"
                    required
                    value={primaryEmail}
                    onChange={(e) => setPrimaryEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Secondary Parent Card or Add Parent Button */}
        {showSecondParent ? (
          <div className="rounded-2xl border border-[#DCEFE6] bg-gradient-to-br from-[#FCFDFD] via-white to-[#F2FBF7] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                <Users className="w-3 h-3" />
                <span>Parent 2 · Secondary Contact</span>
              </span>
              <button
                type="button"
                onClick={handleRemoveSecondParent}
                className="min-h-[30px] px-2.5 py-1 rounded-xl border border-[#FECDD6] bg-white text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFF1F3] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-4 items-start">
              <div className="flex justify-center sm:justify-start">
                <ProfilePhotoPicker
                  idPrefix={`parent-secondary-photo-${student.id}`}
                  avatarKey={secondaryName || `secondary-${student.id}`}
                  displayName={secondaryName || 'Second Parent'}
                  photoUrl={secondaryPhoto}
                  error={secondaryPhotoError}
                  folder="profiles"
                  variant="portrait-slot"
                  uploadImmediately={false}
                  onChangePhoto={(next) => {
                    setSecondaryPhoto(next);
                    setSecondaryPhotoDirty(true);
                  }}
                  onError={setSecondaryPhotoError}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <FieldLabel label="Full Name" required />
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={secondaryName}
                      onChange={(e) => setSecondaryName(e.target.value)}
                      placeholder="Enter second parent name"
                      className={`${inputClassName} pl-9`}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel label="Relation" />
                  <PastelSelect
                    value={secondaryRelation}
                    onChange={(val) => setSecondaryRelation(val as ParentRelationOption)}
                    options={RELATION_OPTIONS}
                    placeholder="Select relation"
                  />
                </div>

                <div>
                  <FieldLabel label="Occupation" />
                  <div className="relative">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={secondaryOccupation}
                      onChange={(e) => setSecondaryOccupation(e.target.value)}
                      placeholder="e.g. Teacher / Doctor"
                      className={`${inputClassName} pl-9`}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel label="Mobile Number" required />
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      data-no-autocase="true"
                      required
                      value={secondaryPhone}
                      onChange={(e) => setSecondaryPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className={`${inputClassName} pl-9`}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel label="Email Address" required />
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      data-no-autocase="true"
                      required
                      value={secondaryEmail}
                      onChange={(e) => setSecondaryEmail(e.target.value)}
                      placeholder="second.parent@example.com"
                      className={`${inputClassName} pl-9`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowSecondParent(true)}
            className="w-full rounded-2xl border-2 border-dashed border-[#A7F3D0] bg-[#F4FDF9] hover:bg-[#ECFDF5] hover:border-[#34D399] px-4 py-3.5 text-xs font-semibold text-[#047857] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Parent</span>
          </button>
        )}

        {!showSecondParent && hadSecondary && (
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[11.5px] font-medium text-[#92400E]">
            Saving now will remove the second parent details and photo.
          </div>
        )}

        {/* Residential Address */}
        <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-4">
          <FieldLabel label="Residential Address" />
          <div className="relative">
            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House / Flat, Society, Area, City"
              className={`${inputClassName} pl-9 resize-none`}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
          <button
            type="button"
            onClick={onClose}
            className={secondaryButtonClassName}
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButtonClassName}>
            {saving ? 'Saving...' : 'Save Parent Profile'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
