import type { FinanceState } from '../types/finance';
import { deepEqual } from './stateMerge';

const STORAGE_KEY = 'gestione_stipendio_copie_v1';
const MAX_COPIES = 5;

/** Copia dei dati fatta dall'app prima di sostituirli; resta solo su questo dispositivo. */
export interface SafetyCopy {
  createdAt: string;
  reason: string;
  state: FinanceState;
}

/** Dalla più recente. */
export function readSafetyCopies(): SafetyCopy[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? (parsed as SafetyCopy[]).filter((copy) => copy?.createdAt && copy.state?.months)
      : [];
  } catch {
    return [];
  }
}

/** Restituisce false se la copia non è stata salvata: in quel caso i dati non vanno sostituiti. */
export function saveSafetyCopy(state: FinanceState, reason: string): boolean {
  const previous = readSafetyCopies();
  if (previous[0] && deepEqual(previous[0].state, state)) return true;
  const copies = [{ createdAt: new Date().toISOString(), reason, state }, ...previous].slice(0, MAX_COPIES);
  // Se lo spazio non basta si rinuncia alle copie più vecchie
  while (copies.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(copies));
      return true;
    } catch {
      copies.pop();
    }
  }
  return false;
}
