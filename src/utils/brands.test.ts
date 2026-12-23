import { expect, test } from 'vitest';
import { BRAND_LOGOS } from '../data/brandLogos';
import { brandFromName, NO_LOGO, resolveLogo } from './brands';

test.each([
  ['Netflix', 'netflix'],
  ['Iliad (Numero 7)', 'iliad'],
  ['Wind Anna', 'windtre'],
  ['GOOGLE ONE 100 GB', 'google-one'],
  ['Amazon Prime Video', 'prime-video'],
  ["McDonald's", 'mcdonalds'],
  ["In's mercato", 'ins'],
  ['Illiad', 'iliad'],
  ['Revolout', 'revolut'],
  ['Spotfy', 'spotify'],
  ['Nettflix', 'netflix'],
])('%s mostra il logo di %s', (name, id) => {
  expect(brandFromName(name)?.id).toBe(id);
});

test.each(['Viaggio', 'Treni', 'Timbri', 'Windsurf', 'Strada', 'Famiglia', 'Prima rata', ''])('%s non è un brand', (name) => {
  expect(brandFromName(name)).toBeNull();
});

test('la scelta a mano vince sul nome', () => {
  expect(resolveLogo('Netflix', NO_LOGO)).toBeNull();
  expect(resolveLogo('Telefono', 'iliad')).toMatchObject({ id: 'iliad' });
  expect(resolveLogo('Telefono', 'data:image/jpeg;base64,AA')).toEqual({ immagine: 'data:image/jpeg;base64,AA' });
  // Un logo che questa versione dell'app non conosce
  expect(resolveLogo('Netflix', 'sconosciuto')).toMatchObject({ id: 'netflix' });
});

test('ogni logo ha un id solo suo e nessuna parola è di due brand', () => {
  const ids = BRAND_LOGOS.map((b) => b.id);
  const words = BRAND_LOGOS.flatMap((b) => b.parole);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(words).size).toBe(words.length);
  expect(ids).not.toContain(NO_LOGO);
});
