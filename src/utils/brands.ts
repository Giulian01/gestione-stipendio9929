import { BRAND_LOGOS, type BrandLogo } from '../data/brandLogos';
import type { Expense, RecurringItem } from '../types/finance';

/** Valore di `logo` che lascia l'icona della categoria anche se il nome è quello di un brand. */
export const NO_LOGO = 'nessuno';

const byId = new Map(BRAND_LOGOS.map((b) => [b.id, b]));
/** Prima le parole più lunghe: "google one" vince su "google". */
const byWord = BRAND_LOGOS.flatMap((brand) => brand.parole.map((parola) => ({ parola: ` ${parola} `, brand }))).sort(
  (a, b) => b.parola.length - a.parola.length
);

/** Sotto questa lunghezza un errore di battitura è spesso un'altra parola: "strada" non è Strava. */
const MIN_TYPO_LENGTH = 7;
const typoWords = byWord
  .map(({ parola, brand }) => ({ parola: parola.trim(), brand }))
  .filter(({ parola }) => parola.length >= MIN_TYPO_LENGTH && !parola.includes(' '));

/** Vero se basta una lettera in più, in meno o diversa; la prima deve essere giusta. */
function isTypo(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

/** Brand riconosciuto nel nome, solo a parola intera: "Timbri" non è TIM. */
export function brandFromName(name: string): BrandLogo | null {
  const words = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ');
  const text = ` ${words.trim()} `;
  const exact = byWord.find(({ parola }) => text.includes(parola));
  if (exact) return exact.brand;
  const long = text.split(' ').filter((w) => w.length >= MIN_TYPO_LENGTH - 1);
  return typoWords.find(({ parola }) => long.some((w) => isTypo(w, parola)))?.brand ?? null;
}

/** Logo da mostrare: un brand, un'immagine caricata, oppure null per l'icona della categoria. */
export function resolveLogo(name: string, logo?: string): BrandLogo | { immagine: string } | null {
  if (logo === NO_LOGO) return null;
  if (logo?.startsWith('data:image/')) return { immagine: logo };
  return (logo && byId.get(logo)) || brandFromName(name);
}

/** Una spesa creata da una spesa fissa ne usa il logo, anche quando il nome è diverso. */
export function expenseLogo(expense: Expense, recurring: RecurringItem[]): string | undefined {
  return expense.recurringId ? recurring.find((r) => r.id === expense.recurringId)?.logo : undefined;
}

export function brandImageUrl({ viewBox, svg }: BrandLogo): string {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${svg}</svg>`
  )}`;
}

const IMAGE_SIZE = 96;

/** Riduce una foto a un quadrato piccolo: viene salvata insieme ai dati e sincronizzata con Drive. */
export async function imageToLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Un SVG senza dimensioni risulta largo 0
    const width = img.naturalWidth || IMAGE_SIZE;
    const height = img.naturalHeight || IMAGE_SIZE;
    const side = Math.min(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = IMAGE_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, IMAGE_SIZE, IMAGE_SIZE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (width - side) / 2, (height - side) / 2, side, side, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
