import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { FinanceState } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { createBalanceRestart, salaryMonthToConfirm } from '../utils/balanceRestart';
import { computeTimeline, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const SECONDARY_CLASS =
  'rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

function withRestart(
  state: FinanceState,
  ripartenza: FinanceState['settings']['ripartenza']
): FinanceState {
  return { ...state, settings: { ...state.settings, ripartenza } };
}

export const BalanceRestartCard: React.FC = () => {
  const { state, replaceState } = useFinance();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const restart = state.settings.ripartenza;

  const apply = (next: FinanceState, reason: string) => {
    const done = replaceState(next, reason);
    setFailed(!done);
    if (done) setOpen(false);
  };

  return (
    <section
      aria-label="Ripartenza da un saldo"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Flag className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
        {restart ? (
          <span>
            I conti ripartono da{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatCurrency(restart.saldo)}
            </strong>{' '}
            del {formatDateFull(restart.data)}. I mesi precedenti restano consultabili.
          </span>
        ) : (
          <span>Il saldo non corrisponde ai soldi che hai davvero? Riparti da quello giusto.</span>
        )}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(true)} className={SECONDARY_CLASS}>
          {restart ? 'Cambia' : 'Riparti da un saldo'}
        </button>
        {restart && (
          <button
            type="button"
            onClick={() =>
              apply(withRestart(state, undefined), 'Prima di togliere la ripartenza dal saldo')
            }
            className={SECONDARY_CLASS}
          >
            Togli
          </button>
        )}
      </div>
      {failed && (
        <p role="alert" className="w-full text-xs font-medium text-rose-600 dark:text-rose-400">
          Spazio insufficiente per la copia di sicurezza: i dati non sono stati modificati.
        </p>
      )}

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Riparti da un saldo"
        subtitle="I movimenti già registrati non vengono cancellati."
      >
        <RestartForm onSave={(next) => apply(next, 'Prima della ripartenza dal saldo')} />
      </ModalDialog>
    </section>
  );
};

const RestartForm: React.FC<{ onSave: (next: FinanceState) => void }> = ({ onSave }) => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const current = state.settings.ripartenza;
  const [data, setData] = useState(today);
  const [amount, setAmount] = useState('');
  // null finché l'utente non risponde: vale la proposta basata sullo stipendio atteso
  const [salaryPending, setSalaryPending] = useState<boolean | null>(null);

  const saldo = parseAmount(amount);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(data) && data <= today;
  const salaryMonth = validDate ? salaryMonthToConfirm(state, data) : null;
  const pending = salaryPending ?? salaryMonth === state.settings.stipendioAtteso?.monthKey;
  const next =
    validDate && Number.isFinite(saldo)
      ? withRestart(
          state,
          createBalanceRestart(state, data, saldo, (pending && salaryMonth) || undefined)
        )
      : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (next) onSave(next);
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Quanto avevi (€)
          <input
            type="text"
            inputMode="decimal"
            required
            autoFocus
            value={amount}
            placeholder={current && formatAmountInput(current.saldo)}
            onChange={(e) => setAmount(e.target.value)}
            className={FIELD_CLASS}
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          In che giorno
          <input
            type="date"
            required
            max={today}
            value={data}
            onChange={(e) => {
              setData(e.target.value);
              setSalaryPending(null);
            }}
            className={FIELD_CLASS}
          />
        </label>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Scrivi i soldi che hai davvero, senza togliere i debiti: li sottrae già l&apos;app. Tutto
        quello che hai registrato fino a quel giorno è considerato già compreso.
      </p>

      {salaryMonth && (
        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-medium">
          <input
            type="checkbox"
            checked={pending}
            onChange={(e) => setSalaryPending(e.target.checked)}
            className="mt-0.5 rounded"
          />
          Lo stipendio di {formatMonthLabel(salaryMonth)} quel giorno non era ancora arrivato: va
          aggiunto a questo saldo
        </label>
      )}

      {next && <RestartPreview next={next} saldo={saldo} />}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!next}
          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          Riparti da qui
        </button>
      </div>
    </form>
  );
};

const RestartPreview: React.FC<{ next: FinanceState; saldo: number }> = ({ next, saldo }) => {
  const timeline = computeTimeline(next);
  const finale = timeline.orderedMonths.at(-1)?.saldoFinale ?? saldo;
  const salaryMonth = next.settings.ripartenza?.bustaInArrivo;
  const salary = (salaryMonth && next.months[salaryMonth]?.bustaPaga) || 0;
  const registered = finale - saldo - salary;
  const debts = timeline.unpaidDebtsTotal;

  const rows: [string, number][] = [];
  if (salary) rows.push(['Stipendio in arrivo già scritto', salary]);
  if (Math.abs(registered) >= 0.005) {
    rows.push(['Movimenti successivi già registrati', registered]);
  }
  rows.push(['Saldo che vedrai nell’app', finale]);
  if (debts) rows.push(['Tolti i debiti', finale - debts]);

  return (
    <dl className="space-y-1 rounded-xl bg-slate-100 p-3 text-xs dark:bg-slate-800/70">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
          <dd className="font-semibold tabular-nums">{formatCurrency(value)}</dd>
        </div>
      ))}
    </dl>
  );
};
