/**
 * Visée pendant un service: la touche d'action ne connaît que les meubles du poste. Appelée par la
 * visée commune (`briques/visee.ts`); `undefined`: ce joueur n'est pas en service, la visée
 * ordinaire continue.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Aim, Look, Near } from '../briques/types';
import { findProp, footprintOf } from '../noyau/obstacles';
import { postOf, serviceOf } from './lecture';
import { offerAt, postObjects, type Offer } from './offres';

function wrap(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Clé de la proposition (`Aim.key`). À une table, le meuble dit tout; au passe-plat et aux postes de
 * cuisine, c'est le ticket qui décide de l'effet: la clé le porte, et le verbe reste libre.
 */
function offerName({ act, table, ticket, also }: Offer): string {
  const name = `service-${act}`;
  if (ticket === undefined || table !== undefined) return name;
  return also === undefined
    ? `${name}-${String(ticket)}`
    : `${name}-${String(ticket)}-${String(also)}`;
}

/** `only`: ne juge que ce meuble, comme `aimOf`. */
export function serviceAim(
  look: Look,
  player: PlayerIndex,
  only?: string,
  near?: Near,
): Aim | null | undefined {
  const post = postOf(look, player);
  const def = serviceOf(look)?.def;
  if (post === null || def === undefined) return undefined;
  const { content, world } = look;
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  if (placeContent === undefined || place === undefined) return null;
  const { x: px, y: py, facing } = world.players[player].body;
  const { action: reach, aimHalfAngleDeg } = content.settings.reach;
  const halfAngle = (aimHalfAngleDeg * Math.PI) / 180;
  let best: Aim | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  for (const id of postObjects(def, post)) {
    if (only !== undefined && id !== only) continue;
    const prop = findProp(placeContent, place, id);
    const sheet = prop === null ? undefined : content.props[prop.type];
    if (prop === null || sheet === undefined) continue;
    const size = footprintOf(sheet, prop.rotation);
    const x = Math.max(prop.x - size.w / 2, Math.min(px, prop.x + size.w / 2));
    const y = Math.max(prop.y - size.h / 2, Math.min(py, prop.y + size.h / 2));
    const distance = Math.hypot(x - px, y - py);
    if (near !== undefined) near.distance = distance;
    if (distance > reach) continue;
    const angle = distance < 1e-6 ? 0 : Math.abs(wrap(Math.atan2(y - py, x - px) - facing));
    if (angle > halfAngle) continue;
    const offer = offerAt(look, player, id);
    if (offer === null) continue;
    const rank = (offer.refusal === null ? 0 : 10) + angle / halfAngle + distance / reach;
    if (rank >= bestRank) continue;
    bestRank = rank;
    best = {
      kind: 'prop',
      id,
      action: 'service',
      verb: offer.verb,
      key: offerName(offer),
      refusal: offer.refusal,
      x,
      y,
    };
  }
  return best;
}
