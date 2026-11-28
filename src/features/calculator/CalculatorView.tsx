import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eraser,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, TransactionType } from '../../types/domain';
import {
  calculateMaliExcelRow,
  formatGrams,
  formatXof,
  INTERNATIONAL_GOLD_DENSITY_BAREME,
} from '../../utils/goldMath';
import { labelGoldForm } from '../../utils/i18n';
import { generateSafeId } from '../../utils/validation';

export function CalculatorView() {
  const shop = useAppStore((s) => s.shop);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const weighingRows = useAppStore((s) => s.weighingRows);
  const addWeighingRow = useAppStore((s) => s.addWeighingRow);
  const removeWeighingRow = useAppStore((s) => s.removeWeighingRow);
  const clearWeighingRows = useAppStore((s) => s.clearWeighingRows);
  const setPrefillTransaction = useAppStore((s) => s.setPrefillTransaction);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);

  const [mode, setMode] = useState<TransactionType>('buy');
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [baseInput, setBaseInput] = useState<string>(String(shop.buyPrice24kXof || 70000));
  const [weightInput, setWeightInput] = useState<string>('385.95');
  const [waterInput, setWaterInput] = useState<string>('21.4');
  const [manualCaratInput, setManualCaratInput] = useState<string>('');
  const [useStandardDesignation, setUseStandardDesignation] = useState<boolean>(false);
  const [lossInput, setLossInput] = useState<string>(String(shop.lossPercent || 0));
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showBareme, setShowBareme] = useState<boolean>(false);
  const [addedFeedback, setAddedFeedback] = useState<boolean>(false);

  const baseVal = Number.parseFloat(baseInput.replace(',', '.')) || 0;
  const weightVal = Number.parseFloat(weightInput.replace(',', '.')) || 0;
  const waterVal = Number.parseFloat(waterInput.replace(',', '.')) || 0;
  const manualCaratVal =
    manualCaratInput.trim() !== ''
      ? Number.parseFloat(manualCaratInput.replace(',', '.'))
      : null;
  const lossVal = Number.parseFloat(lossInput.replace(',', '.')) || 0;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightVal,
    waterGrams: waterVal,
    manualCarat: Number.isFinite(manualCaratVal) ? manualCaratVal : null,
    useStandardDesignation,
    lossPercent: lossVal,
  });

  const handleModeSwitch = (nextMode: TransactionType) => {
    setMode(nextMode);
    setBaseInput(
      String(nextMode === 'buy' ? shop.buyPrice24kXof : shop.sellPrice24kXof)
    );
  };

  const handleClear = () => {
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setLossInput('0');
  };

  const handleAddToTable = () => {
    if (calc.weightGrams <= 0) return;
    addWeighingRow({
      id: generateSafeId('lot'),
      label: `Lot ${weighingRows.length + 1}`,
      base24kXof: calc.base24kXof,
      weightGrams: calc.weightGrams,
      waterGrams: calc.waterGrams,
      density: calc.density,
      carat: calc.carat,
      unitPriceForCaratXof: calc.unitPriceForCaratXof,
      totalXof: calc.totalXof,
      goldForm,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1200);
  };

  const handleSaveAsTransaction = () => {
    if (calc.weightGrams <= 0) return;
    setPrefillTransaction({
      id: generateSafeId('conv'),
      timestamp: new Date().toISOString(),
      mode,
      inputWeight: calc.weightGrams,
      unit: 'g',
      grossGrams: calc.weightGrams,
      waterGrams: calc.waterGrams > 0 ? calc.waterGrams : undefined,
      density: calc.density > 0 ? Number(calc.density.toFixed(4)) : undefined,
      carat: calc.carat,
      goldForm,
      purityThousandths: Math.round(calc.purityThousandths),
      lossPercent: lossVal,
      netPureGrams: calc.pureGrams,
      pricePerGram24kXof: calc.base24kXof,
      totalXof: calc.totalXof,
      totalUsd: calc.totalXof / (shop.usdToXof || 608),
      totalEur: calc.totalXof / (shop.eurToXof || 655.957),
    });
    setNewTransactionModalOpen(true);
  };

  const handleSaveAllTableAsTransaction = () => {
    if (weighingRows.length === 0) return;
    const totalWeight = weighingRows.reduce((s, r) => s + r.weightGrams, 0);
    const totalAmount = weighingRows.reduce((s, r) => s + r.totalXof, 0);
    const totalWater = weighingRows.reduce((s, r) => s + r.waterGrams, 0);
    const avgBase = weighingRows[0]?.base24kXof || baseVal;
    const weightedCarat =
      totalWeight > 0
        ? weighingRows.reduce((s, r) => s + r.carat * r.weightGrams, 0) / totalWeight
        : 22;

    setPrefillTransaction({
      id: generateSafeId('conv'),
      timestamp: new Date().toISOString(),
      mode,
      inputWeight: totalWeight,
      unit: 'g',
      grossGrams: totalWeight,
      waterGrams: totalWater > 0 ? totalWater : undefined,
      density: totalWater > 0 ? Number((totalWeight / totalWater).toFixed(4)) : undefined,
      carat: Number(weightedCarat.toFixed(2)),
      goldForm: weighingRows[0]?.goldForm || goldForm,
      purityThousandths: Math.round((weightedCarat / 24) * 1000),
      lossPercent: 0,
      netPureGrams: totalWeight * (weightedCarat / 24),
      pricePerGram24kXof: avgBase,
      totalXof: totalAmount,
      totalUsd: totalAmount / (shop.usdToXof || 608),
      totalEur: totalAmount / (shop.eurToXof || 655.957),
    });
    setNewTransactionModalOpen(true);
  };

  const tableTotalWeight = weighingRows.reduce((s, r) => s + r.weightGrams, 0);
  const tableTotalAmount = weighingRows.reduce((s, r) => s + r.totalXof, 0);

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Main Clean 2-Column Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
        {/* Left: 3 Simple Inputs */}
        <div className="lg:col-span-7 p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-3 sm:gap-4">
          <div className="space-y-3 sm:space-y-4">
            {/* Mode Switch + Clear */}
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('buy')}
                  className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                    mode === 'buy'
                      ? 'bg-amber-700 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Achat
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('sell')}
                  className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                    mode === 'sell'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Vente
                </button>
              </div>

              <button
                type="button"
                onClick={handleClear}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Effacer</span>
              </button>
            </div>

            {/* Step 1, 2, 3: BASSE / POIDS / EAUX — Poids & Eaux side-by-side on iPhone */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  1. Basse (24K / g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="500"
                  min="0"
                  value={baseInput}
                  onChange={(e) => setBaseInput(e.target.value)}
                  placeholder="70000"
                  className="w-full min-h-[44px] sm:min-h-[48px] px-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-base sm:text-lg font-bold text-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  2. Poids (g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder="385.95"
                  className="w-full min-h-[44px] sm:min-h-[48px] px-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-base sm:text-lg font-bold text-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  3. Eaux (g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={waterInput}
                  onChange={(e) => {
                    setWaterInput(e.target.value);
                    if (e.target.value.trim() !== '') setManualCaratInput('');
                  }}
                  placeholder="21.4"
                  className="w-full min-h-[44px] sm:min-h-[48px] px-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-base sm:text-lg font-bold text-slate-950 dark:text-white"
                />
              </div>
            </div>

            {/* Step 4: CARAT */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0">
                    4. Carat :
                  </span>
                  {[24, 22, 21, 18, 14].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setManualCaratInput(String(c))}
                      className={`min-h-[36px] px-2.5 rounded-lg border font-mono text-xs font-bold transition-colors shrink-0 ${
                        Math.abs(calc.carat - c) < 0.05
                          ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-600'
                      }`}
                    >
                      {c}K
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="1"
                    max="24"
                    value={manualCaratInput}
                    onChange={(e) => setManualCaratInput(e.target.value)}
                    placeholder={`Auto ${calc.carat.toFixed(1)}K`}
                    className="w-28 min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 font-mono text-sm font-bold text-slate-950 dark:text-white"
                  />
                  {manualCaratInput.trim() !== '' && calc.density > 0 && (
                    <button
                      type="button"
                      onClick={() => setManualCaratInput('')}
                      className="text-xs font-semibold text-amber-800 dark:text-amber-400 underline shrink-0"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>

              {/* International Scale Mode + Quick Table Toggle */}
              {calc.density > 0 && manualCaratInput.trim() === '' && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500">Barème :</span>
                    <button
                      type="button"
                      onClick={() => setUseStandardDesignation(false)}
                      className={`min-h-[32px] px-2.5 rounded-lg font-semibold whitespace-nowrap ${
                        !useStandardDesignation
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Exact (0,1K)
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseStandardDesignation(true)}
                      className={`min-h-[32px] px-2.5 rounded-lg font-semibold whitespace-nowrap ${
                        useStandardDesignation
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Standard ({calc.standardDesignation ? calc.standardDesignation.label : '—'})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBareme(!showBareme)}
                    className="font-semibold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                  >
                    {showBareme ? 'Masquer barème' : 'Barème int.'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Options (Gold Form + Loss %) */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowOptions(!showOptions)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {showOptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>
                Options : {labelGoldForm(goldForm, lang)} · Perte {lossVal}%
              </span>
            </button>

            {showOptions && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGoldForm(f)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold ${
                        goldForm === f
                          ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {labelGoldForm(f, lang)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Perte (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={lossInput}
                    onChange={(e) => setLossInput(e.target.value)}
                    className="w-20 min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Clean Instant Total & 2 Actions */}
        <div className="lg:col-span-5 p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white flex flex-col justify-between gap-3 sm:gap-4">
          <div className="space-y-2.5 sm:space-y-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-400">
                Montant ({mode === 'buy' ? 'Achat' : 'Vente'})
              </p>
              <p className="text-2xl sm:text-3xl font-bold font-mono mt-0.5 text-white tabular-nums">
                {formatXof(calc.totalXof)}
              </p>
            </div>

            <div className="divide-y divide-slate-800 text-xs sm:text-sm">
              <div className="py-1.5 sm:py-2 flex justify-between gap-2">
                <span className="text-slate-400">Densité (Poids ÷ Eaux)</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {calc.density > 0 ? calc.density.toFixed(4) : '—'}
                </span>
              </div>
              <div className="py-1.5 sm:py-2 flex justify-between items-center gap-2">
                <span className="text-slate-400">Carat ({Math.round(calc.purityThousandths)}‰)</span>
                <div className="text-right">
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {calc.carat.toFixed(1)} K
                  </span>
                  {calc.density > 0 && (
                    <p className="text-[10px] text-slate-400 leading-tight">
                      {calc.standardDesignation
                        ? `Norme int. : ${calc.standardDesignation.label} (${calc.standardDesignation.thousandths}‰)`
                        : 'Hors norme (< 8K)'}
                    </p>
                  )}
                </div>
              </div>
              <div className="py-1.5 sm:py-2 flex justify-between gap-2">
                <span className="text-slate-400">U/Base (Prix du g)</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {calc.unitPriceForCaratXof.toLocaleString('fr-FR', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  FCFA
                </span>
              </div>
              <div className="py-1.5 sm:py-2 flex justify-between gap-2">
                <span className="text-slate-400">Poids pesé</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {formatGrams(calc.weightGrams, 2)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-1 gap-2">
            <button
              type="button"
              onClick={handleSaveAsTransaction}
              disabled={calc.weightGrams <= 0}
              className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm sm:text-base px-4 flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Enregistrer &amp; Reçu PDF</span>
            </button>

            <button
              type="button"
              onClick={handleAddToTable}
              disabled={calc.weightGrams <= 0}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-100 font-semibold text-xs sm:text-sm px-4 flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              {addedFeedback ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {addedFeedback ? 'Ligne ajoutée' : 'Ajouter au tableau (plusieurs lots)'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible International Density -> Carat Barème */}
      {showBareme && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                Barème international · Densité → Carat
              </h3>
              <p className="text-[11px] text-slate-500">
                Or jaune &amp; alliages standards (pesée air / eau)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBareme(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              Fermer
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-2 px-3 text-left font-bold">Désignation</th>
                  <th className="py-2 px-3 text-right font-bold">Titre</th>
                  <th className="py-2 px-3 text-right font-bold">Densité</th>
                  <th className="py-2 px-3 text-right font-bold">Plage norme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {INTERNATIONAL_GOLD_DENSITY_BAREME.map((row) => {
                  const isMatch = calc.standardDesignation?.carat === row.carat;
                  return (
                    <tr
                      key={row.carat}
                      className={`whitespace-nowrap ${
                        isMatch ? 'bg-amber-50 dark:bg-amber-950/30 font-bold' : ''
                      }`}
                    >
                      <td className="py-2 px-3 font-sans font-bold text-slate-950 dark:text-white">
                        {row.label}
                        {isMatch && (
                          <span className="ml-1.5 text-xs text-amber-800 dark:text-amber-400">
                            · Détecté
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                        {row.thousandths}‰
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-950 dark:text-white">
                        {row.density.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                        {row.rangeLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Excel-Style Multi-Lot Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
            Tableau de pesée ({weighingRows.length} lot{weighingRows.length > 1 ? 's' : ''})
          </h3>
          {weighingRows.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={clearWeighingRows}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Vider
              </button>
              <button
                type="button"
                onClick={handleSaveAllTableAsTransaction}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
              >
                Valider ({formatXof(tableTotalAmount)})
              </button>
            </div>
          )}
        </div>

        {weighingRows.length === 0 ? (
          <p className="p-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Ajoutez plusieurs pesées ici pour calculer le total d&apos;un même client.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-2 px-3 text-left font-bold">LOT</th>
                  <th className="py-2 px-3 text-right font-bold">BASSE</th>
                  <th className="py-2 px-3 text-right font-bold">POIDS</th>
                  <th className="py-2 px-3 text-right font-bold">EAUX</th>
                  <th className="py-2 px-3 text-right font-bold">DENSITÉ</th>
                  <th className="py-2 px-3 text-right font-bold">CARAT</th>
                  <th className="py-2 px-3 text-right font-bold">U/BASE</th>
                  <th className="py-2 px-3 text-right font-bold">MONTANT</th>
                  <th className="py-2 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {weighingRows.map((row) => (
                  <tr key={row.id} className="whitespace-nowrap">
                    <td className="py-2 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                      {row.label}
                    </td>
                    <td className="py-2 px-3 text-right">{row.base24kXof.toLocaleString('fr-FR')}</td>
                    <td className="py-2 px-3 text-right font-semibold">{row.weightGrams.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">
                      {row.waterGrams > 0 ? row.waterGrams.toFixed(2) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {row.density > 0 ? row.density.toFixed(4) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-amber-800 dark:text-amber-400">
                      {row.carat.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {row.unitPriceForCaratXof.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-950 dark:text-white">
                      {formatXof(row.totalXof)}
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeWeighingRow(row.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-amber-50/70 dark:bg-amber-950/30 border-t-2 border-slate-200 dark:border-slate-700 font-mono font-bold whitespace-nowrap">
                  <td className="py-2.5 px-3 font-sans text-slate-950 dark:text-white">TOTAL</td>
                  <td />
                  <td className="py-2.5 px-3 text-right text-slate-950 dark:text-white">
                    {tableTotalWeight.toFixed(2)} g
                  </td>
                  <td colSpan={4} />
                  <td className="py-2.5 px-3 text-right text-amber-800 dark:text-amber-400 text-sm sm:text-base">
                    {formatXof(tableTotalAmount)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
