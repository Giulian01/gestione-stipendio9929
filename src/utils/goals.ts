import type { GoalItem } from '../types/finance';

const round = (value: number) => Math.round(value * 100) / 100;
const monthIndex = (monthKey: string) => Number(monthKey.slice(0, 4)) * 12 + Number(monthKey.slice(5, 7));

export function savedAmount(goal: GoalItem): number {
  return round(goal.versamenti.reduce((sum, v) => sum + v.importo, 0));
}

/** Denaro già messo da parte: è ancora sul conto, ma non va considerato spendibile. */
export function totalSetAside(goals: GoalItem[] | undefined): number {
  return round((goals ?? []).reduce((sum, g) => sum + Math.max(0, savedAmount(g)), 0));
}

export interface GoalProgress {
  saved: number;
  missing: number;
  /** Quota mensile, questo mese compreso, per rispettare la scadenza. */
  perMonth: number | null;
  /** Parte della quota di questo mese non ancora messa da parte. */
  dueNow: number;
  /** Vero se la scadenza è passata e l'obiettivo non è raggiunto. */
  late: boolean;
  /** Mesi ancora necessari al ritmo tenuto finora; null se non c'è ancora un ritmo. */
  monthsAtPace: number | null;
}

/** `monthKey` è il mese di oggi (YYYY-MM). */
export function goalProgress(goal: GoalItem, monthKey: string): GoalProgress {
  const saved = savedAmount(goal);
  const missing = Math.max(0, round(goal.obiettivo - saved));
  const now = monthIndex(monthKey);
  const monthsToDeadline = goal.scadenza ? monthIndex(goal.scadenza) - now + 1 : null;
  const late = missing > 0 && monthsToDeadline !== null && monthsToDeadline <= 0;

  const firstMonth = goal.versamenti.map((v) => v.data).sort()[0];
  const elapsed = firstMonth ? Math.max(1, now - monthIndex(firstMonth) + 1) : 0;
  const pace = elapsed > 0 ? saved / elapsed : 0;

  // Quanto già versato questo mese copre la quota di questo mese, non quelle dei successivi
  const thisMonth = Math.max(
    0,
    round(
      goal.versamenti
        .filter((v) => v.data.startsWith(monthKey))
        .reduce((sum, v) => sum + v.importo, 0)
    )
  );
  // Arrotondato per eccesso al centesimo, così la somma arriva all'obiettivo
  const perMonth =
    missing > 0 && monthsToDeadline !== null && monthsToDeadline > 0
      ? Math.ceil(round(((missing + thisMonth) / monthsToDeadline) * 100)) / 100
      : null;

  return {
    saved,
    missing,
    perMonth,
    dueNow: perMonth === null ? 0 : Math.min(missing, Math.max(0, round(perMonth - thisMonth))),
    late,
    monthsAtPace: missing > 0 && pace > 0 ? Math.ceil(round(missing / pace)) : null,
  };
}
