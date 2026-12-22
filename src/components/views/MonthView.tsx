import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { TipologiaSpesa } from '../../types/finance';
import {
  createEmptyMonth,
  getCurrentMonthKey,
  getEffectiveCategory,
  getMissingRecurringForMonth,
  isInvestmentExpense,
  makeMonthKey,
} from '../../utils/financeEngine';
import {
  formatCurrency,
  formatDateFull,
  formatDateShort,
  MONTH_NAMES_IT,
  MONTH_SHORT_IT,
} from '../../utils/formatters';
import { parseAmount } from '../../utils/amount';
import { AmountInput } from '../ui/AmountInput';
import { CategoryBadge, TipologiaBadge } from '../ui/CategoryBadge';
import { ModalDialog } from '../ui/ModalDialog';
import type { QuickAddEditTarget } from '../QuickAddModal';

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

  const handleGenerateRecurring = () => {
    const count = generateRecurringInMonth(selectedMonthKey);
    setToastMsg(
      count > 0
        ? `Generate ${count} spese ricorrenti (SI) per ${MONTH_NAMES_IT[selMonth - 1]}.`
        : 'Tutte le spese ricorrenti attive sono già presenti in questo mese.'
    );
    setTimeout(() => setToastMsg(null), 4000);
  };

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

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rowsWithRunning.filter(({ exp, cat, isInv }) => {
      if (typeFilter !== 'ALL' && exp.tipologia !== typeFilter) return false;
      if (catFilter !== 'ALL' && cat !== catFilter) return false;
      if (onlyInv && !isInv) return false;
      if (onlyRefunds && exp.importo >= 0) return false;
      if (q) {
        const descText = (exp.descrizione || 'senza descrizione').toLowerCase();
        if (!descText.includes(q) && !cat.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [rowsWithRunning, search, typeFilter, catFilter, onlyInv, onlyRefunds]);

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
      {/* Year & 12-Month Selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {MONTH_NAMES_IT[selMonth - 1]} {selYear}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Entrate, movimenti mensili e riepilogo progressivo
            </p>
          </div>

          <div className="flex items-center gap-2">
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

            <button
              type="button"
              onClick={handleGenerateRecurring}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Genera SI {missingRecurring.length > 0 ? `(${missingRecurring.length})` : ''}
              </span>
            </button>
          </div>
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
                onClick={() => handleSelectMonth(selYear, mNum)}
                className={`relative rounded-xl px-2 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-emerald-600 text-white shadow-sm'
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

        {toastMsg && (
          <p role="status" className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {toastMsg}
          </p>
        )}
      </section>

      {/* Top Monthly Income & Summary */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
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

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Disponibilità Totale
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(disponibilita)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Uscite Nette
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {formatCurrency(usciteNette)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Saldo Finale
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                saldoFinale >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrency(saldoFinale)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Ordinarie / Imprev. / SI
            </p>
            <p className="mt-1 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {formatCurrency(computed?.usciteOrdinarie ?? 0)} ·{' '}
              <span className="text-amber-600 dark:text-amber-400">
                {formatCurrency(computed?.usciteImprevisti ?? 0)}
              </span>{' '}
              ·{' '}
              <span className="text-violet-600 dark:text-violet-400">
                {formatCurrency(computed?.usciteRicorrenti ?? 0)}
              </span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Investimenti Mese
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-teal-600 dark:text-teal-400">
              {formatCurrency(invMese)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
              Rendimento Teorico ({state.settings.tassoAnnuoPercent}%)
            </p>
            <p className="mt-1 text-sm font-bold tabular-nums text-teal-600 dark:text-teal-400">
              +{formatCurrency(rendMensile)} / mese
            </p>
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Cerca descrizione o categoria..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtra tipologia"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TipologiaSpesa)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">Tutte le tipologie</option>
              <option value="ORDINARIA">ORDINARIA</option>
              <option value="X">X · Imprevisto</option>
              <option value="SI">SI · Ricorrente</option>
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
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Rimborsi (−)
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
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
              Nessun movimento trovato per i filtri selezionati.
            </p>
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

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {filteredRows.map(({ exp, cat, isInv }) => (
                <article
                  key={exp.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {exp.descrizione || (
                          <span className="italic text-slate-400">Senza descrizione</span>
                        )}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatDateShort(exp.data)}
                        </span>
                        <TipologiaBadge tipologia={exp.tipologia} />
                        {isInv && (
                          <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-600 dark:text-teal-300">
                            INV
                          </span>
                        )}
                      </div>
                    </div>
                    <p
                      className={`shrink-0 text-base font-bold tabular-nums ${
                        exp.importo < 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatCurrency(exp.importo)}
                    </p>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-700/60">
                    <CategoryBadge categoryName={cat} categories={state.categories} compact />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditExpense({ monthKey: selectedMonthKey, expense: exp })}
                        aria-label="Modifica"
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
                      >
                        <Edit2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteExpense(selectedMonthKey, exp.id)}
                        aria-label="Elimina"
                        className="rounded-lg p-2 text-slate-500 hover:bg-rose-500/15 hover:text-rose-500 dark:text-slate-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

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
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              Aggiungi entrata
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
