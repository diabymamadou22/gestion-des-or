import { useEffect, useRef, useState } from 'react';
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
import type { ConverterSnapshot, GoldForm, GoldUnit, TransactionType } from '../../types/domain';
import {
  aggregateWeighingLots,
  calculateMaliExcelRow,
  convertWeightToGrams,
  formatCurrency,
  formatGrams,
  formatXof,
  GOLD_BAREME_COLUMNS,
} from '../../utils/goldMath';
import { labelGoldForm, t } from '../../utils/i18n';
import { generateSafeId } from '../../utils/validation';

const UNIT_OPTIONS: { id: GoldUnit; label: string }[] = [
  { id: 'g', label: 'g' },
  { id: 'kg', label: 'kg' },
  { id: 'oz', label: 'oz' },
  { id: 'tola', label: 'Tola' },
  { id: 'mithqal', label: 'Mithqal' },
];

export function CalculatorView() {
  const shop = useAppStore((s) => s.shop);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const weighingRows = useAppStore((s) => s.weighingRows);
  const addWeighingRow = useAppStore((s) => s.addWeighingRow);
  const removeWeighingRow = useAppStore((s) => s.removeWeighingRow);
  const clearWeighingRows = useAppStore((s) => s.clearWeighingRows);
  const setPrefillTransaction = useAppStore((s) => s.setPrefillTransaction);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);
  const addConverterSnapshot = useAppStore((s) => s.addConverterSnapshot);

  const [mode, setMode] = useState<TransactionType>('buy');
  const [unit, setUnit] = useState<GoldUnit>(shop.defaultUnit || 'g');
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const savedModeRate = mode === 'buy' ? shop.buyPrice24kXof : shop.sellPrice24kXof;
  const [baseInput, setBaseInput] = useState<string>('');
  const baseEditedRef = useRef(false);
  const [weightInput, setWeightInput] = useState<string>('');
  const [waterInput, setWaterInput] = useState<string>('');
  const [manualCaratInput, setManualCaratInput] = useState<string>('');
  const [useStandardDesignation, setUseStandardDesignation] = useState<boolean>(false);
  const [lossInput, setLossInput] = useState<string>('');
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showBareme, setShowBareme] = useState<boolean>(false);
  const [baremeRange, setBaremeRange] = useState<'low' | 'high'>('low');
  const [addedFeedback, setAddedFeedback] = useState<boolean>(false);

  useEffect(() => {
    // Keep fields empty by default; only clear if user hasn't typed
    if (!baseEditedRef.current) {
      setBaseInput('');
    }
  }, [mode]);

  const handleModeSwitch = (nextMode: TransactionType) => {
    setMode(nextMode);
    baseEditedRef.current = false;
    setBaseInput('');
  };

  const baseVal = Number.parseFloat(baseInput.replace(',', '.')) || 0;
  const rawWeightVal = Number.parseFloat(weightInput.replace(',', '.')) || 0;
  const weightValGrams = convertWeightToGrams(rawWeightVal, unit);
  const waterVal = Number.parseFloat(waterInput.replace(',', '.')) || 0;
  const manualCaratVal =
    manualCaratInput.trim() !== ''
      ? Number.parseFloat(manualCaratInput.replace(',', '.'))
      : null;
  const lossVal = Number.parseFloat(lossInput.replace(',', '.')) || 0;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightValGrams,
    waterGrams: waterVal,
    manualCarat: Number.isFinite(manualCaratVal) ? manualCaratVal : null,
    useStandardDesignation,
    lossPercent: lossVal,
  });

  const totalUsd = calc.totalXof / (shop.usdToXof || 608);
  const totalEur = calc.totalXof / (shop.eurToXof || 655.957);

  const handleClear = () => {
    baseEditedRef.current = false;
    setBaseInput('');
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setLossInput('');
  };

  const handleAddToTable = () => {
    if (calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0) return;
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
      lossPercent: lossVal,
      pureGrams: calc.pureGrams,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1200);
  };

  const handleSaveAsTransaction = () => {
    if (calc.weightGrams <= 0 || calc.carat <= 0) return;
    const snap: ConverterSnapshot = {
      id: generateSafeId('conv'),
      timestamp: new Date().toISOString(),
      mode,
      inputWeight: rawWeightVal,
      unit,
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
      exactTotalXof: calc.totalXof,
      totalUsd,
      totalEur,
    };
    addConverterSnapshot(snap);
    setPrefillTransaction(snap);
    setNewTransactionModalOpen(true, mode);
  };

  const handleSaveAllTableAsTransaction = () => {
    if (weighingRows.length === 0) return;
    const agg = aggregateWeighingLots(weighingRows, baseVal);
    const snap: ConverterSnapshot = {
      id: generateSafeId('conv'),
      timestamp: new Date().toISOString(),
      mode,
      inputWeight: agg.totalWeightGrams,
      unit: 'g',
      grossGrams: agg.totalWeightGrams,
      waterGrams: agg.totalWaterGrams > 0 ? agg.totalWaterGrams : undefined,
      density: agg.density,
      carat: agg.weightedCarat,
      goldForm: weighingRows[0]?.goldForm || goldForm,
      purityThousandths: Math.round((agg.weightedCarat / 24) * 1000),
      lossPercent: agg.weightedLossPercent,
      netPureGrams: agg.totalNetPureGrams,
      pricePerGram24kXof: agg.effectiveBase24kXof,
      totalXof: agg.totalAmountXof,
      exactTotalXof: agg.totalAmountXof,
      totalUsd: agg.totalAmountXof / (shop.usdToXof || 608),
      totalEur: agg.totalAmountXof / (shop.eurToXof || 655.957),
      notesHint: agg.notesHint,
    };
    addConverterSnapshot(snap);
    setPrefillTransaction(snap);
    setNewTransactionModalOpen(true, mode);
  };

  const tableTotalWeight = weighingRows.reduce((s, r) => s + r.weightGrams, 0);
  const tableTotalAmount = weighingRows.reduce((s, r) => s + r.totalXof, 0);

  return (
    <div className="space-y-1.5">
      {/* Main Clean 2-Column Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 items-stretch">
        {/* Left: 3 Simple Inputs */}
        <div className="lg:col-span-7 p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-1.5">
          <div className="space-y-1.5">
            {/* Header + Mode Switch + Clear */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h2 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
                Pesée &amp; Évaluation
              </h2>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('buy')}
                    className={`min-h-[24px] px-2 rounded-md text-[11px] font-bold transition-colors ${
                      mode === 'buy'
                        ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Achat
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('sell')}
                    className={`min-h-[24px] px-2 rounded-md text-[11px] font-bold transition-colors ${
                      mode === 'sell'
                        ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Vente
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{t(lang, 'clear')}</span>
                </button>
              </div>
            </div>

            {/* Step 1, 2, 3: BASSE / POIDS (+ UNITÉ) / EAUX */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <div className="col-span-2 sm:col-span-1">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t(lang, 'baseLabel')} ({mode === 'buy' ? 'Achat' : 'Vente'})
                  </label>
                  {savedModeRate > 0 && baseInput === '' && (
                    <button
                      type="button"
                      onClick={() => {
                        baseEditedRef.current = true;
                        setBaseInput(String(savedModeRate));
                      }}
                      className="text-[10px] font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                    >
                      {formatXof(savedModeRate)}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={baseInput}
                  onChange={(e) => {
                    baseEditedRef.current = true;
                    setBaseInput(e.target.value);
                  }}
                  placeholder="Votre prix 24K"
                  className="w-full min-h-[36px] px-2 rounded-lg border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-sm sm:text-base font-bold text-slate-950 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t(lang, 'weightLabel')}
                  </label>
                  <select
                    aria-label={t(lang, 'unitLabel')}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as GoldUnit)}
                    className="text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded px-1 py-0 border border-slate-200 dark:border-slate-700"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[36px] px-2 rounded-lg border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-sm sm:text-base font-bold text-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-0.5">
                  {t(lang, 'waterLabel')}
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
                  placeholder="0,00"
                  className="w-full min-h-[36px] px-2 rounded-lg border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 bg-slate-50/50 dark:bg-slate-800 font-mono text-sm sm:text-base font-bold text-slate-950 dark:text-white"
                />
              </div>
            </div>

            {/* Step 4: CARAT */}
            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0 mr-0.5">
                    4. Carat
                  </span>
                  {[24, 22, 21, 18, 14].map((c) => {
                    const isSelected = calc.carat > 0 && Math.abs(calc.carat - c) < 0.05;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setManualCaratInput(String(c))}
                        className={`min-h-[28px] px-1.5 rounded-md border font-mono text-xs font-bold transition-colors shrink-0 ${
                          isSelected
                            ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-600'
                        }`}
                      >
                        {c}K
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    max="24"
                    value={manualCaratInput}
                    onChange={(e) => setManualCaratInput(e.target.value)}
                    placeholder={calc.density > 0 ? `Auto ${calc.carat.toFixed(1)}K` : 'Carat (1–24)'}
                    className="w-32 min-h-[28px] px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 font-mono text-xs font-bold text-slate-950 dark:text-white"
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

              {/* Exact Bareme Mode + Quick Table Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                {calc.density > 0 && manualCaratInput.trim() === '' ? (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-slate-500">Barème :</span>
                    <button
                      type="button"
                      onClick={() => setUseStandardDesignation(false)}
                      className={`min-h-[26px] px-1.5 rounded-md font-semibold whitespace-nowrap ${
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
                      className={`min-h-[26px] px-1.5 rounded-md font-semibold whitespace-nowrap ${
                        useStandardDesignation
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Standard ({calc.standardDesignation ? calc.standardDesignation.label : '—'})
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-500">Barème officiel 24K → 10K</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowBareme(!showBareme)}
                  className="font-semibold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                >
                  {showBareme ? 'Masquer barème' : 'Barème 24–10K'}
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible Options (Gold Form + Loss %) */}
          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowOptions(!showOptions)}
              className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {showOptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>
                Options : {labelGoldForm(goldForm, lang)} · Perte {lossVal}%
              </span>
            </button>

            {showOptions && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1">
                  {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGoldForm(f)}
                      className={`min-h-[28px] px-2 rounded-md border text-xs font-semibold ${
                        goldForm === f
                          ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {labelGoldForm(f, lang)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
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
                    placeholder="0"
                    className="w-16 min-h-[28px] px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Bullion Summary & Actions */}
        <div className="lg:col-span-5 p-2 sm:p-2.5 rounded-xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white flex flex-col justify-between gap-1.5">
          <div className="space-y-1.5">
            {/* Header + Hero Total */}
            <div>
              <div className="flex items-center justify-between gap-1.5 text-xs">
                <span className="font-medium text-slate-400">
                  Valeur estimée
                </span>
                <span className="font-mono font-semibold text-amber-400 tabular-nums">
                  {calc.pureGrams > 0 ? `Or fin : ${formatGrams(calc.pureGrams, 2)}` : '—'}
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold font-mono tracking-tight mt-0.5 text-white tabular-nums leading-tight">
                {Math.round(calc.totalXof).toLocaleString('fr-FR')}
                <span className="text-sm font-semibold text-amber-400 ml-1.5">
                  FCFA
                </span>
              </p>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                {baseVal > 0 && calc.carat > 0 ? (
                  <>
                    ≈ {formatCurrency(totalUsd, 'USD')} · {formatCurrency(totalEur, 'EUR')}
                  </>
                ) : baseVal <= 0 ? (
                  <span className="font-sans text-amber-300">
                    Saisissez votre prix du gramme 24K ci-contre.
                  </span>
                ) : (
                  <span className="font-sans text-amber-300">
                    Définissez le carat ou le poids dans l&apos;eau (Eaux).
                  </span>
                )}
              </p>
            </div>

            {/* 2x2 Key Metrics Matrix */}
            <div className="grid grid-cols-2 border-y border-slate-800/90">
              <div className="py-1.5 pr-2 border-b border-r border-slate-800/80 min-w-0">
                <p className="text-[11px] text-slate-400 truncate">Carat &amp; Titre</p>
                <p className="font-mono font-bold text-xs sm:text-sm text-amber-400 tabular-nums truncate">
                  {calc.carat > 0 ? (
                    <>
                      {calc.carat.toFixed(1).replace('.', ',')} K
                      <span className="text-[11px] font-normal text-slate-400 ml-1">
                        {Math.round(calc.purityThousandths)}‰
                        {calc.density > 0 && calc.standardDesignation
                          ? ` · ${calc.standardDesignation.label}`
                          : ''}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>

              <div className="py-1.5 pl-2 border-b border-slate-800/80 min-w-0">
                <p className="text-[11px] text-slate-400 truncate">Prix du gramme</p>
                <p className="font-mono font-bold text-xs sm:text-sm text-emerald-400 tabular-nums truncate">
                  {calc.unitPriceForCaratXof > 0 ? (
                    <>
                      {calc.unitPriceForCaratXof.toLocaleString('fr-FR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      <span className="text-[11px] font-semibold">FCFA</span>
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>

              <div className="py-1.5 pr-2 border-r border-slate-800/80 min-w-0">
                <p className="text-[11px] text-slate-400 truncate">Densité</p>
                <p className="font-mono font-semibold text-xs sm:text-sm text-white tabular-nums truncate">
                  {calc.density > 0 ? calc.density.toFixed(4).replace('.', ',') : '—'}
                </p>
              </div>

              <div className="py-1.5 pl-2 min-w-0">
                <p className="text-[11px] text-slate-400 truncate">{t(lang, 'weighedWeight')}</p>
                <p className="font-mono font-semibold text-xs sm:text-sm text-white tabular-nums truncate">
                  {unit !== 'g' ? `${rawWeightVal} ${unit} · ` : ''}
                  {formatGrams(calc.weightGrams, 2)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-1.5">
            <button
              type="button"
              onClick={handleSaveAsTransaction}
              disabled={calc.weightGrams <= 0 || calc.carat <= 0}
              className="flex-1 min-h-[34px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-2.5 flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>{t(lang, 'saveAndReceipt')}</span>
            </button>

            <button
              type="button"
              onClick={handleAddToTable}
              disabled={calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0}
              title={t(lang, 'addToTable')}
              className="min-h-[34px] rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs px-2.5 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
            >
              {addedFeedback ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Plus className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {addedFeedback
                  ? t(lang, 'rowAdded')
                  : lang === 'fr'
                  ? 'Ajouter au tableau'
                  : t(lang, 'addToTable')}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Exact Density -> Carat Barème (24K to 10K) */}
      {showBareme && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
            <div>
              <h3 className="text-xs font-bold text-slate-950 dark:text-white uppercase tracking-tight">
                Barème pour la désignation du carat (24 au 10 carats)
              </h3>
              {calc.exactStep && (
                <p className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                  Détecté : {calc.exactStep.carat.toFixed(2).replace('.', ',')} K (densité{' '}
                  {calc.density.toFixed(2).replace('.', ',')})
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBaremeRange('low')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                    baremeRange === 'low'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  16 → 10 C
                </button>
                <button
                  type="button"
                  onClick={() => setBaremeRange('high')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                    baremeRange === 'high'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  24 → 17 C
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowBareme(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white px-1.5"
              >
                Fermer
              </button>
            </div>
          </div>

          <div className="overflow-x-auto p-1.5">
            <div
              className={`grid gap-1 ${
                baremeRange === 'low'
                  ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 min-w-[680px]'
                  : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 min-w-[760px]'
              }`}
            >
              {GOLD_BAREME_COLUMNS.filter((col) =>
                baremeRange === 'low' ? col.baseCarat <= 16 : col.baseCarat >= 17
              ).map((col) => (
                <div
                  key={col.baseCarat}
                  className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden flex flex-col justify-between bg-white dark:bg-slate-900"
                >
                  <div>
                    <div className="py-0.5 px-1 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 text-center text-[11px] font-extrabold text-slate-950 dark:text-white">
                      {col.title}
                    </div>
                    <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold text-center py-0.5 bg-slate-50 dark:bg-slate-800/50">
                      <span className="text-slate-700 dark:text-slate-300">DENSITÉ</span>
                      <span className="text-red-700 dark:text-red-400">CARATS</span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {col.steps.map((step) => {
                        const isMatch = calc.exactStep?.carat === step.carat;
                        const maxStr =
                          col.baseCarat === 24
                            ? '≥ 19,32'
                            : `${step.maxDensity.toFixed(2).replace('.', ',')}`;
                        const minStr = `${step.minDensity.toFixed(2).replace('.', ',')}`;
                        return (
                          <button
                            key={step.carat}
                            type="button"
                            onClick={() => setManualCaratInput(step.carat.toFixed(1))}
                            title={`Appliquer ${step.carat.toFixed(2).replace('.', ',')} carats`}
                            className={`w-full grid grid-cols-2 items-center px-1 py-0.5 text-[11px] font-mono tabular-nums transition-colors hover:bg-amber-50/70 dark:hover:bg-amber-950/30 ${
                              isMatch
                                ? 'bg-amber-100 dark:bg-amber-950/60 ring-1 ring-inset ring-amber-500 font-bold'
                                : ''
                            }`}
                          >
                            <span className="text-left leading-tight text-slate-900 dark:text-slate-100">
                              {col.baseCarat === 24 ? (
                                <span className="font-bold">{maxStr}</span>
                              ) : (
                                <>
                                  <span className="block font-semibold">{maxStr}</span>
                                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                    {minStr}
                                  </span>
                                </>
                              )}
                            </span>
                            <span className="text-right font-bold text-red-700 dark:text-red-400">
                              {step.carat.toFixed(2).replace('.', ',')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="p-1 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-300 dark:border-slate-700 text-center font-mono text-[10px] leading-tight">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {col.baseCarat}C = {col.fineGramsPerKg}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 font-semibold">
                      {col.discountPercent}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Excel-Style Multi-Lot Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
          <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
            Tableau de pesée ({weighingRows.length} lot{weighingRows.length > 1 ? 's' : ''})
          </h3>
          {weighingRows.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={clearWeighingRows}
                className="min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Vider
              </button>
              <button
                type="button"
                onClick={handleSaveAllTableAsTransaction}
                className="min-h-[28px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
              >
                Valider ({formatXof(tableTotalAmount)})
              </button>
            </div>
          )}
        </div>

        {weighingRows.length === 0 ? (
          <p className="py-2 px-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
            Ajoutez plusieurs pesées ici pour calculer le total d&apos;un même client.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-1 px-2 text-left font-bold">LOT</th>
                  <th className="py-1 px-2 text-right font-bold">BASSE</th>
                  <th className="py-1 px-2 text-right font-bold">POIDS</th>
                  <th className="py-1 px-2 text-right font-bold">EAUX</th>
                  <th className="py-1 px-2 text-right font-bold">DENSITÉ</th>
                  <th className="py-1 px-2 text-right font-bold">CARAT</th>
                  <th className="py-1 px-2 text-right font-bold">U/BASE</th>
                  <th className="py-1 px-2 text-right font-bold">MONTANT</th>
                  <th className="py-1 px-1" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {weighingRows.map((row) => (
                  <tr key={row.id} className="whitespace-nowrap">
                    <td className="py-1 px-2 font-sans font-semibold text-slate-900 dark:text-white">
                      {row.label}
                    </td>
                    <td className="py-1 px-2 text-right">{row.base24kXof.toLocaleString('fr-FR')}</td>
                    <td className="py-1 px-2 text-right font-semibold">{row.weightGrams.toFixed(2)}</td>
                    <td className="py-1 px-2 text-right">
                      {row.waterGrams > 0 ? row.waterGrams.toFixed(2) : '—'}
                    </td>
                    <td className="py-1 px-2 text-right">
                      {row.density > 0 ? row.density.toFixed(4) : '—'}
                    </td>
                    <td className="py-1 px-2 text-right font-bold text-amber-800 dark:text-amber-400">
                      {row.carat.toFixed(1)}
                    </td>
                    <td className="py-1 px-2 text-right">
                      {row.unitPriceForCaratXof.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-1 px-2 text-right font-bold text-slate-950 dark:text-white">
                      {formatXof(row.totalXof)}
                    </td>
                    <td className="py-1 px-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeWeighingRow(row.id)}
                        className="p-0.5 text-slate-400 hover:text-red-600"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-amber-50/70 dark:bg-amber-950/30 border-t-2 border-slate-200 dark:border-slate-700 font-mono font-bold whitespace-nowrap">
                  <td className="py-1.5 px-2 font-sans text-slate-950 dark:text-white">TOTAL</td>
                  <td />
                  <td className="py-1.5 px-2 text-right text-slate-950 dark:text-white">
                    {tableTotalWeight.toFixed(2)} g
                  </td>
                  <td colSpan={4} />
                  <td className="py-1.5 px-2 text-right text-amber-800 dark:text-amber-400 text-xs sm:text-sm">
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
