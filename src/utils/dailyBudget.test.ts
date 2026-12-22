// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { FinanceState, MonthData } from '../types/finance';
import { computeDailyBudget } from './dailyBudget';
import { computeTimeline, createEmptyMonth } from './financeEngine';

const month = (year: number, m: number, bustaPaga: number, spesa = 0): MonthData => ({
  ...createEmptyMonth(year, m),
  bustaPaga,
  uscite: spesa
    ? [{ id: `s${m}`, data: null, descrizione: 'Spesa', importo: spesa, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false }]
    : [],
});
const make = (months: MonthData[], giornoStipendio?: number, extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true, giornoStipendio,
  },
  categories: [], keywordRules: [],
  months: Object.fromEntries(months.map((m) => [m.monthKey, m])),
  recurring: [], debts: [],
  ...extra,
});
const budget = (state: FinanceState, today: string) => computeDailyBudget(state, computeTimeline(state), today);

test('divide il saldo per i giorni fino allo stipendio, tolti debiti e ricorrenti mancanti', () => {
  const state = make([month(2030, 12, 1000, 100)], 1, {
    debts: [
      { id: 'd1', voce: 'Bici', importo: 150, stato: 'Aperto', note: '', data: null },
      { id: 'd2', voce: 'Vecchio', importo: 999, stato: 'Saldato', note: '', data: null },
    ],
    recurring: [{ id: 'r', descrizione: 'Palestra', importo: 50, giornoTipico: 28, categoria: 'Altro', attiva: true }],
  });
  expect(budget(state, '2030-12-22')).toMatchObject({
    monthKey: '2030-12', nextPayday: '2031-01-01', daysLeft: 10,
    ricorrentiMancanti: 50, disponibile: 700, alGiorno: 70, stipendioMancante: false,
  });
});

test.each([
  // giorno, oggi, mese di competenza, prossimo stipendio, giorni
  [1, '2030-12-31', '2030-12', '2031-01-01', 1],
  [1, '2031-01-01', '2031-01', '2031-02-01', 31],
  [10, '2031-01-05', '2030-12', '2031-01-10', 5],
  [10, '2031-01-10', '2031-01', '2031-02-10', 31],
  [27, '2030-12-22', '2030-12', '2030-12-27', 5],
  [27, '2030-12-27', '2031-01', '2031-01-27', 31],
  [31, '2031-02-10', '2031-02', '2031-02-28', 18],
  [31, '2031-02-28', '2031-03', '2031-03-31', 31],
])('stipendio il %i, oggi %s', (giorno, today, monthKey, nextPayday, daysLeft) => {
  expect(budget(make([], giorno), today)).toMatchObject({ monthKey, nextPayday, daysLeft });
});

test('i mesi futuri già compilati non contano, e sotto zero non si spende nulla', () => {
  const state = make([month(2030, 12, 100, 300), month(2031, 1, 5000)], 1);
  expect(budget(state, '2030-12-22')).toMatchObject({ disponibile: -200, alGiorno: 0 });
  expect(budget(state, '2031-02-03')).toMatchObject({ saldo: 4800, stipendioMancante: true });
});
