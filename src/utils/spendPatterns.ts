import type { ComputedMonth, Expense, FinanceState } from '../types/finance';
import { isInvestmentExpense } from './financeEngine';

const DAY_MS = 86_400_000;

function daysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function allExpenses(state: FinanceState): Expense[] {
  return Object.values(state.months).flatMap((m) => m.uscite);
}

/** Spese scelte giorno per giorno: senza quelle fisse, che cadono da sole, e gli investimenti. */
function isEveryday(state: FinanceState, expense: Expense): boolean {
  return expense.tipologia !== 'SI' && !isInvestmentExpense(expense, state.keywordRules);
}

/** Speso in tutto dal primo del mese a ogni giorno. Conta la data della spesa, non il mese a cui è assegnata. */
export function cumulativeByDay(state: FinanceState, monthKey: string): number[] {
  const perDay = new Array<number>(daysInMonth(monthKey)).fill(0);
  for (const u of allExpenses(state)) {
    if (u.data?.startsWith(`${monthKey}-`)) perDay[Number(u.data.slice(8, 10)) - 1] += u.importo;
  }
  let total = 0;
  return perDay.map((value) => (total += value));
}

/** Media di più mesi giorno per giorno; un mese finito prima resta fermo al suo totale. */
export function averageCumulative(curves: number[][], days: number): number[] {
  return Array.from(
    { length: days },
    (_, i) =>
      curves.reduce((sum, curve) => sum + curve[Math.min(i, curve.length - 1)], 0) / curves.length,
  );
}

export interface MonthPace {
  /** Fino a oggi se il mese è in corso. */
  current: number[];
  /** null quando non c'è un altro mese con cui confrontare. */
  usual: number[] | null;
  days: number;
  /** Il mese contiene spese senza data o datate in un altro mese: il totale non è quello delle uscite. */
  differsFromMonth: boolean;
}

/** Ritmo di spesa di un mese; null se il mese deve ancora cominciare o non ha spese con una data. */
export function monthPace(
  state: FinanceState,
  monthKey: string,
  referenceKeys: string[],
  today: string,
): MonthPace | null {
  const currentKey = today.slice(0, 7);
  if (monthKey > currentKey) return null;
  const curve = cumulativeByDay(state, monthKey);
  const elapsed = monthKey === currentKey ? Number(today.slice(8, 10)) : curve.length;
  const current = curve.slice(0, elapsed);
  if (current.every((value) => value === 0)) return null;
  const references = referenceKeys
    .filter((key) => key < currentKey)
    .map((key) => cumulativeByDay(state, key))
    .filter((c) => c.some((value) => value !== 0));
  // Un mese più lungo non allunga il grafico: il suo ultimo giorno vale per l'ultimo di questo
  const usual = references.length > 0 ? averageCumulative(references, curve.length) : null;
  return {
    current,
    usual,
    days: curve.length,
    differsFromMonth: Object.values(state.months).some((m) =>
      m.uscite.some((u) => (m.monthKey === monthKey) !== (u.data?.slice(0, 7) === monthKey)),
    ),
  };
}

export interface WeekdaySpending {
  /** 0 = lunedì. */
  weekday: number;
  total: number;
  count: number;
  /** Speso in media in uno di quei giorni, compresi quelli senza spese. */
  average: number;
  biggest: Expense | null;
}

/** Oltre questa cifra una spesa è un caso a sé: da sola sposterebbe la media del suo giorno. */
export const MAX_HABIT_AMOUNT = 100;

/** Sotto questo numero di spese un giorno emergerebbe per caso. */
export const MIN_EXPENSES_FOR_HABITS = 15;

function weekdayOf(iso: string): number {
  return (new Date(iso).getUTCDay() + 6) % 7;
}

/** Spesa media per giorno della settimana in un anno, fino a oggi e senza le spese eccezionali; null con troppo pochi dati. */
export function weekdaySpending(
  state: FinanceState,
  year: number,
  today: string,
): WeekdaySpending[] | null {
  const expenses = allExpenses(state).filter(
    (u): u is Expense & { data: string } =>
      u.data !== null &&
      u.data.startsWith(`${year}-`) &&
      u.data <= today &&
      Number.isFinite(Date.parse(u.data)) &&
      u.importo <= MAX_HABIT_AMOUNT &&
      isEveryday(state, u),
  );
  if (expenses.length < MIN_EXPENSES_FOR_HABITS) return null;

  const result = Array.from(
    { length: 7 },
    (_, weekday): WeekdaySpending => ({ weekday, total: 0, count: 0, average: 0, biggest: null }),
  );
  for (const u of expenses) {
    const day = result[weekdayOf(u.data)];
    day.total += u.importo;
    day.count += 1;
    if (!day.biggest || u.importo > day.biggest.importo) day.biggest = u;
  }

  // I mesi senza spese registrate non sono giorni a zero: mancano i dati
  const first = expenses.reduce((min, u) => (u.data < min ? u.data : min), expenses[0].data);
  const recorded = new Set(expenses.map((u) => u.data.slice(0, 7)));
  const last = today < `${year}-12-31` ? today : `${year}-12-31`;
  const occurrences = new Array<number>(7).fill(0);
  for (let t = Date.parse(first); t <= Date.parse(last); t += DAY_MS) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (recorded.has(iso.slice(0, 7))) occurrences[weekdayOf(iso)] += 1;
  }
  for (const day of result) {
    day.average = occurrences[day.weekday] > 0 ? day.total / occurrences[day.weekday] : 0;
  }
  return result;
}

export interface SizeBand {
  /** Limite superiore compreso; null = senza limite. */
  upTo: number | null;
  from: number;
  count: number;
  total: number;
  countPercent: number;
  totalPercent: number;
}

const BAND_LIMITS = [5, 10, 25, 100, null];

/** Quante sono e quanto pesano le spese per importo; rimborsi, spese fisse e investimenti esclusi. */
export function spendingBySize(state: FinanceState, monthKeys: string[]): SizeBand[] | null {
  const amounts = monthKeys
    .flatMap((key) => state.months[key]?.uscite ?? [])
    .filter((u) => u.importo > 0 && isEveryday(state, u))
    .map((u) => u.importo);
  if (amounts.length < MIN_EXPENSES_FOR_HABITS) return null;
  const total = amounts.reduce((a, b) => a + b, 0);
  return BAND_LIMITS.map((upTo, i) => {
    const from = BAND_LIMITS[i - 1] ?? 0;
    const inside = amounts.filter((v) => v > from && (upTo === null || v <= upTo));
    const sum = inside.reduce((a, b) => a + b, 0);
    return {
      from,
      upTo,
      count: inside.length,
      total: sum,
      countPercent: (inside.length / amounts.length) * 100,
      totalPercent: (sum / total) * 100,
    };
  });
}

/** Quota delle entrate andata in spese fisse nei mesi dati; null senza entrate. */
export function fixedShareOfIncome(months: ComputedMonth[]): number | null {
  const income = months.reduce((sum, m) => sum + m.entrateTotali, 0);
  if (income <= 0) return null;
  return (months.reduce((sum, m) => sum + m.usciteRicorrenti, 0) / income) * 100;
}
