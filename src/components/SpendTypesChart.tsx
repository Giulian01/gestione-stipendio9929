import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useWidth } from '../hooks/useWidth';
import type { ComputedMonth, TipologiaSpesa } from '../types/finance';
import type { ExpenseFilter } from '../utils/expenseFilter';
import { getCurrentMonthKey } from '../utils/financeEngine';
import {
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  MONTH_SHORT_IT,
} from '../utils/formatters';
import { hasMovements } from '../utils/monthComparison';
import { fixedShareOfIncome } from '../utils/spendPatterns';
import { isOpen } from '../utils/yearReview';
import { Scrub } from './ui/Scrub';

const HEIGHT = 220;
const LABELS = 28;

const TYPES: {
  id: TipologiaSpesa;
  label: string;
  color: string;
  of: (m: ComputedMonth) => number;
}[] = [
  { id: 'SI', label: 'Fisse', color: '#3b82f6', of: (m) => m.usciteRicorrenti },
  { id: 'ORDINARIA', label: 'Ordinarie', color: '#d97706', of: (m) => m.usciteOrdinarie },
  { id: 'X', label: 'Imprevisti', color: '#ec4899', of: (m) => m.usciteImprevisti },
];

/** Uscite di ogni mese divise per tipo, con una tacca alle entrate: oltre la tacca si è speso di più. */
export const SpendTypesChart: React.FC<{
  months: ComputedMonth[];
  year: number;
  onShowExpenses: (filter: ExpenseFilter) => void;
}> = ({ months, year, onShowExpenses }) => {
  const { state } = useFinance();
  const { ref, width } = useWidth<HTMLDivElement>();
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const currentMonthKey = getCurrentMonthKey();

  const shown = months.filter((m) => hasMovements(m));
  const isClosed = (m: ComputedMonth) => !isOpen(state, m, currentMonthKey);
  const chosen = shown.findIndex((m) => m.monthKey === chosenKey);
  const scope = chosen >= 0 ? [shown[chosen]] : shown;
  const sum = (of: (m: ComputedMonth) => number) => scope.reduce((total, m) => total + of(m), 0);
  const total = sum((m) => m.usciteNette);
  const fixedShare = fixedShareOfIncome(shown.filter(isClosed));

  if (shown.length === 0) {
    return (
      <div>
        <h2 className="ttl">Quanto se ne va, e in cosa</h2>
        <p className="hint mt-1">Nessun movimento nel {year}.</p>
      </div>
    );
  }

  const top = Math.max(
    1,
    ...shown.map((m) =>
      Math.max(
        isClosed(m) ? m.entrateTotali : 0,
        TYPES.reduce((t, type) => t + Math.max(0, type.of(m)), 0),
      ),
    ),
  );
  const plot = HEIGHT - LABELS;
  const size = (v: number) => (Math.max(0, v) / top) * (plot - 6);
  const step = width / shown.length;
  const bar = Math.min(34, step * 0.6);

  return (
    <div>
      <h2 className="ttl">Quanto se ne va, e in cosa</h2>
      {fixedShare !== null && (
        <p className="mt-1">
          Nei mesi chiusi, su 100 € che entrano{' '}
          <strong>{Math.round(fixedShare)} €</strong> vanno in spese fisse.
        </p>
      )}

      <div ref={ref} className="scrub-box relative mt-4" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true" className="block">
            <line x1={0} x2={width} y1={plot} y2={plot} stroke="var(--line)" />
            {shown.map((m, i) => {
              const center = (i + 0.5) * step;
              let level = plot;
              return (
                <g key={m.monthKey}>
                  <g opacity={chosen < 0 || chosen === i ? 1 : 0.3} className="transition-opacity">
                    {TYPES.map((type) => {
                      const height = size(type.of(m));
                      level -= height;
                      return (
                        <rect
                          key={type.label}
                          x={center - bar / 2}
                          y={level}
                          width={bar}
                          // Due pixel di fondo separano un tipo dall'altro
                          height={Math.max(0, height - 2)}
                          rx={Math.min(3, height / 3)}
                          fill={type.color}
                        />
                      );
                    })}
                  </g>
                  {isClosed(m) && m.entrateTotali > 0 && (
                    <rect
                      x={center - bar / 2 - 5}
                      y={plot - size(m.entrateTotali) - 1.5}
                      width={bar + 10}
                      height={3}
                      rx={1.5}
                      fill="var(--ink)"
                      stroke="var(--card)"
                      strokeWidth={1.5}
                      paintOrder="stroke"
                    />
                  )}
                  <text
                    x={center}
                    y={HEIGHT - 5}
                    textAnchor="middle"
                    fontSize={step < 30 ? 12 : 14}
                    fill={chosen === i ? 'var(--ink)' : 'var(--dim)'}
                  >
                    {MONTH_SHORT_IT[m.month - 1].toLowerCase()}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
        <Scrub
          count={shown.length}
          value={Math.max(0, chosen)}
          label="Scegli un mese"
          valueText={
            chosen < 0
              ? 'Tutto l’anno'
              : `${formatMonthLabel(shown[chosen].monthKey)}, uscite ${formatCurrency(total)}`
          }
          toIndex={(f) => Math.floor(f * shown.length)}
          onMove={(i) => setChosenKey(shown[i].monthKey)}
        />
      </div>

      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <h3 className="font-semibold">
          {chosen >= 0 ? formatMonthLabel(shown[chosen].monthKey) : `Tutto il ${year}`}
        </h3>
        {chosen >= 0 && (
          <button type="button" onClick={() => setChosenKey(null)} className="link">
            Tutto l&apos;anno
          </button>
        )}
      </div>
      <ul className="tabular-nums">
        {TYPES.map((type) => {
          const value = sum(type.of);
          return (
            <li key={type.id}>
              <button
                type="button"
                onClick={() =>
                  onShowExpenses({
                    title: type.label,
                    monthKeys: scope.map((m) => m.monthKey),
                    tipologia: type.id,
                  })
                }
                className="flex min-h-9 w-full items-center gap-3 text-left"
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded"
                  style={{ backgroundColor: type.color }}
                />
                <span className="flex-1">{type.label}</span>
                <span className="font-semibold">{formatCurrency(value)}</span>
                <span className="w-12 text-right text-[var(--dim)]">
                  {total > 0 ? formatPercent((value / total) * 100, 0) : ''}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--dim)]" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        <li className="flex min-h-9 items-center gap-3">
          <span aria-hidden="true" className="h-[3px] w-3.5 rounded-full bg-[var(--ink)]" />
          <span className="flex-1">
            Entrate{chosen >= 0 && !isClosed(shown[chosen]) && ', non ancora complete'}
          </span>
          <span className="font-semibold">{formatCurrency(sum((m) => m.entrateTotali))}</span>
          {/* Lo spazio della percentuale e della freccia delle righe sopra */}
          <span className="w-20" />
        </li>
      </ul>
    </div>
  );
};
