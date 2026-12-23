import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { FrequenzaRicorrente, RecurringItem } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { brandFromName } from '../utils/brands';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatMonthLabel } from '../utils/formatters';
import { addMonths, FREQUENZE } from '../utils/recurrence';
import { isSubscription, subscriptionChoice } from '../utils/subscriptions';
import { LogoPicker } from './ui/LogoPicker';
import { ModalDialog } from './ui/ModalDialog';

/** Mesi da `from` a `to` rispetto a quello corrente, più quello già scelto. */
function monthChoices(from: number, to: number, selected: string): string[] {
  const keys = new Set(selected ? [selected] : []);
  for (let i = from; i <= to; i++) keys.add(addMonths(getCurrentMonthKey(), i));
  return [...keys].sort();
}

/** Aggiunge o modifica una spesa fissa: nome, importo, logo e quando si paga. */
export const RecurringModal: React.FC<{
  target: RecurringItem | 'new' | null;
  onClose: () => void;
}> = ({ target, onClose }) => (
  <ModalDialog
    open={target !== null}
    onClose={onClose}
    title={target === 'new' ? 'Nuova spesa fissa' : 'Modifica spesa fissa'}
  >
    {target && <RecurringForm editing={target === 'new' ? null : target} onClose={onClose} />}
  </ModalDialog>
);

const RecurringForm: React.FC<{ editing: RecurringItem | null; onClose: () => void }> = ({ editing, onClose }) => {
  const { state, addRecurring, updateRecurring, deleteRecurring } = useFinance();
  const [recDesc, setRecDesc] = useState(editing?.descrizione ?? '');
  const [recImporto, setRecImporto] = useState(editing ? formatAmountInput(editing.importo) : '');
  const [recDay, setRecDay] = useState(String(editing?.giornoTipico ?? 1));
  const [recCat, setRecCat] = useState(
    () =>
      editing?.categoria ??
      (state.categories.find((c) => isSubscription({ categoria: c.nome })) ?? state.categories[0])?.nome ??
      'Altro'
  );
  const [recActive, setRecActive] = useState(editing?.attiva ?? true);
  const [recFreq, setRecFreq] = useState<FrequenzaRicorrente>(editing?.frequenza ?? 'mensile');
  const [recStart, setRecStart] = useState(editing?.meseInizio ?? '');
  const [recEnd, setRecEnd] = useState(editing?.meseFine ?? '');
  /** Assente finché non si tocca la casella: intanto decide la categoria. */
  const [recSub, setRecSub] = useState(editing?.abbonamento);
  const [recLogo, setRecLogo] = useState(editing?.logo);

  const amount = parseAmount(recImporto);
  const renamed = editing !== null && recDesc.trim() !== '' && recDesc.trim() !== editing.descrizione;
  const repriced = editing !== null && Number.isFinite(amount) && amount !== editing.importo;
  const oldBrand = editing && editing.logo === undefined ? brandFromName(editing.descrizione)?.id : undefined;

  /** Se il nome nuovo non contiene più il brand, il logo che c'era resta. */
  const rename = (name: string) => {
    setRecDesc(name);
    if (oldBrand && (recLogo === undefined || recLogo === oldBrand)) {
      setRecLogo(brandFromName(name) ? undefined : oldBrand);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recDesc.trim() || !Number.isFinite(amount)) return;
    const payload = {
      descrizione: recDesc.trim(),
      importo: amount,
      giornoTipico: Math.max(1, Math.min(31, Number(recDay) || 1)),
      categoria: recCat,
      attiva: recActive,
      frequenza: recFreq,
      meseInizio: recStart || undefined,
      meseFine: recEnd || undefined,
      abbonamento: recSub === undefined ? undefined : subscriptionChoice(recSub, recCat),
      logo: recLogo,
    };
    if (editing) {
      updateRecurring(editing.id, payload);
    } else {
      addRecurring(payload);
    }
    onClose();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="rec-desc" className="hint block">
          Nome
        </label>
        <input
          id="rec-desc"
          type="text"
          autoFocus={!editing}
          required
          value={recDesc}
          onChange={(e) => rename(e.target.value)}
          placeholder="es. Spotify, Affitto..."
          className="field w-full"
        />
      </div>
      <LogoPicker name={recDesc} category={recCat} value={recLogo} onChange={setRecLogo} />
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
      {editing && (renamed || repriced) && (
        <p role="status" className="hint">
          {renamed && 'Il nuovo nome vale anche per i pagamenti già registrati. '}
          {repriced && 'Il nuovo importo vale per i prossimi, non per quelli già fatti.'}
        </p>
      )}
      <div className="flex items-center justify-between gap-2 pt-2">
        {editing ? (
          <button
            type="button"
            onClick={() => {
              deleteRecurring(editing.id);
              onClose();
            }}
            className="btn-2 text-rose-600 dark:text-rose-400"
          >
            Elimina
          </button>
        ) : (
        <button
          type="button"
          onClick={() => onClose()}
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
  );
};
