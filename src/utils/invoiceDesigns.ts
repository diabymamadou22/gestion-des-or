import type { A4InvoiceDesign, Language } from '../types/domain';

export interface A4InvoiceDesignOption {
  id: A4InvoiceDesign;
  labels: Record<Language, string>;
  shortLabels: Record<Language, string>;
  descriptions: Record<Language, string>;
  accentHex: string;
  headerBgHex: string;
  surfaceTintHex: string;
}

export const A4_INVOICE_DESIGNS: A4InvoiceDesignOption[] = [
  {
    id: 'classic',
    labels: {
      fr: 'Classique Épuré',
      bm: 'Sɛbɛn Kɛnɛ (Noir & Blanc)',
      en: 'Classic Monochrome',
    },
    shortLabels: {
      fr: 'Classique',
      bm: 'Kɛnɛ',
      en: 'Classic',
    },
    descriptions: {
      fr: 'Fond blanc pur, filets fins gris-noir et très faible consommation d’encre.',
      bm: 'Sɛbɛn jɛman kɛnɛ, finman fitininw, a bɛ bɔ ɲuman imipirimanti bɛɛ la.',
      en: 'Crisp white paper with fine monochrome hairlines and minimal ink usage.',
    },
    accentHex: '#0F172A',
    headerBgHex: '#FFFFFF',
    surfaceTintHex: '#F8FAFC',
  },
  {
    id: 'royal_gold',
    labels: {
      fr: 'Prestige Champagne',
      bm: 'Sanu Kɛnɛ (Prestige)',
      en: 'Champagne Gold',
    },
    shortLabels: {
      fr: 'Prestige Or',
      bm: 'Sanu',
      en: 'Champagne',
    },
    descriptions: {
      fr: 'Papier blanc raffiné, filet doré discret et typographie sobre haute joaillerie.',
      bm: 'Sɛbɛn jɛman cɛɲi ni sanu sira misɛn fitinin.',
      en: 'Refined white sheet with subtle champagne-gold hairlines and quiet luxury.',
    },
    accentHex: '#92400E',
    headerBgHex: '#FFFFFF',
    surfaceTintHex: '#FAF8F5',
  },
  {
    id: 'modern_minimal',
    labels: {
      fr: 'Moderne Minimaliste',
      bm: 'Kura Kɛnɛ (Moderne)',
      en: 'Modern Minimal',
    },
    shortLabels: {
      fr: 'Moderne',
      bm: 'Kura',
      en: 'Modern',
    },
    descriptions: {
      fr: 'Présentation très aérée sans aplats sombres, lignes horizontales fines.',
      bm: 'Sɛbɛn ladilan kɛnɛ, sira misɛnw ni jateli jɛlen.',
      en: 'Airy borderless white layout with quiet slate-gray dividers.',
    },
    accentHex: '#334155',
    headerBgHex: '#FFFFFF',
    surfaceTintHex: '#F8FAFC',
  },
  {
    id: 'official_grid',
    labels: {
      fr: 'Bordereau Officiel',
      bm: 'Biro Sɛbɛn (Officiel)',
      en: 'Official Ledger',
    },
    shortLabels: {
      fr: 'Officiel',
      bm: 'Officiel',
      en: 'Official',
    },
    descriptions: {
      fr: 'Double filet fin administratif, tableau structuré léger et zones de visa.',
      bm: 'Sɛbɛn sigicogo kɛrɛnkɛrɛnnen ni tamasiɲɛ yɔrɔw.',
      en: 'Fine double-ruled institutional ledger with clean light cells and signature zones.',
    },
    accentHex: '#1E293B',
    headerBgHex: '#FFFFFF',
    surfaceTintHex: '#F1F5F9',
  },
];

export function normalizeA4InvoiceDesign(value?: string | null): A4InvoiceDesign {
  if (
    value === 'classic' ||
    value === 'royal_gold' ||
    value === 'modern_minimal' ||
    value === 'official_grid'
  ) {
    return value;
  }
  return 'classic';
}

export function getA4InvoiceDesignOption(design?: string | null): A4InvoiceDesignOption {
  const normalized = normalizeA4InvoiceDesign(design);
  return A4_INVOICE_DESIGNS.find((d) => d.id === normalized) ?? A4_INVOICE_DESIGNS[0];
}
