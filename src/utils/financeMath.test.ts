import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CashAdjustment,
  CashExpense,
  ClientContact,
  GoldTransaction,
  StockMovement,
  SupplyStockItem,
} from '../types/domain';
import {
  computeBilanMetrics,
  computeClientSettlementPlan,
  computeFinancialSummary,
  computeStockAlertSummary,
  evaluateClientDebtPayment,
  getLocalDateKey,
  isDateInPeriod,
} from './financeMath';
import { sanitizeCsvCell } from './pdfExport';
import { mergeLastWriteWins } from './syncMerge';

const baseShopMeta = {
  shopId: 'shop_1',
  ownerId: 'u_1',
  memberUids: ['u_1'],
};

test('isDateInPeriod handles YYYY-MM-DD expenseDate for day period regardless of current time', () => {
  // Evening local time where old 86400000ms check on YYYY-MM-DD (00:00Z) could misbehave across offsets
  const noonToday = new Date(2026, 10, 29, 23, 30, 0).getTime();
  const todayStr = getLocalDateKey(noonToday);
  assert.equal(isDateInPeriod(todayStr, 'day', noonToday), true);
  assert.equal(isDateInPeriod('2026-11-28', 'day', noonToday), false);
  assert.equal(isDateInPeriod('2026-11-25', 'week', noonToday), true);
});

test('computeFinancialSummary calculates COGS net profit and unified cash balances accurately', () => {
  const nowMs = new Date(2026, 10, 29, 14, 0, 0).getTime();
  const todayKey = getLocalDateKey(nowMs);

  const transactions: GoldTransaction[] = [
    {
      ...baseShopMeta,
      id: 'tx_buy',
      receiptNumber: 'SG-2026-0001',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'buy',
      status: 'active',
      clientName: 'Orpailleur A',
      goldForm: 'nuggets',
      grossWeightGrams: 10,
      purityThousandths: 1000,
      pureWeightGrams: 10,
      lossPercent: 0,
      netPureWeightGrams: 10,
      unitPriceXof: 70000,
      totalXof: 700000,
      paidXof: 700000,
      remainingXof: 0,
      paymentMethod: 'cash',
      txDate: new Date(nowMs - 3600_000).toISOString(),
      localUpdatedAt: nowMs - 3600_000,
    },
    {
      ...baseShopMeta,
      id: 'tx_sell',
      receiptNumber: 'SG-2026-0002',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientName: 'Acheteur B',
      goldForm: 'ingot',
      grossWeightGrams: 5,
      purityThousandths: 1000,
      pureWeightGrams: 5,
      lossPercent: 0,
      netPureWeightGrams: 5,
      unitPriceXof: 75000,
      totalXof: 375000,
      paidXof: 300000,
      remainingXof: 75000,
      paymentMethod: 'orange_money',
      txDate: new Date(nowMs).toISOString(),
      localUpdatedAt: nowMs,
    },
  ];

  const expenses: CashExpense[] = [
    {
      ...baseShopMeta,
      id: 'exp_1',
      category: 'transport',
      amountXof: 10000,
      paymentMethod: 'cash',
      description: 'Transport',
      expenseDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const cashAdjustments: CashAdjustment[] = [
    {
      ...baseShopMeta,
      id: 'cash_1',
      type: 'deposit',
      amountXof: 1000000,
      paymentMethod: 'cash',
      description: 'Fond de caisse',
      entryDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const summary = computeFinancialSummary({
    transactions,
    expenses,
    cashAdjustments,
    fallbackBuyPrice24kXof: 70000,
    period: 'day',
    nowMs,
  });

  // COGS for 5g sold at avg buy cost 70,000 = 350,000; gross margin = 25,000; minus 10,000 exp = 15,000
  assert.equal(summary.cogsPeriodXof, 350000);
  assert.equal(summary.estimatedNetProfit, 15000);
  assert.equal(summary.todayNetProfit, 15000);

  const cashBal = summary.channelBalances.find((b) => b.method === 'cash')?.balance;
  const omBal = summary.channelBalances.find((b) => b.method === 'orange_money')?.balance;
  assert.equal(cashBal, 1000000 - 700000 - 10000);
  assert.equal(omBal, 300000);
});

test('computeClientSettlementPlan settles unpaid transactions FIFO and logs excess as cash adjustment', () => {
  const nowMs = Date.now();
  const client: ClientContact = {
    ...baseShopMeta,
    id: 'cli_1',
    name: 'Diallo Export',
    kind: 'buyer',
    balanceXof: 150000, // owes 150k: 100k from tx_1 + 50k opening balance
    localUpdatedAt: nowMs,
  };
  const transactions: GoldTransaction[] = [
    {
      ...baseShopMeta,
      id: 'tx_1',
      receiptNumber: 'SG-2026-0010',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientId: 'cli_1',
      clientName: 'Diallo Export',
      goldForm: 'ingot',
      grossWeightGrams: 5,
      purityThousandths: 999,
      pureWeightGrams: 4.995,
      lossPercent: 0,
      netPureWeightGrams: 4.995,
      unitPriceXof: 72000,
      totalXof: 359640,
      paidXof: 259640,
      remainingXof: 100000,
      paymentMethod: 'bank',
      txDate: new Date(nowMs - 10000).toISOString(),
      localUpdatedAt: nowMs - 10000,
    },
  ];

  const plan = computeClientSettlementPlan({
    client,
    amountDeltaXof: -150000,
    transactions,
    paymentMethod: 'cash',
    note: 'Solde complet',
    actorUid: 'u_1',
    nowMs,
  });

  assert.equal(plan.updatedClient.balanceXof, 0);
  assert.deepEqual(plan.changedTransactionIds, ['tx_1']);
  assert.equal(plan.updatedTransactions[0].remainingXof, 0);
  assert.equal(plan.updatedTransactions[0].paidXof, 359640);
  assert.ok(plan.createdCashAdjustment);
  assert.equal(plan.createdCashAdjustment?.type, 'deposit');
  assert.equal(plan.createdCashAdjustment?.amountXof, 50000);
  assert.equal(plan.createdCashAdjustment?.paymentMethod, 'cash');
});

test('getLocalDateKey formats local calendar date from ISO timestamp consistently', () => {
  const localLateNight = new Date(2026, 10, 29, 23, 45, 0);
  assert.equal(getLocalDateKey(localLateNight.toISOString()), '2026-11-29');
  assert.equal(getLocalDateKey('2026-11-29'), '2026-11-29');
});

test('sanitizeCsvCell escapes spreadsheet formula injection prefixes and quotes', () => {
  assert.equal(sanitizeCsvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `"'+SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell(' -1+1'), `"' -1+1"`);
  assert.equal(sanitizeCsvCell('@HYPERLINK'), `"'@HYPERLINK"`);
  assert.equal(sanitizeCsvCell('Client "Or"'), `'"Client ""Or"""'`.slice(1, -1));
  assert.equal(sanitizeCsvCell('Moussa "Diallo"'), '"Moussa ""Diallo"""');
});

test('computeBilanMetrics aggregates income statement, stock, receivables/payables, and expense breakdown', () => {
  const nowMs = new Date(2026, 10, 29, 15, 0, 0).getTime();
  const todayKey = getLocalDateKey(nowMs);

  const transactions: GoldTransaction[] = [
    {
      ...baseShopMeta,
      id: 'tx_b1',
      receiptNumber: 'SG-2026-0101',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'buy',
      status: 'active',
      clientName: 'Orpailleur 1',
      goldForm: 'nuggets',
      grossWeightGrams: 10,
      purityThousandths: 1000,
      pureWeightGrams: 10,
      lossPercent: 0,
      netPureWeightGrams: 10,
      unitPriceXof: 50000,
      totalXof: 500000,
      paidXof: 400000,
      remainingXof: 100000,
      paymentMethod: 'cash',
      txDate: new Date(nowMs - 3600_000).toISOString(),
      localUpdatedAt: nowMs - 3600_000,
    },
    {
      ...baseShopMeta,
      id: 'tx_s1',
      receiptNumber: 'SG-2026-0102',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientName: 'Export SA',
      goldForm: 'ingot',
      grossWeightGrams: 4,
      purityThousandths: 1000,
      pureWeightGrams: 4,
      lossPercent: 0,
      netPureWeightGrams: 4,
      unitPriceXof: 55000,
      totalXof: 220000,
      paidXof: 200000,
      remainingXof: 20000,
      paymentMethod: 'bank',
      txDate: new Date(nowMs).toISOString(),
      localUpdatedAt: nowMs,
    },
  ];

  const expenses: CashExpense[] = [
    {
      ...baseShopMeta,
      id: 'e1',
      category: 'transport',
      amountXof: 8000,
      paymentMethod: 'cash',
      description: 'Carburant',
      expenseDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
    {
      ...baseShopMeta,
      id: 'e2',
      category: 'transport',
      amountXof: 4000,
      paymentMethod: 'cash',
      description: 'Péage',
      expenseDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const cashAdjustments: CashAdjustment[] = [
    {
      ...baseShopMeta,
      id: 'ca1',
      type: 'deposit',
      amountXof: 1000000,
      paymentMethod: 'cash',
      description: 'Ouverture',
      entryDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const clients: ClientContact[] = [
    {
      ...baseShopMeta,
      id: 'c1',
      name: 'Orpailleur 1',
      kind: 'seller',
      balanceXof: -100000,
      localUpdatedAt: nowMs,
    },
    {
      ...baseShopMeta,
      id: 'c2',
      name: 'Export SA',
      kind: 'buyer',
      balanceXof: 20000,
      localUpdatedAt: nowMs,
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      ...baseShopMeta,
      id: 'sm1',
      goldForm: 'nuggets',
      movementType: 'purchase',
      grossDeltaGrams: 10,
      pureDeltaGrams: 10,
      reason: 'Achat',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
    {
      ...baseShopMeta,
      id: 'sm2',
      goldForm: 'ingot',
      movementType: 'sale',
      grossDeltaGrams: -4,
      pureDeltaGrams: -4,
      reason: 'Vente',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const bilan = computeBilanMetrics({
    transactions,
    expenses,
    cashAdjustments,
    clients,
    stockMovements,
    buyPrice24kXof: 50000,
    period: 'month',
    nowMs,
  });

  assert.equal(bilan.buyCount, 1);
  assert.equal(bilan.sellCount, 1);
  assert.equal(bilan.expCount, 2);
  assert.equal(bilan.grossMarginXof, 20000); // 220k - (4 * 50k)
  assert.equal(bilan.summary.estimatedNetProfit, 8000); // 20k - 12k
  assert.equal(bilan.totalCashAvailableXof, 1000000 - 400000 - 12000 + 200000);
  assert.equal(bilan.receivablesClientsXof, 20000);
  assert.equal(bilan.payablesSuppliersXof, 100000);
  assert.equal(bilan.stockPureGrams, 6);
  assert.equal(bilan.stockEstimatedValueXof, 300000);
  assert.equal(bilan.expensesByCategory.length, 1);
  assert.equal(bilan.expensesByCategory[0].totalXof, 12000);
  assert.equal(bilan.expensesByCategory[0].count, 2);
});

test('computeFinancialSummary flags missing cost basis and computeBilanMetrics exposes negative stock deficit', () => {
  const nowMs = new Date(2026, 10, 29, 16, 0, 0).getTime();
  const transactions: GoldTransaction[] = [
    {
      ...baseShopMeta,
      id: 'tx_s_only',
      receiptNumber: 'SG-2026-0200',
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientName: 'Acheteur Z',
      goldForm: 'nuggets',
      grossWeightGrams: 5,
      purityThousandths: 1000,
      pureWeightGrams: 5,
      lossPercent: 0,
      netPureWeightGrams: 5,
      unitPriceXof: 60000,
      totalXof: 300000,
      paidXof: 300000,
      remainingXof: 0,
      paymentMethod: 'cash',
      txDate: new Date(nowMs).toISOString(),
      localUpdatedAt: nowMs,
    },
  ];
  const stockMovements: StockMovement[] = [
    {
      ...baseShopMeta,
      id: 'sm_neg',
      goldForm: 'nuggets',
      movementType: 'sale',
      grossDeltaGrams: -5,
      pureDeltaGrams: -5,
      reason: 'Vente sans stock',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const bilan = computeBilanMetrics({
    transactions,
    expenses: [],
    cashAdjustments: [],
    clients: [],
    stockMovements,
    buyPrice24kXof: 0,
    period: 'day',
    nowMs,
  });

  assert.equal(bilan.summary.hasCostBasis, false);
  assert.equal(bilan.stockGrossGrams, -5);
  assert.equal(bilan.stockPureGrams, -5);
  assert.equal(bilan.stockEstimatedValueXof, null);
});

test('computeStockAlertSummary counts gold deficits, gold low thresholds, and low equipment supplies accurately', () => {
  const nowMs = Date.now();
  const stockMovements: StockMovement[] = [
    {
      ...baseShopMeta,
      id: 'sm_nuggets',
      goldForm: 'nuggets',
      movementType: 'purchase',
      grossDeltaGrams: 12,
      pureDeltaGrams: 10,
      reason: 'Achat pépites',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
    {
      ...baseShopMeta,
      id: 'sm_powder',
      goldForm: 'powder',
      movementType: 'sale',
      grossDeltaGrams: -2,
      pureDeltaGrams: -2,
      reason: 'Déficit poudre',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
    {
      ...baseShopMeta,
      id: 'sm_ingot',
      goldForm: 'ingot',
      movementType: 'purchase',
      grossDeltaGrams: 50,
      pureDeltaGrams: 50,
      reason: 'Lingot OK',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];
  const supplyItems: SupplyStockItem[] = [
    {
      id: 'sup_1',
      name: 'Acide nitrique',
      category: 'acid',
      quantity: 2,
      unit: 'flacons',
      minThreshold: 3,
      localUpdatedAt: nowMs,
    },
    {
      id: 'sup_2',
      name: 'Creuset graphite',
      category: 'crucible',
      quantity: 3,
      unit: 'pcs',
      minThreshold: 3, // equal to threshold -> not strictly below
      localUpdatedAt: nowMs,
    },
    {
      id: 'sup_3',
      name: 'Balance secours',
      category: 'scale',
      quantity: 0,
      unit: 'pcs',
      minThreshold: 0, // threshold disabled
      localUpdatedAt: nowMs,
    },
  ];

  const summary = computeStockAlertSummary({
    stockMovements,
    minStockThresholds: { nuggets: 15, ingot: 40 },
    supplyItems,
  });

  // nuggets (10 < 15 -> low), powder (-2 -> deficit), ingot (50 >= 40 -> ok), jewelry (0, threshold 0 -> ok)
  assert.equal(summary.goldAlerts.length, 2);
  assert.deepEqual(
    summary.goldAlerts.map((a) => a.form),
    ['nuggets', 'powder']
  );
  // sup_1 (2 < 3 -> low), sup_2 (3 === 3 -> ok), sup_3 (threshold 0 -> disabled)
  assert.equal(summary.supplyAlerts.length, 1);
  assert.equal(summary.supplyAlerts[0].id, 'sup_1');
  assert.equal(summary.totalAlertCount, 3);
});

test('mergeLastWriteWins preserves newer local records, resolves newer remote conflicts, and adds new remote records', () => {
  const local = [
    { id: 'a', value: 'local-old', localUpdatedAt: 100 },
    { id: 'b', value: 'local-new', localUpdatedAt: 300 },
  ];
  const remote = [
    { id: 'a', value: 'remote-new', localUpdatedAt: 200 },
    { id: 'b', value: 'remote-old', localUpdatedAt: 250 },
    { id: 'c', value: 'remote-added', localUpdatedAt: 150 },
  ];

  const { merged, conflictsResolved } = mergeLastWriteWins(local, remote);
  assert.equal(conflictsResolved, 1);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((x) => x.id === 'a')?.value, 'remote-new');
  assert.equal(merged.find((x) => x.id === 'b')?.value, 'local-new');
  assert.equal(merged.find((x) => x.id === 'c')?.value, 'remote-added');
});

test('computeFinancialSummary remains consistent when an edited transaction reduces totalXof and clamps paidXof', () => {
  const nowMs = new Date(2026, 10, 30, 10, 0, 0).getTime();
  // Originally sold for 500,000 paid in cash, then edited down to 400,000 with clamped paidXof = 400,000
  const editedSell: GoldTransaction = {
    ...baseShopMeta,
    id: 'tx_edited',
    receiptNumber: 'SG-2026-0301',
    createdByUid: 'u_1',
    createdByName: 'Patron',
    type: 'sell',
    status: 'active',
    clientName: 'Client X',
    goldForm: 'nuggets',
    grossWeightGrams: 8,
    purityThousandths: 1000,
    pureWeightGrams: 8,
    lossPercent: 0,
    netPureWeightGrams: 8,
    unitPriceXof: 50000,
    totalXof: 400000,
    paidXof: 400000,
    remainingXof: 0,
    paymentMethod: 'cash',
    txDate: new Date(nowMs).toISOString(),
    localUpdatedAt: nowMs,
  };

  const summary = computeFinancialSummary({
    transactions: [editedSell],
    expenses: [],
    cashAdjustments: [],
    fallbackBuyPrice24kXof: 45000,
    period: 'day',
    nowMs,
  });

  const cashBal = summary.channelBalances.find((b) => b.method === 'cash')?.balance;
  assert.equal(cashBal, 400000);
});

test('evaluateClientDebtPayment handles partial payments on receivables and payables with automatic sign and overpayment guard', () => {
  // Receivable: client owes shop +150 000 FCFA -> user types "50 000" -> signedDelta -50000, remaining 100000
  const recvPartial = evaluateClientDebtPayment({
    clientBalanceXof: 150000,
    paidInput: '50 000',
  });
  assert.equal(recvPartial.valid, true);
  assert.equal(recvPartial.paidAmountXof, 50000);
  assert.equal(recvPartial.signedDeltaXof, -50000);
  assert.equal(recvPartial.remainingDebtXof, 100000);
  assert.equal(recvPartial.exceedsDebt, false);

  // Payable: shop owes supplier -200 000 FCFA -> user types "75 000" -> signedDelta +75000, remaining 125000
  const payPartial = evaluateClientDebtPayment({
    clientBalanceXof: -200000,
    paidInput: '75 000',
  });
  assert.equal(payPartial.valid, true);
  assert.equal(payPartial.paidAmountXof, 75000);
  assert.equal(payPartial.signedDeltaXof, 75000);
  assert.equal(payPartial.remainingDebtXof, 125000);

  // Overpayment blocked
  const over = evaluateClientDebtPayment({
    clientBalanceXof: 150000,
    paidInput: '200 000',
  });
  assert.equal(over.valid, false);
  assert.equal(over.exceedsDebt, true);

  // Zero / empty / negative rejected
  assert.equal(
    evaluateClientDebtPayment({ clientBalanceXof: 150000, paidInput: '0' }).valid,
    false
  );
  assert.equal(
    evaluateClientDebtPayment({ clientBalanceXof: 150000, paidInput: '' }).valid,
    false
  );

  // Integration check with computeClientSettlementPlan on partial payment
  const nowMs = Date.now();
  const supplier: ClientContact = {
    ...baseShopMeta,
    id: 'cli_sup',
    name: 'Orpailleur Kangaba',
    kind: 'seller',
    balanceXof: -200000,
    localUpdatedAt: nowMs,
  };
  const buyTx: GoldTransaction = {
    ...baseShopMeta,
    id: 'tx_buy_part',
    receiptNumber: 'SG-2026-0401',
    createdByUid: 'u_1',
    createdByName: 'Patron',
    type: 'buy',
    status: 'active',
    clientId: 'cli_sup',
    clientName: 'Orpailleur Kangaba',
    goldForm: 'nuggets',
    grossWeightGrams: 10,
    purityThousandths: 916.6,
    pureWeightGrams: 9.166,
    lossPercent: 0,
    netPureWeightGrams: 9.166,
    unitPriceXof: 50000,
    totalXof: 458300,
    paidXof: 258300,
    remainingXof: 200000,
    paymentMethod: 'cash',
    txDate: new Date(nowMs - 5000).toISOString(),
    localUpdatedAt: nowMs - 5000,
  };
  const plan = computeClientSettlementPlan({
    client: supplier,
    amountDeltaXof: payPartial.signedDeltaXof,
    transactions: [buyTx],
    paymentMethod: 'orange_money',
    note: 'Paiement partiel',
    actorUid: 'u_1',
    nowMs,
  });
  assert.equal(plan.updatedClient.balanceXof, -125000);
  assert.equal(plan.updatedTransactions[0].paidXof, 333300);
  assert.equal(plan.updatedTransactions[0].remainingXof, 125000);
  assert.equal(plan.createdCashAdjustment, null);
});

