import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';
import { getFrequentExpenses, type FrequentExpense } from '../utils/frequentExpenses';
import { Hint } from './ui/Hint';

/** Spese che si ripetono spesso: con l'importo si salvano subito, altrimenti compilano il modulo. */
export const FrequentExpenses: React.FC<{ onPick: (item: FrequentExpense) => void }> = ({
  onPick,
}) => {
  const { state } = useFinance();
  const items = useMemo(() => getFrequentExpenses(state, getCurrentMonthKey()), [state]);
  if (items.length === 0) return null;

  return (
    <div>
      {items.some((item) => item.importo !== null) && (
        <Hint id="frequenti">Le spese frequenti con l&apos;importo si salvano con un tocco.</Hint>
      )}
      <div className="flex flex-wrap">
        {items.map((item) => (
          <button
            key={item.descrizione}
            type="button"
            onClick={() => onPick(item)}
            className="btn-2 tabular-nums"
          >
            {item.descrizione}
            {item.importo === null ? '…' : ` ${formatCurrency(item.importo)}`}
          </button>
        ))}
      </div>
    </div>
  );
};
