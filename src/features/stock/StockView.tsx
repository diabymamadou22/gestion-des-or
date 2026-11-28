import React, { useState } from 'react';
import { Lock, Plus, Scale, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm } from '../../types/domain';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm } from '../../utils/i18n';
import { StockAdjustmentSchema } from '../../utils/validation';

const FORMS: GoldForm[] = ['nuggets', 'powder', 'ingot', 'jewelry'];

export function StockView() {
  const stockMovements = useAppStore((s) => s.stockMovements);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addStockAdjustment = useAppStore((s) => s.addStockAdjustment);
  const deleteStockMovement = useAppStore((s) => s.deleteStockMovement);

  const [showAdjust, setShowAdjust] = useState(false);
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [movementType, setMovementType] = useState<'adjustment' | 'smelting'>('adjustment');
  const [grossDelta, setGrossDelta] = useState('');
  const [pureDelta, setPureDelta] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const byForm = FORMS.map((form) => {
    const moves = stockMovements.filter((m) => m.goldForm === form);
    const gross = moves.reduce((s, m) => s + m.grossDeltaGrams, 0);
    const pure = moves.reduce((s, m) => s + m.pureDeltaGrams, 0);
    const valueXof = Math.round(Math.max(0, pure) * shop.buyPrice24kXof);
    return { form, gross, pure, valueXof };
  });

  const totalGross = byForm.reduce((s, r) => s + r.gross, 0);
  const totalPure = byForm.reduce((s, r) => s + r.pure, 0);
  const totalValueXof = Math.round(Math.max(0, totalPure) * shop.buyPrice24kXof);

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const gNum = Number.parseFloat(grossDelta) || 0;
    const pNum = Number.parseFloat(pureDelta) || gNum;
    const parsed = StockAdjustmentSchema.safeParse({
      goldForm,
      movementType,
      grossDeltaGrams: gNum,
      pureDeltaGrams: pNum,
      reason,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addStockAdjustment(parsed.data);
    setGrossDelta('');
    setPureDelta('');
    setReason('');
    setShowAdjust(false);
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Total Valuation Strip */}
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5">
        <div>
          <p className="text-[11px] text-slate-400">Stock brut</p>
          <p className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-0.5">
            {formatGrams(Math.max(0, totalGross))}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-400">Équiv. or pur (24K)</p>
          <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-amber-400 mt-0.5">
            {formatGrams(Math.max(0, totalPure))}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800 flex sm:block items-center justify-between">
          <p className="text-[11px] text-slate-400">Valeur estimée</p>
          <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-400 sm:mt-0.5">
            {formatXof(totalValueXof)}
          </p>
        </div>
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {byForm.map((item) => (
          <div
            key={item.form}
            className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
          >
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
                {labelGoldForm(item.form, lang)}
              </h3>
              <Scale className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
            </div>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-950 dark:text-white">
              {formatGrams(Math.max(0, item.pure))}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
              Brut : {formatGrams(Math.max(0, item.gross))} · {formatXof(item.valueXof)}
            </p>
          </div>
        ))}
      </div>

      {/* Collapsible Manual Adjustment Form */}
      {showAdjust && (
        <form
          onSubmit={handleAdjust}
          className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Ajustement / Inventaire manuel
            </h3>
            <button
              type="button"
              onClick={() => setShowAdjust(false)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              disabled={role !== 'admin'}
              value={goldForm}
              onChange={(e) => setGoldForm(e.target.value as GoldForm)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {FORMS.map((f) => (
                <option key={f} value={f}>
                  {labelGoldForm(f, lang)}
                </option>
              ))}
            </select>
            <select
              disabled={role !== 'admin'}
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as 'adjustment' | 'smelting')}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="adjustment">Ajustement inventaire</option>
              <option value="smelting">Fonte / Transformation</option>
            </select>
            <input
              type="number"
              step="0.01"
              disabled={role !== 'admin'}
              value={grossDelta}
              onChange={(e) => setGrossDelta(e.target.value)}
              placeholder="Variation brut (g)"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
            />
            <input
              type="number"
              step="0.01"
              disabled={role !== 'admin'}
              value={pureDelta}
              onChange={(e) => setPureDelta(e.target.value)}
              placeholder="Variation pur (g)"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              disabled={role !== 'admin'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Justification (ex: Écart pesée / Fonte lingot)..."
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={role !== 'admin'}
              className="min-h-[44px] px-5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm disabled:opacity-40 whitespace-nowrap"
            >
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Movements Log */}
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-950 dark:text-white">
            Mouvements récents du stock
          </h3>
          {role === 'admin' ? (
            <button
              type="button"
              onClick={() => setShowAdjust(!showAdjust)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>Ajuster le stock</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5" />
              Ajustement réservé au Patron
            </span>
          )}
        </div>

        {stockMovements.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Aucun mouvement enregistré pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {stockMovements.slice(0, 30).map((m) => (
              <div key={m.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {m.reason}
                  </p>
                  <p className="text-xs text-slate-500">
                    {labelGoldForm(m.goldForm, lang)} ·{' '}
                    {new Date(m.localUpdatedAt).toLocaleDateString('fr-FR')}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p
                      className={`font-bold ${
                        m.pureDeltaGrams >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {m.pureDeltaGrams >= 0 ? '+' : ''}
                      {formatGrams(m.pureDeltaGrams)} pur
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.grossDeltaGrams >= 0 ? '+' : ''}
                      {formatGrams(m.grossDeltaGrams)} brut
                    </p>
                  </div>
                  {role === 'admin' &&
                    (confirmDeleteId === m.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteStockMovement(m.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                      >
                        Confirmer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label="Supprimer mouvement"
                        title="Supprimer mouvement"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
