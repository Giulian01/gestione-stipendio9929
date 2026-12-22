import React from 'react';
import { useWidth } from '../../hooks/useWidth';
import { Scrub } from './Scrub';

const EDGE = 6;
const LABELS = 28;

interface TrendLineProps {
  values: number[];
  height: number;
  label: string;
  /** Testo letto per il punto scelto. */
  describe: (index: number) => string;
  /** Punto evidenziato quando il dito non tocca il grafico. */
  rest: number;
  active: number | null;
  onActive: (index: number | null) => void;
  /** Da questo punto in poi la linea è una previsione. */
  forecastFrom?: number;
  ticks: { index: number; label: string }[];
}

/** Una linea sola, senza griglia: il valore si legge passandoci il dito. */
export const TrendLine: React.FC<TrendLineProps> = ({
  values,
  height,
  label,
  describe,
  rest,
  active,
  onActive,
  forecastFrom = values.length - 1,
  ticks,
}) => {
  const { ref, width } = useWidth<HTMLDivElement>();
  const last = Math.max(1, values.length - 1);
  const top = Math.max(...values, 0);
  const bottom = Math.min(...values, 0);
  const x = (i: number) => EDGE + (i / last) * (width - EDGE * 2);
  const y = (v: number) =>
    EDGE + ((top - v) / (top - bottom || 1)) * (height - LABELS - EDGE * 2);
  const path = (from: number, to: number) =>
    values
      .slice(from, to + 1)
      .map((v, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(1)} ${y(v).toFixed(1)}`)
      .join('');
  const shown = active ?? rest;

  return (
    <div ref={ref} className="scrub-box relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="block overflow-visible">
          {bottom < 0 && (
            <line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke="var(--line)" />
          )}
          <g fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d={path(0, forecastFrom)} />
            {forecastFrom < last && <path d={path(forecastFrom, last)} strokeDasharray="1 7" />}
          </g>
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={0} y2={height - LABELS} stroke="var(--ink)" />
          )}
          <circle
            cx={x(shown)}
            cy={y(values[shown] ?? 0)}
            r={6.5}
            fill="var(--accent)"
            stroke="var(--card)"
            strokeWidth={3}
          />
          {ticks.map((t) => (
            <text
              key={t.index}
              x={t.index === 0 ? 0 : t.index === last ? width : x(t.index)}
              y={height - 4}
              textAnchor={t.index === 0 ? 'start' : t.index === last ? 'end' : 'middle'}
              fontSize={14}
              fill="var(--dim)"
            >
              {t.label}
            </text>
          ))}
        </svg>
      )}
      <Scrub
        count={values.length}
        value={shown}
        label={label}
        valueText={describe(shown)}
        toIndex={(f) => Math.round(((f * width - EDGE) / (width - EDGE * 2)) * last)}
        onMove={onActive}
        onRelease={() => onActive(null)}
      />
    </div>
  );
};
