import React from 'react';

/** Linea che si riempie; diventa rossa solo quando si supera il limite. */
export const Meter: React.FC<{ label: string; percent: number; over?: boolean }> = ({
  label,
  percent,
  over = false,
}) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuenow={Math.round(percent)}
    aria-valuemin={0}
    aria-valuemax={100}
    className="bar"
  >
    <span
      className={over ? 'bg-rose-600! dark:bg-rose-400!' : undefined}
      style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
    />
  </div>
);
