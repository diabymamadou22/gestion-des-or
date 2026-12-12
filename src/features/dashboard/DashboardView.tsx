import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  Coins,
  FileDown,
  Scale,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { SalesPerformanceChart } from '../finance/SalesPerformanceChart';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { useAppStore } from '../../store/useAppStore';
import type { GoldForm, PaymentMethod } from '../../types/domain';
import { computeAppAlerts } from '../../utils/alerts';
import {
  computeBilanMetrics,
  computeStockAlertSummary,
  getLocalDateKey,
  type ReportPeriod,
} from '../../utils/financeMath';
import { formatCaratExact, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentShort, t } from '../../utils/i18n';
import { generateDailyReportPdf } from '../../utils/pdfExport';
import { canAccessTab, getRoleLabel, hasPermission } from '../../utils/roles';

const FORM_COLORS: Record<GoldForm, { bar: string; stroke: string; dot: string }> = {
  nuggets: {
    bar: 'bg-amber-400',
    stroke: '#f4b728',
    dot: 'bg-amber-400',
  },
  powder: {
    bar: 'bg-indigo-500 dark:bg-indigo-400',
    stroke: '#3366ff',
    dot: 'bg-indigo-500',
  },
  ingot: {
    bar: 'bg-emerald-500',
    stroke: '#10b97a',
    dot: 'bg-emerald-500',
  },
  jewelry: {
    bar: 'bg-slate-500 dark:bg-slate-400',
    stroke: '#7e8ba6',
    dot: 'bg-slate-400',
  },
};

function getFormLabel(lang: 'fr' | 'bm' | 'en', form: GoldForm): string {
  return labelGoldForm(form, lang);
}

function getChannelLabel(lang: 'fr' | 'bm' | 'en', method: PaymentMethod): string {
  return labelPaymentShort(method, lang);
}

export function DashboardView() {
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const displayName = useAppStore((s) => s.profile.displayName);
  const rawTransactions = useAppStore((s) => s.transactions);
  const rawExpenses = useAppStore((s) => s.expenses);
  const rawCashAdjustments = useAppStore((s) => s.cashAdjustments);
  const rawClients = useAppStore((s) => s.clients);
  const rawStockMovements = useAppStore((s) => s.stockMovements);
  const rawSupplyItems = useAppStore((s) => s.supplyItems);
  const rawSmeltingLots = useAppStore((s) => s.smeltingLots);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const transactions = useMemo(
    () => (Array.isArray(rawTransactions) ? rawTransactions : []),
    [rawTransactions]
  );
  const expenses = useMemo(
    () => (Array.isArray(rawExpenses) ? rawExpenses : []),
    [rawExpenses]
  );
  const cashAdjustments = useMemo(
    () => (Array.isArray(rawCashAdjustments) ? rawCashAdjustments : []),
    [rawCashAdjustments]
  );
  const clients = useMemo(
    () => (Array.isArray(rawClients) ? rawClients : []),
    [rawClients]
  );
  const stockMovements = useMemo(
    () => (Array.isArray(rawStockMovements) ? rawStockMovements : []),
    [rawStockMovements]
  );
  const supplyItems = useMemo(
    () => (Array.isArray(rawSupplyItems) ? rawSupplyItems : []),
    [rawSupplyItems]
  );
  const smeltingLots = useMemo(
    () => (Array.isArray(rawSmeltingLots) ? rawSmeltingLots : []),
    [rawSmeltingLots]
  );

  const [period, setPeriod] = useState<ReportPeriod>('day');
  const [dailyPdfReady, setDailyPdfReady] = useState(false);
  const pdfTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
    };
  }, []);

  const canViewCash = hasPermission(role, 'canViewCashAndProfit');

  const bilan = useMemo(
    () =>
      computeBilanMetrics({
        transactions,
        expenses,
        cashAdjustments,
        clients,
        stockMovements,
        buyPrice24kXof: shop.buyPrice24kXof,
        period,
      }),
    [transactions, expenses, cashAdjustments, clients, stockMovements, shop.buyPrice24kXof, period]
  );

  const dailyBilan = useMemo(
    () =>
      period === 'day'
        ? bilan
        : computeBilanMetrics({
            transactions,
            expenses,
            cashAdjustments,
            clients,
            stockMovements,
            buyPrice24kXof: shop.buyPrice24kXof,
            period: 'day',
          }),
    [
      period,
      bilan,
      transactions,
      expenses,
      cashAdjustments,
      clients,
      stockMovements,
      shop.buyPrice24kXof,
    ]
  );

  const stockSummary = useMemo(
    () =>
      computeStockAlertSummary({
        stockMovements,
        minStockThresholds: shop.minStockThresholds,
        supplyItems,
      }),
    [stockMovements, shop.minStockThresholds, supplyItems]
  );

  const appAlerts = useMemo(
    () =>
      computeAppAlerts({
        transactions,
        stockMovements,
        supplyItems,
        smeltingLots,
        shop,
      }),
    [transactions, stockMovements, supplyItems, smeltingLots, shop]
  );

  const activeTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.status === 'active')
        .sort((a, b) => new Date(b.txDate).getTime() - new Date(a.txDate).getTime()),
    [transactions]
  );

  const recentTransactions = useMemo(() => activeTransactions.slice(0, 5), [activeTransactions]);

  // Real 7-day volume sparkline (daily pure grams traded across buys & sells)
  const sparkline7d = useMemo(() => {
    const days: Array<{ key: string; label: string; volumeXof: number; pureGrams: number }> = [];
    const dayMap = new Map<string, { volumeXof: number; pureGrams: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = getLocalDateKey(d);
      const entry = { volumeXof: 0, pureGrams: 0 };
      dayMap.set(key, entry);
      days.push({
        key,
        label: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
        volumeXof: 0,
        pureGrams: 0,
      });
    }
    for (const tx of activeTransactions) {
      const key = getLocalDateKey(tx.txDate);
      const bucket = dayMap.get(key);
      if (bucket) {
        const total = Number(tx.totalXof);
        const pure = Number(tx.netPureWeightGrams);
        bucket.volumeXof += Number.isFinite(total) ? total : 0;
        bucket.pureGrams += Number.isFinite(pure) ? pure : 0;
      }
    }
    for (const d of days) {
      const b = dayMap.get(d.key);
      if (b) {
        d.volumeXof = b.volumeXof;
        d.pureGrams = b.pureGrams;
      }
    }

    const w = 156;
    const h = 40;
    const maxVal = Math.max(1, ...days.map((d) => d.volumeXof));
    const hasActivity = days.some((d) => d.volumeXof > 0);
    const pts = days.map((d, i) => {
      const x = 4 + (i / 6) * (w - 8);
      const y = hasActivity ? h - 5 - (d.volumeXof / maxVal) * (h - 12) : h - 8;
      return { x, y };
    });
    const pathD = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const lastPt = pts[pts.length - 1];
    return { pathD, lastPt, hasActivity, w, h };
  }, [activeTransactions]);

  // Animated counters
  const animatedTotalCash = useAnimatedNumber(bilan.totalCashAvailableXof, 340);
  const animatedStockPure = useAnimatedNumber(bilan.stockPureGrams, 340);
  const animatedTodayNet = useAnimatedNumber(bilan.summary.todayNetProfit, 340);
  const animatedPeriodBuy = useAnimatedNumber(bilan.summary.totalBuyPeriod, 300);
  const animatedPeriodSell = useAnimatedNumber(bilan.summary.totalSellPeriod, 300);
  const animatedPeriodNet = useAnimatedNumber(bilan.summary.estimatedNetProfit, 300);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    [lang]
  );

  // Stock distribution ring math
  const positiveStockForms = stockSummary.byForm.filter((item) => item.pureGrams > 0.001);
  const totalPositivePure = positiveStockForms.reduce((s, item) => s + item.pureGrams, 0);
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  let runningOffset = 0;
  const ringSegments = positiveStockForms.map((item) => {
    const share = totalPositivePure > 0 ? item.pureGrams / totalPositivePure : 0;
    const length = share * ringCircumference;
    const seg = {
      form: item.form,
      length,
      offset: runningOffset,
      percent: Math.round(share * 100),
      stroke: FORM_COLORS[item.form].stroke,
    };
    runningOffset += length;
    return seg;
  });

  const spread24k = shop.sellPrice24kXof - shop.buyPrice24kXof;
  const totalFlowVolume = bilan.summary.totalBuyPeriod + bilan.summary.totalSellPeriod;
  const sellFlowRatio =
    totalFlowVolume > 0 ? Math.round((bilan.summary.totalSellPeriod / totalFlowVolume) * 100) : 50;
  const buyFlowRatio = totalFlowVolume > 0 ? 100 - sellFlowRatio : 50;

  const periodLabel =
    period === 'day'
      ? t(lang, 'dashPeriodToday')
      : period === 'week'
      ? t(lang, 'dashPeriodWeek')
      : t(lang, 'dashPeriodMonth');

  return (
    <div className="space-y-3 pb-4">
      {/* 1. Executive Vault Hero */}
      <section className="hero-vault-glow rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 border border-indigo-900/60 text-white p-3.5 sm:p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium text-indigo-200/80 capitalize truncate">
              {shop.name} · {getRoleLabel(role, lang, true)} · {todayFormatted}
            </p>

            <div>
              <p className="text-xs font-semibold text-amber-300/90">
                {canViewCash ? t(lang, 'dashAvailableTreasury') : t(lang, 'stockPure24k')}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-0.5">
                <h2 className="font-mono tabular-nums text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {canViewCash
                    ? formatXof(Math.round(animatedTotalCash))
                    : formatGrams(animatedStockPure, 2)}
                </h2>
                <span className="text-xs font-mono tabular-nums text-indigo-200/80">
                  24K {t(lang, 'buyShort')} {formatXof(shop.buyPrice24kXof)}/g · {t(lang, 'sellShort')} {formatXof(shop.sellPrice24kXof)}/g
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className="btn-gold-shine min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-[0.97]"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'dashNewWeighing')}</span>
            </button>

            {canViewCash && (
              <button
                type="button"
                onClick={() => {
                  void generateDailyReportPdf({
                    shop,
                    transactions,
                    expenses,
                    cashAdjustments,
                    clients,
                    stockMovements,
                    operatorName: displayName,
                    bilan: dailyBilan,
                  });
                  setDailyPdfReady(true);
                  if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
                  pdfTimerRef.current = setTimeout(() => setDailyPdfReady(false), 2200);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.97]"
              >
                {dailyPdfReady ? (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <FileDown className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <span>{dailyPdfReady ? 'Bilan jour prêt' : 'Bilan du jour PDF'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline 4-column Day Strip inside Hero */}
        <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-3 items-center">
          <div className="min-w-0">
            <p className="text-[11px] text-indigo-200/70">{t(lang, 'dashBuyToday')} ({dailyBilan.summary.todayBuyCount})</p>
            <p className="font-mono tabular-nums text-sm font-bold text-amber-300 truncate mt-0.5">
              {formatXof(dailyBilan.summary.todayBuyTotal)}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] text-indigo-200/70">{t(lang, 'dashSellToday')} ({dailyBilan.summary.todaySellCount})</p>
            <p className="font-mono tabular-nums text-sm font-bold text-emerald-400 truncate mt-0.5">
              {formatXof(dailyBilan.summary.todaySellTotal)}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] text-indigo-200/70">{t(lang, 'stockPure24k')}</p>
            <p className="font-mono tabular-nums text-sm font-bold text-white truncate mt-0.5">
              {formatGrams(animatedStockPure, 2)}
            </p>
          </div>

          <div className="min-w-0 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-indigo-200/70">
                {canViewCash ? t(lang, 'dashNetEstimated') : t(lang, 'dashRecentActivityTitle')}
              </p>
              {canViewCash ? (
                <p
                  className={`font-mono tabular-nums text-sm font-bold truncate mt-0.5 ${
                    dailyBilan.summary.todayNetProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatXof(Math.round(animatedTodayNet))}
                </p>
              ) : (
                <p className="font-mono tabular-nums text-sm font-bold text-indigo-200 truncate mt-0.5">
                  {clients.length} client{clients.length > 1 ? 's' : ''}
                </p>
              )}
            </div>

            {/* Animated 7-day SVG activity curve */}
            <svg
              width={sparkline7d.w}
              height={sparkline7d.h}
              viewBox={`0 0 ${sparkline7d.w} ${sparkline7d.h}`}
              aria-hidden="true"
              className="hidden sm:block shrink-0 overflow-visible"
            >
              <path
                d={sparkline7d.pathD}
                fill="none"
                stroke={sparkline7d.hasActivity ? '#f4b728' : 'rgba(191,213,255,0.35)'}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-chart-stroke"
              />
              {sparkline7d.lastPt && (
                <circle
                  cx={sparkline7d.lastPt.x}
                  cy={sparkline7d.lastPt.y}
                  r="3"
                  fill={sparkline7d.hasActivity ? '#f4b728' : '#7e8ba6'}
                />
              )}
            </svg>
          </div>
        </div>
      </section>

      {/* 2. Period Selector + 4-Column Staggered KPI Row */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-tight">
              Synthèse d’activité · {periodLabel}
            </h3>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
            {(
              [
                { id: 'day', label: t(lang, 'dashPeriodToday') },
                { id: 'week', label: t(lang, 'dashPeriodWeek') },
                { id: 'month', label: t(lang, 'dashPeriodMonth') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                  period === opt.id
                    ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* KPI 1: Achats */}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            style={{ '--sg-stagger': 0 } as CSSProperties}
            className="animate-stagger-item card-hover-lift text-left p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'purchasesLabel')} ({periodLabel.toLowerCase()})
              </span>
              <ArrowDownLeft className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <p className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white truncate">
              {formatXof(Math.round(animatedPeriodBuy))}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
              {bilan.buyCount} op. · {formatGrams(bilan.buyPureGrams, 2)} pur
            </p>
          </button>

          {/* KPI 2: Ventes */}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            style={{ '--sg-stagger': 1 } as CSSProperties}
            className="animate-stagger-item card-hover-lift text-left p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'salesLabel')} ({periodLabel.toLowerCase()})
              </span>
              <ArrowUpRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-400 truncate">
              {formatXof(Math.round(animatedPeriodSell))}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
              {bilan.sellCount} op. · {formatGrams(bilan.sellPureGrams, 2)} pur
            </p>
          </button>

          {/* KPI 3: Stock Or */}
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            style={{ '--sg-stagger': 2 } as CSSProperties}
            className="animate-stagger-item card-hover-lift text-left p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Stock or pur (24K)
              </span>
              <Scale className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
            </div>
            <p className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white truncate">
              {formatGrams(animatedStockPure, 2)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
              {bilan.stockEstimatedValueXof !== null
                ? `Est. ${formatXof(bilan.stockEstimatedValueXof)}`
                : `Brut ${formatGrams(bilan.stockGrossGrams, 2)}`}
            </p>
          </button>

          {/* KPI 4: Résultat net / Créances (or Marge 24K & Clients for Weigher) */}
          <button
            type="button"
            onClick={() => setActiveTab(canViewCash ? 'cash' : 'clients')}
            style={{ '--sg-stagger': 3 } as CSSProperties}
            className="animate-stagger-item card-hover-lift text-left p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {canViewCash ? `Résultat net (${periodLabel.toLowerCase()})` : 'Écart cours 24K'}
              </span>
              {canViewCash ? (
                <TrendingUp
                  className={`w-4 h-4 shrink-0 ${
                    bilan.summary.estimatedNetProfit >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                />
              ) : (
                <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
            </div>
            {canViewCash ? (
              <>
                <p
                  className={`font-mono tabular-nums text-lg sm:text-xl font-extrabold truncate ${
                    bilan.summary.estimatedNetProfit >= 0
                      ? 'text-slate-950 dark:text-white'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {formatXof(Math.round(animatedPeriodNet))}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                  Créances : {formatXof(bilan.receivablesClientsXof)}
                </p>
              </>
            ) : (
              <>
                <p className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white truncate">
                  {spread24k >= 0 ? `+${formatXof(spread24k)}/g` : `${formatXof(spread24k)}/g`}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                  {clients.length} client{clients.length > 1 ? 's' : ''} enregistré
                  {clients.length > 1 ? 's' : ''}
                </p>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 3. Analytics Split Row: Sales Chart + Gold Stock Ring / Cash Channels */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
        {/* Left 7 cols: D3 Animated Sales Chart + Volume Mix Bar */}
        <div
          style={{ '--sg-stagger': 4 } as CSSProperties}
          className="animate-stagger-item md:col-span-7 space-y-3"
        >
          <SalesPerformanceChart transactions={transactions} />

          {/* Clean Achats / Ventes Ratio Strip */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'dashTradeBalanceTitle')} · {periodLabel}
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {buyFlowRatio}% {t(lang, 'buyShort').toLowerCase()} · {sellFlowRatio}% {t(lang, 'sellShort').toLowerCase()}
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                style={{ width: `${buyFlowRatio}%`, '--sg-stagger': 1 } as CSSProperties}
                className="animate-bar-fill h-full bg-amber-400 transition-all duration-300"
              />
              <div
                style={{ width: `${sellFlowRatio}%`, '--sg-stagger': 2 } as CSSProperties}
                className="animate-bar-fill h-full bg-emerald-500 transition-all duration-300"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
              <div className="min-w-0">
                <p className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span>Achats</span>
                </p>
                <p className="font-mono tabular-nums font-bold text-slate-950 dark:text-white truncate mt-0.5">
                  {formatXof(bilan.summary.totalBuyPeriod)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span>Ventes</span>
                </p>
                <p className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 truncate mt-0.5">
                  {formatXof(bilan.summary.totalSellPeriod)}
                </p>
              </div>
              {canViewCash && (
                <div className="min-w-0 col-span-2 sm:col-span-1">
                  <p className="text-slate-500 dark:text-slate-400">Dépenses période</p>
                  <p className="font-mono tabular-nums font-bold text-red-600 dark:text-red-400 truncate mt-0.5">
                    {formatXof(bilan.summary.totalExpPeriod)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 5 cols: Animated Gold Stock Donut & Bars + Cashbox Channels */}
        <div
          style={{ '--sg-stagger': 5 } as CSSProperties}
          className="animate-stagger-item md:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
        >
          {/* Gold Inventory Distribution */}
          <div className="p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'dashStockBreakdownTitle')} (24K)
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('stock')}
                className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Gérer stock</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-3.5">
              {/* Animated SVG Purity Ring */}
              <div className="animate-pop-in relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 84 84" className="w-20 h-20 -rotate-90" aria-hidden="true">
                  <circle
                    cx="42"
                    cy="42"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="9"
                  />
                  {ringSegments.map((seg) => (
                    <circle
                      key={seg.form}
                      cx="42"
                      cy="42"
                      r={ringRadius}
                      fill="none"
                      stroke={seg.stroke}
                      strokeWidth="9"
                      strokeLinecap="butt"
                      strokeDasharray={`${seg.length} ${ringCircumference}`}
                      strokeDashoffset={-seg.offset}
                      className="transition-all duration-700 ease-out"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="font-mono tabular-nums text-[11px] font-extrabold text-slate-950 dark:text-white leading-none">
                    {(Number.isFinite(bilan.stockPureGrams) ? bilan.stockPureGrams : 0).toFixed(1)}g
                  </span>
                  <span className="text-[9px] font-semibold text-slate-400 mt-0.5">24K</span>
                </div>
              </div>

              {/* 4 Animated Horizontal Stock Bars */}
              <div className="flex-1 min-w-0 space-y-2">
                {stockSummary.byForm.map((item, idx) => {
                  const pct =
                    totalPositivePure > 0 && item.pureGrams > 0
                      ? Math.max(4, Math.round((item.pureGrams / totalPositivePure) * 100))
                      : 0;
                  const styleCfg = FORM_COLORS[item.form];
                  return (
                    <div key={item.form} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 truncate">
                          <span className={`w-2 h-2 rounded-full ${styleCfg.dot} shrink-0`} />
                          <span className="truncate">{getFormLabel(lang, item.form)}</span>
                        </span>
                        <span
                          className={`font-mono tabular-nums font-bold shrink-0 ${
                            item.isDeficit
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {formatGrams(item.pureGrams, 2)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${pct}%`, '--sg-stagger': idx } as CSSProperties}
                          className={`animate-bar-fill h-full rounded-full ${styleCfg.bar}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Payment Channels Breakdown (Authorized Roles) */}
          {canViewCash && (
            <div className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400 shrink-0" />
                  <span>{t(lang, 'dashChannelBalancesTitle')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('cash')}
                  className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {t(lang, 'navCash')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {bilan.summary.channelBalances.map((ch) => (
                  <div key={ch.method} className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {getChannelLabel(lang, ch.method)}
                    </p>
                    <p
                      className={`font-mono tabular-nums text-xs sm:text-sm font-bold truncate ${
                        ch.balance < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-950 dark:text-white'
                      }`}
                    >
                      {formatXof(ch.balance)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Bottom Row: Recent Operations & Alerts / Shortcuts */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
        {/* Recent Transactions */}
        <div
          style={{ '--sg-stagger': 6 } as CSSProperties}
          className="animate-stagger-item md:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'dashRecentActivityTitle')}
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'fullHistoryLink')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="p-6 text-center space-y-2.5">
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {t(lang, 'dashNoOpsYet')}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('calculator')}
                className="min-h-[36px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Calculator className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'dashOpenCalculator')}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx, idx) => {
                const isSell = tx.type === 'sell';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setActiveTab('history')}
                    style={{ '--sg-stagger': idx } as CSSProperties}
                    className="animate-stagger-item w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isSell
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isSell ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
                          {tx.clientName || 'Client'}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                          {tx.receiptNumber || '—'} · {getFormLabel(lang, tx.goldForm || 'nuggets')}
                          {Number.isFinite(Number(tx.carat)) && Number(tx.carat) > 0
                            ? ` · ${formatCaratExact(Number(tx.carat))}K`
                            : ''}{' '}
                          ·{' '}
                          {(() => {
                            const d = new Date(tx.txDate);
                            return Number.isNaN(d.getTime())
                              ? '—'
                              : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
                          })()}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono tabular-nums text-xs sm:text-sm font-extrabold ${
                          isSell
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-950 dark:text-white'
                        }`}
                      >
                        {isSell ? '+' : '-'}
                        {formatXof(tx.totalXof)}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        {formatGrams(tx.netPureWeightGrams, 2)} pur
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Alerts & Quick Navigation */}
        <div
          style={{ '--sg-stagger': 7 } as CSSProperties}
          className="animate-stagger-item md:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
        >
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'dashAttentionPointsTitle')}
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {appAlerts.length}
              </span>
            </div>

            {appAlerts.length === 0 ? (
              <div className="flex items-center gap-2.5 py-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'dashAllCalm')}</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {appAlerts.slice(0, 3).map((alert) => {
                  const allowed = canAccessTab(role, alert.targetTab);
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      disabled={!allowed}
                      onClick={() => {
                        if (allowed) setActiveTab(alert.targetTab);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-start gap-2 ${
                        alert.severity === 'danger'
                          ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                          : alert.severity === 'warning'
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug truncate">{alert.title}</p>
                        <p className="text-[11px] opacity-85 truncate mt-0.5">{alert.detail}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clean Quick Shortcuts */}
          <div className="p-2 grid grid-cols-1 divide-y divide-slate-100 dark:divide-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className="px-2 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-amber-400 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Calculatrice & Tarifs 24K ({formatXof(shop.sellPrice24kXof)}/g)</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('clients')}
              className="px-2 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-amber-400 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Clients, orpailleurs & dettes ({clients.length})</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('stock')}
              className="px-2 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-amber-400 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Coffre d’or, lots de fonte & matériel</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
