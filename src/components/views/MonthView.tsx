import React, { useCallback, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Edit2, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Expense, ExtraIncome, TipologiaSpesa } from '../../types/finance';
import {
  createEmptyMonth,
  getCurrentMonthKey,
  getEffectiveCategory,
  getMissingRecurringForMonth,
  getRecurringDate,
  isInvestmentExpense,
  makeMonthKey,
  toLocalIsoDate,
} from '../../utils/financeEngine';
import {
  formatCurrency,
  formatDateFull,
  formatDateShort,
  formatDayLabel,
  formatDayShort,
  formatDayMonth,
  formatMonthLabel,
  formatPercent,
  MONTH_NAMES_IT,
  MONTH_SHORT_IT,
} from '../../utils/formatters';
import { categoryLook } from '../../utils/categoryStyle';
import { formatAmountInput, parseAmount } from '../../utils/amount';
import { AmountInput } from '../ui/AmountInput';
import { TipologiaLabel } from '../ui/TipologiaLabel';
import { ExpenseRow } from '../ui/ExpenseRow';
import { ModalDialog } from '../ui/ModalDialog';
import { CategoryCard } from '../CategoryCard';
import { MonthStoryDialog } from '../MonthStoryDialog';
import { PaydayBalance } from '../PaydayBalance';
import { CategoryIcon } from '../ui/CategoryIcon';
import { MonthCalendar } from '../ui/MonthCalendar';
import { Hint } from '../ui/Hint';
import { RollingAmount } from '../ui/RollingAmount';
import { buildMonthStory } from '../../utils/monthStory';
import type { QuickAddEditTarget } from '../QuickAddModal';

const ARROW_CLASS =
  'inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--well)] hover:bg-[var(--track)]';

/** Giorni di spesa in vista sul telefono prima di chiedere gli altri. */
const SHOWN_DAYS = 5;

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
    updateExtraIncome,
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
  /** Giorno toccato nel calendario; null = tutto il mese. */
  const [day, setDay] = useState<number | null>(null);

  /** Mese di cui si è chiesto l'elenco intero: cambiando mese torna corto. */
  const [fullListKey, setFullListKey] = useState<string | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);

  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [editingExtra, setEditingExtra] = useState<ExtraIncome | null>(null);
  const [extraDesc, setExtraDesc] = useState('');
  const [extraAmount, setExtraAmount] = useState('');
  const [extraDate, setExtraDate] = useState('');

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const monthData = state.months[selectedMonthKey] ?? createEmptyMonth(selYear, selMonth);
  const computed = timeline.byKey[selectedMonthKey];

  const missingRecurring = useMemo(
    () => getMissingRecurringForMonth(monthData, state.recurring),
    [monthData, state.recurring],
  );

  const handleSelectMonth = (year: number, month: number) => {
    const key = makeMonthKey(year, month);
    // Sfogliare gli altri mesi non deve modificare i dati
    if (key === getCurrentMonthKey()) ensureMonthOpen(key);
    setDay(null);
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
        : 'Tutte le spese fisse attive sono già presenti in questo mese.',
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
    [query, typeFilter, catFilter, onlyInv, onlyRefunds],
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
            matchesFilters(exp, cat, isInvestmentExpense(exp, state.keywordRules)),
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
    () =>
      rowsWithRunning.filter(
        ({ exp, cat, isInv }) =>
          matchesFilters(exp, cat, isInv) &&
          (day === null || exp.data === `${selectedMonthKey}-${String(day).padStart(2, '0')}`),
      ),
    [rowsWithRunning, matchesFilters, day, selectedMonthKey],
  );

  const activeFilters =
    Number(typeFilter !== 'ALL') +
    Number(catFilter !== 'ALL') +
    Number(onlyInv) +
    Number(onlyRefunds);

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
  // Chi cerca o filtra vuole vedere tutto quello che ha trovato
  const wholeList =
    fullListKey === selectedMonthKey || query !== '' || activeFilters > 0 || day !== null;
  const shownGroups = wholeList ? dayGroups : dayGroups.slice(0, SHOWN_DAYS);
  const hiddenCount =
    filteredRows.length - shownGroups.reduce((sum, [, rows]) => sum + rows.length, 0);

  const story = useMemo(
    () => buildMonthStory(state, timeline, selectedMonthKey, today),
    [state, timeline, selectedMonthKey, today],
  );

  const openExtra = (income: ExtraIncome | null) => {
    setEditingExtra(income);
    setExtraDesc(income?.descrizione ?? '');
    setExtraAmount(income ? formatAmountInput(income.importo) : '');
    setExtraDate(income?.data ?? '');
    setExtraModalOpen(true);
  };

  const handleSaveExtra = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseAmount(extraAmount);
    if (!Number.isFinite(num) || num === 0) return;
    const income = {
      descrizione: extraDesc.trim() || 'Altra entrata / rimborso',
      importo: num,
      data: extraDate || null,
    };
    if (editingExtra) updateExtraIncome(selectedMonthKey, editingExtra.id, income);
    else addExtraIncome(selectedMonthKey, income);
    setExtraModalOpen(false);
  };

  // Mese non ancora aperto: il saldo parte dalla chiusura dell'ultimo mese precedente.
  const previousMonth = timeline.orderedMonths.filter((m) => m.monthKey < selectedMonthKey).at(-1);
  const saldoIniziale =
    computed?.saldoIniziale ?? previousMonth?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  const altreEntrate = monthData.altreEntrate.filter((inc) => !inc.risparmio);
  const versoRisparmi = computed?.versoRisparmi ?? 0;
  const entrate = computed?.entrateTotali ?? monthData.bustaPaga + monthData.paghetta;
  const usciteNette = computed?.usciteNette ?? 0;
  const saldoFinale = computed?.saldoFinale ?? saldoIniziale + entrate - usciteNette;
  const invMese = computed?.investimentiMese ?? 0;
  const rendMensile = computed?.rendimentoTeoricoMensile ?? 0;

  const past = selectedMonthKey < getCurrentMonthKey();
  const dayCount = new Date(selYear, selMonth, 0).getDate();
  const isCurrent = selectedMonthKey === getCurrentMonthKey();
  const days = Array.from({ length: dayCount }, (_, i) => {
    const date = `${selectedMonthKey}-${String(i + 1).padStart(2, '0')}`;
    const byCategory = new Map<string, number>();
    for (const { exp, cat } of rowsWithRunning) {
      if (exp.data === date && exp.importo > 0)
        byCategory.set(cat, (byCategory.get(cat) ?? 0) + exp.importo);
    }
    const main = [...byCategory].sort((a, b) => b[1] - a[1])[0];
    return {
      spent: [...byCategory.values()].reduce((sum, v) => sum + v, 0),
      color: main && categoryLook(state.categories, main[0]).colore,
      upcoming: isCurrent
        ? missingRecurring
            .filter((rec) => getRecurringDate(monthData, rec) === date)
            .reduce((sum, rec) => sum + rec.importo, 0)
        : 0,
    };
  });
  const dayLabel = (d: number) =>
    formatDayMonth(`${selectedMonthKey}-${String(d).padStart(2, '0')}`);

  return (
    <div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-x-4">
        <section className="sec">
          <div className="flex items-center justify-between">
            <h1>
              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                aria-expanded={pickerOpen}
                className="ttl flex items-center gap-1.5"
              >
                {MONTH_NAMES_IT[selMonth - 1]} {selYear}
                <ChevronDown
                  className={`h-5 w-5 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </h1>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Mese precedente"
                className={ARROW_CLASS}
              >
                <ChevronLeft className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Mese successivo"
                className={ARROW_CLASS}
              >
                <ChevronRight className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          {pickerOpen && (
            <div className="mt-2 mb-4">
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Anno movimenti"
                  value={selYear}
                  onChange={(e) => handleSelectMonth(Number(e.target.value), selMonth)}
                  className="field"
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
                  <button type="button" onClick={handleGoToCurrent} className="link min-h-11">
                    Torna a oggi
                  </button>
                )}
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {MONTH_SHORT_IT.map((label, idx) => {
                  const mKey = makeMonthKey(selYear, idx + 1);
                  const hasData = Boolean(
                    state.months[mKey]?.uscite.length || state.months[mKey]?.bustaPaga,
                  );
                  return (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => {
                        handleSelectMonth(selYear, idx + 1);
                        setPickerOpen(false);
                      }}
                      aria-pressed={mKey === selectedMonthKey}
                      className={`opt ${hasData ? '' : 'opacity-60'}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-[1.25fr_1fr] gap-x-6">
            <div>
              <RollingAmount
                value={saldoFinale}
                maxRem={3.5}
                className={saldoFinale < 0 ? 'text-rose-600 dark:text-rose-400' : ''}
              />
              <p className="text-[var(--dim)]">
                {past ? 'rimasti sul conto a fine mese' : 'ti restano sul conto'}
              </p>
            </div>
            <div className="self-end">
              <RollingAmount value={usciteNette} maxRem={2.25} />
              <p className="text-[var(--dim)]">
                spesi in {MONTH_NAMES_IT[selMonth - 1].toLowerCase()}
              </p>
            </div>
          </div>

          {isCurrent && <PaydayBalance />}

          <div className="mt-5">
            <MonthCalendar
              monthKey={selectedMonthKey}
              days={days}
              today={today}
              payday={state.settings.stipendioAtteso?.data}
              selected={day}
              onSelect={setDay}
            />
          </div>
          <Hint id="calendario" className="mt-3">
            Ogni giorno ha il colore della categoria in cui hai speso di più. Tratteggiate le spese
            in arrivo. Tocca un giorno per vedere solo le sue.
          </Hint>

          {story && (
            <button type="button" onClick={() => setStoryOpen(true)} className="btn-2 mt-4 block">
              Riguarda {MONTH_NAMES_IT[selMonth - 1].toLowerCase()} in un minuto
            </button>
          )}
          {story && storyOpen && (
            <MonthStoryDialog story={story} onClose={() => setStoryOpen(false)} />
          )}

          {missingRecurring.length > 0 && (
            <button type="button" onClick={handleGenerateRecurring} className="btn-2 mt-3">
              {missingRecurring.length === 1
                ? 'Aggiungi 1 spesa fissa che manca'
                : `Aggiungi ${missingRecurring.length} spese fisse che mancano`}
            </button>
          )}
          {toastMsg && (
            <p role="status" className="hint mt-3">
              {toastMsg}
            </p>
          )}

          <details className="mt-3">
            <summary className="link min-h-11 cursor-pointer py-2.5">Entrate e dettagli</summary>
            <div className="grid gap-x-16 gap-y-6 pt-3 md:grid-cols-2">
              <div>
                <div className="grid grid-cols-2 gap-6">
                  <label htmlFor="m-busta" className="hint block">
                    Busta paga (€)
                    <AmountInput
                      id="m-busta"
                      value={monthData.bustaPaga}
                      onChange={(bustaPaga) => updateMonthIncome(selectedMonthKey, { bustaPaga })}
                      className="field w-full tabular-nums"
                    />
                  </label>
                  <label htmlFor="m-paghetta" className="hint block">
                    Paghetta (€)
                    <AmountInput
                      id="m-paghetta"
                      value={monthData.paghetta}
                      onChange={(paghetta) => updateMonthIncome(selectedMonthKey, { paghetta })}
                      className="field w-full tabular-nums"
                    />
                  </label>
                </div>
                {altreEntrate.length > 0 && (
                  <ul className="mt-3 tabular-nums">
                    {altreEntrate.map((inc) => (
                      <li key={inc.id} className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openExtra(inc)}
                          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span className="min-w-0 truncate">
                            {inc.descrizione}
                            {inc.data && <span className="hint"> {formatDateShort(inc.data)}</span>}
                          </span>
                          <span className="ml-auto shrink-0 text-emerald-700 dark:text-emerald-400">
                            +{formatCurrency(inc.importo)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteExtraIncome(selectedMonthKey, inc.id)}
                          aria-label={`Elimina ${inc.descrizione}`}
                          className="link hint min-h-11"
                        >
                          Elimina
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={() => openExtra(null)}
                  className="btn-2 mt-2"
                >
                  Altra entrata
                </button>
              </div>
              <div className="tabular-nums">
                <dl className="space-y-2">
                  {(
                    [
                      ['Saldo dal mese prima', saldoIniziale],
                      ['Entrate del mese', entrate],
                      [
                        `Correzione per ripartire dal saldo del ${formatDateFull(state.settings.ripartenza?.data ?? null)}`,
                        computed?.rettifica ?? 0,
                      ],
                      ['Spese ordinarie', 0 - (computed?.usciteOrdinarie ?? 0)],
                      ['Imprevisti', 0 - (computed?.usciteImprevisti ?? 0)],
                      ['Spese fisse', 0 - (computed?.usciteRicorrenti ?? 0)],
                      [versoRisparmi > 0 ? 'Passati ai risparmi' : 'Ripresi dai risparmi', 0 - versoRisparmi],
                    ] as const
                  ).map(
                    ([label, value]) =>
                      value !== 0 && (
                        <div key={label} className="flex justify-between gap-4">
                          <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                          <dd className="shrink-0">{formatCurrency(value)}</dd>
                        </div>
                      ),
                  )}
                  <div className="flex justify-between gap-4 border-t border-[var(--line)] pt-2 font-bold">
                    <dt>{past ? 'Rimasti sul conto' : 'Ti restano sul conto'}</dt>
                    <dd className="shrink-0">{formatCurrency(saldoFinale)}</dd>
                  </div>
                </dl>
                {invMese !== 0 && (
                  <p className="hint mt-3">
                    Tra le spese ci sono {formatCurrency(invMese)} investiti: al{' '}
                    {formatPercent(state.settings.tassoAnnuoPercent, 2)} renderebbero circa{' '}
                    {formatCurrency(rendMensile)} al mese.
                  </p>
                )}
              </div>
            </div>
          </details>
        </section>

        <div>
          <CategoryCard key={`c-${selectedMonthKey}`} monthKey={selectedMonthKey} />
        </div>
      </div>

      <section className="sec">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="ttl">{day === null ? 'Tutte le spese' : `Spese del ${dayLabel(day)}`}</h2>
          {day !== null && (
            <button type="button" onClick={() => setDay(null)} className="link min-h-11">
              Tutto il mese
            </button>
          )}
        </div>
        <div className="mt-2 mb-4 flex flex-wrap items-center gap-2">
          <input
            type="search"
            placeholder="Cerca in tutti i mesi"
            aria-label="Cerca per descrizione o categoria"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className="opt"
          >
            Filtri{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </button>
          {filtersOpen && (
            <div className="flex w-full flex-wrap items-center gap-2">
              <select
                aria-label="Filtra tipologia"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TipologiaSpesa)}
                className="field"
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
                className="field"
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
                className="opt"
              >
                Investimenti
              </button>
              <button
                type="button"
                onClick={() => setOnlyRefunds((v) => !v)}
                aria-pressed={onlyRefunds}
                className="opt"
              >
                Rimborsi
              </button>
            </div>
          )}
        </div>

        {/* Computer: tabella */}
        {filteredRows.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {monthData.uscite.length === 0
                ? 'Nessuna spesa in questo mese.'
                : `Nessuna spesa trovata in ${formatMonthLabel(selectedMonthKey)}.`}
            </p>
            {monthData.uscite.length === 0 && (
              <button type="button" onClick={onOpenQuickAdd} className="btn mt-3">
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
              className="table-wrapper hidden md:block"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <thead className="text-sm text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Data</th>
                    <th className="px-3 py-2.5 font-medium">Descrizione</th>
                    <th className="px-3 py-2.5 font-medium">Categoria</th>
                    <th className="px-3 py-2.5 font-medium">Tipologia</th>
                    <th className="px-3 py-2.5 text-right font-medium">Importo</th>
                    <th className="px-3 py-2.5 text-right font-medium">Progressivo</th>
                    <th className="px-3 py-2.5 text-right font-medium">Azioni</th>
                  </tr>
                </thead>
                <tbody className="[&_td]:border-t [&_td]:border-[var(--line)] [&_th]:border-t [&_th]:border-[var(--line)]">
                  {filteredRows.map(({ exp, cat, isInv, running }) => (
                    <tr key={exp.id} className="hover:bg-[var(--well)]">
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
                              className="text-sm text-slate-500 dark:text-slate-400"
                            >
                              investimento
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <CategoryIcon name={cat} className="h-8 w-8" />
                          <select
                            aria-label={`Categoria per ${exp.descrizione || 'movimento'}`}
                            value={exp.catManuale ?? ''}
                            onChange={(e) => {
                              const val = e.target.value || null;
                              updateExpense(selectedMonthKey, exp.id, { catManuale: val });
                            }}
                            className="field max-w-[220px] bg-transparent! hover:border-[var(--dim)]"
                          >
                            <option value="">Auto: {cat}</option>
                            {state.categories.map((c) => (
                              <option key={c.id} value={c.nome}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <TipologiaLabel tipologia={exp.tipologia} />
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums ${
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
                            onClick={() =>
                              onEditExpense({ monthKey: selectedMonthKey, expense: exp })
                            }
                            aria-label={`Modifica ${exp.descrizione || 'movimento'}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                          >
                            <Edit2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExpense(selectedMonthKey, exp.id)}
                            aria-label={`Elimina ${exp.descrizione || 'movimento'}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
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
            <div className="space-y-6 md:hidden">
              <Hint id="scorri">
                Scorri una spesa a destra per modificarla, a sinistra per eliminarla.
              </Hint>
              {shownGroups.map(([day, rows]) => (
                <section key={day || 'senza-data'}>
                  <h2 className="hint flex justify-between border-b border-[var(--line)] pb-1.5">
                    <span className="first-letter:uppercase">
                      {formatDayLabel(day || null, today)}
                    </span>
                    <span className="tabular-nums">
                      {formatCurrency(rows.reduce((sum, { exp }) => sum + exp.importo, 0))}
                    </span>
                  </h2>
                  {rows.map(({ exp, cat }) => (
                    <ExpenseRow
                      key={exp.id}
                      expense={exp}
                      category={cat}
                      onClick={() => onEditExpense({ monthKey: selectedMonthKey, expense: exp })}
                      onDelete={() => deleteExpense(selectedMonthKey, exp.id)}
                    />
                  ))}
                </section>
              ))}
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFullListKey(selectedMonthKey)}
                  className="btn-2 w-full"
                >
                  {hiddenCount === 1 ? 'Mostra l’altra spesa' : `Mostra le altre ${hiddenCount} spese`}
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {otherMonths.length > 0 && (
        <section aria-labelledby="other-months-title" className="sec space-y-3">
          <h2 id="other-months-title" className="ttl">
            Trovate negli altri mesi ({otherMonths.reduce((sum, m) => sum + m.rows.length, 0)})
          </h2>
          {otherMonths.map(({ monthKey, rows }) => (
            <div key={monthKey}>
              <h3 className="hint flex justify-between border-b border-[var(--line)] pb-1.5">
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
                  note={formatDayShort(exp.data, today)}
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
        title={editingExtra ? 'Modifica entrata' : 'Altra entrata'}
        subtitle={`Mese di ${MONTH_NAMES_IT[selMonth - 1]} ${selYear}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveExtra} className="space-y-3">
          <div>
            <label htmlFor="ex-desc" className="hint block">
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
              className="field w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-amt" className="hint block">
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
                className="field w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ex-date" className="hint block">
                Data (opz.)
              </label>
              <input
                id="ex-date"
                type="date"
                value={extraDate}
                onChange={(e) => setExtraDate(e.target.value)}
                className="field w-full"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExtraModalOpen(false)} className="btn-2">
              Annulla
            </button>
            <button type="submit" className="btn">
              {editingExtra ? 'Salva' : 'Aggiungi entrata'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
