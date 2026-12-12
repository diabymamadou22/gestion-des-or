import type {
  CashAdjustment,
  CashExpense,
  ClientContact,
  CurrencyCode,
  ExpenseCategory,
  GoldForm,
  GoldTransaction,
  PaymentMethod,
  StockMovement,
  SupplyStockItem,
} from '../types/domain';
import { generateSafeId, parseLocaleNumber } from './validation';

export type ReportPeriod = 'day' | 'week' | 'month' | 'year';

export function getLocalDateKey(input: string | number | Date = new Date()): string {
  const d =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? null
      : new Date(input);
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  if (!d || Number.isNaN(d.getTime())) {
    return getLocalDateKey(new Date());
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPeriodStartDateKey(period: ReportPeriod, nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const daysBack =
    period === 'day' ? 0 : period === 'week' ? 6 : period === 'month' ? 29 : 364;
  d.setDate(d.getDate() - daysBack);
  return getLocalDateKey(d);
}

export function isDateInPeriod(
  dateInput: string,
  period: ReportPeriod,
  nowMs = Date.now()
): boolean {
  const itemKey = getLocalDateKey(dateInput);
  const startKey = getPeriodStartDateKey(period, nowMs);
  const todayKey = getLocalDateKey(nowMs);
  return itemKey >= startKey && itemKey <= todayKey;
}

export interface ChannelBalance {
  method: PaymentMethod;
  balance: number;
}

export interface FinancialSummary {
  periodTx: GoldTransaction[];
  periodExp: CashExpense[];
  totalBuyPeriod: number;
  totalSellPeriod: number;
  totalExpPeriod: number;
  avgBuyCostPerPureGramXof: number;
  cogsPeriodXof: number;
  estimatedNetProfit: number;
  cashflowNetPeriod: number;
  todayBuyCount: number;
  todaySellCount: number;
  todayBuyTotal: number;
  todaySellTotal: number;
  todayNetProfit: number;
  hasCostBasis: boolean;
  channelBalances: ChannelBalance[];
}

export function computeFinancialSummary(params: {
  transactions: GoldTransaction[];
  expenses: CashExpense[];
  cashAdjustments: CashAdjustment[];
  fallbackBuyPrice24kXof: number;
  period: ReportPeriod;
  nowMs?: number;
}): FinancialSummary {
  const nowMs = params.nowMs ?? Date.now();
  const activeTx = params.transactions.filter((t) => t.status === 'active');

  const periodTx = activeTx.filter((t) => isDateInPeriod(t.txDate, params.period, nowMs));
  const periodExp = params.expenses.filter((e) =>
    isDateInPeriod(e.expenseDate, params.period, nowMs)
  );

  const channels: PaymentMethod[] = ['cash', 'orange_money', 'moov_money', 'bank'];
  const channelBalances: ChannelBalance[] = channels.map((method) => {
    const inflows = activeTx
      .filter((t) => t.type === 'sell' && t.paymentMethod === method)
      .reduce((s, t) => s + t.paidXof, 0);
    const outflowsBuy = activeTx
      .filter((t) => t.type === 'buy' && t.paymentMethod === method)
      .reduce((s, t) => s + Math.max(0, t.paidXof - (t.advanceDeductedXof ?? 0)), 0);
    const outflowsExp = params.expenses
      .filter((e) => e.paymentMethod === method)
      .reduce((s, e) => s + e.amountXof, 0);
    const cashDeposits = params.cashAdjustments
      .filter((c) => c.type === 'deposit' && c.paymentMethod === method)
      .reduce((s, c) => s + c.amountXof, 0);
    const cashWithdrawals = params.cashAdjustments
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

  const allBuys = activeTx.filter((t) => t.type === 'buy' && t.netPureWeightGrams > 0);
  const totalBuyPureGrams = allBuys.reduce((s, t) => s + t.netPureWeightGrams, 0);
  const totalBuyAmountAll = allBuys.reduce((s, t) => s + t.totalXof, 0);
  const hasCostBasis = totalBuyPureGrams > 0 || params.fallbackBuyPrice24kXof > 0;
  const avgBuyCostPerPureGramXof =
    totalBuyPureGrams > 0
      ? totalBuyAmountAll / totalBuyPureGrams
      : Math.max(0, params.fallbackBuyPrice24kXof);

  const periodSoldPureGrams = periodTx
    .filter((t) => t.type === 'sell')
    .reduce((s, t) => s + t.netPureWeightGrams, 0);
  const cogsPeriodXof = Math.round(periodSoldPureGrams * avgBuyCostPerPureGramXof);
  const estimatedNetProfit = totalSellPeriod - cogsPeriodXof - totalExpPeriod;
  const cashflowNetPeriod = totalSellPeriod - totalBuyPeriod - totalExpPeriod;

  const todayKey = getLocalDateKey(nowMs);
  const todayTx = activeTx.filter((t) => getLocalDateKey(t.txDate) === todayKey);
  const todayExp = params.expenses.filter((e) => getLocalDateKey(e.expenseDate) === todayKey);
  const todayBuys = todayTx.filter((t) => t.type === 'buy');
  const todaySells = todayTx.filter((t) => t.type === 'sell');
  const todayBuyTotal = todayBuys.reduce((s, t) => s + t.totalXof, 0);
  const todaySellTotal = todaySells.reduce((s, t) => s + t.totalXof, 0);
  const todayExpTotal = todayExp.reduce((s, e) => s + e.amountXof, 0);
  const todaySoldPureGrams = todaySells.reduce((s, t) => s + t.netPureWeightGrams, 0);
  const todayNetProfit =
    todaySellTotal - Math.round(todaySoldPureGrams * avgBuyCostPerPureGramXof) - todayExpTotal;

  return {
    periodTx,
    periodExp,
    totalBuyPeriod,
    totalSellPeriod,
    totalExpPeriod,
    avgBuyCostPerPureGramXof,
    cogsPeriodXof,
    estimatedNetProfit,
    cashflowNetPeriod,
    todayBuyCount: todayBuys.length,
    todaySellCount: todaySells.length,
    todayBuyTotal,
    todaySellTotal,
    todayNetProfit,
    hasCostBasis,
    channelBalances,
  };
}

export interface ExpenseCategoryBreakdown {
  category: ExpenseCategory;
  totalXof: number;
  count: number;
}

export interface BilanReportMetrics {
  summary: FinancialSummary;
  periodStartKey: string;
  periodEndKey: string;
  buyCount: number;
  sellCount: number;
  expCount: number;
  buyGrossGrams: number;
  buyPureGrams: number;
  sellGrossGrams: number;
  sellPureGrams: number;
  buyPaidPeriod: number;
  sellPaidPeriod: number;
  grossMarginXof: number;
  marginPercent: number;
  totalCashAvailableXof: number;
  receivablesClientsXof: number;
  payablesSuppliersXof: number;
  stockGrossGrams: number;
  stockPureGrams: number;
  stockEstimatedValueXof: number | null;
  periodCashAdjustments: CashAdjustment[];
  periodCashDepositsXof: number;
  periodCashWithdrawalsXof: number;
  expensesByCategory: ExpenseCategoryBreakdown[];
}

export function computeBilanMetrics(params: {
  transactions: GoldTransaction[];
  expenses: CashExpense[];
  cashAdjustments: CashAdjustment[];
  clients: ClientContact[];
  stockMovements: StockMovement[];
  buyPrice24kXof: number;
  period: ReportPeriod;
  nowMs?: number;
}): BilanReportMetrics {
  const nowMs = params.nowMs ?? Date.now();
  const summary = computeFinancialSummary({
    transactions: params.transactions,
    expenses: params.expenses,
    cashAdjustments: params.cashAdjustments,
    fallbackBuyPrice24kXof: params.buyPrice24kXof,
    period: params.period,
    nowMs,
  });

  const periodStartKey = getPeriodStartDateKey(params.period, nowMs);
  const periodEndKey = getLocalDateKey(nowMs);

  const buys = summary.periodTx.filter((t) => t.type === 'buy');
  const sells = summary.periodTx.filter((t) => t.type === 'sell');

  const buyGrossGrams = buys.reduce((s, t) => s + t.grossWeightGrams, 0);
  const buyPureGrams = buys.reduce((s, t) => s + t.netPureWeightGrams, 0);
  const sellGrossGrams = sells.reduce((s, t) => s + t.grossWeightGrams, 0);
  const sellPureGrams = sells.reduce((s, t) => s + t.netPureWeightGrams, 0);

  const buyPaidPeriod = buys.reduce((s, t) => s + t.paidXof, 0);
  const sellPaidPeriod = sells.reduce((s, t) => s + t.paidXof, 0);

  const grossMarginXof = summary.totalSellPeriod - summary.cogsPeriodXof;
  const marginPercent =
    summary.totalSellPeriod > 0 ? (grossMarginXof / summary.totalSellPeriod) * 100 : 0;

  const totalCashAvailableXof = summary.channelBalances.reduce((s, b) => s + b.balance, 0);
  const receivablesClientsXof = params.clients
    .filter((c) => c.balanceXof > 0)
    .reduce((s, c) => s + c.balanceXof, 0);
  const payablesSuppliersXof = params.clients
    .filter((c) => c.balanceXof < 0)
    .reduce((s, c) => s + Math.abs(c.balanceXof), 0);

  const stockGrossGrams = params.stockMovements.reduce((s, m) => s + m.grossDeltaGrams, 0);
  const stockPureGrams = params.stockMovements.reduce((s, m) => s + m.pureDeltaGrams, 0);
  const stockEstimatedValueXof =
    params.buyPrice24kXof > 0 && stockPureGrams >= 0
      ? Math.round(stockPureGrams * params.buyPrice24kXof)
      : null;

  const periodCashAdjustments = params.cashAdjustments.filter((c) =>
    isDateInPeriod(c.entryDate, params.period, nowMs)
  );
  const periodCashDepositsXof = periodCashAdjustments
    .filter((c) => c.type === 'deposit')
    .reduce((s, c) => s + c.amountXof, 0);
  const periodCashWithdrawalsXof = periodCashAdjustments
    .filter((c) => c.type === 'withdrawal')
    .reduce((s, c) => s + c.amountXof, 0);

  const catMap = new Map<ExpenseCategory, { totalXof: number; count: number }>();
  for (const exp of summary.periodExp) {
    const prev = catMap.get(exp.category) ?? { totalXof: 0, count: 0 };
    catMap.set(exp.category, {
      totalXof: prev.totalXof + exp.amountXof,
      count: prev.count + 1,
    });
  }
  const expensesByCategory: ExpenseCategoryBreakdown[] = Array.from(catMap.entries())
    .map(([category, v]) => ({ category, totalXof: v.totalXof, count: v.count }))
    .sort((a, b) => b.totalXof - a.totalXof);

  return {
    summary,
    periodStartKey,
    periodEndKey,
    buyCount: buys.length,
    sellCount: sells.length,
    expCount: summary.periodExp.length,
    buyGrossGrams,
    buyPureGrams,
    sellGrossGrams,
    sellPureGrams,
    buyPaidPeriod,
    sellPaidPeriod,
    grossMarginXof,
    marginPercent,
    totalCashAvailableXof,
    receivablesClientsXof,
    payablesSuppliersXof,
    stockGrossGrams,
    stockPureGrams,
    stockEstimatedValueXof,
    periodCashAdjustments,
    periodCashDepositsXof,
    periodCashWithdrawalsXof,
    expensesByCategory,
  };
}

export interface SettlementPlanResult {
  updatedClient: ClientContact;
  updatedTransactions: GoldTransaction[];
  changedTransactionIds: string[];
  createdCashAdjustment: CashAdjustment | null;
}

/**
 * Synchronizes a client balance adjustment with unpaid client transactions (FIFO) and/or CashAdjustments
 * so that settling a client debt updates transactions & cashbox consistently.
 * Convention:
 * - client.balanceXof > 0: client owes shop -> settling passes amountDelta < 0
 * - client.balanceXof < 0: shop owes client -> settling passes amountDelta > 0
 */
export function computeClientSettlementPlan(params: {
  client: ClientContact;
  amountDeltaXof: number;
  transactions: GoldTransaction[];
  paymentMethod: PaymentMethod;
  note: string;
  actorUid: string;
  nowMs?: number;
}): SettlementPlanResult {
  const nowMs = params.nowMs ?? Date.now();
  const { client, amountDeltaXof, transactions, paymentMethod, note, actorUid } = params;

  const updatedClient: ClientContact = {
    ...client,
    balanceXof: client.balanceXof + amountDeltaXof,
    localUpdatedAt: nowMs,
  };

  let remainingToAllocate = 0;
  let targetTxType: 'sell' | 'buy' | null = null;

  if (client.balanceXof > 0 && amountDeltaXof < 0) {
    remainingToAllocate = Math.min(client.balanceXof, Math.abs(amountDeltaXof));
    targetTxType = 'sell';
  } else if (client.balanceXof < 0 && amountDeltaXof > 0) {
    remainingToAllocate = Math.min(Math.abs(client.balanceXof), amountDeltaXof);
    targetTxType = 'buy';
  }

  if (!targetTxType || remainingToAllocate <= 0) {
    return {
      updatedClient,
      updatedTransactions: transactions,
      changedTransactionIds: [],
      createdCashAdjustment: null,
    };
  }

  const candidateIds = transactions
    .filter(
      (tx) =>
        tx.status === 'active' &&
        tx.type === targetTxType &&
        tx.remainingXof > 0 &&
        (tx.clientId === client.id ||
          (!tx.clientId && tx.clientName.trim().toLowerCase() === client.name.trim().toLowerCase()))
    )
    .sort((a, b) => new Date(a.txDate).getTime() - new Date(b.txDate).getTime())
    .map((tx) => tx.id);

  const candidateOrder = new Map<string, number>();
  const allocById = new Map<string, number>();
  let unallocated = remainingToAllocate;

  for (const id of candidateIds) {
    candidateOrder.set(id, 1);
    if (unallocated <= 0) break;
    const tx = transactions.find((t) => t.id === id);
    if (!tx) continue;
    const applyAmt = Math.min(tx.remainingXof, unallocated);
    if (applyAmt > 0) {
      allocById.set(id, applyAmt);
      unallocated -= applyAmt;
    }
  }

  const changedTransactionIds: string[] = [];
  const updatedTransactions = transactions.map((tx) => {
    const applied = allocById.get(tx.id);
    if (!applied) return tx;
    changedTransactionIds.push(tx.id);
    const nextPaid = Math.min(tx.totalXof, tx.paidXof + applied);
    return {
      ...tx,
      paidXof: nextPaid,
      remainingXof: Math.max(0, tx.totalXof - nextPaid),
      localUpdatedAt: nowMs,
    };
  });

  // Any remaining cash settled that wasn't tied to an active unpaid transaction (e.g., opening balance)
  // is logged as a CashAdjustment so cashbox stays exact.
  const createdCashAdjustment: CashAdjustment | null =
    unallocated > 0
      ? {
          id: generateSafeId('cash'),
          shopId: client.shopId,
          ownerId: client.ownerId,
          memberUids: client.memberUids,
          type: targetTxType === 'sell' ? 'deposit' : 'withdrawal',
          amountXof: Math.round(unallocated),
          paymentMethod,
          clientId: client.id,
          kind: 'settlement',
          description: `${
            targetTxType === 'sell' ? 'Encaissement client' : 'Règlement fournisseur'
          } (${client.name}) · ${note}`.slice(0, 240),
          entryDate: getLocalDateKey(nowMs),
          createdByUid: actorUid,
          localUpdatedAt: nowMs,
        }
      : null;

  return {
    updatedClient,
    updatedTransactions,
    changedTransactionIds,
    createdCashAdjustment,
  };
}

const GOLD_ALERT_FORMS: GoldForm[] = ['nuggets', 'powder', 'ingot', 'jewelry'];

export interface GoldStockAlertItem {
  form: GoldForm;
  grossGrams: number;
  pureGrams: number;
  thresholdGrams: number;
  isDeficit: boolean;
  isLow: boolean;
}

export interface StockAlertSummary {
  byForm: GoldStockAlertItem[];
  goldAlerts: GoldStockAlertItem[];
  supplyAlerts: SupplyStockItem[];
  totalAlertCount: number;
}

export function computeStockAlertSummary(params: {
  stockMovements: StockMovement[];
  minStockThresholds?: Partial<Record<GoldForm, number>>;
  supplyItems: SupplyStockItem[];
}): StockAlertSummary {
  const byForm: GoldStockAlertItem[] = GOLD_ALERT_FORMS.map((form) => {
    const moves = params.stockMovements.filter((m) => m.goldForm === form);
    const grossGrams = moves.reduce((s, m) => s + m.grossDeltaGrams, 0);
    const pureGrams = moves.reduce((s, m) => s + m.pureDeltaGrams, 0);
    const thresholdGrams = params.minStockThresholds?.[form] ?? 0;
    const isDeficit = pureGrams < -0.001;
    const isLow = thresholdGrams > 0 && pureGrams < thresholdGrams;
    return { form, grossGrams, pureGrams, thresholdGrams, isDeficit, isLow };
  });

  const goldAlerts = byForm.filter((item) => item.isDeficit || item.isLow);
  const supplyAlerts = params.supplyItems.filter(
    (item) => item.minThreshold > 0 && item.quantity < item.minThreshold
  );

  return {
    byForm,
    goldAlerts,
    supplyAlerts,
    totalAlertCount: goldAlerts.length + supplyAlerts.length,
  };
}

export interface CurrencyFlowSummary {
  currency: CurrencyCode;
  inflow: number;
  outflow: number;
  net: number;
  equivalentXof: number;
}

export function computeCurrencyBreakdown(params: {
  transactions: GoldTransaction[];
  expenses: CashExpense[];
  cashAdjustments: CashAdjustment[];
  period: ReportPeriod;
  nowMs?: number;
}): CurrencyFlowSummary[] {
  const map: Record<CurrencyCode, CurrencyFlowSummary> = {
    XOF: { currency: 'XOF', inflow: 0, outflow: 0, net: 0, equivalentXof: 0 },
    USD: { currency: 'USD', inflow: 0, outflow: 0, net: 0, equivalentXof: 0 },
    EUR: { currency: 'EUR', inflow: 0, outflow: 0, net: 0, equivalentXof: 0 },
  };

  for (const tx of params.transactions) {
    if (tx.status !== 'active' || !isDateInPeriod(tx.txDate, params.period, params.nowMs)) continue;
    const cur: CurrencyCode = tx.currency || 'XOF';
    const amt =
      cur !== 'XOF' && tx.originalPaidAmount !== undefined ? tx.originalPaidAmount : tx.paidXof;
    if (tx.type === 'sell') {
      map[cur].inflow += amt;
      map[cur].equivalentXof += tx.paidXof;
    } else {
      const cashOutXof = Math.max(0, tx.paidXof - (tx.advanceDeductedXof ?? 0));
      const ratio = tx.paidXof > 0 ? cashOutXof / tx.paidXof : 0;
      map[cur].outflow += amt * ratio;
      map[cur].equivalentXof -= cashOutXof;
    }
  }

  for (const exp of params.expenses) {
    if (!isDateInPeriod(exp.expenseDate, params.period, params.nowMs)) continue;
    const cur: CurrencyCode = exp.currency || 'XOF';
    const amt = cur !== 'XOF' && exp.originalAmount !== undefined ? exp.originalAmount : exp.amountXof;
    map[cur].outflow += amt;
    map[cur].equivalentXof -= exp.amountXof;
  }

  for (const adj of params.cashAdjustments) {
    if (!isDateInPeriod(adj.entryDate, params.period, params.nowMs)) continue;
    const cur: CurrencyCode = adj.currency || 'XOF';
    const amt = cur !== 'XOF' && adj.originalAmount !== undefined ? adj.originalAmount : adj.amountXof;
    if (adj.type === 'deposit') {
      map[cur].inflow += amt;
      map[cur].equivalentXof += adj.amountXof;
    } else {
      map[cur].outflow += amt;
      map[cur].equivalentXof -= adj.amountXof;
    }
  }

  return (['XOF', 'USD', 'EUR'] as CurrencyCode[]).map((c) => ({
    ...map[c],
    net: map[c].inflow - map[c].outflow,
  }));
}

export interface ClientDebtPaymentEval {
  valid: boolean;
  paidAmountXof: number;
  signedDeltaXof: number;
  remainingDebtXof: number;
  maxPayableXof: number;
  exceedsDebt: boolean;
  isInvalid: boolean;
  errorMessage: string | null;
}

/**
 * Evaluates a positive partial or full settlement entered by the user against a client's open debt.
 * Automatically computes the signed delta required by computeClientSettlementPlan:
 * - clientBalanceXof > 0 (client owes shop) => negative delta
 * - clientBalanceXof < 0 (shop owes client) => positive delta
 */
export function evaluateClientDebtPayment(params: {
  clientBalanceXof: number;
  paidInput: string;
}): ClientDebtPaymentEval {
  const debtAbs = Math.max(0, Math.round(Math.abs(params.clientBalanceXof)));
  if (debtAbs <= 0) {
    return {
      valid: false,
      paidAmountXof: 0,
      signedDeltaXof: 0,
      remainingDebtXof: 0,
      maxPayableXof: 0,
      exceedsDebt: false,
      isInvalid: true,
      errorMessage: 'Aucune dette ouverte à régler pour ce client.',
    };
  }

  const trimmed = params.paidInput.trim();
  const parsed = parseLocaleNumber(trimmed);
  if (!trimmed || !Number.isFinite(parsed) || parsed <= 0) {
    return {
      valid: false,
      paidAmountXof: 0,
      signedDeltaXof: 0,
      remainingDebtXof: debtAbs,
      maxPayableXof: debtAbs,
      exceedsDebt: false,
      isInvalid: trimmed !== '',
      errorMessage:
        trimmed === ''
          ? 'Veuillez saisir un montant à régler supérieur à 0.'
          : 'Veuillez saisir un montant valide supérieur à 0.',
    };
  }

  const roundedPaid = Math.round(parsed);
  if (parsed > debtAbs || roundedPaid > debtAbs) {
    return {
      valid: false,
      paidAmountXof: roundedPaid,
      signedDeltaXof: 0,
      remainingDebtXof: 0,
      maxPayableXof: debtAbs,
      exceedsDebt: true,
      isInvalid: false,
      errorMessage: `Le montant saisi ne peut pas dépasser le solde dû (${debtAbs.toLocaleString('fr-FR')} FCFA).`,
    };
  }

  const signedDeltaXof = params.clientBalanceXof > 0 ? -roundedPaid : roundedPaid;
  return {
    valid: true,
    paidAmountXof: roundedPaid,
    signedDeltaXof,
    remainingDebtXof: Math.max(0, debtAbs - roundedPaid),
    maxPayableXof: debtAbs,
    exceedsDebt: false,
    isInvalid: false,
    errorMessage: null,
  };
}

