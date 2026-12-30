/**
 * Obstacles du lieu courant: la carte, plus l'emprise des meubles solides (ceux de la carte et
 * ceux posés par les joueurs) et les verrous d'histoire fermés (`lieux/verrous.ts`). Pur et gardé
 * d'un pas à l'autre: la couche mobile n'est refaite que si un meuble a changé ou si un verrou
 * s'est ouvert ou fermé, ou si un train d'événement a bougé (`monde/trains.ts`), ou si un véhicule
 * de voie s'est arrêté ou est reparti (`vehicules/emprise.ts`), ou si une barrière de passage à
 * niveau s'est baissée ou levée (`monde/barrieres.ts`: ses lisses vont dans `bars`, hors de la grille), ou si une
 * ressource partie pour de bon (`harvestedAway`, les ronces arrachées) a été récoltée: elle n'est
 * plus dessinée, elle ne bloque plus. Sert à l'hôte et à la prédiction de l'invité, qui lit la même progression.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PropDef } from '../../donnees/schemas/meuble';
import type { PlaceState } from '../../etat/lieu';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import { isPosed } from '../../donnees/poses';
import type { Bar, Blockers } from './grille';
import { conditionalObjects, refreshPresence } from '../lieux/presents';
import { lockCount, markClosedLocks, refreshLockStates } from '../lieux/verrous';
import { markTrainCells, trainSignature } from '../monde/trains';
import { barrierSignature, closedBars } from '../monde/barrieres';
import { markVehicleCells, vehicleSignature } from '../vehicules/emprise';

/** Un meuble en place, qu'il vienne de la carte ou d'un joueur. */
export interface PropInstance {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: 0 | 1 | 2 | 3;
}

export type ReadPlace = DeepReadonly<PlaceState>;

interface Cached {
  readonly blockers: Blockers;
  /** Lisses baissées, le même tableau que `blockers.bars` (refait avec la couche mobile). */
  readonly bars: Bar[];
  /** Traits fixes de la carte: les murets des rampes en biais (`stops`), ajoutés aux lisses. */
  readonly stops: readonly Bar[];
  signature: number;
  /** État des verrous à la dernière construction (1 ouvert), dans l'ordre de la carte. */
  readonly locks: Uint8Array;
  /** Objets de la carte qui sont l'obstacle d'un verrou, et l'index de ce verrou. */
  readonly lockObjects: ReadonlyMap<string, number>;
  /** Présence des meubles conditionnés (`when`) à la dernière construction (1 présent). */
  readonly present: Uint8Array;
  /** Meubles conditionnés de la carte, et leur index dans `present`. */
  readonly conditional: ReadonlyMap<string, number>;
  /** Empreinte des trains présents à la dernière construction (`trainSignature`). */
  trains: number;
  /** Empreinte des véhicules de voie arrêtés (`vehicleSignature`). */
  vehicles: number;
  /** Barrières de passage à niveau baissées (`barrierSignature`). */
  barriers: number;
  /** Meubles partis avec leur ressource à la dernière construction (`goneSignature`). */
  gone: number;
}

const cache = new WeakMap<PlaceContent, Cached>();

/** Marge: une emprise qui finit pile sur un bord de case ne prend pas la case voisine. */
const EDGE = 1e-6;

/** Emprise au sol d'un meuble une fois tourné (m). */
export function footprintOf(
  def: PropDef,
  rotation: number,
): { readonly w: number; readonly h: number } {
  return rotation % 2 === 0 ? def.size : { w: def.size.h, h: def.size.w };
}

/**
 * Un meuble solide bloque, sauf une porte ouverte (brique `open`), l'obstacle d'un verrou ouvert
 * ou un meuble conditionné absent.
 */
function blocks(
  content: Content,
  def: PropDef,
  state: ReadPlace,
  id: string,
  cached: Cached,
  day: number,
): boolean {
  if (!def.solid) return false;
  if (harvestedAway(content, def, state, id, day)) return false;
  const when = cached.conditional.get(id);
  if (when !== undefined && cached.present[when] !== 1) return false;
  const lock = cached.lockObjects.get(id);
  if (lock !== undefined) return cached.locks[lock] !== 1;
  return state.objects[id]?.open !== true;
}

function mix(h: number, value: number): number {
  return (Math.imul(h, 31) + Math.round(value * 16)) | 0;
}

function signatureOf(place: PlaceContent, state: ReadPlace): number {
  let h = state.placed.length;
  // Les portes: leur état ouvert ou fermé change ce qui bloque.
  for (const o of place.map.objects) h = mix(h, state.objects[o.id]?.open === true ? 1 : 2);
  for (const p of state.placed) {
    h = mix(mix(mix(h, p.x), p.y), p.rotation);
    h = mix(h, state.objects[p.id]?.open === true ? 1 : 2);
  }
  return h;
}

/**
 * Meuble parti pour de bon avec sa ressource: elle ne laisse rien (`after: "gone"`) et ne revient
 * jamais (`respawnDays: null`, les ronces arrachées). Le rendu ne le dessine plus
 * (`rendu/lieu/recoltes.ts`): il ne bloque plus et ne se vise plus. Une ressource qui repousse
 * (caillou, coquelicots) garde sa place et sa bulle « pas encore repoussé ».
 */
export function harvestedAway(
  content: Content,
  def: PropDef,
  state: ReadPlace,
  id: string,
  day: number,
): boolean {
  const back = state.objects[id]?.harvest?.back ?? null;
  if (back === null || day >= back) return false;
  return def.bricks.some((b) => {
    if (b.brick !== 'harvest') return false;
    const resource = content.resources[b.resource];
    return resource?.after === 'gone' && resource.respawnDays === null;
  });
}

/** Empreinte des meubles partis avec leur ressource (`harvestedAway`): change quand l'un part ou revient. */
function goneSignature(
  content: Content,
  place: PlaceContent,
  state: ReadPlace,
  day: number,
): number {
  let h = 0;
  for (const id in state.objects) {
    const back = state.objects[id]?.harvest?.back ?? null;
    if (back === null || day >= back) continue;
    const prop = findProp(place, state, id);
    const def = prop === null ? undefined : content.props[prop.type];
    if (def === undefined || !harvestedAway(content, def, state, id, day)) continue;
    h += 1;
    for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  }
  return h;
}

function mark(
  content: Content,
  cached: Cached,
  state: ReadPlace,
  prop: PropInstance,
  day: number,
): void {
  const b = cached.blockers;
  const def = content.props[prop.type];
  if (def === undefined || !blocks(content, def, state, prop.id, cached, day)) return;
  const size = footprintOf(def, prop.rotation);
  const maxX = Math.floor(prop.x + size.w / 2 - EDGE);
  const maxY = Math.floor(prop.y + size.h / 2 - EDGE);
  for (let cy = Math.floor(prop.y - size.h / 2 + EDGE); cy <= maxY; cy++) {
    for (let cx = Math.floor(prop.x - size.w / 2 + EDGE); cx <= maxX; cx++) {
      if (cx >= 0 && cy >= 0 && cx < b.width && cy < b.height) b.props[cy * b.width + cx] = 1;
    }
  }
}

/** Les traits des murets d'une carte en étages: la normale regarde le mur, à droite du trait. */
function wallStops(place: PlaceContent): Bar[] {
  return (place.map.altitude?.walls ?? []).flatMap(({ stops = [] }) =>
    stops.map(([x0, y0, x1, y1]) => {
      const length = Math.hypot(x1 - x0, y1 - y0);
      const [ax, ay] = [(x1 - x0) / length, (y1 - y0) / length];
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ax, ay, half: length / 2, nx: -ay, ny: ax };
    }),
  );
}

/** Les obstacles d'un lieu dans son état actuel; `world` dit quels verrous sont ouverts. */
export function placeBlockers(
  content: Content,
  place: PlaceContent,
  state: ReadPlace,
  world: ReadonlyWorld,
): Blockers {
  let cached = cache.get(place);
  if (cached === undefined) {
    const { width, height } = place.map;
    const fixed = new Uint8Array(width * height);
    for (const r of place.map.blocked) {
      for (let cy = Math.max(0, r.y); cy < Math.min(height, r.y + r.h); cy++)
        for (let cx = Math.max(0, r.x); cx < Math.min(width, r.x + r.w); cx++)
          fixed[cy * width + cx] = 1;
    }
    const lockObjects = new Map<string, number>();
    let index = 0;
    for (const id in place.map.locks ?? {}) {
      const object = place.map.locks?.[id]?.object;
      if (object !== undefined && object !== null) lockObjects.set(object, index);
      index++;
    }
    const bars: Bar[] = [];
    cached = {
      blockers: { width, height, fixed, props: new Uint8Array(width * height), bars },
      bars,
      stops: wallStops(place),
      signature: Number.NaN,
      // 2: ni ouvert ni fermé, pour forcer la première construction.
      locks: new Uint8Array(lockCount(place)).fill(2),
      lockObjects,
      present: new Uint8Array(conditionalObjects(place).length).fill(2),
      conditional: new Map(conditionalObjects(place).map((o, i) => [o.id, i])),
      trains: Number.NaN,
      vehicles: Number.NaN,
      barriers: Number.NaN,
      gone: Number.NaN,
    };
    cache.set(place, cached);
  }
  const locksChanged = refreshLockStates({ content, world }, place, cached.locks);
  const presenceChanged = refreshPresence({ content, world }, place, cached.present);
  const signature = signatureOf(place, state);
  const trains = trainSignature({ content, world }, place);
  const vehicles = vehicleSignature(state);
  const barriers = barrierSignature({ content, world }, place);
  const day = world.common.day;
  const gone = goneSignature(content, place, state, day);
  if (
    signature !== cached.signature ||
    locksChanged ||
    presenceChanged ||
    trains !== cached.trains ||
    vehicles !== cached.vehicles ||
    barriers !== cached.barriers ||
    gone !== cached.gone
  ) {
    cached.signature = signature;
    cached.trains = trains;
    cached.vehicles = vehicles;
    cached.barriers = barriers;
    cached.gone = gone;
    cached.blockers.props.fill(0);
    markClosedLocks(place, cached.locks, cached.blockers.props, place.map.width, place.map.height);
    // Un objet posé sur un meuble (champ `on`) ne bloque jamais: il n'occupe pas le sol.
    for (const object of place.map.objects)
      if (!isPosed(object)) mark(content, cached, state, object, day);
    for (const placed of state.placed) mark(content, cached, state, placed, day);
    // Un train d'événement à quai ou qui passe: sa caisse barre la voie (règle des données).
    markTrainCells({ content, world }, place, cached.blockers.props);
    // Un véhicule de voie posé à l'arrêt (la draisine): on le contourne.
    markVehicleCells(place, state, cached.blockers.props);
    // Une barrière de passage à niveau baissée: sa lisse, franchissable dans un seul sens.
    closedBars({ content, world }, place, cached.bars);
    cached.bars.push(...cached.stops);
  }
  return cached.blockers;
}

/** Les obstacles du lieu courant, `null` si son état manque (invité en cours de voyage). */
export function currentBlockers(content: Content, world: ReadonlyWorld): Blockers | null {
  const place = content.places[world.common.place];
  const state = world.places[world.common.place];
  if (place === undefined || state === undefined) return null;
  return placeBlockers(content, place, state, world);
}

/** Le meuble de cet identifiant d'instance, dans la carte ou parmi les meubles posés. */
export function findProp(place: PlaceContent, state: ReadPlace, id: string): PropInstance | null {
  for (const object of place.map.objects) if (object.id === id) return object;
  for (const placed of state.placed) if (placed.id === id) return placed;
  return null;
}
