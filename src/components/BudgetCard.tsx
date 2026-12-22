import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { averageSpent, BUDGET_TEXT_CLASS, computeBudgets,
} from '../utils/budgets';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency,
} from '../utils/formatters';
import { Hint } from './ui/Hint';
import { Meter } from './ui/Meter';
import { ModalDialog } from './ui/ModalDialog';

export const BudgetCard: React.FC = () => {
  const { state, timeline } = useFinance();
  const [editing, setEditing] = useState(false);
  const monthKey = getCurrentMonthKey();
  const budgets = computeBudgets(state.categories, timeline.byKey[monthKey]);

  return (
    <section
      aria-labelledby="budget-title"
      className="sec"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="budget-title" className="ttl">
          Budget
        </h2>
        <button type="button" onClick={() => setEditing(true)} className="link min-h-11">
          {budgets.length > 0 ? 'Modifica' : 'Imposta'}
        </button>
      </div>

      {budgets.length === 0 ? (
        <Hint id="budget" className="mt-1">
          Scegli quanto vuoi spendere al mese per categoria: l&apos;app ti avvisa quando ti avvicini al
          limite.
        </Hint>
      ) : (
        <ul className="mt-2 space-y-5">
          {budgets.map((b) => (
            <li key={b.category.id}>
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate">{b.category.nome}</span>
                <span className={`shrink-0 text-sm tabular-nums ${BUDGET_TEXT_CLASS[b.level]}`}>
                  {b.level === 'superato'
                    ? `superato di ${formatCurrency(-b.resta)}`
                    : `restano ${formatCurrency(b.resta)}`}
                </span>
              </div>
              <Meter
                label={`Budget ${b.category.nome}`}
                percent={b.uso * 100}
                over={b.level === 'superato'}
              />
            </li>
          ))}
        </ul>
      )}

      <ModalDialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Budget mensili"
        subtitle="Lascia vuote le categorie senza limite."
      >
        <BudgetForm monthKey={monthKey} onDone={() => setEditing(false)} />
      </ModalDialog>
    </section>
  );
};

const BudgetForm: React.FC<{ monthKey: string; onDone: () => void }> = ({ monthKey, onDone }) => {
  const { state, timeline, setCategoryBudgets } = useFinance();
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      state.categories.map((c) => [c.id, c.budgetMensile ? formatAmountInput(c.budgetMensile) : ''])
    )
  );
  const pastMonths = timeline.orderedMonths.filter((m) => m.monthKey < monthKey).slice(-6);
  const valueOf = (text = '') => (text.trim() === '' ? 0 : parseAmount(text));
  const invalid = (text?: string) => !(valueOf(text) >= 0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (Object.values(drafts).some(invalid)) return;
        setCategoryBudgets(
          Object.fromEntries(Object.entries(drafts).map(([id, text]) => [id, valueOf(text)]))
        );
        onDone();
      }}
      className="space-y-3"
    >
      {state.categories.map((c) => (
        <label key={c.id} className="flex items-center justify-between gap-3">
          <span className="min-w-0">
            {c.nome}
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
              Media recente {formatCurrency(averageSpent(pastMonths, c.nome))}
            </span>
          </span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={`Budget mensile ${c.nome} (€)`}
            aria-invalid={invalid(drafts[c.id])}
            placeholder="nessuno"
            value={drafts[c.id] ?? ''}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
            className="field w-28 shrink-0 text-right tabular-nums aria-invalid:border-rose-500"
          />
        </label>
      ))}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={Object.values(drafts).some(invalid)}
          className="btn"
        >
          Salva budget
        </button>
      </div>
    </form>
  );
};
