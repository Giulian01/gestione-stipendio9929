import type { ExpectedSalary, FinanceState } from '../types/finance';
import {
  computeTimeline,
  createEmptyMonth,
  getMissingRecurringForMonth,
  getRecurringDate,
  makeMonthKey,
} from './financeEngine';
import { totalSetAside } from './goals';

export const DEFAULT_PAYDAY = 24;

export interface DailyBudget {
  saldo: number;
  debiti: number;
  /** Già messo da parte per gli obiettivi di risparmio. */
  risparmi: number;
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

  const [year, month] = today.split('-').map(Number);
  const currentKey = makeMonthKey(year, month);
  // Con una busta in ritardo contano anche i movimenti del mese in corso
  const lastKey = expected.monthKey > currentKey ? expected.monthKey : currentKey;
  const countedMonths = timeline.orderedMonths.filter((m) => m.monthKey <= lastKey);
  const lastMonth = countedMonths.at(-1);
  const saldo = lastMonth?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const bustaNonArrivata = countedMonths
    .filter((m) => m.monthKey >= expected.monthKey)
    .reduce((sum, m) => sum + m.bustaNelSaldo, 0);

  const currentMonth = state.months[currentKey] ?? createEmptyMonth(year, month);
  const restartDate = state.settings.ripartenza?.data ?? '';
  // Quelle che cadono prima della ripartenza sono già comprese nel saldo inserito
  const ricorrentiMancanti = getMissingRecurringForMonth(currentMonth, state.recurring)
    .filter((r) => getRecurringDate(currentMonth, r) >= restartDate)
    .reduce((sum, r) => sum + r.importo, 0);
  const debiti = timeline.unpaidDebtsTotal;
  const risparmi = totalSetAside(state.goals);
  const disponibile = saldo - bustaNonArrivata - debiti - risparmi - ricorrentiMancanti;

  return {
    saldo,
    debiti,
    risparmi,
    ricorrentiMancanti,
    bustaNonArrivata,
    disponibile,
    daysLeft: Math.max(0, days),
    daysLate: Math.max(0, -days),
    alGiorno: days > 0 ? Math.max(0, disponibile) / days : null,
  };
}
