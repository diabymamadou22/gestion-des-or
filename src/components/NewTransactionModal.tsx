import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  FileDown,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import { CompanyLogo } from './CompanyLogo';
import { useAppStore } from '../store/useAppStore';
import type { GoldForm, GoldTransaction, PaymentMethod, TransactionType } from '../types/domain';
import {
  calculateMaliExcelRow,
  formatGrams,
  formatXof,
} from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod } from '../utils/i18n';
import { buildWhatsappShareUrl, generateReceiptPdf } from '../utils/pdfExport';
import { compressImageFile, TransactionInputSchema } from '../utils/validation';

export function NewTransactionModal() {
  const open = useAppStore((s) => s.newTransactionModalOpen);
  const setOpen = useAppStore((s) => s.setNewTransactionModalOpen);
  const prefill = useAppStore((s) => s.prefillTransactionFromConverter);
  const setPrefill = useAppStore((s) => s.setPrefillTransaction);
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const createTransaction = useAppStore((s) => s.createTransaction);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);

  const [type, setType] = useState<TransactionType>('buy');
  const [clientName, setClientName] = useState<string>('');
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [grossWeight, setGrossWeight] = useState<string>('10');
  const [waterWeight, setWaterWeight] = useState<string>('');
  const [caratInput, setCaratInput] = useState<string>('22');
  const [lossPercent, setLossPercent] = useState<string>('0');
  const [unitPrice, setUnitPrice] = useState<string>(String(shop.buyPrice24kXof));
  const [paidInput, setPaidInput] = useState<string>('');
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [showExtras, setShowExtras] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdTx, setCreatedTx] = useState<GoldTransaction | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setCreatedTx(null);
    setPayFull(true);
    setShowExtras(false);
    if (prefill) {
      setType(prefill.mode);
      if (prefill.goldForm) setGoldForm(prefill.goldForm);
      setGrossWeight(prefill.grossGrams.toFixed(2));
      setWaterWeight(prefill.waterGrams ? prefill.waterGrams.toFixed(2) : '');
      const c = prefill.carat ?? (prefill.purityThousandths / 1000) * 24;
      setCaratInput(c.toFixed(1));
      setLossPercent(String(prefill.lossPercent));
      setUnitPrice(String(prefill.pricePerGram24kXof));
    } else {
      setWaterWeight('');
      setCaratInput('22');
      setUnitPrice(String(type === 'buy' ? shop.buyPrice24kXof : shop.sellPrice24kXof));
      setLossPercent(String(shop.lossPercent || 0));
    }
  }, [open, prefill, shop.buyPrice24kXof, shop.sellPrice24kXof, shop.lossPercent]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setUnitPrice(String(nextType === 'buy' ? shop.buyPrice24kXof : shop.sellPrice24kXof));
  };

  if (!open) return null;

  const grossNum = Number.parseFloat(grossWeight) || 0;
  const waterNum = Number.parseFloat(waterWeight) || 0;
  const caratNum = Number.parseFloat(caratInput) || 22;
  const lossNum = Number.parseFloat(lossPercent) || 0;
  const priceNum = Number.parseFloat(unitPrice) || 0;

  const calc = calculateMaliExcelRow({
    base24kXof: priceNum,
    weightGrams: grossNum,
    waterGrams: waterNum,
    manualCarat: caratNum,
    lossPercent: lossNum,
  });

  const paidNum = payFull ? calc.totalXof : Math.max(0, Number.parseFloat(paidInput) || 0);
  const remaining = Math.max(0, calc.totalXof - paidNum);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 560);
      setPhotoDataUrl(compressed);
    } catch {
      setErrorMsg("Impossible de compresser l'image sélectionnée.");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedName = clientName.trim();
    const matchedClient = clients.find(
      (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const parsed = TransactionInputSchema.safeParse({
      type,
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: grossNum,
      purityThousandths: Math.round(calc.purityThousandths),
      lossPercent: lossNum,
      unitPriceXof: priceNum,
      paidXof: paidNum,
      paymentMethod,
      txDate: new Date().toISOString(),
      notes: notes.trim() || undefined,
      photoDataUrl,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Vérifiez les champs saisis.');
      return;
    }

    const tx = createTransaction({
      type,
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: calc.weightGrams,
      waterWeightGrams: waterNum > 0 ? waterNum : undefined,
      density: calc.density > 0 ? Number(calc.density.toFixed(4)) : undefined,
      carat: Number(calc.carat.toFixed(1)),
      purityThousandths: Math.round(calc.purityThousandths),
      pureWeightGrams: calc.weightGrams * (calc.carat / 24),
      lossPercent: lossNum,
      netPureWeightGrams: calc.pureGrams,
      unitPriceXof: priceNum,
      totalXof: calc.totalXof,
      paidXof: paidNum,
      remainingXof: remaining,
      paymentMethod,
      txDate: new Date().toISOString(),
      notes: notes.trim() || undefined,
      photoDataUrl,
    });

    setCreatedTx(tx);
    setPrefill(null);
  };

  const closeModal = () => {
    setOpen(false);
    setPrefill(null);
    setCreatedTx(null);
    setClientName('');
    setNotes('');
    setPhotoDataUrl(undefined);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2 sm:hidden" />
          <div className="flex items-center justify-between px-4 py-2.5 sm:px-5 sm:py-3.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
              {createdTx ? `Reçu ${createdTx.receiptNumber}` : 'Enregistrer une opération'}
            </h2>
            <button
              type="button"
              onClick={closeModal}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {createdTx ? (
          <div className="p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-3 min-w-0">
                <Check className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold truncate">
                    {createdTx.type === 'buy' ? 'Achat enregistré' : 'Vente enregistrée'} ·{' '}
                    {createdTx.receiptNumber}
                  </p>
                  <p className="text-xs opacity-90 truncate">
                    {shop.name} · Facture prête à imprimer
                  </p>
                </div>
              </div>
              <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="sm" />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-slate-500">Client</span>
                <span className="font-semibold text-slate-950 dark:text-white">
                  {createdTx.clientName}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-slate-500">Poids · Carat</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatGrams(createdTx.grossWeightGrams)} · {(createdTx.carat ?? 22).toFixed(1)}K
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-slate-500">Total</span>
                <span className="font-mono font-bold text-lg text-amber-800 dark:text-amber-400">
                  {formatXof(createdTx.totalXof)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => triggerDirectPrint(createdTx)}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold px-4"
              >
                <Printer className="w-5 h-5" />
                Imprimer
              </button>
              <button
                type="button"
                onClick={() => generateReceiptPdf(createdTx, shop, lang)}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-slate-950 dark:bg-slate-800 text-white font-bold px-4"
              >
                <FileDown className="w-5 h-5" />
                PDF
              </button>
              <a
                href={buildWhatsappShareUrl(createdTx, shop)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-emerald-700 text-white font-bold px-4"
              >
                <Share2 className="w-5 h-5" />
                WhatsApp
              </a>
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
            >
              Fermer
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3"
          >
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm font-medium text-red-800 dark:text-red-200">
                {errorMsg}
              </div>
            )}

            {/* Buy / Sell */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => handleTypeChange('buy')}
                className={`min-h-[42px] rounded-lg font-bold text-sm transition-colors ${
                  type === 'buy'
                    ? 'bg-amber-700 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                Achat d&apos;or
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('sell')}
                className={`min-h-[42px] rounded-lg font-bold text-sm transition-colors ${
                  type === 'sell'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                Vente d&apos;or
              </button>
            </div>

            {/* Single Client Name with Datalist autocomplete */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">
                Client / Orpailleur *
              </label>
              <input
                type="text"
                list="sanugold-clients-list"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Tapez ou choisissez un nom..."
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
              />
              <datalist id="sanugold-clients-list">
                {clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            {/* BASSE, POIDS, CARAT */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Basse (24K)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="500"
                  min="0"
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Poids (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Carat (K)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="24"
                  required
                  value={caratInput}
                  onChange={(e) => setCaratInput(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold"
                />
              </div>
            </div>

            {/* Instant Total */}
            <div className="p-3 sm:p-3.5 rounded-xl bg-slate-950 text-white flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-400">
                  U/Base : {Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA/g
                </p>
                {calc.density > 0 && (
                  <p className="text-xs text-amber-400">
                    Densité : {calc.density.toFixed(4)}
                    {calc.standardDesignation ? ` · Norme ${calc.standardDesignation.label}` : ''}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase text-amber-400 font-bold">Montant total</p>
                <p className="text-xl font-bold font-mono">{formatXof(calc.totalXof)}</p>
              </div>
            </div>

            {/* Payment Method & Settlement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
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
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Paiement
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayFull(!payFull)}
                    className="text-xs font-semibold text-amber-800 dark:text-amber-400 underline"
                  >
                    {payFull ? 'Crédit / Partiel ?' : '100% Payé'}
                  </button>
                </div>
                {payFull ? (
                  <div className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-xs font-bold">
                    <span className="font-mono">{formatXof(calc.totalXof)}</span>
                    <span className="text-emerald-700 dark:text-emerald-400">Soldé</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    min="0"
                    max={calc.totalXof}
                    value={paidInput}
                    onChange={(e) => setPaidInput(e.target.value)}
                    placeholder="Montant payé..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                )}
              </div>
            </div>

            {/* Optional Notes / Photo / Gold Form */}
            <button
              type="button"
              onClick={() => setShowExtras(!showExtras)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {showExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>Ajouter forme d&apos;or, note ou photo</span>
            </button>

            {showExtras && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGoldForm(f)}
                      className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                        goldForm === f
                          ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {labelGoldForm(f, lang)}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Note (ex: Kangaba lot 2)..."
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <label className="min-h-[42px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>{photoDataUrl ? 'Photo jointe' : 'Photo balance / lot'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-[2] min-h-[48px] rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-sm px-4"
              >
                Valider &amp; Reçu PDF
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
