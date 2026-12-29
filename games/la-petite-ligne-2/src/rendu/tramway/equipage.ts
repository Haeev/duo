/**
 * Qui est dans la rame: la silhouette au poste de conduite et les voyageurs de chaque caisse. Tout
 * se tire de la course et de l'heure, donc les deux joueurs voient les mêmes gens, dans la rue comme
 * pendant le voyage. Peu de monde la nuit, des voyageurs debout aux pointes; à chaque arrêt, une
 * place sur deux change d'occupant, dès la rame arrêtée. Logique pure, sans Three.js.
 */
import type { Content } from '../../donnees/charger';
import type { TramLineDef, TramServiceDef } from '../../donnees/schemas/tramway';
import { callTime, rameRank } from '../../simulation/tramway/horaires';
import { crewOf } from '../../simulation/tramway/lecture';
import { RIDE_SETTINGS } from './voyage-reglages';
import { legSeed, seeded } from './voyage-sequence';

/** Une silhouette: les teintes de ses pièces. */
export interface Wear {
  readonly coat: string;
  readonly skin: string;
  readonly trousers: string;
  readonly hat: string;
}

/** Un voyageur: sa place (part de la demi-longueur), son allure, assis ou debout. */
export type Seat = readonly [share: number, look: number, seated: boolean];

export interface RideCast {
  /** Change dès que quelqu'un change: la géométrie se refait alors. */
  readonly key: string;
  readonly driver: Wear;
  readonly cars: readonly (readonly Seat[])[];
}

export type Load = keyof typeof RIDE_SETTINGS.riders.loads;

/** L'affluence à cette minute du jour. */
export function loadAt(minutes: number): Load {
  const { rush, night } = RIDE_SETTINGS.riders;
  if (minutes >= night[0] || minutes < night[1]) return 'night';
  return rush.some(([from, to]) => minutes >= from && minutes < to) ? 'rush' : 'calm';
}

/** Les voyageurs de chaque caisse sur ce tronçon. */
export function seatsOf(course: string, rank: number, cars: number, load: Load): Seat[][] {
  const { places, loads, looks } = RIDE_SETTINGS.riders;
  return Array.from({ length: cars }, (_, i) => {
    const car = places[Math.min(i, places.length - 1)] ?? { seated: [], standing: [] };
    // Une place sur deux garde son voyageur d'un tronçon au suivant.
    const who = (place: number): number =>
      Math.floor(
        seeded(
          legSeed(`${course}-${String(i)}-${String(place)}`, Math.floor((rank + place) / 2)),
        )() * looks,
      );
    const order = car.seated
      .map((share, k) => ({ share, rank: seeded(legSeed(`${course}-${String(i)}`, k))() }))
      .sort((a, b) => a.rank - b.rank);
    const { seated, standing } = loads[load];
    return [
      ...order.slice(0, seated).map(({ share }, k): Seat => [share, who(k), true]),
      ...car.standing.slice(0, standing).map((share, k): Seat => [share, who(k + 9), false]),
    ];
  });
}

/** Celle qui conduit, aux teintes de sa fiche d'habitante; sans fiche, l'uniforme de la Compagnie. */
export function driverOf(
  content: Content,
  placeId: string,
  line: TramLineDef,
  call: { readonly service: TramServiceDef; readonly departure: number },
): Wear {
  const { uniforms } = RIDE_SETTINGS.riders;
  const crew = crewOf(line, call);
  // Une personne par rame: l'uniforme est le même, pas celui ou celle qui le porte.
  const rank =
    Math.max(
      0,
      line.crew.findIndex((c) => c === crew),
    ) *
      2 +
    rameRank(line, call);
  const uniform = uniforms[rank % uniforms.length];
  if (uniform === undefined) throw new Error('uniforme absent');
  const look = content.places[placeId]?.villagers.find((v) => v.id === crew?.villager)?.look;
  if (look === undefined || look === null) return uniform;
  const tint = (...slots: string[]): string | undefined => {
    for (const slot of slots) {
      const worn = look.pieces.find((piece) => piece.slot === slot);
      const color = content.pieces[worn?.id ?? '']?.zones[0]?.colors[worn?.colors[0] ?? 0];
      if (color !== undefined) return color;
    }
    return undefined;
  };
  return {
    coat: tint('outer', 'accessory', 'top') ?? uniform.coat,
    skin: content.catalogue.skins[look.skin] ?? uniform.skin,
    trousers: tint('bottom') ?? uniform.trousers,
    hat: tint('hat', 'hair') ?? uniform.hat,
  };
}

/** Les derniers équipages tirés, par jeu de données: la même rame se redemande à chaque image. */
const drawn = new WeakMap<Content, Map<string, RideCast>>();
const DRAWN_MOST = 16;

/** Tout ce monde, sur le tronçon qui mène à l'arrêt de rang `rank`; `empty`: elle rentre au dépôt. */
export function castOf(
  content: Content,
  placeId: string,
  line: TramLineDef,
  call: { readonly service: TramServiceDef; readonly departure: number },
  rank: number,
  empty = false,
): RideCast {
  const course = `${line.id}-${call.service.id}-${String(call.departure)}`;
  const key = `${course}-${String(rank)}${empty ? '-vide' : ''}`;
  let known = drawn.get(content);
  if (known === undefined) drawn.set(content, (known = new Map<string, RideCast>()));
  const same = known.get(`${placeId}/${key}`);
  if (same !== undefined) return same;
  const load = loadAt(callTime(call.service, call.departure, Math.max(0, rank - 1)) % 1440);
  const cast: RideCast = {
    key,
    driver: driverOf(content, placeId, line, call),
    cars: seatsOf(course, rank, line.consist.length, load).map((seats) => (empty ? [] : seats)),
  };
  if (known.size >= DRAWN_MOST) known.clear();
  known.set(`${placeId}/${key}`, cast);
  return cast;
}
