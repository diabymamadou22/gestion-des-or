export type UserRole = 'admin' | 'manager' | 'cashier' | 'weigher' | 'employee';
export type Language = 'fr' | 'bm' | 'en';
export type ThemeMode = 'daylight' | 'dark';
export type CurrencyCode = 'XOF' | 'USD' | 'EUR';
export type GoldUnit = 'g' | 'kg' | 'oz' | 'tola' | 'mithqal';
export type GoldForm = 'nuggets' | 'powder' | 'ingot' | 'jewelry';
export type PaymentMethod = 'cash' | 'orange_money' | 'moov_money' | 'bank';
export type TransactionType = 'buy' | 'sell';
export type TransactionStatus = 'active' | 'cancelled';
export type ClientKind = 'seller' | 'buyer' | 'both';
export type StockMovementType = 'purchase' | 'sale' | 'adjustment' | 'smelting';
export type ExpenseCategory = 'transport' | 'salary' | 'rent' | 'security' | 'equipment' | 'other';
export type CashAdjustmentType = 'deposit' | 'withdrawal';
export type PrintFormat = 'a4' | 'thermal';
export type A4InvoiceDesign = 'classic' | 'royal_gold' | 'modern_minimal' | 'official_grid';
export type SupplyCategory = 'acid' | 'scale' | 'crucible' | 'consumable' | 'other';
export type SmeltingLotStatus = 'in_progress' | 'completed';
export type CashAdjustmentKind = 'standard' | 'advance' | 'settlement';

export interface SupplyStockItem {
  id: string;
  shopId?: string;
  ownerId?: string;
  memberUids?: string[];
  name: string;
  category: SupplyCategory;
  quantity: number;
  unit: string;
  minThreshold: number;
  notes?: string;
  localUpdatedAt: number;
}

export type NavTab =
  | 'dashboard'
  | 'calculator'
  | 'history'
  | 'stock'
  | 'cash'
  | 'clients'
  | 'settings';

export interface WeighingLotRow {
  id: string;
  label: string;
  base24kXof: number;
  weightGrams: number;
  waterGrams: number;
  density: number;
  carat: number;
  unitPriceForCaratXof: number;
  totalXof: number;
  goldForm: GoldForm;
  lossPercent?: number;
  pureGrams?: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  shopId: string;
  preferredLang: Language;
  theme: ThemeMode;
  pinEnabled: boolean;
  adminPinEnabled?: boolean;
  pinLength?: number;
  adminPinLength?: number;
  pinConfigured?: boolean;
  pinUpdatedAt?: number;
  autoLockMinutes?: number;
  email?: string;
  phone?: string;
}

export interface TeamMember {
  uid: string;
  name: string;
  phone?: string;
  role: UserRole;
  active: boolean;
  addedAt: string;
}

export interface ShopConfig {
  id: string;
  name: string;
  address: string;
  phone: string;
  logoDataUrl?: string;
  stampDataUrl?: string;
  ownerId: string;
  memberUids: string[];
  teamMembers: TeamMember[];
  defaultCurrency: CurrencyCode;
  defaultUnit: GoldUnit;
  printFormat?: PrintFormat;
  a4InvoiceDesign?: A4InvoiceDesign;
  lossPercent: number;
  buyPrice24kXof: number;
  sellPrice24kXof: number;
  worldGoldUsdOz: number;
  usdToXof: number;
  eurToXof: number;
  marginPercent: number;
  alertThresholdXof: number;
  creditAlertDays?: number;
  minStockThresholds?: Partial<Record<GoldForm, number>>;
  nextReceiptSeq: number;
  lastRateFetchAt?: string;
  lastBackupExportAt?: string;
}

export interface GoldTransaction {
  id: string;
  receiptNumber: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  createdByUid: string;
  createdByName: string;
  type: TransactionType;
  status: TransactionStatus;
  clientId?: string;
  clientName: string;
  goldForm: GoldForm;
  grossWeightGrams: number;
  waterWeightGrams?: number;
  density?: number;
  carat?: number;
  purityThousandths: number;
  pureWeightGrams: number;
  lossPercent: number;
  netPureWeightGrams: number;
  unitPriceXof: number;
  totalXof: number;
  paidXof: number;
  remainingXof: number;
  paymentMethod: PaymentMethod;
  currency?: CurrencyCode;
  exchangeRateToXof?: number;
  originalTotalAmount?: number;
  originalPaidAmount?: number;
  advanceDeductedXof?: number;
  txDate: string;
  notes?: string;
  photoDataUrl?: string;
  localUpdatedAt: number;
}

export interface ClientContact {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  name: string;
  phone?: string;
  address?: string;
  kind: ClientKind;
  idNumber?: string;
  idPhotoDataUrl?: string;
  balanceXof: number; // Positive: client owes shop; Negative: shop owes client
  notes?: string;
  localUpdatedAt: number;
}

export interface StockMovement {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  goldForm: GoldForm;
  movementType: StockMovementType;
  grossDeltaGrams: number;
  pureDeltaGrams: number;
  reason: string;
  referenceTxId?: string;
  createdByUid: string;
  localUpdatedAt: number;
}

export interface CashExpense {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  category: ExpenseCategory;
  amountXof: number;
  paymentMethod: PaymentMethod;
  currency?: CurrencyCode;
  exchangeRateToXof?: number;
  originalAmount?: number;
  description: string;
  expenseDate: string;
  createdByUid: string;
  localUpdatedAt: number;
}

export interface CashAdjustment {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  type: CashAdjustmentType;
  amountXof: number;
  paymentMethod: PaymentMethod;
  currency?: CurrencyCode;
  exchangeRateToXof?: number;
  originalAmount?: number;
  clientId?: string;
  kind?: CashAdjustmentKind;
  description: string;
  entryDate: string;
  createdByUid: string;
  localUpdatedAt: number;
}

export interface SmeltingLot {
  id: string;
  lotNumber: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  sourceForm: GoldForm;
  targetForm: GoldForm;
  status: SmeltingLotStatus;
  grossInputGrams: number;
  estimatedPureGrams: number;
  outputGrossGrams?: number;
  outputCarat?: number;
  outputPurityThousandths?: number;
  outputPureGrams?: number;
  actualLossGrams?: number;
  actualLossPercent?: number;
  smeltingCostXof?: number;
  refineryName?: string;
  notes?: string;
  startedAt: string;
  completedAt?: string;
  createdByUid: string;
  localUpdatedAt: number;
}

export interface RateHistoryEntry {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  buyPrice24kXof: number;
  sellPrice24kXof: number;
  worldGoldUsdOz: number;
  usdToXof: number;
  eurToXof: number;
  recordedAt: string;
  createdByUid: string;
}

export interface AuditLog {
  id: string;
  shopId: string;
  ownerId: string;
  memberUids: string[];
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export interface ConverterSnapshot {
  id: string;
  timestamp: string;
  mode: TransactionType;
  inputWeight: number;
  unit: GoldUnit;
  grossGrams: number;
  waterGrams?: number;
  density?: number;
  carat?: number;
  goldForm?: GoldForm;
  purityThousandths: number;
  lossPercent: number;
  netPureGrams: number;
  pricePerGram24kXof: number;
  totalXof: number;
  totalUsd: number;
  totalEur: number;
  exactTotalXof?: number;
  notesHint?: string;
}

export type SyncEntityCollection =
  | 'shop'
  | 'transactions'
  | 'clients'
  | 'stockMovements'
  | 'smeltingLots'
  | 'supplyItems'
  | 'expenses'
  | 'cashAdjustments'
  | 'rateHistory'
  | 'auditLogs';

export interface SyncQueueItem {
  id: string;
  collection: SyncEntityCollection;
  docId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  localUpdatedAt: number;
  attempts: number;
  lastError?: string;
  status: 'pending' | 'syncing' | 'error';
}
