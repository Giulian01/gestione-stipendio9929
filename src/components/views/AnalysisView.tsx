import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Filter, Search, TrendingUp } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  computeAnnualCompoundEstimate,
  getEffectiveCategory,
  projectWealth,
  withCurrentYear,
} from '../../utils/financeEngine';
import { formatCurrency, formatPercent, MONTH_SHORT_IT } from '../../utils/formatters';
import { normalizeKey } from '../../utils/normalizer';
import { MonthComparisonCard } from '../MonthComparisonCard';
import { YearReviewCard } from '../YearReviewCard';
import { CategoryIcon } from '../ui/CategoryBadge';

interface AnalysisViewProps {
  /** Apre la scheda sul riepilogo di questo anno. */
  reviewYear?: number | null;
}

export const AnalysisView: React.FC<AnalysisViewProps> = ({ reviewYear = null }) => {
  const { state, timeline } = useFinance();
  const [selectedYear, setSelectedYear] = useState<number>(
    () => reviewYear ?? new Date().getFullYear()
  );
  const yearSection = useRef<HTMLElement>(null);
  const [onlyRelevant, setOnlyRelevant] = useState<boolean>(false);
  const [descQuery, setDescQuery] = useState('');

  useEffect(() => {
    if (reviewYear !== null) yearSection.current?.scrollIntoView();
  }, [reviewYear]);

  const yearMonths = useMemo(
    () => timeline.orderedMonths.filter((m) => m.year === selectedYear),
    [timeline.orderedMonths, selectedYear]
  );

  // 1. Description Ranking
  const descriptionRanking = useMemo(() => {
    const map = new Map<
      string,
      { label: string; total: number; count: number; primaryCat: string }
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
      if (q && !item.label.toLowerCase().includes(q) && !item.primaryCat.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [descriptionRanking, onlyRelevant, descQuery]);

  // 2. Matrix Categories x Months
  const categoryMatrix = useMemo(() => {
    const grandYearTotal = yearMonths.reduce((a, m) => a + m.usciteNette, 0);
    const monthCount = Math.max(1, yearMonths.length);

    const rows = state.categories.map((cat) => {
      const cells = yearMonths.map((m) => m.byCategory[cat.nome] ?? 0);
      const total = cells.reduce((a, b) => a + b, 0);
      return {
        category: cat,
        cells,
        total,
        avg: total / monthCount,
        pct: grandYearTotal > 0 ? (total / grandYearTotal) * 100 : 0,
      };
    });

    const monthlyTotals = yearMonths.map((m) => m.usciteNette);
    return {
      rows,
      monthlyTotals,
      grandYearTotal,
      grandAvg: grandYearTotal / monthCount,
    };
  }, [yearMonths, state.categories]);

  // 3. Typology Comparison + Investment Projections
  const typologySummary = useMemo(() => {
    const ord = yearMonths.reduce((a, m) => a + m.usciteOrdinarie, 0);
    const imp = yearMonths.reduce((a, m) => a + m.usciteImprevisti, 0);
    const ric = yearMonths.reduce((a, m) => a + m.usciteRicorrenti, 0);
    const inv = yearMonths.reduce((a, m) => a + m.investimentiMese, 0);
    const total = ord + imp + ric;

    const chartData = yearMonths.map((m) => ({
      name: MONTH_SHORT_IT[m.month - 1],
      Ordinarie: Number(m.usciteOrdinarie.toFixed(2)),
      Imprevisti: Number(m.usciteImprevisti.toFixed(2)),
      'Spese fisse': Number(m.usciteRicorrenti.toFixed(2)),
    }));

    const latestMonth = timeline.orderedMonths[timeline.orderedMonths.length - 1];
    const currentPrincipal = latestMonth ? latestMonth.investimentiCumulati : 0;
    const avgMonthlyPac = yearMonths.length > 0 ? inv / yearMonths.length : 0;
    const annualCompoundNow = computeAnnualCompoundEstimate(
      currentPrincipal,
      state.settings.tassoAnnuoPercent
    );

    const projections = [1, 3, 5, 10].map((yrs) => ({
      years: yrs,
      projected: projectWealth(
        currentPrincipal,
        avgMonthlyPac,
        state.settings.tassoAnnuoPercent,
        yrs
      ),
    }));

    return {
      ord,
      imp,
      ric,
      inv,
      total,
      chartData,
      currentPrincipal,
      avgMonthlyPac,
      annualCompoundNow,
      projections,
    };
  }, [yearMonths, timeline.orderedMonths, state.settings.tassoAnnuoPercent]);

  return (
    <div className="space-y-6">
      <MonthComparisonCard />

      {/* Header */}
      <section
        ref={yearSection}
        className="flex scroll-mt-20 flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <h1 className="text-xl font-bold tracking-tight">Analisi &amp; Statistiche · {selectedYear}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Classifica voci rilevanti (≥ {formatCurrency(state.settings.sogliaSpeseRilevanti)}), matrice Categorie × Mesi e confronto tipologie
          </p>
        </div>

        <select
          aria-label="Anno analisi"
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          {withCurrentYear(timeline.yearsAvailable).map((y) => (
            <option key={y} value={y}>
              Anno {y}
            </option>
          ))}
        </select>
      </section>

      <YearReviewCard year={selectedYear} onSelectYear={setSelectedYear} />

      {/* Typology Comparison & Investment Simulator */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">Confronto Tipologie: Ordinarie / Imprevisti / Spese fisse</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800/70">
              <p className="text-slate-500 dark:text-slate-400">Ordinarie</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums">{formatCurrency(typologySummary.ord)}</p>
            </div>
            <div className="rounded-xl bg-amber-500/10 p-2.5">
              <p className="text-amber-700 dark:text-amber-300">Imprevisti</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-amber-700 dark:text-amber-300">
                {formatCurrency(typologySummary.imp)}
              </p>
            </div>
            <div className="rounded-xl bg-violet-500/10 p-2.5">
              <p className="text-violet-700 dark:text-violet-300">Spese fisse</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-violet-700 dark:text-violet-300">
                {formatCurrency(typologySummary.ric)}
              </p>
            </div>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typologySummary.chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: '0.75rem',
                    borderColor: '#334155',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Ordinarie" stackId="a" fill="#10b981" />
                <Bar dataKey="Imprevisti" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Spese fisse" stackId="a" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-teal-500/30 bg-white p-4 shadow-xs lg:col-span-5 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-base font-semibold">Investimenti &amp; Rendimento Teorico</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tasso annuo impostato: <strong>{state.settings.tassoAnnuoPercent}%</strong> (capitalizzazione mensile stimata)
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-teal-500/10 p-3">
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">Montante Cumulato</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-teal-700 dark:text-teal-300">
                  {formatCurrency(typologySummary.currentPrincipal)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Rendimento Annuo Composto
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(typologySummary.annualCompoundNow)}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Proiezione con PAC medio attuale ({formatCurrency(typologySummary.avgMonthlyPac)}/mese):
              </p>
              <div className="grid grid-cols-2 gap-2">
                {typologySummary.projections.map((p) => (
                  <div
                    key={p.years}
                    className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tra {p.years} {p.years === 1 ? 'anno' : 'anni'}
                    </p>
                    <p className="text-sm font-bold tabular-nums text-teal-600 dark:text-teal-400">
                      {formatCurrency(p.projected)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Matrix: Categorie x Mesi */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3">
          <h2 className="text-base font-semibold">Matrice Categorie × Mesi ({selectedYear})</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Riepilogo mensile, totale annuale, media mensile e incidenza percentuale per categoria
          </p>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label={`Matrice categorie per mesi ${selectedYear}`}
          className="table-wrapper rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table className="w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="bg-slate-100 text-[11px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th className="sticky left-0 z-10 bg-slate-100 px-3 py-2.5 font-semibold dark:bg-slate-800">
                  Categoria
                </th>
                {yearMonths.map((m) => (
                  <th key={m.monthKey} className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                    {MONTH_SHORT_IT[m.month - 1]}
                  </th>
                ))}
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Totale</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Media</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categoryMatrix.rows.map((row) => (
                <tr key={row.category.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <th className="sticky left-0 z-10 bg-white px-3 py-2 font-medium whitespace-nowrap dark:bg-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded"
                        style={{ backgroundColor: `${row.category.colore}20`, color: row.category.colore }}
                      >
                        <CategoryIcon iconName={row.category.icona} className="h-3 w-3" />
                      </span>
                      <span>{row.category.nome}</span>
                    </span>
                  </th>
                  {row.cells.map((val, idx) => (
                    <td
                      key={yearMonths[idx].monthKey}
                      className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${
                        val === 0
                          ? 'text-slate-300 dark:text-slate-600'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {val === 0 ? '—' : formatCurrency(val)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums">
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
            <tfoot className="bg-slate-100 font-bold dark:bg-slate-800/80">
              <tr>
                <th className="sticky left-0 z-10 bg-slate-100 px-3 py-2.5 dark:bg-slate-800">
                  TOTALE SPESE
                </th>
                {categoryMatrix.monthlyTotals.map((tot, idx) => (
                  <td key={yearMonths[idx].monthKey} className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(tot)}
                  </td>
                ))}
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrency(categoryMatrix.grandYearTotal)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {formatCurrency(categoryMatrix.grandAvg)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">100,0%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Description Ranking */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Classifica delle Descrizioni</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Voci aggregate per descrizione ({filteredDescriptions.length} voci visualizzate)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Filtra voce..."
                value={descQuery}
                onChange={(e) => setDescQuery(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyRelevant((v) => !v)}
              aria-pressed={onlyRelevant}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                onlyRelevant
                  ? 'border-brand-500 bg-brand-500/15 text-brand-700 dark:text-brand-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Solo rilevanti (≥ {state.settings.sogliaSpeseRilevanti}€)
            </button>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Classifica descrizioni"
          className="table-wrapper max-h-[420px] rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table className="w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2.5 font-semibold">#</th>
                <th className="px-3 py-2.5 font-semibold">Descrizione</th>
                <th className="px-3 py-2.5 font-semibold">Categoria</th>
                <th className="px-3 py-2.5 text-right font-semibold">Mov.</th>
                <th className="px-3 py-2.5 text-right font-semibold">Media</th>
                <th className="px-3 py-2.5 text-right font-semibold">Totale Netto</th>
                <th className="px-3 py-2.5 text-center font-semibold">Rilevante</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredDescriptions.map((item, idx) => (
                <tr key={item.label + idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                  <td className="px-3 py-2 font-medium">{item.label}</td>
                  <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{item.primaryCat}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.count}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                    {formatCurrency(item.avg)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-bold tabular-nums ${
                      item.total < 0 ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  >
                    {formatCurrency(item.total)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {item.isRelevant ? (
                      <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        SI
                      </span>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
