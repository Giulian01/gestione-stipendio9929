import React from 'react';
import { CalendarClock } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { computeDailyBudget, DEFAULT_PAYDAY } from '../utils/dailyBudget';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';

export const DailyBudgetCard: React.FC = () => {
  const { state, timeline, updateSettings } = useFinance();
  const budget = computeDailyBudget(state, timeline, toLocalIsoDate(new Date()));
  const negative = budget.disponibile < 0;

  return (
    <section
      aria-labelledby="daily-budget-title"
      className="rounded-2xl border border-emerald-500/30 bg-white p-4 shadow-xs dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="daily-budget-title"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            <CalendarClock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Puoi spendere
          </h2>
          <p
            className={`mt-1.5 text-3xl font-bold tabular-nums ${
              negative ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatCurrency(budget.alGiorno)}
            <span className="ml-1 text-sm font-semibold text-slate-500 dark:text-slate-400">al giorno</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {budget.daysLeft === 1 ? 'Per oggi: domani' : `Per ${budget.daysLeft} giorni, fino al`}{' '}
            {budget.daysLeft === 1 ? 'arriva lo stipendio' : `prossimo stipendio (${formatDateFull(budget.nextPayday)})`}
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          Stipendio il giorno
          <select
            value={state.settings.giornoStipendio ?? DEFAULT_PAYDAY}
            onChange={(e) => updateSettings({ giornoStipendio: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums dark:border-slate-800 dark:text-slate-400">
        Saldo {formatCurrency(budget.saldo)} − debiti {formatCurrency(budget.debiti)} − ricorrenti da
        registrare {formatCurrency(budget.ricorrentiMancanti)} ={' '}
        <strong className={negative ? 'text-rose-600 dark:text-rose-400' : undefined}>
          {formatCurrency(budget.disponibile)}
        </strong>
      </p>
      {budget.stipendioMancante && (
        <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          La busta paga di {formatMonthLabel(budget.monthKey)} non è ancora inserita: la cifra non la
          comprende.
        </p>
      )}
    </section>
  );
};
