import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileDown,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { QrScannerModal } from '../../components/QrScannerModal';
import { TransactionDetailModal } from '../../components/TransactionDetailModal';
import { useAppStore } from '../../store/useAppStore';
import type { GoldTransaction } from '../../types/domain';
import { getLocalDateKey } from '../../utils/financeMath';
import { formatCurrency, formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../../utils/i18n';
import {
  buildWhatsappShareUrl,
  generateReceiptPdf,
} from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';

type TypeFilter = 'all' | 'sell' | 'buy';
type StatusFilter = 'all' | 'settled' | 'unpaid' | 'cancelled';

export function HistoryView() {
  const transactions = useAppStore((s) => s.transactions);
  const clients = useAppStore((s) => s.clients);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const isOnline = useAppStore((s) => s.isOnline);
  const canEditOrCancelTx = hasPermission(role, 'canEditOrCancelTx');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');
  const canSettleClients = hasPermission(role, 'canSettleClients');
  const lang = useAppStore((s) => s.profile.preferredLang);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);
  const setEditingTransaction = useAppStore((s) => s.setEditingTransaction);
  const cancelTransaction = useAppStore((s) => s.cancelTransaction);
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const deleteTransactionsBulk = useAppStore((s) => s.deleteTransactionsBulk);
  const recordTransactionPayment = useAppStore((s) => s.recordTransactionPayment);

  const findClientForTx = (tx: GoldTransaction) =>
    clients.find(
      (c) =>
        (tx.clientId && c.id === tx.clientId) ||
        c.name.trim().toLowerCase() === tx.clientName.trim().toLowerCase()
    ) ?? null;

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);

  const [selectedTx, setSelectedTx] = useState<GoldTransaction | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [offlineShareNotice, setOfflineShareNotice] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const offlineNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (offlineNoticeTimerRef.current) clearTimeout(offlineNoticeTimerRef.current);
    };
  }, []);

  const activeSelectedTx = selectedTx
    ? transactions.find((tx) => tx.id === selectedTx.id) ?? null
    : null;

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const timeDiff = new Date(b.txDate).getTime() - new Date(a.txDate).getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.localUpdatedAt - a.localUpdatedAt;
    });
  }, [transactions]);

  const filtered = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const q = rawQ.startsWith('sanugold|') ? (rawQ.split('|')[1]?.trim() || rawQ) : rawQ;
    return sortedTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter === 'settled' && (tx.status !== 'active' || tx.remainingXof > 0)) {
        return false;
      }
      if (statusFilter === 'unpaid' && (tx.status !== 'active' || tx.remainingXof <= 0)) {
        return false;
      }
      if (statusFilter === 'cancelled' && tx.status !== 'cancelled') return false;

      const txDay = getLocalDateKey(tx.txDate);
      if (dateFrom && txDay < dateFrom) return false;
      if (dateTo && txDay > dateTo) return false;

      if (q) {
        const matchReceipt = tx.receiptNumber.toLowerCase().includes(q);
        const matchClient = tx.clientName.toLowerCase().includes(q);
        const matchOperator = tx.createdByName.toLowerCase().includes(q);
        const matchForm = labelGoldForm(tx.goldForm, lang).toLowerCase().includes(q);
        if (!matchReceipt && !matchClient && !matchOperator && !matchForm) return false;
      }

      return true;
    });
  }, [sortedTransactions, typeFilter, statusFilter, dateFrom, dateTo, search, lang]);

  const stats = useMemo(() => {
    const activeFiltered = filtered.filter((tx) => tx.status === 'active');
    let totalSalesXof = 0;
    let totalBuysXof = 0;
    let totalUnpaidXof = 0;
    for (const tx of activeFiltered) {
      if (tx.type === 'sell') totalSalesXof += tx.totalXof;
      else totalBuysXof += tx.totalXof;
      totalUnpaidXof += tx.remainingXof;
    }
    return {
      count: filtered.length,
      totalSalesXof,
      totalBuysXof,
      totalUnpaidXof,
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRows = filtered.slice(startIndex, startIndex + pageSize);

  const hasExtraFilters = statusFilter !== 'all' || dateFrom !== '' || dateTo !== '';
  const hasActiveFilters = typeFilter !== 'all' || search.trim() !== '' || hasExtraFilters;

  const resetFilters = () => {
    setTypeFilter('all');
    setStatusFilter('all');
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const items: (number | 'ellipsis')[] = [1];
    const left = Math.max(2, currentPage - 1);
    const right = Math.min(totalPages - 1, currentPage + 1);
    if (left > 2) items.push('ellipsis');
    for (let i = left; i <= right; i += 1) items.push(i);
    if (right < totalPages - 1) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [totalPages, currentPage]);

  const handleWhatsappShareClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tx: GoldTransaction
  ) => {
    if (!isOnline) {
      e.preventDefault();
      const summary = `${tx.receiptNumber} · ${tx.clientName} · ${formatXof(tx.totalXof)} (${
        tx.remainingXof > 0 ? `Reste ${formatXof(tx.remainingXof)}` : 'Soldé'
      })`;
      void navigator.clipboard?.writeText(summary).catch(() => undefined);
      setOfflineShareNotice(
        `Hors ligne : résumé du reçu ${tx.receiptNumber} copié pour partage ultérieur.`
      );
      if (offlineNoticeTimerRef.current) clearTimeout(offlineNoticeTimerRef.current);
      offlineNoticeTimerRef.current = setTimeout(() => setOfflineShareNotice(null), 4000);
    }
  };

  return (
    <div className="space-y-3">
      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          style={{ '--sg-stagger': 0 } as React.CSSProperties}
          className="animate-stagger-item card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Opérations affichées
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-0.5">
            {stats.count}
          </p>
        </div>
        <div
          style={{ '--sg-stagger': 1 } as React.CSSProperties}
          className="animate-stagger-item card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total ventes
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {formatXof(stats.totalSalesXof)}
          </p>
        </div>
        <div
          style={{ '--sg-stagger': 2 } as React.CSSProperties}
          className="animate-stagger-item card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total achats
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-800 dark:text-amber-400 mt-0.5">
            {formatXof(stats.totalBuysXof)}
          </p>
        </div>
        <div
          style={{ '--sg-stagger': 3 } as React.CSSProperties}
          className="animate-stagger-item card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'remainingToSettle')}
          </p>
          <p
            className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
              stats.totalUnpaidXof > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-slate-950 dark:text-white'
            }`}
          >
            {formatXof(stats.totalUnpaidXof)}
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Client, N° reçu ou scan code QR..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-950 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20"
            />
          </div>

          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            className="min-h-[42px] px-3 rounded-xl border border-indigo-200 dark:border-amber-400/40 bg-indigo-50/70 dark:bg-amber-400/10 text-indigo-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-indigo-100 dark:hover:bg-amber-400/20 transition-colors"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'qrScanBtn')}</span>
          </button>

          {/* Primary Type Filter + More Filters + Export */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  ['all', t(lang, 'allTypes')],
                  ['sell', t(lang, 'salesLabel')],
                  ['buy', t(lang, 'purchasesLabel')],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab);
                    setPage(1);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    typeFilter === tab
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreFilters(!showMoreFilters)}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                hasExtraFilters || showMoreFilters
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 dark:border-amber-400 text-indigo-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtres</span>
              {showMoreFilters ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'resetFilters')}</span>
              </button>
            )}

            {canDeleteRecords && filtered.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(true)}
                className="min-h-[38px] px-3 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-1.5 whitespace-nowrap hover:bg-red-100 dark:hover:bg-red-950/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {hasActiveFilters
                    ? `Supprimer (${filtered.length})`
                    : "Vider l'historique"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Extra Filters (Status + Date Range) */}
        {(showMoreFilters || hasExtraFilters) && (
          <div className="animate-page-enter pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
            <div className="lg:col-span-6 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', t(lang, 'allStatuses')],
                  ['settled', t(lang, 'settledPlural')],
                  ['unpaid', t(lang, 'unpaidFilter')],
                  ['cancelled', t(lang, 'cancelledPlural')],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab);
                    setPage(1);
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    statusFilter === tab
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="lg:col-span-3 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                Du
              </span>
              <input
                type="date"
                aria-label="Date de début"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono text-slate-950 dark:text-white"
              />
            </div>

            <div className="lg:col-span-3 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                Au
              </span>
              <input
                type="date"
                aria-label="Date de fin"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono text-slate-950 dark:text-white"
              />
            </div>
          </div>
        )}
      </div>

      {offlineShareNotice && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
          {offlineShareNotice}
        </div>
      )}

      {/* Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {transactions.length === 0
                ? 'Aucune opération enregistrée pour le moment.'
                : 'Aucune opération ne correspond à votre recherche.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-sm font-semibold whitespace-nowrap transition-colors"
              >
                Afficher tout l&apos;historique
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedRows.map((tx, idx) => {
                const caratVal = tx.carat ?? (tx.purityThousandths / 1000) * 24;
                return (
                  <div
                    key={tx.id}
                    style={{ '--sg-stagger': Math.min(idx, 7) } as React.CSSProperties}
                    className={`animate-stagger-item p-3.5 space-y-2.5 ${
                      tx.status === 'cancelled' ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`font-bold text-sm text-slate-950 dark:text-white truncate ${
                            tx.status === 'cancelled' ? 'line-through' : ''
                          }`}
                        >
                          {tx.clientName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span
                            className={`font-bold ${
                              tx.type === 'buy'
                                ? 'text-amber-800 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {tx.type === 'buy' ? 'Achat' : 'Vente'}
                          </span>
                          {' · '}
                          <span className="font-mono">{tx.receiptNumber}</span>
                          {' · '}
                          <span className="tabular-nums">
                            {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                          </span>
                          {tx.status === 'cancelled' && (
                            <span className="text-red-700 dark:text-red-400 font-semibold">
                              {' · '}Annulée
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono font-bold text-sm text-slate-950 dark:text-white tabular-nums ${
                            tx.status === 'cancelled' ? 'line-through' : ''
                          }`}
                        >
                          {formatXof(tx.totalXof)}
                        </p>
                        {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            ({formatCurrency(tx.originalTotalAmount, tx.currency)})
                          </p>
                        )}
                        {tx.status === 'cancelled' ? (
                          <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                            Annulée
                          </p>
                        ) : tx.remainingXof > 0 ? (
                          <p className="text-xs font-mono font-bold text-red-700 dark:text-red-400 tabular-nums">
                            Reste {formatXof(tx.remainingXof)}
                          </p>
                        ) : (
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Soldé
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums truncate">
                        {formatGrams(tx.grossWeightGrams)} · {caratVal.toFixed(1)}K ·{' '}
                        {labelGoldForm(tx.goldForm, lang)}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => triggerDirectPrint(tx)}
                          className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-all active:scale-[0.96]"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{t(lang, 'reprint')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => generateReceiptPdf(tx, shop, lang, 'a4', findClientForTx(tx))}
                          aria-label={t(lang, 'exportPdf')}
                          title={t(lang, 'exportPdf')}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap ${
                            tx.status === 'active' && tx.remainingXof > 0 && canSettleClients
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {tx.status === 'active' && tx.remainingXof > 0 && canSettleClients
                            ? 'Régler'
                            : t(lang, 'details')}
                        </button>
                        {canDeleteRecords &&
                          (confirmRowDeleteId === tx.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTransaction(tx.id);
                                  setConfirmRowDeleteId(null);
                                }}
                                className="min-h-[38px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold whitespace-nowrap"
                              >
                                {t(lang, 'confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRowDeleteId(null)}
                                className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                              >
                                {t(lang, 'cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRowDeleteId(tx.id)}
                              aria-label={t(lang, 'deleteLabel')}
                              title={t(lang, 'deleteLabel')}
                              className="min-h-[38px] px-2.5 flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{t(lang, 'deleteLabel')}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Clean Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-400">
                    <th className="py-2 px-3 text-left font-semibold">Reçu · Date</th>
                    <th className="py-2 px-3 text-left font-semibold">Type · Nature</th>
                    <th className="py-2 px-3 text-left font-semibold">Client / Vendeur</th>
                    <th className="py-2 px-3 text-right font-semibold">Poids · Carat</th>
                    <th className="py-2 px-3 text-right font-semibold">Total</th>
                    <th className="py-2 px-3 text-right font-semibold">Statut</th>
                    <th className="py-2 px-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedRows.map((tx, idx) => {
                    const caratVal = tx.carat ?? (tx.purityThousandths / 1000) * 24;
                    return (
                      <tr
                        key={tx.id}
                        style={{ '--sg-stagger': Math.min(idx, 7) } as React.CSSProperties}
                        className={`animate-stagger-item transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          tx.status === 'cancelled' ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="py-2 px-3 whitespace-nowrap">
                          <p
                            className={`font-mono font-bold text-slate-950 dark:text-white leading-tight ${
                              tx.status === 'cancelled' ? 'line-through' : ''
                            }`}
                          >
                            {tx.receiptNumber}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {new Date(tx.txDate).toLocaleString('fr-FR', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </p>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-bold ${
                              tx.type === 'buy'
                                ? 'text-amber-800 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {tx.type === 'buy' ? 'Achat' : 'Vente'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {' · '}
                            {labelGoldForm(tx.goldForm, lang)}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <p
                            className={`font-semibold text-slate-900 dark:text-white leading-tight ${
                              tx.status === 'cancelled' ? 'line-through' : ''
                            }`}
                          >
                            {tx.clientName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {labelPaymentMethod(tx.paymentMethod, lang)} · {tx.createdByName}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatGrams(tx.grossWeightGrams)}
                          </span>
                          <span className="text-xs text-amber-800 dark:text-amber-400 font-bold ml-1.5">
                            {caratVal.toFixed(1)}K
                          </span>
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-950 dark:text-white whitespace-nowrap ${
                            tx.status === 'cancelled' ? 'line-through' : ''
                          }`}
                        >
                          {formatXof(tx.totalXof)}
                          {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
                            <span className="block text-[11px] font-normal text-slate-500">
                              {formatCurrency(tx.originalTotalAmount, tx.currency)}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {tx.status === 'cancelled' ? (
                            <span className="text-xs font-sans font-semibold text-red-700 dark:text-red-400">
                              Annulée
                            </span>
                          ) : tx.remainingXof > 0 ? (
                            <span className="font-bold text-red-700 dark:text-red-400">
                              Reste {formatXof(tx.remainingXof)}
                            </span>
                          ) : (
                            <span className="text-xs font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                              Soldé
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => triggerDirectPrint(tx)}
                              title="Réimprimer la facture en un clic"
                              className="min-h-[34px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shadow-xs transition-all active:scale-[0.96]"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{t(lang, 'reprint')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => generateReceiptPdf(tx, shop, lang, 'a4', findClientForTx(tx))}
                              title={t(lang, 'exportPdf')}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                            >
                              <FileDown className="w-4 h-4" />
                            </button>
                            <a
                              href={buildWhatsappShareUrl(tx, shop)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => handleWhatsappShareClick(e, tx)}
                              title={t(lang, 'shareWhatsapp')}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-400"
                            >
                              <Share2 className="w-4 h-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setSelectedTx(tx)}
                              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                                tx.status === 'active' && tx.remainingXof > 0 && canSettleClients
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs'
                                  : 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {tx.status === 'active' && tx.remainingXof > 0 && canSettleClients
                                ? 'Régler'
                                : t(lang, 'details')}
                            </button>
                            {canDeleteRecords &&
                              (confirmRowDeleteId === tx.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteTransaction(tx.id);
                                      setConfirmRowDeleteId(null);
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold whitespace-nowrap"
                                  >
                                    {t(lang, 'confirm')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRowDeleteId(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                                  >
                                    {t(lang, 'cancel')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRowDeleteId(tx.id)}
                                  aria-label={t(lang, 'deleteLabel')}
                                  title={t(lang, 'deleteLabel')}
                                  className="min-h-[34px] px-2.5 flex items-center justify-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'deleteLabel')}</span>
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 tabular-nums">
                <span>
                  {startIndex + 1}–{Math.min(startIndex + pageSize, filtered.length)} sur{' '}
                  {filtered.length}
                </span>
                <span aria-hidden="true">·</span>
                <label className="inline-flex items-center gap-1.5">
                  <span>{t(lang, 'rowsLabel')}</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-white"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">{t(lang, 'previousPage')}</span>
                </button>

                <div className="flex items-center gap-1">
                  {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-slate-400 select-none"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPage(item)}
                        className={`min-h-[34px] min-w-[34px] px-2 rounded-lg text-xs font-mono font-bold tabular-nums transition-colors ${
                          item === currentPage
                            ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
                >
                  <span className="hidden sm:inline">{t(lang, 'nextPage')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Transaction Detail Modal */}
      {activeSelectedTx && (
        <TransactionDetailModal
          tx={activeSelectedTx}
          matchedClient={findClientForTx(activeSelectedTx)}
          shop={shop}
          lang={lang}
          isOnline={isOnline}
          canEditOrCancelTx={canEditOrCancelTx}
          canDeleteRecords={canDeleteRecords}
          canSettleClients={canSettleClients}
          onClose={() => setSelectedTx(null)}
          onTriggerPrint={(tx, fmt) => triggerDirectPrint(tx, fmt)}
          onEdit={(tx) => setEditingTransaction(tx)}
          onAddPayment={(txId, amt) => recordTransactionPayment(txId, amt)}
          onCancelTransaction={(txId, reason) => cancelTransaction(txId, reason)}
          onDeleteTransaction={(txId) => deleteTransaction(txId)}
          onWhatsappOfflineShare={handleWhatsappShareClick}
          onPreviewPhoto={(url) => setPhotoPreviewUrl(url)}
        />
      )}
      {/* Bulk Delete History Confirmation Modal */}
      {showBulkDeleteConfirm && canDeleteRecords && (
        <div className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              {hasActiveFilters
                ? `Supprimer ${filtered.length} opération(s) affichée(s) ?`
                : "Vider tout l'historique des opérations ?"}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Cette action supprimera définitivement{' '}
              <strong className="text-slate-950 dark:text-white">{filtered.length}</strong>{' '}
              opération{filtered.length > 1 ? 's' : ''} et ajustera le stock d&apos;or ainsi que les
              soldes clients associés.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTransactionsBulk(filtered.map((tx) => tx.id));
                  setShowBulkDeleteConfirm(false);
                  setSelectedTx(null);
                  setPage(1);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t(lang, 'confirm')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full-size Photo Lightbox */}
      {photoPreviewUrl && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPhotoPreviewUrl(null)}
        >
          <div
            className="animate-modal-panel relative max-w-3xl max-h-[88dvh] flex flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPhotoPreviewUrl(null)}
              className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5"
              aria-label="Fermer l'image"
            >
              <X className="w-4 h-4" />
              <span>{t(lang, 'close')}</span>
            </button>
            <img
              src={photoPreviewUrl}
              alt="Photo du lot"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[80dvh] rounded-2xl object-contain border border-white/20 bg-slate-900"
            />
          </div>
        </div>
      )}
      <QrScannerModal
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        transactions={transactions}
        lang={lang}
        onSelectTransaction={(tx) => setSelectedTx(tx)}
      />
    </div>
  );
}
