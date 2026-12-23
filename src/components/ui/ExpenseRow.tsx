import React from 'react';
import type { Expense } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { useFinance } from '../../context/FinanceContext';
import { expenseLogo } from '../../utils/brands';
import { BrandIcon } from './BrandIcon';
import { SwipeRow } from './SwipeRow';
import { TipologiaLabel } from './TipologiaLabel';

/** Riga di un movimento; si tocca per modificarla e si scorre per modificarla o eliminarla. */
export const ExpenseRow: React.FC<{
  expense: Expense;
  category: string;
  note?: string;
  onClick: () => void;
  onDelete: () => void;
}> = ({ expense, category, note, onClick, onDelete }) => {
  const { state } = useFinance();
  const refund = expense.importo < 0;

  return (
    <SwipeRow onEdit={onClick} onDelete={onDelete}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 py-2.5 text-left"
      >
        <BrandIcon
          name={expense.descrizione}
          logo={expenseLogo(expense, state.recurring)}
          category={category}
        />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[1.0625rem] leading-snug font-medium">
            {expense.descrizione || 'Senza descrizione'}
          </span>
          <span className="block text-sm text-[var(--dim)]">
            {note ? `${note}, ${category}` : category}
            {expense.tipologia !== 'ORDINARIA' && (
              <>
                , <TipologiaLabel tipologia={expense.tipologia} />
              </>
            )}
          </span>
        </span>
        <span
          className={`shrink-0 text-[1.0625rem] font-semibold tabular-nums ${
            refund ? 'text-emerald-700 dark:text-emerald-400' : ''
          }`}
        >
          {refund ? `+${formatCurrency(-expense.importo)}` : formatCurrency(expense.importo)}
        </span>
      </button>
    </SwipeRow>
  );
};
