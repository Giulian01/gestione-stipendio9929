import type { ComputedMonth, Expense, FinanceState } from '../types/finance';
import { getEffectiveCategory, isInvestmentExpense } from './financeEngine';
import { hasMovements } from './monthComparison';
import { isOpen, MIN_MONTHS_FOR_ADVICE } from './yearReview';

const DAY_MS = 86_400_000;
const isoOf = (time: number) => new Date(time).toISOString().slice(0, 10);

export interface YearDay {
  /** Rimborsi già tolti. */
  total: number;
  rows: { monthKey: string; expense: Expense; category: string }[];
}

/** Le spese di ogni giorno di un anno fino a oggi, per data e non per mese di competenza; senza investimenti. */
export function yearDays(state: FinanceState, year: number, today: string): Map<string, YearDay> {
  const days = new Map<string, YearDay>();
  for (const { monthKey, uscite } of Object.values(state.months)) {
    for (const expense of uscite) {
      if (!expense.data?.startsWith(`${year}-`) || expense.data > today) continue;
      if (isInvestmentExpense(expense, state.keywordRules)) continue;
      const day = days.get(expense.data) ?? { total: 0, rows: [] };
      day.total += expense.importo;
      day.rows.push({
        monthKey,
        expense,
        category: getEffectiveCategory(expense, state.keywordRules),
      });
      days.set(expense.data, day);
    }
  }
  return days;
}

/** Da quale cifra comincia ogni tinta: un quarto dei giorni di spesa per tinta, così un giorno enorme non spegne gli altri. */
export function shadeLimits(days: Map<string, YearDay>): number[] {
  const totals = [...days.values()]
    .map((d) => d.total)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  return totals.length === 0
    ? []
    : [0.25, 0.5, 0.75].map((q) => totals[Math.floor(q * totals.length)]);
}

/** 0 = niente speso, 4 = tra i giorni più cari. */
export function shadeOf(total: number, limits: number[]): number {
  return total <= 0 ? 0 : 1 + limits.filter((limit) => total >= limit).length;
}

export interface QuietStreak {
  days: number;
  from: string;
  to: string;
}

/**
 * I giorni di fila senza spese, contati dalla prima spesa dell'anno a oggi. Le spese fisse cadono da
 * sole e non interrompono la serie; un mese senza spese registrate sì, perché lì mancano i dati.
 */
export function longestQuietStreak(
  days: Map<string, YearDay>,
  year: number,
  today: string,
): QuietStreak | null {
  const spent = new Set(
    [...days]
      .filter(([, d]) => d.rows.some((r) => r.expense.tipologia !== 'SI'))
      .map(([date]) => date),
  );
  if (spent.size === 0) return null;
  const recorded = new Set([...spent].map((date) => date.slice(0, 7)));
  const first = [...spent].reduce((a, b) => (b < a ? b : a));
  const last = today < `${year}-12-31` ? today : `${year}-12-31`;
  let best: QuietStreak | null = null;
  let from: string | null = null;
  for (let time = Date.parse(first); time <= Date.parse(last); time += DAY_MS) {
    const date = isoOf(time);
    if (spent.has(date) || !recorded.has(date.slice(0, 7))) {
      from = null;
      continue;
    }
    from ??= date;
    const length = (time - Date.parse(from)) / DAY_MS + 1;
    if (length > (best?.days ?? 0)) best = { days: length, from, to: date };
  }
  return best;
}

export interface MonthRecord {
  monthKey: string;
  value: number;
}

export interface YearRecords {
  quiet: QuietStreak | null;
  /** Mese chiuso con meno spese, investimenti esclusi. */
  lightest: MonthRecord | null;
  /** Mese chiuso con meno carburante, dal primo rifornimento in poi. */
  fuel: MonthRecord | null;
}

const lowest = (
  months: ComputedMonth[],
  valueOf: (m: ComputedMonth) => number,
): MonthRecord | null =>
  // Con due mesi soli uno dei due sarebbe un record per forza
  months.length < MIN_MONTHS_FOR_ADVICE
    ? null
    : months
        .map((m) => ({ monthKey: m.monthKey, value: valueOf(m) }))
        .reduce((a, b) => (b.value < a.value ? b : a));

export function yearRecords(
  state: FinanceState,
  months: ComputedMonth[],
  days: Map<string, YearDay>,
  year: number,
  today: string,
): YearRecords {
  const closed = months.filter(
    (m) => m.year === year && hasMovements(m) && !isOpen(state, m, today.slice(0, 7)),
  );
  const fuelOf = (m: ComputedMonth) =>
    Object.entries(m.byCategory).reduce(
      (sum, [name, value]) => (/benzin|carburant/i.test(name) ? sum + value : sum),
      0,
    );
  const firstFuel = closed.findIndex((m) => fuelOf(m) > 0);
  return {
    quiet: longestQuietStreak(days, year, today),
    lightest: lowest(closed, (m) => m.usciteNette - m.investimentiMese),
    fuel: firstFuel < 0 ? null : lowest(closed.slice(firstFuel), fuelOf),
  };
}
