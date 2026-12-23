import type { Expense, FinanceState, RecurringItem } from '../types/finance';
import { getEffectiveCategory } from './financeEngine';
import { normalizeKey, normalizeTypo } from './normalizer';
import { isSubscription, subscriptionChoice } from './subscriptions';

function mapExpenses(state: FinanceState, change: (expense: Expense) => Expense): FinanceState['months'] {
  return Object.fromEntries(
    Object.entries(state.months).map(([key, month]) => {
      const uscite = month.uscite.map(change);
      return [key, uscite.some((u, i) => u !== month.uscite[i]) ? { ...month, uscite } : month];
    })
  );
}

/**
 * Modifica una spesa fissa. Il nome nuovo passa anche ai pagamenti già registrati, che altrimenti
 * non verrebbero più riconosciuti; l'importo nuovo solo a quelli dopo `today`.
 */
export function editRecurring(
  state: FinanceState,
  id: string,
  patch: Partial<RecurringItem>,
  today: string
): FinanceState {
  const old = state.recurring.find((r) => r.id === id);
  if (!old) return state;
  const next: RecurringItem = {
    ...old,
    ...patch,
    descrizione: patch.descrizione !== undefined ? normalizeTypo(patch.descrizione) : old.descrizione,
  };
  const recurring = state.recurring.map((r) => (r.id === id ? next : r));
  const renamed = next.descrizione !== old.descrizione;
  const repriced = next.importo !== old.importo;
  if (!renamed && !repriced) return { ...state, recurring };

  const oldName = normalizeKey(old.descrizione);
  const ids = new Set(state.recurring.map((r) => r.id));
  // Con due spese fisse dallo stesso nome non si può sapere a quale appartiene un pagamento non collegato
  const uniqueName = state.recurring.filter((r) => normalizeKey(r.descrizione) === oldName).length === 1;
  const isPayment = (u: Expense): boolean =>
    u.recurringId && ids.has(u.recurringId)
      ? u.recurringId === id
      : uniqueName &&
        normalizeKey(u.descrizione) === oldName &&
        (u.tipologia === 'SI' || isSubscription(old));

  const months = mapExpenses(state, (u) => {
    if (!isPayment(u)) return u;
    let edited = u;
    // Un nome scritto a mano su un singolo pagamento resta com'è
    if (renamed && normalizeKey(u.descrizione) === oldName) {
      edited = { ...edited, descrizione: next.descrizione };
      // La categoria automatica dipende dal nome: quella di prima va fissata, se cambierebbe
      const category = getEffectiveCategory(u, state.keywordRules);
      if (getEffectiveCategory(edited, state.keywordRules) !== category) edited.catManuale = category;
    }
    if (repriced && u.recurringId === id && u.data && u.data > today && u.importo === old.importo) {
      edited = { ...edited, importo: next.importo };
    }
    return edited;
  });
  return { ...state, recurring, months };
}

/** Il calcolo riconosce queste due dal nome. */
export const isFixedCategory = (nome: string) => nome === 'Altro' || nome === 'Investimenti';

/** Cambia il nome di una categoria ovunque sia usata; un nome vuoto o già preso viene ignorato. */
export function renameCategory(state: FinanceState, id: string, name: string): FinanceState {
  const oldName = state.categories.find((c) => c.id === id)?.nome;
  const newName = name.trim().replace(/\s+/g, ' ');
  if (!oldName || !newName || newName === oldName || isFixedCategory(oldName)) return state;
  if (state.categories.some((c) => c.id !== id && normalizeKey(c.nome) === normalizeKey(newName))) return state;
  return {
    ...state,
    categories: state.categories.map((c) => (c.id === id ? { ...c, nome: newName } : c)),
    keywordRules: state.keywordRules.map((r) => (r.categoria === oldName ? { ...r, categoria: newName } : r)),
    recurring: state.recurring.map((r) =>
      r.categoria === oldName
        ? {
            ...r,
            categoria: newName,
            // Il nome della categoria decide anche quali sono abbonamenti: la scelta non deve cambiare
            abbonamento: subscriptionChoice(isSubscription(r), newName),
          }
        : r
    ),
    months: mapExpenses(state, (u) => (u.catManuale === oldName ? { ...u, catManuale: newName } : u)),
  };
}
