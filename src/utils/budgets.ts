import type { CategoryDef, ComputedMonth } from '../types/finance';

export type BudgetLevel = 'ok' | 'vicino' | 'superato';

export interface BudgetStatus {
  category: CategoryDef;
  budget: number;
  speso: number;
  /** Negativo quando il budget è superato. */
  resta: number;
  /** Parte del budget già usata: 1 = tutto. */
  uso: number;
  level: BudgetLevel;
}

export const BUDGET_TEXT_CLASS: Record<BudgetLevel, string> = {
  ok: 'text-slate-500 dark:text-slate-400',
  vicino: 'text-amber-700 dark:text-amber-300',
  superato: 'text-rose-600 dark:text-rose-400',
};

const WARNING_THRESHOLD = 0.8;

export function budgetStatus(category: CategoryDef, speso: number): BudgetStatus | null {
  const budget = category.budgetMensile ?? 0;
  if (budget <= 0) return null;
  const uso = Math.max(0, speso) / budget;
  // Tolleranza di mezzo centesimo per gli errori di arrotondamento
  const level = speso > budget + 0.005 ? 'superato' : uso >= WARNING_THRESHOLD ? 'vicino' : 'ok';
  return { category, budget, speso, resta: budget - speso, uso, level };
}

/** Budget impostati per il mese, dal più consumato. */
export function computeBudgets(
  categories: CategoryDef[],
  month: ComputedMonth | undefined
): BudgetStatus[] {
  return categories
    .flatMap((category) => budgetStatus(category, month?.byCategory[category.nome] ?? 0) ?? [])
    .sort((a, b) => b.uso - a.uso);
}

/** Spesa media mensile di una categoria negli ultimi mesi, come riferimento per scegliere il budget. */
export function averageSpent(months: ComputedMonth[], categoryName: string): number {
  if (months.length === 0) return 0;
  return months.reduce((sum, m) => sum + (m.byCategory[categoryName] ?? 0), 0) / months.length;
}
