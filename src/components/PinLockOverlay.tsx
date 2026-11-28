import { useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { t } from '../utils/i18n';

export function PinLockOverlay() {
  const isLocked = useAppStore((s) => s.isLocked);
  const unlockWithPin = useAppStore((s) => s.unlockWithPin);
  const shopName = useAppStore((s) => s.shop.name);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (!isLocked) return null;

  const handleDigit = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(false);
    if (next.length === 4) {
      const ok = unlockWithPin(next);
      if (!ok) {
        setError(true);
        setTimeout(() => setPin(''), 350);
      } else {
        setPin('');
      }
    }
  };

  const handleBackspace = () => {
    setPin((p) => p.slice(0, -1));
    setError(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex items-center justify-center p-3 pb-safe pt-safe">
      <div className="w-full max-w-xs sm:max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="text-center space-y-1.5">
          <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">{shopName}</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t(lang, 'unlockApp')}</p>
        </div>

        <div className="flex justify-center gap-3.5 py-1">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                pin.length > i
                  ? error
                    ? 'bg-red-600 border-red-600'
                    : 'bg-amber-600 border-amber-600 dark:bg-amber-400 dark:border-amber-400'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-red-600 dark:text-red-400">
            Code PIN incorrect. Veuillez réessayer.
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 sm:h-13 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-lg font-bold font-mono text-slate-950 dark:text-white transition-transform"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
            }}
            className="h-12 sm:h-13 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-500 flex items-center justify-center"
            title="Effacer"
          >
            <ShieldCheck className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 sm:h-13 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-lg font-bold font-mono text-slate-950 dark:text-white transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-12 sm:h-13 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-transform"
            aria-label="Effacer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
