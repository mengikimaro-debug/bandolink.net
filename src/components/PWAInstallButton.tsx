import React, { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallButtonProps {
  compact?: boolean;
  showGuideWhenUnavailable?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showGuideWhenUnavailable = true,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { lang } = useLanguage();
  const isSw = lang === 'sw';
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide automatically if already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS && !showGuideWhenUnavailable) {
    return null;
  }

  const buttonLabel = compact
    ? isSw
      ? 'Sakinisha'
      : 'Install'
    : isIOS
      ? isSw
        ? 'Sakinisha (iPhone)'
        : 'Install on iOS'
      : isSw
        ? 'Sakinisha App'
        : 'Install App';

  async function handleClick() {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuideModal(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-ace-400/40 bg-ace-300 text-[#12181D] hover:bg-ace-200 font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{buttonLabel}</span>
      </button>

      {showGuideModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-ace-400/30 bg-[#1B2229] p-6 shadow-2xl text-[#F0F4F6]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-ace-500/20 border border-ace-400/35 flex items-center justify-center text-ace-200">
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="pwa-install-guide-title" className="text-base font-bold text-[#F0F4F6]">
                    {isIOS
                      ? isSw
                        ? 'Sakinisha kwenye iPhone / iPad'
                        : 'Install on iPhone / iPad'
                      : isSw
                        ? 'Sakinisha App ya BandoLink Mteja'
                        : 'Install BandoLink Customer App'}
                  </h3>
                  <p className="text-xs text-smoke-300">
                    {isSw ? 'Fungua moja kwa moja kutoka skrini ya simu' : 'Launch directly from your home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={isSw ? 'Funga mwongozo' : 'Close guide'}
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-smoke-300 hover:text-[#F0F4F6] hover:bg-smoke-700/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#DCE4EA]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">01</span>
                  <span>
                    {isSw ? (
                      <>
                        Bonyeza kitufe cha <strong>Share</strong>{' '}
                        <Share2 className="inline w-3.5 h-3.5 text-ace-300" aria-hidden="true" />{' '}
                        chini ya kivinjari cha Safari.
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong>{' '}
                        <Share2 className="inline w-3.5 h-3.5 text-ace-300" aria-hidden="true" />{' '}
                        button in Safari toolbar.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">02</span>
                  <span>
                    {isSw ? (
                      <>
                        Shuka chini kisha bonyeza <strong>Add to Home Screen</strong>.
                      </>
                    ) : (
                      <>
                        Scroll down and tap <strong>Add to Home Screen</strong>.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">03</span>
                  <span>
                    {isSw
                      ? 'Bonyeza Add ili App ya BandoLink Mteja ionekane kwenye skrini yako.'
                      : 'Tap Add so the BandoLink Customer App appears on your home screen.'}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[#DCE4EA]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">01</span>
                  <span>
                    {isSw
                      ? 'Fungua anwani ya /app moja kwa moja kwenye Chrome (Android) au Safari (iPhone).'
                      : 'Open the /app URL directly in Chrome (Android) or Safari (iPhone).'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">02</span>
                  <span>
                    {isSw
                      ? 'Kwenye Android Chrome: bonyeza menyu (⋮) kisha chagua "Install app" au "Add to Home screen".'
                      : 'On Android Chrome: tap the browser menu (⋮) and choose "Install app" or "Add to Home screen".'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-ace-300 mt-0.5">03</span>
                  <span>
                    {isSw
                      ? 'App itafunguka kama programu kamili ya simu na kuhifadhi historia ya mabando yako.'
                      : 'The app opens in standalone mode and keeps your bundle history ready.'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-lg bg-ace-300 hover:bg-ace-200 py-2.5 text-sm font-semibold text-[#12181D] transition-colors cursor-pointer"
            >
              {isSw ? 'Nimeelewa' : 'Got it'}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};
