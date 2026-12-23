// Dati inventati: non inserire qui dati personali reali.
import { expect, test } from 'vitest';
import type { Expense, ExtraIncome, FinanceState, MonthData, RecurringItem } from '../types/finance';
import watchSync from '../../watch/core/src/test/resources/sync.json';
import { createBalanceRestart } from './balanceRestart';
import { coloreCuriosita, scegliCuriosita, tutteLeCuriosita } from './curiosita';
import { computeDailyBudget, nextMonthKey } from './dailyBudget';
import { computeTimeline, createEmptyMonth, makeMonthKey } from './financeEngine';
import { formatCurrency } from './formatters';
import { getFrequentExpenses } from './frequentExpenses';
import { addMonths } from './recurrence';
import { mergeStates } from './stateMerge';

/** Generatore ripetibile, così il file per l'orologio cambia solo se cambiano i calcoli. */
function createRandom(seed: number) {
  let s = seed;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    int,
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)],
    money: (min: number, max: number) => int(min * 100, max * 100) / 100,
  };
}

const NAMES = ['Bar', 'bar ', 'Supermercato', 'Benzina  IP', 'Palestra', 'Cinema', 'PAC mensile', 'Più libri', ''];
const CATEGORIES = ['Cibo', 'Auto', 'Svago', 'Investimenti', 'Altro'];

/** Con `late` si aspetta il mese prossimo la busta di questo mese, come per gli stipendi in ritardo. */
function randomCase(seed: number, late = false) {
  const r = createRandom(seed);
  const day = (key: string) => `${key}-${String(r.int(1, 28)).padStart(2, '0')}`;
  const recurring: RecurringItem[] = Array.from({ length: r.int(0, 5) }, (_, i) => ({
    id: `r${i}`,
    descrizione: r.pick(NAMES.slice(0, 7)),
    importo: r.money(5, 80),
    giornoTipico: r.pick([0, 1, 5, 15, 28, 31]),
    categoria: r.pick(CATEGORIES),
    attiva: r.chance(0.8),
    ...(r.chance(0.5) && {
      frequenza: r.pick(['mensile', 'trimestrale', 'annuale'] as const),
      meseInizio: makeMonthKey(r.int(2029, 2030), r.int(1, 12)),
    }),
    ...(r.chance(0.2) && { meseFine: makeMonthKey(2030, r.int(6, 12)) }),
  }));

  const months: Record<string, MonthData> = {};
  const first = r.int(1, 9);
  for (let i = first; i <= first + r.int(0, 8); i++) {
    if (r.chance(0.1)) continue;
    const year = i > 12 ? 2031 : 2030;
    const month = i > 12 ? i - 12 : i;
    const key = makeMonthKey(year, month);
    // Alcuni movimenti sono datati nel mese dopo quello di competenza
    const date = () => (r.chance(0.15) ? null : day(r.chance(0.2) ? makeMonthKey(year, Math.min(12, month + 1)) : key));
    months[key] = {
      ...createEmptyMonth(year, month),
      bustaPaga: r.chance(0.8) ? r.money(900, 2500) : 0,
      paghetta: r.chance(0.3) ? r.money(10, 100) : 0,
      altreEntrate: Array.from({ length: r.int(0, 2) }, (_, n): ExtraIncome => ({
        id: `i-${key}-${n}`, data: date(), descrizione: 'Rimborso', importo: r.money(1, 90),
      })),
      uscite: Array.from({ length: r.int(0, 14) }, (_, n): Expense => {
        const fromRule = recurring.length > 0 && r.chance(0.15) ? r.pick(recurring) : null;
        return {
          id: `e-${key}-${n}`,
          data: date(),
          descrizione: fromRule?.descrizione ?? r.pick(NAMES),
          importo: r.chance(0.05) ? -r.money(1, 30) : r.pick([1.2, 1.2, r.money(1, 120)]),
          tipologia: fromRule ? 'SI' : r.pick(['ORDINARIA', 'ORDINARIA', 'SI', 'X'] as const),
          catManuale: r.chance(0.3) ? r.pick(CATEGORIES) : null,
          isInvestimento: r.chance(0.05),
          ...(fromRule && r.chance(0.7) && { recurringId: fromRule.id }),
        };
      }),
    };
  }

  const state: FinanceState = {
    version: 1,
    settings: {
      annoLavoro: 2030, tassoAnnuoPercent: 3, sogliaSpeseRilevanti: 25,
      saldoInizialePrimoMese: r.money(-100, 900),
      mostraLiquiditaNetta: r.chance(0.5), autoGeneraRicorrenti: true,
    },
    categories: CATEGORIES.map((nome) => ({ id: nome, nome, descrizione: '', colore: '#000000', icona: 'Tag' })),
    keywordRules: [
      { id: 'k1', keyword: 'BAR', categoria: 'Svago' },
      { id: 'k2', keyword: 'benzina', categoria: 'Auto' },
      { id: 'k3', keyword: 'pac', categoria: 'Investimenti' },
    ],
    months,
    recurring,
    debts: Array.from({ length: r.int(0, 3) }, (_, i) => ({
      id: `d${i}`, voce: 'Prestito', importo: r.money(20, 400), note: '', data: null,
      stato: r.pick(['Aperto', 'Da verificare', 'Saldato'] as const),
      ...(r.chance(0.5) && {
        pagamenti: Array.from({ length: r.int(0, 3) }, (_, n) => ({ id: `p${i}${n}`, data: '2030-05-01', importo: r.money(1, 90) })),
      }),
    })),
    ...(r.chance(0.5) && {
      goals: Array.from({ length: r.int(1, 2) }, (_, i) => ({
        id: `g${i}`, nome: 'Vacanza', obiettivo: 500,
        versamenti: Array.from({ length: r.int(0, 3) }, (_, n) => ({ id: `v${i}${n}`, data: '2030-05-02', importo: r.money(-40, 90) })),
      })),
    }),
  };

  const today = day(makeMonthKey(2030, r.int(first, 12)));
  if (r.chance(0.6)) {
    const restartDay = r.chance(0.3) ? today : day(makeMonthKey(2030, r.int(first, 12)));
    state.settings.ripartenza = createBalanceRestart(
      state, restartDay, r.money(0, 2000), r.chance(0.4) ? restartDay.slice(0, 7) : undefined
    );
    // Una spesa registrata dopo la ripartenza, lo stesso giorno
    const key = restartDay.slice(0, 7);
    if (months[key]) {
      months[key].uscite.push({
        id: `dopo-${key}`, data: restartDay, descrizione: 'Cinema', importo: 9.5,
        tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false,
      });
    }
  }
  const month = Number(today.slice(5, 7));
  const salaryMonth = makeMonthKey(2030, Math.max(1, Math.min(12, month + r.int(-1, 1))));
  const expected = late
    ? { data: day(nextMonthKey(today.slice(0, 7))), monthKey: today.slice(0, 7) }
    : { data: day(r.chance(0.2) ? today.slice(0, 7) : salaryMonth), monthKey: salaryMonth };
  if (late || r.chance(0.8)) state.settings.stipendioAtteso = expected;

  const timeline = computeTimeline(state);
  const latest = timeline.orderedMonths.at(-1)?.saldoFinale ?? state.settings.saldoInizialePrimoMese;
  return {
    today,
    state,
    expected: {
      months: timeline.orderedMonths.map(({ monthKey, usciteNette, bustaNelSaldo, saldoFinale, byCategory }) => ({
        monthKey, usciteNette, bustaNelSaldo, saldoFinale, byCategory,
      })),
      saldoHome: state.settings.mostraLiquiditaNetta ? latest - timeline.unpaidDebtsTotal : latest,
      budget: state.settings.stipendioAtteso ? computeDailyBudget(state, timeline, expected, today) : null,
      frequenti: getFrequentExpenses(state, today.slice(0, 7)),
    },
  };
}

test("i calcoli dell'orologio partono dagli stessi risultati della PWA", async () => {
  const cases = Array.from({ length: 60 }, (_, i) => randomCase(i + 1));
  for (let seed = 61; seed <= 100; seed++) cases.push(randomCase(seed, true));
  // Se cambia, aggiorna con `npx vitest run -u` e adegua watch/core/.../Engine.kt
  await expect(JSON.stringify(cases) + '\n').toMatchFileSnapshot(
    '../../watch/core/src/test/resources/parity.json'
  );
});

/** Come Home: mese in corso e mese prima. */
function curiosityCase(seed: number) {
  const r = createRandom(seed);
  const today = `2030-${String(r.int(1, 12)).padStart(2, '0')}-${String(r.int(1, 28)).padStart(2, '0')}`;
  const month = today.slice(0, 7);
  const keywordRules = [
    { id: 'k1', keyword: 'BAR', categoria: 'Svago' },
    { id: 'k2', keyword: 'pac', categoria: 'Investimenti' },
  ];
  const names = [...NAMES, 'Farmacia', 'Caffè', 'CAFFÈ', 'Noleggio 😀'];
  const months: Record<string, MonthData> = {};
  for (const key of [month, addMonths(month, -1), addMonths(month, -2)]) {
    if (r.chance(0.1)) continue;
    months[key] = {
      ...createEmptyMonth(Number(key.slice(0, 4)), Number(key.slice(5))),
      uscite: Array.from({ length: r.int(0, 12) }, (_, n): Expense => ({
        id: `e-${key}-${n}`,
        data: r.chance(0.15) ? null : `${key}-${String(r.int(1, 28)).padStart(2, '0')}`,
        descrizione: r.pick(names),
        importo: r.chance(0.05) ? -r.money(1, 30) : r.pick([r.money(1, 60), r.int(5, 40), r.money(100, 2500)]),
        tipologia: 'ORDINARIA',
        catManuale: r.chance(0.6) ? r.pick([...CATEGORIES, 'Salute', 'Università']) : null,
        isInvestimento: r.chance(0.05),
      })),
    };
  }
  const state = { settings: {}, months, keywordRules } as unknown as FinanceState;
  const pool = tutteLeCuriosita(state, [month, addMonths(month, -1)], today);
  const scelta = scegliCuriosita(pool, today, 'home');
  return {
    today,
    state,
    expected: {
      quante: pool.length,
      saltandoTre: scegliCuriosita(pool, today, 'home', 3)?.id ?? null,
      scelta: scelta && {
        id: scelta.id, icon: scelta.icon, colore: coloreCuriosita(scelta.id), testo: scelta.testo,
        // Lo spazio unificatore di Intl non conta
        spesa: `${formatCurrency(scelta.importo)} ${scelta.dove}.`.replace(/\u00a0/g, ' '),
      },
    },
  };
}

test('il widget Android mostra la stessa curiosità della Home', async () => {
  const cases = Array.from({ length: 200 }, (_, i) => curiosityCase(i + 1));
  // Se cambia, aggiorna con `npx vitest run -u` e adegua watch/core/.../Curiosita.kt
  await expect(JSON.stringify(cases) + '\n').toMatchFileSnapshot(
    '../../watch/core/src/test/resources/curiosita.json'
  );
});

test("una spesa aggiunta dall'orologio si unisce senza conflitti alle modifiche del telefono", () => {
  const base = watchSync.remote.state as unknown as FinanceState;
  const fromWatch = watchSync.uploaded.state as unknown as FinanceState;
  const phone: FinanceState = structuredClone(base);
  phone.months['2030-11'].uscite.push({
    id: 'telefono', data: '2030-11-20', descrizione: 'Cinema', importo: 9,
    tipologia: 'ORDINARIA', catManuale: null, isInvestimento: false,
  });
  phone.months['2030-12'] = { ...createEmptyMonth(2030, 12), paghetta: 20, ricorrentiGenerati: true };

  const { state, conflicts } = mergeStates(base, phone, fromWatch);
  expect(conflicts).toBe(0);
  expect(state.months['2030-11'].uscite.map((u) => u.id)).toContain('telefono');
  expect(state.months['2030-12']).toMatchObject({ paghetta: 20, ricorrentiGenerati: true });
  expect(state.months['2030-12'].uscite).toEqual(fromWatch.months['2030-12'].uscite);
  expect(watchSync.uploaded.history[0]).toBe(watchSync.remote.revision);
});
