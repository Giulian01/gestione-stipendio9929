// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, RecurringItem } from '../types/finance';
import { createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';
import { mergeStates } from './stateMerge';
import { computeSubscriptions, isSubscription, subscriptionChoice } from './subscriptions';

const TODAY = '2030-06-20';
const CAT = 'Abbonamenti & Utenze';

const rec = (patch: Partial<RecurringItem> = {}): RecurringItem => ({
  id: 'r', descrizione: 'Musica', importo: 10, giornoTipico: 5, categoria: CAT, attiva: true, ...patch,
});
/** Pagamenti [data, importo, altro]; senza altro sono collegati alla ricorrente "r". */
type Paid = [string, number, Partial<Expense>?];
const make = (recurring: RecurringItem[], paid: Paid[] = []): FinanceState => {
  const months: FinanceState['months'] = {};
  paid.forEach(([data, importo, patch], i) => {
    const key = data.slice(0, 7);
    const [year, month] = key.split('-').map(Number);
    months[key] ??= createEmptyMonth(year, month);
    months[key].uscite.push({
      id: `e${i}`, data, descrizione: 'Musica', importo, tipologia: 'SI', catManuale: CAT, isInvestimento: false,
      ...(patch ?? { recurringId: 'r' }),
    });
  });
  return {
    version: 1,
    settings: {
      annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 0, saldoInizialePrimoMese: 0,
      mostraLiquiditaNetta: false, autoGeneraRicorrenti: false,
    },
    categories: [], keywordRules: [], months, recurring, debts: [],
  };
};
const first = (recurring: Partial<RecurringItem>, paid: Paid[]) =>
  computeSubscriptions(make([rec(recurring)], paid), TODAY).items[0];

test('decide la categoria, finché non sceglie l’utente', () => {
  expect(isSubscription(rec())).toBe(true);
  expect(isSubscription(rec({ categoria: 'Trasporti' }))).toBe(false);
  expect(isSubscription(rec({ abbonamento: false }))).toBe(false);
  expect(isSubscription(rec({ categoria: 'Salute', abbonamento: true }))).toBe(true);
  expect(subscriptionChoice(true, CAT)).toBeUndefined();
  expect(subscriptionChoice(false, CAT)).toBe(false);
  expect(subscriptionChoice(true, 'Salute')).toBe(true);
});

test('somma il costo di un anno secondo la frequenza', () => {
  const report = computeSubscriptions(
    make([
      rec({ id: 'a' }),
      rec({ id: 'b', importo: 30, frequenza: 'trimestrale', meseInizio: '2030-02' }),
      rec({ id: 'c', importo: 50, frequenza: 'annuale', meseInizio: '2029-03' }),
      rec({ id: 'd', attiva: false }),
      rec({ id: 'e', meseFine: '2030-05' }),
      rec({ id: 'f', meseFine: '2030-07' }),
      rec({ id: 'g', importo: 500, categoria: 'Casa' }),
      rec({ id: 'h', importo: 1, meseInizio: '2030-07' }),
    ]),
    TODAY
  );
  expect(report.items.map((i) => [i.rec.id, i.annuo])).toEqual([
    ['a', 120], ['b', 120], ['c', 50], ['f', 20], ['h', 12], ['d', 0], ['e', 0],
  ]);
  expect(report.annuo).toBe(322);
});

test('segnala un aumento già pagato', () => {
  const { aumento, pagatoDiverso } = first({ importo: 12 }, [['2030-03-05', 10], ['2030-04-05', 10], ['2030-05-05', 12], ['2030-06-05', 12]]);
  expect(aumento).toEqual({ da: 10, a: 12, dal: '2030-05-05', inUnAnno: 24 });
  expect(pagatoDiverso).toBeNull();
});

test('segnala un prezzo nuovo non ancora pagato', () => {
  const { aumento, pagatoDiverso } = first({ importo: 12 }, [['2030-05-05', 10], ['2030-06-05', 10]]);
  expect(aumento).toMatchObject({ da: 10, a: 12, dal: null });
  expect(pagatoDiverso).toBeNull();
});

test('un pagamento diverso va confermato prima di contarlo come aumento', () => {
  const higher = first({}, [['2030-05-05', 10], ['2030-06-05', 20]]);
  expect(higher).toMatchObject({ annuo: 120, aumento: null, pagatoDiverso: 20 });
  expect(first({}, [['2030-05-05', 20], ['2030-06-05', 10]]).pagatoDiverso).toBeNull();
  expect(first({}, [['2030-05-05', 10], ['2030-06-05', 8]]).pagatoDiverso).toBe(8);
});

test('ignora arrotondamenti, ribassi e aumenti più vecchi di un anno', () => {
  expect(first({}, [['2030-05-05', 9.99]])).toMatchObject({ aumento: null, pagatoDiverso: null });
  expect(first({}, [['2030-05-05', 12], ['2030-06-05', 10]]).aumento).toBeNull();
  expect(first({}, [['2028-05-05', 8], ['2029-05-05', 10], ['2030-06-05', 10]]).aumento).toBeNull();
});

test('confronta un abbonamento annuale con il pagamento dell’anno prima', () => {
  const { aumento } = first({ importo: 60, frequenza: 'annuale', meseInizio: '2029-05' }, [['2029-05-05', 50], ['2030-05-05', 60]]);
  expect(aumento).toEqual({ da: 50, a: 60, dal: '2030-05-05', inUnAnno: 10 });
});

test('collega i pagamenti per nome solo quando non è ambiguo e conta l’ultimo anno fino a oggi', () => {
  const paid: Paid[] = [
    ['2029-06-05', 10], ['2030-04-05', 10], ['2030-05-05', 10, {}], ['2030-05-06', 10, { recurringId: 'eliminata' }],
    ['2030-05-07', -10], ['2030-06-25', 10],
  ];
  expect(computeSubscriptions(make([rec()], paid), TODAY)).toMatchObject({ pagato: 30, pagatoDal: '2030-04' });
  expect(computeSubscriptions(make([rec(), rec({ id: 'altra' })], paid), TODAY).pagato).toBe(10);
});

test('propone gli abbonamenti pagati a mano e non ancora tra le spese fisse', () => {
  const video = { descrizione: 'Video', tipologia: 'ORDINARIA' as const };
  const other = { ...video, descrizione: 'Pranzo', catManuale: 'Cibo' };
  const suggestions = (paid: Paid[], recurring: RecurringItem[] = []) =>
    computeSubscriptions(make(recurring, paid), TODAY).suggerimenti;
  const paid: Paid[] = [
    ['2030-05-12', 8, video], ['2030-06-12', 9, video], ['2030-05-01', 9, other], ['2030-06-01', 9, other],
  ];
  expect(suggestions(paid)).toEqual([
    { descrizione: 'Video', importo: 9, giornoTipico: 12, categoria: CAT, meseInizio: '2030-07' },
  ]);
  expect(suggestions(paid, [rec({ descrizione: 'video' })])).toEqual([]);
  expect(suggestions([['2030-06-01', 8, video], ['2030-06-12', 8, video]])).toEqual([]);
  expect(suggestions([['2030-03-12', 8, video], ['2030-04-12', 8, video]])).toEqual([]);
});

test('la scelta resta con backup, Excel e Drive', () => {
  const base = make([rec()]);
  const chosen = make([rec({ abbonamento: false })]);
  expect(parseJsonBackup(JSON.stringify(chosen))).toEqual(chosen);
  expect(mergeExcelImport(chosen, make([rec({ id: 'excel' })])).recurring[0]).toMatchObject({ id: 'excel', abbonamento: false });
  const merged = mergeStates(base, chosen, make([rec({ importo: 12 })]));
  expect(merged.state.recurring[0]).toMatchObject({ importo: 12, abbonamento: false });
  expect(merged.conflicts).toBe(0);
});
