// Un tronc factice (commerce sans vendeur) sur la table de la gare d'essai.
import { dataFiles } from './aides';

export type Json = Record<string, unknown>;

export const TRUNK = {
  schema: 1,
  id: 'tronc-factice',
  name: 'Dépôt factice',
  unattended: {
    label: 'Laisse ta pièce',
    principle: 'Personne ne surveille: prends, et paie au tronc.',
    thanks: 'Merci pour la boîte.',
    noMoney: 'Il en manque.',
    pages: ['La une du premier jour.', 'La une du lendemain.'],
  },
  hours: { from: 480, to: 1140 },
  sells: [{ item: 'pomme', price: 60, dailyStock: 4, perPlayer: 2 }],
  buys: [],
};

/** Les fiches du jeu, un tronc et sa table en plus. `shop`: les champs changés de sa fiche. */
export function trunkFiles(shop: Json = {}): Record<string, Json> {
  const files = dataFiles() as Record<string, Json>;
  files['lieux/essai-gare/commerces/tronc-factice.json'] = Object.fromEntries(
    Object.entries<unknown>({ ...TRUNK, ...shop }).filter(([, value]) => value !== undefined),
  );
  files['commun/meubles/table-factice.json'] = {
    schema: 1,
    id: 'table-factice',
    name: 'Table factice',
    model: 'table',
    series: null,
    size: { w: 1, h: 1 },
    solid: true,
    placeable: false,
    bricks: [{ brick: 'shop', shop: 'tronc-factice' }],
  };
  const map = files['lieux/essai-gare/carte.json'] as { objects: Json[] };
  map.objects.push({ id: 'table', type: 'table-factice', x: 20, y: 30, rotation: 0 });
  return files;
}
