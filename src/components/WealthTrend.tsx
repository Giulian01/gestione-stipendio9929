import React, { useState } from 'react';
import type { ComputedMonth } from '../types/finance';
import { formatCurrency, MONTH_NAMES_IT } from '../utils/formatters';
import { TrendLine } from './ui/TrendLine';

/** Tutto quello che c'è da parte, mese per mese: conto, investimenti e risparmi. */
export const WealthTrend: React.FC<{ months: ComputedMonth[] }> = ({ months }) => {
  const [point, setPoint] = useState<number | null>(null);
  if (months.length < 2) return null;
  const last = months.length - 1;
  const month = months[point ?? last];
  const name = (m: ComputedMonth) => MONTH_NAMES_IT[m.month - 1].toLowerCase();

  return (
    <div>
      <h2 className="ttl flex justify-between gap-4 tabular-nums">
        <span>Patrimonio a {name(month)}</span>
        <span className="shrink-0">{formatCurrency(month.patrimonioTotale)}</span>
      </h2>
      <p className="hint mt-1 tabular-nums">
        {formatCurrency(month.saldoFinale)} sul conto, {formatCurrency(month.investimentiCumulati)}{' '}
        investiti{month.risparmi > 0 && `, ${formatCurrency(month.risparmi)} nei risparmi`}
      </p>
      <div className="mt-3">
        <TrendLine
          values={months.map((m) => m.patrimonioTotale)}
          height={180}
          label="Scorri il patrimonio mese per mese"
          describe={(i) => `${name(months[i])}, ${formatCurrency(months[i].patrimonioTotale)}`}
          rest={last}
          active={point}
          onActive={setPoint}
          ticks={[
            { index: 0, label: name(months[0]) },
            { index: last, label: name(months[last]) },
          ]}
        />
      </div>
    </div>
  );
};
