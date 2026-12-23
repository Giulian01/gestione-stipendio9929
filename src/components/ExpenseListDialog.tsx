import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { filterExpenses, type ExpenseFilter } from '../utils/expenseFilter';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDayShort, formatMonthLabel } from '../utils/formatters';
import type { QuickAddEditTarget } from './QuickAddModal';
import { ExpenseRow } from './ui/ExpenseRow';
import { ModalDialog } from './ui/ModalDialog';

/** Le spese che formano una cifra delle analisi; si toccano per modificarle. */
export const ExpenseListDialog: React.FC<{
  filter: ExpenseFilter;
  onClose: () => void;
  onEditExpense: (target: QuickAddEditTarget) => void;
}> = ({ filter, onClose, onEditExpense }) => {
  const { state, deleteExpense, pendingUndo, undoDelete } = useFinance();
  const groups = useMemo(() => filterExpenses(state, filter), [state, filter]);
  const today = toLocalIsoDate(new Date());
  const count = groups.reduce((sum, g) => sum + g.rows.length, 0);
  const total = groups.reduce((sum, g) => sum + g.total, 0);
  const singleMonth = filter.monthKeys.length === 1;
  const years = [...new Set(filter.monthKeys.map((key) => key.slice(0, 4)))];
  const period = singleMonth ? formatMonthLabel(filter.monthKeys[0]) : years.join(', ');

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={filter.title}
      subtitle={`${period}: ${count === 1 ? '1 spesa' : `${count} spese`}, ${formatCurrency(total)}`}
    >
      {count === 0 && <p className="hint py-6 text-center">Nessuna spesa da mostrare.</p>}
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.monthKey}>
            {!singleMonth && (
              <h2 className="hint flex justify-between border-b border-[var(--line)] pb-1.5">
                <span>{formatMonthLabel(group.monthKey)}</span>
                <span className="tabular-nums">{formatCurrency(group.total)}</span>
              </h2>
            )}
            <div className="rows">
              {group.rows.map(({ expense, category }) => (
                <ExpenseRow
                  key={expense.id}
                  expense={expense}
                  category={category}
                  note={formatDayShort(expense.data, today)}
                  onClick={() => onEditExpense({ monthKey: group.monthKey, expense })}
                  onDelete={() => deleteExpense(group.monthKey, expense.id)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      {/* L'avviso dell'app resta sotto la finestra e non si può toccare */}
      {pendingUndo && (
        <div
          role="status"
          className="sticky bottom-0 mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--ink)] px-4 py-1.5 text-[var(--bg)]"
        >
          <span className="min-w-0 truncate">{pendingUndo.label}</span>
          <button
            type="button"
            onClick={undoDelete}
            className="min-h-11 shrink-0 font-semibold underline underline-offset-4"
          >
            Annulla
          </button>
        </div>
      )}
    </ModalDialog>
  );
};
