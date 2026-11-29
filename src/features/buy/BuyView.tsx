import React, { useState } from 'react';
import { Check, Receipt } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, PaymentMethod } from '../../types/domain';
import { calculateMaliExcelRow, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod } from '../../utils/i18n';
import { TransactionInputSchema } from '../../utils/validation';
import { TransactionsView } from '../transactions/TransactionsView';

export function BuyView() {
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const createTransaction = useAppStore((s) => s.createTransaction);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);

  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [buyPriceInput, setBuyPriceInput] = useState<string>(
    String(shop.buyPrice24kXof || 70000)
  );
  const [weightInput, setWeightInput] = useState<string>('');
  const [caratInput, setCaratInput] = useState<string>('22');
  const [clientName, setClientName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paidInput, setPaidInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<string | null>(null);

  const baseVal = Number.parseFloat(buyPriceInput.replace(',', '.')) || 0;
  const weightVal = Number.parseFloat(weightInput.replace(',', '.')) || 0;
  const caratVal = Number.parseFloat(caratInput.replace(',', '.')) || 22;

  const calc = calculateMaliExcelRow({
    base24kXof: baseVal,
    weightGrams: weightVal,
    waterGrams: 0,
    manualCarat: caratVal,
    lossPercent: 0,
  });

  const paidNum = payFull ? calc.totalXof : Math.max(0, Number.parseFloat(paidInput) || 0);
  const remaining = Math.max(0, calc.totalXof - paidNum);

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
      lossPercent: 0,
      unitPriceXof: baseVal,
      paidXof: paidNum,
      paymentMethod,
      txDate: new Date().toISOString(),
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
      carat: Number(calc.carat.toFixed(1)),
      purityThousandths: Math.round(calc.purityThousandths),
      pureWeightGrams: calc.pureGrams,
      lossPercent: 0,
      netPureWeightGrams: calc.pureGrams,
      unitPriceXof: baseVal,
      totalXof: calc.totalXof,
      paidXof: paidNum,
      remainingXof: remaining,
      paymentMethod,
      txDate: new Date().toISOString(),
    });

    if (tx) {
      setSavedReceipt(tx.receiptNumber);
      setWeightInput('');
      setClientName('');
      setPayFull(true);
      setPaidInput('');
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

  return (
    <div className="space-y-1.5">
      <form
        onSubmit={handleSubmit}
        className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h2 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
            Acheter de l&apos;or
          </h2>
          {savedReceipt && (
            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              Achat {savedReceipt} enregistré
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Gold Form + Characteristics + Purchase Price */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5">
          <div className="lg:col-span-4">
            <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
              Forme
            </span>
            <div className="grid grid-cols-4 gap-1">
              {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGoldForm(f)}
                  className={`min-h-[34px] px-1 rounded-lg border text-xs font-semibold truncate ${
                    goldForm === f
                      ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {labelGoldForm(f, lang)}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-3 gap-1.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                Prix d&apos;achat (24K)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="500"
                min="1"
                required
                value={buyPriceInput}
                onChange={(e) => setBuyPriceInput(e.target.value)}
                className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold text-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                Poids (g)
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
                className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold text-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                Carat (K)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="1"
                max="24"
                required
                value={caratInput}
                onChange={(e) => setCaratInput(e.target.value)}
                className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold text-slate-950 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Supplier + Payment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 items-start">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
              Fournisseur / Orpailleur *
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nom du vendeur..."
              className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
            />
            {sellerSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {sellerSuggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setClientName(c.name)}
                    className="px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-amber-600"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                Mode de paiement
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
              >
                {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {labelPaymentMethod(m, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Paiement
                </label>
                <button
                  type="button"
                  onClick={() => setPayFull(!payFull)}
                  className="text-[11px] font-semibold text-amber-800 dark:text-amber-400 underline"
                >
                  {payFull ? 'Crédit ?' : '100% Payé'}
                </button>
              </div>
              {payFull ? (
                <div className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-xs font-bold">
                  <span className="font-mono truncate">{formatXof(calc.totalXof)}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 shrink-0 ml-1">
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
                  placeholder="Montant payé..."
                  className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              )}
            </div>
          </div>
        </div>

        {/* Summary Bar & Submit */}
        <div className="p-2 rounded-xl bg-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums">
            <span className="text-amber-400 font-bold text-sm sm:text-base">
              {formatXof(calc.totalXof)}
            </span>
            <span className="text-slate-300">
              U/Base {Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA/g
            </span>
            <span className="text-slate-400">
              Or fin {formatGrams(calc.pureGrams, 2)}
            </span>
          </div>

          <button
            type="submit"
            disabled={calc.weightGrams <= 0 || baseVal <= 0}
            className="min-h-[34px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 shrink-0"
          >
            <Receipt className="w-3.5 h-3.5 shrink-0" />
            <span>Enregistrer</span>
          </button>
        </div>
      </form>

      <TransactionsView mode="buy" embedded />
    </div>
  );
}
