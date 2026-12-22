import type { FinanceState } from '../types/finance';
import {
  computeTimeline,
  createEmptyMonth,
  getMissingRecurringForMonth,
  makeMonthKey,
} from './financeEngine';

export const DEFAULT_PAYDAY = 1;

export interface DailyBudget {
  /** Mese di competenza in corso, da uno stipendio al successivo. */
  monthKey: string;
  nextPayday: string;
  /** Giorni da coprire, oggi compreso. */
  daysLeft: number;
  saldo: number;
  debiti: number;
  /** Ricorrenti attive non ancora registrate nel mese in corso. */
  ricorrentiMancanti: number;
  disponibile: number;
  alGiorno: number;
  stipendioMancante: boolean;
}

/** Data dello stipendio in un mese; il giorno 31 diventa l'ultimo nei mesi più corti. */
function paydayIn(year: number, monthIndex: number, payday: number): Date {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(payday, lastDay)));
}

/** Quanto si può spendere al giorno fino al prossimo stipendio. `today` è una data YYYY-MM-DD. */
export function computeDailyBudget(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  today: string
): DailyBudget {
  const payday = state.settings.giornoStipendio ?? DEFAULT_PAYDAY;
  const [year, month] = today.split('-').map(Number);
  const now = new Date(`${today}T00:00:00Z`);

  const thisMonth = paydayIn(year, month - 1, payday);
  const alreadyPaid = thisMonth <= now;
  const next = alreadyPaid ? paydayIn(year, month, payday) : thisMonth;
  const daysLeft = Math.round((next.getTime() - now.getTime()) / 86_400_000);

  // Uno stipendio di fine mese apre il mese successivo, uno di inizio mese quello stesso
  const offset = (alreadyPaid ? 0 : -1) + (payday > 15 ? 1 : 0);
  const cycle = new Date(Date.UTC(year, month - 1 + offset, 1));
  const cycleYear = cycle.getUTCFullYear();
  const cycleMonth = cycle.getUTCMonth() + 1;
  const monthKey = makeMonthKey(cycleYear, cycleMonth);

  const lastMonth = timeline.orderedMonths.filter((m) => m.monthKey <= monthKey).at(-1);
  const saldo = lastMonth?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const monthData = state.months[monthKey] ?? createEmptyMonth(cycleYear, cycleMonth);
  const ricorrentiMancanti = getMissingRecurringForMonth(monthData, state.recurring).reduce(
    (sum, r) => sum + r.importo,
    0
  );
  const debiti = timeline.unpaidDebtsTotal;
  const disponibile = saldo - debiti - ricorrentiMancanti;

  return {
    monthKey,
    nextPayday: next.toISOString().slice(0, 10),
    daysLeft,
    saldo,
    debiti,
    ricorrentiMancanti,
    disponibile,
    alGiorno: Math.max(0, disponibile) / daysLeft,
    stipendioMancante: monthData.bustaPaga === 0,
  };
}
