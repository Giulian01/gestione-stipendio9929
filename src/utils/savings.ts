import type { ExtraIncome, FinanceState, GoalDeposit, SavingsState } from '../types/finance';

/** Ritenuta italiana sugli interessi dei conti. */
export const SAVINGS_TAX_PERCENT = 26;

const DAY_MS = 86_400_000;
const NET = 1 - SAVINGS_TAX_PERCENT / 100;
// `|| 0` evita lo zero negativo, che si leggerebbe "-0,00 €"
const round = (value: number) => Math.round(value * 100) / 100 || 0;

/** Tasso annuo in vigore quel giorno; prima del primo tasso inserito vale il primo. */
export function savingsRateOn(savings: SavingsState, date: string): number {
  const sorted = [...savings.tassi].sort((a, b) => a.dal.localeCompare(b.dal));
  return (sorted.filter((t) => t.dal <= date).at(-1) ?? sorted[0])?.percent ?? 0;
}

export interface SavingsBalance {
  /** Versamenti meno prelievi, più gli interessi netti maturati. */
  saldo: number;
  interessiNetti: number;
}

/**
 * Risparmi alla data indicata. Gli interessi maturano sul saldo di fine giornata e si vedono dal
 * giorno dopo; si sommano ogni giorno al netto delle tasse e senza arrotondare.
 */
export function savingsAt(savings: SavingsState | undefined, date: string): SavingsBalance {
  const movements = (savings?.movimenti ?? [])
    .filter((m) => m.data <= date)
    .sort((a, b) => a.data.localeCompare(b.data));
  if (!savings || movements.length === 0) return { saldo: 0, interessiNetti: 0 };

  let saldo = 0;
  let interessi = 0;
  let next = 0;
  const end = Date.parse(date);
  for (let day = Date.parse(movements[0].data); day <= end; day += DAY_MS) {
    const iso = new Date(day).toISOString().slice(0, 10);
    while (movements[next]?.data === iso) saldo += movements[next++].importo;
    if (day === end) break;
    const earned = Math.max(0, saldo) * (savingsRateOn(savings, iso) / 100 / 365) * NET;
    saldo += earned;
    interessi += earned;
  }
  return { saldo: round(saldo), interessiNetti: round(interessi) };
}

export interface SavingsYield {
  giorno: number;
  mese: number;
  anno: number;
}

/** Quanto rende, lordo e netto, se saldo e tasso restano questi. */
export function savingsYield(saldo: number, percent: number): { lordo: SavingsYield; netto: SavingsYield } {
  const anno = (Math.max(0, saldo) * percent) / 100;
  const lordo = { giorno: anno / 365, mese: anno / 12, anno };
  return { lordo, netto: { giorno: lordo.giorno * NET, mese: lordo.mese * NET, anno: anno * NET } };
}

const EMPTY: SavingsState = { tassi: [], movimenti: [] };

/** Il nuovo tasso vale da quel giorno in poi: gli interessi già maturati prima non cambiano. */
export function setSavingsRate(state: FinanceState, percent: number, dal: string): FinanceState {
  const savings = state.savings ?? EMPTY;
  const tassi = [
    ...savings.tassi.filter((t) => t.dal < dal),
    { id: `tasso-${dal}`, dal, percent },
  ];
  return { ...state, savings: { ...savings, tassi } };
}

/**
 * Aggiunge un versamento, o un prelievo se negativo. Con `conto` cambia anche il saldo del conto,
 * con una voce segnata `risparmio` che non è un'entrata né una spesa; quel mese deve esistere.
 */
export function addSavingsMovement(state: FinanceState, movement: GoalDeposit, conto: boolean): FinanceState {
  const savings = state.savings ?? EMPTY;
  const next = { ...state, savings: { ...savings, movimenti: [...savings.movimenti, movement] } };
  if (!conto) return next;
  const key = movement.data.slice(0, 7);
  const month = state.months[key];
  const transfer: ExtraIncome = {
    id: movement.id,
    data: movement.data,
    descrizione: movement.importo > 0 ? 'Versati nei risparmi' : 'Ripresi dai risparmi',
    importo: -movement.importo,
    risparmio: true,
  };
  return {
    ...next,
    months: { ...state.months, [key]: { ...month, altreEntrate: [...month.altreEntrate, transfer] } },
  };
}

/** Vero se il movimento ha cambiato anche il saldo del conto. */
export function isFromAccount(state: FinanceState, movement: GoalDeposit): boolean {
  return Boolean(
    state.months[movement.data.slice(0, 7)]?.altreEntrate.some((i) => i.id === movement.id)
  );
}

export function removeSavingsMovement(state: FinanceState, movement: GoalDeposit): FinanceState {
  if (!state.savings) return state;
  const key = movement.data.slice(0, 7);
  const month = state.months[key];
  return {
    ...state,
    savings: {
      ...state.savings,
      movimenti: state.savings.movimenti.filter((m) => m.id !== movement.id),
    },
    months: month
      ? {
          ...state.months,
          [key]: { ...month, altreEntrate: month.altreEntrate.filter((i) => i.id !== movement.id) },
        }
      : state.months,
  };
}
