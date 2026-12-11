import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Camera,
  Check,
  Eraser,
  FileDown,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Trash2,
  Unplug,
  Usb,
  X,
} from 'lucide-react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { useAppStore } from '../../store/useAppStore';
import type {
  ConverterSnapshot,
  CurrencyCode,
  GoldForm,
  GoldTransaction,
  GoldUnit,
  PaymentMethod,
  TransactionType,
  WeighingLotRow,
} from '../../types/domain';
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
import { generateProformaPdf, generateReceiptPdf } from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';
import {
  connectBleScale,
  connectUsbScale,
  isWebBluetoothSupported,
  isWebSerialSupported,
  type ScaleConnectionHandle,
} from '../../utils/scaleReader';
import {
  compressImageFile,
  evaluatePartialPayment,
  generateSafeId,
  parseLocaleNumber,
  TransactionInputSchema,
} from '../../utils/validation';

const UNIT_OPTIONS: { id: GoldUnit; label: string }[] = [
  { id: 'g', label: 'g' },
  { id: 'kg', label: 'kg' },
  { id: 'oz', label: 'oz' },
  { id: 'tola', label: 'Tola' },
  { id: 'mithqal', label: 'Mithqal' },
];

export function CalculatorView() {
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const transactions = useAppStore((s) => s.transactions);
  const stockMovements = useAppStore((s) => s.stockMovements);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const weighingRows = useAppStore((s) => s.weighingRows);
  const addWeighingRow = useAppStore((s) => s.addWeighingRow);
  const updateWeighingRow = useAppStore((s) => s.updateWeighingRow);
  const removeWeighingRow = useAppStore((s) => s.removeWeighingRow);
  const clearWeighingRows = useAppStore((s) => s.clearWeighingRows);
  const createTransaction = useAppStore((s) => s.createTransaction);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);
  const updateDailyRates = useAppStore((s) => s.updateDailyRates);
  const calculatorLaunchMode = useAppStore((s) => s.calculatorLaunchMode);
  const setCalculatorLaunchMode = useAppStore((s) => s.setCalculatorLaunchMode);

  const canEditRates = hasPermission(role, 'canEditRates');

  const [mode, setMode] = useState<TransactionType>('sell');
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
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [lotPhotoDataUrl, setLotPhotoDataUrl] = useState<string | undefined>(undefined);
  const [lotPhotoError, setLotPhotoError] = useState<string | null>(null);
  const [scaleHandle, setScaleHandle] = useState<ScaleConnectionHandle | null>(null);
  const [scaleStatusError, setScaleStatusError] = useState<string | null>(null);
  const scaleHandleRef = useRef<ScaleConnectionHandle | null>(null);

  // Direct finalization state (no intermediate modal required)
  const [clientName, setClientName] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [currency, setCurrency] = useState<CurrencyCode>('XOF');
  const [deductAdvance, setDeductAdvance] = useState<boolean>(false);
  const [payFull, setPayFull] = useState<boolean>(true);
  const [paidInput, setPaidInput] = useState<string>('');
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedTx, setLastSavedTx] = useState<GoldTransaction | null>(null);
  const [rateSavedFeedback, setRateSavedFeedback] = useState<boolean>(false);

  const [showBareme, setShowBareme] = useState<boolean>(false);
  const [baremeRange, setBaremeRange] = useState<'low' | 'high'>('low');
  const [addedFeedback, setAddedFeedback] = useState<boolean>(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    scaleHandleRef.current = scaleHandle;
  }, [scaleHandle]);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
      if (rateTimerRef.current) clearTimeout(rateTimerRef.current);
      void scaleHandleRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!calculatorLaunchMode) return;
    setMode(calculatorLaunchMode);
    baseEditedRef.current = false;
    setCalculatorLaunchMode(null);
  }, [calculatorLaunchMode, setCalculatorLaunchMode]);

  useEffect(() => {
    if (!baseEditedRef.current) {
      setBaseInput('');
    }
  }, [mode]);

  const handleModeSwitch = (nextMode: TransactionType) => {
    setMode(nextMode);
    baseEditedRef.current = false;
    setBaseInput('');
    setSaveError(null);
    setAllowNegativeStock(false);
  };

  const parsedBase = parseLocaleNumber(baseInput);
  const baseVal = Number.isFinite(parsedBase) ? parsedBase : 0;
  const parsedRawWeight = parseLocaleNumber(weightInput);
  const rawWeightVal = Number.isFinite(parsedRawWeight) ? parsedRawWeight : 0;
  const weightValGrams = convertWeightToGrams(rawWeightVal, unit);
  const parsedWater = waterInput.trim() !== '' ? parseLocaleNumber(waterInput) : 0;
  const waterVal = Number.isFinite(parsedWater) ? parsedWater : 0;
  const manualCaratVal =
    manualCaratInput.trim() !== '' ? parseLocaleNumber(manualCaratInput) : null;
  const isCaratOutOfRange =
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

  const tableTotalWeight = weighingRows.reduce((s, r) => s + r.weightGrams, 0);
  const tableTotalAmount = weighingRows.reduce((s, r) => s + r.totalXof, 0);

  const isMultiLotReadyOnly =
    weighingRows.length > 0 && (rawWeightVal <= 0 || calc.carat <= 0);
  const multiLotAgg = useMemo(
    () => (weighingRows.length > 0 ? aggregateWeighingLots(weighingRows, baseVal) : null),
    [weighingRows, baseVal]
  );

  const activeTotalXof = isMultiLotReadyOnly && multiLotAgg ? multiLotAgg.totalAmountXof : calc.totalXof;
  const animatedTotalXof = useAnimatedNumber(Math.round(activeTotalXof), 260);
  const activePureGrams = isMultiLotReadyOnly && multiLotAgg ? multiLotAgg.totalNetPureGrams : calc.pureGrams;
  const activeGoldForm =
    isMultiLotReadyOnly && weighingRows[0]?.goldForm ? weighingRows[0].goldForm : goldForm;

  const availablePureForForm = useMemo(
    () =>
      stockMovements
        .filter((m) => m.goldForm === activeGoldForm)
        .reduce((s, m) => s + m.pureDeltaGrams, 0),
    [stockMovements, activeGoldForm]
  );
  const isInsufficientStock =
    mode === 'sell' && activePureGrams > 0 && activePureGrams > availablePureForForm + 0.001;

  const matchedClientObj = useMemo(() => {
    const clean = clientName.trim().toLowerCase();
    if (!clean) return null;
    return clients.find((c) => c.name.trim().toLowerCase() === clean) ?? null;
  }, [clients, clientName]);

  const availableAdvanceXof =
    mode === 'buy' && matchedClientObj && matchedClientObj.balanceXof > 0
      ? matchedClientObj.balanceXof
      : 0;
  const activeAdvanceDeductedXof =
    deductAdvance && availableAdvanceXof > 0
      ? Math.min(availableAdvanceXof, Math.round(activeTotalXof))
      : 0;

  const paymentEval = evaluatePartialPayment({
    payFull,
    totalXof: activeTotalXof,
    paidInput,
    advanceDeductedXof: activeAdvanceDeductedXof,
  });
  const paidNum = paymentEval.totalPaidXof;
  const remaining = paymentEval.remainingXof;
  const isPaidOverTotal = paymentEval.exceedsTotal;
  const isPaidInvalid = paymentEval.isNegativeOrInvalid;

  const activeExchangeRateToXof =
    currency === 'USD'
      ? shop.usdToXof || 608
      : currency === 'EUR'
      ? shop.eurToXof || 655.957
      : 1;

  const handleClearAll = () => {
    baseEditedRef.current = false;
    setBaseInput('');
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setLossInput('');
    setEditingRowId(null);
    setLotPhotoDataUrl(undefined);
    setLotPhotoError(null);
    setClientName('');
    setClientPhone('');
    setDeductAdvance(false);
    setPayFull(true);
    setPaidInput('');
    setAllowNegativeStock(false);
    setSaveError(null);
  };

  const resetAfterLotSave = (clearMultiLots: boolean) => {
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setLossInput('');
    setEditingRowId(null);
    setLotPhotoDataUrl(undefined);
    setLotPhotoError(null);
    setClientName('');
    setClientPhone('');
    setDeductAdvance(false);
    setPayFull(true);
    setPaidInput('');
    setAllowNegativeStock(false);
    setSaveError(null);
    if (clearMultiLots) {
      clearWeighingRows();
    }
  };

  const handleSaveAsTodayRate = () => {
    if (!canEditRates || baseVal <= 0) return;
    updateDailyRates({
      buyPrice24kXof: mode === 'buy' ? baseVal : shop.buyPrice24kXof,
      sellPrice24kXof: mode === 'sell' ? baseVal : shop.sellPrice24kXof,
      worldGoldUsdOz: shop.worldGoldUsdOz,
      usdToXof: shop.usdToXof,
      eurToXof: shop.eurToXof,
      marginPercent: shop.marginPercent,
      alertThresholdXof: shop.alertThresholdXof,
    });
    setRateSavedFeedback(true);
    if (rateTimerRef.current) clearTimeout(rateTimerRef.current);
    rateTimerRef.current = setTimeout(() => setRateSavedFeedback(false), 1800);
  };

  const handleConnectScale = async (target: 'usb' | 'bluetooth') => {
    setScaleStatusError(null);
    if (target === 'usb' && !isWebSerialSupported()) {
      setScaleStatusError(t(lang, 'scaleUnsupportedHint'));
      return;
    }
    if (target === 'bluetooth' && !isWebBluetoothSupported()) {
      setScaleStatusError(t(lang, 'scaleUnsupportedHint'));
      return;
    }
    try {
      await scaleHandle?.disconnect();
      const callbacks = {
        onWeightGrams: (grams: number) => {
          setUnit('g');
          setWeightInput(String(grams));
        },
        onDisconnect: () => {
          setScaleHandle(null);
        },
        onError: (msg: string) => {
          setScaleStatusError(msg);
        },
      };
      const handle =
        target === 'usb'
          ? await connectUsbScale(callbacks)
          : await connectBleScale(callbacks);
      setScaleHandle(handle);
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        return;
      }
      setScaleStatusError(
        err instanceof Error ? err.message : t(lang, 'scaleUnsupportedHint')
      );
    }
  };

  const handleDisconnectScale = async () => {
    await scaleHandle?.disconnect();
    setScaleHandle(null);
  };

  const handleLotPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLotPhotoError(null);
    try {
      const compressed = await compressImageFile(file, 640);
      if (compressed.length > 340000) {
        const smaller = await compressImageFile(file, 420);
        setLotPhotoDataUrl(smaller);
      } else {
        setLotPhotoDataUrl(compressed);
      }
    } catch {
      setLotPhotoError('Impossible de charger cette photo.');
    }
  };

  const handleStartEditRow = (row: WeighingLotRow) => {
    baseEditedRef.current = true;
    setBaseInput(String(row.base24kXof));
    setUnit('g');
    setWeightInput(String(row.weightGrams));
    if (row.waterGrams > 0) {
      setWaterInput(String(row.waterGrams));
      setManualCaratInput('');
    } else {
      setWaterInput('');
      setManualCaratInput(String(row.carat));
    }
    setGoldForm(row.goldForm || 'nuggets');
    setLossInput(row.lossPercent ? String(row.lossPercent) : '');
    setEditingRowId(row.id);
    setSaveError(null);
  };

  const handleCancelEditRow = () => {
    setEditingRowId(null);
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setLossInput('');
  };

  const handleAddToTable = () => {
    if (calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0 || isCaratOutOfRange) return;
    if (editingRowId) {
      updateWeighingRow(editingRowId, {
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
      setEditingRowId(null);
    } else {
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
    }
    // Clear lot weight/purity immediately so the user can weigh Lot N+1 right away
    setWeightInput('');
    setWaterInput('');
    setManualCaratInput('');
    setSaveError(null);
    setAddedFeedback(true);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setAddedFeedback(false), 1200);
  };

  const commitTransactionFromSnapshot = (snap: ConverterSnapshot, clearMultiLots: boolean) => {
    setSaveError(null);
    const trimmedInputName = clientName.trim();
    if (!payFull && !trimmedInputName) {
      setSaveError('Entrez le nom du client pour enregistrer un paiement partiel / crédit.');
      return;
    }
    const effectiveName = trimmedInputName || 'Client comptoir';
    const matchedClient = clients.find(
      (c) => c.name.toLowerCase() === effectiveName.toLowerCase()
    );

    const effectiveTotal = Math.round(snap.totalXof);
    const advanceDeductedXof =
      mode === 'buy' && deductAdvance && matchedClient && matchedClient.balanceXof > 0
        ? Math.min(matchedClient.balanceXof, effectiveTotal)
        : 0;
    const submitPaymentEval = evaluatePartialPayment({
      payFull,
      totalXof: effectiveTotal,
      paidInput,
      advanceDeductedXof,
    });

    if (!submitPaymentEval.valid) {
      setSaveError(
        submitPaymentEval.errorMessage || 'Le montant payé ne peut pas dépasser le montant total.'
      );
      return;
    }
    const effectivePaid = submitPaymentEval.totalPaidXof;

    if (mode === 'sell' && snap.netPureGrams > availablePureForForm + 0.001 && !allowNegativeStock) {
      setSaveError(t(lang, 'insufficientStockWarn'));
      return;
    }

    const originalTotalAmount =
      currency === 'XOF'
        ? effectiveTotal
        : Number((effectiveTotal / activeExchangeRateToXof).toFixed(2));
    const originalPaidAmount =
      currency === 'XOF'
        ? effectivePaid
        : Number((effectivePaid / activeExchangeRateToXof).toFixed(2));

    const parsed = TransactionInputSchema.safeParse({
      type: mode,
      clientId: matchedClient?.id,
      clientName: effectiveName,
      goldForm: snap.goldForm || goldForm,
      grossWeightGrams: snap.grossGrams,
      purityThousandths: snap.purityThousandths,
      lossPercent: snap.lossPercent,
      unitPriceXof: snap.pricePerGram24kXof,
      totalXof: effectiveTotal,
      paidXof: effectivePaid,
      paymentMethod,
      currency,
      exchangeRateToXof: activeExchangeRateToXof,
      originalTotalAmount,
      originalPaidAmount,
      advanceDeductedXof,
      txDate: new Date().toISOString(),
      notes: snap.notesHint,
      photoDataUrl: lotPhotoDataUrl,
    });

    if (!parsed.success) {
      setSaveError(parsed.error.issues[0]?.message || 'Vérifiez les champs saisis.');
      return;
    }

    const snapCarat = snap.carat ?? (snap.purityThousandths / 1000) * 24;
    const tx = createTransaction({
      type: mode,
      clientId: matchedClient?.id,
      clientName: effectiveName,
      clientPhone:
        effectiveName.toLowerCase() !== 'client comptoir'
          ? clientPhone.trim() || undefined
          : undefined,
      goldForm: snap.goldForm || goldForm,
      grossWeightGrams: snap.grossGrams,
      waterWeightGrams: snap.waterGrams,
      density: snap.density,
      carat: Number(snapCarat.toFixed(2)),
      purityThousandths: snap.purityThousandths,
      pureWeightGrams: snap.grossGrams * (snapCarat / 24),
      lossPercent: snap.lossPercent,
      netPureWeightGrams: snap.netPureGrams,
      unitPriceXof: snap.pricePerGram24kXof,
      totalXof: effectiveTotal,
      paidXof: effectivePaid,
      remainingXof: Math.max(0, effectiveTotal - effectivePaid),
      paymentMethod,
      currency,
      exchangeRateToXof: activeExchangeRateToXof,
      originalTotalAmount,
      originalPaidAmount,
      advanceDeductedXof: advanceDeductedXof > 0 ? advanceDeductedXof : undefined,
      txDate: new Date().toISOString(),
      notes: snap.notesHint,
      photoDataUrl: lotPhotoDataUrl,
    });

    setLastSavedTx(tx);
    resetAfterLotSave(clearMultiLots);
    triggerDirectPrint(tx);
  };

  const handleSaveDirect = () => {
    if (isMultiLotReadyOnly) {
      handleSaveAllTableDirect();
      return;
    }
    if (calc.weightGrams <= 0 || baseVal <= 0 || calc.carat <= 0 || isCaratOutOfRange) return;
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
    commitTransactionFromSnapshot(snap, false);
  };

  const handleSaveAllTableDirect = () => {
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
    commitTransactionFromSnapshot(snap, true);
  };

  const clientQuery = clientName.trim().toLowerCase();
  const exactClientMatch = clients.some((c) => c.name.toLowerCase() === clientQuery);
  const preferredKind = mode === 'sell' ? 'buyer' : 'seller';
  const clientSuggestions =
    !exactClientMatch && clients.length > 0
      ? [...clients]
          .sort((a, b) => {
            const aScore = a.kind === preferredKind || a.kind === 'both' ? 0 : 1;
            const bScore = b.kind === preferredKind || b.kind === 'both' ? 0 : 1;
            return aScore - bScore;
          })
          .filter(
            (c) =>
              !clientQuery ||
              c.name.toLowerCase().includes(clientQuery) ||
              (c.phone || '').includes(clientQuery)
          )
          .slice(0, 3)
      : [];

  const canSaveSingle =
    calc.weightGrams > 0 && baseVal > 0 && calc.carat > 0 && !isCaratOutOfRange;
  const canSaveAction = isMultiLotReadyOnly ? weighingRows.length > 0 : canSaveSingle;

  const handleExportProforma = () => {
    const lotsToExport: WeighingLotRow[] =
      isMultiLotReadyOnly || (weighingRows.length > 0 && !canSaveSingle)
        ? weighingRows
        : canSaveSingle
        ? [
            {
              id: 'proforma_single',
              label: 'Lot 1',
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
            },
          ]
        : [];
    if (lotsToExport.length === 0) return;
    generateProformaPdf({
      type: mode,
      clientName: clientName.trim() || undefined,
      lots: lotsToExport,
      shop,
      lang,
    });
  };

  const nextStepHint =
    isMultiLotReadyOnly
      ? `${weighingRows.length} lot${weighingRows.length > 1 ? 's' : ''} prêt${weighingRows.length > 1 ? 's' : ''} à valider ci-dessous.`
      : baseVal <= 0
      ? '1. Entrez le prix du 24K'
      : rawWeightVal <= 0
      ? '2. Entrez le poids pesé'
      : isCaratOutOfRange
      ? '3. Carat invalide (1 à 24)'
      : calc.carat <= 0
      ? "3. Entrez le poids dans l'eau ou choisissez le carat"
      : null;

  const visibleLastSavedTx =
    lastSavedTx && transactions.some((tx) => tx.id === lastSavedTx.id) ? lastSavedTx : null;

  return (
    <div className="space-y-3">
      {visibleLastSavedTx && (
        <div className="animate-pop-in px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
            <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              {visibleLastSavedTx.type === 'buy' ? 'Achat' : 'Vente'}{' '}
              {visibleLastSavedTx.receiptNumber} enregistré ·{' '}
              <span className="font-mono">{formatXof(visibleLastSavedTx.totalXof)}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerDirectPrint(visibleLastSavedTx)}
              className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Réimprimer
            </button>
            <button
              type="button"
              onClick={() => generateReceiptPdf(visibleLastSavedTx, shop, lang, 'a4')}
              className="min-h-[34px] px-2.5 rounded-lg border border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center gap-1"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        {/* Left: Direct 3-Step Weighing Form (no hidden accordions) */}
        <div className="md:col-span-7 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            {/* Operation Type + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('buy')}
                  className={`min-h-[36px] px-4 rounded-lg text-sm font-bold transition-all duration-150 active:scale-[0.96] whitespace-nowrap ${
                    mode === 'buy'
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Achat d&apos;or
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('sell')}
                  className={`min-h-[36px] px-4 rounded-lg text-sm font-bold transition-all duration-150 active:scale-[0.96] whitespace-nowrap ${
                    mode === 'sell'
                      ? 'bg-indigo-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Vente d&apos;or
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearAll}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-indigo-50/70 hover:text-indigo-700 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
              >
                <Eraser className="w-4 h-4" />
                <span>{t(lang, 'clear')}</span>
              </button>
            </div>

            {/* Direct Gold Form + Optional Loss % (1-tap, no Options accordion needed) */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="w-full sm:flex-1 grid grid-cols-4 gap-1.5">
                {(['nuggets', 'powder', 'ingot', 'jewelry'] as GoldForm[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setGoldForm(f)}
                    className={`min-h-[38px] px-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.96] ${
                      goldForm === f
                        ? 'border-amber-400 bg-amber-50 text-amber-900 ring-1 ring-amber-400/50 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-300 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {labelGoldForm(f, lang)}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
                <label
                  htmlFor="calc-loss-input"
                  className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Perte %
                </label>
                <input
                  id="calc-loss-input"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  max="50"
                  value={lossInput}
                  onChange={(e) => setLossInput(e.target.value)}
                  placeholder="0"
                  className="w-16 min-h-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 font-mono text-xs sm:text-sm font-bold text-center text-slate-950 dark:text-white"
                />
              </div>
            </div>

            {/* Step 1 & Step 2: Price 24K + Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col">
                <div className="min-h-[28px] flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="calc-base-input"
                    className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    1. Prix 24K (FCFA/g)
                  </label>
                  {savedModeRate > 0 && baseVal !== savedModeRate ? (
                    <button
                      type="button"
                      onClick={() => {
                        baseEditedRef.current = true;
                        setBaseInput(String(savedModeRate));
                      }}
                      className="text-xs font-bold text-indigo-700 dark:text-amber-400 underline whitespace-nowrap shrink-0"
                    >
                      Tarif : {Math.round(savedModeRate).toLocaleString('fr-FR')} F
                    </button>
                  ) : (
                    canEditRates &&
                    baseVal > 0 &&
                    baseVal !== savedModeRate && (
                      <button
                        type="button"
                        onClick={handleSaveAsTodayRate}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-400 underline whitespace-nowrap shrink-0"
                      >
                        {rateSavedFeedback ? 'Tarif mémorisé' : 'Fixer tarif jour'}
                      </button>
                    )
                  )}
                </div>
                <input
                  id="calc-base-input"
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
                  className="mt-auto w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-slate-50/70 dark:bg-slate-800/80 font-mono text-base font-bold text-slate-950 dark:text-white tabular-nums transition-colors"
                />
              </div>

              <div className="flex flex-col">
                <div className="min-h-[28px] flex items-center justify-between gap-1.5 mb-1.5">
                  <label
                    htmlFor="calc-weight-input"
                    className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    2. Poids pesé
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    {scaleHandle ? (
                      <button
                        type="button"
                        onClick={() => void handleDisconnectScale()}
                        title={`${t(lang, 'scaleDisconnect')} (${scaleHandle.deviceName})`}
                        className="min-h-[28px] px-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Unplug className="w-3 h-3 shrink-0" />
                        <span className="max-w-[78px] truncate">{scaleHandle.deviceName}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleConnectScale('usb')}
                          title={t(lang, 'scaleConnectUsb')}
                          aria-label={t(lang, 'scaleConnectUsb')}
                          className="min-h-[28px] px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Usb className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
                          <span className="hidden sm:inline">USB</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConnectScale('bluetooth')}
                          title={t(lang, 'scaleConnectBle')}
                          aria-label={t(lang, 'scaleConnectBle')}
                          className="min-h-[28px] px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Bluetooth className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
                          <span className="hidden sm:inline">BLE</span>
                        </button>
                      </>
                    )}
                    <select
                      aria-label={t(lang, 'unitLabel')}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value as GoldUnit)}
                      className="min-h-[28px] text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <input
                  id="calc-weight-input"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder="0,00"
                  className="mt-auto w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-slate-50/70 dark:bg-slate-800/80 font-mono text-base font-bold text-slate-950 dark:text-white tabular-nums transition-colors"
                />
                {scaleStatusError && (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-1">
                    {scaleStatusError}
                  </p>
                )}
              </div>
            </div>

            {/* Direct Water Weighing Row right below Price 24K & Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col">
                <div className="min-h-[28px] flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="calc-water-input"
                    className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    Poids dans l&apos;eau (g)
                  </label>
                  <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    Optionnel
                  </span>
                </div>
                <input
                  id="calc-water-input"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={waterInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWaterInput(val);
                    if (val.trim() !== '') setManualCaratInput('');
                  }}
                  placeholder="Ex : 1,25"
                  className="mt-auto w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-slate-50/70 dark:bg-slate-800/80 font-mono text-base font-bold text-slate-950 dark:text-white tabular-nums transition-colors"
                />
              </div>

              <div className="flex flex-col">
                <div className="min-h-[28px] flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    Carat détecté
                  </span>
                  {calc.density > 0 ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setUseStandardDesignation(false)}
                        className={`min-h-[26px] px-2 rounded-md text-xs font-semibold whitespace-nowrap ${
                          !useStandardDesignation
                            ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Exact
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseStandardDesignation(true)}
                        className={`min-h-[26px] px-2 rounded-md text-xs font-semibold whitespace-nowrap ${
                          useStandardDesignation
                            ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Std ({calc.standardDesignation ? calc.standardDesignation.label : '—'})
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                      Densité auto
                    </span>
                  )}
                </div>
                <div
                  key={calc.density > 0 ? `ready-${calc.carat.toFixed(1)}` : 'idle'}
                  className={`mt-auto min-h-[44px] px-3.5 rounded-xl bg-gradient-to-r from-amber-50 to-amber-100/70 dark:from-amber-400/15 dark:to-amber-400/5 border border-amber-300/80 dark:border-amber-400/40 flex items-center justify-between gap-2 ${
                    calc.density > 0 ? 'animate-pop-in' : ''
                  }`}
                >
                  <span className="text-xs font-semibold text-amber-950 dark:text-amber-200 whitespace-nowrap">
                    {calc.density > 0
                      ? `Densité ${calc.density.toFixed(2).replace('.', ',')}`
                      : 'Mesure eau'}
                  </span>
                  <span className="font-mono text-sm sm:text-base font-bold text-amber-800 dark:text-amber-400 tabular-nums whitespace-nowrap">
                    {calc.density > 0
                      ? `${calc.carat.toFixed(1).replace('.', ',')} K`
                      : 'En attente…'}
                  </span>
                </div>
              </div>
            </div>

            {/* Step 3: Direct Carat Presets or Exact Carat Input */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  3. Ou choisissez le carat direct
                </span>
                <button
                  type="button"
                  onClick={() => setShowBareme(!showBareme)}
                  className="text-xs font-semibold text-indigo-700 dark:text-amber-400 underline whitespace-nowrap"
                >
                  {showBareme ? 'Masquer barème' : 'Barème 24–10K'}
                </button>
              </div>

              <div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <div className="sm:col-span-7 grid grid-cols-5 gap-1.5">
                    {[24, 22, 21, 18, 14].map((c) => {
                      const isSelected =
                        manualCaratInput.trim() !== '' &&
                        calc.carat > 0 &&
                        Math.abs(calc.carat - c) < 0.05;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setWaterInput('');
                            setManualCaratInput(String(c));
                          }}
                          className={`min-h-[42px] rounded-xl border font-mono text-sm font-bold transition-all duration-150 active:scale-[0.96] ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400 shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-amber-400 bg-slate-50/40 dark:bg-slate-800/40'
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
                      aria-label="Carat exact entre 1 et 24"
                      value={manualCaratInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setManualCaratInput(val);
                        if (val.trim() !== '') setWaterInput('');
                      }}
                      placeholder="Ex : 18,5 K"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-slate-50/70 dark:bg-slate-800/80 font-mono text-sm sm:text-base font-bold text-slate-950 dark:text-white tabular-nums transition-colors"
                    />
                  </div>
                </div>
                {isCaratOutOfRange && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                    Le carat doit être compris entre 1 et 24.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Multi-lot button right under the inputs */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {editingRowId
                ? `${t(lang, 'editLotRow')}…`
                : weighingRows.length > 0
                ? `${weighingRows.length} lot${weighingRows.length > 1 ? 's' : ''} en attente (${formatXof(tableTotalAmount)})`
                : 'Plusieurs lots pour un même client ?'}
            </span>
            <div className="flex items-center gap-1.5">
              {editingRowId && (
                <button
                  type="button"
                  onClick={handleCancelEditRow}
                  className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {t(lang, 'cancelLotEdit')}
                </button>
              )}
              <button
                type="button"
                onClick={handleAddToTable}
                disabled={!canSaveSingle}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {addedFeedback ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : editingRowId ? (
                  <Check className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {addedFeedback
                    ? t(lang, 'rowAdded')
                    : editingRowId
                    ? t(lang, 'updateLotRow')
                    : 'Ajouter au lot'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Result + Direct 1-Screen Validation (Zero Modal Va-et-Vient) */}
        <div className="hero-vault-glow md:col-span-5 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-[#0f1c3f] via-[#13234d] to-[#091128] border border-indigo-400/25 text-white flex flex-col justify-between gap-3 shadow-lg shadow-indigo-950/20">
          <div className="space-y-2.5">
            <div>
              <p className="text-xs font-medium text-indigo-200/80">
                {mode === 'buy' ? 'Montant à payer (Achat)' : 'Montant à encaisser (Vente)'}
              </p>
              <p className="text-3xl font-bold font-mono tracking-tight mt-0.5 text-white tabular-nums leading-tight">
                {Math.round(animatedTotalXof).toLocaleString('fr-FR')}
                <span className="text-base font-semibold text-amber-400 ml-2">FCFA</span>
              </p>
              <p className="text-xs font-mono text-indigo-200/70 tabular-nums mt-0.5">
                {nextStepHint ? (
                  <span className="font-sans text-amber-300 font-medium">{nextStepHint}</span>
                ) : (
                  <>
                    ≈ {formatCurrency(totalUsd, 'USD')} · {formatCurrency(totalEur, 'EUR')}
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 py-2 border-y border-white/10 text-xs">
              <div>
                <p className="text-slate-400">Carat</p>
                <p className="font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                  {isMultiLotReadyOnly && multiLotAgg
                    ? `${multiLotAgg.weightedCarat.toFixed(1).replace('.', ',')} K`
                    : calc.carat > 0
                    ? `${calc.carat.toFixed(1).replace('.', ',')} K`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Prix / g</p>
                <p className="font-mono font-bold text-emerald-400 tabular-nums mt-0.5">
                  {calc.unitPriceForCaratXof > 0
                    ? `${Math.round(calc.unitPriceForCaratXof).toLocaleString('fr-FR')}`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Or fin</p>
                <p className="font-mono font-bold text-white tabular-nums mt-0.5">
                  {formatGrams(activePureGrams, 2)}
                </p>
              </div>
            </div>

            {/* Direct Client & Payment on the same screen */}
            <div className="space-y-2 pt-0.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="calc-client-name"
                    className="text-xs font-semibold text-slate-300"
                  >
                    {mode === 'sell' ? t(lang, 'clientOrBuyer') : t(lang, 'supplierOrMiner')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setClientName('Client comptoir');
                      setClientPhone('');
                    }}
                    className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 underline"
                  >
                    Client comptoir
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="calc-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setSaveError(null);
                      setClientName(nextName);
                      const found = clients.find(
                        (c) => c.name.trim().toLowerCase() === nextName.trim().toLowerCase()
                      );
                      if (found) {
                        setClientPhone(found.phone || '');
                      }
                    }}
                    placeholder="Nom (ou comptoir)"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-white/15 bg-white/10 text-xs sm:text-sm font-semibold text-white placeholder:text-indigo-200/50 focus:border-amber-400 focus:outline-none"
                  />
                  <input
                    id="calc-client-phone"
                    type="tel"
                    inputMode="tel"
                    aria-label="Téléphone du client"
                    value={clientPhone}
                    onChange={(e) => {
                      setSaveError(null);
                      setClientPhone(e.target.value);
                    }}
                    placeholder="Tél : +223..."
                    className="w-full min-h-[38px] px-3 rounded-xl border border-white/15 bg-white/10 font-mono text-xs sm:text-sm font-semibold text-white placeholder:text-indigo-200/50 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                {clientSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {clientSuggestions.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setClientName(c.name);
                          setClientPhone(c.phone || '');
                        }}
                        className="min-h-[26px] px-2 rounded-lg border border-white/15 bg-white/10 text-[11px] font-medium text-indigo-100 hover:border-amber-400"
                      >
                        {c.name}{c.phone ? ` · ${c.phone}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Currency + Payment Method */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-indigo-200/80">
                  {t(lang, 'currencyLabel')}
                </span>
                <div className="flex items-center gap-1">
                  {(['XOF', 'USD', 'EUR'] as CurrencyCode[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`min-h-[26px] px-2 rounded-md text-[11px] font-bold transition-colors ${
                        currency === cur
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 border border-white/15 text-indigo-100 hover:border-white/30'
                      }`}
                    >
                      {cur === 'XOF' ? 'FCFA' : cur}
                    </button>
                  ))}
                </div>
              </div>

              {currency !== 'XOF' && activeTotalXof > 0 && (
                <p className="text-[11px] font-mono text-amber-300 text-right">
                  {formatCurrency(activeTotalXof / activeExchangeRateToXof, currency)} (1 {currency} ={' '}
                  {Math.round(activeExchangeRateToXof)} F)
                </p>
              )}

              {availableAdvanceXof > 0 && (
                <div className="p-2 rounded-xl bg-amber-400/15 border border-amber-400/40 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-200">
                      Avance terrain : {formatXof(availableAdvanceXof)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeductAdvance((v) => !v)}
                      className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                        deductAdvance
                          ? 'bg-amber-400 text-slate-950'
                          : 'border border-amber-400 text-amber-300'
                      }`}
                    >
                      {deductAdvance ? 'Déduite ✓' : t(lang, 'advanceDeductBtn')}
                    </button>
                  </div>
                  {deductAdvance && activeTotalXof > 0 && (
                    <p className="text-[11px] font-mono text-emerald-300">
                      Net à verser en caisse :{' '}
                      {formatXof(Math.max(0, paidNum - activeAdvanceDeductedXof))}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 gap-1">
                {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => {
                  const shortLabel =
                    m === 'cash'
                      ? 'Espèces'
                      : m === 'orange_money'
                      ? 'Orange'
                      : m === 'moov_money'
                      ? 'Moov'
                      : 'Banque';
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`min-h-[34px] px-1.5 rounded-lg border text-[11px] font-bold truncate transition-colors ${
                        paymentMethod === m
                          ? 'bg-amber-400 text-slate-950 border-amber-400'
                          : 'border-white/15 bg-white/10 text-indigo-100 hover:border-white/30'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSaveError(null);
                    setPayFull(!payFull);
                  }}
                  className="text-amber-400 hover:text-amber-300 font-semibold underline"
                >
                  {payFull ? 'Paiement partiel / crédit ?' : 'Tout solder'}
                </button>
                <span
                  className={`font-mono ${
                    isPaidOverTotal || isPaidInvalid
                      ? 'text-red-300 font-bold'
                      : 'text-slate-300'
                  }`}
                >
                  {payFull
                    ? 'Soldé'
                    : isPaidOverTotal
                    ? `Dépassement : +${formatXof(paymentEval.cashPaidXof - paymentEval.maxCashAllowedXof)}`
                    : isPaidInvalid
                    ? 'Montant invalide'
                    : `Reste dû : ${formatXof(remaining)}`}
                </span>
              </div>

              {!payFull && (
                <div>
                  <input
                    type="number"
                    min="0"
                    max={paymentEval.maxCashAllowedXof > 0 ? paymentEval.maxCashAllowedXof : undefined}
                    value={paidInput}
                    onChange={(e) => {
                      setSaveError(null);
                      setPaidInput(e.target.value);
                    }}
                    placeholder={
                      activeAdvanceDeductedXof > 0
                        ? 'Espèces en plus de l’avance (FCFA)'
                        : "Montant payé aujourd'hui (FCFA)"
                    }
                    className={`w-full min-h-[38px] px-3 rounded-xl border font-mono text-sm font-bold placeholder:text-indigo-200/50 focus:outline-none transition-colors ${
                      isPaidOverTotal || isPaidInvalid
                        ? 'border-red-400 bg-red-950/40 text-red-100 focus:border-red-300'
                        : 'border-white/15 bg-white/10 text-white focus:border-amber-400'
                    }`}
                  />
                  {(isPaidOverTotal || isPaidInvalid) && (
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-red-300">
                      <span>{paymentEval.errorMessage}</span>
                      {isPaidOverTotal && paymentEval.maxCashAllowedXof > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSaveError(null);
                            setPaidInput(String(paymentEval.maxCashAllowedXof));
                          }}
                          className="underline text-amber-300 hover:text-amber-200 shrink-0"
                        >
                          Mettre max
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {isInsufficientStock && (
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-700 space-y-1">
                <div className="flex items-start gap-1.5 text-xs font-semibold text-red-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>
                    Stock {labelGoldForm(activeGoldForm, lang)} insuffisant ({formatGrams(availablePureForForm)} disp.)
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs text-red-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowNegativeStock}
                    onChange={(e) => setAllowNegativeStock(e.target.checked)}
                    className="rounded border-red-400"
                  />
                  <span>{t(lang, 'confirmNegativeStock')}</span>
                </label>
              </div>
            )}

            {/* Lot Photo Attachment (Optional) */}
            <div className="pt-1 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                {lotPhotoDataUrl ? (
                  <img
                    src={lotPhotoDataUrl}
                    alt={t(lang, 'lotPhotoLabel')}
                    className="w-9 h-9 rounded-lg object-cover border border-amber-400/50 shrink-0"
                  />
                ) : (
                  <Camera className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-indigo-100 truncate">
                    {t(lang, 'lotPhotoLabel')}
                  </p>
                  {lotPhotoError && (
                    <p className="text-[10px] font-semibold text-red-300 truncate">{lotPhotoError}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <label className="min-h-[30px] px-2.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <span>{lotPhotoDataUrl ? t(lang, 'lotPhotoChange') : t(lang, 'lotPhotoAttach')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleLotPhotoUpload(e)}
                    className="hidden"
                  />
                </label>
                {lotPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLotPhotoDataUrl(undefined)}
                    title={t(lang, 'lotPhotoRemove')}
                    aria-label={t(lang, 'lotPhotoRemove')}
                    className="min-h-[30px] min-w-[30px] rounded-lg border border-red-400/40 bg-red-950/40 hover:bg-red-900/50 text-red-200 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {saveError && (
              <p className="text-xs font-bold text-red-300 bg-red-950/60 border border-red-800 rounded-lg px-2.5 py-1.5">
                {saveError}
              </p>
            )}
          </div>

          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={handleExportProforma}
              disabled={!canSaveAction}
              title={t(lang, 'proformaPdfBtn')}
              className="min-h-[44px] px-3 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 transition-colors shrink-0"
            >
              <FileDown className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{t(lang, 'proformaPdfBtn')}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveDirect}
              disabled={
                !canSaveAction ||
                isPaidOverTotal ||
                isPaidInvalid ||
                (isInsufficientStock && !allowNegativeStock)
              }
              className="btn-gold-shine flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 font-bold text-sm px-3 flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40 active:scale-[0.98] transition-all shadow-md shadow-amber-500/20"
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span>
                {isMultiLotReadyOnly
                  ? `Valider ${weighingRows.length} lot${weighingRows.length > 1 ? 's' : ''} & Imprimer`
                  : mode === 'buy'
                  ? 'Enregistrer achat & Imprimer'
                  : 'Enregistrer vente & Imprimer'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Exact Density -> Carat Barème (24K to 10K) */}
      {showBareme && (
        <div className="animate-page-enter bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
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
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  16 → 10 K
                </button>
                <button
                  type="button"
                  onClick={() => setBaremeRange('high')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    baremeRange === 'high'
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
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
                              setWaterInput('');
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
        <div className="animate-page-enter bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                Pesée multiple ({weighingRows.length} lot{weighingRows.length > 1 ? 's' : ''})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total groupé · utilisez le client et paiement ci-dessus puis validez.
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
                onClick={handleSaveAllTableDirect}
                disabled={isInsufficientStock && !allowNegativeStock}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap disabled:opacity-40"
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
                  <tr
                    key={row.id}
                    className={`whitespace-nowrap ${
                      editingRowId === row.id ? 'bg-amber-50/70 dark:bg-amber-950/30' : ''
                    }`}
                  >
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
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleStartEditRow(row)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-amber-400"
                          aria-label={t(lang, 'editLotRow')}
                          title={t(lang, 'editLotRow')}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRowId === row.id) setEditingRowId(null);
                            removeWeighingRow(row.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          aria-label="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
