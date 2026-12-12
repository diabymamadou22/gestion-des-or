import { z } from 'zod';

export const safeIdRegex = /^[a-zA-Z0-9_-]+$/;

export const TransactionInputSchema = z
  .object({
    type: z.enum(['buy', 'sell']),
    clientId: z.string().max(128).optional(),
    clientName: z.string().trim().min(1, 'Nom du client requis').max(120),
    goldForm: z.enum(['nuggets', 'powder', 'ingot', 'jewelry']),
    grossWeightGrams: z.number().positive('Le poids doit être positif').max(1000000),
    purityThousandths: z.number().positive('Pureté requise').max(1000),
    lossPercent: z.number().min(0).max(50),
    unitPriceXof: z.number().positive('Veuillez saisir votre prix (24K FCFA/g)').max(100000000),
    totalXof: z.number().min(0).optional(),
    paidXof: z.number().min(0),
    paymentMethod: z.enum(['cash', 'orange_money', 'moov_money', 'bank']),
    currency: z.enum(['XOF', 'USD', 'EUR']).optional(),
    exchangeRateToXof: z.number().positive().optional(),
    originalTotalAmount: z.number().min(0).optional(),
    originalPaidAmount: z.number().min(0).optional(),
    advanceDeductedXof: z.number().min(0).optional(),
    txDate: z.string().min(1).max(40),
    notes: z.string().max(500).optional(),
    photoDataUrl: z.string().max(350000).optional(),
  })
  .refine((data) => data.totalXof === undefined || data.paidXof <= data.totalXof, {
    message: 'Le montant payé ne peut pas dépasser le montant total',
    path: ['paidXof'],
  });

export const ClientInputSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(120),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(200).optional(),
  kind: z.enum(['seller', 'buyer', 'both']),
  idNumber: z.string().trim().max(60).optional(),
  idPhotoDataUrl: z.string().max(350000).optional(),
  balanceXof: z.number(),
  notes: z.string().trim().max(400).optional(),
});

export const ExpenseInputSchema = z.object({
  category: z.enum(['transport', 'salary', 'rent', 'security', 'equipment', 'other']),
  amountXof: z.number().positive('Montant positif requis'),
  paymentMethod: z.enum(['cash', 'orange_money', 'moov_money', 'bank']),
  currency: z.enum(['XOF', 'USD', 'EUR']).optional(),
  exchangeRateToXof: z.number().positive().optional(),
  originalAmount: z.number().positive().optional(),
  description: z.string().trim().min(1, 'Description requise').max(240),
  expenseDate: z.string().min(1).max(40),
});

export const StockAdjustmentSchema = z.object({
  goldForm: z.enum(['nuggets', 'powder', 'ingot', 'jewelry']),
  movementType: z.enum(['adjustment', 'smelting']),
  grossDeltaGrams: z.number().refine((v) => v !== 0, 'Variation non nulle requise'),
  pureDeltaGrams: z.number(),
  reason: z.string().trim().min(2, 'Justification requise').max(240),
});

export const CashAdjustmentSchema = z.object({
  type: z.enum(['deposit', 'withdrawal']),
  amountXof: z.number().positive('Montant positif requis'),
  paymentMethod: z.enum(['cash', 'orange_money', 'moov_money', 'bank']),
  currency: z.enum(['XOF', 'USD', 'EUR']).optional(),
  exchangeRateToXof: z.number().positive().optional(),
  originalAmount: z.number().positive().optional(),
  description: z.string().trim().min(1, 'Motif requis').max(240),
  entryDate: z.string().min(1).max(40),
});

export const SupplyItemInputSchema = z.object({
  id: z.string().max(128).optional(),
  name: z.string().trim().min(2, 'Nom du matériel requis').max(120),
  category: z.enum(['acid', 'scale', 'crucible', 'consumable', 'other']),
  quantity: z.number().min(0, 'Quantité positive ou nulle requise').max(1000000),
  unit: z.string().trim().min(1, 'Unité requise').max(24),
  minThreshold: z.number().min(0, 'Seuil positif ou nul requis').max(1000000),
  notes: z.string().trim().max(240).optional(),
});

export const SmeltingLotCreateSchema = z.object({
  sourceForm: z.enum(['nuggets', 'powder', 'ingot', 'jewelry']),
  targetForm: z.enum(['nuggets', 'powder', 'ingot', 'jewelry']),
  grossInputGrams: z.number().positive('Poids brut initial requis').max(1000000),
  estimatedPureGrams: z.number().min(0, 'Poids pur estimé invalide').max(1000000),
  refineryName: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const SmeltingLotCompleteSchema = z.object({
  outputGrossGrams: z.number().positive('Poids obtenu après fonte requis').max(1000000),
  outputCarat: z.number().positive('Carat après fonte requis').max(24),
  smeltingCostXof: z.number().min(0).max(100000000).optional(),
  notes: z.string().trim().max(400).optional(),
});

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.slice(0, 128) || 'id_0';
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

/**
 * Analyse un nombre saisi par l'utilisateur avec virgule ou point décimal
 * et espaces éventuels (ex: "12,50", "1 500,25"). Retourne NaN si vide ou invalide.
 */
export function parseLocaleNumber(raw: string): number {
  const normalized = raw.replace(/[\s\u00A0\u202F]+/g, '').replace(',', '.');
  if (!normalized || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return Number.NaN;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : Number.NaN;
}

/**
 * Formate une saisie monétaire avec un espace tous les 3 chiffres (ex: "50 000", "1 250,50")
 * tout en préservant les séparateurs décimaux et signes éventuels en cours de saisie.
 */
export function formatMoneyInput(
  raw: string,
  options?: { allowDecimal?: boolean; allowNegative?: boolean }
): string {
  const allowDecimal = options?.allowDecimal ?? false;
  const allowNegative = options?.allowNegative ?? false;

  let s = raw.replace(/[\s\u00A0\u202F]+/g, '');
  if (!s) return '';

  let sign = '';
  if (allowNegative && (s.startsWith('-') || s.startsWith('+'))) {
    sign = s[0];
    s = s.slice(1);
  } else {
    s = s.replace(/^[+-]+/, '');
  }

  if (allowDecimal) {
    let seenSep = false;
    let sepChar = ',';
    let cleaned = '';
    for (const ch of s) {
      if (ch >= '0' && ch <= '9') {
        cleaned += ch;
      } else if ((ch === ',' || ch === '.') && !seenSep) {
        seenSep = true;
        sepChar = ch;
        cleaned += sepChar;
      }
    }
    if (!cleaned) return sign;
    const sepIdx = cleaned.indexOf(sepChar);
    const intRaw = sepIdx >= 0 ? cleaned.slice(0, sepIdx) : cleaned;
    const decRaw = sepIdx >= 0 ? cleaned.slice(sepIdx + 1) : null;
    const intGrouped = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return decRaw !== null ? `${sign}${intGrouped}${sepChar}${decRaw}` : `${sign}${intGrouped}`;
  }

  const digits = s.replace(/\D/g, '');
  if (!digits) return sign;
  const intGrouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${intGrouped}`;
}

export interface PartialPaymentCheckResult {
  valid: boolean;
  cashPaidXof: number;
  totalPaidXof: number;
  remainingXof: number;
  maxCashAllowedXof: number;
  exceedsTotal: boolean;
  isNegativeOrInvalid: boolean;
  errorMessage: string | null;
}

export function evaluatePartialPayment(params: {
  payFull: boolean;
  totalXof: number;
  paidInput: string;
  advanceDeductedXof?: number;
}): PartialPaymentCheckResult {
  const roundedTotal = Math.max(0, Math.round(params.totalXof));
  const advanceDeducted = Math.min(
    roundedTotal,
    Math.max(0, Math.round(params.advanceDeductedXof ?? 0))
  );
  const maxCashAllowedXof = Math.max(0, roundedTotal - advanceDeducted);

  if (params.payFull) {
    return {
      valid: true,
      cashPaidXof: maxCashAllowedXof,
      totalPaidXof: roundedTotal,
      remainingXof: 0,
      maxCashAllowedXof,
      exceedsTotal: false,
      isNegativeOrInvalid: false,
      errorMessage: null,
    };
  }

  const trimmed = params.paidInput.trim();
  const parsed = trimmed === '' ? 0 : parseLocaleNumber(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      valid: false,
      cashPaidXof: 0,
      totalPaidXof: advanceDeducted,
      remainingXof: Math.max(0, roundedTotal - advanceDeducted),
      maxCashAllowedXof,
      exceedsTotal: false,
      isNegativeOrInvalid: true,
      errorMessage: 'Veuillez saisir un montant payé valide (supérieur ou égal à 0).',
    };
  }

  const cashPaidRounded = Math.round(parsed);
  if (roundedTotal > 0 && (parsed > maxCashAllowedXof || cashPaidRounded > maxCashAllowedXof)) {
    return {
      valid: false,
      cashPaidXof: cashPaidRounded,
      totalPaidXof: advanceDeducted + cashPaidRounded,
      remainingXof: 0,
      maxCashAllowedXof,
      exceedsTotal: true,
      isNegativeOrInvalid: false,
      errorMessage: `Le montant saisi ne peut pas dépasser le montant total (${maxCashAllowedXof.toLocaleString('fr-FR')} FCFA max).`,
    };
  }

  const totalPaidXof = Math.min(roundedTotal, advanceDeducted + cashPaidRounded);
  return {
    valid: true,
    cashPaidXof: cashPaidRounded,
    totalPaidXof,
    remainingXof: Math.max(0, roundedTotal - totalPaidXof),
    maxCashAllowedXof,
    exceedsTotal: false,
    isNegativeOrInvalid: false,
    errorMessage: null,
  };
}

export async function compressImageFile(
  file: File,
  maxDim = 640,
  squareContain = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const drawW = Math.max(1, Math.round(img.width * scale));
        const drawH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        if (squareContain) {
          const box = Math.max(drawW, drawH);
          canvas.width = box;
          canvas.height = box;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Contexte canvas indisponible'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, box, box);
          const offsetX = Math.round((box - drawW) / 2);
          const offsetY = Math.round((box - drawH) / 2);
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
          resolve(canvas.toDataURL('image/png'));
          return;
        }
        canvas.width = drawW;
        canvas.height = drawH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexte canvas indisponible'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, drawW, drawH);
        ctx.drawImage(img, 0, 0, drawW, drawH);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 220000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
