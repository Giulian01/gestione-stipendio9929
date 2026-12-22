import React from 'react';

/** Quanta parte dei soldi disponibili nel mese è già stata spesa. */
export const SpendingBar: React.FC<{ spent: number; available: number; onDark?: boolean }> = ({
  spent,
  available,
  onDark = false,
}) => {
  if (available <= 0) return null;
  const percent = Math.max(0, Math.round((spent / available) * 100));
  const fill = onDark
    ? 'bg-white'
    : percent > 100
    ? 'bg-rose-500'
    : percent > 80
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  return (
    <span className="mt-3 block">
      <span
        className={`block h-2 overflow-hidden rounded-full ${
          onDark ? 'bg-white/25' : 'bg-slate-100 dark:bg-slate-800'
        }`}
      >
        <span
          className={`block h-full rounded-full transition-[width] duration-500 ${fill}`}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </span>
      <span
        className={`mt-1.5 block text-xs ${
          onDark ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        Speso il {percent}% di quanto avevi questo mese
      </span>
    </span>
  );
};
