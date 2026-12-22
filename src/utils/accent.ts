export const ACCENTS = [
  { id: 'verde', label: 'Verde', swatch: '#059669' },
  { id: 'blu', label: 'Blu', swatch: '#2563eb' },
  { id: 'viola', label: 'Viola', swatch: '#7c3aed' },
  { id: 'rosa', label: 'Rosa', swatch: '#db2777' },
  { id: 'arancio', label: 'Arancio', swatch: '#c2410c' },
] as const;

export type Accent = (typeof ACCENTS)[number]['id'];

// Come il tema, vale solo per questo dispositivo. index.html la legge prima di disegnare la pagina.
const STORAGE_KEY = 'accent-color';

export function readAccent(): Accent {
  const current = document.documentElement.dataset.accent;
  return ACCENTS.find((a) => a.id === current)?.id ?? 'verde';
}

export function applyAccent(accent: Accent): void {
  document.documentElement.dataset.accent = accent;
  try {
    localStorage.setItem(STORAGE_KEY, accent);
  } catch {
    // Senza memoria disponibile il colore vale fino alla chiusura
  }
}
