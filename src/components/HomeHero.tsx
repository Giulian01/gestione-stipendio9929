import React from 'react';
import { ArrowDownLeft, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel, MONTH_NAMES_IT } from '../utils/formatters';
import { SpendingBar } from './ui/SpendingBar';

/** Riquadro principale della Home: il saldo e come sta andando il mese in corso. */
export const HomeHero: React.FC<{ onOpenMonth: (monthKey: string) => void }> = ({
  onOpenMonth,
}) => {
  const { state, timeline, updateSettings } = useFinance();
  const showNet = state.settings.mostraLiquiditaNetta;
  const debts = timeline.unpaidDebtsTotal;

  const latest = timeline.orderedMonths.at(-1);
  const saldo = latest?.saldoFinale ?? state.settings.saldoInizialePrimoMese;

  const currentKey = getCurrentMonthKey();
  const current = timeline.byKey[currentKey];
  const monthName = MONTH_NAMES_IT[Number(currentKey.split('-')[1]) - 1].toLowerCase();

  const pendingSalary = state.settings.stipendioAtteso;
  const pendingAmount = pendingSalary ? timeline.byKey[pendingSalary.monthKey]?.bustaNelSaldo ?? 0 : 0;

  const notes = [
    showNet && debts > 0 && `Già tolti ${formatCurrency(debts)} di debiti`,
    !showNet && debts > 0 && `Hai ${formatCurrency(debts)} di debiti da saldare`,
    latest && latest.monthKey > currentKey && `Conta anche ${formatMonthLabel(latest.monthKey)}`,
    pendingSalary &&
      pendingAmount > 0 &&
      `Compresa la busta di ${formatMonthLabel(pendingSalary.monthKey)}, non ancora arrivata`,
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="home-balance-title"
      className="rounded-3xl bg-linear-to-br from-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-900/20 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 id="home-balance-title" className="text-sm font-medium text-emerald-50">
          {showNet ? 'Saldo senza i debiti' : 'Saldo'}
        </h1>
        {debts > 0 && (
          <button
            type="button"
            onClick={() => updateSettings({ mostraLiquiditaNetta: !showNet })}
            aria-pressed={showNet}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              showNet ? 'bg-white text-emerald-800' : 'bg-black/20 text-white hover:bg-black/30'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Togli i debiti
          </button>
        )}
      </div>

      <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
        {formatCurrency(showNet ? saldo - debts : saldo)}
      </p>
      {notes.map((note) => (
        <p key={String(note)} className="mt-1 text-xs text-emerald-50">
          {note}
        </p>
      ))}

      <button
        type="button"
        onClick={() => onOpenMonth(currentKey)}
        aria-label={`Apri i movimenti di ${monthName}`}
        className="mt-5 block w-full rounded-2xl bg-black/20 p-3.5 text-left transition hover:bg-black/25"
      >
        <span className="grid grid-cols-2 gap-3">
          <span>
            <span className="flex items-center gap-1 text-xs text-emerald-50">
              <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Entrate di {monthName}
            </span>
            <span className="mt-0.5 block text-lg font-bold tabular-nums">
              {formatCurrency(current?.entrateTotali ?? 0)}
            </span>
          </span>
          <span>
            <span className="flex items-center gap-1 text-xs text-emerald-50">
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              Uscite di {monthName}
            </span>
            <span className="mt-0.5 block text-lg font-bold tabular-nums">
              {formatCurrency(current?.usciteNette ?? 0)}
            </span>
          </span>
        </span>
        <SpendingBar
          spent={current?.usciteNette ?? 0}
          available={current?.disponibilita ?? 0}
          onDark
        />
      </button>
    </section>
  );
};
