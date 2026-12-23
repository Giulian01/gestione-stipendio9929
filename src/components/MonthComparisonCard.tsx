import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey, getEffectiveCategory } from '../utils/financeEngine';
import type { ExpenseFilter } from '../utils/expenseFilter';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  MONTH_SHORT_IT,
} from '../utils/formatters';
import {
  compareMonth,
  getAverageMonths,
  getChartMonths,
  hasMovements,
  monthTotals,
  rankBySpending,
  type ComparisonTarget,
  type MonthMetric,
} from '../utils/monthComparison';
import { MonthPaceChart } from './MonthPaceChart';
import { Bars } from './ui/Bars';
import { categoryLook } from '../utils/categoryStyle';
import { CategoryIcon } from './ui/CategoryIcon';
import { Hint } from './ui/Hint';
import { Delta } from './ui/Delta';

const METRICS: { id: MonthMetric; label: string; upIsGood: boolean }[] = [
  { id: 'uscite', label: 'Uscite', upIsGood: false },
  { id: 'entrate', label: 'Entrate', upIsGood: true },
  { id: 'avanzo', label: 'Avanzo', upIsGood: true },
  { id: 'investimenti', label: 'Investimenti', upIsGood: true },
];

const TOP_EXPENSES = 5;

export const MonthComparisonCard: React.FC<{
  onShowExpenses: (filter: ExpenseFilter) => void;
}> = ({ onShowExpenses }) => {
  const { state, timeline } = useFinance();
  const currentMonthKey = getCurrentMonthKey();
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [target, setTarget] = useState<ComparisonTarget>('media');
  const [metric, setMetric] = useState<MonthMetric>('uscite');

  const months = timeline.orderedMonths;
  const available = useMemo(() => months.filter(hasMovements), [months]);
  const defaultMonth =
    available.filter((m) => m.monthKey <= currentMonthKey).at(-1) ?? available[0];
  // Il mese scelto può sparire dopo un'importazione o un'eliminazione
  const selected = available.find((m) => m.monthKey === chosenMonth) ?? defaultMonth;
  const monthKey = selected?.monthKey ?? '';

  const validTarget =
    target === 'media' ||
    target === 'precedente' ||
    (target !== monthKey && available.some((m) => m.monthKey === target))
      ? target
      : 'media';

  const comparison = useMemo(
    () => compareMonth(months, monthKey, validTarget, currentMonthKey),
    [months, monthKey, validTarget, currentMonthKey],
  );

  const topExpenses = useMemo(
    () =>
      (state.months[monthKey]?.uscite ?? [])
        .filter((u) => u.importo > 0)
        .sort((a, b) => b.importo - a.importo)
        .slice(0, TOP_EXPENSES),
    [state.months, monthKey],
  );

  if (!selected || !comparison) {
    return (
      <section className="sec">
        <h2 className="ttl">Analisi del mese</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Registra entrate o uscite per vedere qui l’analisi e il confronto tra i mesi.
        </p>
      </section>
    );
  }

  const { totals, reference, referenceKeys, categories } = comparison;
  const index = available.indexOf(selected);
  const metricInfo = METRICS.find((m) => m.id === metric)!;
  const rank = rankBySpending(months, monthKey, currentMonthKey);
  const isOpen = monthKey >= currentMonthKey;

  const averageMonths = getAverageMonths(months, monthKey, currentMonthKey);
  const averageValue =
    averageMonths.reduce((sum, m) => sum + monthTotals(m)[metric], 0) / averageMonths.length;
  const chartData = getChartMonths(months, monthKey, currentMonthKey).map((m) => ({
    key: m.monthKey,
    value: Number(monthTotals(m)[metric].toFixed(2)),
  }));

  const referenceLabel =
    validTarget === 'media'
      ? referenceKeys.length === 1
        ? `${formatMonthLabel(referenceKeys[0])}, l’unico altro mese chiuso`
        : `media di altri ${referenceKeys.length} mesi`
      : formatMonthLabel(referenceKeys[0] ?? '');

  const biggestRise = categories.reduce(
    (a, b) => (b.differenza > a.differenza ? b : a),
    categories[0],
  );
  const biggestDrop = categories.reduce(
    (a, b) => (b.differenza < a.differenza ? b : a),
    categories[0],
  );
  const categoryScale = Math.max(1, ...categories.flatMap((c) => [c.importo, c.riferimento]));

  return (
    <section aria-labelledby="month-comparison-title" className="sec">
      <h2 id="month-comparison-title" className="ttl">
        Analisi del mese
      </h2>

      <div className="mt-2 flex items-center justify-between">
        <select
          aria-label="Mese da analizzare"
          value={monthKey}
          onChange={(e) => setChosenMonth(e.target.value)}
          className="field"
        >
          {[...available].reverse().map((m) => (
            <option key={m.monthKey} value={m.monthKey}>
              {formatMonthLabel(m.monthKey)}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Mese precedente con movimenti"
            disabled={index === 0}
            onClick={() => setChosenMonth(available[index - 1].monthKey)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--well)] disabled:opacity-30"
          >
            <ChevronLeft className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Mese successivo con movimenti"
            disabled={index === available.length - 1}
            onClick={() => setChosenMonth(available[index + 1].monthKey)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--well)] disabled:opacity-30"
          >
            <ChevronRight className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-x-3 text-slate-500 dark:text-slate-400">
          <label htmlFor="comparison-target">a confronto con</label>
          <select
            id="comparison-target"
            value={validTarget}
            onChange={(e) => setTarget(e.target.value)}
            className="field"
          >
            <option value="media">Media degli altri mesi</option>
            <option value="precedente">Mese precedente</option>
            <optgroup label="Un mese preciso">
              {[...available]
                .reverse()
                .filter((m) => m.monthKey !== monthKey)
                .map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {formatMonthLabel(m.monthKey)}
                  </option>
                ))}
            </optgroup>
          </select>
        </div>
      </div>

      <div className="mt-3 space-y-1 text-sm">
        {isOpen && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {formatMonthLabel(monthKey)} non è ancora finito: i totali possono cambiare.
          </p>
        )}
        {rank && (
          <p>
            {rank.position === 1
              ? `È il mese con più uscite su ${rank.total}.`
              : rank.position === rank.total
                ? `È il mese con meno uscite su ${rank.total}.`
                : `È il ${rank.position}° mese con più uscite su ${rank.total}.`}
          </p>
        )}
        {reference ? (
          <>
            {biggestRise?.differenza >= 0.005 && (
              <p>
                L’aumento più grande è in <strong>{biggestRise.categoria}</strong>:{' '}
                {formatCurrency(biggestRise.differenza)} in più.
              </p>
            )}
            {biggestDrop?.differenza <= -0.005 && (
              <p>
                Il calo più grande è in <strong>{biggestDrop.categoria}</strong>:{' '}
                {formatCurrency(-biggestDrop.differenza)} in meno.
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Non c’è ancora un altro mese con cui fare questo confronto.
          </p>
        )}
      </div>

      <div
        className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4"
        role="group"
        aria-label="Valore nel grafico"
      >
        {METRICS.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={metric === m.id}
            onClick={() => setMetric(m.id)}
            className="flex flex-col items-start rounded-2xl border-2 border-transparent bg-[var(--well)] p-3 text-left aria-pressed:border-[var(--accent)]"
          >
            <span className="hint block">{m.label}</span>
            <span className="block text-xl font-bold tabular-nums">
              {formatCurrency(totals[m.id])}
            </span>
            {reference && (
              <span className="block text-sm">
                <Delta value={totals[m.id]} reference={reference[m.id]} upIsGood={m.upIsGood} />
              </span>
            )}
          </button>
        ))}
      </div>
      <Hint id="avanzo" className="mt-3">
        L’avanzo è entrate meno uscite del mese, senza il saldo riportato. Gli investimenti sono
        compresi nelle uscite.
      </Hint>

      <MonthPaceChart
        key={monthKey}
        monthKey={monthKey}
        referenceKeys={referenceKeys}
        isAverage={validTarget === 'media' && referenceKeys.length > 1}
      />

      <h3 className="mt-8 text-lg font-medium">{metricInfo.label} mese per mese</h3>
      {averageMonths.length > 0 && (
        <p className="hint tabular-nums">
          in media {formatCurrency(averageValue)}, la linea tratteggiata
        </p>
      )}
      <div className="mt-3">
        <Bars
          items={chartData.map((d) => ({
            key: d.key,
            value: d.value,
            label: MONTH_SHORT_IT[Number(d.key.slice(5)) - 1].toLowerCase(),
          }))}
          height={190}
          label="Scegli il mese da analizzare"
          describe={(i) =>
            `${formatMonthLabel(chartData[i].key)}, ${formatCurrency(chartData[i].value)}`
          }
          selected={chartData.findIndex((d) => d.key === monthKey)}
          onSelect={(i) => setChosenMonth(chartData[i].key)}
          average={averageMonths.length > 0 ? averageValue : undefined}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h3 className="text-lg font-medium">Categorie</h3>
          <p className="hint">Tocca una categoria per vedere le sue spese.</p>
          <ul className="mt-3 space-y-5">
            {categories.map((c) => (
              <li key={c.categoria}>
                <button
                  type="button"
                  onClick={() =>
                    onShowExpenses({
                      title: c.categoria,
                      monthKeys: [monthKey],
                      categoria: c.categoria,
                    })
                  }
                  className="flex w-full items-center gap-3 text-left"
                >
                  <CategoryIcon name={c.categoria} />
                  <span className="block min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="min-w-0 truncate font-semibold">{c.categoria}</span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatCurrency(c.importo)}
                      </span>
                    </span>
                    <span className="relative mt-1 block h-4" aria-hidden="true">
                      <span className="absolute inset-x-0 top-[3px] h-2.5 rounded-full bg-[var(--track)]" />
                      <span
                        className="absolute top-[3px] left-0 h-2.5 rounded-full transition-[width] duration-500"
                        style={{
                          width: `${(Math.max(0, c.importo) / categoryScale) * 100}%`,
                          backgroundColor: categoryLook(state.categories, c.categoria).colore,
                        }}
                      />
                      {reference && (
                        <span
                          className="absolute top-0 h-4 w-1 rounded-full bg-[var(--ink)] ring-2 ring-[var(--card)]"
                          style={{
                            left: `min(${(Math.max(0, c.riferimento) / categoryScale) * 100}%, 100% - 4px)`,
                          }}
                        />
                      )}
                    </span>
                    {reference && (
                      <span className="mt-0.5 block text-sm">
                        <Delta
                          value={c.importo}
                          reference={c.riferimento}
                          upIsGood={c.categoria === 'Investimenti'}
                        />
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className="h-5 w-5 shrink-0 text-[var(--dim)]"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
          {reference && (
            <Hint id="tacca" className="mt-4">
              Tacca scura: {referenceLabel}.
            </Hint>
          )}
        </div>

        <div className="lg:col-span-5">
          <h3 className="text-lg font-medium">Spese più grandi del mese</h3>
          {topExpenses.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Nessuna uscita registrata.
            </p>
          ) : (
            <ol className="rows mt-1 text-sm">
              {topExpenses.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-2">
                  <CategoryIcon
                    name={getEffectiveCategory(u, state.keywordRules)}
                    className="h-9 w-9"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block">{u.descrizione || 'Senza descrizione'}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateShort(u.data)}, {getEffectiveCategory(u, state.keywordRules)}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                    {formatCurrency(u.importo)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
};
