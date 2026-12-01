import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  Printer,
  Receipt,
  Scale,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, PaymentMethod } from '../../types/domain';
import { calculateMaliExcelRow, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../../utils/i18n';
import { compressImageFile, parseLocaleNumber, TransactionInputSchema } from '../../utils/validation';

export function BuyView() {
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const transactions = useAppStore((s) => s.transactions);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const createTransaction = useAppStore((s) => s.createTransaction);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [buyPriceInput, setBuyPriceInput] = useState<string>('');
  const [weightInput, setWeightInput] = useState<string>('');
  const [purityMode, setPurityMode] = useState<'carat' | 'water'>('carat');
  const [waterInput, setWaterInput] = useState<string>('');
  const [caratInput, setCaratInput] = useState<string>('');
  const [lossInput, setLossInput] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paidInput, setPaidInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [showExtras, setShowExtras] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<string | null>(null);

  const parsedBase = parseLocaleNumber(buyPriceInput);
  const baseVal = Number.isFinite(parsedBase) ? parsedBase : 0;
  const parsedWeight = parseLocaleNumber(weightInput);
  const weightVal = Number.isFinite(parsedWeight) ? parsedWeight : 0;
  const parsedWater = purityMode === 'water' ? parseLocaleNumber(waterInput) : 0;
  const waterVal = Number.isFinite(parsedWater) ? parsedWater : 0;
  const rawParsedCarat =
    purityMode === 'carat' && caratInput.trim() !== '' ? parseLocaleNumber(caratInput) : null;
  const isCaratOutOfRange =
    purityMode === 'carat' &&
    caratInput.trim() !== '' &&
    (!Number.isFinite(rawParsedCarat) ||
      (rawParsedCarat as number) <= 0 ||
      (rawParsedCarat as number) > 24);
  const caratVal = rawParsedCarat === null ? null : isCaratOutOfRange ? 0 : rawParsedCarat;
  const parsedLoss = parseLocaleNumber(lossInput);
  const lossVal = Number.isFinite(parsedLoss) ? parsedLoss : 0;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightVal,
    waterGrams: waterVal,
    manualCarat: caratVal,
    lossPercent: lossVal,
  });

  const parsedPaid = parseLocaleNumber(paidInput);
  const paidNum = payFull
    ? calc.totalXof
    : Math.max(0, Number.isFinite(parsedPaid) ? parsedPaid : 0);
  const remaining = Math.max(0, calc.totalXof - paidNum);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 520);
      setPhotoDataUrl(compressed);
    } catch {
      setErrorMsg('Photo invalide.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedReceipt(null);

    if (isCaratOutOfRange) {
      setErrorMsg('Le carat doit être compris entre 1 et 24.');
      return;
    }

    if (calc.carat <= 0) {
      setErrorMsg('Veuillez saisir le carat (1 à 24) ou le poids dans l’eau.');
      return;
    }

    const trimmedName = clientName.trim();
    const matchedClient = clients.find(
      (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const parsed = TransactionInputSchema.safeParse({
      type: 'buy',
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: calc.weightGrams,
      purityThousandths: Math.round(calc.purityThousandths),
      lossPercent: lossVal,
      unitPriceXof: baseVal,
      totalXof: calc.totalXof,
      paidXof: paidNum,
      paymentMethod,
      txDate: new Date().toISOString(),
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Vérifiez les champs saisis.');
      return;
    }

    const tx = createTransaction({
      type: 'buy',
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: calc.weightGrams,
      waterWeightGrams: waterVal > 0 ? waterVal : undefined,
      density: calc.density > 0 ? Number(calc.density.toFixed(4)) : undefined,
      carat: Number(calc.carat.toFixed(2)),
      purityThousandths: Math.round(calc.purityThousandths),
      pureWeightGrams: calc.weightGrams * (calc.carat / 24),
      lossPercent: lossVal,
      netPureWeightGrams: calc.pureGrams,
      unitPriceXof: baseVal,
      totalXof: calc.totalXof,
      paidXof: paidNum,
      remainingXof: remaining,
      paymentMethod,
      txDate: new Date().toISOString(),
      notes: notes.trim() || undefined,
      photoDataUrl,
    });

    if (tx) {
      setSavedReceipt(tx.receiptNumber);
      setWeightInput('');
      setWaterInput('');
      setCaratInput('');
      setLossInput('');
      setClientName('');
      setPayFull(true);
      setPaidInput('');
      setNotes('');
      setPhotoDataUrl(undefined);
      triggerDirectPrint(tx);
    }
  };

  const query = clientName.trim().toLowerCase();
  const exactClientMatch = clients.some((c) => c.name.toLowerCase() === query);
  const sellerSuggestions =
    !exactClientMatch && clients.length > 0
      ? [...clients]
          .sort((a, b) => {
            const aScore = a.kind === 'seller' || a.kind === 'both' ? 0 : 1;
            const bScore = b.kind === 'seller' || b.kind === 'both' ? 0 : 1;
            return aScore - bScore;
          })
          .filter((c) => !query || c.name.toLowerCase().includes(query))
          .slice(0, 4)
      : [];

  const recentBuys = transactions
    .filter((tx) => tx.type === 'buy')
    .sort((a, b) => new Date(b.txDate).getTime() - new Date(a.txDate).getTime())
    .slice(0, 5);

  return (
    <div className="space-y-3">
      <form
        onSubmit={handleSubmit}
        className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <h2 className="text-base font-bold text-slate-950 dark:text-white leading-tight">
              Acheter un lot d&apos;or
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Suivez les 3 étapes puis enregistrez pour imprimer le reçu.
            </p>
          </div>
          {savedReceipt && (
            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              Achat {savedReceipt} enregistré
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-medium text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Step 1: Form + 24K Price + Weight */}
        <div className="space-y-2">
          <div>
            <span className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
              1. Quel or achetez-vous ?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGoldForm(f)}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs sm:text-sm font-semibold truncate transition-colors ${
                    goldForm === f
                      ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300 font-bold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {labelGoldForm(f, lang)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Prix du 24K (FCFA / g)
                </label>
                {shop.buyPrice24kXof > 0 && baseVal !== shop.buyPrice24kXof && (
                  <button
                    type="button"
                    onClick={() => setBuyPriceInput(String(shop.buyPrice24kXof))}
                    className="text-xs font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                  >
                    Tarif jour : {formatXof(shop.buyPrice24kXof)}
                  </button>
                )}
              </div>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                required
                value={buyPriceInput}
                onChange={(e) => setBuyPriceInput(e.target.value)}
                placeholder="Ex : 45000"
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Poids pesé (g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="0,00"
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Step 2: Purity (Known Carat OR Water Weighing) */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              2. Pureté de l&apos;or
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
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-7 grid grid-cols-5 gap-1.5">
                {[24, 22, 21, 18, 14].map((c) => {
                  const isSelected =
                    caratInput.trim() !== '' &&
                    calc.carat > 0 &&
                    Math.abs(calc.carat - c) < 0.05;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCaratInput(String(c))}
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
              <div className="sm:col-span-5">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="1"
                  max="24"
                  required
                  value={caratInput}
                  onChange={(e) => setCaratInput(e.target.value)}
                  placeholder="Carat exact (1 – 24)"
                  aria-label="Carat exact (1 à 24)"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
                />
                {isCaratOutOfRange && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                    Le carat doit être compris entre 1 et 24.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={waterInput}
                onChange={(e) => setWaterInput(e.target.value)}
                placeholder="Poids mesuré dans l'eau (g)"
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
              <div className="min-h-[40px] px-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                  Carat calculé
                </span>
                <span className="font-mono text-sm font-bold text-amber-800 dark:text-amber-400 tabular-nums">
                  {calc.density > 0
                    ? `${calc.carat.toFixed(1).replace('.', ',')} K (dens. ${calc.density.toFixed(2).replace('.', ',')})`
                    : 'En attente...'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Seller & 1-Tap Payment (3 Balanced Columns on Desktop) */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            <div className="lg:col-span-4">
              <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                3. {t(lang, 'supplierOrMiner')}
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nom du vendeur..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
              />
              {sellerSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {sellerSuggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClientName(c.name)}
                      className="min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-600"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4">
              <span className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode de paiement
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`min-h-[36px] px-2 rounded-xl border text-xs font-semibold truncate transition-colors ${
                      paymentMethod === m
                        ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {labelPaymentMethod(m, lang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Règlement
                </span>
                <button
                  type="button"
                  onClick={() => setPayFull(!payFull)}
                  className="text-xs font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                >
                  {payFull ? 'Payer une partie ?' : 'Tout payer'}
                </button>
              </div>
              {payFull ? (
                <div className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-xs sm:text-sm font-bold">
                  <span className="font-mono truncate">{formatXof(calc.totalXof)}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 shrink-0 ml-2">
                    Totalité
                  </span>
                </div>
              ) : (
                <input
                  type="number"
                  min="0"
                  max={calc.totalXof}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  placeholder="Montant payé (FCFA)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Extras */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowExtras(!showExtras)}
            className="min-h-[32px] flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
          >
            {showExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Options : Perte ({lossVal}%), Remarque &amp; Photo du lot</span>
          </button>

          {showExtras && (
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Perte à la fonte (%)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="50"
                  value={lossInput}
                  onChange={(e) => setLossInput(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Remarque / Provenance
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex : Kéniéba..."
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Photo du lot
                </label>
                {photoDataUrl ? (
                  <div className="min-h-[38px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-emerald-800 dark:text-emerald-300">
                      Photo jointe
                    </span>
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(undefined)}
                      className="text-red-600 p-1"
                      aria-label="Retirer photo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="min-h-[38px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Camera className="w-4 h-4" />
                    <span>Joindre une photo</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Summary Bar & Submit */}
        <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs text-slate-400">Total à payer au vendeur</p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums">
              <span className="text-amber-400 font-bold text-xl sm:text-2xl">
                {formatXof(calc.totalXof)}
              </span>
              {calc.unitPriceForCaratXof > 0 ? (
                <span className="text-xs text-slate-300">
                  {Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA/g · Or fin{' '}
                  {formatGrams(calc.pureGrams, 2)}
                </span>
              ) : (
                <span className="font-sans text-xs text-amber-300">
                  Entrez le prix 24K, le poids et la pureté pour calculer.
                </span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0 || isCaratOutOfRange}
            className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40 shrink-0 active:scale-[0.99] transition-all"
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span>Enregistrer l&apos;achat &amp; Imprimer</span>
          </button>
        </div>
      </form>

      {/* Recent Purchases List */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            Derniers achats
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className="text-xs font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1 hover:underline"
          >
            <span>Voir tout l&apos;historique</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentBuys.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-2.5 text-center">
            Aucun achat enregistré pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentBuys.map((tx) => {
              const txCarat = tx.carat ?? (tx.purityThousandths / 1000) * 24;
              return (
                <div
                  key={tx.id}
                  className={`py-2 flex items-center justify-between gap-3 ${
                    tx.status === 'cancelled' ? 'opacity-55 line-through' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950 dark:text-white truncate">
                      {tx.clientName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {formatGrams(tx.grossWeightGrams)} · {txCarat.toFixed(1)}K ·{' '}
                      {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-sm text-slate-950 dark:text-white tabular-nums">
                      {formatXof(tx.totalXof)}
                    </span>
                    <button
                      type="button"
                      onClick={() => triggerDirectPrint(tx)}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t(lang, 'reprint')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
