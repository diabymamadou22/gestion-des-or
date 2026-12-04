import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSIGNABLE_ROLES,
  canAccessTab,
  getRoleDefinition,
  getRoleLabel,
  hasPermission,
  normalizeUserRole,
  requiresAdminPinToSwitch,
} from './roles';

test('normalizeUserRole preserves canonical roles and maps legacy employee to weigher', () => {
  assert.equal(normalizeUserRole('admin'), 'admin');
  assert.equal(normalizeUserRole('manager'), 'manager');
  assert.equal(normalizeUserRole('cashier'), 'cashier');
  assert.equal(normalizeUserRole('weigher'), 'weigher');
  assert.equal(normalizeUserRole('employee'), 'weigher');
  assert.equal(normalizeUserRole(undefined), 'weigher');
  assert.equal(normalizeUserRole('unknown'), 'weigher');
});

test('ASSIGNABLE_ROLES exposes all 4 defined SanuGold roles', () => {
  assert.deepEqual(ASSIGNABLE_ROLES, ['admin', 'manager', 'cashier', 'weigher']);
  for (const role of ASSIGNABLE_ROLES) {
    const def = getRoleDefinition(role);
    assert.ok(def.titles.fr.length > 0);
    assert.ok(def.allowed.fr.length > 0);
    assert.ok(def.restricted.fr.length > 0);
  }
});

test('role permissions follow strict counter hierarchy', () => {
  // Admin has all permissions
  assert.equal(hasPermission('admin', 'canManageShop'), true);
  assert.equal(hasPermission('admin', 'canManageTeamAndPins'), true);
  assert.equal(hasPermission('admin', 'canDeleteRecords'), true);

  // Manager can edit rates, adjust stock, edit/cancel tx, settle debts, but not delete/manage shop/pins
  assert.equal(hasPermission('manager', 'canEditRates'), true);
  assert.equal(hasPermission('manager', 'canAdjustStock'), true);
  assert.equal(hasPermission('manager', 'canManageEquipment'), true);
  assert.equal(hasPermission('manager', 'canEditOrCancelTx'), true);
  assert.equal(hasPermission('manager', 'canSettleClients'), true);
  assert.equal(hasPermission('manager', 'canDeleteRecords'), false);
  assert.equal(hasPermission('manager', 'canManageShop'), false);
  assert.equal(hasPermission('manager', 'canManageTeamAndPins'), false);

  // Cashier handles cash, expenses, settlements, supplies, but not rates, gold stock, or tx editing
  assert.equal(hasPermission('cashier', 'canViewCashAndProfit'), true);
  assert.equal(hasPermission('cashier', 'canManageCashMovements'), true);
  assert.equal(hasPermission('cashier', 'canRecordExpenses'), true);
  assert.equal(hasPermission('cashier', 'canSettleClients'), true);
  assert.equal(hasPermission('cashier', 'canAdjustSupplies'), true);
  assert.equal(hasPermission('cashier', 'canEditRates'), false);
  assert.equal(hasPermission('cashier', 'canAdjustStock'), false);
  assert.equal(hasPermission('cashier', 'canEditOrCancelTx'), false);

  // Weigher (and legacy employee) cannot view cash/profit or alter rates/stock/balances
  assert.equal(hasPermission('weigher', 'canViewCashAndProfit'), false);
  assert.equal(hasPermission('weigher', 'canSettleClients'), false);
  assert.equal(hasPermission('employee', 'canViewCashAndProfit'), false);
});

test('canAccessTab restricts cash tab for weigher only', () => {
  assert.equal(canAccessTab('admin', 'cash'), true);
  assert.equal(canAccessTab('manager', 'cash'), true);
  assert.equal(canAccessTab('cashier', 'cash'), true);
  assert.equal(canAccessTab('weigher', 'cash'), false);
  assert.equal(canAccessTab('employee', 'cash'), false);
  assert.equal(canAccessTab('admin', 'dashboard'), true);
  assert.equal(canAccessTab('manager', 'dashboard'), true);
  assert.equal(canAccessTab('cashier', 'dashboard'), true);
  assert.equal(canAccessTab('weigher', 'dashboard'), true);
  assert.equal(canAccessTab('weigher', 'calculator'), true);
  assert.equal(canAccessTab('weigher', 'history'), true);
  assert.equal(canAccessTab('weigher', 'settings'), true);
});

test('requiresAdminPinToSwitch triggers only when elevating to admin with PIN enabled', () => {
  assert.equal(requiresAdminPinToSwitch('weigher', 'admin', true), true);
  assert.equal(requiresAdminPinToSwitch('cashier', 'admin', true), true);
  assert.equal(requiresAdminPinToSwitch('manager', 'admin', true), true);
  assert.equal(requiresAdminPinToSwitch('admin', 'admin', true), false);
  assert.equal(requiresAdminPinToSwitch('admin', 'cashier', true), false);
  assert.equal(requiresAdminPinToSwitch('weigher', 'manager', true), false);
  assert.equal(requiresAdminPinToSwitch('weigher', 'admin', false), false);
});

test('getRoleLabel formats localized full and short titles', () => {
  assert.equal(getRoleLabel('manager', 'fr'), 'Gérant / Chef de comptoir');
  assert.equal(getRoleLabel('manager', 'fr', true), 'Gérant');
  assert.equal(getRoleLabel('employee', 'en', true), 'Weigher');
});
