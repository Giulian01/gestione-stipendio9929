// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { FinanceState, GoalItem } from '../types/finance';
import { goalProgress, totalSetAside } from './goals';
import { parseJsonBackup } from './importState';
import { hasNoFinancialData, mergeStates } from './stateMerge';

const deposit = (id: string, importo: number, data = '2030-01-10') => ({ id, data, importo });
const goal = (versamenti: GoalItem['versamenti'], extra: Partial<GoalItem> = {}): GoalItem => ({
  id: 'g', nome: 'Vacanza', obiettivo: 600, versamenti, ...extra,
});
const state = (goals?: GoalItem[]): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [], months: {}, recurring: [], debts: [],
  ...(goals && { goals }),
});

test('calcola quota mensile, ritmo e scadenza passata', () => {
  const g = goal([deposit('a', 150), deposit('b', -50, '2030-02-10')], { scadenza: '2030-06' });
  expect(goalProgress(g, '2030-02')).toEqual({ saved: 100, missing: 500, perMonth: 100, dueNow: 100, late: false, monthsAtPace: 10 });
  expect(goalProgress(g, '2030-07')).toMatchObject({ perMonth: null, late: true });
  expect(goalProgress(goal([]), '2030-02')).toMatchObject({ perMonth: null, late: false, monthsAtPace: null });
  expect(goalProgress(goal([deposit('a', 600)]), '2030-02')).toMatchObject({ missing: 0, monthsAtPace: null });
  const paid = goal([deposit('a', 100, '2030-02-10')], { scadenza: '2030-07' });
  expect(goalProgress(paid, '2030-02')).toMatchObject({ perMonth: 100, dueNow: 0 });
  expect(goalProgress(paid, '2030-03')).toMatchObject({ perMonth: 100, dueNow: 100 });
  expect(totalSetAside([g, goal([deposit('x', 20)])])).toBe(120);
  expect(totalSetAside(undefined)).toBe(0);
});

test('somma i versamenti fatti su due dispositivi', () => {
  const base = state([goal([deposit('a', 10)])]);
  const { state: merged, conflicts } = mergeStates(
    base,
    state([goal([deposit('a', 10), deposit('l', 20)])]),
    state([goal([deposit('a', 10), deposit('r', 30)], { nome: 'Mare' })])
  );
  expect(totalSetAside(merged.goals)).toBe(60);
  expect(merged.goals?.[0].nome).toBe('Mare');
  expect(conflicts).toBe(0);
});

test("una versione dell'app che non conosce gli obiettivi non li cancella", () => {
  const withGoal = state([goal([deposit('a', 10)])]);
  expect(mergeStates(withGoal, withGoal, state()).state.goals).toEqual(withGoal.goals);
  expect('goals' in mergeStates(state(), state(), state()).state).toBe(false);
  expect(hasNoFinancialData(withGoal)).toBe(false);
});

test('il backup conserva gli obiettivi e rifiuta quelli rovinati', () => {
  const withGoal = state([goal([deposit('a', 10)])]);
  expect(parseJsonBackup(JSON.stringify(withGoal))).toEqual(withGoal);
  expect(() => parseJsonBackup(JSON.stringify({ ...withGoal, goals: [{ id: 'g' }] }))).toThrow();
});
