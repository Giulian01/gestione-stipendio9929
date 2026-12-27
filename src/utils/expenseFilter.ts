import type { Expense, FinanceState, TipologiaSpesa } from '../types/finance';
import { getEffectiveCategory, isInvestmentExpense } from './financeEngine';
import { normalizeKey } from './normalizer';

/** Le spese dietro una cifra delle analisi: valgono insieme tutte le condizioni presenti. */
export interface ExpenseFilter {
  title: string;
  monthKeys: string[];
  categoria?: string;
  tipologia?: TipologiaSpesa;
  /** Stessa descrizione, senza badare a maiuscole e spazi; vuota = spese senza descrizione. */
  descrizione?: string;
  senzaInvestimenti?: boolean;
  /** Solo queste spese. */
  ids?: string[];
}

export interface ExpenseGroup {
  monthKey: string;
  total: number;
  rows: { expense: Expense; category: string }[];
}

/** Spese scelte divise per mese di competenza, dalla più recente; in fondo a ogni mese quelle senza data. */
export function filterExpenses(state: FinanceState, filter: ExpenseFilter): ExpenseGroup[] {
  const { ids, categoria, tipologia, descrizione, senzaInvestimenti } = filter;
  const rules = state.keywordRules;
  return [...new Set(filter.monthKeys)]
    .sort((a, b) => b.localeCompare(a))
    .map((monthKey) => {
      const rows = (state.months[monthKey]?.uscite ?? [])
        .map((expense) => ({ expense, category: getEffectiveCategory(expense, rules) }))
        .filter(
          ({ expense, category }) =>
            (ids === undefined || ids.includes(expense.id)) &&
            (categoria === undefined || category === categoria) &&
            (tipologia === undefined || expense.tipologia === tipologia) &&
            (descrizione === undefined ||
              normalizeKey(expense.descrizione) === normalizeKey(descrizione)) &&
            !(senzaInvestimenti && isInvestmentExpense(expense, rules)),
        )
        .sort((a, b) => (b.expense.data ?? '').localeCompare(a.expense.data ?? ''));
      return { monthKey, rows, total: rows.reduce((sum, r) => sum + r.expense.importo, 0) };
    })
    .filter((group) => group.rows.length > 0);
}
