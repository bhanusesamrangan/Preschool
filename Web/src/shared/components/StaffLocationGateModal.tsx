import React from 'react';
import {AlertTriangle, Loader2, LocateFixed, LogOut, MapPin} from 'lucide-react';
import {
  detectMobilePlatform,
  GeoPermissionState,
  getLocationSettingsHelp,
} from '../utils/locationPermission';
import {primaryButtonClassName, secondaryButtonClassName} from './SharedUI';

export interface StaffLocationGateModalProps {
  checking: boolean;
  permState: GeoPermissionState;
  errorMessage: string | null;
  requesting: boolean;
  onRetry: () => void;
  onLogout: () => void;
}

/**
 * Non-dismissible alert popup that blocks app access for all staff roles
 * (except Super Admin) whenever browser/device location access is unavailable.
 */
export const StaffLocationGateModal: React.FC<StaffLocationGateModalProps> = ({
  checking,
  permState,
  errorMessage,
  requesting,
  onRetry,
  onLogout,
}) => {
  const platform = detectMobilePlatform();
  const isDenied = permState === 'denied' || Boolean(errorMessage);
  const settingsHelp = getLocationSettingsHelp(platform);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="staff-location-gate-title"
      className="min-h-screen bg-gradient-to-br from-[#FFF5F7] via-[#FAF8FF] to-[#EFFBF6] flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white border border-[#EAE6F0] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#E11D48] via-[#F59E0B] to-[#6366F1]" />

        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <img
              src="/logo.jpg"
              alt="Sanskar Pre-school and Daycare"
              className="h-10 w-auto object-contain"
            />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700">
              Location Mandatory
            </span>
          </div>

          {checking ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <div className="space-y-1">
                <h2
                  id="staff-location-gate-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Checking Location Access...
                </h2>
                <p className="text-xs text-slate-500">
                  Verifying device GPS availability before opening the app.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  {isDenied ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : (
                    <MapPin className="h-5 w-5 text-indigo-700" />
                  )}
                </span>
                <div className="space-y-1.5 text-xs">
                  <h2
                    id="staff-location-gate-title"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Location Access Required
                  </h2>
                  <p className="text-slate-700 leading-relaxed">
                    {errorMessage ||
                      (permState === 'denied'
                        ? settingsHelp
                        : 'Location access is not available right now. Please allow browser and device location access to enter the app.')}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 leading-relaxed">
                App access is restricted for all staff members until location access is active on
                this device.
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={requesting}
                  onClick={onLogout}
                  className={`${secondaryButtonClassName} justify-center`}
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
                <button
                  type="button"
                  disabled={requesting}
                  onClick={onRetry}
                  className={`${primaryButtonClassName} justify-center`}
                >
                  <LocateFixed className={`h-4 w-4 ${requesting ? 'animate-pulse' : ''}`} />
                  {requesting
                    ? 'Verifying Location...'
                    : isDenied
                      ? 'Retry Location Check'
                      : 'Allow & Continue'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
