import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { filterExpenses } from './expenseFilter';
import { computeTimeline, createEmptyMonth } from './financeEngine';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

function spesa(id: string, data: string | null, importo: number, extra: Partial<Expense> = {}): Expense {
  return {
    id,
    data,
    descrizione: 'Prova',
    importo,
    tipologia: 'ORDINARIA',
    catManuale: null,
    isInvestimento: false,
    ...extra,
  };
}

const state: FinanceState = {
  version: 1,
  settings: {
    annoLavoro: 2030,
    tassoAnnuoPercent: 0,
    sogliaSpeseRilevanti: 50,
    saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: false,
    autoGeneraRicorrenti: false,
  },
  categories: [],
  keywordRules: [{ id: 'k', keyword: 'pizza', categoria: 'Ristoranti' }],
  recurring: [],
  debts: [],
  months: {
    '2030-01': {
      ...createEmptyMonth(2030, 1),
      uscite: [
        spesa('a', '2030-01-03', 10),
        spesa('b', null, 5, { descrizione: '' }),
        spesa('c', '2030-01-20', -4, { descrizione: ' PROVA ' }),
        spesa('d', '2030-01-08', 12, { descrizione: 'Pizza con amici' }),
      ],
    },
    '2030-02': {
      ...createEmptyMonth(2030, 2),
      uscite: [
        spesa('e', '2030-02-01', 30, { tipologia: 'SI' }),
        spesa('f', '2030-02-02', 100, { catManuale: 'Altro', isInvestimento: true }),
      ],
    },
  },
};
const monthKeys = ['2030-01', '2030-02'];
const ids = (filter: Partial<Parameters<typeof filterExpenses>[1]>) =>
  filterExpenses(state, { title: '', monthKeys, ...filter }).map((g) => g.rows.map((r) => r.expense.id));

describe('filterExpenses', () => {
  it('divide per mese dal più recente, con le spese senza data in fondo', () => {
    expect(ids({ categoria: 'Altro' })).toEqual([['f', 'e'], ['c', 'a', 'b']]);
  });

  it('dà lo stesso totale per categoria delle analisi, rimborsi compresi', () => {
    const { byKey } = computeTimeline(state);
    for (const monthKey of monthKeys) {
      for (const [categoria, total] of Object.entries(byKey[monthKey].byCategory)) {
        const groups = filterExpenses(state, { title: '', monthKeys: [monthKey], categoria });
        expect(groups).toHaveLength(1);
        expect(groups[0].total).toBeCloseTo(total);
      }
    }
  });

  it('esclude gli investimenti segnati in altre categorie quando richiesto', () => {
    expect(ids({ categoria: 'Altro', senzaInvestimenti: true })).toEqual([['e'], ['c', 'a', 'b']]);
  });

  it('filtra per tipologia', () => {
    expect(ids({ tipologia: 'SI' })).toEqual([['e']]);
  });

  it('confronta le descrizioni come la classifica, anche quella vuota', () => {
    expect(ids({ descrizione: 'prova' })).toEqual([['f', 'e'], ['c', 'a']]);
    expect(ids({ descrizione: '' })).toEqual([['b']]);
  });

  it('ignora i mesi che non esistono', () => {
    expect(ids({ monthKeys: ['2031-01'] })).toEqual([]);
  });
});
