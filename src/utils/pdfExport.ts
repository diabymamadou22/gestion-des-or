import { jsPDF } from 'jspdf';
import { getDefaultLogoPngDataUrl } from '../components/CompanyLogo';
import type {
  CashAdjustment,
  CashExpense,
  ClientContact,
  GoldTransaction,
  Language,
  PrintFormat,
  ShopConfig,
  SmeltingLot,
  TransactionType,
  WeighingLotRow,
} from '../types/domain';
import {
  computeBilanMetrics,
  type BilanReportMetrics,
  type ReportPeriod,
} from './financeMath';
import { amountToFrenchWords, formatCurrency, formatGrams, formatXof } from './goldMath';
import {
  labelClientKind,
  labelExpenseCategory,
  labelGoldForm,
  labelPaymentMethod,
  labelPaymentShort,
  t,
} from './i18n';
import { generateReceiptQrDataUrl } from './qrCode';
import { normalizeA4InvoiceDesign } from './invoiceDesigns';

const pdfSafe = (text: string): string => String(text ?? '').replace(/[\u202f\u00a0]/g, ' ');

export async function generateReceiptPdf(
  tx: GoldTransaction,
  shop: ShopConfig,
  lang: Language = 'fr',
  format: PrintFormat = 'a4',
  client?: ClientContact | null
): Promise<void> {
  const isBuy = tx.type === 'buy';
  const caratDisplay = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (caratDisplay / 24));
  let qrDataUrl: string | null = null;
  try {
    qrDataUrl = await generateReceiptQrDataUrl(tx, shop, 180);
  } catch {
    qrDataUrl = null;
  }

  if (format === 'thermal') {
    const doc = new jsPDF({ unit: 'mm', format: [80, 195] });
    let y = 8;
    const left = 5;
    const right = 75;
    const center = 40;

    doc.setTextColor(0, 0, 0);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);

    doc.setFont('courier', 'bold');
    doc.setFontSize(12);
    doc.text(pdfSafe(shop.name.toUpperCase().slice(0, 24)), center, y, { align: 'center' });
    y += 5;

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    if (shop.address) {
      doc.text(pdfSafe(shop.address.slice(0, 32)), center, y, { align: 'center' });
      y += 4;
    }
    if (shop.phone) {
      doc.text(pdfSafe(`Tel: ${shop.phone}`), center, y, { align: 'center' });
      y += 4;
    }

    y += 1.5;
    doc.line(left, y - 1.5, right, y - 1.5);
    y += 2;
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.text(isBuy ? "BORDEREAU D'ACHAT" : 'RECU DE VENTE', center, y, { align: 'center' });
    y += 4.5;
    doc.setFontSize(10.5);
    doc.text(pdfSafe(tx.receiptNumber), center, y, { align: 'center' });
    y += 4;
    if (tx.status === 'cancelled') {
      doc.text('*** DOCUMENT ANNULE ***', center, y, { align: 'center' });
      y += 4;
    }
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.text(pdfSafe(new Date(tx.txDate).toLocaleString('fr-FR')), center, y, { align: 'center' });
    y += 3.5;

    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(left, y, right, y);
    doc.setLineDashPattern([], 0);
    y += 5;

    const lineRow = (label: string, value: string, bold = false, fontSize = 9) => {
      doc.setFont('courier', bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      doc.text(pdfSafe(label), left, y);
      doc.setFont('courier', 'bold');
      doc.text(pdfSafe(value), right, y, { align: 'right' });
      y += 5;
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

    doc.setLineWidth(0.5);
    doc.line(left, y - 1, right, y - 1);
    y += 4.5;

    lineRow('TOTAL:', formatXof(tx.totalXof), true, 10.5);
    if (tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined) {
      lineRow(
        `Devise (${tx.currency}):`,
        formatCurrency(tx.originalTotalAmount, tx.currency),
        false,
        8.5
      );
    }
    doc.setLineWidth(0.35);
    doc.line(left, y - 2.5, right, y - 2.5);
    y += 1.5;

    lineRow(`Paye (${labelPaymentMethod(tx.paymentMethod, lang).slice(0, 12)}):`, formatXof(tx.paidXof), false, 9);
    if (tx.advanceDeductedXof && tx.advanceDeductedXof > 0) {
      lineRow('Avance deduite:', formatXof(tx.advanceDeductedXof), false, 8.5);
    }
    lineRow('Reste:', formatXof(tx.remainingXof), true, 9.5);

    if (tx.notes) {
      y += 1;
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      const wrapped = doc.splitTextToSize(pdfSafe(`Note: ${tx.notes.slice(0, 100)}`), right - left) as string[];
      for (const line of wrapped.slice(0, 3)) {
        doc.text(line, left, y);
        y += 3.8;
      }
    }

    y += 2;
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(left, y - 1, right, y - 1);
    doc.setLineDashPattern([], 0);
    y += 4.5;

    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.text(pdfSafe(`Operateur: ${tx.createdByName}`), center, y, { align: 'center' });
    y += 4.5;
    doc.setFontSize(8.5);
    doc.text('MERCI POUR VOTRE CONFIANCE', center, y, { align: 'center' });

    if (qrDataUrl) {
      try {
        doc.addImage(qrDataUrl, 'PNG', center - 12, y + 3, 24, 24);
      } catch {
        // ignore QR embed failure
      }
    }

    doc.save(`${tx.receiptNumber}_80mm.pdf`);
    return;
  }

  // A4 Portrait (210mm x 297mm) styled according to shop.a4InvoiceDesign
  const design = normalizeA4InvoiceDesign(shop.a4InvoiceDesign);
  const isRoyal = design === 'royal_gold';
  const isModern = design === 'modern_minimal';
  const isOfficial = design === 'official_grid';

  type Rgb = [number, number, number];
  const palette: {
    frameDraw: Rgb;
    radius: number;
    headerFill: Rgb;
    headerSubtitle: Rgb;
    headerTitle: Rgb;
    headerMeta: Rgb;
    badgeFill: Rgb;
    badgeDraw: Rgb;
    badgeText: Rgb;
    receiptColor: Rgb;
    dividerPrimary: Rgb;
    cardFill: Rgb;
    cardDraw: Rgb;
    cardLabel: Rgb;
    tableHeadFill: Rgb;
    tableHeadText: Rgb;
    tableDraw: Rgb;
    totalRowFill: Rgb;
    totalRowText: Rgb;
    totalRowLabel: Rgb;
    accentTileFill: Rgb;
    accentTileLabel: Rgb;
    accentTileVal: Rgb;
    footerLine: Rgb;
  } = isRoyal
    ? {
        frameDraw: [214, 211, 209],
        radius: 2,
        headerFill: [255, 255, 255],
        headerSubtitle: [146, 64, 14],
        headerTitle: [28, 25, 23],
        headerMeta: [87, 83, 78],
        badgeFill: [250, 248, 245],
        badgeDraw: [180, 83, 9],
        badgeText: [120, 53, 15],
        receiptColor: [120, 53, 15],
        dividerPrimary: [231, 229, 228],
        cardFill: [252, 251, 249],
        cardDraw: [231, 229, 228],
        cardLabel: [146, 64, 14],
        tableHeadFill: [250, 248, 245],
        tableHeadText: [41, 37, 36],
        tableDraw: [214, 211, 209],
        totalRowFill: [250, 248, 245],
        totalRowText: [120, 53, 15],
        totalRowLabel: [120, 53, 15],
        accentTileFill: [250, 248, 245],
        accentTileLabel: [146, 64, 14],
        accentTileVal: [28, 25, 23],
        footerLine: [231, 229, 228],
      }
    : isModern
    ? {
        frameDraw: [226, 232, 240],
        radius: 2.5,
        headerFill: [255, 255, 255],
        headerSubtitle: [100, 116, 139],
        headerTitle: [15, 23, 42],
        headerMeta: [71, 85, 105],
        badgeFill: [248, 250, 252],
        badgeDraw: [203, 213, 225],
        badgeText: [30, 41, 59],
        receiptColor: [15, 23, 42],
        dividerPrimary: [226, 232, 240],
        cardFill: [252, 253, 254],
        cardDraw: [241, 245, 249],
        cardLabel: [100, 116, 139],
        tableHeadFill: [255, 255, 255],
        tableHeadText: [71, 85, 105],
        tableDraw: [203, 213, 225],
        totalRowFill: [248, 250, 252],
        totalRowText: [15, 23, 42],
        totalRowLabel: [51, 65, 85],
        accentTileFill: [248, 250, 252],
        accentTileLabel: [71, 85, 105],
        accentTileVal: [15, 23, 42],
        footerLine: [226, 232, 240],
      }
    : isOfficial
    ? {
        frameDraw: [30, 41, 59],
        radius: 0,
        headerFill: [255, 255, 255],
        headerSubtitle: [71, 85, 105],
        headerTitle: [15, 23, 42],
        headerMeta: [51, 65, 85],
        badgeFill: [255, 255, 255],
        badgeDraw: [30, 41, 59],
        badgeText: [15, 23, 42],
        receiptColor: [15, 23, 42],
        dividerPrimary: [148, 163, 184],
        cardFill: [255, 255, 255],
        cardDraw: [203, 213, 225],
        cardLabel: [51, 65, 85],
        tableHeadFill: [248, 250, 252],
        tableHeadText: [15, 23, 42],
        tableDraw: [148, 163, 184],
        totalRowFill: [248, 250, 252],
        totalRowText: [15, 23, 42],
        totalRowLabel: [30, 41, 59],
        accentTileFill: [248, 250, 252],
        accentTileLabel: [51, 65, 85],
        accentTileVal: [15, 23, 42],
        footerLine: [203, 213, 225],
      }
    : {
        frameDraw: [148, 163, 184],
        radius: 2,
        headerFill: [255, 255, 255],
        headerSubtitle: [71, 85, 105],
        headerTitle: [15, 23, 42],
        headerMeta: [71, 85, 105],
        badgeFill: [255, 255, 255],
        badgeDraw: [30, 41, 59],
        badgeText: [15, 23, 42],
        receiptColor: [15, 23, 42],
        dividerPrimary: [203, 213, 225],
        cardFill: [255, 255, 255],
        cardDraw: [226, 232, 240],
        cardLabel: [71, 85, 105],
        tableHeadFill: [248, 250, 252],
        tableHeadText: [30, 41, 59],
        tableDraw: [203, 213, 225],
        totalRowFill: [248, 250, 252],
        totalRowText: [15, 23, 42],
        totalRowLabel: [51, 65, 85],
        accentTileFill: [248, 250, 252],
        accentTileLabel: [51, 65, 85],
        accentTileVal: [15, 23, 42],
        footerLine: [203, 213, 225],
      };

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2; // 182mm
  const pad = 7;
  const leftX = margin + pad; // 21mm
  const rightX = pageW - margin - pad; // 189mm
  const innerW = rightX - leftX; // 168mm

  // Outer frame (clean hairline)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.frameDraw);
  doc.setLineWidth(isOfficial ? 0.55 : 0.35);
  doc.roundedRect(margin, 12, contentW, pageH - 24, palette.radius, palette.radius, 'FD');
  if (isOfficial) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(margin + 1.3, 13.3, contentW - 2.6, pageH - 26.6);
  }

  // Subtle top accent hairline / official light band
  const headerBandTop = 12;
  const headerBandH = isOfficial ? 41 : 37;
  if (isOfficial) {
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + 1.3, 13.3, contentW - 2.6, 5, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(margin + 1.3, 18.3, pageW - margin - 1.3, 18.3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text("BORDEREAU OFFICIEL DE NÉGOCE D'OR", pageW / 2, 16.7, { align: 'center' });
  } else {
    doc.setFillColor(...(isRoyal ? ([180, 83, 9] as Rgb) : isModern ? ([203, 213, 225] as Rgb) : ([15, 23, 42] as Rgb)));
    doc.rect(margin, 12, contentW, 1.0, 'F');
  }

  const contentStartY = isOfficial ? 22 : 20.5;

  // Company logo
  const logoSrc = shop.logoDataUrl || getDefaultLogoPngDataUrl(shop.name);
  if (logoSrc) {
    try {
      const fmt = logoSrc.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, leftX, contentStartY, 18, 18);
    } catch {
      // Skip malformed image silently
    }
  }

  // Left shop identity (strictly bounded to 86mm width so it never hits right badge)
  const headerTextX = logoSrc ? leftX + 22 : leftX;
  const shopTextMaxW = 86;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...palette.headerSubtitle);
  doc.text("COMPTOIR D'OR & NÉGOCE DE MÉTAUX PRÉCIEUX", headerTextX, contentStartY + 3);

  doc.setFontSize(14.5);
  doc.setTextColor(...palette.headerTitle);
  const shopNameLines = (doc.splitTextToSize(pdfSafe(shop.name.toUpperCase()), shopTextMaxW) as string[]).slice(0, 2);
  doc.text(shopNameLines, headerTextX, contentStartY + 9);

  let infoY = contentStartY + 9 + shopNameLines.length * 5.4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...palette.headerMeta);
  if (shop.address) {
    const addrLines = (doc.splitTextToSize(pdfSafe(shop.address), shopTextMaxW) as string[]).slice(0, 2);
    doc.text(addrLines, headerTextX, infoY);
    infoY += addrLines.length * 4.2;
  }
  if (shop.phone) {
    doc.setFont('helvetica', 'bold');
    doc.text(pdfSafe(`Tél : ${shop.phone}`), headerTextX, infoY);
    infoY += 4.2;
  }

  // Right-side document identity card
  const docBadgeW = 54;
  const docBadgeX = rightX - docBadgeW;
  doc.setFillColor(...palette.badgeFill);
  doc.setDrawColor(...palette.badgeDraw);
  doc.setLineWidth(0.6);
  doc.roundedRect(docBadgeX, contentStartY - 0.5, docBadgeW, 8.5, palette.radius ? 1.5 : 0, palette.radius ? 1.5 : 0, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...palette.badgeText);
  doc.text(isBuy ? "BORDEREAU D'ACHAT" : 'FACTURE DE VENTE', rightX - docBadgeW / 2, contentStartY + 5.1, {
    align: 'center',
  });

  doc.setTextColor(...palette.receiptColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdfSafe(tx.receiptNumber), rightX, contentStartY + 14.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...palette.headerMeta);
  const dateStr = new Date(tx.txDate).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(pdfSafe(`Émis le ${dateStr}`), rightX, contentStartY + 19.5, { align: 'right' });

  const statusText =
    tx.status === 'cancelled'
      ? 'ANNULÉ'
      : tx.remainingXof > 0
      ? 'CRÉDIT PARTIEL'
      : 'SOLDÉ';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...palette.headerTitle);
  doc.text(`Statut : ${statusText}`, rightX, contentStartY + 24.4, { align: 'right' });

  // Header divider (fine hairline)
  const headerBottomY = Math.max(infoY + 2, headerBandTop + headerBandH);
  doc.setDrawColor(...palette.dividerPrimary);
  doc.setLineWidth(isOfficial ? 0.45 : 0.35);
  doc.line(leftX, headerBottomY, rightX, headerBottomY);

  // Two-column structured metadata cards (Party Details & Operation Details)
  const cardsY = headerBottomY + 5;
  const colGap = 5;
  const cardW = (innerW - colGap) / 2; // 81.5mm each
  const clientLines: string[] = [];
  if (client?.phone) clientLines.push(`Tél : ${client.phone}`);
  if (client?.address) clientLines.push(`Adresse : ${client.address}`);
  if (client?.idNumber) clientLines.push(`Pièce N° : ${client.idNumber}`);

  const leftCardLines = doc.splitTextToSize(
    pdfSafe(tx.clientName),
    cardW - 8
  ) as string[];
  const cardH = Math.max(25, 14 + leftCardLines.length * 4.6 + clientLines.length * 4.4);
  const cardRadius = isOfficial ? 0 : isModern ? 2.5 : 1.5;

  // Left card: Tiers (Client / Orpailleur)
  doc.setFillColor(...palette.cardFill);
  doc.setDrawColor(...palette.cardDraw);
  doc.setLineWidth(isOfficial ? 0.55 : 0.45);
  doc.roundedRect(leftX, cardsY, cardW, cardH, cardRadius, cardRadius, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.cardLabel);
  doc.text(isBuy ? 'FOURNISSEUR / ORPAILLEUR' : 'CLIENT / ACHETEUR', leftX + 4, cardsY + 5.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  doc.text(leftCardLines.slice(0, 2), leftX + 4, cardsY + 11.2);

  let cy = cardsY + 11.2 + Math.min(2, leftCardLines.length) * 4.6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  for (const extra of clientLines.slice(0, 3)) {
    const wrapped = (doc.splitTextToSize(pdfSafe(extra), cardW - 8) as string[])[0] ?? extra;
    doc.text(wrapped, leftX + 4, cy);
    cy += 4.4;
  }

  // Right card: Operation References
  const rightCardX = leftX + cardW + colGap;
  doc.setFillColor(...palette.cardFill);
  doc.setDrawColor(...palette.cardDraw);
  doc.setLineWidth(isOfficial ? 0.55 : 0.45);
  doc.roundedRect(rightCardX, cardsY, cardW, cardH, cardRadius, cardRadius, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.cardLabel);
  doc.text("RÉFÉRENCES DE L'OPÉRATION", rightCardX + 4, cardsY + 5.6);

  const metaPairs: [string, string][] = [
    ['Nature', `Or (${labelGoldForm(tx.goldForm, lang)})`],
    ['Règlement', labelPaymentMethod(tx.paymentMethod, lang)],
    ['Opérateur', tx.createdByName.slice(0, 24)],
  ];
  let my = cardsY + 11.4;
  for (const [label, val] of metaPairs) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, rightCardX + 4, my);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text(pdfSafe(val), rightCardX + cardW - 4, my, { align: 'right' });
    my += 4.7;
  }

  // Spacious 5-column Valuation Table
  let y = cardsY + cardH + 6;
  doc.setFillColor(...palette.tableHeadFill);
  doc.setDrawColor(...palette.tableDraw);
  doc.setLineWidth(isModern ? 0.6 : 0.5);
  if (isModern) {
    doc.rect(leftX, y, innerW, 9.5, 'F');
    doc.line(leftX, y, rightX, y);
  } else {
    doc.rect(leftX, y, innerW, 9.5, 'FD');
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...palette.tableHeadText);
  doc.text('DÉSIGNATION & TITRE', leftX + 3.5, y + 6.2);
  doc.text('POIDS BRUT', leftX + 76, y + 6.2, { align: 'right' });
  doc.text('BASE 24K (/g)', leftX + 103, y + 6.2, { align: 'right' });
  doc.text('PRIX UNIT. (/g)', leftX + 130, y + 6.2, { align: 'right' });
  doc.text('MONTANT TOTAL', rightX - 3.5, y + 6.2, { align: 'right' });

  y += 9.5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.tableDraw);
  doc.setLineWidth(isModern ? 0.6 : 0.45);
  if (isModern) {
    doc.rect(leftX, y, innerW, 19, 'F');
    doc.line(leftX, y, rightX, y);
    doc.line(leftX, y + 19, rightX, y + 19);
  } else {
    doc.rect(leftX, y, innerW, 19, 'FD');
    // Column dividers inside table
    doc.setLineWidth(0.3);
    doc.line(leftX + 56, y - 9.5, leftX + 56, y + 19);
    doc.line(leftX + 79, y - 9.5, leftX + 79, y + 19);
    doc.line(leftX + 106, y - 9.5, leftX + 106, y + 19);
    doc.line(leftX + 133, y - 9.5, leftX + 133, y + 19);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(`Or — ${labelGoldForm(tx.goldForm, lang)}`), leftX + 3.5, y + 7.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    pdfSafe(`Titre : ${caratDisplay.toFixed(1).replace('.', ',')} K (${tx.purityThousandths}‰)`),
    leftX + 3.5,
    y + 13.4
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(formatGrams(tx.grossWeightGrams, 2)), leftX + 76, y + 10.6, { align: 'right' });
  doc.text(pdfSafe(`${Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F`), leftX + 103, y + 10.6, {
    align: 'right',
  });
  doc.text(pdfSafe(`${unitCaratPrice.toLocaleString('fr-FR')} F`), leftX + 130, y + 10.6, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...(isRoyal ? ([120, 53, 15] as Rgb) : ([15, 23, 42] as Rgb)));
  doc.text(pdfSafe(formatXof(tx.totalXof)), rightX - 3.5, y + 10.6, { align: 'right' });

  // Technical Assay Strip (4 equal tiles inside innerW)
  y += 23;
  const assayGap = 3;
  const tileW = (innerW - assayGap * 3) / 4; // 39.75mm
  const assayItems: Array<{ label: string; value: string; accent?: boolean }> = [
    {
      label: 'PESÉE EAUX',
      value: tx.waterWeightGrams && tx.waterWeightGrams > 0 ? `${tx.waterWeightGrams.toFixed(2)} g` : 'Non mesurée',
    },
    {
      label: 'DENSITÉ MESURÉE',
      value: tx.density && tx.density > 0 ? `${tx.density.toFixed(3)} g/cm³` : '—',
    },
    {
      label: 'PERTE / FONTE',
      value: `${tx.lossPercent.toFixed(1)} %`,
    },
    {
      label: 'OR FIN NET (24K)',
      value: formatGrams(tx.netPureWeightGrams, 2),
      accent: true,
    },
  ];

  assayItems.forEach((item, idx) => {
    const txX = leftX + idx * (tileW + assayGap);
    if (item.accent) {
      doc.setFillColor(...palette.accentTileFill);
      doc.setDrawColor(...(isRoyal ? ([180, 83, 9] as Rgb) : ([148, 163, 184] as Rgb)));
      doc.setLineWidth(0.45);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...palette.cardDraw);
      doc.setLineWidth(0.3);
    }
    doc.roundedRect(txX, y, tileW, 15.5, cardRadius, cardRadius, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...(item.accent ? palette.accentTileLabel : ([100, 116, 139] as Rgb)));
    doc.text(item.label, txX + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...(item.accent ? palette.accentTileVal : ([15, 23, 42] as Rgb)));
    doc.text(pdfSafe(item.value), txX + 3, y + 11.8);
  });

  // Totals & Amount in Words Section
  y += 21.5;
  const wordsBoxW = 89;
  const totalsW = innerW - wordsBoxW - 6; // 73mm
  const totalsX = rightX - totalsW;

  // Left: Arrêté en toutes lettres + indicative FX + Notes
  const amountWordsText = `${amountToFrenchWords(tx.totalXof)} francs CFA`;
  const wordsLines = (doc.splitTextToSize(amountWordsText, wordsBoxW - 7) as string[]).slice(0, 3);
  const wordsBoxH = 11 + wordsLines.length * 4.8;

  doc.setFillColor(...palette.cardFill);
  doc.setDrawColor(...palette.cardDraw);
  doc.setLineWidth(0.5);
  doc.roundedRect(leftX, y, wordsBoxW, wordsBoxH, cardRadius, cardRadius, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...palette.cardLabel);
  doc.text(
    isBuy
      ? 'Arrêté le présent bordereau à la somme de :'
      : 'Arrêté la présente facture à la somme de :',
    leftX + 3.5,
    y + 5.5
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(0, 0, 0);
  doc.text(wordsLines, leftX + 3.5, y + 10.8);

  let leftSectionY = y + wordsBoxH + 3.5;

  if (shop.usdToXof > 0 && shop.eurToXof > 0 && tx.totalXof > 0) {
    const usdEq = pdfSafe(
      (tx.totalXof / shop.usdToXof).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
    const eurEq = pdfSafe(
      (tx.totalXof / shop.eurToXof).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    const fxLines = (
      doc.splitTextToSize(`Contre-valeur : ${usdEq} USD · ${eurEq} EUR`, wordsBoxW) as string[]
    ).slice(0, 2);
    doc.text(fxLines, leftX, leftSectionY + 2);
    leftSectionY += 3.8 + fxLines.length * 3.8;
  }

  if (tx.notes) {
    const noteLines = (doc.splitTextToSize(pdfSafe(tx.notes), wordsBoxW - 7) as string[]).slice(0, 4);
    const noteBoxH = 9.5 + noteLines.length * 4.2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...palette.cardDraw);
    doc.setLineWidth(0.4);
    doc.roundedRect(leftX, leftSectionY, wordsBoxW, noteBoxH, cardRadius, cardRadius, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text('Observation :', leftX + 3.5, leftSectionY + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(0, 0, 0);
    doc.text(noteLines, leftX + 3.5, leftSectionY + 9.8);
  }

  // Right: High-Contrast Financial Summary Box
  const totalStr = pdfSafe(formatXof(tx.totalXof));
  const paidStr = pdfSafe(formatXof(tx.paidXof));
  const remainStr = pdfSafe(formatXof(tx.remainingXof));

  doc.setFillColor(...palette.totalRowFill);
  doc.setDrawColor(...palette.tableDraw);
  doc.setLineWidth(0.4);
  doc.rect(totalsX, y, totalsW, 13, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.totalRowLabel);
  doc.text(isBuy ? 'NET À PAYER' : 'TOTAL FACTURE', totalsX + 3.5, y + 8.2);
  doc.setFontSize(totalStr.length > 14 ? 10.5 : 12);
  doc.setTextColor(...palette.totalRowText);
  doc.text(totalStr, rightX - 3.5, y + 8.4, { align: 'right' });

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.cardDraw);
  doc.setLineWidth(0.35);
  doc.rect(totalsX, y + 13, totalsW, 10.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(isBuy ? 'Montant versé' : 'Montant encaissé', totalsX + 3.5, y + 19.6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(paidStr, rightX - 3.5, y + 19.6, { align: 'right' });

  doc.setFillColor(255, 255, 255);
  doc.rect(totalsX, y + 23.5, totalsW, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(isBuy ? 'Reste à payer' : 'Reste à encaisser', totalsX + 3.5, y + 30.4);
  doc.setFontSize(9.5);
  doc.text(remainStr, rightX - 3.5, y + 30.4, { align: 'right' });

  let extraRightY = y + 36.5;
  if (tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount !== undefined) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      pdfSafe(
        `Devise (${tx.currency}) : ${formatCurrency(tx.originalTotalAmount, tx.currency)}${
          tx.exchangeRateToXof ? ` (1 ${tx.currency} = ${Math.round(tx.exchangeRateToXof)} F)` : ''
        }`
      ),
      totalsX,
      extraRightY + 2
    );
    extraRightY += 5;
  }
  if (tx.advanceDeductedXof && tx.advanceDeductedXof > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(pdfSafe(`Avance déduite : ${formatXof(tx.advanceDeductedXof)}`), totalsX, extraRightY + 2);
  }

  // Anti-fraud QR Code neatly positioned above signature boxes
  if (qrDataUrl) {
    try {
      const qrSize = 20;
      const qrX = rightX - qrSize;
      const qrY = 201;
      doc.setDrawColor(...palette.tableDraw);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(qrX - 1.5, qrY - 1.5, qrSize + 3, qrSize + 3, isOfficial ? 0 : 1, isOfficial ? 0 : 1, 'FD');
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text('CONTRÔLE QR', qrX - 3.5, qrY + 8, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text('Authenticité reçu', qrX - 3.5, qrY + 12.5, { align: 'right' });
    } catch {
      // ignore QR embed failure
    }
  }

  // Signature Boxes anchored cleanly near bottom of A4
  const sigY = 225;
  const sigBoxW = (innerW - 10) / 2;
  doc.setDrawColor(...palette.cardDraw);
  doc.setLineWidth(0.35);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(leftX, sigY, sigBoxW, 38, cardRadius, cardRadius, 'FD');
  doc.roundedRect(rightX - sigBoxW, sigY, sigBoxW, 38, cardRadius, cardRadius, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text(
    isOfficial ? 'VISA & CACHET DU COMPTOIR' : 'CACHET & SIGNATURE DU COMPTOIR',
    leftX + 4,
    sigY + 6.5
  );
  doc.text(
    isBuy ? 'SIGNATURE DU FOURNISSEUR / ORPAILLEUR' : 'SIGNATURE DU CLIENT (LU ET APPROUVÉ)',
    rightX - 4,
    sigY + 6.5,
    { align: 'right' }
  );

  if (shop.stampDataUrl) {
    try {
      const stampFmt = shop.stampDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shop.stampDataUrl, stampFmt, leftX + sigBoxW - 26, sigY + 7.5, 20, 20);
    } catch {
      // ignore invalid stamp image
    }
  }

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(leftX + 4, sigY + 29, leftX + sigBoxW - 4, sigY + 29);
  doc.line(rightX - sigBoxW + 4, sigY + 29, rightX - 4, sigY + 29);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(`${shop.name.slice(0, 32)} · ${tx.createdByName.slice(0, 20)}`), leftX + 4, sigY + 34.5);
  doc.text(pdfSafe(tx.clientName.slice(0, 34)), rightX - 4, sigY + 34.5, { align: 'right' });

  // Official Footer inside outer frame
  doc.setDrawColor(...palette.footerLine);
  doc.setLineWidth(0.45);
  doc.line(leftX, 270, rightX, 270);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(0, 0, 0);
  const footerLeftRaw = pdfSafe(
    `Merci pour votre confiance · ${shop.name}${shop.phone ? ` · ${shop.phone}` : ''}`
  );
  const footerLeft = (doc.splitTextToSize(footerLeftRaw, 96) as string[])[0] ?? footerLeftRaw;
  doc.text(footerLeft, leftX, 276.5);
  doc.text(pdfSafe(`Réf. ${tx.receiptNumber} · Document officiel à conserver`), rightX, 276.5, {
    align: 'right',
  });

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

export function sanitizeCsvCell(val: string): string {
  const str = String(val ?? '');
  const trimmedStart = str.replace(/^[\s\uFEFF\xA0]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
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
    sanitizeCsvCell(tx.receiptNumber),
    sanitizeCsvCell(tx.txDate),
    tx.type === 'buy' ? 'ACHAT' : 'VENTE',
    tx.status.toUpperCase(),
    sanitizeCsvCell(tx.clientName),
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
    sanitizeCsvCell(tx.createdByName),
  ]);

  const expenseSection =
    expenses.length > 0
      ? [
          [],
          ['DEPENSES', 'Date', 'Categorie', 'Mode_Paiement', 'Montant_XOF', 'Description'],
          ...expenses.map((e) => [
            'DEPENSE',
            sanitizeCsvCell(e.expenseDate),
            e.category,
            e.paymentMethod,
            Math.round(e.amountXof),
            sanitizeCsvCell(e.description),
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

export interface FinancialReportPdfOptions {
  period?: ReportPeriod;
  operatorName?: string;
  bilan?: BilanReportMetrics;
  lang?: Language;
}

function formatIsoDateFr(isoDateKey: string): string {
  const parts = isoDateKey.split('-');
  if (parts.length !== 3) return isoDateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

async function resolvePdfLogoPngDataUrl(shop: ShopConfig): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  const rasterizeToPng = (src: string, size = 240): Promise<string | null> =>
    new Promise((resolve) => {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const w = img.naturalWidth || size;
            const h = img.naturalHeight || size;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            const scale = Math.min(size / w, size / h);
            const drawW = w * scale;
            const drawH = h * scale;
            const dx = (size - drawW) / 2;
            const dy = (size - drawH) / 2;
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(img, dx, dy, drawW, drawH);
            resolve(canvas.toDataURL('image/png'));
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = src;
      } catch {
        resolve(null);
      }
    });

  if (shop.logoDataUrl) {
    const customPng = await rasterizeToPng(shop.logoDataUrl);
    if (customPng) return customPng;
  }

  const appIconPng = await rasterizeToPng('/pwa-192x192.png');
  if (appIconPng) return appIconPng;

  return getDefaultLogoPngDataUrl(shop.name);
}

export async function generateFinancialReportPdf(
  shop: ShopConfig,
  transactions: GoldTransaction[],
  expenses: CashExpense[],
  periodLabel: string,
  options?: FinancialReportPdfOptions
): Promise<void> {
  const bilan =
    options?.bilan ??
    computeBilanMetrics({
      transactions,
      expenses,
      cashAdjustments: [],
      clients: [],
      stockMovements: [],
      buyPrice24kXof: shop.buyPrice24kXof,
      period: options?.period ?? 'month',
    });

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

  const isDailyReport = options?.period === 'day' || periodLabel.trim().toLowerCase() === 'jour';
  const docTitleBadge = isDailyReport ? 'BILAN DE LA JOURNÉE' : 'BILAN FINANCIER';
  const dateRangeLabel = isDailyReport
    ? `Journée du ${formatIsoDateFr(bilan.periodEndKey)}`
    : `Du ${formatIsoDateFr(bilan.periodStartKey)} au ${formatIsoDateFr(bilan.periodEndKey)}`;

  const logoPng = await resolvePdfLogoPngDataUrl(shop);

  const lang: Language = options?.lang ?? 'fr';
  const design = normalizeA4InvoiceDesign(shop.a4InvoiceDesign);
  const isRoyal = design === 'royal_gold';
  const isModern = design === 'modern_minimal';
  const isOfficial = design === 'official_grid';

  type Rgb = [number, number, number];
  const bilanPalette: {
    frameDraw: Rgb;
    radius: number;
    topBarA: Rgb;
    topBarB: Rgb;
    headerSubtitle: Rgb;
    badgeBg: Rgb;
    badgeText: Rgb;
    divider: Rgb;
    panelHeadBg: Rgb;
    panelHeadText: Rgb;
  } = isRoyal
    ? {
        frameDraw: [214, 211, 209],
        radius: 2,
        topBarA: [180, 83, 9],
        topBarB: [180, 83, 9],
        headerSubtitle: [146, 64, 14],
        badgeBg: [250, 248, 245],
        badgeText: [120, 53, 15],
        divider: [231, 229, 228],
        panelHeadBg: [250, 248, 245],
        panelHeadText: [41, 37, 36],
      }
    : isModern
    ? {
        frameDraw: [226, 232, 240],
        radius: 2.5,
        topBarA: [203, 213, 225],
        topBarB: [203, 213, 225],
        headerSubtitle: [100, 116, 139],
        badgeBg: [248, 250, 252],
        badgeText: [30, 41, 59],
        divider: [226, 232, 240],
        panelHeadBg: [248, 250, 252],
        panelHeadText: [30, 41, 59],
      }
    : isOfficial
    ? {
        frameDraw: [30, 41, 59],
        radius: 0,
        topBarA: [15, 23, 42],
        topBarB: [15, 23, 42],
        headerSubtitle: [71, 85, 105],
        badgeBg: [255, 255, 255],
        badgeText: [15, 23, 42],
        divider: [148, 163, 184],
        panelHeadBg: [248, 250, 252],
        panelHeadText: [15, 23, 42],
      }
    : {
        frameDraw: [148, 163, 184],
        radius: 2,
        topBarA: [15, 23, 42],
        topBarB: [15, 23, 42],
        headerSubtitle: [71, 85, 105],
        badgeBg: [255, 255, 255],
        badgeText: [15, 23, 42],
        divider: [203, 213, 225],
        panelHeadBg: [248, 250, 252],
        panelHeadText: [15, 23, 42],
      };

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2; // 182mm
  const pad = 7;
  const leftX = margin + pad; // 21mm
  const rightX = pageW - margin - pad; // 189mm
  const innerW = rightX - leftX; // 168mm
  const maxBodyY = 264;

  const drawPageShell = (isFirstPage: boolean): number => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...bilanPalette.frameDraw);
    doc.setLineWidth(isOfficial ? 0.55 : 0.35);
    doc.roundedRect(margin, 12, contentW, pageH - 24, bilanPalette.radius, bilanPalette.radius, 'FD');

    doc.setFillColor(...bilanPalette.topBarA);
    doc.rect(margin, 12, contentW, 1.0, 'F');

    if (isFirstPage) {
      return 21;
    }

    let contTextX = leftX;
    if (logoPng) {
      try {
        doc.addImage(logoPng, 'PNG', leftX, 18.8, 6.2, 6.2);
        contTextX = leftX + 8.5;
      } catch {
        // ignore logo error on continuation header
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const contTitle = isDailyReport
      ? `${shop.name.toUpperCase()} — BILAN DE LA JOURNÉE`
      : `${shop.name.toUpperCase()} — BILAN FINANCIER (${periodLabel.toUpperCase()})`;
    doc.text(pdfSafe(contTitle), contTextX, 23);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(dateRangeLabel), rightX, 23, { align: 'right' });
    doc.setDrawColor(...bilanPalette.divider);
    doc.setLineWidth(0.4);
    doc.line(leftX, 26.2, rightX, 26.2);
    return 31.5;
  };

  const ensureSpace = (currentY: number, neededHeight: number): number => {
    if (currentY + neededHeight <= maxBodyY) return currentY;
    doc.addPage();
    return drawPageShell(false);
  };

  let y = drawPageShell(true);

  // Page 1 Header: Framed Company Logo + Shop Info + Document Identity Card
  if (logoPng) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...bilanPalette.divider);
      doc.setLineWidth(0.4);
      doc.roundedRect(leftX, y - 0.5, 20, 20, bilanPalette.radius ? 2.2 : 0, bilanPalette.radius ? 2.2 : 0, 'FD');
      doc.addImage(logoPng, 'PNG', leftX + 1.5, y + 1, 17, 17);
    } catch {
      // Skip malformed image silently
    }
  }

  const headerTextX = logoPng ? leftX + 24 : leftX;
  const shopTextMaxW = 82;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...bilanPalette.headerSubtitle);
  doc.text("COMPTOIR D'OR & NÉGOCE DE MÉTAUX PRÉCIEUX", headerTextX, y + 2.5);

  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const shopNameLines = (doc.splitTextToSize(pdfSafe(shop.name.toUpperCase()), shopTextMaxW) as string[]).slice(0, 2);
  doc.text(shopNameLines, headerTextX, y + 8);

  let infoY = y + 8 + shopNameLines.length * 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  if (shop.address) {
    const addrLines = (doc.splitTextToSize(pdfSafe(shop.address), shopTextMaxW) as string[]).slice(0, 2);
    doc.text(addrLines, headerTextX, infoY);
    infoY += addrLines.length * 3.8;
  }
  if (shop.phone) {
    doc.text(pdfSafe(`Tél : ${shop.phone}`), headerTextX, infoY);
    infoY += 3.8;
  }

  // Right Identity Card
  const badgeW = 58;
  const badgeX = rightX - badgeW;
  doc.setFillColor(...bilanPalette.badgeBg);
  doc.setDrawColor(...(isRoyal ? ([180, 83, 9] as Rgb) : ([51, 65, 85] as Rgb)));
  doc.setLineWidth(0.45);
  doc.roundedRect(badgeX, y - 1, badgeW, 8, bilanPalette.radius ? 1.5 : 0, bilanPalette.radius ? 1.5 : 0, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...bilanPalette.badgeText);
  doc.text(docTitleBadge, rightX - badgeW / 2, y + 4.3, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(isDailyReport ? 'Synthèse quotidienne' : `Période : ${periodLabel}`), rightX, y + 12.2, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfSafe(dateRangeLabel), rightX, y + 16.6, { align: 'right' });
  doc.text(
    pdfSafe(
      `Établi le ${new Date().toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`
    ),
    rightX,
    y + 20.8,
    { align: 'right' }
  );
  if (options?.operatorName) {
    doc.text(pdfSafe(`Par : ${options.operatorName.slice(0, 26)}`), rightX, y + 25, {
      align: 'right',
    });
  }

  const headerBottomY = Math.max(infoY + 2, y + 27.5);
  doc.setDrawColor(...bilanPalette.divider);
  doc.setLineWidth(0.35);
  doc.line(leftX, headerBottomY, rightX, headerBottomY);

  // Section 1: 4 Executive KPI Cards (clean white/light cards, zero heavy ink fills)
  y = headerBottomY + 4.5;
  const kpiGap = 3;
  const kpiW = (innerW - kpiGap * 3) / 4; // 39.75mm
  const profitPositive = summary.estimatedNetProfit >= 0;
  const kpiCards: Array<{
    title: string;
    value: string;
    sub: string;
    sub2: string;
    bg: [number, number, number];
    border: [number, number, number];
    titleColor: [number, number, number];
    valColor: [number, number, number];
  }> = [
    {
      title: "TOTAUX ACHATS D'OR",
      value: pdfSafe(formatXof(summary.totalBuyPeriod)),
      sub: pdfSafe(`${bilan.buyCount} op. · ${bilan.buyGrossGrams.toFixed(1)}g (${bilan.buyPureGrams.toFixed(1)}g pur)`),
      sub2: pdfSafe(`Versé : ${formatXof(bilan.buyPaidPeriod)}`),
      bg: [255, 255, 255],
      border: [226, 232, 240],
      titleColor: [100, 116, 139],
      valColor: [15, 23, 42],
    },
    {
      title: "TOTAUX VENTES D'OR",
      value: pdfSafe(formatXof(summary.totalSellPeriod)),
      sub: pdfSafe(`${bilan.sellCount} op. · ${bilan.sellGrossGrams.toFixed(1)}g (${bilan.sellPureGrams.toFixed(1)}g pur)`),
      sub2: pdfSafe(`Encaissé : ${formatXof(bilan.sellPaidPeriod)}`),
      bg: [255, 255, 255],
      border: [226, 232, 240],
      titleColor: [100, 116, 139],
      valColor: [15, 23, 42],
    },
    {
      title: 'DÉPENSES',
      value: pdfSafe(formatXof(summary.totalExpPeriod)),
      sub: pdfSafe(`${bilan.expCount} note(s) de frais`),
      sub2: pdfSafe(`Flux net : ${formatXof(summary.cashflowNetPeriod)}`),
      bg: [255, 255, 255],
      border: [226, 232, 240],
      titleColor: [100, 116, 139],
      valColor: [185, 28, 28],
    },
    {
      title: 'RÉSULTAT NET (COGS)',
      value: pdfSafe(formatXof(summary.estimatedNetProfit)),
      sub: pdfSafe(`Marge brute : ${bilan.marginPercent.toFixed(1).replace('.', ',')} %`),
      sub2: pdfSafe(`${bilan.buyCount + bilan.sellCount} opération(s) or`),
      bg: profitPositive ? [248, 250, 252] : [254, 242, 242],
      border: profitPositive ? [148, 163, 184] : [248, 113, 113],
      titleColor: [71, 85, 105],
      valColor: profitPositive ? [15, 23, 42] : [185, 28, 28],
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = leftX + idx * (kpiW + kpiGap);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, kpiW, 22.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...card.titleColor);
    doc.text(card.title, cx + 2.6, y + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(card.value.length > 14 ? 8 : 9.2);
    doc.setTextColor(...card.valColor);
    doc.text(card.value, cx + 2.6, y + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, cx + 2.6, y + 16.2);
    doc.setFont('helvetica', 'bold');
    doc.text(card.sub2, cx + 2.6, y + 20.2);
  });

  // Section 2: Side-by-Side Income Statement & Treasury/Stock/Clients Cards
  y += 26;
  const panelGap = 5;
  const panelW = (innerW - panelGap) / 2; // 81.5mm
  const leftPanelX = leftX;
  const rightPanelX = leftX + panelW + panelGap;
  const panelH = 46.5;

  // Left Panel: Compte de Résultat
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftPanelX, y, panelW, panelH, 2, 2, 'FD');

  doc.setFillColor(...bilanPalette.panelHeadBg);
  doc.roundedRect(leftPanelX, y, panelW, 7.5, bilanPalette.radius ? 1.8 : 0, bilanPalette.radius ? 1.8 : 0, 'F');
  doc.rect(leftPanelX, y + 4, panelW, 3.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...bilanPalette.panelHeadText);
  doc.text('COMPTE DE RÉSULTAT (PÉRIODE)', leftPanelX + 3.5, y + 5);

  const pnlRows: Array<{ label: string; value: string; color?: [number, number, number]; bold?: boolean }> = [
    { label: "Chiffre d'affaires (Ventes)", value: formatXof(summary.totalSellPeriod), color: [4, 120, 87], bold: true },
    {
      label: 'Coût or vendu (COGS est.)',
      value: summary.cogsPeriodXof > 0 ? `-${formatXof(summary.cogsPeriodXof)}` : formatXof(0),
      color: [71, 85, 105],
    },
    { label: 'Marge brute sur métal', value: formatXof(bilan.grossMarginXof), color: [15, 23, 42], bold: true },
    {
      label: 'Dépenses opérationnelles',
      value: summary.totalExpPeriod > 0 ? `-${formatXof(summary.totalExpPeriod)}` : formatXof(0),
      color: [185, 28, 28],
    },
    {
      label: 'Flux net trésorerie période',
      value: formatXof(summary.cashflowNetPeriod),
      color: summary.cashflowNetPeriod >= 0 ? [15, 23, 42] : [185, 28, 28],
    },
  ];

  let py = y + 11.8;
  pnlRows.forEach((row, idx) => {
    if (idx > 0) {
      doc.setDrawColor(241, 245, 249);
      doc.line(leftPanelX + 3, py - 3.4, leftPanelX + panelW - 3, py - 3.4);
    }
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(row.label), leftPanelX + 3.5, py);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(row.color ?? [15, 23, 42]));
    doc.text(pdfSafe(row.value), leftPanelX + panelW - 3.5, py, { align: 'right' });
    py += 5.1;
  });

  // Left Panel Bottom Highlight Row
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(leftPanelX, y + panelH - 9, panelW, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('RÉSULTAT NET ESTIMÉ', leftPanelX + 3.5, y + panelH - 3.3);
  doc.setFontSize(8.8);
  doc.setTextColor(profitPositive ? 4 : 185, profitPositive ? 120 : 28, profitPositive ? 87 : 28);
  doc.text(pdfSafe(formatXof(summary.estimatedNetProfit)), leftPanelX + panelW - 3.5, y + panelH - 3.2, {
    align: 'right',
  });

  // Right Panel: Trésorerie Actuelle & Situation Stock / Tiers
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightPanelX, y, panelW, panelH, 2, 2, 'FD');

  doc.setFillColor(...bilanPalette.panelHeadBg);
  doc.roundedRect(rightPanelX, y, panelW, 7.5, bilanPalette.radius ? 1.8 : 0, bilanPalette.radius ? 1.8 : 0, 'F');
  doc.rect(rightPanelX, y + 4, panelW, 3.5, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(rightPanelX, y + 7.5, rightPanelX + panelW, y + 7.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...bilanPalette.panelHeadText);
  doc.text('TRÉSORERIE, STOCK & TIERS', rightPanelX + 3.5, y + 5);

  let ry = y + 11.8;
  summary.channelBalances.forEach((ch, idx) => {
    if (idx > 0) {
      doc.setDrawColor(241, 245, 249);
      doc.line(rightPanelX + 3, ry - 3.4, rightPanelX + panelW - 3, ry - 3.4);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(labelPaymentShort(ch.method, lang)), rightPanelX + 3.5, ry);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(ch.balance >= 0 ? 15 : 185, ch.balance >= 0 ? 23 : 28, ch.balance >= 0 ? 42 : 28);
    doc.text(pdfSafe(formatXof(ch.balance)), rightPanelX + panelW - 3.5, ry, { align: 'right' });
    ry += 5;
  });

  // Stock line before total cash row
  doc.setDrawColor(226, 232, 240);
  doc.line(rightPanelX + 3, ry - 3.2, rightPanelX + panelW - 3, ry - 3.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text('Stock or en coffre (24K)', rightPanelX + 3.5, ry);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(146, 64, 14);
  doc.text(
    pdfSafe(`${formatGrams(bilan.stockPureGrams, 2)} pur`),
    rightPanelX + panelW - 3.5,
    ry,
    { align: 'right' }
  );

  // Right Panel Bottom Highlight Row: Total Trésorerie
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(rightPanelX, y + panelH - 9, panelW, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL TRÉSORERIE', rightPanelX + 3.5, y + panelH - 3.3);
  doc.setFontSize(8.8);
  const cashPositive = bilan.totalCashAvailableXof >= 0;
  doc.setTextColor(cashPositive ? 15 : 185, cashPositive ? 23 : 28, cashPositive ? 42 : 28);
  doc.text(
    pdfSafe(formatXof(bilan.totalCashAvailableXof)),
    rightPanelX + panelW - 3.5,
    y + panelH - 3.2,
    { align: 'right' }
  );

  // Sub-strip: Receivables, Payables, Stock Valuation & Cash Adjustments Summary
  y += panelH + 3.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(leftX, y, innerW, 11, 1.5, 1.5, 'FD');
  const subColW = innerW / 3;
  const subMetrics = [
    {
      label: 'CRÉANCES CLIENTS',
      val: bilan.receivablesClientsXof > 0 ? `+${formatXof(bilan.receivablesClientsXof)}` : formatXof(0),
      color: [4, 120, 87] as [number, number, number],
    },
    {
      label: 'DETTES FOURNISSEURS',
      val: bilan.payablesSuppliersXof > 0 ? `-${formatXof(bilan.payablesSuppliersXof)}` : formatXof(0),
      color: [185, 28, 28] as [number, number, number],
    },
    {
      label: 'VALEUR STOCK 24K EST.',
      val:
        bilan.stockEstimatedValueXof !== null
          ? formatXof(bilan.stockEstimatedValueXof)
          : `${formatGrams(bilan.stockPureGrams, 2)} (Cours N/C)`,
      color: [146, 64, 14] as [number, number, number],
    },
  ];
  subMetrics.forEach((m, i) => {
    const sx = leftX + i * subColW + 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, sx, y + 4.2);
    doc.setFontSize(8);
    doc.setTextColor(...m.color);
    doc.text(pdfSafe(m.val), sx, y + 8.8);
  });

  y += 14.5;

  // Section 3: Expenses by Category Strip (if any)
  if (bilan.expensesByCategory.length > 0) {
    y = ensureSpace(y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text('VENTILATION DES DÉPENSES PAR CATÉGORIE', leftX, y);
    y += 2.2;

    const catRowH = 6.2;
    const catCols = Math.min(2, bilan.expensesByCategory.length);
    const catTileW = (innerW - (catCols - 1) * 3) / catCols;
    bilan.expensesByCategory.slice(0, 6).forEach((item, idx) => {
      const colIdx = idx % catCols;
      const rowIdx = Math.floor(idx / catCols);
      const txX = leftX + colIdx * (catTileW + 3);
      const txY = y + rowIdx * (catRowH + 1.8);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(txX, txY, catTileW, catRowH, 1.2, 1.2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(`${labelExpenseCategory(item.category, lang)} (${item.count})`), txX + 2.5, txY + 4.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(185, 28, 28);
      doc.text(pdfSafe(formatXof(item.totalXof)), txX + catTileW - 2.5, txY + 4.2, {
        align: 'right',
      });
    });

    const catRowsCount = Math.ceil(Math.min(6, bilan.expensesByCategory.length) / catCols);
    y += catRowsCount * (catRowH + 1.8) + 3.2;
  }

  // Section 4: Paginated Journal des Opérations de la Période
  const drawTxTableHeader = (startY: number): number => {
    doc.setFillColor(...bilanPalette.panelHeadBg);
    doc.setDrawColor(203, 213, 225);
    doc.rect(leftX, startY, innerW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...bilanPalette.panelHeadText);
    doc.text('N° REÇU', leftX + 2.5, startY + 5.3);
    doc.text('DATE', leftX + 30, startY + 5.3);
    doc.text('TYPE', leftX + 50, startY + 5.3);
    doc.text('TIERS', leftX + 64, startY + 5.3);
    doc.text('POIDS / OR FIN', leftX + 131, startY + 5.3, { align: 'right' });
    doc.text('MONTANT', rightX - 2.5, startY + 5.3, { align: 'right' });
    return startY + 8;
  };

  y = ensureSpace(y, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(`JOURNAL DES OPÉRATIONS (${periodTx.length})`), leftX, y);
  y += 2.5;

  if (periodTx.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(leftX, y, innerW, 11, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Aucune opération active enregistrée sur cette période.', leftX + innerW / 2, y + 6.8, {
      align: 'center',
    });
    y += 16;
  } else {
    y = drawTxTableHeader(y);
    periodTx.forEach((tx, idx) => {
      if (y + 7.2 > maxBodyY) {
        doc.addPage();
        y = drawPageShell(false);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(15, 23, 42);
        doc.text("JOURNAL DES OPÉRATIONS (SUITE)", leftX, y);
        y += 2.5;
        y = drawTxTableHeader(y);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(leftX, y, innerW, 7, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(leftX, y + 7, rightX, y + 7);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(tx.receiptNumber), leftX + 2.5, y + 4.7);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfSafe(new Date(tx.txDate).toLocaleDateString('fr-FR')),
        leftX + 30,
        y + 4.7
      );

      doc.setFont('helvetica', 'bold');
      if (tx.type === 'buy') {
        doc.setTextColor(146, 64, 14);
      } else {
        doc.setTextColor(4, 120, 87);
      }
      doc.text(tx.type === 'buy' ? 'ACHAT' : 'VENTE', leftX + 50, y + 4.7);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const clientLabel = (doc.splitTextToSize(pdfSafe(tx.clientName), 32) as string[])[0] ?? tx.clientName;
      doc.text(clientLabel, leftX + 64, y + 4.7);

      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfSafe(`${tx.grossWeightGrams.toFixed(2)}g / ${tx.netPureWeightGrams.toFixed(2)}g`),
        leftX + 131,
        y + 4.7,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(tx.remainingXof > 0 ? 185 : 15, tx.remainingXof > 0 ? 28 : 23, tx.remainingXof > 0 ? 28 : 42);
      doc.text(pdfSafe(formatXof(tx.totalXof)), rightX - 2.5, y + 4.7, { align: 'right' });

      y += 7;
    });

    // Dedicated Purchase & Sale Subtotal Summary Rows (light neutral rows)
    y = ensureSpace(y, 17);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(leftX, y, innerW, 7.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    doc.text(
      pdfSafe(`TOTAL ACHATS D'OR (${bilan.buyCount} op. · Versé : ${formatXof(bilan.buyPaidPeriod)})`),
      leftX + 2.5,
      y + 4.9
    );
    doc.text(
      pdfSafe(`${bilan.buyGrossGrams.toFixed(2)}g / ${bilan.buyPureGrams.toFixed(2)}g`),
      leftX + 131,
      y + 4.9,
      { align: 'right' }
    );
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(formatXof(summary.totalBuyPeriod)), rightX - 2.5, y + 4.9, { align: 'right' });
    y += 7.2;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(leftX, y, innerW, 7.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    doc.text(
      pdfSafe(`TOTAL VENTES D'OR (${bilan.sellCount} op. · Encaissé : ${formatXof(bilan.sellPaidPeriod)})`),
      leftX + 2.5,
      y + 4.9
    );
    doc.text(
      pdfSafe(`${bilan.sellGrossGrams.toFixed(2)}g / ${bilan.sellPureGrams.toFixed(2)}g`),
      leftX + 131,
      y + 4.9,
      { align: 'right' }
    );
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(formatXof(summary.totalSellPeriod)), rightX - 2.5, y + 4.9, { align: 'right' });
    y += 11.5;
  }

  // Section 5: Expenses & Cash Movements Detail (if present in period)
  if (periodExp.length > 0) {
    y = ensureSpace(y, 20);
    const drawExpHeader = (startY: number): number => {
      doc.setFillColor(...bilanPalette.panelHeadBg);
      doc.setDrawColor(203, 213, 225);
      doc.rect(leftX, startY, innerW, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...bilanPalette.panelHeadText);
      doc.text('DATE', leftX + 2.5, startY + 5);
      doc.text('CATÉGORIE', leftX + 28, startY + 5);
      doc.text('CANAL', leftX + 68, startY + 5);
      doc.text('MOTIF', leftX + 95, startY + 5);
      doc.text('MONTANT', rightX - 2.5, startY + 5, { align: 'right' });
      return startY + 7.5;
    };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(`DÉTAIL DES DÉPENSES (${periodExp.length})`), leftX, y);
    y += 2.5;
    y = drawExpHeader(y);

    periodExp.forEach((exp, idx) => {
      if (y + 6.8 > maxBodyY) {
        doc.addPage();
        y = drawPageShell(false);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(15, 23, 42);
        doc.text('DÉTAIL DES DÉPENSES (SUITE)', leftX, y);
        y += 2.5;
        y = drawExpHeader(y);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(leftX, y, innerW, 6.5, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(leftX, y + 6.5, rightX, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(formatIsoDateFr(exp.expenseDate)), leftX + 2.5, y + 4.4);
      doc.text(pdfSafe(labelExpenseCategory(exp.category, lang).slice(0, 20)), leftX + 28, y + 4.4);
      doc.text(pdfSafe(labelPaymentShort(exp.paymentMethod, lang).slice(0, 14)), leftX + 68, y + 4.4);
      doc.setTextColor(15, 23, 42);
      const descLine = (doc.splitTextToSize(pdfSafe(exp.description), 44) as string[])[0] ?? exp.description;
      doc.text(descLine, leftX + 95, y + 4.4);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(185, 28, 28);
      doc.text(pdfSafe(`-${formatXof(exp.amountXof)}`), rightX - 2.5, y + 4.4, { align: 'right' });
      y += 6.5;
    });
    y += 3.5;
  }

  if (periodCashAdjustments.length > 0) {
    y = ensureSpace(y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const depositsText = bilan.periodCashDepositsXof > 0 ? `+${formatXof(bilan.periodCashDepositsXof)}` : formatXof(0);
    const withdrawalsText =
      bilan.periodCashWithdrawalsXof > 0 ? `-${formatXof(bilan.periodCashWithdrawalsXof)}` : formatXof(0);
    doc.text(
      pdfSafe(
        `MOUVEMENTS DE CAISSE (${periodCashAdjustments.length}) · Dépôts : ${depositsText} · Retraits : ${withdrawalsText}`
      ),
      leftX,
      y
    );
    y += 2.8;
    for (const adj of periodCashAdjustments) {
      if (y + 5.5 > maxBodyY) {
        doc.addPage();
        y = drawPageShell(false);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfSafe(
          `${formatIsoDateFr(adj.entryDate)} · ${adj.type === 'deposit' ? 'Dépôt' : 'Retrait'} (${
            labelPaymentShort(adj.paymentMethod, lang)
          }) — ${adj.description.slice(0, 46)}`
        ),
        leftX + 2,
        y + 3.6
      );
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(adj.type === 'deposit' ? 4 : 180, adj.type === 'deposit' ? 120 : 83, adj.type === 'deposit' ? 87 : 9);
      doc.text(
        pdfSafe(`${adj.type === 'deposit' ? '+' : '-'}${formatXof(adj.amountXof)}`),
        rightX - 2,
        y + 3.6,
        { align: 'right' }
      );
      y += 5;
    }
    y += 3;
  }

  // Section 6: Arrêté du Résultat & Double Signature Cards
  const sigBoxH = 31;
  let finalSigY = y + 3;
  if (finalSigY + sigBoxH > maxBodyY + 1) {
    doc.addPage();
    y = drawPageShell(false);
    // Executive closure box above signatures when spilling to a new page so the page feels complete
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(leftX, y, innerW, 20, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('SYNTHÈSE DE CLÔTURE & ARRÊTÉ COMPTABLE', leftX + 4, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      pdfSafe(
        `Résultat net estimé : ${formatXof(summary.estimatedNetProfit)} · Total trésorerie : ${formatXof(
          bilan.totalCashAvailableXof
        )} · Stock 24K : ${formatGrams(bilan.stockPureGrams, 2)} pur`
      ),
      leftX + 4,
      y + 12
    );
    doc.text(
      pdfSafe(`Créances : +${formatXof(bilan.receivablesClientsXof)} · Dettes : -${formatXof(bilan.payablesSuppliersXof)}`),
      leftX + 4,
      y + 16.5
    );
    finalSigY = y + 25;
  } else if (doc.getNumberOfPages() === 1 && y < 224) {
    finalSigY = Math.max(y + 4, 229);
  }
  const sigBoxW = (innerW - 10) / 2;

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(252, 252, 253);
  doc.roundedRect(leftX, finalSigY, sigBoxW, sigBoxH, 2, 2, 'FD');
  doc.roundedRect(rightX - sigBoxW, finalSigY, sigBoxW, sigBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text('VISA COMPTABLE / GÉRANT', leftX + 4, finalSigY + 5.8);
  doc.text('APPROBATION DIRECTION', rightX - 4, finalSigY + 5.8, { align: 'right' });

  if (shop.stampDataUrl) {
    try {
      const stampFmt = shop.stampDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shop.stampDataUrl, stampFmt, leftX + sigBoxW - 24, finalSigY + 5, 18, 18);
    } catch {
      // ignore invalid stamp
    }
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(leftX + 4, finalSigY + 23, leftX + sigBoxW - 4, finalSigY + 23);
  doc.line(rightX - sigBoxW + 4, finalSigY + 23, rightX - 4, finalSigY + 23);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    pdfSafe(`${shop.name.slice(0, 30)}${options?.operatorName ? ` · ${options.operatorName.slice(0, 18)}` : ''}`),
    leftX + 4,
    finalSigY + 27.8
  );
  doc.text(pdfSafe(`Bilan arrêté le ${formatIsoDateFr(bilan.periodEndKey)}`), rightX - 4, finalSigY + 27.8, {
    align: 'right',
  });

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(leftX, 270, rightX, 270);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    const footerDocLabel = isDailyReport
      ? `Bilan de la journée (${formatIsoDateFr(bilan.periodEndKey)})`
      : `Bilan Financier (${periodLabel})`;
    const fLeft = (
      doc.splitTextToSize(
        pdfSafe(`${shop.name}${shop.phone ? ` · ${shop.phone}` : ''} · ${footerDocLabel}`),
        105
      ) as string[]
    )[0];
    doc.text(fLeft ?? '', leftX, 276.5);
    doc.text(pdfSafe(`Page ${p} / ${totalPages} · Document officiel · Présentation client`), rightX, 276.5, {
      align: 'right',
    });
  }

  const safeShopName = shop.name.replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = isDailyReport
    ? `Bilan_Journee_${safeShopName}_${bilan.periodEndKey}.pdf`
    : `Bilan_${safeShopName}_${periodLabel}_${bilan.periodEndKey}.pdf`;
  doc.save(fileName);
}

export async function generateDailyReportPdf(params: {
  shop: ShopConfig;
  transactions: GoldTransaction[];
  expenses: CashExpense[];
  cashAdjustments: CashAdjustment[];
  clients: ClientContact[];
  stockMovements: import('../types/domain').StockMovement[];
  operatorName?: string;
  bilan?: BilanReportMetrics;
}): Promise<void> {
  const dailyBilan =
    params.bilan ??
    computeBilanMetrics({
      transactions: params.transactions,
      expenses: params.expenses,
      cashAdjustments: params.cashAdjustments,
      clients: params.clients,
      stockMovements: params.stockMovements,
      buyPrice24kXof: params.shop.buyPrice24kXof,
      period: 'day',
    });

  await generateFinancialReportPdf(
    params.shop,
    dailyBilan.summary.periodTx,
    dailyBilan.summary.periodExp,
    'Jour',
    {
      period: 'day',
      operatorName: params.operatorName,
      bilan: dailyBilan,
    }
  );
}

export function buildClientStatementWhatsappUrl(
  client: ClientContact,
  transactions: GoldTransaction[],
  shop: ShopConfig
): string {
  const active = transactions.filter((tx) => tx.status === 'active');
  const buys = active.filter((tx) => tx.type === 'buy').reduce((s, tx) => s + tx.totalXof, 0);
  const sells = active.filter((tx) => tx.type === 'sell').reduce((s, tx) => s + tx.totalXof, 0);
  const soldeLabel =
    client.balanceXof > 0
      ? `À recevoir du client : ${formatXof(client.balanceXof)}`
      : client.balanceXof < 0
      ? `À payer au fournisseur : ${formatXof(Math.abs(client.balanceXof))}`
      : 'Compte soldé (0 FCFA)';
  const lines = [
    `*${shop.name}* — Relevé de compte`,
    `Client / Orpailleur : ${client.name}`,
    `Opérations actives : ${active.length}`,
    `Total Achats : ${formatXof(buys)} · Total Ventes : ${formatXof(sells)}`,
    `Situation : ${soldeLabel}`,
    `Date : ${new Date().toLocaleDateString('fr-FR')}`,
  ];
  const digits = (client.phone || '').replace(/[^0-9]/g, '');
  const prefix = digits.length >= 8 ? `https://wa.me/${digits.length === 8 ? `223${digits}` : digits}` : 'https://wa.me/';
  return `${prefix}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function generateClientStatementPdf(
  client: ClientContact,
  clientTransactions: GoldTransaction[],
  clientAdjustments: CashAdjustment[],
  shop: ShopConfig,
  lang: Language = 'fr'
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;
  const leftX = margin + 7;
  const rightX = pageW - margin - 7;
  const innerW = rightX - leftX;

  const drawFrame = () => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.roundedRect(margin, 12, contentW, pageH - 24, 2, 2, 'FD');
    doc.setFillColor(0, 0, 0);
    doc.rect(margin, 12, contentW, 2.4, 'F');
  };

  drawFrame();

  const logoSrc = shop.logoDataUrl || getDefaultLogoPngDataUrl(shop.name);
  if (logoSrc) {
    try {
      const fmt = logoSrc.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, leftX, 20, 16, 16);
    } catch {
      // ignore logo error
    }
  }

  const headerX = logoSrc ? leftX + 20 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(shop.name.toUpperCase().slice(0, 36)), headerX, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (shop.address) doc.text(pdfSafe(shop.address.slice(0, 55)), headerX, 30.5);
  if (shop.phone) doc.text(pdfSafe(`Tél : ${shop.phone}`), headerX, 35);

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.55);
  doc.roundedRect(rightX - 56, 20, 56, 8.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('RELEVÉ DE COMPTE', rightX - 28, 25.5, { align: 'center' });
  doc.setFontSize(8.2);
  doc.text(pdfSafe(`Édité le ${new Date().toLocaleDateString('fr-FR')}`), rightX, 34, { align: 'right' });

  let y = 43;
  doc.setLineWidth(0.5);
  doc.line(leftX, y, rightX, y);
  y += 5;

  // Client Card
  doc.setFillColor(246, 246, 246);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.45);
  doc.roundedRect(leftX, y, innerW, 24, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('TITULAIRE DU COMPTE', leftX + 4, y + 5.5);
  doc.setFontSize(11.5);
  doc.text(pdfSafe(client.name), leftX + 4, y + 11.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    pdfSafe(
      `${labelClientKind(client.kind, lang)}${client.phone ? ` · Tél : ${client.phone}` : ''}${
        client.address ? ` · ${client.address}` : ''
      }`
    ).slice(0, 75),
    leftX + 4,
    y + 17.5
  );
  if (client.idNumber) {
    doc.text(pdfSafe(`Pièce N° : ${client.idNumber}`), leftX + 4, y + 22);
  }

  const soldeText =
    client.balanceXof > 0
      ? `DÛ AU COMPTOIR : ${formatXof(client.balanceXof)}`
      : client.balanceXof < 0
      ? `DÛ AU FOURNISSEUR : ${formatXof(Math.abs(client.balanceXof))}`
      : 'COMPTE SOLDÉ : 0 FCFA';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(pdfSafe(soldeText), rightX - 4, y + 12, { align: 'right' });

  y += 29;

  // Summary strip
  const activeTx = clientTransactions.filter((tx) => tx.status === 'active');
  const totalBuy = activeTx.filter((t) => t.type === 'buy').reduce((s, t) => s + t.totalXof, 0);
  const totalSell = activeTx.filter((t) => t.type === 'sell').reduce((s, t) => s + t.totalXof, 0);
  const totalAdvances = clientAdjustments
    .filter((a) => a.kind === 'advance')
    .reduce((s, a) => s + a.amountXof, 0);

  const boxW = (innerW - 6) / 3;
  const kpis = [
    { label: 'TOTAL ACHATS OR', value: formatXof(totalBuy) },
    { label: 'TOTAL VENTES OR', value: formatXof(totalSell) },
    { label: 'AVANCES TERRAIN', value: formatXof(totalAdvances) },
  ];
  kpis.forEach((k, i) => {
    const bx = leftX + i * (boxW + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.45);
    doc.roundedRect(bx, y, boxW, 14, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(k.label, bx + 3, y + 5.2);
    doc.setFontSize(9.8);
    doc.text(pdfSafe(k.value), bx + 3, y + 11.2);
  });

  y += 20;

  // Combined ledger rows
  interface LedgerRow {
    dateIso: string;
    ref: string;
    detail: string;
    total: string;
    paid: string;
    remain: string;
  }
  const rows: LedgerRow[] = [
    ...clientTransactions.map((tx) => ({
      dateIso: tx.txDate,
      ref: tx.receiptNumber,
      detail: `${tx.type === 'buy' ? 'Achat' : 'Vente'} ${tx.grossWeightGrams.toFixed(2)}g (${tx.purityThousandths}‰)${
        tx.status === 'cancelled' ? ' [ANNULÉ]' : ''
      }`,
      total: formatXof(tx.totalXof),
      paid: formatXof(tx.paidXof),
      remain: formatXof(tx.remainingXof),
    })),
    ...clientAdjustments.map((adj) => ({
      dateIso: adj.entryDate,
      ref: adj.kind === 'advance' ? 'AVANCE' : 'RÈGLEMENT',
      detail: adj.description.slice(0, 38),
      total: formatXof(adj.amountXof),
      paid: adj.type === 'deposit' ? 'Encaissé' : 'Versé',
      remain: '—',
    })),
  ].sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

  const drawTableHeader = () => {
    doc.setFillColor(240, 240, 240);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.45);
    doc.rect(leftX, y, innerW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.text('DATE', leftX + 2.5, y + 5.3);
    doc.text('RÉFÉRENCE', leftX + 23, y + 5.3);
    doc.text('OPÉRATION', leftX + 51, y + 5.3);
    doc.text('MONTANT', leftX + 118, y + 5.3, { align: 'right' });
    doc.text('RÉGLÉ', leftX + 143, y + 5.3, { align: 'right' });
    doc.text('RESTE', rightX - 2.5, y + 5.3, { align: 'right' });
    y += 8;
  };

  drawTableHeader();

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Aucune opération enregistrée pour ce contact.', leftX + 4, y + 8);
    y += 14;
  } else {
    for (const r of rows) {
      if (y > 258) {
        doc.addPage();
        drawFrame();
        y = 22;
        drawTableHeader();
      }
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.rect(leftX, y, innerW, 7.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.text(pdfSafe(new Date(r.dateIso).toLocaleDateString('fr-FR')), leftX + 2.5, y + 5);
      doc.setFont('helvetica', 'bold');
      doc.text(pdfSafe(r.ref.slice(0, 14)), leftX + 23, y + 5);
      doc.setFont('helvetica', 'normal');
      doc.text(pdfSafe(r.detail.slice(0, 32)), leftX + 51, y + 5);
      doc.text(pdfSafe(r.total), leftX + 118, y + 5, { align: 'right' });
      doc.text(pdfSafe(r.paid), leftX + 143, y + 5, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(pdfSafe(r.remain), rightX - 2.5, y + 5, { align: 'right' });
      y += 7.5;
    }
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.line(leftX, 272, rightX, 272);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(pdfSafe(`${shop.name} · Relevé de compte (${client.name})`), leftX, 277);
    doc.text(pdfSafe(`Page ${p} / ${totalPages}`), rightX, 277, { align: 'right' });
  }

  doc.save(`Releve_${client.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);
}

export function generateProformaPdf(params: {
  type: TransactionType;
  clientName?: string;
  lots: WeighingLotRow[];
  shop: ShopConfig;
  lang?: Language;
  notes?: string;
}): void {
  const { type, clientName, lots, shop, lang = 'fr', notes } = params;
  if (lots.length === 0) return;

  const isBuy = type === 'buy';
  const design = normalizeA4InvoiceDesign(shop.a4InvoiceDesign);
  const isRoyal = design === 'royal_gold';
  const isModern = design === 'modern_minimal';
  const isOfficial = design === 'official_grid';

  type Rgb = [number, number, number];
  const frameDraw: Rgb = isRoyal ? [214, 211, 209] : isOfficial ? [30, 41, 59] : [203, 213, 225];
  const accentLine: Rgb = isRoyal ? [180, 83, 9] : isModern ? [148, 163, 184] : [15, 23, 42];
  const headBg: Rgb = isRoyal ? [250, 248, 245] : [248, 250, 252];
  const headText: Rgb = isRoyal ? [41, 37, 36] : [15, 23, 42];

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;
  const leftX = margin + 7;
  const rightX = pageW - margin - 7;
  const innerW = rightX - leftX;

  const drawShell = () => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...frameDraw);
    doc.setLineWidth(isOfficial ? 0.55 : 0.35);
    doc.roundedRect(margin, 12, contentW, pageH - 24, isOfficial ? 0 : 2, isOfficial ? 0 : 2, 'FD');
    doc.setFillColor(...accentLine);
    doc.rect(margin, 12, contentW, 1.0, 'F');
  };

  drawShell();

  const logoSrc = shop.logoDataUrl || getDefaultLogoPngDataUrl(shop.name);
  if (logoSrc) {
    try {
      const fmt = logoSrc.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, leftX, 20, 16, 16);
    } catch {
      // ignore logo failure
    }
  }

  const headerX = logoSrc ? leftX + 20 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(shop.name.toUpperCase().slice(0, 36)), headerX, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (shop.address) doc.text(pdfSafe(shop.address.slice(0, 55)), headerX, 30.2);
  if (shop.phone) doc.text(pdfSafe(`Tél : ${shop.phone}`), headerX, 34.5);

  doc.setFillColor(...headBg);
  doc.setDrawColor(...accentLine);
  doc.setLineWidth(0.45);
  doc.roundedRect(rightX - 60, 19.5, 60, 8.5, isOfficial ? 0 : 1.5, isOfficial ? 0 : 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...headText);
  doc.text(pdfSafe(t(lang, 'proformaTitle').toUpperCase()), rightX - 30, 25.1, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);
  doc.text(isBuy ? "ESTIMATION D'ACHAT" : 'DEVIS DE VENTE', rightX, 33, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(pdfSafe(`Édité le ${new Date().toLocaleDateString('fr-FR')}`), rightX, 37.5, { align: 'right' });

  let y = 43;
  doc.setDrawColor(...frameDraw);
  doc.setLineWidth(0.35);
  doc.line(leftX, y, rightX, y);
  y += 5;

  // Client banner
  doc.setFillColor(252, 253, 254);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(leftX, y, innerW, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(isBuy ? 'FOURNISSEUR / ORPAILLEUR :' : 'CLIENT / DESTINATAIRE :', leftX + 4, y + 6);
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe((clientName && clientName.trim()) || 'Client Comptoir'), leftX + 54, y + 6);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafe(t(lang, 'proformaEstimateOnly')), leftX + 4, y + 11.2);
  y += 19;

  // Table Header
  const drawHeader = () => {
    doc.setFillColor(...headBg);
    doc.setDrawColor(...frameDraw);
    doc.setLineWidth(0.35);
    doc.rect(leftX, y, innerW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...headText);
    doc.text('LOT / FORME', leftX + 2.5, y + 5.2);
    doc.text('POIDS BRUT', leftX + 58, y + 5.2, { align: 'right' });
    doc.text('CARAT', leftX + 77, y + 5.2, { align: 'right' });
    doc.text('OR FIN (24K)', leftX + 104, y + 5.2, { align: 'right' });
    doc.text('PRIX UNIT. (/g)', leftX + 134, y + 5.2, { align: 'right' });
    doc.text('MONTANT', rightX - 2.5, y + 5.2, { align: 'right' });
    y += 8;
  };
  drawHeader();

  let totalGross = 0;
  let totalPure = 0;
  let totalXof = 0;

  for (const row of lots) {
    if (y > 240) {
      doc.addPage();
      drawShell();
      y = 22;
      drawHeader();
    }
    const pureG = row.pureGrams ?? row.weightGrams * (row.carat / 24) * (1 - (row.lossPercent ?? 0) / 100);
    totalGross += row.weightGrams;
    totalPure += pureG;
    totalXof += row.totalXof;

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.rect(leftX, y, innerW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(`${row.label} (${labelGoldForm(row.goldForm, lang)})`.slice(0, 32)), leftX + 2.5, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfSafe(formatGrams(row.weightGrams, 2)), leftX + 58, y + 5.2, { align: 'right' });
    doc.text(pdfSafe(`${row.carat.toFixed(1)}K`), leftX + 77, y + 5.2, { align: 'right' });
    doc.text(pdfSafe(formatGrams(pureG, 2)), leftX + 104, y + 5.2, { align: 'right' });
    doc.text(pdfSafe(`${Math.round(row.unitPriceForCaratXof).toLocaleString('fr-FR')} F`), leftX + 134, y + 5.2, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(pdfSafe(formatXof(row.totalXof)), rightX - 2.5, y + 5.2, { align: 'right' });
    y += 8;
  }

  y += 5;
  const roundedTotal = Math.round(totalXof);
  doc.setFillColor(...headBg);
  doc.setDrawColor(...accentLine);
  doc.setLineWidth(0.4);
  doc.roundedRect(leftX, y, innerW, 13, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...headText);
  doc.text(
    pdfSafe(`TOTAL ESTIMÉ (${lots.length} lot${lots.length > 1 ? 's' : ''} · ${formatGrams(totalGross, 2)} brut / ${formatGrams(totalPure, 2)} pur)`),
    leftX + 4,
    y + 8.2
  );
  doc.setFontSize(11.5);
  doc.text(pdfSafe(formatXof(roundedTotal)), rightX - 4, y + 8.4, { align: 'right' });

  y += 17;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const words = doc.splitTextToSize(pdfSafe(`Arrêté le présent devis à la somme de : ${amountToFrenchWords(roundedTotal)} francs CFA.`), innerW) as string[];
  doc.text(words.slice(0, 2), leftX, y);
  y += words.slice(0, 2).length * 4.5 + 2;

  if (shop.usdToXof > 0 && shop.eurToXof > 0 && roundedTotal > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      pdfSafe(
        `Contre-valeur indicative : ${(roundedTotal / shop.usdToXof).toFixed(2)} USD · ${(roundedTotal / shop.eurToXof).toFixed(2)} EUR`
      ),
      leftX,
      y
    );
    y += 5;
  }

  if (notes && notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(pdfSafe(`Notes : ${notes.trim().slice(0, 220)}`), leftX, y + 2);
  }

  // Stamp & Signature
  const sigY = 235;
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(leftX, sigY, 80, 30, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('CACHET & VISA DU COMPTOIR', leftX + 4, sigY + 6);
  if (shop.stampDataUrl) {
    try {
      const stampFmt = shop.stampDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shop.stampDataUrl, stampFmt, leftX + 54, sigY + 5, 20, 20);
    } catch {
      // ignore stamp error
    }
  }

  doc.setDrawColor(...frameDraw);
  doc.line(leftX, 273, rightX, 273);
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfSafe(`${shop.name}${shop.phone ? ` · ${shop.phone}` : ''}`), leftX, 278);
  doc.text(pdfSafe(t(lang, 'proformaEstimateOnly')), rightX, 278, { align: 'right' });

  doc.save(`Devis_${shop.name.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function generateSmeltingVoucherPdf(
  lot: SmeltingLot,
  shop: ShopConfig,
  lang: Language = 'fr'
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;
  const leftX = margin + 7;
  const rightX = pageW - margin - 7;
  const innerW = rightX - leftX;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, 12, contentW, pageH - 24, 2, 2, 'FD');
  doc.setFillColor(180, 83, 9);
  doc.rect(margin, 12, contentW, 1.0, 'F');

  const logoSrc = shop.logoDataUrl || getDefaultLogoPngDataUrl(shop.name);
  if (logoSrc) {
    try {
      const fmt = logoSrc.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, leftX, 20, 16, 16);
    } catch {
      // ignore logo error
    }
  }

  const headerX = logoSrc ? leftX + 20 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(shop.name.toUpperCase().slice(0, 36)), headerX, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (shop.address) doc.text(pdfSafe(shop.address.slice(0, 55)), headerX, 30.2);
  if (shop.phone) doc.text(pdfSafe(`Tél : ${shop.phone}`), headerX, 34.5);

  doc.setFillColor(250, 248, 245);
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.45);
  doc.roundedRect(rightX - 62, 19.5, 62, 8.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(120, 53, 15);
  doc.text(pdfSafe(t(lang, 'smeltingVoucherTitle').toUpperCase()), rightX - 31, 25.1, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(pdfSafe(lot.lotNumber), rightX, 33.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    pdfSafe(lot.status === 'completed' ? 'Statut : FONTE TERMINÉE' : 'Statut : EN COURS DE FONTE'),
    rightX,
    38,
    { align: 'right' }
  );

  let y = 44;
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.35);
  doc.line(leftX, y, rightX, y);
  y += 7;

  const drawRow = (label: string, val: string) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(leftX, y, innerW, 9, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(label), leftX + 4, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(val), rightX - 4, y + 6, { align: 'right' });
    y += 9;
  };

  drawRow('Date de départ', new Date(lot.startedAt).toLocaleString('fr-FR'));
  drawRow('Fondeur / Raffinerie', lot.refineryName || 'Atelier du comptoir');
  drawRow('Matière source → Cible', `${labelGoldForm(lot.sourceForm, lang)} → ${labelGoldForm(lot.targetForm, lang)}`);
  drawRow('Poids brut au départ', formatGrams(lot.grossInputGrams, 2));
  drawRow('Or pur théorique estimé (24K)', formatGrams(lot.estimatedPureGrams, 2));

  if (lot.status === 'completed') {
    y += 4;
    drawRow('Date de retour / achèvement', lot.completedAt ? new Date(lot.completedAt).toLocaleString('fr-FR') : '—');
    drawRow('Poids brut obtenu après fonte', formatGrams(lot.outputGrossGrams ?? 0, 2));
    drawRow('Titre obtenu (Carat)', `${(lot.outputCarat ?? 24).toFixed(1)} K`);
    drawRow('Or pur obtenu (24K)', formatGrams(lot.outputPureGrams ?? 0, 2));
    drawRow(
      'Écart / Perte réelle de fonte',
      `${(lot.actualLossGrams ?? 0).toFixed(2)} g (${(lot.actualLossPercent ?? 0).toFixed(1)} %)`
    );
    if (lot.smeltingCostXof && lot.smeltingCostXof > 0) {
      drawRow('Frais de fonte engagés', formatXof(lot.smeltingCostXof));
    }
  }

  if (lot.notes) {
    y += 6;
    doc.setFillColor(250, 248, 245);
    doc.setDrawColor(214, 211, 209);
    doc.roundedRect(leftX, y, innerW, 18, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(120, 53, 15);
    doc.text('Observations :', leftX + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = (doc.splitTextToSize(pdfSafe(lot.notes), innerW - 8) as string[]).slice(0, 2);
    doc.text(wrapped, leftX + 4, y + 11);
  }

  const sigY = 230;
  const sigBoxW = (innerW - 10) / 2;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(leftX, sigY, sigBoxW, 34, 1.5, 1.5, 'FD');
  doc.roundedRect(rightX - sigBoxW, sigY, sigBoxW, 34, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text('CACHET & VISA DU COMPTOIR', leftX + 4, sigY + 6);
  doc.text('VISA FONDEUR / RAFFINERIE', rightX - 4, sigY + 6, { align: 'right' });

  if (shop.stampDataUrl) {
    try {
      const stampFmt = shop.stampDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shop.stampDataUrl, stampFmt, leftX + sigBoxW - 25, sigY + 6, 20, 20);
    } catch {
      // ignore stamp error
    }
  }

  doc.setDrawColor(214, 211, 209);
  doc.line(leftX, 272, rightX, 272);
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfSafe(`${shop.name}${shop.phone ? ` · ${shop.phone}` : ''}`), leftX, 277);
  doc.text(pdfSafe(`Bon de fonte ${lot.lotNumber}`), rightX, 277, { align: 'right' });

  doc.save(`${lot.lotNumber}.pdf`);
}
