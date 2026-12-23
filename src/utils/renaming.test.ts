// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, RecurringItem } from '../types/finance';
import { createEmptyMonth, getEffectiveCategory, getMissingRecurringForMonth } from './financeEngine';
import { editRecurring, renameCategory } from './renaming';
import { isSubscription } from './subscriptions';

const TODAY = '2030-06-20';
const CAT = 'Abbonamenti';

const rec = (patch: Partial<RecurringItem> = {}): RecurringItem => ({
  id: 'r', descrizione: 'Musica', importo: 10, giornoTipico: 5, categoria: CAT, attiva: true, ...patch,
});
const paid = (id: string, data: string, patch: Partial<Expense> = {}): Expense => ({
  id, data, descrizione: 'Musica', importo: 10, tipologia: 'SI', catManuale: CAT, isInvestimento: false,
  recurringId: 'r', ...patch,
});
const make = (uscite: Expense[], recurring = [rec()]): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 0, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: false, autoGeneraRicorrenti: false,
  },
  categories: [
    { id: 'c1', nome: CAT, descrizione: '', colore: '#000000', icona: 'Tag' },
    { id: 'c2', nome: 'Altro', descrizione: '', colore: '#000000', icona: 'Tag' },
  ],
  keywordRules: [{ id: 'k', keyword: 'musica', categoria: CAT }],
  months: { '2030-06': { ...createEmptyMonth(2030, 6), uscite } },
  recurring,
  debts: [],
});
const expenses = (state: FinanceState) => state.months['2030-06'].uscite;
const rename = (state: FinanceState) => editRecurring(state, 'r', { descrizione: 'Canzoni' }, TODAY);

test('il nome nuovo passa ai pagamenti, collegati o riconosciuti dal nome, e non crea doppioni', () => {
  const next = rename(make([paid('a', '2030-06-05', { recurringId: undefined, descrizione: 'musica' })]));
  expect(expenses(next)[0].descrizione).toBe('Canzoni');
  expect(getMissingRecurringForMonth(next.months['2030-06'], next.recurring)).toEqual([]);
  expect(expenses(rename(make([paid('a', '2030-06-05')])))[0].descrizione).toBe('Canzoni');
});

test('un nome scritto a mano e i pagamenti di altre spese fisse non cambiano', () => {
  const custom = make([paid('a', '2030-06-05', { descrizione: 'Musica di mamma' })]);
  expect(expenses(rename(custom))).toEqual(expenses(custom));
  const twins = make([paid('a', '2030-06-05', { recurringId: undefined })], [rec(), rec({ id: 'r2' })]);
  expect(expenses(rename(twins))).toEqual(expenses(twins));
});

test('cambiando nome la categoria automatica resta quella di prima', () => {
  const next = rename(make([paid('a', '2030-06-05', { catManuale: null })]));
  expect(getEffectiveCategory(expenses(next)[0], next.keywordRules)).toBe(CAT);
});

test("l'importo nuovo vale solo per i pagamenti futuri non ritoccati", () => {
  const state = make([
    paid('fatto', '2030-06-05'),
    paid('oggi', TODAY),
    paid('futuro', '2030-06-25'),
    paid('ritoccato', '2030-06-26', { importo: 7 }),
  ]);
  const next = editRecurring(state, 'r', { importo: 12 }, TODAY);
  expect(next.recurring[0].importo).toBe(12);
  expect(expenses(next).map((u) => u.importo)).toEqual([10, 10, 12, 7]);
});

test('una categoria cambia nome ovunque e gli abbonamenti restano tali', () => {
  const next = renameCategory(make([paid('a', '2030-06-05')]), 'c1', ' Telefono e TV ');
  expect(next.categories[0].nome).toBe('Telefono e TV');
  expect(next.keywordRules[0].categoria).toBe('Telefono e TV');
  expect(expenses(next)[0].catManuale).toBe('Telefono e TV');
  expect(next.recurring[0].categoria).toBe('Telefono e TV');
  expect(isSubscription(next.recurring[0])).toBe(true);
});

test('un nome già preso, vuoto o di una categoria usata dai calcoli viene ignorato', () => {
  const state = make([]);
  expect(renameCategory(state, 'c1', 'altro')).toBe(state);
  expect(renameCategory(state, 'c1', '  ')).toBe(state);
  expect(renameCategory(state, 'c2', 'Varie')).toBe(state);
});
