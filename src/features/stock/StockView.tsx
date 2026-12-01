import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Lock,
  Minus,
  Package,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, SupplyCategory, SupplyStockItem } from '../../types/domain';
import { computeStockAlertSummary } from '../../utils/financeMath';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelSupplyCategory, t } from '../../utils/i18n';
import { hasPermission } from '../../utils/roles';
import { parseLocaleNumber, StockAdjustmentSchema, SupplyItemInputSchema } from '../../utils/validation';

const FORMS: GoldForm[] = ['nuggets', 'powder', 'ingot', 'jewelry'];
const SUPPLY_CATEGORIES: SupplyCategory[] = ['acid', 'scale', 'crucible', 'consumable', 'other'];

export function StockView() {
  const stockMovements = useAppStore((s) => s.stockMovements);
  const supplyItems = useAppStore((s) => s.supplyItems);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addStockAdjustment = useAppStore((s) => s.addStockAdjustment);
  const deleteStockMovement = useAppStore((s) => s.deleteStockMovement);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const upsertSupplyItem = useAppStore((s) => s.upsertSupplyItem);
  const adjustSupplyQuantity = useAppStore((s) => s.adjustSupplyQuantity);
  const deleteSupplyItem = useAppStore((s) => s.deleteSupplyItem);

  const canAdjustStock = hasPermission(role, 'canAdjustStock');
  const canManageEquipment = hasPermission(role, 'canManageEquipment');
  const canAdjustSupplies = hasPermission(role, 'canAdjustSupplies');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');

  const [showAdjust, setShowAdjust] = useState(false);
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState<Record<GoldForm, string>>({
    nuggets: String(shop.minStockThresholds?.nuggets ?? ''),
    powder: String(shop.minStockThresholds?.powder ?? ''),
    ingot: String(shop.minStockThresholds?.ingot ?? ''),
    jewelry: String(shop.minStockThresholds?.jewelry ?? ''),
  });
  const [goldForm, setGoldForm] = useState<GoldForm>('nuggets');
  const [movementType, setMovementType] = useState<'adjustment' | 'smelting'>('adjustment');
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
  const [supplyUnit, setSupplyUnit] = useState('');
  const [supplyThreshold, setSupplyThreshold] = useState('');
  const [supplyError, setSupplyError] = useState<string | null>(null);
  const [confirmDeleteSupplyId, setConfirmDeleteSupplyId] = useState<string | null>(null);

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

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedGross = parseLocaleNumber(grossDelta);
    const gNum = Number.isFinite(parsedGross) ? parsedGross : 0;
    let pNum = gNum;
    if (pureDelta.trim() !== '') {
      const parsedPure = parseLocaleNumber(pureDelta);
      if (!Number.isFinite(parsedPure)) {
        setError('Variation or pur invalide.');
        return;
      }
      pNum = parsedPure;
    }
    const parsed = StockAdjustmentSchema.safeParse({
      goldForm,
      movementType,
      grossDeltaGrams: gNum,
      pureDeltaGrams: pNum,
      reason,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addStockAdjustment(parsed.data);
    setGrossDelta('');
    setPureDelta('');
    setReason('');
    setShowAdjust(false);
  };

  const openAddSupplyForm = () => {
    setEditingSupplyId(null);
    setSupplyName('');
    setSupplyCategory('acid');
    setSupplyQty('');
    setSupplyUnit('');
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

  return (
    <div className="space-y-3">
      {/* Total Valuation Strip */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div>
          <p className="text-xs text-slate-400">{t(lang, 'stockGross')}</p>
          <p
            className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
              totalGross < -0.001 ? 'text-red-400' : 'text-white'
            }`}
          >
            {formatGrams(totalGross)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">{t(lang, 'stockPure24k')}</p>
          <p
            className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
              totalPure < -0.001 ? 'text-red-400' : 'text-amber-400'
            }`}
          >
            {formatGrams(totalPure)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800 flex sm:block items-center justify-between">
          <p className="text-xs text-slate-400">{t(lang, 'estimatedValue')}</p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-400 sm:mt-0.5">
            {shop.buyPrice24kXof > 0
              ? totalPure < 0
                ? formatXof(0)
                : formatXof(totalValueXof)
              : t(lang, 'rate24kUndefined')}
          </p>
        </div>
      </div>

      {/* Stock Threshold Warning Notification Banner */}
      {alertSummary.totalAlertCount > 0 && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-300 dark:border-red-800 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
              <p className="text-xs sm:text-sm font-bold text-red-900 dark:text-red-200 truncate">
                {t(lang, 'stockAlertBannerTitle')} ·{' '}
                <span className="font-mono tabular-nums">{alertSummary.totalAlertCount}</span>{' '}
                <span className="font-normal text-red-800 dark:text-red-300">
                  {t(lang, 'stockAlertBannerDesc')}
                </span>
              </p>
            </div>
            {canManageEquipment && (
              <button
                type="button"
                onClick={handleOpenThresholds}
                className="min-h-[34px] px-3 rounded-xl border border-red-300 dark:border-red-700 bg-white dark:bg-slate-900 text-xs font-bold text-red-800 dark:text-red-300 hover:bg-red-100/70 dark:hover:bg-red-950/50 whitespace-nowrap shrink-0"
              >
                {t(lang, 'configureThresholds')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {alertSummary.goldAlerts.map((item) => (
              <div
                key={`alert-gold-${item.form}`}
                className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-red-200 dark:border-red-900/70 flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {labelGoldForm(item.form, lang)}
                </span>
                <span className="font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
                  {formatGrams(item.pureGrams)}
                  {item.thresholdGrams > 0 ? ` / ${formatGrams(item.thresholdGrams)}` : ''}
                </span>
              </div>
            ))}
            {alertSummary.supplyAlerts.map((sup) => (
              <div
                key={`alert-sup-${sup.id}`}
                className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-red-200 dark:border-red-900/70 flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {sup.name}
                </span>
                <span className="font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
                  {sup.quantity} {sup.unit} / {sup.minThreshold}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gold Stock Header & Threshold Config Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {t(lang, 'stockByCategory')}
          </h2>
          {alertSummary.goldAlerts.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-600 text-white text-xs font-bold font-mono tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5" />
              {alertSummary.goldAlerts.length} {t(lang, 'lowStockBadge').toLowerCase()}
            </span>
          )}
        </div>
        {canManageEquipment && (
          <button
            type="button"
            onClick={handleOpenThresholds}
            className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{t(lang, 'alertThresholdLabel')}</span>
          </button>
        )}
      </div>

      {/* Collapsible Minimum Thresholds Settings */}
      {canManageEquipment && showThresholds && (
        <form
          onSubmit={handleSaveThresholds}
          className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Seuil d&apos;alerte minimum par catégorie (en grammes d&apos;or fin · vide = désactivé)
            </p>
            <button
              type="button"
              onClick={() => setShowThresholds(false)}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs sm:text-sm font-bold"
            >
              {t(lang, 'saveThresholds')}
            </button>
          </div>
        </form>
      )}

      {/* Gold Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {alertSummary.byForm.map((item) => {
          const isAlert = item.isDeficit || item.isLow;
          return (
            <div
              key={item.form}
              className={`p-3 rounded-xl border space-y-1 ${
                isAlert
                  ? 'bg-red-50/40 dark:bg-red-950/20 border-red-400 dark:border-red-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <h3 className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
                  {labelGoldForm(item.form, lang)}
                </h3>
                {item.isDeficit ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-700 text-white text-[10px] font-bold shrink-0">
                    <AlertTriangle className="w-3 h-3" />
                    {t(lang, 'deficitStockBadge')}
                  </span>
                ) : item.isLow ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-bold shrink-0">
                    <AlertTriangle className="w-3 h-3" />
                    {t(lang, 'lowStockBadge')}
                  </span>
                ) : (
                  item.grossGrams !== 0 && (
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      Brut {formatGrams(item.grossGrams)}
                    </span>
                  )
                )}
              </div>
              <p
                className={`text-base sm:text-lg font-bold font-mono tabular-nums ${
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
                  className={`text-xs font-mono tabular-nums ${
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

      {/* Equipment & Materials Inventory Section */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Package className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
              {t(lang, 'equipmentStockTitle')}
            </h3>
            {alertSummary.supplyAlerts.length > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-red-600 text-white text-xs font-bold font-mono tabular-nums shrink-0">
                <AlertTriangle className="w-3 h-3" />
                {alertSummary.supplyAlerts.length}
              </span>
            )}
          </div>
          {canManageEquipment && (
            <button
              type="button"
              onClick={openAddSupplyForm}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'addEquipment')}</span>
            </button>
          )}
        </div>

        {/* Add / Edit Equipment Form */}
        {canManageEquipment && showSupplyForm && (
          <form
            onSubmit={handleSaveSupply}
            className="p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5"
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
                  onChange={(e) => setSupplyCategory(e.target.value as SupplyCategory)}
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
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    required
                    value={supplyQty}
                    onChange={(e) => setSupplyQty(e.target.value)}
                    placeholder="0"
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
                className="min-h-[38px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        )}

        {supplyItems.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
            {t(lang, 'noEquipmentYet')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supplyItems.map((sup) => {
              const isLow = sup.minThreshold > 0 && sup.quantity < sup.minThreshold;
              return (
                <div
                  key={sup.id}
                  className={`py-2 px-2 -mx-2 rounded-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 text-sm ${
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
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSupplyId(sup.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          title={t(lang, 'deleteLabel')}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Manual Adjustment Form */}
      {showAdjust && (
        <form
          onSubmit={handleAdjust}
          className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              Ajustement / Inventaire manuel de l&apos;or
            </h3>
            <button
              type="button"
              onClick={() => setShowAdjust(false)}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              disabled={!canAdjustStock}
              value={goldForm}
              onChange={(e) => setGoldForm(e.target.value as GoldForm)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {FORMS.map((f) => (
                <option key={f} value={f}>
                  {labelGoldForm(f, lang)}
                </option>
              ))}
            </select>
            <select
              disabled={!canAdjustStock}
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as 'adjustment' | 'smelting')}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="adjustment">Ajustement inventaire</option>
              <option value="smelting">Fonte / Transformation</option>
            </select>
            <input
              type="number"
              step="0.01"
              disabled={!canAdjustStock}
              value={grossDelta}
              onChange={(e) => setGrossDelta(e.target.value)}
              placeholder="Variation brut (g)"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
            />
            <input
              type="number"
              step="0.01"
              disabled={!canAdjustStock}
              value={pureDelta}
              onChange={(e) => setPureDelta(e.target.value)}
              placeholder="Variation or pur (g)"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              disabled={!canAdjustStock}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motif (ex : Écart pesée ou Fonte lingot)..."
              className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={!canAdjustStock}
              className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm disabled:opacity-40 whitespace-nowrap"
            >
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Movements Log */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            {t(lang, 'recentMovements')}
          </h3>
          {canAdjustStock ? (
            <button
              type="button"
              onClick={() => setShowAdjust(!showAdjust)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'adjustStock')}</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5" />
              {t(lang, 'roleElevatedRequired')}
            </span>
          )}
        </div>

        {stockMovements.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 py-3 text-center">
            {t(lang, 'noStockMovements')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {stockMovements.slice(0, 30).map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-sm">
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
                      <button
                        type="button"
                        onClick={() => {
                          deleteStockMovement(m.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                      >
                        Confirmer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label="Supprimer mouvement"
                        title="Supprimer mouvement"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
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
