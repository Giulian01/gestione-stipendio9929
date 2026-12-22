import { describe, expect, it } from 'vitest';
import { formatDayLabel } from './formatters';

describe('formatDayLabel', () => {
  it('usa Oggi e Ieri anche a cavallo di due anni', () => {
    expect(formatDayLabel('2027-01-01', '2027-01-01')).toBe('Oggi');
    expect(formatDayLabel('2026-12-31', '2027-01-01')).toBe('Ieri');
  });

  it('scrive il giorno per le altre date, future comprese', () => {
    expect(formatDayLabel('2026-12-21', '2026-12-31')).toBe('lun 21 dicembre');
    expect(formatDayLabel('2027-01-02', '2027-01-01')).toBe('sab 2 gennaio');
  });

  it('gestisce i movimenti senza data', () => {
    expect(formatDayLabel(null, '2027-01-01')).toBe('Senza data');
  });
});
