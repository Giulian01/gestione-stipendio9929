import React from 'react';

const SIZE = 200;
const WIDTH = 19;
const RADIUS = (SIZE - WIDTH) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
/** Le estremità tonde sporgono di mezza linea per lato. */
const GAP = WIDTH + 3;

/** Anello diviso in parti che si toccano; da tastiera si usa la legenda, che ha gli stessi comandi. */
export const Ring: React.FC<{
  parts: { id: string; value: number; color: string }[];
  active: string | null;
  onSelect: (id: string) => void;
  children: React.ReactNode;
}> = ({ parts, active, onSelect, children }) => {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((sum, p) => sum + p.value, 0);
  // Anche una parte piccola resta visibile: lo spazio che le serve si toglie alle altre
  const smallest = GAP + 2;
  const lengths = shown.map((p) => Math.max(smallest, (p.value / total) * LENGTH));
  const scale = LENGTH / lengths.reduce((sum, l) => sum + l, 0);
  let start = 0;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[25rem]">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        aria-hidden="true"
        className="ring-parts block -rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--track)"
          strokeWidth={WIDTH}
          opacity={shown.length ? 0 : 1}
        />
        {shown.map((p, i) => {
          const length = lengths[i] * scale;
          const single = shown.length === 1;
          const from = start;
          start += length;
          return (
            <circle
              key={p.id}
              onClick={() => onSelect(p.id)}
              className="cursor-pointer"
              opacity={active === null || active === p.id ? 1 : 0.25}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={p.color}
              strokeWidth={WIDTH}
              strokeLinecap={single ? 'butt' : 'round'}
              strokeDasharray={single ? undefined : `${Math.max(0.1, length - GAP)} ${LENGTH}`}
              strokeDashoffset={single ? undefined : -(from + GAP / 2)}
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-[13%] flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
};
