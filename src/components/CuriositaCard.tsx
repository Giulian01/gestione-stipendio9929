import React, { useMemo, useState } from 'react';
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
  coloreCuriosita,
  scegliCuriosita,
  tutteLeCuriosita,
  type CuriositaIcon,
  type Posto,
} from '../utils/curiosita';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';

export const CURIOSITA_ICONS: Record<CuriositaIcon, LucideIcon> = {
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

// Come i colori, resta su questo dispositivo
const STORAGE_KEY = 'curiosita-oggi';

/** Vale per un giorno solo: domani la curiosità è di nuovo la stessa su tutti i dispositivi. */
interface Memoria {
  giorno: string;
  /** Quante volte è stata chiesta un'altra curiosità, per ogni punto dell'app. */
  saltate: Partial<Record<Posto, number>>;
  chiuse: Partial<Record<Posto, boolean>>;
}

function leggi(today: string): Memoria {
  const vuota = { giorno: today, saltate: {}, chiuse: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Memoria | null;
    return parsed?.giorno === today ? { ...vuota, ...parsed } : vuota;
  } catch {
    return vuota;
  }
}

function salva(memoria: Memoria): Memoria {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memoria));
  } catch {
    // Senza memoria disponibile vale finché l'app resta aperta
  }
  return memoria;
}

/** Un paragone scherzoso con le spese vere di quei mesi. Ne arriva uno nuovo al giorno. */
export const CuriositaCard: React.FC<{ posto: Posto; monthKeys: string[] }> = ({
  posto,
  monthKeys,
}) => {
  const { state } = useFinance();
  const today = toLocalIsoDate(new Date());
  const [salvata, setMemoria] = useState(() => leggi(today));
  // A mezzanotte, con l'app aperta, si riparte
  const memoria = salvata.giorno === today ? salvata : leggi(today);
  const mesi = monthKeys.join();
  const pool = useMemo(() => tutteLeCuriosita(state, mesi.split(','), today), [state, mesi, today]);
  const saltate = memoria.saltate[posto] ?? 0;
  const scelta = memoria.chiuse[posto] ? null : scegliCuriosita(pool, today, posto, saltate);

  if (!scelta) return null;
  const Icon = CURIOSITA_ICONS[scelta.icon];

  return (
    <aside
      aria-label="Curiosità sulle tue spese"
      className="relative mb-4 rounded-[1.25rem] p-5 text-[#141515] lg:p-6"
      style={{ backgroundColor: coloreCuriosita(scelta.id) }}
    >
      <button
        type="button"
        onClick={() =>
          setMemoria(salva({ ...memoria, chiuse: { ...memoria.chiuse, [posto]: true } }))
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
              setMemoria(
                salva({ ...memoria, saltate: { ...memoria.saltate, [posto]: saltate + 1 } }),
              )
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
