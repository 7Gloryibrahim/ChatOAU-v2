

import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

function Download({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>;
}

function Share({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/></svg>;
}

function Smartphone({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/></svg>;
}

function WifiOff({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 5.1-2.6"/><path d="M12 4.5a16 16 0 0 1 7 2.1"/><path d="M2 8.5a16 16 0 0 1 3-2"/><path d="M12 20h.01"/></svg>;
}

function X({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>;
}

declare global {
  namespace JSX {
    interface IntrinsicElements {
      [elementName: string]: any;
    }
  }
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`min-h-11 rounded-xl bg-[#B8860B] hover:bg-[#9E7209] text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-2.5 text-xs'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        Install ChatOAU App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`min-h-[44px] rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 text-[#0F2942] dark:text-slate-100 font-semibold hover:bg-[#EFECE6] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-2.5 text-xs'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          Install on iPhone
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                    Install ChatOAU on iOS
                  </h3>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                    Add Great Ife companion to your home screen
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  aria-label="Close iOS install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#374151] dark:text-slate-200">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#0F2942] dark:text-amber-400">1.</span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline" /></strong> button in your Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#0F2942] dark:text-amber-400">2.</span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-4 md:max-w-sm z-50 rounded-xl bg-[#0F2942] text-white px-4 py-2.5 shadow-lg border border-[#C89B2B]/40 flex items-center gap-2.5 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-[#C89B2B] shrink-0" />
      <span>
        Offline Mode — Campus Map, Directory, Fresher&apos;s Guide &amp; GPA Calculator remain available.
      </span>
    </div>
  );
}
