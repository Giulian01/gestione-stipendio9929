import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { RecurringItem } from '../types/finance';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatDayMonth, formatMonthLabel } from '../utils/formatters';
import { FREQUENZE, upcomingDeadlines } from '../utils/recurrence';
import {
  computeSubscriptions,
  isSubscription,
  subscriptionChoice,
  type SubscriptionCost,
} from '../utils/subscriptions';
import { BrandIcon } from './ui/BrandIcon';
import { ModalDialog } from './ui/ModalDialog';
import { SwipeRow } from './ui/SwipeRow';

const PRIMARY_CLASS =
  'btn shrink-0';
const SECONDARY_CLASS =
  'btn-2 shrink-0';

/** Tutte le spese fisse dalla più vicina; il filtro mostra solo gli abbonamenti e quanto costano. */
export const FixedExpensesList: React.FC<{ onOpen: (rec: RecurringItem) => void }> = ({ onOpen }) => {
  const { state, addRecurring } = useFinance();
  const [onlySubscriptions, setOnlySubscriptions] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const today = toLocalIsoDate(new Date());
  const report = useMemo(() => computeSubscriptions(state, today), [state, today]);
  const increased = report.items.filter((i) => i.aumento);
  const costs = new Map(report.items.map((item) => [item.rec.id, item]));
  const dates = new Map(upcomingDeadlines(state.recurring, today).map((d) => [d.rec.id, d.date]));
  // In fondo quelle in pausa o finite, che non hanno una prossima data
  const rows = onlySubscriptions
    ? report.items.map((item) => item.rec)
    : [...state.recurring].sort((a, b) =>
        (dates.get(a.id) ?? '9999').localeCompare(dates.get(b.id) ?? '9999')
      );

  return (
    <>
      {state.recurring.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {[false, true].map((only) => (
            <button
              key={String(only)}
              type="button"
              onClick={() => setOnlySubscriptions(only)}
              aria-pressed={onlySubscriptions === only}
              className="opt"
            >
              {only ? `Abbonamenti (${report.items.length})` : `Tutte (${state.recurring.length})`}
            </button>
          ))}
        </div>
      )}

      {onlySubscriptions && state.recurring.length > 0 && (
        <>
          {report.items.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Total label="Costo in un anno" value={report.annuo} note={`${formatCurrency(report.annuo / 12)} al mese in media`} />
              <Total
                label="Aumenti nell'ultimo anno"
                value={report.aumentiInUnAnno}
                note={
                  increased.length === 0
                    ? 'Nessun aumento trovato'
                    : `${increased.length === 1 ? '1 abbonamento' : `${increased.length} abbonamenti`}, spesa in più in un anno`
                }
                warn={increased.length > 0}
              />
              <Total
                label="Già pagati"
                value={report.pagato}
                note={report.pagatoDal ? `Da ${formatMonthLabel(report.pagatoDal).toLowerCase()} a oggi` : 'Nessun pagamento registrato'}
              />
            </div>
          ) : (
            <p className="hint mt-4">Nessuna spesa fissa è segnata come abbonamento.</p>
          )}
          <button type="button" onClick={() => setChoosing(true)} className="btn-2 mt-3">
            Scegli quali sono abbonamenti
          </button>
        </>
      )}

      <ul className="mt-3 grid gap-x-16 lg:grid-cols-2">
        {rows.map((rec) => (
          <FixedExpenseRow
            key={rec.id}
            rec={rec}
            date={dates.get(rec.id)}
            today={today}
            cost={costs.get(rec.id)}
            showYear={onlySubscriptions}
            onOpen={onOpen}
          />
        ))}
      </ul>

      {report.suggerimenti.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-medium">Forse sono abbonamenti</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Li paghi ogni mese, ma non sono tra le spese fisse.
          </p>
          <ul className="mt-2 space-y-2">
            {report.suggerimenti.map((s) => (
              <li key={s.descrizione} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <strong className="block truncate">{s.descrizione}</strong>
                  <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatCurrency(s.importo)} l&apos;ultima volta
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Aggiungi ${s.descrizione} alle spese fisse`}
                  onClick={() => addRecurring({ ...s, attiva: true })}
                  className={SECONDARY_CLASS}
                >
                  Aggiungi
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ModalDialog
        open={choosing}
        onClose={() => setChoosing(false)}
        title="Quali sono abbonamenti?"
        subtitle="Le altre restano spese fisse normali. La scelta si salva subito."
      >
        <SubscriptionChooser onClose={() => setChoosing(false)} />
      </ModalDialog>
    </>
  );
};

const Total: React.FC<{ label: string; value: number; note: string; warn?: boolean }> = ({
  label,
  value,
  note,
  warn,
}) => (
  <div className="rounded-2xl bg-[var(--well)] p-3 tabular-nums">
    <p className="hint">{label}</p>
    <p className="text-xl font-bold">{formatCurrency(value)}</p>
    <p className={warn ? 'text-sm text-amber-700 dark:text-amber-300' : 'hint'}>{note}</p>
  </div>
);

const FixedExpenseRow: React.FC<{
  rec: RecurringItem;
  /** Prossimo pagamento; assente se è in pausa o finita. */
  date?: string;
  today: string;
  /** Presente se è un abbonamento. */
  cost?: SubscriptionCost;
  showYear: boolean;
  onOpen: (rec: RecurringItem) => void;
}> = ({ rec, date, today, cost, showYear, onOpen }) => {
  const { updateRecurring, deleteRecurring } = useFinance();
  const days = date ? Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000) : null;
  const when = days === 0 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`;
  const aumento = cost?.aumento;
  const pagatoDiverso = cost?.pagatoDiverso ?? null;

  return (
    <li className="min-w-0 border-t border-[var(--line)]">
      <SwipeRow onEdit={() => onOpen(rec)} onDelete={() => deleteRecurring(rec.id)}>
        <button
          type="button"
          onClick={() => onOpen(rec)}
          className={`flex w-full items-center gap-3 py-2.5 text-left ${date ? '' : 'opacity-60'}`}
        >
          <BrandIcon name={rec.descrizione} logo={rec.logo} category={rec.categoria} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[1.0625rem] font-medium">{rec.descrizione}</span>
            <span className="hint block">
              {date ? `${formatDayMonth(date)}, ${when}` : rec.attiva ? 'Finita' : 'In pausa'}
              {rec.frequenza && rec.frequenza !== 'mensile' &&
                `, ${FREQUENZE[rec.frequenza].label.toLowerCase()}`}
              {date && rec.meseFine && `, fino a ${formatMonthLabel(rec.meseFine).toLowerCase()}`}
            </span>
          </span>
          <span className="shrink-0 text-right text-[1.0625rem] font-semibold tabular-nums">
            {formatCurrency(rec.importo)}
            {showYear && cost && cost.annuo > 0 && (
              <span className="hint block font-normal">{formatCurrency(cost.annuo)} l&apos;anno</span>
            )}
          </span>
        </button>
      </SwipeRow>

      {aumento && (
        <p className="pb-3 text-sm text-amber-700 tabular-nums dark:text-amber-300">
          Aumentato da {formatCurrency(aumento.da)} a {formatCurrency(aumento.a)}{' '}
          {aumento.dal ? `dal ${formatDateFull(aumento.dal)}` : 'dal prossimo pagamento'}:{' '}
          {formatCurrency(aumento.inUnAnno)} in più in un anno.
        </p>
      )}

      {pagatoDiverso !== null && (
        <div className="flex flex-col gap-2 pb-3 tabular-nums sm:flex-row sm:items-center sm:justify-between">
          <span>
            L&apos;ultima volta hai pagato {formatCurrency(pagatoDiverso)} invece di {formatCurrency(rec.importo)}. È il
            nuovo prezzo?
          </span>
          <button
            type="button"
            aria-label={`Usa ${formatCurrency(pagatoDiverso)} come nuovo prezzo di ${rec.descrizione}`}
            onClick={() => updateRecurring(rec.id, { importo: pagatoDiverso })}
            className={PRIMARY_CLASS}
          >
            Sì, aggiorna
          </button>
        </div>
      )}
    </li>
  );
};

const SubscriptionChooser: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { state, updateRecurring } = useFinance();
  return (
    <div className="space-y-3">
      <ul className="rows mt-4">
        {state.recurring.map((rec) => (
          <li key={rec.id}>
            <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={isSubscription(rec)}
                onChange={(e) =>
                  updateRecurring(rec.id, { abbonamento: subscriptionChoice(e.target.checked, rec.categoria) })
                }
                className="h-5 w-5 shrink-0 rounded accent-brand-600"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">{rec.descrizione}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{rec.categoria}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className={PRIMARY_CLASS}>
          Fatto
        </button>
      </div>
    </div>
  );
};
