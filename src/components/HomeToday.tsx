import React, { useState } from 'react';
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
import { formatCurrency, formatDayMonth, formatMonthLabel } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { buildSpendLine } from '../utils/spendLine';
import { BalanceRestart } from './BalanceRestart';
import { SalarySplitForm } from './SalarySplitForm';
import { ModalDialog } from './ui/ModalDialog';
import { RollingAmount } from './ui/RollingAmount';
import { TrendLine } from './ui/TrendLine';

const HERO_REM = 9;

/** La cifra di oggi e, sotto, da dove viene. */
export const HomeToday: React.FC = () => {
  const { state, timeline, updateSettings, updateMonthIncome } = useFinance();
  const [editing, setEditing] = useState(false);
  const [arriving, setArriving] = useState(false);
  const [amount, setAmount] = useState('');
  /** Importo appena confermato, per proporre come dividerlo. */
  const [toSplit, setToSplit] = useState<number | null>(null);

  const today = toLocalIsoDate(new Date());
  const expected = state.settings.stipendioAtteso;
  const budget = expected && computeDailyBudget(state, timeline, expected, today);
  const debts = timeline.unpaidDebtsTotal;
  const showNet = state.settings.mostraLiquiditaNetta;
  const latest = timeline.orderedMonths.at(-1);
  const saldo = latest?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const bustaPaga = parseAmount(amount);

  const confirmArrival = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expected || !(bustaPaga > 0)) return;
    updateMonthIncome(expected.monthKey, { bustaPaga });
    updateSettings({
      stipendioAtteso: salaryAfter(expected, today, state.settings.giornoStipendio ?? DEFAULT_PAYDAY),
    });
    tapFeedback();
    setArriving(false);
    setToSplit(bustaPaga);
  };

  const debtToggle = debts > 0 && (
    <button
      type="button"
      onClick={() => updateSettings({ mostraLiquiditaNetta: !showNet })}
      aria-pressed={showNet}
      className="btn-2"
    >
      {showNet ? 'Conta anche i debiti' : 'Togli i debiti'}
    </button>
  );

  return (
    <>
      <section aria-label="Quanto puoi spendere" className="sec">
        {expected && budget ? (
          <SpendToday expected={expected} budget={budget} today={today} />
        ) : (
          <>
            <RollingAmount value={showNet ? saldo - debts : saldo} maxRem={HERO_REM} />
            <h1 className="mt-1 text-lg text-slate-500 dark:text-slate-400">
              {showNet && debts > 0 ? 'saldo, senza i debiti' : 'saldo'}
            </h1>
          </>
        )}
        <div className="mt-3 flex flex-wrap">
          {expected && budget ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAmount(budget.bustaNonArrivata ? formatAmountInput(budget.bustaNonArrivata) : '');
                  setArriving(true);
                }}
                className="btn-2"
              >
                È arrivato
              </button>
              <button type="button" onClick={() => setEditing(true)} className="btn-2">
                Sposta la data
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEditing(true)} className="btn-2">
                Scopri quanto puoi spendere al giorno
              </button>
              {debtToggle}
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="balance-title" className="sec">
        <h2 id="balance-title" className="ttl flex justify-between gap-4 tabular-nums">
          <span>{budget && showNet && debts > 0 ? 'Saldo senza i debiti' : 'Saldo'}</span>
          <span>{formatCurrency(showNet ? saldo - debts : saldo)}</span>
        </h2>
        {expected && budget && (
          <dl className="mt-3 space-y-2 tabular-nums">
            {(
              [
                ['Stipendio non ancora arrivato', budget.bustaNonArrivata],
                ['Debiti', showNet ? 0 : budget.debiti],
                ['Messi da parte', budget.risparmi],
                ['Spese fisse in arrivo', budget.ricorrentiMancanti],
              ] as const
            ).map(
              ([label, value]) =>
                value !== 0 && (
                  <div key={label} className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
                    <dt>{label}</dt>
                    <dd>−{formatCurrency(value)}</dd>
                  </div>
                )
            )}
            {Math.abs(saldo - budget.saldo) >= 0.005 && (
              <div className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
                <dt>Registrato nei mesi seguenti</dt>
                <dd>{formatCurrency(budget.saldo - saldo)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt>Restano da spendere</dt>
              <dd className={budget.disponibile < 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                {formatCurrency(budget.disponibile)}
              </dd>
            </div>
          </dl>
        )}
        <div className="mt-2 flex flex-wrap items-center">
          {expected && debtToggle}
          <BalanceRestart />
        </div>
      </section>

      <ModalDialog open={editing} onClose={() => setEditing(false)} title="Quando arriva lo stipendio">
        <SalaryForm
          expected={expected}
          onCancel={() => setEditing(false)}
          onSave={(stipendioAtteso) => {
            updateSettings({ stipendioAtteso });
            tapFeedback();
            setEditing(false);
          }}
        />
      </ModalDialog>

      <ModalDialog
        open={arriving}
        onClose={() => setArriving(false)}
        title="Stipendio arrivato"
        subtitle={expected && `Viene salvato come busta paga di ${formatMonthLabel(expected.monthKey)}.`}
      >
        <form onSubmit={confirmArrival} className="space-y-6">
          <label className="block">
            <span className="hint">Importo ricevuto (€)</span>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field field-big block w-full"
            />
          </label>
          <button type="submit" disabled={!(bustaPaga > 0)} className="btn w-full">
            Conferma
          </button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={toSplit !== null}
        onClose={() => setToSplit(null)}
        title="Come lo dividi?"
        subtitle={`Stipendio salvato: ${formatCurrency(toSplit ?? 0)}. Questa è solo una proposta.`}
      >
        {toSplit !== null && expected && (
          <SalarySplitForm busta={toSplit} next={expected} onClose={() => setToSplit(null)} />
        )}
      </ModalDialog>
    </>
  );
};

const SpendToday: React.FC<{
  expected: ExpectedSalary;
  budget: ReturnType<typeof computeDailyBudget>;
  today: string;
}> = ({ expected, budget, today }) => {
  const { state } = useFinance();
  const [active, setActive] = useState<number | null>(null);
  const { punti, oggi } = buildSpendLine(state, budget, expected.data, today);
  const last = punti.length - 1;
  const amount = budget.alGiorno ?? budget.disponibile;
  const { daysLate } = budget;

  const restText =
    budget.alGiorno === null
      ? daysLate === 0
        ? 'ancora da spendere, stipendio previsto oggi'
        : `ancora da spendere, stipendio in ritardo di ${daysLate === 1 ? '1 giorno' : `${daysLate} giorni`}`
      : budget.disponibile < 0
        ? `al giorno: ti mancano ${formatCurrency(-budget.disponibile)} per arrivare al ${formatDayMonth(expected.data)}`
        : `al giorno fino allo stipendio, ${formatDayMonth(expected.data)}`;

  const valueAt = (i: number) => (i < oggi ? punti[i].spesoDaAllora : punti[i].valore);
  const textAt = (i: number) =>
    i < oggi
      ? `spesi dopo il ${formatDayMonth(punti[i].data)}`
      : i === oggi
        ? 'da spendere, da oggi allo stipendio'
        : `ti restano il ${formatDayMonth(punti[i].data)}, spendendo ${formatCurrency(amount)} al giorno`;

  return (
    <>
      <RollingAmount
        value={active === null ? amount : valueAt(active)}
        restValue={amount}
        maxRem={HERO_REM}
        className={active === null && budget.disponibile < 0 ? 'text-rose-600 dark:text-rose-400' : ''}
      />
      <h1 className="mt-1 min-h-14 text-lg leading-7 text-slate-500 dark:text-slate-400">
        {active === null ? restText : textAt(active)}
      </h1>
      <div className="mt-4">
        <TrendLine
          values={punti.map((p) => p.valore)}
          height={210}
          label="Scorri i giorni fino allo stipendio"
          describe={(i) => `${formatCurrency(valueAt(i))} ${textAt(i)}`}
          rest={oggi}
          active={active}
          onActive={setActive}
          forecastFrom={oggi}
          ticks={[
            { index: 0, label: formatDayMonth(punti[0].data) },
            ...(oggi < last ? [{ index: oggi, label: 'oggi' }] : []),
            { index: last, label: oggi < last ? 'stipendio' : 'oggi' },
          ]}
        />
      </div>
    </>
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
      className="space-y-5"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="hint block">
          Quando lo aspetti, più o meno?
          <input
            type="date"
            required
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="field mt-1 block w-full"
          />
        </label>
        <label className="hint block">
          Quale busta paga deve ancora arrivare?
          <select
            required
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="field mt-1 block w-full"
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
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onCancel} className="btn-2">
          Annulla
        </button>
        <button type="submit" className="btn">
          Salva la data
        </button>
      </div>
    </form>
  );
};
