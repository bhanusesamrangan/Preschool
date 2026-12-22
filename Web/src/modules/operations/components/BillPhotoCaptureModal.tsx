import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AlertCircle, Camera, Check, RotateCcw, Upload} from 'lucide-react';
import {
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

export const BillPhotoCaptureModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string, fileName: string, mimeType: string) => void;
}> = ({open, onClose, onCapture}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCapturedUrl(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is not available in this browser. Use the Camera / File option below.');
      return;
    }
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 960}},
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError('Camera access was blocked or unavailable. Tap "Open Device Camera / Photo" below to attach a bill photo.');
    } finally {
      setStarting(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl(null);
      setCameraError(null);
      return;
    }
    void startCamera();
    return () => stopStream();
  }, [open, startCamera, stopStream]);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedUrl(dataUrl);
    stopStream();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCapture(reader.result, file.name || `bill-${Date.now()}.jpg`, file.type || 'image/jpeg');
        onClose();
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Take Photo of Bill"
      subtitle="Align the receipt or bill clearly in the frame and snap a photo"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFallbackFile}
          className="hidden"
        />

        {capturedUrl ? (
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden border border-[#EAE6F0] bg-slate-950 flex items-center justify-center max-h-[380px]">
              <img src={capturedUrl} alt="Captured bill preview" className="max-h-[380px] w-auto object-contain" />
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className={secondaryButtonClassName}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCapture(capturedUrl, `bill-photo-${Date.now()}.jpg`, 'image/jpeg');
                  onClose();
                }}
                className={primaryButtonClassName}
              >
                <Check className="w-4 h-4" />
                <span>Use This Photo</span>
              </button>
            </div>
          </div>
        ) : cameraError ? (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] p-5 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-[#BE123C] mx-auto" />
            <p className="text-xs font-medium text-[#9F1239]">{cameraError}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className={primaryButtonClassName}
              >
                <Upload className="w-4 h-4" />
                <span>Open Device Camera / Photo</span>
              </button>
              <button type="button" onClick={onClose} className={secondaryButtonClassName}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden border border-[#EAE6F0] bg-slate-950 aspect-[4/3] flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              {starting && (
                <span className="absolute text-xs font-medium text-white bg-slate-900/70 px-3 py-1.5 rounded-full">
                  Starting camera...
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className={secondaryButtonClassName}
              >
                <Upload className="w-4 h-4" />
                <span>Use Phone Camera App</span>
              </button>
              <button
                type="button"
                disabled={starting}
                onClick={handleSnap}
                className={primaryButtonClassName}
              >
                <Camera className="w-4 h-4" />
                <span>Capture Photo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
