import { useEffect, useRef, useState } from 'react';
import { Bluetooth, FileDown, Palette, Printer, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { A4InvoiceDesign } from '../types/domain';
import { amountToFrenchWords, formatCurrency, formatGrams, formatXof } from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod, t } from '../utils/i18n';
import { A4_INVOICE_DESIGNS, normalizeA4InvoiceDesign } from '../utils/invoiceDesigns';
import { generateReceiptPdf } from '../utils/pdfExport';
import { generateReceiptQrDataUrl } from '../utils/qrCode';
import { isBluetoothPrinterSupported, printReceiptBluetoothEscPos } from '../utils/thermalPrinter';
import { CompanyLogo } from './CompanyLogo';

export function PrintReceiptSheet() {
  const tx = useAppStore((s) => s.printTransaction);
  const printFormat = useAppStore((s) => s.printFormat);
  const setPrintFormat = useAppStore((s) => s.setPrintFormat);
  const shop = useAppStore((s) => s.shop);
  const setA4InvoiceDesign = useAppStore((s) => s.setA4InvoiceDesign);
  const clients = useAppStore((s) => s.clients);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const clearPrintTransaction = useAppStore((s) => s.clearPrintTransaction);
  const [iframePrintBlocked, setIframePrintBlocked] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [blePrinting, setBlePrinting] = useState(false);
  const [bleMessage, setBleMessage] = useState<string | null>(null);
  const openedAtRef = useRef<number>(Date.now());
  const lastPrintClickAtRef = useRef<number>(0);

  useEffect(() => {
    setIframePrintBlocked(false);
    setBleMessage(null);
    openedAtRef.current = Date.now();
    lastPrintClickAtRef.current = 0;
  }, [tx?.id]);

  useEffect(() => {
    if (!tx) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void generateReceiptQrDataUrl(tx, shop, 140)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [tx, shop]);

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

  const a4Design: A4InvoiceDesign = normalizeA4InvoiceDesign(shop.a4InvoiceDesign);
  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  const isBuy = tx.type === 'buy';
  const amountWords = `${amountToFrenchWords(tx.totalXof)} francs CFA`;
  const hasUsdEur = shop.usdToXof > 0 && shop.eurToXof > 0 && tx.totalXof > 0;
  const bleSupported = isBluetoothPrinterSupported();

  const isRoyal = a4Design === 'royal_gold';
  const isModern = a4Design === 'modern_minimal';
  const isOfficial = a4Design === 'official_grid';

  const outerFrameClass = isRoyal
    ? 'border border-stone-300 print:border-stone-400 rounded-lg print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : isModern
    ? 'border border-slate-200 print:border-slate-300 rounded-xl print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : isOfficial
    ? 'border border-slate-800 print:border-black ring-1 ring-inset ring-slate-300 rounded-none overflow-hidden bg-white [print-color-adjust:exact]'
    : 'border border-slate-300 print:border-slate-400 rounded-lg print:rounded-none overflow-hidden bg-white [print-color-adjust:exact]';

  const headerWrapperClass = isRoyal
    ? 'bg-white text-stone-950 px-4 sm:px-7 py-4 sm:py-5 border-b border-stone-200'
    : isModern
    ? 'bg-white text-slate-950 px-4 sm:px-7 py-4 sm:py-5 border-b border-slate-200'
    : isOfficial
    ? 'bg-white text-slate-950 px-4 sm:px-7 py-4 border-b border-slate-400 print:border-black'
    : 'bg-white text-slate-950 px-4 sm:px-7 pt-4 sm:pt-6 pb-4 border-b border-slate-300 print:border-slate-400';

  const cardSurfaceClass = isRoyal
    ? 'p-3 sm:p-3.5 rounded-lg bg-stone-50/40 border border-stone-200 space-y-1 min-w-0'
    : isModern
    ? 'p-3 sm:p-3.5 rounded-lg bg-slate-50/40 border border-slate-100 space-y-1 min-w-0'
    : isOfficial
    ? 'p-3 sm:p-3.5 rounded-none bg-white border border-slate-300 print:border-slate-500 space-y-1 min-w-0'
    : 'p-3 sm:p-3.5 rounded-lg bg-white border border-slate-200 print:border-slate-300 space-y-1 min-w-0';

  const assayTileClass = (accent?: boolean) => {
    if (isRoyal) {
      return accent
        ? 'p-2.5 rounded-lg bg-stone-50 border border-amber-700/50 text-stone-950'
        : 'p-2.5 rounded-lg bg-white border border-stone-200 text-stone-950';
    }
    if (isModern) {
      return accent
        ? 'p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-950'
        : 'p-2.5 rounded-lg bg-white border border-slate-200 text-slate-950';
    }
    if (isOfficial) {
      return accent
        ? 'p-2.5 rounded-none bg-slate-50 border border-slate-500 print:border-black text-slate-950'
        : 'p-2.5 rounded-none bg-white border border-slate-300 print:border-slate-500 text-slate-950';
    }
    return accent
      ? 'p-2.5 rounded-lg bg-slate-50 print:bg-white border border-slate-400 print:border-black text-slate-950'
      : 'p-2.5 rounded-lg bg-white border border-slate-200 print:border-slate-300 text-slate-950';
  };

  const handleBluetoothPrint = async () => {
    setBleMessage(null);
    setBlePrinting(true);
    try {
      const printerName = await printReceiptBluetoothEscPos(tx, shop, lang);
      setBleMessage(`Ticket envoyé à ${printerName}.`);
    } catch (err) {
      setBleMessage(
        err instanceof Error ? err.message : "Échec de l'impression Bluetooth."
      );
    } finally {
      setBlePrinting(false);
    }
  };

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
                className={`min-h-[28px] px-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  printFormat === 'a4'
                    ? 'bg-indigo-600 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(lang, 'printA4')}
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('thermal')}
                className={`min-h-[28px] px-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  printFormat === 'thermal'
                    ? 'bg-indigo-600 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(lang, 'printThermal')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 shrink-0">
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
              onClick={() => void generateReceiptPdf(tx, shop, lang, printFormat, matchedClient)}
              className="min-h-[32px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Télécharger PDF</span>
            </button>
            {bleSupported && (
              <button
                type="button"
                disabled={blePrinting}
                onClick={() => void handleBluetoothPrint()}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
              >
                <Bluetooth className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{blePrinting ? 'Envoi...' : t(lang, 'printBluetooth')}</span>
              </button>
            )}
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

        {/* Live A4 Design Switcher */}
        {printFormat === 'a4' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
              <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
              Design A4 :
            </span>
            {A4_INVOICE_DESIGNS.map((d) => {
              const active = a4Design === d.id;
              const dotClass =
                d.id === 'classic'
                  ? 'bg-slate-800'
                  : d.id === 'royal_gold'
                  ? 'bg-amber-700'
                  : d.id === 'modern_minimal'
                  ? 'bg-slate-400'
                  : 'bg-slate-600';
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setA4InvoiceDesign(d.id)}
                  className={`min-h-[28px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                  <span>{d.shortLabels[lang]}</span>
                </button>
              );
            })}
          </div>
        )}

        {bleMessage && (
          <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1">
            {bleMessage}
          </p>
        )}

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
          className="bg-white text-black font-mono text-xs leading-snug w-[76mm] mx-auto p-3 rounded-lg shadow-lg print:shadow-none print:rounded-none print:p-2 print:block"
        >
          <div className="text-center border-b-2 border-dashed border-black pb-2 mb-2 space-y-0.5">
            {shop.logoDataUrl && (
              <img
                src={shop.logoDataUrl}
                alt={shop.name}
                className="w-11 h-11 object-contain mx-auto mb-1 rounded"
              />
            )}
            <p className="font-extrabold text-base uppercase tracking-tight text-black">
              {shop.name}
            </p>
            {shop.address && <p className="text-[11px] font-semibold text-black">{shop.address}</p>}
            {shop.phone && <p className="text-[11px] font-semibold text-black">Tél: {shop.phone}</p>}
            <p className="font-extrabold text-xs uppercase pt-1.5 border-t border-black mt-1.5">
              {isBuy ? "BORDEREAU D'ACHAT" : 'REÇU DE VENTE'}
            </p>
            <p className="font-extrabold text-sm text-black">{tx.receiptNumber}</p>
            {tx.status === 'cancelled' && (
              <p className="font-extrabold text-xs border border-black py-0.5 uppercase">
                *** DOCUMENT ANNULÉ ***
              </p>
            )}
            <p className="text-[11px] font-semibold text-black">
              {new Date(tx.txDate).toLocaleString('fr-FR')}
            </p>
          </div>

          <div className="space-y-1.5 border-b-2 border-dashed border-black pb-2.5 mb-2.5">
            <div className="flex justify-between gap-2">
              <span className="font-semibold">{isBuy ? 'Fournisseur:' : 'Client:'}</span>
              <span className="font-extrabold text-right">{tx.clientName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">Or / Forme:</span>
              <span className="font-bold text-right">{labelGoldForm(tx.goldForm, lang)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">Poids pesé:</span>
              <span className="font-extrabold text-right">{formatGrams(tx.grossWeightGrams, 2)}</span>
            </div>
            {tx.waterWeightGrams && tx.waterWeightGrams > 0 && (
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Eaux / Densité:</span>
                <span className="font-bold text-right">
                  {tx.waterWeightGrams.toFixed(2)}g ({tx.density?.toFixed(3)})
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="font-semibold">Carat / Titre:</span>
              <span className="font-extrabold text-right">
                {caratDisplay.toFixed(1)}K ({tx.purityThousandths}‰)
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">Basse 24K:</span>
              <span className="font-bold text-right">
                {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">U/Base ({caratDisplay.toFixed(1)}K):</span>
              <span className="font-bold text-right">
                {unitCaratPrice.toLocaleString('fr-FR')} F/g
              </span>
            </div>
            {tx.lossPercent > 0 && (
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Perte / Fonte:</span>
                <span className="font-bold text-right">{tx.lossPercent.toFixed(1)}%</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-b-2 border-dashed border-black pb-2.5 mb-2.5">
            <div className="flex justify-between items-baseline font-extrabold text-sm border-y-2 border-black py-1">
              <span>TOTAL :</span>
              <span>{formatXof(tx.totalXof)}</span>
            </div>
            {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
              <div className="flex justify-between font-bold text-[11px]">
                <span>Devise ({tx.currency}):</span>
                <span>{formatCurrency(tx.originalTotalAmount, tx.currency)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold">
              <span>Payé ({labelPaymentMethod(tx.paymentMethod, lang)}):</span>
              <span className="font-bold">{formatXof(tx.paidXof)}</span>
            </div>
            {tx.advanceDeductedXof && tx.advanceDeductedXof > 0 && (
              <div className="flex justify-between font-bold text-[11px]">
                <span>Avance déduite:</span>
                <span>{formatXof(tx.advanceDeductedXof)}</span>
              </div>
            )}
            <div className="flex justify-between font-extrabold text-xs">
              <span>Reste :</span>
              <span>{formatXof(tx.remainingXof)}</span>
            </div>
          </div>

          {tx.notes && <p className="text-[11px] font-semibold mb-2">Note: {tx.notes}</p>}

          <div className="text-center text-[11px] font-semibold pt-1 space-y-1">
            <p>Opérateur: {tx.createdByName}</p>
            <p className="font-extrabold uppercase">Merci pour votre confiance</p>
            {qrDataUrl && (
              <div className="pt-1 flex flex-col items-center">
                <img
                  src={qrDataUrl}
                  alt={`QR ${tx.receiptNumber}`}
                  className="w-20 h-20 border border-black p-0.5 bg-white"
                />
                <span className="text-[9px] font-bold tracking-tight mt-0.5">
                  Vérif. {tx.receiptNumber}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          id="print-receipt-root"
          className="bg-white text-slate-950 w-full max-w-[190mm] shrink-0 mx-auto rounded-xl shadow-2xl overflow-hidden print:w-[190mm] print:max-w-[190mm] print:shadow-none print:rounded-none print:block"
        >
          {/* Outer A4 Frame */}
          <div className={outerFrameClass}>
            {/* Subtle Top Rule */}
            {isRoyal ? (
              <div className="h-[3px] bg-amber-700/80 print:h-[2px]" />
            ) : isModern ? (
              <div className="h-[2px] bg-slate-300 print:h-[1.5px]" />
            ) : isOfficial ? (
              <div className="bg-slate-50 border-b border-slate-300 text-slate-700 text-[9.5px] font-bold tracking-[0.2em] uppercase text-center py-1">
                Bordereau Officiel de Négoce d&apos;Or
              </div>
            ) : (
              <div className="h-[2px] bg-slate-900 print:bg-black print:h-[1.5px]" />
            )}

            {/* Header Block */}
            <div className={headerWrapperClass}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                  <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="lg" />
                  <div className="min-w-0">
                    <p
                      className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
                        isRoyal
                          ? 'text-amber-800'
                          : isModern
                          ? 'text-slate-500'
                          : 'text-slate-600 print:text-slate-700'
                      }`}
                    >
                      Comptoir d&apos;Or &amp; Négoce de Métaux Précieux
                    </p>
                    <h1 className="text-lg sm:text-xl font-display font-bold tracking-tight uppercase mt-0.5 break-words text-slate-950">
                      {shop.name}
                    </h1>
                    <div className="text-xs sm:text-sm font-normal mt-1 space-y-0.5 break-words text-slate-600 print:text-slate-800">
                      {shop.address && <p>{shop.address}</p>}
                      {shop.phone && <p className="font-medium text-slate-700">Tél : {shop.phone}</p>}
                    </div>
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <span
                    className={`inline-block px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                      isRoyal
                        ? 'rounded border border-amber-700/50 bg-stone-50 text-amber-900'
                        : isModern
                        ? 'rounded-md border border-slate-300 bg-slate-50 text-slate-800'
                        : isOfficial
                        ? 'rounded-none border border-slate-800 bg-white text-slate-900'
                        : 'rounded border border-slate-800 bg-white text-slate-950 print:border-black'
                    }`}
                  >
                    {isBuy ? "Bordereau d'Achat" : 'Facture de Vente'}
                  </span>
                  <p
                    className={`font-mono font-bold text-base sm:text-lg mt-2 ${
                      isRoyal ? 'text-amber-900' : 'text-slate-950'
                    }`}
                  >
                    {tx.receiptNumber}
                  </p>
                  <p className="text-xs text-slate-600 print:text-slate-800">
                    Émis le{' '}
                    {new Date(tx.txDate).toLocaleString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wide mt-0.5 text-slate-900">
                    Statut :{' '}
                    {tx.status === 'cancelled'
                      ? 'Document Annulé'
                      : tx.remainingXof > 0
                      ? 'Crédit Partiel'
                      : 'Soldé'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-7 print:p-6 space-y-4 sm:space-y-5">
              {/* Two-Column Party & Operation Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div className={cardSurfaceClass}>
                  <p
                    className={`uppercase tracking-wider font-bold text-[10.5px] ${
                      isRoyal
                        ? 'text-amber-800'
                        : isModern
                        ? 'text-slate-500'
                        : 'text-slate-600 print:text-slate-800'
                    }`}
                  >
                    {isBuy ? 'Fournisseur / Orpailleur' : 'Client / Acheteur'}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-slate-950 break-words">
                    {tx.clientName}
                  </p>
                  {matchedClient?.phone && (
                    <p className="font-normal text-slate-700 print:text-black">
                      Tél : {matchedClient.phone}
                    </p>
                  )}
                  {matchedClient?.address && (
                    <p className="font-normal text-slate-700 print:text-black break-words">
                      Adresse : {matchedClient.address}
                    </p>
                  )}
                  {matchedClient?.idNumber && (
                    <p className="text-slate-700 print:text-black font-mono text-xs">
                      Pièce N° : {matchedClient.idNumber}
                    </p>
                  )}
                </div>

                <div className={cardSurfaceClass}>
                  <p
                    className={`uppercase tracking-wider font-bold text-[10.5px] ${
                      isRoyal
                        ? 'text-amber-800'
                        : isModern
                        ? 'text-slate-500'
                        : 'text-slate-600 print:text-slate-800'
                    }`}
                  >
                    Références de l&apos;opération
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 print:text-slate-800">Nature</span>
                    <span className="font-semibold text-slate-950 text-right">
                      Or ({labelGoldForm(tx.goldForm, lang)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 print:text-slate-800">
                      Mode de règlement
                    </span>
                    <span className="font-semibold text-slate-950 text-right">
                      {labelPaymentMethod(tx.paymentMethod, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 print:text-slate-800">Opérateur</span>
                    <span className="font-semibold text-slate-950 text-right truncate">
                      {tx.createdByName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile Valuation Card */}
              <div
                className={`sm:hidden print:hidden overflow-hidden bg-white ${
                  isRoyal
                    ? 'rounded-lg border border-stone-300'
                    : isModern
                    ? 'rounded-lg border border-slate-200'
                    : isOfficial
                    ? 'rounded-none border border-slate-400'
                    : 'rounded-lg border border-slate-300'
                }`}
              >
                <div
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider border-b ${
                    isRoyal
                      ? 'bg-stone-50 text-stone-900 border-stone-200'
                      : 'bg-slate-50 text-slate-900 border-slate-200'
                  }`}
                >
                  <span>Désignation &amp; Évaluation</span>
                  <span className="font-mono">{formatXof(tx.totalXof)}</span>
                </div>
                <div className="p-3 space-y-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-950 text-sm">
                      Or — {labelGoldForm(tx.goldForm, lang)}
                    </p>
                    <p className="font-medium text-slate-700">
                      Titre : {caratDisplay.toFixed(1).replace('.', ',')} K ({tx.purityThousandths}‰)
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 font-mono tabular-nums">
                    <div>
                      <p className="font-sans text-[10.5px] font-semibold uppercase text-slate-500">
                        Poids brut
                      </p>
                      <p className="font-bold text-slate-950">
                        {formatGrams(tx.grossWeightGrams, 2)}
                      </p>
                    </div>
                    <div>
                      <p className="font-sans text-[10.5px] font-semibold uppercase text-slate-500">
                        Base 24K
                      </p>
                      <p className="font-semibold text-slate-900">
                        {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-sans text-[10.5px] font-semibold uppercase text-slate-500">
                        Prix unit.
                      </p>
                      <p className="font-semibold text-slate-900">
                        {unitCaratPrice.toLocaleString('fr-FR')} F
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Spacious 5-Column Financial Valuation Table (Desktop & A4 Paper) */}
              <div className="hidden sm:block print:block">
                <table
                  className={`w-full table-fixed text-xs sm:text-sm border-collapse ${
                    isRoyal
                      ? 'border border-stone-300'
                      : isModern
                      ? 'border-y border-slate-300'
                      : isOfficial
                      ? 'border border-slate-500 print:border-black'
                      : 'border border-slate-300 print:border-slate-500'
                  }`}
                >
                  <thead>
                    <tr
                      className={`text-[10.5px] uppercase tracking-wider ${
                        isRoyal
                          ? 'bg-stone-50 text-stone-800 border-b border-stone-300'
                          : isModern
                          ? 'bg-white text-slate-600 border-b border-slate-300'
                          : isOfficial
                          ? 'bg-slate-50 text-slate-900 border-b border-slate-400 print:border-black'
                          : 'bg-slate-50 print:bg-white text-slate-800 border-b border-slate-300 print:border-black'
                      }`}
                    >
                      <th
                        className={`w-[34%] py-2.5 px-3 text-left font-bold ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        Désignation &amp; Titre
                      </th>
                      <th
                        className={`w-[14%] py-2.5 px-2.5 text-right font-bold ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        Poids brut
                      </th>
                      <th
                        className={`w-[16%] py-2.5 px-2.5 text-right font-bold ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        Base 24K (/g)
                      </th>
                      <th
                        className={`w-[17%] py-2.5 px-2.5 text-right font-bold ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        Prix unit. (/g)
                      </th>
                      <th className="w-[19%] py-2.5 px-3 text-right font-bold">
                        Montant Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums bg-white text-slate-950">
                    <tr>
                      <td
                        className={`py-3 px-3 font-sans align-top ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        <p className="font-bold text-slate-950 text-sm">
                          Or — {labelGoldForm(tx.goldForm, lang)}
                        </p>
                        <p className="text-xs font-medium text-slate-600 print:text-slate-800 mt-0.5">
                          Titre : {caratDisplay.toFixed(1).replace('.', ',')} K ({tx.purityThousandths}‰)
                        </p>
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right font-semibold text-slate-950 align-middle ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        {formatGrams(tx.grossWeightGrams, 2)}
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right font-semibold text-slate-950 align-middle ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right font-semibold text-slate-950 align-middle ${
                          isModern ? '' : isRoyal ? 'border-r border-stone-200' : 'border-r border-slate-200 print:border-slate-400'
                        }`}
                      >
                        {unitCaratPrice.toLocaleString('fr-FR')} F
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold text-sm sm:text-base align-middle ${
                          isRoyal ? 'text-amber-900' : 'text-slate-950'
                        }`}
                      >
                        {formatXof(tx.totalXof)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 4-Column Technical Assay Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className={assayTileClass(false)}>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 print:text-slate-700">
                    Pesée Eaux
                  </p>
                  <p className="font-mono font-bold text-sm text-slate-950 mt-0.5">
                    {tx.waterWeightGrams && tx.waterWeightGrams > 0
                      ? `${tx.waterWeightGrams.toFixed(2)} g`
                      : 'Non mesurée'}
                  </p>
                </div>
                <div className={assayTileClass(false)}>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 print:text-slate-700">
                    Densité mesurée
                  </p>
                  <p className="font-mono font-bold text-sm text-slate-950 mt-0.5">
                    {tx.density && tx.density > 0 ? `${tx.density.toFixed(3)} g/cm³` : '—'}
                  </p>
                </div>
                <div className={assayTileClass(false)}>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 print:text-slate-700">
                    Perte / Fonte
                  </p>
                  <p className="font-mono font-bold text-sm text-slate-950 mt-0.5">
                    {tx.lossPercent.toFixed(1)} %
                  </p>
                </div>
                <div className={assayTileClass(true)}>
                  <p
                    className={`text-[10.5px] font-bold uppercase tracking-wide ${
                      isRoyal ? 'text-amber-800' : 'text-slate-600'
                    }`}
                  >
                    Or fin net (24K)
                  </p>
                  <p className="font-mono font-bold text-sm text-slate-950 mt-0.5">
                    {formatGrams(tx.netPureWeightGrams, 2)}
                  </p>
                </div>
              </div>

              {/* Amount in Words + Financial Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start pt-1">
                <div className="sm:col-span-7 space-y-2.5 text-xs sm:text-sm">
                  <div
                    className={`p-3 space-y-1 ${
                      isRoyal
                        ? 'rounded-lg bg-stone-50/50 border border-stone-200'
                        : isModern
                        ? 'rounded-lg bg-slate-50/50 border border-slate-200'
                        : isOfficial
                        ? 'rounded-none bg-white border border-slate-300 print:border-slate-500'
                        : 'rounded-lg bg-white border border-slate-200 print:border-slate-400'
                    }`}
                  >
                    <p
                      className={`text-[10.5px] font-bold uppercase tracking-wide ${
                        isRoyal
                          ? 'text-amber-800'
                          : 'text-slate-600 print:text-slate-800'
                      }`}
                    >
                      {isBuy
                        ? 'Arrêté le présent bordereau à la somme de :'
                        : 'Arrêté la présente facture à la somme de :'}
                    </p>
                    <p className="font-bold text-slate-950 leading-snug">{amountWords}</p>
                  </div>

                  {hasUsdEur && (
                    <p className="text-xs font-medium text-slate-700 print:text-black font-mono tabular-nums">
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
                    <div
                      className={`p-3 bg-white break-words ${
                        isRoyal
                          ? 'rounded-lg border border-stone-200'
                          : isModern
                          ? 'rounded-lg border border-slate-200'
                          : isOfficial
                          ? 'rounded-none border border-slate-300 print:border-slate-500'
                          : 'rounded-lg border border-slate-200 print:border-slate-400'
                      }`}
                    >
                      <span className="font-bold text-slate-600 block text-[10.5px] uppercase tracking-wide mb-0.5">
                        Observation
                      </span>
                      <p className="font-normal text-slate-900 leading-relaxed">{tx.notes}</p>
                    </div>
                  )}
                </div>

                <div
                  className={`sm:col-span-5 overflow-hidden text-sm bg-white ${
                    isRoyal
                      ? 'border border-stone-300 rounded-lg print:rounded-none'
                      : isModern
                      ? 'border border-slate-200 rounded-lg print:rounded-none'
                      : isOfficial
                      ? 'border border-slate-500 print:border-black rounded-none'
                      : 'border border-slate-300 print:border-slate-500 rounded-lg print:rounded-none'
                  }`}
                >
                  <div
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                      isRoyal
                        ? 'bg-stone-50 text-stone-950 border-b border-amber-700/40'
                        : isModern
                        ? 'bg-slate-50 text-slate-950 border-b border-slate-200'
                        : isOfficial
                        ? 'bg-slate-50 text-slate-950 border-b border-slate-400 print:border-black'
                        : 'bg-slate-50 print:bg-white text-slate-950 border-b border-slate-300 print:border-black'
                    }`}
                  >
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isRoyal ? 'text-amber-900' : 'text-slate-700'
                      }`}
                    >
                      {isBuy ? 'Net à payer' : 'Total Facture'}
                    </span>
                    <span
                      className={`font-mono font-bold text-base sm:text-lg tabular-nums ${
                        isRoyal ? 'text-amber-900' : 'text-slate-950'
                      }`}
                    >
                      {formatXof(tx.totalXof)}
                    </span>
                  </div>
                  {tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined && (
                    <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-slate-200 print:border-slate-400 bg-white text-xs">
                      <span className="text-slate-600 print:text-slate-800">
                        Montant devise ({tx.currency})
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-950">
                        {formatCurrency(tx.originalTotalAmount, tx.currency)}
                      </span>
                    </div>
                  )}
                  <div className="px-3.5 py-2 flex items-center justify-between border-b border-slate-200 print:border-slate-400 bg-white text-xs sm:text-sm">
                    <span className="text-slate-600 print:text-slate-800">
                      {isBuy ? 'Montant versé' : 'Montant encaissé'}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-950">
                      {formatXof(tx.paidXof)}
                    </span>
                  </div>
                  {tx.advanceDeductedXof && tx.advanceDeductedXof > 0 && (
                    <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-slate-200 print:border-slate-400 bg-white text-xs">
                      <span className="text-slate-600 print:text-slate-800">
                        Avance terrain déduite
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-950">
                        {formatXof(tx.advanceDeductedXof)}
                      </span>
                    </div>
                  )}
                  <div className="px-3.5 py-2 flex items-center justify-between bg-white text-xs sm:text-sm">
                    <span className="font-bold text-slate-950">
                      {isBuy ? 'Reste à payer' : 'Reste à encaisser'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-950">
                      {formatXof(tx.remainingXof)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Signature Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-3 text-xs">
                <div
                  className={`p-3 flex flex-col justify-between min-h-[104px] bg-white ${
                    isRoyal
                      ? 'rounded-lg border border-stone-200'
                      : isModern
                      ? 'rounded-lg border border-slate-200'
                      : isOfficial
                      ? 'rounded-none border border-slate-300 print:border-slate-500'
                      : 'rounded-lg border border-slate-200 print:border-slate-400'
                  }`}
                >
                  <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                    {isOfficial ? 'Visa & Cachet du Comptoir' : 'Cachet & Signature du Comptoir'}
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
                  <div className="border-t border-dashed border-slate-400 print:border-slate-600 pt-1 text-xs font-medium text-slate-700 print:text-black">
                    {shop.name} · {tx.createdByName}
                  </div>
                </div>
                <div
                  className={`p-3 space-y-10 sm:text-right print:text-right bg-white ${
                    isRoyal
                      ? 'rounded-lg border border-stone-200'
                      : isModern
                      ? 'rounded-lg border border-slate-200'
                      : isOfficial
                      ? 'rounded-none border border-slate-300 print:border-slate-500'
                      : 'rounded-lg border border-slate-200 print:border-slate-400'
                  }`}
                >
                  <p className="font-bold uppercase tracking-wide text-slate-700 text-[10.5px]">
                    {isBuy
                      ? 'Signature du Fournisseur / Orpailleur'
                      : 'Signature du Client (Lu et approuvé)'}
                  </p>
                  <div className="border-t border-dashed border-slate-400 print:border-slate-600 pt-1 text-xs font-medium text-slate-700 print:text-black">
                    {tx.clientName}
                  </div>
                </div>
              </div>

              {/* Official Footer + Offline Anti-Fraud QR */}
              <div
                className={`pt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 print:text-slate-800 ${
                  isRoyal
                    ? 'border-t border-stone-200'
                    : 'border-t border-slate-200 print:border-slate-400'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="font-medium text-slate-700">
                    Merci pour votre confiance · {shop.name}
                    {shop.phone ? ` · ${shop.phone}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Réf. {tx.receiptNumber} · Document officiel à conserver (QR vérifiable hors ligne)
                  </p>
                </div>
                {qrDataUrl && (
                  <div
                    className={`flex items-center gap-2 p-1 bg-white shrink-0 ${
                      isRoyal
                        ? 'border border-stone-300 rounded'
                        : isModern
                        ? 'border border-slate-200 rounded-md'
                        : isOfficial
                        ? 'border border-slate-400 rounded-none'
                        : 'border border-slate-300 rounded'
                    }`}
                  >
                    <img
                      src={qrDataUrl}
                      alt={`QR ${tx.receiptNumber}`}
                      className="w-14 h-14 bg-white"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
