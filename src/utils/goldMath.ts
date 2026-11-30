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
 * Barème officiel de désignation du carat de l'or du 24 au 10 carats (densité hydrostatique)
 * Colonnes 16 à 10 carats transcrites exactement du barème de référence (13,00 à 15,55),
 * prolongées sans discontinuité sur la courbe Au (19,32) / Ag (10,55) de 17 à 24 carats.
 */
export interface BaremeStep {
  carat: number;
  minDensity: number;
  maxDensity: number;
}

export interface BaremeColumn {
  baseCarat: number;
  title: string;
  fineGramsPerKg: string;
  discountPercent: string;
  steps: BaremeStep[]; // Ordered from .90 down to .00 (or 24.00)
}

function buildUpperColumn(
  baseCarat: number,
  fineGramsPerKg: string,
  discountPercent: string
): BaremeColumn {
  const d = (k: number) => 1 / ((k / 24) / 19.32 + (1 - k / 24) / 10.55);
  const steps: BaremeStep[] = [];
  if (baseCarat === 24) {
    steps.push({ carat: 24.0, minDensity: 19.32, maxDensity: 25.0 });
  } else {
    for (let sub = 9; sub >= 0; sub--) {
      const k = Number((baseCarat + sub / 10).toFixed(1));
      const minD = k === 17.0 ? 15.56 : Number(d(k).toFixed(2));
      const maxD = Number((d(Number((k + 0.1).toFixed(1))) - 0.01).toFixed(2));
      steps.push({ carat: k, minDensity: minD, maxDensity: maxD });
    }
  }
  return {
    baseCarat,
    title: `${baseCarat} CARATS`,
    fineGramsPerKg,
    discountPercent,
    steps,
  };
}

export const GOLD_BAREME_COLUMNS: BaremeColumn[] = [
  buildUpperColumn(24, '1000g/1000', '0%'),
  buildUpperColumn(23, '958,3g/1000', '-4,17%'),
  buildUpperColumn(22, '916,6g/1000', '-8,33%'),
  buildUpperColumn(21, '875g/1000', '-12,50%'),
  buildUpperColumn(20, '833,3g/1000', '-16,67%'),
  buildUpperColumn(19, '791,6g/1000', '-20,83%'),
  buildUpperColumn(18, '750g/1000', '-25,00%'),
  buildUpperColumn(17, '708,3g/1000', '-29,17%'),
  {
    baseCarat: 16,
    title: '16 CARATS',
    fineGramsPerKg: '666,6g/1000',
    discountPercent: '-33,34%',
    steps: [
      { carat: 16.9, minDensity: 15.51, maxDensity: 15.55 },
      { carat: 16.8, minDensity: 15.47, maxDensity: 15.50 },
      { carat: 16.7, minDensity: 15.43, maxDensity: 15.46 },
      { carat: 16.6, minDensity: 15.38, maxDensity: 15.42 },
      { carat: 16.5, minDensity: 15.34, maxDensity: 15.37 },
      { carat: 16.4, minDensity: 15.30, maxDensity: 15.33 },
      { carat: 16.3, minDensity: 15.26, maxDensity: 15.29 },
      { carat: 16.2, minDensity: 15.22, maxDensity: 15.25 },
      { carat: 16.1, minDensity: 15.17, maxDensity: 15.21 },
      { carat: 16.0, minDensity: 15.13, maxDensity: 15.16 },
    ],
  },
  {
    baseCarat: 15,
    title: '15 CARATS',
    fineGramsPerKg: '625g/1000',
    discountPercent: '-37,50%',
    steps: [
      { carat: 15.9, minDensity: 15.09, maxDensity: 15.12 },
      { carat: 15.8, minDensity: 15.05, maxDensity: 15.08 },
      { carat: 15.7, minDensity: 15.01, maxDensity: 15.04 },
      { carat: 15.6, minDensity: 14.97, maxDensity: 15.00 },
      { carat: 15.5, minDensity: 14.93, maxDensity: 14.96 },
      { carat: 15.4, minDensity: 14.89, maxDensity: 14.92 },
      { carat: 15.3, minDensity: 14.85, maxDensity: 14.88 },
      { carat: 15.2, minDensity: 14.81, maxDensity: 14.84 },
      { carat: 15.1, minDensity: 14.77, maxDensity: 14.80 },
      { carat: 15.0, minDensity: 14.73, maxDensity: 14.76 },
    ],
  },
  {
    baseCarat: 14,
    title: '14 CARATS',
    fineGramsPerKg: '583,3g/1000',
    discountPercent: '-41,67%',
    steps: [
      { carat: 14.9, minDensity: 14.69, maxDensity: 14.72 },
      { carat: 14.8, minDensity: 14.65, maxDensity: 14.68 },
      { carat: 14.7, minDensity: 14.61, maxDensity: 14.64 },
      { carat: 14.6, minDensity: 14.57, maxDensity: 14.60 },
      { carat: 14.5, minDensity: 14.54, maxDensity: 14.56 },
      { carat: 14.4, minDensity: 14.50, maxDensity: 14.53 },
      { carat: 14.3, minDensity: 14.46, maxDensity: 14.49 },
      { carat: 14.2, minDensity: 14.42, maxDensity: 14.45 },
      { carat: 14.1, minDensity: 14.38, maxDensity: 14.41 },
      { carat: 14.0, minDensity: 14.35, maxDensity: 14.37 },
    ],
  },
  {
    baseCarat: 13,
    title: '13 CARATS',
    fineGramsPerKg: '541,6g/1000',
    discountPercent: '-45,85%',
    steps: [
      { carat: 13.9, minDensity: 14.31, maxDensity: 14.34 },
      { carat: 13.8, minDensity: 14.27, maxDensity: 14.30 },
      { carat: 13.7, minDensity: 14.24, maxDensity: 14.26 },
      { carat: 13.6, minDensity: 14.20, maxDensity: 14.23 },
      { carat: 13.5, minDensity: 14.16, maxDensity: 14.19 },
      { carat: 13.4, minDensity: 14.13, maxDensity: 14.15 },
      { carat: 13.3, minDensity: 14.09, maxDensity: 14.12 },
      { carat: 13.2, minDensity: 14.06, maxDensity: 14.08 },
      { carat: 13.1, minDensity: 14.02, maxDensity: 14.05 },
      { carat: 13.0, minDensity: 13.98, maxDensity: 14.01 },
    ],
  },
  {
    baseCarat: 12,
    title: '12 CARATS',
    fineGramsPerKg: '500g/1000',
    discountPercent: '-50%',
    steps: [
      { carat: 12.9, minDensity: 13.95, maxDensity: 13.97 },
      { carat: 12.8, minDensity: 13.91, maxDensity: 13.94 },
      { carat: 12.7, minDensity: 13.88, maxDensity: 13.90 },
      { carat: 12.6, minDensity: 13.84, maxDensity: 13.87 },
      { carat: 12.5, minDensity: 13.81, maxDensity: 13.83 },
      { carat: 12.4, minDensity: 13.78, maxDensity: 13.80 },
      { carat: 12.3, minDensity: 13.74, maxDensity: 13.77 },
      { carat: 12.2, minDensity: 13.71, maxDensity: 13.73 },
      { carat: 12.1, minDensity: 13.67, maxDensity: 13.70 },
      { carat: 12.0, minDensity: 13.64, maxDensity: 13.66 },
    ],
  },
  {
    baseCarat: 11,
    title: '11 CARATS',
    fineGramsPerKg: '458,3g/1000',
    discountPercent: '-54,17%',
    steps: [
      { carat: 11.9, minDensity: 13.61, maxDensity: 13.63 },
      { carat: 11.8, minDensity: 13.57, maxDensity: 13.60 },
      { carat: 11.7, minDensity: 13.54, maxDensity: 13.56 },
      { carat: 11.6, minDensity: 13.51, maxDensity: 13.53 },
      { carat: 11.5, minDensity: 13.47, maxDensity: 13.50 },
      { carat: 11.4, minDensity: 13.44, maxDensity: 13.46 },
      { carat: 11.3, minDensity: 13.41, maxDensity: 13.43 },
      { carat: 11.2, minDensity: 13.38, maxDensity: 13.40 },
      { carat: 11.1, minDensity: 13.34, maxDensity: 13.37 },
      { carat: 11.0, minDensity: 13.31, maxDensity: 13.33 },
    ],
  },
  {
    baseCarat: 10,
    title: '10 CARATS',
    fineGramsPerKg: '416,6g/1000',
    discountPercent: '-58,247%',
    steps: [
      { carat: 10.9, minDensity: 13.28, maxDensity: 13.30 },
      { carat: 10.8, minDensity: 13.25, maxDensity: 13.27 },
      { carat: 10.7, minDensity: 13.22, maxDensity: 13.24 },
      { carat: 10.6, minDensity: 13.18, maxDensity: 13.21 },
      { carat: 10.5, minDensity: 13.15, maxDensity: 13.17 },
      { carat: 10.4, minDensity: 13.12, maxDensity: 13.14 },
      { carat: 10.3, minDensity: 13.09, maxDensity: 13.11 },
      { carat: 10.2, minDensity: 13.06, maxDensity: 13.08 },
      { carat: 10.1, minDensity: 13.03, maxDensity: 13.05 },
      { carat: 10.0, minDensity: 13.00, maxDensity: 13.02 },
    ],
  },
];

const ALL_BAREME_STEPS: BaremeStep[] = GOLD_BAREME_COLUMNS.flatMap((col) => col.steps);

export interface DensityBaremeEntry {
  carat: number;
  label: string;
  thousandths: number;
  density: number;
  minDensity: number;
  maxDensity: number;
  rangeLabel: string;
}

export const INTERNATIONAL_GOLD_DENSITY_BAREME: DensityBaremeEntry[] = GOLD_BAREME_COLUMNS.map(
  (col) => {
    const minDensity = col.steps[col.steps.length - 1].minDensity;
    const maxDensity = col.steps[0].maxDensity;
    return {
      carat: col.baseCarat,
      label: `${col.baseCarat}K`,
      thousandths: col.baseCarat === 24 ? 999 : Math.round((col.baseCarat / 24) * 1000),
      density: minDensity,
      minDensity,
      maxDensity,
      rangeLabel:
        col.baseCarat === 24
          ? `≥ ${minDensity.toFixed(2).replace('.', ',')}`
          : `${minDensity.toFixed(2).replace('.', ',')} – ${maxDensity.toFixed(2).replace('.', ',')}`,
    };
  }
);

export function getDensityStandardDesignation(density: number): DensityBaremeEntry | null {
  if (!Number.isFinite(density) || density < 13.0) return null;
  const dRounded = Math.round(density * 100) / 100;
  if (dRounded >= 19.32) return INTERNATIONAL_GOLD_DENSITY_BAREME[0];
  return (
    INTERNATIONAL_GOLD_DENSITY_BAREME.find(
      (entry) => dRounded >= entry.minDensity && dRounded <= entry.maxDensity
    ) ?? null
  );
}

/**
 * Retourne la tranche exacte du barème (pas de 0,1K) correspondant à une densité donnée.
 */
export function getExactBaremeStep(density: number): BaremeStep | null {
  if (!Number.isFinite(density) || density < 13.0) return null;
  const dRounded = Math.round(density * 100) / 100;
  if (dRounded >= 19.32) return ALL_BAREME_STEPS[0];
  return (
    ALL_BAREME_STEPS.find(
      (step) => dRounded >= step.minDensity && dRounded <= step.maxDensity
    ) ?? null
  );
}

/**
 * Calcule le carat exact à partir de la densité selon le barème officiel 24K -> 10K.
 * Pour densité >= 13,00, utilise exactement la tranche 0,1K du barème.
 * Pour densité < 13,00 (entre 10,55 et 13,00), prolonge sur la même courbe Au/Ag.
 */
export function estimateCaratFromDensity(density: number): number {
  if (!Number.isFinite(density) || density <= 10.55) return 0;
  const step = getExactBaremeStep(density);
  if (step) return step.carat;

  // Sous 13.00 (< 10K): courbe Au (19.32) / Ag (10.55)
  const wAu = (1 / density - 1 / 10.55) / (1 / 19.32 - 1 / 10.55);
  return Math.min(9.9, Math.max(0, Number((wAu * 24).toFixed(1))));
}

export interface MaliExcelCalculation {
  base24kXof: number;
  weightGrams: number;
  waterGrams: number;
  density: number;
  carat: number;
  exactStep: BaremeStep | null;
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
  const exactStep = density > 0 ? getExactBaremeStep(density) : null;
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
    exactStep,
    standardDesignation,
    purityThousandths,
    unitPriceForCaratXof,
    totalXof,
    pureGrams,
  };
}

export interface AggregatedWeighingLots {
  totalWeightGrams: number;
  totalWaterGrams: number;
  density?: number;
  weightedCarat: number;
  weightedLossPercent: number;
  totalNetPureGrams: number;
  effectiveBase24kXof: number;
  totalAmountXof: number;
  notesHint: string;
}

export function aggregateWeighingLots(
  rows: Array<{
    label: string;
    base24kXof: number;
    weightGrams: number;
    waterGrams: number;
    carat: number;
    totalXof: number;
    lossPercent?: number;
    pureGrams?: number;
  }>,
  fallbackBase24k = 0
): AggregatedWeighingLots {
  const totalWeightGrams = rows.reduce((s, r) => s + Math.max(0, r.weightGrams), 0);
  const totalAmountXof = rows.reduce((s, r) => s + Math.max(0, r.totalXof), 0);
  const totalWaterGrams = rows.reduce((s, r) => s + Math.max(0, r.waterGrams), 0);

  if (totalWeightGrams <= 0 || rows.length === 0) {
    return {
      totalWeightGrams: 0,
      totalWaterGrams: 0,
      weightedCarat: 22,
      weightedLossPercent: 0,
      totalNetPureGrams: 0,
      effectiveBase24kXof: fallbackBase24k,
      totalAmountXof: 0,
      notesHint: '',
    };
  }

  const totalGrossPure = rows.reduce(
    (s, r) => s + Math.max(0, r.weightGrams) * (r.carat / 24),
    0
  );
  const totalNetPureGrams = rows.reduce((s, r) => {
    if (typeof r.pureGrams === 'number' && Number.isFinite(r.pureGrams)) {
      return s + Math.max(0, r.pureGrams);
    }
    const lossFactor = 1 - Math.min(50, Math.max(0, r.lossPercent ?? 0)) / 100;
    return s + Math.max(0, r.weightGrams) * (r.carat / 24) * lossFactor;
  }, 0);

  const weightedCarat = (totalGrossPure / totalWeightGrams) * 24;
  const weightedLossPercent =
    totalGrossPure > 0
      ? Math.max(0, Math.min(50, (1 - totalNetPureGrams / totalGrossPure) * 100))
      : 0;
  const effectiveBase24kXof =
    totalNetPureGrams > 0
      ? Math.round(totalAmountXof / totalNetPureGrams)
      : rows[0]?.base24kXof || fallbackBase24k;

  const notesHint = rows
    .map(
      (r) =>
        `${r.label}: ${r.weightGrams.toFixed(2)}g (${r.carat.toFixed(1)}K${
          r.lossPercent ? `, perte ${r.lossPercent}%` : ''
        })`
    )
    .join(' · ')
    .slice(0, 480);

  return {
    totalWeightGrams,
    totalWaterGrams,
    density: totalWaterGrams > 0 ? Number((totalWeightGrams / totalWaterGrams).toFixed(4)) : undefined,
    weightedCarat: Number(weightedCarat.toFixed(2)),
    weightedLossPercent: Number(weightedLossPercent.toFixed(2)),
    totalNetPureGrams,
    effectiveBase24kXof,
    totalAmountXof,
    notesHint,
  };
}

const FR_UNITS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];

const FR_TENS = [
  '',
  'dix',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function underHundredToFrench(n: number, allowPluralQuatreVingt: boolean): string {
  if (n < 20) return FR_UNITS[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;

  if (ten === 7 || ten === 9) {
    const baseTen = FR_TENS[ten];
    const remainder = 10 + unit;
    if (ten === 7 && unit === 1) return `${baseTen} et onze`;
    return `${baseTen}-${FR_UNITS[remainder]}`;
  }

  if (ten === 8) {
    if (unit === 0) return allowPluralQuatreVingt ? 'quatre-vingts' : 'quatre-vingt';
    return `quatre-vingt-${FR_UNITS[unit]}`;
  }

  if (unit === 0) return FR_TENS[ten];
  if (unit === 1) return `${FR_TENS[ten]} et un`;
  return `${FR_TENS[ten]}-${FR_UNITS[unit]}`;
}

function underThousandToFrench(n: number, isFinalGroup: boolean): string {
  if (n === 0) return '';
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];

  if (hundreds === 1) {
    parts.push('cent');
  } else if (hundreds > 1) {
    parts.push(rest === 0 && isFinalGroup ? `${FR_UNITS[hundreds]} cents` : `${FR_UNITS[hundreds]} cent`);
  }

  if (rest > 0) {
    parts.push(underHundredToFrench(rest, isFinalGroup));
  }

  return parts.join(' ');
}

/**
 * Convertit un montant entier (en FCFA) en toutes lettres selon l'orthographe française standard.
 */
export function amountToFrenchWords(amount: number): string {
  if (!Number.isFinite(amount)) return 'Zéro';
  const rounded = Math.round(Math.abs(amount));
  if (rounded === 0) return 'Zéro';

  const parts: string[] = [];
  let rem = rounded;

  const scales: Array<{ value: number; singular: string; plural: string }> = [
    { value: 1_000_000_000, singular: 'milliard', plural: 'milliards' },
    { value: 1_000_000, singular: 'million', plural: 'millions' },
    { value: 1_000, singular: 'mille', plural: 'mille' },
  ];

  for (const scale of scales) {
    const count = Math.floor(rem / scale.value);
    if (count > 0) {
      rem %= scale.value;
      if (scale.value === 1_000 && count === 1) {
        parts.push('mille');
      } else {
        const chunk = underThousandToFrench(count, false);
        const label = count > 1 ? scale.plural : scale.singular;
        parts.push(`${chunk} ${label}`);
      }
    }
  }

  if (rem > 0) {
    parts.push(underThousandToFrench(rem, true));
  }

  const text = parts.join(' ').trim();
  const capitalized = text.charAt(0).toUpperCase() + text.slice(1);
  return amount < 0 ? `Moins ${capitalized.toLowerCase()}` : capitalized;
}


