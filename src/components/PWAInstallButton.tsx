import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useAppStore } from '../store/useAppStore';
import { t } from '../utils/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstallNatively, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const lang = useAppStore((s) => s.profile.preferredLang);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstallNatively && !isIOS) return null;

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'ios') {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={t(lang, 'installApp')}
        className={
          compact
            ? 'min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform'
            : 'min-h-[34px] px-3 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
        <span className={compact ? 'hidden sm:inline' : ''}>{t(lang, 'installApp')}</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-3">
          <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-2.5 sm:p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] space-y-2">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {t(lang, 'installIosTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={t(lang, 'close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2">
                <Share className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <p>
                  1. {t(lang, 'installIosStep1')}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2">
                <PlusSquare className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <p>
                  2. {t(lang, 'installIosStep2')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[34px] rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap"
            >
              {t(lang, 'understood')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
