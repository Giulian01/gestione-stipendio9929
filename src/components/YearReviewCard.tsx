import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { ExpenseFilter } from '../utils/expenseFilter';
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
import { CategoryIcon } from './ui/CategoryIcon';
import { Hint } from './ui/Hint';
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
    <dd className="font-medium tabular-nums">{children}</dd>
  </div>
);

interface YearReviewCardProps {
  year: number;
  onSelectYear: (year: number) => void;
  onShowExpenses: (filter: ExpenseFilter) => void;
}

/** Com'è andato l'anno e cosa cambiare nel successivo, dai dati sul dispositivo. */
export const YearReviewCard: React.FC<YearReviewCardProps> = ({
  year,
  onSelectYear,
  onShowExpenses,
}) => {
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
      className="btn-2 mt-1"
    >
      Guarda il {suggestedYear}
    </button>
  );

  if (!review) {
    return (
      <section className="sec">
        <h2 className="ttl">Com’è andato il {year}</h2>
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
      className="sec"
    >
      <h2 id="year-review-title" className="ttl">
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

      <dl className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {TOTALS.map((t) => (
          <div key={t.id} className="rounded-2xl bg-[var(--well)] p-3">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.label}</dt>
            <dd className="mt-0.5 text-xl font-bold tabular-nums">{formatCurrency(totals[t.id])}</dd>
          </div>
        ))}
      </dl>
      <Hint id="avanzo-anno" className="mt-3">
        L’avanzo è entrate meno uscite. Gli investimenti sono compresi nelle uscite.
      </Hint>

      <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-medium">Da ricordare</h3>
          <dl className="rows mt-2">
            <Fact label="Saldo">
              da {formatCurrency(review.balanceStart)} a {formatCurrency(review.balanceEnd)}
            </Fact>
            {Math.abs(review.rettifica) >= 0.005 && (
              <Fact label="di cui saldo reimpostato, non entrate o spese">
                {formatCurrency(review.rettifica)}
              </Fact>
            )}
            {Math.abs(review.versoRisparmi) >= 0.005 && (
              <Fact label={review.versoRisparmi > 0 ? 'passati ai risparmi, non spesi' : 'ripresi dai risparmi'}>
                {formatCurrency(Math.abs(review.versoRisparmi))}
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
            <Hint id="mesi-anno" className="mt-1">
              Per i mesi conta quanto è rimasto prima di investire.
            </Hint>
          )}
        </div>

        <div>
          <h3 className="text-lg font-medium">Dove sono andati i soldi</h3>
          <ul className="rows mt-2">
            {review.topCategories.slice(0, TOP_CATEGORIES).map((c) => (
              <li key={c.categoria}>
                <button
                  type="button"
                  onClick={() =>
                    onShowExpenses({
                      title: c.categoria,
                      monthKeys: review.monthKeys,
                      categoria: c.categoria,
                      senzaInvestimenti: true,
                    })
                  }
                  className="flex w-full items-center gap-3 py-2 text-left"
                >
                  <CategoryIcon name={c.categoria} className="h-9 w-9" />
                  <span className="min-w-0 flex-1 truncate">{c.categoria}</span>
                  <span className="font-medium whitespace-nowrap tabular-nums">
                    {formatCurrency(c.importo)}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      ({formatPercent(c.percent)})
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[var(--dim)]" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {review.topCategories.length === 0 && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Nessuna spesa registrata.</p>
          )}
        </div>
      </div>

      {previous && (
        <div className="mt-8">
          <h3 className="text-lg font-medium">Rispetto al {year - 1}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Solo i mesi chiusi presenti in entrambi gli anni: {monthRanges(previous.monthKeys)}.
          </p>
          <dl className="rows mt-2">
            {TOTALS.map((t) => (
              <Fact key={t.id} label={t.label}>
                <Delta value={previous.now[t.id]} reference={previous.before[t.id]} upIsGood={t.upIsGood} />
              </Fact>
            ))}
          </dl>
        </div>
      )}

      <div className="mt-8">
        <h3 className="text-lg font-medium">
              Cosa conviene cambiare nel {year + 1}
        </h3>
        {suggestions.length > 0 ? (
          <>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Calcolato su {review.closedCount} mesi chiusi
              {review.closedCount < 12 && ': con un anno intero le stime saranno più precise'}.
            </p>
            <ol className="rows mt-2">
              {suggestions.map((s) => (
                <li key={s.id} className="py-3">
                  <p className="font-medium">{s.title}</p>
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
