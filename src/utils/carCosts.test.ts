// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, RecurringItem } from '../types/finance';
import { computeCarCosts } from './carCosts';
import { createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';

let n = 0;
const spesa = (descrizione: string, importo: number, extra: Partial<Expense> = {}): Expense => ({
  id: `e${++n}`, data: null, descrizione, importo, tipologia: 'ORDINARIA', catManuale: 'Altro', isInvestimento: false, ...extra,
});
const make = (uscite: Record<string, Expense[]>, recurring: RecurringItem[] = []): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: false, autoGeneraRicorrenti: false,
  },
  categories: ['Benzina', 'Altro'].map((nome) => ({ id: `cat-${nome}`, nome, descrizione: '', colore: '#000000', icona: 'Tag' })),
  keywordRules: [], recurring, debts: [],
  months: Object.fromEntries(
    Object.entries(uscite).map(([key, list]) => [
      key, { ...createEmptyMonth(Number(key.slice(0, 4)), Number(key.slice(5))), uscite: list },
    ])
  ),
});
const polizza: RecurringItem = {
  id: 'r', descrizione: 'Assicurazione auto', importo: 240, giornoTipico: 1, categoria: 'Altro', attiva: true,
  frequenza: 'annuale', meseInizio: '2030-03',
};

test('media sui mesi chiusi dalla prima spesa, con l’annuale diviso per dodici e contato una volta', () => {
  const state = make(
    {
      '2030-02': [spesa('Cena', 50)],
      '2030-03': [
        spesa('Q8', 60, { catManuale: 'Benzina' }),
        spesa('Assicurazione auto', 240, { tipologia: 'SI', recurringId: 'r' }),
      ],
      '2030-04': [spesa('Tagliando', 100), spesa('Biglietto autobus', 2), spesa('Bollone', 7)],
      '2030-05': [spesa('Benzina', 30)],
    },
    [polizza]
  );
  const report = computeCarCosts(state, '2030-05')!;
  expect(report.monthKeys).toEqual(['2030-03', '2030-04']);
  expect(report.voci.map((v) => [v.group, v.mensile])).toEqual([
    ['manutenzione', 50], ['carburante', 30], ['assicurazione', 20],
  ]);
  expect(report).toMatchObject({ mensile: 100, annuo: 1200, alKm: null, pagati: [300, 100], meseCorrente: 30, assicurazioneFissa: true });

  state.settings.auto = { categorie: [], parole: ['tagliando'], kmAlMese: 500 };
  expect(computeCarCosts(state, '2030-05')).toMatchObject({ mensile: 100, alKm: 0.2, monthKeys: ['2030-04'] });
});

test('solo il mese in corso, oppure niente', () => {
  expect(computeCarCosts(make({ '2030-05': [spesa('Benzina', 30)] }), '2030-05')).toMatchObject({ parziale: true, mensile: 30 });
  expect(computeCarCosts(make({ '2030-05': [spesa('Cena', 30)] }), '2030-05')).toBeNull();
});

test('le impostazioni dell’auto reggono backup ed Excel', () => {
  const state = make({});
  state.settings.auto = { categorie: ['cat-Altro'], parole: ['bollo'], kmAlMese: 700 };
  expect(parseJsonBackup(JSON.stringify(state))).toEqual(state);
  expect(mergeExcelImport(state, make({})).settings.auto).toEqual(state.settings.auto);
  const broken = { ...state, settings: { ...state.settings, auto: { categorie: 'x', parole: [] } } };
  expect(() => parseJsonBackup(JSON.stringify(broken))).toThrow(/incompleto/);
});
