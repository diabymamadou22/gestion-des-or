import { create } from 'zustand';
import type {
  AuditLog,
  CashExpense,
  ClientContact,
  ConverterSnapshot,
  GoldForm,
  GoldTransaction,
  Language,
  NavTab,
  RateHistoryEntry,
  ShopConfig,
  StockMovement,
  SyncEntityCollection,
  SyncQueueItem,
  TeamMember,
  ThemeMode,
  UserProfile,
  UserRole,
  WeighingLotRow,
} from '../types/domain';
import {
  createDefaultSnapshot,
  localRepo,
  mergeLastWriteWins,
  pullShopDataFromFirestore,
  syncQueueItemToFirestore,
  type LocalDatabaseSnapshot,
} from '../database/repository';
import { auth, testConnection } from '../services/firebaseClient';
import { fetchLiveMarketRates } from '../services/marketRateService';
import { generateSafeId } from '../utils/validation';

interface AppState extends LocalDatabaseSnapshot {
  activeTab: NavTab;
  isOnline: boolean;
  isSyncing: boolean;
  isLocked: boolean;
  isAuthenticated: boolean;
  authReady: boolean;
  lastSyncError: string | null;
  conflictsResolvedCount: number;
  prefillTransactionFromConverter: ConverterSnapshot | null;
  newTransactionModalOpen: boolean;
  printTransaction: GoldTransaction | null;
  weighingRows: WeighingLotRow[];

  // Navigation & UI
  setActiveTab: (tab: NavTab) => void;
  setNewTransactionModalOpen: (open: boolean) => void;
  setPrefillTransaction: (snap: ConverterSnapshot | null) => void;
  triggerDirectPrint: (tx: GoldTransaction) => void;
  clearPrintTransaction: () => void;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: Language) => void;
  setOnlineStatus: (online: boolean) => void;

  // Weighing Lot Table
  addWeighingRow: (row: WeighingLotRow) => void;
  removeWeighingRow: (id: string) => void;
  clearWeighingRows: () => void;

  // Auth & Security
  setAuthUser: (uid: string | null, displayName?: string, email?: string) => void;
  enterOfflineLocalMode: () => void;
  setRolePreview: (role: UserRole) => void;
  setPinCode: (pin: string | null) => void;
  unlockWithPin: (pin: string) => boolean;
  lockApp: () => void;

  // Business Mutations (Offline-first + Queue)
  addConverterSnapshot: (snap: ConverterSnapshot) => void;
  updateShopSettings: (partial: Partial<ShopConfig>) => void;
  updateDailyRates: (params: {
    buyPrice24kXof: number;
    sellPrice24kXof: number;
    worldGoldUsdOz: number;
    usdToXof: number;
    eurToXof: number;
    marginPercent: number;
    alertThresholdXof: number;
  }) => void;
  refreshLiveRates: () => Promise<void>;
  createTransaction: (
    tx: Omit<
      GoldTransaction,
      | 'id'
      | 'receiptNumber'
      | 'shopId'
      | 'ownerId'
      | 'memberUids'
      | 'createdByUid'
      | 'createdByName'
      | 'status'
      | 'localUpdatedAt'
    >
  ) => GoldTransaction;
  cancelTransaction: (txId: string, reason: string) => void;
  deleteTransaction: (txId: string) => void;
  recordTransactionPayment: (txId: string, additionalPaidXof: number) => void;
  upsertClient: (
    client: Omit<ClientContact, 'id' | 'shopId' | 'ownerId' | 'memberUids' | 'localUpdatedAt'> & {
      id?: string;
    }
  ) => ClientContact;
  deleteClient: (clientId: string) => void;
  recordClientSettlement: (clientId: string, amountXof: number, note: string) => void;
  addStockAdjustment: (params: {
    goldForm: GoldForm;
    movementType: 'adjustment' | 'smelting';
    grossDeltaGrams: number;
    pureDeltaGrams: number;
    reason: string;
  }) => void;
  deleteStockMovement: (moveId: string) => void;
  addExpense: (
    expense: Omit<CashExpense, 'id' | 'shopId' | 'ownerId' | 'memberUids' | 'createdByUid' | 'localUpdatedAt'>
  ) => void;
  deleteExpense: (expenseId: string) => void;
  addTeamMember: (name: string, phone: string, role: UserRole) => void;
  toggleTeamMemberActive: (uid: string) => void;
  removeTeamMember: (uid: string) => void;

  // Sync & Backup
  runSync: () => Promise<void>;
  exportBackup: () => string;
  restoreBackup: (json: string) => void;
  loadMaliDemoData: () => void;
  clearAllAddedData: () => void;
}

function hashPinSimple(pin: string): string {
  let hash = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    hash ^= pin.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `pin_${(hash >>> 0).toString(16)}`;
}

function enqueueSync(
  _queue: SyncQueueItem[],
  _collection: SyncEntityCollection,
  _docId: string,
  _payload: Record<string, unknown>,
  _operation: 'upsert' | 'delete' = 'upsert'
): SyncQueueItem[] {
  // Stockage 100% local : aucune file d'attente cloud accumulée
  return [];
}

function makeAudit(
  state: AppState,
  action: string,
  entityType: string,
  entityId: string,
  details: string
): AuditLog {
  return {
    id: generateSafeId('audit'),
    shopId: state.shop.id,
    ownerId: state.shop.ownerId,
    memberUids: state.shop.memberUids,
    actorUid: state.profile.uid,
    actorName: state.profile.displayName,
    actorRole: state.profile.role,
    action,
    entityType,
    entityId,
    details: details.slice(0, 400),
    timestamp: new Date().toISOString(),
  };
}

const initialLocal = localRepo.load();

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}

applyThemeToDom(initialLocal.profile.theme);

function persistState(state: AppState) {
  localRepo.save({
    profile: state.profile,
    shop: state.shop,
    transactions: state.transactions,
    clients: state.clients,
    stockMovements: state.stockMovements,
    expenses: state.expenses,
    rateHistory: state.rateHistory,
    auditLogs: state.auditLogs,
    converterHistory: state.converterHistory,
    weighingRows: state.weighingRows,
    syncQueue: state.syncQueue,
    pinHash: state.pinHash,
    lastSyncedAt: state.lastSyncedAt,
  });
}

export const useAppStore = create<AppState>((set, get) => ({
  ...initialLocal,
  syncQueue: [],
  weighingRows: initialLocal.weighingRows || [],
  activeTab: 'calculator',
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  isLocked: Boolean(initialLocal.profile.pinEnabled && initialLocal.pinHash),
  isAuthenticated: true,
  authReady: true,
  lastSyncError: null,
  conflictsResolvedCount: 0,
  prefillTransactionFromConverter: null,
  newTransactionModalOpen: false,
  printTransaction: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setNewTransactionModalOpen: (newTransactionModalOpen) => set({ newTransactionModalOpen }),
  setPrefillTransaction: (prefillTransactionFromConverter) =>
    set({ prefillTransactionFromConverter }),
  triggerDirectPrint: (tx) => {
    set({ printTransaction: tx });
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        window.print();
      }, 90);
    }
  },
  clearPrintTransaction: () => set({ printTransaction: null }),

  addWeighingRow: (row) => {
    set((state) => {
      const next = { ...state, weighingRows: [...state.weighingRows, row] };
      persistState(next);
      return next;
    });
  },

  removeWeighingRow: (id) => {
    set((state) => {
      const next = {
        ...state,
        weighingRows: state.weighingRows.filter((r) => r.id !== id),
      };
      persistState(next);
      return next;
    });
  },

  clearWeighingRows: () => {
    set((state) => {
      const next = { ...state, weighingRows: [] };
      persistState(next);
      return next;
    });
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    set((state) => {
      const next = {
        ...state,
        profile: { ...state.profile, theme },
      };
      persistState(next);
      return next;
    });
  },

  setLanguage: (preferredLang) => {
    set((state) => {
      const next = {
        ...state,
        profile: { ...state.profile, preferredLang },
      };
      persistState(next);
      return next;
    });
  },

  setOnlineStatus: (isOnline) => set({ isOnline }),

  setAuthUser: (uid, displayName, email) => {
    set((state) => {
      if (!uid) {
        return { ...state, authReady: true };
      }
      const shopId = `shop_${uid}`;
      const updatedShop: ShopConfig = {
        ...state.shop,
        id: state.shop.ownerId === 'local_patron' ? shopId : state.shop.id,
        ownerId: state.shop.ownerId === 'local_patron' ? uid : state.shop.ownerId,
        memberUids: Array.from(
          new Set([uid, ...state.shop.memberUids.filter((m) => m !== 'local_patron')])
        ),
      };
      const next: AppState = {
        ...state,
        authReady: true,
        isAuthenticated: true,
        profile: {
          ...state.profile,
          uid,
          displayName: displayName || state.profile.displayName,
          email: email || state.profile.email,
          shopId: updatedShop.id,
        },
        shop: updatedShop,
      };
      persistState(next);
      return next;
    });
  },

  enterOfflineLocalMode: () => {
    set({ isAuthenticated: true, authReady: true });
  },

  setRolePreview: (role) => {
    set((state) => {
      const audit = makeAudit(
        state,
        'SWITCH_ROLE',
        'user',
        state.profile.uid,
        `Changement de rôle actif : ${role}`
      );
      const next = {
        ...state,
        profile: { ...state.profile, role },
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
      };
      persistState(next);
      return next;
    });
  },

  setPinCode: (pin) => {
    set((state) => {
      const pinHash = pin ? hashPinSimple(pin) : undefined;
      const next = {
        ...state,
        pinHash,
        profile: { ...state.profile, pinEnabled: Boolean(pin) },
      };
      persistState(next);
      return next;
    });
  },

  unlockWithPin: (pin) => {
    const state = get();
    if (!state.pinHash || hashPinSimple(pin) === state.pinHash) {
      set({ isLocked: false });
      return true;
    }
    return false;
  },

  lockApp: () => {
    const state = get();
    if (state.profile.pinEnabled && state.pinHash) {
      set({ isLocked: true });
    }
  },

  addConverterSnapshot: (snap) => {
    set((state) => {
      const next = {
        ...state,
        converterHistory: [snap, ...state.converterHistory].slice(0, 20),
      };
      persistState(next);
      return next;
    });
  },

  updateShopSettings: (partial) => {
    set((state) => {
      const updatedShop: ShopConfig = { ...state.shop, ...partial };
      const audit = makeAudit(
        state,
        'UPDATE_SHOP_SETTINGS',
        'shop',
        updatedShop.id,
        `Mise à jour paramètres comptoir (${updatedShop.name})`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'shop',
        updatedShop.id,
        updatedShop as unknown as Record<string, unknown>
      );
      queue = enqueueSync(
        queue,
        'auditLogs',
        audit.id,
        {
          id: audit.id,
          shopId: audit.shopId,
          ownerId: audit.ownerId,
          memberUids: audit.memberUids,
          actorUid: audit.actorUid,
          actorName: audit.actorName,
          actorRole: audit.actorRole,
          action: audit.action,
          entityType: audit.entityType,
          entityId: audit.entityId,
          details: audit.details,
        }
      );
      const next = {
        ...state,
        shop: updatedShop,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  updateDailyRates: (params) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const nowIso = new Date().toISOString();
      const updatedShop: ShopConfig = {
        ...state.shop,
        ...params,
        lastRateFetchAt: nowIso,
      };
      const rateEntry: RateHistoryEntry = {
        id: generateSafeId('rate'),
        shopId: updatedShop.id,
        ownerId: updatedShop.ownerId,
        memberUids: updatedShop.memberUids,
        buyPrice24kXof: params.buyPrice24kXof,
        sellPrice24kXof: params.sellPrice24kXof,
        worldGoldUsdOz: params.worldGoldUsdOz,
        usdToXof: params.usdToXof,
        eurToXof: params.eurToXof,
        recordedAt: nowIso,
        createdByUid: state.profile.uid,
      };
      const audit = makeAudit(
        state,
        'UPDATE_DAILY_RATES',
        'rate',
        rateEntry.id,
        `Achat: ${params.buyPrice24kXof} FCFA/g · Vente: ${params.sellPrice24kXof} FCFA/g`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'shop',
        updatedShop.id,
        updatedShop as unknown as Record<string, unknown>
      );
      queue = enqueueSync(
        queue,
        'rateHistory',
        rateEntry.id,
        rateEntry as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next = {
        ...state,
        shop: updatedShop,
        rateHistory: [...state.rateHistory, rateEntry].slice(-60),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  refreshLiveRates: async () => {
    const state = get();
    const fetched = await fetchLiveMarketRates(state.shop.worldGoldUsdOz);
    set((curr) => {
      const updatedShop: ShopConfig = {
        ...curr.shop,
        usdToXof: fetched.usdToXof,
        eurToXof: fetched.eurToXof,
        worldGoldUsdOz: fetched.worldGoldUsdOz,
        lastRateFetchAt: fetched.fetchedAt,
      };
      const queue = enqueueSync(
        curr.syncQueue,
        'shop',
        updatedShop.id,
        updatedShop as unknown as Record<string, unknown>
      );
      const next = { ...curr, shop: updatedShop, syncQueue: queue };
      persistState(next);
      return next;
    });
  },

  createTransaction: (input) => {
    const state = get();
    const seq = state.shop.nextReceiptSeq;
    const year = new Date().getFullYear();
    const receiptNumber = `SG-${year}-${String(seq).padStart(4, '0')}`;
    const nowMs = Date.now();

    const newTx: GoldTransaction = {
      ...input,
      id: generateSafeId('tx'),
      receiptNumber,
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      createdByUid: state.profile.uid,
      createdByName: state.profile.displayName,
      status: 'active',
      localUpdatedAt: nowMs,
    };

    const stockDeltaSign = newTx.type === 'buy' ? 1 : -1;
    const stockMove: StockMovement = {
      id: generateSafeId('stk'),
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      goldForm: newTx.goldForm,
      movementType: newTx.type === 'buy' ? 'purchase' : 'sale',
      grossDeltaGrams: stockDeltaSign * newTx.grossWeightGrams,
      pureDeltaGrams: stockDeltaSign * newTx.netPureWeightGrams,
      reason: `${newTx.type === 'buy' ? 'Achat' : 'Vente'} ${receiptNumber} (${newTx.clientName})`,
      referenceTxId: newTx.id,
      createdByUid: state.profile.uid,
      localUpdatedAt: nowMs,
    };

    const updatedClients = state.clients.map((c) => {
      if (c.id !== newTx.clientId || newTx.remainingXof <= 0) return c;
      // If we sell and client has remaining -> client owes us (+remaining)
      // If we buy and we have remaining -> we owe supplier (-remaining)
      const balanceDelta = newTx.type === 'sell' ? newTx.remainingXof : -newTx.remainingXof;
      return {
        ...c,
        balanceXof: c.balanceXof + balanceDelta,
        localUpdatedAt: nowMs,
      };
    });

    const updatedShop: ShopConfig = {
      ...state.shop,
      nextReceiptSeq: seq + 1,
    };

    const audit = makeAudit(
      state,
      newTx.type === 'buy' ? 'CREATE_PURCHASE' : 'CREATE_SALE',
      'transaction',
      newTx.id,
      `${receiptNumber} · ${newTx.clientName} · ${newTx.netPureWeightGrams.toFixed(2)}g pur · ${newTx.totalXof} FCFA`
    );

    let queue = enqueueSync(
      state.syncQueue,
      'transactions',
      newTx.id,
      newTx as unknown as Record<string, unknown>
    );
    queue = enqueueSync(
      queue,
      'stockMovements',
      stockMove.id,
      stockMove as unknown as Record<string, unknown>
    );
    queue = enqueueSync(
      queue,
      'shop',
      updatedShop.id,
      updatedShop as unknown as Record<string, unknown>
    );
    if (newTx.clientId) {
      const changedClient = updatedClients.find((c) => c.id === newTx.clientId);
      if (changedClient) {
        queue = enqueueSync(
          queue,
          'clients',
          changedClient.id,
          changedClient as unknown as Record<string, unknown>
        );
      }
    }
    queue = enqueueSync(queue, 'auditLogs', audit.id, {
      id: audit.id,
      shopId: audit.shopId,
      ownerId: audit.ownerId,
      memberUids: audit.memberUids,
      actorUid: audit.actorUid,
      actorName: audit.actorName,
      actorRole: audit.actorRole,
      action: audit.action,
      entityType: audit.entityType,
      entityId: audit.entityId,
      details: audit.details,
    });

    set((curr) => {
      const next: AppState = {
        ...curr,
        shop: updatedShop,
        transactions: [newTx, ...curr.transactions],
        stockMovements: [stockMove, ...curr.stockMovements],
        clients: updatedClients,
        auditLogs: [audit, ...curr.auditLogs].slice(0, 200),
        syncQueue: queue,
        prefillTransactionFromConverter: null,
      };
      persistState(next);
      return next;
    });

    // Stockage local immédiat
    return newTx;
  },

  cancelTransaction: (txId, reason) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const target = state.transactions.find((t) => t.id === txId);
      if (!target || target.status === 'cancelled') return state;
      const nowMs = Date.now();

      const updatedTx: GoldTransaction = {
        ...target,
        status: 'cancelled',
        notes: target.notes ? `${target.notes} | Annulé: ${reason}` : `Annulé: ${reason}`,
        localUpdatedAt: nowMs,
      };

      const reverseSign = target.type === 'buy' ? -1 : 1;
      const reversalMove: StockMovement = {
        id: generateSafeId('stk'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        goldForm: target.goldForm,
        movementType: 'adjustment',
        grossDeltaGrams: reverseSign * target.grossWeightGrams,
        pureDeltaGrams: reverseSign * target.netPureWeightGrams,
        reason: `Annulation ${target.receiptNumber}: ${reason}`,
        referenceTxId: target.id,
        createdByUid: state.profile.uid,
        localUpdatedAt: nowMs,
      };

      const updatedClients = state.clients.map((c) => {
        if (c.id !== target.clientId || target.remainingXof <= 0) return c;
        const revertDelta = target.type === 'sell' ? -target.remainingXof : target.remainingXof;
        return {
          ...c,
          balanceXof: c.balanceXof + revertDelta,
          localUpdatedAt: nowMs,
        };
      });

      const audit = makeAudit(
        state,
        'CANCEL_TRANSACTION',
        'transaction',
        target.id,
        `Annulation ${target.receiptNumber} : ${reason}`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'transactions',
        updatedTx.id,
        updatedTx as unknown as Record<string, unknown>
      );
      queue = enqueueSync(
        queue,
        'stockMovements',
        reversalMove.id,
        reversalMove as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next: AppState = {
        ...state,
        transactions: state.transactions.map((t) => (t.id === txId ? updatedTx : t)),
        stockMovements: [reversalMove, ...state.stockMovements],
        clients: updatedClients,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  deleteTransaction: (txId) => {
    set((state) => {
      const target = state.transactions.find((t) => t.id === txId);
      if (!target) return state;
      const nowMs = Date.now();

      const linkedMoves = state.stockMovements.filter((m) => m.referenceTxId === txId);

      // If transaction was active and had unpaid balance tied to a client, reverse that balance
      const updatedClients = state.clients.map((c) => {
        if (target.status !== 'active' || c.id !== target.clientId || target.remainingXof <= 0) {
          return c;
        }
        const revertDelta = target.type === 'sell' ? -target.remainingXof : target.remainingXof;
        return {
          ...c,
          balanceXof: c.balanceXof + revertDelta,
          localUpdatedAt: nowMs,
        };
      });

      const audit = makeAudit(
        state,
        'DELETE_TRANSACTION',
        'transaction',
        target.id,
        `Suppression ${target.receiptNumber} (${target.clientName})`
      );

      let queue = enqueueSync(state.syncQueue, 'transactions', target.id, {}, 'delete');
      for (const mv of linkedMoves) {
        queue = enqueueSync(queue, 'stockMovements', mv.id, {}, 'delete');
      }
      if (target.status === 'active' && target.clientId && target.remainingXof > 0) {
        const changedClient = updatedClients.find((c) => c.id === target.clientId);
        if (changedClient) {
          queue = enqueueSync(
            queue,
            'clients',
            changedClient.id,
            changedClient as unknown as Record<string, unknown>
          );
        }
      }
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next: AppState = {
        ...state,
        transactions: state.transactions.filter((t) => t.id !== txId),
        stockMovements: state.stockMovements.filter((m) => m.referenceTxId !== txId),
        clients: updatedClients,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  recordTransactionPayment: (txId, additionalPaidXof) => {
    set((state) => {
      const target = state.transactions.find((t) => t.id === txId);
      if (!target || target.status !== 'active' || additionalPaidXof <= 0) return state;
      const nowMs = Date.now();
      const newPaid = Math.min(target.totalXof, target.paidXof + additionalPaidXof);
      const actualApplied = newPaid - target.paidXof;
      const updatedTx: GoldTransaction = {
        ...target,
        paidXof: newPaid,
        remainingXof: Math.max(0, target.totalXof - newPaid),
        localUpdatedAt: nowMs,
      };

      const updatedClients = state.clients.map((c) => {
        if (c.id !== target.clientId || actualApplied <= 0) return c;
        const delta = target.type === 'sell' ? -actualApplied : actualApplied;
        return { ...c, balanceXof: c.balanceXof + delta, localUpdatedAt: nowMs };
      });

      const audit = makeAudit(
        state,
        'PAYMENT_SETTLEMENT',
        'transaction',
        target.id,
        `Règlement de ${actualApplied} FCFA sur ${target.receiptNumber}`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'transactions',
        updatedTx.id,
        updatedTx as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next: AppState = {
        ...state,
        transactions: state.transactions.map((t) => (t.id === txId ? updatedTx : t)),
        clients: updatedClients,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  upsertClient: (input) => {
    const state = get();
    const nowMs = Date.now();
    const id = input.id || generateSafeId('cli');
    const client: ClientContact = {
      ...input,
      id,
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      localUpdatedAt: nowMs,
    };

    const exists = state.clients.some((c) => c.id === id);
    const updatedClients = exists
      ? state.clients.map((c) => (c.id === id ? client : c))
      : [client, ...state.clients];

    const queue = enqueueSync(
      state.syncQueue,
      'clients',
      client.id,
      client as unknown as Record<string, unknown>
    );

    set((curr) => {
      const next = { ...curr, clients: updatedClients, syncQueue: queue };
      persistState(next);
      return next;
    });

    // Stockage local immédiat
    return client;
  },

  deleteClient: (clientId) => {
    set((state) => {
      const target = state.clients.find((c) => c.id === clientId);
      if (!target) return state;

      const audit = makeAudit(
        state,
        'DELETE_CLIENT',
        'client',
        clientId,
        `Suppression fiche client : ${target.name}`
      );

      let queue = enqueueSync(state.syncQueue, 'clients', clientId, {}, 'delete');
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next: AppState = {
        ...state,
        clients: state.clients.filter((c) => c.id !== clientId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  recordClientSettlement: (clientId, amountXof, note) => {
    set((state) => {
      const target = state.clients.find((c) => c.id === clientId);
      if (!target || amountXof === 0) return state;
      const nowMs = Date.now();
      const updatedClient: ClientContact = {
        ...target,
        balanceXof: target.balanceXof + amountXof,
        localUpdatedAt: nowMs,
      };
      const audit = makeAudit(
        state,
        'CLIENT_BALANCE_ADJUST',
        'client',
        clientId,
        `${target.name}: ajustement solde ${amountXof} FCFA (${note})`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'clients',
        updatedClient.id,
        updatedClient as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next = {
        ...state,
        clients: state.clients.map((c) => (c.id === clientId ? updatedClient : c)),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  addStockAdjustment: (params) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const nowMs = Date.now();
      const move: StockMovement = {
        id: generateSafeId('stk'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        goldForm: params.goldForm,
        movementType: params.movementType,
        grossDeltaGrams: params.grossDeltaGrams,
        pureDeltaGrams: params.pureDeltaGrams,
        reason: params.reason,
        createdByUid: state.profile.uid,
        localUpdatedAt: nowMs,
      };
      const audit = makeAudit(
        state,
        'STOCK_ADJUSTMENT',
        'stock',
        move.id,
        `${params.goldForm} · ${params.pureDeltaGrams > 0 ? '+' : ''}${params.pureDeltaGrams}g pur · ${params.reason}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'stockMovements',
        move.id,
        move as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next = {
        ...state,
        stockMovements: [move, ...state.stockMovements],
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  deleteStockMovement: (moveId) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const target = state.stockMovements.find((m) => m.id === moveId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_STOCK_MOVEMENT',
        'stock',
        moveId,
        `Suppression mouvement stock : ${target.reason}`
      );
      let queue = enqueueSync(state.syncQueue, 'stockMovements', moveId, {}, 'delete');
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });
      const next: AppState = {
        ...state,
        stockMovements: state.stockMovements.filter((m) => m.id !== moveId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  addExpense: (input) => {
    set((state) => {
      const expense: CashExpense = {
        ...input,
        id: generateSafeId('exp'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        createdByUid: state.profile.uid,
        localUpdatedAt: Date.now(),
      };
      const audit = makeAudit(
        state,
        'ADD_EXPENSE',
        'expense',
        expense.id,
        `${expense.category} · ${expense.amountXof} FCFA · ${expense.description}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'expenses',
        expense.id,
        expense as unknown as Record<string, unknown>
      );
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });

      const next = {
        ...state,
        expenses: [expense, ...state.expenses],
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  deleteExpense: (expenseId) => {
    set((state) => {
      const target = state.expenses.find((e) => e.id === expenseId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_EXPENSE',
        'expense',
        expenseId,
        `Suppression dépense : ${target.description} (${target.amountXof} FCFA)`
      );
      let queue = enqueueSync(state.syncQueue, 'expenses', expenseId, {}, 'delete');
      queue = enqueueSync(queue, 'auditLogs', audit.id, {
        id: audit.id,
        shopId: audit.shopId,
        ownerId: audit.ownerId,
        memberUids: audit.memberUids,
        actorUid: audit.actorUid,
        actorName: audit.actorName,
        actorRole: audit.actorRole,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: audit.details,
      });
      const next: AppState = {
        ...state,
        expenses: state.expenses.filter((e) => e.id !== expenseId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  addTeamMember: (name, phone, role) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const member: TeamMember = {
        uid: generateSafeId('emp'),
        name,
        phone,
        role,
        active: true,
        addedAt: new Date().toISOString(),
      };
      const updatedShop: ShopConfig = {
        ...state.shop,
        teamMembers: [...state.shop.teamMembers, member],
      };
      const next = { ...state, shop: updatedShop };
      persistState(next);
      return next;
    });
  },

  toggleTeamMemberActive: (uid) => {
    set((state) => {
      if (state.profile.role !== 'admin') return state;
      const updatedShop: ShopConfig = {
        ...state.shop,
        teamMembers: state.shop.teamMembers.map((m) =>
          m.uid === uid ? { ...m, active: !m.active } : m
        ),
      };
      const next = { ...state, shop: updatedShop };
      persistState(next);
      return next;
    });
  },

  removeTeamMember: (uid) => {
    set((state) => {
      if (state.profile.role !== 'admin' || uid === state.profile.uid) return state;
      const updatedShop: ShopConfig = {
        ...state.shop,
        teamMembers: state.shop.teamMembers.filter((m) => m.uid !== uid),
      };
      const next = { ...state, shop: updatedShop };
      persistState(next);
      return next;
    });
  },

  runSync: async () => {
    const state = get();
    if (state.isSyncing) return;
    if (!state.isOnline) return;
    if (!auth.currentUser) {
      // Offline/local mode without cloud login yet
      return;
    }

    set({ isSyncing: true, lastSyncError: null });
    try {
      const conn = await testConnection();
      if (!conn.online) {
        set({ isOnline: false, isSyncing: false });
        return;
      }

      const currentQueue = [...get().syncQueue];
      const remainingQueue: SyncQueueItem[] = [];
      for (const item of currentQueue) {
        try {
          await syncQueueItemToFirestore(item, get().shop.id);
        } catch (err) {
          remainingQueue.push({
            ...item,
            attempts: item.attempts + 1,
            status: 'error',
            lastError: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // Pull remote & merge with Last-Write-Wins
      let conflicts = get().conflictsResolvedCount;
      const remote = await pullShopDataFromFirestore(get().shop.id, auth.currentUser.uid);
      if (remote) {
        const pendingDeletes = new Set(
          remainingQueue
            .filter((q) => q.operation === 'delete')
            .map((q) => `${q.collection}:${q.docId}`)
        );
        set((curr) => {
          const mergedTx = mergeLastWriteWins(
            curr.transactions,
            (remote.transactions ?? []).filter((t) => !pendingDeletes.has(`transactions:${t.id}`))
          );
          const mergedClients = mergeLastWriteWins(
            curr.clients,
            (remote.clients ?? []).filter((c) => !pendingDeletes.has(`clients:${c.id}`))
          );
          const mergedStock = mergeLastWriteWins(
            curr.stockMovements,
            (remote.stockMovements ?? []).filter((m) => !pendingDeletes.has(`stockMovements:${m.id}`))
          );
          const mergedExp = mergeLastWriteWins(
            curr.expenses,
            (remote.expenses ?? []).filter((e) => !pendingDeletes.has(`expenses:${e.id}`))
          );
          conflicts +=
            mergedTx.conflictsResolved +
            mergedClients.conflictsResolved +
            mergedStock.conflictsResolved +
            mergedExp.conflictsResolved;

          const next: AppState = {
            ...curr,
            transactions: mergedTx.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            clients: mergedClients.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            stockMovements: mergedStock.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            expenses: mergedExp.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            syncQueue: remainingQueue,
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
            conflictsResolvedCount: conflicts,
          };
          persistState(next);
          return next;
        });
      } else {
        set((curr) => {
          const next = {
            ...curr,
            syncQueue: remainingQueue,
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
          };
          persistState(next);
          return next;
        });
      }
    } catch (err) {
      set({
        isSyncing: false,
        lastSyncError: err instanceof Error ? err.message : String(err),
      });
    }
  },

  exportBackup: () => {
    return localRepo.exportBackupJson(get());
  },

  restoreBackup: (json) => {
    const parsed = localRepo.parseBackupJson(json);
    applyThemeToDom(parsed.profile.theme);
    set((curr) => {
      const next: AppState = {
        ...curr,
        ...parsed,
        isLocked: false,
      };
      persistState(next);
      return next;
    });
  },

  loadMaliDemoData: () => {
    set((state) => {
      const base = createDefaultSnapshot(state.profile.uid, state.profile.displayName);
      const now = Date.now();
      const day = 86400000;
      const shopId = state.shop.id;
      const ownerId = state.shop.ownerId;
      const memberUids = state.shop.memberUids;

      const c1: ClientContact = {
        id: 'cli_demo_moussa',
        shopId,
        ownerId,
        memberUids,
        name: 'Moussa Keïta (Orpailleur Kangaba)',
        phone: '+223 76 42 18 90',
        address: 'Kangaba · Site Kouroukoro',
        kind: 'seller',
        idNumber: 'NINA-ML-884210',
        balanceXof: -250000,
        notes: 'Fournisseur régulier pépites 22K',
        localUpdatedAt: now - day,
      };
      const c2: ClientContact = {
        id: 'cli_demo_awa',
        shopId,
        ownerId,
        memberUids,
        name: 'Comptoir Diallo Export',
        phone: '+223 66 85 11 04',
        address: 'ACI 2000, Bamako',
        kind: 'buyer',
        idNumber: 'RC-BKO-2021-441',
        balanceXof: 480000,
        notes: 'Règlement virement ou Orange Money sous 48h',
        localUpdatedAt: now - day / 2,
      };

      const tx1: GoldTransaction = {
        id: 'tx_demo_1',
        receiptNumber: 'SG-2026-0001',
        shopId,
        ownerId,
        memberUids,
        createdByUid: state.profile.uid,
        createdByName: state.profile.displayName,
        type: 'buy',
        status: 'active',
        clientId: c1.id,
        clientName: c1.name,
        goldForm: 'nuggets',
        grossWeightGrams: 48.5,
        purityThousandths: 916,
        pureWeightGrams: 44.426,
        lossPercent: 1.5,
        netPureWeightGrams: 43.76,
        unitPriceXof: 49500,
        totalXof: 2166120,
        paidXof: 1916120,
        remainingXof: 250000,
        paymentMethod: 'cash',
        txDate: new Date(now - day * 2).toISOString(),
        notes: 'Lot pépites vérifié densimètre',
        localUpdatedAt: now - day * 2,
      };

      const tx2: GoldTransaction = {
        id: 'tx_demo_2',
        receiptNumber: 'SG-2026-0002',
        shopId,
        ownerId,
        memberUids,
        createdByUid: state.profile.uid,
        createdByName: state.profile.displayName,
        type: 'buy',
        status: 'active',
        clientId: c1.id,
        clientName: 'Sékou Traoré (Kéniéba)',
        goldForm: 'powder',
        grossWeightGrams: 26.2,
        purityThousandths: 875,
        pureWeightGrams: 22.925,
        lossPercent: 2.0,
        netPureWeightGrams: 22.466,
        unitPriceXof: 49500,
        totalXof: 1112067,
        paidXof: 1112067,
        remainingXof: 0,
        paymentMethod: 'orange_money',
        txDate: new Date(now - 3600000 * 4).toISOString(),
        notes: 'Poudre tamisée',
        localUpdatedAt: now - 3600000 * 4,
      };

      const tx3: GoldTransaction = {
        id: 'tx_demo_3',
        receiptNumber: 'SG-2026-0003',
        shopId,
        ownerId,
        memberUids,
        createdByUid: state.profile.uid,
        createdByName: state.profile.displayName,
        type: 'sell',
        status: 'active',
        clientId: c2.id,
        clientName: c2.name,
        goldForm: 'ingot',
        grossWeightGrams: 30.0,
        purityThousandths: 999,
        pureWeightGrams: 29.97,
        lossPercent: 0,
        netPureWeightGrams: 29.97,
        unitPriceXof: 51500,
        totalXof: 1543455,
        paidXof: 1063455,
        remainingXof: 480000,
        paymentMethod: 'bank',
        txDate: new Date(now - 3600000 * 2).toISOString(),
        notes: 'Lingot fondu 30g',
        localUpdatedAt: now - 3600000 * 2,
      };

      const moves: StockMovement[] = [
        {
          id: 'stk_demo_1',
          shopId,
          ownerId,
          memberUids,
          goldForm: 'nuggets',
          movementType: 'purchase',
          grossDeltaGrams: 48.5,
          pureDeltaGrams: 43.76,
          reason: 'Achat SG-2026-0001',
          referenceTxId: tx1.id,
          createdByUid: state.profile.uid,
          localUpdatedAt: now - day * 2,
        },
        {
          id: 'stk_demo_2',
          shopId,
          ownerId,
          memberUids,
          goldForm: 'powder',
          movementType: 'purchase',
          grossDeltaGrams: 26.2,
          pureDeltaGrams: 22.466,
          reason: 'Achat SG-2026-0002',
          referenceTxId: tx2.id,
          createdByUid: state.profile.uid,
          localUpdatedAt: now - 3600000 * 4,
        },
        {
          id: 'stk_demo_3',
          shopId,
          ownerId,
          memberUids,
          goldForm: 'ingot',
          movementType: 'smelting',
          grossDeltaGrams: 45.0,
          pureDeltaGrams: 44.95,
          reason: 'Stock initial lingot',
          createdByUid: state.profile.uid,
          localUpdatedAt: now - day * 3,
        },
        {
          id: 'stk_demo_4',
          shopId,
          ownerId,
          memberUids,
          goldForm: 'ingot',
          movementType: 'sale',
          grossDeltaGrams: -30.0,
          pureDeltaGrams: -29.97,
          reason: 'Vente SG-2026-0003',
          referenceTxId: tx3.id,
          createdByUid: state.profile.uid,
          localUpdatedAt: now - 3600000 * 2,
        },
      ];

      const exp1: CashExpense = {
        id: 'exp_demo_1',
        shopId,
        ownerId,
        memberUids,
        category: 'transport',
        amountXof: 35000,
        paymentMethod: 'cash',
        description: 'Transport convoi Kangaba → Bamako',
        expenseDate: new Date().toISOString().slice(0, 10),
        createdByUid: state.profile.uid,
        localUpdatedAt: now - 3600000 * 5,
      };

      const next: AppState = {
        ...state,
        shop: { ...state.shop, nextReceiptSeq: 4 },
        clients: [c1, c2],
        transactions: [tx3, tx2, tx1],
        stockMovements: moves,
        expenses: [exp1],
        rateHistory: base.rateHistory,
      };
      persistState(next);
      return next;
    });
  },

  clearAllAddedData: () => {
    set((state) => {
      let queue = [...state.syncQueue];
      for (const tx of state.transactions) {
        queue = enqueueSync(queue, 'transactions', tx.id, {}, 'delete');
      }
      for (const c of state.clients) {
        queue = enqueueSync(queue, 'clients', c.id, {}, 'delete');
      }
      for (const m of state.stockMovements) {
        queue = enqueueSync(queue, 'stockMovements', m.id, {}, 'delete');
      }
      for (const e of state.expenses) {
        queue = enqueueSync(queue, 'expenses', e.id, {}, 'delete');
      }
      const next: AppState = {
        ...state,
        shop: { ...state.shop, nextReceiptSeq: 1 },
        transactions: [],
        clients: [],
        stockMovements: [],
        expenses: [],
        weighingRows: [],
        converterHistory: [],
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },
}));
