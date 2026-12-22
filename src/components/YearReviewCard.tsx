import React, { useMemo } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel, formatPercent } from '../utils/formatters';
import type { MonthTotals } from '../utils/monthComparison';
import {
  buildYearReview,
  latestReviewYear,
  MIN_MONTHS_FOR_ADVICE,
  monthRanges,
} from '../utils/yearReview';
import { ReportDownloadButton } from './ReportPanel';
import { CategoryBadge } from './ui/CategoryBadge';
import { Delta } from './ui/Delta';

const TOP_CATEGORIES = 5;

const TOTALS: { id: keyof MonthTotals; label: string; upIsGood: boolean }[] = [
  { id: 'entrate', label: 'Entrate', upIsGood: true },
  { id: 'uscite', label: 'Uscite', upIsGood: false },
  { id: 'avanzo', label: 'Avanzo', upIsGood: true },
  { id: 'investimenti', label: 'Investimenti', upIsGood: true },
];

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
    <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="font-semibold tabular-nums">{children}</dd>
  </div>
);

interface YearReviewCardProps {
  year: number;
  onSelectYear: (year: number) => void;
}

/** Com'è andato l'anno e cosa cambiare nel successivo, dai dati sul dispositivo. */
export const YearReviewCard: React.FC<YearReviewCardProps> = ({ year, onSelectYear }) => {
  const { state, timeline } = useFinance();
  const currentMonthKey = getCurrentMonthKey();
  const review = useMemo(
    () => buildYearReview(state, timeline, year, currentMonthKey),
    [state, timeline, year, currentMonthKey]
  );
  const suggestedYear = latestReviewYear(timeline.orderedMonths, currentMonthKey);
  const otherYear = suggestedYear !== null && suggestedYear !== year && (
    <button
      type="button"
      onClick={() => onSelectYear(suggestedYear)}
      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
    >
      Guarda il {suggestedYear}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );

  if (!review) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">Com’è andato il {year}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Non ci sono ancora movimenti del {year}.
        </p>
        {otherYear}
      </section>
    );
  }

  const { totals, previous, suggestions, biggestExpense, bestKey, worstKey } = review;
  const running = currentMonthKey.startsWith(String(year));
  const keptIn = (monthKey: string) => {
    const month = timeline.byKey[monthKey];
    return month.entrateTotali - month.usciteNette + month.investimentiMese;
  };

  return (
    <section
      aria-labelledby="year-review-title"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 id="year-review-title" className="text-base font-semibold">
        {running ? `Come sta andando il ${year}` : `Com’è andato il ${year}`}
      </h2>
      <div className="mt-1 space-y-1 text-xs text-amber-700 dark:text-amber-300">
        {review.missingKeys.length > 0 && (
          <p>
            Anno parziale: ci sono dati per {review.monthKeys.length}{' '}
            {review.monthKeys.length === 1 ? 'mese' : 'mesi'} su 12. Senza movimenti:{' '}
            {monthRanges(review.missingKeys)}.
          </p>
        )}
        {review.openKeys.length > 0 && (
          <p>
            Non ancora completo: {monthRanges(review.openKeys)}. È compreso nei totali, ma non nei
            confronti e nei suggerimenti.
          </p>
        )}
      </div>
      {otherYear}

      {review.keptPercent !== null && (
        <p className="mt-3 text-sm">
          {review.openKeys.length > 0 ? 'Nei mesi chiusi ' : 'Nell’anno '}
          {review.keptPercent >= 0
            ? 'hai tenuto o investito questa parte delle entrate: '
            : 'le spese hanno superato le entrate di questa parte: '}
          <strong>{formatPercent(Math.abs(review.keptPercent))}</strong>.
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {TOTALS.map((t) => (
          <div key={t.id} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.label}</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums">{formatCurrency(totals[t.id])}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
        L’avanzo è entrate meno uscite. Gli investimenti sono compresi nelle uscite.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold">Da ricordare</h3>
          <dl className="mt-1 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <Fact label="Saldo">
              {formatCurrency(review.balanceStart)} → {formatCurrency(review.balanceEnd)}
            </Fact>
            {Math.abs(review.rettifica) >= 0.005 && (
              <Fact label="di cui saldo reimpostato, non entrate o spese">
                {formatCurrency(review.rettifica)}
              </Fact>
            )}
            {bestKey && worstKey && (
              <>
                <Fact label={`Mese migliore: ${formatMonthLabel(bestKey)}`}>
                  {formatCurrency(keptIn(bestKey))}
                </Fact>
                <Fact label={`Mese più difficile: ${formatMonthLabel(worstKey)}`}>
                  {formatCurrency(keptIn(worstKey))}
                </Fact>
              </>
            )}
            {biggestExpense && (
              <Fact label={`Spesa più grande: ${biggestExpense.descrizione || 'Senza descrizione'}`}>
                {formatCurrency(biggestExpense.importo)}
              </Fact>
            )}
          </dl>
          {bestKey && (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Per i mesi conta quanto è rimasto prima di investire.
            </p>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold">Dove sono andati i soldi</h3>
          <ul className="mt-1 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {review.topCategories.slice(0, TOP_CATEGORIES).map((c) => (
              <li key={c.categoria} className="flex items-center justify-between gap-3 py-2">
                <CategoryBadge categoryName={c.categoria} categories={state.categories} compact />
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {formatCurrency(c.importo)}{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    ({formatPercent(c.percent)})
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {review.topCategories.length === 0 && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Nessuna spesa registrata.</p>
          )}
        </div>
      </div>

      {previous && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Rispetto al {year - 1}</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Solo i mesi chiusi presenti in entrambi gli anni: {monthRanges(previous.monthKeys)}.
          </p>
          <dl className="mt-1 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {TOTALS.map((t) => (
              <Fact key={t.id} label={t.label}>
                <Delta value={previous.now[t.id]} reference={previous.before[t.id]} upIsGood={t.upIsGood} />
              </Fact>
            ))}
          </dl>
        </div>
      )}

      <div className="mt-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Lightbulb className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          Cosa conviene cambiare nel {year + 1}
        </h3>
        {suggestions.length > 0 ? (
          <>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Calcolato su {review.closedCount} mesi chiusi
              {review.closedCount < 12 && ': con un anno intero le stime saranno più precise'}.
            </p>
            <ol className="mt-2 space-y-2">
              {suggestions.map((s) => (
                <li key={s.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-sm font-semibold">{s.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{s.text}</p>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {review.closedCount < MIN_MONTHS_FOR_ADVICE
              ? `Servono almeno ${MIN_MONTHS_FOR_ADVICE} mesi chiusi per dare suggerimenti affidabili: ora sono ${review.closedCount}.`
              : 'Dai tuoi numeri non emerge nulla da correggere.'}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ReportDownloadButton period={String(year)} label={`Scarica il PDF del ${year}`} />
      </div>
    </section>
  );
};
