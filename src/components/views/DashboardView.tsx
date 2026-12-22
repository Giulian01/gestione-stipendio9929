import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  PiggyBank,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  computeAnnualCompoundEstimate,
  getEffectiveCategory,
  withCurrentYear,
} from '../../utils/financeEngine';
import {
  formatCurrency,
  formatDateShort,
  formatPercent,
  MONTH_NAMES_IT,
  MONTH_SHORT_IT,
} from '../../utils/formatters';
import { BalanceRestartCard } from '../BalanceRestartCard';
import { DailyBudgetCard } from '../DailyBudgetCard';
import { CategoryIcon } from '../ui/CategoryBadge';
import type { AppTab } from '../Layout';

interface DashboardViewProps {
  onNavigateTab: (tab: AppTab, monthKey?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateTab }) => {
  const { state, timeline, updateSettings } = useFinance();
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');

  const yearMonths = useMemo(
    () => timeline.orderedMonths.filter((m) => m.year === selectedYear),
    [timeline.orderedMonths, selectedYear]
  );

  const activeSelectionMonths = useMemo(() => {
    if (selectedMonthKey === 'ALL') return yearMonths;
    return yearMonths.filter((m) => m.monthKey === selectedMonthKey);
  }, [yearMonths, selectedMonthKey]);

  const summary = useMemo(() => {
    const entrate = activeSelectionMonths.reduce((a, m) => a + m.entrateTotali, 0);
    const usciteNette = activeSelectionMonths.reduce((a, m) => a + m.usciteNette, 0);
    const ordinarie = activeSelectionMonths.reduce((a, m) => a + m.usciteOrdinarie, 0);
    const imprevisti = activeSelectionMonths.reduce((a, m) => a + m.usciteImprevisti, 0);
    const ricorrenti = activeSelectionMonths.reduce((a, m) => a + m.usciteRicorrenti, 0);
    const investimentiPeriodo = activeSelectionMonths.reduce((a, m) => a + m.investimentiMese, 0);

    // Anno senza mesi registrati: il saldo resta quello dell'ultimo mese precedente
    const lastInScope =
      activeSelectionMonths.at(-1) ??
      timeline.orderedMonths.filter((m) => m.year < selectedYear).at(-1);
    const saldoFinale = lastInScope ? lastInScope.saldoFinale : state.settings.saldoInizialePrimoMese;
    const investimentiCumulati = lastInScope ? lastInScope.investimentiCumulati : 0;
    const liquiditaNetta = saldoFinale - timeline.unpaidDebtsTotal;
    const patrimonioTotale = saldoFinale + investimentiCumulati;
    const rendimentoMensile = investimentiPeriodo * (state.settings.tassoAnnuoPercent / 100 / 12);
    const rendimentoCompostoAnnuo = computeAnnualCompoundEstimate(
      investimentiCumulati,
      state.settings.tassoAnnuoPercent
    );

    return {
      entrate,
      usciteNette,
      ordinarie,
      imprevisti,
      ricorrenti,
      investimentiPeriodo,
      investimentiCumulati,
      saldoFinale,
      liquiditaNetta,
      patrimonioTotale,
      rendimentoMensile,
      rendimentoCompostoAnnuo,
    };
  }, [activeSelectionMonths, selectedYear, state.settings, timeline]);

  const monthlyChartData = useMemo(
    () =>
      yearMonths.map((m) => ({
        name: MONTH_SHORT_IT[m.month - 1],
        monthKey: m.monthKey,
        Entrate: Number(m.entrateTotali.toFixed(2)),
        Uscite: Number(m.usciteNette.toFixed(2)),
        Saldo: Number(
          (state.settings.mostraLiquiditaNetta ? m.liquiditaRealeNetta : m.saldoFinale).toFixed(2)
        ),
        Liquidita: Number(m.saldoFinale.toFixed(2)),
        InvestimentiCum: Number(m.investimentiCumulati.toFixed(2)),
        Patrimonio: Number(m.patrimonioTotale.toFixed(2)),
      })),
    [yearMonths, state.settings.mostraLiquiditaNetta]
  );

  const categoryBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const m of activeSelectionMonths) {
      for (const [cat, val] of Object.entries(m.byCategory)) {
        totals[cat] = (totals[cat] ?? 0) + val;
      }
    }
    const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
    return Object.entries(totals)
      .filter(([, val]) => val !== 0)
      .map(([name, value]) => {
        const def = state.categories.find((c) => c.nome === name);
        return {
          name,
          value: Number(value.toFixed(2)),
          percent: grandTotal > 0 ? (value / grandTotal) * 100 : 0,
          color: def?.colore ?? '#64748b',
          icona: def?.icona ?? 'Tag',
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [activeSelectionMonths, state.categories]);

  const progressiveCurveData = useMemo(() => {
    if (selectedMonthKey === 'ALL') return [];
    const rawMonth = state.months[selectedMonthKey];
    const compMonth = timeline.byKey[selectedMonthKey];
    if (!rawMonth || !compMonth) return [];

    let acc = 0;
    return rawMonth.uscite.map((u, idx) => {
      acc += u.importo;
      return {
        label: u.data ? formatDateShort(u.data) : `#${idx + 1}`,
        desc: u.descrizione || 'Senza descrizione',
        Progressivo: Number(acc.toFixed(2)),
        Disponibilita: Number(compMonth.disponibilita.toFixed(2)),
        Categoria: getEffectiveCategory(u, state.keywordRules),
      };
    });
  }, [selectedMonthKey, state.months, timeline.byKey, state.keywordRules]);

  const showNet = state.settings.mostraLiquiditaNetta;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Quadro Economico · {selectedYear}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedMonthKey === 'ALL'
              ? `${yearMonths.length} mesi attivi registrati (${
                  yearMonths.length > 0
                    ? `${MONTH_NAMES_IT[yearMonths[0].month - 1]}–${
                        MONTH_NAMES_IT[yearMonths[yearMonths.length - 1].month - 1]
                      }`
                    : 'nessuno'
                })`
              : `Dettaglio mese di ${MONTH_NAMES_IT[Number(selectedMonthKey.split('-')[1]) - 1]} ${selectedYear}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtra anno"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setSelectedMonthKey('ALL');
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {withCurrentYear(timeline.yearsAvailable).map((y) => (
              <option key={y} value={y}>
                Anno {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtra periodo"
            value={selectedMonthKey}
            onChange={(e) => setSelectedMonthKey(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="ALL">Tutto l&apos;anno ({selectedYear})</option>
            {yearMonths.map((m) => (
              <option key={m.monthKey} value={m.monthKey}>
                {MONTH_NAMES_IT[m.month - 1]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => updateSettings({ mostraLiquiditaNetta: !showNet })}
            aria-pressed={showNet}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              showNet
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Liquidità Reale Netta</span>
          </button>
        </div>
      </section>

      <DailyBudgetCard />
      <BalanceRestartCard />

      {/* KPI Grid */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Entrate Effettive
            </span>
            <span className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrency(summary.entrate)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Busta paga + Paghetta + Altre entrate
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Uscite Nette
            </span>
            <span className="rounded-lg bg-rose-500/15 p-1.5 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.usciteNette)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Ord: {formatCurrency(summary.ordinarie)}</span>
            <span>·</span>
            <span className="text-amber-600 dark:text-amber-400">
              X: {formatCurrency(summary.imprevisti)}
            </span>
            <span>·</span>
            <span className="text-violet-600 dark:text-violet-400">
              SI: {formatCurrency(summary.ricorrenti)}
            </span>
          </div>
        </article>

        <article className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-white to-white p-4 shadow-xs dark:via-slate-900 dark:to-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              {showNet ? 'Liquidità Reale Netta' : 'Saldo Finale Liquido'}
            </span>
            <span className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-600 dark:text-emerald-300">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {formatCurrency(showNet ? summary.liquiditaNetta : summary.saldoFinale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {showNet
              ? `Saldo lordo ${formatCurrency(summary.saldoFinale)} − Debiti ${formatCurrency(
                  timeline.unpaidDebtsTotal
                )}`
              : `Al netto dei debiti: ${formatCurrency(summary.liquiditaNetta)}`}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Investimenti Cumulati
            </span>
            <span className="rounded-lg bg-teal-500/15 p-1.5 text-teal-600 dark:text-teal-400">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
            {formatCurrency(summary.investimentiCumulati)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Nel periodo: {formatCurrency(summary.investimentiPeriodo)} · Stima{' '}
            {state.settings.tassoAnnuoPercent}%/anno:{' '}
            <span className="font-semibold text-teal-600 dark:text-teal-400">
              +{formatCurrency(summary.rendimentoCompostoAnnuo)}
            </span>
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Patrimonio Totale
            </span>
            <span className="rounded-lg bg-indigo-500/15 p-1.5 text-indigo-600 dark:text-indigo-400">
              <PiggyBank className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {formatCurrency(summary.patrimonioTotale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Liquidità residua + Investimenti cumulati
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Debiti Aperti / Da Verif.
            </span>
            <span className="rounded-lg bg-amber-500/15 p-1.5 text-amber-600 dark:text-amber-400">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrency(timeline.unpaidDebtsTotal)}
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('recurring')}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <Landmark className="h-3 w-3" aria-hidden="true" />
            Gestisci in Ricorrenti &amp; Debiti →
          </button>
        </article>
      </section>

      {/* Main Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Income vs Expenses Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Entrate vs Uscite Mensili</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Confronto mensile con andamento del saldo ({showNet ? 'netto debiti' : 'lordo'})
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                <Bar dataKey="Entrate" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Uscite" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Line
                  type="monotone"
                  dataKey="Saldo"
                  name={showNet ? 'Liquidità Netta' : 'Saldo Finale'}
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown Donut + Ranked Bars */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">Spese per Categoria</h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Ripartizione netta sul periodo selezionato
          </p>

          {categoryBreakdown.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">Nessun movimento registrato.</p>
          ) : (
            <div className="space-y-4">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.filter((c) => c.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {categoryBreakdown
                        .filter((c) => c.value > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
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
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {categoryBreakdown.map((c) => (
                  <div key={c.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span
                          className="inline-flex h-5 w-5 items-center justify-center rounded-md"
                          style={{ backgroundColor: `${c.color}20`, color: c.color }}
                        >
                          <CategoryIcon iconName={c.icona} className="h-3 w-3" />
                        </span>
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatCurrency(c.value)}{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          ({formatPercent(c.percent)})
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, Math.min(100, c.percent))}%`,
                          backgroundColor: c.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Progressive Curve / Wealth Trajectory */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">
              {selectedMonthKey === 'ALL'
                ? 'Traiettoria Liquidità & Patrimonio Cumulato'
                : 'Curva Uscite Progressive vs Disponibilità'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedMonthKey === 'ALL'
                ? 'Evoluzione della liquidità residua e del montante investito nei mesi'
                : 'Andamento progressivo della spesa movimento per movimento rispetto al budget del mese'}
            </p>
          </div>
          {selectedMonthKey !== 'ALL' && (
            <button
              type="button"
              onClick={() => onNavigateTab('month', selectedMonthKey)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Apri movimenti del mese →
            </button>
          )}
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {selectedMonthKey === 'ALL' ? (
              <AreaChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradPatrimonio" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradInv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <Area
                  type="monotone"
                  dataKey="Patrimonio"
                  name="Patrimonio Totale"
                  stroke="#6366f1"
                  fill="url(#gradPatrimonio)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="Liquidita"
                  name="Liquidità Residua"
                  stroke="#10b981"
                  fillOpacity={0}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="InvestimentiCum"
                  name="Investimenti Cumulati"
                  stroke="#14b8a6"
                  fill="url(#gradInv)"
                  strokeWidth={2}
                />
              </AreaChart>
            ) : (
              <AreaChart data={progressiveCurveData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradProg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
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
                <Area
                  type="monotone"
                  dataKey="Progressivo"
                  name="Uscite Progressive"
                  stroke="#f43f5e"
                  fill="url(#gradProg)"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="Disponibilita"
                  name="Disponibilità Totale"
                  stroke="#10b981"
                  strokeDasharray="5 5"
                  dot={false}
                  strokeWidth={2}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
