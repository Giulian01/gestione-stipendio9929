import type { ExpectedSalary, FinanceState } from '../types/finance';
import {
  computeTimeline,
  createEmptyMonth,
  getMissingRecurringForMonth,
  makeMonthKey,
} from './financeEngine';

export const DEFAULT_PAYDAY = 24;

export interface DailyBudget {
  saldo: number;
  debiti: number;
  /** Ricorrenti attive del mese di calendario non ancora registrate. */
  ricorrentiMancanti: number;
  /** Busta paga attesa già scritta nel mese, ma non ancora arrivata: non è spendibile. */
  bustaNonArrivata: number;
  disponibile: number;
  /** Giorni da coprire, oggi compreso; 0 se la data prevista è arrivata o passata. */
  daysLeft: number;
  daysLate: number;
  /** null quando non si sa quanti giorni restano. */
  alGiorno: number | null;
}

/** Data in un mese (0 = gennaio); il giorno 31 diventa l'ultimo nei mesi più corti. */
function dateIn(year: number, monthIndex: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function nextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return month === 12 ? makeMonthKey(year + 1, 1) : makeMonthKey(year, month + 1);
}

/** Prima data utile, da oggi in poi, per lo stipendio che di solito arriva quel giorno. */
export function suggestSalaryDate(today: string, usualDay: number): string {
  const [year, month] = today.split('-').map(Number);
  const thisMonth = dateIn(year, month - 1, usualDay);
  return thisMonth >= today ? thisMonth : dateIn(year, month, usualDay);
}

/** Dopo l'arrivo si aspetta la busta del mese seguente, un mese dopo la data che era prevista. */
export function salaryAfter(
  expected: ExpectedSalary,
  today: string,
  usualDay: number
): ExpectedSalary {
  const [year, month] = expected.data.split('-').map(Number);
  const following = dateIn(year, month, usualDay);
  return {
    monthKey: nextMonthKey(expected.monthKey),
    data: following > today ? following : suggestSalaryDate(today, usualDay),
  };
}

/** Quanto si può spendere al giorno finché non arriva `expected`. `today` è una data YYYY-MM-DD. */
export function computeDailyBudget(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  expected: ExpectedSalary,
  today: string
): DailyBudget {
  const days = Math.round((Date.parse(expected.data) - Date.parse(today)) / 86_400_000);

  const lastMonth = timeline.orderedMonths.filter((m) => m.monthKey <= expected.monthKey).at(-1);
  const saldo = lastMonth?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const bustaNonArrivata = state.months[expected.monthKey]?.bustaPaga ?? 0;

  const [year, month] = today.split('-').map(Number);
  const currentMonth = state.months[makeMonthKey(year, month)] ?? createEmptyMonth(year, month);
  const ricorrentiMancanti = getMissingRecurringForMonth(currentMonth, state.recurring).reduce(
    (sum, r) => sum + r.importo,
    0
  );
  const debiti = timeline.unpaidDebtsTotal;
  const disponibile = saldo - bustaNonArrivata - debiti - ricorrentiMancanti;

  return {
    saldo,
    debiti,
    ricorrentiMancanti,
    bustaNonArrivata,
    disponibile,
    daysLeft: Math.max(0, days),
    daysLate: Math.max(0, -days),
    alGiorno: days > 0 ? Math.max(0, disponibile) / days : null,
  };
}
