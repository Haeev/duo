/**
 * Ce que la touche d'action offre devant un pupitre d'archives: ouvrir ou reprendre le dossier. Lu
 * par la visée commune (`briques/visee.ts`) sans brique sur le meuble: une table ordinaire devient
 * pupitre parce qu'un dossier la nomme.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ArchiveCaseDef } from '../../donnees/schemas/rapprochements';
import type { DeskIndex } from '../../etat/rapprochements';
import { isObjectAbsent } from '../lieux/presents';
import { findProp, footprintOf } from '../noyau/obstacles';
import { openCases, type ArchiveLook } from './lecture';

export interface DeskOffer {
  readonly verb: string;
  readonly refusal: string | null;
}

/**
 * Le pupitre que prendrait ce joueur à ce meuble: de préférence celui qui attend quelqu'un (une
 * table a deux côtés), `null` si tout est pris.
 */
export function freeDesk(look: ArchiveLook, def: ArchiveCaseDef, object: string): DeskIndex | null {
  const state = look.world.places[look.world.common.place]?.archives?.[def.id];
  for (const desk of [0, 1] as const)
    if (def.desks[desk].object === object && (state?.desks[desk].player ?? null) === null)
      return desk;
  return null;
}

/** Point du meuble le plus proche du joueur, `null` s'il n'est pas dans le lieu. */
export function nearestPoint(
  look: ArchiveLook,
  player: PlayerIndex,
  object: string,
): { readonly x: number; readonly y: number; readonly distance: number } | null {
  const { content, world } = look;
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  if (placeContent === undefined || place === undefined) return null;
  const prop = isObjectAbsent(look, object) ? null : findProp(placeContent, place, object);
  const sheet = prop === null ? undefined : content.props[prop.type];
  if (prop === null || sheet === undefined) return null;
  const { x: px, y: py } = world.players[player].body;
  const size = footprintOf(sheet, prop.rotation);
  const x = Math.max(prop.x - size.w / 2, Math.min(px, prop.x + size.w / 2));
  const y = Math.max(prop.y - size.h / 2, Math.min(py, prop.y + size.h / 2));
  return { x, y, distance: Math.hypot(x - px, y - py) };
}

/**
 * Le dossier que ce meuble offre: de tous ceux qui le nomment et sont ouverts, le premier qui a une
 * place libre, sinon le premier.
 */
export function caseAtDesk(look: ArchiveLook, object: string): ArchiveCaseDef | null {
  const here = openCases(look).filter((c) => c.desks.some((d) => d.object === object));
  return here.find((c) => freeDesk(look, c, object) !== null) ?? here[0] ?? null;
}

/** Appelle `visit` pour chaque pupitre d'un dossier ouvert. */
export function eachArchiveDesk(
  look: ArchiveLook,
  player: PlayerIndex,
  visit: (id: string, x: number, y: number, offer: () => DeskOffer) => void,
): void {
  const desks = new Set(openCases(look).flatMap((c) => c.desks.map((d) => d.object)));
  for (const object of desks) {
    const def = caseAtDesk(look, object);
    const at = nearestPoint(look, player, object);
    if (def === null || at === null) continue;
    visit(object, at.x, at.y, () => {
      const begun = look.world.places[look.world.common.place]?.archives?.[def.id] !== undefined;
      return {
        verb: begun ? 'Reprendre le dossier' : 'Ouvrir le dossier',
        refusal: freeDesk(look, def, object) === null ? 'archive-desk-taken' : null,
      };
    });
  }
}
