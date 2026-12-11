import { useCallback, useEffect, useState } from 'react';
import { Check, Delete, Lock, RotateCcw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { t } from '../utils/i18n';

export function PinLockOverlay() {
  const isLocked = useAppStore((s) => s.isLocked);
  const unlockWithPin = useAppStore((s) => s.unlockWithPin);
  const shopName = useAppStore((s) => s.shop.name);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const configuredLength = useAppStore((s) => s.profile.pinLength);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const expectedLength =
    typeof configuredLength === 'number' && configuredLength >= 4 && configuredLength <= 8
      ? configuredLength
      : null;
  const maxLen = expectedLength ?? 8;
  const dotCount = expectedLength ?? Math.max(4, Math.min(8, pin.length || 4));

  const tryUnlock = useCallback(
    (candidate: string) => {
      if (candidate.length < 4) return;
      const ok = unlockWithPin(candidate);
      if (!ok) {
        setError(true);
        setTimeout(() => setPin(''), 350);
      } else {
        setPin('');
        setError(false);
      }
    },
    [unlockWithPin]
  );

  const handleDigit = useCallback(
    (d: string) => {
      setError(false);
      setPin((prev) => (prev.length >= maxLen ? prev : prev + d));
    },
    [maxLen]
  );

  const handleBackspace = useCallback(() => {
    setPin((p) => p.slice(0, -1));
    setError(false);
  }, []);

  useEffect(() => {
    if (!isLocked || pin.length < 4) return;
    if (expectedLength !== null) {
      if (pin.length < expectedLength) return;
      const ok = unlockWithPin(pin);
      if (!ok) {
        setError(true);
        const timer = setTimeout(() => setPin(''), 350);
        return () => clearTimeout(timer);
      }
      setPin('');
      setError(false);
      return;
    }
    // Legacy PIN without stored pinLength: unlock immediately on exact match without forcing 4-digit failure
    if (unlockWithPin(pin)) {
      setPin('');
      setError(false);
    }
  }, [expectedLength, isLocked, pin, unlockWithPin]);

  useEffect(() => {
    if (!isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length >= 4) {
        e.preventDefault();
        tryUnlock(pin);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setPin('');
        setError(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, pin, handleDigit, handleBackspace, tryUnlock]);

  if (!isLocked) return null;

  return (
    <div className="animate-backdrop-fade fixed inset-0 z-50 bg-[#070b18]/92 backdrop-blur-sm flex items-center justify-center p-2.5 pb-safe pt-safe">
      <div className="animate-modal-panel w-full max-w-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 space-y-3 shadow-xl">
        <div className="text-center space-y-1">
          <div className="w-10 h-10 mx-auto rounded-xl bg-indigo-50 dark:bg-amber-400/20 text-indigo-600 dark:text-amber-400 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <h2 className="text-base font-bold text-slate-950 dark:text-white leading-tight">{shopName}</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-tight">{t(lang, 'unlockApp')}</p>
        </div>

        <div className="flex justify-center gap-2.5 py-1" aria-label="Code de sécurité masqué">
          {Array.from({ length: dotCount }, (_, i) => {
            const filled = pin.length > i;
            return (
              <div
                key={filled ? `filled-${i}` : `empty-${i}`}
                className={`w-3 h-3 rounded-full border-2 transition-colors ${
                  filled
                    ? error
                      ? 'animate-pop-in bg-red-600 border-red-600'
                      : 'animate-pop-in bg-indigo-600 border-indigo-600 dark:bg-amber-400 dark:border-amber-400'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-red-600 dark:text-red-400">
            Code de sécurité incorrect. Veuillez réessayer.
          </p>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-base font-bold font-mono text-slate-950 dark:text-white transition-transform"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError(false);
            }}
            className="h-11 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center"
            title="Effacer"
            aria-label="Effacer tout"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-base font-bold font-mono text-slate-950 dark:text-white transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-transform"
            aria-label="Effacer un chiffre"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>

        {expectedLength === null && (
          <button
            type="button"
            disabled={pin.length < 4}
            onClick={() => tryUnlock(pin)}
            className="w-full min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>Déverrouiller</span>
          </button>
        )}
      </div>
    </div>
  );
}
