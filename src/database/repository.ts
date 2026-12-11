import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  limit,
  serverTimestamp,
  query,
  where,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../services/firebaseClient';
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
import { hashPinSalted, sealPin } from '../utils/cryptoPin';
import { normalizeA4InvoiceDesign } from '../utils/invoiceDesigns';
import { normalizeUserRole } from '../utils/roles';
import {
  isUntouchedDefaultSnapshot,
  mergeLastWriteWins,
  mergeShopConfig,
  mergeSnapshotsNonDestructive,
  normalizeAndMigrateSnapshot,
  type SnapshotDataShape,
} from '../utils/syncMerge';

export {
  isUntouchedDefaultSnapshot,
  mergeLastWriteWins,
  mergeShopConfig,
  mergeSnapshotsNonDestructive,
  normalizeAndMigrateSnapshot,
};

export interface LocalDatabaseSnapshot extends SnapshotDataShape {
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

const STORAGE_KEY = 'sanugold_mali_local_db_v1';
const IDB_NAME = 'sanugold_mali_idb_v1';
const IDB_STORE = 'snapshot';
const IDB_KEY = 'main';

let idbHydrationComplete = false;
let pendingIdbWrite: LocalDatabaseSnapshot | null = null;

export function markIdbHydrationComplete(snapshotToFlush?: LocalDatabaseSnapshot): void {
  idbHydrationComplete = true;
  const target = snapshotToFlush ?? pendingIdbWrite;
  pendingIdbWrite = null;
  if (target) {
    void saveSnapshotToIndexedDb(target);
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const dbInst = req.result;
        if (!dbInst.objectStoreNames.contains(IDB_STORE)) {
          dbInst.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSnapshotFromIndexedDb(): Promise<LocalDatabaseSnapshot | null> {
  const dbInst = await openIdb();
  if (!dbInst) return null;
  return new Promise((resolve) => {
    try {
      const tx = dbInst.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as LocalDatabaseSnapshot | undefined;
        if (val && val.shop && val.profile) {
          resolve(normalizeAndMigrateSnapshot(val, createDefaultSnapshot));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSnapshotToIndexedDb(snapshot: LocalDatabaseSnapshot): Promise<void> {
  if (!idbHydrationComplete) {
    pendingIdbWrite = snapshot;
    return;
  }
  const dbInst = await openIdb();
  if (!dbInst) return;
  return new Promise((resolve) => {
    try {
      const tx = dbInst.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(snapshot, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function createQuotaSafeCopy(snapshot: LocalDatabaseSnapshot): LocalDatabaseSnapshot {
  return {
    ...snapshot,
    transactions: snapshot.transactions.map((t) => ({ ...t, photoDataUrl: undefined })),
    clients: snapshot.clients.map((c) => ({ ...c, idPhotoDataUrl: undefined })),
  };
}

export function createDefaultSnapshot(uid = 'local_patron', displayName = 'Patron Comptoir'): LocalDatabaseSnapshot {
  const shopId = uid === 'local_patron' ? 'shop_local_mali' : `shop_${uid}`;
  const nowIso = new Date().toISOString();
  const defaultPinHash = hashPinSalted('00223');
  return {
    profile: {
      uid,
      displayName,
      role: 'admin',
      shopId,
      preferredLang: 'fr',
      theme: 'daylight',
      pinEnabled: true,
      adminPinEnabled: true,
      pinLength: 5,
      adminPinLength: 5,
      pinConfigured: true,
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
          addedAt: nowIso,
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
    pinHash: defaultPinHash,
    adminPinHash: defaultPinHash,
    sealedPin: sealPin('00223'),
    schemaVersion: 2,
  };
}

export class LocalRepository {
  load(): LocalDatabaseSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSnapshot();
      const parsed = JSON.parse(raw) as unknown;
      return normalizeAndMigrateSnapshot(parsed, createDefaultSnapshot);
    } catch {
      return createDefaultSnapshot();
    }
  }

  save(
    snapshot: LocalDatabaseSnapshot,
    options?: { allowOverwriteWithEmpty?: boolean }
  ): { quotaFallbackUsed: boolean } {
    const normalized = normalizeAndMigrateSnapshot(snapshot, createDefaultSnapshot);
    if (!options?.allowOverwriteWithEmpty && isUntouchedDefaultSnapshot(normalized)) {
      try {
        const existingRaw = localStorage.getItem(STORAGE_KEY);
        if (existingRaw) {
          const existing = normalizeAndMigrateSnapshot(JSON.parse(existingRaw), createDefaultSnapshot);
          if (!isUntouchedDefaultSnapshot(existing)) {
            return { quotaFallbackUsed: false };
          }
        }
      } catch {
        // Ignore parse failures
      }
    }

    // Sauvegarde haute capacité asynchrone dans IndexedDB (protégée jusqu'à hydratation initiale)
    void saveSnapshotToIndexedDb(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return { quotaFallbackUsed: false };
    } catch {
      try {
        // Si localStorage approche 5 Mo (beaucoup de photos), on allège la copie synchrone ; IndexedDB garde 100% des photos
        localStorage.setItem(STORAGE_KEY, JSON.stringify(createQuotaSafeCopy(normalized)));
        return { quotaFallbackUsed: true };
      } catch (err) {
        console.error('Local storage quota exceeded:', err);
        return { quotaFallbackUsed: true };
      }
    }
  }

  exportBackupJson(snapshot: LocalDatabaseSnapshot): string {
    return JSON.stringify(snapshot, null, 2);
  }

  parseBackupJson(rawJson: string): LocalDatabaseSnapshot {
    const parsed = JSON.parse(rawJson) as LocalDatabaseSnapshot;
    if (!parsed.shop || !parsed.profile || !Array.isArray(parsed.transactions)) {
      throw new Error('Fichier de sauvegarde invalide');
    }
    return normalizeAndMigrateSnapshot(parsed, createDefaultSnapshot);
  }
}

export const localRepo = new LocalRepository();

/**
 * Strips undefined values so Firestore validation passes cleanly.
 */
function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function resolveMemberUids(raw: unknown, ownerId: string, currentUid: string): string[] {
  const list = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string' && v.length > 0 && v !== 'local_patron')
    : [];
  return Array.from(new Set([ownerId, currentUid, ...list])).slice(0, 20);
}

export async function syncQueueItemToFirestore(
  item: SyncQueueItem,
  shopId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentification Firebase requise pour synchroniser.');
  }

  if (item.collection === 'shop') {
    const path = `shops/${shopId}`;
    const ref = doc(db, 'shops', shopId);
    const s = item.payload as unknown as ShopConfig;
    const ownerId = s.ownerId && s.ownerId !== 'local_patron' ? s.ownerId : user.uid;
    const memberUids = resolveMemberUids(s.memberUids, ownerId, user.uid);

    const rawThresholds = s.minStockThresholds;
    const cleanedThresholds: Record<string, number> | undefined =
      rawThresholds && typeof rawThresholds === 'object'
        ? (() => {
            const out: Record<string, number> = {};
            for (const key of ['nuggets', 'powder', 'ingot', 'jewelry'] as const) {
              const v = rawThresholds[key];
              if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
                out[key] = v;
              }
            }
            return Object.keys(out).length > 0 ? out : undefined;
          })()
        : undefined;

    const sanitizedTeamMembers: TeamMember[] = Array.isArray(s.teamMembers)
      ? s.teamMembers
          .filter((m) => m && typeof m.uid === 'string' && m.uid.trim().length > 0 && typeof m.name === 'string' && m.name.trim().length > 0)
          .slice(0, 25)
          .map((m) => ({
            uid: m.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
            name: m.name.trim().slice(0, 120),
            ...(m.phone && m.phone.trim() ? { phone: m.phone.trim().slice(0, 40) } : {}),
            role: normalizeUserRole(m.role),
            active: Boolean(m.active),
            addedAt: typeof m.addedAt === 'string' && m.addedAt ? m.addedAt.slice(0, 40) : new Date().toISOString(),
          }))
      : [];

    const mutableShopFields = stripUndefined({
      name: s.name,
      address: s.address || '',
      phone: s.phone || '',
      logoDataUrl: s.logoDataUrl ? s.logoDataUrl : undefined,
      stampDataUrl: s.stampDataUrl ? s.stampDataUrl : undefined,
      memberUids,
      teamMembers: sanitizedTeamMembers,
      defaultCurrency: s.defaultCurrency,
      defaultUnit: s.defaultUnit,
      printFormat: s.printFormat || 'a4',
      a4InvoiceDesign: normalizeA4InvoiceDesign(s.a4InvoiceDesign),
      lossPercent: s.lossPercent,
      buyPrice24kXof: s.buyPrice24kXof,
      sellPrice24kXof: s.sellPrice24kXof,
      worldGoldUsdOz: s.worldGoldUsdOz,
      usdToXof: s.usdToXof,
      eurToXof: s.eurToXof,
      marginPercent: s.marginPercent,
      alertThresholdXof: s.alertThresholdXof,
      creditAlertDays: Math.max(1, Math.min(365, Math.trunc(s.creditAlertDays ?? 7))),
      minStockThresholds: cleanedThresholds,
      nextReceiptSeq: Math.max(1, Math.trunc(s.nextReceiptSeq || 1)),
    });

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const updateShopPayload: Record<string, unknown> = {
          ...mutableShopFields,
          updatedAt: serverTimestamp(),
        };
        if (s.logoDataUrl === '') {
          updateShopPayload.logoDataUrl = deleteField();
        }
        if (s.stampDataUrl === '') {
          updateShopPayload.stampDataUrl = deleteField();
        }
        if (s.minStockThresholds !== undefined && !cleanedThresholds) {
          updateShopPayload.minStockThresholds = deleteField();
        }
        await updateDoc(ref, updateShopPayload);
      } else {
        await setDoc(ref, {
          ...mutableShopFields,
          id: shopId,
          ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return;
  }

  const subCol = item.collection;
  const path = `shops/${shopId}/${subCol}/${item.docId}`;
  const docRef = doc(db, 'shops', shopId, subCol, item.docId);

  if (item.operation === 'delete') {
    try {
      await deleteDoc(docRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    return;
  }

  const rawOwnerId = item.payload.ownerId;
  const resolvedOwnerId =
    typeof rawOwnerId === 'string' && rawOwnerId && rawOwnerId !== 'local_patron'
      ? rawOwnerId
      : user.uid;
  const resolvedMembers = resolveMemberUids(item.payload.memberUids, resolvedOwnerId, user.uid);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      if (subCol === 'auditLogs') {
        // Les logs d'audit sont immuables une fois créés
        return;
      }
      const updatePayload = stripUndefined({ ...item.payload });
      delete updatePayload.id;
      delete updatePayload.shopId;
      delete updatePayload.ownerId;
      delete updatePayload.createdAt;
      delete updatePayload.createdByUid;
      delete updatePayload.createdByName;
      delete updatePayload.receiptNumber;
      delete updatePayload.actorUid;
      if (
        user.uid === resolvedOwnerId &&
        ['transactions', 'clients', 'stockMovements', 'smeltingLots', 'supplyItems', 'expenses', 'cashAdjustments'].includes(subCol)
      ) {
        updatePayload.memberUids = resolvedMembers;
      } else {
        delete updatePayload.memberUids;
      }
      const optionalClearableKeys: Record<string, string[]> = {
        transactions: ['clientId', 'waterWeightGrams', 'density', 'notes', 'photoDataUrl', 'currency', 'exchangeRateToXof', 'originalTotalAmount', 'originalPaidAmount', 'advanceDeductedXof'],
        clients: ['phone', 'address', 'idNumber', 'idPhotoDataUrl', 'notes'],
        supplyItems: ['notes'],
        smeltingLots: ['refineryName', 'notes'],
        expenses: ['currency', 'exchangeRateToXof', 'originalAmount'],
        cashAdjustments: ['currency', 'exchangeRateToXof', 'originalAmount', 'clientId', 'kind'],
      };
      const existingData = existingSnap.data() as Record<string, unknown>;
      for (const optKey of optionalClearableKeys[subCol] ?? []) {
        if (optKey in existingData && (item.payload[optKey] === undefined || item.payload[optKey] === '')) {
          updatePayload[optKey] = deleteField();
        }
      }
      await updateDoc(docRef, {
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      const createPayload = stripUndefined({
        ...item.payload,
        id: item.docId,
        shopId,
        ownerId: resolvedOwnerId,
        memberUids: resolvedMembers,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if ('createdByUid' in createPayload) {
        createPayload.createdByUid = user.uid;
      }
      if ('actorUid' in createPayload) {
        createPayload.actorUid = user.uid;
      }
      await setDoc(docRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pullShopDataFromFirestore(
  shopId: string,
  uid: string
): Promise<Partial<LocalDatabaseSnapshot> | null> {
  try {
    const shopsQ = query(collection(db, 'shops'), where('memberUids', 'array-contains', uid), limit(10));
    const shopsSnap = await getDocs(shopsQ);
    if (shopsSnap.empty) return null;

    const shopDoc =
      shopsSnap.docs.find((d) => d.id === shopId) || shopsSnap.docs[0];
    const shopData = shopDoc.data() as Record<string, unknown>;
    const resolvedShopId = shopDoc.id;

    const [txSnap, clientsSnap, stockSnap, smeltingSnap, supplySnap, expSnap, cashAdjSnap, ratesSnap, auditSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'shops', resolvedShopId, 'transactions'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'clients'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'stockMovements'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'smeltingLots'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'supplyItems'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'expenses'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'cashAdjustments'), where('memberUids', 'array-contains', uid), limit(250))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'rateHistory'), where('memberUids', 'array-contains', uid), limit(100))),
        getDocs(query(collection(db, 'shops', resolvedShopId, 'auditLogs'), where('memberUids', 'array-contains', uid), limit(200))),
      ]);

    const stripServerTimestamps = <T>(raw: Record<string, unknown>): T => {
      const copy = { ...raw };
      delete copy.createdAt;
      delete copy.updatedAt;
      return copy as unknown as T;
    };

    const rawMinThresholds =
      shopData.minStockThresholds && typeof shopData.minStockThresholds === 'object'
        ? (shopData.minStockThresholds as Record<string, unknown>)
        : undefined;
    const minStockThresholds = rawMinThresholds
      ? {
          ...(typeof rawMinThresholds.nuggets === 'number' ? { nuggets: rawMinThresholds.nuggets } : {}),
          ...(typeof rawMinThresholds.powder === 'number' ? { powder: rawMinThresholds.powder } : {}),
          ...(typeof rawMinThresholds.ingot === 'number' ? { ingot: rawMinThresholds.ingot } : {}),
          ...(typeof rawMinThresholds.jewelry === 'number' ? { jewelry: rawMinThresholds.jewelry } : {}),
        }
      : undefined;

    const parsedTeamMembers: TeamMember[] = Array.isArray(shopData.teamMembers)
      ? shopData.teamMembers
          .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object'))
          .map((m) => ({
            uid: String(m.uid || ''),
            name: String(m.name || ''),
            ...(typeof m.phone === 'string' && m.phone ? { phone: m.phone } : {}),
            role: normalizeUserRole(typeof m.role === 'string' ? m.role : undefined),
            active: m.active !== false,
            addedAt: typeof m.addedAt === 'string' ? m.addedAt : new Date().toISOString(),
          }))
          .filter((m) => m.uid && m.name)
      : [];

    return {
      shop: {
        id: resolvedShopId,
        name: String(shopData.name || 'Comptoir SanuGold'),
        address: String(shopData.address || ''),
        phone: String(shopData.phone || ''),
        logoDataUrl:
          typeof shopData.logoDataUrl === 'string' && shopData.logoDataUrl
            ? shopData.logoDataUrl
            : undefined,
        stampDataUrl:
          typeof shopData.stampDataUrl === 'string' && shopData.stampDataUrl
            ? shopData.stampDataUrl
            : undefined,
        ownerId: String(shopData.ownerId || uid),
        memberUids: (shopData.memberUids as string[]) || [uid],
        teamMembers: parsedTeamMembers,
        defaultCurrency: (shopData.defaultCurrency as ShopConfig['defaultCurrency']) || 'XOF',
        defaultUnit: (shopData.defaultUnit as ShopConfig['defaultUnit']) || 'g',
        printFormat: (shopData.printFormat as ShopConfig['printFormat']) || 'a4',
        a4InvoiceDesign: normalizeA4InvoiceDesign(
          typeof shopData.a4InvoiceDesign === 'string' ? shopData.a4InvoiceDesign : undefined
        ),
        lossPercent: Number(shopData.lossPercent ?? 0),
        buyPrice24kXof: Number(shopData.buyPrice24kXof ?? 0),
        sellPrice24kXof: Number(shopData.sellPrice24kXof ?? 0),
        worldGoldUsdOz: Number(shopData.worldGoldUsdOz ?? 0),
        usdToXof: Number(shopData.usdToXof ?? 608),
        eurToXof: Number(shopData.eurToXof ?? 655.957),
        marginPercent: Number(shopData.marginPercent ?? 3.5),
        alertThresholdXof: Number(shopData.alertThresholdXof ?? 0),
        creditAlertDays: Number(shopData.creditAlertDays ?? 7),
        minStockThresholds,
        nextReceiptSeq: Number(shopData.nextReceiptSeq ?? 1),
      },
      transactions: txSnap.docs.map((d) => stripServerTimestamps<GoldTransaction>(d.data())),
      clients: clientsSnap.docs.map((d) => stripServerTimestamps<ClientContact>(d.data())),
      stockMovements: stockSnap.docs.map((d) => stripServerTimestamps<StockMovement>(d.data())),
      smeltingLots: smeltingSnap.docs.map((d) => stripServerTimestamps<SmeltingLot>(d.data())),
      supplyItems: supplySnap.docs.map((d) => stripServerTimestamps<SupplyStockItem>(d.data())),
      expenses: expSnap.docs.map((d) => stripServerTimestamps<CashExpense>(d.data())),
      cashAdjustments: cashAdjSnap.docs.map((d) => stripServerTimestamps<CashAdjustment>(d.data())),
      rateHistory: ratesSnap.docs.map((d) => stripServerTimestamps<RateHistoryEntry>(d.data())),
      auditLogs: auditSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown> & {
          createdAt?: { toDate?: () => Date };
        };
        const ts =
          typeof raw.timestamp === 'string' && raw.timestamp
            ? raw.timestamp
            : raw.createdAt && typeof raw.createdAt.toDate === 'function'
            ? raw.createdAt.toDate().toISOString()
            : new Date().toISOString();
        const cleaned = stripServerTimestamps<Omit<AuditLog, 'timestamp'>>(raw);
        return {
          ...cleaned,
          timestamp: ts,
        };
      }),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `shops/${shopId}`);
  }
}

export async function verifyRemoteShopAccess(targetShopId: string): Promise<{ ok: boolean; shopName?: string; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Connectez-vous avec Google avant de rejoindre un comptoir.' };
  }
  try {
    const ref = doc(db, 'shops', targetShopId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { ok: false, error: 'Code comptoir introuvable.' };
    }
    const data = snap.data() as Record<string, unknown>;
    return { ok: true, shopName: String(data.name || targetShopId) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission')) {
      return {
        ok: false,
        error:
          "Accès non autorisé : demandez d'abord au Patron d'ajouter votre identifiant appareil dans son comptoir.",
      };
    }
    return { ok: false, error: msg };
  }
}
