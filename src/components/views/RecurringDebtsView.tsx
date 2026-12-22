import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Plus,
  RefreshCw,
  Repeat,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { DebtItem, FrequenzaRicorrente, RecurringItem, StatoDebito, TipologiaSpesa } from '../../types/finance';
import {
  createEmptyMonth,
  getCurrentMonthKey,
  getMissingRecurringForMonth,
  getSelectableMonths,
  toLocalIsoDate,
} from '../../utils/financeEngine';
import { formatAmountInput, parseAmount } from '../../utils/amount';
import { formatCurrency, formatDateFull, formatMonthLabel, MONTH_NAMES_IT } from '../../utils/formatters';
import { addMonths, FREQUENZE, monthlyEquivalent } from '../../utils/recurrence';
import { DeadlinesPanel } from '../DeadlinesPanel';
import { CategoryBadge } from '../ui/CategoryBadge';
import { ModalDialog } from '../ui/ModalDialog';

/** Mesi da `from` a `to` rispetto a quello corrente, più quello già scelto. */
function monthChoices(from: number, to: number, selected: string): string[] {
  const keys = new Set(selected ? [selected] : []);
  for (let i = from; i <= to; i++) keys.add(addMonths(getCurrentMonthKey(), i));
  return [...keys].sort();
}

export const RecurringDebtsView: React.FC = () => {
  const {
    state,
    timeline,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    generateRecurringInMonth,
    addDebt,
    updateDebt,
    deleteDebt,
    settleDebt,
  } = useFinance();

  // Month picker for recurring generation
  const [genMonthKey, setGenMonthKey] = useState(getCurrentMonthKey);
  const [genFeedback, setGenFeedback] = useState<string | null>(null);

  // Recurring Modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringItem | null>(null);
  const [recDesc, setRecDesc] = useState('');
  const [recImporto, setRecImporto] = useState('');
  const [recDay, setRecDay] = useState('1');
  const [recCat, setRecCat] = useState('Abbonamenti & Utenze');
  const [recActive, setRecActive] = useState(true);
  const [recFreq, setRecFreq] = useState<FrequenzaRicorrente>('mensile');
  const [recStart, setRecStart] = useState('');
  const [recEnd, setRecEnd] = useState('');

  // Debt Filter & Modal
  const [debtFilter, setDebtFilter] = useState<'ALL' | StatoDebito>('ALL');
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [debtVoce, setDebtVoce] = useState('');
  const [debtImporto, setDebtImporto] = useState('');
  const [debtStato, setDebtStato] = useState<StatoDebito>('Aperto');
  const [debtNote, setDebtNote] = useState('');
  const [debtDate, setDebtDate] = useState('');

  // Settle Debt Modal
  const [settleTarget, setSettleTarget] = useState<DebtItem | null>(null);
  const [settleCreateExpense, setSettleCreateExpense] = useState(true);
  const [settleMonthKey, setSettleMonthKey] = useState(getCurrentMonthKey);
  const [settleDate, setSettleDate] = useState(() => toLocalIsoDate(new Date()));
  const [settleTipologia, setSettleTipologia] = useState<TipologiaSpesa>('ORDINARIA');

  const activeRecurring = state.recurring.filter((r) => r.attiva);
  const monthlyRecurringTotal = activeRecurring.reduce((a, r) => a + monthlyEquivalent(r), 0);
  const annualRecurringTotal = monthlyRecurringTotal * 12;

  const monthOptions = useMemo(() => getSelectableMonths(state), [state]);

  const missingInTarget = useMemo(() => {
    const [y, m] = genMonthKey.split('-').map(Number);
    const md = state.months[genMonthKey] ?? createEmptyMonth(y, m);
    return getMissingRecurringForMonth(md, state.recurring);
  }, [genMonthKey, state.months, state.recurring]);

  const handleGenerateNow = () => {
    const [y, m] = genMonthKey.split('-').map(Number);
    const count = generateRecurringInMonth(genMonthKey);
    const label = `${MONTH_NAMES_IT[m - 1]} ${y}`;
    setGenFeedback(
      count > 0
        ? `Aggiunte ${count} voci SI mancanti in ${label}.`
        : `Nessuna voce mancante: ${label} ha già tutte le ricorrenti attive.`
    );
    setTimeout(() => setGenFeedback(null), 4000);
  };

  const openRecModal = (item?: RecurringItem) => {
    if (item) {
      setEditingRec(item);
      setRecDesc(item.descrizione);
      setRecImporto(formatAmountInput(item.importo));
      setRecDay(item.giornoTipico.toString());
      setRecCat(item.categoria);
      setRecActive(item.attiva);
      setRecFreq(item.frequenza ?? 'mensile');
      setRecStart(item.meseInizio ?? '');
      setRecEnd(item.meseFine ?? '');
    } else {
      setEditingRec(null);
      setRecDesc('');
      setRecImporto('');
      setRecDay('1');
      setRecCat('Abbonamenti & Utenze');
      setRecActive(true);
      setRecFreq('mensile');
      setRecStart('');
      setRecEnd('');
    }
    setRecModalOpen(true);
  };

  const submitRec = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseAmount(recImporto);
    if (!recDesc.trim() || !Number.isFinite(num)) return;
    const payload = {
      descrizione: recDesc.trim(),
      importo: num,
      giornoTipico: Math.max(1, Math.min(31, Number(recDay) || 1)),
      categoria: recCat,
      attiva: recActive,
      frequenza: recFreq,
      meseInizio: recStart || undefined,
      meseFine: recEnd || undefined,
    };
    if (editingRec) {
      updateRecurring(editingRec.id, payload);
    } else {
      addRecurring(payload);
    }
    setRecModalOpen(false);
  };

  const openDebtModal = (item?: DebtItem) => {
    if (item) {
      setEditingDebt(item);
      setDebtVoce(item.voce);
      setDebtImporto(formatAmountInput(item.importo));
      setDebtStato(item.stato);
      setDebtNote(item.note);
      setDebtDate(item.data ?? '');
    } else {
      setEditingDebt(null);
      setDebtVoce('');
      setDebtImporto('');
      setDebtStato('Aperto');
      setDebtNote('');
      setDebtDate(toLocalIsoDate(new Date()));
    }
    setDebtModalOpen(true);
  };

  const submitDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseAmount(debtImporto);
    if (!debtVoce.trim() || !Number.isFinite(num)) return;
    const payload = {
      voce: debtVoce.trim(),
      importo: num,
      stato: debtStato,
      note: debtNote.trim(),
      data: debtDate || null,
    };
    if (editingDebt) {
      updateDebt(editingDebt.id, payload);
    } else {
      addDebt(payload);
    }
    setDebtModalOpen(false);
  };

  const debtTotals = useMemo(() => {
    let daVerificare = 0;
    let aperti = 0;
    let saldati = 0;
    for (const d of state.debts) {
      if (d.stato === 'Da verificare') daVerificare += d.importo;
      else if (d.stato === 'Aperto') aperti += d.importo;
      else saldati += d.importo;
    }
    return {
      daVerificare,
      aperti,
      saldati,
      nonSaldati: daVerificare + aperti,
    };
  }, [state.debts]);

  const filteredDebts = useMemo(
    () => state.debts.filter((d) => debtFilter === 'ALL' || d.stato === debtFilter),
    [state.debts, debtFilter]
  );

  const latestMonth = timeline.orderedMonths[timeline.orderedMonths.length - 1];
  const currentSaldo = latestMonth ? latestMonth.saldoFinale : state.settings.saldoInizialePrimoMese;

  return (
    <div className="space-y-8">
      {/* SECTION 1: SPESE RICORRENTI (SI) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Repeat className="h-5 w-5 text-violet-500" aria-hidden="true" />
              <h1 className="text-xl font-bold tracking-tight">Spese Ricorrenti (Tag SI)</h1>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Abbonamenti e quote fisse, mensili, trimestrali o annuali. Generazione automatica senza duplicati.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openRecModal()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuova ricorrente
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-violet-500/10 p-3">
            <p className="text-[11px] font-medium text-violet-700 dark:text-violet-300">
              Media Mensile Attiva
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-violet-700 dark:text-violet-300">
              {formatCurrency(monthlyRecurringTotal)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Totale Annuo
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">
              {formatCurrency(annualRecurringTotal)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Genera nel mese
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <select
                aria-label="Mese in cui generare le ricorrenti"
                value={genMonthKey}
                onChange={(e) => setGenMonthKey(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
              >
                {monthOptions.map((key) => {
                  const [y, m] = key.split('-').map(Number);
                  return (
                    <option key={key} value={key}>
                      {MONTH_NAMES_IT[m - 1]} {y}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={handleGenerateNow}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Genera ({missingInTarget.length})
              </button>
            </div>
          </div>
        </div>

        {genFeedback && (
          <p role="status" className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {genFeedback}
          </p>
        )}

        <DeadlinesPanel />

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {state.recurring.map((rec) => (
            <div
              key={rec.id}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                rec.attiva
                  ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                  : 'border-dashed border-slate-200 opacity-60 dark:border-slate-800'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold">{rec.descrizione}</p>
                  {!rec.attiva && (
                    <span className="rounded bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-semibold">
                      In pausa
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Giorno {rec.giornoTipico} · {FREQUENZE[rec.frequenza ?? 'mensile'].label}
                    {rec.meseFine && `, fino a ${formatMonthLabel(rec.meseFine)}`}
                  </span>
                  <CategoryBadge categoryName={rec.categoria} categories={state.categories} compact />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-bold tabular-nums">{formatCurrency(rec.importo)}</span>
                <button
                  type="button"
                  onClick={() => updateRecurring(rec.id, { attiva: !rec.attiva })}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
                >
                  {rec.attiva ? 'Pausa' : 'Attiva'}
                </button>
                <button
                  type="button"
                  onClick={() => openRecModal(rec)}
                  aria-label={`Modifica ${rec.descrizione}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteRecurring(rec.id)}
                  aria-label={`Elimina ${rec.descrizione}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-500 dark:text-slate-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2: DEBITI */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight">Debiti &amp; Importi da Regolare</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tutti gli importi con stato «Da verificare» o «Aperto» vengono sottratti dalla Liquidità Reale Netta.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openDebtModal()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuovo debito
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-amber-500/10 p-3">
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Da verificare
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300">
              {formatCurrency(debtTotals.daVerificare)}
            </p>
          </div>
          <div className="rounded-xl bg-rose-500/10 p-3">
            <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">Aperti</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
              {formatCurrency(debtTotals.aperti)}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-500/10 p-3">
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Saldati
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {formatCurrency(debtTotals.saldati)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Liquidità Reale Netta
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(currentSaldo - debtTotals.nonSaldati)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Da verificare', 'Aperto', 'Saldato'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setDebtFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                debtFilter === st
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {st === 'ALL' ? 'Tutti' : st}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {filteredDebts.map((debt) => (
            <div
              key={debt.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">{debt.voce}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      debt.stato === 'Saldato'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : debt.stato === 'Aperto'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {debt.stato}
                  </span>
                  {debt.data && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateFull(debt.data)}
                    </span>
                  )}
                </div>
                {debt.note && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{debt.note}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-base font-bold tabular-nums">
                  {formatCurrency(debt.importo)}
                </span>

                <select
                  aria-label={`Stato per ${debt.voce}`}
                  value={debt.stato}
                  onChange={(e) =>
                    updateDebt(debt.id, { stato: e.target.value as StatoDebito })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="Da verificare">Da verificare</option>
                  <option value="Aperto">Aperto</option>
                  <option value="Saldato">Saldato</option>
                </select>

                {debt.stato !== 'Saldato' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettleTarget(debt);
                      setSettleCreateExpense(true);
                      setSettleMonthKey(getCurrentMonthKey());
                      setSettleDate(toLocalIsoDate(new Date()));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Segna saldato
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openDebtModal(debt)}
                  aria-label={`Modifica ${debt.voce}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  <Edit2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteDebt(debt.id)}
                  aria-label={`Elimina ${debt.voce}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-500 dark:text-slate-400"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recurring Modal */}
      <ModalDialog
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title={editingRec ? 'Modifica spesa ricorrente' : 'Nuova spesa ricorrente'}
      >
        <form onSubmit={submitRec} className="space-y-3">
          <div>
            <label htmlFor="rec-desc" className="mb-1 block text-xs font-medium">
              Descrizione
            </label>
            <input
              id="rec-desc"
              type="text"
              autoFocus
              required
              value={recDesc}
              onChange={(e) => setRecDesc(e.target.value)}
              placeholder="es. Spotify, Affitto..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-amt" className="mb-1 block text-xs font-medium">
                Importo (€)
              </label>
              <input
                id="rec-amt"
                type="text"
                inputMode="decimal"
                required
                value={recImporto}
                onChange={(e) => setRecImporto(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="rec-day" className="mb-1 block text-xs font-medium">
                Giorno tipico (1-31)
              </label>
              <input
                id="rec-day"
                type="number"
                min={1}
                max={31}
                value={recDay}
                onChange={(e) => setRecDay(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label htmlFor="rec-cat" className="mb-1 block text-xs font-medium">
              Categoria
            </label>
            <select
              id="rec-cat"
              value={recCat}
              onChange={(e) => setRecCat(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {state.categories.map((c) => (
                <option key={c.id} value={c.nome}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium">
              Si ripete
              <select
                value={recFreq}
                onChange={(e) => {
                  const freq = e.target.value as FrequenzaRicorrente;
                  setRecFreq(freq);
                  if (freq !== 'mensile' && !recStart) setRecStart(getCurrentMonthKey());
                }}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {Object.entries(FREQUENZE).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {recFreq === 'mensile' ? 'Dal mese' : 'Un mese in cui si paga'}
              <select
                value={recStart}
                onChange={(e) => setRecStart(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {recFreq === 'mensile' && <option value="">Sempre</option>}
                {monthChoices(-12, 12, recStart).map((key) => (
                  <option key={key} value={key}>
                    {formatMonthLabel(key)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Fino a
              <select
                value={recEnd}
                onChange={(e) => setRecEnd(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Senza fine</option>
                {monthChoices(0, 60, recEnd).map((key) => (
                  <option key={key} value={key}>
                    {formatMonthLabel(key)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={recActive}
              onChange={(e) => setRecActive(e.target.checked)}
              className="rounded"
            />
            Attiva (includi nella generazione automatica)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Salva
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Debt Add/Edit Modal */}
      <ModalDialog
        open={debtModalOpen}
        onClose={() => setDebtModalOpen(false)}
        title={editingDebt ? 'Modifica debito' : 'Nuovo debito'}
      >
        <form onSubmit={submitDebt} className="space-y-3">
          <div>
            <label htmlFor="deb-voce" className="mb-1 block text-xs font-medium">
              Voce / Creditore
            </label>
            <input
              id="deb-voce"
              type="text"
              autoFocus
              required
              value={debtVoce}
              onChange={(e) => setDebtVoce(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="deb-amt" className="mb-1 block text-xs font-medium">
                Importo (€)
              </label>
              <input
                id="deb-amt"
                type="text"
                inputMode="decimal"
                required
                value={debtImporto}
                onChange={(e) => setDebtImporto(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="deb-stato" className="mb-1 block text-xs font-medium">
                Stato
              </label>
              <select
                id="deb-stato"
                value={debtStato}
                onChange={(e) => setDebtStato(e.target.value as StatoDebito)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Da verificare">Da verificare</option>
                <option value="Aperto">Aperto</option>
                <option value="Saldato">Saldato</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="deb-date" className="mb-1 block text-xs font-medium">
                Data
              </label>
              <input
                id="deb-date"
                type="date"
                value={debtDate}
                onChange={(e) => setDebtDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="deb-note" className="mb-1 block text-xs font-medium">
                Note
              </label>
              <input
                id="deb-note"
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDebtModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
            >
              Salva
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Settle Debt Confirmation Modal */}
      <ModalDialog
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title="Segna debito come saldato"
        subtitle={
          settleTarget
            ? `${settleTarget.voce} · ${formatCurrency(settleTarget.importo)}`
            : undefined
        }
      >
        {settleTarget && (
          <div className="space-y-4">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-800/50">
              <input
                type="checkbox"
                checked={settleCreateExpense}
                onChange={(e) => setSettleCreateExpense(e.target.checked)}
                className="mt-1 rounded"
              />
              <span>
                Registra automaticamente un&apos;uscita di{' '}
                <strong>{formatCurrency(settleTarget.importo)}</strong> nei movimenti mensili
              </span>
            </label>

            {settleCreateExpense && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="st-month" className="mb-1 block text-xs font-medium">
                    Mese
                  </label>
                  <select
                    id="st-month"
                    value={settleMonthKey}
                    onChange={(e) => setSettleMonthKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {monthOptions.map((key) => {
                      const [y, m] = key.split('-').map(Number);
                      return (
                        <option key={key} value={key}>
                          {MONTH_NAMES_IT[m - 1]} {y}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor="st-date" className="mb-1 block text-xs font-medium">
                    Data
                  </label>
                  <input
                    id="st-date"
                    type="date"
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="st-tip" className="mb-1 block text-xs font-medium">
                    Tipologia
                  </label>
                  <select
                    id="st-tip"
                    value={settleTipologia}
                    onChange={(e) => setSettleTipologia(e.target.value as TipologiaSpesa)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="ORDINARIA">ORDINARIA</option>
                    <option value="X">X · Imprevisto</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => {
                  settleDebt(settleTarget.id, {
                    createExpense: settleCreateExpense,
                    monthKey: settleMonthKey,
                    data: settleDate || null,
                    tipologia: settleTipologia,
                  });
                  setSettleTarget(null);
                }}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Conferma saldo
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
