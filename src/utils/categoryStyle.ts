import type { CategoryDef } from '../types/finance';

export const CATEGORY_COLORS = [
  '#f97316',
  '#f59e0b',
  '#facc15',
  '#84cc16',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#64748b',
] as const;

const NEUTRAL = '#64748b';

/** Primo colore non ancora usato; quando sono finiti si ricomincia. */
export function nextCategoryColor(categories: CategoryDef[]): string {
  const vivid = CATEGORY_COLORS.filter((c) => c !== NEUTRAL);
  const used = new Set(categories.map((c) => c.colore));
  return vivid.find((c) => !used.has(c)) ?? vivid[categories.length % vivid.length];
}

export function categoryLook(
  categories: CategoryDef[],
  name: string,
): { colore: string; icona: string } {
  const found = categories.find((c) => c.nome === name);
  return { colore: found?.colore || NEUTRAL, icona: found?.icona || 'Tag' };
}

/** Testo scuro o bianco, quello che si legge meglio sul colore dato. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // NaN, cioè un colore non riconosciuto, ricade sul bianco
  return luminance > 0.2 ? '#141515' : '#ffffff';
}
