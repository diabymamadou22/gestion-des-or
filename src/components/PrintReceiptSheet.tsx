import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { formatGrams, formatXof } from '../utils/goldMath';
import { labelGoldForm, labelPaymentMethod } from '../utils/i18n';
import { CompanyLogo } from './CompanyLogo';

export function PrintReceiptSheet() {
  const tx = useAppStore((s) => s.printTransaction);
  const shop = useAppStore((s) => s.shop);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const clearPrintTransaction = useAppStore((s) => s.clearPrintTransaction);

  useEffect(() => {
    const onAfterPrint = () => {
      clearPrintTransaction();
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [clearPrintTransaction]);

  if (!tx) return null;

  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  const isBuy = tx.type === 'buy';

  return (
    <div id="print-receipt-root" className="hidden print:block bg-white text-slate-950 p-6 max-w-3xl mx-auto">
      {/* Luxury Outer Border Frame */}
      <div className="border border-slate-300 rounded-xl p-8 space-y-6 bg-white">
        {/* Top Executive Header */}
        <div className="flex items-start justify-between gap-6 pb-5 border-b-2 border-amber-700">
          <div className="flex items-center gap-4">
            <CompanyLogo name={shop.name} logoDataUrl={shop.logoDataUrl} size="lg" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-800">
                Comptoir d&apos;Or &amp; Négoce
              </p>
              <h1 className="text-2xl font-display font-bold tracking-tight text-slate-950 uppercase mt-0.5">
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
            <p className="font-mono font-bold text-lg text-slate-950 mt-2">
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
        <div className="grid grid-cols-3 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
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
          <div className="text-right">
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
        <div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-950 text-white text-xs uppercase tracking-wider">
                <th className="py-2.5 px-3 text-left font-bold rounded-tl-lg">Désignation</th>
                <th className="py-2.5 px-3 text-right font-bold">Poids (g)</th>
                <th className="py-2.5 px-3 text-right font-bold">Eaux / Densité</th>
                <th className="py-2.5 px-3 text-right font-bold">Carat</th>
                <th className="py-2.5 px-3 text-right font-bold">Base 24K</th>
                <th className="py-2.5 px-3 text-right font-bold">U/Base</th>
                <th className="py-2.5 px-3 text-right font-bold rounded-tr-lg">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 border-b border-slate-300 font-mono tabular-nums">
              <tr>
                <td className="py-3.5 px-3 font-sans">
                  <p className="font-bold text-slate-950">
                    Or · {labelGoldForm(tx.goldForm, lang)}
                  </p>
                  {tx.lossPercent > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Déduction fonte/perte : {tx.lossPercent.toFixed(1)}%
                    </p>
                  )}
                </td>
                <td className="py-3.5 px-3 text-right font-semibold">
                  {formatGrams(tx.grossWeightGrams, 2)}
                </td>
                <td className="py-3.5 px-3 text-right text-xs text-slate-600">
                  {tx.waterWeightGrams && tx.waterWeightGrams > 0
                    ? `${tx.waterWeightGrams.toFixed(2)}g · ${tx.density ? tx.density.toFixed(3) : '—'}`
                    : '—'}
                </td>
                <td className="py-3.5 px-3 text-right font-bold text-amber-800">
                  {caratDisplay.toFixed(1)}K ({tx.purityThousandths}‰)
                </td>
                <td className="py-3.5 px-3 text-right">
                  {Math.round(tx.unitPriceXof).toLocaleString('fr-FR')}
                </td>
                <td className="py-3.5 px-3 text-right">
                  {unitCaratPrice.toLocaleString('fr-FR')}
                </td>
                <td className="py-3.5 px-3 text-right font-bold text-slate-950">
                  {formatXof(tx.totalXof)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Totals & Payment Summary */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-2">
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

          <div className="w-72 border border-slate-300 rounded-xl overflow-hidden text-sm">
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
        <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200 text-xs">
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
  );
}
