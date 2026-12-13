import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide once running in standalone app window
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install App"
        className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Install</span>
        <span className="hidden sm:inline">App</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-dialog-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          >
            <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/pwa-192x192.png"
                    alt="Study Buddy Planner icon"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
                  />
                  <div>
                    <h2 id="install-app-dialog-title" className="font-display text-base font-bold text-slate-900">
                      Install Study Buddy Planner
                    </h2>
                    <p className="text-xs text-slate-500">
                      Runs in its own desktop or phone app window—no coding tools needed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {isIOS ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    iPhone / iPad (Safari)
                  </div>
                  <p>1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</p>
                  <p>2. Tap <strong>Add to Home Screen</strong> to add the app icon.</p>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    Windows / Mac / Chromebook (Edge or Chrome)
                  </div>
                  <p>
                    1. Open the app in its own browser tab (if viewing inside an embedded preview, use the fullscreen/new-tab button first).
                  </p>
                  <p>
                    2. Click the <strong>Install</strong> icon on the right side of the address bar (or open browser menu <strong>⋮ / ⋯</strong> → <strong>Apps</strong> → <strong>Install Study Buddy Planner</strong>).
                  </p>
                  <p className="text-slate-500">
                    Once installed, it appears in your Windows Start Menu and Desktop with its own icon just like Discord.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
