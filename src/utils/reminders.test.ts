// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, RecurringItem } from '../types/finance';
import { createEmptyMonth, generateMissingRecurringForMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';
import { buildReminderPlan, currentReminders, reminderDays } from './reminders';
import { mergeStates } from './stateMerge';

const rec = (patch: Partial<RecurringItem> = {}): RecurringItem => ({
  id: 'r', descrizione: 'Prova', importo: 12, giornoTipico: 10, categoria: 'Altro', attiva: true, ...patch,
});
const make = (recurring: RecurringItem[], settings: Partial<FinanceState['settings']> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 1, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true, ...settings,
  },
  categories: [], keywordRules: [], months: {}, recurring, debts: [],
});
const dates = (state: FinanceState, today: string) => currentReminders(state, today).scadenze.map((d) => d.date);

test('mostra le scadenze dai giorni scelti prima fino al giorno stesso', () => {
  const state = make([rec()]);
  expect(dates(state, '2030-01-06')).toEqual([]);
  expect(dates(state, '2030-01-07')).toEqual(['2030-01-10']);
  expect(dates(state, '2030-01-10')).toEqual(['2030-01-10']);
  expect(dates(state, '2030-01-11')).toEqual([]);
  expect(dates(make([rec()], { promemoriaGiorni: 7 }), '2030-01-03')).toEqual(['2030-01-10']);
});

test('vede le scadenze a cavallo dell’anno e salta quelle in pausa', () => {
  const state = make([rec({ giornoTipico: 1 }), rec({ id: 'p', giornoTipico: 1, attiva: false })]);
  expect(dates(state, '2030-12-30')).toEqual(['2031-01-01']);
});

test('una spesa fissa già registrata in anticipo non viene ricordata, una generata sì', () => {
  const item = rec();
  const state = make([item]);
  const { updatedMonth } = generateMissingRecurringForMonth(createEmptyMonth(2030, 1), [item]);
  state.months['2030-01'] = updatedMonth;
  expect(dates(state, '2030-01-08')).toEqual(['2030-01-10']);

  const withExpense = (patch: Partial<Expense>): FinanceState => ({
    ...state,
    months: { '2030-01': { ...updatedMonth, uscite: [{ ...updatedMonth.uscite[0], ...patch }] } },
  });
  expect(dates(withExpense({ data: '2030-01-07' }), '2030-01-08')).toEqual([]);
  expect(dates(withExpense({ data: '2030-01-07', recurringId: undefined, descrizione: 'prova ' }), '2030-01-08')).toEqual([]);
  // Spostata a mano: vale la nuova data
  expect(dates(withExpense({ data: '2030-01-20' }), '2030-01-18')).toEqual(['2030-01-20']);
});

test('segnala lo stipendio solo dal giorno dopo la data prevista', () => {
  const state = make([], { stipendioAtteso: { data: '2030-01-24', monthKey: '2030-01' } });
  expect(currentReminders(state, '2030-01-24').stipendio).toBeNull();
  expect(currentReminders(state, '2030-01-25').stipendio).toEqual({ monthKey: '2030-01', data: '2030-01-24', giorni: 1 });
  expect(currentReminders(make([]), '2030-01-25').stipendio).toBeNull();
});

test('il piano delle notifiche ha un avviso in anticipo e uno il giorno stesso', () => {
  const plan = buildReminderPlan(make([rec()]), '2030-01-08').filter((p) => p.key.includes('2030-01-10'));
  expect(plan.map(({ from, until, gruppo }) => ({ from, until, gruppo }))).toEqual([
    { from: '2030-01-07', until: '2030-01-09', gruppo: 'scadenze' },
    { from: '2030-01-10', until: '2030-01-10', gruppo: 'scadenze' },
  ]);
  expect(new Set(plan.map((p) => p.key)).size).toBe(2);
});

test('il ritardo dello stipendio si ripete ogni settimana, senza buchi né doppioni', () => {
  const plan = buildReminderPlan(make([], { stipendioAtteso: { data: '2030-01-24', monthKey: '2030-01' } }), '2030-01-20');
  const on = (day: string) => plan.filter((p) => p.from <= day && day <= p.until).map((p) => p.key);
  expect(on('2030-01-24')).toEqual([]);
  expect(on('2030-01-25')).toHaveLength(1);
  expect(on('2030-01-31')).toEqual(on('2030-01-25'));
  expect(on('2030-02-01')).toHaveLength(1);
  expect(on('2030-02-01')).not.toEqual(on('2030-01-25'));
  // Ritardo vecchio: il piano parte comunque da oggi
  expect(
    buildReminderPlan(make([], { stipendioAtteso: { data: '2029-01-24', monthKey: '2029-01' } }), '2030-01-20')
      .some((p) => p.from <= '2030-01-20' && p.until >= '2030-01-20')
  ).toBe(true);
});

test('i giorni di anticipo reggono backup, importazione Excel e sincronizzazione', () => {
  const chosen = make([], { promemoriaGiorni: 7 });
  const plain = make([]);
  expect(reminderDays(plain.settings)).toBe(3);
  expect(reminderDays({ ...plain.settings, promemoriaGiorni: -4 })).toBe(3);
  expect(parseJsonBackup(JSON.stringify(chosen)).settings.promemoriaGiorni).toBe(7);
  expect(mergeExcelImport(chosen, plain).settings.promemoriaGiorni).toBe(7);
  const remote = make([rec()]);
  const merged = mergeStates(plain, chosen, remote);
  expect(merged.conflicts).toBe(0);
  expect(merged.state.settings.promemoriaGiorni).toBe(7);
  expect(merged.state.recurring).toHaveLength(1);
});
