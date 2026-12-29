/**
 * Ce que l'enregistrement a dit, gardé le temps que la page se recharge sur l'état écrit: sans cela,
 * une place plus récente du plan serait remplacée sans que personne le lise.
 */
const KEY = 'atelier-enregistre';

type Drawer = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Saved {
  readonly operations?: { readonly page: number };
  readonly avis?: readonly string[];
}

export function keepSaved(drawer: Drawer, saved: Saved): void {
  const count = String(saved.operations?.page ?? 0);
  drawer.setItem(KEY, [`Enregistré: ${count} opération(s).`, ...(saved.avis ?? [])].join(' '));
}

/** Rend le mot gardé, une seule fois; vide: rien à dire. */
export function readSaved(drawer: Drawer): string {
  const said = drawer.getItem(KEY) ?? '';
  drawer.removeItem(KEY);
  return said;
}
