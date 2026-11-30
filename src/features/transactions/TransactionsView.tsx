import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  FileDown,
  Pencil,
  Plus,
  Printer,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldTransaction, TransactionType } from '../../types/domain';
import { getLocalDateKey } from '../../utils/financeMath';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../../utils/i18n';
import {
  buildWhatsappShareUrl,
  exportTransactionsCsv,
  generateReceiptPdf,
} from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';

export function TransactionsView({
  mode,
  embedded = false,
}: {
  mode: TransactionType;
  embedded?: boolean;
}) {
  const transactions = useAppStore((s) => s.transactions);
  const clients = useAppStore((s) => s.clients);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const canEditOrCancelTx = hasPermission(role, 'canEditOrCancelTx');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');
  const lang = useAppStore((s) => s.profile.preferredLang);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);
  const setEditingTransaction = useAppStore((s) => s.setEditingTransaction);
  const cancelTransaction = useAppStore((s) => s.cancelTransaction);
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const recordTransactionPayment = useAppStore((s) => s.recordTransactionPayment);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);

  const findClientForTx = (tx: GoldTransaction) =>
    clients.find(
      (c) =>
        (tx.clientId && c.id === tx.clientId) ||
        c.name.trim().toLowerCase() === tx.clientName.trim().toLowerCase()
    ) ?? null;

  const [statusFilter, setStatusFilter] = useState<'all' | 'settled' | 'unpaid' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState<GoldTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isBuy = mode === 'buy';
  const todayKey = getLocalDateKey();
  const modeTransactions = transactions.filter((tx) => tx.type === mode);
  const activeModeTx = modeTransactions.filter((tx) => tx.status === 'active');

  const todayTotalXof = activeModeTx
    .filter((tx) => getLocalDateKey(tx.txDate) === todayKey)
    .reduce((sum, tx) => sum + tx.totalXof, 0);
  const totalModeXof = activeModeTx.reduce((sum, tx) => sum + tx.totalXof, 0);
  const totalModePureGrams = activeModeTx.reduce((sum, tx) => sum + tx.netPureWeightGrams, 0);
  const totalUnpaidXof = activeModeTx.reduce((sum, tx) => sum + tx.remainingXof, 0);

  const filtered = modeTransactions.filter((tx) => {
    if (statusFilter === 'settled' && (tx.status !== 'active' || tx.remainingXof > 0)) return false;
    if (statusFilter === 'unpaid' && (tx.status !== 'active' || tx.remainingXof <= 0)) return false;
    if (statusFilter === 'cancelled' && tx.status !== 'cancelled') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        tx.clientName.toLowerCase().includes(q) ||
        tx.receiptNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCancel = (txId: string) => {
    if (!cancelReason.trim()) return;
    cancelTransaction(txId, cancelReason.trim());
    setCancelReason('');
    setSelectedTx(null);
  };

  const handleAddPayment = (txId: string, amountOverride?: number) => {
    const val = amountOverride ?? Number.parseFloat(payAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    recordTransactionPayment(txId, val);
    setPayAmount('');
    setSelectedTx(null);
  };

  return (
    <div className="space-y-1.5">
      {/* Compact Daily Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
            {isBuy ? t(lang, 'todayPurchases') : t(lang, 'todaySales')}
          </p>
          <p
            className={`text-sm font-bold font-mono tabular-nums mt-0.5 leading-tight ${
              isBuy ? 'text-amber-800 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatXof(todayTotalXof)}
          </p>
        </div>
        <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
            {isBuy ? 'Total achats' : 'Total ventes'} · {activeModeTx.length} op. ({formatGrams(totalModePureGrams)} pur)
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-0.5 leading-tight">
            {formatXof(totalModeXof)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex sm:block items-center justify-between">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
            {t(lang, 'remainingToSettle')}
          </p>
          <p
            className={`text-sm font-bold font-mono tabular-nums sm:mt-0.5 leading-tight ${
              totalUnpaidXof > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-slate-950 dark:text-white'
            }`}
          >
            {formatXof(totalUnpaidXof)}
          </p>
        </div>
      </div>

      {/* Clean Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
          {(
            [
              ['all', 'Toutes'],
              ['settled', 'Soldées'],
              ['unpaid', 'À solder'],
              ['cancelled', 'Annulées'],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`flex-1 sm:flex-initial min-h-[30px] px-2 sm:px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === tab
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <div className="relative flex-1 min-w-0 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reçu ou client..."
              className="w-full min-h-[34px] pl-8 pr-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-950 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => exportTransactionsCsv(filtered, [], shop.name)}
            className="min-h-[34px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            CSV
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={() => setNewTransactionModalOpen(true, mode)}
              className={`min-h-[34px] px-2.5 rounded-xl font-bold text-xs flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isBuy
                  ? 'bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950'
                  : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBuy ? t(lang, 'newPurchase') : t(lang, 'newSale')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-3 text-center space-y-1.5">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {isBuy ? 'Aucun achat enregistré.' : 'Aucune vente enregistrée.'}
            </p>
            {!embedded && (
              <button
                type="button"
                onClick={() => setNewTransactionModalOpen(true, mode)}
                className="min-h-[34px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold"
              >
                {isBuy ? 'Enregistrer un premier achat' : 'Enregistrer une première vente'}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (Easy thumb scanning in daylight) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((tx) => (
                <div
                  key={tx.id}
                  className={`p-2 space-y-1 ${
                    tx.status === 'cancelled' ? 'opacity-55 line-through' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="font-bold text-xs sm:text-sm text-slate-950 dark:text-white truncate leading-tight">
                        {tx.clientName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        <span
                          className={`font-bold ${
                            tx.type === 'buy'
                              ? 'text-amber-800 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {tx.type === 'buy' ? 'Achat' : 'Vente'}
                        </span>{' '}
                        · {tx.receiptNumber} · {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-xs sm:text-sm text-slate-950 dark:text-white tabular-nums leading-tight">
                        {formatXof(tx.totalXof)}
                      </p>
                      {tx.remainingXof > 0 ? (
                        <p className="text-[11px] font-mono font-bold text-red-700 dark:text-red-400 tabular-nums leading-tight">
                          Reste {formatXof(tx.remainingXof)}
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 leading-tight">
                          Soldé
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums truncate">
                      {formatGrams(tx.grossWeightGrams)} ·{' '}
                      {(tx.carat ?? (tx.purityThousandths / 1000) * 24).toFixed(1)}K ·{' '}
                      {labelGoldForm(tx.goldForm, lang)}
                    </p>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerDirectPrint(tx)}
                        aria-label="Imprimer facture"
                        title="Imprimer directement"
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => generateReceiptPdf(tx, shop, lang, 'a4', findClientForTx(tx))}
                        aria-label="Reçu PDF"
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={buildWhatsappShareUrl(tx, shop)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Partager WhatsApp"
                        className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </a>
                      {canEditOrCancelTx && tx.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => setEditingTransaction(tx)}
                          aria-label={t(lang, 'edit')}
                          title={t(lang, 'edit')}
                          className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setSelectedTx(tx);
                        }}
                        className="min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Détails
                      </button>
                      {canDeleteRecords &&
                        (confirmDeleteId === tx.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              deleteTransaction(tx.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[30px] px-2 rounded-lg bg-red-700 text-white text-xs font-bold"
                          >
                            Confirmer
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label="Supprimer opération"
                            title="Supprimer"
                            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Clean Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-400">
                    <th className="py-1.5 px-2 text-left font-semibold">Reçu · Date</th>
                    <th className="py-1.5 px-2 text-left font-semibold">
                      {isBuy ? 'Orpailleur / Vendeur' : 'Acheteur / Client'}
                    </th>
                    <th className="py-1.5 px-2 text-left font-semibold">Nature</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Poids · Carat</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Total</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Reste</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((tx) => {
                    const caratVal = tx.carat ?? (tx.purityThousandths / 1000) * 24;
                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          tx.status === 'cancelled' ? 'opacity-55 line-through' : ''
                        }`}
                      >
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <p className="font-mono font-bold text-slate-950 dark:text-white leading-tight">
                            {tx.receiptNumber}
                          </p>
                          <p className="text-[11px] text-slate-500 leading-tight">
                            {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-1.5 px-2">
                          <p className="font-semibold text-slate-900 dark:text-white leading-tight">
                            {tx.clientName}
                          </p>
                          <p className="text-[11px] text-slate-500 leading-tight">
                            {labelPaymentMethod(tx.paymentMethod, lang)} · {tx.createdByName}
                          </p>
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <span
                            className={`text-xs font-bold ${
                              tx.type === 'buy'
                                ? 'text-amber-800 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {tx.type === 'buy' ? 'Achat' : 'Vente'}
                          </span>
                          <span className="text-xs text-slate-500">
                            {' '}
                            · {labelGoldForm(tx.goldForm, lang)}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatGrams(tx.grossWeightGrams)}
                          </span>
                          <span className="text-xs text-amber-800 dark:text-amber-400 font-bold ml-1">
                            {caratVal.toFixed(1)}K
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold tabular-nums text-slate-950 dark:text-white whitespace-nowrap">
                          {formatXof(tx.totalXof)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {tx.remainingXof > 0 ? (
                            <span className="font-bold text-red-700 dark:text-red-400">
                              {formatXof(tx.remainingXof)}
                            </span>
                          ) : (
                            <span className="text-xs font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                              Soldé
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => triggerDirectPrint(tx)}
                              title="Imprimer directement"
                              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => generateReceiptPdf(tx, shop, lang, 'a4', findClientForTx(tx))}
                              title="Télécharger PDF"
                              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={buildWhatsappShareUrl(tx, shop)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Partager WhatsApp"
                              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-400"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </a>
                            {canEditOrCancelTx && tx.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => setEditingTransaction(tx)}
                                title={t(lang, 'edit')}
                                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setSelectedTx(tx);
                              }}
                              className="min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ml-0.5"
                            >
                              Détails
                            </button>
                            {canDeleteRecords &&
                              (confirmDeleteId === tx.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteTransaction(tx.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="min-h-[30px] px-2 rounded-lg bg-red-700 text-white text-xs font-bold"
                                >
                                  Confirmer
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(tx.id)}
                                  title="Supprimer l'opération"
                                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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
          </>
        )}
      </div>

      {/* Detail / Payment / Cancel Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-3">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-2.5 sm:p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 space-y-1.5 max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
                {selectedTx.receiptNumber} · {selectedTx.clientName}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="min-h-[30px] px-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-900 shrink-0"
              >
                Fermer
              </button>
            </div>

            {selectedTx.photoDataUrl && (
              <img
                src={selectedTx.photoDataUrl}
                alt={`Pièce jointe ${selectedTx.receiptNumber}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-40 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
              />
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              <div className="py-1 flex justify-between">
                <span className="text-slate-500">Basse 24K</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatXof(selectedTx.unitPriceXof)} / g
                </span>
              </div>
              <div className="py-1 flex justify-between">
                <span className="text-slate-500">Poids · Carat</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatGrams(selectedTx.grossWeightGrams)} ·{' '}
                  {(selectedTx.carat ?? (selectedTx.purityThousandths / 1000) * 24).toFixed(1)}K
                </span>
              </div>
              {selectedTx.waterWeightGrams && selectedTx.waterWeightGrams > 0 && (
                <div className="py-1 flex justify-between">
                  <span className="text-slate-500">Eaux · Densité</span>
                  <span className="font-mono font-semibold text-slate-950 dark:text-white">
                    {selectedTx.waterWeightGrams.toFixed(2)} g ·{' '}
                    {selectedTx.density ? selectedTx.density.toFixed(4) : '—'}
                  </span>
                </div>
              )}
              <div className="py-1 flex justify-between">
                <span className="text-slate-500">Total / Payé / Reste</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatXof(selectedTx.totalXof)} / {formatXof(selectedTx.paidXof)} /{' '}
                  {formatXof(selectedTx.remainingXof)}
                </span>
              </div>
              {selectedTx.notes && (
                <div className="py-1">
                  <span className="text-slate-500 block text-xs">Notes</span>
                  <p className="text-slate-800 dark:text-slate-200">{selectedTx.notes}</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => generateReceiptPdf(selectedTx, shop, lang, 'a4', findClientForTx(selectedTx))}
                className="min-h-[34px] rounded-lg bg-slate-950 dark:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1"
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => triggerDirectPrint(selectedTx, 'a4')}
                className="min-h-[34px] rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-semibold text-xs flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                {t(lang, 'printA4')}
              </button>
              <button
                type="button"
                onClick={() => triggerDirectPrint(selectedTx, 'thermal')}
                className="min-h-[34px] rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 font-semibold text-xs flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                {t(lang, 'printThermal')}
              </button>
              {canEditOrCancelTx && selectedTx.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedTx;
                    setSelectedTx(null);
                    setEditingTransaction(target);
                  }}
                  className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs flex items-center justify-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t(lang, 'edit')}
                </button>
              )}
            </div>

            {selectedTx.status === 'active' && selectedTx.remainingXof > 0 && (
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Régler le reste ({formatXof(selectedTx.remainingXof)})
                  </label>
                  <button
                    type="button"
                    onClick={() => handleAddPayment(selectedTx.id, selectedTx.remainingXof)}
                    className="text-xs font-bold text-emerald-700 dark:text-emerald-400 underline"
                  >
                    Tout solder maintenant
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="1"
                    max={selectedTx.remainingXof}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Montant FCFA"
                    className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddPayment(selectedTx.id)}
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Encaisser
                  </button>
                </div>
              </div>
            )}

            {canEditOrCancelTx && selectedTx.status === 'active' && (
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <label className="block text-xs font-semibold text-amber-800 dark:text-amber-400">
                  Annuler l&apos;opération (trace barrée)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Motif d'annulation..."
                    className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleCancel(selectedTx.id)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Annuler
                  </button>
                </div>
              </div>
            )}

            {canDeleteRecords && (
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Supprime l&apos;opération et ajuste le stock.
                </span>
                {confirmDeleteId === selectedTx.id ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Garder
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteTransaction(selectedTx.id);
                        setConfirmDeleteId(null);
                        setSelectedTx(null);
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Confirmer
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedTx.id)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
