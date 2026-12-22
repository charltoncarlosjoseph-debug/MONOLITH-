import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const DIRECT_INSTALL_URL =
  'https://ais-pre-dooig3ebg2lbtqwd7nad3j-83373928692.asia-southeast1.run.app';

interface PWAInstallButtonProps {
  onInstalledToast?: (msg: string) => void;
}

export function PWAInstallButton({ onInstalledToast }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Suppress install button once running inside installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onInstalledToast?.('MONOLITH installed on your device');
      }
      return;
    }
    setGuideOpen(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(DIRECT_INSTALL_URL);
      setCopied(true);
      onInstalledToast?.('Direct Chrome app link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Download and install MONOLITH app"
        data-testid="pwa-install-btn"
        className="liquid-glass-button inline-flex items-center gap-1.5 p-2 sm:px-3.5 sm:py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </button>

      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-modal-title"
            data-testid="pwa-install-modal"
          >
          <div className="w-full max-w-md rounded-3xl glass-elevated p-6 space-y-5 text-neutral-950 dark:text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl overflow-hidden border glass-hairline shrink-0 bg-neutral-950 flex items-center justify-center">
                  <img src="/pwa-192x192.png" alt="MONOLITH icon" className="w-full h-full object-cover" />
                </div>
                <div>
                  <h3 id="pwa-install-modal-title" className="font-display text-lg font-bold tracking-tight">
                    Download MONOLITH App
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Install directly on Android Home Screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install dialog"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-2xl p-3.5 bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline space-y-2 text-xs leading-relaxed">
                <p className="font-semibold flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Open in Chrome directly to install</span>
                </p>
                <p className="text-neutral-600 dark:text-neutral-300">
                  Android only unlocks the app installer when opened outside the preview frame. Opening the direct Chrome link also avoids any third-party security cookie warnings.
                </p>
              </div>
            )}

            <ol className="space-y-2.5 text-xs text-neutral-700 dark:text-neutral-200 list-decimal list-inside">
              <li>
                Tap <strong>Open in Chrome</strong> below (opens MONOLITH in a normal Android Chrome tab).
              </li>
              <li>
                Tap Chrome’s top-right <strong>⋮</strong> menu and choose <strong>Add to Home screen</strong> → <strong>Install</strong>.
              </li>
              <li>
                Launch <strong>MONOLITH</strong> from your phone app drawer like a native app.
              </li>
            </ol>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <a
                href={DIRECT_INSTALL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-3 px-4 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Chrome</span>
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="liquid-glass-button py-3 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <div className="pt-2 border-t glass-hairline flex items-center justify-between gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>Need an .APK file?</span>
              <a
                href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(DIRECT_INSTALL_URL)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-neutral-900 dark:text-white underline underline-offset-2 hover:opacity-80"
              >
                Generate APK via PWABuilder →
              </a>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
