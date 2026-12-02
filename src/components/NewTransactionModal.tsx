import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Pencil,
  Scale,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { CurrencyCode, GoldForm, PaymentMethod, TransactionType } from '../types/domain';
import {
  calculateMaliExcelRow,
  formatCurrency,
  formatGrams,
  formatXof,
} from '../utils/goldMath';
import {
  connectBluetoothScale,
  connectSerialScale,
  getScaleHardwareCapabilities,
  type ScaleConnectionHandle,
} from '../utils/hardwareScale';
import { labelGoldForm, labelPaymentMethod, t } from '../utils/i18n';
import { compressImageFile, parseLocaleNumber, TransactionInputSchema } from '../utils/validation';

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
  const [purityMode, setPurityMode] = useState<'carat' | 'water'>('carat');
  const [waterWeight, setWaterWeight] = useState<string>('');
  const [caratInput, setCaratInput] = useState<string>('');
  const [lossPercent, setLossPercent] = useState<string>('');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [paidInput, setPaidInput] = useState<string>('');
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [currency, setCurrency] = useState<CurrencyCode>('XOF');
  const [deductAdvance, setDeductAdvance] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [showGoldFields, setShowGoldFields] = useState<boolean>(true);
  const [showExtraOptions, setShowExtraOptions] = useState<boolean>(false);
  const [goldFieldsEdited, setGoldFieldsEdited] = useState<boolean>(false);
  const [caratManuallyEdited, setCaratManuallyEdited] = useState<boolean>(false);
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scaleCapabilities = useMemo(() => getScaleHardwareCapabilities(), []);
  const scaleHandleRef = useRef<ScaleConnectionHandle | null>(null);
  const [scaleConnected, setScaleConnected] = useState<boolean>(false);
  const [scaleStatus, setScaleStatus] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (scaleHandleRef.current) {
        void scaleHandleRef.current.disconnect();
      }
    };
  }, []);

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
      const hasWater = Boolean(editingTx.waterWeightGrams && editingTx.waterWeightGrams > 0);
      setPurityMode(hasWater ? 'water' : 'carat');
      setWaterWeight(hasWater ? String(Number(editingTx.waterWeightGrams!.toFixed(2))) : '');
      const c = editingTx.carat ?? (editingTx.purityThousandths / 1000) * 24;
      setCaratInput(String(Number(c.toFixed(2))));
      setLossPercent(String(Number(editingTx.lossPercent.toFixed(2))));
      setUnitPrice(String(Math.round(editingTx.unitPriceXof)));
      setPaymentMethod(editingTx.paymentMethod);
      setCurrency(editingTx.currency || 'XOF');
      setDeductAdvance(false);
      setPayFull(editingTx.remainingXof <= 0);
      setPaidInput(editingTx.remainingXof > 0 ? String(editingTx.paidXof) : '');
      setNotes(editingTx.notes || '');
      setPhotoDataUrl(editingTx.photoDataUrl);
      setShowGoldFields(true);
      setShowExtraOptions(
        Boolean(editingTx.lossPercent > 0 || editingTx.notes || editingTx.photoDataUrl)
      );
      setCaratManuallyEdited(!hasWater);
      return;
    }

    setPayFull(true);
    setPaidInput('');
    setCurrency('XOF');
    setDeductAdvance(false);
    setPhotoDataUrl(undefined);

    if (prefill) {
      setType(prefill.mode);
      if (prefill.goldForm) setGoldForm(prefill.goldForm);
      setGrossWeight(String(Number(prefill.grossGrams.toFixed(2))));
      const hasWater = Boolean(prefill.waterGrams && prefill.waterGrams > 0);
      setPurityMode(hasWater ? 'water' : 'carat');
      setWaterWeight(hasWater ? String(Number(prefill.waterGrams!.toFixed(2))) : '');
      const c = prefill.carat ?? (prefill.purityThousandths / 1000) * 24;
      setCaratInput(String(Number(c.toFixed(2))));
      setLossPercent(String(Number(prefill.lossPercent.toFixed(2))));
      setUnitPrice(
        prefill.pricePerGram24kXof > 0 ? String(Math.round(prefill.pricePerGram24kXof)) : ''
      );
      setNotes(prefill.notesHint || '');
      setShowGoldFields(prefill.pricePerGram24kXof <= 0);
      setShowExtraOptions(Boolean(prefill.lossPercent > 0 || prefill.notesHint));
      setCaratManuallyEdited(!hasWater && Boolean(prefill.carat));
    } else {
      const initialType = defaultType || 'sell';
      setType(initialType);
      setClientName('');
      setGoldForm('nuggets');
      setGrossWeight('');
      setPurityMode('carat');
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

  const parsedGross = parseLocaleNumber(grossWeight);
  const grossNum = Number.isFinite(parsedGross) ? parsedGross : 0;
  const parsedWater = purityMode === 'water' ? parseLocaleNumber(waterWeight) : 0;
  const waterNum = Number.isFinite(parsedWater) ? parsedWater : 0;
  const rawParsedCarat =
    purityMode === 'carat' && caratInput.trim() !== '' ? parseLocaleNumber(caratInput) : null;
  const isCaratOutOfRange =
    purityMode === 'carat' &&
    caratInput.trim() !== '' &&
    (!Number.isFinite(rawParsedCarat) ||
      (rawParsedCarat as number) <= 0 ||
      (rawParsedCarat as number) > 24);
  const caratNum = rawParsedCarat === null ? null : isCaratOutOfRange ? 0 : rawParsedCarat;
  const parsedLoss = parseLocaleNumber(lossPercent);
  const lossNum = Number.isFinite(parsedLoss) ? parsedLoss : 0;
  const parsedPrice = parseLocaleNumber(unitPrice);
  const priceNum = Number.isFinite(parsedPrice) ? parsedPrice : 0;

  const calc = calculateMaliExcelRow({
    base24kXof: priceNum,
    weightGrams: grossNum,
    waterGrams: waterNum,
    manualCarat: purityMode === 'water' && !caratManuallyEdited ? null : caratNum,
    lossPercent: lossNum,
  });

  // Preserve exact total for multi-lot snapshots or edits without re-editing gold fields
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

  const matchedClientForAdvance = !editingTx
    ? clients.find(
        (c) =>
          clientName.trim() !== '' &&
          c.name.trim().toLowerCase() === clientName.trim().toLowerCase()
      ) ?? null
    : null;
  const availableAdvanceXof =
    type === 'buy' && matchedClientForAdvance && matchedClientForAdvance.balanceXof > 0
      ? matchedClientForAdvance.balanceXof
      : 0;
  const activeAdvanceDeductedXof =
    deductAdvance && availableAdvanceXof > 0
      ? Math.min(availableAdvanceXof, Math.round(finalTotalXof))
      : 0;

  const activeExchangeRateToXof =
    currency === 'USD'
      ? shop.usdToXof || 608
      : currency === 'EUR'
      ? shop.eurToXof || 655.957
      : 1;

  const parsedPaid = parseLocaleNumber(paidInput);
  const cashPaidInput = Math.max(0, Number.isFinite(parsedPaid) ? parsedPaid : 0);
  const paidNum = payFull
    ? finalTotalXof
    : Math.min(finalTotalXof, activeAdvanceDeductedXof + cashPaidInput);

  const remaining = Math.max(0, finalTotalXof - paidNum);

  const handleDisconnectScale = async () => {
    if (scaleHandleRef.current) {
      await scaleHandleRef.current.disconnect();
      scaleHandleRef.current = null;
    }
    setScaleConnected(false);
  };

  const handleConnectScale = async (kind: 'serial' | 'ble') => {
    setScaleStatus(null);
    if (scaleHandleRef.current) {
      await scaleHandleRef.current.disconnect();
      scaleHandleRef.current = null;
      setScaleConnected(false);
    }
    try {
      const onWeight = (grams: number) => {
        setGoldFieldsEdited(true);
        setGrossWeight(String(grams));
      };
      const handle =
        kind === 'serial'
          ? await connectSerialScale(onWeight, setScaleStatus)
          : await connectBluetoothScale(onWeight, setScaleStatus);
      scaleHandleRef.current = handle;
      setScaleConnected(true);
    } catch (err) {
      setScaleConnected(false);
      setScaleStatus(
        err instanceof Error ? err.message : 'Impossible de connecter la balance.'
      );
    }
  };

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
    if (isCaratOutOfRange) {
      setErrorMsg('Le carat doit être compris entre 1 et 24.');
      return;
    }
    if (finalCarat <= 0 || finalPurityThousandths <= 0) {
      setErrorMsg('Veuillez saisir le carat (1 à 24) ou le poids dans l’eau.');
      return;
    }
    if (isInsufficientStock && !allowNegativeStock) {
      setErrorMsg(t(lang, 'insufficientStockWarn'));
      return;
    }
    const trimmedInputName = clientName.trim();
    if (!payFull && !trimmedInputName) {
      setErrorMsg('Entrez le nom du client pour un paiement partiel / crédit.');
      return;
    }
    const trimmedName = trimmedInputName || 'Client comptoir';
    const matchedClient = clients.find(
      (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const effectiveGrossGrams = useExactPrefillTotal
      ? prefill!.grossGrams
      : useExactEditingTotal
      ? editingTx!.grossWeightGrams
      : calc.weightGrams;
    const effectiveLossPercent = useExactPrefillTotal
      ? prefill!.lossPercent
      : useExactEditingTotal
      ? editingTx!.lossPercent
      : lossNum;

    const originalTotalAmount =
      currency === 'XOF'
        ? finalTotalXof
        : Number((finalTotalXof / activeExchangeRateToXof).toFixed(2));
    const originalPaidAmount =
      currency === 'XOF'
        ? paidNum
        : Number((paidNum / activeExchangeRateToXof).toFixed(2));

    const parsed = TransactionInputSchema.safeParse({
      type,
      clientId: matchedClient?.id,
      clientName: trimmedName,
      goldForm,
      grossWeightGrams: effectiveGrossGrams,
      purityThousandths: finalPurityThousandths,
      lossPercent: effectiveLossPercent,
      unitPriceXof: priceNum,
      totalXof: finalTotalXof,
      paidXof: paidNum,
      paymentMethod,
      currency,
      exchangeRateToXof: activeExchangeRateToXof,
      originalTotalAmount,
      originalPaidAmount,
      advanceDeductedXof: activeAdvanceDeductedXof,
      txDate: editingTx ? editingTx.txDate : new Date().toISOString(),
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
      grossWeightGrams: effectiveGrossGrams,
      waterWeightGrams: useExactPrefillTotal
        ? prefill!.waterGrams
        : useExactEditingTotal
        ? editingTx!.waterWeightGrams
        : waterNum > 0
        ? waterNum
        : undefined,
      density: useExactPrefillTotal
        ? prefill!.density
        : useExactEditingTotal
        ? editingTx!.density
        : calc.density > 0
        ? Number(calc.density.toFixed(4))
        : undefined,
      carat: Number(finalCarat.toFixed(2)),
      purityThousandths: finalPurityThousandths,
      pureWeightGrams: useExactPrefillTotal
        ? prefill!.grossGrams * (finalCarat / 24)
        : useExactEditingTotal
        ? editingTx!.pureWeightGrams
        : calc.weightGrams * (finalCarat / 24),
      lossPercent: effectiveLossPercent,
      netPureWeightGrams: finalPureGrams,
      unitPriceXof: priceNum,
      totalXof: finalTotalXof,
      paidXof: paidNum,
      remainingXof: remaining,
      paymentMethod,
      currency,
      exchangeRateToXof: activeExchangeRateToXof,
      originalTotalAmount,
      originalPaidAmount,
      advanceDeductedXof: activeAdvanceDeductedXof > 0 ? activeAdvanceDeductedXof : undefined,
      txDate: editingTx ? editingTx.txDate : new Date().toISOString(),
      notes: notes.trim() || undefined,
      photoDataUrl,
    };

    const tx = editingTx
      ? updateTransaction(editingTx.id, txPayload)
      : createTransaction(txPayload);

    if (!tx) {
      setErrorMsg('Modification refusée : rôle autorisé requis ou opération annulée.');
      return;
    }

    closeModal();
    triggerDirectPrint(tx);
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
          className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4 space-y-3.5"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-medium text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Switch between Sell and Buy when creating */}
          {!editingTx && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setType('sell')}
                className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  type === 'sell'
                    ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Vente d&apos;or
              </button>
              <button
                type="button"
                onClick={() => setType('buy')}
                className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  type === 'buy'
                    ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Achat d&apos;or
              </button>
            </div>
          )}

          {/* Client / Buyer Input + Quick Pickers */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {type === 'sell' ? t(lang, 'clientOrBuyer') : t(lang, 'supplierOrMiner')}
              </label>
              <button
                type="button"
                onClick={() => setClientName('Client comptoir')}
                className="text-xs font-bold text-amber-800 dark:text-amber-400 underline whitespace-nowrap"
              >
                Client comptoir
              </button>
            </div>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={
                type === 'sell'
                  ? 'Nom (ou vide = Client comptoir)'
                  : 'Nom (ou vide = Client comptoir)'
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-950 dark:text-white"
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
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {suggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClientName(c.name)}
                      className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-600 transition-colors"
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
                    className={`min-h-[38px] px-1.5 rounded-xl border text-xs font-semibold truncate ${
                      goldForm === f
                        ? 'border-amber-700 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-300 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {labelGoldForm(f, lang)}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prix 24K (FCFA / g)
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
                    placeholder="Ex : 45000"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Poids pesé (g)
                    </label>
                    {(scaleCapabilities.serial || scaleCapabilities.bluetooth) &&
                      (scaleConnected ? (
                        <button
                          type="button"
                          onClick={() => void handleDisconnectScale()}
                          className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 underline"
                        >
                          Déconnecter
                        </button>
                      ) : (
                        <span className="flex items-center gap-1">
                          {scaleCapabilities.serial && (
                            <button
                              type="button"
                              onClick={() => void handleConnectScale('serial')}
                              title={t(lang, 'scaleConnectUsb')}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                            >
                              <Usb className="w-3 h-3" />
                            </button>
                          )}
                          {scaleCapabilities.bluetooth && (
                            <button
                              type="button"
                              onClick={() => void handleConnectScale('ble')}
                              title={t(lang, 'scaleConnectBle')}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400"
                            >
                              <Bluetooth className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                  </div>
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
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                  {scaleStatus && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                      {scaleStatus}
                    </p>
                  )}
                </div>
              </div>

              {/* Purity: Known Carat OR Water Weight */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pureté
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => {
                        setGoldFieldsEdited(true);
                        setCaratManuallyEdited(true);
                        setPurityMode('carat');
                      }}
                      className={`min-h-[30px] px-2.5 rounded-md text-xs font-bold flex items-center gap-1 ${
                        purityMode === 'carat'
                          ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Scale className="w-3 h-3" />
                      <span>Par carat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGoldFieldsEdited(true);
                        setCaratManuallyEdited(false);
                        setPurityMode('water');
                      }}
                      className={`min-h-[30px] px-2.5 rounded-md text-xs font-bold flex items-center gap-1 ${
                        purityMode === 'water'
                          ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Droplets className="w-3 h-3" />
                      <span>Dans l&apos;eau</span>
                    </button>
                  </div>
                </div>

                {purityMode === 'carat' ? (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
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
                              onClick={() => {
                                setGoldFieldsEdited(true);
                                setCaratManuallyEdited(true);
                                setCaratInput(String(c));
                              }}
                              className={`min-h-[38px] rounded-xl border font-mono text-xs sm:text-sm font-bold ${
                                isSelected
                                  ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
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
                          step="any"
                          min="1"
                          max="24"
                          required
                          value={caratInput}
                          onChange={(e) => {
                            setGoldFieldsEdited(true);
                            setCaratManuallyEdited(true);
                            setCaratInput(e.target.value);
                          }}
                          placeholder="Carat exact (1–24)"
                          aria-label="Carat exact (1 à 24)"
                          className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                        />
                      </div>
                    </div>
                    {isCaratOutOfRange && (
                      <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                        Le carat doit être compris entre 1 et 24.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={waterWeight}
                      onChange={(e) => {
                        setGoldFieldsEdited(true);
                        setCaratManuallyEdited(false);
                        setWaterWeight(e.target.value);
                      }}
                      placeholder="Poids dans l'eau (g)"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                    />
                    <div className="min-h-[42px] px-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs font-mono font-bold text-amber-800 dark:text-amber-300">
                      <span>Carat :</span>
                      <span>
                        {calc.density > 0 ? `${calc.carat.toFixed(1).replace('.', ',')} K` : '—'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Instant Summary Bar */}
          <div className="p-3.5 rounded-xl bg-slate-950 text-white space-y-2">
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
                      Tarif {type === 'sell' ? 'vente' : 'achat'} du jour :{' '}
                      {formatXof(targetShopRate)}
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

          {/* 1-Tap Currency, Payment Method & Settlement */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t(lang, 'currencyLabel')}
              </span>
              <div className="flex items-center gap-1">
                {(['XOF', 'USD', 'EUR'] as CurrencyCode[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`min-h-[30px] px-2.5 rounded-lg border text-xs font-bold ${
                      currency === cur
                        ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cur === 'XOF' ? 'FCFA' : cur}
                  </button>
                ))}
              </div>
            </div>

            {currency !== 'XOF' && finalTotalXof > 0 && (
              <p className="text-xs font-mono font-semibold text-amber-800 dark:text-amber-300 text-right">
                Équivalent : {formatCurrency(finalTotalXof / activeExchangeRateToXof, currency)} (1{' '}
                {currency} = {Math.round(activeExchangeRateToXof)} FCFA)
              </p>
            )}

            {availableAdvanceXof > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-950 dark:text-amber-200">
                    Avance terrain disponible : {formatXof(availableAdvanceXof)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeductAdvance((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-xs ${
                      deductAdvance
                        ? 'bg-amber-700 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'border border-amber-400 text-amber-900 dark:text-amber-300 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {deductAdvance ? 'Avance déduite ✓' : t(lang, 'advanceDeductBtn')}
                  </button>
                </div>
                {deductAdvance && finalTotalXof > 0 && (
                  <p className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                    Espèces à payer au comptoir :{' '}
                    {formatXof(Math.max(0, paidNum - activeAdvanceDeductedXof))}
                  </p>
                )}
              </div>
            )}

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mode de paiement
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold truncate ${
                      paymentMethod === m
                        ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {labelPaymentMethod(m, lang)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Paiement
                </label>
                <button
                  type="button"
                  onClick={() => setPayFull(!payFull)}
                  className="text-xs font-bold text-amber-800 dark:text-amber-400 underline"
                >
                  {payFull ? 'Vendre/payer à crédit ?' : 'Tout solder'}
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
                  max={Math.max(0, Math.round(finalTotalXof - activeAdvanceDeductedXof))}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  placeholder={
                    activeAdvanceDeductedXof > 0
                      ? 'Espèces en plus de l’avance (FCFA)...'
                      : "Montant payé aujourd'hui..."
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                />
              )}
            </div>
          </div>

          {/* Collapsible Extra Options (Loss, Notes, Photo) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowExtraOptions(!showExtraOptions)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              {showExtraOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>Options (perte à la fonte, remarque, photo)</span>
            </button>

            {showExtraOptions && (
              <div className="mt-2.5 space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                {showGoldFields && (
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
              disabled={(isInsufficientStock && !allowNegativeStock) || isCaratOutOfRange}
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
