import type { Expense, FinanceState } from '../types/finance';
import { scegliCuriosita, tutteLeCuriosita, type Curiosita } from './curiosita';
import { computeTimeline, getEffectiveCategory, isInvestmentExpense } from './financeEngine';
import {
  compareMonth,
  getChartMonths,
  hasMovements,
  rankBySpending,
  type CategoryComparison,
} from './monthComparison';
import { addMonths } from './recurrence';
import { savingsAt } from './savings';

/** Da questo giorno il mese in corso si può già raccontare. */
const FROM_DAY = 25;

export interface MonthStory {
  monthKey: string;
  /** Il mese non è ancora finito. */
  open: boolean;
  spent: number;
  /** Media degli altri mesi chiusi; null se non ce ne sono. */
  usual: number | null;
  rank: { position: number; total: number } | null;
  months: { key: string; value: number }[];
  biggest: { expense: Expense; category: string; percent: number } | null;
  changed: CategoryComparison | null;
  /** Interessi netti maturati nel mese. */
  interest: number;
  savings: number;
  income: number;
  curiosita: Curiosita | null;
}

/** Il racconto di un mese; null se non c'è niente da dire o se è cominciato da poco. */
export function buildMonthStory(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  monthKey: string,
  today: string,
): MonthStory | null {
  const month = timeline.byKey[monthKey];
  const current = today.slice(0, 7);
  if (!month || !hasMovements(month) || month.usciteNette <= 0) return null;
  if (monthKey > current || (monthKey === current && Number(today.slice(8)) < FROM_DAY))
    return null;

  const open = monthKey === current;
  const comparison = compareMonth(timeline.orderedMonths, monthKey, 'media', current);
  // Nel mese in corso un calo può dipendere solo dai giorni che mancano
  const changed = (comparison?.reference ? comparison.categories : [])
    .filter((c) => c.categoria !== 'Investimenti' && (!open || c.differenza > 0))
    .reduce<CategoryComparison | null>(
      (a, b) => (Math.abs(b.differenza) > Math.abs(a?.differenza ?? 0.5) ? b : a),
      null,
    );

  const biggest = (state.months[monthKey]?.uscite ?? [])
    .filter(
      (u) =>
        u.importo > 0 &&
        !isInvestmentExpense(u, state.keywordRules) &&
        (u.data === null || u.data <= today),
    )
    .reduce<Expense | null>((a, b) => (b.importo > (a?.importo ?? 0) ? b : a), null);

  const next = `${addMonths(monthKey, 1)}-01`;
  // Gli interessi di un giorno si vedono da quello dopo
  const end = savingsAt(state.savings, next < today ? next : today);
  const start = savingsAt(state.savings, `${monthKey}-01`);

  return {
    monthKey,
    open,
    spent: month.usciteNette,
    usual: comparison?.reference?.uscite ?? null,
    rank: rankBySpending(timeline.orderedMonths, monthKey, current),
    months: getChartMonths(timeline.orderedMonths, monthKey, current).map((m) => ({
      key: m.monthKey,
      value: m.usciteNette,
    })),
    biggest: biggest && {
      expense: biggest,
      category: getEffectiveCategory(biggest, state.keywordRules),
      percent: (biggest.importo / month.usciteNette) * 100,
    },
    changed,
    interest: end.interessiNetti - start.interessiNetti,
    savings: end.saldo,
    income: month.entrateTotali,
    curiosita: scegliCuriosita(
      tutteLeCuriosita(state, [monthKey], today),
      `${monthKey}-28`,
      'mese',
    ),
  };
}
