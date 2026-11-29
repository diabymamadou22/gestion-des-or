import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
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
  StockMovement,
  SyncQueueItem,
  UserProfile,
  WeighingLotRow,
} from '../types/domain';

export interface LocalDatabaseSnapshot {
  profile: UserProfile;
  shop: ShopConfig;
  transactions: GoldTransaction[];
  clients: ClientContact[];
  stockMovements: StockMovement[];
  expenses: CashExpense[];
  cashAdjustments?: CashAdjustment[];
  rateHistory: RateHistoryEntry[];
  auditLogs: AuditLog[];
  converterHistory: ConverterSnapshot[];
  weighingRows?: WeighingLotRow[];
  syncQueue: SyncQueueItem[];
  pinHash?: string;
  adminPinHash?: string;
  lastSyncedAt?: string;
}

const STORAGE_KEY = 'sanugold_mali_local_db_v1';
const IDB_NAME = 'sanugold_mali_idb_v1';
const IDB_STORE = 'snapshot';
const IDB_KEY = 'main';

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
          resolve(val);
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
          addedAt: nowIso,
        },
      ],
      defaultCurrency: 'XOF',
      defaultUnit: 'g',
      printFormat: 'a4',
      lossPercent: 0,
      buyPrice24kXof: 70000,
      sellPrice24kXof: 72000,
      worldGoldUsdOz: 2650,
      usdToXof: 608,
      eurToXof: 655.957,
      marginPercent: 3.5,
      alertThresholdXof: 53000,
      nextReceiptSeq: 1,
      lastRateFetchAt: nowIso,
    },
    transactions: [],
    clients: [],
    stockMovements: [],
    expenses: [],
    cashAdjustments: [],
    rateHistory: [
      {
        id: 'rate_init_1',
        shopId,
        ownerId: uid,
        memberUids: [uid],
        buyPrice24kXof: 48800,
        sellPrice24kXof: 50800,
        worldGoldUsdOz: 2615,
        usdToXof: 608,
        eurToXof: 655.957,
        recordedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        createdByUid: uid,
      },
      {
        id: 'rate_init_2',
        shopId,
        ownerId: uid,
        memberUids: [uid],
        buyPrice24kXof: 49200,
        sellPrice24kXof: 51100,
        worldGoldUsdOz: 2635,
        usdToXof: 608,
        eurToXof: 655.957,
        recordedAt: new Date(Date.now() - 86400000 * 1).toISOString(),
        createdByUid: uid,
      },
      {
        id: 'rate_init_3',
        shopId,
        ownerId: uid,
        memberUids: [uid],
        buyPrice24kXof: 49500,
        sellPrice24kXof: 51500,
        worldGoldUsdOz: 2650,
        usdToXof: 608,
        eurToXof: 655.957,
        recordedAt: nowIso,
        createdByUid: uid,
      },
    ],
    auditLogs: [],
    converterHistory: [],
    syncQueue: [],
  };
}

export class LocalRepository {
  load(): LocalDatabaseSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSnapshot();
      const parsed = JSON.parse(raw) as LocalDatabaseSnapshot;
      if (!parsed.shop || !parsed.profile) return createDefaultSnapshot();
      return {
        ...parsed,
        cashAdjustments: parsed.cashAdjustments || [],
      };
    } catch {
      return createDefaultSnapshot();
    }
  }

  save(snapshot: LocalDatabaseSnapshot): void {
    // Sauvegarde haute capacité asynchrone dans IndexedDB
    void saveSnapshotToIndexedDb(snapshot);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      try {
        // Si localStorage approche 5 Mo (beaucoup de photos), on allège la copie synchrone ; IndexedDB garde 100% des photos
        localStorage.setItem(STORAGE_KEY, JSON.stringify(createQuotaSafeCopy(snapshot)));
      } catch (err) {
        console.error('Local storage quota exceeded:', err);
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
    return {
      ...parsed,
      cashAdjustments: parsed.cashAdjustments || [],
    };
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
    const firestoreShop = stripUndefined({
      id: shopId,
      name: s.name,
      address: s.address || '',
      phone: s.phone || '',
      logoDataUrl: s.logoDataUrl,
      ownerId: user.uid,
      memberUids: Array.from(new Set([user.uid, ...(s.memberUids || [])])).slice(0, 20),
      defaultCurrency: s.defaultCurrency,
      defaultUnit: s.defaultUnit,
      lossPercent: s.lossPercent,
      buyPrice24kXof: s.buyPrice24kXof,
      sellPrice24kXof: s.sellPrice24kXof,
      worldGoldUsdOz: s.worldGoldUsdOz,
      usdToXof: s.usdToXof,
      eurToXof: s.eurToXof,
      marginPercent: s.marginPercent,
      alertThresholdXof: s.alertThresholdXof,
      nextReceiptSeq: s.nextReceiptSeq,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await setDoc(ref, firestoreShop, { merge: true });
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

  const cleanPayload = stripUndefined({
    ...item.payload,
    shopId,
    ownerId: user.uid,
    memberUids: [user.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if ('createdByUid' in cleanPayload) {
    cleanPayload.createdByUid = user.uid;
  }
  if ('actorUid' in cleanPayload) {
    cleanPayload.actorUid = user.uid;
  }

  try {
    await setDoc(docRef, cleanPayload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pullShopDataFromFirestore(
  shopId: string,
  uid: string
): Promise<Partial<LocalDatabaseSnapshot> | null> {
  try {
    const shopsQ = query(collection(db, 'shops'), where('ownerId', '==', uid));
    const shopsSnap = await getDocs(shopsQ);
    if (shopsSnap.empty) return null;

    const shopDoc = shopsSnap.docs[0];
    const shopData = shopDoc.data() as Record<string, unknown>;
    const resolvedShopId = shopDoc.id;

    const [txSnap, clientsSnap, stockSnap, expSnap, ratesSnap, auditSnap] = await Promise.all([
      getDocs(query(collection(db, 'shops', resolvedShopId, 'transactions'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'shops', resolvedShopId, 'clients'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'shops', resolvedShopId, 'stockMovements'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'shops', resolvedShopId, 'expenses'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'shops', resolvedShopId, 'rateHistory'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'shops', resolvedShopId, 'auditLogs'), where('ownerId', '==', uid))),
    ]);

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
        ownerId: String(shopData.ownerId || uid),
        memberUids: (shopData.memberUids as string[]) || [uid],
        teamMembers: [],
        defaultCurrency: (shopData.defaultCurrency as ShopConfig['defaultCurrency']) || 'XOF',
        defaultUnit: (shopData.defaultUnit as ShopConfig['defaultUnit']) || 'g',
        lossPercent: Number(shopData.lossPercent ?? 1.5),
        buyPrice24kXof: Number(shopData.buyPrice24kXof ?? 49500),
        sellPrice24kXof: Number(shopData.sellPrice24kXof ?? 51500),
        worldGoldUsdOz: Number(shopData.worldGoldUsdOz ?? 2650),
        usdToXof: Number(shopData.usdToXof ?? 608),
        eurToXof: Number(shopData.eurToXof ?? 655.957),
        marginPercent: Number(shopData.marginPercent ?? 3.5),
        alertThresholdXof: Number(shopData.alertThresholdXof ?? 53000),
        nextReceiptSeq: Number(shopData.nextReceiptSeq ?? 1),
      },
      transactions: txSnap.docs.map((d) => d.data() as GoldTransaction),
      clients: clientsSnap.docs.map((d) => d.data() as ClientContact),
      stockMovements: stockSnap.docs.map((d) => d.data() as StockMovement),
      expenses: expSnap.docs.map((d) => d.data() as CashExpense),
      rateHistory: ratesSnap.docs.map((d) => d.data() as RateHistoryEntry),
      auditLogs: auditSnap.docs.map((d) => ({
        ...(d.data() as Omit<AuditLog, 'timestamp'>),
        timestamp: new Date().toISOString(),
      })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `shops/${shopId}`);
  }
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
    } else if ((remote.localUpdatedAt ?? 0) > (existing.localUpdatedAt ?? 0)) {
      map.set(remote.id, remote);
      conflictsResolved += 1;
    }
  }
  return { merged: Array.from(map.values()), conflictsResolved };
}
