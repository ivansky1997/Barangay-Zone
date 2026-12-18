import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  darkSurface?: boolean;
  onInstalledToast?: () => void;
}

export function PWAInstallButton({
  compact = false,
  darkSurface = false,
  onInstalledToast,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSPopover, setShowIOSPopover] = useState(false);

  if (isInstalled) return null;

  // Chromium / Android / Desktop native install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          const accepted = await install();
          if (accepted) onInstalledToast?.();
        }}
        title="Install SmartPoblacion AI on this device"
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
        } ${
          darkSurface
            ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  // iOS Safari fallback helper
  if (isIOS) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowIOSPopover((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
          } ${
            darkSurface
              ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Share className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {showIOSPopover && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
              onClick={() => setShowIOSPopover(false)}
            />
            <div className="animate-fade-up relative z-10 w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSPopover(false)}
                  aria-label="Close install instructions"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                Tap <strong className="text-slate-900">Share</strong> in Safari, then choose{' '}
                <strong className="text-slate-900">Add to Home Screen</strong> to install SmartPoblacion AI for quick offline field access.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSPopover(false)}
                className="mt-4 w-full rounded-lg bg-slate-900 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}

export function MobileInstallBanner({
  onInstalledToast,
}: {
  onInstalledToast?: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null;

  return (
    <div className="fixed inset-x-3 bottom-[68px] z-30 flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md md:hidden">
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src="/pwa-192x192.png"
          alt="SmartPoblacion AI"
          className="h-8 w-8 rounded-lg shrink-0"
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">
            Install SmartPoblacion
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {isIOS
              ? 'Tap Share → Add to Home Screen'
              : 'Use offline on your home screen'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isInstallable && (
          <button
            type="button"
            onClick={async () => {
              const accepted = await install();
              if (accepted) {
                setDismissed(true);
                onInstalledToast?.();
              }
            }}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Install
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install banner"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
