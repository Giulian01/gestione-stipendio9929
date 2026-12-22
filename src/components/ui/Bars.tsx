import React from 'react';
import { useWidth } from '../../hooks/useWidth';
import { Scrub } from './Scrub';

const LABELS = 28;

interface BarsProps {
  items: { key: string; value: number; label?: string }[];
  height: number;
  label: string;
  describe: (index: number) => string;
  selected: number | null;
  onSelect: (index: number) => void;
  /** Valore di riferimento, disegnato come linea tratteggiata. */
  average?: number;
}

/** Poche barre sottili, senza griglia né legenda: si tocca quella che interessa. */
export const Bars: React.FC<BarsProps> = ({
  items,
  height,
  label,
  describe,
  selected,
  onSelect,
  average,
}) => {
  const { ref, width } = useWidth<HTMLDivElement>();
  const values = items.map((i) => i.value);
  const top = Math.max(...values, average ?? 0, 0);
  const bottom = Math.min(...values, average ?? 0, 0);
  const plot = height - LABELS;
  const y = (v: number) => 2 + ((top - v) / (top - bottom || 1)) * (plot - 4);
  const step = width / Math.max(1, items.length);
  const bar = Math.max(3, Math.min(14, step * 0.4));

  return (
    <div ref={ref} className="scrub-box relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="block">
          <line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke="var(--line)" />
          {items.map((item, i) => {
            const on = selected === null || selected === i;
            const size = item.value === 0 ? 0 : Math.max(3, Math.abs(y(item.value) - y(0)));
            return (
              <g key={item.key}>
                <rect
                  x={(i + 0.5) * step - bar / 2}
                  y={item.value >= 0 ? y(0) - size : y(0)}
                  width={bar}
                  height={size}
                  fill={selected === i ? 'var(--accent)' : 'var(--ink)'}
                  opacity={on ? 1 : 0.3}
                  className="transition-opacity"
                />
                {item.label && (
                  <text
                    x={(i + 0.5) * step}
                    y={height - 5}
                    textAnchor="middle"
                    fontSize={step < 30 ? 12 : 14}
                    fill={selected === i ? 'var(--ink)' : 'var(--dim)'}
                  >
                    {item.label}
                  </text>
                )}
              </g>
            );
          })}
          {average !== undefined && (
            <line
              x1={0}
              x2={width}
              y1={y(average)}
              y2={y(average)}
              stroke="var(--dim)"
              strokeDasharray="2 5"
            />
          )}
        </svg>
      )}
      {items.length > 0 && (
        <Scrub
          count={items.length}
          value={selected ?? 0}
          label={label}
          valueText={selected === null ? 'Nessuna scelta' : describe(selected)}
          toIndex={(f) => Math.floor(f * items.length)}
          onMove={onSelect}
        />
      )}
    </div>
  );
};
