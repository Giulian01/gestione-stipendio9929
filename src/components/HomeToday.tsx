import React, { useState } from 'react';
import { CalendarClock, HandCoins, PiggyBank, Wallet, type LucideIcon } from 'lucide-react';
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
import { totalSetAside } from '../utils/goals';
import { formatCurrency, formatDayMonth, formatMonthLabel } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { BalanceRestart } from './BalanceRestart';
import { SalarySplitForm } from './SalarySplitForm';
import { ModalDialog } from './ui/ModalDialog';
import { Ring } from './ui/Ring';
import { RollingAmount } from './ui/RollingAmount';

const HERO_REM = 5.5;

const PARTS: Record<string, { label: string; color: string; Icon: LucideIcon }> = {
  spendere: { label: 'Da spendere', color: '#34d399', Icon: Wallet },
  fisse: { label: 'Spese fisse in arrivo', color: '#fbbf24', Icon: CalendarClock },
  parte: { label: 'Messi da parte', color: '#38bdf8', Icon: PiggyBank },
  debiti: { label: 'Debiti da pagare', color: '#fb7185', Icon: HandCoins },
};

/** Quanto si può spendere oggi, dentro l'anello che divide i soldi sul conto. */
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
  const latest = timeline.orderedMonths.at(-1);
  const saldo = latest?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const bustaPaga = parseAmount(amount);

  const confirmArrival = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expected || !(bustaPaga > 0)) return;
    updateMonthIncome(expected.monthKey, { bustaPaga });
    updateSettings({
      stipendioAtteso: salaryAfter(
        expected,
        today,
        state.settings.giornoStipendio ?? DEFAULT_PAYDAY,
      ),
    });
    tapFeedback();
    setArriving(false);
    setToSplit(bustaPaga);
  };

  const debiti = budget ? budget.debiti : timeline.unpaidDebtsTotal;
  const parte = budget ? budget.risparmi : totalSetAside(state.goals);
  const fisse = budget ? budget.ricorrentiMancanti : 0;
  const sulConto = budget ? budget.saldo - budget.bustaNonArrivata : saldo;
  const spendibili = budget ? budget.disponibile : saldo - debiti - parte;
  const parts = [
    { id: 'spendere', value: spendibili },
    { id: 'fisse', value: fisse },
    { id: 'parte', value: parte },
    { id: 'debiti', value: debiti },
  ].filter((p) => p.id === 'spendere' || p.value !== 0);
  const dopo = saldo - (budget?.saldo ?? saldo);

  return (
    <>
      <section aria-label="Quanto puoi spendere" className="sec">
        <Ring parts={parts.map((p) => ({ ...p, color: PARTS[p.id].color }))}>
          {expected && budget ? (
            <SpendToday expected={expected} budget={budget} />
          ) : (
            <>
              <RollingAmount
                value={saldo}
                maxRem={HERO_REM}
                center
                className={`w-full ${saldo < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}
              />
              <h1 className="text-lg text-[var(--dim)]">sul conto</h1>
            </>
          )}
        </Ring>

        <dl className="mt-6 space-y-2.5 tabular-nums">
          {parts.map(({ id, value }) => {
            const { label, color, Icon } = PARTS[id];
            const missing = value < 0;
            return (
              <div key={id} className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#141515]"
                  style={{ backgroundColor: color }}
                >
                  <Icon className="h-4.5 w-4.5" strokeWidth={2.1} />
                </span>
                <dt className="flex-1">{missing ? 'Mancano' : label}</dt>
                <dd
                  className={`font-semibold ${missing ? 'text-rose-600 dark:text-rose-400' : ''}`}
                >
                  {formatCurrency(Math.abs(value))}
                </dd>
              </div>
            );
          })}
          <div className="flex justify-between gap-4 border-t border-[var(--line)] pt-3 text-lg font-bold">
            <dt>In tutto sul conto</dt>
            <dd>{formatCurrency(sulConto)}</dd>
          </div>
        </dl>
        {budget && budget.bustaNonArrivata !== 0 && (
          <p className="hint mt-2 tabular-nums">
            Lo stipendio di {formatCurrency(budget.bustaNonArrivata)} non è arrivato, quindi non è
            contato.
          </p>
        )}
        {Math.abs(dopo) >= 0.005 && (
          <p className="hint mt-2 tabular-nums">
            Nei mesi seguenti hai già registrato altri {formatCurrency(dopo)}, qui non contati.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center">
          {expected && budget ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAmount(
                    budget.bustaNonArrivata ? formatAmountInput(budget.bustaNonArrivata) : '',
                  );
                  setArriving(true);
                }}
                className="btn mr-2"
              >
                È arrivato lo stipendio
              </button>
              <button type="button" onClick={() => setEditing(true)} className="btn-2">
                Sposta la data
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="btn mr-2">
              Scopri quanto puoi spendere al giorno
            </button>
          )}
          <BalanceRestart />
        </div>
      </section>

      <ModalDialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Quando arriva lo stipendio"
      >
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
        subtitle={
          expected && `Viene salvato come busta paga di ${formatMonthLabel(expected.monthKey)}.`
        }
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
}> = ({ expected, budget }) => {
  const { alGiorno, disponibile, daysLate } = budget;
  const short = disponibile < 0;
  const text =
    alGiorno === null
      ? daysLate === 0
        ? 'da spendere, stipendio previsto oggi'
        : `da spendere, stipendio in ritardo di ${daysLate === 1 ? '1 giorno' : `${daysLate} giorni`}`
      : short
        ? `al giorno: non bastano fino al ${formatDayMonth(expected.data)}`
        : `al giorno fino al ${formatDayMonth(expected.data)}`;

  return (
    <>
      <RollingAmount
        value={alGiorno ?? disponibile}
        maxRem={HERO_REM}
        center
        className={`w-full ${short ? 'text-rose-600 dark:text-rose-400' : ''}`}
      />
      <h1 className="max-w-44 text-base leading-snug text-[var(--dim)] sm:max-w-52 sm:text-lg">{text}</h1>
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
    () => expected?.data ?? suggestSalaryDate(toLocalIsoDate(new Date()), usualDay),
  );
  const [monthKey, setMonthKey] = useState(expected?.monthKey ?? '');
  const current = getCurrentMonthKey();
  const options = [
    ...new Set([expected?.monthKey ?? current, current, nextMonthKey(current)]),
  ].sort();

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
