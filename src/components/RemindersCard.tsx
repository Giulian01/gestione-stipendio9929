import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { CategoryIcon } from './ui/CategoryIcon';
import { currentReminders, daysBetween } from '../utils/reminders';

/** Avvisi di oggi in cima alla Home; non occupa spazio quando non c'è niente da ricordare. */
export const RemindersCard: React.FC = () => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const { scadenze, stipendio } = currentReminders(state, today);
  if (scadenze.length === 0 && !stipendio) return null;

  return (
    <section
      aria-labelledby="reminders-title"
      className="sec"
    >
      <h2 id="reminders-title" className="ttl">
        Promemoria
      </h2>
      <ul className="rows mt-1">
        {stipendio && (
          <li className="py-3">
            <span>
              <strong className="text-[1.0625rem] font-semibold text-amber-700 dark:text-amber-300">
                Stipendio in ritardo di {stipendio.giorni === 1 ? '1 giorno' : `${stipendio.giorni} giorni`}
              </strong>
              <span className="block hint">
                {formatMonthLabel(stipendio.monthKey)}, previsto il {formatDateFull(stipendio.data)}
              </span>
            </span>
          </li>
        )}
        {scadenze.map(({ rec, date }) => {
          const days = daysBetween(today, date);
          return (
            <li key={`${rec.id}-${date}`} className="flex items-center gap-3 py-2.5">
              <CategoryIcon name={rec.categoria} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[1.0625rem] font-medium">{rec.descrizione}</strong>
                <span className="hint">
                  {days === 0 ? 'Scade oggi' : days === 1 ? 'Scade domani' : `Scade tra ${days} giorni`}
                </span>
              </span>
              <span className="shrink-0 text-[1.0625rem] font-semibold tabular-nums">{formatCurrency(rec.importo)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
