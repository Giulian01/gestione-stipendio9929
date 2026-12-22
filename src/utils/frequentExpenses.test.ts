// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { createEmptyMonth } from './financeEngine';
import { getFrequentExpenses } from './frequentExpenses';

let id = 0;
const spesa = (descrizione: string, importo: number, extra: Partial<Expense> = {}): Expense => ({
  id: `${++id}`, data: null, descrizione, importo, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false, ...extra,
});
const state = (uscite: Expense[], month = 5) =>
  ({ months: { [`2030-0${month}`]: { ...createEmptyMonth(2030, month), uscite } } }) as unknown as FinanceState;

test('propone l’importo solo se si ripete quasi sempre uguale', () => {
  const list = getFrequentExpenses(
    state([
      spesa('Caffè', 1.2), spesa('caffè ', 1.2), spesa('Caffè', 1.3), spesa('Caffè', 1.2),
      spesa('Mercato', 20), spesa('Mercato', 31), spesa('Mercato', 12),
      spesa('Raro', 5), spesa('Raro', 5),
    ]),
    '2030-05'
  );
  expect(list.map((f) => [f.descrizione, f.importo])).toEqual([['Caffè', 1.2], ['Mercato', null]]);
});

test('esclude ricorrenti, rimborsi, investimenti e mesi futuri', () => {
  const tre = (extra: Partial<Expense>, importo = 5) => [1, 2, 3].map(() => spesa('Voce', importo, extra));
  expect(getFrequentExpenses(state(tre({ tipologia: 'SI' })), '2030-05')).toEqual([]);
  expect(getFrequentExpenses(state(tre({ isInvestimento: true })), '2030-05')).toEqual([]);
  expect(getFrequentExpenses(state(tre({}, -5)), '2030-05')).toEqual([]);
  expect(getFrequentExpenses(state(tre({}), 6), '2030-05')).toEqual([]);
  expect(getFrequentExpenses(state(tre({})), '2030-05')).toHaveLength(1);
});
