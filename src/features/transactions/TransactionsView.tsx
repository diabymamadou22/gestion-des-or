import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  FileDown,
  Plus,
  Printer,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldTransaction, TransactionType } from '../../types/domain';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { labelGoldForm, labelPaymentMethod } from '../../utils/i18n';
import {
  buildWhatsappShareUrl,
  exportTransactionsCsv,
  generateReceiptPdf,
} from '../../utils/pdfExport';

export function TransactionsView() {
  const transactions = useAppStore((s) => s.transactions);
  const expenses = useAppStore((s) => s.expenses);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);
  const cancelTransaction = useAppStore((s) => s.cancelTransaction);
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const recordTransactionPayment = useAppStore((s) => s.recordTransactionPayment);
  const triggerDirectPrint = useAppStore((s) => s.triggerDirectPrint);

  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState<GoldTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayKey = new Date().toISOString().slice(0, 10);
  const activeTx = transactions.filter((tx) => tx.status === 'active');
  const todayBuysXof = activeTx
    .filter((tx) => tx.type === 'buy' && tx.txDate.slice(0, 10) === todayKey)
    .reduce((sum, tx) => sum + tx.totalXof, 0);
  const todaySellsXof = activeTx
    .filter((tx) => tx.type === 'sell' && tx.txDate.slice(0, 10) === todayKey)
    .reduce((sum, tx) => sum + tx.totalXof, 0);
  const totalUnpaidXof = activeTx.reduce((sum, tx) => sum + tx.remainingXof, 0);

  const filtered = transactions.filter((tx) => {
    if (filterType !== 'all' && tx.type !== filterType) return false;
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
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Daily Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
        <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Achats du jour
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-800 dark:text-amber-400 mt-0.5">
            {formatXof(todayBuysXof)}
          </p>
        </div>
        <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Ventes du jour
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {formatXof(todaySellsXof)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex sm:block items-center justify-between">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Reste à régler
          </p>
          <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-950 dark:text-white sm:mt-0.5">
            {formatXof(totalUnpaidXof)}
          </p>
        </div>
      </div>

      {/* Clean Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
          {(['all', 'buy', 'sell'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterType(tab)}
              className={`flex-1 sm:flex-initial min-h-[36px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filterType === tab
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab === 'all' ? 'Tout' : tab === 'buy' ? 'Achats' : 'Ventes'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="relative flex-1 min-w-0 sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reçu ou client..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-950 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => exportTransactionsCsv(transactions, expenses, shop.name)}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => setNewTransactionModalOpen(true)}
            className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle</span>
          </button>
        </div>
      </div>

      {/* Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6 sm:p-8 text-center space-y-2.5">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucune opération enregistrée pour le moment.
            </p>
            <button
              type="button"
              onClick={() => setNewTransactionModalOpen(true)}
              className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-sm font-semibold"
            >
              Enregistrer une première opération
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List (Easy thumb scanning in daylight) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((tx) => (
                <div
                  key={tx.id}
                  className={`p-3 space-y-2 ${
                    tx.status === 'cancelled' ? 'opacity-55 line-through' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-950 dark:text-white">
                        {tx.clientName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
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
                    <div className="text-right">
                      <p className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                        {formatXof(tx.totalXof)}
                      </p>
                      {tx.remainingXof > 0 ? (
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

                  <div className="space-y-2">
                    <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatGrams(tx.grossWeightGrams)} ·{' '}
                      {(tx.carat ?? (tx.purityThousandths / 1000) * 24).toFixed(1)}K ·{' '}
                      {labelGoldForm(tx.goldForm, lang)}
                    </p>
                    <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => triggerDirectPrint(tx)}
                        aria-label="Imprimer facture"
                        title="Imprimer directement"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => generateReceiptPdf(tx, shop, lang)}
                        aria-label="Reçu PDF"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <FileDown className="w-4 h-4" />
                      </button>
                      <a
                        href={buildWhatsappShareUrl(tx, shop)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Partager WhatsApp"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400"
                      >
                        <Share2 className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setSelectedTx(tx);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Détails
                      </button>
                      {confirmDeleteId === tx.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteTransaction(tx.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                        >
                          Confirmer
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tx.id)}
                          aria-label="Supprimer opération"
                          title="Supprimer"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Clean Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4 text-left font-semibold">Reçu · Date</th>
                    <th className="py-3 px-4 text-left font-semibold">Client / Orpailleur</th>
                    <th className="py-3 px-4 text-left font-semibold">Type · Or</th>
                    <th className="py-3 px-4 text-right font-semibold">Poids · Carat</th>
                    <th className="py-3 px-4 text-right font-semibold">Total</th>
                    <th className="py-3 px-4 text-right font-semibold">Reste</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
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
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="font-mono font-bold text-slate-950 dark:text-white">
                            {tx.receiptNumber}
                          </p>
                          <p className="text-xs text-slate-500">
                            {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {tx.clientName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {labelPaymentMethod(tx.paymentMethod, lang)} · {tx.createdByName}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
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
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatGrams(tx.grossWeightGrams)}
                          </span>
                          <span className="text-xs text-amber-800 dark:text-amber-400 font-bold ml-1.5">
                            {caratVal.toFixed(1)}K
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-950 dark:text-white whitespace-nowrap">
                          {formatXof(tx.totalXof)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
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
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerDirectPrint(tx)}
                              title="Imprimer directement"
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => generateReceiptPdf(tx, shop, lang)}
                              title="Télécharger PDF"
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                            >
                              <FileDown className="w-4 h-4" />
                            </button>
                            <a
                              href={buildWhatsappShareUrl(tx, shop)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Partager WhatsApp"
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-400"
                            >
                              <Share2 className="w-4 h-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setSelectedTx(tx);
                              }}
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Détails
                            </button>
                            {confirmDeleteId === tx.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTransaction(tx.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[38px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                              >
                                Confirmer
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(tx.id)}
                                title="Supprimer l'opération"
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
                {selectedTx.receiptNumber} · {selectedTx.clientName}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="min-h-[36px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 shrink-0"
              >
                Fermer
              </button>
            </div>

            {selectedTx.photoDataUrl && (
              <img
                src={selectedTx.photoDataUrl}
                alt={`Pièce jointe ${selectedTx.receiptNumber}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-56 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
              />
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Basse 24K</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatXof(selectedTx.unitPriceXof)} / g
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Poids · Carat</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatGrams(selectedTx.grossWeightGrams)} ·{' '}
                  {(selectedTx.carat ?? (selectedTx.purityThousandths / 1000) * 24).toFixed(1)}K
                </span>
              </div>
              {selectedTx.waterWeightGrams && selectedTx.waterWeightGrams > 0 && (
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-500">Eaux · Densité</span>
                  <span className="font-mono font-semibold text-slate-950 dark:text-white">
                    {selectedTx.waterWeightGrams.toFixed(2)} g ·{' '}
                    {selectedTx.density ? selectedTx.density.toFixed(4) : '—'}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Total / Payé / Reste</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {formatXof(selectedTx.totalXof)} / {formatXof(selectedTx.paidXof)} /{' '}
                  {formatXof(selectedTx.remainingXof)}
                </span>
              </div>
              {selectedTx.notes && (
                <div className="py-2.5">
                  <span className="text-slate-500 block text-xs">Notes</span>
                  <p className="text-slate-800 dark:text-slate-200">{selectedTx.notes}</p>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => generateReceiptPdf(selectedTx, shop, lang)}
                className="flex-1 min-h-[44px] rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2"
              >
                <FileDown className="w-4 h-4" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => triggerDirectPrint(selectedTx)}
                className="flex-1 min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Imprimer
              </button>
            </div>

            {selectedTx.status === 'active' && selectedTx.remainingXof > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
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
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    max={selectedTx.remainingXof}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Montant FCFA"
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddPayment(selectedTx.id)}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Encaisser
                  </button>
                </div>
              </div>
            )}

            {role === 'admin' && selectedTx.status === 'active' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <label className="block text-xs font-semibold text-amber-800 dark:text-amber-400">
                  Annuler l&apos;opération (garde une trace barrée)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Motif d'annulation..."
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleCancel(selectedTx.id)}
                    className="min-h-[42px] px-3 rounded-xl border border-amber-600 text-amber-800 dark:text-amber-300 text-sm font-semibold flex items-center gap-1.5"
                  >
                    <Ban className="w-4 h-4" />
                    Annuler
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Retire cette opération et ajuste le stock automatiquement.
              </span>
              {confirmDeleteId === selectedTx.id ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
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
                    className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    Confirmer suppression
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedTx.id)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Supprimer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
