// Dati inventati: non inserire qui dati personali reali.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isPristine, mergeStates } from '../src/utils/stateMerge.ts';

const expense = (id, importo, extra = {}) => ({
  id, importo, data: null, descrizione: id, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false, ...extra,
});
const make = (uscite, extra = {}) => ({
  version: 1,
  settings: { annoLavoro: 2026, tassoAnnuoPercent: 1 },
  categories: [],
  keywordRules: [],
  months: {
    '2026-01': { monthKey: '2026-01', year: 2026, month: 1, bustaPaga: 100, paghetta: 0, altreEntrate: [], uscite },
  },
  recurring: [],
  debts: [],
  ...extra,
});
const ids = (state) => state.months['2026-01'].uscite.map((u) => u.id);
const a = expense('a', 1);
const b = expense('b', 2);
const base = make([a, b]);

test('unisce le aggiunte di due dispositivi', () => {
  const { state, conflicts } = mergeStates(base, make([a, b, expense('l', 3)]), make([a, b, expense('r', 4)]));
  assert.deepEqual(ids(state).sort(), ['a', 'b', 'l', 'r']);
  assert.equal(conflicts, 0);
});

test('propaga le eliminazioni, ma non sopra una modifica', () => {
  assert.deepEqual(ids(mergeStates(base, make([b]), base).state), ['b']);
  assert.deepEqual(ids(mergeStates(base, base, make([b])).state), ['b']);
  const { state } = mergeStates(base, make([b]), make([expense('a', 9), b]));
  assert.equal(state.months['2026-01'].uscite[0].importo, 9);
});

test('unisce campi diversi e segnala lo stesso campo modificato due volte', () => {
  const renamed = make([expense('a', 1, { descrizione: 'x' }), b]);
  const repriced = make([expense('a', 7), b]);
  const merged = mergeStates(base, renamed, repriced);
  assert.equal(merged.conflicts, 0);
  assert.deepEqual(merged.state.months['2026-01'].uscite[0], expense('a', 7, { descrizione: 'x' }));

  const other = make([expense('a', 8), b]);
  assert.equal(mergeStates(base, other, repriced).conflicts, 1);
  assert.equal(mergeStates(base, other, repriced, 'local').state.months['2026-01'].uscite[0].importo, 8);
  assert.equal(mergeStates(base, other, repriced, 'remote').state.months['2026-01'].uscite[0].importo, 7);
});

test('senza versione comune non elimina nulla', () => {
  assert.deepEqual(ids(mergeStates(null, make([a]), make([b])).state).sort(), ['a', 'b']);
});

test('non duplica la stessa ricorrente generata su due dispositivi', () => {
  const rec = (id) => expense(id, 5, { descrizione: 'rec', recurringId: 'r1' });
  const { state, conflicts } = mergeStates(base, make([a, b, rec('exp-rec-1')]), make([a, b, rec('exp-rec-2')]));
  assert.deepEqual(ids(state), ['a', 'b', 'exp-rec-2']);
  assert.equal(conflicts, 0);
});

test('mantiene in testa le nuove regole, che hanno la priorità', () => {
  const rule = (id) => ({ id, keyword: id, categoria: 'c' });
  const rules = (...list) => make([], { keywordRules: list.map(rule) });
  const { state } = mergeStates(rules('k1', 'k2'), rules('nl', 'k1', 'k2'), rules('nr', 'k1', 'k2'));
  assert.deepEqual(state.keywordRules.map((r) => r.id), ['nl', 'nr', 'k1', 'k2']);
});

test('i mesi aperti automaticamente non contano come modifiche', () => {
  const opened = structuredClone(base);
  opened.months['2026-02'] = {
    monthKey: '2026-02', year: 2026, month: 2, bustaPaga: 0, paghetta: 0, altreEntrate: [], ricorrentiGenerati: true,
    uscite: [expense('exp-rec-2026-02-x', 5, { recurringId: 'x' })],
  };
  assert.equal(isPristine(opened, base), true);
  assert.equal(isPristine(make([a]), base), false);
});
