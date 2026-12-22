export function normalizeTypo(text: string): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  return cleaned.replace(/\brevolout\b/gi, 'Revolut');
}

export function normalizeKey(text: string): string {
  return normalizeTypo(text).toLowerCase();
}

export function slugifyId(prefix: string, text: string, index?: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const suffix = index !== undefined ? `-${index}` : '';
  return `${prefix}-${base || 'item'}${suffix}`;
}
