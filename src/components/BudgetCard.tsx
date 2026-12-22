import React, { useState } from 'react';
import { Edit2, Gauge } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { averageSpent, BUDGET_TEXT_CLASS, computeBudgets, type BudgetLevel } from '../utils/budgets';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel } from '../utils/formatters';
import { CategoryBadge } from './ui/CategoryBadge';
import { ModalDialog } from './ui/ModalDialog';

const BAR_CLASS: Record<BudgetLevel, string> = {
  ok: 'bg-emerald-500',
  vicino: 'bg-amber-500',
  superato: 'bg-rose-500',
};

export const BudgetCard: React.FC = () => {
  const { state, timeline } = useFinance();
  const [editing, setEditing] = useState(false);
  const monthKey = getCurrentMonthKey();
  const budgets = computeBudgets(state.categories, timeline.byKey[monthKey]);

  return (
    <section
      aria-labelledby="budget-title"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget-title" className="flex items-center gap-1.5 text-base font-semibold">
          <Gauge className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          Budget di {formatMonthLabel(monthKey)}
        </h2>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
          {budgets.length > 0 ? 'Modifica' : 'Imposta'}
        </button>
      </div>

      {budgets.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Scegli quanto vuoi spendere al mese per categoria: l&apos;app ti avvisa quando ti avvicini al
          limite.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
          {budgets.map((b) => (
            <li key={b.category.id}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <CategoryBadge categoryName={b.category.nome} categories={state.categories} compact />
                <span className="tabular-nums">
                  <strong>{formatCurrency(b.speso)}</strong> di {formatCurrency(b.budget)}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`Budget ${b.category.nome}`}
                aria-valuenow={Math.round(b.uso * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <div
                  className={`h-full rounded-full ${BAR_CLASS[b.level]}`}
                  style={{ width: `${Math.min(100, b.uso * 100)}%` }}
                />
              </div>
              <p className={`mt-1 text-xs font-medium tabular-nums ${BUDGET_TEXT_CLASS[b.level]}`}>
                {b.level === 'superato'
                  ? `Superato di ${formatCurrency(-b.resta)}`
                  : `Restano ${formatCurrency(b.resta)}`}
              </p>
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
            <CategoryBadge categoryName={c.nome} categories={state.categories} />
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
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
            className="w-28 shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-right text-sm font-semibold tabular-nums aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
      ))}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={Object.values(drafts).some(invalid)}
          className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50"
        >
          Salva budget
        </button>
      </div>
    </form>
  );
};
