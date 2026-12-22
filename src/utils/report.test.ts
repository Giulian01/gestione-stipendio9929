// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, MonthData } from '../types/finance';
import { createBalanceRestart } from './balanceRestart';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { createReportPdf } from './pdfReport';
import { buildReport } from './report';

const spesa = (id: string, importo: number, data: string | null, catManuale: string): Expense => ({
  id, importo, data, descrizione: id, tipologia: 'ORDINARIA', catManuale, isInvestimento: false,
});
const month = (m: number, patch: Partial<MonthData>): MonthData => ({ ...createEmptyMonth(2030, m), ...patch });
const state: FinanceState = {
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 100,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [], recurring: [], debts: [],
  months: {
    '2030-01': month(1, { bustaPaga: 1000, uscite: [spesa('Pane', 10, '2030-01-20', 'Cibo'), spesa('Bici', 90, '2030-01-05', 'Sport')] }),
    '2030-02': month(2, { bustaPaga: 500, uscite: [spesa('Pane', 50, null, 'Cibo')] }),
  },
};
const timeline = computeTimeline(state);
const text = (value: string) => value.replace(/\s/g, ' ');

test('il report mensile elenca i movimenti in ordine di data', () => {
  const report = buildReport(state, timeline, '2030-01')!;
  expect(report.title).toBe('Report di Gennaio 2030');
  expect(report.summary.map(([, v]) => text(v)).slice(0, 4)).toEqual(['100,00 €', '1.000,00 €', '100,00 €', '1.000,00 €']);
  expect(report.tables.map((t) => t.title)).toEqual(['Spese per categoria', 'Entrate', 'Movimenti']);
  expect(report.tables[2].body.map((r) => r[1])).toEqual(['Bici', 'Pane']);
});

test('il report annuale somma i mesi', () => {
  const report = buildReport(state, timeline, '2030')!;
  expect(text(report.tables[0].body[0].join(' '))).toBe('Sport 90,00 € 60,0%');
  expect(report.tables[1].foot!.map(text)).toEqual(['Totale', '1.500,00 €', '150,00 €', '0,00 €', '1.450,00 €']);
  expect(buildReport(state, timeline, '2029')).toBeNull();
});

test('mostra quanto cambia il saldo quando si riparte da un importo scelto', () => {
  const restarted = { ...state, settings: { ...state.settings, ripartenza: createBalanceRestart(state, '2030-01-31', 700) } };
  const report = buildReport(restarted, computeTimeline(restarted), '2030-01')!;
  expect(report.summary.map(([l, v]) => `${l} ${text(v)}`)).toContain('Saldo reimpostato -300,00 €');
});

test('crea un file PDF', async () => {
  const pdf = createReportPdf(buildReport(state, timeline, '2030')!, '01/02/2030');
  expect((await pdf.text()).slice(0, 5)).toBe('%PDF-');
});
