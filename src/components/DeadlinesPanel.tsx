import React from 'react';
import type { RecurringItem } from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { BrandIcon } from './ui/BrandIcon';
import { formatCurrency, formatDayMonth } from '../utils/formatters';
import { FREQUENZE, upcomingDeadlines } from '../utils/recurrence';

const MONTHLY_DAYS = 30;

/** Prossimi pagamenti: tutto entro 30 giorni, più trimestrali e annuali anche se lontane. */
export const DeadlinesPanel: React.FC<{ onOpen: (rec: RecurringItem) => void }> = ({ onOpen }) => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const daysTo = (date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  const deadlines = upcomingDeadlines(state.recurring, today).filter(
    ({ rec, date }) => (rec.frequenza ?? 'mensile') !== 'mensile' || daysTo(date) <= MONTHLY_DAYS
  );
  if (deadlines.length === 0) return null;

  return (
    <div className="mt-8">
      <h2 className="text-lg font-medium">
        Prossime scadenze
      </h2>
      <ul className="rows mt-1">
        {deadlines.map(({ rec, date }) => {
          const days = daysTo(date);
          return (
            <li key={rec.id}>
              <button type="button" onClick={() => onOpen(rec)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <BrandIcon name={rec.descrizione} logo={rec.logo} category={rec.categoria} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[1.0625rem]">{rec.descrizione}</span>
                <span className="hint">
                  {formatDayMonth(date)},{' '}
                  {days === 0 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`}
                  {rec.frequenza && rec.frequenza !== 'mensile' &&
                    `, ${FREQUENZE[rec.frequenza].label.toLowerCase()}`}
                </span>
              </span>
              <span className="shrink-0 text-[1.0625rem] font-semibold tabular-nums">{formatCurrency(rec.importo)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
