import React from 'react';
import { formatCurrency, formatPercent } from '../../utils/formatters';

/** Differenza rispetto a un riferimento; in rosso solo se è una cattiva notizia. */
export const Delta: React.FC<{ value: number; reference: number; upIsGood: boolean }> = ({
  value,
  reference,
  upIsGood,
}) => {
  const difference = value - reference;
  if (Math.abs(difference) < 0.005) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
        uguale
      </span>
    );
  }
  const good = difference > 0 === upIsGood;
  // Una percentuale su un riferimento nullo o negativo non avrebbe senso
  const percent = reference > 0 ? ` (${formatPercent((Math.abs(difference) / reference) * 100)})` : '';
  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${
        good ? 'text-slate-500 dark:text-slate-400' : 'text-rose-700 dark:text-rose-400'
      }`}
    >
      <span>
        {formatCurrency(Math.abs(difference))} in {difference > 0 ? 'più' : 'meno'}
        {percent}
      </span>
    </span>
  );
};
