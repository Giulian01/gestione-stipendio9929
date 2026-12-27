import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { buildMonthStory } from './monthStory';
import { longestQuietStreak, shadeLimits, shadeOf, yearDays, yearRecords } from './yearDays';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

let id = 0;
function spesa(data: string, importo: number, extra: Partial<Expense> = {}): Expense {
  id += 1;
  return {
    id: `g${id}`,
    data,
    descrizione: 'Prova',
    importo,
    tipologia: 'ORDINARIA',
    catManuale: 'Altro',
    isInvestimento: false,
    ...extra,
  };
}

function makeState(months: Record<string, Expense[]>, entrate = 1000): FinanceState {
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
    months: Object.fromEntries(
      Object.entries(months).map(([key, uscite]) => {
        const [year, month] = key.split('-').map(Number);
        return [key, { ...createEmptyMonth(year, month), bustaPaga: entrate, uscite }];
      }),
    ),
    categories: [],
    keywordRules: [],
    recurring: [],
    debts: [],
  } as unknown as FinanceState;
}

const benzina = { catManuale: 'Benzina' };

describe('yearDays', () => {
  it('somma per data, senza investimenti e senza giorni futuri', () => {
    const state = makeState({
      '2030-01': [
        spesa('2030-01-05', 10),
        spesa('2030-01-05', 5),
        spesa('2030-01-06', 99, { isInvestimento: true, catManuale: 'Investimenti' }),
        spesa('2030-01-20', 7),
      ],
      // Registrata in febbraio ma pagata in gennaio
      '2030-02': [spesa('2030-01-05', 1)],
    });
    const days = yearDays(state, 2030, '2030-01-10');
    expect([...days.keys()]).toEqual(['2030-01-05']);
    expect(days.get('2030-01-05')!.total).toBe(16);
    expect(days.get('2030-01-05')!.rows.map((r) => r.monthKey)).toEqual([
      '2030-01',
      '2030-01',
      '2030-02',
    ]);
  });

  it('un giorno enorme non spegne le tinte degli altri', () => {
    const state = makeState({
      '2030-01': [10, 20, 30, 5000].map((v, i) => spesa(`2030-01-0${i + 1}`, v)),
    });
    const limits = shadeLimits(yearDays(state, 2030, '2030-12-31'));
    expect([0, 10, 20, 30, 5000].map((v) => shadeOf(v, limits))).toEqual([0, 1, 2, 3, 4]);
    expect(shadeOf(-5, limits)).toBe(0);
  });
});

describe('longestQuietStreak', () => {
  const streak = (months: Record<string, Expense[]>, today: string) =>
    longestQuietStreak(yearDays(makeState(months), 2030, today), 2030, today);

  it('passa sopra le spese fisse e a cavallo di due mesi', () => {
    expect(
      streak(
        {
          '2030-01': [spesa('2030-01-28', 10), spesa('2030-01-30', 9, { tipologia: 'SI' })],
          '2030-02': [spesa('2030-02-03', 10)],
        },
        '2030-02-04',
      ),
    ).toEqual({ days: 5, from: '2030-01-29', to: '2030-02-02' });
  });

  it('un mese senza spese registrate non è un mese senza spendere', () => {
    expect(
      streak(
        { '2030-01': [spesa('2030-01-30', 10)], '2030-03': [spesa('2030-03-03', 10)] },
        '2030-03-04',
      ),
    ).toEqual({ days: 2, from: '2030-03-01', to: '2030-03-02' });
  });
});

describe('yearRecords', () => {
  const state = makeState({
    '2030-01': [spesa('2030-01-05', 50)],
    '2030-02': [spesa('2030-02-05', 60, benzina)],
    '2030-03': [spesa('2030-03-05', 40, benzina), spesa('2030-03-06', 90)],
    '2030-04': [spesa('2030-04-05', 45, benzina)],
    '2030-05': [spesa('2030-05-01', 1, benzina)],
  });
  const months = computeTimeline(state).orderedMonths;
  const records = (today: string) =>
    yearRecords(state, months, yearDays(state, 2030, today), 2030, today);

  it('guarda solo i mesi chiusi e la benzina dal primo rifornimento', () => {
    const { lightest, fuel } = records('2030-05-10');
    expect(lightest).toEqual({ monthKey: '2030-04', value: 45 });
    expect(fuel).toEqual({ monthKey: '2030-03', value: 40 });
  });

  it('con meno di tre mesi non c’è un record', () => {
    const { lightest, fuel } = records('2030-03-10');
    expect(lightest).toBeNull();
    expect(fuel).toBeNull();
  });
});

describe('buildMonthStory', () => {
  const state: FinanceState = {
    ...makeState({
      '2030-01': [spesa('2030-01-05', 100), spesa('2030-01-06', 50, benzina)],
      '2030-02': [
        spesa('2030-02-05', 40),
        spesa('2030-02-06', 80, benzina),
        spesa('2030-02-07', 500, { isInvestimento: true, catManuale: 'Investimenti' }),
      ],
    }),
    savings: {
      tassi: [{ id: 't', dal: '2030-01-01', percent: 3.65 }],
      movimenti: [{ id: 'm', data: '2030-01-01', importo: 10_000 }],
    },
  };
  const story = (monthKey: string, today: string) =>
    buildMonthStory(state, computeTimeline(state), monthKey, today);

  it('racconta un mese chiuso senza contare gli investimenti tra le spese grosse', () => {
    const feb = story('2030-02', '2030-03-02')!;
    expect(feb.open).toBe(false);
    expect(feb.biggest?.expense.importo).toBe(80);
    expect(feb.changed).toMatchObject({ categoria: 'Altro', differenza: -60 });
    // 1 € lordo al giorno, 0,74 netti, per 28 giorni e con gli interessi sugli interessi
    expect(feb.interest).toBeCloseTo(20.8, 1);
  });

  it('il mese in corso si racconta solo alla fine, e senza i cali', () => {
    expect(story('2030-02', '2030-02-24')).toBeNull();
    const feb = story('2030-02', '2030-02-25')!;
    expect(feb.open).toBe(true);
    expect(feb.changed).toMatchObject({ categoria: 'Benzina', differenza: 30 });
    expect(story('2030-04', '2030-05-01')).toBeNull();
  });
});
