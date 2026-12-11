import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateWeighingLots,
  amountToFrenchWords,
  calculateMaliExcelRow,
  computeWorldGramPriceXof,
  estimateCaratFromDensity,
  formatCaratExact,
  formatDensityExact,
} from './goldMath';
import { hashPinLegacy, hashPinSalted, verifyPinHash } from './cryptoPin';
import { parseLocaleNumber, TransactionInputSchema } from './validation';

test('calculateMaliExcelRow computes density, exact bareme carat, and loss-adjusted total', () => {
  const res = calculateMaliExcelRow({
    base24kXof: 70000,
    weightGrams: 100,
    waterGrams: 5.54, // ~18.05 density (~22.2K)
    lossPercent: 2,
  });

  assert.ok(res.density > 18.0 && res.density < 18.1);
  assert.equal(res.carat, estimateCaratFromDensity(res.density));
  const expectedNetPure = 100 * (res.carat / 24) * 0.98;
  assert.ok(Math.abs(res.pureGrams - expectedNetPure) < 1e-6);
  assert.equal(res.totalXof, Math.round(70000 * (res.carat / 24) * 100 * 0.98));

  const emptyCarat = calculateMaliExcelRow({
    base24kXof: 70000,
    weightGrams: 10,
    waterGrams: 0,
    manualCarat: null,
  });
  assert.equal(emptyCarat.carat, 0);
  assert.equal(emptyCarat.totalXof, 0);
});

test('aggregateWeighingLots preserves multi-lot lossPercent and exact total', () => {
  const row1 = calculateMaliExcelRow({
    base24kXof: 70000,
    weightGrams: 20,
    waterGrams: 0,
    manualCarat: 22,
    lossPercent: 2,
  });
  const row2 = calculateMaliExcelRow({
    base24kXof: 72000,
    weightGrams: 10,
    waterGrams: 0,
    manualCarat: 18,
    lossPercent: 0,
  });

  const agg = aggregateWeighingLots([
    {
      label: 'Lot 1',
      base24kXof: 70000,
      weightGrams: row1.weightGrams,
      waterGrams: row1.waterGrams,
      carat: row1.carat,
      totalXof: row1.totalXof,
      lossPercent: 2,
      pureGrams: row1.pureGrams,
    },
    {
      label: 'Lot 2',
      base24kXof: 72000,
      weightGrams: row2.weightGrams,
      waterGrams: row2.waterGrams,
      carat: row2.carat,
      totalXof: row2.totalXof,
      lossPercent: 0,
      pureGrams: row2.pureGrams,
    },
  ]);

  assert.equal(agg.totalWeightGrams, 30);
  assert.equal(agg.totalAmountXof, row1.totalXof + row2.totalXof);
  assert.ok(agg.weightedLossPercent > 0);
  assert.ok(Math.abs(agg.totalNetPureGrams - (row1.pureGrams + row2.pureGrams)) < 1e-6);
  assert.match(agg.notesHint, /Lot 1.*perte 2%/);
});

test('computeWorldGramPriceXof applies buy discount and sell markup properly', () => {
  const buy = computeWorldGramPriceXof(2650, 608, 3.5, 'buy');
  const sell = computeWorldGramPriceXof(2650, 608, 3.5, 'sell');
  assert.ok(buy < sell);
});

test('hashPinSalted produces unique salted hashes and verifies both new and legacy PIN hashes', () => {
  const h1 = hashPinSalted('1234');
  const h2 = hashPinSalted('1234');
  assert.notEqual(h1, h2);
  assert.ok(h1.startsWith('s256$'));
  assert.equal(verifyPinHash('1234', h1), true);
  assert.equal(verifyPinHash('9999', h1), false);

  const legacy = hashPinLegacy('4321');
  assert.equal(verifyPinHash('4321', legacy), true);
  assert.equal(verifyPinHash('1111', legacy), false);
});

test('TransactionInputSchema rejects paidXof exceeding totalXof', () => {
  const bad = TransactionInputSchema.safeParse({
    type: 'sell',
    clientName: 'Client Test',
    goldForm: 'nuggets',
    grossWeightGrams: 10,
    purityThousandths: 916,
    lossPercent: 0,
    unitPriceXof: 72000,
    totalXof: 659520,
    paidXof: 700000,
    paymentMethod: 'cash',
    txDate: new Date().toISOString(),
  });
  assert.equal(bad.success, false);

  const ok = TransactionInputSchema.safeParse({
    type: 'sell',
    clientName: 'Client Test',
    goldForm: 'nuggets',
    grossWeightGrams: 10,
    purityThousandths: 916,
    lossPercent: 0,
    unitPriceXof: 72000,
    totalXof: 659520,
    paidXof: 659520,
    paymentMethod: 'cash',
    txDate: new Date().toISOString(),
  });
  assert.equal(ok.success, true);
});

test('amountToFrenchWords formats FCFA totals accurately in French', () => {
  assert.equal(amountToFrenchWords(0), 'Zéro');
  assert.equal(amountToFrenchWords(71), 'Soixante et onze');
  assert.equal(amountToFrenchWords(80), 'Quatre-vingts');
  assert.equal(amountToFrenchWords(200), 'Deux cents');
  assert.equal(amountToFrenchWords(1000), 'Mille');
  assert.equal(
    amountToFrenchWords(458333),
    'Quatre cent cinquante-huit mille trois cent trente-trois'
  );
  assert.equal(amountToFrenchWords(2_450_000), 'Deux millions quatre cent cinquante mille');
});

test('parseLocaleNumber parses commas, dots, French thousands spaces, and rejects invalid/empty strings', () => {
  assert.equal(parseLocaleNumber('12,50'), 12.5);
  assert.equal(parseLocaleNumber('12.50'), 12.5);
  assert.equal(parseLocaleNumber('1 500,25'), 1500.25);
  assert.equal(parseLocaleNumber('1\u00A0500,25'), 1500.25);
  assert.equal(parseLocaleNumber('1\u202F500.75'), 1500.75);
  assert.equal(parseLocaleNumber('0'), 0);
  assert.equal(parseLocaleNumber('-15,5'), -15.5);
  assert.equal(Number.isNaN(parseLocaleNumber('')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('   ')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('abc')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('12a')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('12,3.4')), true);
});

test('estimateCaratFromDensity matches exact printed values on official 24-10K bareme', () => {
  // 24/23 CARATS column
  assert.equal(estimateCaratFromDensity(19.3), 24);
  assert.equal(estimateCaratFromDensity(19.2), 23.75);
  assert.equal(estimateCaratFromDensity(19.1), 23.6);
  assert.equal(estimateCaratFromDensity(19.0), 23.4);
  assert.equal(estimateCaratFromDensity(18.97), 23.4);
  assert.equal(estimateCaratFromDensity(18.96), 23.3);
  assert.equal(estimateCaratFromDensity(18.91), 23.3);
  assert.equal(estimateCaratFromDensity(18.90), 23.2);
  assert.equal(estimateCaratFromDensity(18.84), 23.2);
  assert.equal(estimateCaratFromDensity(18.83), 23.1);
  assert.equal(estimateCaratFromDensity(18.78), 23.1);
  assert.equal(estimateCaratFromDensity(18.77), 23.0);
  assert.equal(estimateCaratFromDensity(18.72), 23.0);

  // 22..17 CARATS exact column boundaries
  assert.equal(estimateCaratFromDensity(18.71), 22.9);
  assert.equal(estimateCaratFromDensity(18.10), 22.0);
  assert.equal(estimateCaratFromDensity(18.09), 21.9);
  assert.equal(estimateCaratFromDensity(18.05), 21.9);
  assert.equal(estimateCaratFromDensity(17.53), 21.0);
  assert.equal(estimateCaratFromDensity(17.52), 20.9);
  assert.equal(estimateCaratFromDensity(16.99), 20.0);
  assert.equal(estimateCaratFromDensity(16.98), 19.9);
  assert.equal(estimateCaratFromDensity(16.49), 19.0);
  assert.equal(estimateCaratFromDensity(16.48), 18.9);
  assert.equal(estimateCaratFromDensity(16.01), 18.0);
  assert.equal(estimateCaratFromDensity(16.00), 17.9);
  assert.equal(estimateCaratFromDensity(15.56), 17.0);

  // Seamless handoff to 16..10K
  assert.equal(estimateCaratFromDensity(15.55), 16.9);
  assert.equal(estimateCaratFromDensity(13.00), 10.0);

  // Non-rounding check: 17.756 keeps prefix 17.75 (21.30) without rounding up to 17.76 (21.40)
  assert.equal(estimateCaratFromDensity(17.756), 21.3);
  assert.equal(formatDensityExact(17.756), '17,756');
  assert.equal(formatDensityExact(17.72), '17,72');
  assert.equal(formatCaratExact(21.3), '21,30');
  assert.equal(formatCaratExact(23.75), '23,75');
  assert.equal(formatCaratExact(24), '24');
});
