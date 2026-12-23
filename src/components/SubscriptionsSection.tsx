import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { RecurringItem } from '../types/finance';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { FREQUENZE } from '../utils/recurrence';
import {
  computeSubscriptions,
  isSubscription,
  subscriptionChoice,
  type SubscriptionCost,
} from '../utils/subscriptions';
import { BrandIcon } from './ui/BrandIcon';
import { Hint } from './ui/Hint';
import { ModalDialog } from './ui/ModalDialog';

const PRIMARY_CLASS =
  'btn shrink-0';
const SECONDARY_CLASS =
  'btn-2 shrink-0';

/** Quanto costano in un anno le spese fisse che sono abbonamenti, e quali sono aumentate. */
export const SubscriptionsSection: React.FC<{ onOpen: (rec: RecurringItem) => void }> = ({ onOpen }) => {
  const { state, addRecurring } = useFinance();
  const [choosing, setChoosing] = useState(false);
  const today = toLocalIsoDate(new Date());
  const report = useMemo(() => computeSubscriptions(state, today), [state, today]);
  const increased = report.items.filter((i) => i.aumento);

  return (
    <section
      aria-labelledby="subscriptions-title"
      className="sec"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="subscriptions-title" className="ttl">
          Abbonamenti
        </h2>
        {state.recurring.length > 0 && (
          <button type="button" onClick={() => setChoosing(true)} className="link min-h-11">
            Scegli
          </button>
        )}
      </div>
      <Hint id="abbonamenti">
        Sono già compresi nelle spese fisse. Puoi scegliere tu quali contare qui.
      </Hint>

      {report.items.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Nessuna spesa fissa è segnata come abbonamento.
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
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
          <ul className="rows mt-4">
            {report.items.map((item) => (
              <SubscriptionRow key={item.rec.id} item={item} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}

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
    </section>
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

const SubscriptionRow: React.FC<{ item: SubscriptionCost; onOpen: (rec: RecurringItem) => void }> = ({
  item,
  onOpen,
}) => {
  const { updateRecurring } = useFinance();
  const { rec, annuo, aumento, pagatoDiverso } = item;
  const label = FREQUENZE[rec.frequenza ?? 'mensile'].label.toLowerCase();

  return (
    <li className="space-y-2 py-3">
      <button
        type="button"
        onClick={() => onOpen(rec)}
        className={`flex w-full items-center gap-3 text-left ${annuo === 0 ? 'opacity-60' : ''}`}
      >
        <BrandIcon name={rec.descrizione} logo={rec.logo} category={rec.categoria} />
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[1.0625rem] font-medium">{rec.descrizione}</strong>
          <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {formatCurrency(rec.importo)} {label}
          </span>
        </span>
        <span className="shrink-0 text-right text-[1.0625rem] font-semibold tabular-nums">
          {annuo > 0 ? (
            <>
              {formatCurrency(annuo)}
              <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">in un anno</span>
            </>
          ) : (
            <span className="text-xs font-medium">{rec.attiva ? 'Non più da pagare' : 'In pausa'}</span>
          )}
        </span>
      </button>

      {aumento && (
        <p className="text-sm text-amber-700 tabular-nums dark:text-amber-300">
            Aumentato da {formatCurrency(aumento.da)} a {formatCurrency(aumento.a)}{' '}
            {aumento.dal ? `dal ${formatDateFull(aumento.dal)}` : 'dal prossimo pagamento'}:{' '}
            {formatCurrency(aumento.inUnAnno)} in più in un anno.
          </p>
      )}

      {pagatoDiverso !== null && (
        <div className="flex flex-col gap-2 tabular-nums sm:flex-row sm:items-center sm:justify-between">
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
