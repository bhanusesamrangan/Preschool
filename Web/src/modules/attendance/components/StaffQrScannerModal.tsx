import React, {useCallback, useEffect, useRef, useState} from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {apiRequest} from '../../../shared/api/client';
import {AuditLog, StaffSelfAttendanceRecord} from '../../../shared/types/erp';
import {formatTime12} from '../../../shared/utils/formatters';
import {
  detectMobilePlatform,
  GeoRequestError,
  getLocationSettingsHelp,
  requestCurrentCoords,
} from '../../../shared/utils/locationPermission';
import {
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

type ScannerStage =
  | 'starting-camera'
  | 'scanning'
  | 'camera-error'
  | 'verifying-location'
  | 'needs-location-tap'
  | 'submitting'
  | 'error'
  | 'success';

export type StaffPunchMode = 'punchIn' | 'punchOut';

export interface StaffQrScannerModalProps {
  open: boolean;
  mode: StaffPunchMode;
  onClose: () => void;
  onVerifiedPunch: (result: {
    action: StaffPunchMode;
    record: StaffSelfAttendanceRecord;
    matchedStaffId: string | null;
    auditLog?: AuditLog;
  }) => void;
}

export const StaffQrScannerModal: React.FC<StaffQrScannerModalProps> = ({
  open,
  mode,
  onClose,
  onVerifiedPunch,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodeAtRef = useRef<number>(0);
  const detectedLockRef = useRef<boolean>(false);

  const [stage, setStage] = useState<ScannerStage>('starting-camera');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scannedPayload, setScannedPayload] = useState<string | null>(null);
  const [successRecord, setSuccessRecord] = useState<StaffSelfAttendanceRecord | null>(null);
  const [locationHelpHint, setLocationHelpHint] = useState<string | null>(null);

  const isPunchOut = mode === 'punchOut';
  const actionTitle = isPunchOut ? 'Punch Out' : 'Punch In';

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
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore video cleanup error
      }
    }
  }, []);

  const submitPunchWithCoords = useCallback(
    async (qrPayload: string, latitude: number, longitude: number) => {
      setStage('submitting');
      setErrorMessage(null);
      setLocationHelpHint(null);
      try {
        const res = await apiRequest<{
          action: StaffPunchMode;
          record: StaffSelfAttendanceRecord;
          matchedStaffId: string | null;
          auditLog?: AuditLog;
        }>('/attendance/staff/check-in', {
          method: 'POST',
          body: JSON.stringify({action: mode, qrPayload, latitude, longitude}),
        });
        setSuccessRecord(res.record);
        setStage('success');
        onVerifiedPunch(res);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : `Unable to verify ${actionTitle.toLowerCase()}. Please try scanning the branch QR again.`,
        );
        setStage('error');
      }
    },
    [actionTitle, mode, onVerifiedPunch],
  );

  const verifyLocationAndSubmit = useCallback(
    async (qrPayload: string, _fromUserGesture: boolean) => {
      setStage('verifying-location');
      setErrorMessage(null);
      setLocationHelpHint(null);
      try {
        const coords = await requestCurrentCoords();
        await submitPunchWithCoords(qrPayload, coords.latitude, coords.longitude);
      } catch (err) {
        if (err instanceof GeoRequestError) {
          const platform = detectMobilePlatform();
          setErrorMessage(err.message);
          if (err.code === 'PERMISSION_DENIED') {
            setLocationHelpHint(getLocationSettingsHelp(platform));
          }
          setStage('needs-location-tap');
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to fetch your live device location.',
        );
        setStage('needs-location-tap');
      }
    },
    [submitPunchWithCoords],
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
          setScannedPayload(payload);
          void verifyLocationAndSubmit(payload, false);
          return;
        }
      }
    }

    rafRef.current = window.requestAnimationFrame(scanFrameLoop);
  }, [stopCamera, verifyLocationAndSubmit]);

  const startCamera = useCallback(async () => {
    stopCamera();
    detectedLockRef.current = false;
    setScannedPayload(null);
    setSuccessRecord(null);
    setErrorMessage(null);
    setLocationHelpHint(null);
    setStage('starting-camera');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMessage(
        'Camera access is unavailable in this browser context. On mobile browsers, camera scanning requires an HTTPS connection (or localhost).',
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
          'Camera permission was denied. Please allow camera access in your browser site settings and tap Retry Camera.',
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage('No active camera was found on this device.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setErrorMessage(
          'Your camera appears to be in use by another app or tab. Close it and tap Retry Camera.',
        );
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to open camera for QR scanning.',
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

  const busy = stage === 'verifying-location' || stage === 'submitting';
  const verifiedBranchName = successRecord
    ? isPunchOut
      ? successRecord.punchOutBranchName || successRecord.branchName
      : successRecord.branchName
    : '';
  const verifiedTime = successRecord
    ? isPunchOut
      ? formatTime12(successRecord.checkOutTime)
      : formatTime12(successRecord.checkInTime)
    : '';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) {
          stopCamera();
          onClose();
        }
      }}
      title={`${actionTitle} Attendance`}
      subtitle="Scan any active branch Attendance QR code while on campus"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {(stage === 'starting-camera' || stage === 'scanning') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                {isPunchOut ? (
                  <LogOut className="h-3.5 w-3.5 text-rose-600" />
                ) : (
                  <LogIn className="h-3.5 w-3.5 text-indigo-600" />
                )}
                Mode: {actionTitle}
              </span>
              <span className="text-slate-500">Any active branch allowed</span>
            </div>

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
                  <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-indigo-400" />
                  <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-indigo-400" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-indigo-400" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-indigo-400" />
                </div>
              </div>

              {stage === 'starting-camera' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/75 text-white">
                  <Loader2 className="h-7 w-7 animate-spin text-indigo-300" />
                  <p className="text-xs font-medium">Opening camera...</p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <QrCode className="h-3.5 w-3.5 text-indigo-300" />
                  Point camera at the branch Attendance QR code
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <p>
                Once the QR code is detected, your live GPS location will be verified against that
                specific branch campus location to record your {actionTitle.toLowerCase()}.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stage === 'camera-error' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-900">
              <div className="flex items-start gap-3">
                <Camera className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  <p className="font-semibold">Camera could not be started</p>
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
                <RefreshCw className="h-4 w-4" />
                Retry Camera
              </button>
            </div>
          </div>
        )}

        {(stage === 'verifying-location' || stage === 'submitting') && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {stage === 'verifying-location'
                  ? 'Verifying your campus location...'
                  : `Recording ${actionTitle.toLowerCase()}...`}
              </p>
              <p className="text-xs text-slate-500">
                Matching scanned branch QR code with your live GPS coordinates.
              </p>
            </div>
          </div>
        )}

        {stage === 'needs-location-tap' && scannedPayload && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
              <div className="flex items-start gap-3">
                <LocateFixed className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1.5 text-xs text-amber-950">
                  <p className="text-sm font-semibold">Location Permission Needed</p>
                  <p className="leading-relaxed">
                    {errorMessage ||
                      'Tap below to allow browser location access so we can verify you are at the scanned branch campus.'}
                  </p>
                  {locationHelpHint && (
                    <p className="rounded-lg bg-white/80 px-2.5 py-2 text-[11px] font-medium text-amber-900">
                      {locationHelpHint}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className={secondaryButtonClassName}
              >
                <RefreshCw className="h-4 w-4" />
                Scan Again
              </button>
              <button
                type="button"
                onClick={() => void verifyLocationAndSubmit(scannedPayload, true)}
                className={primaryButtonClassName}
              >
                <LocateFixed className="h-4 w-4" />
                Verify Location & {actionTitle}
              </button>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-rose-950">
                    {actionTitle} Not Recorded
                  </p>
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
                Scan Another QR
              </button>
            </div>
          </div>
        )}

        {stage === 'success' && successRecord && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-emerald-950">
                {actionTitle} Recorded
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                Verified at <span className="font-semibold">{verifiedBranchName}</span> at{' '}
                <span className="font-semibold">{verifiedTime}</span>
              </p>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={primaryButtonClassName}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
