import React, { useState } from 'react';
import { FileDown, Plus, Trash2, Wallet, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { ExpenseCategory, PaymentMethod } from '../../types/domain';
import { formatXof } from '../../utils/goldMath';
import { labelPaymentMethod } from '../../utils/i18n';
import { exportTransactionsCsv, generateFinancialReportPdf } from '../../utils/pdfExport';
import { ExpenseInputSchema } from '../../utils/validation';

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
  const shop = useAppStore((s) => s.shop);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const addExpense = useAppStore((s) => s.addExpense);
  const deleteExpense = useAppStore((s) => s.deleteExpense);

  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('transport');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
    return {
      method,
      balance: inflows - outflowsBuy - outflowsExp,
    };
  });

  const totalBuyPeriod = periodTx
    .filter((t) => t.type === 'buy')
    .reduce((s, t) => s + t.totalXof, 0);
  const totalSellPeriod = periodTx
    .filter((t) => t.type === 'sell')
    .reduce((s, t) => s + t.totalXof, 0);
  const totalExpPeriod = periodExp.reduce((s, e) => s + e.amountXof, 0);
  const netCashflowPeriod = totalSellPeriod - totalBuyPeriod - totalExpPeriod;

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

  const periodLabel =
    period === 'day'
      ? 'Jour'
      : period === 'week'
      ? 'Semaine'
      : period === 'month'
      ? 'Mois'
      : 'Année';

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Cash Channels */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {balances.map((b) => (
          <div
            key={b.method}
            className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
              <span className="truncate">{labelPaymentMethod(b.method, lang)}</span>
              <Wallet className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
            </div>
            <p
              className={`text-base sm:text-lg font-bold font-mono tabular-nums truncate ${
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

      {/* Period Report & Export */}
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold ${
                  period === p
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportTransactionsCsv(periodTx, periodExp, shop.name)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() =>
                generateFinancialReportPdf(shop, periodTx, periodExp, periodLabel)
              }
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              Bilan PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">Achats ({periodLabel})</p>
            <p className="font-mono tabular-nums text-lg font-bold text-amber-800 dark:text-amber-400">
              {formatXof(totalBuyPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ventes ({periodLabel})</p>
            <p className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {formatXof(totalSellPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Dépenses ({periodLabel})</p>
            <p className="font-mono tabular-nums text-lg font-bold text-red-700 dark:text-red-400">
              {formatXof(totalExpPeriod)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Solde période</p>
            <p className="font-mono tabular-nums text-lg font-bold text-slate-950 dark:text-white">
              {formatXof(netCashflowPeriod)}
            </p>
          </div>
        </div>
      </div>

      {/* Collapsible Add Expense Form */}
      {showExpenseForm && (
        <form
          onSubmit={handleAddExpense}
          className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Nouvelle dépense
            </h3>
            <button
              type="button"
              onClick={() => setShowExpenseForm(false)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {formError && <p className="text-xs font-semibold text-red-600">{formError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {channels.map((m) => (
                <option key={m} value={m}>
                  {labelPaymentMethod(m, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Motif (ex: Carburant, acide nitrique, loyer...)"
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-sm whitespace-nowrap"
            >
              Enregistrer dépense
            </button>
          </div>
        </form>
      )}

      {/* Expenses List */}
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-950 dark:text-white">
            Dépenses récentes
          </h3>
          <button
            type="button"
            onClick={() => setShowExpenseForm(!showExpenseForm)}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle dépense</span>
          </button>
        </div>

        {expenses.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Aucune dépense enregistrée.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {expenses.map((e) => (
              <div key={e.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {e.description}
                  </p>
                  <p className="text-xs text-slate-500">
                    {EXPENSE_LABELS[e.category]} · {labelPaymentMethod(e.paymentMethod, lang)} ·{' '}
                    {e.expenseDate}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono font-bold tabular-nums text-red-700 dark:text-red-400">
                    -{formatXof(e.amountXof)}
                  </span>
                  {confirmDeleteId === e.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteExpense(e.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                    >
                      Confirmer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(e.id)}
                      aria-label="Supprimer dépense"
                      title="Supprimer"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
