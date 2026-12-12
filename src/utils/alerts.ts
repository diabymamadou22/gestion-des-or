import type {
  GoldTransaction,
  NavTab,
  ShopConfig,
  SmeltingLot,
  StockMovement,
  SupplyStockItem,
} from '../types/domain';
import { computeStockAlertSummary } from './financeMath';
import { formatXof } from './goldMath';

export interface AppAlertItem {
  id: string;
  severity: 'danger' | 'warning' | 'info';
  targetTab: NavTab;
  title: string;
  detail: string;
}

export function computeAppAlerts(params: {
  transactions: GoldTransaction[];
  stockMovements: StockMovement[];
  supplyItems: SupplyStockItem[];
  smeltingLots: SmeltingLot[];
  shop: ShopConfig;
  nowMs?: number;
}): AppAlertItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const alerts: AppAlertItem[] = [];
  const { shop, transactions, stockMovements, supplyItems, smeltingLots } = params;

  // 1. Overdue unpaid credits / receivables
  const creditAlertDays = shop.creditAlertDays ?? 7;
  const overdueThresholdMs = creditAlertDays * 86400000;
  const overdueTxs = transactions.filter(
    (tx) =>
      tx.status === 'active' &&
      tx.remainingXof > 0 &&
      nowMs - new Date(tx.txDate).getTime() >= overdueThresholdMs
  );
  if (overdueTxs.length > 0) {
    const overdueSum = overdueTxs.reduce((s, tx) => s + tx.remainingXof, 0);
    alerts.push({
      id: 'overdue-credits',
      severity: 'danger',
      targetTab: 'history',
      title: `${overdueTxs.length} créance${overdueTxs.length > 1 ? 's' : ''} en retard (+${creditAlertDays}j)`,
      detail: `Reste à régler : ${formatXof(overdueSum)} (${overdueTxs[0].clientName}${
        overdueTxs.length > 1 ? ` +${overdueTxs.length - 1}` : ''
      })`,
    });
  }

  // 2. 24K Price alert threshold
  if (
    shop.alertThresholdXof > 0 &&
    (shop.sellPrice24kXof >= shop.alertThresholdXof ||
      shop.buyPrice24kXof >= shop.alertThresholdXof)
  ) {
    alerts.push({
      id: 'rate-threshold',
      severity: 'info',
      targetTab: 'settings',
      title: `Seuil cours 24K atteint (${formatXof(shop.alertThresholdXof)}/g)`,
      detail: `Achat : ${formatXof(shop.buyPrice24kXof)}/g · Vente : ${formatXof(
        shop.sellPrice24kXof
      )}/g`,
    });
  }

  // 3. Low gold stock or deficit + low supplies
  const stockSummary = computeStockAlertSummary({
    stockMovements,
    minStockThresholds: shop.minStockThresholds,
    supplyItems,
  });
  for (const g of stockSummary.goldAlerts) {
    alerts.push({
      id: `stock-${g.form}`,
      severity: g.isDeficit ? 'danger' : 'warning',
      targetTab: 'stock',
      title: g.isDeficit
        ? `Stock négatif (${g.form})`
        : `Stock d'or bas (${g.form})`,
      detail: `${(Number.isFinite(g.pureGrams) ? g.pureGrams : 0).toFixed(2)} g pur${
        g.thresholdGrams > 0 ? ` · Seuil : ${g.thresholdGrams} g` : ''
      }`,
    });
  }
  if (stockSummary.supplyAlerts.length > 0) {
    alerts.push({
      id: 'supply-low',
      severity: 'warning',
      targetTab: 'stock',
      title: `${stockSummary.supplyAlerts.length} matériel/acide sous le seuil`,
      detail: stockSummary.supplyAlerts.map((s) => s.name).slice(0, 3).join(', '),
    });
  }

  // 4. Open smelting lots pending completion
  const activeSmelts = smeltingLots.filter((lot) => lot.status === 'in_progress');
  if (activeSmelts.length > 0) {
    alerts.push({
      id: 'smelting-pending',
      severity: 'info',
      targetTab: 'stock',
      title: `${activeSmelts.length} fonte${activeSmelts.length > 1 ? 's' : ''} en cours`,
      detail: `Lots en attente de pesée finale : ${activeSmelts
        .map((l) => l.lotNumber)
        .slice(0, 3)
        .join(', ')}`,
    });
  }

  return alerts;
}
