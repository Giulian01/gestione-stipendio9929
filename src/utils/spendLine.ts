import type { FinanceState } from '../types/finance';
import type { DailyBudget } from './dailyBudget';

const DAY = 86_400_000;
/** Giorni passati da mostrare almeno, anche a inizio mese. */
const MIN_PAST_DAYS = 10;

export interface SpendLinePoint {
  data: string;
  /** Ancora da spendere, contando come non fatte le spese dei giorni seguenti. */
  valore: number;
  /** Speso dopo quel giorno e fino a oggi; 0 per i giorni futuri. */
  spesoDaAllora: number;
}

export interface SpendLine {
  punti: SpendLinePoint[];
  oggi: number;
}

const shift = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);

/**
 * Da inizio mese al giorno dello stipendio: com'è sceso il denaro e come arriva a zero spendendo
 * ogni giorno la cifra proposta. Le entrate non hanno sempre una data, quindi il passato conta solo
 * le spese.
 */
export function buildSpendLine(
  state: FinanceState,
  budget: DailyBudget,
  salaryDate: string,
  today: string
): SpendLine {
  const monthStart = `${today.slice(0, 7)}-01`;
  const minStart = shift(today, -MIN_PAST_DAYS);
  const start = monthStart < minStart ? monthStart : minStart;

  const spentOn = new Map<string, number>();
  for (const month of Object.values(state.months)) {
    for (const { data, importo } of month.uscite) {
      if (data && data > start && data <= today) spentOn.set(data, (spentOn.get(data) ?? 0) + importo);
    }
  }

  const past: SpendLinePoint[] = [];
  let spent = 0;
  for (let data = today; data >= start; data = shift(data, -1)) {
    past.unshift({ data, valore: budget.disponibile + spent, spesoDaAllora: spent });
    spent += spentOn.get(data) ?? 0;
  }

  const future: SpendLinePoint[] = [];
  // Con i conti già in rosso non c'è nulla da ripartire: la linea si ferma a oggi
  for (let i = 1; budget.disponibile > 0 && i <= budget.daysLeft; i++) {
    const data = shift(today, i);
    if (data > salaryDate) break;
    future.push({
      data,
      valore: budget.disponibile * (1 - i / budget.daysLeft),
      spesoDaAllora: 0,
    });
  }

  return { punti: [...past, ...future], oggi: past.length - 1 };
}
