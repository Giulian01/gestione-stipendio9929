import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { categoryLook } from '../utils/categoryStyle';
import { getEffectiveCategory, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDayShort, formatPercent, MONTH_NAMES_IT } from '../utils/formatters';
import { spendSlices } from '../utils/spendRing';
import type { QuickAddEditTarget } from './QuickAddModal';
import { CategoryIcon } from './ui/CategoryIcon';
import { ExpenseRow } from './ui/ExpenseRow';
import { Hint } from './ui/Hint';
import { Ring } from './ui/Ring';
import { RollingAmount } from './ui/RollingAmount';

const HERO_REM = 4.25;
const SHOWN = 5;
const REST_COLOR = '#94a3b8';

/** Quanto è stato speso nel mese e in cosa: toccando uno spicchio si vedono quelle spese. */
export const MonthSpend: React.FC<{
  monthKey: string;
  onEditExpense: (target: QuickAddEditTarget) => void;
}> = ({ monthKey, onEditExpense }) => {
  const { state, timeline, deleteExpense } = useFinance();
  const [chosen, setChosen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const today = toLocalIsoDate(new Date());
  const month = timeline.byKey[monthKey];
  const slices = spendSlices(month?.byCategory ?? {});
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const slice = slices.find((s) => s.id === chosen);
  const monthName = MONTH_NAMES_IT[Number(monthKey.slice(5)) - 1].toLowerCase();

  const choose = (id: string | null) => {
    setChosen(id === chosen ? null : id);
    setAll(false);
  };

  const expenses = slice
    ? (state.months[monthKey]?.uscite ?? [])
        .map((expense) => ({
          expense,
          category: getEffectiveCategory(expense, state.keywordRules),
        }))
        .filter(({ category }) => slice.categories.includes(category))
        .sort((a, b) => (b.expense.data ?? '').localeCompare(a.expense.data ?? ''))
    : [];

  return (
    <section aria-labelledby="month-spend-title" className="sec">
      <h1 id="month-spend-title" className="sr-only">
        Spese di {monthName}
      </h1>
      <Ring
        parts={slices.map((s) => ({
          id: s.id,
          value: s.value,
          color: s.categories.length > 1 ? REST_COLOR : categoryLook(state.categories, s.id).colore,
        }))}
        active={slice?.id ?? null}
        onSelect={choose}
      >
        <div aria-live="polite" className="w-full">
          <RollingAmount value={slice?.value ?? month?.usciteNette ?? 0} maxRem={HERO_REM} center />
          <p className="mx-auto max-w-40 leading-snug text-[var(--dim)] sm:text-lg">
            {slice ? (
              <>
                {slice.label}
                <br />
                {formatPercent((slice.value / total) * 100, 0)} del mese
              </>
            ) : (
              `spesi a ${monthName}`
            )}
          </p>
        </div>
      </Ring>

      {slice ? (
        <div className="mt-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="ttl">{slice.label}</h2>
            <button type="button" onClick={() => choose(null)} className="link min-h-11 shrink-0">
              Tutte le categorie
            </button>
          </div>
          <div className="rows">
            {(all ? expenses : expenses.slice(0, SHOWN)).map(({ expense, category }) => (
              <ExpenseRow
                key={expense.id}
                expense={expense}
                category={category}
                note={formatDayShort(expense.data, today)}
                onClick={() => onEditExpense({ monthKey, expense })}
                onDelete={() => deleteExpense(monthKey, expense.id)}
              />
            ))}
          </div>
          {expenses.length > SHOWN && (
            <button type="button" onClick={() => setAll((v) => !v)} className="link min-h-11">
              {all ? 'Mostra meno' : `Mostra tutte e ${expenses.length}`}
            </button>
          )}
        </div>
      ) : (
        <>
          <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
            {slices.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => choose(s.id)}
                  className="flex min-h-12 w-full items-center gap-3 text-left"
                >
                  {s.categories.length > 1 ? (
                    <span
                      aria-hidden="true"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold text-[#141515]"
                      style={{ backgroundColor: REST_COLOR }}
                    >
                      +{s.categories.length}
                    </span>
                  ) : (
                    <CategoryIcon name={s.id} className="h-9 w-9" />
                  )}
                  <span className="min-w-0 flex-1 leading-tight">{s.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatCurrency(s.value)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {slices.length === 0 ? (
            <p className="hint mt-4 text-center">Ancora nessuna spesa a {monthName}.</p>
          ) : (
            <Hint id="anello" className="mt-2">
              Tocca uno spicchio per vedere quelle spese.
            </Hint>
          )}
        </>
      )}
    </section>
  );
};
