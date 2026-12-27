import React, { useMemo, useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import {
  getCurrentMonthKey,
  getEffectiveCategory,
  projectWealth,
  withCurrentYear,
} from '../../utils/financeEngine';
import { formatCurrency, formatPercent, MONTH_SHORT_IT } from '../../utils/formatters';
import { normalizeKey } from '../../utils/normalizer';
import { MonthComparisonCard } from '../MonthComparisonCard';
import { latestReviewYear } from '../../utils/yearReview';
import type { ExpenseFilter } from '../../utils/expenseFilter';
import { ExpenseListDialog } from '../ExpenseListDialog';
import type { QuickAddEditTarget } from '../QuickAddModal';
import { CategoryTrends } from '../CategoryTrends';
import { CarCosts } from '../CarCosts';
import { SpendHabits } from '../SpendHabits';
import { SpendTypesChart } from '../SpendTypesChart';
import { WealthTrend } from '../WealthTrend';
import { YearCalendar } from '../YearCalendar';
import { YearReviewCard } from '../YearReviewCard';
import { CategoryIcon } from '../ui/CategoryIcon';

const SECTIONS = ['Mese', 'Anno', 'Auto'] as const;

export const AnalysisView: React.FC<{ onEditExpense: (target: QuickAddEditTarget) => void }> = ({
  onEditExpense,
}) => {
  const { state, timeline } = useFinance();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('Mese');
  // A gennaio l'anno nuovo dice ancora poco: si parte da quello appena finito
  const [selectedYear, setSelectedYear] = useState<number>(
    () =>
      latestReviewYear(timeline.orderedMonths, getCurrentMonthKey()) ?? new Date().getFullYear(),
  );
  const [onlyRelevant, setOnlyRelevant] = useState<boolean>(false);
  const [descQuery, setDescQuery] = useState('');
  /** Argomento toccato, di cui si vedono le spese. */
  const [shownExpenses, setShownExpenses] = useState<ExpenseFilter | null>(null);

  const yearMonths = useMemo(
    () => timeline.orderedMonths.filter((m) => m.year === selectedYear),
    [timeline.orderedMonths, selectedYear],
  );
  const yearKeys = yearMonths.map((m) => m.monthKey);

  const years = withCurrentYear(timeline.yearsAvailable);

  // 1. Description Ranking
  const descriptionRanking = useMemo(() => {
    const map = new Map<
      string,
      { label: string; descrizione: string; total: number; count: number; primaryCat: string }
    >();

    for (const cm of yearMonths) {
      const mData = state.months[cm.monthKey];
      if (!mData) continue;
      for (const u of mData.uscite) {
        const rawLabel = u.descrizione.trim();
        const key = rawLabel ? normalizeKey(rawLabel) : '__senza_descrizione__';
        const displayLabel = rawLabel || 'Senza descrizione';
        const cat = getEffectiveCategory(u, state.keywordRules);
        const existing = map.get(key);
        if (existing) {
          existing.total += u.importo;
          existing.count += 1;
        } else {
          map.set(key, {
            label: displayLabel,
            descrizione: rawLabel,
            total: u.importo,
            count: 1,
            primaryCat: cat,
          });
        }
      }
    }

    const totalSpend = Array.from(map.values()).reduce((a, b) => a + b.total, 0);
    const threshold = state.settings.sogliaSpeseRilevanti;

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avg: item.count > 0 ? item.total / item.count : 0,
        percent: totalSpend > 0 ? (item.total / totalSpend) * 100 : 0,
        isRelevant: item.total >= threshold,
      }))
      .sort((a, b) => b.total - a.total);
  }, [yearMonths, state.months, state.keywordRules, state.settings.sogliaSpeseRilevanti]);

  const filteredDescriptions = useMemo(() => {
    const q = descQuery.trim().toLowerCase();
    return descriptionRanking.filter((item) => {
      if (onlyRelevant && !item.isRelevant) return false;
      if (
        q &&
        !item.label.toLowerCase().includes(q) &&
        !item.primaryCat.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [descriptionRanking, onlyRelevant, descQuery]);

  // 2. Matrix Categories x Months
  const categoryMatrix = useMemo(() => {
    const grandYearTotal = yearMonths.reduce((a, m) => a + m.usciteNette, 0);
    const monthCount = Math.max(1, yearMonths.length);

    const rows = state.categories
      .map((cat) => {
        const cells = yearMonths.map((m) => m.byCategory[cat.nome] ?? 0);
        const total = cells.reduce((a, b) => a + b, 0);
        return {
          category: cat,
          cells,
          total,
          avg: total / monthCount,
          pct: grandYearTotal > 0 ? (total / grandYearTotal) * 100 : 0,
        };
      })
      .filter((row) => row.total !== 0);

    const monthlyTotals = yearMonths.map((m) => m.usciteNette);
    return {
      rows,
      monthlyTotals,
      grandYearTotal,
      grandAvg: grandYearTotal / monthCount,
    };
  }, [yearMonths, state.categories]);

  // 3. Investment Projections
  const investments = useMemo(() => {
    const inv = yearMonths.reduce((a, m) => a + m.investimentiMese, 0);

    const latestMonth = timeline.orderedMonths[timeline.orderedMonths.length - 1];
    const currentPrincipal = latestMonth ? latestMonth.investimentiCumulati : 0;
    const avgMonthlyPac = yearMonths.length > 0 ? inv / yearMonths.length : 0;

    const projections = [1, 3, 5, 10].map((yrs) => ({
      years: yrs,
      projected: projectWealth(
        currentPrincipal,
        avgMonthlyPac,
        state.settings.tassoAnnuoPercent,
        yrs,
      ),
    }));

    return {
      currentPrincipal,
      avgMonthlyPac,
      projections,
    };
  }, [yearMonths, timeline.orderedMonths, state.settings.tassoAnnuoPercent]);

  return (
    <div>
      <div
        role="group"
        aria-label="Cosa analizzare"
        className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-[var(--card)] p-1 lg:w-96"
      >
        {SECTIONS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={section === name}
            onClick={() => setSection(name)}
            className="opt bg-transparent! aria-pressed:bg-[var(--accent)]!"
          >
            {name}
          </button>
        ))}
      </div>

      {section === 'Mese' && <MonthComparisonCard onShowExpenses={setShownExpenses} />}
      {section === 'Auto' && <CarCosts onShowExpenses={setShownExpenses} />}
      {section === 'Anno' && (
        <>
          {years.length > 1 && (
            <select
              aria-label="Anno da guardare"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="field mb-4 bg-[var(--card)]!"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
          <YearCalendar
            key={`g-${selectedYear}`}
            year={selectedYear}
            onEditExpense={onEditExpense}
          />

          <YearReviewCard year={selectedYear} onSelectYear={setSelectedYear} />

          <section className="sec grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2">
            <SpendTypesChart
              months={yearMonths}
              year={selectedYear}
              onShowExpenses={setShownExpenses}
            />
            <div>
              <WealthTrend key={selectedYear} months={yearMonths} />
              {investments.currentPrincipal > 0 && (
                <details className="mt-3">
                  <summary className="link min-h-11 cursor-pointer py-2.5">
                    Se continui a investire così
                  </summary>
                  <p className="hint">
                    {formatCurrency(investments.avgMonthlyPac)} al mese, contando il{' '}
                    {formatPercent(state.settings.tassoAnnuoPercent, 2)} all&apos;anno scelto nelle
                    opzioni.
                  </p>
                  <dl className="mt-3 space-y-2 tabular-nums">
                    {investments.projections.map((p) => (
                      <div key={p.years} className="flex justify-between gap-4">
                        <dt>
                          Tra {p.years} {p.years === 1 ? 'anno' : 'anni'}
                        </dt>
                        <dd className="font-semibold">{formatCurrency(p.projected)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </div>
          </section>

          <section className="sec">
            <h2 className="ttl">Come cambia ogni categoria</h2>
            <CategoryTrends
              key={selectedYear}
              months={yearMonths}
              onShowExpenses={setShownExpenses}
            />
          </section>

          <SpendHabits months={yearMonths} year={selectedYear} />

          <section className="sec">
            <details>
              <summary className="ttl min-h-11 cursor-pointer py-2">
                Tutte le cifre in tabella
              </summary>
              <h3 className="mt-3 mb-3 text-lg font-medium">Categorie mese per mese</h3>

              <div
                tabIndex={0}
                role="region"
                aria-label={`Matrice categorie per mesi ${selectedYear}`}
                className="table-wrapper"
              >
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead className="text-sm text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="sticky left-0 z-10 bg-[var(--card)] py-2.5 pr-3 font-medium">
                        Categoria
                      </th>
                      {yearMonths.map((m) => (
                        <th
                          key={m.monthKey}
                          className="whitespace-nowrap px-3 py-2.5 text-right font-medium"
                        >
                          {MONTH_SHORT_IT[m.month - 1]}
                        </th>
                      ))}
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                        Totale
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                        Media
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">%</th>
                    </tr>
                  </thead>
                  <tbody className="[&_td]:border-t [&_td]:border-[var(--line)] [&_th]:border-t [&_th]:border-[var(--line)]">
                    {categoryMatrix.rows.map((row) => (
                      <tr key={row.category.id}>
                        <th className="sticky left-0 z-10 bg-[var(--card)] py-2 pr-3 font-normal whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setShownExpenses({
                                title: row.category.nome,
                                monthKeys: yearKeys,
                                categoria: row.category.nome,
                              })
                            }
                            className="flex items-center gap-2 hover:underline"
                          >
                            <CategoryIcon name={row.category.nome} className="h-7 w-7" />
                            {row.category.nome}
                          </button>
                        </th>
                        {row.cells.map((val, idx) => (
                          <td
                            key={yearMonths[idx].monthKey}
                            className="whitespace-nowrap text-right tabular-nums text-slate-800 dark:text-slate-200"
                          >
                            {val !== 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShownExpenses({
                                    title: row.category.nome,
                                    monthKeys: [yearMonths[idx].monthKey],
                                    categoria: row.category.nome,
                                  })
                                }
                                className="w-full px-3 py-2 text-right hover:underline"
                              >
                                {formatCurrency(val)}
                              </button>
                            )}
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                          {formatCurrency(row.total)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCurrency(row.avg)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                          {formatPercent(row.pct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="[&_td]:border-t [&_th]:border-t [&_td]:border-[var(--ink)] [&_th]:border-[var(--ink)]">
                    <tr>
                      <th className="sticky left-0 z-10 bg-[var(--card)] py-2.5 pr-3 font-medium">
                        Totale
                      </th>
                      {categoryMatrix.monthlyTotals.map((tot, idx) => (
                        <td
                          key={yearMonths[idx].monthKey}
                          className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums"
                        >
                          {formatCurrency(tot)}
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(categoryMatrix.grandYearTotal)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(categoryMatrix.grandAvg)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        100,0%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="mt-8 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-medium">Voce per voce</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <input
                      type="search"
                      placeholder="Cerca una voce"
                      value={descQuery}
                      onChange={(e) => setDescQuery(e.target.value)}
                      aria-label="Cerca una voce"
                      className="field"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setOnlyRelevant((v) => !v)}
                    aria-pressed={onlyRelevant}
                    className="opt"
                  >
                    Solo da {state.settings.sogliaSpeseRilevanti} € in su
                  </button>
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Classifica descrizioni"
                className="table-wrapper max-h-[480px]"
              >
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead className="text-sm text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-3 font-medium">
                        <span className="sr-only">Posizione</span>
                      </th>
                      <th className="px-3 py-2.5 font-medium">Descrizione</th>
                      <th className="px-3 py-2.5 font-medium">Categoria</th>
                      <th className="px-3 py-2.5 text-right font-medium">Volte</th>
                      <th className="px-3 py-2.5 text-right font-medium">Media</th>
                      <th className="px-3 py-2.5 text-right font-medium">Totale</th>
                    </tr>
                  </thead>
                  <tbody className="[&_td]:border-t [&_td]:border-[var(--line)] [&_th]:border-t [&_th]:border-[var(--line)]">
                    {filteredDescriptions.map((item, idx) => (
                      <tr key={item.label + idx}>
                        <td className="py-2 pr-3 text-slate-500 tabular-nums dark:text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-1 font-medium">
                          <button
                            type="button"
                            onClick={() =>
                              setShownExpenses({
                                title: item.label,
                                monthKeys: yearKeys,
                                descrizione: item.descrizione,
                              })
                            }
                            className="w-full py-1 text-left hover:underline"
                          >
                            {item.label}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-2">
                            <CategoryIcon name={item.primaryCat} className="h-7 w-7" />
                            {item.primaryCat}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.count}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCurrency(item.avg)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-medium tabular-nums ${
                            item.total < 0 ? 'text-emerald-600 dark:text-emerald-400' : ''
                          }`}
                        >
                          {formatCurrency(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        </>
      )}

      {shownExpenses && (
        <ExpenseListDialog
          filter={shownExpenses}
          onClose={() => setShownExpenses(null)}
          onEditExpense={onEditExpense}
        />
      )}
    </div>
  );
};
