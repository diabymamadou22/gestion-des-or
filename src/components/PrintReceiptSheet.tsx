import { useEffect, useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatGrams, formatXof } from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../utils/i18n';
import { generateReceiptPdf } from '../utils/pdfExport';
import { CompanyLogo } from './CompanyLogo';

export function PrintReceiptSheet() {
  const tx = useAppStore((s) => s.printTransaction);
  const printFormat = useAppStore((s) => s.printFormat);
  const setPrintFormat = useAppStore((s) => s.setPrintFormat);
  const shop = useAppStore((s) => s.shop);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const clearPrintTransaction = useAppStore((s) => s.clearPrintTransaction);
  const [iframePrintBlocked, setIframePrintBlocked] = useState(false);

  useEffect(() => {
    setIframePrintBlocked(false);
  }, [tx?.id]);

  useEffect(() => {
    const onAfterPrint = () => {
      setIframePrintBlocked(false);
      clearPrintTransaction();
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [clearPrintTransaction]);

  if (!tx) return null;

  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  const isBuy = tx.type === 'buy';

  const handlePrintClick = () => {
    const startedAt = Date.now();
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
      <div className="w-full max-w-3xl mb-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 print:hidden no-print">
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
              onClick={() => generateReceiptPdf(tx, shop, lang, printFormat)}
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
          className="bg-white text-slate-950 p-4 sm:p-6 w-full max-w-3xl mx-auto rounded-xl shadow-lg print:shadow-none print:rounded-none print:p-6 print:block"
        >
          {/* Luxury Outer Border Frame */}
          <div className="border border-slate-300 rounded-xl p-5 sm:p-8 space-y-5 sm:space-y-6 bg-white">
            {/* Top Executive Header */}
            <div className="flex items-start justify-between gap-4 sm:gap-6 pb-4 sm:pb-5 border-b-2 border-amber-700">
              <div className="flex items-center gap-3 sm:gap-4">
                <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="lg" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-800">
                    Comptoir d&apos;Or &amp; Négoce
                  </p>
                  <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-950 uppercase mt-0.5">
                    {shop.name}
                  </h1>
                  <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                    {shop.address && <p>{shop.address}</p>}
                    {shop.phone && <p>Tél : {shop.phone}</p>}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span
                  className={`inline-block px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider ${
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
                <p className="text-xs text-slate-600">
                  {new Date(tx.txDate).toLocaleString('fr-FR')}
                </p>
                {tx.status === 'cancelled' && (
                  <p className="text-xs font-bold text-red-700 uppercase mt-1">
                    Document Annulé
                  </p>
                )}
              </div>
            </div>

            {/* Client & Payment Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <p className="uppercase tracking-wide text-slate-500 font-bold text-[10px]">
                  {isBuy ? 'Orpailleur / Fournisseur' : 'Client / Acheteur'}
                </p>
                <p className="text-sm font-bold text-slate-950 mt-1">{tx.clientName}</p>
              </div>
              <div>
                <p className="uppercase tracking-wide text-slate-500 font-bold text-[10px]">
                  Mode de règlement
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {labelPaymentMethod(tx.paymentMethod, lang)}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="uppercase tracking-wide text-slate-500 font-bold text-[10px]">
                  Opérateur &amp; Statut
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {tx.createdByName} ·{' '}
                  <span className={tx.remainingXof > 0 ? 'text-red-700 font-bold' : 'text-emerald-700 font-bold'}>
                    {tx.status === 'cancelled'
                      ? 'Annulé'
                      : tx.remainingXof > 0
                      ? 'Crédit partiel'
                      : 'Soldé'}
                  </span>
                </p>
              </div>
            </div>

            {/* Assay & Pricing Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-950 text-white text-[11px] sm:text-xs uppercase tracking-wider">
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-left font-bold rounded-tl-lg">Désignation</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold">Poids (g)</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold">Eaux / Densité</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold">Carat</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold">Base 24K</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold">U/Base</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-bold rounded-tr-lg">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 border-b border-slate-300 font-mono tabular-nums">
                  <tr>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 font-sans">
                      <p className="font-bold text-slate-950">
                        Or · {labelGoldForm(tx.goldForm, lang)}
                      </p>
                      {tx.lossPercent > 0 && (
                        <p className="text-[11px] text-slate-500">
                          Déduction fonte/perte : {tx.lossPercent.toFixed(1)}%
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right font-semibold">
                      {formatGrams(tx.grossWeightGrams, 2)}
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right text-xs text-slate-600">
                      {tx.waterWeightGrams && tx.waterWeightGrams > 0
                        ? `${tx.waterWeightGrams.toFixed(2)}g · ${tx.density ? tx.density.toFixed(3) : '—'}`
                        : '—'}
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right font-bold text-amber-800">
                      {caratDisplay.toFixed(1)}K ({tx.purityThousandths}‰)
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right">
                      {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right">
                      {unitCaratPrice.toLocaleString('fr-FR')}
                    </td>
                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-3 text-right font-bold text-slate-950">
                      {formatXof(tx.totalXof)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Totals & Payment Summary */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 sm:gap-6 pt-2">
              <div className="flex-1 text-xs text-slate-600 space-y-2">
                <p className="font-semibold text-slate-800">
                  Équivalent or fin (24K net) :{' '}
                  <span className="font-mono font-bold text-slate-950">
                    {formatGrams(tx.netPureWeightGrams, 2)}
                  </span>
                </p>
                {tx.notes && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-bold text-slate-700">Observation : </span>
                    <span>{tx.notes}</span>
                  </div>
                )}
              </div>

              <div className="w-full sm:w-72 border border-slate-300 rounded-xl overflow-hidden text-sm">
                <div className="bg-slate-950 text-white px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Montant Total
                  </span>
                  <span className="font-mono font-bold text-lg tabular-nums">
                    {formatXof(tx.totalXof)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 bg-white">
                  <span className="text-xs text-slate-600">Montant payé</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {formatXof(tx.paidXof)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between bg-slate-50">
                  <span className="text-xs font-bold text-slate-700">Reste à payer</span>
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

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-6 sm:gap-8 pt-6 border-t border-slate-200 text-xs">
              <div className="space-y-12">
                <p className="font-bold uppercase tracking-wide text-slate-700">
                  Cachet &amp; Signature du Comptoir
                </p>
                <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-500">
                  {shop.name}
                </div>
              </div>
              <div className="space-y-12 text-right">
                <p className="font-bold uppercase tracking-wide text-slate-700">
                  Signature du Client / Orpailleur
                </p>
                <div className="border-t border-dashed border-slate-400 pt-1 text-[11px] text-slate-500">
                  {tx.clientName}
                </div>
              </div>
            </div>

            {/* Legal Footer */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
              <span>Merci pour votre confiance · {shop.name}</span>
              <span>Document officiel à conserver</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
