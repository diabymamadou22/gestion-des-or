import React, { useState } from 'react';
import { AlertTriangle, Lock, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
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
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);

  const [showAdjust, setShowAdjust] = useState(false);
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState<Record<GoldForm, string>>({
    nuggets: String(shop.minStockThresholds?.nuggets ?? ''),
    powder: String(shop.minStockThresholds?.powder ?? ''),
    ingot: String(shop.minStockThresholds?.ingot ?? ''),
    jewelry: String(shop.minStockThresholds?.jewelry ?? ''),
  });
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
    const threshold = shop.minStockThresholds?.[form] ?? 0;
    const pureVal = Math.max(0, pure);
    const isLow = threshold > 0 && pureVal < threshold;
    return { form, gross, pure, threshold, isLow };
  });

  const lowStockCount = byForm.filter((item) => item.isLow).length;
  const totalGross = byForm.reduce((s, r) => s + r.gross, 0);
  const totalPure = byForm.reduce((s, r) => s + r.pure, 0);
  const totalValueXof = Math.round(Math.max(0, totalPure) * shop.buyPrice24kXof);

  const handleOpenThresholds = () => {
    setThresholdDraft({
      nuggets: shop.minStockThresholds?.nuggets ? String(shop.minStockThresholds.nuggets) : '',
      powder: shop.minStockThresholds?.powder ? String(shop.minStockThresholds.powder) : '',
      ingot: shop.minStockThresholds?.ingot ? String(shop.minStockThresholds.ingot) : '',
      jewelry: shop.minStockThresholds?.jewelry ? String(shop.minStockThresholds.jewelry) : '',
    });
    setShowThresholds(!showThresholds);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Partial<Record<GoldForm, number>> = {};
    FORMS.forEach((f) => {
      const val = Number.parseFloat(thresholdDraft[f].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        next[f] = val;
      }
    });
    updateShopSettings({ minStockThresholds: next });
    setShowThresholds(false);
  };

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
    <div className="space-y-1.5">
      {/* Total Valuation Strip */}
      <div className="px-2.5 py-2 sm:px-3 sm:py-2 rounded-xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
        <div>
          <p className="text-[11px] text-slate-400 leading-tight">Stock brut</p>
          <p className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 leading-tight">
            {formatGrams(Math.max(0, totalGross))}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-400 leading-tight">Or pur (24K)</p>
          <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5 leading-tight">
            {formatGrams(Math.max(0, totalPure))}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-800 flex sm:block items-center justify-between">
          <p className="text-[11px] text-slate-400 leading-tight">Valeur estimée</p>
          <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-400 sm:mt-0.5 leading-tight">
            {shop.buyPrice24kXof > 0 ? formatXof(totalValueXof) : 'Tarif 24K non défini'}
          </p>
        </div>
      </div>

      {/* Low Stock Alert Bar & Threshold Config Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Stock par catégorie (or fin)
          </span>
          {lowStockCount > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold">
              <AlertTriangle className="w-3 h-3" />
              {lowStockCount} alerte{lowStockCount > 1 ? 's' : ''} stock bas
            </span>
          )}
        </div>
        {role === 'admin' && (
          <button
            type="button"
            onClick={handleOpenThresholds}
            className="min-h-[28px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Seuils d&apos;alerte</span>
          </button>
        )}
      </div>

      {/* Collapsible Minimum Thresholds Settings */}
      {role === 'admin' && showThresholds && (
        <form
          onSubmit={handleSaveThresholds}
          className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-bold text-slate-950 dark:text-white">
              Seuil minimum d&apos;alerte par type (en grammes d&apos;or fin · vide = désactivé)
            </p>
            <button
              type="button"
              onClick={() => setShowThresholds(false)}
              className="min-h-[26px] min-w-[26px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {FORMS.map((f) => (
              <div key={f}>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                  {labelGoldForm(f, lang)} (g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  value={thresholdDraft[f]}
                  onChange={(e) =>
                    setThresholdDraft((prev) => ({ ...prev, [f]: e.target.value }))
                  }
                  placeholder="Ex: 50"
                  className="w-full min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[30px] px-3 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold"
            >
              Enregistrer les seuils
            </button>
          </div>
        </form>
      )}

      {/* Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
        {byForm.map((item) => {
          const pureVal = Math.max(0, item.pure);
          const grossVal = Math.max(0, item.gross);
          return (
            <div
              key={item.form}
              className={`p-2 sm:p-2.5 rounded-xl border space-y-0.5 ${
                item.isLow
                  ? 'bg-red-50/40 dark:bg-red-950/20 border-red-400 dark:border-red-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                  {labelGoldForm(item.form, lang)}
                </h3>
                {item.isLow ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-bold shrink-0">
                    <AlertTriangle className="w-2.5 h-2.5" />
                    Stock bas
                  </span>
                ) : (
                  grossVal > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      Brut {formatGrams(grossVal)}
                    </span>
                  )
                )}
              </div>
              <p
                className={`text-sm sm:text-base font-bold font-mono tabular-nums leading-tight ${
                  item.isLow
                    ? 'text-red-700 dark:text-red-400'
                    : pureVal > 0
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-400 dark:text-slate-600'
                }`}
              >
                {formatGrams(pureVal)}
              </p>
              {item.threshold > 0 && (
                <p
                  className={`text-[10px] font-mono tabular-nums ${
                    item.isLow
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  Seuil min : {formatGrams(item.threshold)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Collapsible Manual Adjustment Form */}
      {showAdjust && (
        <form
          onSubmit={handleAdjust}
          className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Ajustement / Inventaire manuel
            </h3>
            <button
              type="button"
              onClick={() => setShowAdjust(false)}
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
            <select
              disabled={role !== 'admin'}
              value={goldForm}
              onChange={(e) => setGoldForm(e.target.value as GoldForm)}
              className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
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
              className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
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
              className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs sm:text-sm"
            />
            <input
              type="number"
              step="0.01"
              disabled={role !== 'admin'}
              value={pureDelta}
              onChange={(e) => setPureDelta(e.target.value)}
              placeholder="Variation pur (g)"
              className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-1.5">
            <input
              type="text"
              disabled={role !== 'admin'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Justification (ex: Écart pesée / Fonte lingot)..."
              className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={role !== 'admin'}
              className="min-h-[34px] px-3.5 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs sm:text-sm disabled:opacity-40 whitespace-nowrap"
            >
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Movements Log */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
            Mouvements récents du stock
          </h3>
          {role === 'admin' ? (
            <button
              type="button"
              onClick={() => setShowAdjust(!showAdjust)}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajuster</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5" />
              Patron requis
            </span>
          )}
        </div>

        {stockMovements.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 py-3 text-center">
            Aucun mouvement enregistré.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {stockMovements.slice(0, 30).map((m) => (
              <div key={m.id} className="py-1 sm:py-1.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate leading-tight">
                    {m.reason}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                    {labelGoldForm(m.goldForm, lang)} ·{' '}
                    {new Date(m.localUpdatedAt).toLocaleDateString('fr-FR')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p
                      className={`font-bold text-xs leading-tight ${
                        m.pureDeltaGrams >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {m.pureDeltaGrams >= 0 ? '+' : ''}
                      {formatGrams(m.pureDeltaGrams)} pur
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight">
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
                        className="min-h-[28px] px-2 rounded-lg bg-red-700 text-white text-xs font-bold"
                      >
                        Confirmer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label="Supprimer mouvement"
                        title="Supprimer mouvement"
                        className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
