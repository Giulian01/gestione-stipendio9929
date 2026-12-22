import React from 'react';
import type { Expense } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { CategoryIcon } from './CategoryIcon';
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
  const refund = expense.importo < 0;

  return (
    <SwipeRow onEdit={onClick} onDelete={onDelete}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 py-2.5 text-left"
      >
        <CategoryIcon name={category} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.0625rem] font-medium">
            {expense.descrizione || 'Senza descrizione'}
          </span>
          <span className="flex gap-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="truncate after:content-[','] last:after:content-none">{note ? `${note}, ${category}` : category}</span>
            {expense.tipologia !== 'ORDINARIA' && (
              <TipologiaLabel tipologia={expense.tipologia} />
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
