import { useEffect, useRef, useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { amountToFrenchWords, formatGrams, formatXof } from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../utils/i18n';
import { generateReceiptPdf } from '../utils/pdfExport';
import { CompanyLogo } from './CompanyLogo';

export function PrintReceiptSheet() {
  const tx = useAppStore((s) => s.printTransaction);
  const printFormat = useAppStore((s) => s.printFormat);
  const setPrintFormat = useAppStore((s) => s.setPrintFormat);
  const shop = useAppStore((s) => s.shop);
  const clients = useAppStore((s) => s.clients);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const clearPrintTransaction = useAppStore((s) => s.clearPrintTransaction);
  const [iframePrintBlocked, setIframePrintBlocked] = useState(false);
  const openedAtRef = useRef<number>(Date.now());
  const lastPrintClickAtRef = useRef<number>(0);

  useEffect(() => {
    setIframePrintBlocked(false);
    openedAtRef.current = Date.now();
    lastPrintClickAtRef.current = 0;
  }, [tx?.id]);

  useEffect(() => {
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
      clearPrintTransaction();
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [clearPrintTransaction]);

  if (!tx) return null;

  const matchedClient =
    clients.find(
      (c) =>
        (tx.clientId && c.id === tx.clientId) ||
        c.name.trim().toLowerCase() === tx.clientName.trim().toLowerCase()
    ) ?? null;

  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  const isBuy = tx.type === 'buy';
  const amountWords = `${amountToFrenchWords(tx.totalXof)} francs CFA`;
  const hasUsdEur = shop.usdToXof > 0 && shop.eurToXof > 0 && tx.totalXof > 0;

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

  return (
    <div
      id="print-preview-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-start overflow-y-auto p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible print:block"
    >
      {printFormat === 'thermal' && (
        <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } }`}</style>
      )}

      {/* Interactive Print Preview Toolbar (Hidden on paper) */}
      <div className="w-full max-w-[190mm] shrink-0 mb-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 print:hidden no-print">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
              Aperçu d&apos;impression · {tx.receiptNumber}
            </span>
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPrintFormat('a4')}
                className={`min-h-[28px] px-2 rounded-md text-xs font-semibold whitespace-nowrap ${
                  printFormat === 'a4'
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(lang, 'printA4')}
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('thermal')}
                className={`min-h-[28px] px-2 rounded-md text-xs font-semibold whitespace-nowrap ${
                  printFormat === 'thermal'
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(lang, 'printThermal')}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrintClick}
              className="min-h-[32px] px-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer</span>
            </button>
            <button
              type="button"
              onClick={() => generateReceiptPdf(tx, shop, lang, printFormat, matchedClient)}
              className="min-h-[32px] px-2.5 rounded-lg bg-slate-950 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Télécharger PDF</span>
            </button>
            <button
              type="button"
              onClick={clearPrintTransaction}
              aria-label={t(lang, 'close')}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {iframePrintBlocked && (
          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1">
            L&apos;impression directe du navigateur est bloquée dans cette fenêtre intégrée. Cliquez sur{' '}
            <strong>Télécharger PDF</strong> pour imprimer ou ouvrir le fichier.
          </p>
        )}
      </div>

      {/* Printable Document */}
      {printFormat === 'thermal' ? (
        <div
          id="print-receipt-root"
          className="bg-white text-black font-mono text-[11px] leading-snug w-[76mm] mx-auto p-3 rounded-lg shadow-lg print:shadow-none print:rounded-none print:p-2 print:block"
        >
          <div className="text-center border-b border-dashed border-black pb-2 mb-2 space-y-0.5">
            {shop.logoDataUrl && (
              <img
                src={shop.logoDataUrl}
                alt={shop.name}
                className="w-10 h-10 object-contain mx-auto mb-1 rounded"
              />
            )}
            <p className="font-bold text-sm uppercase">{shop.name}</p>
            {shop.address && <p className="text-[10px]">{shop.address}</p>}
            {shop.phone && <p className="text-[10px]">Tél: {shop.phone}</p>}
            <p className="font-bold uppercase pt-1">
              {isBuy ? "BORDEREAU D'ACHAT" : 'REÇU DE VENTE'}
            </p>
            <p className="font-bold">{tx.receiptNumber}</p>
            {tx.status === 'cancelled' && (
              <p className="font-bold text-red-700 uppercase">*** DOCUMENT ANNULÉ ***</p>
            )}
            <p className="text-[10px]">{new Date(tx.txDate).toLocaleString('fr-FR')}</p>
          </div>

          <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2">
            <div className="flex justify-between gap-2">
              <span>{isBuy ? 'Fournisseur:' : 'Client:'}</span>
              <span className="font-bold text-right">{tx.clientName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Or / Forme:</span>
              <span className="text-right">{labelGoldForm(tx.goldForm, lang)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Poids pesé:</span>
              <span className="font-bold text-right">{formatGrams(tx.grossWeightGrams, 2)}</span>
            </div>
            {tx.waterWeightGrams && tx.waterWeightGrams > 0 && (
              <div className="flex justify-between gap-2">
                <span>Eaux / Densité:</span>
                <span className="text-right">
                  {tx.waterWeightGrams.toFixed(2)}g ({tx.density?.toFixed(3)})
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span>Carat / Titre:</span>
              <span className="font-bold text-right">
                {caratDisplay.toFixed(1)}K ({tx.purityThousandths}‰)
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Basse 24K:</span>
              <span className="text-right">{Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>U/Base ({caratDisplay.toFixed(1)}K):</span>
              <span className="text-right">{unitCaratPrice.toLocaleString('fr-FR')} F/g</span>
            </div>
            {tx.lossPercent > 0 && (
              <div className="flex justify-between gap-2">
                <span>Perte / Fonte:</span>
                <span className="text-right">{tx.lossPercent.toFixed(1)}%</span>
              </div>
            )}
          </div>

          <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2">
            <div className="flex justify-between font-bold text-xs">
              <span>TOTAL:</span>
              <span>{formatXof(tx.totalXof)}</span>
            </div>
            <div className="flex justify-between">
              <span>Payé ({labelPaymentMethod(tx.paymentMethod, lang)}):</span>
              <span>{formatXof(tx.paidXof)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Reste:</span>
              <span>{formatXof(tx.remainingXof)}</span>
            </div>
          </div>

          {tx.notes && <p className="text-[10px] mb-2">Note: {tx.notes}</p>}

          <div className="text-center text-[10px] pt-1 space-y-0.5">
            <p>Opérateur: {tx.createdByName}</p>
            <p className="font-bold">Merci pour votre confiance</p>
          </div>
        </div>
      ) : (
        <div
          id="print-receipt-root"
          className="bg-white text-slate-950 w-full max-w-[190mm] shrink-0 mx-auto rounded-xl shadow-2xl overflow-hidden print:w-[190mm] print:max-w-[190mm] print:shadow-none print:rounded-none print:block"
        >
          {/* Outer Executive Frame */}
          <div className="border border-slate-300 rounded-xl print:rounded-none overflow-hidden bg-white">
            {/* Top Sovereign Metallic Strip */}
            <div className="h-2 bg-slate-950" />
            <div className="h-1 bg-amber-700" />

            <div className="p-4 sm:p-7 print:p-6 space-y-4 sm:space-y-5">
              {/* Executive Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-amber-700">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                  <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="lg" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-800">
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
                    className={`inline-block px-3.5 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${
                      isBuy
                        ? 'bg-amber-100 text-amber-950 border border-amber-300'
                        : 'bg-slate-950 text-amber-300'
                    }`}
                  >
                    {isBuy ? "Bordereau d'Achat" : 'Facture de Vente'}
                  </span>
                  <p className="font-mono font-bold text-base sm:text-lg text-slate-950 mt-2">
                    {tx.receiptNumber}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Émis le{' '}
                    {new Date(tx.txDate).toLocaleString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p
                    className={`text-[11px] font-bold uppercase tracking-wide mt-0.5 ${
                      tx.status === 'cancelled' || tx.remainingXof > 0
                        ? 'text-red-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    Statut :{' '}
                    {tx.status === 'cancelled'
                      ? 'Document Annulé'
                      : tx.remainingXof > 0
                      ? 'Crédit Partiel'
                      : 'Soldé'}
                  </p>
                </div>
              </div>

              {/* Two-Column Party & Operation Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 sm:p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 min-w-0">
                  <p className="uppercase tracking-wider text-amber-800 font-bold text-[10px]">
                    {isBuy ? 'Fournisseur / Orpailleur' : 'Client / Acheteur'}
                  </p>
                  <p className="text-sm font-bold text-slate-950 break-words">{tx.clientName}</p>
                  {matchedClient?.phone && (
                    <p className="text-slate-600">Tél : {matchedClient.phone}</p>
                  )}
                  {matchedClient?.address && (
                    <p className="text-slate-600 break-words">Adresse : {matchedClient.address}</p>
                  )}
                  {matchedClient?.idNumber && (
                    <p className="text-slate-600 font-mono text-[11px]">
                      Pièce N° : {matchedClient.idNumber}
                    </p>
                  )}
                </div>

                <div className="p-3 sm:p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 min-w-0">
                  <p className="uppercase tracking-wider text-amber-800 font-bold text-[10px]">
                    Références de l&apos;opération
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Nature</span>
                    <span className="font-semibold text-slate-950 text-right">
                      Or ({labelGoldForm(tx.goldForm, lang)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Mode de règlement</span>
                    <span className="font-semibold text-slate-950 text-right">
                      {labelPaymentMethod(tx.paymentMethod, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Opérateur</span>
                    <span className="font-semibold text-slate-950 text-right truncate">
                      {tx.createdByName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile Valuation Card (No horizontal scroll on narrow screens) */}
              <div className="sm:hidden print:hidden rounded-lg border border-slate-300 overflow-hidden bg-white">
                <div className="bg-slate-950 text-white px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
                  <span>Désignation &amp; Évaluation</span>
                  <span className="text-amber-300">{formatXof(tx.totalXof)}</span>
                </div>
                <div className="p-3 space-y-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-950 text-sm">
                      Or — {labelGoldForm(tx.goldForm, lang)}
                    </p>
                    <p className="font-semibold text-amber-800">
                      Titre : {caratDisplay.toFixed(1).replace('.', ',')} K ({tx.purityThousandths}‰)
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 font-mono tabular-nums">
                    <div>
                      <p className="font-sans text-[10px] uppercase text-slate-500">Poids brut</p>
                      <p className="font-bold text-slate-950">{formatGrams(tx.grossWeightGrams, 2)}</p>
                    </div>
                    <div>
                      <p className="font-sans text-[10px] uppercase text-slate-500">Base 24K</p>
                      <p className="text-slate-800">{Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F</p>
                    </div>
                    <div className="text-right">
                      <p className="font-sans text-[10px] uppercase text-slate-500">Prix unit.</p>
                      <p className="text-slate-800">{unitCaratPrice.toLocaleString('fr-FR')} F</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Spacious 5-Column Financial Valuation Table (Desktop & A4 Paper) */}
              <div className="hidden sm:block print:block">
                <table className="w-full table-fixed text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-white text-[10.5px] uppercase tracking-wider">
                      <th className="w-[34%] py-2.5 px-3 text-left font-bold rounded-tl-lg print:rounded-none">
                        Désignation &amp; Titre
                      </th>
                      <th className="w-[14%] py-2.5 px-2.5 text-right font-bold">Poids brut</th>
                      <th className="w-[16%] py-2.5 px-2.5 text-right font-bold">Base 24K (/g)</th>
                      <th className="w-[17%] py-2.5 px-2.5 text-right font-bold">Prix unit. (/g)</th>
                      <th className="w-[19%] py-2.5 px-3 text-right font-bold rounded-tr-lg print:rounded-none">
                        Montant Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="border border-t-0 border-slate-300 font-mono tabular-nums bg-white">
                    <tr>
                      <td className="py-3 px-3 font-sans align-top">
                        <p className="font-bold text-slate-950 text-sm">
                          Or — {labelGoldForm(tx.goldForm, lang)}
                        </p>
                        <p className="text-xs font-semibold text-amber-800 mt-0.5">
                          Titre : {caratDisplay.toFixed(1).replace('.', ',')} K ({tx.purityThousandths}‰)
                        </p>
                      </td>
                      <td className="py-3 px-2.5 text-right font-semibold text-slate-950 align-middle">
                        {formatGrams(tx.grossWeightGrams, 2)}
                      </td>
                      <td className="py-3 px-2.5 text-right text-slate-700 align-middle">
                        {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F
                      </td>
                      <td className="py-3 px-2.5 text-right text-slate-700 align-middle">
                        {unitCaratPrice.toLocaleString('fr-FR')} F
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-950 text-sm align-middle">
                        {formatXof(tx.totalXof)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 4-Column Technical Assay Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Pesée Eaux
                  </p>
                  <p className="font-mono font-bold text-slate-950 mt-0.5">
                    {tx.waterWeightGrams && tx.waterWeightGrams > 0
                      ? `${tx.waterWeightGrams.toFixed(2)} g`
                      : 'Non mesurée'}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Densité mesurée
                  </p>
                  <p className="font-mono font-bold text-slate-950 mt-0.5">
                    {tx.density && tx.density > 0 ? `${tx.density.toFixed(3)} g/cm³` : '—'}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Perte / Fonte
                  </p>
                  <p className="font-mono font-bold text-slate-950 mt-0.5">
                    {tx.lossPercent.toFixed(1)} %
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    Or fin net (24K)
                  </p>
                  <p className="font-mono font-bold text-amber-950 mt-0.5">
                    {formatGrams(tx.netPureWeightGrams, 2)}
                  </p>
                </div>
              </div>

              {/* Amount in Words + Financial Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start pt-1">
                <div className="sm:col-span-7 space-y-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-amber-900">
                      {isBuy
                        ? 'Arrêté le présent bordereau à la somme de :'
                        : 'Arrêté la présente facture à la somme de :'}
                    </p>
                    <p className="font-bold text-slate-950 leading-snug">{amountWords}</p>
                  </div>

                  {hasUsdEur && (
                    <p className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                      Contre-valeur :{' '}
                      {(tx.totalXof / shop.usdToXof).toLocaleString('fr-FR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      USD ·{' '}
                      {(tx.totalXof / shop.eurToXof).toLocaleString('fr-FR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      EUR
                    </p>
                  )}

                  {tx.notes && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 break-words">
                      <span className="font-bold text-slate-700 block text-[10px] uppercase tracking-wide mb-0.5">
                        Observation
                      </span>
                      <p className="text-slate-800 leading-relaxed">{tx.notes}</p>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-5 border border-slate-300 rounded-xl overflow-hidden text-sm">
                  <div className="bg-slate-950 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      {isBuy ? 'Net à payer' : 'Total Facture'}
                    </span>
                    <span className="font-mono font-bold text-base sm:text-lg tabular-nums">
                      {formatXof(tx.totalXof)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between border-b border-slate-200 bg-white text-xs">
                    <span className="text-slate-600">
                      {isBuy ? 'Montant versé' : 'Montant encaissé'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-950">
                      {formatXof(tx.paidXof)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between bg-slate-50 text-xs">
                    <span className="font-bold text-slate-700">
                      {isBuy ? 'Reste à payer' : 'Reste à encaisser'}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        tx.remainingXof > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatXof(tx.remainingXof)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Signature Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-10">
                  <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                    Cachet &amp; Signature du Comptoir
                  </p>
                  <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-600">
                    {shop.name} · {tx.createdByName}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-10 sm:text-right print:text-right">
                  <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                    {isBuy
                      ? 'Signature du Fournisseur / Orpailleur'
                      : 'Signature du Client (Lu et approuvé)'}
                  </p>
                  <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-600">
                    {tx.clientName}
                  </div>
                </div>
              </div>

              {/* Official Footer */}
              <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                <span>
                  Merci pour votre confiance · {shop.name}
                  {shop.phone ? ` · ${shop.phone}` : ''}
                </span>
                <span>Réf. {tx.receiptNumber} · Document officiel à conserver</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
