import type { BalanceRestart, Expense, ExtraIncome, FinanceState, MonthData } from '../types/finance';

type Movement = Expense | ExtraIncome;

export function restartMonthKey(restart: BalanceRestart): string {
  return restart.data.slice(0, 7);
}

/** Le ricorrenti create su due dispositivi hanno id diversi: le identifica la voce, non l'id. */
function movementRef(monthKey: string, movement: Movement): string {
  return 'recurringId' in movement && movement.recurringId
    ? `${monthKey}/${movement.recurringId}`
    : movement.id;
}

/** Falso se il movimento era già compreso nel saldo inserito alla ripartenza. */
export function isAfterRestart(restart: BalanceRestart, monthKey: string, movement: Movement): boolean {
  if (movement.data && movement.data !== restart.data) return movement.data > restart.data;
  if (!movement.data && monthKey < restartMonthKey(restart)) return false;
  return !restart.movimentiCompresi.includes(movementRef(monthKey, movement));
}

/** La parte della busta paga che si aggiunge al saldo della ripartenza. */
export function salaryAfterRestart(restart: BalanceRestart, month: MonthData): number {
  const start = restartMonthKey(restart);
  if (month.monthKey > start || month.monthKey === restart.bustaInArrivo) return month.bustaPaga;
  return month.monthKey === start ? month.bustaPaga - restart.bustaCompresa : 0;
}

/** Entrate meno uscite del mese, contando solo ciò che viene dopo la ripartenza. */
export function netAfterRestart(restart: BalanceRestart, month: MonthData): number {
  const start = restartMonthKey(restart);
  let net = salaryAfterRestart(restart, month);
  if (month.monthKey > start) net += month.paghetta;
  else if (month.monthKey === start) net += month.paghetta - restart.paghettaCompresa;
  for (const income of month.altreEntrate) {
    if (isAfterRestart(restart, month.monthKey, income)) net += income.importo;
  }
  for (const expense of month.uscite) {
    if (isAfterRestart(restart, month.monthKey, expense)) net -= expense.importo;
  }
  return net;
}

/**
 * Fissa il saldo reale a fine giornata di `data`. Le date dicono da sole cosa viene prima e cosa
 * dopo; dei movimenti di quel giorno o senza data si ricorda quali erano già registrati.
 */
export function createBalanceRestart(
  state: FinanceState,
  data: string,
  saldo: number,
  bustaInArrivo?: string
): BalanceRestart {
  const start = data.slice(0, 7);
  const movimentiCompresi: string[] = [];
  for (const month of Object.values(state.months)) {
    for (const movement of [...month.altreEntrate, ...month.uscite]) {
      const undated = !movement.data && month.monthKey === start;
      if (undated || movement.data === data) {
        movimentiCompresi.push(movementRef(month.monthKey, movement));
      }
    }
  }
  const month = state.months[start];
  return {
    data,
    saldo,
    movimentiCompresi,
    bustaCompresa: bustaInArrivo === start ? 0 : (month?.bustaPaga ?? 0),
    paghettaCompresa: month?.paghetta ?? 0,
    ...(bustaInArrivo && { bustaInArrivo }),
  };
}

/** Mese della busta paga di cui va chiesto se è già compresa nel saldo; null se non c'è dubbio. */
export function salaryMonthToConfirm(state: FinanceState, data: string): string | null {
  const start = data.slice(0, 7);
  const expected = state.settings.stipendioAtteso?.monthKey;
  if (expected && expected <= start) return expected;
  return state.months[start]?.bustaPaga ? start : null;
}
