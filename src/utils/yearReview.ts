import type { ComputedMonth, Expense, FinanceState } from '../types/finance';
import { computeTimeline, getEffectiveCategory, isInvestmentExpense, makeMonthKey } from './financeEngine';
import { formatCurrency, formatPercent, MONTH_NAMES_IT } from './formatters';
import { goalProgress } from './goals';
import { hasMovements, monthTotals, type MonthTotals } from './monthComparison';
import { isDueInMonth } from './recurrence';

export interface YearSuggestion {
  id: string;
  title: string;
  text: string;
}

export interface YearReview {
  year: number;
  /** Mesi con movimenti, fino a quello in corso. */
  monthKeys: string[];
  /** Mesi già trascorsi, o in corso, senza movimenti. */
  missingKeys: string[];
  /** Mesi compresi nei totali ma non ancora completi: quello in corso o in attesa della busta paga. */
  openKeys: string[];
  closedCount: number;
  totals: MonthTotals;
  /** Parte delle entrate rimasta o investita nei mesi chiusi; null senza entrate. */
  keptPercent: number | null;
  balanceStart: number;
  balanceEnd: number;
  rettifica: number;
  /** Passati dal conto ai risparmi: non sono una spesa. */
  versoRisparmi: number;
  /** Mesi chiusi in cui è rimasto di più e di meno, prima di investire. */
  bestKey: string | null;
  worstKey: string | null;
  biggestExpense: Expense | null;
  /** Spese per categoria, investimenti esclusi, dalla più alta. */
  topCategories: { categoria: string; importo: number; percent: number }[];
  /** Confronto sui soli mesi chiusi presenti in entrambi gli anni. */
  previous: { monthKeys: string[]; now: MonthTotals; before: MonthTotals } | null;
  suggestions: YearSuggestion[];
}

/** Con meno mesi una spesa isolata sembrerebbe un'abitudine. */
export const MIN_MONTHS_FOR_ADVICE = 3;
const MAX_SUGGESTIONS = 6;
const MAX_LIMITS = 2;
const LARGE_OTHER_SHARE = 0.15;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: number[]) => (values.length === 0 ? 0 : sum(values) / values.length);
// Il passaggio dai centesimi evita che un errore di arrotondamento faccia salire al multiplo dopo
const roundUp = (value: number, step: number) => Math.ceil(Math.round(value * 100) / 100 / step) * step;
const roundDown = (value: number, step: number) => Math.floor(Math.round(value * 100) / 100 / step) * step;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const monthOf = (monthKey: string) => Number(monthKey.slice(5, 7));
const monthName = (monthKey: string) => MONTH_NAMES_IT[monthOf(monthKey) - 1].toLowerCase();
const countMonths = (count: number) => `${count} ${count === 1 ? 'mese' : 'mesi'}`;

/** Mesi di uno stesso anno, in ordine: "gennaio-maggio, agosto e ottobre". */
export function monthRanges(monthKeys: string[]): string {
  const ranges: string[][] = [];
  for (const key of monthKeys) {
    const current = ranges.at(-1);
    if (current && monthOf(current.at(-1)!) === monthOf(key) - 1) current.push(key);
    else ranges.push([key]);
  }
  const labels = ranges.map((range) =>
    range.length === 1 ? monthName(range[0]) : `${monthName(range[0])}-${monthName(range.at(-1)!)}`
  );
  return labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} e ${labels.at(-1)}`;
}

function sumTotals(months: ComputedMonth[]): MonthTotals {
  const totals = months.map(monthTotals);
  return {
    uscite: sum(totals.map((t) => t.uscite)),
    entrate: sum(totals.map((t) => t.entrate)),
    avanzo: sum(totals.map((t) => t.avanzo)),
    investimenti: sum(totals.map((t) => t.investimenti)),
  };
}

/** Quanto è rimasto prima di investire: chi investe non sta spendendo troppo. */
const kept = (month: ComputedMonth) => month.entrateTotali - month.usciteNette + month.investimentiMese;

export function isOpen(state: FinanceState, month: ComputedMonth, currentMonthKey: string): boolean {
  const waitingSalary =
    state.settings.stipendioAtteso?.monthKey === month.monthKey && month.bustaPaga === 0;
  return month.monthKey >= currentMonthKey || waitingSalary;
}

function spendingOf(state: FinanceState, monthKey: string): Expense[] {
  return (state.months[monthKey]?.uscite ?? []).filter((u) => !isInvestmentExpense(u, state.keywordRules));
}

function groupByCategory(state: FinanceState, expenses: Expense[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const u of expenses) {
    const name = getEffectiveCategory(u, state.keywordRules);
    totals.set(name, (totals.get(name) ?? 0) + u.importo);
  }
  return totals;
}

/** Anno di cui mostrare il riepilogo: nei primi mesi quello nuovo dice ancora poco. */
export function latestReviewYear(months: ComputedMonth[], currentMonthKey: string): number | null {
  const past = months.filter((m) => m.monthKey <= currentMonthKey && hasMovements(m));
  const latest = past.at(-1)?.year;
  if (latest === undefined) return null;
  const closed = past.filter((m) => m.year === latest && m.monthKey < currentMonthKey);
  const before = past.filter((m) => m.year < latest).at(-1)?.year;
  return closed.length < MIN_MONTHS_FOR_ADVICE && before !== undefined ? before : latest;
}

export function buildYearReview(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  year: number,
  currentMonthKey: string
): YearReview | null {
  const past = timeline.orderedMonths.filter((m) => m.monthKey <= currentMonthKey && hasMovements(m));
  const months = past.filter((m) => m.year === year);
  if (months.length === 0) return null;

  const monthKeys = months.map((m) => m.monthKey);
  const elapsed = Array.from({ length: 12 }, (_, i) => makeMonthKey(year, i + 1)).filter(
    (key) => key <= currentMonthKey
  );
  const closed = months.filter((m) => !isOpen(state, m, currentMonthKey));
  const totals = sumTotals(months);
  const closedTotals = sumTotals(closed);

  const expenses = monthKeys.flatMap((key) => spendingOf(state, key));
  const spent = sum(expenses.map((u) => u.importo));
  const biggest = expenses.reduce<Expense | null>(
    (a, b) => (b.importo > (a?.importo ?? 0) ? b : a),
    null
  );
  const ranked = [...closed].sort((a, b) => kept(b) - kept(a));

  const before = past.filter(
    (m) =>
      m.year === year - 1 &&
      !isOpen(state, m, currentMonthKey) &&
      closed.some((c) => c.month === m.month)
  );
  const now = closed.filter((c) => before.some((m) => m.month === c.month));

  return {
    year,
    monthKeys,
    missingKeys: elapsed.filter((key) => !monthKeys.includes(key)),
    openKeys: months.filter((m) => !closed.includes(m)).map((m) => m.monthKey),
    closedCount: closed.length,
    totals,
    keptPercent:
      closedTotals.entrate > 0
        ? ((closedTotals.avanzo + closedTotals.investimenti) / closedTotals.entrate) * 100
        : null,
    balanceStart: months[0].saldoIniziale,
    balanceEnd: months[months.length - 1].saldoFinale,
    rettifica: sum(months.map((m) => m.rettifica)),
    versoRisparmi: sum(months.map((m) => m.versoRisparmi)),
    bestKey: ranked.length > 1 ? ranked[0].monthKey : null,
    worstKey: ranked.length > 1 ? ranked[ranked.length - 1].monthKey : null,
    biggestExpense: biggest,
    topCategories: [...groupByCategory(state, expenses)]
      .filter(([, importo]) => importo > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([categoria, importo]) => ({
        categoria,
        importo,
        percent: spent > 0 ? (importo / spent) * 100 : 0,
      })),
    previous:
      now.length > 0
        ? { monthKeys: now.map((m) => m.monthKey), now: sumTotals(now), before: sumTotals(before) }
        : null,
    suggestions: buildSuggestions(state, closed, year, currentMonthKey),
  };
}

function buildSuggestions(
  state: FinanceState,
  closed: ComputedMonth[],
  year: number,
  currentMonthKey: string
): YearSuggestion[] {
  const count = closed.length;
  if (count < MIN_MONTHS_FOR_ADVICE) return [];
  // Budget, obiettivi e ricorrenti sono quelli di oggi: non descrivono gli anni lontani
  const recent = year >= Number(currentMonthKey.slice(0, 4)) - 1;
  const suggestions = [
    ...balanceAdvice(state, closed, year, currentMonthKey, recent),
    ...(recent ? budgetAdvice(state, closed) : []),
    ...limitAdvice(state, closed),
    ...unexpectedAdvice(state, closed),
    ...(recent ? fixedAdvice(state, closed, year + 1) : []),
    ...otherAdvice(state, closed),
  ];
  return suggestions.slice(0, MAX_SUGGESTIONS);
}

function balanceAdvice(
  state: FinanceState,
  closed: ComputedMonth[],
  year: number,
  currentMonthKey: string,
  recent: boolean
): YearSuggestion[] {
  const count = closed.length;
  const averageKept = average(closed.map(kept));
  if (averageKept <= -0.005) {
    return [
      {
        id: 'pareggio',
        title: 'Riporta le spese sotto le entrate',
        text: `Nei ${count} mesi chiusi le spese hanno superato le entrate in media di ${formatCurrency(-averageKept)} al mese. Per chiudere in pari nel ${year + 1} vanno ridotte almeno di questa cifra.`,
      },
    ];
  }

  const suggestions: YearSuggestion[] = [];
  const deficits = closed.filter((m) => kept(m) <= -0.005);
  if (deficits.length > 0) {
    const worst = deficits.reduce((a, b) => (kept(b) < kept(a) ? b : a));
    suggestions.push({
      id: 'riserva',
      title: `Tieni una riserva di ${formatCurrency(roundUp(-kept(worst), 10))}`,
      text: `In ${countMonths(deficits.length)} su ${count} le spese hanno superato le entrate: ${monthRanges(deficits.map((m) => m.monthKey))}${
        deficits.length === 1 ? ', quando' : `. Nel più difficile, ${monthName(worst.monthKey)},`
      } mancavano ${formatCurrency(-kept(worst))}.`,
    });
  }

  const typical = median(closed.map((m) => monthTotals(m).avanzo));
  const needed = recent
    ? sum((state.goals ?? []).map((g) => goalProgress(g, currentMonthKey).perMonth ?? 0))
    : 0;
  if (needed > Math.max(0, typical)) {
    suggestions.push({
      id: 'obiettivi',
      title: 'Rivedi gli obiettivi di risparmio',
      text: `Per rispettare le scadenze servono ${formatCurrency(needed)} al mese, ma in un mese tipico ${
        typical > 0 ? `te ne restano ${formatCurrency(typical)}` : 'non ti resta nulla'
      }. Sposta una scadenza o riduci le uscite.`,
    });
  } else {
    const amount = roundDown(typical, 5);
    if (amount > 0) {
      suggestions.push({
        id: 'risparmio',
        title: `Metti da parte ${formatCurrency(amount)} appena arriva lo stipendio`,
        text: `In almeno metà dei mesi chiusi ti è rimasta questa cifra o di più. In un anno sarebbero ${formatCurrency(amount * 12)}.`,
      });
    }
  }
  return suggestions;
}

function budgetAdvice(state: FinanceState, closed: ComputedMonth[]): YearSuggestion[] {
  return state.categories.flatMap((category) => {
    const budget = category.budgetMensile ?? 0;
    if (budget <= 0) return [];
    const amounts = closed.map((m) => m.byCategory[category.nome] ?? 0);
    const over = amounts.filter((a) => a > budget + 0.005);
    const mean = average(amounts);
    if (over.length <= closed.length / 2 || mean <= budget) return [];
    return [
      {
        id: `budget-${category.nome}`,
        title: `Rivedi il budget di ${category.nome}`,
        text: `Hai speso più del limite attuale di ${formatCurrency(budget)} in ${countMonths(over.length)} su ${closed.length}, in media di ${formatCurrency(average(over) - budget)}. Riduci la spesa oppure porta il limite alla tua media, ${formatCurrency(mean)}.`,
      },
    ];
  });
}

/** Categorie in cui basta evitare i mesi fuori norma; gli imprevisti non si evitano con un limite. */
function limitAdvice(state: FinanceState, closed: ComputedMonth[]): YearSuggestion[] {
  const perMonth = closed.map((m) =>
    groupByCategory(state, spendingOf(state, m.monthKey).filter((u) => u.tipologia !== 'X'))
  );
  const withBudget = new Set(state.categories.filter((c) => c.budgetMensile).map((c) => c.nome));
  const names = new Set(perMonth.flatMap((totals) => [...totals.keys()]));

  return [...names]
    .filter((name) => name !== 'Altro' && !withBudget.has(name))
    .map((name) => {
      const amounts = perMonth.map((totals) => totals.get(name) ?? 0);
      const limit = roundUp(median(amounts), 5);
      const saving = average(amounts.map((a) => Math.max(0, a - limit))) * 12;
      const max = Math.max(...amounts);
      return { name, limit, saving, max, maxKey: closed[amounts.indexOf(max)].monthKey };
    })
    .filter((c) => c.limit > 0 && c.saving >= Math.max(1, state.settings.sogliaSpeseRilevanti))
    .sort((a, b) => b.saving - a.saving)
    .slice(0, MAX_LIMITS)
    .map((c) => ({
      id: `limite-${c.name}`,
      title: `Limite per ${c.name}: ${formatCurrency(c.limit)} al mese`,
      text: `Un mese tipico è già entro questa cifra, ma il massimo è stato ${formatCurrency(c.max)} (${monthName(c.maxKey)}). Rispettandolo spenderesti circa ${formatCurrency(c.saving)} in meno in un anno.`,
    }));
}

function unexpectedAdvice(state: FinanceState, closed: ComputedMonth[]): YearSuggestion[] {
  const hit = closed.filter((m) => m.usciteImprevisti > 0);
  const total = sum(hit.map((m) => m.usciteImprevisti));
  if (hit.length < 2 || total < state.settings.sogliaSpeseRilevanti) return [];
  return [
    {
      id: 'imprevisti',
      title: `Metti via ${formatCurrency(roundUp(total / closed.length, 5))} al mese per gli imprevisti`,
      text: `Ne hai avuti in ${countMonths(hit.length)} su ${closed.length}, per ${formatCurrency(total)} in tutto: con questa quota li avresti coperti.`,
    },
  ];
}

function fixedAdvice(
  state: FinanceState,
  closed: ComputedMonth[],
  nextYear: number
): YearSuggestion[] {
  const costs = state.recurring
    .filter((rec) => rec.attiva && rec.categoria !== 'Investimenti')
    .map((rec) => {
      const payments = Array.from({ length: 12 }, (_, i) => makeMonthKey(nextYear, i + 1)).filter(
        (key) => isDueInMonth(rec, key)
      );
      return { name: rec.descrizione, cost: rec.importo * payments.length };
    })
    .sort((a, b) => b.cost - a.cost);
  const total = sum(costs.map((c) => c.cost));
  if (total <= 0) return [];
  const income = average(closed.map((m) => m.entrateTotali));
  const share = income > 0 ? ` (${formatPercent((total / 12 / income) * 100)} delle entrate medie)` : '';
  return [
    {
      id: 'fisse',
      title: `Controlla le spese fisse: ${formatCurrency(total)} già previsti nel ${nextYear}`,
      text: `Sono ${formatCurrency(total / 12)} al mese${share}. La più pesante è ${costs[0].name}, ${formatCurrency(costs[0].cost)} in un anno: parti da lì per capire se ti servono ancora tutte.`,
    },
  ];
}

function otherAdvice(state: FinanceState, closed: ComputedMonth[]): YearSuggestion[] {
  const totals = groupByCategory(state, closed.flatMap((m) => spendingOf(state, m.monthKey)));
  const other = totals.get('Altro') ?? 0;
  const all = sum([...totals.values()]);
  if (all <= 0 || other / all < LARGE_OTHER_SHARE) return [];
  return [
    {
      id: 'altro',
      title: 'Dai una categoria alle spese in Altro',
      text: `Nei mesi chiusi Altro vale ${formatCurrency(other)} (${formatPercent((other / all) * 100)} delle spese): finché restano lì non puoi capire dove tagliare.`,
    },
  ];
}
