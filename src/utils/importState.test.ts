// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { DebtItem, Expense, FinanceState, MonthData, RecurringItem } from '../types/finance';
import { createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';

const expense = (id: string, extra: Partial<Expense> = {}): Expense => ({
  id, importo: 10, data: null, descrizione: id, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false, ...extra,
});
const month = (year: number, m: number, uscite: Expense[] = []): MonthData => ({ ...createEmptyMonth(year, m), uscite });
const rec = (id: string, descrizione: string): RecurringItem => ({
  id, descrizione, importo: 5, giornoTipico: 1, categoria: 'Altro', attiva: true,
});
const debt = (id: string, voce: string): DebtItem => ({ id, voce, importo: 1, stato: 'Aperto', note: '', data: null });
const make = (months: MonthData[], extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2026, tassoAnnuoPercent: 1, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [],
  keywordRules: [],
  months: Object.fromEntries(months.map((m) => [m.monthKey, m])),
  recurring: [],
  debts: [],
  ...extra,
});

test('importare l’Excel conserva i mesi che il file non contiene', () => {
  const current = make([month(2026, 12, [expense('vecchia')]), month(2027, 1, [expense('nuova')])]);
  const merged = mergeExcelImport(current, make([month(2026, 12, [expense('excel')])]));
  expect(merged.months['2026-12'].uscite.map((u) => u.id)).toEqual(['excel']);
  expect(merged.months['2027-01'].uscite.map((u) => u.id)).toEqual(['nuova']);
});

test('le voci aggiunte nell’app restano, quelle già nel file non si duplicano', () => {
  const current = make([month(2027, 1, [expense('x', { recurringId: 'rec-palestra-9' })])], {
    recurring: [rec('rec-tel-0', 'Telefono rinominato'), rec('rec-palestra-9', 'Palestra'), rec('mia', 'Musica')],
    debts: [debt('deb-0', 'Prestito'), debt('mio', 'Bici')],
    keywordRules: [{ id: 'k1', keyword: 'bar', categoria: 'Mia' }],
    categories: [{ id: 'c', nome: 'Mia', descrizione: '', colore: '#000', icona: 'Tag' }],
  });
  const merged = mergeExcelImport(
    current,
    make([month(2026, 12)], {
      recurring: [rec('rec-tel-0', 'Telefono'), rec('rec-palestra-1', 'palestra')],
      debts: [debt('deb-0', 'Prestito')],
    })
  );
  expect(merged.recurring.map((r) => r.id)).toEqual(['rec-tel-0', 'rec-palestra-1', 'mia']);
  expect(merged.months['2027-01'].uscite[0].recurringId).toBe('rec-palestra-1');
  expect(merged.debts.map((d) => d.voce)).toEqual(['Prestito', 'Bici']);
  expect(merged.categories.map((c) => c.nome)).toEqual(['Mia']);
  expect(merged.keywordRules.map((r) => r.keyword)).toEqual(['bar']);
});

test('il saldo iniziale segue il primo mese', () => {
  const withSaldo = (state: FinanceState, saldo: number): FinanceState => ({
    ...state,
    settings: { ...state.settings, saldoInizialePrimoMese: saldo },
  });
  const file = withSaldo(make([month(2026, 6)]), 50);
  const saldo = (state: FinanceState) => state.settings.saldoInizialePrimoMese;
  expect(saldo(mergeExcelImport(withSaldo(make([month(2026, 5)]), 80), file))).toBe(80);
  expect(saldo(mergeExcelImport(withSaldo(make([month(2027, 1)]), 80), file))).toBe(50);
});

test('un backup completo viene letto, uno incompleto rifiutato', () => {
  const state = make([month(2026, 1, [expense('a')])]);
  expect(parseJsonBackup(JSON.stringify(state))).toEqual(state);
  for (const field of ['debts', 'recurring', 'categories', 'keywordRules', 'months', 'settings']) {
    expect(() => parseJsonBackup(JSON.stringify({ ...state, [field]: undefined }))).toThrow(/incompleto/);
  }
  expect(() => parseJsonBackup('{')).toThrow(/leggibile/);
  expect(() => parseJsonBackup('{"months":{"2026-01":{}}}')).toThrow(/incompleto/);
});

test('importare l’Excel conserva budget e frequenza impostati nell’app', () => {
  const casa = { id: 'c', nome: 'Casa', descrizione: '', colore: '#000', icona: 'Tag' };
  const current = make([], {
    categories: [{ ...casa, budgetMensile: 80 }],
    recurring: [{ ...rec('rec-bollo-3', 'Bollo'), frequenza: 'annuale', meseInizio: '2026-03' }],
  });
  const merged = mergeExcelImport(current, make([], { categories: [casa], recurring: [rec('rec-bollo-0', 'Bollo')] }));
  expect(merged.categories[0].budgetMensile).toBe(80);
  expect(merged.recurring).toHaveLength(1);
  expect(merged.recurring[0]).toMatchObject({ id: 'rec-bollo-0', frequenza: 'annuale', meseInizio: '2026-03' });
});
