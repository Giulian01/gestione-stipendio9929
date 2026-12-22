import React, { useEffect, useMemo, useState } from 'react';
import {
  Bird,
  Cheese,
  ChessKnight,
  Clapperboard,
  Clover,
  Coffee,
  Duck,
  Egg,
  Fish,
  IceCreamCone,
  Pizza,
  Sprout,
  Wheat,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  SALTATA,
  scegliCuriosita,
  tutteLeCuriosita,
  type CuriositaIcon,
  type Viste,
} from '../utils/curiosita';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';

const ICONS: Record<CuriositaIcon, LucideIcon> = {
  cavallo: ChessKnight,
  gallina: Bird,
  uovo: Egg,
  caffe: Coffee,
  pizza: Pizza,
  cinema: Clapperboard,
  pesce: Fish,
  papera: Duck,
  pianta: Sprout,
  gelato: IceCreamCone,
  formaggio: Cheese,
  pasta: Wheat,
  erba: Clover,
};
const COLORS = ['#ffd43b', '#6ee7b7', '#7dd3fc', '#fdba74', '#fda4af'];

// Come i colori, resta su questo dispositivo
const STORAGE_KEY = 'curiosita';
const MAX_VISTE = 150;

interface Memoria {
  viste: Viste;
  /** Giorno in cui è stata chiusa, per ogni punto dell'app. */
  chiuse: Record<string, string>;
}

function leggi(): Memoria {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Memoria> | null;
    return { viste: parsed?.viste ?? {}, chiuse: parsed?.chiuse ?? {} };
  } catch {
    return { viste: {}, chiuse: {} };
  }
}

function aggiorna(change: (m: Memoria) => Memoria): Memoria {
  const next = change(leggi());
  next.viste = Object.fromEntries(Object.entries(next.viste).slice(-MAX_VISTE));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Senza memoria disponibile può ripetersi
  }
  return next;
}

/** Un paragone scherzoso con le spese vere di quei mesi. Ne arriva uno nuovo al giorno. */
export const CuriositaCard: React.FC<{ posto: 'home' | 'mese'; monthKeys: string[] }> = ({
  posto,
  monthKeys,
}) => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const [memoria, setMemoria] = useState(leggi);
  const mesi = monthKeys.join();
  const pool = useMemo(() => tutteLeCuriosita(state, mesi.split(','), today), [state, mesi, today]);
  const chiusa = memoria.chiuse[posto] === today;
  const scelta = chiusa ? null : scegliCuriosita(pool, memoria.viste, today, posto);
  const id = scelta?.id;

  useEffect(() => {
    if (id) aggiorna((m) => ({ ...m, viste: { ...m.viste, [id]: today } }));
  }, [id, today]);

  if (!scelta) return null;
  const Icon = ICONS[scelta.icon];
  const color =
    COLORS[[...scelta.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length];

  return (
    <aside
      aria-label="Curiosità sulle tue spese"
      className="relative mb-4 rounded-[1.25rem] p-5 text-[#141515] lg:p-6"
      style={{ backgroundColor: color }}
    >
      <button
        type="button"
        onClick={() =>
          setMemoria(aggiorna((m) => ({ ...m, chiuse: { ...m.chiuse, [posto]: today } })))
        }
        aria-label="Chiudi la curiosità, domani ne arriva un'altra"
        className="absolute top-1.5 right-1.5 grid h-11 w-11 place-items-center rounded-full hover:bg-black/10"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="flex items-start gap-4 pr-7">
        <Icon className="mt-0.5 h-13 w-13 shrink-0" strokeWidth={1.6} aria-hidden="true" />
        <div className="min-w-0">
          <p className="leading-snug tabular-nums">
            {formatCurrency(scelta.importo)} {scelta.dove}.
          </p>
          <p className="mt-1 text-xl leading-snug font-bold tracking-tight">{scelta.testo}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 pl-17 text-sm">
        <span className="tabular-nums">{scelta.prezzo}</span>
        {pool.length > 1 && (
          <button
            type="button"
            onClick={() =>
              setMemoria(aggiorna((m) => ({ ...m, viste: { ...m.viste, [scelta.id]: SALTATA } })))
            }
            className="min-h-11 font-bold underline underline-offset-4"
          >
            Un&apos;altra
          </button>
        )}
      </div>
    </aside>
  );
};
