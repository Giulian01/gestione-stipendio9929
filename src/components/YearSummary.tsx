import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import {
  computeAnnualCompoundEstimate,
  getCurrentMonthKey,
  withCurrentYear,
} from '../utils/financeEngine';
import { formatCurrency, formatPercent, MONTH_NAMES_IT, MONTH_SHORT_IT } from '../utils/formatters';
import { latestReviewYear } from '../utils/yearReview';
import type { AppTab } from './Layout';
import { Bars } from './ui/Bars';
import { CategoryMeter } from './ui/CategoryMeter';
import { TrendLine } from './ui/TrendLine';

interface YearSummaryProps {
  onNavigateTab: (tab: AppTab, monthKey?: string) => void;
  onOpenYearReview: (year: number) => void;
}

/** L'anno in Home: si tocca un mese per vederne le cifre, altrimenti valgono tutti. */
export const YearSummary: React.FC<YearSummaryProps> = ({ onNavigateTab, onOpenYearReview }) => {
  const { state, timeline } = useFinance();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [monthKey, setMonthKey] = useState<string | null>(null);
  const [point, setPoint] = useState<number | null>(null);

  const months = useMemo(
    () => timeline.orderedMonths.filter((m) => m.year === year),
    [timeline.orderedMonths, year],
  );
  const chosen = months.findIndex((m) => m.monthKey === monthKey);
  const scope = useMemo(() => (chosen >= 0 ? [months[chosen]] : months), [months, chosen]);
  const sum = (pick: (m: (typeof months)[number]) => number) =>
    scope.reduce((total, m) => total + pick(m), 0);

  // Anno senza mesi registrati: il saldo resta quello dell'ultimo mese precedente
  const last = scope.at(-1) ?? timeline.orderedMonths.filter((m) => m.year < year).at(-1);
  const saldo = last?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const investiti = last?.investimentiCumulati ?? 0;
  const risparmi = last?.risparmi ?? 0;
  const debiti = timeline.unpaidDebtsTotal;
  const showNet = state.settings.mostraLiquiditaNetta;
  const reviewYear = latestReviewYear(timeline.orderedMonths, getCurrentMonthKey());

  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of scope) {
      for (const [name, value] of Object.entries(m.byCategory)) {
        totals.set(name, (totals.get(name) ?? 0) + value);
      }
    }
    const total = [...totals.values()].reduce((a, b) => a + b, 0);
    return [...totals]
      .filter(([, value]) => value !== 0)
      .map(([name, value]) => ({ name, value, percent: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [scope]);
  const biggest = Math.max(1, categories[0]?.value ?? 0);

  const monthName = (i: number) => MONTH_NAMES_IT[months[i].month - 1].toLowerCase();
  const wealthIndex = point ?? months.length - 1;

  const rows: [string, number, boolean?][] = [
    ['Entrate', sum((m) => m.entrateTotali)],
    ['Uscite', sum((m) => m.usciteNette)],
    ['ordinarie', sum((m) => m.usciteOrdinarie), true],
    ['imprevisti', sum((m) => m.usciteImprevisti), true],
    ['fisse', sum((m) => m.usciteRicorrenti), true],
    [showNet && debiti > 0 ? 'Saldo senza i debiti' : 'Saldo', showNet ? saldo - debiti : saldo],
    ['Investiti in tutto', investiti],
    ['investiti nel periodo', sum((m) => m.investimentiMese), true],
    [
      `resa stimata in un anno al ${formatPercent(state.settings.tassoAnnuoPercent, 2)}`,
      computeAnnualCompoundEstimate(investiti, state.settings.tassoAnnuoPercent),
      true,
    ],
    ...(risparmi > 0 ? [['Risparmi', risparmi] as [string, number]] : []),
    ['Patrimonio', saldo + investiti + risparmi],
    ...(debiti > 0 ? [['Debiti', debiti] as [string, number]] : []),
  ];

  return (
    <section aria-labelledby="year-title" className="sec">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="year-title" className="ttl">
          {chosen >= 0 ? `${MONTH_NAMES_IT[months[chosen].month - 1]} ${year}` : `Il tuo ${year}`}
        </h2>
        {chosen >= 0 ? (
          <button type="button" onClick={() => setMonthKey(null)} className="link min-h-11">
            Tutto l&apos;anno
          </button>
        ) : (
          <select
            aria-label="Anno"
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setMonthKey(null);
            }}
            className="field"
          >
            {withCurrentYear(timeline.yearsAvailable).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>

      {months.length > 0 && (
        <div className="mt-4">
          <p className="hint">Uscite mese per mese</p>
          <Bars
            items={months.map((m) => ({
              key: m.monthKey,
              value: m.usciteNette,
              label: MONTH_SHORT_IT[m.month - 1].toLowerCase(),
            }))}
            height={150}
            label="Scegli un mese"
            describe={(i) => `${monthName(i)}, uscite ${formatCurrency(months[i].usciteNette)}`}
            selected={chosen >= 0 ? chosen : null}
            onSelect={(i) => setMonthKey(months[i].monthKey)}
          />
        </div>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
        <div>
          <dl className="mt-5 space-y-2 tabular-nums">
            {rows.map(([label, value, detail]) => (
              <div
                key={label}
                className={`flex justify-between gap-4 ${
                  detail ? 'text-sm text-slate-500 dark:text-slate-400' : ''
                }`}
              >
                <dt className={detail ? 'pl-4' : ''}>{label}</dt>
                <dd className="shrink-0">{formatCurrency(value)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-2 flex flex-wrap">
            {chosen >= 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('month', months[chosen].monthKey)}
                className="btn-2"
              >
                Apri i movimenti
              </button>
            )}
            {chosen < 0 && reviewYear !== null && (
              <button type="button" onClick={() => onOpenYearReview(reviewYear)} className="btn-2">
                Com&apos;è andato il {reviewYear}
              </button>
            )}
            {debiti > 0 && (
              <button type="button" onClick={() => onNavigateTab('recurring')} className="btn-2">
                Gestisci i debiti
              </button>
            )}
          </div>
        </div>
        {categories.length > 0 && (
          <div>
            <h3 className="mt-6 text-lg font-medium">Dove sono andati</h3>
            <ul className="mt-3 space-y-4">
              {categories.map((c) => (
                <CategoryMeter
                  key={c.name}
                  name={c.name}
                  label={`${c.name}, ${formatPercent(c.percent)} delle uscite`}
                  percent={(c.value / biggest) * 100}
                  amount={<span className="font-semibold">{formatCurrency(c.value)}</span>}
                />
              ))}
            </ul>
          </div>
        )}
      </div>

      {chosen < 0 && months.length > 1 && (
        <div className="mt-8">
          <h3 className="flex justify-between gap-4 text-lg font-medium tabular-nums">
            <span>Patrimonio a {monthName(wealthIndex)}</span>
            <span>{formatCurrency(months[wealthIndex].patrimonioTotale)}</span>
          </h3>
          <p className="hint tabular-nums">
            {formatCurrency(months[wealthIndex].saldoFinale)} sul conto,{' '}
            {formatCurrency(months[wealthIndex].investimentiCumulati)} investiti
            {months[wealthIndex].risparmi > 0 &&
              `, ${formatCurrency(months[wealthIndex].risparmi)} nei risparmi`}
          </p>
          <div className="mt-3">
            <TrendLine
              values={months.map((m) => m.patrimonioTotale)}
              height={160}
              label="Scorri il patrimonio mese per mese"
              describe={(i) => `${monthName(i)}, ${formatCurrency(months[i].patrimonioTotale)}`}
              rest={months.length - 1}
              active={point}
              onActive={setPoint}
              ticks={[
                { index: 0, label: monthName(0) },
                { index: months.length - 1, label: monthName(months.length - 1) },
              ]}
            />
          </div>
        </div>
      )}
    </section>
  );
};
