import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, FileDown, Plus, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { CashAdjustmentType, ExpenseCategory, PaymentMethod } from '../../types/domain';
import { formatXof } from '../../utils/goldMath';
import { t } from '../../utils/i18n';
import { exportTransactionsCsv, generateFinancialReportPdf } from '../../utils/pdfExport';
import { CashAdjustmentSchema, ExpenseInputSchema } from '../../utils/validation';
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
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addExpense = useAppStore((s) => s.addExpense);
  const deleteExpense = useAppStore((s) => s.deleteExpense);
  const addCashAdjustment = useAppStore((s) => s.addCashAdjustment);
  const deleteCashAdjustment = useAppStore((s) => s.deleteCashAdjustment);

  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('transport');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showCashForm, setShowCashForm] = useState(false);
  const [cashType, setCashType] = useState<CashAdjustmentType>('deposit');
  const [cashAmount, setCashAmount] = useState('');
  const [cashMethod, setCashMethod] = useState<PaymentMethod>('cash');
  const [cashDesc, setCashDesc] = useState('');
  const [cashError, setCashError] = useState<string | null>(null);
  const [confirmDeleteCashId, setConfirmDeleteCashId] = useState<string | null>(null);

  const now = Date.now();
  const periodMs =
    period === 'day'
      ? 86400000
      : period === 'week'
      ? 86400000 * 7
      : period === 'month'
      ? 86400000 * 30
      : 86400000 * 365;

  const activeTx = transactions.filter((t) => t.status === 'active');
  const periodTx = activeTx.filter((t) => now - new Date(t.txDate).getTime() <= periodMs);
  const periodExp = expenses.filter((e) => now - new Date(e.expenseDate).getTime() <= periodMs);

  const channels: PaymentMethod[] = ['cash', 'orange_money', 'moov_money', 'bank'];
  const balances = channels.map((method) => {
    const inflows = activeTx
      .filter((t) => t.type === 'sell' && t.paymentMethod === method)
      .reduce((s, t) => s + t.paidXof, 0);
    const outflowsBuy = activeTx
      .filter((t) => t.type === 'buy' && t.paymentMethod === method)
      .reduce((s, t) => s + t.paidXof, 0);
    const outflowsExp = expenses
      .filter((e) => e.paymentMethod === method)
      .reduce((s, e) => s + e.amountXof, 0);
    const cashDeposits = cashAdjustments
      .filter((c) => c.type === 'deposit' && c.paymentMethod === method)
      .reduce((s, c) => s + c.amountXof, 0);
    const cashWithdrawals = cashAdjustments
      .filter((c) => c.type === 'withdrawal' && c.paymentMethod === method)
      .reduce((s, c) => s + c.amountXof, 0);

    return {
      method,
      balance: inflows + cashDeposits - outflowsBuy - outflowsExp - cashWithdrawals,
    };
  });

  const totalBuyPeriod = periodTx
    .filter((t) => t.type === 'buy')
    .reduce((s, t) => s + t.totalXof, 0);
  const totalSellPeriod = periodTx
    .filter((t) => t.type === 'sell')
    .reduce((s, t) => s + t.totalXof, 0);
  const totalExpPeriod = periodExp.reduce((s, e) => s + e.amountXof, 0);

  // Calcul coût d'achat moyen pondéré de l'or fin (24K net) pour la vraie marge sur ventes
  const allBuys = activeTx.filter((t) => t.type === 'buy' && t.netPureWeightGrams > 0);
  const totalBuyPureGrams = allBuys.reduce((s, t) => s + t.netPureWeightGrams, 0);
  const totalBuyAmountAll = allBuys.reduce((s, t) => s + t.totalXof, 0);
  const avgBuyCostPerPureGramXof =
    totalBuyPureGrams > 0 ? totalBuyAmountAll / totalBuyPureGrams : shop.buyPrice24kXof;

  const periodSoldPureGrams = periodTx
    .filter((t) => t.type === 'sell')
    .reduce((s, t) => s + t.netPureWeightGrams, 0);
  const cogsPeriodXof = Math.round(periodSoldPureGrams * avgBuyCostPerPureGramXof);
  const estimatedNetProfit = totalSellPeriod - cogsPeriodXof - totalExpPeriod;

  // Daily activity dashboard (current day)
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayTx = activeTx.filter((t) => t.txDate.slice(0, 10) === todayKey);
  const todayExp = expenses.filter((e) => e.expenseDate === todayKey);
  const todayBuys = todayTx.filter((t) => t.type === 'buy');
  const todaySells = todayTx.filter((t) => t.type === 'sell');
  const todayBuyTotal = todayBuys.reduce((s, t) => s + t.totalXof, 0);
  const todaySellTotal = todaySells.reduce((s, t) => s + t.totalXof, 0);
  const todayExpTotal = todayExp.reduce((s, e) => s + e.amountXof, 0);
  const todaySoldPureGrams = todaySells.reduce((s, t) => s + t.netPureWeightGrams, 0);
  const todayNetProfit =
    todaySellTotal - Math.round(todaySoldPureGrams * avgBuyCostPerPureGramXof) - todayExpTotal;

  const shortChannelLabel = (method: PaymentMethod) => {
    if (method === 'cash') return 'Espèces';
    if (method === 'orange_money') return 'Orange Money';
    if (method === 'moov_money') return 'Moov Money';
    return 'Banque';
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = ExpenseInputSchema.safeParse({
      category,
      amountXof: Number.parseFloat(amount) || 0,
      paymentMethod,
      description,
      expenseDate: new Date().toISOString().slice(0, 10),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addExpense(parsed.data);
    setAmount('');
    setDescription('');
    setShowExpenseForm(false);
  };

  const handleAddCashAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    setCashError(null);
    const parsed = CashAdjustmentSchema.safeParse({
      type: cashType,
      amountXof: Number.parseFloat(cashAmount) || 0,
      paymentMethod: cashMethod,
      description: cashDesc,
      entryDate: new Date().toISOString().slice(0, 10),
    });
    if (!parsed.success) {
      setCashError(parsed.error.issues[0]?.message || 'Vérifiez votre saisie.');
      return;
    }
    addCashAdjustment(parsed.data);
    setCashAmount('');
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
    <div className="space-y-1.5">
      {/* Daily Activity Dashboard (Today) */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-slate-950 dark:bg-slate-900 border border-slate-800 text-white">
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800">
          <h2 className="text-xs font-bold text-slate-200">Activité du jour</h2>
          <span className="text-[11px] font-mono text-slate-400">
            {new Date().toLocaleDateString('fr-FR')}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 pt-1.5">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 truncate">
              Achats ({todayBuys.length})
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-amber-400 truncate">
              {formatXof(todayBuyTotal)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 truncate">
              Ventes ({todaySells.length})
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-400 truncate">
              {formatXof(todaySellTotal)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 truncate">Bénéfice net</p>
            <p
              className={`font-mono tabular-nums text-xs sm:text-sm font-bold truncate ${
                todayNetProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatXof(todayNetProfit)}
            </p>
          </div>
        </div>
      </div>

      {/* Unified Cash Channels Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {balances.map((b) => (
          <div key={b.method} className="px-2.5 py-1.5 min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">
              {shortChannelLabel(b.method)}
            </p>
            <p
              className={`text-sm font-bold font-mono tabular-nums truncate ${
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

      {/* Period Summary & Export */}
      <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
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
                className={`min-h-[26px] px-2 rounded-md text-xs font-bold ${
                  period === p
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => exportTransactionsCsv(periodTx, periodExp, shop.name)}
              className="min-h-[28px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() =>
                generateFinancialReportPdf(shop, periodTx, periodExp, periodLabel)
              }
              className="min-h-[28px] px-2 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Bilan PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-[11px] text-slate-500">Achats</p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-400">
              {formatXof(totalBuyPeriod)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Ventes</p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatXof(totalSellPeriod)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Dépenses</p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-red-700 dark:text-red-400">
              {formatXof(totalExpPeriod)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Bénéfice net</p>
            <p
              className={`font-mono tabular-nums text-xs sm:text-sm font-bold ${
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 items-start">
        {/* Cash Deposits & Withdrawals */}
        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Mouvements caisse
            </h3>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setShowCashForm(!showCashForm)}
                className="min-h-[28px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {showCashForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{showCashForm ? t(lang, 'close') : 'Dépôt / Retrait'}</span>
              </button>
            )}
          </div>

          {showCashForm && (
            <form
              onSubmit={handleAddCashAdjustment}
              className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1"
            >
              {cashError && <p className="text-xs font-semibold text-red-600">{cashError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <select
                  value={cashType}
                  onChange={(e) => setCashType(e.target.value as CashAdjustmentType)}
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="deposit">{t(lang, 'cashDeposit')} (+)</option>
                  <option value="withdrawal">{t(lang, 'cashWithdrawal')} (-)</option>
                </select>
                <input
                  type="number"
                  min="1"
                  required
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  placeholder="Montant FCFA"
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                />
                <select
                  value={cashMethod}
                  onChange={(e) => setCashMethod(e.target.value as PaymentMethod)}
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                >
                  {channels.map((m) => (
                    <option key={m} value={m}>
                      {shortChannelLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  required
                  value={cashDesc}
                  onChange={(e) => setCashDesc(e.target.value)}
                  placeholder="Motif..."
                  className="flex-1 min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap"
                >
                  {t(lang, 'save')}
                </button>
              </div>
            </form>
          )}

          {cashAdjustments.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">Aucun mouvement.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
              {cashAdjustments.map((c) => (
                <div key={c.id} className="py-1 flex items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.type === 'deposit' ? (
                      <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ArrowUpRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate leading-tight">
                        {c.description}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight">
                        {c.type === 'deposit' ? 'Dépôt' : 'Retrait'} ·{' '}
                        {shortChannelLabel(c.paymentMethod)} · {c.entryDate}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`font-mono font-bold tabular-nums text-xs ${
                        c.type === 'deposit'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {c.type === 'deposit' ? '+' : '-'}
                      {formatXof(c.amountXof)}
                    </span>
                    {role === 'admin' &&
                      (confirmDeleteCashId === c.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteCashAdjustment(c.id);
                            setConfirmDeleteCashId(null);
                          }}
                          className="min-h-[26px] px-1.5 rounded-md bg-red-700 text-white text-[11px] font-bold"
                        >
                          {t(lang, 'confirm')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCashId(c.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          className="min-h-[26px] min-w-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Expenses */}
        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Dépenses
            </h3>
            <button
              type="button"
              onClick={() => setShowExpenseForm(!showExpenseForm)}
              className="min-h-[28px] px-2 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white text-xs font-bold flex items-center gap-1"
            >
              {showExpenseForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showExpenseForm ? t(lang, 'close') : 'Dépense'}</span>
            </button>
          </div>

          {showExpenseForm && (
            <form
              onSubmit={handleAddExpense}
              className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1"
            >
              {formError && <p className="text-xs font-semibold text-red-600">{formError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                >
                  {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Montant FCFA"
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold"
                />
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                >
                  {channels.map((m) => (
                    <option key={m} value={m}>
                      {shortChannelLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Motif..."
                  className="flex-1 min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[32px] px-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-xs whitespace-nowrap"
                >
                  {t(lang, 'save')}
                </button>
              </div>
            </form>
          )}

          {expenses.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">Aucune dépense.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
              {expenses.map((e) => (
                <div key={e.id} className="py-1 flex items-center justify-between gap-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate leading-tight">
                      {e.description}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      {EXPENSE_LABELS[e.category]} · {shortChannelLabel(e.paymentMethod)} ·{' '}
                      {e.expenseDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-xs text-red-700 dark:text-red-400">
                      -{formatXof(e.amountXof)}
                    </span>
                    {confirmDeleteId === e.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteExpense(e.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[26px] px-1.5 rounded-md bg-red-700 text-white text-[11px] font-bold"
                      >
                        {t(lang, 'confirm')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(e.id)}
                        aria-label={t(lang, 'deleteLabel')}
                        title={t(lang, 'deleteLabel')}
                        className="min-h-[26px] min-w-[26px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
