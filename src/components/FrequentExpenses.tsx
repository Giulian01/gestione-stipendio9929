import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';
import { getFrequentExpenses, type FrequentExpense } from '../utils/frequentExpenses';

/** Spese che si ripetono spesso: con l'importo si salvano subito, altrimenti compilano il modulo. */
export const FrequentExpenses: React.FC<{ onPick: (item: FrequentExpense) => void }> = ({
  onPick,
}) => {
  const { state } = useFinance();
  const items = useMemo(() => getFrequentExpenses(state, getCurrentMonthKey()), [state]);
  if (items.length === 0) return null;

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
        Spese frequenti
        {items.some((item) => item.importo !== null) && (
          <span className="font-normal text-slate-500 dark:text-slate-400">
            {' '}
            · con l&apos;importo si salvano subito
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <button
            key={item.descrizione}
            type="button"
            onClick={() => onPick(item)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              item.importo === null
                ? 'border-dashed border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
                : 'border-brand-500/40 bg-brand-500/10 text-brand-700 hover:bg-brand-500/20 dark:text-brand-300'
            }`}
          >
            {item.descrizione}
            {item.importo === null ? '…' : ` ${formatCurrency(item.importo)}`}
          </button>
        ))}
      </div>
    </div>
  );
};
