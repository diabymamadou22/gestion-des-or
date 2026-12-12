import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import type { Language, ShopConfig } from '../types/domain';
import type { BilanReportMetrics } from '../utils/financeMath';
import { formatGrams, formatXof } from '../utils/goldMath';
import {
  labelExpenseCategory,
  labelPaymentShort,
  t,
} from '../utils/i18n';
import { normalizeA4InvoiceDesign } from '../utils/invoiceDesigns';
import { CompanyLogo } from './CompanyLogo';

function formatFrDateKey(isoDateKey: string): string {
  const parts = isoDateKey.split('-');
  if (parts.length !== 3) return isoDateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function PrintBilanSheet({
  open,
  onClose,
  onDownloadPdf,
  shop,
  periodLabel,
  operatorName,
  bilan,
  lang = 'fr',
}: {
  open: boolean;
  onClose: () => void;
  onDownloadPdf?: () => void;
  shop: ShopConfig;
  periodLabel: string;
  operatorName?: string;
  bilan: BilanReportMetrics;
  lang?: Language;
}) {
  const [iframePrintBlocked, setIframePrintBlocked] = useState(false);
  const openedAtRef = useRef<number>(Date.now());
  const lastPrintClickAtRef = useRef<number>(0);

  useEffect(() => {
    if (open) {
      setIframePrintBlocked(false);
      openedAtRef.current = Date.now();
      lastPrintClickAtRef.current = 0;
    }
  }, [open, periodLabel]);

  useEffect(() => {
    if (!open) return;
    const onAfterPrint = () => {
      const now = Date.now();
      if (
        now - openedAtRef.current < 250 ||
        (lastPrintClickAtRef.current > 0 && now - lastPrintClickAtRef.current < 250)
      ) {
        setIframePrintBlocked(true);
        return;
      }
      setIframePrintBlocked(false);
      onClose();
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [open, onClose]);

  if (!open) return null;

  const { summary } = bilan;
  const periodTx = [...summary.periodTx].sort(
    (a, b) => new Date(b.txDate).getTime() - new Date(a.txDate).getTime()
  );
  const periodExp = [...summary.periodExp].sort((a, b) =>
    b.expenseDate.localeCompare(a.expenseDate)
  );
  const periodCashAdjustments = [...bilan.periodCashAdjustments].sort((a, b) =>
    b.entryDate.localeCompare(a.entryDate)
  );
  const profitPositive = summary.estimatedNetProfit >= 0;
  const isDailyReport = periodLabel.trim().toLowerCase() === 'jour';
  const design = normalizeA4InvoiceDesign(shop.a4InvoiceDesign);
  const isRoyal = design === 'royal_gold';
  const isModern = design === 'modern_minimal';
  const isOfficial = design === 'official_grid';

  const outerFrameClass = isRoyal
    ? 'border border-stone-300 rounded-lg print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : isModern
    ? 'border border-slate-200 rounded-xl print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : isOfficial
    ? 'border border-slate-800 print:border-black ring-1 ring-inset ring-slate-300 rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : 'border border-slate-300 rounded-lg print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]';

  const topBarClass = isRoyal
    ? 'h-[3px] bg-amber-700/80'
    : isModern
    ? 'h-[2px] bg-slate-300'
    : 'h-[2px] bg-slate-900';

  const subBarClass = 'hidden';

  const headerBorderClass = isRoyal
    ? 'border-b border-stone-200'
    : isModern
    ? 'border-b border-slate-200'
    : isOfficial
    ? 'border-b border-slate-400 print:border-black'
    : 'border-b border-slate-300';

  const panelHeaderClass = isRoyal
    ? 'bg-stone-50 text-stone-900 border-b border-stone-200'
    : isModern
    ? 'bg-slate-50 text-slate-900 border-b border-slate-200'
    : isOfficial
    ? 'bg-slate-50 text-slate-950 border-b border-slate-400'
    : 'bg-slate-50 text-slate-900 border-b border-slate-200';

  const tableHeadClass = isRoyal
    ? 'bg-stone-50 text-stone-800 border-b border-stone-300'
    : 'bg-slate-50 text-slate-800 border-b border-slate-300';

  const signatureCardClass = isRoyal
    ? 'p-3 rounded-lg border border-stone-200 bg-white flex flex-col justify-between min-h-[112px]'
    : isModern
    ? 'p-3 rounded-lg border border-slate-200 bg-white flex flex-col justify-between min-h-[112px]'
    : isOfficial
    ? 'p-3 rounded-none border border-slate-400 bg-white flex flex-col justify-between min-h-[112px]'
    : 'p-3 rounded-lg border border-slate-200 bg-white flex flex-col justify-between min-h-[112px]';

  const handlePrintClick = () => {
    const startedAt = Date.now();
    lastPrintClickAtRef.current = startedAt;
    try {
      window.focus();
      window.print();
    } catch {
      setIframePrintBlocked(true);
      return;
    }
    const elapsed = Date.now() - startedAt;
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    if (inIframe && elapsed < 100) {
      setIframePrintBlocked(true);
    }
  };

  return createPortal(
    <div
      id="print-preview-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-start overflow-y-auto p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible print:block"
    >
      {/* Interactive Preview Toolbar */}
      <div className="w-full max-w-[190mm] shrink-0 mb-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 print:hidden no-print">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
            {isDailyReport
              ? `Aperçu Bilan de la journée · ${formatFrDateKey(bilan.periodEndKey)}`
              : `Aperçu Bilan Financier · ${periodLabel}`}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onDownloadPdf && (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="min-h-[32px] px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Télécharger PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintClick}
              className="min-h-[32px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {iframePrintBlocked && (
          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1">
            L&apos;impression directe du navigateur est bloquée dans cette fenêtre intégrée. Cliquez sur{' '}
            <strong>Télécharger PDF</strong> pour imprimer ou ouvrir le bilan.
          </p>
        )}
      </div>

      {/* A4 Bilan Sheet */}
      <div
        id="print-bilan-root"
        className="bg-white text-slate-950 w-full max-w-[190mm] shrink-0 mx-auto rounded-xl shadow-2xl overflow-hidden print:w-[190mm] print:max-w-[190mm] print:shadow-none print:rounded-none print:block"
      >
        <div className={outerFrameClass}>
          <div className={topBarClass} />
          <div className={subBarClass} />

          <div className="p-4 sm:p-7 print:p-6 space-y-4 sm:space-y-5">
            {/* Executive Header */}
            <div className={`flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 ${headerBorderClass}`}>
              <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="lg" />
                <div className="min-w-0">
                  <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${isRoyal ? 'text-amber-800' : 'text-slate-500'}`}>
                    Comptoir d&apos;Or &amp; Négoce de Métaux Précieux
                  </p>
                  <h1 className="text-lg sm:text-xl font-display font-bold tracking-tight text-slate-950 uppercase mt-0.5 break-words">
                    {shop.name}
                  </h1>
                  <div className="text-xs text-slate-600 mt-1 space-y-0.5 break-words">
                    {shop.address && <p>{shop.address}</p>}
                    {shop.phone && <p>Tél : {shop.phone}</p>}
                  </div>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <span
                  className={`inline-block px-3 py-1 ${
                    isOfficial ? 'rounded-none border-slate-800' : isRoyal ? 'rounded border-amber-700/50 text-amber-900 bg-stone-50' : 'rounded border-slate-800'
                  } border bg-white text-slate-900 text-[11px] font-bold uppercase tracking-wider`}
                >
                  {isDailyReport ? 'Bilan de la journée' : 'Bilan Financier'}
                </span>
                <p className="font-bold text-sm sm:text-base text-slate-950 mt-2">
                  {isDailyReport ? 'Synthèse quotidienne' : `Période : ${periodLabel}`}
                </p>
                <p className="text-[11px] text-slate-600">
                  {isDailyReport
                    ? `Journée du ${formatFrDateKey(bilan.periodEndKey)}`
                    : `Du ${formatFrDateKey(bilan.periodStartKey)} au ${formatFrDateKey(bilan.periodEndKey)}`}
                </p>
                <p className="text-[11px] text-slate-500">
                  Établi le{' '}
                  {new Date().toLocaleString('fr-FR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {operatorName ? ` · Par ${operatorName}` : ''}
                </p>
              </div>
            </div>

            {/* 4 Executive KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs break-inside-avoid">
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Achats d&apos;or
                </p>
                <p className="font-mono font-bold text-sm sm:text-base text-slate-950 mt-1 tabular-nums">
                  {formatXof(summary.totalBuyPeriod)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {bilan.buyCount} op. · {formatGrams(bilan.buyPureGrams, 2)} pur
                </p>
              </div>
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Ventes d&apos;or
                </p>
                <p className="font-mono font-bold text-sm sm:text-base text-slate-950 mt-1 tabular-nums">
                  {formatXof(summary.totalSellPeriod)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {bilan.sellCount} op. · {formatGrams(bilan.sellPureGrams, 2)} pur
                </p>
              </div>
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Dépenses
                </p>
                <p className="font-mono font-bold text-sm sm:text-base text-red-700 mt-1 tabular-nums">
                  {formatXof(summary.totalExpPeriod)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {bilan.expCount} note(s) de frais
                </p>
              </div>
              <div
                className={`p-3 rounded-lg border ${
                  profitPositive
                    ? 'bg-slate-50 border-slate-400 text-slate-950'
                    : 'bg-red-50/40 border-red-300 text-red-900'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                  Résultat net (COGS)
                </p>
                <p
                  className={`font-mono font-bold text-sm sm:text-base mt-1 tabular-nums ${
                    profitPositive ? 'text-slate-950' : 'text-red-800'
                  }`}
                >
                  {formatXof(summary.estimatedNetProfit)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Marge brute : {bilan.marginPercent.toFixed(1).replace('.', ',')} %
                </p>
              </div>
            </div>

            {/* Side-by-Side Compte de Résultat & Trésorerie */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs break-inside-avoid">
              <div className={`border border-slate-300 ${isOfficial ? 'rounded-none' : 'rounded-xl'} overflow-hidden bg-white`}>
                <div className={`${panelHeaderClass} px-3.5 py-2 font-bold text-[10.5px] uppercase tracking-wider`}>
                  Compte de Résultat (Période)
                </div>
                <div className="divide-y divide-slate-100">
                  <div className="px-3.5 py-2 flex justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Chiffre d&apos;affaires (Ventes)</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatXof(summary.totalSellPeriod)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between gap-2">
                    <span className="text-slate-600">Coût or vendu (COGS est.)</span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {summary.cogsPeriodXof > 0 ? `-${formatXof(summary.cogsPeriodXof)}` : formatXof(0)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between gap-2">
                    <span className="text-slate-700 font-semibold">Marge brute sur métal</span>
                    <span className="font-mono font-bold text-slate-950 tabular-nums whitespace-nowrap">
                      {formatXof(bilan.grossMarginXof)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between gap-2">
                    <span className="text-slate-600">Dépenses opérationnelles</span>
                    <span className="font-mono font-semibold text-red-700 tabular-nums whitespace-nowrap">
                      {summary.totalExpPeriod > 0 ? `-${formatXof(summary.totalExpPeriod)}` : formatXof(0)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex justify-between gap-2">
                    <span className="text-slate-600">Flux net trésorerie période</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        summary.cashflowNetPeriod >= 0 ? 'text-slate-950' : 'text-red-700'
                      }`}
                    >
                      {formatXof(summary.cashflowNetPeriod)}
                    </span>
                  </div>
                </div>
                <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center gap-2">
                  <span className="font-bold text-slate-950 uppercase text-[11px]">
                    Résultat net estimé
                  </span>
                  <span
                    className={`font-mono font-bold text-sm tabular-nums ${
                      profitPositive ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatXof(summary.estimatedNetProfit)}
                  </span>
                </div>
              </div>

              <div className={`border border-slate-300 ${isOfficial ? 'rounded-none' : 'rounded-xl'} overflow-hidden bg-white flex flex-col justify-between`}>
                <div>
                  <div className={`${panelHeaderClass} px-3.5 py-2 font-bold text-[10.5px] uppercase tracking-wider`}>
                    Trésorerie, Stock &amp; Tiers
                  </div>
                  <div className="divide-y divide-slate-100">
                    {summary.channelBalances.map((ch) => (
                      <div key={ch.method} className="px-3.5 py-2 flex justify-between gap-2">
                        <span className="text-slate-600">{labelPaymentShort(ch.method, lang)}</span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            ch.balance >= 0 ? 'text-slate-950' : 'text-red-700'
                          }`}
                        >
                          {formatXof(ch.balance)}
                        </span>
                      </div>
                    ))}
                    <div className="px-3.5 py-2 flex justify-between gap-2">
                      <span className="text-slate-600">Stock or en coffre (24K)</span>
                      <span className="font-mono font-bold text-amber-800 tabular-nums">
                        {formatGrams(bilan.stockPureGrams, 2)} pur
                      </span>
                    </div>
                  </div>
                </div>
                <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center gap-2">
                  <span className="font-bold text-slate-950 uppercase text-[11px]">
                    Total Trésorerie
                  </span>
                  <span
                    className={`font-mono font-bold text-sm tabular-nums ${
                      bilan.totalCashAvailableXof >= 0 ? 'text-slate-950' : 'text-red-700'
                    }`}
                  >
                    {formatXof(bilan.totalCashAvailableXof)}
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-strip: Receivables, Payables, Stock Valuation */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs break-inside-avoid">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Créances clients
                </p>
                <p className="font-mono font-bold text-emerald-700 mt-0.5 tabular-nums">
                  {bilan.receivablesClientsXof > 0 ? `+${formatXof(bilan.receivablesClientsXof)}` : formatXof(0)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Dettes fournisseurs
                </p>
                <p className="font-mono font-bold text-red-700 mt-0.5 tabular-nums">
                  {bilan.payablesSuppliersXof > 0 ? `-${formatXof(bilan.payablesSuppliersXof)}` : formatXof(0)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Valeur stock 24K est.
                </p>
                <p className="font-mono font-bold text-amber-800 mt-0.5 tabular-nums">
                  {bilan.stockEstimatedValueXof !== null
                    ? formatXof(bilan.stockEstimatedValueXof)
                    : `${formatGrams(bilan.stockPureGrams, 2)} (Cours N/C)`}
                </p>
              </div>
            </div>

            {/* Expenses Breakdown */}
            {bilan.expensesByCategory.length > 0 && (
              <div className="space-y-1.5 break-inside-avoid">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                  Ventilation des dépenses par catégorie
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {bilan.expensesByCategory.map((item) => (
                    <div
                      key={item.category}
                      className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-700 font-medium">
                        {labelExpenseCategory(item.category, lang)} ({item.count})
                      </span>
                      <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                        {formatXof(item.totalXof)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Journal des Opérations */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                Journal des opérations ({periodTx.length})
              </p>
              {periodTx.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                  Aucune opération active enregistrée sur cette période.
                </div>
              ) : (
                <>
                  {/* Mobile list */}
                  <div className="sm:hidden print:hidden divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden text-xs">
                    {periodTx.map((tx) => (
                      <div key={tx.id} className="p-2.5 flex items-center justify-between gap-2 bg-white">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-950 truncate">
                            {tx.receiptNumber} · {tx.clientName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            <span
                              className={
                                tx.type === 'buy' ? 'text-amber-800 font-bold' : 'text-emerald-700 font-bold'
                              }
                            >
                              {tx.type === 'buy' ? 'Achat' : 'Vente'}
                            </span>{' '}
                            · {new Date(tx.txDate).toLocaleDateString('fr-FR')} ·{' '}
                            {tx.grossWeightGrams.toFixed(2)}g ({tx.netPureWeightGrams.toFixed(2)}g pur)
                          </p>
                        </div>
                        <span className="font-mono font-bold text-slate-950 tabular-nums shrink-0">
                          {formatXof(tx.totalXof)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Desktop & Print Table */}
                  <div className="hidden sm:block print:block">
                    <table className="w-full table-fixed text-xs border-collapse">
                      <thead>
                        <tr className={`${tableHeadClass} text-[10px] uppercase tracking-wider`}>
                          <th className="w-[16%] py-2 px-2.5 text-left font-bold">N° Reçu</th>
                          <th className="w-[12%] py-2 px-2 text-left font-bold">Date</th>
                          <th className="w-[9%] py-2 px-2 text-left font-bold">Type</th>
                          <th className="w-[26%] py-2 px-2 text-left font-bold">Tiers</th>
                          <th className="w-[21%] py-2 px-2 text-right font-bold whitespace-nowrap">Poids / Or fin</th>
                          <th className="w-[16%] py-2 px-2.5 text-right font-bold">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="border border-t-0 border-slate-300 divide-y divide-slate-200 font-mono tabular-nums">
                        {periodTx.map((tx, idx) => (
                          <tr key={tx.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                            <td className="py-1.5 px-2.5 font-bold text-slate-950 truncate">
                              {tx.receiptNumber}
                            </td>
                            <td className="py-1.5 px-2 font-sans text-slate-600 whitespace-nowrap">
                              {new Date(tx.txDate).toLocaleDateString('fr-FR')}
                            </td>
                            <td
                              className={`py-1.5 px-2 font-sans font-bold whitespace-nowrap ${
                                tx.type === 'buy' ? 'text-amber-800' : 'text-emerald-700'
                              }`}
                            >
                              {tx.type === 'buy' ? 'Achat' : 'Vente'}
                            </td>
                            <td className="py-1.5 px-2 font-sans text-slate-950 truncate">
                              {tx.clientName}
                            </td>
                            <td className="py-1.5 px-2 text-right text-slate-600 whitespace-nowrap">
                              {tx.grossWeightGrams.toFixed(2)}g / {tx.netPureWeightGrams.toFixed(2)}g
                            </td>
                            <td
                              className={`py-1.5 px-2.5 text-right font-bold whitespace-nowrap ${
                                tx.remainingXof > 0 ? 'text-red-700' : 'text-slate-950'
                              }`}
                            >
                              {formatXof(tx.totalXof)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border border-t-0 border-slate-300 font-mono tabular-nums text-[11px]">
                        <tr className="bg-slate-50 text-slate-900 font-bold border-t border-slate-300">
                          <td colSpan={4} className="py-1.5 px-2.5 font-sans">
                            TOTAL ACHATS D&apos;OR ({bilan.buyCount} op. · Versé : {formatXof(bilan.buyPaidPeriod)})
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                            {bilan.buyGrossGrams.toFixed(2)}g / {bilan.buyPureGrams.toFixed(2)}g
                          </td>
                          <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                            {formatXof(summary.totalBuyPeriod)}
                          </td>
                        </tr>
                        <tr className="bg-white text-slate-950 font-bold border-t border-slate-200">
                          <td colSpan={4} className="py-1.5 px-2.5 font-sans">
                            TOTAL VENTES D&apos;OR ({bilan.sellCount} op. · Encaissé : {formatXof(bilan.sellPaidPeriod)})
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                            {bilan.sellGrossGrams.toFixed(2)}g / {bilan.sellPureGrams.toFixed(2)}g
                          </td>
                          <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                            {formatXof(summary.totalSellPeriod)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Expenses Detail Table */}
            {periodExp.length > 0 && (
              <div className="space-y-1.5 break-inside-avoid">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                  Détail des dépenses ({periodExp.length})
                </p>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden text-xs">
                  {periodExp.map((exp) => (
                    <div
                      key={exp.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-950 truncate">{exp.description}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatFrDateKey(exp.expenseDate)} · {labelExpenseCategory(exp.category, lang)} ·{' '}
                          {labelPaymentShort(exp.paymentMethod, lang)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                        -{formatXof(exp.amountXof)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cash Movements Detail */}
            {periodCashAdjustments.length > 0 && (
              <div className="space-y-1.5 break-inside-avoid">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                  Mouvements de caisse ({periodCashAdjustments.length}) · Dépôts : +{formatXof(bilan.periodCashDepositsXof)} · Retraits :{' '}
                  {bilan.periodCashWithdrawalsXof > 0 ? `-${formatXof(bilan.periodCashWithdrawalsXof)}` : formatXof(0)}
                </p>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden text-xs">
                  {periodCashAdjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-950 truncate">{adj.description}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatFrDateKey(adj.entryDate)} · {adj.type === 'deposit' ? 'Dépôt' : 'Retrait'} ·{' '}
                          {labelPaymentShort(adj.paymentMethod, lang)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          adj.type === 'deposit' ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {adj.type === 'deposit' ? '+' : '-'}
                        {formatXof(adj.amountXof)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Signatures */}
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-3 text-xs break-inside-avoid">
              <div className={signatureCardClass}>
                <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                  {t(lang, 'bilanSignatureCounter')}
                </p>
                {shop.stampDataUrl ? (
                  <div className="py-1 flex items-center justify-center">
                    <img
                      src={shop.stampDataUrl}
                      alt=""
                      className="h-14 w-14 object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-8" />
                )}
                <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-600">
                  {shop.name}
                  {operatorName ? ` · ${operatorName}` : ''}
                </div>
              </div>
              <div className={`${signatureCardClass} sm:text-right print:text-right`}>
                <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                  {t(lang, 'bilanSignatureDirection')}
                </p>
                <div className="h-8" />
                <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-600">
                  Bilan arrêté le {formatFrDateKey(bilan.periodEndKey)}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
              <span>
                {shop.name}
                {shop.phone ? ` · ${shop.phone}` : ''} ·{' '}
                {isDailyReport
                  ? `Bilan de la journée (${formatFrDateKey(bilan.periodEndKey)})`
                  : `Bilan Financier (${periodLabel})`}
              </span>
              <span>Document officiel · Présentation client</span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
