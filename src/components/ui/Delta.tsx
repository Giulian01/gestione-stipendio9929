import React from 'react';
import { ArrowDown, ArrowUp, Equal } from 'lucide-react';
import { formatCurrency, formatPercent } from '../../utils/formatters';

/** Differenza rispetto a un riferimento; il colore dice se è una buona notizia. */
export const Delta: React.FC<{ value: number; reference: number; upIsGood: boolean }> = ({
  value,
  reference,
  upIsGood,
}) => {
  const difference = value - reference;
  if (Math.abs(difference) < 0.005) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
        <Equal className="h-3 w-3 shrink-0" aria-hidden="true" />
        uguale
      </span>
    );
  }
  const Icon = difference > 0 ? ArrowUp : ArrowDown;
  const good = difference > 0 === upIsGood;
  // Una percentuale su un riferimento nullo o negativo non avrebbe senso
  const percent = reference > 0 ? ` (${formatPercent((Math.abs(difference) / reference) * 100)})` : '';
  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${
        good ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
      }`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        {formatCurrency(Math.abs(difference))} in {difference > 0 ? 'più' : 'meno'}
        {percent}
      </span>
    </span>
  );
};
