import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  History,
  Printer,
  Trash2,
} from 'lucide-react';
import type { GoldTransaction, Language } from '../types/domain';
import { formatCurrency, formatGrams, formatXof } from '../utils/goldMath';
import { labelPaymentMethod, labelTransactionType, t } from '../utils/i18n';

interface QuickHistoryPanelProps {
  transactions: GoldTransaction[];
  lang: Language;
  canDelete: boolean;
  onPrint: (tx: GoldTransaction) => void;
  onDeleteOne: (txId: string) => void;
  onDeleteAll: (txIds: string[]) => void;
  onOpenFullHistory: () => void;
  buttonLabel?: string;
  emptyMessage?: string;
  deleteAllLabel?: string;
}

export function QuickHistoryPanel({
  transactions,
  lang,
  canDelete,
  onPrint,
  onDeleteOne,
  onDeleteAll,
  onOpenFullHistory,
  buttonLabel = 'Liste des historiques',
  emptyMessage = 'Aucune opération enregistrée pour le moment.',
  deleteAllLabel = 'Tout supprimer',
}: QuickHistoryPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const visibleRows = transactions.slice(0, 30);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setConfirmRowDeleteId(null);
            setConfirmDeleteAll(false);
          }}
          aria-expanded={isOpen}
          className={`min-h-[42px] px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
            isOpen
              ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-950 dark:text-white hover:border-amber-600'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>{buttonLabel}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums ${
              isOpen
                ? 'bg-white/20 text-current dark:bg-slate-950/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {transactions.length}
          </span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4 shrink-0 ml-0.5" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0 ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenFullHistory}
          className="min-h-[36px] px-2.5 text-xs font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1 hover:underline"
        >
          <span>{t(lang, 'fullHistoryLink')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              {buttonLabel} ({transactions.length})
            </p>

            {canDelete && transactions.length > 0 && (
              <div className="flex items-center gap-1.5">
                {confirmDeleteAll ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAll(false)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t(lang, 'cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteAll(transactions.map((tx) => tx.id));
                        setConfirmDeleteAll(false);
                        setConfirmRowDeleteId(null);
                      }}
                      className="min-h-[32px] px-3 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Confirmer ({transactions.length})</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRowDeleteId(null);
                      setConfirmDeleteAll(true);
                    }}
                    className="min-h-[32px] px-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deleteAllLabel}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {visibleRows.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-3 text-center">
              {emptyMessage}
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {visibleRows.map((tx) => {
                const txCarat = tx.carat ?? (tx.purityThousandths / 1000) * 24;
                return (
                  <div
                    key={tx.id}
                    className={`py-2 flex items-center justify-between gap-2 text-xs sm:text-sm ${
                      tx.status === 'cancelled' ? 'opacity-50 line-through' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold shrink-0 ${
                            tx.type === 'buy'
                              ? 'text-amber-800 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {labelTransactionType(tx.type, lang)}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {tx.clientName}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate mt-0.5">
                        {formatGrams(tx.grossWeightGrams)} · {txCarat.toFixed(1)}K ·{' '}
                        {labelPaymentMethod(tx.paymentMethod, lang)} ·{' '}
                        {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums mr-1 text-right">
                        {formatXof(tx.totalXof)}
                        {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
                          <span className="block text-[10px] font-normal text-slate-500">
                            {formatCurrency(tx.originalTotalAmount, tx.currency)}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPrint(tx)}
                        title={t(lang, 'reprint')}
                        aria-label={t(lang, 'reprint')}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t(lang, 'reprint')}</span>
                      </button>

                      {canDelete &&
                        (confirmRowDeleteId === tx.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteOne(tx.id);
                              setConfirmRowDeleteId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold whitespace-nowrap"
                          >
                            {t(lang, 'confirm')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteAll(false);
                              setConfirmRowDeleteId(tx.id);
                            }}
                            title={t(lang, 'deleteLabel')}
                            aria-label={t(lang, 'deleteLabel')}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {transactions.length > 30 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                type="button"
                onClick={onOpenFullHistory}
                className="text-xs font-bold text-amber-800 dark:text-amber-400 hover:underline"
              >
                Voir toutes les {transactions.length} opérations dans Historique complet →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
