import type { GoldTransaction, Language, ShopConfig } from '../types/domain';
import { formatGrams, formatXof } from './goldMath';
import { labelGoldForm, labelPaymentMethod } from './i18n';

export function isBluetoothPrinterSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { bluetooth?: unknown };
  return Boolean(nav.bluetooth);
}

function asciiClean(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function padLine(left: string, right: string, width = 32): string {
  const l = asciiClean(left);
  const r = asciiClean(right);
  const spaces = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(spaces)}${r}`.slice(0, width);
}

export function buildEscPosReceiptBytes(
  tx: GoldTransaction,
  shop: ShopConfig,
  lang: Language
): Uint8Array {
  const carat = tx.carat ?? (tx.purityThousandths / 1000) * 24;
  const unitCaratPrice = Math.round(tx.unitPriceXof * (carat / 24));
  const isBuy = tx.type === 'buy';
  const lines: string[] = [];

  const ESC = '\x1B';
  const GS = '\x1D';
  const INIT = `${ESC}@`;
  const CENTER = `${ESC}a\x01`;
  const LEFT = `${ESC}a\x00`;
  const BOLD_ON = `${ESC}E\x01`;
  const BOLD_OFF = `${ESC}E\x00`;
  const CUT = `${GS}V\x42\x00`;

  const push = (str: string) => lines.push(str);

  push(INIT);
  push(CENTER);
  push(BOLD_ON);
  push(asciiClean(shop.name.toUpperCase()));
  push(BOLD_OFF);
  if (shop.address) push(asciiClean(shop.address));
  if (shop.phone) push(`Tel: ${asciiClean(shop.phone)}`);
  push('--------------------------------');
  push(BOLD_ON);
  push(isBuy ? "BORDEREAU D'ACHAT" : 'RECU DE VENTE');
  push(asciiClean(tx.receiptNumber));
  push(BOLD_OFF);
  if (tx.status === 'cancelled') {
    push('*** DOCUMENT ANNULE ***');
  }
  push(asciiClean(new Date(tx.txDate).toLocaleString('fr-FR')));
  push('--------------------------------');
  push(LEFT);
  push(padLine(isBuy ? 'Fournisseur:' : 'Client:', tx.clientName));
  push(padLine('Or / Forme:', labelGoldForm(tx.goldForm, lang)));
  push(padLine('Poids pese:', formatGrams(tx.grossWeightGrams, 2)));
  if (tx.waterWeightGrams && tx.waterWeightGrams > 0) {
    push(padLine('Eaux/Densite:', `${tx.waterWeightGrams.toFixed(2)}g (${tx.density?.toFixed(3)})`));
  }
  push(padLine('Titre:', `${carat.toFixed(1)}K (${tx.purityThousandths}o/oo)`));
  push(padLine('Base 24K:', `${Math.round(tx.unitPriceXof).toLocaleString('fr-FR')} F`));
  push(padLine('Prix U/g:', `${unitCaratPrice.toLocaleString('fr-FR')} F/g`));
  if (tx.lossPercent > 0) {
    push(padLine('Perte:', `${tx.lossPercent.toFixed(1)}%`));
  }
  push(padLine('Or fin net:', formatGrams(tx.netPureWeightGrams, 2)));
  push('================================');
  push(BOLD_ON);
  push(padLine('TOTAL:', formatXof(tx.totalXof)));
  if (tx.currency && tx.currency !== 'XOF' && tx.originalTotalAmount) {
    push(padLine(`Devise (${tx.currency}):`, `${tx.originalTotalAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${tx.currency}`));
  }
  push(BOLD_OFF);
  push(padLine(`Paye (${labelPaymentMethod(tx.paymentMethod, lang)}):`, formatXof(tx.paidXof)));
  if (tx.advanceDeductedXof && tx.advanceDeductedXof > 0) {
    push(padLine('Avance deduite:', formatXof(tx.advanceDeductedXof)));
  }
  push(padLine('Reste:', formatXof(tx.remainingXof)));
  push('--------------------------------');
  if (tx.notes) {
    push(`Note: ${asciiClean(tx.notes).slice(0, 90)}`);
    push('--------------------------------');
  }
  push(CENTER);
  push(`Operateur: ${asciiClean(tx.createdByName)}`);
  push('Merci pour votre confiance');
  push('\n\n\n');
  push(CUT);

  const encoder = new TextEncoder();
  return encoder.encode(lines.join('\n'));
}

interface PrinterBleCharacteristic {
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  writeValue?: (data: BufferSource) => Promise<void>;
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
}

interface PrinterBleService {
  getCharacteristics: () => Promise<PrinterBleCharacteristic[]>;
}

interface PrinterBleDevice {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string) => Promise<PrinterBleService>;
    }>;
    disconnect: () => void;
  };
}

const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
];

export async function printReceiptBluetoothEscPos(
  tx: GoldTransaction,
  shop: ShopConfig,
  lang: Language
): Promise<string> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices?: boolean;
        optionalServices?: string[];
      }) => Promise<PrinterBleDevice>;
    };
  };
  if (!nav.bluetooth) {
    throw new Error(
      'Impression Bluetooth directe non disponible sur ce navigateur. Utilisez Chrome sur Android ou PC, ou le bouton PDF.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICE_UUIDS,
  });

  if (!device.gatt) {
    throw new Error('Imprimante Bluetooth sans interface GATT.');
  }

  const server = await device.gatt.connect();
  try {
    let writeChar: PrinterBleCharacteristic | null = null;
    for (const uuid of PRINTER_SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(uuid);
        const chars = await service.getCharacteristics();
        const candidate = chars.find(
          (c) => c.properties?.writeWithoutResponse || c.properties?.write
        );
        if (candidate) {
          writeChar = candidate;
          break;
        }
      } catch {
        // try next UUID
      }
    }

    if (!writeChar) {
      throw new Error(
        "Aucun canal d'écriture ESC/POS trouvé sur cette imprimante. Essayez l'impression PDF."
      );
    }

    const bytes = buildEscPosReceiptBytes(tx, shop, lang);
    const chunkSize = 20;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (writeChar.writeValueWithoutResponse) {
        await writeChar.writeValueWithoutResponse(chunk);
      } else if (writeChar.writeValue) {
        await writeChar.writeValue(chunk);
      }
      await new Promise((r) => setTimeout(r, 15));
    }
    return device.name || 'Imprimante thermique';
  } finally {
    try {
      if (device.gatt.connected) device.gatt.disconnect();
    } catch {
      // ignore disconnect cleanup error
    }
  }
}
