import type { ExpectedSalary, FinanceState } from '../types/finance';
import { isAfterRestart } from './balanceRestart';
import { computeDailyBudget, nextMonthKey } from './dailyBudget';
import {
  computeTimeline,
  createEmptyMonth,
  getMissingRecurringForMonth,
  getRecurringDate,
  toLocalIsoDate,
} from './financeEngine';

export interface BalanceAtPayday {
  /** Soldi sul conto quando arriva lo stipendio, senza contarlo. */
  saldo: number;
  /** Busta paga già scritta ma non arrivata, esclusa da `saldo`. */
  bustaNonArrivata: number;
  daysLate: number;
}

function dayAfter(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return toLocalIsoDate(new Date(year, month - 1, day + 1));
}

/**
 * Quanto resta sul conto dopo le spese inserite e le fisse che cadono prima dello stipendio.
 * A differenza della cifra al giorno guarda solo le date: le spese dal giorno dello stipendio in
 * poi non contano, e debiti e risparmi restano sul conto. Se lo stipendio è in ritardo si ferma a
 * oggi.
 */
export function computeBalanceAtPayday(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  expected: ExpectedSalary,
  today: string
): BalanceAtPayday {
  const { saldo: counted, bustaNonArrivata, daysLate } = computeDailyBudget(
    state,
    timeline,
    expected,
    today
  );
  const end = expected.data > today ? expected.data : dayAfter(today);
  const currentKey = today.slice(0, 7);
  // Gli stessi mesi compresi nel saldo di computeDailyBudget
  const lastCountedKey = expected.monthKey > currentKey ? expected.monthKey : currentKey;
  const restart = state.settings.ripartenza;
  let saldo = counted - bustaNonArrivata;

  for (const month of Object.values(state.months)) {
    const inBalance = month.monthKey <= lastCountedKey;
    const movements = [
      ...month.altreEntrate.map((m) => ({ m, value: m.importo })),
      ...month.uscite.map((m) => ({ m, value: -m.importo })),
    ];
    for (const { m, value } of movements) {
      if (!m.data) continue;
      if (inBalance && m.data >= end) saldo -= value;
      if (!inBalance && m.data < end && (!restart || isAfterRestart(restart, month.monthKey, m))) {
        saldo += value;
      }
    }
  }

  for (let key = currentKey; key <= end.slice(0, 7); key = nextMonthKey(key)) {
    const [year, m] = key.split('-').map(Number);
    const month = state.months[key] ?? createEmptyMonth(year, m);
    for (const rec of getMissingRecurringForMonth(month, state.recurring)) {
      const data = getRecurringDate(month, rec);
      if (data >= (restart?.data ?? '') && data < end) saldo -= rec.importo;
    }
  }

  return { saldo, bustaNonArrivata, daysLate };
}
