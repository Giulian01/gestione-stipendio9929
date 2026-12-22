import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState } from '../types/finance';
import { createEmptyMonth } from './financeEngine';
import { nomeMeseConA, SALTATA, scegliCuriosita, tutteLeCuriosita, type Viste } from './curiosita';

const TODAY = '2027-03-20';

function spesa(
  descrizione: string,
  importo: number,
  catManuale: string,
  extra: Partial<Expense> = {},
): Expense {
  return {
    id: `${descrizione}-${importo}`,
    data: '2027-03-10',
    descrizione,
    importo,
    tipologia: 'ORDINARIA',
    catManuale,
    isInvestimento: false,
    ...extra,
  };
}

function stato(uscite: Expense[]): FinanceState {
  return {
    months: { '2027-03': { ...createEmptyMonth(2027, 3), uscite } },
    keywordRules: [],
  } as unknown as FinanceState;
}

const tutte = (uscite: Expense[]) => tutteLeCuriosita(stato(uscite), ['2027-03'], TODAY);
const con = (uscite: Expense[], cosa: string) => tutte(uscite).find((c) => c.cosa === cosa);

describe('tutteLeCuriosita', () => {
  it('conta quante cose si comprano con la spesa di una categoria', () => {
    const c = con([spesa('Rifornimento', 20, 'Benzina'), spesa('Self', 9, 'Benzina')], 'gallina');
    expect(c?.importo).toBe(29);
    expect(c?.dove).toBe('in Benzina a marzo');
    expect(c?.testo).toBe('Ci compravi due galline. E da lì in poi uova gratis.');
  });

  it('per le cose grandi dice quanti mesi uguali servono', () => {
    expect(con([spesa('Pieno', 200, 'Benzina')], 'cavallo')?.testo).toMatch(
      /^Con altri nove mesi uguali ci compri un cavallo/,
    );
    expect(con([spesa('Pieno', 1000, 'Benzina')], 'cavallo')?.testo).toMatch(
      /^Con un altro mese uguale/,
    );
    expect(con([spesa('Pieno', 60, 'Benzina')], 'cavallo')).toBeUndefined();
  });

  it('al prezzo esatto ne compra una', () => {
    expect(con([spesa('Pieno', 500, 'Benzina')], 'asino')?.testo).toMatch(/^Ci compravi un asino/);
  });

  it('tace su salute, investimenti, spese future, cifre piccole e rimborsi', () => {
    expect(
      tutte([
        spesa('Visita', 90, 'Salute & Sport'),
        spesa('Farmacia', 30, 'Altro'),
        spesa('Fondo', 100, 'Risparmi', { isInvestimento: true }),
        spesa('Affitto', 400, 'Casa', { data: '2027-03-28' }),
        spesa('Caffè', 3, 'Bar'),
        spesa('Reso', -40, 'Vestiti'),
      ]),
    ).toEqual([]);
  });

  it('racconta una voce solo se si ripete', () => {
    const una = tutte([spesa('Pizzeria', 30, 'Cene')]);
    expect(una.every((c) => c.soggetto.startsWith('c:'))).toBe(true);
    const due = tutte([spesa('Pizzeria', 30, 'Cene'), spesa('pizzeria', 20, 'Cene')]);
    expect(due.some((c) => c.dove === 'per Pizzeria a marzo' && c.importo === 50)).toBe(true);
  });
});

describe('scegliCuriosita', () => {
  const pool = tutte([spesa('Rifornimento', 60, 'Benzina'), spesa('Mercato', 45, 'Alimentari')]);

  it('resta la stessa per tutto il giorno', () => {
    const prima = scegliCuriosita(pool, {}, TODAY, 'home')!;
    expect(scegliCuriosita(pool, { [prima.id]: TODAY }, TODAY, 'home')).toBe(prima);
  });

  it('non si ripete finché ce ne sono di nuove, e non parla sempre della stessa cosa', () => {
    const viste: Viste = {};
    const cose: string[] = [];
    for (let i = 0; i < pool.length; i++) {
      const c = scegliCuriosita(pool, viste, TODAY, 'home')!;
      expect(viste[c.id]).toBeUndefined();
      viste[c.id] = SALTATA;
      cose.push(c.cosa);
    }
    expect(new Set(cose.slice(0, 6)).size).toBe(6);
    expect(scegliCuriosita(pool, viste, TODAY, 'home')).not.toBeNull();
  });

  it('senza spese non dice nulla', () => {
    expect(scegliCuriosita([], {}, TODAY, 'home')).toBeNull();
  });
});

it('usa "ad" davanti alla a', () => {
  expect(nomeMeseConA('2027-04')).toBe('ad aprile');
  expect(nomeMeseConA('2027-10')).toBe('a ottobre');
});
