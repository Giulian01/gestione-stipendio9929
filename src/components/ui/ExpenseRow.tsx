import React from 'react';
import type { CategoryDef, Expense } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { SwipeRow } from './SwipeRow';
import { CategoryIcon, TipologiaBadge } from './CategoryBadge';

/** Riga di un movimento; si tocca per modificarla e si scorre per modificarla o eliminarla. */
export const ExpenseRow: React.FC<{
  expense: Expense;
  category: string;
  categories: CategoryDef[];
  note?: string;
  onClick: () => void;
  onDelete: () => void;
}> = ({ expense, category, categories, note, onClick, onDelete }) => {
  const def = categories.find((c) => c.nome === category);
  const color = def?.colore ?? '#64748b';
  const refund = expense.importo < 0;

  return (
    <SwipeRow onEdit={onClick} onDelete={onDelete}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-100 active:bg-slate-100 dark:hover:bg-slate-800/60 dark:active:bg-slate-800/60"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <CategoryIcon iconName={def?.icona} className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {expense.descrizione || (
              <span className="font-normal italic text-slate-500 dark:text-slate-400">
                Senza descrizione
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{note ? `${note} · ${category}` : category}</span>
            {expense.tipologia !== 'ORDINARIA' && <TipologiaBadge tipologia={expense.tipologia} />}
          </span>
        </span>
        <span
          className={`shrink-0 text-sm font-bold tabular-nums ${
            refund ? 'text-emerald-700 dark:text-emerald-400' : ''
          }`}
        >
          {refund ? `+${formatCurrency(-expense.importo)}` : formatCurrency(expense.importo)}
        </span>
      </button>
    </SwipeRow>
  );
};
