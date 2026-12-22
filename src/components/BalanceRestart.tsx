import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { FinanceState } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { createBalanceRestart, salaryMonthToConfirm } from '../utils/balanceRestart';
import { computeTimeline, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'field mt-1 block w-full';

function withRestart(
  state: FinanceState,
  ripartenza: FinanceState['settings']['ripartenza']
): FinanceState {
  return { ...state, settings: { ...state.settings, ripartenza } };
}

/** Comandi per far ripartire i conti dal saldo vero. */
export const BalanceRestart: React.FC = () => {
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
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-2">
        {restart ? 'Cambia la ripartenza' : 'Il saldo non torna?'}
      </button>
      {restart && (
        <>
          <button
            type="button"
            onClick={() =>
              apply(withRestart(state, undefined), 'Prima di togliere la ripartenza dal saldo')
            }
            className="btn-2"
          >
            Togli la ripartenza
          </button>
          <p className="hint w-full tabular-nums">
            I conti ripartono da {formatCurrency(restart.saldo)} del {formatDateFull(restart.data)}.
          </p>
        </>
      )}
      {failed && (
        <p role="alert" className="w-full text-sm text-rose-600 dark:text-rose-400">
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
    </>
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
        <label className="hint block">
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
        <label className="hint block">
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
          className="btn"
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
    <dl className="space-y-1">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
          <dd className="font-medium tabular-nums">{formatCurrency(value)}</dd>
        </div>
      ))}
    </dl>
  );
};
