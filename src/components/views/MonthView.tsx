import React, { useCallback, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Expense, TipologiaSpesa } from '../../types/finance';
import {
  createEmptyMonth,
  getCurrentMonthKey,
  getEffectiveCategory,
  getMissingRecurringForMonth,
  isInvestmentExpense,
  makeMonthKey,
  toLocalIsoDate,
} from '../../utils/financeEngine';
import {
  formatCurrency,
  formatDateFull,
  formatDateShort,
  formatDayLabel,
  formatMonthLabel,
  formatPercent,
  MONTH_NAMES_IT,
  MONTH_SHORT_IT,
} from '../../utils/formatters';
import { parseAmount } from '../../utils/amount';
import { AmountInput } from '../ui/AmountInput';
import { TipologiaBadge } from '../ui/CategoryBadge';
import { ExpenseRow } from '../ui/ExpenseRow';
import { ModalDialog } from '../ui/ModalDialog';
import { SpendingBar } from '../ui/SpendingBar';
import type { QuickAddEditTarget } from '../QuickAddModal';

const ARROW_CLASS =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800';

interface MonthViewProps {
  selectedMonthKey: string;
  onSelectMonthKey: (key: string) => void;
  onEditExpense: (target: QuickAddEditTarget) => void;
  onOpenQuickAdd: () => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  selectedMonthKey,
  onSelectMonthKey,
  onEditExpense,
  onOpenQuickAdd,
}) => {
  const {
    state,
    timeline,
    ensureMonthOpen,
    updateMonthIncome,
    addExtraIncome,
    deleteExtraIncome,
    updateExpense,
    deleteExpense,
    generateRecurringInMonth,
  } = useFinance();

  const [selYear, selMonth] = selectedMonthKey.split('-').map(Number);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TipologiaSpesa>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [onlyInv, setOnlyInv] = useState(false);
  const [onlyRefunds, setOnlyRefunds] = useState(false);

  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraDesc, setExtraDesc] = useState('');
  const [extraAmount, setExtraAmount] = useState('');
  const [extraDate, setExtraDate] = useState('');

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const monthData = state.months[selectedMonthKey] ?? createEmptyMonth(selYear, selMonth);
  const computed = timeline.byKey[selectedMonthKey];

  const missingRecurring = useMemo(
    () => getMissingRecurringForMonth(monthData, state.recurring),
    [monthData, state.recurring]
  );

  const handleSelectMonth = (year: number, month: number) => {
    const key = makeMonthKey(year, month);
    // Sfogliare gli altri mesi non deve modificare i dati
    if (key === getCurrentMonthKey()) ensureMonthOpen(key);
    onSelectMonthKey(key);
  };

  const handleShiftMonth = (step: 1 | -1) => {
    const target = new Date(selYear, selMonth - 1 + step, 1);
    handleSelectMonth(target.getFullYear(), target.getMonth() + 1);
  };

  const handleGoToCurrent = () => {
    const [year, month] = getCurrentMonthKey().split('-').map(Number);
    handleSelectMonth(year, month);
    setPickerOpen(false);
  };

  const handleGenerateRecurring = () => {
    const count = generateRecurringInMonth(selectedMonthKey);
    setToastMsg(
      count > 0
        ? `Spese fisse aggiunte a ${MONTH_NAMES_IT[selMonth - 1].toLowerCase()}: ${count}.`
        : 'Tutte le spese fisse attive sono già presenti in questo mese.'
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

  const query = search.trim().toLowerCase();

  const matchesFilters = useCallback(
    (exp: Expense, cat: string, isInv: boolean) => {
      if (typeFilter !== 'ALL' && exp.tipologia !== typeFilter) return false;
      if (catFilter !== 'ALL' && cat !== catFilter) return false;
      if (onlyInv && !isInv) return false;
      if (onlyRefunds && exp.importo >= 0) return false;
      const text = `${exp.descrizione || 'senza descrizione'} ${cat}`.toLowerCase();
      return text.includes(query);
    },
    [query, typeFilter, catFilter, onlyInv, onlyRefunds]
  );

  // La ricerca guarda anche gli altri mesi, dal più recente
  const otherMonths = useMemo(() => {
    if (!query) return [];
    return Object.values(state.months)
      .filter((m) => m.monthKey !== selectedMonthKey)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map((m) => ({
        monthKey: m.monthKey,
        rows: m.uscite
          .map((exp) => ({ exp, cat: getEffectiveCategory(exp, state.keywordRules) }))
          .filter(({ exp, cat }) =>
            matchesFilters(exp, cat, isInvestmentExpense(exp, state.keywordRules))
          ),
      }))
      .filter((m) => m.rows.length > 0);
  }, [query, state.months, state.keywordRules, selectedMonthKey, matchesFilters]);

  const rowsWithRunning = useMemo(() => {
    let running = 0;
    return monthData.uscite.map((exp) => {
      running += exp.importo;
      const cat = getEffectiveCategory(exp, state.keywordRules);
      const isInv = isInvestmentExpense(exp, state.keywordRules);
      return {
        exp,
        cat,
        isInv,
        running,
      };
    });
  }, [monthData.uscite, state.keywordRules]);

  const filteredRows = useMemo(
    () => rowsWithRunning.filter(({ exp, cat, isInv }) => matchesFilters(exp, cat, isInv)),
    [rowsWithRunning, matchesFilters]
  );

  const activeFilters =
    Number(typeFilter !== 'ALL') + Number(catFilter !== 'ALL') + Number(onlyInv) + Number(onlyRefunds);

  // Dal giorno più recente; in fondo i movimenti senza data
  const dayGroups = useMemo(() => {
    const groups = new Map<string, typeof filteredRows>();
    for (const row of filteredRows) {
      const day = row.exp.data ?? '';
      groups.set(day, [...(groups.get(day) ?? []), row]);
    }
    return [...groups].sort(([a], [b]) => b.localeCompare(a));
  }, [filteredRows]);
  const today = toLocalIsoDate(new Date());

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseAmount(extraAmount);
    if (!Number.isFinite(num) || num === 0) return;
    addExtraIncome(selectedMonthKey, {
      descrizione: extraDesc.trim() || 'Altra entrata / rimborso',
      importo: num,
      data: extraDate || null,
    });
    setExtraDesc('');
    setExtraAmount('');
    setExtraDate('');
    setExtraModalOpen(false);
  };

  // Mese non ancora aperto: il saldo parte dalla chiusura dell'ultimo mese precedente.
  const previousMonth = timeline.orderedMonths.filter((m) => m.monthKey < selectedMonthKey).at(-1);
  const saldoIniziale =
    computed?.saldoIniziale ?? previousMonth?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const disponibilita = computed?.disponibilita ?? saldoIniziale + monthData.bustaPaga + monthData.paghetta;
  const usciteNette = computed?.usciteNette ?? 0;
  const saldoFinale = computed?.saldoFinale ?? disponibilita - usciteNette;
  const invMese = computed?.investimentiMese ?? 0;
  const rendMensile = computed?.rendimentoTeoricoMensile ?? 0;

  return (
    <div className="space-y-5">
      {/* Mese mostrato, con frecce e scelta diretta */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleShiftMonth(-1)}
            aria-label="Mese precedente"
            className={ARROW_CLASS}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="min-w-0">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              aria-expanded={pickerOpen}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-lg font-bold tracking-tight hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {MONTH_NAMES_IT[selMonth - 1]} {selYear}
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </h1>
          <button
            type="button"
            onClick={() => handleShiftMonth(1)}
            aria-label="Mese successivo"
            className={ARROW_CLASS}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {pickerOpen && (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Anno movimenti"
                value={selYear}
                onChange={(e) => handleSelectMonth(Number(e.target.value), selMonth)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {Array.from(new Set([...timeline.yearsAvailable, selYear, selYear + 1]))
                  .sort((a, b) => a - b)
                  .map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
              </select>
              {selectedMonthKey !== getCurrentMonthKey() && (
                <button
                  type="button"
                  onClick={handleGoToCurrent}
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                >
                  Torna al mese corrente
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-12">
              {MONTH_SHORT_IT.map((label, idx) => {
                const mNum = idx + 1;
                const mKey = makeMonthKey(selYear, mNum);
                const isSelected = mKey === selectedMonthKey;
                const hasData = Boolean(state.months[mKey]?.uscite.length || state.months[mKey]?.bustaPaga);
                return (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => {
                      handleSelectMonth(selYear, mNum);
                      setPickerOpen(false);
                    }}
                    className={`relative rounded-xl px-2 py-2 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-brand-600 text-white shadow-sm'
                        : hasData
                        ? 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
                        : 'border border-dashed border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-800 dark:text-slate-500'
                    }`}
                  >
                    {label}
                    {hasData && !isSelected && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {missingRecurring.length > 0 && (
          <button
            type="button"
            onClick={handleGenerateRecurring}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {missingRecurring.length === 1
              ? 'Aggiungi 1 spesa fissa che manca'
              : `Aggiungi ${missingRecurring.length} spese fisse che mancano`}
          </button>
        )}

        {toastMsg && (
          <p role="status" className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {toastMsg}
          </p>
        )}
      </section>

      {/* Top Monthly Income & Summary */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Riepilogo del mese */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {selectedMonthKey < getCurrentMonthKey() ? 'Rimasti a fine mese' : 'Ti restano'}
          </p>
          <p
            className={`text-3xl font-bold tracking-tight tabular-nums ${
              saldoFinale >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(saldoFinale)}
          </p>
          <SpendingBar spent={usciteNette} available={disponibilita} />

          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Disponibili nel mese</dt>
              <dd className="text-lg font-bold tabular-nums">{formatCurrency(disponibilita)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Spesi</dt>
              <dd className="text-lg font-bold tabular-nums">{formatCurrency(usciteNette)}</dd>
            </div>
          </dl>

          <details className="mt-3 border-t border-slate-100 pt-1 text-sm dark:border-slate-800">
            <summary className="cursor-pointer py-2.5 font-semibold text-slate-600 dark:text-slate-300">
              Dettagli del mese
            </summary>
            <dl className="space-y-1.5 pb-1">
              {(
                [
                  ['Spese ordinarie', formatCurrency(computed?.usciteOrdinarie ?? 0)],
                  ['Imprevisti', formatCurrency(computed?.usciteImprevisti ?? 0)],
                  ['Spese fisse', formatCurrency(computed?.usciteRicorrenti ?? 0)],
                  ['Investiti questo mese', formatCurrency(invMese)],
                  [
                    `Rendimento stimato (${formatPercent(state.settings.tassoAnnuoPercent, 2)})`,
                    `+${formatCurrency(rendMensile)} al mese`,
                  ],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>

        {/* Entrate Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Entrate &amp; Disponibilità
            </h2>
            <button
              type="button"
              onClick={() => setExtraModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Altra entrata
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="m-busta" className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Busta paga (€)
              </label>
              <AmountInput
                id="m-busta"
                value={monthData.bustaPaga}
                onChange={(bustaPaga) => updateMonthIncome(selectedMonthKey, { bustaPaga })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="m-paghetta" className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Paghetta (€)
              </label>
              <AmountInput
                id="m-paghetta"
                value={monthData.paghetta}
                onChange={(paghetta) => updateMonthIncome(selectedMonthKey, { paghetta })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          {monthData.altreEntrate.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-500">Altre entrate / rimborsi:</p>
              {monthData.altreEntrate.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between rounded-lg bg-emerald-500/8 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium">
                    {inc.descrizione}{' '}
                    {inc.data && (
                      <span className="text-[11px] text-slate-500">({formatDateShort(inc.data)})</span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{formatCurrency(inc.importo)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteExtraIncome(selectedMonthKey, inc.id)}
                      aria-label={`Elimina ${inc.descrizione}`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">
              Saldo iniziale (da mese prec.):
            </span>
            <span className="font-semibold tabular-nums">{formatCurrency(saldoIniziale)}</span>
          </div>
          {computed && computed.rettifica !== 0 && state.settings.ripartenza && (
            <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Rettifica per la ripartenza del {formatDateFull(state.settings.ripartenza.data)}:
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(computed.rettifica)}</span>
            </div>
          )}
        </div>
      </section>

      {/* Search & Filters */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-2.5 md:flex-nowrap md:items-center md:justify-between">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Cerca in tutti i mesi"
              aria-label="Cerca per descrizione o categoria"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 md:hidden dark:border-slate-700 dark:text-slate-300"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filtri{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </button>

          <div
            className={`flex-wrap items-center gap-2 md:flex ${filtersOpen ? 'flex' : 'hidden'}`}
          >
            <select
              aria-label="Filtra tipologia"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TipologiaSpesa)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">Tutte le tipologie</option>
              <option value="ORDINARIA">Ordinaria</option>
              <option value="X">Imprevisto</option>
              <option value="SI">Fissa</option>
            </select>

            <select
              aria-label="Filtra categoria"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">Tutte le categorie</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.nome}>
                  {c.nome}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyInv((v) => !v)}
              aria-pressed={onlyInv}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                onlyInv
                  ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Investimenti
            </button>

            <button
              type="button"
              onClick={() => setOnlyRefunds((v) => !v)}
              aria-pressed={onlyRefunds}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                onlyRefunds
                  ? 'border-brand-500 bg-brand-500/15 text-brand-700 dark:text-brand-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Rimborsi
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="hidden items-center gap-1 rounded-xl bg-brand-600 md:inline-flex px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Aggiungi
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        {filteredRows.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {monthData.uscite.length === 0
                ? 'Nessuna spesa in questo mese.'
                : `Nessuna spesa trovata in ${formatMonthLabel(selectedMonthKey)}.`}
            </p>
            {monthData.uscite.length === 0 && (
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Aggiungi la prima
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              tabIndex={0}
              role="region"
              aria-label={`Movimenti di ${MONTH_NAMES_IT[selMonth - 1]} ${selYear}`}
              className="table-wrapper hidden max-h-[560px] rounded-xl border border-slate-200 md:block dark:border-slate-800"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-100 text-xs uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Data</th>
                    <th className="px-3 py-2.5 font-semibold">Descrizione</th>
                    <th className="px-3 py-2.5 font-semibold">Categoria</th>
                    <th className="px-3 py-2.5 font-semibold">Tipologia</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Importo</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Progressivo</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.map(({ exp, cat, isInv, running }) => (
                    <tr
                      key={exp.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateShort(exp.data)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {exp.descrizione || (
                              <span className="italic text-slate-400">Senza descrizione</span>
                            )}
                          </span>
                          {isInv && (
                            <span
                              title="Incluso negli investimenti"
                              className="inline-flex items-center gap-0.5 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300"
                            >
                              <TrendingUp className="h-3 w-3" aria-hidden="true" />
                              INV
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Categoria per ${exp.descrizione || 'movimento'}`}
                          value={exp.catManuale ?? ''}
                          onChange={(e) => {
                            const val = e.target.value || null;
                            updateExpense(selectedMonthKey, exp.id, { catManuale: val });
                          }}
                          className="max-w-[200px] rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs font-medium dark:border-slate-700"
                        >
                          <option value="">Auto: {cat}</option>
                          {state.categories.map((c) => (
                            <option key={c.id} value={c.nome}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <TipologiaBadge tipologia={exp.tipologia} />
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${
                          exp.importo < 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatCurrency(exp.importo)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(running)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditExpense({ monthKey: selectedMonthKey, expense: exp })}
                            aria-label={`Modifica ${exp.descrizione || 'movimento'}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                          >
                            <Edit2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExpense(selectedMonthKey, exp.id)}
                            aria-label={`Elimina ${exp.descrizione || 'movimento'}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Telefono: movimenti raggruppati per giorno */}
            <div className="-mx-2 space-y-3 md:hidden">
              <p className="px-2 text-xs text-slate-500 dark:text-slate-400">
                Scorri una spesa a destra per modificarla, a sinistra per eliminarla.
              </p>
              {dayGroups.map(([day, rows]) => (
                <section key={day || 'senza-data'}>
                  <h2 className="flex justify-between px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span className="first-letter:uppercase">{formatDayLabel(day || null, today)}</span>
                    <span className="tabular-nums">
                      {formatCurrency(rows.reduce((sum, { exp }) => sum + exp.importo, 0))}
                    </span>
                  </h2>
                  {rows.map(({ exp, cat }) => (
                    <ExpenseRow
                      key={exp.id}
                      expense={exp}
                      category={cat}
                      categories={state.categories}
                      onClick={() => onEditExpense({ monthKey: selectedMonthKey, expense: exp })}
                      onDelete={() => deleteExpense(selectedMonthKey, exp.id)}
                    />
                  ))}
                </section>
              ))}
            </div>
          </>
        )}
      </section>

      {otherMonths.length > 0 && (
        <section
          aria-labelledby="other-months-title"
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 id="other-months-title" className="px-2 pt-1 text-base font-semibold">
            Trovate negli altri mesi ({otherMonths.reduce((sum, m) => sum + m.rows.length, 0)})
          </h2>
          {otherMonths.map(({ monthKey, rows }) => (
            <div key={monthKey}>
              <h3 className="flex justify-between px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>{formatMonthLabel(monthKey)}</span>
                <span className="tabular-nums">
                  {formatCurrency(rows.reduce((sum, { exp }) => sum + exp.importo, 0))}
                </span>
              </h3>
              {rows.map(({ exp, cat }) => (
                <ExpenseRow
                  key={exp.id}
                  expense={exp}
                  category={cat}
                  categories={state.categories}
                  note={formatDayLabel(exp.data, today)}
                  onClick={() => onEditExpense({ monthKey, expense: exp })}
                  onDelete={() => deleteExpense(monthKey, exp.id)}
                />
              ))}
            </div>
          ))}
        </section>
      )}

      {/* Extra Income Modal */}
      <ModalDialog
        open={extraModalOpen}
        onClose={() => setExtraModalOpen(false)}
        title="Nuova entrata extra / rimborso"
        subtitle={`Mese di ${MONTH_NAMES_IT[selMonth - 1]} ${selYear}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddExtra} className="space-y-3">
          <div>
            <label htmlFor="ex-desc" className="mb-1 block text-xs font-medium">
              Descrizione
            </label>
            <input
              id="ex-desc"
              type="text"
              autoFocus
              required
              placeholder="es. Rimborso treno, Bonus"
              value={extraDesc}
              onChange={(e) => setExtraDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-amt" className="mb-1 block text-xs font-medium">
                Importo (€)
              </label>
              <input
                id="ex-amt"
                type="text"
                inputMode="decimal"
                required
                placeholder="es. 50,00"
                value={extraAmount}
                onChange={(e) => setExtraAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="ex-date" className="mb-1 block text-xs font-medium">
                Data (opz.)
              </label>
              <input
                id="ex-date"
                type="date"
                value={extraDate}
                onChange={(e) => setExtraDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExtraModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500"
            >
              Aggiungi entrata
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
