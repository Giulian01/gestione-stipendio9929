import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { ExpectedSalary } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { computeDailyBudget } from '../utils/dailyBudget';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatDateShort } from '../utils/formatters';
import { goalProgress } from '../utils/goals';
import {
  addDeposits,
  DEFAULT_SAVINGS_PERCENT,
  fixedExpensesUntil,
  proposeSavings,
} from '../utils/salarySplit';
import { GoalForm } from './GoalsSection';

const FIELD_CLASS =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-right text-sm font-medium tabular-nums aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950';
const PRIMARY_CLASS =
  'rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50';
const SECONDARY_CLASS =
  'rounded-xl border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

/** Un campo svuotato vale zero. */
const readAmount = (text: string) => (text.trim() === '' ? 0 : parseAmount(text));

interface SalarySplitFormProps {
  busta: number;
  /** Lo stipendio successivo, fino al quale questo deve bastare. */
  next: ExpectedSalary;
  onClose: () => void;
}

/** Propone come dividere lo stipendio appena arrivato; niente viene salvato prima della conferma. */
export const SalarySplitForm: React.FC<SalarySplitFormProps> = ({ busta, next, onClose }) => {
  const { state, timeline, splitSalary } = useFinance();
  const [percentText, setPercentText] = useState(() =>
    formatAmountInput(state.settings.risparmioPercent ?? DEFAULT_SAVINGS_PERCENT)
  );
  /** Cifre cambiate a mano, per obiettivo: le altre seguono la proposta. */
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [today] = useState(() => toLocalIsoDate(new Date()));
  const monthKey = today.slice(0, 7);

  const fixed = useMemo(() => fixedExpensesUntil(state, next, today), [state, next, today]);
  const fisse = fixed.reduce((sum, f) => sum + f.importo, 0);
  const laterFixed = fixed.filter((f) => !f.giaTolta).reduce((sum, f) => sum + f.importo, 0);

  const goals = (state.goals ?? []).filter((g) => goalProgress(g, monthKey).missing > 0);
  const percent = readAmount(percentText);
  const percentValid = percent >= 0 && percent <= 100;
  const proposal = proposeSavings(goals, monthKey, busta, fisse, percentValid ? percent : 0);
  const textOf = (id: string) => edits[id] ?? formatAmountInput(proposal[id] ?? 0);
  const amounts = Object.fromEntries(goals.map((g) => [g.id, readAmount(textOf(g.id))]));
  const valid = percentValid && Object.values(amounts).every((v) => v >= 0);
  const risparmio = valid ? Object.values(amounts).reduce((sum, v) => sum + v, 0) : 0;
  const resto = busta - fisse - risparmio;

  const budget = computeDailyBudget(
    valid ? addDeposits(state, amounts, today, 'anteprima') : state,
    timeline,
    next,
    today
  );

  if (creatingGoal) return <GoalForm onClose={() => setCreatingGoal(false)} />;

  const parts = [
    { label: 'Spese fisse', value: fisse, color: 'bg-slate-400' },
    { label: 'Risparmio', value: risparmio, color: 'bg-sky-600' },
    { label: 'Resto', value: resto, color: 'bg-emerald-500' },
  ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        splitSalary(amounts, percent, today);
        onClose();
      }}
      className="space-y-4"
    >
      <div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
          {parts.map((p) => (
            <div
              key={p.label}
              className={p.color}
              style={{ width: `${Math.max(0, Math.min(100, (p.value / busta) * 100))}%` }}
            />
          ))}
        </div>
        <dl className="mt-2.5 grid grid-cols-3 gap-2">
          {parts.map((p) => (
            <div key={p.label}>
              <dt className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className={`h-2 w-2 shrink-0 rounded-full ${p.color}`} aria-hidden="true" />
                {p.label}
              </dt>
              <dd
                className={`mt-0.5 text-sm font-bold tabular-nums sm:text-base ${
                  p.value < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                }`}
              >
                {formatCurrency(p.value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {fixed.length > 0 ? (
        <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <summary className="cursor-pointer font-medium">
            {fixed.length === 1 ? '1 spesa fissa' : `${fixed.length} spese fisse`} prima del{' '}
            {formatDateFull(next.data)}
          </summary>
          <ul className="mt-2 space-y-1.5">
            {fixed.map((f) => (
              <li key={f.id} className="flex justify-between gap-3 tabular-nums">
                <span className="min-w-0 truncate">
                  {formatDateShort(f.data)} · {f.descrizione}
                </span>
                <span className="shrink-0 font-semibold">{formatCurrency(f.importo)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Nessuna spesa fissa prima del {formatDateFull(next.data)}.
        </p>
      )}

      {goals.length > 0 ? (
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Quanto metti da parte</legend>
          <label className="flex items-center justify-between gap-3 text-xs">
            <span>
              Percentuale dello stipendio
              <span className="block text-slate-500 dark:text-slate-400">
                Sale se serve a rispettare le scadenze. La ricordo per la prossima volta.
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <input
                type="text"
                inputMode="decimal"
                value={percentText}
                onChange={(e) => {
                  setPercentText(e.target.value);
                  setEdits({});
                }}
                aria-invalid={!percentValid}
                className={`${FIELD_CLASS} w-16`}
              />
              %
            </span>
          </label>
          {goals.map((goal) => (
            <label key={goal.id} className="flex items-center justify-between gap-3 text-xs">
              <span className="min-w-0">
                <span className="block truncate font-medium">{goal.nome}</span>
                <span className="block text-slate-500 tabular-nums dark:text-slate-400">
                  Mancano {formatCurrency(goalProgress(goal, monthKey).missing)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={textOf(goal.id)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [goal.id]: e.target.value }))}
                  aria-invalid={!(amounts[goal.id] >= 0)}
                  className={`${FIELD_CLASS} w-24`}
                />
                €
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          <p>Per mettere da parte una quota serve un obiettivo di risparmio ancora da raggiungere.</p>
          <button
            type="button"
            onClick={() => setCreatingGoal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Crea un obiettivo
          </button>
        </div>
      )}

      <div role="status" className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        {!valid ? (
          <p className="font-semibold text-rose-600 dark:text-rose-400">
            Controlla le cifre: servono importi da zero in su e una percentuale fino a 100.
          </p>
        ) : (
          <>
            {resto < 0 && (
              <p className="font-semibold text-rose-600 dark:text-rose-400">
                Questo stipendio non basta: {formatCurrency(-resto)} vanno presi da quanto avevi già.
              </p>
            )}
            {budget.alGiorno !== null && (
              <p>
                In Home vedrai <strong>{formatCurrency(budget.alGiorno)} al giorno</strong> fino al{' '}
                {formatDateFull(next.data)}, contando anche quanto avevi già.
                {laterFixed > 0 &&
                  ` Da quella cifra non sono ancora tolti ${formatCurrency(laterFixed)} di spese fisse del mese prossimo.`}
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={SECONDARY_CLASS}>
          Salta
        </button>
        {goals.length > 0 && (
          <button type="submit" disabled={!valid} className={PRIMARY_CLASS}>
            {risparmio > 0 ? `Metti da parte ${formatCurrency(risparmio)}` : 'Conferma'}
          </button>
        )}
      </div>
    </form>
  );
};
