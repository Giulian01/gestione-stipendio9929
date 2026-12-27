import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { expenseLogo } from '../utils/brands';
import { nomeMeseConA } from '../utils/curiosita';
import {
  formatCurrency,
  formatDayMonth,
  formatPercent,
  formatWholeCurrency,
  MONTH_NAMES_IT,
} from '../utils/formatters';
import type { MonthStory } from '../utils/monthStory';
import { CURIOSITA_ICONS } from './CuriositaCard';
import { BrandIcon } from './ui/BrandIcon';

const HUGE = 'mt-1 text-[min(5.5rem,22vw)] leading-none font-bold tracking-[-0.05em] tabular-nums';
const BIG = 'text-[2rem] leading-[1.12] font-bold tracking-[-0.03em]';
const LEAD = 'text-xl leading-snug';

const ordinal = (n: number) => (n === 1 ? 'il più caro' : `il ${n}° più caro`);

function spentText({ open, spent, usual, rank }: MonthStory): string {
  if (usual === null) return 'È il primo mese che racconto: dal prossimo potrò fare confronti.';
  const gap = Math.abs(spent - usual);
  if (open) return `E non è ancora finito. Un mese normale chiude a ${formatWholeCurrency(usual)}.`;
  const versus =
    gap < 5
      ? 'Quasi preciso alla tua media.'
      : `Sono ${formatWholeCurrency(gap)} ${spent > usual ? 'in più' : 'in meno'} del solito.`;
  if (!rank || rank.total < 3) return versus;
  return `${versus} Su ${rank.total} mesi è ${rank.position === rank.total ? 'il più leggero' : ordinal(rank.position)}.`;
}

/** Ogni schermata ha un colore suo e una composizione diversa: mai viola. */
function useScreens(story: MonthStory): { id: string; color: string; body: React.ReactNode }[] {
  const { state } = useFinance();
  const { biggest, changed, curiosita, interest, months, income, spent } = story;
  const name = MONTH_NAMES_IT[Number(story.monthKey.slice(5)) - 1].toLowerCase();
  const Icon = curiosita && CURIOSITA_ICONS[curiosita.icon];
  const topMonth = Math.max(1, ...months.map((m) => m.value));
  const left = income - spent;

  return [
    {
      id: 'speso',
      color: '#ffd43b',
      body: (
        <>
          <p className={LEAD}>{nomeMeseConA(story.monthKey).replace(/^a/, 'A')} hai speso</p>
          <p className={HUGE}>{formatWholeCurrency(spent)}</p>
          <p className={`mt-4 ${LEAD}`}>{spentText(story)}</p>
          {months.length > 1 && (
            <div aria-hidden="true" className="mt-auto flex h-2/5 items-end gap-1.5">
              {months.map((m) => (
                <span
                  key={m.key}
                  className="flex-1 rounded-t-md bg-[#141515]"
                  style={{
                    height: `${Math.max(2, (m.value / topMonth) * 100)}%`,
                    opacity: m.key === story.monthKey ? 1 : 0.18,
                  }}
                />
              ))}
            </div>
          )}
        </>
      ),
    },
    biggest && {
      id: 'grande',
      color: '#7dd3fc',
      body: (
        <>
          <BrandIcon
            name={biggest.expense.descrizione}
            logo={expenseLogo(biggest.expense, state.recurring)}
            category={biggest.category}
            className="mt-6 h-28 w-28"
          />
          <p className={`mt-auto ${LEAD}`}>La spesa più grossa</p>
          <p className={`mt-1 ${BIG}`}>
            {biggest.expense.descrizione || biggest.category},{' '}
            {formatCurrency(biggest.expense.importo)}
          </p>
          <p className={`mt-3 mb-6 ${LEAD}`}>
            {biggest.expense.data && `Era il ${formatDayMonth(biggest.expense.data)}. `}
            Da sola vale il {formatPercent(biggest.percent, 0)} del mese.
          </p>
        </>
      ),
    },
    changed && {
      id: 'cambiata',
      color: '#fda4af',
      body: (
        <>
          <p className={BIG}>
            {formatWholeCurrency(Math.abs(changed.differenza))} in{' '}
            {changed.differenza > 0 ? 'più' : 'meno'} per {changed.categoria}
          </p>
          <p className={`mt-3 ${LEAD}`}>
            {changed.differenza > 0
              ? 'È la categoria salita di più rispetto al solito.'
              : 'È qui che hai tagliato di più rispetto al solito.'}
          </p>
          <div className="mt-auto flex h-1/2 items-end gap-4">
            {[
              ['di solito', changed.riferimento, 0.25],
              [name, changed.importo, 1],
            ].map(([label, value, opacity]) => (
              <div key={label} className="flex h-full flex-1 flex-col justify-end">
                <span className="text-xl font-bold tabular-nums">
                  {formatWholeCurrency(Number(value))}
                </span>
                <span
                  aria-hidden="true"
                  className="my-1.5 rounded-xl bg-[#141515]"
                  style={{
                    height: `${Math.max(1, (Number(value) / Math.max(changed.riferimento, changed.importo)) * 78)}%`,
                    opacity: Number(opacity),
                  }}
                />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </>
      ),
    },
    // Senza interessi si racconta quello che è rimasto
    interest >= 0.01
      ? {
          id: 'interessi',
          color: '#6ee7b7',
          body: (
            <div className="my-auto">
              <p className={LEAD}>Senza fare niente hai guadagnato</p>
              <p className={HUGE}>{formatCurrency(interest)}</p>
              <p className={`mt-4 ${LEAD}`}>
                Sono gli interessi del mese, tasse già tolte. Nei risparmi ora hai{' '}
                {formatCurrency(story.savings)}.
              </p>
            </div>
          ),
        }
      : income > 0 && {
          id: 'rimasto',
          color: '#6ee7b7',
          body: (
            <div className="my-auto">
              <p className={LEAD}>
                {left >= 0 ? 'Ti sono rimasti' : 'Hai speso più di quanto è entrato:'}
              </p>
              <p className={HUGE}>{formatWholeCurrency(Math.abs(left))}</p>
              <p className={`mt-4 ${LEAD}`}>Erano entrati {formatWholeCurrency(income)}.</p>
            </div>
          ),
        },
    curiosita &&
      Icon && {
        id: 'curiosita',
        color: '#fdba74',
        body: (
          <>
            <Icon className="mt-2 h-32 w-32" strokeWidth={1.3} aria-hidden="true" />
            <p className={`mt-auto ${LEAD}`}>
              {formatCurrency(curiosita.importo)} {curiosita.dove}.
            </p>
            <p className={`mt-1 ${BIG}`}>{curiosita.testo}</p>
            <p className="mt-3 mb-6">{curiosita.prezzo}</p>
          </>
        ),
      },
  ].filter((s) => !!s);
}

/** Il mese raccontato in poche schermate da scorrere di lato. */
export const MonthStoryDialog: React.FC<{ story: MonthStory; onClose: () => void }> = ({
  story,
  onClose,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const screens = useScreens(story);
  const last = index === screens.length - 1;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth });

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={`Com'è andato ${MONTH_NAMES_IT[Number(story.monthKey.slice(5)) - 1].toLowerCase()}`}
      className="m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#141515] p-0 text-[#141515] sm:h-[min(46rem,92dvh)] sm:w-[27rem] sm:rounded-[1.75rem]"
    >
      <div
        ref={track}
        tabIndex={0}
        onScroll={(e) =>
          setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))
        }
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none] motion-safe:scroll-smooth"
      >
        {screens.map((s, i) => (
          <section
            key={s.id}
            inert={i !== index}
            className="flex h-full w-full shrink-0 snap-center snap-always flex-col px-7 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-[calc(6rem+env(safe-area-inset-bottom,0px))]"
            style={{ backgroundColor: s.color }}
          >
            {s.body}
          </section>
        ))}
      </div>

      <div className="absolute inset-x-5 top-[calc(1rem+env(safe-area-inset-top,0px))]">
        <div aria-hidden="true" className="flex gap-1.5">
          {screens.map((s, i) => (
            <span
              key={s.id}
              className={`h-1 flex-1 rounded-full bg-[#141515] ${i <= index ? '' : 'opacity-20'}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Chiudi"
          className="mt-1.5 -mr-2 ml-auto grid h-11 w-11 place-items-center rounded-full"
        >
          <X className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>

      <div className="absolute inset-x-7 bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] flex items-center justify-between">
        <button
          type="button"
          onClick={() => go(index - 1)}
          className={`min-h-11 font-semibold ${index === 0 ? 'invisible' : ''}`}
        >
          Indietro
        </button>
        <button
          type="button"
          onClick={() => (last ? dialog.current?.close() : go(index + 1))}
          className="min-h-12 rounded-full bg-[#141515] px-6 font-semibold text-white"
        >
          {last ? 'Fine' : 'Avanti'}
        </button>
      </div>
    </dialog>
  );
};
