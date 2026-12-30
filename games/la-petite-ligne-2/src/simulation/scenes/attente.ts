/**
 * Scènes qui attendent les joueurs. Une seule scène se joue à la fois, mais celle qui n'attend
 * qu'une venue (« allez à la remise ») ne retient pas les autres: elle cède la place à une scène
 * prête, se range dans `story.paused` avec son temps en cours et ses rôles, et revient quand la
 * place est libre, ou dès qu'un joueur arrive à son rendez-vous. Lectures pures: `lecteur.ts`
 * seul écrit l'état.
 */
import type { BeatDef, GestureDef, SceneDef, SceneRun } from '../../donnees/schemas/scene';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look as BrickLook } from '../briques/types';
import { evaluateStepAll } from '../quetes/conditions';
import { STORY } from '../quetes/reglages';
import { interiorAt } from '../lieux/portes';
import { minutesSinceDawn } from '../monde/calendrier';
import type { SimContext } from '../noyau/systemes';
import { SCENE_WAITING } from './reglages';
import { playerOfRole, type RoleHolder } from './roles';

type AwaitBeat = Extract<BeatDef, { do: 'await' }>;
type Part = AwaitBeat['parts'][number];
type Look = Pick<SimContext, 'world' | 'content' | 'dt'>;
type Place = Pick<BrickLook, 'world' | 'content'>;

/** L'attente où en est cette scène, `null` si elle n'attend pas les joueurs. */
export function awaitOf(def: SceneDef, run: Pick<SceneRun, 'beat'>): AwaitBeat | null {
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

/** Ce joueur (`null`: l'un ou l'autre) est-il au rendez-vous de cette partie ? `null`: elle n'en a pas. */
function atPost(look: Place, part: Part, actor: PlayerIndex | null): boolean | null {
  const places = placesOf(part);
  if (places.length === 0) return null;
  return evaluateStepAll({ world: look.world, content: look.content, actor }, places);
}

/** Le joueur de cette partie est-il à son rendez-vous ? `null`: elle n'en donne pas. */
export function isThere(look: Place, run: RoleHolder, part: Part): boolean | null {
  return atPost(look, part, playerOfRole(run, part.role));
}

/** Parties de cette attente dont le joueur est déjà à son rendez-vous. */
export function peopleThere(look: Place, run: RoleHolder, beat: AwaitBeat): number {
  return beat.parts.filter((part) => isThere(look, run, part) === true).length;
}

/**
 * Points où la scène se joue à ce temps: les rendez-vous de l'attente en cours, sinon ceux de la
 * dernière attente, sinon celui de son déclencheur. Un geste sans lieu (« pompe ») se fait là.
 */
function stageOf(def: SceneDef, beat: number): readonly string[] {
  const points = (conditions: Part['done']): string[] =>
    conditions.flatMap((c) => (c.type === 'reach' ? [c.point] : []));
  for (let i = Math.min(beat, def.beats.length - 1); i >= 0; i--) {
    const at = def.beats[i];
    if (at?.do !== 'await') continue;
    const found = at.parts.flatMap((part) => points(placesOf(part)));
    if (found.length > 0) return found;
  }
  return points(def.trigger?.when ?? []);
}

/**
 * Là où ce rôle fait un geste sans lieu: son dernier rendez-vous (la porte du moulin où il vient
 * d'aller), sinon les points de la scène. Vide: la scène n'a pas de lieu, le geste se fait partout.
 */
function gestureSpots(def: SceneDef, beat: number, role: Part['role']): readonly string[] {
  for (let i = Math.min(beat, def.beats.length - 1); i >= 0; i--) {
    const at = def.beats[i];
    if (at?.do !== 'await') continue;
    const own = at.parts.filter((part) => part.role === role).flatMap(placesOf);
    const points = own.flatMap((c) => (c.type === 'reach' ? [c.point] : []));
    if (points.length > 0) return points;
  }
  return stageOf(def, beat);
}

/** Le point d'un geste sans lieu le plus proche de ce joueur, `null`: il se fait partout. */
export function gestureSpot(
  look: Place,
  run: Pick<SceneRun, 'id' | 'place' | 'beat'>,
  role: Part['role'],
  player: PlayerIndex,
): { readonly point: string; readonly radius: number; readonly distance: number } | null {
  const place = look.content.places[run.place];
  const def = place?.scenes[run.id];
  const { x, y } = look.world.players[player].body;
  let best: { point: string; radius: number; distance: number } | null = null;
  for (const point of def === undefined ? [] : gestureSpots(def, run.beat, role)) {
    const at = place?.map.points[point];
    if (at === undefined) continue;
    const distance = Math.hypot(at.x - x, at.y - y);
    if (best === null || distance < best.distance)
      best = { point, radius: SCENE_WAITING.stageRadius, distance };
  }
  return best;
}

/** Ce joueur est-il là où se fait son geste sans lieu (`hold`, `press`) ? */
export function atGesture(
  look: Place,
  run: Pick<SceneRun, 'id' | 'place' | 'beat'>,
  role: Part['role'],
  player: PlayerIndex,
): boolean {
  const spot = gestureSpot(look, run, role, player);
  return spot === null || spot.distance <= spot.radius;
}

/**
 * Ce joueur est-il encore là où la scène l'a pris ? Le final part à 25 m de la barrière: un couple
 * devant sa maison lit la consigne, il n'est pas parti.
 */
export function whereItBegan(look: Place, def: SceneDef, player: PlayerIndex): boolean {
  const places = (def.trigger?.when ?? []).flatMap((c) =>
    c.type === 'reach'
      ? [
          {
            ...c,
            who: 'one' as const,
            radius: Math.max(c.radius ?? STORY.reachRadius, SCENE_WAITING.nearbyRadius),
          },
        ]
      : [],
  );
  if (places.length === 0) return false;
  return evaluateStepAll({ world: look.world, content: look.content, actor: player }, places);
}

/** Cet endroit est-il là où la scène se joue ? */
function nearStage(
  look: Place,
  def: SceneDef,
  run: Pick<SceneRun, 'place' | 'beat'>,
  { x, y }: { readonly x: number; readonly y: number },
): boolean {
  const map = look.content.places[run.place]?.map;
  return stageOf(def, run.beat).some((name) => {
    const at = map?.points[name];
    return at !== undefined && Math.hypot(at.x - x, at.y - y) <= SCENE_WAITING.stageRadius;
  });
}

/** Ce joueur est-il là où la scène se joue ? */
function onStage(
  look: Place,
  def: SceneDef,
  run: Pick<SceneRun, 'place' | 'beat'>,
  player: PlayerIndex,
): boolean {
  return nearStage(look, def, run, look.world.players[player].body);
}

/**
 * Derniers pas où un joueur était à la scène: `here`, sur place (la scène tient sa place et ses
 * acteurs); `nearby`, encore dans le secteur qui l'a déclenchée (elle ne s'abandonne pas). Chez
 * l'hôte seul, hors de l'état: une partie rouverte les compte depuis son premier pas.
 */
interface Presence {
  here: number;
  nearby: number;
  /** Dernier pas où quelqu'un faisait le geste demandé. */
  gesture: number;
  /** Dernier pas où une partie de l'attente a été gagnée pour de bon, et combien le sont (`won`). */
  progress: number;
  done: number;
  /** L'attente (`run.since`) où chacun a déjà été à son poste: les délais sont partis de là. */
  met: number | null;
  /** Passé `struggleSeconds`, l'essai qui arrête encore l'heure; `null`: aucun. */
  spare: number | null;
  /** L'attente (`run.since`) où une arrivée au point a déjà compté; `null`: aucune. */
  arrived: number | null;
  /** Temps de retour (s) laissé en plus à qui revient d'une autre scène (`walkBack`). */
  walk: number;
}
const presences = new WeakMap<SceneRun, Presence>();

/**
 * Combien de parties sont gagnées pour de bon. Un geste à faire ensemble ne l'est qu'à deux: l'appui d'un
 * seul compte un instant pour réussi, puis se perd (EL08).
 */
function won(look: Place, run: SceneRun): number {
  const def = look.content.places[run.place]?.scenes[run.id];
  const beat = def === undefined ? null : awaitOf(def, run);
  return run.parts.filter(
    (ok, i) => ok && (beat?.together === undefined || beat.parts[i]?.gesture === undefined),
  ).length;
}

/** Chacun est-il là où son geste se fait (ou l'a-t-il déjà réussi) ? Faux si aucun n'est demandé. */
export function allAtGesture(look: Place, run: Called, beat: AwaitBeat): boolean {
  if (!beat.parts.some((part) => part.gesture !== undefined)) return false;
  return beat.parts.every((part, i) => {
    if (run.parts[i] === true) return true;
    const player = playerOfRole(run, part.role);
    const there = isThere(look, run, part);
    if (there !== null || part.gesture === undefined || player === null) return there !== false;
    return atGesture(look, run, part.role, player);
  });
}

function presenceOf(look: Look, run: SceneRun): Presence {
  const known = presences.get(run);
  if (known !== undefined) return known;
  const fresh = {
    here: look.world.tick,
    nearby: look.world.tick,
    gesture: look.world.tick,
    progress: look.world.tick,
    done: won(look, run),
    met: null,
    spare: null,
    arrived: null,
    walk: 0,
  };
  presences.set(run, fresh);
  return fresh;
}

/** Quelqu'un commence le geste (relâché, peut-être, avant le prochain contrôle) ou tente un choix. */
export function noteGesture(look: Look, run: SceneRun): void {
  const seen = presenceOf(look, run);
  const def = look.content.places[run.place]?.scenes[run.id];
  const parts = (def === undefined ? null : awaitOf(def, run))?.parts ?? [];
  // Arriver à son point (`stand`, pas encore daté) compte une fois par attente: entrer et sortir en
  // boucle figerait l'heure.
  const arrives = parts.some((p, i) => {
    const g = run.gestures?.[i];
    return p.gesture?.type === 'stand' && g?.down === true && g.since === null;
  });
  if (arrives && seen.arrived === run.since) return;
  if (arrives) seen.arrived = run.since;
  seen.gesture = look.world.tick;
  // Après cinq minutes sans réussir, cet essai arrête l'heure à lui seul: les suivants ne prolongent pas.
  if (strugglingFor(look, run) >= SCENE_WAITING.struggleSeconds && !spared(look, run, seen))
    seen.spare = look.world.tick;
}

/**
 * Quelqu'un fait-il le geste demandé ? Se tenir au point (`stand`) n'en est pas un: on y reste. Ni un
 * geste déjà réussi, chacun pour soi: plus personne ne le suit.
 */
function inGesture(def: SceneDef, run: SceneRun): boolean {
  const beat = awaitOf(def, run);
  const parts = beat?.parts ?? [];
  return parts.some(
    (p, i) =>
      p.gesture?.type !== 'stand' &&
      run.gestures?.[i]?.down === true &&
      (run.parts[i] !== true || beat?.together !== undefined),
  );
}

function spared(look: Look, run: SceneRun, seen: Presence): boolean {
  return seen.spare !== null && since(look, run, seen.spare) < SCENE_WAITING.untriedSeconds;
}

/**
 * Les essais arrêtent-ils encore l'heure ? Un essai récent, et moins de cinq minutes sans réussir; au-delà,
 * chaque nouvel essai l'arrête `untriedSeconds`, puis elle repart (question 75).
 */
export function stillTrying(look: Look, run: SceneRun): boolean {
  const { untriedSeconds, struggleSeconds } = SCENE_WAITING;
  if (untriedFor(look, run) >= untriedSeconds) return false;
  return strugglingFor(look, run) < struggleSeconds || spared(look, run, presenceOf(look, run));
}

/** À appeler à chaque contrôle: note si quelqu'un est à son poste, sur place, ou fait le geste. */
export function notePresence(look: Look, def: SceneDef, run: SceneRun): void {
  const beat = awaitOf(def, run);
  if (beat === null) return;
  const busy = inGesture(def, run);
  const here =
    busy ||
    peopleThere(look, run, beat) > 0 ||
    ([0, 1] as const).some((p) => onStage(look, def, run, p));
  const seen = presenceOf(look, run);
  // Une touche gardée tient le compte des 90 s, sans être un nouvel essai (`noteGesture`).
  if (busy) seen.gesture = look.world.tick;
  const done = won(look, run);
  if (done !== seen.done) Object.assign(seen, { done, progress: look.world.tick });
  if (seen.met !== run.since && allAtGesture(look, run, beat))
    Object.assign(seen, {
      met: run.since,
      gesture: look.world.tick,
      progress: look.world.tick,
    });
  if (here) Object.assign(seen, { here: look.world.tick, walk: 0 });
  if (here || ([0, 1] as const).some((p) => whereItBegan(look, def, p)))
    seen.nearby = look.world.tick;
}

function since(look: Look, run: SceneRun, tick: number): number {
  return (look.world.tick - Math.max(run.since, tick)) * look.dt;
}

/** Depuis combien de temps (s) personne n'est sur place, à cette attente. */
export function idleFor(look: Look, run: SceneRun): number {
  return since(look, run, presenceOf(look, run).here);
}

/** Depuis combien de temps (s) personne n'essaie le geste demandé, au plus tôt chacun à son poste. */
export function untriedFor(look: Look, run: SceneRun): number {
  return since(look, run, presenceOf(look, run).gesture);
}

/** Depuis combien de temps (s) cette attente demande ses gestes sans qu'aucun n'aboutisse. */
function strugglingFor(look: Look, run: SceneRun): number {
  return since(look, run, presenceOf(look, run).progress);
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
  return away || idleFor(look, run) >= SCENE_WAITING.idleSeconds;
}

/**
 * Un joueur est-il devant la scène ? Sur place, à son poste, ou encore là où elle l'a pris. Une
 * scène sans lieu se joue où qu'ils soient.
 */
export function someoneWatches(look: Place, def: SceneDef, run: SceneRun): boolean {
  if (stageOf(def, run.beat).length === 0) return true;
  const beat = awaitOf(def, run);
  if (beat !== null && peopleThere(look, run, beat) > 0) return true;
  return ([0, 1] as const).some((p) => onStage(look, def, run, p) || whereItBegan(look, def, p));
}

/** Heure dans la fenêtre d'un déclencheur (elle peut passer minuit). */
export function inWindow(minutes: number, at: number): boolean {
  const late = (minutes - at + 1440) % 1440;
  return late < STORY.triggerLateMinutes;
}

/** Minutes de jeu écoulées depuis la fin de ses heures, fête ou pas; 0: elle y est encore. */
function minutesPast(look: Place, { trigger }: SceneDef): number {
  if (trigger === null) return 0;
  const ctx = { world: look.world, content: look.content, actor: null };
  const past = (end: number): number => (look.world.minutes - end + 1440) % 1440;
  let late = 0;
  if (trigger.at !== null && !inWindow(look.world.minutes, trigger.at))
    late = past(trigger.at + STORY.triggerLateMinutes);
  for (const c of trigger.when)
    if (c.type === 'time_is' && !evaluateStepAll(ctx, [c])) late = Math.max(late, past(c.to));
  return late;
}

/** Minutes de jeu écoulées depuis la fin de la fenêtre d'un déclencheur; 0: elle y est encore. */
function minutesLate(look: Place, def: SceneDef): number {
  const ctx = { world: look.world, content: look.content, actor: null };
  // La fête est finie: rien à attendre d'elle avant la prochaine.
  const over = def.trigger?.when.some((c) => c.type === 'event_is' && !evaluateStepAll(ctx, [c]));
  return over === true ? Number.POSITIVE_INFINITY : minutesPast(look, def);
}

/**
 * Le jour où ses heures ont fini: celui de la veille si l'aube est passée depuis (5 h 55, puis
 * 6 h 01). Le dernier appel d'une même fois garde ainsi le même jour.
 */
export function dayItClosed(look: Place, def: SceneDef): number {
  const { day } = look.world.common;
  const sinceDawn = minutesSinceDawn(look.content, look.world.minutes);
  return sinceDawn < minutesPast(look, def) ? day - 1 : day;
}

/** L'heure (minute du jour) où une scène rangée derrière une autre cesse d'attendre son tour. */
export function waitsUntil(look: Place, def: SceneDef): number {
  const closed = look.world.minutes - minutesPast(look, def);
  return (((Math.round(closed) + SCENE_WAITING.onStageMinutes) % 1440) + 1440) % 1440;
}

/** Cette attente peut-elle s'abandonner ? Elle a un lieu, et rien d'écrit avant elle. */
function canMiss(def: SceneDef, run: Pick<SceneRun, 'beat'>): boolean {
  const somewhere = awaitOf(def, run)?.parts.some(
    (part) =>
      placesOf(part).length > 0 ||
      (part.gesture !== undefined && gestureSpots(def, run.beat, part.role).length > 0),
  );
  return somewhere === true && !def.beats.slice(0, run.beat).some((b) => b.do === 'effects');
}

/**
 * Ce que le dernier appel demande à un joueur: `finish`, son geste est à sa portée; `go`, il est à
 * la scène mais pas à son poste; `back`, il est parti; `call`, tout dépend de l'autre, qui n'est pas
 * à son poste; `wait`, l'autre y est, et c'est à lui de finir.
 */
export interface LastCall {
  readonly ask: 'finish' | 'go' | 'back' | 'call' | 'wait';
  /** L'autre joueur en est au même point: on leur dit « vous ». */
  readonly both: boolean;
}

type Called = Pick<SceneRun, 'id' | 'place' | 'beat' | 'roleA'> & {
  readonly parts: readonly [boolean, boolean];
};

/** Ce qui reste à faire à ce joueur dans cette attente. */
function pendingParts(run: Called, beat: AwaitBeat, player: PlayerIndex): readonly Part[] {
  return beat.parts.filter((part, i) => {
    const holder = playerOfRole(run, part.role);
    return run.parts[i] !== true && (holder === null || holder === player);
  });
}

/** Ce joueur est-il là où il doit faire chacune de ces parties ? */
function ready(look: Place, run: Called, parts: readonly Part[], player: PlayerIndex): boolean {
  return parts.every(
    (part) => atPost(look, part, player) ?? atGesture(look, run, part.role, player),
  );
}

/** Ses heures sont-elles finies depuis plus de `onStageMinutes`, la borne de toute attente ? */
export function sceneIsStale(look: Place, def: SceneDef): boolean {
  return minutesPast(look, def) > SCENE_WAITING.onStageMinutes;
}

/**
 * Rangée, et son attente finie (`waitsUntil`), souvent d'un coup: la nuit dormie. Elle ne reprendra
 * plus: l'appeler donnerait une heure de la veille.
 */
function waitedTooLong(look: Place, def: SceneDef, run: Pick<Called, 'id' | 'place'>): boolean {
  const shelved = look.world.common.story?.paused?.some(
    (r) => r.id === run.id && r.place === run.place,
  );
  return shelved === true && sceneIsStale(look, def);
}

/** Le dernier appel de cette attente court-il ? Le même pour les deux: qui est sur place la retient. */
export function lastCallRuns(look: Place, def: SceneDef, run: Called): boolean {
  const beat = awaitOf(def, run);
  if (beat === null || !canMiss(def, run) || waitedTooLong(look, def, run)) return false;
  const { onStageMinutes, nearbyMinutes, warningMinutes } = SCENE_WAITING;
  const here =
    peopleThere(look, run, beat) > 0 || ([0, 1] as const).some((p) => onStage(look, def, run, p));
  const nearby = ([0, 1] as const).some((p) => whereItBegan(look, def, p));
  const limit = here ? onStageMinutes : nearby ? nearbyMinutes : 0;
  return minutesLate(look, def) > Math.max(0, limit - warningMinutes);
}

/**
 * La scène va s'arrêter: on prévient `warningMinutes` avant, et chacun lit ce que lui peut faire.
 * Vaut aussi pour une scène rangée.
 */
export function lastCall(
  look: Place,
  def: SceneDef,
  run: Called,
  me: PlayerIndex,
): LastCall | null {
  const beat = awaitOf(def, run);
  if (beat === null || !lastCallRuns(look, def, run)) return null;
  const away = (p: PlayerIndex): boolean => !onStage(look, def, run, p);
  const askOf = (p: PlayerIndex): LastCall['ask'] => {
    const other = p === 0 ? 1 : 0;
    const [mine, theirs] = [pendingParts(run, beat, p), pendingParts(run, beat, other)];
    const otherReady = ready(look, run, theirs, other);
    if (mine.length > 0) {
      if (!ready(look, run, mine, p)) return away(p) ? 'back' : 'go';
      return beat.together !== undefined && !otherReady ? 'call' : 'finish';
    }
    return otherReady ? 'wait' : 'call';
  };
  const other = me === 0 ? 1 : 0;
  const ask = askOf(me);
  return { ask, both: askOf(other) === ask };
}

/**
 * Comment une scène rangée peut encore reprendre, vu de ce joueur: `mine`, il va faire sa consigne;
 * `other`, sa part est faite, tout dépend de l'autre; `after`, elle reprendra quand celle qui se
 * joue sera finie; `over`, rien ne la rouvre à temps.
 */
export type WayBack =
  | {
      readonly kind: 'mine';
      readonly hint: string;
      /** La scène en cours, que l'autre tient à son poste: tant qu'il y est, rien ne reprend. */
      readonly heldBy: SceneDef | null;
      /** La scène en cours, que ce joueur-ci tient à son poste. */
      readonly holding: SceneDef | null;
    }
  | {
      readonly kind: 'other';
      readonly hint: string;
      /** La scène en cours, que ce joueur-ci tient à son poste: c'est lui qui bloque la reprise. */
      readonly holding: SceneDef | null;
    }
  | { readonly kind: 'after'; readonly current: SceneDef }
  | { readonly kind: 'over' };

export function wayBack(look: Place, def: SceneDef, run: Called, me: PlayerIndex): WayBack {
  const beat = awaitOf(def, run);
  const { story } = look.world.common;
  // Un départ demandé passe avant toute reprise.
  if (beat === null || story?.departure !== undefined) return { kind: 'over' };
  const current = story?.scene ?? null;
  const playing = current === null ? undefined : defOf(look, current);
  if (!canCutIn(look, run, beat))
    return playing === undefined ? { kind: 'over' } : { kind: 'after', current: playing };
  const mine = pendingParts(run, beat, me)[0];
  const other = me === 0 ? 1 : 0;
  if (mine !== undefined)
    return {
      kind: 'mine',
      hint: mine.hint,
      heldBy: heldByOther(look, me),
      holding: heldByOther(look, other),
    };
  const theirs = pendingParts(run, beat, other)[0];
  return theirs === undefined
    ? { kind: 'over' }
    : { kind: 'other', hint: theirs.hint, holding: heldByOther(look, other) };
}

function defOf(look: Place, run: Pick<SceneRun, 'id' | 'place'>): SceneDef | undefined {
  return look.content.places[run.place]?.scenes[run.id];
}

/** La scène en cours si l'autre joueur y est à son poste (`returningScene` ne lui prend pas la place). */
function heldByOther(look: Place, me: PlayerIndex): SceneDef | null {
  const run = look.world.common.story?.scene ?? null;
  const def = run === null ? undefined : look.content.places[run.place]?.scenes[run.id];
  const beat = run === null || def === undefined ? null : awaitOf(def, run);
  if (run === null || def === undefined || beat === null) return null;
  const other = me === 0 ? 1 : 0;
  const held = beat.parts.some(
    (part) => playerOfRole(run, part.role) !== me && atPost(look, part, other) === true,
  );
  return held ? def : null;
}

/**
 * Cette scène rangée peut-elle reprendre avant la fin de celle qui se joue ? Sans rendez-vous, y
 * revenir ne la rouvre pas (`returningScene`).
 */
function canCutIn(look: Place, run: Pick<Called, 'parts'>, beat: AwaitBeat): boolean {
  return hasMeeting(run, beat) && stageCanYield(look);
}

/** Cette scène est-elle rangée sans rien pouvoir faire d'autre qu'attendre la fin de l'autre ? */
function waitsItsTurn(look: Place, def: SceneDef, run: SceneRun): boolean {
  const { story } = look.world.common;
  const beat = awaitOf(def, run);
  if (beat === null || !story?.scene || story.departure !== undefined) return false;
  return story.paused?.includes(run) === true && !canCutIn(look, run, beat);
}

/** Temps laissé (s) pour revenir à cette scène, compté du joueur le plus loin. */
export function walkBack(look: Place, scene: string, beat: number): number {
  const at = look.content.places[look.world.common.place];
  const def = at?.scenes[scene];
  const spots = (def === undefined ? [] : stageOf(def, beat)).flatMap(
    (name) => at?.map.points[name] ?? [],
  );
  if (spots.length === 0) return 0;
  const far = look.world.players.map(({ body }) =>
    Math.min(...spots.map((spot) => Math.hypot(spot.x - body.x, spot.y - body.y))),
  );
  const { walkBackMargin, walkBackMaxSeconds } = SCENE_WAITING;
  const seconds = (Math.max(...far) / look.content.settings.movement.runSpeed) * walkBackMargin;
  return Math.min(seconds, walkBackMaxSeconds);
}

/** Cette attente envoie-t-elle encore quelqu'un quelque part ? */
function hasMeeting(run: Pick<Called, 'parts'>, beat: AwaitBeat): boolean {
  return beat.parts.some((part, i) => run.parts[i] !== true && placesOf(part).length > 0);
}

/**
 * La place se libérera-t-elle si les joueurs vont ailleurs ? Oui si elle est vide, ou tenue par une
 * scène qui attend une venue. Un geste sans rendez-vous ne cède qu'après `idleSeconds`: trop tard
 * pour un dernier appel. Lu pareil sur les deux machines.
 */
function stageCanYield(look: Place): boolean {
  const current = look.world.common.story?.scene ?? null;
  if (current === null) return true;
  const def = look.content.places[current.place]?.scenes[current.id];
  const beat = def === undefined ? null : awaitOf(def, current);
  return beat !== null && hasMeeting(current, beat);
}

/**
 * Passé son heure, la scène ne tient plus qu'au dernier appel: ceux qui y jouent et sont encore là
 * attendent la réponse au lieu de rentrer (sinon ils parleraient depuis chez eux). Qui marche ne
 * fait que passer.
 */
export function castStays(look: Place, def: SceneDef, run: SceneRun, villager: string): boolean {
  if (!canMiss(def, run) || minutesLate(look, def) === 0) return false;
  const v = look.world.places[run.place]?.villagers[villager];
  return v !== undefined && v.life?.pose !== 'walk' && nearStage(look, def, run, v.body);
}

/**
 * Scènes rangées dont le dernier appel court. Chez l'hôte seul : son début renvoie la tranche
 * « commun ». L'invité reçoit toutes les scènes rangées et calcule l'appel lui-même.
 */
const calling = new WeakSet<SceneRun>();

export function isCalling(run: SceneRun): boolean {
  return calling.has(run);
}

function noteCall(
  sim: Pick<SimContext, 'world' | 'content' | 'touch'>,
  def: SceneDef,
  run: SceneRun,
): void {
  const shelved = sim.world.common.story?.paused?.includes(run) === true;
  const runs = shelved && lastCallRuns(sim, def, run);
  if (runs === calling.has(run)) return;
  if (runs) calling.add(run);
  else calling.delete(run);
  sim.touch('common');
}

/** Pourquoi une scène s'abandonne: plus personne n'y est, ou qui est resté ne la finit pas. */
export type Missed = 'away' | 'late';

/**
 * L'heure de la scène (ou sa fête) est-elle passée pendant qu'elle attendait les joueurs quelque
 * part, à un rendez-vous ou pour un geste ? Alors on l'abandonne: son déclencheur la rejouera (pas
 * d'autorail en plein midi). Jamais après des effets (ils ne se rejouent pas), ni en plein geste.
 * Quelqu'un sur place la garde `onStageMinutes`, et plus tant qu'il essaie (`untriedSeconds`); quelqu'un dans le
 * secteur, `nearbyMinutes`. Une partie acquise n'y change rien: sinon le guet de 23 h reprendrait à
 * midi. Rangée sans pouvoir reprendre avant la fin d'une autre, elle attend son tour, au plus
 * `onStageMinutes`: l'absence ne se compte qu'ensuite, trajet du retour en plus. `null`: elle
 * continue.
 */
export function missedItsHour(
  look: Look & Pick<SimContext, 'touch'>,
  def: SceneDef,
  run: SceneRun,
): Missed | null {
  noteCall(look, def, run);
  if (!canMiss(def, run)) return null;
  const late = minutesLate(look, def);
  if (late === 0 || inGesture(def, run)) return null;
  // La nuit dormie a sauté la fin de son attente: rien à attendre de plus.
  const early = minutesSinceDawn(look.content, look.world.minutes) < SCENE_WAITING.onStageMinutes;
  if (early && waitedTooLong(look, def, run)) return 'away';
  const seen = presenceOf(look, run);
  // À l'horloge seule: la fête s'arrête parfois avec l'heure, l'attente ne fait que commencer.
  const past = minutesPast(look, def);
  if (past > 0 && past <= SCENE_WAITING.onStageMinutes && waitsItsTurn(look, def, run)) {
    const { tick } = look.world;
    Object.assign(seen, { here: tick, nearby: tick, walk: walkBack(look, run.id, run.beat) });
    return null;
  }
  // L'absence se compte depuis la fermeture: qui rentrait déjà garde le temps d'arriver.
  const closed = (late * look.content.settings.clock.secondsPerHour) / 60;
  const patience = SCENE_WAITING.idleSeconds + seen.walk;
  const away = (seconds: number): boolean => Math.min(seconds, closed) >= patience;
  if (!away(idleFor(look, run))) {
    // Jamais tant que l'heure est encore arrêtée (`tenue.ts`): le même délai, et le même choix.
    const beat = awaitOf(def, run);
    const trying =
      untriedFor(look, run) < SCENE_WAITING.untriedSeconds ||
      (beat !== null && thinkingTogether(look, run, beat));
    return late > SCENE_WAITING.onStageMinutes && !trying ? 'late' : null;
  }
  if (late > SCENE_WAITING.nearbyMinutes) return 'away';
  return away(since(look, run, seen.nearby)) ? 'away' : null;
}

/**
 * Un moment facultatif (`optional`) laissé en plein geste: plus personne sur place, ni dans la pièce où
 * il se joue. Il se range sans attendre qu'une autre scène prenne la place.
 */
export function leftBehind(look: Look, def: SceneDef, run: SceneRun): boolean {
  if (def.optional !== true || awaitOf(def, run) === null) return false;
  const place = look.content.places[run.place];
  if (place === undefined) return false;
  const rooms = stageOf(def, run.beat).map((name) => {
    const at = place.map.points[name];
    return at === undefined ? null : interiorAt(place, at.x, at.y);
  });
  return !([0, 1] as const).some((p) => {
    const { x, y } = look.world.players[p].body;
    const room = interiorAt(place, x, y);
    // Le hall du rez-de-chaussée touche le cinquième sur la carte: la pièce tranche avant la distance.
    return rooms.includes(room) && (room !== null || onStage(look, def, run, p));
  });
}

/** Les joueurs sont-ils revenus là où ce moment facultatif avait commencé, assis s'il le demandait ? */
function backAtTrigger(look: Look, def: SceneDef): boolean {
  const spots = (def.trigger?.when ?? []).filter((c) => c.type === 'reach' || c.type === 'posture');
  return evaluateStepAll({ world: look.world, content: look.content, actor: null }, spots);
}

/**
 * Rang dans `paused` de la scène à reprendre, `null`: aucune. Place libre: celle où quelqu'un est
 * attendu et présent, sinon la dernière rangée. Place tenue par une scène qui peut céder: seulement
 * une scène où quelqu'un est présent, et si personne ne l'est à celle qui se joue (pas de
 * va-et-vient quand chacun est à un rendez-vous différent). Un moment facultatif n'attend personne: il ne
 * revient que quand les joueurs sont de nouveau à son déclencheur.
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
    if (def?.optional === true) return beat !== null && backAtTrigger(look, def);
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
    if (defOf(run)?.optional !== true) last ??= i;
  }
  return current === null ? last : null;
}

type Choice = Extract<GestureDef, { type: 'choose' }>;

/** Le choix que cette attente demande encore à ce joueur, s'il est à son poste; `null`: aucun, ou trouvé. */
export function choicePart(
  look: Place,
  run: Called,
  beat: AwaitBeat,
  player: PlayerIndex,
): { readonly index: number; readonly gesture: Choice } | null {
  for (const [index, part] of beat.parts.entries()) {
    if (part.gesture?.type !== 'choose' || playerOfRole(run, part.role) !== player) continue;
    if (run.parts[index] === true) continue;
    if (isThere(look, run, part) !== false) return { index, gesture: part.gesture };
  }
  return null;
}

/**
 * Les deux joueurs cherchent-ils la réponse d'un choix affiché ? L'un devant ses options, l'autre à
 * son dernier rendez-vous (au pied du signal): se parler ne passe par aucune touche.
 */
export function thinkingTogether(look: Place, run: SceneRun, beat: AwaitBeat): boolean {
  return ([0, 1] as const).some((p) => {
    const asked = choicePart(look, run, beat, p);
    if (asked === null) return false;
    const other = p === 0 ? 1 : 0;
    return atGesture(look, run, other === run.roleA ? 'a' : 'b', other);
  });
}

/** Les touches 1 à 4 de ce joueur servent-elles à un choix de la scène, et non à sa barre ? */
export function choiceTakesKeys(look: Place, player: PlayerIndex): boolean {
  const run = look.world.common.story?.scene ?? null;
  if (run === null) return false;
  const beat = look.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  return beat?.do === 'await' && choicePart(look, run, beat, player) !== null;
}

/**
 * Le geste de touche que la scène demande à ce joueur, là où il est; `null`: aucun. La touche
 * d'action ne vise alors plus rien d'autre (parler à l'habitant d'en face couperait le geste). Loin
 * du rendez-vous, elle reste la touche de tous les jours. Vaut chez l'hôte et l'invité.
 */
export function gestureAsked(look: Place, player: PlayerIndex): 'hold' | 'press' | null {
  const run = look.world.common.story?.scene ?? null;
  if (run === null) return null;
  const beat = look.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  if (beat?.do !== 'await') return null;
  const asked = beat.parts.find((part) => {
    const type = part.gesture?.type;
    if (type !== 'hold' && type !== 'press') return false;
    if (playerOfRole(run, part.role) !== player) return false;
    return isThere(look, run, part) ?? atGesture(look, run, part.role, player);
  })?.gesture?.type;
  return asked === 'hold' || asked === 'press' ? asked : null;
}

export function gestureTakesKey(look: Place, player: PlayerIndex): boolean {
  return gestureAsked(look, player) !== null;
}
