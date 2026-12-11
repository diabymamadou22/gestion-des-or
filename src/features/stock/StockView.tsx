import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileDown,
  Flame,
  Lock,
  Minus,
  Package,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, SupplyCategory, SupplyStockItem } from '../../types/domain';
import { computeStockAlertSummary } from '../../utils/financeMath';
import { computeGoldStockDeltas, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelSupplyCategory, t } from '../../utils/i18n';
import { generateSmeltingVoucherPdf } from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';
import {
  parseLocaleNumber,
  SmeltingLotCompleteSchema,
  SmeltingLotCreateSchema,
  StockAdjustmentSchema,
  SupplyItemInputSchema,
} from '../../utils/validation';

const FORMS: GoldForm[] = ['nuggets', 'powder', 'ingot', 'jewelry'];
const CARAT_PRESETS = [24, 22, 21, 18] as const;
const SUPPLY_CATEGORIES: SupplyCategory[] = ['acid', 'scale', 'crucible', 'consumable', 'other'];

const DEFAULT_UNIT_BY_CATEGORY: Record<SupplyCategory, string> = {
  acid: 'flacons',
  scale: 'unités',
  crucible: 'pièces',
  consumable: 'paquets',
  other: 'unités',
};

const QUICK_SUPPLY_PRESETS: Array<{
  label: string;
  name: string;
  category: SupplyCategory;
  unit: string;
  minThreshold: string;
}> = [
  { label: 'Acide 18K', name: 'Acide nitrique 18K', category: 'acid', unit: 'flacons', minThreshold: '2' },
  { label: 'Acide 22K', name: 'Acide de test 22K', category: 'acid', unit: 'flacons', minThreshold: '2' },
  { label: 'Creuset', name: 'Creuset graphite', category: 'crucible', unit: 'pièces', minThreshold: '2' },
  { label: 'Sachets', name: 'Sachets de pesée', category: 'consumable', unit: 'paquets', minThreshold: '5' },
  { label: 'Balance', name: 'Balance de précision', category: 'scale', unit: 'unités', minThreshold: '1' },
];

export function StockView() {
  const stockMovements = useAppStore((s) => s.stockMovements);
  const supplyItems = useAppStore((s) => s.supplyItems);
  const smeltingLots = useAppStore((s) => s.smeltingLots);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addStockAdjustment = useAppStore((s) => s.addStockAdjustment);
  const deleteStockMovement = useAppStore((s) => s.deleteStockMovement);
  const createSmeltingLot = useAppStore((s) => s.createSmeltingLot);
  const completeSmeltingLot = useAppStore((s) => s.completeSmeltingLot);
  const deleteSmeltingLot = useAppStore((s) => s.deleteSmeltingLot);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const upsertSupplyItem = useAppStore((s) => s.upsertSupplyItem);
  const adjustSupplyQuantity = useAppStore((s) => s.adjustSupplyQuantity);
  const deleteSupplyItem = useAppStore((s) => s.deleteSupplyItem);

  const canAdjustStock = hasPermission(role, 'canAdjustStock');
  const canManageEquipment = hasPermission(role, 'canManageEquipment');
  const canAdjustSupplies = hasPermission(role, 'canAdjustSupplies');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');

  const [showAdjust, setShowAdjust] = useState(false);
  const [stockDirection, setStockDirection] = useState<'in' | 'out'>('in');
  const [stockCarat, setStockCarat] = useState('24');
  const [overridePure, setOverridePure] = useState(false);
  const [stockSavedToast, setStockSavedToast] = useState(false);
  const stockFormRef = useRef<HTMLFormElement | null>(null);
  const stockWeightRef = useRef<HTMLInputElement | null>(null);
  const stockToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState<Record<GoldForm, string>>({
    nuggets: String(shop.minStockThresholds?.nuggets ?? ''),
    powder: String(shop.minStockThresholds?.powder ?? ''),
    ingot: String(shop.minStockThresholds?.ingot ?? ''),
    jewelry: String(shop.minStockThresholds?.jewelry ?? ''),
  });
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [grossDelta, setGrossDelta] = useState('');
  const [pureDelta, setPureDelta] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Equipment / Materials state
  const [showSupplyForm, setShowSupplyForm] = useState(false);
  const [editingSupplyId, setEditingSupplyId] = useState<string | null>(null);
  const [supplyName, setSupplyName] = useState('');
  const [supplyCategory, setSupplyCategory] = useState<SupplyCategory>('acid');
  const [supplyQty, setSupplyQty] = useState('');
  const [supplyUnit, setSupplyUnit] = useState('flacons');
  const [supplyThreshold, setSupplyThreshold] = useState('');
  const [supplyError, setSupplyError] = useState<string | null>(null);
  const [confirmDeleteSupplyId, setConfirmDeleteSupplyId] = useState<string | null>(null);
  const supplyQtyRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (stockToastTimerRef.current) clearTimeout(stockToastTimerRef.current);
    };
  }, []);

  // Smelting batches state
  const [showSmeltForm, setShowSmeltForm] = useState(false);
  const [smeltSourceForm, setSmeltSourceForm] = useState<GoldForm>('powder');
  const [smeltTargetForm, setSmeltTargetForm] = useState<GoldForm>('ingot');
  const [smeltInputGross, setSmeltInputGross] = useState('');
  const [smeltEstPure, setSmeltEstPure] = useState('');
  const [smeltRefinery, setSmeltRefinery] = useState('');
  const [smeltNotes, setSmeltNotes] = useState('');
  const [smeltError, setSmeltError] = useState<string | null>(null);
  const [completingLotId, setCompletingLotId] = useState<string | null>(null);
  const [outputGross, setOutputGross] = useState('');
  const [outputCarat, setOutputCarat] = useState('22');
  const [smeltingCost, setSmeltingCost] = useState('');
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [confirmDeleteLotId, setConfirmDeleteLotId] = useState<string | null>(null);

  const alertSummary = useMemo(
    () =>
      computeStockAlertSummary({
        stockMovements,
        minStockThresholds: shop.minStockThresholds,
        supplyItems,
      }),
    [stockMovements, shop.minStockThresholds, supplyItems]
  );

  const totalGross = alertSummary.byForm.reduce((s, r) => s + r.grossGrams, 0);
  const totalPure = alertSummary.byForm.reduce((s, r) => s + r.pureGrams, 0);
  const totalValueXof = totalPure >= 0 ? Math.round(totalPure * shop.buyPrice24kXof) : 0;

  const animatedGross = useAnimatedNumber(totalGross, 260);
  const animatedPure = useAnimatedNumber(totalPure, 260);
  const animatedValue = useAnimatedNumber(totalValueXof, 260);

  const handleOpenThresholds = () => {
    setThresholdDraft({
      nuggets: shop.minStockThresholds?.nuggets ? String(shop.minStockThresholds.nuggets) : '',
      powder: shop.minStockThresholds?.powder ? String(shop.minStockThresholds.powder) : '',
      ingot: shop.minStockThresholds?.ingot ? String(shop.minStockThresholds.ingot) : '',
      jewelry: shop.minStockThresholds?.jewelry ? String(shop.minStockThresholds.jewelry) : '',
    });
    setShowThresholds(!showThresholds);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Partial<Record<GoldForm, number>> = {};
    FORMS.forEach((f) => {
      const val = parseLocaleNumber(thresholdDraft[f]);
      if (Number.isFinite(val) && val > 0) {
        next[f] = val;
      }
    });
    updateShopSettings({ minStockThresholds: next });
    setShowThresholds(false);
  };

  const parsedQuickGross = parseLocaleNumber(grossDelta);
  const parsedQuickCarat = parseLocaleNumber(stockCarat);
  const effectiveCarat =
    Number.isFinite(parsedQuickCarat) && parsedQuickCarat > 0 && parsedQuickCarat <= 24
      ? parsedQuickCarat
      : 24;
  const previewDeltas = useMemo(() => {
    if (!Number.isFinite(parsedQuickGross) || parsedQuickGross <= 0) {
      return { grossDeltaGrams: 0, pureDeltaGrams: 0 };
    }
    const customPure =
      overridePure && pureDelta.trim() !== '' ? parseLocaleNumber(pureDelta) : undefined;
    return computeGoldStockDeltas({
      direction: stockDirection,
      grossGrams: parsedQuickGross,
      carat: effectiveCarat,
      pureGramsOverride: Number.isFinite(customPure) ? customPure : undefined,
    });
  }, [parsedQuickGross, effectiveCarat, stockDirection, overridePure, pureDelta]);

  const openQuickStockForm = (targetForm?: GoldForm) => {
    if (!canAdjustStock) return;
    if (targetForm) setGoldForm(targetForm);
    setError(null);
    setShowAdjust(true);
    setTimeout(() => {
      stockFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      stockWeightRef.current?.focus();
    }, 30);
  };

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedGross = parseLocaleNumber(grossDelta);
    if (!Number.isFinite(parsedGross) || parsedGross === 0) {
      setError('Veuillez saisir un poids en grammes supérieur à 0.');
      return;
    }

    const effectiveDirection: 'in' | 'out' = parsedGross < 0 ? 'out' : stockDirection;
    const absGross = Math.abs(parsedGross);
    const parsedCarat = parseLocaleNumber(stockCarat);
    if (!Number.isFinite(parsedCarat) || parsedCarat <= 0 || parsedCarat > 24) {
      setError('Le carat doit être compris entre 1 et 24 K.');
      return;
    }

    let customPure: number | undefined;
    if (overridePure && pureDelta.trim() !== '') {
      const parsedPure = parseLocaleNumber(pureDelta);
      if (!Number.isFinite(parsedPure) || parsedPure < 0) {
        setError('Poids or pur invalide.');
        return;
      }
      customPure = Math.abs(parsedPure);
    }

    const { grossDeltaGrams, pureDeltaGrams } = computeGoldStockDeltas({
      direction: effectiveDirection,
      grossGrams: absGross,
      carat: parsedCarat,
      pureGramsOverride: customPure,
    });

    const autoReason =
      reason.trim() ||
      `${effectiveDirection === 'in' ? 'Entrée stock' : 'Sortie stock'} · ${labelGoldForm(
        goldForm,
        lang
      )} (${parsedCarat.toFixed(parsedCarat % 1 === 0 ? 0 : 1)}K)`;

    const parsed = StockAdjustmentSchema.safeParse({
      goldForm,
      movementType: 'adjustment',
      grossDeltaGrams,
      pureDeltaGrams,
      reason: autoReason,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addStockAdjustment(parsed.data);
    setGrossDelta('');
    setPureDelta('');
    setReason('');
    setOverridePure(false);
    setShowAdjust(false);
    setStockSavedToast(true);
    if (stockToastTimerRef.current) clearTimeout(stockToastTimerRef.current);
    stockToastTimerRef.current = setTimeout(() => setStockSavedToast(false), 2400);
  };

  const openAddSupplyForm = () => {
    setEditingSupplyId(null);
    setSupplyName('');
    setSupplyCategory('acid');
    setSupplyQty('');
    setSupplyUnit(DEFAULT_UNIT_BY_CATEGORY.acid);
    setSupplyThreshold('');
    setSupplyError(null);
    setShowSupplyForm((prev) => !prev || editingSupplyId !== null);
  };

  const openEditSupplyForm = (item: SupplyStockItem) => {
    setEditingSupplyId(item.id);
    setSupplyName(item.name);
    setSupplyCategory(item.category);
    setSupplyQty(String(item.quantity));
    setSupplyUnit(item.unit);
    setSupplyThreshold(String(item.minThreshold));
    setSupplyError(null);
    setShowSupplyForm(true);
  };

  const handleSelectSupplyCategory = (nextCat: SupplyCategory) => {
    const prevDefault = DEFAULT_UNIT_BY_CATEGORY[supplyCategory];
    setSupplyCategory(nextCat);
    if (!supplyUnit.trim() || supplyUnit === prevDefault) {
      setSupplyUnit(DEFAULT_UNIT_BY_CATEGORY[nextCat]);
    }
  };

  const applySupplyPreset = (preset: (typeof QUICK_SUPPLY_PRESETS)[number]) => {
    setSupplyName(preset.name);
    setSupplyCategory(preset.category);
    setSupplyUnit(preset.unit);
    setSupplyThreshold(preset.minThreshold);
    setSupplyError(null);
    setTimeout(() => supplyQtyRef.current?.focus(), 20);
  };

  const handleSaveSupply = (e: React.FormEvent) => {
    e.preventDefault();
    setSupplyError(null);
    const parsedQty = parseLocaleNumber(supplyQty);
    if (!Number.isFinite(parsedQty)) {
      setSupplyError('Quantité invalide.');
      return;
    }
    let thresholdNum = 0;
    if (supplyThreshold.trim() !== '') {
      const parsedThresh = parseLocaleNumber(supplyThreshold);
      if (!Number.isFinite(parsedThresh)) {
        setSupplyError('Seuil minimum invalide.');
        return;
      }
      thresholdNum = parsedThresh;
    }
    const parsed = SupplyItemInputSchema.safeParse({
      id: editingSupplyId || undefined,
      name: supplyName,
      category: supplyCategory,
      quantity: parsedQty,
      unit: supplyUnit,
      minThreshold: thresholdNum,
    });
    if (!parsed.success) {
      setSupplyError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    upsertSupplyItem(parsed.data);
    setShowSupplyForm(false);
    setEditingSupplyId(null);
  };

  const handleCreateSmeltingLot = (e: React.FormEvent) => {
    e.preventDefault();
    setSmeltError(null);
    const grossVal = parseLocaleNumber(smeltInputGross);
    const estPureVal =
      smeltEstPure.trim() === '' ? grossVal : parseLocaleNumber(smeltEstPure);
    const parsed = SmeltingLotCreateSchema.safeParse({
      sourceForm: smeltSourceForm,
      targetForm: smeltTargetForm,
      grossInputGrams: Number.isFinite(grossVal) ? grossVal : 0,
      estimatedPureGrams: Number.isFinite(estPureVal) ? estPureVal : -1,
      refineryName: smeltRefinery || undefined,
      notes: smeltNotes || undefined,
    });
    if (!parsed.success) {
      setSmeltError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    createSmeltingLot(parsed.data);
    setSmeltInputGross('');
    setSmeltEstPure('');
    setSmeltRefinery('');
    setSmeltNotes('');
    setShowSmeltForm(false);
  };

  const handleCompleteSmeltingLot = (e: React.FormEvent, lotId: string) => {
    e.preventDefault();
    setCompleteError(null);
    const outG = parseLocaleNumber(outputGross);
    const outK = parseLocaleNumber(outputCarat);
    const costVal = smeltingCost.trim() ? parseLocaleNumber(smeltingCost) : undefined;
    const parsed = SmeltingLotCompleteSchema.safeParse({
      outputGrossGrams: Number.isFinite(outG) ? outG : 0,
      outputCarat: Number.isFinite(outK) ? outK : 0,
      smeltingCostXof: costVal !== undefined && Number.isFinite(costVal) ? costVal : undefined,
      notes: completeNotes || undefined,
    });
    if (!parsed.success) {
      setCompleteError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    completeSmeltingLot(lotId, parsed.data);
    setCompletingLotId(null);
    setOutputGross('');
    setOutputCarat('22');
    setSmeltingCost('');
    setCompleteNotes('');
  };

  return (
    <div className="space-y-2">
      {/* Total Valuation Strip */}
      <div className="hero-vault-glow px-3.5 py-2.5 rounded-2xl bg-gradient-to-br from-[#0f1c3f] via-[#13234d] to-[#091128] border border-indigo-400/25 text-white grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 items-center shadow-md shadow-indigo-950/15">
        <div>
          <p className="text-[11px] leading-tight text-indigo-200/75">{t(lang, 'stockGross')}</p>
          <p
            className={`text-sm sm:text-base font-bold font-mono tabular-nums leading-tight mt-0.5 ${
              totalGross < -0.001 ? 'text-red-400' : 'text-white'
            }`}
          >
            {formatGrams(animatedGross)}
          </p>
        </div>
        <div>
          <p className="text-[11px] leading-tight text-indigo-200/75">{t(lang, 'stockPure24k')}</p>
          <p
            className={`text-sm sm:text-base font-bold font-mono tabular-nums leading-tight mt-0.5 ${
              totalPure < -0.001 ? 'text-red-400' : 'text-amber-400'
            }`}
          >
            {formatGrams(animatedPure)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-white/10 flex sm:block items-center justify-between">
          <p className="text-[11px] leading-tight text-indigo-200/75">{t(lang, 'estimatedValue')}</p>
          <p className="text-sm sm:text-base font-bold font-mono tabular-nums leading-tight text-emerald-400 sm:mt-0.5">
            {shop.buyPrice24kXof > 0
              ? totalPure < 0
                ? formatXof(0)
                : formatXof(Math.round(animatedValue))
              : t(lang, 'rate24kUndefined')}
          </p>
        </div>
      </div>

      {/* Compact Stock Threshold Warning Strip */}
      {alertSummary.totalAlertCount > 0 && (
        <div
          role="alert"
          className="px-3 py-1.5 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-300 dark:border-red-800 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-bold text-red-900 dark:text-red-200">
            <AlertTriangle className="w-3.5 h-3.5 text-red-700 dark:text-red-400 shrink-0" />
            <span>
              {t(lang, 'stockAlertBannerTitle')} ({alertSummary.totalAlertCount}) :
            </span>
          </span>
          <span className="text-red-800 dark:text-red-300 font-mono tabular-nums">
            {[
              ...alertSummary.goldAlerts.map(
                (item) =>
                  `${labelGoldForm(item.form, lang)} ${formatGrams(item.pureGrams)}${
                    item.thresholdGrams > 0 ? ` / ${formatGrams(item.thresholdGrams)}` : ''
                  }`
              ),
              ...alertSummary.supplyAlerts.map(
                (sup) => `${sup.name} ${sup.quantity} ${sup.unit} / ${sup.minThreshold}`
              ),
            ].join(' · ')}
          </span>
        </div>
      )}

      {/* Gold Stock Header & Quick-Add / Threshold Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
            {t(lang, 'stockByCategory')}
          </h2>
          {stockSavedToast && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold animate-page-enter">
              <Check className="w-3 h-3" />
              Stock mis à jour
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canManageEquipment && (
            <button
              type="button"
              onClick={handleOpenThresholds}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t(lang, 'alertThresholdLabel')}</span>
            </button>
          )}
          {canAdjustStock && (
            <button
              type="button"
              onClick={() => {
                if (showAdjust) {
                  setShowAdjust(false);
                } else {
                  openQuickStockForm();
                }
              }}
              className="btn-gold-shine min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-[0.97]"
            >
              {showAdjust ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAdjust ? t(lang, 'close') : 'Ajouter du stock'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Minimum Thresholds Settings */}
      {canManageEquipment && showThresholds && (
        <form
          onSubmit={handleSaveThresholds}
          className="animate-page-enter p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Seuil d&apos;alerte minimum par catégorie (g d&apos;or fin · vide = désactivé)
            </p>
            <button
              type="button"
              onClick={() => setShowThresholds(false)}
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FORMS.map((f) => (
              <div key={f}>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {labelGoldForm(f, lang)} (g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  value={thresholdDraft[f]}
                  onChange={(e) =>
                    setThresholdDraft((prev) => ({ ...prev, [f]: e.target.value }))
                  }
                  placeholder="Ex : 50"
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[34px] px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold transition-colors"
            >
              {t(lang, 'saveThresholds')}
            </button>
          </div>
        </form>
      )}

      {/* Ultra-Simple Quick Gold Stock Form (at the top right below header) */}
      {canAdjustStock && showAdjust && (
        <form
          ref={stockFormRef}
          onSubmit={handleAdjust}
          className="animate-page-enter p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-400/70 dark:border-amber-500/50 shadow-sm space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setStockDirection('in')}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-all ${
                  stockDirection === 'in'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Entrée stock</span>
              </button>
              <button
                type="button"
                onClick={() => setStockDirection('out')}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-all ${
                  stockDirection === 'out'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Minus className="w-3.5 h-3.5" />
                <span>Sortie stock</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAdjust(false)}
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          {/* 1-tap Gold Form selector */}
          <div className="grid grid-cols-4 gap-1.5">
            {FORMS.map((f) => {
              const active = goldForm === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGoldForm(f)}
                  className={`min-h-[36px] px-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-all ${
                    active
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {labelGoldForm(f, lang)}
                </button>
              );
            })}
          </div>

          {/* Weight + Carat Presets + Auto Pure Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Poids pesé (g) *
              </label>
              <input
                ref={stockWeightRef}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={grossDelta}
                onChange={(e) => setGrossDelta(e.target.value)}
                placeholder="Ex : 50"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base font-bold tabular-nums"
              />
            </div>

            <div className="sm:col-span-5">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Pureté (Carat)
                </label>
                <button
                  type="button"
                  onClick={() => setOverridePure((v) => !v)}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-amber-400 hover:underline"
                >
                  {overridePure ? 'Auto par carat' : 'Saisir or pur'}
                </button>
              </div>
              <div className="flex items-center gap-1">
                {CARAT_PRESETS.map((k) => {
                  const selected = Number(stockCarat) === k && !overridePure;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setOverridePure(false);
                        setStockCarat(String(k));
                      }}
                      className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-mono font-bold transition-all shrink-0 ${
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {k}K
                    </button>
                  );
                })}
                {overridePure ? (
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={pureDelta}
                    onChange={(e) => setPureDelta(e.target.value)}
                    placeholder="Or pur (g)"
                    className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl border border-indigo-400 dark:border-amber-400 bg-white dark:bg-slate-800 font-mono text-sm font-bold tabular-nums"
                  />
                ) : (
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="1"
                    max="24"
                    aria-label="Carat personnalisé"
                    value={stockCarat}
                    onChange={(e) => setStockCarat(e.target.value)}
                    className="w-16 min-h-[42px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold text-center tabular-nums"
                  />
                )}
              </div>
            </div>

            <div className="sm:col-span-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 min-h-[42px] flex flex-col justify-center">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Impact or pur (24K)
              </span>
              <span
                className={`font-mono font-bold text-sm tabular-nums ${
                  stockDirection === 'in'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {previewDeltas.pureDeltaGrams >= 0 ? '+' : ''}
                {formatGrams(previewDeltas.pureDeltaGrams)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`Motif (optionnel : ${
                stockDirection === 'in' ? 'Entrée stock' : 'Sortie stock'
              } · ${labelGoldForm(goldForm, lang)})`}
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className={`min-h-[40px] px-5 rounded-xl font-bold text-xs sm:text-sm whitespace-nowrap transition-colors shadow-xs ${
                stockDirection === 'in'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              {stockDirection === 'in' ? 'Ajouter au stock' : 'Retirer du stock'}
            </button>
          </div>
        </form>
      )}

      {/* Gold Category Cards (with quick '+' trigger per category) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {alertSummary.byForm.map((item, idx) => {
          const isAlert = item.isDeficit || item.isLow;
          return (
            <div
              key={item.form}
              style={{ '--sg-stagger': idx } as React.CSSProperties}
              className={`animate-stagger-item card-hover-lift px-2.5 py-2 rounded-xl border space-y-0.5 ${
                isAlert
                  ? 'bg-red-50/40 dark:bg-red-950/20 border-red-400 dark:border-red-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate leading-tight">
                  {labelGoldForm(item.form, lang)}
                </h3>
                <div className="flex items-center gap-1 shrink-0">
                  {item.isDeficit ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-red-700 dark:text-red-400 whitespace-nowrap leading-tight">
                      <AlertTriangle className="w-3 h-3" />
                      {t(lang, 'deficitStockBadge')}
                    </span>
                  ) : item.isLow ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-red-700 dark:text-red-400 whitespace-nowrap leading-tight">
                      <AlertTriangle className="w-3 h-3" />
                      {t(lang, 'lowStockBadge')}
                    </span>
                  ) : (
                    item.grossGrams !== 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 leading-tight">
                        Brut {formatGrams(item.grossGrams)}
                      </span>
                    )
                  )}
                  {canAdjustStock && (
                    <button
                      type="button"
                      onClick={() => openQuickStockForm(item.form)}
                      title={`Ajouter ${labelGoldForm(item.form, lang)}`}
                      aria-label={`Ajouter ${labelGoldForm(item.form, lang)}`}
                      className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-amber-400 hover:border-amber-400 hover:text-slate-950 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p
                className={`text-sm sm:text-base font-bold font-mono tabular-nums leading-tight ${
                  isAlert
                    ? 'text-red-700 dark:text-red-400'
                    : item.pureGrams > 0
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-400 dark:text-slate-600'
                }`}
              >
                {formatGrams(item.pureGrams)}
              </p>
              {item.thresholdGrams > 0 && (
                <p
                  className={`text-[11px] font-mono tabular-nums leading-tight ${
                    isAlert
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {t(lang, 'minThresholdLabel')} : {formatGrams(item.thresholdGrams)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Smelting & Refining Batches Section */}
      <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Flame className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
              {t(lang, 'smeltingTitle')}
            </h3>
            {smeltingLots.some((l) => l.status === 'in_progress') && (
              <span className="text-xs font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300 shrink-0">
                · {smeltingLots.filter((l) => l.status === 'in_progress').length}{' '}
                {t(lang, 'smeltingInProgress').toLowerCase()}
              </span>
            )}
          </div>
          {canAdjustStock && (
            <button
              type="button"
              onClick={() => {
                setSmeltError(null);
                setShowSmeltForm((prev) => !prev);
              }}
              className="btn-gold-shine min-h-[34px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-[0.97]"
            >
              {showSmeltForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showSmeltForm ? t(lang, 'close') : t(lang, 'newSmeltingLot')}</span>
            </button>
          )}
        </div>

        {canAdjustStock && showSmeltForm && (
          <form
            onSubmit={handleCreateSmeltingLot}
            className="animate-page-enter p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5"
          >
            {smeltError && <p className="text-xs font-semibold text-red-600">{smeltError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Or source (départ)
                </label>
                <select
                  value={smeltSourceForm}
                  onChange={(e) => setSmeltSourceForm(e.target.value as GoldForm)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {labelGoldForm(f, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Forme cible (sortie)
                </label>
                <select
                  value={smeltTargetForm}
                  onChange={(e) => setSmeltTargetForm(e.target.value as GoldForm)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {labelGoldForm(f, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Poids brut départ (g) *
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  value={smeltInputGross}
                  onChange={(e) => setSmeltInputGross(e.target.value)}
                  placeholder="Ex : 120.5"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Or pur estimé (g)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={smeltEstPure}
                  onChange={(e) => setSmeltEstPure(e.target.value)}
                  placeholder="Auto = brut si vide"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={smeltRefinery}
                onChange={(e) => setSmeltRefinery(e.target.value)}
                placeholder="Fondeur / Raffinerie (optionnel)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="text"
                value={smeltNotes}
                onChange={(e) => setSmeltNotes(e.target.value)}
                placeholder="Notes du lot..."
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              >
                Lancer la fonte (déduire stock)
              </button>
            </div>
          </form>
        )}

        {smeltingLots.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-0.5">
            Aucun lot de fonte enregistré. Suivez ici la perte réelle entre l&apos;or brut et les lingots fondus.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {smeltingLots.map((lot) => (
              <div key={lot.id} className="py-1.5 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-950 dark:text-white">
                        {lot.lotNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          lot.status === 'in_progress'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {lot.status === 'in_progress'
                          ? t(lang, 'smeltingInProgress')
                          : t(lang, 'smeltingCompleted')}
                      </span>
                      {lot.status === 'completed' && lot.actualLossPercent !== undefined && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums ${
                            lot.actualLossPercent > 3
                              ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Écart : {lot.actualLossGrams !== undefined ? `${lot.actualLossGrams.toFixed(2)} g` : '—'} ({lot.actualLossPercent.toFixed(1)}%)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                      {labelGoldForm(lot.sourceForm, lang)} → {labelGoldForm(lot.targetForm, lang)} · Départ{' '}
                      {formatGrams(lot.grossInputGrams)} (est. {formatGrams(lot.estimatedPureGrams)} pur)
                      {lot.status === 'completed' && lot.outputGrossGrams !== undefined && (
                        <>
                          {' '}
                          · Retour {formatGrams(lot.outputGrossGrams)} ({(lot.outputCarat ?? 24).toFixed(1)}K)
                        </>
                      )}
                      {lot.refineryName ? ` · ${lot.refineryName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => generateSmeltingVoucherPdf(lot, shop, lang)}
                      title={t(lang, 'smeltingVoucherPdfBtn')}
                      className="min-h-[34px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>{t(lang, 'smeltingVoucherPdfBtn')}</span>
                    </button>
                    {canAdjustStock && lot.status === 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompleteError(null);
                          setCompletingLotId(completingLotId === lot.id ? null : lot.id);
                          setOutputGross(String(lot.grossInputGrams));
                        }}
                        className="min-h-[34px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'completeSmelting')}</span>
                      </button>
                    )}

                    {canDeleteRecords &&
                      (confirmDeleteLotId === lot.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteSmeltingLot(lot.id);
                              setConfirmDeleteLotId(null);
                            }}
                            className="min-h-[34px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                          >
                            {t(lang, 'confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLotId(null)}
                            className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLotId(lot.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          className="min-h-[34px] px-2.5 flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t(lang, 'deleteLabel')}</span>
                        </button>
                      ))}
                  </div>
                </div>

                {completingLotId === lot.id && lot.status === 'in_progress' && (
                  <form
                    onSubmit={(e) => handleCompleteSmeltingLot(e, lot.id)}
                    className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-2"
                  >
                    {completeError && <p className="text-xs font-semibold text-red-600">{completeError}</p>}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Poids obtenu (g) *
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          required
                          value={outputGross}
                          onChange={(e) => setOutputGross(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Carat obtenu (1–24K) *
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="1"
                          max="24"
                          required
                          value={outputCarat}
                          onChange={(e) => setOutputCarat(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Frais de fonte (FCFA)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={smeltingCost}
                          onChange={(e) => setSmeltingCost(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Notes retour
                        </label>
                        <input
                          type="text"
                          value={completeNotes}
                          onChange={(e) => setCompleteNotes(e.target.value)}
                          placeholder="Lingot poinçonné..."
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setCompletingLotId(null)}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                      >
                        {t(lang, 'cancel')}
                      </button>
                      <button
                        type="submit"
                        className="min-h-[36px] px-4 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                      >
                        Valider le retour en stock
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Equipment & Materials Inventory Section */}
      <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Package className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
              {t(lang, 'equipmentStockTitle')}
            </h3>
            {alertSummary.supplyAlerts.length > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs font-bold font-mono tabular-nums text-red-700 dark:text-red-400 shrink-0">
                · {alertSummary.supplyAlerts.length} bas
              </span>
            )}
          </div>
          {canManageEquipment && (
            <button
              type="button"
              onClick={openAddSupplyForm}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'addEquipment')}</span>
            </button>
          )}
        </div>

        {/* Add / Edit Equipment Form */}
        {canManageEquipment && showSupplyForm && (
          <form
            onSubmit={handleSaveSupply}
            className="animate-page-enter p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                {editingSupplyId ? t(lang, 'editEquipment') : t(lang, 'addEquipment')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowSupplyForm(false);
                  setEditingSupplyId(null);
                }}
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {supplyError && <p className="text-xs font-semibold text-red-600">{supplyError}</p>}
            {!editingSupplyId && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
                  Modèles rapides :
                </span>
                {QUICK_SUPPLY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applySupplyPreset(preset)}
                    className="min-h-[28px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t(lang, 'equipmentName')}
                </label>
                <input
                  type="text"
                  required
                  value={supplyName}
                  onChange={(e) => setSupplyName(e.target.value)}
                  placeholder="Ex : Acide nitrique 18K"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t(lang, 'equipmentCategory')}
                </label>
                <select
                  value={supplyCategory}
                  onChange={(e) => handleSelectSupplyCategory(e.target.value as SupplyCategory)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {SUPPLY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {labelSupplyCategory(c, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t(lang, 'equipmentQty')}
                  </label>
                  <input
                    ref={supplyQtyRef}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    required
                    value={supplyQty}
                    onChange={(e) => setSupplyQty(e.target.value)}
                    placeholder="Ex : 5"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t(lang, 'equipmentUnit')}
                  </label>
                  <input
                    type="text"
                    required
                    value={supplyUnit}
                    onChange={(e) => setSupplyUnit(e.target.value)}
                    placeholder="flacons..."
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t(lang, 'equipmentMinThreshold')}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  value={supplyThreshold}
                  onChange={(e) => setSupplyThreshold(e.target.value)}
                  placeholder="0 = désactivé"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        )}

        {supplyItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-0.5">
            {t(lang, 'noEquipmentYet')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supplyItems.map((sup) => {
              const isLow = sup.minThreshold > 0 && sup.quantity < sup.minThreshold;
              return (
                <div
                  key={sup.id}
                  className={`py-1.5 px-2 -mx-2 rounded-lg flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-sm ${
                    isLow ? 'bg-red-50/50 dark:bg-red-950/20' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-950 dark:text-white truncate">
                        {sup.name}
                      </p>
                      {isLow && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-bold shrink-0">
                          <AlertTriangle className="w-3 h-3" />
                          {t(lang, 'lowStockBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {labelSupplyCategory(sup.category, lang)}
                      {sup.minThreshold > 0 && (
                        <>
                          {' '}
                          · {t(lang, 'minThresholdLabel')} :{' '}
                          <span className="font-mono tabular-nums">
                            {sup.minThreshold} {sup.unit}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustSupplyQuantity(sup.id, -1)}
                        disabled={!canAdjustSupplies || sup.quantity <= 0}
                        aria-label={`Retirer 1 ${sup.unit}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`min-w-[74px] text-center font-mono tabular-nums font-bold px-1.5 text-xs sm:text-sm ${
                          isLow
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-950 dark:text-white'
                        }`}
                      >
                        {sup.quantity} {sup.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustSupplyQuantity(sup.id, 1)}
                        disabled={!canAdjustSupplies}
                        aria-label={`Ajouter 1 ${sup.unit}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {canManageEquipment && (
                      <button
                        type="button"
                        onClick={() => openEditSupplyForm(sup)}
                        aria-label={t(lang, 'edit')}
                        title={t(lang, 'edit')}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {canDeleteRecords &&
                      (confirmDeleteSupplyId === sup.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteSupplyItem(sup.id);
                              setConfirmDeleteSupplyId(null);
                            }}
                            className="min-h-[36px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold whitespace-nowrap"
                          >
                            {t(lang, 'confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSupplyId(null)}
                            className="min-h-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSupplyId(sup.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          title={t(lang, 'deleteLabel')}
                          className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t(lang, 'deleteLabel')}</span>
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Movements Log */}
      <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
            {t(lang, 'recentMovements')}
          </h3>
          {canAdjustStock ? (
            <button
              type="button"
              onClick={() => openQuickStockForm()}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'adjustStock')}</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
              <Lock className="w-3.5 h-3.5" />
              {t(lang, 'roleElevatedRequired')}
            </span>
          )}
        </div>

        {stockMovements.length === 0 ? (
          <p className="text-xs text-slate-500 py-0.5">
            {t(lang, 'noStockMovements')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {stockMovements.slice(0, 30).map((m) => (
              <div key={m.id} className="py-1.5 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {m.reason}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {labelGoldForm(m.goldForm, lang)} ·{' '}
                    {new Date(m.localUpdatedAt).toLocaleDateString('fr-FR')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p
                      className={`font-bold text-xs sm:text-sm ${
                        m.pureDeltaGrams >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {m.pureDeltaGrams >= 0 ? '+' : ''}
                      {formatGrams(m.pureDeltaGrams)} pur
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.grossDeltaGrams >= 0 ? '+' : ''}
                      {formatGrams(m.grossDeltaGrams)} brut
                    </p>
                  </div>
                  {canDeleteRecords &&
                    (confirmDeleteId === m.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteStockMovement(m.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                        >
                          {t(lang, 'confirm')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          {t(lang, 'cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label={t(lang, 'deleteLabel')}
                        title="Supprimer mouvement"
                        className="min-h-[34px] px-2.5 flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'deleteLabel')}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
