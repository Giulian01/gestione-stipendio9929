import React from 'react';
import { useFinance } from '../context/FinanceContext';
import type { Expense } from '../types/finance';
import { BUDGET_TEXT_CLASS, budgetStatus } from '../utils/budgets';
import { getEffectiveCategory } from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';

/** Budget della categoria come sarebbe dopo aver salvato la spesa che si sta scrivendo. */
export const BudgetHint: React.FC<{
  categoryName: string;
  monthKey: string;
  importo: number;
  /** Spesa che si sta modificando: il suo vecchio importo non va contato due volte. */
  edited?: Expense;
}> = ({ categoryName, monthKey, importo, edited }) => {
  const { state, timeline } = useFinance();
  const category = state.categories.find((c) => c.nome === categoryName);
  if (!category) return null;
  const alreadyCounted =
    edited && getEffectiveCategory(edited, state.keywordRules) === categoryName ? edited.importo : 0;
  const speso = (timeline.byKey[monthKey]?.byCategory[categoryName] ?? 0) - alreadyCounted;
  const status = budgetStatus(category, speso + importo);
  if (!status) return null;

  return (
    <p role="status" className={`mt-2 text-xs font-medium tabular-nums ${BUDGET_TEXT_CLASS[status.level]}`}>
      {status.level === 'superato'
        ? `Con questa spesa superi il budget di ${formatCurrency(-status.resta)}`
        : `Dopo questa spesa restano ${formatCurrency(status.resta)} di budget`}
    </p>
  );
};
