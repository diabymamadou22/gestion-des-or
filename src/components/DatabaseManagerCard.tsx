import React, { useMemo, useState } from 'react';
import { Database, Lock, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatGrams, formatXof } from '../utils/goldMath';
import { labelGoldForm, labelSupplyCategory, t } from '../utils/i18n';
import { hasPermission } from '../utils/roles';

type DbCategory =
  | 'all'
  | 'transactions'
  | 'clients'
  | 'stockMovements'
  | 'smeltingLots'
  | 'supplyItems'
  | 'expenses'
  | 'cashAdjustments'
  | 'rateHistory';

interface DbRecordRow {
  key: string;
  id: string;
  category: Exclude<DbCategory, 'all'>;
  categoryLabel: string;
  title: string;
  subtitle: string;
  amountOrValue: string;
  sortTs: number;
  onDelete: () => void;
}

export function DatabaseManagerCard() {
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const transactions = useAppStore((s) => s.transactions);
  const clients = useAppStore((s) => s.clients);
  const stockMovements = useAppStore((s) => s.stockMovements);
  const smeltingLots = useAppStore((s) => s.smeltingLots);
  const supplyItems = useAppStore((s) => s.supplyItems);
  const expenses = useAppStore((s) => s.expenses);
  const cashAdjustments = useAppStore((s) => s.cashAdjustments);
  const rateHistory = useAppStore((s) => s.rateHistory);

  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const deleteClient = useAppStore((s) => s.deleteClient);
  const deleteStockMovement = useAppStore((s) => s.deleteStockMovement);
  const deleteSmeltingLot = useAppStore((s) => s.deleteSmeltingLot);
  const deleteSupplyItem = useAppStore((s) => s.deleteSupplyItem);
  const deleteExpense = useAppStore((s) => s.deleteExpense);
  const deleteCashAdjustment = useAppStore((s) => s.deleteCashAdjustment);
  const deleteRateHistoryEntry = useAppStore((s) => s.deleteRateHistoryEntry);
  const clearAllAddedData = useAppStore((s) => s.clearAllAddedData);

  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');
  const canManageSync = hasPermission(role, 'canManageSyncAndBackup');

  const [activeCategory, setActiveCategory] = useState<DbCategory>('all');
  const [confirmRowKey, setConfirmRowKey] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const allRows = useMemo<DbRecordRow[]>(() => {
    const rows: DbRecordRow[] = [];

    for (const tx of transactions) {
      const parsedDate = Date.parse(tx.txDate);
      rows.push({
        key: `transactions:${tx.id}`,
        id: tx.id,
        category: 'transactions',
        categoryLabel: tx.type === 'buy' ? 'Achat' : 'Vente',
        title: `${tx.receiptNumber} · ${tx.clientName}`,
        subtitle: `${formatGrams(tx.grossWeightGrams)} · ${(
          tx.carat ?? (tx.purityThousandths / 1000) * 24
        ).toFixed(1)}K · ${new Date(tx.txDate).toLocaleDateString('fr-FR')}`,
        amountOrValue: formatXof(tx.totalXof),
        sortTs: Number.isFinite(parsedDate) ? parsedDate : tx.localUpdatedAt,
        onDelete: () => deleteTransaction(tx.id),
      });
    }

    for (const c of clients) {
      const kindLabel =
        c.kind === 'seller' ? 'Orpailleur' : c.kind === 'buyer' ? 'Acheteur' : 'Mixte';
      rows.push({
        key: `clients:${c.id}`,
        id: c.id,
        category: 'clients',
        categoryLabel: 'Client',
        title: c.name,
        subtitle: [kindLabel, c.phone, c.address].filter(Boolean).join(' · '),
        amountOrValue: c.balanceXof !== 0 ? formatXof(c.balanceXof) : 'Soldé',
        sortTs: c.localUpdatedAt,
        onDelete: () => deleteClient(c.id),
      });
    }

    for (const m of stockMovements) {
      rows.push({
        key: `stockMovements:${m.id}`,
        id: m.id,
        category: 'stockMovements',
        categoryLabel: "Stock d'or",
        title: m.reason || labelGoldForm(m.goldForm, lang),
        subtitle: `${labelGoldForm(m.goldForm, lang)} · ${new Date(
          m.localUpdatedAt
        ).toLocaleDateString('fr-FR')}`,
        amountOrValue: `${m.pureDeltaGrams >= 0 ? '+' : ''}${formatGrams(m.pureDeltaGrams)} pur`,
        sortTs: m.localUpdatedAt,
        onDelete: () => deleteStockMovement(m.id),
      });
    }

    for (const sup of supplyItems) {
      rows.push({
        key: `supplyItems:${sup.id}`,
        id: sup.id,
        category: 'supplyItems',
        categoryLabel: 'Matériel',
        title: sup.name,
        subtitle: labelSupplyCategory(sup.category, lang),
        amountOrValue: `${sup.quantity} ${sup.unit}`,
        sortTs: sup.localUpdatedAt,
        onDelete: () => deleteSupplyItem(sup.id),
      });
    }

    for (const e of expenses) {
      const parsedDate = Date.parse(e.expenseDate);
      rows.push({
        key: `expenses:${e.id}`,
        id: e.id,
        category: 'expenses',
        categoryLabel: 'Dépense',
        title: e.description,
        subtitle: e.expenseDate,
        amountOrValue: `-${formatXof(e.amountXof)}`,
        sortTs: Number.isFinite(parsedDate) ? parsedDate : e.localUpdatedAt,
        onDelete: () => deleteExpense(e.id),
      });
    }

    for (const ca of cashAdjustments) {
      const parsedDate = Date.parse(ca.entryDate);
      rows.push({
        key: `cashAdjustments:${ca.id}`,
        id: ca.id,
        category: 'cashAdjustments',
        categoryLabel: ca.type === 'deposit' ? 'Dépôt caisse' : 'Retrait caisse',
        title: ca.description,
        subtitle: ca.entryDate,
        amountOrValue: `${ca.type === 'deposit' ? '+' : '-'}${formatXof(ca.amountXof)}`,
        sortTs: Number.isFinite(parsedDate) ? parsedDate : ca.localUpdatedAt,
        onDelete: () => deleteCashAdjustment(ca.id),
      });
    }

    for (const r of rateHistory) {
      const parsedDate = Date.parse(r.recordedAt);
      const dateStr = Number.isNaN(parsedDate)
        ? r.recordedAt
        : new Date(parsedDate).toLocaleString('fr-FR', {
            dateStyle: 'short',
            timeStyle: 'short',
          });
      rows.push({
        key: `rateHistory:${r.id}`,
        id: r.id,
        category: 'rateHistory',
        categoryLabel: 'Tarif 24K',
        title: `Achat ${formatXof(r.buyPrice24kXof)} · Vente ${formatXof(r.sellPrice24kXof)}`,
        subtitle: dateStr,
        amountOrValue: '24K / g',
        sortTs: Number.isFinite(parsedDate) ? parsedDate : 0,
        onDelete: () => deleteRateHistoryEntry(r.id),
      });
    }

    for (const l of smeltingLots) {
      rows.push({
        key: `smeltingLots:${l.id}`,
        id: l.id,
        category: 'smeltingLots',
        categoryLabel: 'Fonte',
        title: `${l.lotNumber} · ${labelGoldForm(l.sourceForm, lang)} → ${labelGoldForm(l.targetForm, lang)}`,
        subtitle: l.status === 'completed' ? 'Terminée' : 'En cours',
        amountOrValue: `${formatGrams(l.grossInputGrams)} → ${l.outputGrossGrams ? formatGrams(l.outputGrossGrams) : '…'}`,
        sortTs: l.localUpdatedAt,
        onDelete: () => deleteSmeltingLot(l.id),
      });
    }

    return rows.sort((a, b) => b.sortTs - a.sortTs);
  }, [
    transactions,
    clients,
    stockMovements,
    smeltingLots,
    supplyItems,
    expenses,
    cashAdjustments,
    rateHistory,
    lang,
    deleteTransaction,
    deleteClient,
    deleteStockMovement,
    deleteSmeltingLot,
    deleteSupplyItem,
    deleteExpense,
    deleteCashAdjustment,
    deleteRateHistoryEntry,
  ]);

  const categories: { id: DbCategory; label: string; count: number }[] = [
    { id: 'all', label: 'Tout', count: allRows.length },
    { id: 'transactions', label: 'Opérations', count: transactions.length },
    { id: 'clients', label: 'Clients', count: clients.length },
    { id: 'stockMovements', label: "Stock d'or", count: stockMovements.length },
    { id: 'smeltingLots', label: 'Fontes', count: smeltingLots.length },
    { id: 'supplyItems', label: 'Matériel', count: supplyItems.length },
    { id: 'expenses', label: 'Dépenses', count: expenses.length },
    { id: 'cashAdjustments', label: 'Caisse', count: cashAdjustments.length },
    { id: 'rateHistory', label: 'Tarifs 24K', count: rateHistory.length },
  ];

  const visibleRows = useMemo(
    () =>
      activeCategory === 'all'
        ? allRows
        : allRows.filter((row) => row.category === activeCategory),
    [allRows, activeCategory]
  );

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white leading-tight">
              Base de données — Informations enregistrées ({allRows.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supprimez vos informations une par une (fonctionne aussi sans connexion).
            </p>
          </div>
        </div>

        {!canDeleteRecords ? (
          <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
            <Lock className="w-3.5 h-3.5" />
            {t(lang, 'roleElevatedRequired')}
          </span>
        ) : (
          canManageSync &&
          allRows.length > 0 &&
          (confirmClearAll ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearAllAddedData();
                  setConfirmClearAll(false);
                  setConfirmRowKey(null);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold whitespace-nowrap"
              >
                Confirmer tout effacer
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t(lang, 'cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="min-h-[36px] px-3 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Tout supprimer</span>
            </button>
          ))
        )}
      </div>

      {/* Category Filter Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setActiveCategory(cat.id);
              setConfirmRowKey(null);
            }}
            className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeCategory === cat.id
                ? 'bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-950 dark:border-amber-500 font-bold'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {cat.label} ({cat.count})
          </button>
        ))}
      </div>

      {/* Individual Records List */}
      {visibleRows.length === 0 ? (
        <p className="py-5 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Aucune information enregistrée dans cette catégorie.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
          {visibleRows.map((row) => (
            <div
              key={row.key}
              className="py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                    {row.categoryLabel}
                  </span>
                  <p className="font-semibold text-slate-950 dark:text-white truncate">
                    {row.title}
                  </p>
                </div>
                {row.subtitle && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {row.subtitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  {row.amountOrValue}
                </span>
                {canDeleteRecords &&
                  (confirmRowKey === row.key ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          row.onDelete();
                          setConfirmRowKey(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold whitespace-nowrap"
                      >
                        {t(lang, 'confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRowKey(null)}
                        className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        {t(lang, 'cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRowKey(row.key)}
                      aria-label={`${t(lang, 'deleteLabel')} ${row.title}`}
                      className="min-h-[34px] px-2.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t(lang, 'deleteLabel')}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
