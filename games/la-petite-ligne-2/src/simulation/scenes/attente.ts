/**
 * Scènes qui attendent les joueurs. Une seule scène se joue à la fois, mais celle qui n'attend
 * qu'une venue (« allez à la remise ») ne retient pas les autres: elle cède la place à une scène
 * prête, se range dans `story.paused` avec son temps en cours et ses rôles, et revient quand la
 * place est libre, ou dès qu'un joueur arrive à son rendez-vous. Lectures pures: `lecteur.ts`
 * seul écrit l'état.
 */
import type { BeatDef, SceneDef, SceneRun } from '../../donnees/schemas/scene';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look as BrickLook } from '../briques/types';
import { SIM_DT } from '../noyau/constantes';
import { evaluateStepAll } from '../quetes/conditions';
import { STORY } from '../quetes/reglages';
import type { SimContext } from '../noyau/systemes';
import { SCENE_WAITING } from './reglages';
import { playerOfRole, type RoleHolder } from './roles';

type AwaitBeat = Extract<BeatDef, { do: 'await' }>;
type Part = AwaitBeat['parts'][number];
type Look = Pick<SimContext, 'world' | 'content' | 'dt'>;
type Place = Pick<BrickLook, 'world' | 'content'>;

/** L'attente où en est cette scène, `null` si elle n'attend pas les joueurs. */
export function awaitOf(def: SceneDef, run: SceneRun): AwaitBeat | null {
  const beat = def.beats[run.beat];
  return beat?.do === 'await' ? beat : null;
}

/** Où la partie envoie son joueur: ses conditions `reach`, et le point d'un geste `stand`. */
function placesOf(part: Part): Part['done'] {
  const places = part.done.filter((c) => c.type === 'reach');
  const gesture = part.gesture;
  if (gesture?.type === 'stand')
    places.push({
      type: 'reach',
      point: gesture.point,
      who: 'one',
      radius: gesture.radius ?? STORY.reachRadius,
    });
  return places;
}

/** Le joueur de cette partie est-il à son rendez-vous ? `null`: elle n'en donne pas. */
function isThere(look: Place, run: RoleHolder, part: Part): boolean | null {
  const places = placesOf(part);
  if (places.length === 0) return null;
  const actor = playerOfRole(run, part.role);
  return evaluateStepAll({ world: look.world, content: look.content, actor }, places);
}

/** Parties de cette attente dont le joueur est déjà à son rendez-vous. */
export function peopleThere(look: Look, run: RoleHolder, beat: AwaitBeat): number {
  return beat.parts.filter((part) => isThere(look, run, part) === true).length;
}

function idleFor(look: Look, run: SceneRun): number {
  return (look.world.tick - run.since) * look.dt;
}

/**
 * La scène peut-elle laisser passer une autre ? Oui si elle attend quelqu'un qui n'est pas encore
 * venu, ou si son geste n'intéresse personne depuis `idleSeconds` (les joueurs sont partis).
 */
export function canYield(look: Look, def: SceneDef, run: SceneRun): boolean {
  const beat = awaitOf(def, run);
  if (beat === null) return false;
  if ((look.world.common.story?.paused?.length ?? 0) >= SCENE_WAITING.max) return false;
  const away = beat.parts.some(
    (part, i) => run.parts[i] !== true && isThere(look, run, part) === false,
  );
  if (away) return true;
  const acting = run.gestures?.some((g) => g.down) ?? false;
  return !acting && idleFor(look, run) >= SCENE_WAITING.idleSeconds;
}

/** Heure dans la fenêtre d'un déclencheur (elle peut passer minuit). */
export function inWindow(minutes: number, at: number): boolean {
  const late = (minutes - at + 1440) % 1440;
  return late < STORY.triggerLateMinutes;
}

/**
 * L'heure de la scène est-elle passée pendant qu'elle attendait une venue ? Alors on l'abandonne:
 * son déclencheur la rejouera à son heure (pas d'autorail en plein midi). Jamais après des effets
 * (ils ne se rejouent pas), ni avant `idleSeconds` (on est peut-être en chemin).
 */
export function missedItsHour(look: Look, def: SceneDef, run: SceneRun): boolean {
  const beat = awaitOf(def, run);
  const trigger = def.trigger;
  if (beat === null || trigger === null) return false;
  if (!beat.parts.some((part) => placesOf(part).length > 0)) return false;
  if (def.beats.slice(0, run.beat).some((b) => b.do === 'effects')) return false;
  if (idleFor(look, run) < SCENE_WAITING.idleSeconds) return false;
  if (trigger.at !== null && !inWindow(look.world.minutes, trigger.at)) return true;
  const hours = trigger.when.filter((c) => c.type === 'time_is');
  return !evaluateStepAll({ world: look.world, content: look.content, actor: null }, hours);
}

/**
 * Rang dans `paused` de la scène à reprendre, `null`: aucune. Place libre: celle où quelqu'un est
 * attendu et présent, sinon la dernière rangée. Place tenue par une scène qui peut céder: seulement
 * une scène où quelqu'un est présent, et si personne ne l'est à celle qui se joue (pas de
 * va-et-vient quand chacun est à un rendez-vous différent).
 */
export function returningScene(
  look: Look,
  defOf: (run: SceneRun) => SceneDef | null,
): number | null {
  const { story } = look.world.common;
  if (!story?.paused) return null;
  const { paused, scene: current } = story;
  const here = (run: SceneRun): boolean => {
    const def = defOf(run);
    const beat = def === null ? null : awaitOf(def, run);
    return beat !== null && peopleThere(look, run, beat) > 0;
  };
  if (current !== null) {
    const def = defOf(current);
    if (def === null || !canYield(look, def, current) || here(current)) return null;
  }
  let last: number | null = null;
  for (let i = paused.length - 1; i >= 0; i--) {
    const run = paused[i];
    if (run?.place !== look.world.common.place) continue;
    if (here(run)) return i;
    last ??= i;
  }
  return current === null ? last : null;
}

/**
 * La touche d'action de ce joueur sert-elle au geste que la scène lui demande ? Alors elle ne vise
 * plus rien d'autre (parler à l'habitant d'en face couperait le geste). Loin du rendez-vous, ou
 * devant un geste délaissé, elle reste la touche de tous les jours. Vaut chez l'hôte et l'invité.
 */
export function gestureTakesKey(look: Place, player: PlayerIndex): boolean {
  const run = look.world.common.story?.scene ?? null;
  if (run === null) return false;
  const beat = look.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  if (beat?.do !== 'await') return false;
  return beat.parts.some((part) => {
    const type = part.gesture?.type;
    if (type !== 'hold' && type !== 'press') return false;
    if (playerOfRole(run, part.role) !== player) return false;
    const there = isThere(look, run, part);
    return there ?? (look.world.tick - run.since) * SIM_DT < SCENE_WAITING.idleSeconds;
  });
}
