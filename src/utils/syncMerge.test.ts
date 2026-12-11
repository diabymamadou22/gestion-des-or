import test from 'node:test';
import assert from 'node:assert/strict';
import type { GoldTransaction, ShopConfig } from '../types/domain';
import { hashPinSalted, sealPin, unsealPin, verifyPinHash } from './cryptoPin';
import { TRANSLATIONS } from './i18n';
import { normalizeA4InvoiceDesign } from './invoiceDesigns';
import { parseScaleWeightGrams } from './scaleReader';
import {
  isUntouchedDefaultSnapshot,
  mergeLastWriteWins,
  mergeShopConfig,
  mergeSnapshotsNonDestructive,
  normalizeAndMigrateSnapshot,
  type SnapshotDataShape,
} from './syncMerge';

function makeDefaults(uid = 'local_patron', displayName = 'Patron Comptoir'): SnapshotDataShape {
  const shopId = uid === 'local_patron' ? 'shop_local_mali' : `shop_${uid}`;
  return {
    profile: {
      uid,
      displayName,
      role: 'admin',
      shopId,
      preferredLang: 'fr',
      theme: 'daylight',
      pinEnabled: false,
      adminPinEnabled: false,
    },
    shop: {
      id: shopId,
      name: 'Comptoir SanuGold Bamako',
      address: 'Grand Marché · Rue 112, Bamako, Mali',
      phone: '+223 70 00 00 00',
      ownerId: uid,
      memberUids: [uid],
      teamMembers: [
        {
          uid,
          name: displayName,
          role: 'admin',
          active: true,
          addedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      defaultCurrency: 'XOF',
      defaultUnit: 'g',
      printFormat: 'a4',
      a4InvoiceDesign: 'classic',
      lossPercent: 0,
      buyPrice24kXof: 0,
      sellPrice24kXof: 0,
      worldGoldUsdOz: 0,
      usdToXof: 608,
      eurToXof: 655.957,
      marginPercent: 3.5,
      alertThresholdXof: 0,
      creditAlertDays: 7,
      nextReceiptSeq: 1,
    },
    transactions: [],
    clients: [],
    stockMovements: [],
    smeltingLots: [],
    supplyItems: [],
    expenses: [],
    cashAdjustments: [],
    rateHistory: [],
    auditLogs: [],
    converterHistory: [],
    weighingRows: [],
    syncQueue: [],
    schemaVersion: 2,
  };
}

function makeSampleTx(overrides: Partial<GoldTransaction> = {}): GoldTransaction {
  return {
    id: 'tx_1',
    receiptNumber: 'SG-2026-0001',
    shopId: 'shop_local_mali',
    ownerId: 'local_patron',
    memberUids: ['local_patron'],
    createdByUid: 'local_patron',
    createdByName: 'Patron Comptoir',
    type: 'buy',
    status: 'active',
    clientName: 'Moussa Keïta',
    goldForm: 'nuggets',
    grossWeightGrams: 15,
    purityThousandths: 916,
    pureWeightGrams: 13.74,
    lossPercent: 0,
    netPureWeightGrams: 13.74,
    unitPriceXof: 70000,
    totalXof: 961800,
    paidXof: 961800,
    remainingXof: 0,
    paymentMethod: 'cash',
    txDate: '2026-11-10T10:00:00.000Z',
    localUpdatedAt: 1000,
    ...overrides,
  };
}

test('normalizeAndMigrateSnapshot preserves legacy records and backfills new fields without modifying existing values', () => {
  const legacySaved = {
    profile: {
      uid: 'local_patron',
      displayName: 'Comptoir Diaby',
      role: 'admin',
      shopId: 'shop_local_mali',
      preferredLang: 'fr',
      theme: 'dark',
      pinEnabled: true,
    },
    shop: {
      id: 'shop_local_mali',
      name: 'SanuGold Kéniéba',
      address: 'Kéniéba Centre',
      phone: '+223 76 11 22 33',
      ownerId: 'local_patron',
      memberUids: ['local_patron'],
      defaultCurrency: 'XOF',
      defaultUnit: 'g',
      lossPercent: 1.5,
      buyPrice24kXof: 68500,
      sellPrice24kXof: 71000,
      worldGoldUsdOz: 2650,
      usdToXof: 610,
      eurToXof: 655.957,
      marginPercent: 3.5,
      alertThresholdXof: 65000,
      nextReceiptSeq: 2,
    },
    transactions: [
      makeSampleTx({ id: 'tx_old_7', receiptNumber: 'SG-2026-0007', totalXof: 1200000 }),
    ],
    clients: [],
    stockMovements: [],
    expenses: [],
    rateHistory: [],
    auditLogs: [],
    converterHistory: [],
    syncQueue: [],
    pinHash: 'salted:hash',
  };

  const migrated = normalizeAndMigrateSnapshot(legacySaved, makeDefaults);

  assert.equal(migrated.shop.name, 'SanuGold Kéniéba');
  assert.equal(migrated.shop.buyPrice24kXof, 68500);
  assert.equal(migrated.shop.lossPercent, 1.5);
  assert.equal(migrated.shop.creditAlertDays, 7);
  assert.equal(migrated.shop.printFormat, 'a4');
  assert.equal(migrated.shop.a4InvoiceDesign, 'classic');
  assert.equal(migrated.shop.nextReceiptSeq, 8);
  assert.equal(migrated.profile.theme, 'dark');
  assert.equal(migrated.pinHash, 'salted:hash');
  assert.equal(migrated.transactions.length, 1);
  assert.equal(migrated.transactions[0].totalXof, 1200000);
  assert.deepEqual(migrated.smeltingLots, []);
  assert.deepEqual(migrated.supplyItems, []);
  assert.deepEqual(migrated.cashAdjustments, []);
  assert.deepEqual(migrated.weighingRows, []);
});

test('normalizeAndMigrateSnapshot initializes default masked PIN on existing data without prior PIN without altering business records', () => {
  const existingSaved = makeDefaults();
  existingSaved.shop.name = 'Comptoir Siguiri Or';
  existingSaved.shop.buyPrice24kXof = 71000;
  existingSaved.transactions = [makeSampleTx({ id: 'tx_existing_1', totalXof: 500000 })];

  const migrated = normalizeAndMigrateSnapshot(existingSaved, makeDefaults);

  assert.equal(migrated.shop.name, 'Comptoir Siguiri Or');
  assert.equal(migrated.shop.buyPrice24kXof, 71000);
  assert.equal(migrated.transactions.length, 1);
  assert.equal(migrated.transactions[0].totalXof, 500000);
  assert.equal(migrated.profile.pinEnabled, true);
  assert.equal(migrated.profile.adminPinEnabled, true);
  assert.equal(migrated.profile.pinConfigured, true);
  assert.equal(migrated.profile.pinLength, 5);
  assert.ok(migrated.pinHash);
  assert.equal(verifyPinHash('00223', migrated.pinHash!), true);
  assert.equal(verifyPinHash('99999', migrated.pinHash!), false);
  assert.equal(unsealPin(migrated.sealedPin), '00223');
});

test('sealPin and unsealPin roundtrip valid PINs and reject invalid values', () => {
  const sealed = sealPin('456789');
  assert.notEqual(sealed, '456789');
  assert.equal(unsealPin(sealed), '456789');
  assert.equal(unsealPin(undefined), null);
  assert.equal(unsealPin('invalid'), null);
});

test('normalizeAndMigrateSnapshot preserves deleted PIN state and clears sealedPin without touching business records', () => {
  const savedWithoutPin = makeDefaults();
  savedWithoutPin.shop.name = 'Comptoir Kayes';
  savedWithoutPin.transactions = [makeSampleTx({ id: 'tx_keep', totalXof: 750000 })];
  savedWithoutPin.profile.pinConfigured = true;
  savedWithoutPin.profile.pinEnabled = false;
  savedWithoutPin.profile.adminPinEnabled = false;
  savedWithoutPin.pinHash = undefined;
  savedWithoutPin.adminPinHash = undefined;
  savedWithoutPin.sealedPin = sealPin('1234');

  const migrated = normalizeAndMigrateSnapshot(savedWithoutPin, makeDefaults);
  assert.equal(migrated.shop.name, 'Comptoir Kayes');
  assert.equal(migrated.transactions.length, 1);
  assert.equal(migrated.pinHash, undefined);
  assert.equal(migrated.adminPinHash, undefined);
  assert.equal(migrated.sealedPin, undefined);
  assert.equal(migrated.profile.pinEnabled, false);
  assert.equal(migrated.profile.adminPinEnabled, false);
});

test('mergeSnapshotsNonDestructive never overwrites IndexedDB data when localStorage is empty/untouched', () => {
  const emptyLocal = makeDefaults();
  const idbSaved = makeDefaults();
  idbSaved.shop.name = 'Comptoir Bamako Or';
  idbSaved.shop.buyPrice24kXof = 72000;
  idbSaved.shop.logoDataUrl = 'data:image/png;base64,LOGO';
  idbSaved.shopLocalUpdatedAt = 5000;
  idbSaved.transactions = [
    makeSampleTx({ id: 'tx_1', photoDataUrl: 'data:image/jpeg;base64,PHOTO1', localUpdatedAt: 4000 }),
  ];

  assert.equal(isUntouchedDefaultSnapshot(emptyLocal), true);
  assert.equal(isUntouchedDefaultSnapshot(idbSaved), false);

  const merged = mergeSnapshotsNonDestructive(emptyLocal, idbSaved);
  assert.equal(merged.shop.name, 'Comptoir Bamako Or');
  assert.equal(merged.shop.buyPrice24kXof, 72000);
  assert.equal(merged.shop.logoDataUrl, 'data:image/png;base64,LOGO');
  assert.equal(merged.transactions.length, 1);
  assert.equal(merged.transactions[0].photoDataUrl, 'data:image/jpeg;base64,PHOTO1');
});

test('mergeSnapshotsNonDestructive combines records from both localStorage and IndexedDB and preserves quota-stripped photos', () => {
  const localSnap = makeDefaults();
  localSnap.shop.name = 'Comptoir Mali';
  localSnap.shopLocalUpdatedAt = 6000;
  localSnap.transactions = [
    // Quota fallback stripped photoDataUrl in localStorage
    makeSampleTx({ id: 'tx_existing', photoDataUrl: undefined, localUpdatedAt: 2000 }),
    // New transaction created immediately at boot before IDB resolved
    makeSampleTx({ id: 'tx_new_boot', receiptNumber: 'SG-2026-0002', localUpdatedAt: 6000 }),
  ];

  const idbSnap = makeDefaults();
  idbSnap.shop.name = 'Comptoir Mali';
  idbSnap.shop.logoDataUrl = 'data:image/png;base64,IDB_LOGO';
  idbSnap.shopLocalUpdatedAt = 5000;
  idbSnap.transactions = [
    makeSampleTx({
      id: 'tx_existing',
      photoDataUrl: 'data:image/jpeg;base64,FULL_PHOTO',
      localUpdatedAt: 2000,
    }),
    makeSampleTx({
      id: 'tx_older_only_idb',
      receiptNumber: 'SG-2026-0000',
      localUpdatedAt: 1000,
    }),
  ];

  const merged = mergeSnapshotsNonDestructive(localSnap, idbSnap);
  assert.equal(merged.transactions.length, 3);
  const existingTx = merged.transactions.find((t) => t.id === 'tx_existing');
  assert.equal(existingTx?.photoDataUrl, 'data:image/jpeg;base64,FULL_PHOTO');
  assert.equal(merged.shop.logoDataUrl, 'data:image/png;base64,IDB_LOGO');
  assert.equal(merged.shop.nextReceiptSeq, 3);
});

test('mergeSnapshotsNonDestructive respects newer pinUpdatedAt when PIN is changed or disabled', () => {
  const oldPinHash = hashPinSalted('00223');
  const newPinHash = hashPinSalted('778899');

  const localSnap = makeDefaults();
  localSnap.shop.name = 'Comptoir Mali';
  localSnap.pinHash = newPinHash;
  localSnap.adminPinHash = newPinHash;
  localSnap.sealedPin = sealPin('778899');
  localSnap.profile.pinEnabled = false;
  localSnap.profile.adminPinEnabled = true;
  localSnap.profile.pinLength = 6;
  localSnap.profile.pinConfigured = true;
  localSnap.profile.pinUpdatedAt = 9000;

  const idbSnap = makeDefaults();
  idbSnap.shop.name = 'Comptoir Mali';
  idbSnap.pinHash = oldPinHash;
  idbSnap.adminPinHash = oldPinHash;
  idbSnap.sealedPin = sealPin('00223');
  idbSnap.profile.pinEnabled = true;
  idbSnap.profile.adminPinEnabled = true;
  idbSnap.profile.pinLength = 5;
  idbSnap.profile.pinConfigured = true;
  idbSnap.profile.pinUpdatedAt = 3000;

  const merged = mergeSnapshotsNonDestructive(localSnap, idbSnap);
  assert.equal(merged.profile.pinEnabled, false);
  assert.equal(merged.profile.adminPinEnabled, true);
  assert.equal(merged.profile.pinLength, 6);
  assert.equal(verifyPinHash('778899', merged.pinHash!), true);
  assert.equal(unsealPin(merged.sealedPin), '778899');

  // Deleting PIN with newer pinUpdatedAt clears hashes and sealedPin while preserving records
  const deletedLocal = makeDefaults();
  deletedLocal.shop.name = 'Comptoir Mali';
  deletedLocal.profile.pinConfigured = true;
  deletedLocal.profile.pinEnabled = false;
  deletedLocal.profile.adminPinEnabled = false;
  deletedLocal.profile.pinUpdatedAt = 12000;
  deletedLocal.transactions = [makeSampleTx({ id: 'tx_safe', totalXof: 990000 })];

  const mergedDeleted = mergeSnapshotsNonDestructive(deletedLocal, merged);
  assert.equal(mergedDeleted.pinHash, undefined);
  assert.equal(mergedDeleted.adminPinHash, undefined);
  assert.equal(mergedDeleted.sealedPin, undefined);
  assert.equal(mergedDeleted.transactions.length, 1);
  assert.equal(mergedDeleted.transactions[0].totalXof, 990000);
});

test('mergeSnapshotsNonDestructive respects explicit deletions since boot', () => {
  const localSnap = makeDefaults();
  localSnap.shopLocalUpdatedAt = 7000;
  localSnap.transactions = [makeSampleTx({ id: 'tx_keep', localUpdatedAt: 2000 })];

  const idbSnap = makeDefaults();
  idbSnap.transactions = [
    makeSampleTx({ id: 'tx_keep', localUpdatedAt: 2000 }),
    makeSampleTx({ id: 'tx_deleted', localUpdatedAt: 1500 }),
  ];

  const merged = mergeSnapshotsNonDestructive(localSnap, idbSnap, {
    deletedEntityKeys: new Set(['transactions:tx_deleted']),
  });
  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ['tx_keep']
  );
});

test('mergeShopConfig protects pending local shop edits from being overwritten by remote pull', () => {
  const localShop: ShopConfig = {
    ...makeDefaults('uid_1').shop,
    name: 'Mon Nouveau Nom Local',
    buyPrice24kXof: 73500,
    sellPrice24kXof: 76000,
    a4InvoiceDesign: 'royal_gold',
    lastRateFetchAt: '2026-12-11T10:00:00.000Z',
    lastBackupExportAt: '2026-12-10T18:00:00.000Z',
    nextReceiptSeq: 12,
  };
  const remoteShop: ShopConfig = {
    ...makeDefaults('uid_1').shop,
    name: 'Ancien Nom Cloud',
    buyPrice24kXof: 69000,
    sellPrice24kXof: 71000,
    a4InvoiceDesign: 'classic',
    teamMembers: [],
    nextReceiptSeq: 15,
  };

  const mergedPending = mergeShopConfig({
    localShop,
    remoteShop,
    hasPendingShopSync: true,
    localShopUpdatedAt: 9000,
    shopUpdatedAtBeforePull: 9000,
  });

  assert.equal(mergedPending.name, 'Mon Nouveau Nom Local');
  assert.equal(mergedPending.buyPrice24kXof, 73500);
  assert.equal(mergedPending.a4InvoiceDesign, 'royal_gold');
  assert.equal(mergedPending.nextReceiptSeq, 15);
  assert.equal(mergedPending.teamMembers.length, 1);
  assert.equal(mergedPending.lastBackupExportAt, '2026-12-10T18:00:00.000Z');

  const mergedSynced = mergeShopConfig({
    localShop,
    remoteShop,
    hasPendingShopSync: false,
    localShopUpdatedAt: 9000,
    shopUpdatedAtBeforePull: 9000,
  });

  assert.equal(mergedSynced.name, 'Ancien Nom Cloud');
  assert.equal(mergedSynced.buyPrice24kXof, 69000);
  assert.equal(mergedSynced.teamMembers.length, 1);
  assert.equal(mergedSynced.lastRateFetchAt, '2026-12-11T10:00:00.000Z');
  assert.equal(mergedSynced.lastBackupExportAt, '2026-12-10T18:00:00.000Z');
});

test('mergeLastWriteWins preserves local edits when timestamps are newer than remote', () => {
  const local = [makeSampleTx({ id: 'tx_1', totalXof: 1050000, localUpdatedAt: 5000 })];
  const remote = [makeSampleTx({ id: 'tx_1', totalXof: 961800, localUpdatedAt: 3000 })];
  const res = mergeLastWriteWins(local, remote);
  assert.equal(res.merged.length, 1);
  assert.equal(res.merged[0].totalXof, 1050000);
  assert.equal(res.conflictsResolved, 0);
});

test('normalizeA4InvoiceDesign supports all 4 designs and falls back to classic', () => {
  assert.equal(normalizeA4InvoiceDesign('classic'), 'classic');
  assert.equal(normalizeA4InvoiceDesign('royal_gold'), 'royal_gold');
  assert.equal(normalizeA4InvoiceDesign('modern_minimal'), 'modern_minimal');
  assert.equal(normalizeA4InvoiceDesign('official_grid'), 'official_grid');
  assert.equal(normalizeA4InvoiceDesign('unknown'), 'classic');
  assert.equal(normalizeA4InvoiceDesign(undefined), 'classic');
});

test('normalizeAndMigrateSnapshot and mergeSnapshotsNonDestructive preserve stampDataUrl and autoLockMinutes', () => {
  const localSnap = makeDefaults();
  localSnap.shop.stampDataUrl = 'data:image/png;base64,LOCAL_STAMP';
  localSnap.profile.autoLockMinutes = 5;
  localSnap.shopLocalUpdatedAt = 5000;

  const idbSnap = makeDefaults();
  idbSnap.shop.stampDataUrl = 'data:image/png;base64,IDB_STAMP';
  idbSnap.profile.autoLockMinutes = 15;
  idbSnap.shopLocalUpdatedAt = 9000;

  const migrated = normalizeAndMigrateSnapshot(idbSnap, makeDefaults);
  assert.equal(migrated.shop.stampDataUrl, 'data:image/png;base64,IDB_STAMP');
  assert.equal(migrated.profile.autoLockMinutes, 15);

  const merged = mergeSnapshotsNonDestructive(localSnap, idbSnap);
  assert.equal(merged.shop.stampDataUrl, 'data:image/png;base64,IDB_STAMP');
  assert.equal(merged.profile.autoLockMinutes, 5);
});

test('mergeShopConfig synchronizes teamMembers across devices while respecting pending local edits', () => {
  const localShop: ShopConfig = {
    ...makeDefaults('uid_1').shop,
    teamMembers: [
      { uid: 'uid_1', name: 'Patron', role: 'admin', active: true, addedAt: '2026-01-01T00:00:00.000Z' },
      { uid: 'mem_2', name: 'Aïcha', role: 'cashier', active: true, addedAt: '2026-02-01T00:00:00.000Z' },
    ],
  };
  const remoteShop: ShopConfig = {
    ...makeDefaults('uid_1').shop,
    teamMembers: [
      { uid: 'uid_1', name: 'Patron', role: 'admin', active: true, addedAt: '2026-01-01T00:00:00.000Z' },
      { uid: 'mem_3', name: 'Bakary', role: 'weigher', active: true, addedAt: '2026-03-01T00:00:00.000Z' },
    ],
  };

  const pendingResult = mergeShopConfig({
    localShop,
    remoteShop,
    hasPendingShopSync: true,
    localShopUpdatedAt: 9000,
    shopUpdatedAtBeforePull: 9000,
  });
  assert.equal(pendingResult.teamMembers.some((m) => m.uid === 'mem_2'), true);

  const syncedResult = mergeShopConfig({
    localShop,
    remoteShop,
    hasPendingShopSync: false,
    localShopUpdatedAt: 4000,
    shopUpdatedAtBeforePull: 4000,
  });
  assert.equal(syncedResult.teamMembers.some((m) => m.uid === 'mem_3'), true);
});

test('parseScaleWeightGrams parses RS-232 and BLE scale frames in multiple units', () => {
  assert.equal(parseScaleWeightGrams('ST,GS, +  14.25 g'), 14.25);
  assert.equal(parseScaleWeightGrams('W: 28,40g'), 28.4);
  assert.equal(parseScaleWeightGrams('0.025 kg'), 25);
  assert.equal(parseScaleWeightGrams('1.000 ozt'), 31.103);
  assert.equal(parseScaleWeightGrams('NOISE'), null);
});

test('TRANSLATIONS has full parity across fr, bm, and en for dashboard and new workflow keys', () => {
  const requiredKeys = [
    'goldFormNuggets',
    'goldFormPowder',
    'goldFormIngot',
    'goldFormJewelry',
    'channelCash',
    'channelOrange',
    'channelMoov',
    'channelBank',
    'dashAvailableTreasury',
    'dashNewWeighing',
    'dashBuyToday',
    'dashSellToday',
    'dashNetEstimated',
    'dashTradeBalanceTitle',
    'dashStockBreakdownTitle',
    'dashChannelBalancesTitle',
    'dashAttentionPointsTitle',
    'dashRecentActivityTitle',
    'dashOpenCalculator',
    'dashNoOpsYet',
    'dashAllCalm',
    'dashPeriodToday',
    'dashPeriodWeek',
    'dashPeriodMonth',
    'stampLabel',
    'autoLockLabel',
    'teamSectionTitle',
    'qrScanBtn',
    'proformaPdfBtn',
    'smeltingVoucherPdfBtn',
    'clientMergeBtn',
    'bilanSignatureCounter',
    'bilanSignatureDirection',
  ];
  for (const key of requiredKeys) {
    assert.ok(TRANSLATIONS.fr[key]?.trim(), `Missing fr translation for ${key}`);
    assert.ok(TRANSLATIONS.bm[key]?.trim(), `Missing bm translation for ${key}`);
    assert.ok(TRANSLATIONS.en[key]?.trim(), `Missing en translation for ${key}`);
  }
});
