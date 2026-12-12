import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileDown,
  Lock,
  Pencil,
  Printer,
  Share2,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { MoneyInput } from './MoneyInput';
import type {
  ClientContact,
  GoldTransaction,
  Language,
  PrintFormat,
  ShopConfig,
} from '../types/domain';
import {
  formatCurrency,
  formatGrams,
  formatXof,
} from '../utils/goldMath';
import {
  labelGoldForm,
  labelPaymentMethod,
  t,
} from '../utils/i18n';
import { buildWhatsappShareUrl, generateReceiptPdf } from '../utils/pdfExport';
import { parseLocaleNumber } from '../utils/validation';

interface TransactionDetailModalProps {
  tx: GoldTransaction;
  matchedClient: ClientContact | null;
  shop: ShopConfig;
  lang: Language;
  isOnline: boolean;
  canEditOrCancelTx: boolean;
  canDeleteRecords: boolean;
  canSettleClients?: boolean;
  onClose: () => void;
  onTriggerPrint: (tx: GoldTransaction, format: PrintFormat) => void;
  onEdit: (tx: GoldTransaction) => void;
  onAddPayment: (txId: string, amountXof: number) => void;
  onCancelTransaction: (txId: string, reason: string) => void;
  onDeleteTransaction: (txId: string) => void;
  onWhatsappOfflineShare: (e: React.MouseEvent<HTMLAnchorElement>, tx: GoldTransaction) => void;
  onPreviewPhoto: (url: string) => void;
}

export function TransactionDetailModal({
  tx,
  matchedClient,
  shop,
  lang,
  canEditOrCancelTx,
  canDeleteRecords,
  canSettleClients = true,
  onClose,
  onTriggerPrint,
  onEdit,
  onAddPayment,
  onCancelTransaction,
  onDeleteTransaction,
  onWhatsappOfflineShare,
  onPreviewPhoto,
}: TransactionDetailModalProps) {
  const [payAmount, setPayAmount] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [payConfirmNotice, setPayConfirmNotice] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showMoreOnDebt, setShowMoreOnDebt] = useState(false);

  useEffect(() => {
    setPayAmount('');
    setPayError(null);
    setPayConfirmNotice(null);
    setCancelReason('');
    setCancelError(null);
    setConfirmDelete(false);
    setShowMoreOnDebt(false);
  }, [tx.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isBuy = tx.type === 'buy';
  const isCancelled = tx.status === 'cancelled';
  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPriceXof = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  const advanceDeducted = tx.advanceDeductedXof ?? 0;
  const netCashPaid = Math.max(0, tx.paidXof - advanceDeducted);
  const paidPercent =
    tx.totalXof > 0 ? Math.min(100, Math.round((tx.paidXof / tx.totalXof) * 100)) : 100;
  const formattedDateTime = new Date(tx.txDate).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const clientContactLine = matchedClient
    ? [matchedClient.phone, matchedClient.address].filter(Boolean).join(' · ')
    : '';

  const parsedPayAmount = parseLocaleNumber(payAmount);
  const maxPayableXof = Math.max(0, Math.round(tx.remainingXof));
  const isPayOverRemaining =
    payAmount.trim() !== '' &&
    Number.isFinite(parsedPayAmount) &&
    parsedPayAmount > tx.remainingXof + 0.01;
  const previewRemainingAfterPay =
    payAmount.trim() !== '' &&
    Number.isFinite(parsedPayAmount) &&
    parsedPayAmount > 0 &&
    !isPayOverRemaining
      ? Math.max(0, Math.round(tx.remainingXof - Math.round(parsedPayAmount)))
      : null;

  const handlePaymentSubmit = (overrideAmount?: number) => {
    setPayError(null);
    setPayConfirmNotice(null);
    const val = overrideAmount ?? parseLocaleNumber(payAmount);
    if (!Number.isFinite(val) || val <= 0) {
      setPayError('Veuillez saisir un montant valide supérieur à 0.');
      return;
    }
    if (val > tx.remainingXof + 0.01) {
      setPayError(
        `Le montant saisi ne peut pas dépasser le reste dû (${formatXof(tx.remainingXof)}).`
      );
      return;
    }
    const applied = overrideAmount !== undefined ? val : Math.min(tx.remainingXof, Math.round(val));
    const nextRemaining = Math.max(0, Math.round(tx.remainingXof - applied));
    onAddPayment(tx.id, applied);
    setPayAmount('');
    setPayConfirmNotice(
      nextRemaining > 0
        ? `Paiement partiel de ${formatXof(applied)} enregistré · Reste : ${formatXof(nextRemaining)}.`
        : `Solde de ${formatXof(applied)} enregistré · Opération soldée.`
    );
  };

  const handleCancelSubmit = () => {
    setCancelError(null);
    if (!cancelReason.trim()) {
      setCancelError("Veuillez saisir un motif d'annulation.");
      return;
    }
    onCancelTransaction(tx.id, cancelReason.trim());
    setCancelReason('');
    onClose();
  };

  return (
    <div
      className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="pt-2.5 pb-1 sm:hidden shrink-0">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-6 pt-3 pb-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span
                className={`font-bold ${
                  isBuy
                    ? 'text-amber-800 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isBuy ? t(lang, 'txTypeBuy') : t(lang, 'txTypeSell')}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-bold ${
                  isCancelled
                    ? 'text-red-700 dark:text-red-400'
                    : tx.remainingXof > 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isCancelled
                  ? t(lang, 'cancelledStatus')
                  : tx.remainingXof > 0
                  ? t(lang, 'txPartialCreditLabel')
                  : t(lang, 'txSettledLabel')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formattedDateTime}</span>
            </p>
            <h3
              id="tx-detail-title"
              className={`text-base sm:text-lg font-display font-bold text-slate-950 dark:text-white leading-snug break-words ${
                isCancelled ? 'line-through opacity-70' : ''
              }`}
            >
              <span className="font-mono tabular-nums">{tx.receiptNumber}</span>
              <span className="mx-1.5 text-slate-400 font-normal">·</span>
              <span>{tx.clientName}</span>
            </h3>
            {clientContactLine && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {clientContactLine}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="px-4 sm:px-6 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4 overflow-y-auto">
          {/* 1. Financial Summary (Zero redundant repetition) */}
          <section className="space-y-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-2 text-xs sm:text-sm items-end">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'totalAmount')}
                </p>
                <p
                  className={`text-base sm:text-lg font-mono font-extrabold tabular-nums text-slate-950 dark:text-white mt-0.5 truncate ${
                    isCancelled ? 'line-through opacity-60' : ''
                  }`}
                >
                  {formatXof(tx.totalXof)}
                </p>
                {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {formatCurrency(tx.originalTotalAmount, tx.currency)}
                  </p>
                )}
              </div>

              <div className="min-w-0 pl-2 sm:pl-3 border-l border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'paidAmount')}
                </p>
                <p className="text-sm sm:text-base font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                  {formatXof(tx.paidXof)}
                </p>
              </div>

              <div className="min-w-0 pl-2 sm:pl-3 border-l border-slate-100 dark:border-slate-800 text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'remainingToSettle')}
                </p>
                <p
                  className={`text-sm sm:text-base font-mono font-bold tabular-nums mt-0.5 truncate ${
                    isCancelled
                      ? 'text-slate-400 line-through'
                      : tx.remainingXof > 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatXof(tx.remainingXof)}
                </p>
              </div>
            </div>

            {!isCancelled && tx.remainingXof > 0 && (
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${paidPercent}%` }}
                />
              </div>
            )}

            {advanceDeducted > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <span className="font-semibold text-amber-800 dark:text-amber-400">
                  {t(lang, 'txAdvanceDeducted')} :{' '}
                  <span className="font-mono font-bold tabular-nums">
                    -{formatXof(advanceDeducted)}
                  </span>
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  {t(lang, 'txNetPaidChannel')} :{' '}
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-200">
                    {formatXof(netCashPaid)}
                  </span>
                </span>
              </div>
            )}
          </section>

          {payConfirmNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span>{payConfirmNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setPayConfirmNotice(null)}
                className="p-0.5 text-emerald-700 dark:text-emerald-400"
                aria-label={t(lang, 'close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 2. Settlement Form FIRST (if active and remaining > 0) */}
          {!isCancelled && tx.remainingXof > 0 && (
            <section className="space-y-2.5 pb-1">
              {canSettleClients ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {isBuy ? 'Payer une partie ou tout le reste' : 'Encaisser une partie ou tout le reste'}{' '}
                      ({formatXof(tx.remainingXof)})
                    </label>
                    <button
                      type="button"
                      onClick={() => handlePaymentSubmit(tx.remainingXof)}
                      className="min-h-[32px] text-xs font-bold text-emerald-700 dark:text-emerald-400 underline"
                    >
                      Tout solder maintenant
                    </button>
                  </div>

                  {maxPayableXof > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
                        Paiement rapide :
                      </span>
                      {[0.25, 0.5, 0.75, 1].map((ratio) => {
                        const presetAmt =
                          ratio === 1 ? maxPayableXof : Math.max(1, Math.round(maxPayableXof * ratio));
                        return (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => {
                              setPayError(null);
                              setPayConfirmNotice(null);
                              setPayAmount(String(presetAmt));
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums transition-colors"
                          >
                            {ratio === 1 ? 'Max' : `${Math.round(ratio * 100)}%`}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {(payError || isPayOverRemaining) && (
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                      <span>
                        {payError ||
                          `Le montant ne peut pas dépasser le reste dû (${formatXof(tx.remainingXof)}).`}
                      </span>
                      {isPayOverRemaining && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayError(null);
                            setPayAmount(String(maxPayableXof));
                          }}
                          className="underline text-emerald-700 dark:text-emerald-400 shrink-0"
                        >
                          Mettre max
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <MoneyInput
                      value={payAmount}
                      onValueChange={(val) => {
                        setPayError(null);
                        setPayConfirmNotice(null);
                        setPayAmount(val);
                      }}
                      placeholder="Montant payé (FCFA)"
                      className={`flex-1 min-h-[44px] px-3 rounded-xl border font-mono text-sm focus:outline-none transition-colors ${
                        isPayOverRemaining
                          ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-950 dark:text-white'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={isPayOverRemaining}
                      onClick={() => handlePaymentSubmit()}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isBuy ? 'Payer' : 'Encaisser'}</span>
                    </button>
                  </div>

                  {previewRemainingAfterPay !== null && (
                    <p className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      {previewRemainingAfterPay > 0
                        ? `Reste après règlement : ${formatXof(previewRemainingAfterPay)}`
                        : 'Soldera entièrement cette opération (0 FCFA restant)'}
                    </p>
                  )}
                </>
              ) : (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t(lang, 'adminRequired')}</span>
                </p>
              )}
            </section>
          )}

          {/* Toggle for technical details & receipts when settling an open debt */}
          {!isCancelled && tx.remainingXof > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowMoreOnDebt((prev) => !prev)}
                className="w-full min-h-[36px] flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <span>Détails techniques, reçus (PDF / A4 / 80mm) &amp; options</span>
                {showMoreOnDebt ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>
          )}

          {(isCancelled || tx.remainingXof <= 0 || showMoreOnDebt) && (
            <>
              {/* 3. Essential Two-Column Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                {/* Gold & Assay Essentials */}
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Forme</dt>
                    <dd className="font-semibold text-slate-950 dark:text-white text-right">
                      {labelGoldForm(tx.goldForm, lang)}
                    </dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">{t(lang, 'weight')}</dt>
                    <dd className="font-mono font-bold tabular-nums text-slate-950 dark:text-white text-right">
                      {formatGrams(tx.grossWeightGrams, 2)}
                    </dd>
                  </div>

                  {tx.waterWeightGrams !== undefined && tx.waterWeightGrams > 0 && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">
                        {t(lang, 'txHydrostaticWeight')}
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-950 dark:text-white text-right">
                        {tx.waterWeightGrams.toFixed(2)} g
                      </dd>
                    </div>
                  )}

                  {tx.density !== undefined && tx.density > 0 && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Densité</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-950 dark:text-white text-right">
                        {tx.density.toFixed(4)}
                      </dd>
                    </div>
                  )}

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Carat</dt>
                    <dd className="font-mono font-bold tabular-nums text-amber-800 dark:text-amber-400 text-right">
                      {caratDisplay.toFixed(1)} K
                    </dd>
                  </div>

                  {tx.lossPercent > 0 && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">
                        {t(lang, 'lossDeduction')}
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-200 text-right">
                        {tx.lossPercent.toFixed(1)} %
                      </dd>
                    </div>
                  )}

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Or fin (24K)</dt>
                    <dd className="font-mono font-bold tabular-nums text-slate-950 dark:text-white text-right">
                      {formatGrams(tx.netPureWeightGrams, 2)}
                    </dd>
                  </div>
                </dl>

                {/* Rate & Traceability Essentials */}
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">{t(lang, 'unitPrice')}</dt>
                    <dd className="font-mono font-bold tabular-nums text-slate-950 dark:text-white text-right">
                      {formatXof(tx.unitPriceXof)} / g
                    </dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">
                      {t(lang, 'txCaratUnitPrice')} ({caratDisplay.toFixed(1)}K)
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-slate-950 dark:text-white text-right">
                      {formatXof(unitCaratPriceXof)} / g
                    </dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">{t(lang, 'paymentMethod')}</dt>
                    <dd className="font-semibold text-slate-950 dark:text-white text-right">
                      {labelPaymentMethod(tx.paymentMethod, lang)}
                    </dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">
                      {t(lang, 'txOperatorLabel')}
                    </dt>
                    <dd className="font-semibold text-slate-950 dark:text-white text-right truncate">
                      {tx.createdByName}
                    </dd>
                  </div>

                  {matchedClient && matchedClient.balanceXof !== 0 && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">
                        {t(lang, 'txClientBalanceLabel')}
                      </dt>
                      <dd
                        className={`font-mono font-bold tabular-nums text-right ${
                          matchedClient.balanceXof > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {matchedClient.balanceXof > 0
                          ? `+${formatXof(matchedClient.balanceXof)}`
                          : `-${formatXof(Math.abs(matchedClient.balanceXof))}`}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* 4. Lot Photo & Notes (Only if present) */}
              {(tx.photoDataUrl || tx.notes) && (
                <section className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  {tx.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => onPreviewPhoto(tx.photoDataUrl!)}
                      className="relative w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 block"
                      title="Agrandir la photo"
                    >
                      <img
                        src={tx.photoDataUrl}
                        alt={`Pièce jointe ${tx.receiptNumber}`}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-48 object-cover"
                      />
                      <span className="absolute bottom-2 right-2 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                        <ZoomIn className="w-4 h-4" />
                        Agrandir
                      </span>
                    </button>
                  )}

                  {tx.notes && (
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t(lang, 'txNotesLabel')}
                      </p>
                      <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed break-words">
                        {tx.notes}
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* 5. Document Actions & Sharing */}
              <section className="pt-3.5 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void generateReceiptPdf(tx, shop, lang, 'a4', matchedClient)}
                    className="min-h-[44px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-xs"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerPrint(tx, 'a4')}
                    className="btn-gold-shine min-h-[44px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] shadow-xs"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>{t(lang, 'printA4')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerPrint(tx, 'thermal')}
                    className="min-h-[44px] px-3 rounded-xl border border-indigo-200 dark:border-amber-400/40 bg-indigo-50/70 dark:bg-amber-400/10 text-indigo-800 dark:text-amber-300 hover:bg-indigo-100/70 dark:hover:bg-amber-400/20 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>{t(lang, 'printThermal')}</span>
                  </button>
                  <a
                    href={buildWhatsappShareUrl(tx, shop)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => onWhatsappOfflineShare(e, tx)}
                    className="min-h-[44px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>{t(lang, 'shareWhatsapp')}</span>
                  </a>
                  {canEditOrCancelTx && !isCancelled && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEdit(tx);
                      }}
                      className="col-span-2 sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Pencil className="w-4 h-4 shrink-0" />
                      <span>{t(lang, 'edit')}</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 6. Cancel Operation (Void keeping trace) */}
              {canEditOrCancelTx && !isCancelled && (
                <section className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <label className="block text-xs font-semibold text-amber-800 dark:text-amber-400">
                    Annuler l&apos;opération (trace barrée)
                  </label>
                  {cancelError && (
                    <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                      {cancelError}
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => {
                        setCancelError(null);
                        setCancelReason(e.target.value);
                      }}
                      placeholder="Motif d'annulation..."
                      className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleCancelSubmit}
                      className="min-h-[44px] px-4 rounded-xl border border-amber-600 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Annuler</span>
                    </button>
                  </div>
                </section>
              )}

              {/* 7. Destructive Delete Footer */}
              {canDeleteRecords && (
                <section className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Supprime l&apos;opération et ajuste le stock.
                  </span>
                  {confirmDelete ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        {t(lang, 'keep')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTransaction(tx.id);
                          setConfirmDelete(false);
                          onClose();
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'confirm')}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t(lang, 'deleteLabel')}</span>
                    </button>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
