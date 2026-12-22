// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { FinanceState, MonthData } from '../types/finance';
import { computeDailyBudget, salaryAfter, suggestSalaryDate } from './dailyBudget';
import { computeTimeline, createEmptyMonth } from './financeEngine';

const month = (year: number, m: number, bustaPaga: number, spesa = 0): MonthData => ({
  ...createEmptyMonth(year, m),
  bustaPaga,
  uscite: spesa
    ? [{ id: `s${m}`, data: null, descrizione: 'Spesa', importo: spesa, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false }]
    : [],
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
const budget = (state: FinanceState, today: string, data: string, monthKey: string) =>
  computeDailyBudget(state, computeTimeline(state), { data, monthKey }, today);

test('divide il saldo per i giorni fino alla data prevista, tolti debiti e ricorrenti mancanti', () => {
  const state = make([month(2030, 12, 1000, 100)], {
    debts: [
      { id: 'd1', voce: 'Bici', importo: 150, stato: 'Aperto', note: '', data: null },
      { id: 'd2', voce: 'Vecchio', importo: 999, stato: 'Saldato', note: '', data: null },
    ],
    recurring: [{ id: 'r', descrizione: 'Palestra', importo: 50, giornoTipico: 28, categoria: 'Altro', attiva: true }],
  });
  expect(budget(state, '2030-12-17', '2030-12-24', '2031-01')).toMatchObject({
    ricorrentiMancanti: 50, bustaNonArrivata: 0, disponibile: 700, daysLeft: 7, alGiorno: 100,
  });
});

test('una busta paga già scritta ma non ancora arrivata non è spendibile', () => {
  const state = make([month(2030, 11, 500), month(2030, 12, 1000, 100), month(2031, 1, 9000)]);
  expect(budget(state, '2030-12-22', '2030-12-24', '2030-12')).toMatchObject({
    saldo: 1400, bustaNonArrivata: 1000, disponibile: 400, alGiorno: 200,
  });
});

test('in ritardo mostra quanto resta senza inventare i giorni, e sotto zero non si spende', () => {
  const state = make([month(2030, 12, 100, 300)]);
  expect(budget(state, '2030-12-27', '2030-12-24', '2031-01')).toMatchObject({
    disponibile: -200, daysLeft: 0, daysLate: 3, alGiorno: null,
  });
  expect(budget(state, '2030-12-22', '2030-12-24', '2031-01').alGiorno).toBe(0);
  expect(budget(state, '2030-12-24', '2030-12-24', '2031-01')).toMatchObject({ daysLate: 0, alGiorno: null });
});

test('propone la prossima data dal giorno abituale', () => {
  expect(suggestSalaryDate('2030-12-22', 24)).toBe('2030-12-24');
  expect(suggestSalaryDate('2030-12-25', 24)).toBe('2031-01-24');
  expect(suggestSalaryDate('2031-02-10', 31)).toBe('2031-02-28');
});

test.each([
  ['in anticipo', '2030-12-20', '2031-01-24'],
  ['in ritardo, nel mese dopo', '2031-01-03', '2031-01-24'],
  ['molto in ritardo', '2031-01-28', '2031-02-24'],
])('arrivato %s, aspetta la busta seguente', (_caso, today, data) => {
  expect(salaryAfter({ data: '2030-12-24', monthKey: '2030-12' }, today, 24)).toEqual({ data, monthKey: '2031-01' });
});
