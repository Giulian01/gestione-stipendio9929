// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { CategoryDef } from '../types/finance';
import { budgetStatus, computeBudgets } from './budgets';

const cat = (nome: string, budgetMensile?: number): CategoryDef => ({
  id: nome, nome, descrizione: '', colore: '#000', icona: 'Tag', budgetMensile,
});

test.each([
  [79, 'ok', 21],
  [80, 'vicino', 20],
  [100, 'vicino', 0],
  [100.01, 'superato', -0.01],
  [-5, 'ok', 105],
])('con budget 100, spesa %f è "%s"', (speso, level, resta) => {
  const status = budgetStatus(cat('A', 100), speso)!;
  expect(status.level).toBe(level);
  expect(status.resta).toBeCloseTo(resta);
});

test('ignora le categorie senza budget e mette prima le più consumate', () => {
  const month = { byCategory: { A: 10, B: 90, C: 500 } } as never;
  const names = computeBudgets([cat('A', 100), cat('B', 100), cat('C'), cat('D', 0)], month).map((b) => b.category.nome);
  expect(names).toEqual(['B', 'A']);
  expect(computeBudgets([cat('A', 100)], undefined)[0].speso).toBe(0);
});
