// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { isPristine, mergeStates } from './stateMerge';

const expense = (id: string, importo: number, extra: Partial<Expense> = {}): Expense => ({
  id, importo, data: null, descrizione: id, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false, ...extra,
});
const make = (uscite: Expense[], extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2026, tassoAnnuoPercent: 1, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [],
  keywordRules: [],
  months: {
    '2026-01': { monthKey: '2026-01', year: 2026, month: 1, bustaPaga: 100, paghetta: 0, altreEntrate: [], uscite },
  },
  recurring: [],
  debts: [],
  ...extra,
});
const ids = (state: FinanceState) => state.months['2026-01'].uscite.map((u) => u.id);
const a = expense('a', 1);
const b = expense('b', 2);
const base = make([a, b]);

test('unisce le aggiunte di due dispositivi', () => {
  const { state, conflicts } = mergeStates(base, make([a, b, expense('l', 3)]), make([a, b, expense('r', 4)]));
  expect(ids(state).sort()).toEqual(['a', 'b', 'l', 'r']);
  expect(conflicts).toBe(0);
});

test('propaga le eliminazioni, ma non sopra una modifica', () => {
  expect(ids(mergeStates(base, make([b]), base).state)).toEqual(['b']);
  expect(ids(mergeStates(base, base, make([b])).state)).toEqual(['b']);
  const { state } = mergeStates(base, make([b]), make([expense('a', 9), b]));
  expect(state.months['2026-01'].uscite[0].importo).toBe(9);
});

test('unisce campi diversi e segnala lo stesso campo modificato due volte', () => {
  const renamed = make([expense('a', 1, { descrizione: 'x' }), b]);
  const repriced = make([expense('a', 7), b]);
  const merged = mergeStates(base, renamed, repriced);
  expect(merged.conflicts).toBe(0);
  expect(merged.state.months['2026-01'].uscite[0]).toEqual(expense('a', 7, { descrizione: 'x' }));

  const other = make([expense('a', 8), b]);
  expect(mergeStates(base, other, repriced).conflicts).toBe(1);
  expect(mergeStates(base, other, repriced, 'local').state.months['2026-01'].uscite[0].importo).toBe(8);
  expect(mergeStates(base, other, repriced, 'remote').state.months['2026-01'].uscite[0].importo).toBe(7);
});

test('senza versione comune non elimina nulla', () => {
  expect(ids(mergeStates(null, make([a]), make([b])).state).sort()).toEqual(['a', 'b']);
});

test('non duplica la stessa ricorrente generata su due dispositivi', () => {
  const rec = (id: string) => expense(id, 5, { descrizione: 'rec', recurringId: 'r1' });
  const { state, conflicts } = mergeStates(base, make([a, b, rec('exp-rec-1')]), make([a, b, rec('exp-rec-2')]));
  expect(ids(state)).toEqual(['a', 'b', 'exp-rec-2']);
  expect(conflicts).toBe(0);
});

test('mantiene in testa le nuove regole, che hanno la priorità', () => {
  const rule = (id: string) => ({ id, keyword: id, categoria: 'c' });
  const rules = (...list: string[]) => make([], { keywordRules: list.map(rule) });
  const { state } = mergeStates(rules('k1', 'k2'), rules('nl', 'k1', 'k2'), rules('nr', 'k1', 'k2'));
  expect(state.keywordRules.map((r) => r.id)).toEqual(['nl', 'nr', 'k1', 'k2']);
});

test('i mesi aperti automaticamente non contano come modifiche', () => {
  const opened = structuredClone(base);
  opened.months['2026-02'] = {
    monthKey: '2026-02', year: 2026, month: 2, bustaPaga: 0, paghetta: 0, altreEntrate: [], ricorrentiGenerati: true,
    uscite: [expense('exp-rec-2026-02-x', 5, { recurringId: 'x' })],
  };
  expect(isPristine(opened, base)).toBe(true);
  expect(isPristine(make([a]), base)).toBe(false);
});
