import type {
  ComputedMonth,
  DebtItem,
  Expense,
  FinanceState,
  KeywordRule,
  MonthData,
  RecurringItem,
} from '../types/finance';
import { residualDebt } from './debts';
import { netAfterRestart, restartMonthKey, salaryAfterRestart } from './balanceRestart';
import { normalizeKey } from './normalizer';
import { savingsAt } from './savings';
import { isDueInMonth } from './recurrence';

export function makeMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Data locale in formato YYYY-MM-DD (toISOString userebbe UTC, sbagliando giorno dopo mezzanotte). */
export function toLocalIsoDate(date: Date): string {
  return `${makeMonthKey(date.getFullYear(), date.getMonth() + 1)}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getCurrentMonthKey(): string {
  const today = new Date();
  return makeMonthKey(today.getFullYear(), today.getMonth() + 1);
}

/** Anni con dati più quello in corso, così a gennaio il nuovo anno è già disponibile. */
export function withCurrentYear(years: number[]): number[] {
  return Array.from(new Set([...years, new Date().getFullYear()])).sort((a, b) => a - b);
}

/** Tutti i mesi selezionabili: quelli registrati e i dodici degli anni in uso. */
export function getSelectableMonths(state: FinanceState, ...extraKeys: string[]): string[] {
  const keys = new Set(Object.keys(state.months));
  const years = new Set(
    [getCurrentMonthKey(), ...extraKeys].map((key) => Number(key.split('-')[0]))
  );
  years.add(state.settings.annoLavoro);
  for (const year of years) {
    for (let m = 1; m <= 12; m++) keys.add(makeMonthKey(year, m));
  }
  return Array.from(keys).sort();
}

/**
 * Apre un mese aggiungendo, se richiesto, le ricorrenti. I mesi passati non vengono mai riempiti da
 * soli: cambierebbero il saldo di tutti i mesi successivi.
 */
export function openMonth(
  state: FinanceState,
  monthKey: string,
  currentMonthKey = getCurrentMonthKey()
): FinanceState {
  const [year, month] = monthKey.split('-').map(Number);
  const existing = state.months[monthKey];
  const generate =
    state.settings.autoGeneraRicorrenti &&
    monthKey >= currentMonthKey &&
    !existing?.ricorrentiGenerati;
  if (existing && !generate) return state;
  const base = existing ?? createEmptyMonth(year, month);
  const opened = generate ? generateMissingRecurringForMonth(base, state.recurring).updatedMonth : base;
  return { ...state, months: { ...state.months, [monthKey]: opened } };
}

export function createEmptyMonth(year: number, month: number): MonthData {
  return {
    monthKey: makeMonthKey(year, month),
    year,
    month,
    bustaPaga: 0,
    paghetta: 0,
    altreEntrate: [],
    uscite: [],
    ricorrentiGenerati: false,
  };
}

export function matchCategory(descrizione: string, rules: KeywordRule[]): string {
  if (!descrizione || !descrizione.trim()) return 'Altro';
  const low = descrizione.toLowerCase();
  for (const rule of rules) {
    if (rule.keyword && low.includes(rule.keyword.toLowerCase())) {
      return rule.categoria;
    }
  }
  return 'Altro';
}

export function getEffectiveCategory(expense: Expense, rules: KeywordRule[]): string {
  if (expense.catManuale && expense.catManuale.trim()) {
    return expense.catManuale.trim();
  }
  if (expense.isInvestimento) {
    return 'Investimenti';
  }
  return matchCategory(expense.descrizione, rules);
}

export function isInvestmentExpense(expense: Expense, rules: KeywordRule[]): boolean {
  return expense.isInvestimento || getEffectiveCategory(expense, rules) === 'Investimenti';
}

export function computeUnpaidDebtsTotal(debts: DebtItem[]): number {
  return debts.reduce((sum, d) => sum + residualDebt(d), 0);
}

export function computeTimeline(
  state: FinanceState,
  today = toLocalIsoDate(new Date())
): {
  orderedMonths: ComputedMonth[];
  byKey: Record<string, ComputedMonth>;
  unpaidDebtsTotal: number;
  yearsAvailable: number[];
} {
  const unpaidDebtsTotal = computeUnpaidDebtsTotal(state.debts);
  const tassoAnnuo = state.settings.tassoAnnuoPercent / 100;
  const restart = state.settings.ripartenza;
  const restartKey = restart && restartMonthKey(restart);
  const months = { ...state.months };
  if (restartKey && !months[restartKey]) {
    const [year, month] = restartKey.split('-').map(Number);
    months[restartKey] = createEmptyMonth(year, month);
  }
  const sortedKeys = Object.keys(months).sort();

  const yearsSet = new Set<number>([state.settings.annoLavoro]);
  for (const k of sortedKeys) {
    yearsSet.add(months[k].year);
  }

  let runningSaldo = state.settings.saldoInizialePrimoMese;
  let runningInvested = 0;
  let restartSaldo = restart?.saldo ?? 0;

  const orderedMonths: ComputedMonth[] = [];
  const byKey: Record<string, ComputedMonth> = {};

  for (const key of sortedKeys) {
    const m = months[key];
    let entrateAltre = 0;
    let versoRisparmi = 0;
    for (const item of m.altreEntrate) {
      if (item.risparmio) versoRisparmi -= item.importo;
      else entrateAltre += item.importo;
    }
    const entrateTotali = m.bustaPaga + m.paghetta + entrateAltre;
    const saldoIniziale = runningSaldo;

    let usciteNette = 0;
    let usciteOrdinarie = 0;
    let usciteImprevisti = 0;
    let usciteRicorrenti = 0;
    let investimentiMese = 0;
    const byCategory: Record<string, number> = {};

    for (const u of m.uscite) {
      usciteNette += u.importo;
      if (u.tipologia === 'ORDINARIA') usciteOrdinarie += u.importo;
      else if (u.tipologia === 'X') usciteImprevisti += u.importo;
      else if (u.tipologia === 'SI') usciteRicorrenti += u.importo;

      const cat = getEffectiveCategory(u, state.keywordRules);
      byCategory[cat] = (byCategory[cat] ?? 0) + u.importo;

      if (isInvestmentExpense(u, state.keywordRules)) {
        investimentiMese += u.importo;
      }
    }

    // Lo storico resta com'era; dal mese della ripartenza il saldo parte da quello inserito
    let saldoFinale = saldoIniziale + entrateTotali - usciteNette - versoRisparmi;
    let rettifica = 0;
    if (restart && restartKey) {
      const net = netAfterRestart(restart, m);
      if (key <= restartKey) restartSaldo += net;
      if (key >= restartKey) {
        const restarted = key === restartKey ? restartSaldo : saldoIniziale + net;
        const difference = restarted - saldoFinale;
        if (Math.abs(difference) >= 0.005) rettifica = difference;
        saldoFinale = restarted;
      }
    }
    const disponibilita = saldoIniziale + rettifica + entrateTotali;
    runningSaldo = saldoFinale;
    runningInvested += investimentiMese;

    const rendimentoTeoricoMensile = investimentiMese * (tassoAnnuo / 12);
    const rendimentoTeoricoSuMontante = runningInvested * (tassoAnnuo / 12);
    const monthEnd = `${key}-${new Date(m.year, m.month, 0).getDate()}`;
    const risparmi = savingsAt(state.savings, monthEnd < today ? monthEnd : today).saldo;
    const patrimonioTotale = saldoFinale + runningInvested + risparmi;
    const liquiditaRealeNetta = saldoFinale - unpaidDebtsTotal;

    const computed: ComputedMonth = {
      monthKey: key,
      year: m.year,
      month: m.month,
      bustaPaga: m.bustaPaga,
      paghetta: m.paghetta,
      entrateAltre,
      entrateTotali,
      saldoIniziale,
      rettifica,
      bustaNelSaldo: restart ? salaryAfterRestart(restart, m) : m.bustaPaga,
      disponibilita,
      usciteNette,
      usciteOrdinarie,
      usciteImprevisti,
      usciteRicorrenti,
      investimentiMese,
      investimentiCumulati: runningInvested,
      versoRisparmi,
      risparmi,
      rendimentoTeoricoMensile,
      rendimentoTeoricoSuMontante,
      saldoFinale,
      patrimonioTotale,
      liquiditaRealeNetta,
      byCategory,
    };

    orderedMonths.push(computed);
    byKey[key] = computed;
  }

  return {
    orderedMonths,
    byKey,
    unpaidDebtsTotal,
    yearsAvailable: Array.from(yearsSet).sort((a, b) => a - b),
  };
}

export function getMissingRecurringForMonth(
  monthData: MonthData,
  recurring: RecurringItem[]
): RecurringItem[] {
  const activeIds = new Set(recurring.filter((rec) => rec.attiva).map((rec) => rec.id));
  const linkedIds = new Set<string>();
  // Voci SI non collegate a una ricorrente attiva: ognuna può coprirne una sola con lo stesso nome.
  const unlinkedByKey = new Map<string, number>();

  for (const u of monthData.uscite) {
    if (u.recurringId && activeIds.has(u.recurringId)) {
      linkedIds.add(u.recurringId);
    } else if (u.tipologia === 'SI' && u.descrizione) {
      const key = normalizeKey(u.descrizione);
      unlinkedByKey.set(key, (unlinkedByKey.get(key) ?? 0) + 1);
    }
  }

  return recurring.filter((rec) => {
    if (!rec.attiva || linkedIds.has(rec.id) || !isDueInMonth(rec, monthData.monthKey)) return false;
    const key = normalizeKey(rec.descrizione);
    const available = unlinkedByKey.get(key) ?? 0;
    if (available > 0) {
      unlinkedByKey.set(key, available - 1);
      return false;
    }
    return true;
  });
}

/** Giorno in cui una ricorrente cade nel mese; il 31 diventa l'ultimo giorno nei mesi più corti. */
export function getRecurringDate(
  { year, month }: Pick<MonthData, 'year' | 'month'>,
  rec: RecurringItem
): string {
  const daysInMonth = new Date(year, month, 0).getDate();
  const day = Math.max(1, Math.min(daysInMonth, Math.round(rec.giornoTipico || 1)));
  return `${makeMonthKey(year, month)}-${String(day).padStart(2, '0')}`;
}

export function generateMissingRecurringForMonth(
  monthData: MonthData,
  recurring: RecurringItem[]
): { updatedMonth: MonthData; addedCount: number } {
  const missing = getMissingRecurringForMonth(monthData, recurring);
  if (missing.length === 0) {
    return {
      updatedMonth: { ...monthData, ricorrentiGenerati: true },
      addedCount: 0,
    };
  }

  const newExpenses: Expense[] = missing.map((rec, idx) => {
    const isInv = rec.categoria === 'Investimenti';
    return {
      id: `exp-rec-${monthData.monthKey}-${rec.id}-${Date.now()}-${idx}`,
      data: getRecurringDate(monthData, rec),
      descrizione: rec.descrizione,
      importo: rec.importo,
      tipologia: 'SI',
      catManuale: rec.categoria || null,
      isInvestimento: isInv,
      recurringId: rec.id,
    };
  });

  return {
    updatedMonth: {
      ...monthData,
      uscite: [...monthData.uscite, ...newExpenses],
      ricorrentiGenerati: true,
    },
    addedCount: newExpenses.length,
  };
}

export function suggestKeywordFromDescription(descrizione: string): string {
  const cleaned = descrizione.trim().toLowerCase();
  if (!cleaned) return '';
  const words = cleaned.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return cleaned;
  return words[0];
}

export function computeAnnualCompoundEstimate(
  principal: number,
  tassoAnnuoPercent: number
): number {
  const r = tassoAnnuoPercent / 100;
  return principal * (Math.pow(1 + r / 12, 12) - 1);
}

export function projectWealth(
  currentPrincipal: number,
  monthlyContribution: number,
  tassoAnnuoPercent: number,
  years: number
): number {
  const monthlyRate = tassoAnnuoPercent / 100 / 12;
  const months = years * 12;
  let total = currentPrincipal;
  for (let i = 0; i < months; i++) {
    total = (total + monthlyContribution) * (1 + monthlyRate);
  }
  return total;
}

export function exportMovementsToCsv(state: FinanceState, yearFilter?: number): string {
  const header = ['Mese', 'Tipo Movimento', 'Data', 'Descrizione', 'Importo (€)', 'Tipologia', 'Categoria', 'Investimento'];
  const rows: string[][] = [header];

  const escapeCsv = (val: string) => {
    if (/[";\n\r,]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  for (const key of Object.keys(state.months).sort()) {
    const m = state.months[key];
    if (yearFilter && m.year !== yearFilter) continue;

    if (m.bustaPaga !== 0) {
      rows.push([key, 'ENTRATA', `${key}-01`, 'Busta paga', m.bustaPaga.toFixed(2), 'ENTRATA', 'Entrate', 'NO']);
    }
    if (m.paghetta !== 0) {
      rows.push([key, 'ENTRATA', `${key}-01`, 'Paghetta', m.paghetta.toFixed(2), 'ENTRATA', 'Entrate', 'NO']);
    }
    for (const inc of m.altreEntrate) {
      rows.push([
        key,
        inc.risparmio ? 'RISPARMI' : 'ENTRATA',
        inc.data ?? 's/d',
        inc.descrizione,
        inc.importo.toFixed(2),
        inc.risparmio ? 'SPOSTAMENTO' : 'EXTRA',
        inc.risparmio ? 'Risparmi' : 'Altre entrate',
        'NO',
      ]);
    }
    for (const exp of m.uscite) {
      const cat = getEffectiveCategory(exp, state.keywordRules);
      const isInv = isInvestmentExpense(exp, state.keywordRules) ? 'SI' : 'NO';
      rows.push([
        key,
        'USCITA',
        exp.data ?? 's/d',
        exp.descrizione || 'Senza descrizione',
        exp.importo.toFixed(2),
        exp.tipologia,
        cat,
        isInv,
      ]);
    }
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCsv).join(';')).join('\r\n');
}
