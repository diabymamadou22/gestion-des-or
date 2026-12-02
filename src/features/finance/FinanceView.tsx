import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, Eye, FileDown, Plus, Trash2, X } from 'lucide-react';
import { PrintBilanSheet } from '../../components/PrintBilanSheet';
import { useAppStore } from '../../store/useAppStore';
import type {
  CashAdjustmentType,
  CurrencyCode,
  ExpenseCategory,
  PaymentMethod,
} from '../../types/domain';
import {
  computeBilanMetrics,
  computeCurrencyBreakdown,
  getLocalDateKey,
} from '../../utils/financeMath';
import { formatCurrency, formatXof } from '../../utils/goldMath';
import { t } from '../../utils/i18n';
import { exportTransactionsCsv, generateFinancialReportPdf } from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';
import { CashAdjustmentSchema, ExpenseInputSchema, parseLocaleNumber } from '../../utils/validation';
import { SalesPerformanceChart } from './SalesPerformanceChart';

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  transport: 'Transport / Convoi',
  salary: 'Salaires',
  rent: 'Loyer comptoir',
  security: 'Sécurité',
  equipment: 'Matériel / Acide / Balance',
  other: 'Autre dépense',
};

export function FinanceView() {
  const transactions = useAppStore((s) => s.transactions);
  const expenses = useAppStore((s) => s.expenses);
  const cashAdjustments = useAppStore((s) => s.cashAdjustments);
  const clients = useAppStore((s) => s.clients);
  const stockMovements = useAppStore((s) => s.stockMovements);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const canManageCash = hasPermission(role, 'canManageCashMovements');
  const canRecordExpenses = hasPermission(role, 'canRecordExpenses');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');
  const operatorName = useAppStore((s) => s.profile.displayName);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addExpense = useAppStore((s) => s.addExpense);
  const deleteExpense = useAppStore((s) => s.deleteExpense);
  const addCashAdjustment = useAppStore((s) => s.addCashAdjustment);
  const deleteCashAdjustment = useAppStore((s) => s.deleteCashAdjustment);

  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const [showBilanPreview, setShowBilanPreview] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('transport');
  const [amount, setAmount] = useState('');
  const [expCurrency, setExpCurrency] = useState<CurrencyCode>('XOF');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showCashForm, setShowCashForm] = useState(false);
  const [cashType, setCashType] = useState<CashAdjustmentType>('deposit');
  const [cashAmount, setCashAmount] = useState('');
  const [cashCurrency, setCashCurrency] = useState<CurrencyCode>('XOF');
  const [cashMethod, setCashMethod] = useState<PaymentMethod>('cash');
  const [cashDesc, setCashDesc] = useState('');
  const [cashError, setCashError] = useState<string | null>(null);
  const [confirmDeleteCashId, setConfirmDeleteCashId] = useState<string | null>(null);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const pdfTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
    };
  }, []);

  const bilanMetrics = computeBilanMetrics({
    transactions,
    expenses,
    cashAdjustments,
    clients,
    stockMovements,
    buyPrice24kXof: shop.buyPrice24kXof,
    period,
  });

  const {
    periodTx,
    periodExp,
    totalBuyPeriod,
    totalSellPeriod,
    totalExpPeriod,
    estimatedNetProfit,
    todayBuyCount,
    todaySellCount,
    todayBuyTotal,
    todaySellTotal,
    todayNetProfit,
    hasCostBasis,
    channelBalances: balances,
  } = bilanMetrics.summary;

  const currencyBreakdown = computeCurrencyBreakdown({
    transactions,
    expenses,
    cashAdjustments,
    period,
  });
  const hasForeignCurrencyActivity = currencyBreakdown.some(
    (c) => c.currency !== 'XOF' && (c.inflow > 0 || c.outflow > 0)
  );

  const channels: PaymentMethod[] = ['cash', 'orange_money', 'moov_money', 'bank'];

  const shortChannelLabel = (method: PaymentMethod) => {
    if (method === 'cash') return 'Espèces';
    if (method === 'orange_money') return 'Orange Money';
    if (method === 'moov_money') return 'Moov Money';
    return 'Banque';
  };

  const getRateToXof = (cur: CurrencyCode): number =>
    cur === 'USD' ? shop.usdToXof || 615 : cur === 'EUR' ? shop.eurToXof || 655.957 : 1;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsedAmt = parseLocaleNumber(amount);
    const rate = getRateToXof(expCurrency);
    const amountXof = Number.isFinite(parsedAmt) ? Math.round(parsedAmt * rate) : 0;
    const parsed = ExpenseInputSchema.safeParse({
      category,
      amountXof,
      paymentMethod,
      currency: expCurrency,
      exchangeRateToXof: rate,
      originalAmount: Number.isFinite(parsedAmt) ? parsedAmt : undefined,
      description,
      expenseDate: getLocalDateKey(),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addExpense(parsed.data);
    setAmount('');
    setExpCurrency('XOF');
    setDescription('');
    setShowExpenseForm(false);
  };

  const handleAddCashAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    setCashError(null);
    const parsedCash = parseLocaleNumber(cashAmount);
    const rate = getRateToXof(cashCurrency);
    const amountXof = Number.isFinite(parsedCash) ? Math.round(parsedCash * rate) : 0;
    const parsed = CashAdjustmentSchema.safeParse({
      type: cashType,
      amountXof,
      paymentMethod: cashMethod,
      currency: cashCurrency,
      exchangeRateToXof: rate,
      originalAmount: Number.isFinite(parsedCash) ? parsedCash : undefined,
      description: cashDesc,
      entryDate: getLocalDateKey(),
    });
    if (!parsed.success) {
      setCashError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addCashAdjustment(parsed.data);
    setCashAmount('');
    setCashCurrency('XOF');
    setCashDesc('');
    setShowCashForm(false);
  };

  const periodLabel =
    period === 'day'
      ? 'Jour'
      : period === 'week'
      ? 'Semaine'
      : period === 'month'
      ? 'Mois'
      : 'Année';

  return (
    <div className="space-y-3">
      {/* Daily Activity Dashboard (Today) */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
          <h2 className="text-sm font-bold text-slate-200">{t(lang, 'dailyActivity')}</h2>
          <span className="text-xs font-mono text-slate-400">
            {new Date().toLocaleDateString('fr-FR')}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">
              {t(lang, 'purchasesLabel')} ({todayBuyCount})
            </p>
            <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-amber-400 truncate mt-0.5">
              {formatXof(todayBuyTotal)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">
              {t(lang, 'salesLabel')} ({todaySellCount})
            </p>
            <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-400 truncate mt-0.5">
              {formatXof(todaySellTotal)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">{t(lang, 'netProfitLabel')}</p>
            <p
              className={`font-mono tabular-nums text-sm sm:text-base font-bold truncate mt-0.5 ${
                todayNetProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatXof(todayNetProfit)}
            </p>
          </div>
        </div>
      </div>

      {!hasCostBasis && (totalSellPeriod > 0 || todaySellTotal > 0) && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
          {t(lang, 'costBasisMissingNotice')}
        </div>
      )}

      {/* Unified Cash Channels Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {balances.map((b) => (
          <div key={b.method} className="px-3.5 py-2.5 min-w-0">
            <p className="text-xs font-semibold text-slate-500 truncate">
              {shortChannelLabel(b.method)}
            </p>
            <p
              className={`text-sm sm:text-base font-bold font-mono tabular-nums truncate mt-0.5 ${
                b.balance >= 0
                  ? 'text-slate-950 dark:text-white'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatXof(b.balance)}
            </p>
          </div>
        ))}
      </div>

      {/* Multi-currency Breakdown Strip */}
      {hasForeignCurrencyActivity && (
        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
            Ventilation de caisse par devise ({period === 'day' ? 'Jour' : period === 'week' ? 'Semaine' : period === 'month' ? 'Mois' : 'Année'})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {currencyBreakdown.map((cur) => (
              <div
                key={cur.currency}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-bold text-slate-700 dark:text-slate-200">{cur.currency}</span>
                <div className="text-right font-mono tabular-nums">
                  <p
                    className={`font-bold ${
                      cur.net >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {cur.net >= 0 ? '+' : ''}
                    {formatCurrency(cur.net, cur.currency)}
                  </p>
                  {cur.currency !== 'XOF' && (
                    <p className="text-[11px] text-slate-500">≈ {formatXof(cur.equivalentXof)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Period Summary & Export */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                ['day', 'Jour'],
                ['week', 'Semaine'],
                ['month', 'Mois'],
                ['year', 'Année'],
              ] as const
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold ${
                  period === p
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportTransactionsCsv(periodTx, periodExp, shop.name)}
              title="Exporter les opérations de la période en CSV"
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <FileDown className="w-4 h-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setShowBilanPreview(true)}
              title="Aperçu A4 et impression directe du bilan financier"
              className="min-h-[38px] px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap hover:bg-amber-100 dark:hover:bg-amber-950/60"
            >
              <Eye className="w-4 h-4" />
              Aperçu A4
            </button>
            <button
              type="button"
              onClick={() => {
                generateFinancialReportPdf(shop, periodTx, periodExp, periodLabel, {
                  period,
                  operatorName,
                  bilan: bilanMetrics,
                });
                setPdfDownloaded(true);
                if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
                pdfTimerRef.current = setTimeout(() => setPdfDownloaded(false), 2200);
              }}
              title="Générer et télécharger le bilan financier actuel au format PDF A4"
              aria-label="Télécharger le bilan financier PDF (A4)"
              className="min-h-[38px] px-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {pdfDownloaded ? (
                <Check className="w-4 h-4 text-emerald-400 dark:text-slate-950 shrink-0" />
              ) : (
                <FileDown className="w-4 h-4 shrink-0" />
              )}
              <span>{pdfDownloaded ? 'Bilan PDF prêt' : 'Télécharger Bilan PDF'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">{t(lang, 'purchasesLabel')}</p>
            <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-amber-800 dark:text-amber-400 mt-0.5">
              {formatXof(totalBuyPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t(lang, 'salesLabel')}</p>
            <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatXof(totalSellPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t(lang, 'expensesLabel')}</p>
            <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-red-700 dark:text-red-400 mt-0.5">
              {formatXof(totalExpPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">{t(lang, 'netProfitLabel')}</p>
            <p
              className={`font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5 ${
                estimatedNetProfit >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatXof(estimatedNetProfit)}
            </p>
          </div>
        </div>
      </div>

      {/* D3.js Sales Performance Bar Chart (Weekly / Monthly) */}
      <SalesPerformanceChart transactions={transactions} />

      {/* Cash Movements & Expenses Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        {/* Cash Deposits & Withdrawals */}
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'cashMovements')}
            </h3>
            {canManageCash && (
              <button
                type="button"
                onClick={() => setShowCashForm(!showCashForm)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {showCashForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{showCashForm ? t(lang, 'close') : 'Dépôt / Retrait'}</span>
              </button>
            )}
          </div>

          {showCashForm && (
            <form
              onSubmit={handleAddCashAdjustment}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              {cashError && <p className="text-xs font-semibold text-red-600">{cashError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <select
                  value={cashType}
                  onChange={(e) => setCashType(e.target.value as CashAdjustmentType)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
                >
                  <option value="deposit">{t(lang, 'cashDeposit')} (+)</option>
                  <option value="withdrawal">{t(lang, 'cashWithdrawal')} (-)</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value)}
                    placeholder={`Montant ${cashCurrency}`}
                    className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                  <select
                    aria-label={t(lang, 'currencyLabel')}
                    value={cashCurrency}
                    onChange={(e) => setCashCurrency(e.target.value as CurrencyCode)}
                    className="w-20 min-h-[40px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                  >
                    <option value="XOF">FCFA</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <select
                  value={cashMethod}
                  onChange={(e) => setCashMethod(e.target.value as PaymentMethod)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                >
                  {channels.map((m) => (
                    <option key={m} value={m}>
                      {shortChannelLabel(m)}
                    </option>
                  ))}
                </select>
                {cashCurrency !== 'XOF' && Number.isFinite(parseLocaleNumber(cashAmount)) && (
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300 flex items-center">
                    ≈ {formatXof(Math.round(parseLocaleNumber(cashAmount) * getRateToXof(cashCurrency)))}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={cashDesc}
                  onChange={(e) => setCashDesc(e.target.value)}
                  placeholder="Motif..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap"
                >
                  {t(lang, 'save')}
                </button>
              </div>
            </form>
          )}

          {cashAdjustments.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-2">Aucun dépôt ou retrait enregistré.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {cashAdjustments.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    {c.type === 'deposit' ? (
                      <ArrowDownLeft className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {c.description}
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.type === 'deposit' ? 'Dépôt' : 'Retrait'} ·{' '}
                        {shortChannelLabel(c.paymentMethod)} · {c.entryDate}
                        {c.currency && c.currency !== 'XOF' && c.originalAmount !== undefined && (
                          <span className="ml-1.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                            ({formatCurrency(c.originalAmount, c.currency)})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono font-bold tabular-nums text-xs sm:text-sm ${
                        c.type === 'deposit'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {c.type === 'deposit' ? '+' : '-'}
                      {formatXof(c.amountXof)}
                    </span>
                    {canDeleteRecords &&
                      (confirmDeleteCashId === c.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteCashAdjustment(c.id);
                              setConfirmDeleteCashId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                          >
                            {t(lang, 'confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCashId(null)}
                            className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCashId(c.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          className="min-h-[32px] px-2.5 flex items-center justify-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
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

        {/* Expenses */}
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              Dépenses du comptoir
            </h3>
            {canRecordExpenses && (
              <button
                type="button"
                onClick={() => setShowExpenseForm(!showExpenseForm)}
                className="min-h-[36px] px-3 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white text-xs font-bold flex items-center gap-1.5"
              >
                {showExpenseForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{showExpenseForm ? t(lang, 'close') : 'Nouvelle dépense'}</span>
              </button>
            )}
          </div>

          {canRecordExpenses && showExpenseForm && (
            <form
              onSubmit={handleAddExpense}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              {formError && <p className="text-xs font-semibold text-red-600">{formError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                >
                  {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={`Montant ${expCurrency}`}
                    className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                  />
                  <select
                    aria-label={t(lang, 'currencyLabel')}
                    value={expCurrency}
                    onChange={(e) => setExpCurrency(e.target.value as CurrencyCode)}
                    className="w-20 min-h-[40px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                  >
                    <option value="XOF">FCFA</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                >
                  {channels.map((m) => (
                    <option key={m} value={m}>
                      {shortChannelLabel(m)}
                    </option>
                  ))}
                </select>
                {expCurrency !== 'XOF' && Number.isFinite(parseLocaleNumber(amount)) && (
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300 flex items-center">
                    ≈ {formatXof(Math.round(parseLocaleNumber(amount) * getRateToXof(expCurrency)))}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Motif..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-xs sm:text-sm whitespace-nowrap"
                >
                  {t(lang, 'save')}
                </button>
              </div>
            </form>
          )}

          {expenses.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-2">Aucune dépense enregistrée.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {expenses.map((e) => (
                <div key={e.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {e.description}
                    </p>
                    <p className="text-xs text-slate-500">
                      {EXPENSE_LABELS[e.category]} · {shortChannelLabel(e.paymentMethod)} ·{' '}
                      {e.expenseDate}
                      {e.currency && e.currency !== 'XOF' && e.originalAmount !== undefined && (
                        <span className="ml-1.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                          ({formatCurrency(e.originalAmount, e.currency)})
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-xs sm:text-sm text-red-700 dark:text-red-400">
                      -{formatXof(e.amountXof)}
                    </span>
                    {canDeleteRecords &&
                      (confirmDeleteId === e.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteExpense(e.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                          >
                            {t(lang, 'confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(e.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          title={t(lang, 'deleteLabel')}
                          className="min-h-[32px] px-2.5 flex items-center justify-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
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

      <PrintBilanSheet
        open={showBilanPreview}
        onClose={() => setShowBilanPreview(false)}
        shop={shop}
        period={period}
        periodLabel={periodLabel}
        operatorName={operatorName}
        bilan={bilanMetrics}
      />
    </div>
  );
}
