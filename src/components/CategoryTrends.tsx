import React, { useRef, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { ComputedMonth } from '../types/finance';
import { categoryLook } from '../utils/categoryStyle';
import type { ExpenseFilter } from '../utils/expenseFilter';
import { getCurrentMonthKey } from '../utils/financeEngine';
import {
  formatCurrency,
  formatMonthLabel,
  formatWholeCurrency,
  MONTH_NAMES_IT,
  MONTH_SHORT_IT,
} from '../utils/formatters';
import { hasMovements } from '../utils/monthComparison';
import { isOpen } from '../utils/yearReview';
import { Bars } from './ui/Bars';
import { CategoryIcon } from './ui/CategoryIcon';

const SHOWN = 6;

/** Una categoria in grande e tutte le altre in piccolo: si tocca quella da guardare. */
export const CategoryTrends: React.FC<{
  months: ComputedMonth[];
  onShowExpenses: (filter: ExpenseFilter) => void;
}> = ({ months, onShowExpenses }) => {
  const { state } = useFinance();
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [chosenMonth, setChosenMonth] = useState<number | null>(null);
  const chart = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const currentMonthKey = getCurrentMonthKey();

  const shown = months.filter(hasMovements);
  const closed = shown.filter((m) => !isOpen(state, m, currentMonthKey));
  const names = [...new Set(shown.flatMap((m) => Object.keys(m.byCategory)))];
  const categories = names
    .map((name) => ({
      name,
      color: categoryLook(state.categories, name).colore,
      values: shown.map((m) => m.byCategory[name] ?? 0),
      total: shown.reduce((sum, m) => sum + (m.byCategory[name] ?? 0), 0),
      average:
        closed.length > 0
          ? closed.reduce((sum, m) => sum + (m.byCategory[name] ?? 0), 0) / closed.length
          : null,
    }))
    .filter((c) => c.total !== 0)
    .sort((a, b) => b.total - a.total);
  // Con un mese solo non c'è ancora un andamento
  if (shown.length < 2 || categories.length === 0) return null;

  const lastClosed = closed.at(-1);
  const before = closed.slice(0, -1);
  /** Ultimo mese chiuso contro la media di quelli prima. */
  const change = (name: string) =>
    lastClosed && before.length > 0
      ? (lastClosed.byCategory[name] ?? 0) -
        before.reduce((sum, m) => sum + (m.byCategory[name] ?? 0), 0) / before.length
      : 0;
  // Si apre su quella cambiata di più: è la più utile da guardare
  const mostChanged = categories.reduce((a, b) =>
    Math.abs(change(b.name)) > Math.abs(change(a.name)) ? b : a,
  );
  const category = categories.find((c) => c.name === chosenName) ?? mostChanged;
  const difference = change(category.name);
  const lastName = lastClosed ? MONTH_NAMES_IT[lastClosed.month - 1].toLowerCase() : '';

  return (
    <div className="mt-4">
      <div ref={chart} className="flex scroll-mt-20 items-center gap-3">
        <CategoryIcon name={category.name} />
        <div className="min-w-0">
          <h3 className="leading-tight font-semibold">{category.name}</h3>
          {category.average !== null && (
            <p className="hint tabular-nums">
              {formatCurrency(category.average)} in media nei mesi chiusi, la linea tratteggiata
            </p>
          )}
        </div>
      </div>
      {before.length > 0 && (
        <p className="mt-3">
          {Math.abs(difference) < 0.5 ? (
            `A ${lastName} hai speso come nei mesi prima.`
          ) : (
            <>
              A {lastName} hai speso <strong>{formatCurrency(Math.abs(difference))}</strong> in{' '}
              {difference > 0 ? 'più' : 'meno'} rispetto alla media dei mesi prima.
            </>
          )}
        </p>
      )}
      <div className="mt-3">
        <Bars
          items={category.values.map((value, i) => ({
            key: shown[i].monthKey,
            value,
            label: MONTH_SHORT_IT[shown[i].month - 1].toLowerCase(),
          }))}
          height={190}
          color={category.color}
          label={`${category.name}: scegli un mese`}
          describe={(i) =>
            `${formatMonthLabel(shown[i].monthKey)}, ${formatCurrency(category.values[i])}`
          }
          selected={chosenMonth}
          onSelect={setChosenMonth}
          average={category.average ?? undefined}
        />
      </div>
      <p className="mt-2 min-h-6 tabular-nums" aria-live="polite">
        {chosenMonth === null ? (
          <span className="hint">Tocca un mese per la cifra esatta.</span>
        ) : (
          <>
            {formatMonthLabel(shown[chosenMonth].monthKey)}:{' '}
            <strong>{formatCurrency(category.values[chosenMonth])}</strong>
          </>
        )}
      </p>
      <button
        type="button"
        onClick={() =>
          onShowExpenses({
            title: category.name,
            monthKeys:
              chosenMonth === null
                ? shown.map((m) => m.monthKey)
                : [shown[chosenMonth].monthKey],
            categoria: category.name,
          })
        }
        className="btn-2"
      >
        {chosenMonth === null
          ? 'Vedi tutte le spese'
          : `Vedi le spese di ${MONTH_NAMES_IT[shown[chosenMonth].month - 1].toLowerCase()}`}
      </button>

      <ul className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3">
        {(all ? categories : categories.slice(0, SHOWN)).map((c) => {
          const top = Math.max(1, ...c.values);
          return (
            <li key={c.name} className="grid">
              <button
                type="button"
                aria-pressed={c.name === category.name}
                onClick={() => {
                  setChosenName(c.name);
                  // Sul telefono il grafico può essere uscito dallo schermo
                  chart.current?.scrollIntoView({ block: 'nearest' });
                }}
                className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border-2 border-transparent bg-[var(--well)] p-3 text-left aria-pressed:border-[var(--accent)]"
              >
                <span className="text-sm leading-tight font-medium">{c.name}</span>
                <span className="block w-full">
                  <span aria-hidden="true" className="flex h-12 items-end gap-0.5">
                    {c.values.map((value, i) => (
                      <span
                        key={shown[i].monthKey}
                        className="max-w-9 flex-1 rounded-t-[3px]"
                        style={{
                          height: value > 0 ? `max(3px, ${(value / top) * 100}%)` : 0,
                          backgroundColor: c.color,
                        }}
                      />
                    ))}
                  </span>
                  <span className="mt-2 block font-semibold tabular-nums">
                    {formatWholeCurrency(c.total)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {categories.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="link min-h-11">
          {all ? 'Mostra meno' : `Mostra tutte e ${categories.length}`}
        </button>
      )}
    </div>
  );
};
