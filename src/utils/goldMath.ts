import type { CurrencyCode, GoldUnit } from '../types/domain';

export const UNIT_TO_GRAMS: Record<GoldUnit, number> = {
  g: 1,
  kg: 1000,
  oz: 31.1034768,
  tola: 11.6638038,
  mithqal: 4.25,
};

export interface CaratPreset {
  label: string;
  carat: number;
  thousandths: number;
  percent: number;
}

export const CARAT_PRESETS: CaratPreset[] = [
  { label: '24K', carat: 24, thousandths: 999, percent: 99.9 },
  { label: '22K', carat: 22, thousandths: 916, percent: 91.6 },
  { label: '21K', carat: 21, thousandths: 875, percent: 87.5 },
  { label: '18K', carat: 18, thousandths: 750, percent: 75.0 },
  { label: '14K', carat: 14, thousandths: 585, percent: 58.5 },
  { label: '10K', carat: 10, thousandths: 417, percent: 41.7 },
];

export function convertWeightToGrams(value: number, unit: GoldUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value * UNIT_TO_GRAMS[unit];
}

export function convertGramsToUnit(grams: number, unit: GoldUnit): number {
  if (!Number.isFinite(grams) || grams < 0) return 0;
  return grams / UNIT_TO_GRAMS[unit];
}

export function purityToCarats(thousandths: number): number {
  return (thousandths / 1000) * 24;
}

export function caratsToPurity(carats: number): number {
  return Math.min(1000, Math.max(0, (carats / 24) * 1000));
}

export interface GoldCalculationInput {
  weight: number;
  unit: GoldUnit;
  purityThousandths: number;
  lossPercent: number;
  pricePerGram24kXof: number;
  usdToXof: number;
  eurToXof: number;
}

export interface GoldCalculationResult {
  grossGrams: number;
  pureGrams: number;
  lossGrams: number;
  netPureGrams: number;
  effectivePricePerGrossGramXof: number;
  totalXof: number;
  totalUsd: number;
  totalEur: number;
  equivalentCarats: number;
  allUnits: Record<GoldUnit, number>;
}

export function calculateGoldValuation(input: GoldCalculationInput): GoldCalculationResult {
  const grossGrams = convertWeightToGrams(input.weight, input.unit);
  const clampedPurity = Math.min(1000, Math.max(0, input.purityThousandths));
  const clampedLoss = Math.min(50, Math.max(0, input.lossPercent));

  const pureGrams = grossGrams * (clampedPurity / 1000);
  const lossGrams = pureGrams * (clampedLoss / 100);
  const netPureGrams = Math.max(0, pureGrams - lossGrams);

  const safePrice24k = Math.max(0, input.pricePerGram24kXof);
  const totalXof = Math.round(netPureGrams * safePrice24k);
  const effectivePricePerGrossGramXof =
    grossGrams > 0 ? Math.round(totalXof / grossGrams) : 0;

  const usdRate = input.usdToXof > 0 ? input.usdToXof : 615;
  const eurRate = input.eurToXof > 0 ? input.eurToXof : 655.957;

  return {
    grossGrams,
    pureGrams,
    lossGrams,
    netPureGrams,
    effectivePricePerGrossGramXof,
    totalXof,
    totalUsd: totalXof / usdRate,
    totalEur: totalXof / eurRate,
    equivalentCarats: purityToCarats(clampedPurity),
    allUnits: {
      g: grossGrams,
      kg: convertGramsToUnit(grossGrams, 'kg'),
      oz: convertGramsToUnit(grossGrams, 'oz'),
      tola: convertGramsToUnit(grossGrams, 'tola'),
      mithqal: convertGramsToUnit(grossGrams, 'mithqal'),
    },
  };
}

export function formatXof(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('fr-FR')} FCFA`;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'XOF') return formatXof(amount);
  if (currency === 'USD') {
    return `$${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `€${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatGrams(grams: number, decimals = 2): string {
  return `${grams.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} g`;
}

export function computeWorldGramPriceXof(
  worldUsdOz: number,
  usdToXof: number,
  marginPercent: number,
  mode: 'buy' | 'sell'
): number {
  const rawGramUsd = worldUsdOz / UNIT_TO_GRAMS.oz;
  const rawGramXof = rawGramUsd * usdToXof;
  if (mode === 'buy') {
    return Math.round(rawGramXof * (1 - marginPercent / 100));
  }
  return Math.round(rawGramXof * (1 + marginPercent / 100));
}

/**
 * Densité hydrostatique = POIDS (g) / EAUX (g)
 */
export function calculateDensity(weightGrams: number, waterGrams: number): number {
  if (!Number.isFinite(weightGrams) || !Number.isFinite(waterGrams) || weightGrams <= 0 || waterGrams <= 0) {
    return 0;
  }
  return weightGrams / waterGrams;
}

/**
 * Barème international de désignation du carat par densité hydrostatique (g/cm³)
 * Références normes joaillerie & essayage international (Or jaune standard Au-Ag-Cu)
 */
export interface DensityBaremeEntry {
  carat: number;
  label: string;
  thousandths: number;
  density: number;
  minDensity: number;
  maxDensity: number;
  rangeLabel: string;
}

export const INTERNATIONAL_GOLD_DENSITY_BAREME: DensityBaremeEntry[] = [
  { carat: 24, label: '24K', thousandths: 999, density: 19.32, minDensity: 18.95, maxDensity: 25.0, rangeLabel: '≥ 18,95' },
  { carat: 23, label: '23K', thousandths: 958, density: 18.55, minDensity: 18.25, maxDensity: 18.9499, rangeLabel: '18,25 – 18,94' },
  { carat: 22, label: '22K', thousandths: 916, density: 17.75, minDensity: 17.40, maxDensity: 18.2499, rangeLabel: '17,40 – 18,24' },
  { carat: 21, label: '21K', thousandths: 875, density: 17.00, minDensity: 16.75, maxDensity: 17.3999, rangeLabel: '16,75 – 17,39' },
  { carat: 20, label: '20K', thousandths: 833, density: 16.45, minDensity: 16.20, maxDensity: 16.7499, rangeLabel: '16,20 – 16,74' },
  { carat: 19, label: '19K', thousandths: 792, density: 15.95, minDensity: 15.75, maxDensity: 16.1999, rangeLabel: '15,75 – 16,19' },
  { carat: 18, label: '18K', thousandths: 750, density: 15.50, minDensity: 14.85, maxDensity: 15.7499, rangeLabel: '14,85 – 15,74' },
  { carat: 16, label: '16K', thousandths: 667, density: 14.30, minDensity: 13.70, maxDensity: 14.8499, rangeLabel: '13,70 – 14,84' },
  { carat: 14, label: '14K', thousandths: 585, density: 13.07, minDensity: 12.70, maxDensity: 13.6999, rangeLabel: '12,70 – 13,69' },
  { carat: 12, label: '12K', thousandths: 500, density: 12.30, minDensity: 11.95, maxDensity: 12.6999, rangeLabel: '11,95 – 12,69' },
  { carat: 10, label: '10K', thousandths: 417, density: 11.57, minDensity: 11.35, maxDensity: 11.9499, rangeLabel: '11,35 – 11,94' },
  { carat: 9, label: '9K', thousandths: 375, density: 11.15, minDensity: 10.95, maxDensity: 11.3499, rangeLabel: '10,95 – 11,34' },
  { carat: 8, label: '8K', thousandths: 333, density: 10.80, minDensity: 10.60, maxDensity: 10.9499, rangeLabel: '10,60 – 10,94' },
];

export function getDensityStandardDesignation(density: number): DensityBaremeEntry | null {
  if (!Number.isFinite(density) || density < 10.6) return null;
  if (density >= 18.95) return INTERNATIONAL_GOLD_DENSITY_BAREME[0];
  return (
    INTERNATIONAL_GOLD_DENSITY_BAREME.find(
      (entry) => density >= entry.minDensity && density <= entry.maxDensity
    ) ?? null
  );
}

/**
 * Calcule le carat exact par interpolation linéaire sur le barème international
 * (19.32 -> 24K | 17.75 -> 22K | 17.00 -> 21K | 15.50 -> 18K | 13.07 -> 14K | 11.57 -> 10K)
 */
export function estimateCaratFromDensity(density: number): number {
  if (!Number.isFinite(density) || density < 10.6) return 0;
  if (density >= INTERNATIONAL_GOLD_DENSITY_BAREME[0].density) return 24;

  const lowest = INTERNATIONAL_GOLD_DENSITY_BAREME[INTERNATIONAL_GOLD_DENSITY_BAREME.length - 1];
  if (density < lowest.density) {
    // 10.60 -> 7.5K, 10.80 -> 8.0K
    const ratio = (density - 10.6) / (lowest.density - 10.6);
    return Number((7.5 + ratio * (lowest.carat - 7.5)).toFixed(1));
  }

  for (let i = 0; i < INTERNATIONAL_GOLD_DENSITY_BAREME.length - 1; i++) {
    const upper = INTERNATIONAL_GOLD_DENSITY_BAREME[i];
    const lower = INTERNATIONAL_GOLD_DENSITY_BAREME[i + 1];
    if (density <= upper.density && density >= lower.density) {
      const ratio = (density - lower.density) / (upper.density - lower.density);
      const exact = lower.carat + ratio * (upper.carat - lower.carat);
      return Math.min(24, Math.max(0, Number(exact.toFixed(1))));
    }
  }

  return 0;
}

export interface MaliExcelCalculation {
  base24kXof: number;
  weightGrams: number;
  waterGrams: number;
  density: number;
  carat: number;
  standardDesignation: DensityBaremeEntry | null;
  purityThousandths: number;
  unitPriceForCaratXof: number; // U/BASE = BASE * (CARAT / 24)
  totalXof: number;             // MONTANT = U/BASE * POIDS * (1 - lossPercent/100)
  pureGrams: number;
}

export function calculateMaliExcelRow(params: {
  base24kXof: number;
  weightGrams: number;
  waterGrams: number;
  manualCarat?: number | null;
  useStandardDesignation?: boolean;
  lossPercent?: number;
}): MaliExcelCalculation {
  const base24kXof = Math.max(0, params.base24kXof || 0);
  const weightGrams = Math.max(0, params.weightGrams || 0);
  const waterGrams = Math.max(0, params.waterGrams || 0);
  const density = calculateDensity(weightGrams, waterGrams);
  const standardDesignation = density > 0 ? getDensityStandardDesignation(density) : null;

  const carat =
    params.manualCarat !== undefined && params.manualCarat !== null
      ? Math.min(24, Math.max(0, params.manualCarat))
      : density > 0
      ? params.useStandardDesignation && standardDesignation
        ? standardDesignation.carat
        : estimateCaratFromDensity(density)
      : 22;

  const purityThousandths = (carat / 24) * 1000;
  const unitPriceForCaratXof = base24kXof * (carat / 24);
  const lossFactor = 1 - Math.min(50, Math.max(0, params.lossPercent || 0)) / 100;
  const totalXof = Math.round(unitPriceForCaratXof * weightGrams * lossFactor);
  const pureGrams = weightGrams * (carat / 24) * lossFactor;

  return {
    base24kXof,
    weightGrams,
    waterGrams,
    density,
    carat,
    standardDesignation,
    purityThousandths,
    unitPriceForCaratXof,
    totalXof,
    pureGrams,
  };
}

