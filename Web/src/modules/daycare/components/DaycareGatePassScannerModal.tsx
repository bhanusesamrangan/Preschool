import React, {useCallback, useEffect, useRef, useState} from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {DaycareAttendanceLog, DaycareChild} from '../../../shared/types/erp';
import {formatINR, formatShortDate, formatTime12, getInitials} from '../../../shared/utils/formatters';
import {
  getPastelAvatarClass,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

type ScannerStage =
  | 'starting-camera'
  | 'scanning'
  | 'camera-error'
  | 'submitting'
  | 'error'
  | 'success';

export type DaycareScanMode = 'auto' | 'in' | 'out';

export interface DaycareGatePassScannerModalProps {
  open: boolean;
  defaultDate: string;
  onClose: () => void;
  onScanSubmit: (input: {
    qrPayload: string;
    mode: DaycareScanMode;
    date: string;
    time: string;
  }) => Promise<{
    action: 'checkIn' | 'checkOut';
    log: DaycareAttendanceLog;
    child: DaycareChild;
  }>;
  getBranchName: (branchId: string) => string;
}

function getLocalNowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const DaycareGatePassScannerModal: React.FC<DaycareGatePassScannerModalProps> = ({
  open,
  defaultDate,
  onClose,
  onScanSubmit,
  getBranchName,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodeAtRef = useRef<number>(0);
  const detectedLockRef = useRef<boolean>(false);

  const [mode, setMode] = useState<DaycareScanMode>('auto');
  const [scanDate, setScanDate] = useState<string>(defaultDate);
  const [stage, setStage] = useState<ScannerStage>('starting-camera');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState<string>('');
  const [result, setResult] = useState<{
    action: 'checkIn' | 'checkOut';
    log: DaycareAttendanceLog;
    child: DaycareChild;
  } | null>(null);

  const modeRef = useRef<DaycareScanMode>(mode);
  const dateRef = useRef<string>(scanDate);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    dateRef.current = scanDate;
  }, [scanDate]);

  useEffect(() => {
    if (open) {
      setScanDate(defaultDate);
      setManualCode('');
    }
  }, [open, defaultDate]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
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

  const submitScannedPayload = useCallback(
    async (qrPayload: string) => {
      const cleaned = qrPayload.trim();
      if (!cleaned) return;
      setStage('submitting');
      setErrorMessage(null);
      try {
        const res = await onScanSubmit({
          qrPayload: cleaned,
          mode: modeRef.current,
          date: dateRef.current,
          time: getLocalNowHHMM(),
        });
        setResult(res);
        setManualCode('');
        setStage('success');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to record attendance from this Gate Pass QR code.',
        );
        setStage('error');
      }
    },
    [onScanSubmit],
  );

  const scanFrameLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || detectedLockRef.current) return;

    const now = performance.now();
    if (
      video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      now - lastDecodeAtRef.current >= 120
    ) {
      lastDecodeAtRef.current = now;
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.floor(video.videoWidth * scale));
      const height = Math.max(1, Math.floor(video.videoHeight * scale));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;

      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imageData.data, width, height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded && decoded.data && decoded.data.trim().length > 0) {
          detectedLockRef.current = true;
          const payload = decoded.data.trim();
          stopCamera();
          void submitScannedPayload(payload);
          return;
        }
      }
    }

    rafRef.current = window.requestAnimationFrame(scanFrameLoop);
  }, [stopCamera, submitScannedPayload]);

  const startCamera = useCallback(async () => {
    stopCamera();
    detectedLockRef.current = false;
    setResult(null);
    setErrorMessage(null);
    setStage('starting-camera');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMessage(
        'Camera access is unavailable in this browser context. You can still scan using a USB QR scanner or enter the Gate Pass token below.',
      );
      setStage('camera-error');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: 'environment'},
            width: {ideal: 1280},
            height: {ideal: 720},
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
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
      rafRef.current = window.requestAnimationFrame(scanFrameLoop);
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage(
          'Camera permission was denied. Allow camera access and tap Retry Camera, or use the Gate Pass token input below.',
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage(
          'No camera detected on this device. You can use a handheld USB QR scanner or paste the Gate Pass token below.',
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to open camera. You can still use the Gate Pass token input below.',
        );
      }
      setStage('camera-error');
    }
  }, [scanFrameLoop, stopCamera]);

  useEffect(() => {
    if (open) {
      void startCamera();
    } else {
      stopCamera();
      detectedLockRef.current = false;
    }
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  const busy = stage === 'submitting';

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim() || busy) return;
    detectedLockRef.current = true;
    stopCamera();
    void submitScannedPayload(manualCode);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) {
          stopCamera();
          onClose();
        }
      }}
      title="Scan Daycare Gate Pass QR"
      subtitle="Scan a child's Gate Pass Card to automatically log In Time or Out Time"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {/* Scan Mode & Date Strip */}
        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['auto', 'Auto In / Out', Sparkles],
                ['in', 'Check In', LogIn],
                ['out', 'Check Out', LogOut],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy}
                  onClick={() => setMode(key)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                    active
                      ? key === 'out'
                        ? 'bg-[#047857] border-[#047857] text-white shadow-2xs'
                        : 'bg-[#6D28D9] border-[#6D28D9] text-white shadow-2xs'
                      : 'bg-white border-[#E5E0EE] text-slate-700 hover:bg-[#F5F3FF]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>
                Logs at <strong className="text-slate-900">{formatTime12(getLocalNowHHMM())}</strong>
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Date:</span>
              <input
                type="date"
                aria-label="Scan Attendance Date"
                value={scanDate}
                onChange={(e) => setScanDate(e.target.value)}
                disabled={busy}
                className="h-8 rounded-lg border border-[#E5E0EE] bg-white px-2 text-xs font-semibold text-slate-800"
              />
            </div>
          </div>
        </div>

        {(stage === 'starting-camera' || stage === 'scanning') && (
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                <div className="relative h-52 w-52 max-h-full max-w-full rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]">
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

              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <QrCode className="h-3.5 w-3.5 text-emerald-300" />
                  Hold the child&apos;s Gate Pass QR inside the frame
                </div>
              </div>
            </div>
          </div>
        )}

        {stage === 'camera-error' && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="font-semibold text-sm">Camera Unavailable</p>
                <p className="leading-relaxed text-amber-900">{errorMessage}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void startCamera()}
                className={secondaryButtonClassName}
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#6D28D9]" />
                <span>Retry Camera</span>
              </button>
            </div>
          </div>
        )}

        {stage === 'submitting' && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">Verifying Gate Pass...</p>
              <p className="text-xs text-slate-500">
                Logging attendance for {formatShortDate(scanDate)}.
              </p>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-rose-950">Scan Not Recorded</p>
                  <p className="text-xs leading-relaxed text-rose-800">{errorMessage}</p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={onClose} className={secondaryButtonClassName}>
                Close
              </button>
              <button
                type="button"
                onClick={() => void startCamera()}
                className={primaryButtonClassName}
              >
                <QrCode className="h-4 w-4" />
                <span>Scan Again</span>
              </button>
            </div>
          </div>
        )}

        {stage === 'success' && result && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 space-y-3">
              <div className="flex items-center gap-3.5">
                {result.child.photoUrl ? (
                  <img
                    src={result.child.photoUrl}
                    alt={result.child.childName}
                    className="w-12 h-12 rounded-2xl object-cover object-top border border-emerald-300 shrink-0"
                  />
                ) : (
                  <span
                    className={`w-12 h-12 rounded-2xl border font-bold text-sm flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                      result.child.id,
                    )}`}
                  >
                    {getInitials(result.child.childName)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                      {result.action === 'checkIn' ? 'Checked In' : 'Checked Out'}
                    </span>
                  </div>
                  <p className="text-base font-bold text-slate-900 truncate">
                    {result.child.childName}
                  </p>
                  <p className="text-xs text-slate-600 truncate">
                    {result.child.enrollmentNo} · {getBranchName(result.child.branchId)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs rounded-xl bg-white border border-emerald-200/80 p-3 tabular-nums">
                <div>
                  <span className="text-slate-500 block">In Time</span>
                  <strong className="text-slate-900">{formatTime12(result.log.inTime)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Out Time</span>
                  <strong className="text-slate-900">
                    {result.log.outTime ? formatTime12(result.log.outTime) : 'In Daycare'}
                  </strong>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-slate-500 block">
                    {result.child.billingType === 'hourly' ? 'Stay & Fee' : 'Date'}
                  </span>
                  <strong className="text-[#047857]">
                    {result.log.durationHours > 0
                      ? `${result.log.durationHours}h${
                          result.child.billingType === 'hourly'
                            ? ` · ${formatINR(result.log.hourlyFee)}`
                            : ''
                        }`
                      : formatShortDate(result.log.date)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={onClose} className={secondaryButtonClassName}>
                Done
              </button>
              <button
                type="button"
                onClick={() => void startCamera()}
                className={primaryButtonClassName}
              >
                <QrCode className="h-4 w-4" />
                <span>Scan Next Child</span>
              </button>
            </div>
          </div>
        )}

        {/* USB / Handheld QR Scanner or Manual Pass Token Fallback */}
        {(stage === 'starting-camera' || stage === 'scanning' || stage === 'camera-error') && (
          <form
            onSubmit={handleManualSubmit}
            className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 space-y-2"
          >
            <label
              htmlFor="daycare-gate-pass-code-input"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>USB QR Scanner / Paste Gate Pass Code</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="daycare-gate-pass-code-input"
                type="text"
                data-no-autocase="true"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. DCGP:dcgp-..."
                className={inputClassName}
              />
              <button
                type="submit"
                disabled={!manualCode.trim() || busy}
                className={primaryButtonClassName}
              >
                <span>Submit</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
