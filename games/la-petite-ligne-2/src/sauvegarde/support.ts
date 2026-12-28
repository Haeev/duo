/** Ce qui est posé sur quoi, dans une sauvegarde pas encore validée (rangement du surplus, `format.ts`). */
import * as v from 'valibot';
import type { Content } from '../donnees/charger';
import { PlacedPropSchema } from '../etat/lieu';
import { boxOf, decoOf } from '../simulation/logement/pose';

/** Jeu des arrondis sur les bords (m), comme les règles de pose. */
const EPS = 1e-6;

/**
 * Ce meuble en porte-t-il d'autres (même règle que `propsOnTop`: couche `top`, centre dans son
 * emprise) ? Un meuble illisible n'en porte pas: le schéma tranchera.
 */
export function bearsOthers(content: Content, prop: unknown, placed: readonly unknown[]): boolean {
  const base = v.safeParse(PlacedPropSchema, prop);
  if (!base.success) return false;
  const def = content.props[base.output.type];
  if (def === undefined || !decoOf(def).surface) return false;
  const box = boxOf(def, base.output);
  return placed.some((one) => {
    if (one === prop) return false;
    const other = v.safeParse(PlacedPropSchema, one);
    if (!other.success) return false;
    const { type, x, y } = other.output;
    const otherDef = content.props[type];
    if (otherDef === undefined || decoOf(otherDef).layer !== 'top') return false;
    return x >= box.x0 - EPS && x <= box.x1 + EPS && y >= box.y0 - EPS && y <= box.y1 + EPS;
  });
}
