/**
 * Legge un importo scritto all'italiana: "1.234,56", "1.234" (migliaia), "24,50" e anche "24.50".
 * Restituisce NaN se il testo non è un importo.
 */
export function parseAmount(text: string): number {
  const cleaned = text.replace(/[€\s]/g, '');
  const sign = cleaned.startsWith('-') ? -1 : 1;
  const digits = cleaned.replace(/^[+-]/, '');
  // Gruppi di tre cifre dopo il punto: è il separatore delle migliaia ("0.500" resta decimale).
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(digits)) {
    return sign * Number(digits.replace(/\./g, '').replace(',', '.'));
  }
  if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(digits)) {
    return sign * Number(digits.replace(',', '.'));
  }
  return NaN;
}

/** Importo da mostrare in un campo modificabile: con la virgola, così parseAmount lo rilegge uguale. */
export function formatAmountInput(value: number): string {
  return String(value).replace('.', ',');
}
