import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CashAdjustment,
  CashExpense,
  GoldTransaction,
  ShopConfig,
  SmeltingLot,
  StockMovement,
  SupplyStockItem,
} from '../types/domain';
import { computeAppAlerts } from './alerts';
import {
  computeCurrencyBreakdown,
  computeFinancialSummary,
  getLocalDateKey,
} from './financeMath';
import { computeGoldStockDeltas } from './goldMath';
import { evaluatePartialPayment, formatMoneyInput, parseLocaleNumber } from './validation';

const baseShop: ShopConfig = {
  id: 'shop_1',
  name: 'SanuGold Test',
  address: 'Bamako',
  phone: '+223 70 00 00 00',
  ownerId: 'u_1',
  memberUids: ['u_1'],
  teamMembers: [],
  defaultCurrency: 'XOF',
  defaultUnit: 'g',
  lossPercent: 0,
  buyPrice24kXof: 48000,
  sellPrice24kXof: 51000,
  worldGoldUsdOz: 2650,
  usdToXof: 615,
  eurToXof: 655.957,
  marginPercent: 3,
  alertThresholdXof: 50000,
  creditAlertDays: 7,
  minStockThresholds: { nuggets: 20 },
  nextReceiptSeq: 1,
};

test('computeAppAlerts surfaces overdue credits, 24K threshold, low stock/supplies, and open smelting lots', () => {
  const nowMs = new Date(2026, 11, 2, 12, 0, 0).getTime();
  const tenDaysAgoIso = new Date(nowMs - 10 * 86400000).toISOString();

  const transactions: GoldTransaction[] = [
    {
      id: 'tx_overdue',
      receiptNumber: 'SG-2026-0099',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientName: 'Client Retard',
      goldForm: 'ingot',
      grossWeightGrams: 10,
      purityThousandths: 999,
      pureWeightGrams: 9.99,
      lossPercent: 0,
      netPureWeightGrams: 9.99,
      unitPriceXof: 51000,
      totalXof: 509490,
      paidXof: 200000,
      remainingXof: 309490,
      paymentMethod: 'cash',
      txDate: tenDaysAgoIso,
      localUpdatedAt: nowMs - 10 * 86400000,
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'stk_1',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      goldForm: 'nuggets',
      movementType: 'purchase',
      grossDeltaGrams: 10,
      pureDeltaGrams: 10,
      reason: 'Stock faible',
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const supplyItems: SupplyStockItem[] = [
    {
      id: 'sup_1',
      name: 'Acide 18K',
      category: 'acid',
      quantity: 1,
      unit: 'flacon',
      minThreshold: 3,
      localUpdatedAt: nowMs,
    },
  ];

  const smeltingLots: SmeltingLot[] = [
    {
      id: 'smelt_1',
      lotNumber: 'FONTE-2026-001',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      sourceForm: 'powder',
      targetForm: 'ingot',
      status: 'in_progress',
      grossInputGrams: 50,
      estimatedPureGrams: 44,
      startedAt: tenDaysAgoIso,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const alerts = computeAppAlerts({
    transactions,
    stockMovements,
    supplyItems,
    smeltingLots,
    shop: baseShop,
    nowMs,
  });

  const ids = alerts.map((a) => a.id);
  assert.ok(ids.includes('overdue-credits'));
  assert.ok(ids.includes('rate-threshold'));
  assert.ok(ids.includes('stock-nuggets'));
  assert.ok(ids.includes('supply-low'));
  assert.ok(ids.includes('smelting-pending'));
  assert.equal(alerts.length, 5);
});

test('computeFinancialSummary and computeCurrencyBreakdown do not double-count deducted advances and track multi-currency flows', () => {
  const nowMs = new Date(2026, 11, 2, 12, 0, 0).getTime();
  const todayKey = getLocalDateKey(nowMs);

  // Day 1/2: 200k advance paid out in cash + 1000 USD cash deposit
  const cashAdjustments: CashAdjustment[] = [
    {
      id: 'adv_1',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      type: 'withdrawal',
      amountXof: 200000,
      paymentMethod: 'cash',
      clientId: 'cli_miner',
      kind: 'advance',
      description: 'Avance terrain',
      entryDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs - 3600000,
    },
    {
      id: 'dep_usd',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      type: 'deposit',
      amountXof: 615000,
      paymentMethod: 'cash',
      currency: 'USD',
      exchangeRateToXof: 615,
      originalAmount: 1000,
      description: 'Apport USD',
      entryDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs - 3600000,
    },
  ];

  // Buy worth 500k total, 200k deducted from advance, 300k paid in cash today
  const transactions: GoldTransaction[] = [
    {
      id: 'tx_buy_adv',
      receiptNumber: 'SG-2026-0100',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'buy',
      status: 'active',
      clientId: 'cli_miner',
      clientName: 'Orpailleur Kangaba',
      goldForm: 'nuggets',
      grossWeightGrams: 10,
      purityThousandths: 1000,
      pureWeightGrams: 10,
      lossPercent: 0,
      netPureWeightGrams: 10,
      unitPriceXof: 50000,
      totalXof: 500000,
      paidXof: 500000,
      advanceDeductedXof: 200000,
      remainingXof: 0,
      paymentMethod: 'cash',
      txDate: new Date(nowMs).toISOString(),
      localUpdatedAt: nowMs,
    },
    // USD sale: 1000 USD (615,000 XOF) received
    {
      id: 'tx_sell_usd',
      receiptNumber: 'SG-2026-0101',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      createdByUid: 'u_1',
      createdByName: 'Patron',
      type: 'sell',
      status: 'active',
      clientName: 'Export Dubaï',
      goldForm: 'ingot',
      grossWeightGrams: 10,
      purityThousandths: 1000,
      pureWeightGrams: 10,
      lossPercent: 0,
      netPureWeightGrams: 10,
      unitPriceXof: 61500,
      totalXof: 615000,
      paidXof: 615000,
      remainingXof: 0,
      paymentMethod: 'cash',
      currency: 'USD',
      exchangeRateToXof: 615,
      originalTotalAmount: 1000,
      originalPaidAmount: 1000,
      txDate: new Date(nowMs).toISOString(),
      localUpdatedAt: nowMs,
    },
  ];

  // EUR expense: 50 EUR (32,798 XOF)
  const expenses: CashExpense[] = [
    {
      id: 'exp_eur',
      shopId: 'shop_1',
      ownerId: 'u_1',
      memberUids: ['u_1'],
      category: 'transport',
      amountXof: 32798,
      paymentMethod: 'cash',
      currency: 'EUR',
      exchangeRateToXof: 655.957,
      originalAmount: 50,
      description: 'Fret DHL',
      expenseDate: todayKey,
      createdByUid: 'u_1',
      localUpdatedAt: nowMs,
    },
  ];

  const summary = computeFinancialSummary({
    transactions,
    expenses,
    cashAdjustments,
    fallbackBuyPrice24kXof: 48000,
    period: 'day',
    nowMs,
  });

  // Cash balance = +615,000 (USD dep) - 200,000 (advance) - 300,000 (buy net cash) + 615,000 (USD sell) - 32,798 (EUR exp) = 697,202
  const cashBal = summary.channelBalances.find((b) => b.method === 'cash')?.balance;
  assert.equal(cashBal, 697202);

  const breakdown = computeCurrencyBreakdown({
    transactions,
    expenses,
    cashAdjustments,
    period: 'day',
    nowMs,
  });
  const xofRow = breakdown.find((c) => c.currency === 'XOF')!;
  const usdRow = breakdown.find((c) => c.currency === 'USD')!;
  const eurRow = breakdown.find((c) => c.currency === 'EUR')!;

  assert.equal(xofRow.outflow, 500000); // 200k advance + 300k net cash buy
  assert.equal(xofRow.net, -500000);
  assert.equal(usdRow.inflow, 2000); // 1000 deposit + 1000 sell
  assert.equal(usdRow.net, 2000);
  assert.equal(eurRow.outflow, 50);
  assert.equal(eurRow.net, -50);
});

test('evaluatePartialPayment blocks amounts exceeding total and calculates remaining credit accurately', () => {
  // Normal partial payment
  const partial = evaluatePartialPayment({
    payFull: false,
    totalXof: 1000000,
    paidInput: '350000',
  });
  assert.equal(partial.valid, true);
  assert.equal(partial.totalPaidXof, 350000);
  assert.equal(partial.remainingXof, 650000);
  assert.equal(partial.exceedsTotal, false);

  // Empty input => 0 paid today (full credit)
  const fullCredit = evaluatePartialPayment({
    payFull: false,
    totalXof: 1000000,
    paidInput: '',
  });
  assert.equal(fullCredit.valid, true);
  assert.equal(fullCredit.totalPaidXof, 0);
  assert.equal(fullCredit.remainingXof, 1000000);

  // Exceeding total => rejected
  const overTotal = evaluatePartialPayment({
    payFull: false,
    totalXof: 1000000,
    paidInput: '1200000',
  });
  assert.equal(overTotal.valid, false);
  assert.equal(overTotal.exceedsTotal, true);
  assert.equal(overTotal.maxCashAllowedXof, 1000000);

  // Advance deduction reduces max cash allowed
  const withAdvance = evaluatePartialPayment({
    payFull: false,
    totalXof: 1000000,
    paidInput: '850000',
    advanceDeductedXof: 200000,
  });
  assert.equal(withAdvance.valid, false);
  assert.equal(withAdvance.exceedsTotal, true);
  assert.equal(withAdvance.maxCashAllowedXof, 800000);

  // Negative amount => rejected
  const negative = evaluatePartialPayment({
    payFull: false,
    totalXof: 1000000,
    paidInput: '-5000',
  });
  assert.equal(negative.valid, false);
  assert.equal(negative.isNegativeOrInvalid, true);
});

test('computeGoldStockDeltas converts gross weight and carat into signed stock deltas', () => {
  const incoming22k = computeGoldStockDeltas({
    direction: 'in',
    grossGrams: 24,
    carat: 22,
  });
  assert.equal(incoming22k.grossDeltaGrams, 24);
  assert.equal(incoming22k.pureDeltaGrams, 22);

  const outgoing18k = computeGoldStockDeltas({
    direction: 'out',
    grossGrams: 10,
    carat: 18,
  });
  assert.equal(outgoing18k.grossDeltaGrams, -10);
  assert.equal(outgoing18k.pureDeltaGrams, -7.5);

  const customOverride = computeGoldStockDeltas({
    direction: 'in',
    grossGrams: 50,
    carat: 22,
    pureGramsOverride: 44.125,
  });
  assert.equal(customOverride.grossDeltaGrams, 50);
  assert.equal(customOverride.pureDeltaGrams, 44.125);
});

test('formatMoneyInput groups digits by 3 with spaces and roundtrips through parseLocaleNumber', () => {
  assert.equal(formatMoneyInput('50000'), '50 000');
  assert.equal(formatMoneyInput('1250000'), '1 250 000');
  assert.equal(formatMoneyInput('45 000abc'), '45 000');
  assert.equal(formatMoneyInput('1250,50', { allowDecimal: true }), '1 250,50');
  assert.equal(formatMoneyInput('1250.5', { allowDecimal: true }), '1 250.5');
  assert.equal(formatMoneyInput('-50000', { allowNegative: true }), '-50 000');
  assert.equal(formatMoneyInput('-', { allowNegative: true }), '-');
  assert.equal(formatMoneyInput('-50000'), '50 000');
  assert.equal(formatMoneyInput('   '), '');

  assert.equal(parseLocaleNumber(formatMoneyInput('1250000')), 1250000);
  assert.equal(parseLocaleNumber(formatMoneyInput('1250,75', { allowDecimal: true })), 1250.75);
  assert.equal(parseLocaleNumber(formatMoneyInput('-75000', { allowNegative: true })), -75000);
});
