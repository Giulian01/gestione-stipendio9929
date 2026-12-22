export const MONTH_NAMES_IT = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
] as const;

export const MONTH_SHORT_IT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
] as const;

const currencyFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always' as unknown as boolean,
});

const numberFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always' as unknown as boolean,
});

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return currencyFormatter.format(safe);
}

const wholeCurrencyFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always' as unknown as boolean,
});

/** Importo senza centesimi, per le stime e le etichette dei grafici. */
export function formatWholeCurrency(value: number): string {
  return wholeCurrencyFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return numberFormatter.format(safe);
}

export function formatPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(decimals).replace('.', ',')}%`;
}

export function formatDateShort(iso: string | null): string {
  if (!iso) return 's/d';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function formatDateFull(iso: string | null): string {
  if (!iso) return 'Senza data';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** "28 ottobre" */
export function formatDayMonth(iso: string): string {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTH_NAMES_IT[month - 1]?.toLowerCase() ?? month}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_NAMES_IT[m - 1] ?? m} ${y}`;
}

const dayFormatter = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "Oggi", "Ieri" oppure "19 dic", per le righe strette. */
export function formatDayShort(iso: string | null, today: string): string {
  const label = formatDayLabel(iso, today);
  if (!iso || label === 'Oggi' || label === 'Ieri' || label === iso) return label;
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTH_SHORT_IT[month - 1].toLowerCase()}`;
}

/** "Oggi", "Ieri" oppure "lun 21 dicembre"; `today` è una data YYYY-MM-DD. */
export function formatDayLabel(iso: string | null, today: string): string {
  if (!iso) return 'Senza data';
  const days = Math.round((Date.parse(today) - Date.parse(iso)) / 86_400_000);
  if (!Number.isFinite(days)) return iso;
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Ieri';
  return dayFormatter.format(new Date(iso));
}
