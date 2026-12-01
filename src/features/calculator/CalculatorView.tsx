import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eraser,
  Plus,
  Receipt,
  Scale,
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
import { generateSafeId, parseLocaleNumber } from '../../utils/validation';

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
  const [purityMode, setPurityMode] = useState<'carat' | 'water'>('carat');
  const [waterInput, setWaterInput] = useState<string>('');
  const [manualCaratInput, setManualCaratInput] = useState<string>('');
  const [useStandardDesignation, setUseStandardDesignation] = useState<boolean>(false);
  const [lossInput, setLossInput] = useState<string>('');
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showBareme, setShowBareme] = useState<boolean>(false);
  const [baremeRange, setBaremeRange] = useState<'low' | 'high'>('low');
  const [addedFeedback, setAddedFeedback] = useState<boolean>(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!baseEditedRef.current) {
      setBaseInput('');
    }
  }, [mode]);

  const handleModeSwitch = (nextMode: TransactionType) => {
    setMode(nextMode);
    baseEditedRef.current = false;
    setBaseInput('');
  };

  const parsedBase = parseLocaleNumber(baseInput);
  const baseVal = Number.isFinite(parsedBase) ? parsedBase : 0;
  const parsedRawWeight = parseLocaleNumber(weightInput);
  const rawWeightVal = Number.isFinite(parsedRawWeight) ? parsedRawWeight : 0;
  const weightValGrams = convertWeightToGrams(rawWeightVal, unit);
  const parsedWater = purityMode === 'water' ? parseLocaleNumber(waterInput) : 0;
  const waterVal = Number.isFinite(parsedWater) ? parsedWater : 0;
  const manualCaratVal =
    purityMode === 'carat' && manualCaratInput.trim() !== ''
      ? parseLocaleNumber(manualCaratInput)
      : null;
  const isCaratOutOfRange =
    purityMode === 'carat' &&
    manualCaratInput.trim() !== '' &&
    (!Number.isFinite(manualCaratVal) ||
      (manualCaratVal as number) <= 0 ||
      (manualCaratVal as number) > 24);
  const parsedLoss = parseLocaleNumber(lossInput);
  const lossVal = Number.isFinite(parsedLoss) ? parsedLoss : 0;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightValGrams,
    waterGrams: waterVal,
    manualCarat: manualCaratVal === null ? null : isCaratOutOfRange ? 0 : manualCaratVal,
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
    if (calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0 || isCaratOutOfRange) return;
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
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setAddedFeedback(false), 1200);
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

  const nextStepHint =
    baseVal <= 0
      ? 'Étape 1 : Entrez votre prix du 24K.'
      : rawWeightVal <= 0
      ? 'Étape 2 : Entrez le poids pesé.'
      : isCaratOutOfRange
      ? 'Étape 3 : Le carat doit être compris entre 1 et 24.'
      : calc.carat <= 0
      ? purityMode === 'water'
        ? "Étape 3 : Entrez le poids dans l'eau pour trouver le carat."
        : 'Étape 3 : Choisissez un carat (24K, 22K, 18K...).'
      : null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Left: Guided 3-Step Input Form */}
        <div className="lg:col-span-7 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            {/* Operation Type + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('buy')}
                  className={`min-h-[36px] px-4 rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                    mode === 'buy'
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Achat d&apos;or
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('sell')}
                  className={`min-h-[36px] px-4 rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                    mode === 'sell'
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Vente d&apos;or
                </button>
              </div>

              <button
                type="button"
                onClick={handleClear}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Eraser className="w-4 h-4" />
                <span>{t(lang, 'clear')}</span>
              </button>
            </div>

            {/* Step 1 & Step 2: Price 24K + Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    1. Prix du 24K (FCFA / g)
                  </label>
                  {savedModeRate > 0 && baseVal !== savedModeRate && (
                    <button
                      type="button"
                      onClick={() => {
                        baseEditedRef.current = true;
                        setBaseInput(String(savedModeRate));
                      }}
                      className="text-xs font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                    >
                      Tarif jour : {formatXof(savedModeRate)}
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
                  placeholder="Ex : 45000"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 focus:outline-none bg-slate-50/50 dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    2. Poids pesé
                  </label>
                  <select
                    aria-label={t(lang, 'unitLabel')}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as GoldUnit)}
                    className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-0.5 border border-slate-200 dark:border-slate-700"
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
                  className="w-full min-h-[42px] px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-amber-600 focus:outline-none bg-slate-50/50 dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
                />
              </div>
            </div>

            {/* Step 3: Clear Choice Between Known Carat OR Water Weighing */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  3. Comment mesurer la pureté ?
                </span>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setPurityMode('carat')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      purityMode === 'carat'
                        ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Je connais le carat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurityMode('water')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      purityMode === 'water'
                        ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span>Peser dans l&apos;eau</span>
                  </button>
                </div>
              </div>

              {purityMode === 'carat' ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-5 gap-1.5">
                    {[24, 22, 21, 18, 14].map((c) => {
                      const isSelected =
                        manualCaratInput.trim() !== '' &&
                        calc.carat > 0 &&
                        Math.abs(calc.carat - c) < 0.05;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setManualCaratInput(String(c))}
                          className={`min-h-[40px] rounded-xl border font-mono text-sm font-bold transition-colors ${
                            isSelected
                              ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                              : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-amber-600 bg-slate-50/40 dark:bg-slate-800/40'
                          }`}
                        >
                          {c}K
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Ou entrez un carat exact (entre 1 et 24)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="1"
                      max="24"
                      value={manualCaratInput}
                      onChange={(e) => setManualCaratInput(e.target.value)}
                      placeholder="Ex : 22 ou 21,5"
                      className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-amber-600 focus:outline-none bg-slate-50/50 dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
                    />
                    {isCaratOutOfRange && (
                      <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                        Le carat doit être compris entre 1 et 24.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Entrez le poids mesuré dans l&apos;eau (g) pour calculer automatiquement le carat.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={waterInput}
                      onChange={(e) => setWaterInput(e.target.value)}
                      placeholder="Poids dans l'eau (g) — Ex : 1,25"
                      className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-amber-600 focus:outline-none bg-slate-50/50 dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
                    />

                    <div className="min-h-[40px] px-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                        Carat détecté
                      </span>
                      <span className="font-mono text-sm font-bold text-amber-800 dark:text-amber-400 tabular-nums">
                        {calc.density > 0
                          ? `${calc.carat.toFixed(1).replace('.', ',')} K (dens. ${calc.density.toFixed(2).replace('.', ',')})`
                          : 'En attente...'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Advanced Options */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowOptions(!showOptions)}
                className="min-h-[32px] flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
              >
                {showOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>
                  Options ({labelGoldForm(goldForm, lang)} · Perte {lossVal}%)
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowBareme(!showBareme)}
                className="text-xs font-semibold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
              >
                {showBareme ? 'Masquer barème' : 'Voir barème 24–10K'}
              </button>
            </div>

            {showOptions && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Forme de l&apos;or
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setGoldForm(f)}
                        className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold ${
                          goldForm === f
                            ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300 font-bold'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {labelGoldForm(f, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Perte à la fonte (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      value={lossInput}
                      onChange={(e) => setLossInput(e.target.value)}
                      placeholder="0"
                      className="w-20 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold"
                    />
                  </div>

                  {purityMode === 'water' && calc.density > 0 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500">Barème :</span>
                      <button
                        type="button"
                        onClick={() => setUseStandardDesignation(false)}
                        className={`min-h-[32px] px-2.5 rounded-lg font-semibold ${
                          !useStandardDesignation
                            ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Exact (0,1K)
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseStandardDesignation(true)}
                        className={`min-h-[32px] px-2.5 rounded-lg font-semibold ${
                          useStandardDesignation
                            ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Standard ({calc.standardDesignation ? calc.standardDesignation.label : '—'})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Result Summary & Actions */}
        <div className="lg:col-span-5 p-3.5 sm:p-4 rounded-2xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium text-slate-400">
                {mode === 'buy' ? 'Montant à payer (Achat)' : 'Montant à encaisser (Vente)'}
              </p>
              <p className="text-3xl sm:text-4xl font-bold font-mono tracking-tight mt-0.5 text-white tabular-nums leading-tight">
                {Math.round(calc.totalXof).toLocaleString('fr-FR')}
                <span className="text-base font-semibold text-amber-400 ml-2">FCFA</span>
              </p>
              <p className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
                {nextStepHint ? (
                  <span className="font-sans text-amber-300 font-medium">{nextStepHint}</span>
                ) : (
                  <>
                    ≈ {formatCurrency(totalUsd, 'USD')} · {formatCurrency(totalEur, 'EUR')}
                  </>
                )}
              </p>
            </div>

            <div className="divide-y divide-slate-800 border-y border-slate-800 text-sm">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-slate-400">Carat &amp; Pureté</span>
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {calc.carat > 0
                    ? `${calc.carat.toFixed(1).replace('.', ',')} K · ${Math.round(calc.purityThousandths)}‰`
                    : '—'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-slate-400">Prix pour 1 gramme</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {calc.unitPriceForCaratXof > 0
                    ? `${Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA/g`
                    : '—'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-slate-400">Poids pesé · Or fin</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {formatGrams(calc.weightGrams, 2)} ·{' '}
                  <span className="text-amber-300">{formatGrams(calc.pureGrams, 2)}</span>
                </span>
              </div>
              {calc.density > 0 && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-400">Densité mesurée</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {calc.density.toFixed(3).replace('.', ',')}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleSaveAsTransaction}
              disabled={calc.weightGrams <= 0 || calc.carat <= 0 || isCaratOutOfRange}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm px-4 flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span>
                {mode === 'buy'
                  ? 'Enregistrer l’achat & Imprimer'
                  : 'Enregistrer la vente & Imprimer'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleAddToTable}
              disabled={calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0 || isCaratOutOfRange}
              className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm px-4 flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 transition-colors"
            >
              {addedFeedback ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Plus className="w-4 h-4 shrink-0" />
              )}
              <span>
                {addedFeedback
                  ? t(lang, 'rowAdded')
                  : 'Ajouter ce lot à une pesée multiple'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Exact Density -> Carat Barème (24K to 10K) */}
      {showBareme && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                Barème officiel densité → carat (24K à 10K)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Touchez une ligne pour appliquer directement son carat.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBaremeRange('low')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    baremeRange === 'low'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  16 → 10 K
                </button>
                <button
                  type="button"
                  onClick={() => setBaremeRange('high')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    baremeRange === 'high'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  24 → 17 K
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowBareme(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white px-2"
              >
                Fermer
              </button>
            </div>
          </div>

          <div className="overflow-x-auto p-2.5">
            <div
              className={`grid gap-1.5 ${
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
                    <div className="py-1 px-1 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 text-center text-xs font-bold text-slate-950 dark:text-white">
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
                            onClick={() => {
                              setPurityMode('carat');
                              setManualCaratInput(step.carat.toFixed(1));
                            }}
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

      {/* Multi-Lot Basket (Expands when lots are added) */}
      {weighingRows.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                Pesée multiple ({weighingRows.length} lot{weighingRows.length > 1 ? 's' : ''})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total groupé pour un même client
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearWeighingRows}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300"
              >
                Vider
              </button>
              <button
                type="button"
                onClick={handleSaveAllTableAsTransaction}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                Valider tout ({formatXof(tableTotalAmount)})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-2 px-3 text-left font-semibold">Lot</th>
                  <th className="py-2 px-3 text-right font-semibold">Prix 24K</th>
                  <th className="py-2 px-3 text-right font-semibold">Poids</th>
                  <th className="py-2 px-3 text-right font-semibold">Eau</th>
                  <th className="py-2 px-3 text-right font-semibold">Carat</th>
                  <th className="py-2 px-3 text-right font-semibold">Prix/g</th>
                  <th className="py-2 px-3 text-right font-semibold">Total</th>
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
                    <td className="py-2 px-3 text-right font-semibold">{row.weightGrams.toFixed(2)} g</td>
                    <td className="py-2 px-3 text-right">
                      {row.waterGrams > 0 ? `${row.waterGrams.toFixed(2)} g` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-amber-800 dark:text-amber-400">
                      {row.carat.toFixed(1)}K
                    </td>
                    <td className="py-2 px-3 text-right">
                      {Math.round(row.unitPriceForCaratXof).toLocaleString('fr-FR')}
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
                  <td colSpan={3} />
                  <td className="py-2.5 px-3 text-right text-amber-800 dark:text-amber-400 text-sm">
                    {formatXof(tableTotalAmount)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
