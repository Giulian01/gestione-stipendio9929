import React from 'react';

/** Barra che si riempie; diventa rossa solo quando si supera il limite. */
export const Meter: React.FC<{
  label: string;
  percent: number;
  over?: boolean;
  color?: string;
}> = ({ label, percent, over = false, color }) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuenow={Math.round(percent)}
    aria-valuemin={0}
    aria-valuemax={100}
    className="bar"
  >
    <span
      style={{
        width: `${Math.max(0, Math.min(100, percent))}%`,
        background: over ? 'var(--color-rose-600)' : color,
      }}
    />
  </div>
);
