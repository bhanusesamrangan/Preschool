import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {Download, MoreVertical, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

const INSTALL_DISMISS_KEY = 'sanskar_pwa_banner_dismissed';

const InstallInstructionsModal: React.FC<{
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}> = ({open, isIOS, onClose}) => {
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-sm bg-white rounded-t-[28px] sm:rounded-3xl border border-[#EAE6F0] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[4px] w-full pastel-ribbon" />
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 rounded-full bg-slate-200 mx-auto mt-2 -mb-1"
        />
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-slate-900">
                {isIOS ? 'Install on iPhone or iPad' : 'Install App on Phone'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close install instructions"
              className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isIOS ? (
            <ol className="mt-4 space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
              <li>
                Tap the{' '}
                <strong className="inline-flex items-center gap-1 text-slate-800">
                  <Share className="w-3.5 h-3.5 text-[#6D28D9]" /> Share
                </strong>{' '}
                icon in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap <strong className="text-slate-800">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-slate-800">Add</strong> to open it like an app from your
                home screen.
              </li>
            </ol>
          ) : (
            <ol className="mt-4 space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
              <li>
                Tap the browser menu{' '}
                <strong className="inline-flex items-center gap-0.5 text-slate-800">
                  <MoreVertical className="w-3.5 h-3.5 text-[#6D28D9]" />
                </strong>{' '}
                at the top right.
              </li>
              <li>
                Tap <strong className="text-slate-800">Install app</strong> or{' '}
                <strong className="text-slate-800">Add to Home screen</strong>.
              </li>
              <li>
                Confirm <strong className="text-slate-800">Install</strong> to launch directly from
                your home screen without opening the browser.
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full min-h-[42px] rounded-2xl bg-[#E11D48] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#BE123C] active:scale-[0.98] transition-all"
          >
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] active:scale-[0.98] transition-all whitespace-nowrap"
      >
        {isIOS && !isInstallable ? (
          <Share className="w-4 h-4 shrink-0 text-[#BE123C]" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>Install App</span>
      </button>

      <InstallInstructionsModal
        open={showGuide}
        isIOS={isIOS}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
};

export const MobileInstallBanner: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(INSTALL_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(INSTALL_DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstall = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="lg:hidden px-4 py-2.5 bg-[#FAF9FC]">
        <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#FFF1F3] px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Sanskar App"
              className="w-9 h-9 rounded-xl border border-[#EAE6F0] bg-white object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                Install Sanskar App
              </p>
              <p className="text-[10.5px] text-slate-500 leading-tight truncate">
                Open directly from your home screen
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstall}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#F43F5E] px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-xs active:scale-95 transition-transform whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="h-8 w-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <InstallInstructionsModal
        open={showGuide}
        isIOS={isIOS}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-[calc(78px+env(safe-area-inset-bottom,0px))] lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] px-3.5 py-2 text-xs font-semibold text-[#B45309] shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>No internet — Trying to reconnect...</span>
    </div>
  );
};
