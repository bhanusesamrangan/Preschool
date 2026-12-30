import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Download,
  IndianRupee,
  Maximize2,
  Package,
  QrCode,
  ShoppingBag,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {StoreCoupon, Student} from '../../../shared/types/erp';
import {formatINR, formatShortDate} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

interface TicketTheme {
  bodyGradient: string;
  accentText: string;
  badgeBg: string;
  pillBg: string;
  stubBg: string;
  stubBorder: string;
  stubText: string;
  codeColor: string;
  glowShadow: string;
  tearBorder: string;
  notchBorder: string;
  stampText?: string;
  stampColor?: string;
  stampBorder?: string;
}

const ACTIVE_THEMES: TicketTheme[] = [
  {
    // Royal Violet Cinema Pass
    bodyGradient: 'bg-gradient-to-br from-[#3B0764] via-[#6D28D9] to-[#9333EA]',
    accentText: 'text-[#FDE68A]',
    badgeBg: 'bg-white/15 text-[#FEF3C7] border-white/25',
    pillBg: 'bg-black/20 border-white/15',
    stubBg: 'bg-gradient-to-b from-[#FFFDF7] to-[#FAF5FF]',
    stubBorder: 'border-[#DDD6FE]',
    stubText: 'text-[#4C1D95]',
    codeColor: 'text-[#5B21B6]',
    glowShadow: 'shadow-[0_14px_30px_-14px_rgba(109,40,217,0.55)]',
    tearBorder: 'border-[#DDD6FE]',
    notchBorder: 'border-[#DDD6FE]',
  },
  {
    // Emerald Gold VIP Pass
    bodyGradient: 'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#0D9488]',
    accentText: 'text-[#FDE68A]',
    badgeBg: 'bg-white/15 text-[#ECFDF5] border-white/25',
    pillBg: 'bg-black/20 border-white/15',
    stubBg: 'bg-gradient-to-b from-[#FFFDF7] to-[#ECFDF5]',
    stubBorder: 'border-[#A7F3D0]',
    stubText: 'text-[#065F46]',
    codeColor: 'text-[#047857]',
    glowShadow: 'shadow-[0_14px_30px_-14px_rgba(4,120,87,0.5)]',
    tearBorder: 'border-[#A7F3D0]',
    notchBorder: 'border-[#A7F3D0]',
  },
  {
    // Ruby Berry Premiere Pass
    bodyGradient: 'bg-gradient-to-br from-[#881337] via-[#BE123C] to-[#E11D48]',
    accentText: 'text-[#FDE68A]',
    badgeBg: 'bg-white/15 text-[#FFF1F2] border-white/25',
    pillBg: 'bg-black/20 border-white/15',
    stubBg: 'bg-gradient-to-b from-[#FFFDF7] to-[#FFF1F3]',
    stubBorder: 'border-[#FECDD6]',
    stubText: 'text-[#9F1239]',
    codeColor: 'text-[#BE123C]',
    glowShadow: 'shadow-[0_14px_30px_-14px_rgba(190,18,60,0.5)]',
    tearBorder: 'border-[#FECDD6]',
    notchBorder: 'border-[#FECDD6]',
  },
  {
    // Midnight Sapphire Pass
    bodyGradient: 'bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7]',
    accentText: 'text-[#FDE68A]',
    badgeBg: 'bg-white/15 text-[#EFF6FF] border-white/25',
    pillBg: 'bg-black/20 border-white/15',
    stubBg: 'bg-gradient-to-b from-[#FFFDF7] to-[#EFF6FF]',
    stubBorder: 'border-[#BFDBFE]',
    stubText: 'text-[#1E3A8A]',
    codeColor: 'text-[#1D4ED8]',
    glowShadow: 'shadow-[0_14px_30px_-14px_rgba(29,78,216,0.5)]',
    tearBorder: 'border-[#BFDBFE]',
    notchBorder: 'border-[#BFDBFE]',
  },
];

const RUPEE_WATERMARK_BG =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'%3E%3Ctext x='8' y='26' fill='%23FEF3C7' fill-opacity='0.24' font-family='Poppins, Arial, sans-serif' font-size='20' font-weight='700'%3E%E2%82%B9%3C/text%3E%3C/svg%3E")`;

const COD_PENDING_THEME: TicketTheme = {
  // Golden Rupee Cash on Delivery Pass
  bodyGradient: 'bg-gradient-to-br from-[#78350F] via-[#B45309] to-[#D97706]',
  accentText: 'text-[#FEF08A]',
  badgeBg: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]',
  pillBg: 'bg-black/20 border-[#FDE68A]/40',
  stubBg: 'bg-gradient-to-b from-[#FFFBEB] to-[#FEF3C7]',
  stubBorder: 'border-[#F59E0B]',
  stubText: 'text-[#92400E]',
  codeColor: 'text-[#92400E]',
  glowShadow: 'shadow-[0_14px_30px_-14px_rgba(180,83,9,0.6)]',
  tearBorder: 'border-[#F59E0B]',
  notchBorder: 'border-[#F59E0B]',
};

const COD_COLLECTED_THEME: TicketTheme = {
  // Emerald-Gold Settled Rupee Cash Pass
  bodyGradient: 'bg-gradient-to-br from-[#FEF9C3] via-[#DCFCE7] to-[#CCFBF1]',
  accentText: 'text-[#92400E]',
  badgeBg: 'bg-[#D1FAE5] text-[#065F46] border-[#6EE7B7]',
  pillBg: 'bg-white/75 border-[#FCD34D]',
  stubBg: 'bg-[#FFFDF5]',
  stubBorder: 'border-[#FCD34D]',
  stubText: 'text-[#065F46]',
  codeColor: 'text-[#92400E]',
  glowShadow: 'shadow-[0_10px_24px_-14px_rgba(180,83,9,0.22)]',
  tearBorder: 'border-[#F59E0B]',
  notchBorder: 'border-[#FCD34D]',
  stampText: 'CASH PAID',
  stampColor: 'text-[#047857]/90',
  stampBorder: 'border-[#047857]/70',
};

function isCodPendingCoupon(coupon: StoreCoupon): boolean {
  return coupon.paymentStatus === 'Pending Cash' || (coupon.cashDueAmount || 0) > 0;
}

function isCodCoupon(coupon: StoreCoupon): boolean {
  return coupon.paymentMode === 'Cash on Delivery' || isCodPendingCoupon(coupon);
}

function getTicketTheme(coupon: StoreCoupon): TicketTheme {
  if (coupon.status === 'Collected' && isCodCoupon(coupon)) {
    return COD_COLLECTED_THEME;
  }
  if (coupon.status === 'Collected') {
    return {
      bodyGradient: 'bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#CCFBF1]',
      accentText: 'text-[#0F766E]',
      badgeBg: 'bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]',
      pillBg: 'bg-white/70 border-slate-200',
      stubBg: 'bg-[#F8FAFC]',
      stubBorder: 'border-slate-200',
      stubText: 'text-slate-700',
      codeColor: 'text-slate-700',
      glowShadow: 'shadow-[0_10px_24px_-14px_rgba(15,23,42,0.18)]',
      tearBorder: 'border-slate-300',
      notchBorder: 'border-slate-200',
      stampText: 'REDEEMED',
      stampColor: 'text-[#047857]/85',
      stampBorder: 'border-[#047857]/60',
    };
  }
  if (coupon.status === 'Transferred to Fee') {
    return {
      bodyGradient: 'bg-gradient-to-br from-[#F5F3FF] via-[#EDE9FE] to-[#E0E7FF]',
      accentText: 'text-[#5B21B6]',
      badgeBg: 'bg-white/80 text-[#5B21B6] border-[#DDD6FE]',
      pillBg: 'bg-white/65 border-[#DDD6FE]',
      stubBg: 'bg-[#FAF8FF]',
      stubBorder: 'border-[#DDD6FE]',
      stubText: 'text-[#4C1D95]',
      codeColor: 'text-[#5B21B6]',
      glowShadow: 'shadow-[0_10px_24px_-14px_rgba(91,33,182,0.2)]',
      tearBorder: 'border-[#C4B5FD]',
      notchBorder: 'border-[#DDD6FE]',
      stampText: 'FEE CREDITED',
      stampColor: 'text-[#5B21B6]/80',
      stampBorder: 'border-[#5B21B6]/55',
    };
  }
  if (coupon.status === 'Cancelled') {
    return {
      bodyGradient: 'bg-gradient-to-br from-[#FFF1F3] via-[#FFE4E8] to-[#F1F5F9]',
      accentText: 'text-[#BE123C]',
      badgeBg: 'bg-white/80 text-[#BE123C] border-[#FECDD6]',
      pillBg: 'bg-white/65 border-[#FECDD6]',
      stubBg: 'bg-[#FFF8F9]',
      stubBorder: 'border-[#FECDD6]',
      stubText: 'text-[#9F1239]',
      codeColor: 'text-[#BE123C]',
      glowShadow: 'shadow-[0_10px_24px_-14px_rgba(190,18,60,0.18)]',
      tearBorder: 'border-[#FDA4AF]',
      notchBorder: 'border-[#FECDD6]',
      stampText: 'CANCELLED',
      stampColor: 'text-[#BE123C]/80',
      stampBorder: 'border-[#BE123C]/55',
    };
  }

  if (isCodPendingCoupon(coupon)) {
    return COD_PENDING_THEME;
  }
  const lower = coupon.feeHeadName.toLowerCase();
  if (lower.includes('book')) return ACTIVE_THEMES[0];
  if (lower.includes('uniform') || lower.includes('bag')) return ACTIVE_THEMES[1];
  if (lower.includes('station') || lower.includes('art') || lower.includes('craft')) {
    return ACTIVE_THEMES[2];
  }
  let hash = 0;
  for (let i = 0; i < coupon.feeHeadName.length; i += 1) {
    hash = (hash * 31 + coupon.feeHeadName.charCodeAt(i)) % ACTIVE_THEMES.length;
  }
  return ACTIVE_THEMES[hash];
}

function getTicketIcon(feeHeadName: string) {
  const lower = feeHeadName.toLowerCase();
  if (lower.includes('book')) return BookOpen;
  if (lower.includes('uniform') || lower.includes('bag') || lower.includes('kit')) {
    return ShoppingBag;
  }
  return Ticket;
}

const BARCODE_PATTERN = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 1, 2, 3, 1];

const TicketBarcode: React.FC<{className?: string}> = ({className = 'text-slate-700'}) => (
  <div
    className={`flex items-stretch justify-center gap-[1.5px] h-5 w-full max-w-[116px] mx-auto opacity-75 ${className}`}
    aria-hidden="true"
  >
    {BARCODE_PATTERN.map((w, idx) => (
      <span
        key={idx}
        className="bg-current rounded-[1px]"
        style={{width: `${w}px`}}
      />
    ))}
  </div>
);

export const StoreCouponsPanel: React.FC<{
  student: Student;
  isParentView: boolean;
  filter?: 'all' | 'active' | 'history';
  hideWhenEmpty?: boolean;
  className?: string;
}> = ({
  student,
  isParentView,
  filter = 'all',
  hideWhenEmpty = false,
  className = 'mt-5',
}) => {
  const {
    storeCoupons,
    getBranchName,
    requestCouponFeeTransfer,
  } = useERP();

  const [qrCoupon, setQrCoupon] = useState<StoreCoupon | null>(null);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [transferTarget, setTransferTarget] = useState<StoreCoupon | null>(null);
  const [transferReason, setTransferReason] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const studentCoupons = useMemo(
    () => storeCoupons.filter((c) => c.studentId === student.id),
    [storeCoupons, student.id],
  );

  const visibleCoupons = useMemo(() => {
    if (filter === 'active') return studentCoupons.filter((c) => c.status === 'Active');
    if (filter === 'history') return studentCoupons.filter((c) => c.status !== 'Active');
    return studentCoupons;
  }, [studentCoupons, filter]);

  const pendingCount = studentCoupons.filter((c) => c.status === 'Active').length;
  const collectedCount = studentCoupons.filter((c) => c.status === 'Collected').length;
  const transferredCount = studentCoupons.filter((c) => c.status === 'Transferred to Fee').length;

  useEffect(() => {
    const activeTargets = visibleCoupons.filter((c) => c.status === 'Active');
    if (qrCoupon && !activeTargets.some((c) => c.id === qrCoupon.id)) {
      activeTargets.push(qrCoupon);
    }
    const missing = activeTargets.filter((c) => !qrDataUrls[c.id]);
    if (missing.length === 0) return;

    let cancelled = false;
    void Promise.all(
      missing.map(async (cpn) => {
        const url = await QRCode.toDataURL(cpn.qrToken, {width: 320, margin: 1});
        return [cpn.id, url] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setQrDataUrls((prev) => {
        const next = {...prev};
        for (const [id, url] of entries) next[id] = url;
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [visibleCoupons, qrCoupon, qrDataUrls]);

  const activeModalQrUrl = qrCoupon ? qrDataUrls[qrCoupon.id] || '' : '';

  const handleDownloadQr = () => {
    if (!qrCoupon || !activeModalQrUrl) return;
    const link = document.createElement('a');
    link.href = activeModalQrUrl;
    link.download = `${qrCoupon.couponCode}-${qrCoupon.feeHeadName.replace(/\s+/g, '_')}.png`;
    link.click();
  };

  const handleSubmitTransferRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || submitting) return;
    setSubmitting(true);
    setTransferError(null);
    try {
      await requestCouponFeeTransfer(transferTarget.id, transferReason.trim());
      setTransferTarget(null);
      setTransferReason('');
    } catch (err) {
      setTransferError(
        err instanceof Error ? err.message : 'Unable to submit transfer request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (hideWhenEmpty && visibleCoupons.length === 0) {
    return null;
  }

  const panelTitle =
    filter === 'active'
      ? 'Store Coupons'
      : filter === 'history'
        ? 'Redeemed Store Coupons'
        : 'Store Items & Coupons';

  const panelSubtitle =
    filter === 'active'
      ? 'Present your coupon QR at any store branch to collect items. Redeemed coupons move to Fees & Receipts.'
      : filter === 'history'
        ? 'Archive of collected store coupons and coupons credited to academic fee'
        : 'Store coupons generate automatically once a store fee head is paid in full';

  const modalTheme = qrCoupon ? getTicketTheme(qrCoupon) : ACTIVE_THEMES[0];
  const ModalIcon = qrCoupon ? getTicketIcon(qrCoupon.feeHeadName) : Ticket;

  return (
    <div className={`luxury-card rounded-2xl overflow-hidden bg-white no-print ${className}`}>
      <div className="px-3.5 py-2.5 border-b border-[#EFEBF5] bg-gradient-to-r from-[#FAF8FF] via-white to-[#FFF9FA] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#9333EA] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Ticket className="w-3.5 h-3.5" />
          </span>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
              {panelTitle}
            </h2>
            <p className="text-[10.5px] text-slate-500 leading-tight hidden sm:block">
              {panelSubtitle}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {filter !== 'history' && (
            <StatusLabel label={`${pendingCount} Active`} tone="emerald" />
          )}
          {filter !== 'active' && (
            <StatusLabel label={`${collectedCount} Collected`} tone="sky" />
          )}
          {filter === 'history' && transferredCount > 0 && (
            <StatusLabel label={`${transferredCount} Transferred`} tone="lavender" />
          )}
        </div>
      </div>

      {visibleCoupons.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 space-y-1">
          <Package className="w-6 h-6 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700">
            {filter === 'history'
              ? 'No redeemed store coupons yet'
              : filter === 'active'
                ? 'No active store coupons'
                : 'No store coupons issued yet'}
          </p>
          <p className="text-[11px]">
            {filter === 'history'
              ? 'Once a store coupon is collected at the store or transferred to academic fee, it will appear here.'
              : 'Once a store item fee head (like Books or School Bag & Uniform) is paid in full, its unique QR coupon will appear here.'}
          </p>
        </div>
      ) : (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 bg-white">
          {visibleCoupons.map((cpn) => {
            const isActive = cpn.status === 'Active';
            const isCodPending = isCodPendingCoupon(cpn);
            const isCodAny = isCodCoupon(cpn);
            const theme = getTicketTheme(cpn);
            const ItemIcon = isCodAny ? IndianRupee : getTicketIcon(cpn.feeHeadName);
            const canTransferToFee =
              isParentView &&
              isActive &&
              !isCodPending &&
              !cpn.hasPendingTransfer &&
              cpn.latestTransferStatus !== 'Pending';
            const stubQrUrl = qrDataUrls[cpn.id];
            const collectedDate = cpn.collectedAt
              ? formatShortDate(cpn.collectedAt.slice(0, 10))
              : '';
            const deliveredBranch =
              cpn.deliveredBranchName ||
              (cpn.deliveredBranchId ? getBranchName(cpn.deliveredBranchId) : 'Store');

            return (
              <div
                key={cpn.id}
                className={`relative rounded-xl border ${theme.stubBorder} shadow-sm overflow-hidden transition-transform duration-150 hover:-translate-y-0.5`}
              >
                <div className="flex flex-row items-stretch h-full min-h-[88px]">
                  {/* LEFT: SLIM COUPON BODY */}
                  <div
                    className={`relative flex-1 min-w-0 px-3 py-2.5 ${theme.bodyGradient} overflow-hidden flex flex-col justify-between gap-1.5`}
                  >
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 ${isCodAny ? 'opacity-90' : 'opacity-20'}`}
                      style={
                        isCodAny
                          ? {backgroundImage: RUPEE_WATERMARK_BG, backgroundSize: '36px 36px'}
                          : {
                              backgroundImage:
                                'radial-gradient(rgba(255,255,255,0.65) 0.8px, transparent 0.8px)',
                              backgroundSize: '12px 12px',
                            }
                      }
                    />

                    {/* Mini stamp on redeemed / settled / cancelled */}
                    {theme.stampText && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none select-none absolute top-1.5 right-1.5 rotate-[-10deg] rounded border border-dashed ${theme.stampBorder} px-1.5 py-0.5 font-black text-[7.5px] tracking-[0.12em] ${theme.stampColor} bg-white/50`}
                      >
                        {theme.stampText}
                      </div>
                    )}

                    {/* Line 1: Source & Status */}
                    <div className="relative flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center gap-0.5 text-[8.5px] font-extrabold uppercase tracking-[0.1em] ${theme.accentText} truncate`}
                      >
                        {isCodAny ? (
                          <IndianRupee className="w-2.5 h-2.5 shrink-0" />
                        ) : (
                          <Sparkles className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span>
                          {isCodPending
                            ? 'Cash on Delivery'
                            : isCodAny
                              ? 'Cash Paid'
                              : cpn.source === 'store_purchase'
                                ? 'Purchase'
                                : 'Store'}
                        </span>
                      </span>
                      {!theme.stampText && (
                        <span
                          className={`inline-flex items-center rounded-full border px-1.5 py-[1px] text-[8px] font-extrabold uppercase tracking-wide shrink-0 ${
                            isCodPending
                              ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#78350F]'
                              : cpn.latestTransferStatus === 'Pending'
                                ? 'border-amber-200/80 bg-amber-400/95 text-amber-950'
                                : theme.badgeBg
                          }`}
                        >
                          {isCodPending
                            ? `PAY ${formatINR(cpn.cashDueAmount || 0)}`
                            : cpn.latestTransferStatus === 'Pending'
                              ? 'Pending Fee'
                              : 'Ready'}
                        </span>
                      )}
                    </div>

                    {/* Line 2: Icon + Item Name */}
                    <div
                      className={`relative flex items-center gap-2 ${
                        theme.stampText ? 'pr-12' : ''
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                          isActive
                            ? 'bg-white/15 border-white/25 text-[#FDE68A]'
                            : 'bg-white/80 border-white text-slate-700'
                        }`}
                      >
                        <ItemIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                      </span>
                      <h3
                        className={`text-[13px] font-extrabold tracking-tight leading-tight truncate ${
                          isActive ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {cpn.feeHeadName}
                      </h3>
                    </div>

                    {/* Line 3: Compact single-line details */}
                    <p
                      className={`relative text-[10px] font-semibold tabular-nums truncate ${
                        isActive ? 'text-white/95' : 'text-slate-600'
                      }`}
                    >
                      <span className={isActive ? 'text-[#FDE68A] font-black' : 'text-slate-900 font-bold'}>
                        Qty {cpn.quantity}
                      </span>
                      {' · '}
                      {isCodPending ? (
                        <span className="text-[#FEF08A] font-black">
                          Cash Due: {formatINR(cpn.cashDueAmount || 0)}
                        </span>
                      ) : (
                        <span className={isActive ? 'text-white font-bold' : 'text-slate-900 font-bold'}>
                          {formatINR(cpn.paidAmount)}
                          {isCodAny ? ' Cash' : ''}
                        </span>
                      )}
                      {cpn.receiptNo ? ` · ${cpn.receiptNo}` : ''}
                    </p>

                    {cpn.status === 'Collected' && (
                      <p className="relative flex items-center gap-1 text-[9.5px] font-semibold text-[#065F46] truncate">
                        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {deliveredBranch}
                          {collectedDate ? ` · ${collectedDate}` : ''}
                          {isCodAny ? ' · Receipt sent' : ''}
                        </span>
                      </p>
                    )}

                    {cpn.latestTransferStatus === 'Rejected' &&
                      isActive &&
                      cpn.latestTransferNote && (
                        <p className="relative flex items-center gap-1 text-[9.5px] font-medium text-rose-100 truncate">
                          <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                          <span>Rejected: {cpn.latestTransferNote}</span>
                        </p>
                      )}
                  </div>

                  {/* PERFORATED TEAR LINE + TINY NOTCHES */}
                  <div className="relative shrink-0 bg-white w-0">
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1.5 -left-1.5 w-3 h-3 rounded-full bg-white border ${theme.notchBorder} z-10`}
                    />
                    <span
                      aria-hidden="true"
                      className={`absolute -bottom-1.5 -left-1.5 w-3 h-3 rounded-full bg-white border ${theme.notchBorder} z-10`}
                    />
                    <div
                      aria-hidden="true"
                      className={`border-l border-dashed ${theme.tearBorder} h-full`}
                    />
                  </div>

                  {/* RIGHT: MINI QR / BARCODE STUB */}
                  <div
                    className={`w-[88px] shrink-0 px-2 py-2 ${theme.stubBg} flex flex-col items-center justify-center gap-1 text-center`}
                  >
                    {isActive ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setQrCoupon(cpn)}
                          className="group relative rounded-lg bg-white p-1 border border-[#EFEBF5] shadow-2xs hover:shadow transition-all cursor-pointer"
                          title="Tap to enlarge QR coupon"
                        >
                          {stubQrUrl ? (
                            <img
                              src={stubQrUrl}
                              alt={`QR for ${cpn.couponCode}`}
                              className="w-12 h-12 rounded-[4px]"
                            />
                          ) : (
                            <div className="w-12 h-12 flex items-center justify-center text-slate-300">
                              <QrCode className="w-5 h-5 animate-pulse" />
                            </div>
                          )}
                          <span className="absolute inset-0 rounded-lg bg-black/0 group-hover:bg-black/20 flex items-center justify-center transition-colors">
                            <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 drop-shadow transition-opacity" />
                          </span>
                        </button>

                        <span
                          className={`block font-mono text-[8.5px] font-black tracking-tight tabular-nums leading-none ${theme.codeColor}`}
                        >
                          {cpn.couponCode}
                        </span>

                        {canTransferToFee && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferTarget(cpn);
                              setTransferReason('');
                              setTransferError(null);
                            }}
                            className="inline-flex items-center gap-0.5 rounded-md border border-[#DDD6FE] bg-white px-1.5 py-[2px] text-[8.5px] font-bold text-[#5B21B6] hover:bg-[#F5F3FF] leading-tight"
                          >
                            <ArrowRightLeft className="w-2.5 h-2.5" />
                            <span>To Fee</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="w-full space-y-1">
                        <span
                          className={`inline-flex items-center rounded-full border px-1.5 py-[1px] text-[7.5px] font-extrabold uppercase tracking-wider ${theme.badgeBg}`}
                        >
                          {cpn.status === 'Collected'
                            ? 'Claimed'
                            : cpn.status === 'Transferred to Fee'
                              ? 'Credited'
                              : 'Void'}
                        </span>
                        <div className="h-3.5 overflow-hidden flex items-center justify-center">
                          <TicketBarcode className={theme.stubText} />
                        </div>
                        <span
                          className={`block font-mono text-[8.5px] font-black tracking-tight tabular-nums leading-none ${theme.codeColor}`}
                        >
                          {cpn.couponCode}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact QR Coupon Modal */}
      <Modal
        open={Boolean(qrCoupon)}
        onClose={() => setQrCoupon(null)}
        title="Store Coupon QR"
        subtitle={qrCoupon ? `Show at any school store branch to collect your item` : undefined}
        maxWidth="max-w-xs"
      >
        {qrCoupon && (
          <div className="space-y-3.5">
            <div
              className={`rounded-2xl overflow-hidden border ${modalTheme.stubBorder} ${modalTheme.glowShadow}`}
            >
              {/* Top coloured coupon header */}
              <div className={`relative p-4 ${modalTheme.bodyGradient} text-center space-y-1.5`}>
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    isCodCoupon(qrCoupon) ? 'opacity-90' : 'opacity-20'
                  }`}
                  style={
                    isCodCoupon(qrCoupon)
                      ? {backgroundImage: RUPEE_WATERMARK_BG, backgroundSize: '36px 36px'}
                      : {
                          backgroundImage:
                            'radial-gradient(rgba(255,255,255,0.65) 1px, transparent 1px)',
                          backgroundSize: '14px 14px',
                        }
                  }
                />
                <span
                  className={`relative inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-[0.18em] ${modalTheme.accentText}`}
                >
                  {isCodCoupon(qrCoupon) ? (
                    <IndianRupee className="w-3 h-3" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>
                    {isCodPendingCoupon(qrCoupon)
                      ? 'Cash on Delivery Coupon'
                      : isCodCoupon(qrCoupon)
                        ? 'Cash Paid Store Coupon'
                        : qrCoupon.source === 'store_purchase'
                          ? 'Store Purchase'
                          : 'Sanskar Store'}
                  </span>
                </span>
                <div className="relative flex items-center justify-center gap-1.5">
                  <ModalIcon className="w-4 h-4 text-[#FDE68A]" />
                  <h3 className="text-base font-black text-white tracking-tight">
                    {qrCoupon.feeHeadName}
                  </h3>
                </div>
                <p className="relative text-[10.5px] font-semibold text-white/85">
                  {qrCoupon.studentName} · {qrCoupon.studentAdmissionNo}
                </p>
                <div className="relative flex items-center justify-center gap-1.5 pt-0.5">
                  <span className="rounded-full bg-black/20 border border-white/20 px-2 py-0.5 text-[9.5px] font-bold text-[#FDE68A] tabular-nums">
                    QTY: {String(qrCoupon.quantity).padStart(2, '0')}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[9.5px] font-black tabular-nums ${
                      isCodPendingCoupon(qrCoupon)
                        ? 'bg-[#FEF3C7] text-[#78350F] border border-[#FDE68A]'
                        : 'bg-black/20 border border-white/20 text-white'
                    }`}
                  >
                    {isCodPendingCoupon(qrCoupon)
                      ? `PAY ${formatINR(qrCoupon.cashDueAmount || 0)} CASH`
                      : formatINR(qrCoupon.paidAmount)}
                  </span>
                </div>
              </div>

              {/* Horizontal perforated tear line with side notches */}
              <div className="relative bg-white">
                <span
                  aria-hidden="true"
                  className={`absolute -left-2 -top-2 w-4 h-4 rounded-full bg-white border ${modalTheme.notchBorder} z-10`}
                />
                <span
                  aria-hidden="true"
                  className={`absolute -right-2 -top-2 w-4 h-4 rounded-full bg-white border ${modalTheme.notchBorder} z-10`}
                />
                <div
                  aria-hidden="true"
                  className={`border-t-2 border-dashed ${modalTheme.tearBorder} w-full`}
                />
              </div>

              {/* Bottom QR coupon stub */}
              <div className={`p-4 ${modalTheme.stubBg} text-center space-y-2.5`}>
                {isCodPendingCoupon(qrCoupon) && (
                  <div className="rounded-xl border border-[#F59E0B] bg-[#FEF3C7] px-3 py-1.5 text-[11px] font-bold text-[#92400E] flex items-center justify-center gap-1">
                    <IndianRupee className="w-3.5 h-3.5" />
                    <span>Collect {formatINR(qrCoupon.cashDueAmount || 0)} Cash at Pickup</span>
                  </div>
                )}
                {activeModalQrUrl ? (
                  <img
                    src={activeModalQrUrl}
                    alt={`QR Coupon ${qrCoupon.couponCode}`}
                    className="w-44 h-44 mx-auto rounded-xl bg-white p-2 border border-[#EFEBF5] shadow-sm"
                  />
                ) : (
                  <div className="w-44 h-44 mx-auto rounded-xl bg-white flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}
                <div>
                  <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    Scan At Store Counter
                  </span>
                  <p
                    className={`font-mono text-sm font-black tracking-[0.16em] ${modalTheme.codeColor} tabular-nums mt-0.5`}
                  >
                    {qrCoupon.couponCode}
                  </p>
                </div>
                <TicketBarcode className={modalTheme.stubText} />
              </div>
            </div>

            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setQrCoupon(null)}
                className={secondaryButtonClassName}
              >
                Close
              </button>
              <button
                type="button"
                disabled={!activeModalQrUrl}
                onClick={handleDownloadQr}
                className={primaryButtonClassName}
              >
                <Download className="w-4 h-4" />
                <span>Download QR</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Request Coupon to Academic Fee Modal (Parent) */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => !submitting && setTransferTarget(null)}
        title="Transfer Coupon to Academic Fee"
        subtitle="Submit a request to the branch head / admin to convert this unredeemed store coupon into Academic Fee credit"
        maxWidth="max-w-md"
      >
        {transferTarget && (
          <form onSubmit={handleSubmitTransferRequest} className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 text-xs space-y-1">
              <p className="font-bold text-slate-900">{transferTarget.feeHeadName}</p>
              <p className="text-slate-600">
                Coupon: <strong>{transferTarget.couponCode}</strong> · Amount to Credit:{' '}
                <strong className="text-[#047857]">
                  {formatINR(transferTarget.paidAmount)}
                </strong>
              </p>
            </div>

            <div>
              <FieldLabel label="Reason / Note (Optional)" />
              <textarea
                rows={3}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                maxLength={300}
                placeholder="e.g. Already purchased uniform separately, please adjust toward academic fee."
                className={`${inputClassName} h-auto py-2.5`}
              />
            </div>

            {transferError && (
              <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                {transferError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setTransferTarget(null)}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className={primaryButtonClassName}>
                <ArrowRightLeft className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Send Request'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
