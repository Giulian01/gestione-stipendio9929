import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Equal } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCurrentMonthKey, getEffectiveCategory } from '../utils/financeEngine';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  formatPercent,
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
import { CategoryIcon } from './ui/CategoryBadge';

const METRICS: { id: MonthMetric; label: string; upIsGood: boolean }[] = [
  { id: 'uscite', label: 'Uscite', upIsGood: false },
  { id: 'entrate', label: 'Entrate', upIsGood: true },
  { id: 'avanzo', label: 'Avanzo', upIsGood: true },
  { id: 'investimenti', label: 'Investimenti', upIsGood: true },
];

const TOP_EXPENSES = 5;

const Delta: React.FC<{ value: number; reference: number; upIsGood: boolean }> = ({
  value,
  reference,
  upIsGood,
}) => {
  const difference = value - reference;
  if (Math.abs(difference) < 0.005) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
        <Equal className="h-3 w-3 shrink-0" aria-hidden="true" />
        uguale
      </span>
    );
  }
  const Icon = difference > 0 ? ArrowUp : ArrowDown;
  const good = difference > 0 === upIsGood;
  // Una percentuale su un riferimento nullo o negativo non avrebbe senso
  const percent = reference > 0 ? ` (${formatPercent((Math.abs(difference) / reference) * 100)})` : '';
  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${
        good ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
      }`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        {formatCurrency(Math.abs(difference))} in {difference > 0 ? 'più' : 'meno'}
        {percent}
      </span>
    </span>
  );
};

export const MonthComparisonCard: React.FC = () => {
  const { state, timeline } = useFinance();
  const currentMonthKey = getCurrentMonthKey();
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [target, setTarget] = useState<ComparisonTarget>('media');
  const [metric, setMetric] = useState<MonthMetric>('uscite');

  const months = timeline.orderedMonths;
  const available = useMemo(() => months.filter(hasMovements), [months]);
  const defaultMonth = available.filter((m) => m.monthKey <= currentMonthKey).at(-1) ?? available[0];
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
    [months, monthKey, validTarget, currentMonthKey]
  );

  const topExpenses = useMemo(
    () =>
      (state.months[monthKey]?.uscite ?? [])
        .filter((u) => u.importo > 0)
        .sort((a, b) => b.importo - a.importo)
        .slice(0, TOP_EXPENSES),
    [state.months, monthKey]
  );

  if (!selected || !comparison) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">Analisi del mese</h2>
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

  const biggestRise = categories.reduce((a, b) => (b.differenza > a.differenza ? b : a), categories[0]);
  const biggestDrop = categories.reduce((a, b) => (b.differenza < a.differenza ? b : a), categories[0]);
  const categoryScale = Math.max(1, ...categories.flatMap((c) => [c.importo, c.riferimento]));

  const selectClass =
    'min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800';
  const stepClass =
    'inline-flex min-w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800';

  return (
    <section
      aria-labelledby="month-comparison-title"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 id="month-comparison-title" className="text-base font-semibold">
        Analisi del mese
      </h2>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <label htmlFor="comparison-month">Mese</label>
          <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
            <button
              type="button"
              aria-label="Mese precedente con movimenti"
              disabled={index === 0}
              onClick={() => setChosenMonth(available[index - 1].monthKey)}
              className={stepClass}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <select
              id="comparison-month"
              value={monthKey}
              onChange={(e) => setChosenMonth(e.target.value)}
              className={selectClass}
            >
              {[...available].reverse().map((m) => (
                <option key={m.monthKey} value={m.monthKey}>
                  {formatMonthLabel(m.monthKey)}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Mese successivo con movimenti"
              disabled={index === available.length - 1}
              onClick={() => setChosenMonth(available[index + 1].monthKey)}
              className={stepClass}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <label htmlFor="comparison-target">Confronta con</label>
          <select
            id="comparison-target"
            value={validTarget}
            onChange={(e) => setTarget(e.target.value)}
            className={`${selectClass} text-slate-900 dark:text-slate-100`}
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

      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Valore nel grafico">
        {METRICS.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={metric === m.id}
            onClick={() => setMetric(m.id)}
            className={`rounded-xl border p-3 text-left ${
              metric === m.id
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-600'
            }`}
          >
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">{m.label}</span>
            <span className="mt-0.5 block text-lg font-bold">{formatCurrency(totals[m.id])}</span>
            {reference && (
              <span className="mt-0.5 block text-[11px]">
                <Delta value={totals[m.id]} reference={reference[m.id]} upIsGood={m.upIsGood} />
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
        {reference && `Confronto con: ${referenceLabel}. `}
        L’avanzo è entrate meno uscite del mese, senza il saldo riportato. Gli investimenti sono compresi nelle uscite.
      </p>

      <h3 className="mt-5 text-sm font-semibold">{metricInfo.label} mese per mese</h3>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Tocca una barra per analizzare quel mese
        {averageMonths.length > 0 &&
          `. Linea tratteggiata: media degli altri mesi, ${formatCurrency(averageValue)}`}
      </p>
      <div className="mt-2 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <XAxis
              dataKey="key"
              tickFormatter={(key: string) => MONTH_SHORT_IT[Number(key.slice(5)) - 1]}
              tick={{ fontSize: 11 }}
              stroke="#94a3b8"
              interval={0}
            />
            <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
            <Tooltip
              cursor={{ fill: '#94a3b8', fillOpacity: 0.15 }}
              labelFormatter={(key) => formatMonthLabel(String(key))}
              formatter={(value) => [formatCurrency(Number(value)), metricInfo.label]}
              contentStyle={{
                borderRadius: '0.75rem',
                borderColor: '#334155',
                backgroundColor: '#0f172a',
                color: '#f8fafc',
                fontSize: '12px',
              }}
              itemStyle={{ color: '#f8fafc' }}
            />
            <Bar
              dataKey="value"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              cursor="pointer"
              onClick={(_, i) => setChosenMonth(chartData[i].key)}
            >
              {chartData.map((d) => (
                <Cell key={d.key} fill={d.key === monthKey ? '#10b981' : '#94a3b8'} />
              ))}
            </Bar>
            {averageMonths.length > 0 && (
              <ReferenceLine y={averageValue} stroke="#64748b" strokeWidth={1.5} strokeDasharray="6 4" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h3 className="text-sm font-semibold">Categorie</h3>
          {reference && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Barra verde: {formatMonthLabel(monthKey)}. Barra grigia: {referenceLabel}.
            </p>
          )}
          <ul className="mt-2 space-y-3">
            {categories.map((c) => (
              <li key={c.categoria} className="text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                    <CategoryIcon
                      iconName={state.categories.find((cat) => cat.nome === c.categoria)?.icona}
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                    />
                    {c.categoria}
                  </span>
                  <span className="font-bold whitespace-nowrap tabular-nums">{formatCurrency(c.importo)}</span>
                </div>
                <div className="mt-1 space-y-0.5" aria-hidden="true">
                  <div
                    className="h-1.5 rounded-r-full bg-emerald-500"
                    style={{ width: `${(Math.max(0, c.importo) / categoryScale) * 100}%` }}
                  />
                  {reference && (
                    <div
                      className="h-1.5 rounded-r-full bg-slate-400"
                      style={{ width: `${(Math.max(0, c.riferimento) / categoryScale) * 100}%` }}
                    />
                  )}
                </div>
                {reference && (
                  <div className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-[11px]">
                    <Delta
                      value={c.importo}
                      reference={c.riferimento}
                      upIsGood={c.categoria === 'Investimenti'}
                    />
                    <span className="text-slate-500 tabular-nums dark:text-slate-400">
                      contro {formatCurrency(c.riferimento)}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5">
          <h3 className="text-sm font-semibold">Spese più grandi del mese</h3>
          {topExpenses.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Nessuna uscita registrata.</p>
          ) : (
            <ol className="mt-2 divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {topExpenses.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block font-medium">{u.descrizione || 'Senza descrizione'}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDateShort(u.data)} · {getEffectiveCategory(u, state.keywordRules)}
                    </span>
                  </span>
                  <span className="font-bold whitespace-nowrap tabular-nums">{formatCurrency(u.importo)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
};
