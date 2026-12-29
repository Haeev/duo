/**
 * Où remonter dans une rame à quai: au bord de la voie, en face de soi. Un habitant qui repart
 * (le Contrôleur, Rosalie) y va et y disparaît, au lieu de s'effacer au milieu du quai.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { Look } from '../briques/types';
import { TRAINS } from './reglages-trains';
import { pointOn, project, trackOf, trainPoses, type TrainPose } from './trains';

/** Du flanc de la caisse au pied de qui monte (m): sur la bordure du quai, hors de l'emprise. */
const FOOTBOARD = 0.55;
/** On ne remonte pas au ras des tampons (m). */
const END_MARGIN = 2;

/**
 * Une rame pour qui s'en va: `here`, à quai ou en approche; `gone`, le lieu est desservi mais il
 * n'y en a pas (repartie, ou pas ce jour-là); `none`, aucun train ne dessert ce lieu.
 */
export function trainFor(look: Look, place: PlaceContent): 'here' | 'gone' | 'none' {
  const served = look.content.time.events[place.def.id]?.some((e) => e.train !== undefined);
  if (served !== true) return 'none';
  const pool: TrainPose[] = [];
  const count = trainPoses(look, place.def.id, look.world.minutes, pool);
  return pool.slice(0, count).some((pose) => pose.phase !== 'leaving') ? 'here' : 'gone';
}

export function footboardNear(
  look: Look,
  place: PlaceContent,
  x: number,
  y: number,
): { x: number; y: number } | null {
  const pool: TrainPose[] = [];
  const count = trainPoses(look, place.def.id, look.world.minutes, pool);
  const train = pool.slice(0, count).find((pose) => pose.phase === 'stopped');
  const track = train === undefined ? null : trackOf(place, train.track);
  if (train === undefined || track === null) return null;
  const s = Math.min(
    train.reachTo - END_MARGIN,
    Math.max(train.reachFrom + END_MARGIN, project(track, x, y)),
  );
  const rail = { x: 0, y: 0 };
  pointOn(track, s, rail);
  const away = Math.hypot(x - rail.x, y - rail.y);
  if (away < 1e-3) return null;
  const k = (TRAINS.halfWidth + FOOTBOARD) / away;
  return { x: rail.x + (x - rail.x) * k, y: rail.y + (y - rail.y) * k };
}
