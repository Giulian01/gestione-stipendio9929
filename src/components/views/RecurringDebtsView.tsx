import React, { useMemo, useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import type { DebtItem, FrequenzaRicorrente, RecurringItem, StatoDebito } from '../../types/finance';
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
import { residualDebt } from '../../utils/debts';
import { isSubscription, subscriptionChoice } from '../../utils/subscriptions';
import { GoalsSection } from '../GoalsSection';
import { DeadlinesPanel } from '../DeadlinesPanel';
import { DebtProgress } from '../DebtProgress';
import { PayDebtModal } from '../PayDebtModal';
import { SubscriptionsSection } from '../SubscriptionsSection';
import { CategoryIcon } from '../ui/CategoryIcon';
import { Hint } from '../ui/Hint';
import { RollingAmount } from '../ui/RollingAmount';
import { ModalDialog } from '../ui/ModalDialog';
import { SwipeRow } from '../ui/SwipeRow';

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
  /** Assente finché non si tocca la casella: intanto decide la categoria. */
  const [recSub, setRecSub] = useState<boolean | undefined>();

  // Debt Filter & Modal
  const [debtFilter, setDebtFilter] = useState<'ALL' | StatoDebito>('ALL');
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [debtVoce, setDebtVoce] = useState('');
  const [debtImporto, setDebtImporto] = useState('');
  const [debtStato, setDebtStato] = useState<StatoDebito>('Aperto');
  const [debtNote, setDebtNote] = useState('');
  const [debtDate, setDebtDate] = useState('');
  const [debtRata, setDebtRata] = useState('');

  const [payTarget, setPayTarget] = useState<DebtItem | null>(null);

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
        ? `Aggiunte ${count} spese fisse mancanti in ${label}.`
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
      setRecSub(item.abbonamento);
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
      setRecSub(undefined);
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
      abbonamento: recSub === undefined ? undefined : subscriptionChoice(recSub, recCat),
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
      setDebtRata(item.rata ? formatAmountInput(item.rata) : '');
    } else {
      setEditingDebt(null);
      setDebtVoce('');
      setDebtImporto('');
      setDebtStato('Aperto');
      setDebtNote('');
      setDebtDate(toLocalIsoDate(new Date()));
      setDebtRata('');
    }
    setDebtModalOpen(true);
  };

  const submitDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseAmount(debtImporto);
    const rata = debtRata.trim() === '' ? 0 : parseAmount(debtRata);
    if (!debtVoce.trim() || !Number.isFinite(num) || !(rata >= 0)) return;
    const payload = {
      voce: debtVoce.trim(),
      importo: num,
      stato: debtStato,
      note: debtNote.trim(),
      data: debtDate || null,
      rata: rata || undefined,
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
      const residual = residualDebt(d);
      if (d.stato === 'Da verificare') daVerificare += residual;
      else aperti += residual;
      saldati += d.importo - residual;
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

  const monthPicker = (
    <select
      aria-label="Mese in cui registrare le spese fisse"
      value={genMonthKey}
      onChange={(e) => setGenMonthKey(e.target.value)}
      className="field"
    >
      {monthOptions.map((key) => (
        <option key={key} value={key}>
          {formatMonthLabel(key).toLowerCase()}
        </option>
      ))}
    </select>
  );

  return (
    <div>
      <section className="sec">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="ttl">Spese fisse</h1>
          <button type="button" onClick={() => openRecModal()} className="link min-h-11">
            Aggiungi
          </button>
        </div>
        <RollingAmount value={monthlyRecurringTotal} maxRem={3.5} className="mt-2" />
        <p className="text-lg text-slate-500 tabular-nums dark:text-slate-400">
          al mese in media, {formatCurrency(annualRecurringTotal)} in un anno
        </p>

        {missingInTarget.length > 0 || genMonthKey !== getCurrentMonthKey() ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-4">
            <button
              type="button"
              onClick={handleGenerateNow}
              disabled={missingInTarget.length === 0}
              className="btn-2 mr-0!"
            >
              {missingInTarget.length === 1
                ? 'Aggiungi quella che manca a'
                : `Aggiungi le ${missingInTarget.length} mancanti a`}
            </button>
            {monthPicker}
          </div>
        ) : (
          <p className="hint mt-4 flex flex-wrap items-center gap-x-3">
            Tutte già registrate a {monthPicker}
          </p>
        )}
        {genFeedback && (
          <p role="status" className="hint">
            {genFeedback}
          </p>
        )}

        <DeadlinesPanel />

        <h2 className="mt-8 text-lg font-medium">Tutte</h2>
        <div className="mt-1 grid gap-x-16 lg:grid-cols-2">
          {state.recurring.map((rec) => (
            <div key={rec.id} className="min-w-0 border-t border-[var(--line)]">
              <SwipeRow onEdit={() => openRecModal(rec)} onDelete={() => deleteRecurring(rec.id)}>
                <button
                  type="button"
                  onClick={() => openRecModal(rec)}
                  className={`flex w-full items-center gap-3 py-2.5 text-left ${
                    rec.attiva ? '' : 'opacity-60'
                  }`}
                >
                  <CategoryIcon name={rec.categoria} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[1.0625rem] font-medium">{rec.descrizione}</span>
                    <span className="hint block">
                      {rec.attiva ? '' : 'In pausa, '}
                      {FREQUENZE[rec.frequenza ?? 'mensile'].label.toLowerCase()}, il{' '}
                      {rec.giornoTipico}
                      {rec.meseFine && `, fino a ${formatMonthLabel(rec.meseFine).toLowerCase()}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[1.0625rem] font-semibold tabular-nums">
                    {formatCurrency(rec.importo)}
                  </span>
                </button>
              </SwipeRow>
            </div>
          ))}
        </div>
      </section>

      <SubscriptionsSection />

      <section className="sec">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="ttl">Debiti</h2>
          <button type="button" onClick={() => openDebtModal()} className="link min-h-11">
            Aggiungi
          </button>
        </div>
        <Hint id="debiti" className="mt-1">
          Quelli aperti o da verificare vengono tolti da quanto puoi spendere.
        </Hint>

        {state.debts.length > 0 && (
          <>
            <dl className="mt-3 max-w-lg space-y-2 tabular-nums">
              {(
                [
                  ['Da pagare', debtTotals.aperti],
                  ['Da verificare', debtTotals.daVerificare],
                  ['Già pagati', debtTotals.saldati],
                  ['Saldo senza i debiti', currentSaldo - debtTotals.nonSaldati],
                ] as const
              )
                .filter(([label, value]) => value !== 0 || label === 'Saldo senza i debiti')
                .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd>{formatCurrency(value)}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              {(['ALL', 'Da verificare', 'Aperto', 'Saldato'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDebtFilter(st)}
                  aria-pressed={debtFilter === st}
                  className="opt"
                >
                  {st === 'ALL' ? 'Tutti' : st}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="rows mt-2">
          {filteredDebts.map((debt) => (
            <div key={debt.id} className="pb-3">
              <SwipeRow onEdit={() => openDebtModal(debt)} onDelete={() => deleteDebt(debt.id)}>
                <button
                  type="button"
                  onClick={() => openDebtModal(debt)}
                  className="flex w-full items-baseline justify-between gap-4 py-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-[1.0625rem]">{debt.voce}</span>
                    <span className="hint block">
                      {[debt.stato, debt.data && formatDateFull(debt.data), debt.note]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-[1.0625rem] tabular-nums">
                    {formatCurrency(debt.stato === 'Saldato' ? debt.importo : residualDebt(debt))}
                  </span>
                </button>
              </SwipeRow>
              <DebtProgress debt={debt} />
              {debt.stato !== 'Saldato' && (
                <button type="button" onClick={() => setPayTarget(debt)} className="btn-2">
                  Registra un pagamento
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <GoalsSection />

      {/* Recurring Modal */}
      <ModalDialog
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title={editingRec ? 'Modifica spesa fissa' : 'Nuova spesa fissa'}
      >
        <form onSubmit={submitRec} className="space-y-3">
          <div>
            <label htmlFor="rec-desc" className="hint block">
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
              className="field w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-amt" className="hint block">
                Importo (€)
              </label>
              <input
                id="rec-amt"
                type="text"
                inputMode="decimal"
                required
                value={recImporto}
                onChange={(e) => setRecImporto(e.target.value)}
                className="field w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rec-day" className="hint block">
                Giorno tipico (1-31)
              </label>
              <input
                id="rec-day"
                type="number"
                min={1}
                max={31}
                value={recDay}
                onChange={(e) => setRecDay(e.target.value)}
                className="field w-full"
              />
            </div>
          </div>
          <div>
            <label htmlFor="rec-cat" className="hint block">
              Categoria
            </label>
            <select
              id="rec-cat"
              value={recCat}
              onChange={(e) => setRecCat(e.target.value)}
              className="field w-full"
            >
              {state.categories.map((c) => (
                <option key={c.id} value={c.nome}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="hint block">
              Si ripete
              <select
                value={recFreq}
                onChange={(e) => {
                  const freq = e.target.value as FrequenzaRicorrente;
                  setRecFreq(freq);
                  if (freq !== 'mensile' && !recStart) setRecStart(getCurrentMonthKey());
                }}
                className="field mt-1 block w-full"
              >
                {Object.entries(FREQUENZE).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="hint block">
              {recFreq === 'mensile' ? 'Dal mese' : 'Un mese in cui si paga'}
              <select
                value={recStart}
                onChange={(e) => setRecStart(e.target.value)}
                className="field mt-1 block w-full"
              >
                {recFreq === 'mensile' && <option value="">Sempre</option>}
                {monthChoices(-12, 12, recStart).map((key) => (
                  <option key={key} value={key}>
                    {formatMonthLabel(key)}
                  </option>
                ))}
              </select>
            </label>
            <label className="hint block">
              Fino a
              <select
                value={recEnd}
                onChange={(e) => setRecEnd(e.target.value)}
                className="field mt-1 block w-full"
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
            Attiva: aggiungila da sola ogni volta
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={isSubscription({ abbonamento: recSub, categoria: recCat })}
              onChange={(e) => setRecSub(e.target.checked)}
              className="rounded"
            />
            È un abbonamento
          </label>
          <div className="flex items-center justify-between gap-2 pt-2">
            {editingRec ? (
              <button
                type="button"
                onClick={() => {
                  deleteRecurring(editingRec.id);
                  setRecModalOpen(false);
                }}
                className="btn-2 text-rose-600 dark:text-rose-400"
              >
                Elimina
              </button>
            ) : (
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="btn-2"
            >
              Annulla
            </button>
            )}
            <button
              type="submit"
              className="btn"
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
            <label htmlFor="deb-voce" className="hint block">
              Voce / Creditore
            </label>
            <input
              id="deb-voce"
              type="text"
              autoFocus
              required
              value={debtVoce}
              onChange={(e) => setDebtVoce(e.target.value)}
              className="field w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="deb-amt" className="hint block">
                Importo (€)
              </label>
              <input
                id="deb-amt"
                type="text"
                inputMode="decimal"
                required
                value={debtImporto}
                onChange={(e) => setDebtImporto(e.target.value)}
                className="field w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="deb-stato" className="hint block">
                Stato
              </label>
              <select
                id="deb-stato"
                value={debtStato}
                onChange={(e) => setDebtStato(e.target.value as StatoDebito)}
                className="field w-full"
              >
                <option value="Da verificare">Da verificare</option>
                <option value="Aperto">Aperto</option>
                <option value="Saldato">Saldato</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="deb-rata" className="hint block">
              Importo di ogni rata (€, facoltativo)
            </label>
            <input
              id="deb-rata"
              type="text"
              inputMode="decimal"
              value={debtRata}
              onChange={(e) => setDebtRata(e.target.value)}
              placeholder="vuoto se non è a rate"
              className="field w-full tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="deb-date" className="hint block">
                Data
              </label>
              <input
                id="deb-date"
                type="date"
                value={debtDate}
                onChange={(e) => setDebtDate(e.target.value)}
                className="field w-full"
              />
            </div>
            <div>
              <label htmlFor="deb-note" className="hint block">
                Note
              </label>
              <input
                id="deb-note"
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                className="field w-full"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {editingDebt ? (
              <button
                type="button"
                onClick={() => {
                  deleteDebt(editingDebt.id);
                  setDebtModalOpen(false);
                }}
                className="btn-2 text-rose-600 dark:text-rose-400"
              >
                Elimina
              </button>
            ) : (
            <button
              type="button"
              onClick={() => setDebtModalOpen(false)}
              className="btn-2"
            >
              Annulla
            </button>
            )}
            <button
              type="submit"
              className="btn"
            >
              Salva
            </button>
          </div>
        </form>
      </ModalDialog>

      <PayDebtModal debt={payTarget} onClose={() => setPayTarget(null)} />
    </div>
  );
};
