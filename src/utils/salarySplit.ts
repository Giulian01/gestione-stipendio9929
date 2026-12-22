import type { ExpectedSalary, FinanceState, GoalItem } from '../types/finance';
import { nextMonthKey } from './dailyBudget';
import { createEmptyMonth, getMissingRecurringForMonth, getRecurringDate } from './financeEngine';
import { goalProgress } from './goals';

/** Quota proposta la prima volta; poi vale l'ultima confermata. */
export const DEFAULT_SAVINGS_PERCENT = 10;

export interface FixedExpense {
  id: string;
  descrizione: string;
  importo: number;
  data: string;
  /** Falso se "quanto puoi spendere al giorno" non la toglie ancora, perché è di un mese futuro. */
  giaTolta: boolean;
}

/**
 * Spese fisse da coprire con lo stipendio arrivato `today`, fino al giorno prima del successivo:
 * quelle già scritte nei mesi e quelle non ancora registrate.
 */
export function fixedExpensesUntil(
  state: FinanceState,
  next: ExpectedSalary,
  today: string
): FixedExpense[] {
  const currentKey = today.slice(0, 7);
  const restartDate = state.settings.ripartenza?.data ?? '';
  const lastCountedKey = next.monthKey > currentKey ? next.monthKey : currentKey;
  const fixed: FixedExpense[] = [];

  // Un movimento può avere la data nel mese dopo quello in cui è registrato: conta la data
  for (const month of Object.values(state.months)) {
    for (const u of month.uscite) {
      if (u.tipologia !== 'SI' || !u.data || u.data < today || u.data >= next.data) continue;
      fixed.push({
        id: u.id,
        descrizione: u.descrizione || 'Senza descrizione',
        importo: u.importo,
        data: u.data,
        giaTolta: month.monthKey <= lastCountedKey,
      });
    }
  }

  for (let key = currentKey; key <= next.data.slice(0, 7); key = nextMonthKey(key)) {
    const [year, m] = key.split('-').map(Number);
    const month = state.months[key] ?? createEmptyMonth(year, m);
    for (const rec of getMissingRecurringForMonth(month, state.recurring)) {
      const data = getRecurringDate(month, rec);
      // Quelle di questo mese già scadute ma non registrate sono ancora da pagare
      if (data < restartDate || data >= next.data) continue;
      fixed.push({
        id: `${key}/${rec.id}`,
        descrizione: rec.descrizione,
        importo: rec.importo,
        data,
        giaTolta: key === currentKey,
      });
    }
  }
  return fixed.sort((a, b) => a.data.localeCompare(b.data));
}

const toCents = (value: number) => Math.round(value * 100);

/**
 * Quanto mettere da parte per ogni obiettivo: almeno le quote di chi ha una scadenza, e in tutto
 * la percentuale scelta, senza mai superare quanto resta dopo le spese fisse.
 */
export function proposeSavings(
  goals: GoalItem[],
  monthKey: string,
  busta: number,
  fisse: number,
  percent: number
): Record<string, number> {
  const open = goals
    .map((goal) => ({ goal, ...goalProgress(goal, monthKey) }))
    .filter((g) => g.missing > 0);
  const due = open.reduce((sum, g) => sum + toCents(g.dueNow), 0);
  const quota = Math.floor((busta * percent) / 100 + 1e-9) * 100;
  let left = Math.max(0, Math.min(Math.max(due, quota), toCents(busta) - toCents(fisse)));

  const cents: Record<string, number> = {};
  const give = (g: (typeof open)[number], wanted: number) => {
    const given = cents[g.goal.id] ?? 0;
    const amount = Math.min(wanted, left, toCents(g.missing) - given);
    if (amount <= 0) return;
    cents[g.goal.id] = given + amount;
    left -= amount;
  };

  const dated = open
    .filter((g) => g.goal.scadenza)
    .sort((a, b) => a.goal.scadenza!.localeCompare(b.goal.scadenza!));
  for (const g of dated) give(g, toCents(g.dueNow));
  // Il resto in parti uguali tra chi non ha scadenza, partendo da chi ha meno da raggiungere
  const undated = open.filter((g) => !g.goal.scadenza).sort((a, b) => a.missing - b.missing);
  undated.forEach((g, i) => give(g, Math.ceil(left / (undated.length - i))));
  for (const g of dated) give(g, left);

  return Object.fromEntries(Object.entries(cents).map(([id, value]) => [id, value / 100]));
}

/** Registra i versamenti confermati; `depositId` è comune, così si possono togliere insieme. */
export function addDeposits(
  state: FinanceState,
  amounts: Record<string, number>,
  data: string,
  depositId: string
): FinanceState {
  return {
    ...state,
    goals: state.goals?.map((g) =>
      amounts[g.id] > 0
        ? { ...g, versamenti: [...g.versamenti, { id: depositId, data, importo: amounts[g.id] }] }
        : g
    ),
  };
}

export function removeDeposits(state: FinanceState, depositId: string): FinanceState {
  return {
    ...state,
    goals: state.goals?.map((g) =>
      g.versamenti.some((v) => v.id === depositId)
        ? { ...g, versamenti: g.versamenti.filter((v) => v.id !== depositId) }
        : g
    ),
  };
}
