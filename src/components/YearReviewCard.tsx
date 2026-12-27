import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey, toLocalIsoDate } from '../utils/financeEngine';
import { nomeMeseConA } from '../utils/curiosita';
import { formatCurrency, formatDayMonth, formatWholeCurrency } from '../utils/formatters';
import type { MonthTotals } from '../utils/monthComparison';
import {
  buildYearReview,
  latestReviewYear,
  MIN_MONTHS_FOR_ADVICE,
  monthRanges,
} from '../utils/yearReview';
import { yearDays, yearRecords } from '../utils/yearDays';
import { ReportDownloadButton } from './ReportPanel';
import { Delta } from './ui/Delta';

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

const il = (date: string) => (/-(08|11)$/.test(date) ? 'l’' : 'il ');
/** "tra il 3 e l'11 marzo" */
function betweenDays(from: string, to: string): string {
  const start =
    from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : formatDayMonth(from);
  return `tra ${il(from)}${start} e ${il(to)}${formatDayMonth(to)}`;
}

interface YearReviewCardProps {
  year: number;
  onSelectYear: (year: number) => void;
}

/** Com'è andato l'anno e cosa cambiare nel successivo, dai dati sul dispositivo. */
export const YearReviewCard: React.FC<YearReviewCardProps> = ({ year, onSelectYear }) => {
  const { state, timeline } = useFinance();
  const currentMonthKey = getCurrentMonthKey();
  const today = toLocalIsoDate(new Date());
  const review = useMemo(
    () => buildYearReview(state, timeline, year, currentMonthKey),
    [state, timeline, year, currentMonthKey],
  );
  const suggestedYear = latestReviewYear(timeline.orderedMonths, currentMonthKey);
  const otherYear = suggestedYear !== null && suggestedYear !== year && (
    <button type="button" onClick={() => onSelectYear(suggestedYear)} className="btn-2 mt-1">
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

  const { totals, previous, suggestions, biggestExpense, bestKey } = review;
  const running = currentMonthKey.startsWith(String(year));
  const keptIn = (monthKey: string) => {
    const month = timeline.byKey[monthKey];
    return month.entrateTotali - month.usciteNette + month.investimentiMese;
  };

  const { quiet, lightest, fuel } = yearRecords(
    state,
    timeline.orderedMonths,
    yearDays(state, year, today),
    year,
    today,
  );
  // Solo quelli che ci sono: con pochi dati la lista è più corta
  const records: { value: string; text: string }[] = [
    ...(quiet && quiet.days > 1
      ? [
          {
            value: `${quiet.days} giorni`,
            text: `di fila senza spese, fisse a parte, ${betweenDays(quiet.from, quiet.to)}`,
          },
        ]
      : []),
    ...(lightest
      ? [
          {
            value: formatWholeCurrency(lightest.value),
            text: `spesi ${nomeMeseConA(lightest.monthKey)}, il mese più leggero`,
          },
        ]
      : []),
    ...(fuel
      ? [
          {
            value: formatWholeCurrency(fuel.value),
            text: `di benzina ${nomeMeseConA(fuel.monthKey)}, il minimo dell’anno`,
          },
        ]
      : []),
    ...(bestKey
      ? [
          {
            value: formatWholeCurrency(keptIn(bestKey)),
            text: `rimasti ${nomeMeseConA(bestKey)} prima di investire, il mese migliore`,
          },
        ]
      : []),
    ...(biggestExpense
      ? [
          {
            value: formatWholeCurrency(biggestExpense.importo),
            text: `per ${biggestExpense.descrizione || 'una voce senza descrizione'}, la spesa più grossa`,
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby="year-review-title" className="sec">
      <h2 id="year-review-title" className="ttl">
        {running ? `Come sta andando il ${year}` : `Com’è andato il ${year}`}
      </h2>
      {otherYear}

      {review.keptPercent !== null && (
        <p className="mt-2 text-lg leading-snug">
          {review.keptPercent >= 0 ? (
            <>
              Di ogni 100 € entrati ne hai tenuti o investiti{' '}
              <strong>{Math.round(review.keptPercent)}</strong>.
            </>
          ) : (
            <>
              Ogni 100 € entrati ne hai spesi{' '}
              <strong>{Math.round(100 - review.keptPercent)}</strong>.
            </>
          )}
        </p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        {TOTALS.map((t) => (
          <div key={t.id}>
            <dd className="text-xl font-bold tabular-nums">{formatCurrency(totals[t.id])}</dd>
            <dt className="text-sm text-[var(--dim)]">{t.label}</dt>
          </div>
        ))}
      </dl>
      <p className="hint mt-4 tabular-nums">
        Sul conto sei {review.balanceEnd >= review.balanceStart ? 'salito' : 'sceso'} da{' '}
        {formatCurrency(review.balanceStart)} a {formatCurrency(review.balanceEnd)}
        {Math.abs(review.versoRisparmi) >= 0.005 &&
          `, ${review.versoRisparmi > 0 ? 'più' : 'con'} ${formatCurrency(Math.abs(review.versoRisparmi))} ${
            review.versoRisparmi > 0 ? 'messi nei risparmi' : 'ripresi dai risparmi'
          }`}
        {Math.abs(review.rettifica) >= 0.005 &&
          `. ${formatCurrency(review.rettifica)} vengono dal saldo reimpostato`}
        .{review.missingKeys.length > 0 && ` Mancano i dati di ${monthRanges(review.missingKeys)}.`}
        {review.openKeys.length > 0 &&
          ` ${review.openKeys.length === 1 ? 'Conta' : 'Contano'} anche ${monthRanges(review.openKeys)}, non ancora ${review.openKeys.length === 1 ? 'chiuso' : 'chiusi'}.`}
      </p>

      <h3 className="mt-8 text-lg font-medium">Record personali</h3>
      <ul className="mt-1">
        {records.map(({ value, text }) => (
          <li key={text} className="flex items-baseline gap-4 py-1.5">
            <strong className="w-24 shrink-0 text-xl tracking-tight tabular-nums">{value}</strong>
            <span className="min-w-0">{text}</span>
          </li>
        ))}
      </ul>

      {previous && (
        <div className="mt-8">
          <h3 className="text-lg font-medium">Rispetto al {year - 1}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Solo i mesi chiusi presenti in entrambi gli anni: {monthRanges(previous.monthKeys)}.
          </p>
          <dl className="rows mt-2">
            {TOTALS.map((t) => (
              <Fact key={t.id} label={t.label}>
                <Delta
                  value={previous.now[t.id]}
                  reference={previous.before[t.id]}
                  upIsGood={t.upIsGood}
                />
              </Fact>
            ))}
          </dl>
        </div>
      )}

      <div className="mt-8">
        <h3 className="text-lg font-medium">Cosa cambierei nel {year + 1}</h3>
        {suggestions.length > 0 ? (
          <div className="rows mt-1">
            {suggestions.map((s) => (
              <details key={s.id}>
                <summary className="cursor-pointer py-3 font-medium">{s.title}</summary>
                <p className="hint pb-3">{s.text}</p>
              </details>
            ))}
          </div>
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
