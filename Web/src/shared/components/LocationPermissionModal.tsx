import React, { useState } from 'react';
import { AlertTriangle, LocateFixed, MapPin } from 'lucide-react';
import {
  detectMobilePlatform,
  GeoPermissionState,
  GeoRequestError,
  getLocationSettingsHelp,
  requestCurrentCoords,
} from '../utils/locationPermission';
import {
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from './SharedUI';

export interface LocationPermissionModalProps {
  open: boolean;
  permissionState: GeoPermissionState;
  purposeText?: string;
  onClose: () => void;
  onGranted: (coords: { latitude: number; longitude: number }) => void;
  onPermissionDenied?: () => void;
}

export const LocationPermissionModal: React.FC<LocationPermissionModalProps> = ({
  open,
  permissionState,
  purposeText = 'Allow location access while using the app to capture your campus coordinates.',
  onClose,
  onGranted,
  onPermissionDenied,
}) => {
  const [requesting, setRequesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isDenied = permissionState === 'denied';
  const platform = detectMobilePlatform();
  const deniedHelp = getLocationSettingsHelp(platform);

  const handleAllow = async () => {
    if (requesting) return;
    setErrorMsg(null);
    setRequesting(true);
    try {
      const coords = await requestCurrentCoords();
      onGranted(coords);
    } catch (err) {
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        onPermissionDenied?.();
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to access device location.',
      );
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!requesting) {
          setErrorMsg(null);
          onClose();
        }
      }}
      title={isDenied ? 'Location Permission Required' : 'Allow Location Access'}
      subtitle="Android & iOS browser GPS verification"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FAF8FF] via-white to-[#F2FBF6] p-4 flex items-start gap-3">
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isDenied ? 'bg-[#FFF1F3] text-[#BE123C]' : 'bg-[#EDE9FE] text-[#6D28D9]'
            }`}
          >
            {isDenied ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <MapPin className="w-5 h-5" />
            )}
          </span>
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-slate-900">
              {isDenied
                ? 'Browser location access is currently blocked'
                : 'Enable location for this site'}
            </p>
            <p className="text-slate-600 leading-relaxed">
              {isDenied ? deniedHelp : purposeText}
            </p>
          </div>
        </div>

        {errorMsg && errorMsg !== deniedHelp && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
          <button
            type="button"
            disabled={requesting}
            onClick={() => {
              setErrorMsg(null);
              onClose();
            }}
            className={secondaryButtonClassName}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={requesting}
            onClick={handleAllow}
            className={primaryButtonClassName}
          >
            <LocateFixed className={`w-4 h-4 ${requesting ? 'animate-pulse' : ''}`} />
            <span>
              {requesting
                ? 'Requesting...'
                : isDenied
                  ? 'Retry Permission'
                  : 'Allow Location'}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
