import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useAppStore } from '../store/useAppStore';
import { t } from '../utils/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
  showInstalledStatus?: boolean;
}

export function PWAInstallButton({
  compact = false,
  showInstalledStatus = false,
}: PWAInstallButtonProps) {
  const {
    canInstallNatively,
    isInstalled,
    isIOS,
    isIosNonSafari,
    promptInstall,
  } = usePWAInstall();
  const lang = useAppStore((s) => s.profile.preferredLang);
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showInstalledStatus) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{t(lang, 'appInstalledStatus')}</span>
      </span>
    );
  }

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'guide') {
      setShowGuide(true);
    }
  };

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="animate-backdrop-fade fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-guide-title"
              className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Smartphone className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                  <h3
                    id="pwa-install-guide-title"
                    className="text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate"
                  >
                    {isIOS ? t(lang, 'installIosTitle') : t(lang, 'installAndroidTitle')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label={t(lang, 'close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <div className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {isIosNonSafari && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-medium">
                      {t(lang, 'installIosOpenInSafari')}
                    </div>
                  )}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <Share className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                    <p>1. {t(lang, 'installIosStep1')}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <PlusSquare className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                    <p>2. {t(lang, 'installIosStep2')}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <p>3. {t(lang, 'installIosStep3')}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <MoreVertical className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                    <p>1. {t(lang, 'installAndroidStep1')}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <Download className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                    <p>2. {t(lang, 'installAndroidStep2')}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <p>3. {t(lang, 'installAndroidStep3')}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                {canInstallNatively && (
                  <button
                    type="button"
                    onClick={async () => {
                      const outcome = await promptInstall();
                      if (outcome === 'accepted') setShowGuide(false);
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap transition-colors"
                  >
                    {t(lang, 'installDirectBtn')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex-1 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-slate-800 text-white font-bold text-xs sm:text-sm whitespace-nowrap transition-colors"
                >
                  {t(lang, 'understood')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={t(lang, 'installApp')}
        aria-label={t(lang, 'installApp')}
        className={
          compact
            ? 'min-h-[38px] px-2.5 rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-slate-800 text-indigo-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform'
            : 'min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform'
        }
      >
        <Download className={`w-4 h-4 shrink-0 ${compact ? 'text-indigo-600 dark:text-amber-400' : ''}`} />
        <span className={compact ? 'hidden sm:inline' : ''}>{t(lang, 'installApp')}</span>
      </button>

      {guideModal}
    </>
  );
}
