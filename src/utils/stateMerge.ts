import type { DebtItem, Expense, FinanceState, GoalItem, MonthData } from '../types/finance';

/** Quale versione vince quando lo stesso campo è stato modificato su entrambi i lati. */
export type MergePreference = 'local' | 'remote';

export interface MergeResult {
  state: FinanceState;
  /** Campi modificati in modo diverso su entrambi i dispositivi. */
  conflicts: number;
}

type Entity = { id: string };

/** Confronto strutturale: ignora l'ordine delle chiavi e i campi undefined (persi in JSON). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  for (const key of new Set([...Object.keys(objA), ...Object.keys(objB)])) {
    if (!deepEqual(objA[key], objB[key])) return false;
  }
  return true;
}

class Merger {
  conflicts = 0;
  private readonly prefer: MergePreference;

  constructor(prefer: MergePreference) {
    this.prefer = prefer;
  }

  value<T>(base: T | undefined, local: T, remote: T): T {
    if (deepEqual(local, remote)) return remote;
    if (deepEqual(base, local)) return remote;
    if (deepEqual(base, remote)) return local;
    this.conflicts += 1;
    return this.prefer === 'local' ? local : remote;
  }

  object<T extends object>(base: T | undefined, local: T, remote: T): T {
    const merged: Record<string, unknown> = {};
    const b = (base ?? {}) as Record<string, unknown>;
    const l = local as Record<string, unknown>;
    const r = remote as Record<string, unknown>;
    for (const key of new Set([...Object.keys(r), ...Object.keys(l)])) {
      // Lo stesso elemento può nascere con id diversi su due dispositivi: vale quello su Drive.
      const val = key === 'id' ? r.id : this.value(b[key], l[key], r[key]);
      if (val !== undefined) merged[key] = val;
    }
    return merged as T;
  }

  /**
   * Un elemento presente da un lato solo è un'aggiunta se manca nella base, altrimenti è stato
   * eliminato dall'altro lato; un'eliminazione non cancella mai una modifica fatta altrove.
   */
  private keepOneSided<T>(base: T | undefined, only: T): boolean {
    return base === undefined || !deepEqual(base, only);
  }

  list<T extends Entity>(
    base: T[] | undefined,
    local: T[],
    remote: T[],
    alias?: (item: T) => string | undefined,
    mergeItem: (base: T | undefined, local: T, remote: T) => T = this.object.bind(this)
  ): T[] {
    if (base && deepEqual(base, local)) return remote;
    if (deepEqual(local, remote) || (base && deepEqual(base, remote))) return local;

    const baseIds = new Set(base?.map((item) => item.id));
    const index = (items: T[]) => {
      const map = new Map<string, T>();
      for (const item of items) {
        // Per i nuovi elementi l'alias riconosce lo stesso oggetto creato su due dispositivi.
        const wanted = (!baseIds.has(item.id) && alias?.(item)) || item.id;
        let key = map.has(wanted) ? item.id : wanted;
        while (map.has(key)) key += '#';
        map.set(key, item);
      }
      return map;
    };
    const b = index(base ?? []);
    const l = index(local);
    const r = index(remote);

    const merged = new Map<string, T>();
    for (const [key, remoteItem] of r) {
      const localItem = l.get(key);
      if (localItem) merged.set(key, mergeItem(b.get(key), localItem, remoteItem));
      else if (this.keepOneSided(b.get(key), remoteItem)) merged.set(key, remoteItem);
    }

    // Gli elementi solo locali restano dopo il loro predecessore: l'ordine delle regole conta.
    const order = [...merged.keys()];
    let previous: string | null = null;
    for (const [key, localItem] of l) {
      if (!r.has(key) && this.keepOneSided(b.get(key), localItem)) {
        merged.set(key, localItem);
        order.splice(previous === null ? 0 : order.indexOf(previous) + 1, 0, key);
      }
      if (merged.has(key)) previous = key;
    }
    return order.map((key) => merged.get(key)!);
  }

  /** Pagamenti o versamenti registrati su dispositivi diversi si sommano, invece di essere un conflitto. */
  withPayments<K extends string, T extends Entity & { [P in K]?: Entity[] }>(key: K) {
    return (base: T | undefined, local: T, remote: T): T => {
      const rest = (item: T): T => ({ ...item, [key]: undefined });
      const merged = this.object(base && rest(base), rest(local), rest(remote));
      if (!local[key] && !remote[key]) return merged;
      return { ...merged, [key]: this.list(base?.[key], local[key] ?? [], remote[key] ?? []) };
    };
  }

  month(base: MonthData | undefined, local: MonthData, remote: MonthData): MonthData {
    return {
      ...remote,
      // Un mese appena aperto vale zero: non è in conflitto con uno compilato altrove.
      bustaPaga: this.value(base?.bustaPaga ?? 0, local.bustaPaga, remote.bustaPaga),
      paghetta: this.value(base?.paghetta ?? 0, local.paghetta, remote.paghetta),
      altreEntrate: this.list(base?.altreEntrate, local.altreEntrate, remote.altreEntrate),
      uscite: this.list(base?.uscite, local.uscite, remote.uscite, recurringAlias),
      ricorrentiGenerati: local.ricorrentiGenerati || remote.ricorrentiGenerati,
    };
  }

  months(
    base: FinanceState['months'] | undefined,
    local: FinanceState['months'],
    remote: FinanceState['months']
  ): FinanceState['months'] {
    const merged: FinanceState['months'] = {};
    for (const key of [...new Set([...Object.keys(remote), ...Object.keys(local)])].sort()) {
      const l = local[key];
      const r = remote[key];
      if (l && r) merged[key] = this.month(base?.[key], l, r);
      else if (this.keepOneSided(base?.[key], l ?? r)) merged[key] = l ?? r;
    }
    return merged;
  }
}

function recurringAlias(expense: Expense): string | undefined {
  return expense.recurringId ? `ricorrente:${expense.recurringId}` : undefined;
}

/**
 * Unione a tre vie: `base` è l'ultima versione comune ai due lati. Senza base nulla viene
 * considerato eliminato e ogni differenza sullo stesso campo è un conflitto.
 */
export function mergeStates(
  base: FinanceState | null,
  local: FinanceState,
  remote: FinanceState,
  prefer: MergePreference = 'remote'
): MergeResult {
  const m = new Merger(prefer);
  const state: FinanceState = {
    version: Math.max(local.version, remote.version),
    settings: m.object(base?.settings, local.settings, remote.settings),
    categories: m.list(base?.categories, local.categories, remote.categories),
    keywordRules: m.list(
      base?.keywordRules,
      local.keywordRules,
      remote.keywordRules,
      (rule) => `parola:${rule.keyword.toLowerCase()}`
    ),
    months: m.months(base?.months, local.months, remote.months),
    recurring: m.list(base?.recurring, local.recurring, remote.recurring),
    debts: m.list(
      base?.debts,
      local.debts,
      remote.debts,
      undefined,
      m.withPayments<'pagamenti', DebtItem>('pagamenti')
    ),
  };
  // Se manca da un lato, quel dispositivo ha una versione dell'app che non conosce gli obiettivi
  const goals =
    local.goals && remote.goals
      ? m.list(
          base?.goals,
          local.goals,
          remote.goals,
          undefined,
          m.withPayments<'versamenti', GoalItem>('versamenti')
        )
      : (local.goals ?? remote.goals);
  if (goals) state.goals = goals;
  const savings =
    local.savings && remote.savings
      ? {
          tassi: m.list(base?.savings?.tassi, local.savings.tassi, remote.savings.tassi),
          movimenti: m.list(
            base?.savings?.movimenti,
            local.savings.movimenti,
            remote.savings.movimenti
          ),
        }
      : (local.savings ?? remote.savings);
  if (savings) state.savings = savings;
  return { state, conflicts: m.conflicts };
}

/** Rimuove ciò che l'app genera da sola aprendo un mese, senza alcuna modifica dell'utente. */
function withoutGenerated(state: FinanceState): FinanceState {
  const months: FinanceState['months'] = {};
  for (const [key, month] of Object.entries(state.months)) {
    const uscite = month.uscite.filter((u) => !(u.recurringId && u.id.startsWith('exp-rec-')));
    const empty =
      !month.bustaPaga && !month.paghetta && month.altreEntrate.length === 0 && uscite.length === 0;
    if (!empty) months[key] = { ...month, uscite, ricorrentiGenerati: undefined };
  }
  return { ...state, months };
}

export function hasNoFinancialData(state: FinanceState): boolean {
  return (
    Object.keys(withoutGenerated(state).months).length === 0 &&
    state.recurring.length === 0 &&
    state.debts.length === 0 &&
    !state.goals?.length &&
    !state.savings?.movimenti.length
  );
}

/** Vero se lo stato contiene solo i dati iniziali dell'app, senza modifiche dell'utente. */
export function isPristine(state: FinanceState, initial: FinanceState): boolean {
  return deepEqual(withoutGenerated(state), withoutGenerated(initial));
}
