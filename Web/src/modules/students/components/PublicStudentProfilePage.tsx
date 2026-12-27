import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiPublicGet, resolveStorageUrl } from '../../../shared/api/client';
import { Student } from '../../../shared/types/erp';
import { formatShortDate, getInitials } from '../../../shared/utils/formatters';
import {
  CallIconButton,
  getDivisionTone,
  getToneForStatus,
  PhoneLink,
  StatusLabel,
} from '../../../shared/components/SharedUI';

interface PublicStudentProfileResponse {
  student: Omit<
    Student,
    | 'ownerId'
    | 'feeStructureId'
    | 'feeOverride'
    | 'feeHeadAmounts'
    | 'feeHeadDiscounts'
    | 'annualFee'
    | 'discountAmount'
    | 'paidAmount'
    | 'dueDate'
  >;
  branch: {
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
    academicYear: string;
  } | null;
  academicSessionYear: string;
}

export const PublicStudentProfilePage: React.FC<{ studentId: string }> = ({ studentId }) => {
  const [data, setData] = useState<PublicStudentProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiPublicGet<PublicStudentProfileResponse>(
      `/public/student-profile/${encodeURIComponent(studentId)}`,
    )
      .then((res) => {
        if (!cancelled) {
          setData(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load student profile.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-3 py-4 flex items-center justify-center">
        <div className="w-full max-w-[430px] rounded-2xl border border-[#DDD6FE] bg-white p-6 shadow-sm text-center space-y-2.5">
          <div className="h-9 w-9 mx-auto rounded-full border-2 border-[#DDD6FE] border-t-[#6D28D9] animate-spin" />
          <p className="text-sm font-bold text-slate-900">Loading Student Profile...</p>
          <p className="text-xs text-slate-500">Fetching verified Sanskar student details</p>
        </div>
      </div>
    );
  }

  if (error || !data?.student) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-3 py-4 flex items-center justify-center">
        <div className="w-full max-w-[430px] rounded-2xl border border-[#FECDD6] bg-white overflow-hidden shadow-sm">
          <div className="h-[5px] w-full pastel-ribbon" />
          <div className="p-6 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] text-[#BE123C] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="text-base font-bold text-slate-900">Student Profile Not Found</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {error || 'This student ID card QR code could not be matched to an active student record.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { student, branch, academicSessionYear } = data;

  return (
    <div className="min-h-screen bg-[#FAF8F5] px-2.5 py-3 flex justify-center items-start">
      <div className="w-full max-w-[430px] mx-auto rounded-2xl border border-[#DDD6FE] bg-white shadow-[0_18px_46px_-18px_rgba(30,27,75,0.16)] overflow-hidden flex flex-col">
        <div className="h-[5px] w-full pastel-ribbon shrink-0" />

        {/* Top School Details Header (matches A4 Student Profile layout, tuned for mobile viewport) */}
        <div className="px-3.5 py-3 bg-gradient-to-r from-white via-[#F0FDF7] to-[#FFF1F3] border-b border-[#EFEBF5] space-y-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.jpg"
              alt="Sanskar Pre-school and Daycare"
              className="h-10 w-auto object-contain shrink-0 mix-blend-multiply"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight truncate">
                Sanskar Pre-school &amp; Daycare
              </h1>
              <p className="text-[11px] font-bold text-[#6D28D9] truncate">
                {branch?.name || 'Campus'}
                {branch?.code ? ` (${branch.code})` : ''}
              </p>
              <p className="text-[11px] font-semibold text-slate-700">
                Academic Session: <strong className="text-slate-900">{academicSessionYear}</strong>
              </p>
            </div>
          </div>

          <div className="pt-1.5 border-t border-[#EFEBF5]/80 flex flex-col gap-1 text-[10.5px] text-slate-700">
            <p className="font-medium flex items-start gap-1.5 leading-snug">
              <MapPin className="w-3 h-3 text-[#BE123C] shrink-0 mt-0.5" />
              <span>{branch?.address || 'Campus'}</span>
            </p>
            {branch?.phone && (
              <div className="font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                <PhoneLink phone={branch.phone} />
                <CallIconButton phone={branch.phone} label={branch.name} size="sm" />
              </div>
            )}
          </div>
        </div>

        {/* Profile Sheet Body (Without Attendance — Profile Details Only) */}
        <div className="p-3.5 space-y-3.5">
          {/* Section 1: Photo + Student Details */}
          <div className="space-y-2.5">
            <div className="flex items-stretch gap-2.5">
              {/* Student Photo Column */}
              {student.photoUrl ? (
                <div className="w-[82px] shrink-0 aspect-[4/5] rounded-2xl border-2 border-[#DDD6FE] bg-white overflow-hidden relative shadow-xs">
                  <img
                    src={resolveStorageUrl(student.photoUrl)}
                    alt={student.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-[82px] shrink-0 aspect-[4/5] rounded-2xl border-2 border-dashed border-[#C4B5FD] bg-gradient-to-b from-[#FAF8FF] to-[#FFF5F7] p-1.5 flex flex-col items-center justify-center text-center relative shadow-xs">
                  <span className="absolute top-1.5 right-1.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-white border border-[#DDD6FE] text-[#6D28D9]">
                    {getInitials(student.name)}
                  </span>
                  <div className="w-7 h-7 rounded-xl bg-white border border-[#DDD6FE] text-[#7C3AED] flex items-center justify-center mb-1 shadow-2xs">
                    <Camera className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-[9.5px] font-bold text-slate-800 leading-tight">Student Photo</p>
                </div>
              )}

              {/* Student Name & Badges Card */}
              <div className="flex-1 min-w-0 rounded-2xl bg-gradient-to-r from-[#FAF8FF] via-white to-[#FFF5F7] border border-[#DDD6FE]/80 px-3 py-2.5 flex flex-col justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-[#6D28D9]">Student Details</p>
                  <h2 className="text-base font-bold tracking-tight text-slate-900 leading-snug break-words">
                    {student.name}
                  </h2>
                  <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                    Admission No:{' '}
                    <strong className="text-[#BE123C] tabular-nums">{student.admissionNo}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                    {student.className}
                  </span>
                  {student.divisionName && (
                    <StatusLabel
                      label={student.divisionName}
                      tone={getDivisionTone(student.divisionName)}
                    />
                  )}
                  <StatusLabel label={student.status} tone={getToneForStatus(student.status)} />
                </div>
              </div>
            </div>

            {/* Bio Grid: Birth Date, Gender, Blood Group */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-[#EAE6F0] bg-[#FCFBFE] px-2.5 py-2">
                <span className="text-[9.5px] font-bold text-slate-500 block">Date of Birth</span>
                <span className="text-[12px] font-bold text-slate-900 mt-0.5 block tabular-nums">
                  {formatShortDate(student.dob)}
                </span>
              </div>
              <div className="rounded-xl border border-[#EAE6F0] bg-[#FCFBFE] px-2.5 py-2">
                <span className="text-[9.5px] font-bold text-slate-500 block">Gender</span>
                <span className="text-[12px] font-bold text-slate-900 mt-0.5 block truncate">
                  {student.gender}
                </span>
              </div>
              <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3]/65 px-2.5 py-2">
                <span className="text-[9.5px] font-bold text-[#9F1239] block">Blood Group</span>
                <span className="text-[12px] font-bold text-[#BE123C] mt-0.5 block">
                  {student.bloodGroup || 'O+'}
                </span>
              </div>
            </div>

            {/* Health & Allergy Notes */}
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3 py-2 text-xs">
              <span className="text-[10px] font-bold text-[#B45309] flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                Health &amp; Allergy Notes
              </span>
              <p className="text-[11.5px] font-semibold text-slate-800 mt-0.5 leading-snug">
                {student.medicalNotes || 'No known allergies.'}
              </p>
            </div>
          </div>

          {/* Section 2: Contact & Residential Address */}
          <div className="space-y-2 pt-2.5 border-t border-[#EFEBF5]">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center shrink-0">
                <Phone className="w-3 h-3" />
              </span>
              <h3 className="text-xs font-semibold text-slate-800">Contact &amp; Address</h3>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#EAE6F0] bg-[#FCFBFE] px-3 py-2 min-w-0">
                  <span className="text-[9.5px] font-bold text-slate-500 block">
                    Primary Contact Phone
                  </span>
                  <div className="mt-0.5 flex items-center justify-between gap-1.5">
                    <span className="text-[12.5px] font-bold text-slate-900 tabular-nums break-all">
                      <PhoneLink phone={student.parentPhone} className="hover:text-[#6D28D9]" />
                    </span>
                    <CallIconButton
                      phone={student.parentPhone}
                      label={student.parentName}
                      size="sm"
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAE6F0] bg-[#FCFBFE] px-3 py-2 min-w-0">
                  <span className="text-[9.5px] font-bold text-slate-500 block">Family Email</span>
                  <span className="text-[11px] font-bold text-slate-900 mt-0.5 block break-all leading-snug">
                    {student.parentEmail || '—'}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-[#EAE6F0] bg-[#FCFBFE] px-3 py-2 min-w-0">
                <span className="text-[9.5px] font-bold text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#BE123C]" />
                  Residential Address
                </span>
                <p className="text-[11.5px] font-semibold text-slate-800 mt-0.5 leading-snug">
                  {student.address || '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Parents & Guardians Band */}
          <div className="space-y-2.5 pt-2.5 border-t border-[#EFEBF5]">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <Users className="w-3 h-3" />
              </span>
              <h3 className="text-xs font-semibold text-slate-800">Parents &amp; Guardians</h3>
            </div>

            <div className="space-y-2.5">
              {/* Primary Parent */}
              <div className="rounded-2xl border border-[#BFDBFE] bg-gradient-to-br from-[#F8FBFF] to-white p-3 space-y-2">
                <div className="flex items-start justify-between gap-2 border-b border-[#EFF6FF] pb-1.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-900 leading-snug break-words">
                      {student.parentName}
                    </p>
                    <p className="text-[10.5px] font-semibold text-[#1D4ED8] leading-snug">
                      Primary Guardian
                      {student.parentRelation ? ` · ${student.parentRelation}` : ''}
                      {student.parentOccupation ? ` · ${student.parentOccupation}` : ''}
                    </p>
                  </div>
                  <StatusLabel label="Primary Contact" tone="emerald" />
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums">
                    <Phone className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                    <PhoneLink phone={student.parentPhone} />
                    <CallIconButton
                      phone={student.parentPhone}
                      label={student.parentName}
                      size="sm"
                    />
                  </div>
                  {student.parentEmail && (
                    <p className="font-semibold text-slate-800 flex items-center gap-1.5 break-all">
                      <Mail className="w-3 h-3 text-[#6D28D9] shrink-0" />
                      <span>{student.parentEmail}</span>
                    </p>
                  )}
                  <p className="text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{student.address || '—'}</span>
                  </p>
                </div>
              </div>

              {/* Secondary Parent */}
              {student.secondaryParentName ? (
                <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] to-white p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2 border-b border-[#F5F3FF] pb-1.5">
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-slate-900 leading-snug break-words">
                        {student.secondaryParentName}
                      </p>
                      <p className="text-[10.5px] font-semibold text-[#6D28D9] leading-snug">
                        Secondary Guardian
                        {student.secondaryParentRelation
                          ? ` · ${student.secondaryParentRelation}`
                          : ''}
                        {student.secondaryParentOccupation
                          ? ` · ${student.secondaryParentOccupation}`
                          : ''}
                      </p>
                    </div>
                    <StatusLabel label="Emergency Contact" tone="lavender" />
                  </div>
                  <div className="space-y-1 text-[11px]">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                      <PhoneLink phone={student.secondaryParentPhone} />
                      <CallIconButton
                        phone={student.secondaryParentPhone}
                        label={student.secondaryParentName}
                        size="sm"
                      />
                    </div>
                    {student.secondaryParentEmail && (
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5 break-all">
                        <Mail className="w-3 h-3 text-[#6D28D9] shrink-0" />
                        <span>{student.secondaryParentEmail}</span>
                      </p>
                    )}
                    <p className="text-slate-600 flex items-start gap-1.5">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{student.address || '—'}</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#E5E0EE] bg-[#FAF9FC] px-3 py-2.5 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700 block">Secondary Guardian</span>
                  <span>No secondary parent details recorded for this student.</span>
                </div>
              )}
            </div>
          </div>

          {/* Document Footer */}
          <div className="pt-3 border-t border-[#EFEBF5] flex items-center justify-between gap-2 text-[10px] text-slate-500">
            <span>Official Student Profile · Sanskar Pre-school &amp; Daycare</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#047857] shrink-0">
              <ShieldCheck className="w-3 h-3" />
              Verified ID
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
