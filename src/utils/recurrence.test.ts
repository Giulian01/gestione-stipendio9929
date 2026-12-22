// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { RecurringItem } from '../types/finance';
import { createEmptyMonth, getMissingRecurringForMonth } from './financeEngine';
import { isDueInMonth, monthlyEquivalent, nextDueDate, upcomingDeadlines } from './recurrence';

const rec = (patch: Partial<RecurringItem> = {}): RecurringItem => ({
  id: 'r', descrizione: 'Prova', importo: 120, giornoTipico: 10, categoria: 'Altro', attiva: true, ...patch,
});
const dueMonths = (item: RecurringItem) =>
  Array.from({ length: 14 }, (_, i) => `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`)
    .filter((key) => isDueInMonth(item, key));

test('le ricorrenti già salvate, senza frequenza, restano mensili', () => {
  expect(dueMonths(rec())).toHaveLength(14);
  expect(monthlyEquivalent(rec())).toBe(120);
});

test('trimestrali e annuali cadono solo nei loro mesi, da inizio a fine', () => {
  expect(dueMonths(rec({ frequenza: 'trimestrale', meseInizio: '2030-02' }))).toEqual([
    '2030-02', '2030-05', '2030-08', '2030-11', '2031-02',
  ]);
  expect(dueMonths(rec({ frequenza: 'annuale', meseInizio: '2030-01' }))).toEqual(['2030-01', '2031-01']);
  expect(dueMonths(rec({ frequenza: 'trimestrale', meseInizio: '2030-02', meseFine: '2030-06' }))).toEqual([
    '2030-02', '2030-05',
  ]);
  expect(monthlyEquivalent(rec({ frequenza: 'annuale' }))).toBe(10);
});

test('calcola la prossima scadenza', () => {
  expect(nextDueDate(rec(), '2030-01-10')).toBe('2030-01-10');
  expect(nextDueDate(rec(), '2030-12-11')).toBe('2031-01-10');
  expect(nextDueDate(rec({ giornoTipico: 31 }), '2030-02-01')).toBe('2030-02-28');
  expect(nextDueDate(rec({ frequenza: 'annuale', meseInizio: '2030-03' }), '2030-03-11')).toBe('2031-03-10');
  expect(nextDueDate(rec({ frequenza: 'annuale', meseInizio: '2033-03' }), '2030-03-11')).toBe('2033-03-10');
  expect(nextDueDate(rec({ meseFine: '2030-01' }), '2030-01-11')).toBeNull();
});

test('elenca le scadenze dalla più vicina, senza quelle in pausa', () => {
  const list = upcomingDeadlines(
    [rec({ id: 'a', giornoTipico: 20 }), rec({ id: 'b', giornoTipico: 5 }), rec({ id: 'c', giornoTipico: 12 }), rec({ id: 'd', attiva: false })],
    '2030-01-10'
  );
  expect(list.map((d) => d.rec.id)).toEqual(['c', 'a', 'b']);
});

test('un mese genera solo le ricorrenti in scadenza', () => {
  const items = [rec({ id: 'm' }), rec({ id: 'y', descrizione: 'Bollo', frequenza: 'annuale', meseInizio: '2030-03' })];
  const missing = (month: number) => getMissingRecurringForMonth(createEmptyMonth(2030, month), items).map((r) => r.id);
  expect(missing(2)).toEqual(['m']);
  expect(missing(3)).toEqual(['m', 'y']);
});
