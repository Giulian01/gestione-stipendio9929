import React, { useMemo, useState } from 'react';
import { CarFront, Fuel, ShieldCheck, SquareParking, Wrench, type LucideIcon } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { carSettings, computeCarCosts, type CarGroup } from '../utils/carCosts';
import type { ExpenseFilter } from '../utils/expenseFilter';
import { getCurrentMonthKey } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel, MONTH_SHORT_IT } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { Bars } from './ui/Bars';
import { Meter } from './ui/Meter';
import { ModalDialog } from './ui/ModalDialog';
import { RollingAmount } from './ui/RollingAmount';

const GROUPS: Record<CarGroup, { label: string; color: string; Icon: LucideIcon }> = {
  carburante: { label: 'Carburante', color: '#fbbf24', Icon: Fuel },
  assicurazione: { label: 'Assicurazione e bollo', color: '#38bdf8', Icon: ShieldCheck },
  manutenzione: { label: 'Manutenzione', color: '#34d399', Icon: Wrench },
  strada: { label: 'Parcheggi e pedaggi', color: '#fb7185', Icon: SquareParking },
  altro: { label: 'Altro', color: '#a9acac', Icon: CarFront },
};

const perKm = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

/** Quanto costa davvero l'auto, al mese e al chilometro. */
export const CarCosts: React.FC<{ onShowExpenses: (filter: ExpenseFilter) => void }> = ({
  onShowExpenses,
}) => {
  const { state } = useFinance();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const report = useMemo(() => computeCarCosts(state, getCurrentMonthKey()), [state]);
  const biggest = Math.max(0.01, ...(report?.voci ?? []).map((v) => v.mensile));
  const months = report?.monthKeys ?? [];

  return (
    <section aria-labelledby="car-title" className="sec">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="car-title" className="ttl">
          Quanto costa l&apos;auto
        </h2>
        <button type="button" onClick={() => setEditing(true)} className="link min-h-11 shrink-0">
          Imposta
        </button>
      </div>

      {report === null ? (
        <p className="hint mt-1">
          Non trovo spese dell&apos;auto. Tocca Imposta per scegliere quali categorie e parole contare.
        </p>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-16">
          <div>
            <RollingAmount value={report.mensile} maxRem={3} />
            <p className="hint tabular-nums">
              al mese in media, {formatCurrency(report.annuo)} in un anno
              {report.parziale
                ? '. Per ora conta solo questo mese'
                : `. Media da ${formatMonthLabel(months[0]).toLowerCase()} a ${formatMonthLabel(months[months.length - 1]).toLowerCase()}`}
            </p>
            {report.alKm !== null ? (
              <p className="mt-2 text-lg font-semibold tabular-nums">
                {perKm.format(report.alKm)} al chilometro
              </p>
            ) : (
              <button type="button" onClick={() => setEditing(true)} className="btn-2">
                Calcola il costo al chilometro
              </button>
            )}

            <ul className="mt-5 space-y-4">
              {report.voci.map(({ group, mensile, ids }) => {
                const { label, color, Icon } = GROUPS[group];
                return (
                  <li key={group}>
                    <button
                      type="button"
                      disabled={ids.length === 0}
                      onClick={() => onShowExpenses({ title: label, monthKeys: months, ids })}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#141515]"
                        style={{ backgroundColor: color }}
                      >
                        <Icon className="h-4.5 w-4.5" strokeWidth={2.1} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="mb-1 flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-semibold">{label}</span>
                          <span className="shrink-0 tabular-nums">{formatCurrency(mensile)}</span>
                        </span>
                        <Meter
                          label={`${label}, ${formatCurrency(mensile)} al mese`}
                          percent={Math.max(0, (mensile / biggest) * 100)}
                          color={color}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!report.assicurazioneFissa && (
              <p className="hint mt-4">
                Aggiungi assicurazione e bollo tra le spese fisse, ogni anno: qui verranno divisi per
                mese.
              </p>
            )}
          </div>

          {!report.parziale && (
            <div className="mt-6 lg:mt-0">
              <p className="hint tabular-nums">
                {selected === null
                  ? 'Pagati davvero, mese per mese'
                  : `${formatMonthLabel(months[selected])}: ${formatCurrency(report.pagati[selected])}`}
              </p>
              <Bars
                items={months.map((key, i) => ({
                  key,
                  value: report.pagati[i],
                  label: MONTH_SHORT_IT[Number(key.slice(5)) - 1].toLowerCase(),
                }))}
                height={180}
                label="Scegli un mese dell'auto"
                describe={(i) => `${formatMonthLabel(months[i])}, ${formatCurrency(report.pagati[i])}`}
                selected={selected}
                onSelect={setSelected}
              />
              <p className="hint mt-2 tabular-nums">
                Questo mese finora: {formatCurrency(report.meseCorrente)}
              </p>
            </div>
          )}
        </div>
      )}

      <ModalDialog open={editing} onClose={() => setEditing(false)} title="Cosa conta per l'auto">
        {editing && <CarForm onClose={() => setEditing(false)} />}
      </ModalDialog>
    </section>
  );
};

const CarForm: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { state, updateSettings } = useFinance();
  const current = carSettings(state);
  const [km, setKm] = useState(current.kmAlMese ? formatAmountInput(current.kmAlMese) : '');
  const [categorie, setCategorie] = useState(current.categorie);
  const [parole, setParole] = useState(current.parole.join(', '));
  const kmAlMese = km.trim() === '' ? 0 : parseAmount(km);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!(kmAlMese >= 0)) return;
        updateSettings({
          auto: {
            categorie,
            parole: parole.split(',').map((w) => w.trim()).filter(Boolean),
            ...(kmAlMese > 0 && { kmAlMese }),
          },
        });
        tapFeedback();
        onClose();
      }}
      className="space-y-4"
    >
      <label className="hint block">
        Quanti chilometri fai al mese, più o meno?
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          placeholder="es. 800"
          value={km}
          onChange={(e) => setKm(e.target.value)}
          aria-invalid={!(kmAlMese >= 0)}
          className="field mt-1 block w-full"
        />
      </label>
      <fieldset>
        <legend className="hint">Categorie da contare tutte</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {state.categories.map((c) => {
            const on = categorie.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => setCategorie(on ? categorie.filter((id) => id !== c.id) : [...categorie, c.id])}
                className="opt"
              >
                {c.nome}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="hint block">
        Parole che indicano una spesa dell&apos;auto, separate da virgole
        <textarea
          rows={4}
          value={parole}
          onChange={(e) => setParole(e.target.value)}
          className="field mt-1 block w-full"
        />
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={!(kmAlMese >= 0)} className="btn">
          Salva
        </button>
      </div>
    </form>
  );
};
