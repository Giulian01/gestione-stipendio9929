import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { compareMonth, getChartMonths, rankBySpending } from './monthComparison';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

function months(
  data: Record<string, { entrate?: number; spese?: Record<string, number> }>,
  saldoIniziale = 0
) {
  const state: FinanceState = {
    version: 1,
    settings: {
      annoLavoro: 2030,
      tassoAnnuoPercent: 0,
      sogliaSpeseRilevanti: 50,
      saldoInizialePrimoMese: saldoIniziale,
      mostraLiquiditaNetta: false,
      autoGeneraRicorrenti: false,
    },
    categories: [],
    keywordRules: [],
    recurring: [],
    debts: [],
    months: Object.fromEntries(
      Object.entries(data).map(([key, { entrate = 0, spese = {} }]) => {
        const [year, month] = key.split('-').map(Number);
        const uscite = Object.entries(spese).map(
          ([categoria, importo]): Expense => ({
            id: `${key}-${categoria}`,
            data: null,
            descrizione: categoria,
            importo,
            tipologia: 'ORDINARIA',
            catManuale: categoria,
            isInvestimento: false,
          })
        );
        return [key, { ...createEmptyMonth(year, month), bustaPaga: entrate, uscite }];
      })
    ),
  };
  return computeTimeline(state).orderedMonths;
}

const sample = () =>
  months({
    '2030-01': { entrate: 1000, spese: { Cibo: 100, Auto: 300 } },
    '2030-02': { entrate: 1000, spese: { Cibo: 200 } },
    '2030-03': {},
    '2030-04': { entrate: 1200, spese: { Cibo: 250, Investimenti: 50 } },
    '2030-05': { entrate: 0, spese: { Cibo: 10 } },
  });

describe('compareMonth', () => {
  it('usa la media dei mesi chiusi, senza il mese scelto, quelli vuoti e quello in corso', () => {
    const result = compareMonth(sample(), '2030-04', 'media', '2030-05');
    expect(result?.referenceKeys).toEqual(['2030-01', '2030-02']);
    expect(result?.totals).toEqual({ uscite: 300, entrate: 1200, avanzo: 900, investimenti: 50 });
    expect(result?.reference).toEqual({ uscite: 300, entrate: 1000, avanzo: 700, investimenti: 0 });
  });

  it('confronta ogni categoria, comprese quelle presenti in un solo mese', () => {
    const result = compareMonth(sample(), '2030-04', 'media', '2030-05');
    expect(result?.categories).toEqual([
      { categoria: 'Cibo', importo: 250, riferimento: 150, differenza: 100 },
      { categoria: 'Investimenti', importo: 50, riferimento: 0, differenza: 50 },
      { categoria: 'Auto', importo: 0, riferimento: 150, differenza: -150 },
    ]);
  });

  it('come mese precedente prende l’ultimo con movimenti', () => {
    expect(compareMonth(sample(), '2030-04', 'precedente', '2030-05')?.referenceKeys).toEqual([
      '2030-02',
    ]);
  });

  it('confronta due mesi scelti', () => {
    const result = compareMonth(sample(), '2030-02', '2030-01', '2030-05');
    expect(result?.reference?.uscite).toBe(400);
  });

  it('non ha riferimento quando mancano altri mesi', () => {
    const result = compareMonth(sample(), '2030-01', 'precedente', '2030-05');
    expect(result?.reference).toBeNull();
    expect(result?.categories.map((c) => c.importo)).toEqual([300, 100]);
  });

  it('non dipende dal saldo riportato', () => {
    const data = { '2030-01': { entrate: 100, spese: { Cibo: 40 } }, '2030-02': { entrate: 50 } };
    expect(compareMonth(months(data, 9000), '2030-01', '2030-02', '2030-03')).toEqual(
      compareMonth(months(data), '2030-01', '2030-02', '2030-03')
    );
  });

  it('limita la media agli ultimi dodici mesi chiusi', () => {
    const data = Object.fromEntries(
      Array.from({ length: 14 }, (_, i) => [
        `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
        { spese: { Cibo: 10 } },
      ])
    );
    const result = compareMonth(months(data), '2031-02', 'media', '2031-03');
    expect(result?.referenceKeys).toHaveLength(12);
    expect(result?.referenceKeys[0]).toBe('2030-02');
  });
});

describe('rankBySpending', () => {
  it('ordina dal mese più caro e ignora quello ancora aperto', () => {
    expect(rankBySpending(sample(), '2030-01', '2030-05')).toEqual({ position: 1, total: 3 });
    expect(rankBySpending(sample(), '2030-02', '2030-05')).toEqual({ position: 3, total: 3 });
    expect(rankBySpending(sample(), '2030-05', '2030-05')).toBeNull();
  });
});

describe('getChartMonths', () => {
  const keys = (selected: string, current: string, size: number) =>
    getChartMonths(sample(), selected, current, size).map((m) => m.monthKey);

  it('mostra gli ultimi mesi con movimenti fino a quello in corso', () => {
    expect(keys('2030-04', '2030-04', 2)).toEqual(['2030-02', '2030-04']);
  });

  it('comprende sempre il mese scelto, passato o futuro', () => {
    expect(keys('2030-01', '2030-05', 2)).toEqual(['2030-01', '2030-02']);
    expect(keys('2030-05', '2030-02', 2)).toEqual(['2030-04', '2030-05']);
  });
});
