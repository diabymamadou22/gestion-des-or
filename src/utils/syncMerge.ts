import type {
  AuditLog,
  CashAdjustment,
  CashExpense,
  ClientContact,
  ConverterSnapshot,
  GoldTransaction,
  RateHistoryEntry,
  ShopConfig,
  SmeltingLot,
  StockMovement,
  SupplyStockItem,
  SyncQueueItem,
  TeamMember,
  UserProfile,
  WeighingLotRow,
} from '../types/domain';
import { hashPinSalted, sealPin, verifyPinHash } from './cryptoPin';
import { normalizeA4InvoiceDesign } from './invoiceDesigns';
import { normalizeUserRole } from './roles';

export interface SnapshotDataShape {
  profile: UserProfile;
  shop: ShopConfig;
  transactions: GoldTransaction[];
  clients: ClientContact[];
  stockMovements: StockMovement[];
  smeltingLots?: SmeltingLot[];
  supplyItems?: SupplyStockItem[];
  expenses: CashExpense[];
  cashAdjustments?: CashAdjustment[];
  rateHistory: RateHistoryEntry[];
  auditLogs: AuditLog[];
  converterHistory: ConverterSnapshot[];
  weighingRows?: WeighingLotRow[];
  syncQueue: SyncQueueItem[];
  pinHash?: string;
  adminPinHash?: string;
  sealedPin?: string;
  lastSyncedAt?: string;
  shopLocalUpdatedAt?: number;
  schemaVersion?: number;
}

function mergeEqualTimestampFields<T extends object>(winner: T, other: T): T {
  const w = winner as Record<string, unknown>;
  const o = other as Record<string, unknown>;
  let changed = false;
  const copy: Record<string, unknown> = { ...w };
  for (const mediaKey of ['photoDataUrl', 'idPhotoDataUrl', 'logoDataUrl', 'stampDataUrl'] as const) {
    if (!copy[mediaKey] && typeof o[mediaKey] === 'string' && (o[mediaKey] as string).length > 0) {
      copy[mediaKey] = o[mediaKey];
      changed = true;
    }
  }
  return changed ? (copy as T) : winner;
}

export function mergeLastWriteWins<T extends { id: string; localUpdatedAt?: number }>(
  localItems: T[],
  remoteItems: T[]
): { merged: T[]; conflictsResolved: number } {
  const map = new Map<string, T>();
  let conflictsResolved = 0;
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (!existing) {
      map.set(remote.id, remote);
    } else {
      const remoteTs = remote.localUpdatedAt ?? 0;
      const existingTs = existing.localUpdatedAt ?? 0;
      if (remoteTs > existingTs) {
        map.set(remote.id, mergeEqualTimestampFields(remote, existing));
        conflictsResolved += 1;
      } else if (remoteTs === existingTs) {
        map.set(remote.id, mergeEqualTimestampFields(existing, remote));
      }
    }
  }
  return { merged: Array.from(map.values()), conflictsResolved };
}

function unionById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const item of primary) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  return Array.from(map.values());
}

function pickLatestIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (!Number.isFinite(ta)) return b;
  if (!Number.isFinite(tb)) return a;
  return ta >= tb ? a : b;
}

function mergeTeamMembers(a: TeamMember[] = [], b: TeamMember[] = []): TeamMember[] {
  const map = new Map<string, TeamMember>();
  for (const m of b) {
    if (m && m.uid) map.set(m.uid, { ...m, role: normalizeUserRole(m.role) });
  }
  for (const m of a) {
    if (m && m.uid) map.set(m.uid, { ...m, role: normalizeUserRole(m.role) });
  }
  return Array.from(map.values());
}

function isDefinedObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function mergeDefaultsPreservingDefined<T extends object>(
  defaults: T,
  raw: Partial<T> | undefined
): T {
  const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = v;
      }
    }
  }
  return out as T;
}

export function computeMinNextReceiptSeq(transactions: GoldTransaction[], currentSeq = 1): number {
  let maxSeq = Math.max(1, Math.trunc(currentSeq || 1));
  for (const tx of transactions) {
    const match = typeof tx.receiptNumber === 'string' ? tx.receiptNumber.match(/-(\d+)$/) : null;
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed + 1 > maxSeq) {
        maxSeq = parsed + 1;
      }
    }
  }
  return maxSeq;
}

export function normalizeAndMigrateSnapshot(
  raw: unknown,
  createDefaults: (uid?: string, displayName?: string) => SnapshotDataShape
): SnapshotDataShape {
  const defaults = createDefaults();
  if (!isDefinedObject(raw) || !isDefinedObject(raw.shop) || !isDefinedObject(raw.profile)) {
    return defaults;
  }

  const rawProfile = raw.profile as Partial<UserProfile>;
  const rawShop = raw.shop as Partial<ShopConfig>;

  const mergedProfile = mergeDefaultsPreservingDefined(defaults.profile, rawProfile);
  mergedProfile.role = normalizeUserRole(mergedProfile.role);

  const mergedShop = mergeDefaultsPreservingDefined(defaults.shop, rawShop);
  mergedShop.a4InvoiceDesign = normalizeA4InvoiceDesign(mergedShop.a4InvoiceDesign);
  mergedShop.teamMembers = Array.isArray(rawShop.teamMembers)
    ? rawShop.teamMembers.map((m) => ({
        ...m,
        role: normalizeUserRole(m.role),
      }))
    : defaults.shop.teamMembers;
  mergedShop.memberUids = Array.isArray(rawShop.memberUids) && rawShop.memberUids.length > 0
    ? rawShop.memberUids
    : defaults.shop.memberUids;

  const transactions = Array.isArray(raw.transactions) ? (raw.transactions as GoldTransaction[]) : [];
  mergedShop.nextReceiptSeq = computeMinNextReceiptSeq(transactions, mergedShop.nextReceiptSeq);

  let pinHash = typeof raw.pinHash === 'string' && raw.pinHash ? raw.pinHash : undefined;
  let adminPinHash = typeof raw.adminPinHash === 'string' && raw.adminPinHash ? raw.adminPinHash : undefined;
  let sealedPin = typeof raw.sealedPin === 'string' && raw.sealedPin ? raw.sealedPin : undefined;

  if (mergedProfile.pinConfigured) {
    mergedProfile.pinEnabled = Boolean(mergedProfile.pinEnabled && pinHash);
    mergedProfile.adminPinEnabled = Boolean(
      mergedProfile.adminPinEnabled && (adminPinHash || pinHash)
    );
    if (!adminPinHash && pinHash && mergedProfile.adminPinEnabled) {
      adminPinHash = pinHash;
    }
    if (!pinHash && !adminPinHash) {
      sealedPin = undefined;
    } else if (!sealedPin) {
      const targetHash = pinHash || adminPinHash;
      if (targetHash && verifyPinHash('00223', targetHash)) {
        sealedPin = sealPin('00223');
      }
    }
  } else if (pinHash || adminPinHash) {
    mergedProfile.pinConfigured = true;
    mergedProfile.pinEnabled = Boolean(mergedProfile.pinEnabled || pinHash);
    mergedProfile.adminPinEnabled = Boolean(mergedProfile.adminPinEnabled || adminPinHash);
    if (!sealedPin) {
      const targetHash = pinHash || adminPinHash;
      if (targetHash && verifyPinHash('00223', targetHash)) {
        sealedPin = sealPin('00223');
      }
    }
  } else {
    const defaultPinHash = hashPinSalted('00223');
    pinHash = defaultPinHash;
    adminPinHash = defaultPinHash;
    sealedPin = sealPin('00223');
    mergedProfile.pinConfigured = true;
    mergedProfile.pinEnabled = true;
    mergedProfile.adminPinEnabled = true;
    mergedProfile.pinLength = 5;
    mergedProfile.adminPinLength = 5;
  }

  return {
    profile: mergedProfile,
    shop: mergedShop,
    transactions,
    clients: Array.isArray(raw.clients) ? (raw.clients as ClientContact[]) : [],
    stockMovements: Array.isArray(raw.stockMovements) ? (raw.stockMovements as StockMovement[]) : [],
    smeltingLots: Array.isArray(raw.smeltingLots) ? (raw.smeltingLots as SmeltingLot[]) : [],
    supplyItems: Array.isArray(raw.supplyItems) ? (raw.supplyItems as SupplyStockItem[]) : [],
    expenses: Array.isArray(raw.expenses) ? (raw.expenses as CashExpense[]) : [],
    cashAdjustments: Array.isArray(raw.cashAdjustments) ? (raw.cashAdjustments as CashAdjustment[]) : [],
    rateHistory: Array.isArray(raw.rateHistory) ? (raw.rateHistory as RateHistoryEntry[]) : [],
    auditLogs: Array.isArray(raw.auditLogs) ? (raw.auditLogs as AuditLog[]) : [],
    converterHistory: Array.isArray(raw.converterHistory) ? (raw.converterHistory as ConverterSnapshot[]) : [],
    weighingRows: Array.isArray(raw.weighingRows) ? (raw.weighingRows as WeighingLotRow[]) : [],
    syncQueue: Array.isArray(raw.syncQueue) ? (raw.syncQueue as SyncQueueItem[]) : [],
    pinHash,
    adminPinHash,
    sealedPin,
    lastSyncedAt: typeof raw.lastSyncedAt === 'string' ? raw.lastSyncedAt : undefined,
    shopLocalUpdatedAt:
      typeof raw.shopLocalUpdatedAt === 'number' && Number.isFinite(raw.shopLocalUpdatedAt)
        ? raw.shopLocalUpdatedAt
        : undefined,
    schemaVersion: 2,
  };
}

export function isUntouchedDefaultSnapshot(snap: SnapshotDataShape): boolean {
  return (
    snap.shop.ownerId === 'local_patron' &&
    snap.transactions.length === 0 &&
    snap.clients.length === 0 &&
    snap.expenses.length === 0 &&
    snap.stockMovements.length === 0 &&
    (snap.smeltingLots?.length ?? 0) === 0 &&
    (snap.supplyItems?.length ?? 0) === 0 &&
    (snap.cashAdjustments?.length ?? 0) === 0 &&
    !snap.shopLocalUpdatedAt &&
    !snap.shop.logoDataUrl &&
    snap.shop.buyPrice24kXof === 0 &&
    snap.shop.sellPrice24kXof === 0 &&
    snap.shop.name === 'Comptoir SanuGold Bamako'
  );
}

export interface MergeSnapshotsOptions {
  deletedEntityKeys?: Set<string>;
  explicitResetSinceBoot?: boolean;
}

export function mergeSnapshotsNonDestructive(
  primary: SnapshotDataShape,
  secondary: SnapshotDataShape,
  options?: MergeSnapshotsOptions
): SnapshotDataShape {
  if (options?.explicitResetSinceBoot) {
    return primary;
  }

  const deleted = options?.deletedEntityKeys;
  const filterDeleted = <T extends { id: string }>(col: string, items: T[] = []): T[] =>
    deleted && deleted.size > 0
      ? items.filter((item) => !deleted.has(`${col}:${item.id}`))
      : items;

  const primaryUntouched = isUntouchedDefaultSnapshot(primary);
  const secondaryUntouched = isUntouchedDefaultSnapshot(secondary);
  if (primaryUntouched && !secondaryUntouched) {
    return {
      ...secondary,
      transactions: filterDeleted('transactions', secondary.transactions),
      clients: filterDeleted('clients', secondary.clients),
      stockMovements: filterDeleted('stockMovements', secondary.stockMovements),
      smeltingLots: filterDeleted('smeltingLots', secondary.smeltingLots),
      supplyItems: filterDeleted('supplyItems', secondary.supplyItems),
      expenses: filterDeleted('expenses', secondary.expenses),
      cashAdjustments: filterDeleted('cashAdjustments', secondary.cashAdjustments),
      rateHistory: filterDeleted('rateHistory', secondary.rateHistory),
    };
  }
  if (secondaryUntouched && !primaryUntouched) {
    return primary;
  }

  const transactions = mergeLastWriteWins(
    primary.transactions,
    filterDeleted('transactions', secondary.transactions)
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const clients = mergeLastWriteWins(
    primary.clients,
    filterDeleted('clients', secondary.clients)
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const stockMovements = mergeLastWriteWins(
    primary.stockMovements,
    filterDeleted('stockMovements', secondary.stockMovements)
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const smeltingLots = mergeLastWriteWins(
    primary.smeltingLots ?? [],
    filterDeleted('smeltingLots', secondary.smeltingLots ?? [])
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const supplyItems = mergeLastWriteWins(
    primary.supplyItems ?? [],
    filterDeleted('supplyItems', secondary.supplyItems ?? [])
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const expenses = mergeLastWriteWins(
    primary.expenses,
    filterDeleted('expenses', secondary.expenses)
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const cashAdjustments = mergeLastWriteWins(
    primary.cashAdjustments ?? [],
    filterDeleted('cashAdjustments', secondary.cashAdjustments ?? [])
  ).merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt);

  const rateHistory = unionById(
    primary.rateHistory,
    filterDeleted('rateHistory', secondary.rateHistory)
  )
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
    .slice(-60);

  const auditLogs = unionById(primary.auditLogs, secondary.auditLogs)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 200);

  const converterHistory = unionById(primary.converterHistory, secondary.converterHistory).slice(0, 100);
  const weighingRows = unionById(primary.weighingRows ?? [], secondary.weighingRows ?? []);
  const syncQueue = mergeLastWriteWins(primary.syncQueue, secondary.syncQueue).merged;

  const pShopTs = primary.shopLocalUpdatedAt ?? 0;
  const sShopTs = secondary.shopLocalUpdatedAt ?? 0;
  const preferSecondaryShop =
    (sShopTs > pShopTs) ||
    (sShopTs === pShopTs &&
      ((!primary.shop.logoDataUrl && Boolean(secondary.shop.logoDataUrl)) ||
        (!primary.shop.stampDataUrl && Boolean(secondary.shop.stampDataUrl))));

  const winningShop = preferSecondaryShop ? secondary.shop : primary.shop;
  const fallbackShop = preferSecondaryShop ? primary.shop : secondary.shop;

  const mergedShop: ShopConfig = {
    ...fallbackShop,
    ...winningShop,
    logoDataUrl: winningShop.logoDataUrl || fallbackShop.logoDataUrl,
    stampDataUrl: winningShop.stampDataUrl || fallbackShop.stampDataUrl,
    memberUids: Array.from(
      new Set([
        ...(fallbackShop.memberUids || []).filter((m) => m !== 'local_patron'),
        ...(winningShop.memberUids || []),
      ])
    ).slice(0, 20),
    teamMembers: mergeTeamMembers(winningShop.teamMembers, fallbackShop.teamMembers),
    lastRateFetchAt: pickLatestIso(winningShop.lastRateFetchAt, fallbackShop.lastRateFetchAt),
    lastBackupExportAt: pickLatestIso(winningShop.lastBackupExportAt, fallbackShop.lastBackupExportAt),
    nextReceiptSeq: computeMinNextReceiptSeq(
      transactions,
      Math.max(primary.shop.nextReceiptSeq || 1, secondary.shop.nextReceiptSeq || 1)
    ),
  };

  if (mergedShop.memberUids.length === 0) {
    mergedShop.memberUids = [mergedShop.ownerId || 'local_patron'];
  }

  const preferSecondaryProfile =
    primary.profile.uid === 'local_patron' && secondary.profile.uid !== 'local_patron';
  const baseProfile = preferSecondaryProfile ? secondary.profile : primary.profile;
  const altProfile = preferSecondaryProfile ? primary.profile : secondary.profile;

  const pPinTs = primary.profile.pinUpdatedAt ?? 0;
  const sPinTs = secondary.profile.pinUpdatedAt ?? 0;
  const pinSourceSnap =
    sPinTs > pPinTs ||
    (sPinTs === pPinTs && !primary.profile.pinConfigured && Boolean(secondary.profile.pinConfigured))
      ? secondary
      : primary;

  const mergedProfile: UserProfile = {
    ...altProfile,
    ...baseProfile,
    role: normalizeUserRole(baseProfile.role),
    shopId: mergedShop.id,
    pinEnabled: Boolean(pinSourceSnap.profile.pinEnabled),
    adminPinEnabled: Boolean(pinSourceSnap.profile.adminPinEnabled),
    pinLength: pinSourceSnap.profile.pinLength,
    adminPinLength: pinSourceSnap.profile.adminPinLength,
    pinConfigured: pinSourceSnap.profile.pinConfigured,
    pinUpdatedAt: pinSourceSnap.profile.pinUpdatedAt,
  };

  return {
    profile: mergedProfile,
    shop: mergedShop,
    transactions,
    clients,
    stockMovements,
    smeltingLots,
    supplyItems,
    expenses,
    cashAdjustments,
    rateHistory,
    auditLogs,
    converterHistory,
    weighingRows,
    syncQueue,
    pinHash: pinSourceSnap.pinHash,
    adminPinHash: pinSourceSnap.adminPinHash,
    sealedPin: pinSourceSnap.sealedPin,
    lastSyncedAt: pickLatestIso(primary.lastSyncedAt, secondary.lastSyncedAt),
    shopLocalUpdatedAt: Math.max(pShopTs, sShopTs) || undefined,
    schemaVersion: 2,
  };
}

export function mergeShopConfig(params: {
  localShop: ShopConfig;
  remoteShop: ShopConfig | undefined;
  hasPendingShopSync: boolean;
  localShopUpdatedAt?: number;
  shopUpdatedAtBeforePull?: number;
}): ShopConfig {
  const {
    localShop,
    remoteShop,
    hasPendingShopSync,
    localShopUpdatedAt = 0,
    shopUpdatedAtBeforePull = 0,
  } = params;

  if (!remoteShop) return localShop;

  const editedDuringPull = localShopUpdatedAt > shopUpdatedAtBeforePull;
  const nextReceiptSeq = Math.max(localShop.nextReceiptSeq || 1, remoteShop.nextReceiptSeq || 1);
  const preferLocal = hasPendingShopSync || editedDuringPull;
  const teamMembers = preferLocal
    ? localShop.teamMembers.length > 0
      ? localShop.teamMembers
      : remoteShop.teamMembers
    : remoteShop.teamMembers.length > 0
    ? remoteShop.teamMembers
    : localShop.teamMembers;
  const memberUids = Array.from(
    new Set([
      ...remoteShop.memberUids,
      ...localShop.memberUids.filter((m) => m !== 'local_patron'),
    ])
  ).slice(0, 20);
  const lastRateFetchAt = pickLatestIso(localShop.lastRateFetchAt, remoteShop.lastRateFetchAt);
  const lastBackupExportAt = pickLatestIso(
    localShop.lastBackupExportAt,
    remoteShop.lastBackupExportAt
  );

  if (preferLocal) {
    return {
      ...localShop,
      id: remoteShop.id || localShop.id,
      ownerId: remoteShop.ownerId || localShop.ownerId,
      memberUids: memberUids.length > 0 ? memberUids : localShop.memberUids,
      teamMembers,
      lastRateFetchAt,
      lastBackupExportAt,
      nextReceiptSeq,
    };
  }

  return {
    ...remoteShop,
    memberUids: memberUids.length > 0 ? memberUids : remoteShop.memberUids,
    teamMembers,
    lastRateFetchAt,
    lastBackupExportAt,
    nextReceiptSeq,
  };
}
