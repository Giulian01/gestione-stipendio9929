import React, { useMemo, useState } from 'react';
import { ListChecks, Plus, Tv, TrendingUp } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { FREQUENZE } from '../utils/recurrence';
import {
  computeSubscriptions,
  isSubscription,
  subscriptionChoice,
  type SubscriptionCost,
} from '../utils/subscriptions';
import { ModalDialog } from './ui/ModalDialog';

const PRIMARY_CLASS =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500';
const SECONDARY_CLASS =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

/** Quanto costano in un anno le spese fisse che sono abbonamenti, e quali sono aumentate. */
export const SubscriptionsSection: React.FC = () => {
  const { state, addRecurring } = useFinance();
  const [choosing, setChoosing] = useState(false);
  const today = toLocalIsoDate(new Date());
  const report = useMemo(() => computeSubscriptions(state, today), [state, today]);
  const increased = report.items.filter((i) => i.aumento);

  return (
    <section
      aria-labelledby="subscriptions-title"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="subscriptions-title" className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Tv className="h-5 w-5 text-violet-500" aria-hidden="true" />
            Abbonamenti
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Sono già compresi nelle spese fisse. Puoi scegliere tu quali contare qui.
          </p>
        </div>
        {state.recurring.length > 0 && (
          <button type="button" onClick={() => setChoosing(true)} className={SECONDARY_CLASS}>
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            Scegli gli abbonamenti
          </button>
        )}
      </div>

      {report.items.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Nessuna spesa fissa è segnata come abbonamento.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
              note={report.pagatoDal ? `Da ${formatMonthLabel(report.pagatoDal)} a oggi` : 'Nessun pagamento registrato'}
            />
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {report.items.map((item) => (
              <SubscriptionRow key={item.rec.id} item={item} />
            ))}
          </ul>
        </>
      )}

      {report.suggerimenti.length > 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
          <h3 className="text-sm font-semibold">Forse sono abbonamenti</h3>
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
                  <Plus className="h-4 w-4" aria-hidden="true" />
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
  <div
    className={`rounded-xl p-3 ${
      warn ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'bg-slate-100 dark:bg-slate-800/70'
    }`}
  >
    <p className="text-[11px] font-medium">{label}</p>
    <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(value)}</p>
    <p className="mt-0.5 text-[11px] tabular-nums">{note}</p>
  </div>
);

const SubscriptionRow: React.FC<{ item: SubscriptionCost }> = ({ item }) => {
  const { updateRecurring } = useFinance();
  const { rec, annuo, aumento, pagatoDiverso } = item;
  const label = FREQUENZE[rec.frequenza ?? 'mensile'].label.toLowerCase();

  return (
    <li className="space-y-2 py-3">
      <div className={`flex items-start justify-between gap-3 ${annuo === 0 ? 'opacity-60' : ''}`}>
        <div className="min-w-0">
          <strong className="block truncate text-sm">{rec.descrizione}</strong>
          <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {formatCurrency(rec.importo)} {label}
          </span>
        </div>
        <span className="shrink-0 text-right text-sm font-bold tabular-nums">
          {annuo > 0 ? (
            <>
              {formatCurrency(annuo)}
              <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">in un anno</span>
            </>
          ) : (
            <span className="text-xs font-semibold">{rec.attiva ? 'Non più da pagare' : 'In pausa'}</span>
          )}
        </span>
      </div>

      {aumento && (
        <p className="flex items-start gap-1.5 text-xs font-medium text-amber-800 tabular-nums dark:text-amber-300">
          <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Aumentato da {formatCurrency(aumento.da)} a {formatCurrency(aumento.a)}{' '}
            {aumento.dal ? `dal ${formatDateFull(aumento.dal)}` : 'dal prossimo pagamento'}:{' '}
            {formatCurrency(aumento.inUnAnno)} in più in un anno.
          </span>
        </p>
      )}

      {pagatoDiverso !== null && (
        <div className="flex flex-col gap-2 rounded-xl bg-amber-500/10 p-2.5 text-xs tabular-nums sm:flex-row sm:items-center sm:justify-between">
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
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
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
                <span className="block truncate font-semibold">{rec.descrizione}</span>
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
