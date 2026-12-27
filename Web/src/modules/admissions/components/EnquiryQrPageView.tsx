import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Phone,
  QrCode,
  ScanLine,
  Send,
  Sparkles,
  FileText,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  FieldLabel,
  inputClassName,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const ALL_BRANCHES_VALUE = 'ALL';

export const EnquiryQrPageView: React.FC<{
  onBack: () => void;
}> = ({onBack}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    academicSessions,
    viewingSession,
  } = useERP();

  const isBranchLocked = role === 'branch_head';
  const activeBranches = useMemo(
    () => branches.filter((b) => b.status === 'Active'),
    [branches],
  );
  const effectiveBranch = isBranchLocked ? branchHeadBranchId : selectedBranchId;

  const [targetBranchId, setTargetBranchId] = useState<string>(() => {
    if (isBranchLocked) return branchHeadBranchId;
    if (effectiveBranch && effectiveBranch !== 'ALL') {
      return effectiveBranch;
    }
    return activeBranches[0]?.id || branches[0]?.id || ALL_BRANCHES_VALUE;
  });

  const [posterTitle, setPosterTitle] = useState('Admission Enquiry');
  const [posterSubtitle, setPosterSubtitle] = useState(
    'Please scan this QR code at the reception desk to share your child’s enquiry details',
  );
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  // Sync when topbar branch scope changes or branches load
  useEffect(() => {
    if (isBranchLocked) {
      setTargetBranchId(branchHeadBranchId);
      return;
    }
    if (effectiveBranch && effectiveBranch !== 'ALL') {
      setTargetBranchId(effectiveBranch);
      return;
    }
    if (
      targetBranchId !== ALL_BRANCHES_VALUE &&
      !activeBranches.some((b) => b.id === targetBranchId)
    ) {
      setTargetBranchId(activeBranches[0]?.id || ALL_BRANCHES_VALUE);
    }
  }, [isBranchLocked, branchHeadBranchId, effectiveBranch, activeBranches, targetBranchId]);

  const selectedBranch = useMemo(
    () =>
      targetBranchId !== ALL_BRANCHES_VALUE
        ? activeBranches.find((b) => b.id === targetBranchId) ||
          branches.find((b) => b.id === targetBranchId) ||
          null
        : null,
    [activeBranches, branches, targetBranchId],
  );

  const activeSessionName =
    viewingSession ||
    academicSessions.find((s) => s.isActive)?.name ||
    academicSessions[0]?.name ||
    '2026-27';

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://sanskarpreschool.in';

  const isLocalhost =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);

  const enquiryUrl = useMemo(() => {
    if (targetBranchId && targetBranchId !== ALL_BRANCHES_VALUE) {
      return `${origin}/#/enquiry?branch=${encodeURIComponent(targetBranchId)}`;
    }
    return `${origin}/#/enquiry`;
  }, [origin, targetBranchId]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(enquiryUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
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
  }, [enquiryUrl]);

  const handleDownloadPdf = () => {
    const prevTitle = document.title;
    const safeCode = selectedBranch
      ? (selectedBranch.code || selectedBranch.id).replace(/[^A-Za-z0-9_-]+/g, '_')
      : 'All_Branches';
    document.title = `Sanskar_Enquiry_QR_${safeCode}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(enquiryUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = enquiryUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const branchOptions = useMemo(() => {
    if (isBranchLocked) {
      return selectedBranch
        ? [{value: selectedBranch.id, label: `${selectedBranch.name} (${selectedBranch.code})`}]
        : [];
    }
    const opts = activeBranches.map((b) => ({
      value: b.id,
      label: `${b.name} (${b.code})`,
    }));
    if (activeBranches.length > 1) {
      return [
        {value: ALL_BRANCHES_VALUE, label: 'All Active Branches (Parent selects campus)'},
        ...opts,
      ];
    }
    return opts;
  }, [isBranchLocked, selectedBranch, activeBranches]);

  return (
    <div className="space-y-5">
      <div className="no-print">
        <PageHeader
          eyebrow="Enquiry QR"
          title="Reception Enquiry QR Code"
          subtitle="Generate and download a printable QR poster for your reception desk so visiting parents can submit enquiries"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={onBack} className={secondaryButtonClassName}>
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Enquiries</span>
              </button>
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadPdf}
                className={`${primaryButtonClassName} disabled:opacity-50`}
              >
                <Download className="w-4 h-4" />
                <span>Download QR PDF</span>
              </button>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: QR SETTINGS & SHARE LINK */}
        <div className="no-print xl:col-span-5 space-y-4">
          <div className="luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] border-t-[3px] border-t-[#C4B5FD] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    QR Poster Settings
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    Customize the branch and printable heading
                  </p>
                </div>
              </div>
              <StatusLabel label="Live Form" tone="emerald" />
            </div>

            <div className="space-y-3.5">
              <div>
                <FieldLabel label="Target Branch" required />
                <PastelSelect
                  ariaLabel="Target Branch"
                  disabled={isBranchLocked || branchOptions.length <= 1}
                  value={targetBranchId}
                  onChange={setTargetBranchId}
                  tone="lavender"
                  highlighted
                  icon={Building2}
                  options={branchOptions}
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {selectedBranch
                    ? `Place this QR at ${selectedBranch.name} reception. Scanning pre-selects this campus on the form.`
                    : 'Scanning lets visiting parents choose their preferred campus branch.'}
                </p>
              </div>

              <div>
                <FieldLabel label="Poster Headline" />
                <input
                  type="text"
                  data-no-autocase="true"
                  maxLength={60}
                  value={posterTitle}
                  onChange={(e) => setPosterTitle(e.target.value)}
                  placeholder="Admission Enquiry"
                  className={inputClassName}
                />
              </div>

              <div>
                <FieldLabel label="Poster Subtitle" />
                <textarea
                  rows={2}
                  maxLength={140}
                  value={posterSubtitle}
                  onChange={(e) => setPosterSubtitle(e.target.value)}
                  placeholder="Please scan this QR code at the reception desk to share your child’s enquiry details"
                  className="w-full rounded-lg border border-[#E5E0EE] bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
                />
              </div>
            </div>

            {/* Direct Public Form Link */}
            <div className="pt-3 border-t border-[#EFEBF5] space-y-2.5">
              <FieldLabel label="Reception Desk Form Link" />
              <div className="rounded-xl border border-[#EAE6F0] bg-[#FAF9FC] px-3 py-2.5 text-xs text-slate-700 break-all">
                {enquiryUrl}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`${secondaryButtonClassName} flex-1`}
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-[#047857]" />
                      <span className="text-[#047857]">Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#6D28D9]" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <a
                  href={enquiryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${secondaryButtonClassName} flex-1`}
                >
                  <ExternalLink className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Open Form</span>
                </a>
              </div>
            </div>

            {isLocalhost && (
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2.5 text-[11.5px] text-[#92400E] flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                <span>
                  This page is open on <strong>localhost</strong>. To scan from a phone camera,
                  open this page using your live website domain or local Wi-Fi IP address before
                  printing.
                </span>
              </div>
            )}
          </div>

          {/* Mini How-It-Works Card */}
          <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#BE123C]" />
              <span>How It Works at Reception</span>
            </h3>
            <ol className="space-y-2.5 text-xs text-slate-600">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#FFE4E8] text-[#BE123C] text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Click <strong className="text-slate-800">Download QR PDF</strong> to print and
                  display this standee at your campus reception or waiting area.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#EDE9FE] text-[#6D28D9] text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Visiting parents scan the QR with their phone camera to fill the enquiry form
                  instantly—no paper form or login needed.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#D1FAE5] text-[#047857] text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Submissions appear straight in the{' '}
                  <strong className="text-slate-800">Enquiries</strong> list tagged{' '}
                  <strong className="text-slate-800">QR Scan</strong> so your desk team can assist
                  the parent right away.
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* RIGHT PANEL: PRINTABLE A4 POSTER PREVIEW */}
        <div className="xl:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[660px] print:max-w-full">
            <div className="printable-document a4-sheet w-full rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_18px_46px_-18px_rgba(30,27,75,0.16)] overflow-hidden flex flex-col justify-between print:border-[#C4B5FD] print:h-[275mm] print:max-h-[275mm]">
              {/* Top Rainbow Ribbon */}
              <div className="h-[7px] w-full pastel-ribbon shrink-0" />

              {/* Poster Masthead */}
              <div className="px-6 sm:px-9 py-6 print:py-8 bg-gradient-to-r from-[#FFF5F7] via-[#FAF8FF] to-[#EFFBF6] border-b border-[#EAE6F0] flex flex-col sm:flex-row print:flex-row items-center justify-between gap-4 text-center sm:text-left print:text-left">
                <div className="flex flex-col sm:flex-row print:flex-row items-center gap-3.5">
                  <img
                    src="/logo-transparent.png"
                    alt="Sanskar Pre-school and Daycare"
                    className="h-16 sm:h-[72px] print:h-20 w-auto object-contain shrink-0"
                  />
                  <div>
                    <h2 className="text-xl sm:text-2xl print:text-[26px] font-bold tracking-tight text-slate-900 leading-tight">
                      Sanskar Pre-school &amp; Daycare
                    </h2>
                    <p className="text-xs sm:text-sm font-semibold text-[#6D28D9] mt-0.5">
                      {selectedBranch
                        ? `${selectedBranch.name} (${selectedBranch.code})`
                        : 'All Campus Branches'}
                    </p>
                  </div>
                </div>
                <div className="shrink-0">
                  <span className="inline-flex items-center rounded-full border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-1 text-[11px] font-bold tracking-wide text-[#BE123C]">
                    Session {activeSessionName}
                  </span>
                </div>
              </div>

              {/* Poster Main Body */}
              <div className="px-6 sm:px-10 py-8 print:py-10 flex-1 flex flex-col items-center justify-center text-center gap-6 print:gap-8">
                <div className="space-y-2.5 max-w-md">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-1 text-[11px] font-bold tracking-wider uppercase text-[#047857]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Welcome · Admissions Open
                  </span>
                  <h1 className="text-2xl sm:text-3xl print:text-[34px] font-bold tracking-tight text-slate-900 leading-tight">
                    {posterTitle.trim() || 'Admission Enquiry'}
                  </h1>
                  <p className="text-xs sm:text-sm print:text-[15px] text-slate-600 leading-relaxed">
                    {posterSubtitle.trim() ||
                      'Please scan this QR code at the reception desk to share your child’s enquiry details'}
                  </p>
                </div>

                {/* High-Resolution QR Card */}
                <div className="relative rounded-[28px] border-2 border-[#C4B5FD] bg-gradient-to-br from-[#FAF8FF] via-white to-[#F0FDF7] p-5 sm:p-6 print:p-7 shadow-[0_14px_34px_-16px_rgba(109,40,217,0.22)]">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Admission Enquiry QR Code"
                      className="w-56 h-56 sm:w-64 sm:h-64 print:w-[88mm] print:h-[88mm] object-contain rounded-xl bg-white mx-auto"
                    />
                  ) : (
                    <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl bg-[#FAF9FC] flex items-center justify-center text-xs text-slate-400">
                      Generating QR...
                    </div>
                  )}
                  <p className="mt-3 text-[11px] font-semibold text-[#6D28D9] tracking-wide uppercase">
                    Scan with any phone camera
                  </p>
                </div>

                {/* 3-Step Visual Strip */}
                <div className="w-full max-w-lg grid grid-cols-3 gap-2.5 sm:gap-3.5 pt-1">
                  <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3]/60 px-2.5 py-3 flex flex-col items-center gap-1.5">
                    <span className="w-8 h-8 rounded-xl bg-white text-[#BE123C] border border-[#FECDD6] flex items-center justify-center">
                      <ScanLine className="w-4 h-4" />
                    </span>
                    <p className="text-[11px] font-bold text-slate-900">1. Scan QR</p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      Open phone camera
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-2.5 py-3 flex flex-col items-center gap-1.5">
                    <span className="w-8 h-8 rounded-xl bg-white text-[#6D28D9] border border-[#DDD6FE] flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </span>
                    <p className="text-[11px] font-bold text-slate-900">2. Fill Form</p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      Child &amp; parent info
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/70 px-2.5 py-3 flex flex-col items-center gap-1.5">
                    <span className="w-8 h-8 rounded-xl bg-white text-[#047857] border border-[#A7F3D0] flex items-center justify-center">
                      <Send className="w-4 h-4" />
                    </span>
                    <p className="text-[11px] font-bold text-slate-900">3. Submit</p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      Meet our desk team
                    </p>
                  </div>
                </div>
              </div>

              {/* Poster Contact Footer */}
              <div className="px-6 sm:px-9 py-5 print:py-6 bg-[#FAF9FC] border-t border-[#EAE6F0] space-y-2.5">
                {selectedBranch ? (
                  <div className="flex flex-col sm:flex-row print:flex-row items-center justify-between gap-2 text-xs text-slate-700">
                    <p className="flex items-start gap-1.5 text-center sm:text-left print:text-left max-w-md">
                      <MapPin className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                      <span className="font-medium">{selectedBranch.address}</span>
                    </p>
                    <p className="flex items-center gap-1.5 font-bold text-slate-900 shrink-0 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                      <PhoneLink phone={selectedBranch.phone} />
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2 text-[11px] text-slate-700">
                    {activeBranches.slice(0, 4).map((b) => (
                      <div
                        key={b.id}
                        className="rounded-xl bg-white border border-[#EFEBF5] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-900 truncate">{b.name}</span>
                        <span className="text-slate-600 font-medium tabular-nums shrink-0">
                          <PhoneLink phone={b.phone} />
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-[#EFEBF5] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                  <span>Sanskar Pre-school &amp; Daycare · Reception Enquiry QR Poster</span>
                  <span className="font-medium text-slate-600">For in-campus visitors</span>
                </div>
              </div>
            </div>

            {/* Convenience Print Button below preview */}
            <div className="no-print mt-3.5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadPdf}
                className={`${primaryButtonClassName} disabled:opacity-50`}
              >
                <Download className="w-4 h-4" />
                <span>Download PDF / Print Poster</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
