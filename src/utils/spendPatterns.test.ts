import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import {
  averageCumulative,
  cumulativeByDay,
  fixedShareOfIncome,
  monthPace,
  spendingBySize,
  weekdaySpending,
} from './spendPatterns';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

let id = 0;
function spesa(data: string | null, importo: number, extra: Partial<Expense> = {}): Expense {
  id += 1;
  return {
    id: `s${id}`,
    data,
    descrizione: 'Prova',
    importo,
    tipologia: 'ORDINARIA',
    catManuale: 'Altro',
    isInvestimento: false,
    ...extra,
  };
}

function makeState(months: Record<string, Expense[]>, entrate = 0): FinanceState {
  return {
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
    keywordRules: [],
    recurring: [],
    debts: [],
    months: Object.fromEntries(
      Object.entries(months).map(([key, uscite]) => {
        const [year, month] = key.split('-').map(Number);
        return [key, { ...createEmptyMonth(year, month), bustaPaga: entrate, uscite }];
      }),
    ),
  };
}

describe('ritmo del mese', () => {
  it('somma per data della spesa, anche se assegnata a un altro mese', () => {
    const state = makeState({
      '2030-01': [spesa('2030-01-02', 10), spesa('2030-02-03', 5), spesa(null, 99)],
      '2030-02': [spesa('2030-02-01', 20)],
    });
    const january = cumulativeByDay(state, '2030-01');
    expect(january).toHaveLength(31);
    expect(january[0]).toBe(0);
    expect(january[30]).toBe(10);
    expect(cumulativeByDay(state, '2030-02').slice(0, 3)).toEqual([20, 20, 25]);
  });

  it('nella media un mese più corto resta al suo totale', () => {
    expect(averageCumulative([[10, 20], [0, 0, 40]], 3)).toEqual([5, 10, 30]);
  });

  it('si ferma a oggi e confronta con la media degli altri mesi', () => {
    const state = makeState({
      '2030-01': [spesa('2030-01-05', 100)],
      '2030-02': [spesa('2030-02-05', 200)],
      '2030-03': [spesa('2030-03-02', 30), spesa('2030-03-28', 500)],
    });
    const pace = monthPace(state, '2030-03', ['2030-01', '2030-02'], '2030-03-10')!;
    expect(pace.current).toHaveLength(10);
    expect(pace.current.at(-1)).toBe(30);
    expect(pace.usual?.[9]).toBe(150);
    expect(pace.usual).toHaveLength(31);
    expect(pace.differsFromMonth).toBe(false);
  });

  it('segnala le spese datate altrove e tace sui mesi futuri o vuoti', () => {
    const state = makeState({ '2030-01': [spesa('2030-01-05', 1), spesa('2030-02-01', 1)] });
    expect(monthPace(state, '2030-01', [], '2030-06-01')).toMatchObject({
      usual: null,
      differsFromMonth: true,
    });
    expect(monthPace(state, '2030-07', [], '2030-06-01')).toBeNull();
    expect(monthPace(state, '2030-04', [], '2030-06-01')).toBeNull();
  });
});

describe('giorni della settimana', () => {
  it('divide per i giorni trascorsi, senza fisse, investimenti, eccezioni, spese future e mesi vuoti', () => {
    // Il 7 gennaio 2030 è lunedì. 14 spese da 1 € il martedì 8.
    const state = makeState({
      '2030-01': [
        spesa('2030-01-07', 40),
        ...Array.from({ length: 14 }, () => spesa('2030-01-08', 1)),
        spesa('2030-01-09', 500, { tipologia: 'SI' }),
        spesa('2030-01-09', 500, { isInvestimento: true }),
        spesa('2030-01-30', 50),
        spesa('2030-01-07', 100.01),
      ],
    });
    const days = weekdaySpending(state, 2030, '2030-01-20')!;
    // Lunedì 7 e 14
    expect(days[0]).toMatchObject({ total: 40, count: 1, average: 20 });
    expect(days[1]).toMatchObject({ total: 14, count: 14, average: 7 });
    expect(days[2]).toMatchObject({ total: 0, count: 0, average: 0 });
    // Con l'anno finito contano solo i giorni di gennaio, l'unico mese registrato
    expect(weekdaySpending(state, 2030, '2031-05-01')![0].average).toBe(10);
  });

  it('non dice nulla con poche spese', () => {
    expect(weekdaySpending(makeState({ '2030-01': [spesa('2030-01-07', 1)] }), 2030, '2030-02-01')).toBeNull();
  });
});

describe('spese per importo', () => {
  it('mette ogni spesa in una fascia sola, limite compreso', () => {
    const state = makeState({
      '2030-01': [
        ...Array.from({ length: 16 }, () => spesa('2030-01-01', 5)),
        spesa(null, 10),
        spesa('2030-01-01', 10.01),
        spesa('2030-01-01', 100),
        spesa('2030-01-01', 200),
        spesa('2030-01-01', -50),
        spesa('2030-01-01', 900, { tipologia: 'SI' }),
      ],
    });
    const bands = spendingBySize(state, ['2030-01'])!;
    expect(bands.map((b) => b.count)).toEqual([16, 1, 1, 1, 1]);
    expect(bands[0].countPercent).toBe(80);
    expect(bands.reduce((sum, b) => sum + b.totalPercent, 0)).toBeCloseTo(100);
  });
});

it('calcola quanto delle entrate va in spese fisse', () => {
  const state = makeState({ '2030-01': [spesa(null, 250, { tipologia: 'SI' }), spesa(null, 90)] }, 1000);
  const { orderedMonths } = computeTimeline(state);
  expect(fixedShareOfIncome(orderedMonths)).toBe(25);
  expect(fixedShareOfIncome([])).toBeNull();
});
