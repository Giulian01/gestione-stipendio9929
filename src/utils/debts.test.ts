// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { DebtItem, FinanceState } from '../types/finance';
import { installmentsLeft, payDebt, removePayment, residualDebt } from './debts';
import { computeUnpaidDebtsTotal } from './financeEngine';
import { mergeStates } from './stateMerge';

const debt = (patch: Partial<DebtItem> = {}): DebtItem => ({
  id: 'd', voce: 'Bici', importo: 100, stato: 'Aperto', note: '', data: null, ...patch,
});
const make = (d: DebtItem): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [], months: {}, recurring: [], debts: [d],
});
const pay = (state: FinanceState, importo: number, id: string, createExpense = true) =>
  payDebt(state, 'd', { importo, data: '2030-01-10', createExpense, monthKey: '2030-01', tipologia: 'ORDINARIA' }, id);

test('le rate riducono il residuo e l’ultima salda il debito', () => {
  const once = pay(make(debt({ rata: 30 })), 30, 'p1');
  expect(residualDebt(once.debts[0])).toBe(70);
  expect(installmentsLeft(once.debts[0])).toBe(3);
  expect(computeUnpaidDebtsTotal(once.debts)).toBe(70);
  expect(once.debts[0].stato).toBe('Aperto');

  const done = pay(once, 500, 'p2');
  expect(done.debts[0]).toMatchObject({ stato: 'Saldato', data: '2030-01-10' });
  expect(done.months['2030-01'].uscite.map((u) => [u.descrizione, u.importo])).toEqual([
    ['Rata debito: Bici', 30],
    ['Rata debito: Bici', 70],
  ]);
  expect(pay(done, 10, 'p3')).toBe(done);
});

test('un pagamento unico si chiama saldo, e può non creare una spesa', () => {
  expect(pay(make(debt()), 100, 'p').months['2030-01'].uscite[0].descrizione).toBe('Saldo debito: Bici');
  const noExpense = pay(make(debt()), 40, 'p', false);
  expect(noExpense.months).toEqual({});
  expect(residualDebt(noExpense.debts[0])).toBe(60);
});

test('i centesimi non lasciano residui', () => {
  const state = [1, 2, 3].reduce((s, i) => pay(s, 0.1, `p${i}`), make(debt({ importo: 0.3 })));
  expect(state.debts[0].stato).toBe('Saldato');
});

test('togliere un pagamento toglie anche la spesa e riapre il debito', () => {
  const state = removePayment(pay(make(debt()), 100, 'p'), 'd', 'p');
  expect(state.debts[0]).toMatchObject({ stato: 'Aperto', pagamenti: [] });
  expect(state.months['2030-01'].uscite).toEqual([]);
});

test('le rate pagate su due dispositivi si sommano senza conflitti', () => {
  const base = pay(make(debt()), 10, 'p0');
  const { state, conflicts } = mergeStates(base, pay(base, 20, 'locale'), pay(base, 30, 'drive'));
  expect(conflicts).toBe(0);
  expect(residualDebt(state.debts[0])).toBe(40);
  expect(state.months['2030-01'].uscite).toHaveLength(3);
});
