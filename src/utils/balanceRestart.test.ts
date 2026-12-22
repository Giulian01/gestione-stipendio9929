// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, FinanceState, MonthData } from '../types/finance';
import { createBalanceRestart, salaryMonthToConfirm } from './balanceRestart';
import { computeDailyBudget } from './dailyBudget';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { mergeExcelImport, parseJsonBackup } from './importState';
import { mergeStates } from './stateMerge';

const expense = (id: string, importo: number, data: string | null, extra: Partial<Expense> = {}): Expense => ({
  id, importo, data, descrizione: id, tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false, ...extra,
});
const month = (year: number, m: number, extra: Partial<MonthData> = {}): MonthData => ({
  ...createEmptyMonth(year, m), ...extra,
});
const make = (months: MonthData[], extra: Partial<FinanceState> = {}): FinanceState => ({
  version: 1,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 0, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [],
  months: Object.fromEntries(months.map((m) => [m.monthKey, m])),
  recurring: [], debts: [],
  ...extra,
});
const restart = (state: FinanceState, data: string, saldo: number, bustaInArrivo?: string): FinanceState => ({
  ...state,
  settings: { ...state.settings, ripartenza: createBalanceRestart(state, data, saldo, bustaInArrivo) },
});
const add = (state: FinanceState, key: string, patch: Partial<MonthData>): FinanceState => {
  const [y, m] = key.split('-').map(Number);
  return { ...state, months: { ...state.months, [key]: { ...(state.months[key] ?? month(y, m)), ...patch } } };
};
const addExpense = (state: FinanceState, key: string, item: Expense) =>
  add(state, key, { uscite: [...(state.months[key]?.uscite ?? []), item] });
const saldo = (state: FinanceState, key: string) => computeTimeline(state).byKey[key].saldoFinale;

const base = make([
  month(2030, 11, { bustaPaga: 1000, uscite: [expense('nov', 300, '2030-11-10')] }),
  month(2030, 12, {
    bustaPaga: 1000,
    uscite: [expense('prima', 200, '2030-12-05'), expense('oggi', 40, '2030-12-22'), expense('senza', 10, null)],
  }),
]);

test('il saldo diventa quello scelto e passa ai mesi dopo, lo storico non cambia', () => {
  const next = restart(base, '2030-12-22', 500);
  const before = computeTimeline(base).byKey;
  const after = computeTimeline(add(next, '2031-01', { bustaPaga: 100 })).byKey;
  expect(after['2030-11']).toEqual({ ...before['2030-11'], bustaNelSaldo: 0 });
  expect(after['2030-12']).toMatchObject({
    entrateTotali: 1000, usciteNette: 250, saldoIniziale: 700, rettifica: -950, disponibilita: 750, saldoFinale: 500,
  });
  expect(after['2031-01']).toMatchObject({ saldoIniziale: 500, rettifica: 0, saldoFinale: 600 });
  expect(next.months).toBe(base.months);
});

test('conta solo ciò che viene dopo: per data, e nello stesso giorno se registrato dopo', () => {
  const next = restart(base, '2030-12-22', 500);
  expect(saldo(addExpense(next, '2030-12', expense('sera', 20, '2030-12-22')), '2030-12')).toBe(480);
  expect(saldo(addExpense(next, '2030-12', expense('nuova', 20, null)), '2030-12')).toBe(480);
  expect(saldo(addExpense(next, '2030-12', expense('domani', 20, '2030-12-23')), '2030-12')).toBe(480);
  expect(saldo(addExpense(next, '2030-12', expense('dimenticata', 20, '2030-12-01')), '2030-12')).toBe(500);
  expect(saldo(addExpense(next, '2030-11', expense('vecchia', 20, null)), '2030-12')).toBe(500);
});

test('i movimenti a cavallo di due mesi seguono la loro data', () => {
  // Registrata in dicembre ma pagata a gennaio, dopo la ripartenza
  const late = restart(addExpense(base, '2030-12', expense('g3', 30, '2031-01-03')), '2031-01-01', 500);
  expect(saldo(late, '2031-01')).toBe(470);
  // Registrata in gennaio ma pagata a dicembre, prima della ripartenza
  const early = restart(addExpense(base, '2031-01', expense('d20', 30, '2030-12-20')), '2030-12-22', 500);
  expect(computeTimeline(early).byKey['2031-01']).toMatchObject({ usciteNette: 30, rettifica: 30, saldoFinale: 500 });
});

test('si può ripartire in un mese mai aperto', () => {
  const next = restart(base, '2031-02-10', 500);
  expect(saldo(next, '2031-02')).toBe(500);
  expect(next.months['2031-02']).toBeUndefined();
});

test('chiede della busta attesa, altrimenti di quella già scritta nel mese', () => {
  const waiting = (monthKey: string): FinanceState => ({
    ...base, settings: { ...base.settings, stipendioAtteso: { data: '2030-12-24', monthKey } },
  });
  expect(salaryMonthToConfirm(base, '2030-12-22')).toBe('2030-12');
  expect(salaryMonthToConfirm(waiting('2030-12'), '2031-01-02')).toBe('2030-12');
  expect(salaryMonthToConfirm(waiting('2031-01'), '2030-12-22')).toBe('2030-12');
  expect(salaryMonthToConfirm(base, '2031-01-02')).toBeNull();
});

const daily = (state: FinanceState, today: string, data: string, monthKey: string) =>
  computeDailyBudget(state, computeTimeline(state), { data, monthKey }, today);

test('fino allo stipendio: la busta in arrivo non è spendibile e si aggiunge quando arriva', () => {
  const next = restart(base, '2030-12-22', 500, '2030-12');
  expect(daily(next, '2030-12-22', '2030-12-24', '2030-12')).toMatchObject({
    saldo: 1500, bustaNonArrivata: 1000, disponibile: 500, alGiorno: 250,
  });
  expect(saldo(add(next, '2030-12', { bustaPaga: 1200 }), '2030-12')).toBe(1700);
  // Busta già compresa: resta spendibile
  expect(daily(restart(base, '2030-12-22', 500), '2030-12-22', '2031-01-24', '2031-01').disponibile).toBe(500);
});

test('fino allo stipendio: busta di dicembre in ritardo, ripartenza a gennaio', () => {
  let next = restart(add(base, '2030-12', { bustaPaga: 0 }), '2031-01-02', 500, '2030-12');
  next = addExpense(next, '2031-01', expense('gen', 60, '2031-01-03'));
  expect(daily(next, '2031-01-03', '2031-01-05', '2030-12').disponibile).toBe(440);
  next = add(next, '2030-12', { bustaPaga: 1000 });
  expect(daily(next, '2031-01-03', '2031-01-05', '2030-12')).toMatchObject({ bustaNonArrivata: 1000, disponibile: 440 });
  expect(saldo(next, '2031-01')).toBe(1440);
});

test('fino allo stipendio: le ricorrenti già passate alla ripartenza non si tolgono di nuovo', () => {
  const rec = (id: string, giornoTipico: number) => ({
    id, descrizione: id, importo: 50, giornoTipico, categoria: 'Altro', attiva: true,
  });
  const next = restart({ ...base, recurring: [rec('passata', 5), rec('futura', 28)] }, '2030-12-22', 500);
  expect(daily(next, '2030-12-22', '2031-01-04', '2031-01').ricorrentiMancanti).toBe(50);
});

test('Drive: la ripartenza arriva sull’altro dispositivo insieme alle sue modifiche', () => {
  const local = restart(base, '2030-12-22', 500);
  const remote = addExpense(base, '2030-12', expense('altro telefono', 20, '2030-12-23'));
  for (const [a, b] of [[local, remote], [remote, local]]) {
    const { state, conflicts } = mergeStates(base, a, b);
    expect(conflicts).toBe(0);
    expect(saldo(state, '2030-12')).toBe(480);
  }
  // Togliere la ripartenza vale anche sull'altro dispositivo
  expect(mergeStates(local, base, local).state.settings.ripartenza).toBeUndefined();
  // Due ripartenze diverse: sceglie l'utente, senza mescolarle
  const other = restart(base, '2030-12-20', 900);
  const clash = mergeStates(base, local, other, 'local');
  expect(clash.conflicts).toBe(1);
  expect(clash.state.settings.ripartenza).toEqual(local.settings.ripartenza);
});

test('Drive: una ricorrente dello stesso giorno creata sui due dispositivi resta compresa', () => {
  const withRec = (id: string) =>
    addExpense(base, '2030-12', expense(id, 50, '2030-12-22', { tipologia: 'SI', recurringId: 'r' }));
  const { state } = mergeStates(base, restart(withRec('telefono'), '2030-12-22', 500), withRec('pc'));
  expect(state.months['2030-12'].uscite.filter((u) => u.recurringId)).toHaveLength(1);
  expect(saldo(state, '2030-12')).toBe(500);
});

test('backup e importazione Excel conservano la ripartenza, un backup rovinato viene rifiutato', () => {
  const next = restart(base, '2030-12-22', 500);
  expect(parseJsonBackup(JSON.stringify(next))).toEqual(next);
  expect(saldo(mergeExcelImport(next, base), '2030-12')).toBe(500);
  const broken = { ...next, settings: { ...next.settings, ripartenza: { data: '2030-12-22' } } };
  expect(() => parseJsonBackup(JSON.stringify(broken))).toThrow(/incompleto/);
});
