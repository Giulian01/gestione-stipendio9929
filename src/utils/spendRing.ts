export interface SpendSlice {
  id: string;
  label: string;
  /** Categorie comprese: più di una solo per lo spicchio che raccoglie le più piccole. */
  categories: string[];
  value: number;
}

export const REST_ID = '__altre__';

/** Le spese del mese per categoria, dalla più grande; oltre `max` spicchi le piccole stanno insieme. */
export function spendSlices(byCategory: Record<string, number>, max = 6): SpendSlice[] {
  const slices = Object.entries(byCategory)
    // Una categoria con più rimborsi che spese non ha uno spicchio
    .filter(([, value]) => value >= 0.005)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ id: name, label: name, categories: [name], value }));
  if (slices.length <= max) return slices;
  const rest = slices.slice(max - 1);
  return [
    ...slices.slice(0, max - 1),
    {
      id: REST_ID,
      label: `Altre ${rest.length} categorie`,
      categories: rest.map((s) => s.id),
      value: rest.reduce((sum, s) => sum + s.value, 0),
    },
  ];
}
