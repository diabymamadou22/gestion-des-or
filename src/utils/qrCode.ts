import QRCode from 'qrcode';
import type { GoldTransaction, ShopConfig } from '../types/domain';

const qrCache = new Map<string, string>();

export function buildReceiptQrPayload(tx: GoldTransaction, shop: ShopConfig): string {
  const carat = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const dateShort = tx.txDate ? tx.txDate.slice(0, 10) : '';
  return [
    'SANUGOLD',
    tx.receiptNumber,
    tx.type.toUpperCase(),
    `${tx.grossWeightGrams.toFixed(2)}g`,
    `${carat.toFixed(1)}K`,
    `${Math.round(tx.totalXof)}XOF`,
    dateShort,
    shop.name.slice(0, 32),
  ].join('|');
}

export async function generateReceiptQrDataUrl(
  tx: GoldTransaction,
  shop: ShopConfig,
  width = 160
): Promise<string> {
  const payload = buildReceiptQrPayload(tx, shop);
  const cacheKey = `${payload}:${width}`;
  const cached = qrCache.get(cacheKey);
  if (cached) return cached;

  const dataUrl = await QRCode.toDataURL(payload, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
  if (qrCache.size > 100) {
    qrCache.clear();
  }
  qrCache.set(cacheKey, dataUrl);
  return dataUrl;
}
