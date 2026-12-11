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
      fr: 'Classique Sobre',
      bm: 'Sɛbɛn Kɛnɛ (Noir & Blanc)',
      en: 'Classic Monochrome',
    },
    shortLabels: {
      fr: 'Classique',
      bm: 'Kɛnɛ',
      en: 'Classic',
    },
    descriptions: {
      fr: 'Noir & blanc haute netteté, idéal pour toutes imprimantes bureau.',
      bm: 'Finman ni jɛman kɛnɛ, a bɛ bɔ ɲuman imipirimanti bɛɛ la.',
      en: 'High-contrast monochrome layout optimized for office printers.',
    },
    accentHex: '#0F172A',
    headerBgHex: '#FFFFFF',
    surfaceTintHex: '#F1F5F9',
  },
  {
    id: 'royal_gold',
    labels: {
      fr: 'Prestige Or & Nuit',
      bm: 'Sanu & Su (Prestige)',
      en: 'Royal Gold & Navy',
    },
    shortLabels: {
      fr: 'Prestige Or',
      bm: 'Sanu',
      en: 'Royal Gold',
    },
    descriptions: {
      fr: 'Bandeau bleu nuit, filets dorés 24K et présentation haut de gamme.',
      bm: 'Sanfɛla finman-bulu ni sanu cɛɲi ka ɲɛ sànnikɛlaw ye.',
      en: 'Deep midnight banner with 24K gold accents for VIP clients.',
    },
    accentHex: '#B45309',
    headerBgHex: '#0F172A',
    surfaceTintHex: '#FEF3C7',
  },
  {
    id: 'modern_minimal',
    labels: {
      fr: 'Moderne Épuré',
      bm: 'Kura Kɛnɛ (Moderne)',
      en: 'Modern Minimal',
    },
    shortLabels: {
      fr: 'Moderne',
      bm: 'Kura',
      en: 'Modern',
    },
    descriptions: {
      fr: 'Mise en page aérée, accents indigo et bloc total contrasté.',
      bm: 'Sɛbɛn ladilan kɛnɛ, indigo kɔlɔrɔ ni jateli jɛlen.',
      en: 'Airy editorial layout with slate indigo highlights and clean dividers.',
    },
    accentHex: '#4338CA',
    headerBgHex: '#EEF2FF',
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
      fr: 'Double cadre administratif, grille rigide et zones de visa formelles.',
      bm: 'Sɛbɛn sigicogo kɛrɛnkɛrɛnnen ni tamasiɲɛ yɔrɔw.',
      en: 'Formal double-ruled trading ledger with structured signature stamps.',
    },
    accentHex: '#1E293B',
    headerBgHex: '#F8FAFC',
    surfaceTintHex: '#E2E8F0',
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
