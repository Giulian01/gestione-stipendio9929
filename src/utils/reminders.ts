import type { AppSettings, FinanceState, RecurringItem } from '../types/finance';
import { createEmptyMonth, getRecurringDate } from './financeEngine';
import { formatCurrency, formatMonthLabel, MONTH_NAMES_IT } from './formatters';
import { normalizeKey } from './normalizer';
import { addMonths, isDueInMonth, type Deadline } from './recurrence';

export const REMINDER_DAY_OPTIONS = [1, 3, 7];
const DEFAULT_REMINDER_DAYS = 3;
/** Le notifiche ad app chiusa usano un piano preparato all'ultima apertura: deve durare. */
const PLAN_MONTHS = 3;
const SALARY_REPEAT_DAYS = 7;

export interface LateSalary {
  monthKey: string;
  /** Data in cui era previsto, YYYY-MM-DD. */
  data: string;
  giorni: number;
}

/** Avviso da mostrare una volta sola, in un giorno qualsiasi tra `from` e `until` compresi. */
export interface PlannedReminder {
  key: string;
  from: string;
  until: string;
  gruppo: 'scadenze' | 'stipendio';
  titolo: string;
  testo: string;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Giorni di anticipo scelti; un valore non previsto vale come nessuna scelta. */
export function reminderDays(settings: AppSettings): number {
  const days = settings.promemoriaGiorni;
  return days !== undefined && REMINDER_DAY_OPTIONS.includes(days) ? days : DEFAULT_REMINDER_DAYS;
}

/** Data della ricorrente in quel mese: quella della spesa già registrata, se c'è. */
function dueDateIn(state: FinanceState, rec: RecurringItem, monthKey: string): string {
  const [year, m] = monthKey.split('-').map(Number);
  const month = state.months[monthKey] ?? createEmptyMonth(year, m);
  const registered =
    month.uscite.find((u) => u.recurringId === rec.id) ??
    month.uscite.find(
      (u) =>
        !u.recurringId &&
        u.tipologia === 'SI' &&
        normalizeKey(u.descrizione) === normalizeKey(rec.descrizione)
    );
  return registered?.data ?? getRecurringDate(month, rec);
}

function deadlinesFrom(state: FinanceState, today: string, months: number): Deadline[] {
  const first = today.slice(0, 7);
  return Array.from({ length: months + 1 }, (_, i) => addMonths(first, i))
    .flatMap((monthKey) =>
      state.recurring
        .filter((rec) => rec.attiva && isDueInMonth(rec, monthKey))
        .map((rec) => ({ rec, date: dueDateIn(state, rec, monthKey) }))
    )
    .filter(({ date }) => date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Ciò che va ricordato oggi: scadenze vicine e stipendio in ritardo. */
export function currentReminders(
  state: FinanceState,
  today: string
): { scadenze: Deadline[]; stipendio: LateSalary | null } {
  const limit = addDays(today, reminderDays(state.settings));
  const expected = state.settings.stipendioAtteso;
  const giorni = expected ? daysBetween(expected.data, today) : 0;
  return {
    scadenze: deadlinesFrom(state, today, 1).filter(({ date }) => date <= limit),
    stipendio: expected && giorni > 0 ? { ...expected, giorni } : null,
  };
}

/** Date assolute: la notifica può comparire in un giorno qualsiasi del suo intervallo. */
function dayAndMonth(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${MONTH_NAMES_IT[month - 1].toLowerCase()}`;
}

/** Tutte le notifiche dei prossimi mesi, già scritte: chi le mostra controlla solo le date. */
export function buildReminderPlan(state: FinanceState, today: string): PlannedReminder[] {
  const lead = reminderDays(state.settings);
  const scadenze = deadlinesFrom(state, today, PLAN_MONTHS).flatMap(({ rec, date }) => {
    const common = { gruppo: 'scadenze' as const, titolo: rec.descrizione };
    const importo = formatCurrency(rec.importo);
    return [
      {
        ...common,
        key: `${rec.id}:${date}:prima`,
        from: addDays(date, -lead),
        until: addDays(date, -1),
        testo: `${importo} il ${dayAndMonth(date)}`,
      },
      { ...common, key: `${rec.id}:${date}:oggi`, from: date, until: date, testo: `${importo} oggi` },
    ];
  });

  const expected = state.settings.stipendioAtteso;
  if (!expected) return scadenze;
  const lateNow = Math.max(0, daysBetween(expected.data, today) - 1);
  const firstRepeat = Math.floor(lateNow / SALARY_REPEAT_DAYS);
  const repeats = Math.ceil((PLAN_MONTHS * 31) / SALARY_REPEAT_DAYS);
  const stipendio = Array.from({ length: repeats }, (_, i) => {
    const from = addDays(expected.data, 1 + (firstRepeat + i) * SALARY_REPEAT_DAYS);
    return {
      key: `stipendio:${expected.monthKey}:${from}`,
      from,
      until: addDays(from, SALARY_REPEAT_DAYS - 1),
      gruppo: 'stipendio' as const,
      titolo: 'Lo stipendio è in ritardo',
      testo: `Quello di ${formatMonthLabel(expected.monthKey).toLowerCase()} era previsto il ${dayAndMonth(expected.data)}. Se è arrivato, confermalo nell'app.`,
    };
  });
  return [...scadenze, ...stipendio];
}
