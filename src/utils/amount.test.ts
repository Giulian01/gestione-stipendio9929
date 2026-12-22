import { expect, test } from 'vitest';
import { formatAmountInput, parseAmount } from './amount';

test.each([
  ['24,50', 24.5],
  ['24.50', 24.5],
  ['24.5', 24.5],
  ['1.234', 1234],
  ['1.234,56', 1234.56],
  ['1.234.567,8', 1234567.8],
  ['1234,56', 1234.56],
  ['0.500', 0.5],
  [',5', 0.5],
  ['-1.234,5', -1234.5],
  ['€ 1.234,00', 1234],
])('legge "%s"', (text, value) => {
  expect(parseAmount(text)).toBe(value);
});

test.each(['', 'abc', '1,234.56', '1.23.4', '1,2,3', '-', '.'])('rifiuta "%s"', (text) => {
  expect(parseAmount(text)).toBeNaN();
});

test('un importo mostrato in un campo viene riletto uguale', () => {
  for (const value of [0, 12.5, 1234, 12.345, -7.1]) {
    expect(parseAmount(formatAmountInput(value))).toBe(value);
  }
});
