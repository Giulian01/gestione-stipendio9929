import type { FrequenzaRicorrente, RecurringItem } from '../types/finance';

export const FREQUENZE: Record<FrequenzaRicorrente, { label: string; mesi: number }> = {
  mensile: { label: 'Ogni mese', mesi: 1 },
  trimestrale: { label: 'Ogni 3 mesi', mesi: 3 },
  annuale: { label: 'Ogni anno', mesi: 12 },
};

function monthIndex(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return year * 12 + month - 1;
}

function monthKeyAt(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function addMonths(monthKey: string, months: number): string {
  return monthKeyAt(monthIndex(monthKey) + months);
}

function intervalOf(rec: RecurringItem): number {
  return FREQUENZE[rec.frequenza ?? 'mensile'].mesi;
}

/** Vero se la ricorrente va pagata in quel mese; non considera se è in pausa. */
export function isDueInMonth(rec: RecurringItem, monthKey: string): boolean {
  if (rec.meseFine && monthKey > rec.meseFine) return false;
  if (!rec.meseInizio) return true;
  const distance = monthIndex(monthKey) - monthIndex(rec.meseInizio);
  return distance >= 0 && distance % intervalOf(rec) === 0;
}

export function monthlyEquivalent(rec: RecurringItem): number {
  return rec.importo / intervalOf(rec);
}

/** Prossima data di pagamento da oggi (YYYY-MM-DD) in poi, o null se è finita. */
export function nextDueDate(rec: RecurringItem, today: string): string | null {
  const first = today.slice(0, 7);
  const start = rec.meseInizio && rec.meseInizio > first ? rec.meseInizio : first;
  // Un intervallo più un mese basta sempre: il primo mese utile può avere il giorno già passato.
  for (let i = 0; i <= intervalOf(rec) * 2; i++) {
    const monthKey = addMonths(start, i);
    if (!isDueInMonth(rec, monthKey)) continue;
    const [year, month] = monthKey.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    const day = Math.max(1, Math.min(lastDay, Math.round(rec.giornoTipico || 1)));
    const date = `${monthKey}-${String(day).padStart(2, '0')}`;
    if (date >= today) return date;
  }
  return null;
}

export interface Deadline {
  rec: RecurringItem;
  date: string;
}

/** Scadenze delle ricorrenti attive, dalla più vicina. */
export function upcomingDeadlines(recurring: RecurringItem[], today: string): Deadline[] {
  return recurring
    .filter((rec) => rec.attiva)
    .flatMap((rec) => {
      const date = nextDueDate(rec, today);
      return date ? [{ rec, date }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
