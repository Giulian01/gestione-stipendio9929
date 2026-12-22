import React, { useState } from 'react';
import { CalendarClock, Check, Edit2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { ExpectedSalary } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import {
  computeDailyBudget,
  DEFAULT_PAYDAY,
  nextMonthKey,
  salaryAfter,
  suggestSalaryDate,
} from '../utils/dailyBudget';
import { getCurrentMonthKey, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { SalarySplitForm } from './SalarySplitForm';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const PRIMARY_CLASS =
  'inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500 disabled:opacity-50';
const SECONDARY_CLASS =
  'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

export const DailyBudgetCard: React.FC = () => {
  const { state, updateSettings } = useFinance();
  const [editing, setEditing] = useState(false);
  const expected = state.settings.stipendioAtteso;

  return (
    <section
      aria-labelledby="daily-budget-title"
      className="rounded-2xl border border-emerald-500/30 bg-white p-4 shadow-xs dark:bg-slate-900"
    >
      <h2
        id="daily-budget-title"
        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
      >
        <CalendarClock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        Fino allo stipendio
      </h2>
      {expected && !editing ? (
        <BudgetSummary expected={expected} onEdit={() => setEditing(true)} />
      ) : !editing ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-52 text-sm text-slate-600 dark:text-slate-300">
            Scopri quanto puoi spendere al giorno: basta dire quando aspetti lo stipendio.
          </p>
          <button type="button" onClick={() => setEditing(true)} className={PRIMARY_CLASS}>
            Imposta la data
          </button>
        </div>
      ) : (
        <SalaryForm
          expected={expected}
          onCancel={() => setEditing(false)}
          onSave={(stipendioAtteso) => {
            updateSettings({ stipendioAtteso });
            setEditing(false);
          }}
        />
      )}
    </section>
  );
};

const SalaryForm: React.FC<{
  expected?: ExpectedSalary;
  onSave: (expected: ExpectedSalary) => void;
  onCancel: () => void;
}> = ({ expected, onSave, onCancel }) => {
  const { state } = useFinance();
  const usualDay = state.settings.giornoStipendio ?? DEFAULT_PAYDAY;
  const [data, setData] = useState(
    () => expected?.data ?? suggestSalaryDate(toLocalIsoDate(new Date()), usualDay)
  );
  const [monthKey, setMonthKey] = useState(expected?.monthKey ?? '');
  const current = getCurrentMonthKey();
  const options = [...new Set([expected?.monthKey ?? current, current, nextMonthKey(current)])].sort();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ data, monthKey });
      }}
      className="mt-3 space-y-3"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Quando lo aspetti, più o meno?
          <input
            type="date"
            required
            value={data}
            onChange={(e) => setData(e.target.value)}
            className={FIELD_CLASS}
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Quale busta paga deve ancora arrivare?
          <select
            required
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className={FIELD_CLASS}
          >
            <option value="" disabled>
              Scegli il mese
            </option>
            {options.map((key) => (
              <option key={key} value={key}>
                {formatMonthLabel(key)}
                {state.months[key]?.bustaPaga
                  ? ` (già scritta: ${formatCurrency(state.months[key].bustaPaga)})`
                  : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" className={PRIMARY_CLASS}>
          Calcola quanto posso spendere
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY_CLASS}>
          Annulla
        </button>
      </div>
    </form>
  );
};

const BudgetSummary: React.FC<{ expected: ExpectedSalary; onEdit: () => void }> = ({
  expected,
  onEdit,
}) => {
  const { state, timeline, updateSettings, updateMonthIncome } = useFinance();
  const [arrivedOpen, setArrivedOpen] = useState(false);
  /** Importo appena confermato, per proporre come dividerlo. */
  const [toSplit, setToSplit] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const today = toLocalIsoDate(new Date());
  const budget = computeDailyBudget(state, timeline, expected, today);
  const negative = budget.disponibile < 0;
  const bustaPaga = parseAmount(amount);

  const parts = [
    `Saldo ${formatCurrency(budget.saldo)}`,
    budget.bustaNonArrivata && `busta non arrivata ${formatCurrency(budget.bustaNonArrivata)}`,
    budget.debiti && `debiti ${formatCurrency(budget.debiti)}`,
    budget.risparmi && `messi da parte ${formatCurrency(budget.risparmi)}`,
    budget.ricorrentiMancanti &&
      `ricorrenti da registrare ${formatCurrency(budget.ricorrentiMancanti)}`,
  ].filter(Boolean);

  const confirmArrival = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(bustaPaga > 0)) return;
    updateMonthIncome(expected.monthKey, { bustaPaga });
    updateSettings({
      stipendioAtteso: salaryAfter(expected, today, state.settings.giornoStipendio ?? DEFAULT_PAYDAY),
    });
    setArrivedOpen(false);
    setToSplit(bustaPaga);
  };

  return (
    <>
      <p
        className={`mt-1.5 text-3xl font-bold tabular-nums ${
          negative ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
        }`}
      >
        {formatCurrency(budget.alGiorno ?? budget.disponibile)}
        <span className="ml-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
          {budget.alGiorno === null ? 'ancora disponibili' : 'al giorno'}
        </span>
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {budget.daysLeft > 0
          ? `Per ${budget.daysLeft === 1 ? '1 giorno' : `${budget.daysLeft} giorni`}: stipendio di ${formatMonthLabel(expected.monthKey)} previsto il ${formatDateFull(expected.data)}`
          : `Lo stipendio di ${formatMonthLabel(expected.monthKey)} era previsto ${
              budget.daysLate === 0
                ? 'oggi'
                : `${budget.daysLate === 1 ? 'ieri' : `${budget.daysLate} giorni fa`}`
            }. Confermalo quando arriva, o sposta la data.`}
      </p>

      <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums dark:border-slate-800 dark:text-slate-400">
        {parts.join(' − ')} ={' '}
        <strong className={negative ? 'text-rose-600 dark:text-rose-400' : undefined}>
          {formatCurrency(budget.disponibile)}
        </strong>
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setAmount(budget.bustaNonArrivata ? formatAmountInput(budget.bustaNonArrivata) : '');
            setArrivedOpen(true);
          }}
          className={PRIMARY_CLASS}
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />È arrivato
        </button>
        <button type="button" onClick={onEdit} className={SECONDARY_CLASS}>
          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
          Sposta la data
        </button>
      </div>

      <ModalDialog
        open={arrivedOpen}
        onClose={() => setArrivedOpen(false)}
        title="Stipendio arrivato"
        subtitle={`Viene salvato come busta paga di ${formatMonthLabel(expected.monthKey)}.`}
      >
        <form onSubmit={confirmArrival} className="space-y-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Importo ricevuto (€)
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={FIELD_CLASS}
            />
          </label>
          <div className="flex justify-end">
            <button type="submit" disabled={!(bustaPaga > 0)} className={PRIMARY_CLASS}>
              Conferma
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={toSplit !== null}
        onClose={() => setToSplit(null)}
        title="Come lo dividi?"
        subtitle={`Stipendio salvato: ${formatCurrency(toSplit ?? 0)}. Questa è solo una proposta.`}
      >
        {toSplit !== null && (
          <SalarySplitForm busta={toSplit} next={expected} onClose={() => setToSplit(null)} />
        )}
      </ModalDialog>
    </>
  );
};
