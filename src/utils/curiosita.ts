import type { FinanceState } from '../types/finance';
import { getEffectiveCategory, isInvestmentExpense } from './financeEngine';
import { MONTH_NAMES_IT } from './formatters';
import { normalizeKey } from './normalizer';

export type CuriositaIcon =
  | 'cavallo'
  | 'gallina'
  | 'uovo'
  | 'caffe'
  | 'pizza'
  | 'cinema'
  | 'pesce'
  | 'papera'
  | 'pianta'
  | 'gelato'
  | 'formaggio'
  | 'pasta'
  | 'erba';

export interface Curiosita {
  id: string;
  cosa: string;
  soggetto: string;
  /** Mese e soggetto. */
  spesa: string;
  importo: number;
  /** "in Benzina a novembre" */
  dove: string;
  testo: string;
  /** Prezzo usato per il conto, mostrato in piccolo. */
  prezzo: string;
  icon: CuriositaIcon;
}

interface Cosa {
  id: string;
  icon: CuriositaIcon;
  uno: string;
  tanti: string;
  /** Prezzo indicativo in euro, dicembre 2026: serve per gioco, non per fare i conti. */
  prezzo: number;
  /** Oltre questo numero il paragone perde senso. */
  max: number;
  battuta: (n: number) => string;
  /** Cose grandi: se i soldi non bastano si dice in quanti mesi uguali ci si arriva. */
  aRate?: boolean;
}

/** "3 settimane", "2 mesi": quanto dura una scorta di tanti giorni. */
function durata(giorni: number): string {
  if (giorni < 14) return `${giorni} giorni`;
  if (giorni < 60) return `${Math.floor(giorni / 7)} settimane`;
  return `${Math.floor(giorni / 30)} mesi`;
}

const COSE: Cosa[] = [
  {
    id: 'cavallo',
    icon: 'cavallo',
    uno: 'un cavallo',
    tanti: 'cavalli',
    prezzo: 2000,
    max: 5,
    aRate: true,
    battuta: () => 'Il fieno è a parte.',
  },
  {
    id: 'asino',
    icon: 'cavallo',
    uno: 'un asino',
    tanti: 'asini',
    prezzo: 500,
    max: 8,
    aRate: true,
    battuta: () => 'Va a erba e non paga il parcheggio.',
  },
  {
    id: 'capretta',
    icon: 'erba',
    uno: 'una capretta tibetana',
    tanti: 'caprette tibetane',
    prezzo: 50,
    max: 12,
    battuta: () => 'Prato rasato compreso nel prezzo.',
  },
  {
    id: 'gallina',
    icon: 'gallina',
    uno: 'una gallina',
    tanti: 'galline',
    prezzo: 14,
    max: 20,
    battuta: () => 'E da lì in poi uova gratis.',
  },
  {
    id: 'uova',
    icon: 'uovo',
    uno: 'un uovo',
    tanti: 'uova',
    prezzo: 0.3,
    max: 1500,
    battuta: (n) => `Una al giorno e bastano per ${durata(n)}.`,
  },
  {
    id: 'caffe',
    icon: 'caffe',
    uno: 'un caffè al bar',
    tanti: 'caffè al bar',
    prezzo: 1.3,
    max: 500,
    battuta: (n) =>
      n < 6
        ? 'Zucchero offerto dalla casa.'
        : `Due al giorno e arrivi a ${durata(Math.floor(n / 2))}.`,
  },
  {
    id: 'pizza',
    icon: 'pizza',
    uno: 'una pizza con la bibita',
    tanti: 'pizze con la bibita',
    prezzo: 12,
    max: 40,
    battuta: (n) =>
      n < 4 ? 'Una fetta si può anche offrire.' : 'Una pizzata tra amici, e offri tu.',
  },
  {
    id: 'cinema',
    icon: 'cinema',
    uno: 'un biglietto del cinema',
    tanti: 'biglietti del cinema',
    prezzo: 9.5,
    max: 60,
    battuta: (n) =>
      n < 6 ? 'Popcorn portati da casa, di nascosto.' : 'Una fila intera, tutta per te.',
  },
  {
    id: 'pesci',
    icon: 'pesce',
    uno: 'un pesce rosso',
    tanti: 'pesci rossi',
    prezzo: 4,
    max: 60,
    battuta: (n) => (n < 6 ? 'Poco rumore, zero passeggiate.' : 'Serve una vasca più grande.'),
  },
  {
    id: 'papere',
    icon: 'papera',
    uno: 'una papera di gomma',
    tanti: 'papere di gomma',
    prezzo: 2.5,
    max: 400,
    battuta: (n) =>
      n < 10 ? 'Il bagno non sarà più lo stesso.' : 'Nella vasca non resta posto per te.',
  },
  {
    id: 'basilico',
    icon: 'pianta',
    uno: 'una piantina di basilico',
    tanti: 'piantine di basilico',
    prezzo: 2.5,
    max: 200,
    battuta: (n) => (n < 6 ? 'Pesto per una cena, se sopravvivono.' : 'Il balcone diventa Genova.'),
  },
  {
    id: 'gelato',
    icon: 'gelato',
    uno: 'un cono gelato',
    tanti: 'coni gelato',
    prezzo: 3,
    max: 200,
    battuta: (n) =>
      n < 6
        ? 'Panna compresa, se la chiedi bene.'
        : `Uno al giorno per ${durata(n)}${n >= 60 ? ', inverno compreso' : ''}.`,
  },
  {
    id: 'parmigiano',
    icon: 'formaggio',
    uno: 'una forma intera di parmigiano',
    tanti: 'forme intere di parmigiano',
    prezzo: 600,
    max: 4,
    aRate: true,
    battuta: () => 'Quasi quaranta chili, grattugia esclusa.',
  },
  {
    id: 'pasta',
    icon: 'pasta',
    uno: 'un chilo di pasta',
    tanti: 'chili di pasta',
    prezzo: 2,
    max: 400,
    battuta: (n) => `Un piatto al giorno per ${durata(n * 10)}.`,
  },
];

const MIN_IMPORTO = 8;
const MAX_RATE = 12;
/** Su salute e investimenti non si scherza. */
const ESCLUSE = /salut|farmac|medic|dottor|ospedal|dentist|veterinar|funeral|invest|debit|prestit/i;

const NUMERI = ['', '', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];
const inLettere = (n: number) => NUMERI[n] || new Intl.NumberFormat('it-IT').format(n);
const euro = (n: number) =>
  `${new Intl.NumberFormat('it-IT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n)} €`;

export function nomeMeseConA(monthKey: string): string {
  const mese = MONTH_NAMES_IT[Number(monthKey.slice(5)) - 1].toLowerCase();
  return `${mese.startsWith('a') ? 'ad' : 'a'} ${mese}`;
}

function frase(cosa: Cosa, importo: number): string | null {
  const n = Math.floor(importo / cosa.prezzo + 1e-9);
  if (n >= 1) {
    if (n > cosa.max) return null;
    return `Ci compravi ${n === 1 ? cosa.uno : `${inLettere(n)} ${cosa.tanti}`}. ${cosa.battuta(n)}`;
  }
  const mesi = Math.ceil(cosa.prezzo / importo - 1e-9);
  if (!cosa.aRate || mesi > MAX_RATE) return null;
  return `${mesi === 2 ? 'Con un altro mese uguale' : `Con altri ${inLettere(mesi - 1)} mesi uguali`} ci compri ${cosa.uno}. ${cosa.battuta(1)}`;
}

/** Tutti i paragoni possibili con le spese di quei mesi, per categoria e per voce ricorrente. */
export function tutteLeCuriosita(
  state: FinanceState,
  monthKeys: string[],
  today: string,
): Curiosita[] {
  const result: Curiosita[] = [];
  for (const monthKey of new Set(monthKeys)) {
    const groups = new Map<
      string,
      { nome: string; preposizione: string; totale: number; volte: number }
    >();
    const add = (key: string, nome: string, preposizione: string, importo: number) => {
      const group = groups.get(key) ?? { nome, preposizione, totale: 0, volte: 0 };
      group.totale += importo;
      group.volte += 1;
      groups.set(key, group);
    };
    for (const u of state.months[monthKey]?.uscite ?? []) {
      const categoria = getEffectiveCategory(u, state.keywordRules);
      if (u.data !== null && u.data > today) continue;
      if (ESCLUSE.test(categoria) || ESCLUSE.test(u.descrizione)) continue;
      if (isInvestmentExpense(u, state.keywordRules)) continue;
      if (categoria !== 'Altro') add(`c:${categoria}`, categoria, 'in', u.importo);
      const voce = u.descrizione.trim();
      if (voce) add(`v:${normalizeKey(voce)}`, voce, 'per', u.importo);
    }
    for (const [key, { nome, preposizione, totale, volte }] of groups) {
      // Una voce vista una volta sola è già raccontata dalla sua categoria
      if (totale < MIN_IMPORTO || (key.startsWith('v:') && volte < 2)) continue;
      for (const cosa of COSE) {
        const testo = frase(cosa, totale);
        if (!testo) continue;
        result.push({
          id: `${monthKey}|${key}|${cosa.id}`,
          cosa: cosa.id,
          soggetto: key,
          spesa: `${monthKey}|${key}`,
          importo: totale,
          dove: `${preposizione} ${nome} ${nomeMeseConA(monthKey)}`,
          testo,
          prezzo: `Contando ${euro(cosa.prezzo)} per ${cosa.uno}.`,
          icon: cosa.icon,
        });
      }
    }
  }
  return result;
}

const COLORI = ['#ffd43b', '#6ee7b7', '#7dd3fc', '#fdba74', '#fda4af'];

/** Sempre lo stesso per la stessa curiosità. */
export function coloreCuriosita(id: string): string {
  return COLORI[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORI.length];
}

export type Posto = 'home' | 'mese';

/** Sposta la scelta lontano da quella dei giorni vicini: primo, così passa per ogni cosa. */
const SALTO = 1009;
const PARTENZA: Record<Posto, number> = { home: 0, mese: 3511 };

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822507) >>> 0;
}

/** Ordine mescolato ma sempre uguale, su ogni dispositivo. */
function mescola(testi: Iterable<string>): string[] {
  return [...new Set(testi)].sort((a, b) => hash(a) - hash(b) || (a < b ? -1 : 1));
}

/**
 * Una curiosità per oggi. Dipende solo dalle spese e dalla data, così telefono, computer e widget
 * Android mostrano la stessa. Ogni giorno passa alla cosa successiva; quando le cose ricominciano
 * cambia la spesa raccontata, quindi una coppia torna solo dopo averle provate tutte.
 * `saltate` è quante volte oggi si è chiesta un'altra.
 */
export function scegliCuriosita(
  pool: Curiosita[],
  today: string,
  posto: Posto,
  saltate = 0,
): Curiosita | null {
  if (pool.length === 0) return null;
  const giorno = Date.parse(today) / 86_400_000 + PARTENZA[posto] + saltate * SALTO;
  const cose = mescola(pool.map((c) => c.cosa));
  const turno = giorno % cose.length;
  const giro = Math.floor(giorno / cose.length);
  const conCosa = pool.filter((c) => c.cosa === cose[turno]);
  const spese = mescola(conCosa.map((c) => c.spesa));
  const spesa = spese[(turno + giro) % spese.length];
  return conCosa.find((c) => c.spesa === spesa)!;
}
