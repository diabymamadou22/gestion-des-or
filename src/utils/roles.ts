import type { Language, NavTab, UserRole } from '../types/domain';

export type CanonicalUserRole = 'admin' | 'manager' | 'cashier' | 'weigher';

export const ASSIGNABLE_ROLES: CanonicalUserRole[] = [
  'admin',
  'manager',
  'cashier',
  'weigher',
];

export type RolePermission =
  | 'canManageShop'
  | 'canManageTeamAndPins'
  | 'canManageSyncAndBackup'
  | 'canDeleteRecords'
  | 'canEditRates'
  | 'canAdjustStock'
  | 'canManageEquipment'
  | 'canAdjustSupplies'
  | 'canEditOrCancelTx'
  | 'canViewCashAndProfit'
  | 'canManageCashMovements'
  | 'canRecordExpenses'
  | 'canSettleClients';

export interface RoleDefinition {
  id: CanonicalUserRole;
  titles: Record<Language, string>;
  shortTitles: Record<Language, string>;
  subtitles: Record<Language, string>;
  allowed: Record<Language, string[]>;
  restricted: Record<Language, string[]>;
  visibleTabs: NavTab[];
  permissions: Record<RolePermission, boolean>;
}

export const ROLE_DEFINITIONS: Record<CanonicalUserRole, RoleDefinition> = {
  admin: {
    id: 'admin',
    titles: {
      fr: 'Patron (Administrateur)',
      bm: 'Matigi (Admin)',
      en: 'Owner (Admin)',
    },
    shortTitles: {
      fr: 'Patron',
      bm: 'Matigi',
      en: 'Owner',
    },
    subtitles: {
      fr: 'Contrôle complet du comptoir, finances, équipe et sécurité',
      bm: 'Butiki bɛɛ kùnnafoni, wari, baarakɛlaw ni kɔdi marali',
      en: 'Full control over shop, finances, team, and security',
    },
    allowed: {
      fr: [
        'Modifier les tarifs 24K, marges et seuils d’alerte',
        'Acheter, vendre, modifier, annuler ou supprimer des opérations',
        'Gérer la caisse, dépôts/retraits, dépenses et bilan PDF',
        'Configurer le comptoir, codes PIN, équipe et sauvegardes',
      ],
      bm: [
        'Bi sɔngɔ 24K, tɔnɔ ni danw yɛlɛma',
        'Sànni, feere, yɛlɛmali, balili ani jɔsili kɛ',
        'Kɛsu wari, musakaw ni bilan PDF mara',
        'Butiki labɛnni, PIN kɔdiw, baarakɛlaw ni marali kɛ',
      ],
      en: [
        'Edit 24K rates, margins, and stock alert thresholds',
        'Create, edit, cancel, or delete any transaction',
        'Manage cashbox deposits/withdrawals, expenses, and PDF reports',
        'Configure shop info, PIN locks, team members, and backups',
      ],
    },
    restricted: {
      fr: ['Aucune restriction (accès complet)'],
      bm: ['Danni tɛ yen (sira bɛɛ dayɛlɛlen don)'],
      en: ['No restrictions (full access)'],
    },
    visibleTabs: [
      'dashboard',
      'calculator',
      'history',
      'stock',
      'cash',
      'rates',
      'clients',
      'settings',
    ],
    permissions: {
      canManageShop: true,
      canManageTeamAndPins: true,
      canManageSyncAndBackup: true,
      canDeleteRecords: true,
      canEditRates: true,
      canAdjustStock: true,
      canManageEquipment: true,
      canAdjustSupplies: true,
      canEditOrCancelTx: true,
      canViewCashAndProfit: true,
      canManageCashMovements: true,
      canRecordExpenses: true,
      canSettleClients: true,
    },
  },
  manager: {
    id: 'manager',
    titles: {
      fr: 'Gérant / Chef de comptoir',
      bm: 'Butiki Ɲɛmɔgɔ (Gérant)',
      en: 'Shop Manager',
    },
    shortTitles: {
      fr: 'Gérant',
      bm: 'Ɲɛmɔgɔ',
      en: 'Manager',
    },
    subtitles: {
      fr: 'Supervise achats, ventes, stock, tarifs du jour et caisse',
      bm: 'Sànni, feere, sanu marayɔrɔ, sɔngɔ ni kɛsu kɔlɔsi',
      en: 'Supervises daily trades, stock, 24K rates, and cashbox',
    },
    allowed: {
      fr: [
        'Mettre à jour les prix 24K du jour et seuils de stock',
        'Acheter, vendre, corriger ou annuler une opération active',
        'Ajuster le stock d’or et gérer le matériel/consommables',
        'Gérer caisse, dépenses, règlements clients et bilan PDF',
      ],
      bm: [
        'Bi sɔngɔ 24K ni marayɔrɔ danw labɛn',
        'Sànni, feere, latilenni walima balili kɛ',
        'Sanu marayɔrɔ ni baarakɛminɛnw latilen',
        'Kɛsu, musakaw, juruw sarali ni bilan PDF kɛ',
      ],
      en: [
        'Update daily 24K rates and stock alert thresholds',
        'Buy, sell, edit, or cancel active transactions',
        'Adjust gold inventory and manage equipment supplies',
        'Manage cashbox, expenses, client settlements, and PDF reports',
      ],
    },
    restricted: {
      fr: [
        'Ne peut pas supprimer définitivement les historiques/fiches',
        'Ne peut pas modifier les codes PIN, l’équipe ou effacer la base',
      ],
      bm: [
        'Tɛ se ka tariku walima sànnikɛla sɛbɛn jɔsi pewu',
        'Tɛ se ka PIN kɔdiw, baarakɛlaw yɛlɛma walima fɛn bɛɛ jɔsi',
      ],
      en: [
        'Cannot permanently delete transactions, clients, or logs',
        'Cannot modify PIN locks, team members, or wipe data',
      ],
    },
    visibleTabs: [
      'dashboard',
      'calculator',
      'history',
      'stock',
      'cash',
      'rates',
      'clients',
      'settings',
    ],
    permissions: {
      canManageShop: false,
      canManageTeamAndPins: false,
      canManageSyncAndBackup: false,
      canDeleteRecords: false,
      canEditRates: true,
      canAdjustStock: true,
      canManageEquipment: true,
      canAdjustSupplies: true,
      canEditOrCancelTx: true,
      canViewCashAndProfit: true,
      canManageCashMovements: true,
      canRecordExpenses: true,
      canSettleClients: true,
    },
  },
  cashier: {
    id: 'cashier',
    titles: {
      fr: 'Caissier(ère) & Ventes',
      bm: 'Kɛsutigi (Caissier)',
      en: 'Cashier & Sales',
    },
    shortTitles: {
      fr: 'Caissier',
      bm: 'Kɛsutigi',
      en: 'Cashier',
    },
    subtitles: {
      fr: 'Encaissements, ventes/achats, dépenses et suivi des dettes',
      bm: 'Wari minɛli, feere/sànni, musakaw ni juruw sarali',
      en: 'Counter payments, trades, expenses, and debt collection',
    },
    allowed: {
      fr: [
        'Enregistrer achats, ventes et réimprimer reçus A4 / 80mm',
        'Encaisser les règlements clients et solder les crédits',
        'Enregistrer dépenses et mouvements de caisse (dépôt/retrait)',
        'Consulter Caisse, Bilan PDF, Stock et Historique complet',
      ],
      bm: [
        'Sànni ni feere sɛbɛn, sɛbɛn bɔ A4 / 80mm na',
        'Sànnikɛlaw ka juruw minɛ ka sara',
        'Musakaw ni kɛsu wari doni/bɔli sɛbɛn',
        'Kɛsu, Bilan PDF, Sanu marayɔrɔ ni Tariku lajɛ',
      ],
      en: [
        'Record purchases & sales and print A4 / 80mm receipts',
        'Collect client payments and settle open balances',
        'Log daily expenses and cashbox deposits/withdrawals',
        'View Cashbox, PDF reports, Stock, and full History',
      ],
    },
    restricted: {
      fr: [
        'Ne peut pas modifier les tarifs 24K ni ajuster le stock d’or',
        'Ne peut pas modifier, annuler ou supprimer d’opérations passées',
      ],
      bm: [
        'Tɛ se ka 24K sɔngɔ yɛlɛma walima sanu marayɔrɔ latilen',
        'Tɛ se ka baara kɔrɔw yɛlɛma, bali walima jɔsi',
      ],
      en: [
        'Cannot change 24K rates or manually adjust gold stock',
        'Cannot edit, cancel, or delete past transactions',
      ],
    },
    visibleTabs: [
      'dashboard',
      'calculator',
      'history',
      'stock',
      'cash',
      'rates',
      'clients',
      'settings',
    ],
    permissions: {
      canManageShop: false,
      canManageTeamAndPins: false,
      canManageSyncAndBackup: false,
      canDeleteRecords: false,
      canEditRates: false,
      canAdjustStock: false,
      canManageEquipment: false,
      canAdjustSupplies: true,
      canEditOrCancelTx: false,
      canViewCashAndProfit: true,
      canManageCashMovements: true,
      canRecordExpenses: true,
      canSettleClients: true,
    },
  },
  weigher: {
    id: 'weigher',
    titles: {
      fr: 'Peseur / Acheteur comptoir',
      bm: 'Sumalikɛla / Sànnikɛla',
      en: 'Weigher / Counter Buyer',
    },
    shortTitles: {
      fr: 'Peseur',
      bm: 'Sumalikɛla',
      en: 'Weigher',
    },
    subtitles: {
      fr: 'Pesée à l’eau, calcul carat/densité et achats au comptoir',
      bm: 'Ji la sumali, kara jatebɔ ani sanu sànni comptoir la',
      en: 'Water weighing, carat calculation, and counter intake',
    },
    allowed: {
      fr: [
        'Utiliser la calculatrice et le tableau de pesée multi-lots',
        'Enregistrer achats ou ventes et imprimer les tickets/reçus',
        'Consulter les tarifs 24K du jour et l’état du stock (lecture)',
        'Ajouter ou consulter les fiches clients/orpailleurs',
      ],
      bm: [
        'Jatebɔlan ni sumali tablo baara kɛ',
        'Sànni walima feere sɛbɛn ani sɛbɛn bɔ',
        'Bi 24K sɔngɔ ni sanu marayɔrɔ hakɛ lajɛ dɔrɔn',
        'Sànnikɛla sɛbɛn kura fara walima k’u lajɛ',
      ],
      en: [
        'Use calculator and multi-lot weighing table',
        'Record purchases or sales and print receipts',
        'View daily 24K rates and stock levels (read-only)',
        'Add and look up client/miner contacts',
      ],
    },
    restricted: {
      fr: [
        'Pas d’accès à la Caisse, aux bénéfices ni au Bilan PDF',
        'Ne peut pas modifier tarifs, stock, dettes ni paramètres',
      ],
      bm: [
        'Sira tɛ yen ka taa Kɛsu, tɔnɔ walima Bilan PDF la',
        'Tɛ se ka sɔngɔ, marayɔrɔ, juruw walima labɛnni yɛlɛma',
      ],
      en: [
        'No access to Cashbox, profit margins, or financial PDFs',
        'Cannot edit rates, stock, client balances, or shop settings',
      ],
    },
    visibleTabs: ['dashboard', 'calculator', 'history', 'stock', 'rates', 'clients', 'settings'],
    permissions: {
      canManageShop: false,
      canManageTeamAndPins: false,
      canManageSyncAndBackup: false,
      canDeleteRecords: false,
      canEditRates: false,
      canAdjustStock: false,
      canManageEquipment: false,
      canAdjustSupplies: false,
      canEditOrCancelTx: false,
      canViewCashAndProfit: false,
      canManageCashMovements: false,
      canRecordExpenses: false,
      canSettleClients: false,
    },
  },
};

export function normalizeUserRole(raw?: string | null): CanonicalUserRole {
  if (raw === 'admin' || raw === 'manager' || raw === 'cashier' || raw === 'weigher') {
    return raw;
  }
  // Legacy 'employee' snapshots map cleanly to 'weigher'
  return 'weigher';
}

export function getRoleDefinition(role?: UserRole | string | null): RoleDefinition {
  return ROLE_DEFINITIONS[normalizeUserRole(role)];
}

export function hasPermission(
  role: UserRole | string | undefined | null,
  permission: RolePermission
): boolean {
  return getRoleDefinition(role).permissions[permission];
}

export function canAccessTab(role: UserRole | string | undefined | null, tab: NavTab): boolean {
  return getRoleDefinition(role).visibleTabs.includes(tab);
}

export function getRoleLabel(
  role: UserRole | string | undefined | null,
  lang: Language,
  short = false
): string {
  const def = getRoleDefinition(role);
  return short ? def.shortTitles[lang] ?? def.shortTitles.fr : def.titles[lang] ?? def.titles.fr;
}

export function requiresAdminPinToSwitch(
  currentRole: UserRole | undefined | null,
  targetRole: UserRole,
  adminPinEnabled?: boolean
): boolean {
  if (!adminPinEnabled) return false;
  const current = normalizeUserRole(currentRole);
  const target = normalizeUserRole(targetRole);
  return target === 'admin' && current !== 'admin';
}
