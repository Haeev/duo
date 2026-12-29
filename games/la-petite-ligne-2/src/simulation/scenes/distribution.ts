/**
 * Qui la scène en cours retient: tant qu'elle se joue, ceux qui y parlent ou y marchent ne suivent
 * plus leur planning (sinon l'un d'eux tourne le dos en pleine réplique quand son heure change).
 * Une scène qui n'a pas commencé (elle attend les joueurs ailleurs) ou délaissée ne retient personne.
 */
import type { SceneDef, SceneRun } from '../../donnees/schemas/scene';
import type { SimContext } from '../noyau/systemes';
import { castStays, idleFor } from './attente';
import { SCENE_WAITING } from './reglages';

/**
 * `free`: hors de la scène. `cast`: il y joue, son planning attend; un trajet déjà commencé
 * s'achève. `placed`: la scène l'a mené à sa place, il n'en bouge plus.
 */
export type SceneHold = 'free' | 'cast' | 'placed';

/** Pour chaque habitant de la distribution, le premier temps qui le déplace (`Infinity`: aucun). */
const casts = new WeakMap<SceneDef, ReadonlyMap<string, number>>();

function castOf(scene: SceneDef): ReadonlyMap<string, number> {
  const known = casts.get(scene);
  if (known !== undefined) return known;
  const cast = new Map<string, number>();
  scene.beats.forEach((beat, i) => {
    if (beat.do !== 'say' && beat.do !== 'walk' && beat.do !== 'emote') return;
    const first = cast.get(beat.who) ?? Number.POSITIVE_INFINITY;
    cast.set(beat.who, beat.do === 'walk' ? Math.min(first, i) : first);
  });
  casts.set(scene, cast);
  return cast;
}

export function sceneHold(
  look: Pick<SimContext, 'world' | 'content' | 'dt'>,
  villager: string,
): SceneHold {
  const run = look.world.common.story?.scene ?? null;
  const own = run === null ? 'free' : holdOf(look, run, villager);
  return own === 'free' && stillAwaited(look, villager) ? 'placed' : own;
}

/**
 * Une scène rangée dont l'heure est passée peut encore reprendre ce soir: ses acteurs restent, comme
 * si elle tenait la place. L'écarter pour ce soir ferait perdre la fête à qui répond à l'appel.
 */
function stillAwaited(
  look: Pick<SimContext, 'world' | 'content' | 'dt'>,
  villager: string,
): boolean {
  const { place, story } = look.world.common;
  return (
    story?.paused?.some((run) => {
      const scene = run.place === place ? look.content.places[place]?.scenes[run.id] : undefined;
      return (
        scene !== undefined && castOf(scene).has(villager) && castStays(look, scene, run, villager)
      );
    }) === true
  );
}

function holdOf(
  look: Pick<SimContext, 'world' | 'content' | 'dt'>,
  run: SceneRun,
  villager: string,
): SceneHold {
  const scene = look.content.places[run.place]?.scenes[run.id];
  const walksAt = scene === undefined ? undefined : castOf(scene).get(villager);
  if (scene === undefined || walksAt === undefined) return 'free';
  if (scene.beats[run.beat]?.do === 'await') {
    if (castStays(look, scene, run, villager)) return 'placed';
    if (run.beat === 0 || idleFor(look, run) >= SCENE_WAITING.idleSeconds) return 'free';
  }
  return walksAt <= run.beat ? 'placed' : 'cast';
}
