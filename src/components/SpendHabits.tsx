import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { ComputedMonth } from '../types/finance';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatPercent, formatWholeCurrency } from '../utils/formatters';
import { MAX_HABIT_AMOUNT, spendingBySize, weekdaySpending, type SizeBand } from '../utils/spendPatterns';
import { Bars } from './ui/Bars';

const WEEKDAYS = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
const COUNT_COLOR = '#94a3b8';
/** Fino a questa cifra una spesa si considera piccola. */
const SMALL = 10;

function bandLabel({ from, upTo }: SizeBand): string {
  if (upTo === null) return `Oltre ${from} €`;
  return from === 0 ? `Fino a ${upTo} €` : `Da ${from} a ${upTo} €`;
}

/** Quando si spende e se pesano di più le spese piccole o le grandi. */
export const SpendHabits: React.FC<{ months: ComputedMonth[]; year: number }> = ({
  months,
  year,
}) => {
  const { state } = useFinance();
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const today = toLocalIsoDate(new Date());
  const days = useMemo(() => weekdaySpending(state, year, today), [state, year, today]);
  const bands = useMemo(
    () => spendingBySize(state, months.map((m) => m.monthKey)),
    [state, months],
  );
  if (!days && !bands) return null;

  const topDay = days?.reduce((a, b) => (b.average > a.average ? b : a));
  const day = days && topDay ? days[chosenDay ?? topDay.weekday] : null;
  const small = (bands ?? []).filter((b) => b.upTo !== null && b.upTo <= SMALL);
  const smallCount = small.reduce((sum, b) => sum + b.countPercent, 0);
  const smallTotal = small.reduce((sum, b) => sum + b.totalPercent, 0);

  return (
    <section
      aria-label="Abitudini di spesa"
      className="sec grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2"
    >
      {days && topDay && day && (
        <div>
          <h2 className="ttl">In che giorni spendi di più</h2>
          <p className="mt-1">
            Il giorno più caro è <strong>{WEEKDAYS[topDay.weekday]}</strong>, in media{' '}
            {formatCurrency(topDay.average)}.
          </p>
          <div className="mt-4">
            <Bars
              items={days.map((d) => ({
                key: String(d.weekday),
                value: d.average,
                label: WEEKDAYS[d.weekday].slice(0, 3),
                caption: formatWholeCurrency(d.average),
              }))}
              height={200}
              label="Scegli un giorno della settimana"
              describe={(i) => `${WEEKDAYS[i]}, in media ${formatCurrency(days[i].average)}`}
              selected={day.weekday}
              onSelect={setChosenDay}
            />
          </div>
          <p className="mt-3 min-h-12 lg:min-h-0 tabular-nums" aria-live="polite">
            <span className="font-semibold capitalize">{WEEKDAYS[day.weekday]}</span>:{' '}
            {day.count === 1 ? '1 spesa' : `${day.count} spese`} nell&apos;anno
            {day.biggest && (
              <>
                , la più grande {day.biggest.descrizione || 'senza descrizione'} da{' '}
                {formatCurrency(day.biggest.importo)}
              </>
            )}
            .
          </p>
          <p className="hint mt-1">Senza spese fisse, investimenti e spese oltre {MAX_HABIT_AMOUNT} €.</p>
        </div>
      )}

      {bands && (
        <div>
          <h2 className="ttl">Pesano di più le spese piccole o le grandi?</h2>
          <p className="mt-1">
            Quelle fino a {SMALL} € sono il <strong>{formatPercent(smallCount, 0)}</strong> delle
            spese e il <strong>{formatPercent(smallTotal, 0)}</strong> dei soldi.
          </p>
          <div className="mt-4 flex gap-5 text-[var(--dim)]">
            {[
              ['Quante sono', COUNT_COLOR],
              ['Quanto pesano', 'var(--accent)'],
            ].map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded"
                  style={{ backgroundColor: color }}
                />
                {label}
              </span>
            ))}
          </div>
          <ul className="mt-4 space-y-4 tabular-nums">
            {bands.map((band) => (
              <li key={band.from}>
                <div className="flex justify-between gap-4">
                  <span className="font-semibold">{bandLabel(band)}</span>
                  <span>
                    <span className="text-[var(--dim)]">
                      {band.count === 1 ? '1 spesa' : `${band.count} spese`},
                    </span>{' '}
                    {formatCurrency(band.total)}
                  </span>
                </div>
                <div className="mt-1.5 space-y-0.5" aria-hidden="true">
                  {[
                    [band.countPercent, COUNT_COLOR],
                    [band.totalPercent, 'var(--accent)'],
                  ].map(([percent, color]) => (
                    <div
                      key={color}
                      className="h-2 rounded-r transition-[width] duration-500"
                      style={{ width: `${percent}%`, backgroundColor: String(color) }}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="hint mt-3">Senza spese fisse, investimenti e rimborsi.</p>
        </div>
      )}
    </section>
  );
};
