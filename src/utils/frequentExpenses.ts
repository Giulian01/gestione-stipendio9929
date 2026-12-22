import type { Expense, FinanceState } from '../types/finance';
import { normalizeKey } from './normalizer';

export interface FrequentExpense {
  descrizione: string;
  /** Importo ripetuto uguale più volte; null se cambia sempre e va scritto. */
  importo: number | null;
  tipologia: Expense['tipologia'];
  catManuale: string | null;
}

const MONTHS_TO_SCAN = 6;
const MIN_OCCURRENCES = 3;

/** Le spese che si ripetono di più negli ultimi mesi, escluse ricorrenti, rimborsi e investimenti. */
export function getFrequentExpenses(
  state: FinanceState,
  currentMonthKey: string,
  limit = 6
): FrequentExpense[] {
  const recentKeys = Object.keys(state.months)
    .filter((key) => key <= currentMonthKey)
    .sort()
    .slice(-MONTHS_TO_SCAN);

  const groups = new Map<string, Expense[]>();
  for (const key of recentKeys) {
    for (const u of state.months[key].uscite) {
      const name = normalizeKey(u.descrizione);
      if (!name || u.tipologia === 'SI' || u.recurringId || u.isInvestimento || u.importo <= 0) continue;
      groups.set(name, [...(groups.get(name) ?? []), u]);
    }
  }

  return [...groups.values()]
    .filter((items) => items.length >= MIN_OCCURRENCES)
    .sort((a, b) => b.length - a.length)
    .slice(0, limit)
    .map((items) => {
      const latest = items[items.length - 1];
      return {
        descrizione: latest.descrizione,
        importo: usualAmount(items),
        tipologia: latest.tipologia,
        catManuale: latest.catManuale,
      };
    });
}

/** L'importo più ripetuto, se copre almeno metà delle volte; a parità vince il più recente. */
function usualAmount(items: Expense[]): number | null {
  const counts = new Map<number, number>();
  for (const { importo } of items) counts.set(importo, (counts.get(importo) ?? 0) + 1);
  let best: number | null = null;
  for (const { importo } of items) {
    if (best === null || counts.get(importo)! >= counts.get(best)!) best = importo;
  }
  return best !== null && counts.get(best)! * 2 >= items.length ? best : null;
}
