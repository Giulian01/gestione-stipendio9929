import { describe, expect, it } from 'vitest';
import type {
  DebtItem,
  Expense,
  FinanceState,
  KeywordRule,
  MonthData,
  RecurringItem,
} from '../types/finance';
import {
  computeTimeline,
  computeUnpaidDebtsTotal,
  createEmptyMonth,
  generateMissingRecurringForMonth,
  getEffectiveCategory,
  getMissingRecurringForMonth,
  openMonth,
} from './financeEngine';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

let nextId = 0;
const newId = (prefix: string) => `${prefix}-${++nextId}`;

function expense(patch: Partial<Expense> = {}): Expense {
  return {
    id: newId('exp'),
    data: null,
    descrizione: 'Spesa di prova',
    importo: 0,
    tipologia: 'ORDINARIA',
    catManuale: null,
    isInvestimento: false,
    ...patch,
  };
}

function month(year: number, monthNumber: number, patch: Partial<MonthData> = {}): MonthData {
  return { ...createEmptyMonth(year, monthNumber), ...patch };
}

function recurring(patch: Partial<RecurringItem> = {}): RecurringItem {
  return {
    id: newId('rec'),
    descrizione: 'Palestra Prova',
    importo: 30,
    giornoTipico: 5,
    categoria: 'Sport',
    attiva: true,
    ...patch,
  };
}

function debt(patch: Partial<DebtItem> = {}): DebtItem {
  return {
    id: newId('deb'),
    voce: 'Debito di prova',
    importo: 0,
    stato: 'Aperto',
    note: '',
    data: null,
    ...patch,
  };
}

function rule(keyword: string, categoria: string): KeywordRule {
  return { id: newId('kw'), keyword, categoria };
}

function financeState(
  months: MonthData[],
  patch: Partial<Omit<FinanceState, 'months' | 'settings'>> & {
    saldoIniziale?: number;
    tassoAnnuoPercent?: number;
  } = {}
): FinanceState {
  const { saldoIniziale = 0, tassoAnnuoPercent = 0, ...rest } = patch;
  return {
    version: 1,
    settings: {
      annoLavoro: 2030,
      tassoAnnuoPercent,
      sogliaSpeseRilevanti: 100,
      saldoInizialePrimoMese: saldoIniziale,
      mostraLiquiditaNetta: true,
      autoGeneraRicorrenti: true,
    },
    categories: [],
    keywordRules: [],
    recurring: [],
    debts: [],
    months: Object.fromEntries(months.map((m) => [m.monthKey, m])),
    ...rest,
  };
}

describe('saldi', () => {
  it('somma tutte le entrate e sottrae tutte le uscite del mese', () => {
    const { byKey } = computeTimeline(
      financeState(
        [
          month(2030, 1, {
            bustaPaga: 1000,
            paghetta: 50,
            altreEntrate: [
              { id: 'inc-1', data: null, descrizione: 'Rimborso', importo: 20 },
              { id: 'inc-2', data: null, descrizione: 'Vendita', importo: 30 },
            ],
            uscite: [
              expense({ importo: 100, tipologia: 'ORDINARIA' }),
              expense({ importo: 40, tipologia: 'X' }),
              expense({ importo: 25, tipologia: 'SI' }),
            ],
          }),
        ],
        { saldoIniziale: 500 }
      )
    );

    expect(byKey['2030-01']).toMatchObject({
      entrateAltre: 50,
      entrateTotali: 1100,
      saldoIniziale: 500,
      disponibilita: 1600,
      usciteOrdinarie: 100,
      usciteImprevisti: 40,
      usciteRicorrenti: 25,
      usciteNette: 165,
      saldoFinale: 1435,
    });
  });

  it('riporta il saldo a cascata in ordine di mese, anche tra anni diversi e con mesi mancanti', () => {
    const { orderedMonths, yearsAvailable } = computeTimeline(
      financeState(
        [
          month(2031, 2, { bustaPaga: 10 }),
          month(2030, 12, { uscite: [expense({ importo: 250 })] }),
          month(2030, 11, { bustaPaga: 200 }),
        ],
        { saldoIniziale: 100 }
      )
    );

    expect(orderedMonths.map((m) => [m.monthKey, m.saldoIniziale, m.saldoFinale])).toEqual([
      ['2030-11', 100, 300],
      ['2030-12', 300, 50],
      ['2031-02', 50, 60],
    ]);
    expect(yearsAvailable).toEqual([2030, 2031]);
  });

  it('tratta un rimborso (importo negativo) come riduzione delle uscite', () => {
    const { byKey } = computeTimeline(
      financeState([
        month(2030, 1, { bustaPaga: 100, uscite: [expense({ importo: 60 }), expense({ importo: -15 })] }),
      ])
    );

    expect(byKey['2030-01']).toMatchObject({ usciteNette: 45, saldoFinale: 55 });
  });

  it('riporta al mese successivo anche un saldo negativo', () => {
    const { byKey } = computeTimeline(
      financeState([
        month(2030, 1, { bustaPaga: 100, uscite: [expense({ importo: 180 })] }),
        month(2030, 2, { bustaPaga: 100 }),
      ])
    );

    expect(byKey['2030-01'].saldoFinale).toBe(-80);
    expect(byKey['2030-02'].saldoFinale).toBe(20);
  });

  it('assegna il movimento al mese di competenza e non alla data di calendario', () => {
    const { byKey } = computeTimeline(
      financeState([
        month(2030, 1, { uscite: [expense({ data: '2030-02-03', importo: 70 })] }),
        month(2030, 2),
      ])
    );

    expect(byKey['2030-01'].usciteNette).toBe(70);
    expect(byKey['2030-02'].usciteNette).toBe(0);
  });

  it('conta gli investimenti come uscite dal saldo ma li mantiene nel patrimonio', () => {
    const { byKey } = computeTimeline(
      financeState(
        [
          month(2030, 1, {
            bustaPaga: 1000,
            uscite: [
              expense({ importo: 120, isInvestimento: true }),
              expense({ descrizione: 'Bilanciamento', importo: 80 }),
              expense({ importo: 100 }),
            ],
          }),
          month(2030, 2, {
            uscite: [expense({ importo: 40, catManuale: 'Investimenti' })],
          }),
        ],
        { keywordRules: [rule('bilanciamento', 'Investimenti')], tassoAnnuoPercent: 12 }
      )
    );

    expect(byKey['2030-01']).toMatchObject({
      investimentiMese: 200,
      investimentiCumulati: 200,
      saldoFinale: 700,
      patrimonioTotale: 900,
      byCategory: { Investimenti: 200, Altro: 100 },
    });
    expect(byKey['2030-02']).toMatchObject({
      investimentiMese: 40,
      investimentiCumulati: 240,
      saldoFinale: 660,
      patrimonioTotale: 900,
    });
    expect(byKey['2030-02'].rendimentoTeoricoMensile).toBeCloseTo(0.4, 10);
    expect(byKey['2030-02'].rendimentoTeoricoSuMontante).toBeCloseTo(2.4, 10);
  });

  it('applica la prima regola che corrisponde e dà precedenza alla categoria manuale', () => {
    const rules = [rule('mercato coperto', 'Svago'), rule('mercato', 'Spesa')];

    expect(getEffectiveCategory(expense({ descrizione: 'MERCATO COPERTO' }), rules)).toBe('Svago');
    expect(getEffectiveCategory(expense({ descrizione: 'mercato coperto' }), [...rules].reverse())).toBe('Spesa');
    expect(getEffectiveCategory(expense({ descrizione: 'Mercato', catManuale: 'Casa' }), rules)).toBe('Casa');
    expect(getEffectiveCategory(expense({ descrizione: '' }), rules)).toBe('Altro');
  });

  it('mantiene la precisione al centesimo sommando importi decimali', () => {
    const { byKey } = computeTimeline(
      financeState([
        month(2030, 1, {
          bustaPaga: 100.1,
          paghetta: 0.2,
          uscite: [expense({ importo: 33.33 }), expense({ importo: 33.33 })],
        }),
      ])
    );

    expect(byKey['2030-01'].saldoFinale).toBeCloseTo(33.64, 8);
  });
});

describe('spese ricorrenti', () => {
  it('genera solo le ricorrenti attive, con i dati corretti', () => {
    const palestra = recurring();
    const fondo = recurring({ descrizione: 'Fondo Prova', importo: 50, categoria: 'Investimenti' });
    const sospesa = recurring({ descrizione: 'Rivista Prova', attiva: false });
    const original = month(2030, 3, { uscite: [expense({ importo: 12 })] });

    const { updatedMonth, addedCount } = generateMissingRecurringForMonth(original, [
      palestra,
      fondo,
      sospesa,
    ]);

    expect(addedCount).toBe(2);
    expect(updatedMonth.ricorrentiGenerati).toBe(true);
    expect(updatedMonth.uscite).toHaveLength(3);
    expect(updatedMonth.uscite[0]).toBe(original.uscite[0]);
    expect(updatedMonth.uscite[1]).toMatchObject({
      data: '2030-03-05',
      descrizione: 'Palestra Prova',
      importo: 30,
      tipologia: 'SI',
      catManuale: 'Sport',
      isInvestimento: false,
      recurringId: palestra.id,
    });
    expect(updatedMonth.uscite[2]).toMatchObject({ isInvestimento: true, recurringId: fondo.id });
    expect(original.uscite).toHaveLength(1);
  });

  it('non crea duplicati se la generazione viene ripetuta', () => {
    const items = [recurring(), recurring({ descrizione: 'Telefono Prova' })];
    const first = generateMissingRecurringForMonth(month(2030, 3), items).updatedMonth;
    const second = generateMissingRecurringForMonth(first, items);

    expect(second.addedCount).toBe(0);
    expect(second.updatedMonth.uscite).toEqual(first.uscite);
  });

  it('riconosce una ricorrente già inserita a mano ignorando maiuscole, spazi e refusi noti', () => {
    const m = month(2030, 3, {
      uscite: [expense({ descrizione: '  REVOLOUT   prova ', tipologia: 'SI' })],
    });

    expect(getMissingRecurringForMonth(m, [recurring({ descrizione: 'Revolut Prova' })])).toEqual([]);
  });

  it('riconosce una ricorrente generata anche dopo che la spesa è stata rinominata', () => {
    const item = recurring();
    const m = month(2030, 3, {
      uscite: [expense({ descrizione: 'Altro nome', tipologia: 'SI', recurringId: item.id })],
    });

    expect(getMissingRecurringForMonth(m, [item])).toEqual([]);
  });

  it.each([
    [2030, 2, 31, '2030-02-28'],
    [2032, 2, 31, '2032-02-29'],
    [2030, 4, 31, '2030-04-30'],
    [2030, 12, 31, '2030-12-31'],
    [2030, 1, 0, '2030-01-01'],
  ])('nel mese %i-%i adatta il giorno %i in %s', (year, monthNumber, giornoTipico, expected) => {
    const { updatedMonth } = generateMissingRecurringForMonth(month(year, monthNumber), [
      recurring({ giornoTipico }),
    ]);

    expect(updatedMonth.uscite[0].data).toBe(expected);
  });

  it('scala dal saldo le ricorrenti generate', () => {
    const { updatedMonth } = generateMissingRecurringForMonth(month(2030, 3, { bustaPaga: 200 }), [
      recurring({ importo: 30 }),
      recurring({ descrizione: 'Telefono Prova', importo: 10 }),
    ]);

    expect(computeTimeline(financeState([updatedMonth])).byKey['2030-03']).toMatchObject({
      usciteRicorrenti: 40,
      saldoFinale: 160,
    });
  });

  it('non aggiunge di nuovo una ricorrente generata e poi segnata come ordinaria', () => {
    const item = recurring();
    const generated = generateMissingRecurringForMonth(month(2030, 3), [item]).updatedMonth;
    const edited: MonthData = {
      ...generated,
      uscite: generated.uscite.map((u) => ({ ...u, tipologia: 'ORDINARIA' })),
    };

    expect(getMissingRecurringForMonth(edited, [item])).toEqual([]);
  });

  it('aggiunge una seconda ricorrente con lo stesso nome anche se la prima è già nel mese', () => {
    const first = recurring({ descrizione: 'Assicurazione Prova', importo: 30 });
    const second = recurring({ descrizione: 'Assicurazione Prova', importo: 45 });
    const generated = generateMissingRecurringForMonth(month(2030, 3), [first]).updatedMonth;

    expect(getMissingRecurringForMonth(generated, [first, second])).toEqual([second]);
  });

  it('fa coprire a una voce inserita a mano una sola ricorrente con lo stesso nome', () => {
    const first = recurring({ descrizione: 'Assicurazione Prova' });
    const second = recurring({ descrizione: 'Assicurazione Prova' });
    const m = month(2030, 3, {
      uscite: [expense({ descrizione: 'Assicurazione Prova', tipologia: 'SI' })],
    });

    expect(getMissingRecurringForMonth(m, [first, second])).toEqual([second]);
  });

  it.each([
    ['eliminata', []],
    ['disattivata', [recurring({ id: 'rec-vecchia', attiva: false })]],
  ])('non duplica la voce se la ricorrente originale è stata %s e ricreata', (_stato, old) => {
    const recreated = recurring();
    const m = month(2030, 3, {
      uscite: [
        expense({ descrizione: 'Palestra Prova', tipologia: 'SI', recurringId: 'rec-vecchia' }),
      ],
    });

    expect(getMissingRecurringForMonth(m, [...old, recreated])).toEqual([]);
  });
});

describe('debiti', () => {
  it('somma i debiti aperti e da verificare, escludendo quelli saldati', () => {
    expect(
      computeUnpaidDebtsTotal([
        debt({ importo: 100, stato: 'Aperto' }),
        debt({ importo: 20.5, stato: 'Da verificare' }),
        debt({ importo: 999, stato: 'Saldato' }),
      ])
    ).toBe(120.5);
    expect(computeUnpaidDebtsTotal([])).toBe(0);
  });

  it('sottrae i debiti dalla liquidità netta senza toccare saldo e patrimonio', () => {
    const { byKey, unpaidDebtsTotal } = computeTimeline(
      financeState([month(2030, 1, { bustaPaga: 300 })], {
        debts: [debt({ importo: 350 }), debt({ importo: 80, stato: 'Saldato' })],
      })
    );

    expect(unpaidDebtsTotal).toBe(350);
    expect(byKey['2030-01']).toMatchObject({
      saldoFinale: 300,
      patrimonioTotale: 300,
      liquiditaRealeNetta: -50,
    });
  });

  it('sottrae i debiti una sola volta per mese, senza accumularli nella cascata', () => {
    const { orderedMonths } = computeTimeline(
      financeState([month(2030, 1, { bustaPaga: 300 }), month(2030, 2, { bustaPaga: 100 })], {
        debts: [debt({ importo: 50 })],
      })
    );

    expect(orderedMonths.map((m) => m.liquiditaRealeNetta)).toEqual([250, 350]);
  });

  it('lascia invariata la liquidità netta quando il debito viene saldato con una spesa', () => {
    const open = debt({ importo: 60 });
    const before = computeTimeline(
      financeState([month(2030, 1, { bustaPaga: 300 })], { debts: [open] })
    ).byKey['2030-01'];
    const after = computeTimeline(
      financeState([month(2030, 1, { bustaPaga: 300, uscite: [expense({ importo: 60 })] })], {
        debts: [{ ...open, stato: 'Saldato' }],
      })
    ).byKey['2030-01'];

    expect(before.saldoFinale).toBe(300);
    expect(after.saldoFinale).toBe(240);
    expect(after.liquiditaRealeNetta).toBe(before.liquiditaRealeNetta);
  });
});

describe('openMonth', () => {
  const state = financeState([month(2030, 5), month(2030, 6, { ricorrentiGenerati: true })], {
    recurring: [recurring()],
  });
  const generated = (key: string, from = state) =>
    openMonth(from, key, '2030-05').months[key].uscite.length;

  it('aggiunge le ricorrenti solo al mese corrente e ai futuri, una volta sola', () => {
    expect(generated('2030-04')).toBe(0);
    expect(generated('2030-05')).toBe(1);
    expect(generated('2030-06')).toBe(0);
    expect(generated('2031-01')).toBe(1);
  });

  it('non cambia nulla in un mese passato già registrato', () => {
    expect(openMonth(state, '2030-05', '2030-07')).toBe(state);
  });

  it('rispetta l’impostazione che spegne le ricorrenti automatiche', () => {
    const off = { ...state, settings: { ...state.settings, autoGeneraRicorrenti: false } };
    expect(generated('2031-01', off)).toBe(0);
  });
});
