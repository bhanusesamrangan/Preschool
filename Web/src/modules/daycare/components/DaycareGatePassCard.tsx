import React, {useEffect, useMemo, useRef, useState} from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Clock,
  Download,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {Branch, DaycareChild, DaycareWeekday} from '../../../shared/types/erp';
import {formatShortDate, formatTime12, getInitials} from '../../../shared/utils/formatters';
import {
  getPastelAvatarClass,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

const WEEKDAYS_ORDER: DaycareWeekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DEFAULT_WEEKDAYS: DaycareWeekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function formatDaysLabel(days?: DaycareWeekday[]): string {
  const list =
    days && days.length > 0 ? WEEKDAYS_ORDER.filter((d) => days.includes(d)) : DEFAULT_WEEKDAYS;
  if (list.length === 7) return 'All 7 Days';
  if (list.join(',') === 'Mon,Tue,Wed,Thu,Fri') return 'Mon–Fri';
  if (list.join(',') === 'Mon,Tue,Wed,Thu,Fri,Sat') return 'Mon–Sat';
  return list.join(', ');
}

const DOODLE_BG_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cg fill='none' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M22 24l2.2 4.8L29 31l-4.8 2.2L22 38l-2.2-4.8L15 31l4.8-2.2z' stroke='%23E11D48' stroke-opacity='0.1'/%3E%3Ccircle cx='128' cy='26' r='7' stroke='%23D97706' stroke-opacity='0.1'/%3E%3Cpath d='M72 34l14-5-5 14-3-6z' stroke='%232563EB' stroke-opacity='0.1'/%3E%3Ccircle cx='132' cy='124' r='8' stroke='%23059669' stroke-opacity='0.1'/%3E%3Crect x='22' y='112' width='15' height='15' rx='3.5' transform='rotate(-12 30 120)' stroke='%237C3AED' stroke-opacity='0.1'/%3E%3Cpath d='M94 82c4-4 9-4 13 0s9 4 13 0' stroke='%237C3AED' stroke-opacity='0.1'/%3E%3C/g%3E%3C/svg%3E")`,
  backgroundSize: '160px 160px',
};

export interface DaycareGatePassCardProps {
  child: DaycareChild;
  branch?: Branch;
  branchName: string;
  isPrintable?: boolean;
  canRegenerate?: boolean;
  onRegenerateQr?: () => Promise<void>;
}

export const DaycareGatePassCard: React.FC<DaycareGatePassCardProps> = ({
  child,
  branch,
  branchName,
  isPrintable = true,
  canRegenerate = false,
  onRegenerateQr,
}) => {
  const [orientation, setOrientation] = useState<'portrait' | 'horizontal'>('portrait');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [regenerating, setRegenerating] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(0);

  const gateToken = child.gatePassToken?.trim() || '';
  const qrPayload = useMemo(() => (gateToken ? `DCGP:${gateToken}` : ''), [gateToken]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: 340,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#1E1B4B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const measure = () => {
      setStageWidth(Math.max(0, el.clientWidth - 8));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const portraitScale = stageWidth > 0 ? Math.min(1, stageWidth / 348) : 1;
  const horizontalScale = stageWidth > 0 ? Math.min(1, stageWidth / 564) : 1;
  const activeScale = orientation === 'portrait' ? portraitScale : horizontalScale;
  const scaledWidth = (orientation === 'portrait' ? 348 : 564) * activeScale;
  const scaledHeight = (orientation === 'portrait' ? 560 : 344) * activeScale;

  const handleDownloadPdf = () => {
    const prevTitle = document.title;
    const safeName = child.childName.replace(/[^A-Za-z0-9]+/g, '_');
    const suffix = orientation === 'portrait' ? 'Gate_Pass_Vertical' : 'Gate_Pass_Horizontal';
    document.title = `${child.enrollmentNo}_${safeName}_${suffix}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const handleRegenerate = async () => {
    if (!onRegenerateQr || regenerating) return;
    const confirmed = window.confirm(
      `Regenerate the Gate Pass QR code for "${child.childName}"? Previously printed Gate Pass cards for this child will stop working immediately.`,
    );
    if (!confirmed) return;
    setRegenerating(true);
    try {
      await onRegenerateQr();
    } finally {
      setRegenerating(false);
    }
  };

  const hasEmergencyDiff =
    Boolean(child.emergencyContact?.trim()) &&
    child.emergencyContact.trim() !== child.parentPhone.trim();
  const hasCustomCareNote =
    Boolean(child.medicalNotes?.trim()) &&
    child.medicalNotes.trim().toLowerCase() !== 'no known allergies.';
  const timingLabel = `${formatTime12(child.scheduledInTime)} – ${formatTime12(
    child.scheduledOutTime,
  )}`;
  const daysLabel = formatDaysLabel(child.daysOfWeek);

  const renderPhotoBox = (sizeCls: string) =>
    child.photoUrl ? (
      <img
        src={child.photoUrl}
        alt={child.childName}
        className={`${sizeCls} rounded-xl border-2 border-white ring-2 ring-[#FCD34D] bg-white shadow-md object-cover object-top shrink-0`}
      />
    ) : (
      <div
        className={`${sizeCls} rounded-xl border-2 border-white ring-2 ring-[#FCD34D] shadow-md flex flex-col items-center justify-center shrink-0 ${getPastelAvatarClass(
          child.id,
        )}`}
      >
        <span className="text-lg font-bold tracking-tight">{getInitials(child.childName)}</span>
        <span className="text-[8.5px] font-semibold opacity-80 mt-0.5">DAYCARE</span>
      </div>
    );

  const renderQrTile = (imgSizeCls: string) => (
    <div className="rounded-2xl border-2 border-[#DDD6FE] bg-white p-1.5 shadow-xs flex flex-col items-center justify-center shrink-0">
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt={`${child.childName} Gate Pass QR`}
          className={`${imgSizeCls} object-contain rounded-lg bg-white`}
        />
      ) : (
        <div
          className={`${imgSizeCls} rounded-lg bg-[#FAF9FC] flex flex-col items-center justify-center text-[9px] text-slate-400 text-center px-1`}
        >
          <QrCode className="w-5 h-5 mb-1 text-slate-300" />
          <span>{gateToken ? 'Loading QR' : 'Pending QR'}</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="luxury-card rounded-3xl p-4 sm:p-6 space-y-4 overflow-hidden print:overflow-visible print:border-0 print:shadow-none print:p-0">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Daycare Gate Pass Card</h2>
          <p className="text-[11.5px] font-medium text-slate-500">
            Unique scannable QR pass for In &amp; Out gate attendance ·{' '}
            {orientation === 'portrait' ? 'Vertical Layout' : 'Horizontal Layout'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
          <div
            role="group"
            aria-label="Gate Pass Orientation"
            className="relative grid grid-cols-2 items-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-1 w-[190px] sm:w-[206px]"
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-[#4C1D95] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                orientation === 'horizontal' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`relative z-10 py-1.5 rounded-xl text-xs font-semibold text-center transition-colors ${
                orientation === 'portrait' ? 'text-white' : 'text-slate-700 hover:text-[#4C1D95]'
              }`}
            >
              Vertical
            </button>
            <button
              type="button"
              onClick={() => setOrientation('horizontal')}
              className={`relative z-10 py-1.5 rounded-xl text-xs font-semibold text-center transition-colors ${
                orientation === 'horizontal' ? 'text-white' : 'text-slate-700 hover:text-[#4C1D95]'
              }`}
            >
              Horizontal
            </button>
          </div>

          {canRegenerate && onRegenerateQr && (
            <button
              type="button"
              disabled={regenerating}
              onClick={() => void handleRegenerate()}
              className={secondaryButtonClassName}
            >
              <RefreshCw className={`w-4 h-4 text-[#6D28D9] ${regenerating ? 'animate-spin' : ''}`} />
              <span>{regenerating ? 'Regenerating...' : 'Regenerate QR'}</span>
            </button>
          )}

          <button type="button" onClick={handleDownloadPdf} className={primaryButtonClassName}>
            <Download className="w-4 h-4" />
            <span>Download Gate Pass PDF</span>
          </button>
        </div>
      </div>

      <div
        ref={stageContainerRef}
        className="w-full flex items-center justify-center py-2 sm:py-4 overflow-hidden print:overflow-visible print:p-0"
      >
        <div
          className="id-card-print-stage relative shrink-0 transition-[width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            width: scaledWidth,
            height: scaledHeight,
            perspective: '1400px',
          }}
        >
          {/* PORTRAIT GATE PASS */}
          <div
            aria-hidden={orientation !== 'portrait'}
            className={
              orientation === 'portrait'
                ? `${isPrintable ? 'printable-document ' : ''}id-card-print-slot absolute top-0 left-0 w-[348px] h-[560px] origin-top-left print:p-6`
                : 'no-print pointer-events-none absolute top-0 left-0 w-[348px] h-[560px] origin-top-left'
            }
            style={{transform: `scale(${portraitScale})`}}
          >
            <div
              className="w-full h-full flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] print:!opacity-100 print:!transform-none"
              style={{
                opacity: orientation === 'portrait' ? 1 : 0,
                transform:
                  orientation === 'portrait'
                    ? 'perspective(1400px) rotateY(0deg) scale(1)'
                    : 'perspective(1400px) rotateY(16deg) scale(0.92)',
              }}
            >
              <div
                className="print-avoid-break w-[348px] h-[560px] shrink-0 rounded-[22px] border-2 border-[#DDD6FE] bg-white shadow-[0_22px_54px_-14px_rgba(109,40,217,0.28)] overflow-hidden flex flex-col"
                style={DOODLE_BG_STYLE}
              >
                {/* Top Crown Ribbon */}
                <div
                  className="h-2 w-full shrink-0"
                  style={{
                    background:
                      'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #10B981 68%, #6D28D9 100%)',
                  }}
                />

                {/* School Header */}
                <div className="px-4 py-2.5 flex items-center justify-between gap-2 shrink-0 border-b border-slate-100">
                  <img
                    src="/logo-transparent.png"
                    alt="Sanskar Pre-school and Daycare"
                    className="h-10 w-auto object-contain"
                  />
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#4C1D95] px-2.5 py-1 text-[9.5px] font-bold tracking-wider text-white uppercase shrink-0">
                    <ShieldCheck className="w-3 h-3 text-[#FCD34D]" />
                    Gate Pass
                  </span>
                </div>

                {/* Berry-to-Violet Child Hero */}
                <div className="relative bg-gradient-to-br from-[#881337] via-[#BE123C] to-[#6D28D9] text-white px-4 pt-3 pb-5 flex items-center gap-3.5 shrink-0">
                  {renderPhotoBox('w-[74px] h-[90px]')}

                  <div className="min-w-0 flex-1 space-y-1 relative z-10">
                    <h3 className="text-[17px] font-bold tracking-tight text-white leading-snug break-words">
                      {child.childName}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#FEF3C7] truncate">
                      Daycare · {branchName}
                    </p>
                    <div className="pt-1 border-t border-white/25">
                      <span className="text-[9px] text-white/80 block">Pass ID</span>
                      <span className="text-[12px] font-bold text-white tabular-nums">
                        {child.enrollmentNo}
                      </span>
                    </div>
                  </div>

                  <svg
                    aria-hidden="true"
                    viewBox="0 0 348 18"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute bottom-0 left-0 w-full h-3.5 text-white"
                    fill="currentColor"
                  >
                    <path d="M0,18 L0,7 Q87,0 174,9 T348,5 L348,18 Z" />
                  </svg>
                </div>

                {/* Body */}
                <div className="flex-1 px-4 pt-1.5 pb-2.5 flex flex-col justify-between gap-2 min-h-0">
                  {/* Bio & Schedule Strip */}
                  <div className="grid grid-cols-3 divide-x divide-slate-200 pb-1.5 border-b border-dashed border-slate-200 text-center shrink-0">
                    <div className="px-1">
                      <span className="text-[9px] font-semibold text-slate-500 block">DOB</span>
                      <span className="text-[10.5px] font-bold text-slate-900 tabular-nums block">
                        {formatShortDate(child.dob)}
                      </span>
                    </div>
                    <div className="px-1">
                      <span className="text-[9px] font-semibold text-slate-500 block">Blood</span>
                      <span className="text-[10.5px] font-bold text-[#BE123C] block">
                        {child.bloodGroup?.trim() || '—'}
                      </span>
                    </div>
                    <div className="px-1">
                      <span className="text-[9px] font-semibold text-slate-500 block">Days</span>
                      <span className="text-[10px] font-bold text-[#5B21B6] block truncate">
                        {daysLabel}
                      </span>
                    </div>
                  </div>

                  {/* Parent Contact Rows */}
                  <div className="space-y-1.5 text-[10.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold truncate">
                        <UserCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                        <span className="truncate">{child.parentName}</span>
                      </span>
                      <span className="font-bold text-[#047857] tabular-nums shrink-0">
                        <PhoneLink phone={child.parentPhone} />
                      </span>
                    </div>
                    {hasEmergencyDiff && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium truncate">
                          <Phone className="w-3 h-3 text-[#BE123C] shrink-0" />
                          <span>Emergency</span>
                        </span>
                        <span className="font-bold text-[#BE123C] tabular-nums shrink-0">
                          <PhoneLink phone={child.emergencyContact} />
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                        <Clock className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                        <span>Schedule</span>
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">{timingLabel}</span>
                    </div>
                    {hasCustomCareNote && (
                      <div className="rounded-lg bg-[#FEF9E7] border border-[#FDE68A] px-2 py-1 text-[9.5px] text-[#92400E] flex items-start gap-1.5">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-[#D97706]" />
                        <span className="line-clamp-2 leading-tight">{child.medicalNotes}</span>
                      </div>
                    )}
                  </div>

                  {/* Unique QR Code Dock */}
                  <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#ECFDF5]/60 p-2.5 flex items-center gap-3 shrink-0">
                    {renderQrTile('w-[94px] h-[94px]')}
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[9px] font-bold text-[#5B21B6] uppercase tracking-wider">
                        <QrCode className="w-2.5 h-2.5" />
                        Gate Check-In / Out
                      </span>
                      <p className="text-[10.5px] font-bold text-slate-900 leading-snug">
                        Scan at Daycare Desk
                      </p>
                      <p className="text-[9.5px] text-slate-500 leading-tight">
                        Records exact arrival &amp; pickup timestamp automatically.
                      </p>
                      <p className="font-mono text-[8.5px] text-slate-400 truncate">
                        {gateToken || child.enrollmentNo}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Rich Plum Footer */}
                <div className="bg-[#4C1D95] text-white px-4 pt-2 pb-3 text-[10px] flex items-center justify-between gap-2 shrink-0">
                  <span className="font-bold text-white truncate">
                    {branch?.name || branchName}
                  </span>
                  <span className="font-semibold text-[#EDE9FE] tabular-nums shrink-0">
                    Tel: {branch?.phone || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* HORIZONTAL GATE PASS */}
          <div
            aria-hidden={orientation !== 'horizontal'}
            className={
              orientation === 'horizontal'
                ? `${isPrintable ? 'printable-document ' : ''}id-card-print-slot absolute top-0 left-0 w-[564px] h-[344px] origin-top-left print:p-6`
                : 'no-print pointer-events-none absolute top-0 left-0 w-[564px] h-[344px] origin-top-left'
            }
            style={{transform: `scale(${horizontalScale})`}}
          >
            <div
              className="w-full h-full flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] print:!opacity-100 print:!transform-none"
              style={{
                opacity: orientation === 'horizontal' ? 1 : 0,
                transform:
                  orientation === 'horizontal'
                    ? 'perspective(1400px) rotateY(0deg) scale(1)'
                    : 'perspective(1400px) rotateY(-16deg) scale(0.92)',
              }}
            >
              <div className="print-avoid-break w-[564px] h-[344px] shrink-0 rounded-[22px] border-2 border-[#DDD6FE] bg-white shadow-[0_22px_54px_-14px_rgba(109,40,217,0.28)] overflow-hidden flex flex-col">
                <div
                  className="h-2 w-full shrink-0"
                  style={{
                    background:
                      'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #10B981 68%, #6D28D9 100%)',
                  }}
                />

                <div className="flex-1 grid grid-cols-[138px_1fr_144px] min-h-0">
                  {/* Left Berry-to-Plum Photo & Schedule Spine */}
                  <div className="bg-gradient-to-b from-[#881337] via-[#BE123C] to-[#6D28D9] text-white px-3 py-3.5 flex flex-col items-center justify-between text-center">
                    {renderPhotoBox('w-[82px] h-[98px]')}

                    <div className="w-full space-y-1.5 pt-2 border-t border-white/25">
                      <div>
                        <span className="text-[8.5px] font-medium text-white/75 block">
                          Enrollment No
                        </span>
                        <span className="text-[11px] font-bold text-white tabular-nums block truncate">
                          {child.enrollmentNo}
                        </span>
                      </div>
                      <div>
                        <span className="text-[8.5px] font-medium text-white/75 block">
                          Stay Window
                        </span>
                        <span className="text-[10px] font-bold text-[#FEF3C7] tabular-nums block leading-tight">
                          {timingLabel}
                        </span>
                        <span className="text-[9px] text-white/85 block">{daysLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* Center Details Canvas */}
                  <div
                    className="px-4 py-2.5 flex flex-col justify-between min-w-0 border-r border-dashed border-slate-200"
                    style={DOODLE_BG_STYLE}
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <img
                        src="/logo-transparent.png"
                        alt="Sanskar Pre-school and Daycare"
                        className="h-8 w-auto object-contain"
                      />
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#4C1D95] px-2 py-0.5 text-[8.5px] font-bold tracking-wider text-white uppercase shrink-0">
                        Gate Pass
                      </span>
                    </div>

                    <div className="py-1 border-b border-dashed border-slate-200">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-slate-900 leading-tight break-words min-w-0">
                          {child.childName}
                        </h3>
                        {child.bloodGroup?.trim() && (
                          <span className="rounded-md bg-[#FFF1F3] border border-[#FECDD6] px-1.5 py-0.5 text-[9.5px] font-bold text-[#BE123C] shrink-0">
                            {child.bloodGroup}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                        DOB: <strong className="text-slate-700">{formatShortDate(child.dob)}</strong>
                      </p>
                    </div>

                    <div className="space-y-1 text-[10px] py-1">
                      <div>
                        <span className="text-[8.5px] font-semibold text-slate-400 uppercase block">
                          Parent / Guardian
                        </span>
                        <p className="font-bold text-slate-900 truncate">{child.parentName}</p>
                        <p className="font-bold text-[#047857] tabular-nums">
                          <PhoneLink phone={child.parentPhone} />
                        </p>
                      </div>
                      {hasEmergencyDiff && (
                        <p className="text-[9.5px] text-slate-600 tabular-nums">
                          Emergency:{' '}
                          <strong className="text-[#BE123C]">
                            <PhoneLink phone={child.emergencyContact} />
                          </strong>
                        </p>
                      )}
                      {hasCustomCareNote && (
                        <p className="rounded-md bg-[#FEF9E7] border border-[#FDE68A] px-1.5 py-0.5 text-[9px] text-[#92400E] line-clamp-2 leading-tight">
                          {child.medicalNotes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right QR Scanner Dock */}
                  <div className="bg-gradient-to-b from-[#FAF8FF] via-white to-[#ECFDF5]/60 px-2.5 py-3 flex flex-col items-center justify-center text-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[8.5px] font-bold text-[#5B21B6] uppercase tracking-wider">
                      Scan In / Out
                    </span>
                    {renderQrTile('w-[108px] h-[108px]')}
                    <div className="w-full space-y-0.5">
                      <p className="text-[9.5px] font-bold text-slate-800">Gate Attendance</p>
                      <p className="font-mono text-[8px] text-slate-400 truncate px-1">
                        {gateToken || child.enrollmentNo}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-[#4C1D95] text-white px-4 pt-1.5 pb-2.5 text-[9.5px] flex items-center justify-between gap-2 shrink-0">
                  <span className="font-bold text-white truncate">
                    {branch?.name || branchName}
                  </span>
                  <span className="font-semibold text-[#EDE9FE] tabular-nums shrink-0">
                    Tel: {branch?.phone || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Helpful info banner on screen */}
      <div className="no-print rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[#6D28D9] shrink-0" />
          <span>
            Each child has a unique Gate Pass QR code. Scan it from{' '}
            <strong>Daycare → Scan Gate Pass QR</strong> to log arrival (In Time) and pickup (Out
            Time).
          </span>
        </div>
        {gateToken && (
          <span className="font-mono text-[11px] font-semibold text-[#5B21B6] bg-white border border-[#DDD6FE] rounded-xl px-2.5 py-1">
            {qrPayload}
          </span>
        )}
      </div>
    </div>
  );
};
