/**
 * Atelier, outil A3: « où peut-on le mettre ? ». Toutes les positions et rotations où un meuble
 * tient dans l'intérieur ouvert, jugées par la règle de pose du jeu (`placementRefusal`: murs,
 * chevauchements, portes et passages libres), puis classées (dos au mur, coin, loin des portes).
 * Le calque `places` les dessine; le pilote les liste (`pnpm atelier places <type> --dans <id>`).
 *
 * Logique sans DOM, testée dans Node (`tests/atelier-relations.test.ts`).
 */
import type { Content, PlaceContent } from '../donnees/charger';
import type { PlaceState } from '../etat/lieu';
import type { WorldState } from '../etat/monde';
import { boxOf, decoOf, placementRefusal, snap } from '../simulation/logement/pose';
import { HOUSING_TUNING } from '../simulation/logement/reglages';
import { footprintOf } from '../simulation/noyau/obstacles';
import { housingFor, REFUSAL_TEXT } from './calques';
import { AtelierError } from './erreur';
import { type OpenSpace, round } from './donnees';
import { backWall, type RelationBox, wallsTouched } from './relations';
import type { PlaceCandidate, PlacesOptions, PlacesReport, Quarter } from './types';

/** Réglages du classement (aucun ne touche au jeu). */
const PLACES_RANKING = {
  /** Points pour un dos contre le mur, pour un coin, et au plus pour l'éloignement des portes. */
  backToWall: 3,
  corner: 1,
  doorDistance: 1,
  /** Distance d'une porte au-delà de laquelle on ne gagne plus rien (m). */
  doorReach: 3,
  defaultMax: 40,
} as const;

const QUARTERS: readonly Quarter[] = [0, 1, 2, 3];

export interface PlacesInput {
  readonly content: Content;
  readonly place: PlaceContent;
  readonly state: PlaceState;
  readonly world: WorldState;
  readonly space: OpenSpace;
  readonly pieces: readonly { readonly nom: string; readonly box: RelationBox }[];
  readonly options: PlacesOptions;
}

export interface PlacesResult {
  /** Le rapport, dans le repère ouvert. */
  readonly report: Omit<PlacesReport, 'duree'>;
  /** Toutes les places possibles, classées, dans le repère de la carte (pour le calque). */
  readonly onMap: readonly PlaceCandidate[];
}

export function findPlaces(input: PlacesInput): PlacesResult {
  const { content, place, state, world, space, options } = input;
  const def = content.props[options.type];
  if (def === undefined)
    throw new AtelierError(`places: type de meuble inconnu « ${options.type} »`);
  if (space.interior === null)
    throw new AtelierError('places: ouvre un intérieur (--dans <intérieur>)');
  const found = housingFor(place, space);
  if (found === null) throw new AtelierError('places: aucun logement ni pièce ici');
  const r = space.rect;
  const room: RelationBox = { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
  const piece =
    options.piece === undefined
      ? null
      : (input.pieces.find((p) => p.nom === options.piece) ?? null);
  if (options.piece !== undefined && piece === null)
    throw new AtelierError(
      `places: pièce inconnue « ${options.piece} » (connues: ${input.pieces.map((p) => `« ${p.nom} »`).join(', ') || 'aucune'})`,
    );
  const area = piece?.box ?? room;
  const rotations =
    options.rotation === undefined || options.rotation === 'toutes' ? QUARTERS : [options.rotation];
  const exclude = new Set<string>(options.pour === undefined ? [] : [options.pour]);
  if (options.pour !== undefined)
    for (const object of place.map.objects) if (object.on === options.pour) exclude.add(object.id);
  const doors = [found.housing.entrance, ...found.housing.doors];
  const wallLayer = decoOf(def).layer === 'wall' || decoOf(def).layer === 'floor';
  const step = HOUSING_TUNING.gridStep;
  const eps = 1e-6;
  const refusals: Record<string, number> = {};
  const ok: PlaceCandidate[] = [];
  let tries = 0;
  for (const rotation of rotations) {
    const size = footprintOf(def, rotation);
    for (
      let y = snap(area.y0 + size.h / 2, size.h, step);
      y + size.h / 2 <= area.y1 + eps;
      y += step
    )
      for (
        let x = snap(area.x0 + size.w / 2, size.w, step);
        x + size.w / 2 <= area.x1 + eps;
        x += step
      ) {
        if (x - size.w / 2 < area.x0 - eps || y - size.h / 2 < area.y0 - eps) continue;
        tries += 1;
        const refusal = placementRefusal({
          content,
          place,
          state,
          world,
          housing: found.housing,
          candidate: { type: options.type, x, y, rotation },
          exclude,
        });
        if (refusal !== null) {
          const text = REFUSAL_TEXT[refusal];
          refusals[text] = (refusals[text] ?? 0) + 1;
          continue;
        }
        const box = boxOf(def, { x, y, rotation });
        const notes: string[] = [];
        let score = 0;
        const back = wallLayer ? backWall(box, room, rotation) : null;
        if (back !== null) {
          score += PLACES_RANKING.backToWall;
          notes.push(`dos au mur ${back}`);
        }
        if (wallsTouched(box, room).length >= 2) {
          score += PLACES_RANKING.corner;
          notes.push('dans un coin');
        }
        const nearest = Math.min(
          ...doors.map((d) => Math.hypot(d.x - x, d.y - y)),
          Number.POSITIVE_INFINITY,
        );
        if (Number.isFinite(nearest)) {
          const share = Math.min(1, nearest / PLACES_RANKING.doorReach);
          score += share * PLACES_RANKING.doorDistance;
          notes.push(`porte à ${String(Math.round(nearest * 10) / 10)} m`);
        }
        const inPiece = input.pieces.find(
          (p) =>
            box.x0 >= p.box.x0 - eps &&
            box.x1 <= p.box.x1 + eps &&
            box.y0 >= p.box.y0 - eps &&
            box.y1 <= p.box.y1 + eps,
        );
        if (inPiece !== undefined) notes.push(`pièce « ${inPiece.nom} »`);
        ok.push({ x, y, rotation, score: round(score), notes });
      }
  }
  ok.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x || a.rotation - b.rotation);
  const max = options.max ?? PLACES_RANKING.defaultMax;
  const o = space.origin;
  return {
    report: {
      type: options.type,
      espace: space.interior,
      piece: piece?.nom ?? null,
      essais: tries,
      possibles: ok.length,
      refus: refusals,
      places: ok.slice(0, max).map((c) => ({ ...c, x: round(c.x - o.x), y: round(c.y - o.y) })),
    },
    onMap: ok,
  };
}
