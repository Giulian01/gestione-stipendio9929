import { expect, test } from 'vitest';
import { REST_ID, spendSlices } from './spendRing';

test('ordina le categorie e lascia fuori quelle senza spesa', () => {
  const slices = spendSlices({ Bar: 10, Casa: 400, Resi: -20, Svago: 0 });
  expect(slices.map((s) => s.id)).toEqual(['Casa', 'Bar']);
});

test('oltre il massimo raccoglie le più piccole senza perdere nulla', () => {
  const all = { A: 60, B: 50, C: 40, D: 30, E: 20, F: 10, G: 5 };
  expect(spendSlices({ A: 1, B: 1 }, 2)).toHaveLength(2);
  const slices = spendSlices(all, 4);
  expect(slices).toHaveLength(4);
  expect(slices[3]).toEqual({
    id: REST_ID,
    label: 'Altre 4 categorie',
    categories: ['D', 'E', 'F', 'G'],
    value: 65,
  });
  expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(215);
});
