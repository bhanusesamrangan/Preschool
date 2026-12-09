import React, {useState} from 'react';
import {Download, Share, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full min-h-[38px] flex items-center justify-center gap-2 rounded-2xl border border-[#E5E0EE] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8FF] transition-colors whitespace-nowrap"
        >
          <Share className="w-4 h-4 shrink-0 text-[#6D28D9]" />
          <span>Add to Home Screen</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm luxury-card rounded-3xl overflow-hidden">
              <div className="h-[4px] w-full pastel-ribbon" />
              <div className="p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-slate-900">Install on iPhone or iPad</h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Close install instructions"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                  <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to open the app on your screen.</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-5 w-full min-h-[40px] rounded-2xl bg-[#E11D48] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#BE123C] transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] px-3.5 py-2 text-xs font-semibold text-[#B45309] shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>No internet — Trying to reconnect...</span>
    </div>
  );
};
