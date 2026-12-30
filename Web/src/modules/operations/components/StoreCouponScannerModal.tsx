import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  IndianRupee,
  Keyboard,
  Loader2,
  PackageCheck,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {StoreCoupon, StoreCouponStockLocation} from '../../../shared/types/erp';
import {formatINR} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

type Stage =
  | 'starting-camera'
  | 'scanning'
  | 'camera-error'
  | 'looking-up'
  | 'review'
  | 'redeeming'
  | 'error'
  | 'success';

export const StoreCouponScannerPanel: React.FC<{
  open?: boolean;
  onClose?: () => void;
  onRedeemed?: (coupon: StoreCoupon) => void;
  embedded?: boolean;
}> = ({open = true, onClose, onRedeemed, embedded = false}) => {
  const {
    role,
    branches,
    branchHeadBranchId,
    getBranchName,
    lookupStoreCoupon,
    redeemStoreCoupon,
  } = useERP();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodeRef = useRef(0);
  const lockedRef = useRef(false);

  const [stage, setStage] = useState<Stage>('starting-camera');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState('');
  const [coupon, setCoupon] = useState<StoreCoupon | null>(null);
  const [stockLocations, setStockLocations] = useState<StoreCouponStockLocation[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [lockedBranchId, setLockedBranchId] = useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [selectedSizeLabel, setSelectedSizeLabel] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
  }, []);

  const performLookup = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim();
      if (!cleaned) return;
      setLastScannedCode(cleaned);
      setErrorMsg(null);
      setStage('looking-up');
      try {
        const res = await lookupStoreCoupon(cleaned);
        setCoupon(res.coupon);
        setStockLocations(res.stockLocations || []);
        setLockedBranchId(res.defaultBranchId);

        if (res.defaultBranchId) {
          setSelectedBranchId(res.defaultBranchId);
        } else {
          const bestStock = (res.stockLocations || []).find(
            (loc) => loc.stockQty >= res.coupon.quantity,
          );
          setSelectedBranchId(
            bestStock?.branchId ||
              (role === 'branch_head' ? branchHeadBranchId : res.coupon.branchId || 'COMMON'),
          );
        }
        setDeliveryNote('');
        setCashConfirmed(false);
        setStage('review');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to verify store coupon.');
        setStage('error');
      }
    },
    [lookupStoreCoupon, role, branchHeadBranchId],
  );

  const scanLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || lockedRef.current) return;

    const now = performance.now();
    if (
      video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      now - lastDecodeRef.current >= 120
    ) {
      lastDecodeRef.current = now;
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.floor(video.videoWidth * scale));
      const h = Math.max(1, Math.floor(video.videoHeight * scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (ctx) {
        ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(img.data, w, h, {inversionAttempts: 'attemptBoth'});
        if (decoded?.data?.trim()) {
          lockedRef.current = true;
          stopCamera();
          void performLookup(decoded.data.trim());
          return;
        }
      }
    }
    rafRef.current = window.requestAnimationFrame(scanLoop);
  }, [stopCamera, performLookup]);

  const startCamera = useCallback(async () => {
    stopCamera();
    lockedRef.current = false;
    setCoupon(null);
    setStockLocations([]);
    setErrorMsg(null);
    setStage('starting-camera');

    if (!navigator?.mediaDevices?.getUserMedia) {
      setErrorMsg('Camera unavailable in this browser. Enter or scan the coupon code manually below.');
      setStage('camera-error');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}},
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.setAttribute('playsinline', 'true');
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      setStage('scanning');
      rafRef.current = window.requestAnimationFrame(scanLoop);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to access camera. You can still enter the coupon code manually below.',
      );
      setStage('camera-error');
    }
  }, [stopCamera, scanLoop]);

  useEffect(() => {
    if (open) {
      void startCamera();
    } else {
      stopCamera();
      lockedRef.current = false;
    }
    return () => stopCamera();
  }, [open, startCamera, stopCamera]);

  const selectedStoreStock = useMemo(() => {
    return stockLocations.find((l) => l.branchId === selectedBranchId) || null;
  }, [stockLocations, selectedBranchId]);

  const storeHasSizes = Boolean(
    selectedStoreStock?.hasSizes && selectedStoreStock.sizes && selectedStoreStock.sizes.length > 0,
  );
  const selectedSizeObj = useMemo(() => {
    if (!storeHasSizes || !selectedStoreStock?.sizes) return null;
    return selectedStoreStock.sizes.find((s) => s.sizeLabel === selectedSizeLabel) || null;
  }, [storeHasSizes, selectedStoreStock, selectedSizeLabel]);

  useEffect(() => {
    if (!storeHasSizes || !selectedStoreStock?.sizes) {
      setSelectedSizeLabel('');
      return;
    }
    if (!selectedStoreStock.sizes.some((s) => s.sizeLabel === selectedSizeLabel)) {
      const firstMatch =
        selectedStoreStock.sizes.find((s) => s.stockQty >= (coupon?.quantity || 1)) ||
        selectedStoreStock.sizes[0];
      setSelectedSizeLabel(firstMatch?.sizeLabel || '');
    }
  }, [storeHasSizes, selectedStoreStock, selectedSizeLabel, coupon?.quantity]);

  const effectiveAvailableQty = storeHasSizes
    ? selectedSizeObj?.stockQty ?? 0
    : selectedStoreStock?.stockQty ?? 0;

  const isCodPending = Boolean(
    coupon && coupon.paymentStatus === 'Pending Cash' && (coupon.cashDueAmount || 0) > 0,
  );

  const canDeliver =
    coupon !== null &&
    coupon.status === 'Active' &&
    !coupon.hasPendingTransfer &&
    selectedStoreStock !== null &&
    (!storeHasSizes || Boolean(selectedSizeObj)) &&
    effectiveAvailableQty >= coupon.quantity &&
    (!isCodPending || cashConfirmed);

  const storeOptions = useMemo(
    () => [
      {value: 'COMMON', label: 'Main Store'},
      ...branches.map((b) => ({value: b.id, label: b.name})),
    ],
    [branches],
  );

  const handleConfirmDeliver = async () => {
    if (!coupon || !canDeliver) return;
    setErrorMsg(null);
    setStage('redeeming');
    try {
      const res = await redeemStoreCoupon({
        qrPayload: lastScannedCode || coupon.qrToken,
        branchId: selectedBranchId || undefined,
        sizeLabel: storeHasSizes ? selectedSizeLabel : undefined,
        note: deliveryNote.trim(),
        cashCollected: isCodPending ? cashConfirmed : false,
      });
      setCoupon(res.coupon);
      setStage('success');
      if (onRedeemed) onRedeemed(res.coupon);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to deliver item.');
      setStage('review');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    lockedRef.current = true;
    stopCamera();
    void performLookup(manualCode.trim());
    setManualCode('');
  };

  const content = (
    <div className="space-y-4">
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {(stage === 'starting-camera' || stage === 'scanning') && (
        <div className="relative aspect-square sm:aspect-[4/3] max-h-[52dvh] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
          <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 sm:p-8">
            <div className="relative h-44 w-44 sm:h-52 sm:w-52 max-h-full max-w-full rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]">
              <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-emerald-400" />
              <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-emerald-400" />
              <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
              <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-emerald-400" />
            </div>
          </div>
          {stage === 'starting-camera' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/75 text-white">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-300" />
              <p className="text-xs font-medium">Opening camera...</p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
              <QrCode className="h-3.5 w-3.5 text-emerald-300" />
              <span>Scan parent&apos;s Store Coupon QR code</span>
            </div>
          </div>
        </div>
      )}

      {stage === 'camera-error' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-sm">Camera Unavailable</p>
              <p className="leading-relaxed text-amber-900 mt-0.5">{errorMsg}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={() => void startCamera()} className={secondaryButtonClassName}>
              <RefreshCw className="h-3.5 w-3.5 text-[#6D28D9]" />
              <span>Retry Camera</span>
            </button>
          </div>
        </div>
      )}

      {(stage === 'looking-up' || stage === 'redeeming') && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" />
          <p className="text-sm font-semibold text-slate-900">
            {stage === 'looking-up' ? 'Verifying Store Coupon...' : 'Delivering item & updating stock...'}
          </p>
        </div>
      )}

      {stage === 'error' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-rose-950">Unable to Verify Coupon</p>
              <p className="text-xs leading-relaxed text-rose-800">{errorMsg}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            {!embedded && onClose && (
              <button type="button" onClick={onClose} className={secondaryButtonClassName}>
                Close
              </button>
            )}
            <button type="button" onClick={() => void startCamera()} className={primaryButtonClassName}>
              <QrCode className="w-4 h-4" />
              <span>Scan Again</span>
            </button>
          </div>
        </div>
      )}

      {stage === 'review' && coupon && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{coupon.feeHeadName}</p>
                <p className="text-[11px] font-semibold text-[#6D28D9] mt-0.5">
                  Coupon: {coupon.couponCode} · Receipt: {coupon.receiptNo || '—'}
                </p>
              </div>
              <StatusLabel
                label={coupon.status}
                tone={
                  coupon.status === 'Active'
                    ? 'emerald'
                    : coupon.status === 'Collected'
                      ? 'sky'
                      : coupon.status === 'Transferred to Fee'
                        ? 'lavender'
                        : 'rose'
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EAE6F0]">
              <div>
                <span className="text-slate-500 block">Student</span>
                <strong className="text-slate-900">{coupon.studentName}</strong>
                <span className="block text-[10.5px] text-slate-500">
                  {coupon.studentAdmissionNo} · {coupon.className}
                  {coupon.divisionName ? ` (${coupon.divisionName})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Enrolled Branch</span>
                <strong className="text-slate-900">
                  {coupon.branchName || getBranchName(coupon.branchId)}
                </strong>
                <span className="block text-[10.5px] text-slate-500">
                  Qty: {coupon.quantity} ·{' '}
                  {isCodPending
                    ? `COD Cash Due: ${formatINR(coupon.cashDueAmount || 0)}`
                    : `Paid ${formatINR(coupon.paidAmount)}`}
                </span>
              </div>
            </div>
          </div>

          {isCodPending && coupon.status === 'Active' && !coupon.hasPendingTransfer && (
            <div className="rounded-2xl border-2 border-[#F59E0B] bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FFEDD5] p-4 space-y-3 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#B45309] to-[#D97706] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <IndianRupee className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
                    Cash on Delivery — Collect Payment
                  </p>
                  <p className="text-lg font-black tabular-nums text-[#78350F] leading-tight mt-0.5">
                    Collect Cash: {formatINR(coupon.cashDueAmount || 0)}
                  </p>
                  <p className="text-[11px] text-[#92400E] mt-0.5 leading-snug">
                    Please collect the cash amount before handing over this item. Once submitted, the receipt will be sent automatically to the parent.
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2.5 rounded-xl bg-white/90 border border-[#F59E0B]/60 px-3 py-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cashConfirmed}
                  onChange={(e) => setCashConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#B45309]"
                />
                <span className="text-xs font-bold text-[#78350F]">
                  I have collected {formatINR(coupon.cashDueAmount || 0)} in cash from the parent
                </span>
              </label>
            </div>
          )}

          {coupon.status !== 'Active' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {coupon.status === 'Collected'
                ? `Already collected${coupon.deliveredBranchName ? ` from ${coupon.deliveredBranchName}` : ''}${coupon.deliveredBy ? ` by ${coupon.deliveredBy}` : ''}.`
                : coupon.status === 'Transferred to Fee'
                  ? 'This coupon was transferred to Academic Fee and cannot be redeemed for store items.'
                  : 'This coupon has been cancelled and cannot be redeemed.'}
            </div>
          )}

          {coupon.hasPendingTransfer && coupon.status === 'Active' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              Parent has a pending request to transfer this coupon to Academic Fee. Resolve that request before delivering.
            </div>
          )}

          {coupon.status === 'Active' && !coupon.hasPendingTransfer && (
            <>
              <div>
                <FieldLabel label="Deliver From Store" required />
                <PastelSelect
                  ariaLabel="Deliver From Store"
                  disabled={Boolean(lockedBranchId)}
                  value={selectedBranchId}
                  onChange={setSelectedBranchId}
                  options={storeOptions}
                />
                <p
                  className={`mt-1.5 text-[11px] font-semibold tabular-nums ${
                    selectedStoreStock && effectiveAvailableQty >= coupon.quantity
                      ? 'text-[#047857]'
                      : 'text-[#BE123C]'
                  }`}
                >
                  {selectedStoreStock
                    ? `Available stock${storeHasSizes && selectedSizeLabel ? ` (Size ${selectedSizeLabel})` : ''}: ${effectiveAvailableQty} · Required: ${coupon.quantity}`
                    : `No stock record found in this store · Required: ${coupon.quantity}`}
                </p>
              </div>

              {storeHasSizes && selectedStoreStock?.sizes && (
                <div>
                  <FieldLabel label="Select Size to Hand Over" required />
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {selectedStoreStock.sizes.map((sz) => {
                      const active = sz.sizeLabel === selectedSizeLabel;
                      const enough = sz.stockQty >= coupon.quantity;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => setSelectedSizeLabel(sz.sizeLabel)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                            active
                              ? 'border-[#6D28D9] bg-[#6D28D9] text-white'
                              : enough
                                ? 'border-[#DDD6FE] bg-[#FAF8FF] text-[#5B21B6] hover:bg-[#EDE9FE]'
                                : 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]'
                          }`}
                        >
                          Size {sz.sizeLabel} ({sz.stockQty})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {stockLocations.length > 0 && (
                <div className="rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 text-[11px] space-y-1">
                  <span className="font-semibold text-slate-600 block">Stock Across All Stores</span>
                  <div className="flex flex-wrap gap-1.5">
                    {stockLocations.map((loc) => (
                      <span
                        key={loc.itemId}
                        className={`px-2 py-0.5 rounded-full border tabular-nums font-medium ${
                          loc.stockQty >= coupon.quantity
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                            : 'bg-[#FFF1F3] border-[#FECDD6] text-[#BE123C]'
                        }`}
                      >
                        {loc.branchName}: {loc.stockQty}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <FieldLabel label="Delivery Note (Optional)" />
                <input
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  maxLength={300}
                  placeholder="e.g. Received by parent at counter"
                  className={inputClassName}
                />
              </div>
            </>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
            <button type="button" onClick={() => void startCamera()} className={secondaryButtonClassName}>
              Scan Another
            </button>
            {coupon.status === 'Active' && !coupon.hasPendingTransfer && (
              <button
                type="button"
                disabled={!canDeliver}
                onClick={() => void handleConfirmDeliver()}
                className={`${
                  isCodPending
                    ? 'min-h-[42px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#B45309] to-[#D97706] px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:from-[#92400E] hover:to-[#B45309] active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed'
                    : primaryButtonClassName
                }`}
              >
                {isCodPending ? (
                  <IndianRupee className="w-4 h-4" />
                ) : (
                  <PackageCheck className="w-4 h-4" />
                )}
                <span>
                  {isCodPending
                    ? `Collect ${formatINR(coupon.cashDueAmount || 0)} Cash & Deliver`
                    : `Confirm & Deliver (${coupon.quantity})`}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {stage === 'success' && coupon && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-base font-bold text-slate-900">
              {coupon.paymentMode === 'Cash on Delivery'
                ? 'Cash Collected & Item Delivered!'
                : 'Item Delivered!'}
            </p>
            <p className="text-xs text-slate-700">
              Delivered <strong>{coupon.quantity} × {coupon.feeHeadName}</strong> to{' '}
              <strong>{coupon.studentName}</strong> ({coupon.couponCode}) from{' '}
              <strong>{coupon.deliveredBranchName || getBranchName(selectedBranchId)}</strong>.
            </p>
            {coupon.paymentMode === 'Cash on Delivery' && (
              <p className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#F59E0B] px-3 py-1 text-[11px] font-bold text-[#92400E]">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>
                  {formatINR(coupon.paidAmount)} Cash Paid · Receipt auto-sent to parent (Other Collections)
                </span>
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            {!embedded && onClose && (
              <button type="button" onClick={onClose} className={secondaryButtonClassName}>
                Done
              </button>
            )}
            <button type="button" onClick={() => void startCamera()} className={primaryButtonClassName}>
              <QrCode className="w-4 h-4" />
              <span>Scan Next Coupon</span>
            </button>
          </div>
        </div>
      )}

      {(stage === 'starting-camera' || stage === 'scanning' || stage === 'camera-error') && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 space-y-2"
        >
          <label
            htmlFor="store-coupon-manual-input"
            className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600"
          >
            <Keyboard className="w-3.5 h-3.5 text-[#6D28D9]" />
            <span>Enter Coupon Code or Scan with USB Scanner</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              id="store-coupon-manual-input"
              data-no-autocase="true"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. SC26-A1B2C3 or SKSCP:..."
              className={inputClassName}
            />
            <button type="submit" disabled={!manualCode.trim()} className={primaryButtonClassName}>
              Verify
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <Modal
      open={open}
      onClose={() => {
        stopCamera();
        onClose?.();
      }}
      title="Scan Store Coupon QR"
      subtitle="Verify coupon validity and deliver store items (works across all branches if stock is available)"
      maxWidth="max-w-lg"
    >
      {content}
    </Modal>
  );
};
