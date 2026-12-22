import type { FinanceState, RecurringItem } from '../types/finance';
import { getEffectiveCategory } from './financeEngine';
import { normalizeKey } from './normalizer';
import { addMonths, isDueInMonth } from './recurrence';

/** Sotto questa differenza è un arrotondamento (6,99 segnato come 7), non un prezzo nuovo. */
const PRICE_TOLERANCE = 0.05;

const isSubscriptionCategory = (categoria: string) => /abbonament/i.test(categoria);

/** Scelta dell'utente, se c'è; altrimenti decide la categoria. */
export function isSubscription(rec: Pick<RecurringItem, 'abbonamento' | 'categoria'>): boolean {
  return rec.abbonamento ?? isSubscriptionCategory(rec.categoria);
}

/** Valore da salvare: assente finché coincide con la categoria, così segue i suoi cambi. */
export function subscriptionChoice(checked: boolean, categoria: string): boolean | undefined {
  return checked === isSubscriptionCategory(categoria) ? undefined : checked;
}

export interface SubscriptionPayment {
  data: string;
  importo: number;
}

export interface PriceIncrease {
  da: number;
  a: number;
  /** Primo pagamento al prezzo nuovo; null se non è ancora stato pagato. */
  dal: string | null;
  inUnAnno: number;
}

export interface SubscriptionCost {
  rec: RecurringItem;
  /** Costo dei prossimi 12 mesi al prezzo segnato; 0 se è in pausa o finito. */
  annuo: number;
  aumento: PriceIncrease | null;
  /** Ultimo importo pagato, se non è quello segnato nella spesa fissa. */
  pagatoDiverso: number | null;
}

export interface SubscriptionSuggestion {
  descrizione: string;
  importo: number;
  giornoTipico: number;
  categoria: string;
  meseInizio: string;
}

export interface SubscriptionsReport {
  /** Quelli da pagare, dal più caro, poi quelli in pausa o finiti. */
  items: SubscriptionCost[];
  annuo: number;
  aumentiInUnAnno: number;
  /** Pagamenti registrati negli ultimi 12 mesi. */
  pagato: number;
  /** Mese del primo pagamento di quei 12 mesi. */
  pagatoDal: string | null;
  suggerimenti: SubscriptionSuggestion[];
}

const differs = (a: number, b: number) => Math.abs(a - b) > PRICE_TOLERANCE;

/** Pagamenti già fatti di ogni ricorrente, dal più vecchio: collegati per id, altrimenti per nome. */
function paymentsByRecurring(state: FinanceState, today: string) {
  const ids = new Set(state.recurring.map((r) => r.id));
  const idByName = new Map<string, string | null>();
  for (const rec of state.recurring) {
    const name = normalizeKey(rec.descrizione);
    // Con due ricorrenti dallo stesso nome non si può sapere a quale appartiene il pagamento
    idByName.set(name, idByName.has(name) ? null : rec.id);
  }

  const payments = new Map<string, SubscriptionPayment[]>();
  const unlinked: (SubscriptionPayment & { name: string; descrizione: string; categoria: string })[] = [];
  for (const [monthKey, month] of Object.entries(state.months)) {
    for (const u of month.uscite) {
      const payment = { data: u.data ?? `${monthKey}-01`, importo: u.importo };
      const name = normalizeKey(u.descrizione);
      if (u.importo <= 0 || !name || payment.data > today) continue;
      const id = u.recurringId && ids.has(u.recurringId) ? u.recurringId : idByName.get(name);
      if (id) payments.set(id, [...(payments.get(id) ?? []), payment]);
      else if (id === undefined) {
        const categoria = getEffectiveCategory(u, state.keywordRules);
        unlinked.push({ ...payment, name, descrizione: u.descrizione, categoria });
      }
    }
  }
  const byDate = (a: SubscriptionPayment, b: SubscriptionPayment) => a.data.localeCompare(b.data);
  for (const list of payments.values()) list.sort(byDate);
  return { payments, unlinked: unlinked.sort(byDate) };
}

/** Confronta il prezzo segnato con quello di un anno fa o, se manca, con il primo dell'ultimo anno. */
function findIncrease(
  importo: number,
  payments: SubscriptionPayment[],
  yearAgo: string,
  timesPerYear: number
): PriceIncrease | null {
  const base = payments.filter((p) => p.data <= yearAgo).at(-1) ?? payments[0];
  if (!base || importo <= base.importo || !differs(importo, base.importo)) return null;
  const lastOld = payments.map((p) => differs(p.importo, importo)).lastIndexOf(true);
  return {
    da: base.importo,
    a: importo,
    dal: payments[lastOld + 1]?.data ?? null,
    inUnAnno: (importo - base.importo) * timesPerYear,
  };
}

/** Il prezzo segnato può essere più nuovo dell'ultimo pagamento: in quel caso è un aumento già noto. */
function findUnexpectedPayment(importo: number, payments: SubscriptionPayment[]): number | null {
  const last = payments.at(-1);
  if (!last || !differs(last.importo, importo)) return null;
  const seenBefore = payments.some((p) => !differs(p.importo, importo));
  return seenBefore || last.importo > importo ? last.importo : null;
}

/** Spese della categoria abbonamenti pagate in due mesi di fila e non ancora tra le spese fisse. */
function findSuggestions(
  unlinked: ReturnType<typeof paymentsByRecurring>['unlinked'],
  currentMonth: string
): SubscriptionSuggestion[] {
  const groups = new Map<string, typeof unlinked>();
  for (const p of unlinked) {
    if (isSubscriptionCategory(p.categoria)) groups.set(p.name, [...(groups.get(p.name) ?? []), p]);
  }
  return [...groups.values()].flatMap((list) => {
    const last = list[list.length - 1];
    const lastMonth = last.data.slice(0, 7);
    const before = addMonths(lastMonth, -1);
    if (lastMonth < addMonths(currentMonth, -1) || !list.some((p) => p.data.startsWith(before))) return [];
    return {
      descrizione: last.descrizione,
      importo: last.importo,
      giornoTipico: Number(last.data.slice(8, 10)),
      categoria: last.categoria,
      // Se questo mese è già stato pagato, la spesa fissa parte dal prossimo per non contarlo due volte
      meseInizio: addMonths(lastMonth, 1),
    };
  });
}

export function computeSubscriptions(state: FinanceState, today: string): SubscriptionsReport {
  const currentMonth = today.slice(0, 7);
  const yearAgo = addMonths(currentMonth, -12) + today.slice(7);
  /** Quante volte si paga in un anno, contando dall'inizio se deve ancora cominciare. */
  const timesInYear = (rec: RecurringItem) => {
    const start = rec.meseInizio && rec.meseInizio > currentMonth ? rec.meseInizio : currentMonth;
    return Array.from({ length: 12 }, (_, i) => addMonths(start, i)).filter((key) => isDueInMonth(rec, key)).length;
  };
  const { payments, unlinked } = paymentsByRecurring(state, today);

  let pagato = 0;
  let pagatoDal: string | null = null;
  const items = state.recurring.filter(isSubscription).map((rec): SubscriptionCost => {
    const own = payments.get(rec.id) ?? [];
    for (const p of own) {
      if (p.data <= yearAgo) continue;
      pagato += p.importo;
      const month = p.data.slice(0, 7);
      if (!pagatoDal || month < pagatoDal) pagatoDal = month;
    }
    const times = rec.attiva ? timesInYear(rec) : 0;
    if (times === 0) return { rec, annuo: 0, aumento: null, pagatoDiverso: null };
    return {
      rec,
      annuo: rec.importo * times,
      aumento: findIncrease(rec.importo, own, yearAgo, times),
      pagatoDiverso: findUnexpectedPayment(rec.importo, own),
    };
  });

  return {
    items: items.sort((a, b) => b.annuo - a.annuo),
    annuo: items.reduce((sum, i) => sum + i.annuo, 0),
    aumentiInUnAnno: items.reduce((sum, i) => sum + (i.aumento?.inUnAnno ?? 0), 0),
    pagato,
    pagatoDal,
    suggerimenti: findSuggestions(unlinked, currentMonth),
  };
}
