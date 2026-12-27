// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { FinanceState } from '../types/finance';
import { createBalanceRestart } from './balanceRestart';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';
import {
  addSavingsMovement,
  isFromAccount,
  removeSavingsMovement,
  savingsAt,
  savingsRateOn,
  savingsYield,
  setSavingsRate,
} from './savings';
import { mergeStates } from './stateMerge';

const base = (): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: false, autoGeneraRicorrenti: false,
  },
  categories: [], keywordRules: [], recurring: [], debts: [],
  months: { '2030-05': { ...createEmptyMonth(2030, 5), bustaPaga: 3000 } },
});
const move = (id: string, data: string, importo: number) => ({ id, data, importo });
const withDeposit = () =>
  addSavingsMovement(setSavingsRate(base(), 3.65, '2030-05-10'), move('a', '2030-05-10', 2000), true);

test('rendimento al giorno, al mese e all’anno, lordo e netto del 26%', () => {
  const { lordo, netto } = savingsYield(2000, 3.65);
  expect(lordo.giorno).toBeCloseTo(0.2, 10);
  expect(lordo.mese).toBeCloseTo(73 / 12, 10);
  expect(lordo.anno).toBeCloseTo(73, 10);
  expect(netto.giorno).toBeCloseTo(0.148, 10);
  expect(netto.anno).toBeCloseTo(54.02, 10);
});

test('gli interessi maturano dal giorno dopo e seguono versamenti, prelievi e cambi di tasso', () => {
  const { savings } = withDeposit();
  expect(savingsAt(savings, '2030-05-09').saldo).toBe(0);
  expect(savingsAt(savings, '2030-05-10')).toEqual({ saldo: 2000, interessiNetti: 0 });
  expect(savingsAt(savings, '2030-05-20')).toEqual({ saldo: 2001.48, interessiNetti: 1.48 });

  // Dal giorno del nuovo tasso, senza toccare quanto maturato prima
  const zero = setSavingsRate(withDeposit(), 0, '2030-05-20').savings!;
  expect(savingsAt(zero, '2030-06-20').saldo).toBe(2001.48);
  expect([savingsRateOn(zero, '2030-05-01'), savingsRateOn(zero, '2030-05-25')]).toEqual([3.65, 0]);

  const emptied = addSavingsMovement(withDeposit(), move('b', '2030-05-20', -2001.48), true);
  expect(savingsAt(emptied.savings, '2030-12-31').saldo).toBe(0);
  expect(computeTimeline(emptied, '2030-12-31').byKey['2030-05'].saldoFinale).toBeCloseTo(3001.48, 10);
});

test('versare sposta denaro dal conto: né entrata né spesa, patrimonio uguale, si annulla', () => {
  const state = withDeposit();
  const may = computeTimeline(state, '2030-05-10').byKey['2030-05'];
  expect(may).toMatchObject({
    entrateTotali: 3000, usciteNette: 0, versoRisparmi: 2000, saldoFinale: 1000, risparmi: 2000, patrimonioTotale: 3000,
  });
  const movement = state.savings!.movimenti[0];
  expect(isFromAccount(state, movement)).toBe(true);
  expect(removeSavingsMovement(state, movement).months).toEqual(base().months);

  const outside = addSavingsMovement(base(), move('b', '2030-05-10', 500), false);
  expect(isFromAccount(outside, outside.savings!.movimenti[0])).toBe(false);
  expect(computeTimeline(outside, '2030-05-10').byKey['2030-05']).toMatchObject({
    saldoFinale: 3000, patrimonioTotale: 3500,
  });
});

test('dopo una ripartenza contano solo i versamenti successivi', () => {
  const state = withDeposit();
  state.settings.ripartenza = createBalanceRestart(state, '2030-05-12', 800);
  const saldo = (s: FinanceState) => computeTimeline(s, '2030-05-31').byKey['2030-05'].saldoFinale;
  expect(saldo(state)).toBe(800);
  expect(saldo(addSavingsMovement(state, move('b', '2030-05-12', 100), true))).toBe(700);
});

test('i risparmi reggono Drive, backup ed Excel', () => {
  const start = withDeposit();
  const local = addSavingsMovement(start, move('b', '2030-05-11', 10), true);
  const remote = addSavingsMovement(start, move('c', '2030-05-12', 20), true);
  const merged = mergeStates(start, local, remote);
  expect(merged.conflicts).toBe(0);
  expect(merged.state.savings?.movimenti).toHaveLength(3);
  expect(merged.state.months['2030-05'].altreEntrate).toHaveLength(3);
  // Un dispositivo con la versione vecchia dell'app non li cancella
  expect(mergeStates(start, start, { ...start, savings: undefined }).state.savings).toEqual(start.savings);

  expect(parseJsonBackup(JSON.stringify(start))).toEqual(start);
  const broken = { ...start, savings: { tassi: [], movimenti: [{ id: 'x', data: 'ieri', importo: 1 }] } };
  expect(() => parseJsonBackup(JSON.stringify(broken))).toThrow(/incompleto/);

  const imported = mergeExcelImport(start, base());
  expect(imported.savings).toEqual(start.savings);
  expect(computeTimeline(imported, '2030-05-10').byKey['2030-05'].saldoFinale).toBe(1000);
});
