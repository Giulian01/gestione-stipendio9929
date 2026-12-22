import React from 'react';
import { BellRing, Clock } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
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
      className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4"
    >
      <h2 id="reminders-title" className="flex items-center gap-1.5 text-base font-semibold">
        <BellRing className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        Promemoria
      </h2>
      <ul className="mt-2 divide-y divide-amber-500/20 text-sm">
        {stipendio && (
          <li className="flex items-center gap-2 py-2">
            <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>
              <strong>
                Stipendio in ritardo di {stipendio.giorni === 1 ? '1 giorno' : `${stipendio.giorni} giorni`}
              </strong>
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                {formatMonthLabel(stipendio.monthKey)}, previsto il {formatDateFull(stipendio.data)}
              </span>
            </span>
          </li>
        )}
        {scadenze.map(({ rec, date }) => {
          const days = daysBetween(today, date);
          return (
            <li key={`${rec.id}-${date}`} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <strong className="block truncate">{rec.descrizione}</strong>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {days === 0 ? 'Scade oggi' : days === 1 ? 'Scade domani' : `Scade tra ${days} giorni`}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(rec.importo)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
