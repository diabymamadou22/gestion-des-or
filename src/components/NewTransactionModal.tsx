import React, { useEffect, useState } from 'react';
import { AlertTriangle, Camera, ChevronDown, ChevronUp, Pencil, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { GoldForm, PaymentMethod, TransactionType } from '../types/domain';
import {
  calculateMaliExcelRow,
  formatGrams,
  formatXof,
} from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../utils/i18n';
import { compressImageFile, TransactionInputSchema } from '../utils/validation';

export function NewTransactionModal() {
  const open = useAppStore((s) => s.newTransactionModalOpen);
  const setOpen = useAppStore((s) => s.setNewTransactionModalOpen);
  const defaultType = useAppStore((s) => s.defaultTransactionType);
  const prefill = useAppStore((s) => s.prefillTransactionFromConverter);
  const setPrefill = useAppStore((s) => s.setPrefillTransaction);
  const editingTx = useAppStore((s) => s.editingTransaction);
  const setEditingTx = useAppStore((s) => s.setEditingTransaction);
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const stockMovements = useAppStore((s) => s.stockMovements);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const createTransaction = useAppStore((s) => s.createTransaction);
  const updateTransaction = useAppStore((s) => s.updateTransaction);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);

  const [type, setType] = useState<TransactionType>('sell');
  const [clientName, setClientName] = useState<string>('');
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [grossWeight, setGrossWeight] = useState<string>('');
  const [waterWeight, setWaterWeight] = useState<string>('');
  const [caratInput, setCaratInput] = useState<string>('');
  const [lossPercent, setLossPercent] = useState<string>('');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [paidInput, setPaidInput] = useState<string>('');
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [showGoldFields, setShowGoldFields] = useState<boolean>(true);
  const [showExtraOptions, setShowExtraOptions] = useState<boolean>(false);
  const [goldFieldsEdited, setGoldFieldsEdited] = useState<boolean>(false);
  const [caratManuallyEdited, setCaratManuallyEdited] = useState<boolean>(false);
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setGoldFieldsEdited(false);
    setCaratManuallyEdited(false);
    setAllowNegativeStock(false);

    if (editingTx) {
      setType(editingTx.type);
      setClientName(editingTx.clientName);
      setGoldForm(editingTx.goldForm);
      setGrossWeight(String(Number(editingTx.grossWeightGrams.toFixed(2))));
      setWaterWeight(editingTx.waterWeightGrams ? String(Number(editingTx.waterWeightGrams.toFixed(2))) : '');
      const c = editingTx.carat ?? (editingTx.purityThousandths / 1000) * 24;
      setCaratInput(String(Number(c.toFixed(2))));
      setLossPercent(String(Number(editingTx.lossPercent.toFixed(2))));
      setUnitPrice(String(Math.round(editingTx.unitPriceXof)));
      setPaymentMethod(editingTx.paymentMethod);
      setPayFull(editingTx.remainingXof <= 0);
      setPaidInput(editingTx.remainingXof > 0 ? String(editingTx.paidXof) : '');
      setNotes(editingTx.notes || '');
      setPhotoDataUrl(editingTx.photoDataUrl);
      setShowGoldFields(true);
      setShowExtraOptions(
        Boolean(editingTx.waterWeightGrams || editingTx.lossPercent > 0 || editingTx.notes || editingTx.photoDataUrl)
      );
      setCaratManuallyEdited(true);
      return;
    }

    setPayFull(true);
    setPaidInput('');
    setPhotoDataUrl(undefined);

    if (prefill) {
      setType(prefill.mode);
      if (prefill.goldForm) setGoldForm(prefill.goldForm);
      setGrossWeight(String(Number(prefill.grossGrams.toFixed(2))));
      setWaterWeight(prefill.waterGrams ? String(Number(prefill.waterGrams.toFixed(2))) : '');
      const c = prefill.carat ?? (prefill.purityThousandths / 1000) * 24;
      setCaratInput(String(Number(c.toFixed(2))));
      setLossPercent(String(Number(prefill.lossPercent.toFixed(2))));
      setUnitPrice(
        prefill.pricePerGram24kXof > 0 ? String(Math.round(prefill.pricePerGram24kXof)) : ''
      );
      setNotes(prefill.notesHint || '');
      setShowGoldFields(prefill.pricePerGram24kXof <= 0);
      setShowExtraOptions(
        Boolean(prefill.waterGrams || prefill.lossPercent > 0 || prefill.notesHint)
      );
      setCaratManuallyEdited(Boolean(prefill.carat));
    } else {
      const initialType = defaultType || 'sell';
      setType(initialType);
      setClientName('');
      setGoldForm('nuggets');
      setGrossWeight('');
      setWaterWeight('');
      setCaratInput('');
      setUnitPrice('');
      setLossPercent('');
      setNotes('');
      setShowGoldFields(true);
      setShowExtraOptions(false);
    }
  }, [open, prefill, editingTx, defaultType]);

  if (!open) return null;

  const grossNum = Number.parseFloat(grossWeight.replace(',', '.')) || 0;
  const waterNum = Number.parseFloat(waterWeight.replace(',', '.')) || 0;
  const caratNum =
    caratInput.trim() !== '' ? Number.parseFloat(caratInput.replace(',', '.')) || 0 : null;
  const lossNum = Number.parseFloat(lossPercent.replace(',', '.')) || 0;
  const priceNum = Number.parseFloat(unitPrice.replace(',', '.')) || 0;

  const calc = calculateMaliExcelRow({
    base24kXof: priceNum,
    weightGrams: grossNum,
    waterGrams: waterNum,
    manualCarat: waterNum > 0 && !caratManuallyEdited ? null : caratNum,
    lossPercent: lossNum,
  });

  // Préserve le total exact (lot multiple ou modification sans réédition des champs or)
  const useExactPrefillTotal = Boolean(prefill?.exactTotalXof && !goldFieldsEdited);
  const useExactEditingTotal = Boolean(editingTx && !goldFieldsEdited);
  const finalTotalXof = useExactPrefillTotal
    ? prefill!.exactTotalXof!
    : useExactEditingTotal
    ? editingTx!.totalXof
    : calc.totalXof;
  const finalPureGrams = useExactPrefillTotal
    ? prefill!.netPureGrams
    : useExactEditingTotal
    ? editingTx!.netPureWeightGrams
    : calc.pureGrams;
  const finalPurityThousandths = useExactPrefillTotal
    ? prefill!.purityThousandths
    : useExactEditingTotal
    ? editingTx!.purityThousandths
    : Math.round(calc.purityThousandths);
  const finalCarat =
    useExactPrefillTotal && prefill?.carat
      ? prefill.carat
      : useExactEditingTotal && editingTx?.carat
      ? editingTx.carat
      : calc.carat;

  const availablePureForForm =
    stockMovements
      .filter((m) => m.goldForm === goldForm)
      .reduce((s, m) => s + m.pureDeltaGrams, 0) +
    (editingTx && editingTx.type === 'sell' && editingTx.goldForm === goldForm
      ? editingTx.netPureWeightGrams
      : 0);
  const isInsufficientStock =
    type === 'sell' && finalPureGrams > 0 && finalPureGrams > availablePureForForm + 0.001;

  const paidNum = payFull
    ? finalTotalXof
    : Math.max(0, Number.parseFloat(paidInput.replace(',', '.')) || 0);

  const remaining = Math.max(0, finalTotalXof - paidNum);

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
    if (finalCarat <= 0 || finalPurityThousandths <= 0) {
      setErrorMsg('Veuillez saisir le carat (1 à 24) ou le poids dans l’eau.');
      return;
    }
    if (isInsufficientStock && !allowNegativeStock) {
      setErrorMsg(t(lang, 'insufficientStockWarn'));
      return;
    }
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
      purityThousandths: finalPurityThousandths,
      lossPercent: lossNum,
      unitPriceXof: priceNum,
      totalXof: finalTotalXof,
      paidXof: paidNum,
      paymentMethod,
      txDate: new Date().toISOString(),
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Vérifiez les champs saisis.');
      return;
    }

    const txPayload = {
      type,
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: calc.weightGrams,
      waterWeightGrams: waterNum > 0 ? waterNum : undefined,
      density: calc.density > 0 ? Number(calc.density.toFixed(4)) : undefined,
      carat: Number(finalCarat.toFixed(2)),
      purityThousandths: finalPurityThousandths,
      pureWeightGrams: calc.weightGrams * (finalCarat / 24),
      lossPercent: lossNum,
      netPureWeightGrams: finalPureGrams,
      unitPriceXof: priceNum,
      totalXof: finalTotalXof,
      paidXof: paidNum,
      remainingXof: remaining,
      paymentMethod,
      txDate: editingTx ? editingTx.txDate : new Date().toISOString(),
      notes: notes.trim() || undefined,
      photoDataUrl,
    };

    const tx = editingTx
      ? updateTransaction(editingTx.id, txPayload)
      : createTransaction(txPayload);

    closeModal();
    if (tx) {
      triggerDirectPrint(tx);
    }
  };

  const closeModal = () => {
    setOpen(false);
    setPrefill(null);
    setEditingTx(null);
    setClientName('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-1.5 sm:hidden" />
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="text-base font-bold text-slate-950 dark:text-white truncate">
              {editingTx
                ? `Modifier ${editingTx.receiptNumber}`
                : type === 'buy'
                ? 'Enregistrer un achat'
                : 'Enregistrer une vente'}
            </h2>
            <button
              type="button"
              onClick={closeModal}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4 space-y-3"
        >
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-medium text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Client / Buyer Input + Quick Pickers */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {type === 'sell' ? t(lang, 'clientOrBuyer') : t(lang, 'supplierOrMiner')}
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={
                type === 'sell' ? 'Nom de l’acheteur...' : 'Nom du vendeur / orpailleur...'
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
            />
            {(() => {
              const q = clientName.trim().toLowerCase();
              const exactMatch = clients.some((c) => c.name.toLowerCase() === q);
              if (exactMatch || clients.length === 0) return null;
              const preferredKind = type === 'sell' ? 'buyer' : 'seller';
              const suggestions = [...clients]
                .sort((a, b) => {
                  const aScore = a.kind === preferredKind || a.kind === 'both' ? 0 : 1;
                  const bScore = b.kind === preferredKind || b.kind === 'both' ? 0 : 1;
                  return aScore - bScore;
                })
                .filter((c) => !q || c.name.toLowerCase().includes(q))
                .slice(0, 4);
              if (suggestions.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {suggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClientName(c.name)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-600 transition-colors"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Gold Inputs */}
          {showGoldFields && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-1.5">
                {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setGoldForm(f)}
                    className={`min-h-[36px] px-1.5 rounded-xl border text-xs font-semibold truncate ${
                      goldForm === f
                        ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {labelGoldForm(f, lang)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prix 24K (g)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    required
                    value={unitPrice}
                    onChange={(e) => {
                      setGoldFieldsEdited(true);
                      setUnitPrice(e.target.value);
                    }}
                    placeholder="FCFA"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Poids (g)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={grossWeight}
                    onChange={(e) => {
                      setGoldFieldsEdited(true);
                      setGrossWeight(e.target.value);
                    }}
                    placeholder="0,00"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Carat {waterNum > 0 && !caratManuallyEdited ? '(Auto)' : '(K)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    max="24"
                    required={waterNum <= 0}
                    value={
                      waterNum > 0 && !caratManuallyEdited
                        ? calc.carat.toFixed(1)
                        : caratInput
                    }
                    onChange={(e) => {
                      setGoldFieldsEdited(true);
                      setCaratManuallyEdited(true);
                      setCaratInput(e.target.value);
                    }}
                    placeholder="1 – 24"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Instant Summary Bar */}
          <div className="p-3 rounded-xl bg-slate-950 text-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-mono text-slate-200 tabular-nums truncate">
                  {formatGrams(calc.weightGrams, 2)} ·{' '}
                  <span className="text-amber-400 font-bold">
                    {finalCarat > 0 ? `${finalCarat.toFixed(1).replace('.', ',')} K` : '—'}
                  </span>{' '}
                  · Or fin {formatGrams(finalPureGrams, 2)}
                </p>
                <p className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
                  Prix/g :{' '}
                  {calc.unitPriceForCaratXof > 0
                    ? `${Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')} FCFA`
                    : '—'}
                  {calc.density > 0 ? ` · Densité ${calc.density.toFixed(2).replace('.', ',')}` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-amber-400 font-medium">
                  {type === 'sell' ? 'À encaisser' : 'À payer'}
                </p>
                <p className="text-lg font-bold font-mono tabular-nums leading-tight">
                  {formatXof(finalTotalXof)}
                </p>
              </div>
            </div>

            {(() => {
              const targetShopRate =
                type === 'sell' ? shop.sellPrice24kXof : shop.buyPrice24kXof;
              const showRateShortcut = targetShopRate > 0 && priceNum !== targetShopRate;
              if (!prefill && !showRateShortcut) return null;
              return (
                <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {showRateShortcut ? (
                    <button
                      type="button"
                      onClick={() => {
                        setGoldFieldsEdited(true);
                        setUnitPrice(String(targetShopRate));
                      }}
                      className="text-amber-400 hover:text-amber-300 font-semibold underline"
                    >
                      Utiliser tarif {type === 'sell' ? 'vente' : 'achat'} (
                      {formatXof(targetShopRate)})
                    </button>
                  ) : (
                    <span className="text-slate-400">{labelGoldForm(goldForm, lang)}</span>
                  )}
                  {prefill && (
                    <button
                      type="button"
                      onClick={() => setShowGoldFields(!showGoldFields)}
                      className="flex items-center gap-1 text-slate-300 hover:text-white font-semibold"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{showGoldFields ? 'Masquer détails' : 'Modifier pesée'}</span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Payment Method & Settlement */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mode de paiement
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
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
                  {payFull ? 'Crédit ?' : 'Tout payer'}
                </button>
              </div>
              {payFull ? (
                <div className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-xs sm:text-sm font-bold">
                  <span className="font-mono truncate">{formatXof(finalTotalXof)}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 shrink-0 ml-1">
                    Soldé
                  </span>
                </div>
              ) : (
                <input
                  type="number"
                  min="0"
                  max={finalTotalXof}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  placeholder="Montant payé..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              )}
            </div>
          </div>

          {/* Collapsible Extra Options (Water, Loss, Notes, Photo) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowExtraOptions(!showExtraOptions)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              {showExtraOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>Options (poids dans l&apos;eau, perte, note, photo)</span>
            </button>

            {showExtraOptions && (
              <div className="mt-2.5 space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                {showGoldFields && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Poids dans l&apos;eau (g)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={waterWeight}
                        onChange={(e) => {
                          setGoldFieldsEdited(true);
                          setCaratManuallyEdited(false);
                          setWaterWeight(e.target.value);
                        }}
                        placeholder="0,00"
                        className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs sm:text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Perte à la fonte (%)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="50"
                        value={lossPercent}
                        onChange={(e) => {
                          setGoldFieldsEdited(true);
                          setLossPercent(e.target.value);
                        }}
                        placeholder="0"
                        className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs sm:text-sm font-bold"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Observation / détail du lot..."
                    className="sm:col-span-2 w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                  />
                  {photoDataUrl ? (
                    <div className="min-h-[38px] px-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-1 text-xs">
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
                    <label className="min-h-[38px] px-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                      <Camera className="w-4 h-4" />
                      <span>Photo lot</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {isInsufficientStock && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 space-y-1.5">
              <div className="flex items-start gap-2 text-xs font-semibold text-red-800 dark:text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <span>
                  {t(lang, 'insufficientStockWarn')} ({labelGoldForm(goldForm, lang)} :{' '}
                  {formatGrams(availablePureForForm)} disponibles · {formatGrams(finalPureGrams)} demandés).
                </span>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-red-900 dark:text-red-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="rounded border-red-400 text-red-700"
                />
                <span>{t(lang, 'confirmNegativeStock')}</span>
              </label>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={closeModal}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm whitespace-nowrap"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={isInsufficientStock && !allowNegativeStock}
              className="flex-[2] min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-sm px-4 whitespace-nowrap disabled:opacity-40"
            >
              {t(lang, 'save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
