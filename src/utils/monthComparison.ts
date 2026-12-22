import type { ComputedMonth } from '../types/finance';

/** 'media' = media degli altri mesi chiusi, 'precedente' = mese prima, altrimenti un monthKey. */
export type ComparisonTarget = 'media' | 'precedente' | (string & {});

export type MonthMetric = 'uscite' | 'entrate' | 'avanzo' | 'investimenti';

export type MonthTotals = Record<MonthMetric, number>;

export interface CategoryComparison {
  categoria: string;
  importo: number;
  riferimento: number;
  differenza: number;
}

export interface MonthComparison {
  totals: MonthTotals;
  /** null quando non c'è nessun mese con cui confrontare. */
  reference: MonthTotals | null;
  /** Mesi che formano il riferimento: più di uno solo per la media. */
  referenceKeys: string[];
  categories: CategoryComparison[];
}

/** La media guarda al massimo gli ultimi dodici mesi, per non pesare abitudini ormai vecchie. */
export const MAX_AVERAGE_MONTHS = 12;

export function hasMovements(month: ComputedMonth): boolean {
  return month.entrateTotali !== 0 || Object.keys(month.byCategory).length > 0;
}

/** L'avanzo nasce solo da entrate e uscite: i saldi riportati o reimpostati non lo cambiano. */
export function monthTotals(month: ComputedMonth): MonthTotals {
  return {
    uscite: month.usciteNette,
    entrate: month.entrateTotali,
    avanzo: month.entrateTotali - month.usciteNette,
    investimenti: month.investimentiMese,
  };
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Ultimi mesi chiusi con movimenti, escluso quello in esame. Mesi in corso e futuri sono parziali. */
export function getAverageMonths(
  months: ComputedMonth[],
  monthKey: string,
  currentMonthKey: string
): ComputedMonth[] {
  return months
    .filter((m) => m.monthKey < currentMonthKey && m.monthKey !== monthKey && hasMovements(m))
    .slice(-MAX_AVERAGE_MONTHS);
}

function getReferenceMonths(
  months: ComputedMonth[],
  monthKey: string,
  target: ComparisonTarget,
  currentMonthKey: string
): ComputedMonth[] {
  if (target === 'media') return getAverageMonths(months, monthKey, currentMonthKey);
  if (target === 'precedente') {
    return months.filter((m) => m.monthKey < monthKey && hasMovements(m)).slice(-1);
  }
  return months.filter((m) => m.monthKey === target && m.monthKey !== monthKey);
}

/** Confronta un mese con un altro o con la media. `months` è in ordine di data. */
export function compareMonth(
  months: ComputedMonth[],
  monthKey: string,
  target: ComparisonTarget,
  currentMonthKey: string
): MonthComparison | null {
  const month = months.find((m) => m.monthKey === monthKey);
  if (!month) return null;

  const referenceMonths = getReferenceMonths(months, monthKey, target, currentMonthKey);
  const referenceTotals = referenceMonths.map(monthTotals);
  const averageOf = (metric: MonthMetric) => average(referenceTotals.map((t) => t[metric]));
  const reference: MonthTotals | null =
    referenceMonths.length === 0
      ? null
      : {
          uscite: averageOf('uscite'),
          entrate: averageOf('entrate'),
          avanzo: averageOf('avanzo'),
          investimenti: averageOf('investimenti'),
        };

  const names = new Set([month, ...referenceMonths].flatMap((m) => Object.keys(m.byCategory)));
  const categories = Array.from(names, (categoria) => {
    const importo = month.byCategory[categoria] ?? 0;
    const riferimento = reference
      ? average(referenceMonths.map((m) => m.byCategory[categoria] ?? 0))
      : 0;
    return { categoria, importo, riferimento, differenza: importo - riferimento };
  }).sort((a, b) => b.importo - a.importo || b.riferimento - a.riferimento);

  return {
    totals: monthTotals(month),
    reference,
    referenceKeys: referenceMonths.map((m) => m.monthKey),
    categories,
  };
}

/** Posizione del mese per uscite (1 = il più caro) tra i mesi chiusi; null se è ancora aperto. */
export function rankBySpending(
  months: ComputedMonth[],
  monthKey: string,
  currentMonthKey: string
): { position: number; total: number } | null {
  const month = months.find((m) => m.monthKey === monthKey);
  if (!month || !hasMovements(month) || monthKey >= currentMonthKey) return null;
  const others = getAverageMonths(months, monthKey, currentMonthKey);
  if (others.length === 0) return null;
  return {
    position: 1 + others.filter((m) => m.usciteNette > month.usciteNette).length,
    total: others.length + 1,
  };
}

/** Al massimo `size` mesi con movimenti fino a oggi, spostati se serve per comprendere quello scelto. */
export function getChartMonths(
  months: ComputedMonth[],
  monthKey: string,
  currentMonthKey: string,
  size = 12
): ComputedMonth[] {
  const active = months.filter(hasMovements);
  const selected = active.findIndex((m) => m.monthKey === monthKey);
  const elapsed = active.filter((m) => m.monthKey <= currentMonthKey).length;
  const end = Math.max(elapsed, selected + 1);
  const start = Math.max(0, end - size);
  const from = selected >= 0 ? Math.min(start, selected) : start;
  return active.slice(from, from + Math.min(size, end - from));
}
