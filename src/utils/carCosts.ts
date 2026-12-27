import type { CarSettings, CategoryDef, Expense, FinanceState, RecurringItem } from '../types/finance';
import { getEffectiveCategory } from './financeEngine';
import { normalizeKey } from './normalizer';
import { addMonths, monthlyEquivalent } from './recurrence';

export type CarGroup = 'carburante' | 'assicurazione' | 'manutenzione' | 'strada' | 'altro';

const FUEL = ['benzina', 'diesel', 'gasolio', 'gpl', 'metano', 'carburante', 'rifornimento', 'distributore'];
/** In ordine: vale il primo gruppo che corrisponde. */
const GROUP_WORDS: [CarGroup, string[]][] = [
  ['assicurazione', ['assicurazione', 'rca', 'polizza', 'bollo']],
  [
    'manutenzione',
    ['tagliando', 'meccanico', 'officina', 'gommista', 'gomme', 'pneumatici', 'revisione', 'carrozziere', 'autolavaggio', 'lavaggio'],
  ],
  ['strada', ['parcheggio', 'parcheggi', 'pedaggio', 'pedaggi', 'casello', 'autostrada', 'telepass', 'ztl']],
  ['carburante', FUEL],
];

export const DEFAULT_CAR_WORDS = [
  'auto', 'macchina', 'assicurazione auto', 'rca', 'bollo', 'tagliando', 'meccanico', 'gommista', 'gomme',
  'pneumatici', 'revisione', 'autolavaggio', 'parcheggio', 'pedaggio', 'autostrada', 'telepass',
  'benzina', 'diesel', 'gpl', 'metano', 'carburante',
];

const isFuelCategory = (nome: string) => /benzina|carburant/i.test(nome);

export function carSettings(state: Pick<FinanceState, 'settings' | 'categories'>): CarSettings {
  return (
    state.settings.auto ?? {
      categorie: state.categories
        .filter((c: CategoryDef) => isFuelCategory(c.nome) || /\bauto\b/i.test(c.nome))
        .map((c) => c.id),
      parole: DEFAULT_CAR_WORDS,
    }
  );
}

/** Parole intere: "bollo" non deve trovare "bollone", né "auto" trovare "autobus". */
const asWords = (text: string) => ` ${normalizeKey(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const mentions = (text: string, words: string[]) =>
  words.some((w) => asWords(w).trim() !== '' && text.includes(asWords(w)));

export interface CarVoice {
  group: CarGroup;
  /** Costo medio al mese. */
  mensile: number;
  /** Spese registrate nel periodo. */
  ids: string[];
}

export interface CarReport {
  /** Mesi su cui si fa la media, dal più vecchio. */
  monthKeys: string[];
  /** Vero se c'è solo il mese in corso, quindi la media è parziale. */
  parziale: boolean;
  mensile: number;
  annuo: number;
  alKm: number | null;
  voci: CarVoice[];
  /** Pagati davvero in ogni mese del periodo. */
  pagati: number[];
  meseCorrente: number;
  /** Vero se l'assicurazione o il bollo sono tra le spese fisse. */
  assicurazioneFissa: boolean;
}

/**
 * Costo dell'auto negli ultimi 12 mesi chiusi, dalla prima spesa. Le spese fisse valgono per la
 * loro quota mensile, così un'assicurazione annuale non pesa solo nel mese in cui si paga.
 */
export function computeCarCosts(state: FinanceState, currentMonth: string): CarReport | null {
  const { categorie, parole, kmAlMese } = carSettings(state);
  const names = new Set(state.categories.filter((c) => categorie.includes(c.id)).map((c) => c.nome));
  const belongs = (descrizione: string, categoria: string) =>
    names.has(categoria) || mentions(asWords(descrizione), parole);
  const groupOf = (descrizione: string, categoria: string): CarGroup =>
    GROUP_WORDS.find(([, words]) => mentions(asWords(descrizione), words))?.[0] ??
    (isFuelCategory(categoria) ? 'carburante' : 'altro');

  const fixed = state.recurring.filter(
    (r: RecurringItem) =>
      r.attiva && !(r.meseFine && r.meseFine < currentMonth) && belongs(r.descrizione, r.categoria)
  );
  const fixedIds = new Set(fixed.map((r) => r.id));
  const fixedNames = new Set(fixed.map((r) => normalizeKey(r.descrizione)));
  const isFixed = (u: Expense) =>
    u.recurringId ? fixedIds.has(u.recurringId) : u.tipologia === 'SI' && fixedNames.has(normalizeKey(u.descrizione));

  const expensesOf = (key: string) =>
    (state.months[key]?.uscite ?? []).flatMap((u) => {
      const categoria = getEffectiveCategory(u, state.keywordRules);
      return isFixed(u) || belongs(u.descrizione, categoria) ? [{ u, group: groupOf(u.descrizione, categoria) }] : [];
    });
  const paid = (key: string) => expensesOf(key).reduce((sum, { u }) => sum + u.importo, 0);

  const lastYear = Array.from({ length: 12 }, (_, i) => addMonths(currentMonth, i - 12));
  const first = lastYear.findIndex((key) => expensesOf(key).length > 0);
  const parziale = first < 0;
  const monthKeys = parziale ? [currentMonth] : lastYear.slice(first);
  if (parziale && fixed.length === 0 && expensesOf(currentMonth).length === 0) return null;

  const voices = new Map<CarGroup, CarVoice>();
  const voice = (group: CarGroup) => {
    const existing = voices.get(group) ?? { group, mensile: 0, ids: [] };
    voices.set(group, existing);
    return existing;
  };
  for (const key of monthKeys) {
    for (const { u, group } of expensesOf(key)) {
      const v = voice(group);
      v.ids.push(u.id);
      if (!isFixed(u)) v.mensile += u.importo / monthKeys.length;
    }
  }
  for (const rec of fixed) voice(groupOf(rec.descrizione, rec.categoria)).mensile += monthlyEquivalent(rec);

  const voci = [...voices.values()].sort((a, b) => b.mensile - a.mensile);
  const mensile = voci.reduce((sum, v) => sum + v.mensile, 0);
  return {
    monthKeys,
    parziale,
    mensile,
    annuo: mensile * 12,
    alKm: kmAlMese ? mensile / kmAlMese : null,
    voci,
    pagati: monthKeys.map(paid),
    meseCorrente: paid(currentMonth),
    assicurazioneFissa: fixed.some((r) => groupOf(r.descrizione, r.categoria) === 'assicurazione'),
  };
}
