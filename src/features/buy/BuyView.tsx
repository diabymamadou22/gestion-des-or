import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Printer,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, PaymentMethod } from '../../types/domain';
import { calculateMaliExcelRow, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../../utils/i18n';
import { compressImageFile, TransactionInputSchema } from '../../utils/validation';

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

  const baseVal = Number.parseFloat(buyPriceInput.replace(',', '.')) || 0;
  const weightVal = Number.parseFloat(weightInput.replace(',', '.')) || 0;
  const waterVal = Number.parseFloat(waterInput.replace(',', '.')) || 0;
  const caratVal =
    caratInput.trim() !== '' ? Number.parseFloat(caratInput.replace(',', '.')) || 0 : null;
  const lossVal = Number.parseFloat(lossInput.replace(',', '.')) || 0;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightVal,
    waterGrams: waterVal,
    manualCarat: waterVal > 0 ? null : caratVal,
    lossPercent: lossVal,
  });

  const paidNum = payFull
    ? calc.totalXof
    : Math.max(0, Number.parseFloat(paidInput.replace(',', '.')) || 0);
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

    if (calc.carat <= 0) {
      setErrorMsg('Veuillez saisir le carat (1 à 24) ou le poids dans l’eau.');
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
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Nouvel achat d&apos;or
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Remplissez les informations puis enregistrez pour imprimer le reçu.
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
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-medium text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Step 1: Gold Details */}
        <div className="space-y-3">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              1. Forme de l&apos;or
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGoldForm(f)}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm font-semibold truncate transition-colors ${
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Prix 24K (FCFA / g)
                </label>
                {shop.buyPrice24kXof > 0 && buyPriceInput === '' && (
                  <button
                    type="button"
                    onClick={() => setBuyPriceInput(String(shop.buyPrice24kXof))}
                    className="text-xs font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
                  >
                    Utiliser {formatXof(shop.buyPrice24kXof)}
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
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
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
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Carat {waterVal > 0 ? '(calculé)' : '(1 – 24)'}
                </label>
                <div className="flex items-center gap-1">
                  {[24, 22, 21, 18].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setWaterInput('');
                        setCaratInput(String(c));
                      }}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border ${
                        caratInput === String(c)
                          ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {c}K
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                max="24"
                required={waterVal <= 0}
                value={waterVal > 0 ? calc.carat.toFixed(1) : caratInput}
                onChange={(e) => {
                  setWaterInput('');
                  setCaratInput(e.target.value);
                }}
                placeholder="Ex : 22"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold text-slate-950 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Step 2: Seller & Payment */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              2. {t(lang, 'supplierOrMiner')}
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nom du vendeur..."
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
            />
            {sellerSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {sellerSuggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setClientName(c.name)}
                    className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-600"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode de paiement
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {labelPaymentMethod(m, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Paiement
                </label>
                <button
                  type="button"
                  onClick={() => setPayFull(!payFull)}
                  className="text-xs font-semibold text-amber-800 dark:text-amber-400 underline"
                >
                  {payFull ? 'Payer en partie ?' : 'Tout payer'}
                </button>
              </div>
              {payFull ? (
                <div className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-sm font-bold">
                  <span className="font-mono truncate">{formatXof(calc.totalXof)}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 shrink-0 ml-2">
                    Soldé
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
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold"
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
            className="min-h-[34px] flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
          >
            {showExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Options : Poids dans l&apos;eau, Perte ({lossVal}%), Notes &amp; Photo</span>
          </button>

          {showExtras && (
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Poids dans l&apos;eau (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={waterInput}
                  onChange={(e) => setWaterInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Perte (%)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="50"
                  value={lossInput}
                  onChange={(e) => setLossInput(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              </div>
              <div className="lg:col-span-5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Remarque / Provenance
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex : Kéniéba..."
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Photo du lot
                </label>
                {photoDataUrl ? (
                  <div className="min-h-[40px] px-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-2 text-xs">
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
                  <label className="min-h-[40px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Camera className="w-4 h-4" />
                    <span>Joindre photo</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Summary Bar & Submit */}
        <div className="p-3.5 rounded-2xl bg-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs text-slate-400">Total à payer au vendeur</p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums">
              <span className="text-amber-400 font-bold text-xl sm:text-2xl">
                {formatXof(calc.totalXof)}
              </span>
              {calc.unitPriceForCaratXof > 0 && (
                <span className="text-xs text-slate-300">
                  {Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA/g · Or fin{' '}
                  {formatGrams(calc.pureGrams, 2)}
                </span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0}
            className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40 shrink-0 active:scale-[0.99] transition-all"
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span>Enregistrer l&apos;achat &amp; Imprimer</span>
          </button>
        </div>
      </form>

      {/* Lightweight Recent Purchases List */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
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
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-3 text-center">
            Aucun achat enregistré pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentBuys.map((tx) => {
              const caratVal = tx.carat ?? (tx.purityThousandths / 1000) * 24;
              return (
                <div
                  key={tx.id}
                  className={`py-2.5 flex items-center justify-between gap-3 ${
                    tx.status === 'cancelled' ? 'opacity-55 line-through' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950 dark:text-white truncate">
                      {tx.clientName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {formatGrams(tx.grossWeightGrams)} · {caratVal.toFixed(1)}K ·{' '}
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
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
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
