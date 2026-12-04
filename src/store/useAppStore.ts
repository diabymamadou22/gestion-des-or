import { flushSync } from 'react-dom';
import { create } from 'zustand';
import type {
  AuditLog,
  CashAdjustment,
  CashExpense,
  ClientContact,
  ConverterSnapshot,
  GoldForm,
  GoldTransaction,
  Language,
  NavTab,
  PaymentMethod,
  PrintFormat,
  RateHistoryEntry,
  ShopConfig,
  SmeltingLot,
  StockMovement,
  SupplyStockItem,
  SyncEntityCollection,
  SyncQueueItem,
  TeamMember,
  ThemeMode,
  TransactionType,
  UserProfile,
  UserRole,
  WeighingLotRow,
} from '../types/domain';
import {
  createDefaultSnapshot,
  loadSnapshotFromIndexedDb,
  localRepo,
  mergeLastWriteWins,
  pullShopDataFromFirestore,
  saveSnapshotToIndexedDb,
  syncQueueItemToFirestore,
  verifyRemoteShopAccess,
  type LocalDatabaseSnapshot,
} from '../database/repository';
import { auth, testConnection } from '../services/firebaseClient';
import { fetchLiveMarketRates, type FetchedMarketRates } from '../services/marketRateService';
import { hashPinSalted, verifyPinHash } from '../utils/cryptoPin';
import { computeClientSettlementPlan } from '../utils/financeMath';
import { getAppleStatusBarStyle, getThemeColorHex } from '../utils/pwaHelpers';
import {
  canAccessTab,
  getRoleLabel,
  hasPermission,
  normalizeUserRole,
} from '../utils/roles';
import { generateSafeId } from '../utils/validation';

interface AppState extends LocalDatabaseSnapshot {
  activeTab: NavTab;
  isOnline: boolean;
  isSyncing: boolean;
  isLocked: boolean;
  isAuthenticated: boolean;
  authReady: boolean;
  cloudUid: string | null;
  cloudEmail: string | null;
  lastSyncError: string | null;
  conflictsResolvedCount: number;
  storageQuotaWarning: boolean;
  editingTransaction: GoldTransaction | null;
  newTransactionModalOpen: boolean;
  roleModalOpen: boolean;
  calculatorLaunchMode: TransactionType | null;
  printTransaction: GoldTransaction | null;
  printFormat: PrintFormat;
  weighingRows: WeighingLotRow[];
  cashAdjustments: CashAdjustment[];
  supplyItems: SupplyStockItem[];
  smeltingLots: SmeltingLot[];

  // Navigation & UI
  setActiveTab: (tab: NavTab) => void;
  setNewTransactionModalOpen: (open: boolean) => void;
  setRoleModalOpen: (open: boolean) => void;
  setCalculatorLaunchMode: (mode: TransactionType | null) => void;
  setEditingTransaction: (tx: GoldTransaction | null) => void;
  triggerDirectPrint: (tx: GoldTransaction, format?: PrintFormat) => void;
  setPrintFormat: (format: PrintFormat) => void;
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
  setRolePreview: (role: UserRole, operatorName?: string) => void;
  setPinCode: (pin: string | null) => void;
  unlockWithPin: (pin: string) => boolean;
  lockApp: () => void;
  setAdminPinCode: (pin: string | null) => void;
  verifyAdminPin: (pin: string) => boolean;

  // Business Mutations (Offline-first + Queue)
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
  deleteRateHistoryEntry: (rateId: string) => void;
  refreshLiveRates: () => Promise<FetchedMarketRates | null>;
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
    > & { clientPhone?: string }
  ) => GoldTransaction;
  updateTransaction: (
    txId: string,
    patch: Omit<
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
    > & { clientPhone?: string }
  ) => GoldTransaction | null;
  cancelTransaction: (txId: string, reason: string) => void;
  deleteTransaction: (txId: string) => void;
  deleteTransactionsBulk: (txIds: string[]) => void;
  recordTransactionPayment: (txId: string, additionalPaidXof: number) => void;
  upsertClient: (
    client: Omit<ClientContact, 'id' | 'shopId' | 'ownerId' | 'memberUids' | 'localUpdatedAt'> & {
      id?: string;
    }
  ) => ClientContact;
  deleteClient: (clientId: string) => void;
  recordClientSettlement: (
    clientId: string,
    amountXof: number,
    note: string,
    paymentMethod?: PaymentMethod
  ) => void;
  recordClientAdvance: (
    clientId: string,
    amountXof: number,
    note: string,
    paymentMethod?: PaymentMethod
  ) => void;
  addStockAdjustment: (params: {
    goldForm: GoldForm;
    movementType: 'adjustment' | 'smelting';
    grossDeltaGrams: number;
    pureDeltaGrams: number;
    reason: string;
  }) => void;
  deleteStockMovement: (moveId: string) => void;
  createSmeltingLot: (params: {
    sourceForm: GoldForm;
    targetForm: GoldForm;
    grossInputGrams: number;
    estimatedPureGrams: number;
    refineryName?: string;
    notes?: string;
  }) => SmeltingLot;
  completeSmeltingLot: (
    lotId: string,
    params: {
      outputGrossGrams: number;
      outputCarat: number;
      smeltingCostXof?: number;
      notes?: string;
    }
  ) => void;
  deleteSmeltingLot: (lotId: string) => void;
  upsertSupplyItem: (
    item: Omit<SupplyStockItem, 'id' | 'localUpdatedAt'> & { id?: string }
  ) => SupplyStockItem | null;
  adjustSupplyQuantity: (id: string, delta: number) => void;
  deleteSupplyItem: (id: string) => void;
  addExpense: (
    expense: Omit<CashExpense, 'id' | 'shopId' | 'ownerId' | 'memberUids' | 'createdByUid' | 'localUpdatedAt'>
  ) => void;
  deleteExpense: (expenseId: string) => void;
  addCashAdjustment: (
    entry: Omit<CashAdjustment, 'id' | 'shopId' | 'ownerId' | 'memberUids' | 'createdByUid' | 'localUpdatedAt'>
  ) => void;
  deleteCashAdjustment: (entryId: string) => void;
  addTeamMember: (name: string, phone: string, role: UserRole) => void;
  toggleTeamMemberActive: (uid: string) => void;
  removeTeamMember: (uid: string) => void;
  switchActiveMember: (memberUid: string) => void;
  addAuthorizedCloudMember: (memberUid: string) => void;
  removeAuthorizedCloudMember: (memberUid: string) => void;
  joinRemoteShop: (targetShopId: string) => Promise<{ ok: boolean; error?: string }>;

  // Sync & Backup
  runSync: () => Promise<void>;
  exportBackup: () => string;
  restoreBackup: (json: string) => void;
  loadMaliDemoData: () => void;
  clearAllAddedData: () => void;
}

function enqueueSync(
  queue: SyncQueueItem[],
  collection: SyncEntityCollection,
  docId: string,
  payload: Record<string, unknown>,
  operation: 'upsert' | 'delete' = 'upsert',
  shopOwnerId?: string
): SyncQueueItem[] {
  // Enqueue si connecté à Firebase OU si la boutique est déjà liée au cloud (pour synchronisation ultérieure à la reconnexion)
  const isCloudLinked =
    Boolean(auth.currentUser) || (Boolean(shopOwnerId) && shopOwnerId !== 'local_patron');
  if (!isCloudLinked) {
    return queue;
  }
  const nowMs = Date.now();
  const nextItem: SyncQueueItem = {
    id: `${collection}:${docId}`,
    collection,
    docId,
    operation,
    payload,
    localUpdatedAt: nowMs,
    attempts: 0,
    status: 'pending',
  };
  const filtered = queue.filter((q) => !(q.collection === collection && q.docId === docId));
  return [...filtered, nextItem];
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
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', getThemeColorHex(theme));
    }
    const appleStatusMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (appleStatusMeta) {
      appleStatusMeta.setAttribute('content', getAppleStatusBarStyle(theme));
    }
  }
}

applyThemeToDom(initialLocal.profile.theme);

let hasLocalActivitySinceBoot = false;

function persistState(state: AppState): boolean {
  hasLocalActivitySinceBoot = true;
  const result = localRepo.save({
    profile: state.profile,
    shop: state.shop,
    transactions: state.transactions,
    clients: state.clients,
    stockMovements: state.stockMovements,
    smeltingLots: state.smeltingLots,
    supplyItems: state.supplyItems,
    expenses: state.expenses,
    cashAdjustments: state.cashAdjustments,
    rateHistory: state.rateHistory,
    auditLogs: state.auditLogs,
    converterHistory: state.converterHistory,
    weighingRows: state.weighingRows,
    syncQueue: state.syncQueue,
    pinHash: state.pinHash,
    adminPinHash: state.adminPinHash,
    lastSyncedAt: state.lastSyncedAt,
  });
  return result.quotaFallbackUsed;
}

export const useAppStore = create<AppState>((set, get) => ({
  ...initialLocal,
  syncQueue: initialLocal.syncQueue || [],
  weighingRows: initialLocal.weighingRows || [],
  cashAdjustments: initialLocal.cashAdjustments || [],
  supplyItems: initialLocal.supplyItems || [],
  smeltingLots: initialLocal.smeltingLots || [],
  activeTab: 'calculator',
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  isLocked: Boolean(initialLocal.profile.pinEnabled && initialLocal.pinHash),
  isAuthenticated: true,
  authReady: true,
  cloudUid: null,
  cloudEmail: null,
  lastSyncError: null,
  conflictsResolvedCount: 0,
  storageQuotaWarning: false,
  editingTransaction: null,
  newTransactionModalOpen: false,
  roleModalOpen: false,
  calculatorLaunchMode: null,
  printTransaction: null,
  printFormat: initialLocal.shop.printFormat || 'a4',

  setActiveTab: (activeTab) =>
    set((s) => ({
      activeTab: canAccessTab(s.profile.role, activeTab) ? activeTab : 'calculator',
    })),
  setNewTransactionModalOpen: (newTransactionModalOpen) =>
    set((s) => ({
      newTransactionModalOpen,
      editingTransaction: newTransactionModalOpen ? s.editingTransaction : null,
    })),
  setRoleModalOpen: (roleModalOpen) => set({ roleModalOpen }),
  setCalculatorLaunchMode: (calculatorLaunchMode) => set({ calculatorLaunchMode }),
  setEditingTransaction: (editingTransaction) =>
    set({
      editingTransaction,
      newTransactionModalOpen: Boolean(editingTransaction),
    }),
  triggerDirectPrint: (tx, format) => {
    const resolvedFormat = format || get().shop.printFormat || 'a4';
    flushSync(() => {
      set({ printTransaction: tx, printFormat: resolvedFormat });
    });
    if (typeof window !== 'undefined') {
      try {
        window.focus();
        window.print();
      } catch {
        // Fallback: Print preview modal remains open for manual print or PDF export
      }
    }
  },
  setPrintFormat: (printFormat) =>
    set((state) => {
      const next: AppState = {
        ...state,
        printFormat,
        shop: { ...state.shop, printFormat },
      };
      persistState(next);
      return next;
    }),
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
        return { ...state, authReady: true, cloudUid: null, cloudEmail: null };
      }
      const shopId = `shop_${uid}`;
      const wasLocalOnly = state.shop.ownerId === 'local_patron';
      const hasCustomJoinedShop =
        !wasLocalOnly && state.shop.id !== 'shop_local_mali' && state.shop.ownerId !== uid;
      const resolvedShopId = wasLocalOnly ? shopId : state.shop.id;
      const resolvedOwnerId = wasLocalOnly ? uid : state.shop.ownerId;
      const resolvedMemberUids = hasCustomJoinedShop
        ? Array.from(new Set([resolvedOwnerId, uid, ...state.shop.memberUids.filter((m) => m !== 'local_patron')]))
        : Array.from(new Set([uid, ...state.shop.memberUids.filter((m) => m !== 'local_patron')]));
      const updatedShop: ShopConfig = {
        ...state.shop,
        id: resolvedShopId,
        ownerId: resolvedOwnerId,
        memberUids: resolvedMemberUids,
      };
      const migrateMeta = <T extends { shopId: string; ownerId: string; memberUids: string[] }>(
        item: T
      ): T =>
        wasLocalOnly
          ? {
              ...item,
              shopId: resolvedShopId,
              ownerId: resolvedOwnerId,
              memberUids: resolvedMemberUids,
            }
          : item;

      const transactions = state.transactions.map((t) =>
        wasLocalOnly ? { ...migrateMeta(t), createdByUid: uid } : t
      );
      const clients = state.clients.map(migrateMeta);
      const stockMovements = state.stockMovements.map((m) =>
        wasLocalOnly ? { ...migrateMeta(m), createdByUid: uid } : m
      );
      const smeltingLots = state.smeltingLots.map((l) =>
        wasLocalOnly ? { ...migrateMeta(l), createdByUid: uid } : l
      );
      const supplyItems = state.supplyItems.map((s) =>
        wasLocalOnly || !s.shopId || !s.ownerId
          ? {
              ...s,
              shopId: resolvedShopId,
              ownerId: resolvedOwnerId,
              memberUids: resolvedMemberUids,
            }
          : s
      );
      const expenses = state.expenses.map((e) =>
        wasLocalOnly ? { ...migrateMeta(e), createdByUid: uid } : e
      );
      const cashAdjustments = state.cashAdjustments.map((c) =>
        wasLocalOnly ? { ...migrateMeta(c), createdByUid: uid } : c
      );
      const rateHistory = state.rateHistory.map((r) =>
        wasLocalOnly ? { ...migrateMeta(r), createdByUid: uid } : r
      );
      const auditLogs = state.auditLogs.map((a) =>
        wasLocalOnly ? { ...migrateMeta(a), actorUid: uid } : a
      );

      let queue = state.syncQueue;
      if (wasLocalOnly && auth.currentUser) {
        queue = enqueueSync(queue, 'shop', updatedShop.id, updatedShop as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        for (const tx of transactions) {
          queue = enqueueSync(queue, 'transactions', tx.id, tx as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const c of clients) {
          queue = enqueueSync(queue, 'clients', c.id, c as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const m of stockMovements) {
          queue = enqueueSync(queue, 'stockMovements', m.id, m as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const lot of smeltingLots) {
          queue = enqueueSync(queue, 'smeltingLots', lot.id, lot as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const s of supplyItems) {
          queue = enqueueSync(queue, 'supplyItems', s.id, s as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const e of expenses) {
          queue = enqueueSync(queue, 'expenses', e.id, e as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const ca of cashAdjustments) {
          queue = enqueueSync(queue, 'cashAdjustments', ca.id, ca as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const r of rateHistory) {
          queue = enqueueSync(queue, 'rateHistory', r.id, r as unknown as Record<string, unknown>, 'upsert', resolvedOwnerId);
        }
        for (const a of auditLogs) {
          queue = enqueueSync(queue, 'auditLogs', a.id, {
            id: a.id,
            shopId: a.shopId,
            ownerId: a.ownerId,
            memberUids: a.memberUids,
            actorUid: a.actorUid,
            actorName: a.actorName,
            actorRole: a.actorRole,
            action: a.action,
            entityType: a.entityType,
            entityId: a.entityId,
            details: a.details,
          }, 'upsert', resolvedOwnerId);
        }
      }

      const next: AppState = {
        ...state,
        authReady: true,
        isAuthenticated: true,
        cloudUid: uid,
        cloudEmail: email || null,
        profile: {
          ...state.profile,
          uid,
          displayName: displayName || state.profile.displayName,
          email: email || state.profile.email,
          shopId: updatedShop.id,
        },
        shop: updatedShop,
        transactions,
        clients,
        stockMovements,
        smeltingLots,
        supplyItems,
        expenses,
        cashAdjustments,
        rateHistory,
        auditLogs,
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  enterOfflineLocalMode: () => {
    set({ isAuthenticated: true, authReady: true });
  },

  setRolePreview: (role, operatorName) => {
    set((state) => {
      const normalized = normalizeUserRole(role);
      const nextDisplayName = operatorName?.trim()
        ? operatorName.trim().slice(0, 120)
        : state.profile.displayName;
      const roleLabel = getRoleLabel(normalized, state.profile.preferredLang);
      const nextProfile: UserProfile = {
        ...state.profile,
        role: normalized,
        displayName: nextDisplayName,
      };
      const audit: AuditLog = {
        id: generateSafeId('audit'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        actorUid: nextProfile.uid,
        actorName: nextProfile.displayName,
        actorRole: normalized,
        action: 'SWITCH_ROLE',
        entityType: 'user',
        entityId: nextProfile.uid,
        details: `Connexion avec le rôle : ${roleLabel} (${nextProfile.displayName})`,
        timestamp: new Date().toISOString(),
      };
      const nextActiveTab = canAccessTab(normalized, state.activeTab)
        ? state.activeTab
        : 'calculator';
      const next: AppState = {
        ...state,
        activeTab: nextActiveTab,
        profile: nextProfile,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
      };
      persistState(next);
      return next;
    });
  },

  setPinCode: (pin) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
      const pinHash = pin ? hashPinSalted(pin) : undefined;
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
    if (!state.pinHash || verifyPinHash(pin, state.pinHash)) {
      hasLocalActivitySinceBoot = true;
      set({ isLocked: false });
      return true;
    }
    return false;
  },

  lockApp: () => {
    const state = get();
    if (state.profile.pinEnabled && state.pinHash) {
      hasLocalActivitySinceBoot = true;
      set({ isLocked: true });
    }
  },

  setAdminPinCode: (pin) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
      const adminPinHash = pin ? hashPinSalted(pin) : undefined;
      const next = {
        ...state,
        adminPinHash,
        profile: { ...state.profile, adminPinEnabled: Boolean(pin) },
      };
      persistState(next);
      return next;
    });
  },

  verifyAdminPin: (pin) => {
    const state = get();
    if (!state.adminPinHash) return true;
    return verifyPinHash(pin, state.adminPinHash);
  },

  updateShopSettings: (partial) => {
    set((state) => {
      const keys = Object.keys(partial);
      const isThresholdOnly = keys.length > 0 && keys.every((k) => k === 'minStockThresholds');
      const allowed = isThresholdOnly
        ? hasPermission(state.profile.role, 'canManageEquipment') ||
          hasPermission(state.profile.role, 'canManageShop')
        : hasPermission(state.profile.role, 'canManageShop');
      if (!allowed) return state;
      const sanitizedPartial: Partial<ShopConfig> = { ...partial };
      if (typeof sanitizedPartial.name === 'string') {
        const trimmedName = sanitizedPartial.name.trim();
        if (!trimmedName) return state;
        sanitizedPartial.name = trimmedName.slice(0, 120);
      }
      if (typeof sanitizedPartial.lossPercent === 'number') {
        sanitizedPartial.lossPercent = Number.isFinite(sanitizedPartial.lossPercent)
          ? Math.min(50, Math.max(0, sanitizedPartial.lossPercent))
          : state.shop.lossPercent;
      }
      const updatedShop: ShopConfig = { ...state.shop, ...sanitizedPartial };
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
        updatedShop as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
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
        },
        'upsert',
        updatedShop.ownerId
      );
      const next = {
        ...state,
        shop: updatedShop,
        printFormat: updatedShop.printFormat || state.printFormat,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      const quotaWarn = persistState(next);
      return { ...next, storageQuotaWarning: quotaWarn };
    });
  },

  updateDailyRates: (params) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canEditRates')) return state;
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
        updatedShop as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
      );
      queue = enqueueSync(
        queue,
        'rateHistory',
        rateEntry.id,
        rateEntry as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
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
      }, 'upsert', updatedShop.ownerId);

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

  deleteRateHistoryEntry: (rateId) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.rateHistory.find((r) => r.id === rateId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_RATE_HISTORY',
        'rate',
        rateId,
        `Suppression tarif 24K (Achat: ${target.buyPrice24kXof} · Vente: ${target.sellPrice24kXof} FCFA)`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'rateHistory',
        rateId,
        {},
        'delete',
        state.shop.ownerId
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
        },
        'upsert',
        state.shop.ownerId
      );
      const next: AppState = {
        ...state,
        rateHistory: state.rateHistory.filter((r) => r.id !== rateId),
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
    if (!hasPermission(state.profile.role, 'canEditRates')) return null;
    const fetched = await fetchLiveMarketRates(state.shop.worldGoldUsdOz);
    if (fetched.isOfflineFallback) {
      set({ isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false });
      return fetched;
    }
    set((curr) => {
      if (!hasPermission(curr.profile.role, 'canEditRates')) return curr;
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
        updatedShop as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
      );
      const next = { ...curr, shop: updatedShop, syncQueue: queue };
      persistState(next);
      return next;
    });
    return fetched;
  },

  createTransaction: (rawInput) => {
    const { clientPhone, ...input } = rawInput;
    const state = get();
    const seq = state.shop.nextReceiptSeq;
    const year = new Date().getFullYear();
    const receiptNumber = `SG-${year}-${String(seq).padStart(4, '0')}`;
    const nowMs = Date.now();
    const clampedPaidXof = Math.min(input.totalXof, Math.max(0, input.paidXof));
    const remainingXof = Math.max(0, input.totalXof - clampedPaidXof);

    const trimmedClientName = input.clientName.trim();
    const isWalkInCounter = trimmedClientName.toLowerCase() === 'client comptoir';
    const cleanPhone = !isWalkInCounter ? (clientPhone || '').trim() : '';
    const existingClient = state.clients.find(
      (c) =>
        (input.clientId && c.id === input.clientId) ||
        (trimmedClientName && c.name.trim().toLowerCase() === trimmedClientName.toLowerCase())
    );

    let resolvedClientId = existingClient?.id;
    let resolvedClientName = existingClient ? existingClient.name : trimmedClientName;
    let updatedClients: ClientContact[];
    let existingClientPhoneChanged = false;

    const advanceDeducted =
      input.type === 'buy' && input.advanceDeductedXof && input.advanceDeductedXof > 0
        ? Math.min(clampedPaidXof, Math.max(0, Math.round(input.advanceDeductedXof)))
        : 0;

    if (existingClient) {
      updatedClients = state.clients.map((c) => {
        if (c.id !== existingClient.id) return c;
        const creditDelta = remainingXof > 0 ? (input.type === 'sell' ? remainingXof : -remainingXof) : 0;
        const totalDelta = creditDelta - advanceDeducted;
        const nextPhone = cleanPhone || c.phone;
        const phoneChanged = Boolean(cleanPhone && cleanPhone !== (c.phone || ''));
        if (phoneChanged) existingClientPhoneChanged = true;
        if (totalDelta === 0 && !phoneChanged) return c;
        return {
          ...c,
          balanceXof: c.balanceXof + totalDelta,
          ...(nextPhone ? { phone: nextPhone } : {}),
          localUpdatedAt: nowMs,
        };
      });
    } else if (trimmedClientName) {
      const initialBalance =
        remainingXof > 0 ? (input.type === 'sell' ? remainingXof : -remainingXof) : 0;
      const autoCreatedClient: ClientContact = {
        id: generateSafeId('cli'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        name: trimmedClientName,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        kind: input.type === 'sell' ? 'buyer' : 'seller',
        balanceXof: initialBalance,
        localUpdatedAt: nowMs,
      };
      resolvedClientId = autoCreatedClient.id;
      resolvedClientName = autoCreatedClient.name;
      updatedClients = [autoCreatedClient, ...state.clients];
    } else {
      updatedClients = state.clients;
    }

    const newTx: GoldTransaction = {
      ...input,
      clientId: resolvedClientId,
      clientName: resolvedClientName,
      paidXof: clampedPaidXof,
      remainingXof,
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
      newTx as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
    );
    queue = enqueueSync(
      queue,
      'stockMovements',
      stockMove.id,
      stockMove as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
    );
    queue = enqueueSync(
      queue,
      'shop',
      updatedShop.id,
      updatedShop as unknown as Record<string, unknown>,
      'upsert',
      updatedShop.ownerId
    );
    if (resolvedClientId) {
      const changedClient = updatedClients.find((c) => c.id === resolvedClientId);
      if (
        changedClient &&
        (!existingClient || remainingXof > 0 || advanceDeducted > 0 || existingClientPhoneChanged)
      ) {
        queue = enqueueSync(
          queue,
          'clients',
          changedClient.id,
          changedClient as unknown as Record<string, unknown>,
          'upsert',
          state.shop.ownerId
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
    }, 'upsert', state.shop.ownerId);

    set((curr) => {
      const next: AppState = {
        ...curr,
        shop: updatedShop,
        transactions: [newTx, ...curr.transactions],
        stockMovements: [stockMove, ...curr.stockMovements],
        clients: updatedClients,
        auditLogs: [audit, ...curr.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      const quotaWarn = persistState(next);
      return { ...next, storageQuotaWarning: quotaWarn };
    });

    return newTx;
  },

  updateTransaction: (txId, rawPatch) => {
    const { clientPhone, ...patch } = rawPatch;
    const state = get();
    if (!hasPermission(state.profile.role, 'canEditOrCancelTx')) return null;
    const oldTx = state.transactions.find((t) => t.id === txId);
    if (!oldTx || oldTx.status !== 'active') return null;

    const nowMs = Date.now();
    const clampedPaidXof = Math.min(patch.totalXof, Math.max(0, patch.paidXof));
    const remainingXof = Math.max(0, patch.totalXof - clampedPaidXof);

    const trimmedClientName = patch.clientName.trim();
    const isWalkInCounter = trimmedClientName.toLowerCase() === 'client comptoir';
    const cleanPhone = !isWalkInCounter ? (clientPhone || '').trim() : '';
    const matchedClient = state.clients.find(
      (c) =>
        (patch.clientId && c.id === patch.clientId) ||
        (trimmedClientName && c.name.trim().toLowerCase() === trimmedClientName.toLowerCase())
    );

    const touchedClientIds = new Set<string>();
    let resolvedClientId = matchedClient?.id;
    let resolvedClientName = matchedClient ? matchedClient.name : trimmedClientName;
    let updatedClients: ClientContact[] = state.clients;

    if (!matchedClient && trimmedClientName) {
      const createdClient: ClientContact = {
        id: generateSafeId('cli'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        name: trimmedClientName,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        kind: patch.type === 'sell' ? 'buyer' : 'seller',
        balanceXof: 0,
        localUpdatedAt: nowMs,
      };
      resolvedClientId = createdClient.id;
      resolvedClientName = createdClient.name;
      touchedClientIds.add(createdClient.id);
      updatedClients = [createdClient, ...state.clients];
    }

    const updatedTx: GoldTransaction = {
      ...oldTx,
      ...patch,
      clientId: resolvedClientId,
      clientName: resolvedClientName,
      paidXof: clampedPaidXof,
      remainingXof,
      id: oldTx.id,
      receiptNumber: oldTx.receiptNumber,
      localUpdatedAt: nowMs,
    };

    updatedClients = updatedClients.map((c) => {
      let delta = 0;
      if (oldTx.clientId === c.id && oldTx.remainingXof > 0) {
        delta += oldTx.type === 'sell' ? -oldTx.remainingXof : oldTx.remainingXof;
      }
      if (updatedTx.clientId === c.id && updatedTx.remainingXof > 0) {
        delta += updatedTx.type === 'sell' ? updatedTx.remainingXof : -updatedTx.remainingXof;
      }
      const phoneChanged =
        updatedTx.clientId === c.id && Boolean(cleanPhone && cleanPhone !== (c.phone || ''));
      if (delta === 0 && !phoneChanged) return c;
      touchedClientIds.add(c.id);
      return {
        ...c,
        balanceXof: c.balanceXof + delta,
        ...(phoneChanged ? { phone: cleanPhone } : {}),
        localUpdatedAt: nowMs,
      };
    });

    const overpaymentRefundXof =
      patch.paidXof >= oldTx.paidXof - 0.01
        ? Math.max(0, Math.round(oldTx.paidXof - clampedPaidXof))
        : 0;

    const sign = updatedTx.type === 'buy' ? 1 : -1;
    let foundMove: StockMovement | null = null;
    const updatedMoves = state.stockMovements.map((m) => {
      if (m.referenceTxId !== txId) return m;
      const nextMove: StockMovement = {
        ...m,
        goldForm: updatedTx.goldForm,
        movementType: updatedTx.type === 'buy' ? 'purchase' : 'sale',
        grossDeltaGrams: sign * updatedTx.grossWeightGrams,
        pureDeltaGrams: sign * updatedTx.netPureWeightGrams,
        reason: `${updatedTx.type === 'buy' ? 'Achat' : 'Vente'} ${updatedTx.receiptNumber} (${updatedTx.clientName}) [Modifié]`,
        localUpdatedAt: nowMs,
      };
      foundMove = nextMove;
      return nextMove;
    });

    if (!foundMove) {
      const createdMove: StockMovement = {
        id: generateSafeId('stk'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        goldForm: updatedTx.goldForm,
        movementType: updatedTx.type === 'buy' ? 'purchase' : 'sale',
        grossDeltaGrams: sign * updatedTx.grossWeightGrams,
        pureDeltaGrams: sign * updatedTx.netPureWeightGrams,
        reason: `${updatedTx.type === 'buy' ? 'Achat' : 'Vente'} ${updatedTx.receiptNumber} (${updatedTx.clientName})`,
        referenceTxId: updatedTx.id,
        createdByUid: state.profile.uid,
        localUpdatedAt: nowMs,
      };
      foundMove = createdMove;
      updatedMoves.unshift(createdMove);
    }

    const audit = makeAudit(
      state,
      'UPDATE_TRANSACTION',
      'transaction',
      updatedTx.id,
      `Modification ${updatedTx.receiptNumber} · ${updatedTx.clientName} · ${updatedTx.totalXof} FCFA${
        overpaymentRefundXof > 0 ? ` · Trop-perçu remboursé : ${overpaymentRefundXof} FCFA` : ''
      }`
    );

    let queue = enqueueSync(
      state.syncQueue,
      'transactions',
      updatedTx.id,
      updatedTx as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
    );
    if (foundMove) {
      queue = enqueueSync(
        queue,
        'stockMovements',
        foundMove.id,
        foundMove as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
    }
    for (const cid of touchedClientIds) {
      const cli = updatedClients.find((c) => c.id === cid);
      if (cli) {
        queue = enqueueSync(
          queue,
          'clients',
          cli.id,
          cli as unknown as Record<string, unknown>,
          'upsert',
          state.shop.ownerId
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
    }, 'upsert', state.shop.ownerId);

    set((curr) => {
      const next: AppState = {
        ...curr,
        transactions: curr.transactions.map((t) => (t.id === txId ? updatedTx : t)),
        stockMovements: updatedMoves,
        clients: updatedClients,
        auditLogs: [audit, ...curr.auditLogs].slice(0, 200),
        syncQueue: queue,
        editingTransaction: null,
      };
      const quotaWarn = persistState(next);
      return { ...next, storageQuotaWarning: quotaWarn };
    });

    return updatedTx;
  },

  cancelTransaction: (txId, reason) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canEditOrCancelTx')) return state;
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
        updatedTx as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      queue = enqueueSync(
        queue,
        'stockMovements',
        reversalMove.id,
        reversalMove as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      if (target.clientId && target.remainingXof > 0) {
        const changedClient = updatedClients.find((c) => c.id === target.clientId);
        if (changedClient) {
          queue = enqueueSync(
            queue,
            'clients',
            changedClient.id,
            changedClient as unknown as Record<string, unknown>,
            'upsert',
            state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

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
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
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

      let queue = enqueueSync(
        state.syncQueue,
        'transactions',
        target.id,
        {},
        'delete',
        state.shop.ownerId
      );
      for (const mv of linkedMoves) {
        queue = enqueueSync(queue, 'stockMovements', mv.id, {}, 'delete', state.shop.ownerId);
      }
      if (target.status === 'active' && target.clientId && target.remainingXof > 0) {
        const changedClient = updatedClients.find((c) => c.id === target.clientId);
        if (changedClient) {
          queue = enqueueSync(
            queue,
            'clients',
            changedClient.id,
            changedClient as unknown as Record<string, unknown>,
            'upsert',
            state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

      const next: AppState = {
        ...state,
        transactions: state.transactions.filter((t) => t.id !== txId),
        stockMovements: state.stockMovements.filter((m) => m.referenceTxId !== txId),
        clients: updatedClients,
        editingTransaction:
          state.editingTransaction?.id === txId ? null : state.editingTransaction,
        printTransaction:
          state.printTransaction?.id === txId ? null : state.printTransaction,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    // Stockage local immédiat
  },

  deleteTransactionsBulk: (txIds) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const targetIdSet = new Set(txIds);
      const targets = state.transactions.filter((t) => targetIdSet.has(t.id));
      if (targets.length === 0) return state;
      const nowMs = Date.now();

      const revertDeltaByClientId: Record<string, number> = {};
      for (const target of targets) {
        if (target.status === 'active' && target.clientId && target.remainingXof > 0) {
          const revertDelta = target.type === 'sell' ? -target.remainingXof : target.remainingXof;
          revertDeltaByClientId[target.clientId] =
            (revertDeltaByClientId[target.clientId] || 0) + revertDelta;
        }
      }

      const updatedClients = state.clients.map((c) => {
        const delta = revertDeltaByClientId[c.id];
        if (!delta) return c;
        return {
          ...c,
          balanceXof: c.balanceXof + delta,
          localUpdatedAt: nowMs,
        };
      });

      const linkedMoves = state.stockMovements.filter(
        (m) => m.referenceTxId && targetIdSet.has(m.referenceTxId)
      );

      const isClearingAll = targets.length === state.transactions.length;
      const audit = makeAudit(
        state,
        'DELETE_TRANSACTIONS_BULK',
        'transaction',
        isClearingAll ? 'all' : `${targets.length}_items`,
        `Suppression de ${targets.length} opération(s) de l'historique`
      );

      let queue = [...state.syncQueue];
      for (const target of targets) {
        queue = enqueueSync(queue, 'transactions', target.id, {}, 'delete', state.shop.ownerId);
      }
      for (const mv of linkedMoves) {
        queue = enqueueSync(queue, 'stockMovements', mv.id, {}, 'delete', state.shop.ownerId);
      }
      for (const clientId of Object.keys(revertDeltaByClientId)) {
        const changedClient = updatedClients.find((c) => c.id === clientId);
        if (changedClient) {
          queue = enqueueSync(
            queue,
            'clients',
            changedClient.id,
            changedClient as unknown as Record<string, unknown>,
            'upsert',
            state.shop.ownerId
          );
        }
      }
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
        },
        'upsert',
        state.shop.ownerId
      );

      const next: AppState = {
        ...state,
        transactions: state.transactions.filter((t) => !targetIdSet.has(t.id)),
        stockMovements: state.stockMovements.filter(
          (m) => !m.referenceTxId || !targetIdSet.has(m.referenceTxId)
        ),
        clients: updatedClients,
        editingTransaction:
          state.editingTransaction && targetIdSet.has(state.editingTransaction.id)
            ? null
            : state.editingTransaction,
        printTransaction:
          state.printTransaction && targetIdSet.has(state.printTransaction.id)
            ? null
            : state.printTransaction,
        converterHistory: isClearingAll ? [] : state.converterHistory,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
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
        updatedTx as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      if (target.clientId && actualApplied > 0) {
        const changedClient = updatedClients.find((c) => c.id === target.clientId);
        if (changedClient) {
          queue = enqueueSync(
            queue,
            'clients',
            changedClient.id,
            changedClient as unknown as Record<string, unknown>,
            'upsert',
            state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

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
      client as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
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
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.clients.find((c) => c.id === clientId);
      if (!target) return state;

      const audit = makeAudit(
        state,
        'DELETE_CLIENT',
        'client',
        clientId,
        `Suppression fiche client : ${target.name}`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'clients',
        clientId,
        {},
        'delete',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

      const next: AppState = {
        ...state,
        clients: state.clients.filter((c) => c.id !== clientId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  recordClientSettlement: (clientId, amountXof, note, paymentMethod = 'cash') => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canSettleClients')) return state;
      const target = state.clients.find((c) => c.id === clientId);
      if (!target || amountXof === 0) return state;
      const plan = computeClientSettlementPlan({
        client: target,
        amountDeltaXof: amountXof,
        transactions: state.transactions,
        paymentMethod,
        note,
        actorUid: state.profile.uid,
      });

      const audit = makeAudit(
        state,
        'CLIENT_BALANCE_ADJUST',
        'client',
        clientId,
        `${target.name}: règlement ${amountXof} FCFA (${paymentMethod}) · ${note}`
      );

      let queue = enqueueSync(
        state.syncQueue,
        'clients',
        plan.updatedClient.id,
        plan.updatedClient as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      for (const txId of plan.changedTransactionIds) {
        const changedTx = plan.updatedTransactions.find((t) => t.id === txId);
        if (changedTx) {
          queue = enqueueSync(
            queue,
            'transactions',
            changedTx.id,
            changedTx as unknown as Record<string, unknown>,
            'upsert',
            state.shop.ownerId
          );
        }
      }
      if (plan.createdCashAdjustment) {
        queue = enqueueSync(
          queue,
          'cashAdjustments',
          plan.createdCashAdjustment.id,
          plan.createdCashAdjustment as unknown as Record<string, unknown>,
          'upsert',
          state.shop.ownerId
        );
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
      }, 'upsert', state.shop.ownerId);

      const next: AppState = {
        ...state,
        clients: state.clients.map((c) => (c.id === clientId ? plan.updatedClient : c)),
        transactions: plan.updatedTransactions,
        cashAdjustments: plan.createdCashAdjustment
          ? [plan.createdCashAdjustment, ...state.cashAdjustments]
          : state.cashAdjustments,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  recordClientAdvance: (clientId, amountXof, note, paymentMethod = 'cash') => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canSettleClients')) return state;
      const target = state.clients.find((c) => c.id === clientId);
      const amt = Math.round(amountXof);
      if (!target || amt <= 0) return state;
      const nowMs = Date.now();
      const updatedClient: ClientContact = {
        ...target,
        balanceXof: target.balanceXof + amt,
        localUpdatedAt: nowMs,
      };
      const entry: CashAdjustment = {
        id: generateSafeId('adv'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        type: 'withdrawal',
        amountXof: amt,
        paymentMethod,
        clientId: target.id,
        kind: 'advance',
        description: `Avance terrain (${target.name})${note.trim() ? ` · ${note.trim()}` : ''}`.slice(
          0,
          240
        ),
        entryDate: new Date().toISOString().slice(0, 10),
        createdByUid: state.profile.uid,
        localUpdatedAt: nowMs,
      };
      const audit = makeAudit(
        state,
        'CLIENT_ADVANCE',
        'client',
        clientId,
        `${target.name}: avance ${amt} FCFA (${paymentMethod})`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'clients',
        updatedClient.id,
        updatedClient as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      queue = enqueueSync(
        queue,
        'cashAdjustments',
        entry.id,
        entry as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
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
        },
        'upsert',
        state.shop.ownerId
      );
      const next: AppState = {
        ...state,
        clients: state.clients.map((c) => (c.id === clientId ? updatedClient : c)),
        cashAdjustments: [entry, ...state.cashAdjustments],
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  addStockAdjustment: (params) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canAdjustStock')) return state;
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
        move as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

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
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.stockMovements.find((m) => m.id === moveId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_STOCK_MOVEMENT',
        'stock',
        moveId,
        `Suppression mouvement stock : ${target.reason}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'stockMovements',
        moveId,
        {},
        'delete',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);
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

  createSmeltingLot: (params) => {
    const state = get();
    const nowMs = Date.now();
    const year = new Date(nowMs).getFullYear();
    const seq = state.smeltingLots.length + 1;
    const lotNumber = `FONTE-${year}-${String(seq).padStart(3, '0')}`;
    const lot: SmeltingLot = {
      id: generateSafeId('smelt'),
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      lotNumber,
      sourceForm: params.sourceForm,
      targetForm: params.targetForm,
      grossInputGrams: Math.max(0.01, params.grossInputGrams),
      estimatedPureGrams: Math.max(0.01, params.estimatedPureGrams),
      status: 'in_progress',
      refineryName: params.refineryName?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      startedAt: new Date(nowMs).toISOString(),
      createdByUid: state.profile.uid,
      localUpdatedAt: nowMs,
    };

    const move: StockMovement = {
      id: generateSafeId('stk'),
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      goldForm: params.sourceForm,
      movementType: 'smelting',
      grossDeltaGrams: -Math.abs(lot.grossInputGrams),
      pureDeltaGrams: -Math.abs(lot.estimatedPureGrams),
      reason: `Départ fonte ${lotNumber}${lot.refineryName ? ` (${lot.refineryName})` : ''}`,
      createdByUid: state.profile.uid,
      localUpdatedAt: nowMs,
    };

    const audit = makeAudit(
      state,
      'CREATE_SMELTING_LOT',
      'smelting',
      lot.id,
      `${lotNumber} : ${lot.grossInputGrams.toFixed(2)}g (${lot.estimatedPureGrams.toFixed(2)}g pur)`
    );

    let queue = enqueueSync(
      state.syncQueue,
      'smeltingLots',
      lot.id,
      lot as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
    );
    queue = enqueueSync(
      queue,
      'stockMovements',
      move.id,
      move as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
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
      },
      'upsert',
      state.shop.ownerId
    );

    set((curr) => {
      const next: AppState = {
        ...curr,
        smeltingLots: [lot, ...curr.smeltingLots],
        stockMovements: [move, ...curr.stockMovements],
        auditLogs: [audit, ...curr.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    return lot;
  },

  completeSmeltingLot: (lotId, params) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canAdjustStock')) return state;
      const target = state.smeltingLots.find(
        (l) => l.id === lotId && l.status === 'in_progress'
      );
      if (!target) return state;

      const nowMs = Date.now();
      const outputGrossGrams = Math.max(0.01, params.outputGrossGrams);
      const outputCarat = Math.min(24, Math.max(1, params.outputCarat));
      const outputPureGrams = Math.round(outputGrossGrams * (outputCarat / 24) * 1000) / 1000;
      const actualLossGrams = Math.round((target.estimatedPureGrams - outputPureGrams) * 1000) / 1000;
      const actualLossPercent =
        target.estimatedPureGrams > 0
          ? Math.round(((target.estimatedPureGrams - outputPureGrams) / target.estimatedPureGrams) * 1000) / 10
          : 0;
      const smeltingCostXof =
        params.smeltingCostXof && params.smeltingCostXof > 0
          ? Math.round(params.smeltingCostXof)
          : undefined;

      const updatedLot: SmeltingLot = {
        ...target,
        status: 'completed',
        outputGrossGrams,
        outputCarat,
        outputPureGrams,
        actualLossGrams,
        actualLossPercent,
        smeltingCostXof,
        completedAt: new Date(nowMs).toISOString(),
        notes: params.notes?.trim() || target.notes,
        localUpdatedAt: nowMs,
      };

      const returnMove: StockMovement = {
        id: generateSafeId('stk'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        goldForm: target.targetForm,
        movementType: 'smelting',
        grossDeltaGrams: outputGrossGrams,
        pureDeltaGrams: outputPureGrams,
        reason: `Retour fonte ${target.lotNumber} (${outputCarat.toFixed(1)}K)`,
        createdByUid: state.profile.uid,
        localUpdatedAt: nowMs,
      };

      let nextExpenses = state.expenses;
      let queue = enqueueSync(
        state.syncQueue,
        'smeltingLots',
        updatedLot.id,
        updatedLot as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );
      queue = enqueueSync(
        queue,
        'stockMovements',
        returnMove.id,
        returnMove as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
      );

      if (smeltingCostXof) {
        const exp: CashExpense = {
          id: generateSafeId('exp'),
          shopId: state.shop.id,
          ownerId: state.shop.ownerId,
          memberUids: state.shop.memberUids,
          category: 'equipment',
          amountXof: smeltingCostXof,
          currency: 'XOF',
          exchangeRateToXof: 1,
          originalAmount: smeltingCostXof,
          paymentMethod: 'cash',
          description: `Frais fonte ${target.lotNumber}${target.refineryName ? ` (${target.refineryName})` : ''}`,
          expenseDate: new Date(nowMs).toISOString().slice(0, 10),
          createdByUid: state.profile.uid,
          localUpdatedAt: nowMs,
        };
        nextExpenses = [exp, ...state.expenses];
        queue = enqueueSync(
          queue,
          'expenses',
          exp.id,
          exp as unknown as Record<string, unknown>,
          'upsert',
          state.shop.ownerId
        );
      }

      const audit = makeAudit(
        state,
        'COMPLETE_SMELTING_LOT',
        'smelting',
        lotId,
        `${target.lotNumber} terminé : ${outputGrossGrams.toFixed(2)}g (${outputCarat.toFixed(1)}K) · écart ${actualLossGrams.toFixed(2)}g (${actualLossPercent.toFixed(1)}%)`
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
        },
        'upsert',
        state.shop.ownerId
      );

      const next: AppState = {
        ...state,
        smeltingLots: state.smeltingLots.map((l) => (l.id === lotId ? updatedLot : l)),
        stockMovements: [returnMove, ...state.stockMovements],
        expenses: nextExpenses,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  deleteSmeltingLot: (lotId) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.smeltingLots.find((l) => l.id === lotId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_SMELTING_LOT',
        'smelting',
        lotId,
        `Suppression lot de fonte ${target.lotNumber}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'smeltingLots',
        lotId,
        {},
        'delete',
        state.shop.ownerId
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
        },
        'upsert',
        state.shop.ownerId
      );
      const next: AppState = {
        ...state,
        smeltingLots: state.smeltingLots.filter((l) => l.id !== lotId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  upsertSupplyItem: (input) => {
    const state = get();
    if (!hasPermission(state.profile.role, 'canManageEquipment')) return null;
    const nowMs = Date.now();
    const id = input.id || generateSafeId('sup');
    const item: SupplyStockItem = {
      id,
      shopId: state.shop.id,
      ownerId: state.shop.ownerId,
      memberUids: state.shop.memberUids,
      name: input.name.trim(),
      category: input.category,
      quantity: Math.max(0, input.quantity),
      unit: input.unit.trim() || 'pcs',
      minThreshold: Math.max(0, input.minThreshold),
      notes: input.notes?.trim() || undefined,
      localUpdatedAt: nowMs,
    };
    const exists = state.supplyItems.some((s) => s.id === id);
    const updatedSupplies = exists
      ? state.supplyItems.map((s) => (s.id === id ? item : s))
      : [item, ...state.supplyItems];
    const audit = makeAudit(
      state,
      exists ? 'UPDATE_SUPPLY_ITEM' : 'ADD_SUPPLY_ITEM',
      'supply',
      item.id,
      `${item.name} · ${item.quantity} ${item.unit} (seuil min: ${item.minThreshold})`
    );
    let queue = enqueueSync(
      state.syncQueue,
      'supplyItems',
      item.id,
      item as unknown as Record<string, unknown>,
      'upsert',
      state.shop.ownerId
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
      },
      'upsert',
      state.shop.ownerId
    );
    set((curr) => {
      const next: AppState = {
        ...curr,
        supplyItems: updatedSupplies,
        auditLogs: [audit, ...curr.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
    return item;
  },

  adjustSupplyQuantity: (id, delta) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canAdjustSupplies')) return state;
      const target = state.supplyItems.find((s) => s.id === id);
      if (!target || delta === 0) return state;
      const nowMs = Date.now();
      const nextQty = Math.max(0, Math.round((target.quantity + delta) * 100) / 100);
      const updatedItem: SupplyStockItem = {
        ...target,
        shopId: target.shopId || state.shop.id,
        ownerId: target.ownerId || state.shop.ownerId,
        memberUids: target.memberUids || state.shop.memberUids,
        quantity: nextQty,
        localUpdatedAt: nowMs,
      };
      const audit = makeAudit(
        state,
        'ADJUST_SUPPLY_QTY',
        'supply',
        id,
        `${target.name} : ${target.quantity} -> ${nextQty} ${target.unit}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'supplyItems',
        updatedItem.id,
        updatedItem as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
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
        },
        'upsert',
        state.shop.ownerId
      );
      const next: AppState = {
        ...state,
        supplyItems: state.supplyItems.map((s) => (s.id === id ? updatedItem : s)),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  deleteSupplyItem: (id) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.supplyItems.find((s) => s.id === id);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_SUPPLY_ITEM',
        'supply',
        id,
        `Suppression matériel : ${target.name}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'supplyItems',
        id,
        {},
        'delete',
        state.shop.ownerId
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
        },
        'upsert',
        state.shop.ownerId
      );
      const next: AppState = {
        ...state,
        supplyItems: state.supplyItems.filter((s) => s.id !== id),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  addExpense: (input) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canRecordExpenses')) return state;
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
        expense as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);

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
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.expenses.find((e) => e.id === expenseId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_EXPENSE',
        'expense',
        expenseId,
        `Suppression dépense : ${target.description} (${target.amountXof} FCFA)`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'expenses',
        expenseId,
        {},
        'delete',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);
      const next: AppState = {
        ...state,
        expenses: state.expenses.filter((e) => e.id !== expenseId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  addCashAdjustment: (input) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageCashMovements')) return state;
      const entry: CashAdjustment = {
        ...input,
        id: generateSafeId('cash'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        createdByUid: state.profile.uid,
        localUpdatedAt: Date.now(),
      };
      const audit = makeAudit(
        state,
        entry.type === 'deposit' ? 'CASH_DEPOSIT' : 'CASH_WITHDRAWAL',
        'cash',
        entry.id,
        `${entry.type === 'deposit' ? '+' : '-'}${entry.amountXof} FCFA (${entry.paymentMethod}) · ${entry.description}`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'cashAdjustments',
        entry.id,
        entry as unknown as Record<string, unknown>,
        'upsert',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);
      const next: AppState = {
        ...state,
        cashAdjustments: [entry, ...state.cashAdjustments],
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  deleteCashAdjustment: (entryId) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canDeleteRecords')) return state;
      const target = state.cashAdjustments.find((e) => e.id === entryId);
      if (!target) return state;
      const audit = makeAudit(
        state,
        'DELETE_CASH_ADJUSTMENT',
        'cash',
        entryId,
        `Suppression mouvement caisse : ${target.description} (${target.amountXof} FCFA)`
      );
      let queue = enqueueSync(
        state.syncQueue,
        'cashAdjustments',
        entryId,
        {},
        'delete',
        state.shop.ownerId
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
      }, 'upsert', state.shop.ownerId);
      const next: AppState = {
        ...state,
        cashAdjustments: state.cashAdjustments.filter((e) => e.id !== entryId),
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  addTeamMember: (name, phone, role) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
      const member: TeamMember = {
        uid: generateSafeId('emp'),
        name,
        phone,
        role: normalizeUserRole(role),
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
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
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
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins') || uid === state.profile.uid) {
        return state;
      }
      const updatedShop: ShopConfig = {
        ...state.shop,
        teamMembers: state.shop.teamMembers.filter((m) => m.uid !== uid),
      };
      const next = { ...state, shop: updatedShop };
      persistState(next);
      return next;
    });
  },

  switchActiveMember: (memberUid) => {
    set((state) => {
      const target = state.shop.teamMembers.find((m) => m.uid === memberUid && m.active);
      if (!target) return state;
      const nextRole = normalizeUserRole(target.role);
      const nextProfile: UserProfile = {
        ...state.profile,
        uid: target.uid,
        displayName: target.name,
        role: nextRole,
      };
      const audit: AuditLog = {
        id: generateSafeId('audit'),
        shopId: state.shop.id,
        ownerId: state.shop.ownerId,
        memberUids: state.shop.memberUids,
        actorUid: target.uid,
        actorName: target.name,
        actorRole: nextRole,
        action: 'SWITCH_OPERATOR',
        entityType: 'user',
        entityId: target.uid,
        details: `Prise de poste : ${target.name} (${getRoleLabel(nextRole, state.profile.preferredLang)})`,
        timestamp: new Date().toISOString(),
      };
      const nextActiveTab = canAccessTab(nextRole, state.activeTab)
        ? state.activeTab
        : 'calculator';
      const next: AppState = {
        ...state,
        activeTab: nextActiveTab,
        profile: nextProfile,
        auditLogs: [audit, ...state.auditLogs].slice(0, 200),
      };
      persistState(next);
      return next;
    });
  },

  addAuthorizedCloudMember: (memberUid) => {
    const cleanUid = memberUid.trim();
    if (!cleanUid || !/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) return;
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
      const nextMembers = Array.from(
        new Set([...state.shop.memberUids.filter((m) => m !== 'local_patron'), cleanUid])
      ).slice(0, 20);
      const updatedShop: ShopConfig = {
        ...state.shop,
        memberUids: nextMembers,
      };
      const withMembers = <T extends { memberUids: string[] }>(item: T): T => ({
        ...item,
        memberUids: nextMembers,
      });
      const transactions = state.transactions.map(withMembers);
      const clients = state.clients.map(withMembers);
      const stockMovements = state.stockMovements.map(withMembers);
      const smeltingLots = state.smeltingLots.map(withMembers);
      const supplyItems = state.supplyItems.map((s) => ({ ...s, memberUids: nextMembers }));
      const expenses = state.expenses.map(withMembers);
      const cashAdjustments = state.cashAdjustments.map(withMembers);

      let queue = enqueueSync(
        state.syncQueue,
        'shop',
        updatedShop.id,
        updatedShop as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
      );
      for (const tx of transactions) {
        queue = enqueueSync(queue, 'transactions', tx.id, tx as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const c of clients) {
        queue = enqueueSync(queue, 'clients', c.id, c as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const m of stockMovements) {
        queue = enqueueSync(queue, 'stockMovements', m.id, m as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const l of smeltingLots) {
        queue = enqueueSync(queue, 'smeltingLots', l.id, l as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const s of supplyItems) {
        queue = enqueueSync(queue, 'supplyItems', s.id, s as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const e of expenses) {
        queue = enqueueSync(queue, 'expenses', e.id, e as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }
      for (const ca of cashAdjustments) {
        queue = enqueueSync(queue, 'cashAdjustments', ca.id, ca as unknown as Record<string, unknown>, 'upsert', updatedShop.ownerId);
      }

      const next: AppState = {
        ...state,
        shop: updatedShop,
        transactions,
        clients,
        stockMovements,
        smeltingLots,
        supplyItems,
        expenses,
        cashAdjustments,
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },

  removeAuthorizedCloudMember: (memberUid) => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageTeamAndPins')) return state;
      if (memberUid === state.shop.ownerId || memberUid === state.profile.uid) return state;
      const nextMembers = state.shop.memberUids.filter((m) => m !== memberUid);
      const updatedShop: ShopConfig = { ...state.shop, memberUids: nextMembers };
      const queue = enqueueSync(
        state.syncQueue,
        'shop',
        updatedShop.id,
        updatedShop as unknown as Record<string, unknown>,
        'upsert',
        updatedShop.ownerId
      );
      const next: AppState = { ...state, shop: updatedShop, syncQueue: queue };
      persistState(next);
      return next;
    });
  },

  joinRemoteShop: async (targetShopId) => {
    const cleanId = targetShopId.trim();
    if (!cleanId) return { ok: false, error: 'Code comptoir requis.' };
    const check = await verifyRemoteShopAccess(cleanId);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    set((state) => {
      const next: AppState = {
        ...state,
        profile: { ...state.profile, shopId: cleanId },
        shop: { ...state.shop, id: cleanId },
        syncQueue: [],
      };
      persistState(next);
      return next;
    });
    await get().runSync();
    return { ok: true };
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
          const mergedSmelt = mergeLastWriteWins(
            curr.smeltingLots,
            (remote.smeltingLots ?? []).filter((l) => !pendingDeletes.has(`smeltingLots:${l.id}`))
          );
          const mergedSupply = mergeLastWriteWins(
            curr.supplyItems,
            (remote.supplyItems ?? []).filter((s) => !pendingDeletes.has(`supplyItems:${s.id}`))
          );
          const mergedExp = mergeLastWriteWins(
            curr.expenses,
            (remote.expenses ?? []).filter((e) => !pendingDeletes.has(`expenses:${e.id}`))
          );
          const mergedCashAdj = mergeLastWriteWins(
            curr.cashAdjustments,
            (remote.cashAdjustments ?? []).filter(
              (c) => !pendingDeletes.has(`cashAdjustments:${c.id}`)
            )
          );
          conflicts +=
            mergedTx.conflictsResolved +
            mergedClients.conflictsResolved +
            mergedStock.conflictsResolved +
            mergedSmelt.conflictsResolved +
            mergedSupply.conflictsResolved +
            mergedExp.conflictsResolved +
            mergedCashAdj.conflictsResolved;

          const mergedShop: ShopConfig = remote.shop
            ? {
                ...remote.shop,
                teamMembers:
                  curr.shop.teamMembers.length > 0
                    ? curr.shop.teamMembers
                    : remote.shop.teamMembers,
                nextReceiptSeq: Math.max(
                  curr.shop.nextReceiptSeq,
                  remote.shop.nextReceiptSeq || 1
                ),
              }
            : curr.shop;

          const rateMap = new Map<string, RateHistoryEntry>();
          for (const r of curr.rateHistory) rateMap.set(r.id, r);
          for (const r of remote.rateHistory ?? []) rateMap.set(r.id, r);
          const mergedRateHistory = Array.from(rateMap.values())
            .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
            .slice(-60);

          const auditMap = new Map<string, AuditLog>();
          for (const a of curr.auditLogs) auditMap.set(a.id, a);
          for (const a of remote.auditLogs ?? []) auditMap.set(a.id, a);
          const mergedAuditLogs = Array.from(auditMap.values())
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 200);

          const next: AppState = {
            ...curr,
            shop: mergedShop,
            printFormat: mergedShop.printFormat || curr.printFormat,
            transactions: mergedTx.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            clients: mergedClients.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            stockMovements: mergedStock.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            smeltingLots: mergedSmelt.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            supplyItems: mergedSupply.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            expenses: mergedExp.merged.sort((a, b) => b.localUpdatedAt - a.localUpdatedAt),
            cashAdjustments: mergedCashAdj.merged.sort(
              (a, b) => b.localUpdatedAt - a.localUpdatedAt
            ),
            rateHistory: mergedRateHistory,
            auditLogs: mergedAuditLogs,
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
    const nowIso = new Date().toISOString();
    set((state) => {
      const next: AppState = {
        ...state,
        shop: { ...state.shop, lastBackupExportAt: nowIso },
      };
      persistState(next);
      return next;
    });
    return localRepo.exportBackupJson(get());
  },

  restoreBackup: (json) => {
    if (!hasPermission(get().profile.role, 'canManageSyncAndBackup')) return;
    const parsed = localRepo.parseBackupJson(json);
    applyThemeToDom(parsed.profile.theme);
    set((curr) => {
      const next: AppState = {
        ...curr,
        ...parsed,
        supplyItems: parsed.supplyItems || [],
        smeltingLots: parsed.smeltingLots || [],
        isLocked: false,
      };
      persistState(next);
      return next;
    });
  },

  loadMaliDemoData: () => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageSyncAndBackup')) return state;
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
        balanceXof: -350000,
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
        balanceXof: 500000,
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
        unitPriceXof: 70000,
        totalXof: 3063200,
        paidXof: 2713200,
        remainingXof: 350000,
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
        unitPriceXof: 70000,
        totalXof: 1572620,
        paidXof: 1572620,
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
        unitPriceXof: 72000,
        totalXof: 2157840,
        paidXof: 1657840,
        remainingXof: 500000,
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

      const demoSupplies: SupplyStockItem[] = [
        {
          id: 'sup_demo_acid',
          shopId,
          ownerId,
          memberUids,
          name: 'Acide nitrique test 18K/22K',
          category: 'acid',
          quantity: 2,
          unit: 'flacons',
          minThreshold: 3,
          localUpdatedAt: now - 3600000,
        },
        {
          id: 'sup_demo_crucible',
          shopId,
          ownerId,
          memberUids,
          name: 'Creusets en graphite (100g)',
          category: 'crucible',
          quantity: 5,
          unit: 'pcs',
          minThreshold: 2,
          localUpdatedAt: now - 7200000,
        },
        {
          id: 'sup_demo_bags',
          shopId,
          ownerId,
          memberUids,
          name: 'Sachets scellés pesée',
          category: 'consumable',
          quantity: 12,
          unit: 'pcs',
          minThreshold: 20,
          localUpdatedAt: now - 10800000,
        },
        {
          id: 'sup_demo_scale',
          shopId,
          ownerId,
          memberUids,
          name: 'Balance de précision 0,01g',
          category: 'scale',
          quantity: 2,
          unit: 'pcs',
          minThreshold: 1,
          localUpdatedAt: now - day,
        },
      ];

      const next: AppState = {
        ...state,
        shop: { ...state.shop, nextReceiptSeq: 4 },
        clients: [c1, c2],
        transactions: [tx3, tx2, tx1],
        stockMovements: moves,
        supplyItems: demoSupplies,
        expenses: [exp1],
        rateHistory: base.rateHistory,
      };
      persistState(next);
      return next;
    });
  },

  clearAllAddedData: () => {
    set((state) => {
      if (!hasPermission(state.profile.role, 'canManageSyncAndBackup')) return state;
      let queue = [...state.syncQueue];
      for (const tx of state.transactions) {
        queue = enqueueSync(queue, 'transactions', tx.id, {}, 'delete', state.shop.ownerId);
      }
      for (const c of state.clients) {
        queue = enqueueSync(queue, 'clients', c.id, {}, 'delete', state.shop.ownerId);
      }
      for (const m of state.stockMovements) {
        queue = enqueueSync(queue, 'stockMovements', m.id, {}, 'delete', state.shop.ownerId);
      }
      for (const l of state.smeltingLots) {
        queue = enqueueSync(queue, 'smeltingLots', l.id, {}, 'delete', state.shop.ownerId);
      }
      for (const s of state.supplyItems) {
        queue = enqueueSync(queue, 'supplyItems', s.id, {}, 'delete', state.shop.ownerId);
      }
      for (const e of state.expenses) {
        queue = enqueueSync(queue, 'expenses', e.id, {}, 'delete', state.shop.ownerId);
      }
      for (const ca of state.cashAdjustments) {
        queue = enqueueSync(queue, 'cashAdjustments', ca.id, {}, 'delete', state.shop.ownerId);
      }
      for (const r of state.rateHistory) {
        queue = enqueueSync(queue, 'rateHistory', r.id, {}, 'delete', state.shop.ownerId);
      }
      const resetShop: ShopConfig = { ...state.shop, nextReceiptSeq: 1 };
      queue = enqueueSync(
        queue,
        'shop',
        resetShop.id,
        resetShop as unknown as Record<string, unknown>,
        'upsert',
        resetShop.ownerId
      );
      const next: AppState = {
        ...state,
        shop: resetShop,
        transactions: [],
        clients: [],
        stockMovements: [],
        smeltingLots: [],
        supplyItems: [],
        expenses: [],
        cashAdjustments: [],
        rateHistory: [],
        weighingRows: [],
        converterHistory: [],
        syncQueue: queue,
      };
      persistState(next);
      return next;
    });
  },
}));

// Hydratation haute capacité asynchrone depuis IndexedDB (conserve photos et reçus volumineux)
if (typeof window !== 'undefined') {
  void loadSnapshotFromIndexedDb().then((idbSnap) => {
    if (!idbSnap) {
      // Première migration : sauvegarder l'état localStorage actuel vers IndexedDB
      const curr = useAppStore.getState();
      void saveSnapshotToIndexedDb({
        profile: curr.profile,
        shop: curr.shop,
        transactions: curr.transactions,
        clients: curr.clients,
        stockMovements: curr.stockMovements,
        smeltingLots: curr.smeltingLots,
        supplyItems: curr.supplyItems,
        expenses: curr.expenses,
        cashAdjustments: curr.cashAdjustments,
        rateHistory: curr.rateHistory,
        auditLogs: curr.auditLogs,
        converterHistory: curr.converterHistory,
        weighingRows: curr.weighingRows,
        syncQueue: curr.syncQueue,
        pinHash: curr.pinHash,
        adminPinHash: curr.adminPinHash,
        lastSyncedAt: curr.lastSyncedAt,
      });
      return;
    }

    // Ne restaure depuis IndexedDB que s'il n'y a eu aucune action locale depuis le démarrage
    if (hasLocalActivitySinceBoot) return;
    const curr = useAppStore.getState();
    const idbScore =
      (idbSnap.transactions?.length || 0) +
      (idbSnap.clients?.length || 0) +
      (idbSnap.expenses?.length || 0) +
      (idbSnap.stockMovements?.length || 0) +
      (idbSnap.smeltingLots?.length || 0) +
      (idbSnap.supplyItems?.length || 0) +
      (idbSnap.cashAdjustments?.length || 0) +
      (idbSnap.weighingRows?.length || 0) +
      (idbSnap.converterHistory?.length || 0);
    const localScore =
      curr.transactions.length +
      curr.clients.length +
      curr.expenses.length +
      curr.stockMovements.length +
      curr.smeltingLots.length +
      curr.supplyItems.length +
      curr.cashAdjustments.length +
      curr.weighingRows.length +
      curr.converterHistory.length;

    const idbHasMedia =
      Boolean(idbSnap.shop.logoDataUrl) ||
      idbSnap.transactions.some((t) => Boolean(t.photoDataUrl)) ||
      idbSnap.clients.some((c) => Boolean(c.idPhotoDataUrl));

    if (idbScore > localScore || (idbScore >= localScore && idbHasMedia)) {
      applyThemeToDom(idbSnap.profile.theme);
      useAppStore.setState({
        ...idbSnap,
        profile: {
          ...idbSnap.profile,
          role: normalizeUserRole(idbSnap.profile.role),
        },
        shop: {
          ...idbSnap.shop,
          teamMembers: (idbSnap.shop.teamMembers || []).map((m) => ({
            ...m,
            role: normalizeUserRole(m.role),
          })),
        },
        cashAdjustments: idbSnap.cashAdjustments || [],
        supplyItems: idbSnap.supplyItems || [],
        smeltingLots: idbSnap.smeltingLots || [],
        weighingRows: idbSnap.weighingRows || [],
        syncQueue: idbSnap.syncQueue || [],
        isLocked:
          curr.isLocked === false && curr.profile.pinEnabled
            ? false
            : Boolean(idbSnap.profile.pinEnabled && idbSnap.pinHash),
        printFormat: idbSnap.shop.printFormat || 'a4',
      });
    }
  });
}
