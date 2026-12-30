/**
 * Familles de pose (`donnees-src/pose/familles.json`) lues par le jeu: le mode déco juge une pose
 * avec la même règle résolue que le contrôle de cohérence de l'Atelier (`donnees/pose-regles.ts`):
 * dos au mur, un flanc au mur, près d'un lit, une seule cuisinière par pièce, dans une chambre.
 */
import * as v from 'valibot';
import famillesJson from '../../../donnees-src/pose/familles.json';
import { FamillesDuJeuSchema, resoudrePose, type PoseResolue } from '../../donnees/pose-regles';
import type { PropDef } from '../../donnees/schemas/meuble';

/** Les familles, validées au chargement (une donnée fausse se voit tout de suite, pas en pleine pose). */
export const POSE_FAMILIES = v.parse(FamillesDuJeuSchema, famillesJson);

const rules = new WeakMap<PropDef, PoseResolue>();

/** La fiche telle que la règle de pose la lit: emprise, solidité, plateau, briques, famille. */
function ruleInput(def: PropDef): Parameters<typeof resoudrePose>[0] {
  return {
    id: def.id,
    w: def.size.w,
    h: def.size.h,
    solid: def.solid,
    top: def.top ?? null,
    briques: def.bricks.map((b) => b.brick),
    placement: def.placement,
  };
}

/**
 * Règle de pose résolue d'un meuble, gardée par fiche. Une famille inconnue (le validateur des
 * données la refuse déjà) retombe sur les valeurs par défaut plutôt que d'interrompre la partie.
 */
export function poseRuleOf(def: PropDef): PoseResolue {
  const known = rules.get(def);
  if (known !== undefined) return known;
  let rule: PoseResolue;
  try {
    rule = resoudrePose(ruleInput(def), POSE_FAMILIES);
  } catch {
    rule = resoudrePose({ ...ruleInput(def), placement: undefined }, POSE_FAMILIES);
  }
  rules.set(def, rule);
  return rule;
}

/** Famille de pose d'un meuble (`null`: sans règle), pour « près d'un lit », « une seule par pièce ». */
export function familyOf(def: PropDef): string | null {
  return poseRuleOf(def).famille;
}
