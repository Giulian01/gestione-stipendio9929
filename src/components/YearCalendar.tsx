import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDayMonth, MONTH_SHORT_IT } from '../utils/formatters';
import { shadeLimits, shadeOf, yearDays } from '../utils/yearDays';
import type { QuickAddEditTarget } from './QuickAddModal';
import { ExpenseRow } from './ui/ExpenseRow';

const SHADES = [
  'var(--track)',
  ...[30, 52, 76, 100].map((p) => `color-mix(in oklab, var(--accent) ${p}%, var(--card))`),
];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const ARROW =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--well)] disabled:opacity-30';

/** Tutti i giorni dell'anno, un mese per riga: più è pieno il colore, più si è speso. */
export const YearCalendar: React.FC<{
  year: number;
  onEditExpense: (target: QuickAddEditTarget) => void;
}> = ({ year, onEditExpense }) => {
  const { state, deleteExpense } = useFinance();
  const [chosen, setChosen] = useState<string | null>(null);
  const today = toLocalIsoDate(new Date());
  const days = useMemo(() => yearDays(state, year, today), [state, year, today]);
  const limits = useMemo(() => shadeLimits(days), [days]);
  const dates = [...days.keys()].sort();
  if (dates.length === 0) return null;

  const top = dates.reduce((a, b) => (days.get(b)!.total > days.get(a)!.total ? b : a));
  const day = chosen === null ? null : days.get(chosen);
  const before = dates.filter((d) => chosen !== null && d < chosen).at(-1);
  const after = dates.find((d) => chosen !== null && d > chosen);

  return (
    <section aria-labelledby="year-days-title" className="sec">
      <h2 id="year-days-title" className="ttl">
        I giorni del {year}
      </h2>
      <p className="mt-1">
        Il più caro è stato il{' '}
        <button type="button" onClick={() => setChosen(top)} className="link min-h-0!">
          {formatDayMonth(top)}
        </button>
        , con {formatCurrency(days.get(top)!.total)}.
      </p>

      {/* Il dito sceglie qui; con la tastiera si usano le frecce sotto */}
      <div
        aria-hidden="true"
        className="mt-4 cursor-pointer"
        onClick={(e) => {
          const date = (e.target as HTMLElement).dataset.date;
          if (date) setChosen(date === chosen ? null : date);
        }}
      >
        {MONTH_SHORT_IT.map((name, m) => (
          <div
            key={name}
            className="grid grid-cols-[2.25rem_repeat(31,minmax(0,1fr))] items-center"
          >
            <span className="text-sm text-[var(--dim)]">{name.toLowerCase()}</span>
            {DAYS.filter((d) => d <= new Date(year, m + 1, 0).getDate()).map((d) => {
              const date = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const future = date > today;
              return (
                <span
                  key={d}
                  data-date={future ? undefined : date}
                  className={`h-6 rounded-[4px] border border-transparent bg-clip-padding lg:h-7 lg:rounded-md lg:border-2 ${
                    date === chosen ? 'outline-2 -outline-offset-1 outline-[var(--ink)]' : ''
                  }`}
                  style={{
                    backgroundColor: SHADES[shadeOf(days.get(date)?.total ?? 0, limits)],
                    opacity: future ? 0.35 : 1,
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>

      {chosen === null ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="hint">Tocca un giorno per vedere cosa hai comprato.</p>
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center gap-1 text-sm text-[var(--dim)]"
          >
            0 €
            {SHADES.map((color) => (
              <span
                key={color}
                className="h-3.5 w-3.5 rounded-[4px]"
                style={{ backgroundColor: color }}
              />
            ))}
            {formatCurrency(days.get(top)!.total).replace(/,\d\d/, '')}
          </span>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Giorno di spesa precedente"
              disabled={!before}
              onClick={() => setChosen(before!)}
              className={ARROW}
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <h3 className="min-w-0 flex-1 text-center" aria-live="polite">
              <span className="block font-semibold">{formatDayMonth(chosen)}</span>
              <span className="hint block tabular-nums">
                {day ? formatCurrency(day.total) : 'niente spese'}
              </span>
            </h3>
            <button
              type="button"
              aria-label="Giorno di spesa successivo"
              disabled={!after}
              onClick={() => setChosen(after!)}
              className={ARROW}
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          <div className="rows mt-2">
            {day?.rows.map(({ monthKey, expense, category }) => (
              <ExpenseRow
                key={expense.id}
                expense={expense}
                category={category}
                onClick={() => onEditExpense({ monthKey, expense })}
                onDelete={() => deleteExpense(monthKey, expense.id)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
