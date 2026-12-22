// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, GoalItem, RecurringItem } from '../types/finance';
import { computeDailyBudget } from './dailyBudget';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';
import { addDeposits, fixedExpensesUntil, proposeSavings, removeDeposits } from './salarySplit';
import { mergeStates } from './stateMerge';

const goal = (id: string, obiettivo: number, scadenza?: string): GoalItem => ({
  id, nome: id, obiettivo, versamenti: [], ...(scadenza && { scadenza }),
});
const rec = (id: string, importo: number, giornoTipico: number, extra: Partial<RecurringItem> = {}): RecurringItem => ({
  id, descrizione: id, importo, giornoTipico, categoria: 'Altro', attiva: true, ...extra,
});
const fixed = (id: string, data: string, importo: number, extra: Partial<Expense> = {}): Expense => ({
  id, data, descrizione: id, importo, tipologia: 'SI', catManuale: null, isInvestimento: false, ...extra,
});
const make = (extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [], months: {}, recurring: [], debts: [],
  ...extra,
});
const next = { data: '2031-01-24', monthKey: '2030-12' };

test('conta le spese fisse fino al prossimo stipendio, registrate o no', () => {
  const state = make({
    months: {
      '2030-12': {
        ...createEmptyMonth(2030, 12),
        uscite: [
          fixed('Vecchia', '2030-12-05', 99),
          fixed('Casa', '2030-12-28', 40, { recurringId: 'Casa' }),
          fixed('Cena', '2030-12-29', 30, { tipologia: 'ORDINARIA' }),
          fixed('Datata dopo', '2031-01-03', 7),
        ],
      },
    },
    recurring: [
      rec('Casa', 35, 28), rec('Palestra', 20, 10), rec('Tardi', 500, 24),
      rec('Pausa', 500, 5, { attiva: false }),
      rec('Bollo', 60, 15, { frequenza: 'annuale', meseInizio: '2030-01' }),
    ],
  });
  expect(fixedExpensesUntil(state, next, '2030-12-24').map((f) => [f.descrizione, f.data, f.importo, f.giaTolta])).toEqual([
    ['Palestra', '2030-12-10', 20, true],
    ['Tardi', '2030-12-24', 500, true],
    ['Casa', '2030-12-28', 40, true],
    ['Datata dopo', '2031-01-03', 7, true],
    ['Palestra', '2031-01-10', 20, false],
    ['Bollo', '2031-01-15', 60, false],
  ]);
});

test('dopo una ripartenza non riconta le fisse già comprese nel saldo', () => {
  const state = make({ recurring: [rec('Palestra', 20, 10)] });
  state.settings.ripartenza = {
    data: '2030-12-20', saldo: 100, movimentiCompresi: [], bustaCompresa: 0, paghettaCompresa: 0,
  };
  expect(fixedExpensesUntil(state, next, '2030-12-24').map((f) => f.data)).toEqual(['2031-01-10']);
});

test('propone la percentuale, dando prima le quote degli obiettivi con scadenza', () => {
  const goals = [goal('libero', 1000), goal('piccolo', 10), goal('scade', 300, '2031-02')];
  // 15% di 1000 = 150: 100 a chi scade fra tre mesi, 10 al piccolo, 40 all'altro
  expect(proposeSavings(goals, '2030-12', 1000, 400, 15)).toEqual({ scade: 100, piccolo: 10, libero: 40 });
  // La quota con scadenza vale anche se supera la percentuale
  expect(proposeSavings(goals, '2030-12', 1000, 400, 5)).toEqual({ scade: 100 });
  // Mai più di quanto resta dopo le spese fisse
  expect(proposeSavings(goals, '2030-12', 1000, 970, 15)).toEqual({ scade: 30 });
  expect(proposeSavings(goals, '2030-12', 1000, 1200, 15)).toEqual({});
});

test('la proposta non supera quanto manca agli obiettivi e divide i centesimi senza perderli', () => {
  expect(proposeSavings([goal('a', 20), goal('b', 30, '2031-12')], '2030-12', 1000, 0, 50)).toEqual({ a: 20, b: 30 });
  const three = proposeSavings([goal('a', 900), goal('b', 900), goal('c', 900)], '2030-12', 1005.5, 0, 10);
  expect(Object.values(three).reduce((sum, v) => sum + v, 0)).toBeCloseTo(100, 5);
  expect(proposeSavings([], '2030-12', 1000, 0, 10)).toEqual({});
});

test('i versamenti restano nel saldo, escono dalla spesa giornaliera e si annullano insieme', () => {
  const state = make({
    months: { '2030-12': { ...createEmptyMonth(2030, 12), bustaPaga: 1000 } },
    goals: [goal('a', 500), goal('b', 500), goal('c', 500)],
  });
  const split = addDeposits(state, { a: 60, b: 40, c: 0 }, '2030-12-24', 'v1');
  expect(split.goals?.map((g) => g.versamenti.length)).toEqual([1, 1, 0]);
  const budget = (s: FinanceState) =>
    computeDailyBudget(s, computeTimeline(s), { data: '2031-01-23', monthKey: '2031-01' }, '2030-12-24');
  expect(budget(split).saldo).toBe(budget(state).saldo);
  expect(budget(state).disponibile - budget(split).disponibile).toBe(100);
  expect(removeDeposits(split, 'v1')).toEqual(state);
});

test('percentuale e versamenti reggono Drive, backup ed Excel', () => {
  const base = make({ goals: [goal('a', 500)] });
  const local = addDeposits(
    { ...base, settings: { ...base.settings, risparmioPercent: 15 } }, { a: 60 }, '2030-12-24', 'v1'
  );
  const remote = addDeposits(base, { a: 5 }, '2030-12-25', 'v2');
  const merged = mergeStates(base, local, remote);
  expect(merged.conflicts).toBe(0);
  expect(merged.state.settings.risparmioPercent).toBe(15);
  expect(merged.state.goals?.[0].versamenti).toHaveLength(2);

  expect(parseJsonBackup(JSON.stringify(local))).toEqual(local);
  const broken = { ...local, settings: { ...local.settings, risparmioPercent: 'x' } };
  expect(() => parseJsonBackup(JSON.stringify(broken))).toThrow(/incompleto/);

  const imported = mergeExcelImport(local, make());
  expect(imported.settings.risparmioPercent).toBe(15);
  expect(imported.goals).toEqual(local.goals);
});
