import type { FinanceState } from '../types/finance';
import { normalizeKey } from './normalizer';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isListOfItems = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => isRecord(item) && typeof item.id === 'string');

const isBalanceRestart = (value: unknown): boolean =>
  isRecord(value) &&
  /^\d{4}-\d{2}-\d{2}$/.test(String(value.data)) &&
  [value.saldo, value.bustaCompresa, value.paghettaCompresa].every((n) => typeof n === 'number') &&
  Array.isArray(value.movimentiCompresi);

const isDate = (value: unknown): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(Date.parse(String(value)));

const isSavings = (value: unknown): boolean =>
  isRecord(value) &&
  isListOfItems(value.tassi) &&
  isListOfItems(value.movimenti) &&
  (value.tassi as Record<string, unknown>[]).every(
    (t) => isDate(t.dal) && typeof t.percent === 'number'
  ) &&
  (value.movimenti as Record<string, unknown>[]).every(
    (m) => isDate(m.data) && typeof m.importo === 'number'
  );

const isTextList = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isCarSettings = (value: unknown): boolean =>
  isRecord(value) &&
  isTextList(value.categorie) &&
  isTextList(value.parole) &&
  (value.kmAlMese === undefined || typeof value.kmAlMese === 'number');

/** Legge un backup JSON; un file incompleto viene rifiutato prima di toccare i dati attuali. */
export function parseJsonBackup(jsonText: string): FinanceState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Il file non è un backup JSON leggibile.');
  }
  const valid =
    isRecord(parsed) &&
    isRecord(parsed.settings) &&
    typeof parsed.settings.annoLavoro === 'number' &&
    typeof parsed.settings.saldoInizialePrimoMese === 'number' &&
    typeof parsed.settings.tassoAnnuoPercent === 'number' &&
    (parsed.settings.risparmioPercent === undefined ||
      typeof parsed.settings.risparmioPercent === 'number') &&
    (parsed.settings.auto === undefined || isCarSettings(parsed.settings.auto)) &&
    (parsed.settings.ripartenza === undefined || isBalanceRestart(parsed.settings.ripartenza)) &&
    [parsed.categories, parsed.keywordRules, parsed.recurring, parsed.debts].every(isListOfItems) &&
    (parsed.goals === undefined ||
      (isListOfItems(parsed.goals) &&
        (parsed.goals as Record<string, unknown>[]).every(
          (g) => typeof g.obiettivo === 'number' && isListOfItems(g.versamenti)
        ))) &&
    (parsed.savings === undefined || isSavings(parsed.savings)) &&
    isRecord(parsed.months) &&
    Object.entries(parsed.months).every(
      ([key, month]) =>
        /^\d{4}-\d{2}$/.test(key) &&
        isRecord(month) &&
        [month.year, month.month, month.bustaPaga, month.paghetta].every(
          (n) => typeof n === 'number'
        ) &&
        isListOfItems(month.uscite) &&
        isListOfItems(month.altreEntrate)
    );
  if (!valid) {
    throw new Error('Backup incompleto o non valido: i dati attuali non sono stati modificati.');
  }
  return parsed as unknown as FinanceState;
}

/**
 * Abbina ogni elemento attuale a uno importato: prima per id, poi per nome, al massimo uno a uno.
 * `previous` dà, per ogni id importato, l'elemento attuale corrispondente.
 */
function matchItems<T extends { id: string }>(
  current: T[],
  imported: T[],
  nameOf: (item: T) => string
): { unmatched: T[]; newIds: Map<string, string>; previous: Map<string, T> } {
  const free = new Map(imported.map((item) => [item.id, item]));
  const previous = new Map<string, T>();
  const byName: T[] = [];
  for (const item of current) {
    if (free.delete(item.id)) previous.set(item.id, item);
    else byName.push(item);
  }
  const unmatched: T[] = [];
  const newIds = new Map<string, string>();
  for (const item of byName) {
    const same = [...free.values()].find(
      (other) => normalizeKey(nameOf(other)) === normalizeKey(nameOf(item))
    );
    if (same) {
      free.delete(same.id);
      newIds.set(item.id, same.id);
      previous.set(same.id, item);
    } else {
      unmatched.push(item);
    }
  }
  return { unmatched, newIds, previous };
}

/**
 * Importa l'Excel senza perdere ciò che non contiene: sostituisce solo i mesi presenti nel file e
 * conserva gli altri mesi, le categorie, le regole, le ricorrenti e i debiti aggiunti nell'app.
 */
export function mergeExcelImport(current: FinanceState, imported: FinanceState): FinanceState {
  const importedKeys = Object.keys(imported.months).sort();
  const keptKeys = Object.keys(current.months).filter((key) => !imported.months[key]);
  const recurring = matchItems(current.recurring, imported.recurring, (r) => r.descrizione);
  const debts = matchItems(current.debts, imported.debts, (d) => d.voce);

  const months: FinanceState['months'] = { ...imported.months };
  for (const key of keptKeys) {
    const month = current.months[key];
    months[key] = {
      ...month,
      uscite: month.uscite.map((u) => {
        const newId = u.recurringId && recurring.newIds.get(u.recurringId);
        return newId ? { ...u, recurringId: newId } : u;
      }),
    };
  }

  // L'Excel non conosce gli spostamenti verso i risparmi: senza, il saldo del conto tornerebbe a salire
  for (const key of importedKeys) {
    const transfers = current.months[key]?.altreEntrate.filter((i) => i.risparmio) ?? [];
    if (transfers.length === 0) continue;
    months[key] = { ...months[key], altreEntrate: [...months[key].altreEntrate, ...transfers] };
  }

  // Il saldo iniziale appartiene al primo mese: se quello attuale resta, resta anche il suo saldo.
  const keepsFirstMonth =
    importedKeys.length === 0 || keptKeys.some((key) => key < importedKeys[0]);
  const importedCategories = new Set(imported.categories.map((c) => c.nome));
  const importedKeywords = new Set(imported.keywordRules.map((r) => r.keyword.toLowerCase()));

  return {
    ...imported,
    settings: {
      ...imported.settings,
      mostraLiquiditaNetta: current.settings.mostraLiquiditaNetta,
      autoGeneraRicorrenti: current.settings.autoGeneraRicorrenti,
      giornoStipendio: current.settings.giornoStipendio,
      stipendioAtteso: current.settings.stipendioAtteso,
      risparmioPercent: current.settings.risparmioPercent,
      ripartenza: current.settings.ripartenza,
      promemoriaGiorni: current.settings.promemoriaGiorni,
      auto: current.settings.auto,
      saldoInizialePrimoMese: keepsFirstMonth
        ? current.settings.saldoInizialePrimoMese
        : imported.settings.saldoInizialePrimoMese,
    },
    categories: [
      ...imported.categories.map((c) => ({
        ...c,
        budgetMensile: current.categories.find((other) => other.nome === c.nome)?.budgetMensile,
      })),
      ...current.categories.filter((c) => !importedCategories.has(c.nome)),
    ],
    // Le regole aggiunte nell'app restano davanti: vale la prima che corrisponde.
    keywordRules: [
      ...current.keywordRules.filter((r) => !importedKeywords.has(r.keyword.toLowerCase())),
      ...imported.keywordRules,
    ],
    months,
    // L'Excel non conosce frequenza, logo, rate e pagamenti: restano quelli dell'app
    recurring: [
      ...imported.recurring.map((r) => {
        const { frequenza, meseInizio, meseFine, abbonamento, logo } = recurring.previous.get(r.id) ?? {};
        return { ...r, frequenza, meseInizio, meseFine, abbonamento, logo };
      }),
      ...recurring.unmatched,
    ],
    debts: [
      ...imported.debts.map((d) => {
        const { rata, pagamenti } = debts.previous.get(d.id) ?? {};
        return { ...d, rata, pagamenti };
      }),
      ...debts.unmatched,
    ],
    ...(current.goals && { goals: current.goals }),
    ...(current.savings && { savings: current.savings }),
  };
}

export function countMovements(state: FinanceState, monthKeys = Object.keys(state.months)): number {
  return monthKeys.reduce((sum, key) => {
    const month = state.months[key];
    return sum + (month ? month.uscite.length + month.altreEntrate.length : 0);
  }, 0);
}
