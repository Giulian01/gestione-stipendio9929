import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { useWidth } from '../hooks/useWidth';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel, MONTH_NAMES_IT } from '../utils/formatters';
import { monthPace } from '../utils/spendPatterns';
import { Scrub } from './ui/Scrub';

const HEIGHT = 210;
const LABELS = 28;
const EDGE = 7;

/** Quanto si è speso dal primo del mese, giorno per giorno, contro il mese o la media di confronto. */
export const MonthPaceChart: React.FC<{
  monthKey: string;
  referenceKeys: string[];
  isAverage: boolean;
}> = ({ monthKey, referenceKeys, isAverage }) => {
  const { state } = useFinance();
  const { ref, width } = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const today = toLocalIsoDate(new Date());
  const pace = useMemo(
    () => monthPace(state, monthKey, referenceKeys, today),
    [state, monthKey, referenceKeys, today],
  );
  if (!pace) return null;

  const { current, usual, days } = pace;
  const monthName = MONTH_NAMES_IT[Number(monthKey.slice(5)) - 1].toLowerCase();
  const usualName = isAverage ? 'Di solito' : formatMonthLabel(referenceKeys[0] ?? '');
  const lastDay = current.length - 1;
  const shown = active ?? lastDay;
  const spent = current[Math.min(shown, lastDay)];
  const difference = usual ? current[lastDay] - usual[lastDay] : 0;
  const running = current.length < days;

  const top = Math.max(1, ...current, ...(usual ?? []));
  const bottom = Math.min(0, ...current, ...(usual ?? []));
  const plot = HEIGHT - LABELS;
  const x = (i: number) => EDGE + (i / (days - 1)) * (width - EDGE * 2);
  const y = (v: number) => EDGE + ((top - v) / (top - bottom)) * (plot - EDGE * 2);
  const line = (values: number[]) =>
    values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const base = y(0).toFixed(1);

  const readings = [
    {
      label: `${monthName[0].toUpperCase()}${monthName.slice(1)}`,
      color: 'var(--accent)',
      value: shown > lastDay ? 'non ancora' : formatCurrency(spent),
    },
    ...(usual
      ? [{ label: usualName, color: 'var(--dim)', value: formatCurrency(usual[shown]) }]
      : []),
  ];

  return (
    <div className="mt-8">
      <h3 className="text-lg font-medium">Stai spendendo più del solito?</h3>
      {usual && (
        <p className="mt-1">
          {running ? `Al ${lastDay + 1} ${monthName}` : `A fine ${monthName}`}{' '}
          {Math.abs(difference) < 0.5 ? (
            'sei in pari con '
          ) : (
            <>
              {running ? 'sei' : 'eri'} <strong>{formatCurrency(Math.abs(difference))}</strong>{' '}
              {difference > 0 ? 'sopra' : 'sotto'}{' '}
            </>
          )}
          {isAverage ? 'la media degli altri mesi' : usualName.toLowerCase()}
          {running && ' allo stesso giorno'}.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <span className="font-semibold tabular-nums">
          {shown === 0 ? 'Il primo giorno' : `Dall’1 al ${shown + 1}`}
        </span>
        {readings.map((r) => (
          <span key={r.label} className="inline-flex items-center gap-2 tabular-nums">
            <span
              aria-hidden="true"
              className="h-1 w-5 rounded-full"
              style={{ backgroundColor: r.color }}
            />
            <span className="text-[var(--dim)]">{r.label}</span> {r.value}
          </span>
        ))}
      </div>

      <div ref={ref} className="scrub-box relative mt-3" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
            <line x1={0} x2={width} y1={base} y2={base} stroke="var(--line)" />
            <path
              d={`${line(current)}L${x(lastDay).toFixed(1)} ${base}L${x(0).toFixed(1)} ${base}Z`}
              fill="var(--accent)"
              opacity={0.14}
            />
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {usual && <path d={line(usual)} stroke="var(--dim)" strokeWidth={2} />}
              <path d={line(current)} stroke="var(--accent)" strokeWidth={3} />
            </g>
            {active !== null && (
              <line x1={x(active)} x2={x(active)} y1={0} y2={plot} stroke="var(--ink)" />
            )}
            {usual && active !== null && (
              <circle cx={x(shown)} cy={y(usual[shown])} r={5.5} fill="var(--dim)" stroke="var(--card)" strokeWidth={2} />
            )}
            {shown <= lastDay && (
              <circle cx={x(shown)} cy={y(spent)} r={6.5} fill="var(--accent)" stroke="var(--card)" strokeWidth={3} />
            )}
            {[0, 9, 19, days - 1].map((i) => (
              <text
                key={i}
                x={i === 0 ? 0 : i === days - 1 ? width : x(i)}
                y={HEIGHT - 5}
                textAnchor={i === 0 ? 'start' : i === days - 1 ? 'end' : 'middle'}
                fontSize={14}
                fill="var(--dim)"
              >
                {i + 1}
              </text>
            ))}
          </svg>
        )}
        <Scrub
          count={days}
          value={shown}
          label={`Speso a ${monthName} giorno per giorno`}
          valueText={`Giorno ${shown + 1}: ${readings.map((r) => `${r.label} ${r.value}`).join(', ')}`}
          toIndex={(f) => Math.round(((f * width - EDGE) / (width - EDGE * 2)) * (days - 1))}
          onMove={setActive}
          onRelease={() => setActive(null)}
        />
      </div>
      {pace.differsFromMonth && (
        <p className="hint mt-2">
          Qui conta il giorno della spesa: alcune di {monthName} hanno una data di un altro mese, o
          nessuna, quindi il totale può essere diverso dalle uscite.
        </p>
      )}
    </div>
  );
};
