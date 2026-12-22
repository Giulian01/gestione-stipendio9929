// Dati inventati: non inserire qui dati personali reali.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { FinanceState } from '../types/finance';
import { readSafetyCopies, saveSafetyCopy } from './safetyCopies';

const make = (version: number): FinanceState => ({
  version,
  settings: {
    annoLavoro: 2030, tassoAnnuoPercent: 1, sogliaSpeseRilevanti: 25, saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true, autoGeneraRicorrenti: true,
  },
  categories: [], keywordRules: [], months: {}, recurring: [], debts: [],
});
const versions = () => readSafetyCopies().map((c) => c.state.version);

let maxLength = Infinity;
beforeEach(() => {
  const store = new Map<string, string>();
  maxLength = Infinity;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > maxLength) throw new Error('QuotaExceededError');
      store.set(key, value);
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

test('conserva le cinque copie più recenti, senza doppioni', () => {
  for (const v of [1, 2, 3, 4, 5, 6, 6]) expect(saveSafetyCopy(make(v), 'prova')).toBe(true);
  expect(versions()).toEqual([6, 5, 4, 3, 2]);
});

test('se manca spazio sacrifica le più vecchie, e avvisa se non riesce', () => {
  saveSafetyCopy(make(1), 'prova');
  saveSafetyCopy(make(2), 'prova');
  maxLength = JSON.stringify(readSafetyCopies()).length;
  expect(saveSafetyCopy(make(3), 'prova')).toBe(true);
  expect(versions()).toEqual([3, 2]);
  maxLength = 10;
  expect(saveSafetyCopy(make(4), 'prova')).toBe(false);
  expect(versions()).toEqual([3, 2]);
});
