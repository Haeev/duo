/**
 * Lecteur de scènes (technique 3.3). L'hôte joue la scène temps par temps; son état
 * (`common.story.scene`) part chez l'invité, qui l'affiche en même temps. Les joueurs gardent la
 * main, l'heure et les besoins attendent (`tenue.ts`), une réplique ne retient jamais plus que
 * `maxLineSeconds`, et une reconnexion reprend au temps en cours (il est dans l'état et dans la
 * sauvegarde). Une scène quittée (changement de lieu) est abandonnée sans être comptée vue si son
 * déclencheur peut la rejouer; sinon, en cours comme en file, elle attend le retour. Une scène qui
 * attend une venue cède la place (`attente.ts`).
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  BeatDef,
  GestureDef,
  GestureRun,
  SceneDef,
  SceneRun,
} from '../../donnees/schemas/scene';
import { stepOut } from '../habitants/rentrer';
import { isOffstage } from '../../etat/habitants';
import type { WorldState } from '../../etat/monde';
import { doorChain } from '../lieux/traversee';
import { bodyCollides } from '../noyau/grille';
import { placeBlockers } from '../noyau/obstacles';
import type { SimContext } from '../noyau/systemes';
import type { RuleContext } from '../regles/conditions';
import { remember } from '../regles/memoire';
import { rideOf } from '../tramway/places';
import { evaluateStepAll, playersTogether } from '../quetes/conditions';
import { applyWithGifts } from '../quetes/dons';
import { applyStepEffects, type StoryHooks } from '../quetes/effets';
import { sceneKey, sceneSeenOn, storyOf } from '../quetes/faits';
import { STORY } from '../quetes/reglages';
import type { Spot } from '../voyage/arrivee';
import { holdInTheDark, someoneInTheDark } from '../voyage/noir';
import {
  atGesture,
  canYield,
  choicePart,
  leftBehind,
  inWindow,
  missedItsHour,
  noteGesture,
  type Missed,
  notePresence,
  peopleThere,
  returningScene,
  whereItBegan,
} from './attente';
import { SCENE_STAGING, SCENE_WAITING } from './reglages';
import { mendTrains } from './reprise';
import { audienceOf, playerOfRole } from './roles';
import { callTrain, releaseTrain, stepCalledTrain, trainIsStopped } from './trains';

/** Au-delà, une suite de temps instantanés est une faute de données: on reprend au pas suivant. */
const MAX_INSTANT_BEATS = 64;
/** Scènes en file au plus (`StoryStateSchema`). */
const QUEUE_MAX = 4;

function sceneDef(sim: SimContext, run: SceneRun): SceneDef | null {
  return sim.content.places[run.place]?.scenes[run.id] ?? null;
}

/** Une scène à son premier temps. */
function freshRun(id: string, place: string, roleA: PlayerIndex, since: number): SceneRun {
  return {
    id,
    place,
    beat: 0,
    since,
    roleA,
    read: [false, false],
    parts: [false, false],
    camera: null,
    fade: 'clear',
  };
}

function start(sim: SimContext, scene: SceneDef, by: PlayerIndex, hooks: StoryHooks): void {
  const story = storyOf(sim.world);
  story.scene = freshRun(scene.id, sim.world.common.place, by, sim.world.tick);
  sim.touch('common');
  sim.emit({ type: 'scene_started', scene: scene.id, roleA: by });
  sim.emit({ type: 'scene_beat', scene: scene.id, beat: 0 });
  runBeats(sim, hooks);
}

/** Range la scène en cours, à son temps; `false`: plus de place, elle reste. */
function suspend(sim: SimContext, run: SceneRun): boolean {
  const story = storyOf(sim.world);
  const paused = story.paused ?? [];
  if (paused.length >= SCENE_WAITING.max) return false;
  // Un geste en cours repart de zéro: ses pas de début ne valent plus rien au retour.
  delete run.gestures;
  // De même la moitié d'un geste ensemble: seule, elle ne vaut rien, et l'avis viserait l'autre.
  const beat = sceneDef(sim, run)?.beats[run.beat];
  if (beat?.do === 'await' && beat.together !== undefined) run.parts = [false, false];
  run.camera = null;
  story.paused = [...paused, run];
  story.scene = null;
  sim.touch('common');
  return true;
}

/** Reprend une scène rangée; celle qui se joue, s'il y en a une, prend sa place dans l'attente. */
function resume(sim: SimContext, index: number): void {
  const story = storyOf(sim.world);
  const run = story.paused?.[index];
  if (run === undefined) return;
  forget(sim, index);
  if (story.scene !== null && !suspend(sim, story.scene)) return;
  run.since = sim.world.tick;
  delete run.heldAt;
  story.scene = run;
  sim.touch('common');
}

/** Retire une scène rangée; la liste vide s'efface de l'état. */
function forget(sim: SimContext, index: number): void {
  const story = storyOf(sim.world);
  const left = (story.paused ?? []).filter((_, i) => i !== index);
  if (left.length === 0) delete story.paused;
  else story.paused = left;
  sim.touch('common');
}

/** Quelqu'un voyage en tram: il ne verrait rien de la scène, et la scène ne le verrait pas. */
function someoneRiding({ world }: SimContext): boolean {
  const place = world.places[world.common.place];
  return rideOf(place, 0) !== null || rideOf(place, 1) !== null;
}

/**
 * La place est-elle libre pour une autre scène (vide, ou tenue par une scène qui peut céder) ? Elle
 * attend que chacun soit descendu de sa rame.
 */
function stageFree(sim: SimContext): boolean {
  if (someoneRiding(sim)) return false;
  const run = sim.world.common.story?.scene ?? null;
  if (run === null) return true;
  const def = sceneDef(sim, run);
  return def !== null && canYield(sim, def, run);
}

/** Lance la scène; celle qui attendait sur la place se range. */
function takeStage(sim: SimContext, def: SceneDef, by: PlayerIndex, hooks: StoryHooks): boolean {
  const run = storyOf(sim.world).scene;
  if (run !== null && !suspend(sim, run)) return false;
  start(sim, def, by, hooks);
  return true;
}

/** Lance une scène du lieu, ou la met en file si une autre se joue. */
export function queueScene(
  sim: SimContext,
  scene: string,
  by: PlayerIndex,
  hooks: StoryHooks,
): boolean {
  const def = sim.content.places[sim.world.common.place]?.scenes[scene];
  if (def === undefined) return false;
  const story = storyOf(sim.world);
  if (story.scene?.id === scene || story.queue.includes(scene)) return false;
  const place = sim.world.common.place;
  if (story.paused?.some((run) => run.id === scene && run.place === place) === true) return false;
  if (
    (!def.together || playersTogether(sim.world)) &&
    stageFree(sim) &&
    takeStage(sim, def, by, hooks)
  )
    return true;
  settleQueue(sim);
  if (story.queue.length >= QUEUE_MAX && !makeRoom(sim)) return false;
  story.queue.push(scene);
  sim.touch('common');
  return true;
}

function finish(
  sim: SimContext,
  run: SceneRun,
  completed: boolean,
  missed: Missed | null = null,
): void {
  const story = storyOf(sim.world);
  story.scene = null;
  sim.touch('common');
  if (completed) remember(sim, sceneKey(run.place, run.id), sim.world.common.day, 'duo');
  sim.emit({
    type: 'scene_ended',
    scene: run.id,
    completed,
    ...(missed === null ? {} : { missed }),
  });
}

function nextBeat(sim: SimContext, run: SceneRun): void {
  run.beat += 1;
  run.since = sim.world.tick;
  run.read = [false, false];
  run.parts = [false, false];
  delete run.readAt;
  delete run.gestures;
  sim.touch('common');
  sim.emit({ type: 'scene_beat', scene: run.id, beat: run.beat });
}

/**
 * Où s'arrête un acteur envoyé vers `point`: au point même s'il est loin des joueurs; sinon en
 * face d'eux, à distance de conversation de leur milieu, sur une place libre (ni mur, ni meuble,
 * ni joueur à moins de `playerClearance`). La règle vaut pour tout point et toute scène: un acteur
 * ne se pose jamais sur les joueurs, ni sur un autre habitant arrêté là (`who`: l'acteur lui-même).
 */
export function stageSpot(
  sim: SimContext,
  run: SceneRun,
  point: Spot,
  who?: string,
): Spot & { facing: number | null } {
  const [a, b] = sim.world.players.map((p) => p.body);
  if (a === undefined || b === undefined) return { ...point, facing: null };
  const { talkDistance, playerClearance, actorClearance, bodyRadius, steps } = SCENE_STAGING;
  const near = (x: number, y: number, d: number): boolean =>
    Math.hypot(a.x - x, a.y - y) < d || Math.hypot(b.x - x, b.y - y) < d;
  const content = sim.content.places[run.place];
  const state = sim.world.places[run.place];
  const taken = (x: number, y: number): boolean =>
    who !== undefined &&
    Object.entries(state?.villagers ?? {}).some(
      ([id, v]) =>
        id !== who &&
        !isOffstage(v.life?.presence) &&
        v.life?.pose !== 'walk' &&
        Math.hypot(v.body.x - x, v.body.y - y) < actorClearance,
    );
  const blockers =
    content === undefined || state === undefined
      ? null
      : placeBlockers(sim.content, content, state, sim.world);
  if (!near(point.x, point.y, talkDistance)) {
    if (!taken(point.x, point.y)) return { ...point, facing: null };
    // Un autre acteur y est déjà: juste à côté, sur la première place libre.
    for (let k = 0; k < steps; k++) {
      const angle = (2 * Math.PI * k) / steps;
      const x = point.x + Math.cos(angle) * actorClearance * 1.2;
      const y = point.y + Math.sin(angle) * actorClearance * 1.2;
      if (near(x, y, playerClearance) || taken(x, y)) continue;
      if (blockers !== null && bodyCollides(blockers, x, y, bodyRadius)) continue;
      return { x, y, facing: null };
    }
    return { ...point, facing: null };
  }
  // Côte à côte: en face de leur milieu. Séparés: en face de celui qui est au point, sinon
  // l'acteur s'arrêterait à mi-chemin de l'un et de l'autre, devant personne.
  const nearest = gap(a, point) <= gap(b, point) ? a : b;
  const pair = gap(a, b) <= talkDistance * 2 ? [a, b] : [nearest, nearest];
  const mx = pair.reduce((sum, p) => sum + p.x, 0) / 2;
  const my = pair.reduce((sum, p) => sum + p.y, 0) / 2;
  // En face: dans le sens où regardent les joueurs; à défaut, du côté d'où vient le point.
  const fx = pair.reduce((sum, p) => sum + Math.cos(p.facing), 0);
  const fy = pair.reduce((sum, p) => sum + Math.sin(p.facing), 0);
  const first =
    Math.hypot(fx, fy) > 0.5 ? Math.atan2(fy, fx) : Math.atan2(point.y - my, point.x - mx);
  for (let k = 0; k < steps; k++) {
    // 0, +1, -1, +2, -2...: au plus près d'en face.
    const turn = (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2);
    const angle = first + (2 * Math.PI * turn) / steps;
    const x = mx + Math.cos(angle) * talkDistance;
    const y = my + Math.sin(angle) * talkDistance;
    if (near(x, y, playerClearance) || taken(x, y)) continue;
    if (blockers !== null && bodyCollides(blockers, x, y, bodyRadius)) continue;
    return { x, y, facing: Math.atan2(my - y, mx - x) };
  }
  return { ...point, facing: null };
}

/** Distance d'un point au segment [from, to]. */
function toSegment(p: Spot, from: Spot, to: Spot): number {
  const sx = to.x - from.x;
  const sy = to.y - from.y;
  const len2 = sx * sx + sy * sy;
  const t =
    len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - from.x) * sx + (p.y - from.y) * sy) / len2));
  return Math.hypot(from.x + sx * t - p.x, from.y + sy * t - p.y);
}

function gap(p: Spot, q: Spot): number {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

/**
 * Repères de détour autour de la paire, dans son repère: (le long de la paire, de côté), en
 * demi-écarts de la paire et en `playerClearance`. Ses deux bouts, ses quatre coins, ses deux flancs.
 */
const DETOUR_MARKS: readonly (readonly [half: number, clear: number, side: number])[] = [
  [1, 1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [1, 0, -1],
  [-1, 0, 1],
  [-1, 0, -1],
  [0, 0, 1],
  [0, 0, -1],
];

/**
 * Un acteur ne traverse pas les joueurs `a` et `b`: si la ligne droite de `from` à `to` passe sur
 * l'un d'eux, il fait un détour par le plus court des repères de `DETOUR_MARKS` dont les deux
 * segments sont libres. `null`: la voie est libre, ou aucun détour ne l'est (il va alors au plus
 * droit plutôt que de rester planté). Sans état: recalculé à chaque pas, le chemin restant ne fait
 * que raccourcir, et un acteur arrivé à son repère a toujours la voie libre jusqu'au point.
 */
export function detourAround(a: Spot, b: Spot, from: Spot, to: Spot): Spot | null {
  const c = SCENE_STAGING.playerClearance;
  const pass = c / 2;
  const clear = (p: Spot, q: Spot): boolean =>
    toSegment(a, p, q) >= pass && toSegment(b, p, q) >= pass;
  if (clear(from, to)) return null;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const span = gap(a, b);
  const ux = span > 1e-3 ? (b.x - a.x) / span : 1;
  const uy = span > 1e-3 ? (b.y - a.y) / span : 0;
  let best: Spot | null = null;
  let cost = Infinity;
  for (const [half, along, side] of DETOUR_MARKS) {
    const u = (half * span) / 2 + along * c;
    const n = side * c;
    const via = { x: mx + ux * u - uy * n, y: my + uy * u + ux * n };
    if (!clear(from, via) || !clear(via, to)) continue;
    const length = gap(from, via) + gap(via, to);
    if (length < cost) {
      cost = length;
      best = via;
    }
  }
  return best;
}

/**
 * Vitesse d'une marche de scène: le pas tranquille, pressé quand le chemin restant ne tiendrait
 * pas dans `walkBudgetSeconds` (les joueurs n'attendent pas la réplique pendant une longue marche).
 */
export function sceneWalkSpeed(remaining: number, elapsed: number): number {
  const { walkBudgetSeconds, hurrySpeed } = SCENE_STAGING;
  const timeLeft = Math.max(walkBudgetSeconds - elapsed, 1e-3);
  return Math.min(hurrySpeed, Math.max(STORY.villagerWalkSpeed, remaining / timeLeft));
}

/**
 * Pas du dernier déplacement de chaque marche de scène. Au pas où la scène démarre, ses temps sont
 * lus deux fois (au lancement, puis par le système des scènes): l'habitant n'avance qu'une fois,
 * sinon sa première foulée serait double.
 */
const walkedAt = new WeakMap<SceneRun, number>();

/** Avance l'habitant d'un pas vers le point (placé par `stageSpot`); `true`: arrivé. */
function walk(sim: SimContext, run: SceneRun, who: string, to: string, elapsed: number): boolean {
  const villager = sim.world.places[run.place]?.villagers[who];
  const target = sim.content.places[run.place]?.map.points[to];
  if (villager === undefined || target === undefined) return true;
  if (walkedAt.get(run) === sim.world.tick) return false;
  walkedAt.set(run, sim.world.tick);
  const place = sim.content.places[run.place];
  // Rentré chez lui (poste `indoors`, la nuit): il ressort sur le pas de sa porte, puis marche.
  if (place !== undefined && villager.life !== undefined) {
    const life = place.villagers.find((v) => v.id === who)?.life;
    if (stepOut(place, life, villager, villager.life)) sim.touch('place');
  }
  const point = stageSpot(sim, run, target, who);
  const body = villager.body;
  // Il n'est pas dans la pièce de la scène (derrière son comptoir, au lit): il en sort par les
  // portes et arrive devant la dernière, puis marche. Sans cela il traverserait la carte en ligne droite.
  const chain = place === undefined ? null : doorChain(place, body.x, body.y, point.x, point.y);
  const last = chain?.[chain.length - 1];
  if (last !== undefined) {
    body.x = last.toX;
    body.y = last.toY;
    sim.emit({ type: 'villager_door', villager: who, door: last.door });
  }
  // Il quitte ce qu'il faisait (balayer, être assis): le rendu le fait marcher, pas glisser dans
  // la pose de son activité. Le planning lui rend son poste et son geste après la scène.
  const life = villager.life;
  if (life !== undefined && (life.gesture !== null || life.seat !== null || life.pose !== 'walk')) {
    life.gesture = null;
    life.seat = null;
    life.pose = 'walk';
    sim.touch('place');
  }
  const [a, b] = sim.world.players.map((p) => p.body);
  const via = a === undefined || b === undefined ? null : detourAround(a, b, body, point);
  const next = via ?? point;
  const dx = next.x - body.x;
  const dy = next.y - body.y;
  const left = Math.hypot(dx, dy);
  const speed = sceneWalkSpeed(left + (via === null ? 0 : gap(via, point)), elapsed);
  const stride = speed * sim.dt;
  if ((via === null && left <= stride) || elapsed >= STORY.maxWalkSeconds) {
    body.x = point.x;
    body.y = point.y;
    body.speed = 0;
    if (point.facing !== null) body.facing = point.facing;
    if (life !== undefined) {
      life.pose = 'stand';
      sim.touch('place');
    }
    return true;
  }
  if (left > 1e-6) {
    const moved = Math.min(left, stride);
    body.x += (dx / left) * moved;
    body.y += (dy / left) * moved;
    body.facing = Math.atan2(dy, dx);
  }
  body.speed = speed;
  return false;
}

/** Touche d'action de chaque joueur au pas précédent, et l'appui neuf de ce pas (relâchée, puis tenue). */
interface ActKeys {
  held: [boolean, boolean];
  fresh: [boolean, boolean];
  /** Depuis quel pas les commandes de ce joueur sont devinées (messages en retard), `null`: reçues. */
  unheard: [number | null, number | null];
  /** A-t-on déjà reçu une vraie commande de ce joueur ? Avant, on ne sait rien de sa touche. */
  heard: [boolean, boolean];
}
const actKeys = new WeakMap<WorldState, ActKeys>();

/**
 * Lit les touches du pas, scène ou non: un geste « appuie » veut un appui commencé au rendez-vous,
 * et non une touche tenue depuis plus loin. Une commande devinée ne dit rien de la touche: elle
 * garde son état. Partie rouverte: tenue jusqu'à preuve du contraire.
 */
export function readActKeys(sim: SimContext): void {
  const keys = actKeys.get(sim.world) ?? {
    held: [true, true],
    fresh: [false, false],
    unheard: [null, null],
    heard: [false, false],
  };
  for (const p of [0, 1] as const) {
    const input = sim.inputs[p];
    const guessed = input.guessed === true;
    const act = guessed ? keys.held[p] : input.act;
    keys.unheard[p] = guessed ? (keys.unheard[p] ?? sim.world.tick) : null;
    if (!guessed) keys.heard[p] = true;
    keys.fresh[p] = input.pressed === true || (act && !keys.held[p]);
    keys.held[p] = act;
  }
  actKeys.set(sim.world, keys);
}

/** La touche est tenue, ou l'était au dernier message d'un invité qu'on n'entend plus depuis peu. */
function holdsAct(sim: SimContext, player: PlayerIndex): boolean {
  const keys = actKeys.get(sim.world);
  const unheard = keys?.unheard[player] ?? null;
  if (unheard === null) return sim.inputs[player].act;
  const silent = (sim.world.tick - unheard) * sim.dt;
  return keys?.heard[player] === true && keys.held[player] && silent < SCENE_WAITING.unheardSeconds;
}

/** Relâchée depuis si peu que le geste tenu continue. */
function stillHeld(sim: SimContext, g: GestureRun): boolean {
  if (!g.down) return false;
  g.offSince ??= sim.world.tick;
  if ((sim.world.tick - g.offSince) * sim.dt < SCENE_WAITING.releaseGraceSeconds) return true;
  delete g.offSince;
  return false;
}

/** Un geste « tiens » en cours dont le joueur se tait: la prochaine commande dira s'il tenait. */
function awaitingNews(sim: SimContext, run: SceneRun): boolean {
  const beat = sceneDef(sim, run)?.beats[run.beat];
  if (beat?.do !== 'await' || beat.together === undefined) return false;
  return beat.parts.some((part, i) => {
    const player = playerOfRole(run, part.role);
    return (
      part.gesture?.type === 'hold' &&
      player !== null &&
      run.gestures?.[i === 0 ? 0 : 1].down === true &&
      (actKeys.get(sim.world)?.unheard[player] ?? null) !== null
    );
  });
}

/**
 * Suit le geste d'une partie (touche d'action tenue, position du joueur) et dit s'il est réussi
 * maintenant; `here`: ses autres conditions sont réunies (il est au rendez-vous). Chaque début, arrêt ou expiration part en événement `scene_gesture`.
 */
function followGesture(
  sim: SimContext,
  run: SceneRun,
  part: number,
  gesture: GestureDef,
  player: PlayerIndex,
  window: number | undefined,
  here: boolean,
): boolean {
  run.gestures ??= [
    { down: false, since: null },
    { down: false, since: null },
  ];
  const g = run.gestures[part === 0 ? 0 : 1];
  if (gesture.type === 'choose') return g.tried === gesture.answer;
  const tick = sim.world.tick;
  const emit = (state: 'start' | 'stop' | 'expired'): void => {
    sim.touch('common');
    sim.emit({ type: 'scene_gesture', scene: run.id, part, player, state });
  };
  const holds = holdsAct(sim, player);
  // Au pas où ce temps commence, un appui visait encore celui d'avant: personne n'a vu celui-ci.
  const fresh = actKeys.get(sim.world)?.fresh[player] === true && sim.world.tick > run.since;
  let down: boolean;
  if (!here) {
    down = false;
    if (gesture.type === 'press') g.since = null;
  } else if (gesture.type === 'stand') {
    const at = sim.content.places[run.place]?.map.points[gesture.point];
    const body = sim.world.players[player].body;
    down =
      at !== undefined &&
      Math.hypot(body.x - at.x, body.y - at.y) <= (gesture.radius ?? STORY.reachRadius);
  } else if (gesture.type === 'press')
    down = fresh || (g.down && actKeys.get(sim.world)?.held[player] === true);
  else down = holds || stillHeld(sim, g);
  // Sans nouvelles, le relâchement se date du début du silence: la marge ne s'ajoute pas.
  const unheard = actKeys.get(sim.world)?.unheard[player] ?? null;
  if (unheard !== null && down) g.offSince ??= unheard;
  else if (down && holds) delete g.offSince;
  // Relâchée et réappuyée entre deux commandes jouées: un second appui, daté de maintenant.
  const again = gesture.type === 'press' && fresh && down && g.down;
  if (down !== g.down || again) {
    g.down = down;
    if (down) noteGesture(sim, run);
    // Un appui reste valable après qu'on a lâché la touche; tenir et se tenir s'arrêtent.
    if (gesture.type === 'press' && !down) sim.touch('common');
    else {
      g.since = down ? tick : null;
      emit(down ? 'start' : 'stop');
    }
  }
  if (g.since === null) return false;
  // L'autre tenait, et on ne l'entend plus: l'appui l'attend, sinon il lirait « Trop tôt » à tort.
  if (gesture.type === 'press' && awaitingNews(sim, run)) g.since += 1;
  const elapsed = (tick - g.since) * sim.dt;
  if (gesture.type === 'hold' && unheard !== null)
    // Rien ne s'achève sans nouvelles: la prochaine commande dira s'il tenait encore.
    return run.parts[part] === true;
  if (gesture.type !== 'press') return elapsed >= gesture.seconds;
  if (window !== undefined && elapsed > window) {
    g.since = null;
    emit('expired');
    return false;
  }
  return true;
}

/** Suit les parties d'une attente: conditions et gestes de chacun. */
function followAwait(
  sim: SimContext,
  run: SceneRun,
  beat: Extract<BeatDef, { do: 'await' }>,
): void {
  const window = beat.together;
  beat.parts.forEach((part, i) => {
    const player = playerOfRole(run, part.role);
    const ctx: RuleContext = { world: sim.world, content: sim.content, actor: player };
    // Sans geste, ou acquise hors d'un geste ensemble: la partie ne change plus.
    if (run.parts[i] === true && (part.gesture === undefined || window === undefined)) return;
    // Les conditions d'abord: hors du rendez-vous, le geste ne compte pas (jauge vide). Un
    // geste sans lieu se fait là où se joue la scène, pas à l'autre bout du bourg.
    const placeless =
      (part.gesture?.type === 'hold' || part.gesture?.type === 'press') &&
      !part.done.some((c) => c.type === 'reach');
    const here =
      evaluateStepAll(ctx, part.done) &&
      (!placeless || player === null || atGesture(sim, run, part.role, player));
    const ok =
      (part.gesture === undefined ||
        player === null ||
        followGesture(sim, run, i, part.gesture, player, window, here)) &&
      here;
    if (ok === run.parts[i]) return;
    run.parts[i] = ok;
    sim.touch('common');
    if (part.gesture !== undefined && player !== null)
      sim.emit({
        type: 'scene_gesture',
        scene: run.id,
        part: i,
        player,
        state: ok ? 'done' : 'lost',
      });
  });
}

/** Le temps en cours est-il fini ? Applique au passage ce qu'il fait. */
function beatDone(sim: SimContext, run: SceneRun, beat: BeatDef, hooks: StoryHooks): boolean {
  const elapsed = (sim.world.tick - run.since) * sim.dt;
  switch (beat.do) {
    case 'say': {
      const audience = audienceOf(run, beat.to);
      if (audience.every((p) => run.read[p])) return true;
      if (beat.seconds !== null && elapsed >= beat.seconds) return true;
      // Le délai d'un lecteur seul part de sa lecture: l'autre a toujours ce temps pour finir.
      const readFor = (sim.world.tick - (run.readAt ?? run.since)) * sim.dt;
      if (audience.some((p) => run.read[p]) && readFor >= STORY.soloReadSeconds) return true;
      return elapsed >= STORY.maxLineSeconds;
    }
    case 'walk':
      return walk(sim, run, beat.who, beat.to, elapsed);
    case 'emote':
      return true;
    case 'camera':
      run.camera = {
        focus: beat.focus,
        until:
          sim.world.tick + Math.round((beat.seconds ?? SCENE_STAGING.heldLookSeconds) / sim.dt),
      };
      sim.touch('common');
      return true;
    case 'fade':
      if (run.fade !== beat.to) {
        run.fade = beat.to;
        sim.touch('common');
      }
      return elapsed >= beat.seconds;
    case 'wait':
      return elapsed >= beat.seconds;
    case 'await':
      followAwait(sim, run, beat);
      return beat.parts.every((_, i) => run.parts[i] === true) && !awaitingNews(sim, run);
    case 'train':
      if (beat.move === 'arrive' && beat.event !== undefined)
        callTrain(sim, run, beat.event, beat.while ?? null);
      if (beat.move === 'leave') releaseTrain(sim);
      return beat.move !== 'wait' || trainIsStopped(sim);
    case 'effects':
      // Les dons ne tombent jamais au sol: poches pleines, ils attendent la place (`quetes/dons.ts`).
      applyWithGifts(
        sim,
        run.roleA,
        beat.effects,
        { place: run.place, source: run.id, beat: run.beat },
        (rest) => {
          applyStepEffects(sim, run.roleA, rest, hooks);
        },
      );
      return true;
  }
}

function runBeats(sim: SimContext, hooks: StoryHooks): void {
  // L'histoire attend l'image des deux joueurs.
  if (someoneInTheDark(sim.world)) return;
  for (let guard = 0; guard < MAX_INSTANT_BEATS; guard++) {
    const run = sim.world.common.story?.scene ?? null;
    if (run === null) return;
    const def = sceneDef(sim, run);
    if (def === null || run.place !== sim.world.common.place) {
      // Lancée par une étape, rien ne la relancerait; un moment facultatif a pu écrire ses premiers faits,
      // et son déclencheur ne le rejouerait plus: les deux attendent qu'on revienne dans leur lieu.
      const waits = def !== null && (def.trigger === null || def.optional === true);
      if (!waits || !suspend(sim, run)) finish(sim, run, false);
      return;
    }
    const beat = def.beats[run.beat];
    if (beat === undefined) {
      finish(sim, run, true);
      return;
    }
    if (!beatDone(sim, run, beat, hooks)) return;
    nextBeat(sim, run);
  }
}

/** Le déclencheur a-t-il un lieu, et y est-on encore (`actor`: ce joueur; `null`: qui il demande) ? */
function atTrigger(sim: SimContext, scene: SceneDef, actor: PlayerIndex | null): boolean | null {
  const spots = (scene.trigger?.when ?? []).flatMap((c) =>
    c.type === 'reach'
      ? [{ ...c, radius: Math.max(c.radius ?? STORY.reachRadius, SCENE_WAITING.stageRadius) }]
      : [],
  );
  if (spots.length === 0) return null;
  return evaluateStepAll({ world: sim.world, content: sim.content, actor }, spots);
}

/**
 * À qui revient le rôle `a` d'une scène que le monde déclenche: au joueur 1 s'il est déjà au
 * rendez-vous de la première attente (la barrière) ou l'autre au sien (la lanterne); sans attente, s'il
 * est seul au lieu du déclencheur (le palier). Personne n'a à échanger sa place. Rien ne les départage:
 * au joueur 0, ou au tirage de la graine, du jour et de la scène si elle le demande (`draw`).
 */
function fittingRoleA(sim: SimContext, scene: SceneDef): PlayerIndex {
  if (scene.roles === null) return 0;
  const beat = scene.beats.find((b) => b.do === 'await');
  const score = (roleA: PlayerIndex): number =>
    beat?.do === 'await'
      ? peopleThere(sim, { roleA }, beat)
      : Number(atTrigger(sim, scene, roleA) === true);
  if (score(0) !== score(1)) return score(1) > score(0) ? 1 : 0;
  if (scene.draw !== true) return 0;
  let drawn = sim.world.seed + sim.world.common.day;
  for (const letter of scene.id) drawn += letter.charCodeAt(0);
  return drawn % 2 === 0 ? 0 : 1;
}

/**
 * Une scène en file a-t-elle encore sa raison ? Celle d'un lieu l'introduit. Elle attend qu'on y soit
 * (`wait`) et s'oublie si l'histoire est passée à la suite (`past`), ou si son heure passe pendant qu'on
 * est ailleurs (`missed`): son déclencheur la rejouera, et les joueurs le lisent. Tant que l'un des deux
 * est resté dans le secteur, son heure passée ne l'efface pas: elle se joue à la suite. Une scène sans
 * lieu se joue où l'on est, même si son déclencheur ne vaut plus.
 */
function queuedState(sim: SimContext, scene: SceneDef): 'ready' | 'wait' | 'past' | 'missed' {
  const there = atTrigger(sim, scene, null);
  if (scene.trigger !== null && there !== null) {
    const { at, when } = scene.trigger;
    const either: RuleContext = { world: sim.world, content: sim.content, actor: null };
    const ofStory = (c: (typeof when)[number]): boolean =>
      c.type === 'remembered' || c.type === 'quest_step';
    if (!evaluateStepAll(either, when.filter(ofStory))) return 'past';
    // Sur place, une réplique de trop avant elle ne lui coûte pas son heure.
    if (!there) {
      const rest = when.filter((c) => !ofStory(c) && c.type !== 'reach');
      const inTime = at === null || inWindow(sim.world.minutes, at);
      if (inTime && evaluateStepAll(either, rest)) return 'wait';
      if (!([0, 1] as const).some((p) => whereItBegan(sim, scene, p))) return 'missed';
    }
  }
  return !scene.together || playersTogether(sim.world) ? 'ready' : 'wait';
}

/** Une scène de la file s'oublie, son heure passée: la même annonce que pour une scène abandonnée. */
function tellMissed(sim: SimContext, scene: string): void {
  sim.emit({ type: 'scene_ended', scene, completed: false, missed: 'away' });
}

/** Le lieu d'une scène qu'aucun déclencheur ne rejouerait (lancée par une étape), si ce n'est pas ici. */
function homeOf(sim: SimContext, scene: string): string | null {
  const here = sim.world.common.place;
  for (const [id, place] of Object.entries(sim.content.places))
    if (id !== here && place.scenes[scene]?.trigger === null) return id;
  return null;
}

/**
 * On a changé de lieu, la file ne garde que les scènes d'ici. Une scène d'ailleurs lancée par une étape
 * se range avec celles qui attendent (`paused`, jamais commencée: `since` nul) et reprend sa place dans la
 * file au retour: l'étape qui l'attend n'est jamais bloquée, et elle ne prend la place de personne ici.
 * Les autres s'en vont: leur déclencheur les rejouera.
 */
function settleQueue(sim: SimContext): void {
  const story = storyOf(sim.world);
  const { place } = sim.world.common;
  const scenes = sim.content.places[place]?.scenes;
  for (const id of story.queue.filter((queued) => scenes?.[queued] === undefined)) {
    const home = homeOf(sim, id);
    if (home !== null) {
      if ((story.paused?.length ?? 0) >= SCENE_WAITING.max) continue;
      story.paused = [...(story.paused ?? []), freshRun(id, home, 0, 0)];
    }
    story.queue = story.queue.filter((queued) => queued !== id);
    sim.touch('common');
  }
  for (const run of [...(story.paused ?? [])]) {
    if (run.place !== place || run.since !== 0 || story.queue.length >= QUEUE_MAX) continue;
    forget(sim, story.paused?.indexOf(run) ?? -1);
    story.queue.push(run.id);
  }
}

/**
 * Fait une place dans la file pleine: la première scène qui attend son lieu la cède. Rien n'est perdu,
 * son déclencheur vaut encore et la rejouera quand on y viendra. `false`: toutes attendent leur tour.
 */
function makeRoom(sim: SimContext): boolean {
  const story = storyOf(sim.world);
  const scenes = sim.content.places[sim.world.common.place]?.scenes;
  const spare = story.queue.find((id) => {
    const def = scenes?.[id];
    return (
      // Une scène d'un autre lieu, que rien ne rejouerait, ne cède pas la sienne (`settleQueue`).
      def !== undefined && atTrigger(sim, def, null) === false && queuedState(sim, def) !== 'ready'
    );
  });
  if (spare === undefined) return false;
  const def = scenes?.[spare];
  if (def !== undefined && queuedState(sim, def) === 'missed') tellMissed(sim, spare);
  story.queue = story.queue.filter((id) => id !== spare);
  return true;
}

/**
 * Déclencheurs de monde des scènes du lieu: heure, histoire, présence des deux. Pendant un voyage en
 * tram, celui qui vaut met sa scène en file: elle se joue après la descente (`queuedState`).
 */
function checkTriggers(sim: SimContext, hooks: StoryHooks): void {
  const place = sim.content.places[sim.world.common.place];
  if (place === undefined) return;
  const either: RuleContext = { world: sim.world, content: sim.content, actor: null };
  for (const scene of Object.values(place.scenes)) {
    const trigger = scene.trigger;
    if (trigger === null) continue;
    const seen = sceneSeenOn(sim.world, place.def.id, scene.id);
    if (trigger.repeat === 'once' ? seen !== null : seen === sim.world.common.day) continue;
    if (trigger.at !== null && !inWindow(sim.world.minutes, trigger.at)) continue;
    if (scene.together && !playersTogether(sim.world)) continue;
    if (!evaluateStepAll(either, trigger.when)) continue;
    queueScene(sim, scene.id, fittingRoleA(sim, scene), hooks);
  }
}

/** Lance la première scène de la file qui peut partir. */
function takeFromQueue(sim: SimContext, hooks: StoryHooks): void {
  const story = storyOf(sim.world);
  const place = sim.content.places[sim.world.common.place];
  settleQueue(sim);
  for (const id of [...story.queue]) {
    const def = place?.scenes[id];
    if (def === undefined) continue;
    const state = queuedState(sim, def);
    if (state === 'wait') continue;
    story.queue = story.queue.filter((queued) => queued !== id);
    sim.touch('common');
    if (state === 'missed') tellMissed(sim, id);
    if (state === 'past' || state === 'missed') continue;
    // Déclenchée par le monde pendant un voyage: ses rôles vont à qui est déjà à sa place.
    if (takeStage(sim, def, def.trigger === null ? 0 : fittingRoleA(sim, def), hooks)) return;
  }
}

/** Les attentes dont l'heure est passée s'effacent, et le disent; leur déclencheur les rejouera. */
function dropMissed(sim: SimContext): void {
  const story = sim.world.common.story;
  if (story === undefined) return;
  const missed = (run: SceneRun): Missed | null => {
    const def = sceneDef(sim, run);
    if (def === null) return null;
    notePresence(sim, def, run);
    return missedItsHour(sim, def, run);
  };
  for (let i = (story.paused?.length ?? 0) - 1; i >= 0; i--) {
    const run = story.paused?.[i];
    if (run === undefined) continue;
    const why = missed(run);
    if (why === null && sceneDef(sim, run) !== null) continue;
    forget(sim, i);
    if (why !== null)
      sim.emit({ type: 'scene_ended', scene: run.id, completed: false, missed: why });
  }
  if (story.scene === null) return;
  const why = missed(story.scene);
  if (why !== null || sceneDef(sim, story.scene) === null) finish(sim, story.scene, false, why);
}

/**
 * Un pas: la file ou un déclencheur prend la place si elle est libre ou cédée, une scène rangée
 * revient, et la scène en cours avance.
 */
export function stepScenes(sim: SimContext, hooks: StoryHooks, checkNow: boolean): void {
  const story = sim.world.common.story;
  if (story?.paused?.some((run) => run.since === 0) === true) settleQueue(sim);
  if (story !== undefined && story.queue.length > 0 && stageFree(sim)) takeFromQueue(sim, hooks);
  if (checkNow) {
    mendTrains(sim);
    stepCalledTrain(sim);
    dropMissed(sim);
    const left = story?.scene ?? null;
    const def = left === null ? null : sceneDef(sim, left);
    if (left !== null && def !== null && leftBehind(sim, def, left)) suspend(sim, left);
    if (stageFree(sim) || someoneRiding(sim)) checkTriggers(sim, hooks);
    // Un départ demandé passe d'abord: une scène rangée le retiendrait jusqu'à ce qu'on y aille.
    if (story?.paused !== undefined && story.departure === undefined && !someoneRiding(sim)) {
      const back = returningScene(sim, (run) => sceneDef(sim, run));
      if (back !== null) resume(sim, back);
    }
  }
  const run = sim.world.common.story?.scene ?? null;
  if (run === null) return;
  const { held, shift } = holdInTheDark(sim, run);
  if (shift > 0) shiftTime(run, shift);
  if (held) waitInTheDark(sim, run);
  else runBeats(sim, hooks);
}

/** La lumière revient: les minuteries de la scène reprennent où elles en étaient. */
function shiftTime(run: SceneRun, ticks: number): void {
  run.since += ticks;
  if (run.readAt !== undefined) run.readAt += ticks;
  if (run.camera !== null) run.camera.until += ticks;
}

/**
 * Un joueur est au noir: rien n'avance, mais celui qui voit n'est pas gelé pour autant. Son geste
 * compte (la scène l'attendra acquis), et l'habitant en marche s'arrête au lieu de piétiner.
 */
function waitInTheDark(sim: SimContext, run: SceneRun): void {
  const beat = sceneDef(sim, run)?.beats[run.beat];
  if (beat?.do === 'await' && beat.together === undefined) followAwait(sim, run, beat);
  if (beat?.do !== 'walk') return;
  const body = sim.world.places[run.place]?.villagers[beat.who]?.body;
  if (body !== undefined) body.speed = 0;
}

/** Le temps que montrait l'écran du joueur quand il a appuyé. */
interface BeatMark {
  readonly scene: string;
  readonly beat: number;
}

/** L'intention vise-t-elle encore le temps en cours ? Sans repère, elle vise toujours celui-ci. */
function stillAt(run: SceneRun | null, at: BeatMark | undefined): boolean {
  return at === undefined || (run?.id === at.scene && run.beat === at.beat);
}

/** Intention « j'ai choisi cette option » d'un joueur: la bonne finit sa partie, une autre se note. */
export function sceneChoose(
  sim: SimContext,
  player: PlayerIndex,
  option: number,
  hooks: StoryHooks,
  at?: BeatMark,
): void {
  const run = sim.world.common.story?.scene ?? null;
  if (!stillAt(run, at)) return;
  const beat = run === null ? undefined : sceneDef(sim, run)?.beats[run.beat];
  if (run === null || beat?.do !== 'await') return;
  const part = choicePart({ world: sim.world, content: sim.content }, run, beat, player);
  if (part === null || option >= part.gesture.options.length) return;
  run.gestures ??= [
    { down: false, since: null },
    { down: false, since: null },
  ];
  run.gestures[part.index === 0 ? 0 : 1].tried = option;
  // Même faux, c'est un essai: l'heure et les besoins les attendent encore.
  noteGesture(sim, run);
  sim.touch('common');
  if (option !== part.gesture.answer) {
    const { id: scene } = run;
    sim.emit({ type: 'scene_gesture', scene, part: part.index, player, state: 'wrong' });
  }
  runBeats(sim, hooks);
}

/** Intention « réplique lue » d'un joueur. */
export function sceneNext(
  sim: SimContext,
  player: PlayerIndex,
  hooks: StoryHooks,
  at?: BeatMark,
): void {
  const run = sim.world.common.story?.scene ?? null;
  if (run === null || run.read[player] || !stillAt(run, at)) return;
  const beat = sceneDef(sim, run)?.beats[run.beat];
  if (beat?.do !== 'say' || !audienceOf(run, beat.to).includes(player)) return;
  if (!run.read.some(Boolean)) run.readAt = run.heldAt ?? sim.world.tick;
  run.read[player] = true;
  sim.touch('common');
  runBeats(sim, hooks);
}
