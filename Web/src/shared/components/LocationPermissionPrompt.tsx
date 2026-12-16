import React, { useEffect, useState } from 'react';
import { AlertTriangle, LocateFixed, MapPin, X } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  detectMobilePlatform,
  GeoPermissionState,
  GeoRequestError,
  getLocationSettingsHelp,
  requestCurrentCoords,
  subscribeGeoPermission,
} from '../utils/locationPermission';
import { primaryButtonClassName } from './SharedUI';

const SNOOZE_KEY = 'sanskar_geo_prompt_snoozed';

/**
 * Mobile web pre-permission prompt for Android & iOS browsers that explains why
 * location is needed and triggers the native geolocation dialog directly on tap.
 */
export const LocationPermissionPrompt: React.FC = () => {
  const { role, showToast } = useERP();
  const platform = detectMobilePlatform();
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [permState, setPermState] = useState<GeoPermissionState | 'checking'>('checking');
  const [snoozed, setSnoozed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(SNOOZE_KEY) === '1' : false,
  );
  const [requesting, setRequesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsNarrowViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isMobileBrowser = isNarrowViewport || platform !== 'desktop';

  useEffect(() => {
    if (!isMobileBrowser) return;
    return subscribeGeoPermission((state) => setPermState(state));
  }, [isMobileBrowser]);

  if (
    !isMobileBrowser ||
    role === 'parent' ||
    snoozed ||
    permState === 'checking' ||
    permState === 'granted'
  ) {
    return null;
  }

  const handleRequestLocation = async () => {
    if (requesting) return;
    setFeedback(null);
    setRequesting(true);
    try {
      await requestCurrentCoords();
      setPermState('granted');
      showToast('Location permission enabled for campus check-in');
    } catch (err) {
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setPermState('denied');
      }
      setFeedback(
        err instanceof Error ? err.message : 'Unable to detect device location.',
      );
    } finally {
      setRequesting(false);
    }
  };

  const handleDismiss = () => {
    setSnoozed(true);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(SNOOZE_KEY, '1');
    }
  };

  const isDenied = permState === 'denied';
  const deniedHelp = getLocationSettingsHelp(platform);

  return (
    <div className="no-print mb-4 rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#F2FBF6] p-3.5 shadow-sm">
      <div className="flex items-start gap-3">
        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isDenied ? 'bg-[#FFF1F3] text-[#BE123C]' : 'bg-[#EDE9FE] text-[#6D28D9]'
          }`}
        >
          {isDenied ? <AlertTriangle className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
        </span>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {isDenied ? 'Location Access Needed' : 'Allow Location Access'}
              </p>
              <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
                {isDenied
                  ? deniedHelp
                  : 'Allow location while using the app to verify campus attendance check-in.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss location prompt"
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {feedback && feedback !== deniedHelp && (
            <p className="text-[11px] font-medium text-[#BE123C]">{feedback}</p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={requesting}
              onClick={handleRequestLocation}
              className={`${primaryButtonClassName} min-h-[34px] px-3.5 py-1.5 text-xs`}
            >
              <LocateFixed className={`w-3.5 h-3.5 ${requesting ? 'animate-pulse' : ''}`} />
              <span>
                {requesting
                  ? 'Requesting...'
                  : isDenied
                    ? 'Retry Permission'
                    : 'Allow Location'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[34px] px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Not Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
