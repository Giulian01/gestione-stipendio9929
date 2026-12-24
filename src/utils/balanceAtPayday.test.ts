// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, MonthData } from '../types/finance';
import { computeBalanceAtPayday } from './balanceAtPayday';
import { createBalanceRestart } from './balanceRestart';
import { computeTimeline, createEmptyMonth, generateMissingRecurringForMonth } from './financeEngine';

const spesa = (data: string | null, importo: number, tipologia: Expense['tipologia'] = 'ORDINARIA'): Expense => ({
  id: `${data}-${importo}`, data, descrizione: 'Spesa', importo, tipologia, catManuale: null, isInvestimento: false,
});
const month = (year: number, m: number, bustaPaga: number, uscite: Expense[] = []): MonthData => ({
  ...createEmptyMonth(year, m), bustaPaga, uscite,
});
const make = (months: MonthData[], extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [],
  months: Object.fromEntries(months.map((m) => [m.monthKey, m])),
  recurring: [], debts: [],
  ...extra,
});
const at = (state: FinanceState, today: string, data: string, monthKey: string) =>
  computeBalanceAtPayday(state, computeTimeline(state), { data, monthKey }, today);

test('toglie solo le spese che cadono prima dello stipendio', () => {
  const state = make([
    month(2030, 12, 1000, [spesa('2030-12-05', 100), spesa('2030-12-20', 50), spesa('2030-12-28', 30), spesa(null, 20)]),
  ]);
  expect(at(state, '2030-12-10', '2030-12-24', '2031-01')).toEqual({ saldo: 830, bustaNonArrivata: 0, daysLate: 0 });
});

test.each(['2030-12', '2031-01'])('conta anche le spese di gennaio, qualunque busta si aspetti (%s)', (monthKey) => {
  const state = make([
    month(2030, 11, 1000),
    month(2030, 12, monthKey === '2030-12' ? 700 : 0, [spesa('2030-12-28', 100)]),
    month(2031, 1, 0, [spesa('2031-01-10', 40), spesa('2031-01-12', 60, 'X'), spesa('2031-01-24', 500), spesa('2031-01-30', 5)]),
  ]);
  expect(at(state, '2030-12-24', '2031-01-24', monthKey).saldo).toBe(800);
});

test('le spese fisse valgono lo stesso, registrate o no', () => {
  const recurring = [
    { id: 'p', descrizione: 'Palestra', importo: 100, giornoTipico: 5, categoria: 'Altro', attiva: true },
    { id: 't', descrizione: 'Telefono', importo: 10, giornoTipico: 28, categoria: 'Altro', attiva: true },
  ];
  const closed = make([month(2030, 12, 1000)], { recurring });
  // Dicembre intero più la palestra di gennaio
  expect(at(closed, '2030-12-24', '2031-01-24', '2031-01').saldo).toBe(790);
  const months = Object.fromEntries(
    [month(2030, 12, 1000), month(2031, 1, 0)].map((m) => [m.monthKey, generateMissingRecurringForMonth(m, recurring).updatedMonth])
  );
  expect(at({ ...closed, months }, '2030-12-24', '2031-01-24', '2031-01').saldo).toBe(790);
});

test('in ritardo conta le spese fino a oggi e non lo stipendio già scritto', () => {
  const state = make([
    month(2030, 11, 500),
    month(2030, 12, 1000, [spesa('2030-12-26', 100), spesa('2030-12-27', 10), spesa('2030-12-30', 30)]),
  ]);
  expect(at(state, '2030-12-27', '2030-12-24', '2030-12')).toEqual({ saldo: 390, bustaNonArrivata: 1000, daysLate: 3 });
});

test('dopo una ripartenza non toglie due volte ciò che era già nel saldo', () => {
  const state = make([
    month(2030, 12, 1000, [spesa('2030-12-05', 100), spesa('2030-12-28', 30)]),
    month(2031, 1, 0, [spesa('2030-12-20', 15), spesa('2031-01-10', 40)]),
  ], { recurring: [{ id: 'p', descrizione: 'Palestra', importo: 25, giornoTipico: 3, categoria: 'Altro', attiva: true }] });
  state.settings.ripartenza = createBalanceRestart(state, '2030-12-22', 600);
  // 600 - 30 - 40 - 25 di gennaio
  expect(at(state, '2030-12-24', '2031-01-24', '2030-12').saldo).toBe(505);
  expect(at(state, '2030-12-24', '2031-01-24', '2031-01').saldo).toBe(505);
});
