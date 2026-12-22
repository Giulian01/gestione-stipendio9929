import React from 'react';
import { useWidth } from '../../hooks/useWidth';
import { Scrub } from './Scrub';

const LABELS = 28;
const CAPTIONS = 24;

interface BarsProps {
  items: {
    key: string;
    value: number;
    label?: string;
    /** Importo scritto sopra la barra. */
    caption?: string;
  }[];
  height: number;
  label: string;
  describe: (index: number) => string;
  selected: number | null;
  onSelect: (index: number) => void;
  /** Valore di riferimento, disegnato come linea tratteggiata. */
  average?: number;
  color?: string;
}

/** Barre senza griglia né legenda: si tocca quella che interessa. */
export const Bars: React.FC<BarsProps> = ({
  items,
  height,
  label,
  describe,
  selected,
  onSelect,
  average,
  color = 'var(--accent)',
}) => {
  const { ref, width } = useWidth<HTMLDivElement>();
  const values = items.map((i) => i.value);
  const top = Math.max(...values, average ?? 0, 0);
  const bottom = Math.min(...values, average ?? 0, 0);
  const plot = height - LABELS;
  const head = items.some((i) => i.caption) ? CAPTIONS : 2;
  const y = (v: number) => head + ((top - v) / (top - bottom || 1)) * (plot - head - 2);
  const step = width / Math.max(1, items.length);
  const bar = Math.max(4, Math.min(34, step * 0.6));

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
                  fill={color}
                  rx={Math.min(bar / 2, 5)}
                  opacity={on ? 1 : 0.3}
                  className="transition-opacity"
                />
                {item.caption && (
                  <text
                    x={(i + 0.5) * step}
                    y={y(Math.max(0, item.value)) - 7}
                    textAnchor="middle"
                    fontSize={14}
                    fontWeight={selected === i ? 700 : 400}
                    fill={selected === i ? 'var(--ink)' : 'var(--dim)'}
                  >
                    {item.caption}
                  </text>
                )}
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
