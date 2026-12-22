import React from 'react';
import { CalendarDays } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull } from '../utils/formatters';
import { FREQUENZE, upcomingDeadlines } from '../utils/recurrence';

const MONTHLY_DAYS = 30;

/** Prossimi pagamenti: tutto entro 30 giorni, più trimestrali e annuali anche se lontane. */
export const DeadlinesPanel: React.FC = () => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const daysTo = (date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  const deadlines = upcomingDeadlines(state.recurring, today).filter(
    ({ rec, date }) => (rec.frequenza ?? 'mensile') !== 'mensile' || daysTo(date) <= MONTHLY_DAYS
  );
  if (deadlines.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold">
        <CalendarDays className="h-4 w-4 text-violet-500" aria-hidden="true" />
        Prossime scadenze
      </h2>
      <ul className="mt-2 divide-y divide-slate-100 text-xs dark:divide-slate-800">
        {deadlines.map(({ rec, date }) => {
          const days = daysTo(date);
          return (
            <li key={rec.id} className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <strong className="block truncate">{rec.descrizione}</strong>
                <span className="text-slate-500 dark:text-slate-400">
                  {formatDateFull(date)} ·{' '}
                  {days === 0 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`}
                  {rec.frequenza && rec.frequenza !== 'mensile' &&
                    ` · ${FREQUENZE[rec.frequenza].label.toLowerCase()}`}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(rec.importo)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
