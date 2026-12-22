import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { getEffectiveCategory, toLocalIsoDate } from '../utils/financeEngine';
import { formatDayLabel } from '../utils/formatters';
import type { QuickAddEditTarget } from './QuickAddModal';
import { ExpenseRow } from './ui/ExpenseRow';

const SHOWN = 5;

export const RecentExpenses: React.FC<{
  onEditExpense: (target: QuickAddEditTarget) => void;
  onShowAll: () => void;
}> = ({ onEditExpense, onShowAll }) => {
  const { state, deleteExpense } = useFinance();
  const today = toLocalIsoDate(new Date());

  // Le spese fisse già inserite con una data futura non sono ancora "ultime"
  const recent = useMemo(
    () =>
      Object.values(state.months)
        .flatMap((m) =>
          m.uscite.map((expense, index) => ({ monthKey: m.monthKey, expense, index }))
        )
        .filter(({ expense }) => expense.data !== null && expense.data <= today)
        .sort(
          (a, b) => b.expense.data!.localeCompare(a.expense.data!) || b.index - a.index
        )
        .slice(0, SHOWN),
    [state.months, today]
  );

  if (recent.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-title"
      className="sec"
    >
      <div className="flex items-baseline justify-between">
        <h2 id="recent-title" className="ttl">
          Ultime spese
        </h2>
        <button
          type="button"
          onClick={onShowAll}
          className="link min-h-11"
        >
          Vedi il mese
        </button>
      </div>
      <div className="rows">
      {recent.map(({ monthKey, expense }) => (
        <ExpenseRow
          key={expense.id}
          expense={expense}
          category={getEffectiveCategory(expense, state.keywordRules)}
          note={formatDayLabel(expense.data, today)}
          onClick={() => onEditExpense({ monthKey, expense })}
          onDelete={() => deleteExpense(monthKey, expense.id)}
        />
      ))}
      </div>
    </section>
  );
};
