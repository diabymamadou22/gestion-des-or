import { jsPDF } from 'jspdf';
import { getDefaultLogoPngDataUrl } from '../components/CompanyLogo';
import type {
  CashExpense,
  GoldTransaction,
  Language,
  PrintFormat,
  ShopConfig,
} from '../types/domain';
import { formatGrams, formatXof } from './goldMath';
import { labelGoldForm, labelPaymentMethod } from './i18n';

export function generateReceiptPdf(
  tx: GoldTransaction,
  shop: ShopConfig,
  lang: Language = 'fr',
  format: PrintFormat = 'a4'
): void {
  const isBuy = tx.type === 'buy';
  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));

  if (format === 'thermal') {
    const doc = new jsPDF({ unit: 'mm', format: [80, 150] });
    let y = 8;
    const left = 5;
    const right = 75;
    const center = 40;

    doc.setFont('courier', 'bold');
    doc.setFontSize(11);
    doc.text(shop.name.toUpperCase().slice(0, 26), center, y, { align: 'center' });
    y += 4.5;

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    if (shop.address) {
      doc.text(shop.address.slice(0, 34), center, y, { align: 'center' });
      y += 3.8;
    }
    if (shop.phone) {
      doc.text(`Tel: ${shop.phone}`, center, y, { align: 'center' });
      y += 3.8;
    }

    y += 1;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.text(isBuy ? "BORDEREAU D'ACHAT" : 'RECU DE VENTE', center, y, { align: 'center' });
    y += 4;
    doc.text(tx.receiptNumber, center, y, { align: 'center' });
    y += 3.8;
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.text(new Date(tx.txDate).toLocaleString('fr-FR'), center, y, { align: 'center' });
    y += 3;

    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, y, right, y);
    doc.setLineDashPattern([], 0);
    y += 4.5;

    const lineRow = (label: string, value: string, bold = false) => {
      doc.setFont('courier', bold ? 'bold' : 'normal');
      doc.setFontSize(8.5);
      doc.text(label, left, y);
      doc.text(value, right, y, { align: 'right' });
      y += 4.5;
    };

    lineRow(isBuy ? 'Fournisseur:' : 'Client:', tx.clientName.slice(0, 20), true);
    lineRow('Forme:', labelGoldForm(tx.goldForm, lang));
    lineRow('Poids pese:', formatGrams(tx.grossWeightGrams, 2), true);
    if (tx.waterWeightGrams && tx.waterWeightGrams > 0) {
      lineRow('Eaux / Dens:', `${tx.waterWeightGrams.toFixed(2)}g (${tx.density?.toFixed(3) ?? '-'})`);
    }
    lineRow('Carat / Titre:', `${caratDisplay.toFixed(1)}K (${tx.purityThousandths})`, true);
    lineRow('Basse 24K:', `${Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F`);
    lineRow(`U/Base (${caratDisplay.toFixed(1)}K):`, `${unitCaratPrice.toLocaleString('fr-FR')} F/g`);
    if (tx.lossPercent > 0) {
      lineRow('Perte / Fonte:', `${tx.lossPercent.toFixed(1)}%`);
    }

    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, y - 1, right, y - 1);
    doc.setLineDashPattern([], 0);
    y += 3.5;

    lineRow('TOTAL:', formatXof(tx.totalXof), true);
    lineRow(`Paye (${labelPaymentMethod(tx.paymentMethod, lang).slice(0, 12)}):`, formatXof(tx.paidXof));
    lineRow('Reste:', formatXof(tx.remainingXof), true);

    y += 2;
    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, y - 1, right, y - 1);
    doc.setLineDashPattern([], 0);
    y += 4;

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Operateur: ${tx.createdByName}`, center, y, { align: 'center' });
    y += 4;
    doc.setFont('courier', 'bold');
    doc.text('Merci pour votre confiance', center, y, { align: 'center' });

    doc.save(`${tx.receiptNumber}_80mm.pdf`);
    return;
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;
  const rightX = pageW - margin - 6;
  const leftX = margin + 6;

  // Outer luxury border frame
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, 14, contentW, 266, 3, 3, 'S');

  // Top gold accent bar
  doc.setFillColor(180, 83, 9);
  doc.rect(margin, 14, contentW, 2.5, 'F');

  // Company logo (custom uploaded logo or golden hexagonal monogram)
  const logoSrc = shop.logoDataUrl || getDefaultLogoPngDataUrl(shop.name);
  if (logoSrc) {
    try {
      const fmt = logoSrc.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, leftX, 23, 20, 20);
    } catch {
      // Skip malformed image silently
    }
  }

  // Shop header text
  const headerTextX = logoSrc ? leftX + 25 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(180, 83, 9);
  doc.text("COMPTOIR D'OR & NEGOCE", headerTextX, 27);

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(shop.name.toUpperCase(), headerTextX, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  let subY = 39;
  if (shop.address) {
    doc.text(shop.address, headerTextX, subY);
    subY += 4.5;
  }
  if (shop.phone) {
    doc.text(`Tél : ${shop.phone}`, headerTextX, subY);
  }

  // Right-side document badge & receipt info
  const badgeText = isBuy ? "BORDEREAU D'ACHAT" : 'FACTURE DE VENTE';
  if (isBuy) {
    doc.setFillColor(254, 243, 199);
    doc.setTextColor(146, 64, 14);
  } else {
    doc.setFillColor(15, 23, 42);
    doc.setTextColor(252, 211, 77);
  }
  doc.roundedRect(rightX - 46, 22, 46, 7.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(badgeText, rightX - 23, 27, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text(tx.receiptNumber, rightX, 36.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(new Date(tx.txDate).toLocaleString('fr-FR'), rightX, 42, { align: 'right' });

  if (tx.status === 'cancelled') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(185, 28, 28);
    doc.text('DOCUMENT ANNULÉ', rightX, 47.5, { align: 'right' });
  }

  // Gold horizontal divider
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.6);
  doc.line(leftX, 51, rightX, 51);

  // Client & payment metadata box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftX, 57, rightX - leftX, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(isBuy ? 'ORPAILLEUR / FOURNISSEUR' : 'CLIENT / ACHETEUR', leftX + 4, 63);
  doc.text('MODE DE RÈGLEMENT', leftX + 68, 63);
  doc.text('OPÉRATEUR & STATUT', rightX - 4, 63, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(tx.clientName.slice(0, 28), leftX + 4, 71);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(labelPaymentMethod(tx.paymentMethod, lang), leftX + 68, 71);

  const statusLabel =
    tx.status === 'cancelled'
      ? 'Annulé'
      : tx.remainingXof > 0
      ? 'Crédit partiel'
      : 'Soldé';
  doc.setFont('helvetica', 'bold');
  if (tx.remainingXof > 0 || tx.status === 'cancelled') {
    doc.setTextColor(185, 28, 28);
  } else {
    doc.setTextColor(4, 120, 87);
  }
  doc.text(`${tx.createdByName} - ${statusLabel}`, rightX - 4, 71, { align: 'right' });

  // Assay & pricing table header
  let y = 89;
  const tableW = rightX - leftX;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(leftX, y, tableW, 10, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('DÉSIGNATION', leftX + 3, y + 6.5);
  doc.text('POIDS (g)', leftX + 54, y + 6.5, { align: 'right' });
  doc.text('EAUX / DENSITÉ', leftX + 86, y + 6.5, { align: 'right' });
  doc.text('CARAT', leftX + 109, y + 6.5, { align: 'right' });
  doc.text('BASE 24K', leftX + 132, y + 6.5, { align: 'right' });
  doc.text('U/BASE', leftX + 153, y + 6.5, { align: 'right' });
  doc.text('MONTANT', rightX - 3, y + 6.5, { align: 'right' });

  // Assay row
  y += 10;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.rect(leftX, y, tableW, 18, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Or - ${labelGoldForm(tx.goldForm, lang)}`, leftX + 3, y + 7.5);
  if (tx.lossPercent > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Fonte/perte : ${tx.lossPercent.toFixed(1)}%`, leftX + 3, y + 13);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Titre : ${tx.purityThousandths} / 1000`, leftX + 3, y + 13);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatGrams(tx.grossWeightGrams, 2), leftX + 54, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const waterDensityText =
    tx.waterWeightGrams && tx.waterWeightGrams > 0
      ? `${tx.waterWeightGrams.toFixed(2)}g / ${tx.density ? tx.density.toFixed(3) : '-'}`
      : '-';
  doc.text(waterDensityText, leftX + 86, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(180, 83, 9);
  doc.text(`${caratDisplay.toFixed(1)}K`, leftX + 109, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(Math.round(tx.unitPriceXof).toLocaleString('fr-FR'), leftX + 132, y + 10, {
    align: 'right',
  });
  doc.text(unitCaratPrice.toLocaleString('fr-FR'), leftX + 153, y + 10, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.text(formatXof(tx.totalXof), rightX - 3, y + 10, { align: 'right' });

  // Details & Totals section
  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Équivalent or fin (24K net) :', leftX, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatGrams(tx.netPureWeightGrams, 2), leftX + 47, y + 5);

  if (tx.notes) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(leftX, y + 10, 82, 22, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('Observation :', leftX + 3, y + 15.5);
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(tx.notes.slice(0, 140), 76), leftX + 3, y + 20.5);
  }

  // Right-side summary box
  const boxX = rightX - 74;
  const boxW = 74;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(boxX, y, boxW, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(251, 191, 36);
  doc.text('MONTANT TOTAL', boxX + 4, y + 7.5);
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(formatXof(tx.totalXof), rightX - 4, y + 7.8, { align: 'right' });

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.rect(boxX, y + 12, boxW, 10, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Montant payé', boxX + 4, y + 18.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatXof(tx.paidXof), rightX - 4, y + 18.5, { align: 'right' });

  doc.setFillColor(248, 250, 252);
  doc.rect(boxX, y + 22, boxW, 10, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text('Reste à payer', boxX + 4, y + 28.5);
  if (tx.remainingXof > 0) {
    doc.setTextColor(185, 28, 28);
  } else {
    doc.setTextColor(4, 120, 87);
  }
  doc.text(formatXof(tx.remainingXof), rightX - 4, y + 28.5, { align: 'right' });

  // Dual signature section
  const sigY = 220;
  doc.setDrawColor(226, 232, 240);
  doc.line(leftX, sigY, rightX, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('CACHET & SIGNATURE DU COMPTOIR', leftX, sigY + 8);
  doc.text('SIGNATURE DU CLIENT / ORPAILLEUR', rightX, sigY + 8, { align: 'right' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(leftX, sigY + 32, leftX + 68, sigY + 32);
  doc.line(rightX - 68, sigY + 32, rightX, sigY + 32);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(shop.name, leftX, sigY + 37);
  doc.text(tx.clientName, rightX, sigY + 37, { align: 'right' });

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(leftX, 266, rightX, 266);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Merci pour votre confiance - ${shop.name}`, leftX, 272);
  doc.text('Document officiel à conserver', rightX, 272, { align: 'right' });

  doc.save(`${tx.receiptNumber}.pdf`);
}

export function buildWhatsappShareUrl(tx: GoldTransaction, shop: ShopConfig): string {
  const kind = tx.type === 'buy' ? "Achat d'or" : "Vente d'or";
  const lines = [
    `*${shop.name}* — Reçu ${tx.receiptNumber}`,
    `Opération : ${kind}`,
    `Client : ${tx.clientName}`,
    `Poids brut : ${tx.grossWeightGrams.toFixed(2)} g · Pureté : ${tx.purityThousandths}‰`,
    `Poids net pur : ${tx.netPureWeightGrams.toFixed(2)} g`,
    `Total : ${formatXof(tx.totalXof)}`,
    `Payé : ${formatXof(tx.paidXof)} · Reste : ${formatXof(tx.remainingXof)}`,
    `Date : ${new Date(tx.txDate).toLocaleDateString('fr-FR')}`,
  ];
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function exportTransactionsCsv(
  transactions: GoldTransaction[],
  expenses: CashExpense[],
  shopName: string
): void {
  const headers = [
    'Numero_Recu',
    'Date',
    'Type',
    'Statut',
    'Client_Fournisseur',
    'Forme_Or',
    'Poids_Brut_g',
    'Purete_PourMille',
    'Perte_Pourcent',
    'Poids_Net_Pur_g',
    'Prix_24K_XOF',
    'Total_XOF',
    'Paye_XOF',
    'Reste_XOF',
    'Mode_Paiement',
    'Operateur',
  ];

  const rows = transactions.map((tx) => [
    tx.receiptNumber,
    tx.txDate,
    tx.type === 'buy' ? 'ACHAT' : 'VENTE',
    tx.status.toUpperCase(),
    `"${tx.clientName.replace(/"/g, '""')}"`,
    tx.goldForm,
    tx.grossWeightGrams.toFixed(3),
    tx.purityThousandths.toFixed(1),
    tx.lossPercent.toFixed(2),
    tx.netPureWeightGrams.toFixed(3),
    Math.round(tx.unitPriceXof),
    Math.round(tx.totalXof),
    Math.round(tx.paidXof),
    Math.round(tx.remainingXof),
    tx.paymentMethod,
    `"${tx.createdByName.replace(/"/g, '""')}"`,
  ]);

  const expenseSection =
    expenses.length > 0
      ? [
          [],
          ['DEPENSES', 'Date', 'Categorie', 'Mode_Paiement', 'Montant_XOF', 'Description'],
          ...expenses.map((e) => [
            'DEPENSE',
            e.expenseDate,
            e.category,
            e.paymentMethod,
            Math.round(e.amountXof),
            `"${e.description.replace(/"/g, '""')}"`,
          ]),
        ]
      : [];

  const csvContent =
    '\uFEFF' +
    [headers, ...rows, ...expenseSection].map((r) => r.join(';')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${shopName.replace(/[^a-zA-Z0-9]/g, '_')}_rapport_${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function generateFinancialReportPdf(
  shop: ShopConfig,
  transactions: GoldTransaction[],
  expenses: CashExpense[],
  periodLabel: string
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${shop.name} — Rapport Financier (${periodLabel})`, 14, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Généré le ${new Date().toLocaleString('fr-FR')}`, 14, y);
  y += 10;

  const activeTx = transactions.filter((t) => t.status === 'active');
  const buys = activeTx.filter((t) => t.type === 'buy');
  const sells = activeTx.filter((t) => t.type === 'sell');
  const totalBuy = buys.reduce((s, t) => s + t.totalXof, 0);
  const totalSell = sells.reduce((s, t) => s + t.totalXof, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amountXof, 0);

  const summary: [string, string][] = [
    ["Nombre d'achats", `${buys.length} (${formatGrams(buys.reduce((s, t) => s + t.netPureWeightGrams, 0))})`],
    ['Montant total achats', formatXof(totalBuy)],
    ['Nombre de ventes', `${sells.length} (${formatGrams(sells.reduce((s, t) => s + t.netPureWeightGrams, 0))})`],
    ['Montant total ventes', formatXof(totalSell)],
    ['Dépenses opérationnelles', formatXof(totalExpenses)],
    ['Flux net (Ventes - Achats - Dépenses)', formatXof(totalSell - totalBuy - totalExpenses)],
  ];

  for (const [k, v] of summary) {
    doc.setFont('helvetica', 'normal');
    doc.text(k, 14, y);
    doc.setFont('helvetica', 'bold');
    doc.text(v, 195, y, { align: 'right' });
    y += 7;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.text('Dernières opérations', 14, y);
  y += 6;
  doc.setFontSize(8.5);
  for (const tx of activeTx.slice(0, 22)) {
    if (y > 275) break;
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${tx.receiptNumber} · ${tx.type === 'buy' ? 'ACHAT' : 'VENTE'} · ${tx.clientName.slice(0, 24)} · ${tx.netPureWeightGrams.toFixed(2)}g pur`,
      14,
      y
    );
    doc.setFont('helvetica', 'bold');
    doc.text(formatXof(tx.totalXof), 195, y, { align: 'right' });
    y += 5.5;
  }

  doc.save(`Rapport_${shop.name.replace(/[^a-zA-Z0-9]/g, '_')}_${periodLabel}.pdf`);
}
