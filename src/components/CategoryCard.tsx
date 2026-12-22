import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { averageSpent, budgetStatus, BUDGET_TEXT_CLASS, type BudgetStatus } from '../utils/budgets';
import { formatCurrency, formatPercent, MONTH_NAMES_IT } from '../utils/formatters';
import { CategoryIcon } from './ui/CategoryIcon';
import { CategoryMeter } from './ui/CategoryMeter';
import { Hint } from './ui/Hint';
import { ModalDialog } from './ui/ModalDialog';

const SHOWN = 6;

/**
 * Le categorie del mese: quelle con un budget dicono quanto resta, le altre quanto pesano.
 * In Home bastano i budget, perché le categorie sono già nell'anello.
 */
export const CategoryCard: React.FC<{ monthKey: string; onlyBudgets?: boolean }> = ({
  monthKey,
  onlyBudgets = false,
}) => {
  const { state, timeline } = useFinance();
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const month = timeline.byKey[monthKey];
  const total = Object.values(month?.byCategory ?? {}).reduce((sum, v) => sum + Math.max(0, v), 0);

  const names = new Set([
    ...state.categories.filter((c) => c.budgetMensile).map((c) => c.nome),
    ...Object.keys(month?.byCategory ?? {}),
  ]);
  const rows = [...names]
    .map((name) => {
      const speso = month?.byCategory[name] ?? 0;
      const category = state.categories.find((c) => c.nome === name);
      return { name, speso, budget: category ? budgetStatus(category, speso) : null };
    })
    .filter((r) => r.budget || (!onlyBudgets && r.speso > 0))
    .sort(
      (a, b) =>
        Number(Boolean(b.budget)) - Number(Boolean(a.budget)) ||
        (a.budget && b.budget ? b.budget.uso - a.budget.uso : b.speso - a.speso),
    );
  const hasBudgets = rows.some((r) => r.budget);
  const monthName = MONTH_NAMES_IT[Number(monthKey.slice(5)) - 1].toLowerCase();

  return (
    <section aria-labelledby="categories-title" className="sec">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="categories-title" className="ttl">
          {hasBudgets || onlyBudgets
            ? `Budget di ${monthName}`
            : `Dove vanno i soldi a ${monthName}`}
        </h2>
        <button type="button" onClick={() => setEditing(true)} className="link min-h-11 shrink-0">
          {hasBudgets ? 'Modifica' : 'Imposta i budget'}
        </button>
      </div>
      {!hasBudgets && (
        <Hint id="budget" className="mb-2">
          Scegli quanto vuoi spendere al mese per categoria: l&apos;app ti avvisa quando ti avvicini
          al limite.
        </Hint>
      )}
      {rows.length === 0 && !onlyBudgets && <p className="hint">Ancora nessuna spesa.</p>}

      <ul className="mt-2 space-y-4">
        {(all ? rows : rows.slice(0, SHOWN)).map(({ name, speso, budget }) => (
          <CategoryMeter
            key={name}
            name={name}
            label={budget ? `Budget ${name}` : `${name}, parte delle uscite`}
            percent={budget ? budget.uso * 100 : (speso / total) * 100}
            over={budget?.level === 'superato'}
            amount={<span className="font-semibold">{formatCurrency(speso)}</span>}
          >
            {budget ? (
              <BudgetText budget={budget} />
            ) : (
              <span className="text-[var(--dim)]">
                {formatPercent((speso / total) * 100, 0)} delle uscite
              </span>
            )}
          </CategoryMeter>
        ))}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="link mt-2 min-h-11">
          {all ? 'Mostra meno' : `Mostra le altre ${rows.length - SHOWN}`}
        </button>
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

const BudgetText: React.FC<{ budget: BudgetStatus }> = ({ budget }) => (
  <span className={`tabular-nums ${BUDGET_TEXT_CLASS[budget.level]}`}>
    {budget.level === 'superato'
      ? `superato di ${formatCurrency(-budget.resta)}`
      : `restano ${formatCurrency(budget.resta)}`}
    <span className="text-[var(--dim)]"> su {formatCurrency(budget.budget)}</span>
  </span>
);

const BudgetForm: React.FC<{ monthKey: string; onDone: () => void }> = ({ monthKey, onDone }) => {
  const { state, timeline, setCategoryBudgets } = useFinance();
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      state.categories.map((c) => [
        c.id,
        c.budgetMensile ? formatAmountInput(c.budgetMensile) : '',
      ]),
    ),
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
          Object.fromEntries(Object.entries(drafts).map(([id, text]) => [id, valueOf(text)])),
        );
        onDone();
      }}
      className="space-y-3"
    >
      {state.categories.map((c) => (
        <label key={c.id} className="flex items-center justify-between gap-3">
          <CategoryIcon name={c.nome} />
          <span className="min-w-0 flex-1">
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
            className="field w-28 shrink-0 text-right tabular-nums"
          />
        </label>
      ))}
      <div className="flex justify-end pt-2">
        <button type="submit" disabled={Object.values(drafts).some(invalid)} className="btn">
          Salva budget
        </button>
      </div>
    </form>
  );
};
