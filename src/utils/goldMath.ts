import type { CurrencyCode, GoldUnit } from '../types/domain';

export const UNIT_TO_GRAMS: Record<GoldUnit, number> = {
  g: 1,
  kg: 1000,
  oz: 31.1034768,
  tola: 11.6638038,
  mithqal: 4.25,
};

export function convertWeightToGrams(value: number, unit: GoldUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value * UNIT_TO_GRAMS[unit];
}

export function purityToCarats(thousandths: number): number {
  return (thousandths / 1000) * 24;
}

export function caratsToPurity(carats: number): number {
  return Math.min(1000, Math.max(0, (carats / 24) * 1000));
}

export function formatXof(amount: number): string {
  const num = Number(amount);
  const rounded = Number.isFinite(num) ? Math.round(num) : 0;
  return `${rounded.toLocaleString('fr-FR')} FCFA`;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'XOF') return formatXof(amount);
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  if (currency === 'USD') {
    return `$${safe.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `€${safe.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatGrams(grams: number, decimals = 2): string {
  const num = Number(grams);
  const safe = Number.isFinite(num) ? num : 0;
  return `${safe.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} g`;
}

export function formatDensityExact(density: number): string {
  if (!Number.isFinite(density) || density <= 0) return '0,00';
  const truncated = Math.floor(density * 10000 + 1e-9) / 10000;
  return truncated.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export function formatCaratExact(carat: number): string {
  if (!Number.isFinite(carat) || carat <= 0) return '—';
  if (Math.abs(carat - 24) < 1e-6) return '24';
  if (Math.abs(carat * 100 - Math.round(carat * 100)) < 1e-6) {
    return carat.toFixed(2).replace('.', ',');
  }
  const truncated = Math.floor(carat * 10000 + 1e-9) / 10000;
  return truncated.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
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
 * Transcrit exactement sans modification depuis le tableau officiel (24/23 à 17 carats et 16 à 10 carats).
 */
export interface BaremeStep {
  carat: number;
  minDensity: number;
  maxDensity: number;
  densityLabel?: string;
}

export interface BaremeColumn {
  baseCarat: number;
  title: string;
  fineGramsPerKg: string;
  discountPercent: string;
  steps: BaremeStep[]; // Ordered from top to bottom as printed
}

export const GOLD_BAREME_COLUMNS: BaremeColumn[] = [
  {
    baseCarat: 24,
    title: '24/23 CARATS',
    fineGramsPerKg: '999,9g/1000',
    discountPercent: '-0,01%',
    steps: [
      { carat: 24, minDensity: 19.3, maxDensity: 25.0, densityLabel: '19,3' },
      { carat: 23.75, minDensity: 19.2, maxDensity: 19.29, densityLabel: '19,2' },
      { carat: 23.6, minDensity: 19.1, maxDensity: 19.19, densityLabel: '19,1' },
      { carat: 23.4, minDensity: 18.97, maxDensity: 19.00 },
      { carat: 23.3, minDensity: 18.91, maxDensity: 18.96 },
      { carat: 23.2, minDensity: 18.84, maxDensity: 18.90 },
      { carat: 23.1, minDensity: 18.78, maxDensity: 18.83 },
      { carat: 23.0, minDensity: 18.72, maxDensity: 18.77 },
    ],
  },
  {
    baseCarat: 22,
    title: '22 CARATS',
    fineGramsPerKg: '916,6g/1000',
    discountPercent: '-8,34%',
    steps: [
      { carat: 22.9, minDensity: 18.65, maxDensity: 18.71 },
      { carat: 22.8, minDensity: 18.59, maxDensity: 18.64 },
      { carat: 22.7, minDensity: 18.53, maxDensity: 18.58 },
      { carat: 22.6, minDensity: 18.47, maxDensity: 18.52 },
      { carat: 22.5, minDensity: 18.41, maxDensity: 18.46 },
      { carat: 22.4, minDensity: 18.34, maxDensity: 18.40 },
      { carat: 22.3, minDensity: 18.28, maxDensity: 18.33 },
      { carat: 22.2, minDensity: 18.22, maxDensity: 18.27 },
      { carat: 22.1, minDensity: 18.16, maxDensity: 18.21 },
      { carat: 22.0, minDensity: 18.10, maxDensity: 18.15 },
    ],
  },
  {
    baseCarat: 21,
    title: '21 CARATS',
    fineGramsPerKg: '875g/1000',
    discountPercent: '-12,50%',
    steps: [
      { carat: 21.9, minDensity: 18.05, maxDensity: 18.09 },
      { carat: 21.8, minDensity: 17.99, maxDensity: 18.04 },
      { carat: 21.7, minDensity: 17.93, maxDensity: 17.98 },
      { carat: 21.6, minDensity: 17.87, maxDensity: 17.92 },
      { carat: 21.5, minDensity: 17.81, maxDensity: 17.86 },
      { carat: 21.4, minDensity: 17.76, maxDensity: 17.80 },
      { carat: 21.3, minDensity: 17.70, maxDensity: 17.75 },
      { carat: 21.2, minDensity: 17.64, maxDensity: 17.69 },
      { carat: 21.1, minDensity: 17.59, maxDensity: 17.63 },
      { carat: 21.0, minDensity: 17.53, maxDensity: 17.58 },
    ],
  },
  {
    baseCarat: 20,
    title: '20 CARATS',
    fineGramsPerKg: '833,3g/1000',
    discountPercent: '-16,67%',
    steps: [
      { carat: 20.9, minDensity: 17.47, maxDensity: 17.52 },
      { carat: 20.8, minDensity: 17.42, maxDensity: 17.46 },
      { carat: 20.7, minDensity: 17.37, maxDensity: 17.41 },
      { carat: 20.6, minDensity: 17.31, maxDensity: 17.36 },
      { carat: 20.5, minDensity: 17.26, maxDensity: 17.30 },
      { carat: 20.4, minDensity: 17.21, maxDensity: 17.25 },
      { carat: 20.3, minDensity: 17.15, maxDensity: 17.20 },
      { carat: 20.2, minDensity: 17.10, maxDensity: 17.14 },
      { carat: 20.1, minDensity: 17.04, maxDensity: 17.09 },
      { carat: 20.0, minDensity: 16.99, maxDensity: 17.03 },
    ],
  },
  {
    baseCarat: 19,
    title: '19 CARATS',
    fineGramsPerKg: '791,6g/1000',
    discountPercent: '-20,84%',
    steps: [
      { carat: 19.9, minDensity: 16.94, maxDensity: 16.98 },
      { carat: 19.8, minDensity: 16.89, maxDensity: 16.93 },
      { carat: 19.7, minDensity: 16.84, maxDensity: 16.88 },
      { carat: 19.6, minDensity: 16.79, maxDensity: 16.83 },
      { carat: 19.5, minDensity: 16.73, maxDensity: 16.78 },
      { carat: 19.4, minDensity: 16.68, maxDensity: 16.72 },
      { carat: 19.3, minDensity: 16.63, maxDensity: 16.67 },
      { carat: 19.2, minDensity: 16.58, maxDensity: 16.62 },
      { carat: 19.1, minDensity: 16.53, maxDensity: 16.57 },
      { carat: 19.0, minDensity: 16.49, maxDensity: 16.52 },
    ],
  },
  {
    baseCarat: 18,
    title: '18 CARATS',
    fineGramsPerKg: '750g/1000',
    discountPercent: '-25%',
    steps: [
      { carat: 18.9, minDensity: 16.44, maxDensity: 16.48 },
      { carat: 18.8, minDensity: 16.39, maxDensity: 16.43 },
      { carat: 18.7, minDensity: 16.34, maxDensity: 16.38 },
      { carat: 18.6, minDensity: 16.29, maxDensity: 16.33 },
      { carat: 18.5, minDensity: 16.24, maxDensity: 16.28 },
      { carat: 18.4, minDensity: 16.20, maxDensity: 16.23 },
      { carat: 18.3, minDensity: 16.15, maxDensity: 16.19 },
      { carat: 18.2, minDensity: 16.10, maxDensity: 16.14 },
      { carat: 18.1, minDensity: 16.05, maxDensity: 16.09 },
      { carat: 18.0, minDensity: 16.01, maxDensity: 16.04 },
    ],
  },
  {
    baseCarat: 17,
    title: '17 CARATS',
    fineGramsPerKg: '708,3g/1000',
    discountPercent: '-29,17%',
    steps: [
      { carat: 17.9, minDensity: 15.96, maxDensity: 16.00 },
      { carat: 17.8, minDensity: 15.92, maxDensity: 15.95 },
      { carat: 17.7, minDensity: 15.87, maxDensity: 15.91 },
      { carat: 17.6, minDensity: 15.82, maxDensity: 15.86 },
      { carat: 17.5, minDensity: 15.78, maxDensity: 15.81 },
      { carat: 17.4, minDensity: 15.73, maxDensity: 15.77 },
      { carat: 17.3, minDensity: 15.69, maxDensity: 15.72 },
      { carat: 17.2, minDensity: 15.65, maxDensity: 15.68 },
      { carat: 17.1, minDensity: 15.60, maxDensity: 15.64 },
      { carat: 17.0, minDensity: 15.56, maxDensity: 15.59 },
    ],
  },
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

export const INTERNATIONAL_GOLD_DENSITY_BAREME: DensityBaremeEntry[] = [
  {
    carat: 24,
    label: '24K',
    thousandths: 999.9,
    density: 19.3,
    minDensity: 19.3,
    maxDensity: 25.0,
    rangeLabel: '≥ 19,3',
  },
  {
    carat: 23,
    label: '23K',
    thousandths: 958,
    density: 18.72,
    minDensity: 18.72,
    maxDensity: 19.29,
    rangeLabel: '18,72 – 19,29',
  },
  ...GOLD_BAREME_COLUMNS.filter((col) => col.baseCarat <= 22).map((col) => {
    const minDensity = col.steps[col.steps.length - 1].minDensity;
    const maxDensity = col.steps[0].maxDensity;
    return {
      carat: col.baseCarat,
      label: `${col.baseCarat}K`,
      thousandths: Math.round((col.baseCarat / 24) * 1000),
      density: minDensity,
      minDensity,
      maxDensity,
      rangeLabel: `${minDensity.toFixed(2).replace('.', ',')} – ${maxDensity.toFixed(2).replace('.', ',')}`,
    };
  }),
];

export function getDensityStandardDesignation(density: number): DensityBaremeEntry | null {
  if (!Number.isFinite(density) || density < 13.0) return null;
  const dExact = Math.floor(density * 100 + 1e-9) / 100;
  if (dExact >= 19.3) return INTERNATIONAL_GOLD_DENSITY_BAREME[0];
  return (
    INTERNATIONAL_GOLD_DENSITY_BAREME.find(
      (entry) => dExact >= entry.minDensity && dExact <= entry.maxDensity
    ) ?? null
  );
}

/**
 * Retourne la tranche exacte du barème correspondant à une densité donnée.
 */
export function getExactBaremeStep(density: number): BaremeStep | null {
  if (!Number.isFinite(density) || density < 13.0) return null;
  const dExact = Math.floor(density * 100 + 1e-9) / 100;
  if (dExact >= 19.3) return ALL_BAREME_STEPS[0];
  if (dExact > 19.0 && dExact < 19.1) {
    // Entre 19,00 (23,40) et 19,1 (23,60) : rattachement à la tranche imprimée la plus proche
    return dExact >= 19.05 ? ALL_BAREME_STEPS[2] : ALL_BAREME_STEPS[3];
  }
  return (
    ALL_BAREME_STEPS.find(
      (step) => dExact >= step.minDensity && dExact <= step.maxDensity
    ) ?? null
  );
}

/**
 * Calcule le carat exact à partir de la densité selon le barème officiel 24K -> 10K.
 * Pour densité >= 13,00, utilise exactement la tranche du barème imprimé.
 * Pour densité < 13,00 (entre 10,55 et 13,00), prolonge sur la courbe Au (19,3) / Ag (10,55).
 */
export function estimateCaratFromDensity(density: number): number {
  if (!Number.isFinite(density) || density <= 10.55) return 0;
  const step = getExactBaremeStep(density);
  if (step) return step.carat;

  // Sous 13.00 (< 10K): courbe Au (19.3) / Ag (10.55)
  const wAu = (1 / density - 1 / 10.55) / (1 / 19.3 - 1 / 10.55);
  return Math.min(9.99, Math.max(0, Number((wAu * 24).toFixed(2))));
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
      : 0;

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
      weightedCarat: 0,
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

export function computeGoldStockDeltas(params: {
  direction: 'in' | 'out';
  grossGrams: number;
  carat: number;
  pureGramsOverride?: number;
}): { grossDeltaGrams: number; pureDeltaGrams: number } {
  const sign = params.direction === 'out' ? -1 : 1;
  const absGross = Math.max(0, params.grossGrams);
  const clampedCarat = Math.min(24, Math.max(0.1, params.carat));
  const rawPure =
    params.pureGramsOverride !== undefined && Number.isFinite(params.pureGramsOverride)
      ? Math.max(0, params.pureGramsOverride)
      : absGross * (clampedCarat / 24);

  return {
    grossDeltaGrams: Math.round(absGross * 1000) / 1000 * sign,
    pureDeltaGrams: Math.round(rawPure * 1000) / 1000 * sign,
  };
}
