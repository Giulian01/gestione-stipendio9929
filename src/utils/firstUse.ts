const STORAGE_KEY = 'spiegazioni-viste';

function readSeen(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isFirstUse(id: string): boolean {
  return !readSeen().includes(id);
}

export function markSeen(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set([...readSeen(), id])]));
  } catch {
    // Senza memoria disponibile la spiegazione ricompare
  }
}

export function showExplanationsAgain(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
