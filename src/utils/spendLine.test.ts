import { describe, expect, it } from 'vitest';
import type { FinanceState } from '../types/finance';
import type { DailyBudget } from './dailyBudget';
import { buildSpendLine } from './spendLine';

const budget = (disponibile: number, daysLeft: number) => ({ disponibile, daysLeft }) as DailyBudget;
const withExpenses = (uscite: [string | null, number][]) =>
  ({
    months: { '2030-05': { uscite: uscite.map(([data, importo]) => ({ data, importo })) } },
  }) as unknown as FinanceState;

describe('buildSpendLine', () => {
  const state = withExpenses([
    ['2030-05-15', 10],
    ['2030-05-14', 25],
    ['2030-05-14', -5],
    ['2030-05-20', 99],
    [null, 50],
  ]);

  it('risale nei giorni passati aggiungendo solo le spese fatte da allora', () => {
    const { punti, oggi } = buildSpendLine(state, budget(100, 10), '2030-05-25', '2030-05-15');
    expect(punti[0].data).toBe('2030-05-01');
    expect(punti[oggi]).toEqual({ data: '2030-05-15', valore: 100, spesoDaAllora: 0 });
    expect(punti[oggi - 1].spesoDaAllora).toBe(10);
    expect(punti[oggi - 2].valore).toBe(130);
  });

  it('arriva a zero il giorno dello stipendio', () => {
    const { punti, oggi } = buildSpendLine(state, budget(100, 10), '2030-05-25', '2030-05-15');
    expect(punti.at(-1)).toEqual({ data: '2030-05-25', valore: 0, spesoDaAllora: 0 });
    expect(punti[oggi + 1].valore).toBeCloseTo(90);
  });

  it('a inizio mese mostra anche gli ultimi giorni di quello prima', () => {
    const { punti } = buildSpendLine(state, budget(100, 3), '2030-06-05', '2030-06-02');
    expect(punti[0].data).toBe('2030-05-23');
  });

  it('senza giorni davanti si ferma a oggi', () => {
    const { punti, oggi } = buildSpendLine(state, budget(100, 0), '2030-05-10', '2030-05-15');
    expect(oggi).toBe(punti.length - 1);
  });

  it('con i conti in rosso non disegna il futuro', () => {
    const { punti, oggi } = buildSpendLine(state, budget(-40, 10), '2030-05-25', '2030-05-15');
    expect(oggi).toBe(punti.length - 1);
    expect(punti[oggi].valore).toBe(-40);
  });
});
