/**
 * Atelier: les calques. Chacun trace sur l'image (canevas 2D posé sur le rendu, calé par la même
 * projection que la caméra) ce que le jeu sait d'un endroit et que l'œil ne voit pas: emprises,
 * collisions, cases où l'on marche, places assises. Chacun rend aussi un petit rapport (compteurs
 * et alertes) que le pilote imprime: une image ET un diagnostic.
 *
 * Ajouter un calque: une entrée de plus dans `LAYERS` (identifiant, titre, fonction `draw`).
 * Rien d'autre à brancher: l'API, le pilote (`--calques`) et le panneau le prennent de la liste.
 */
import type { Content, PlaceContent } from '../donnees/charger';
import type { HousingDef } from '../donnees/schemas/logement';
import type { PropDef } from '../donnees/schemas/meuble';
import type { PlaceState } from '../etat/lieu';
import type { WorldState } from '../etat/monde';
import { DECOR_MANIFEST } from '../rendu/lieu/decors-manifeste';
import { lockShow, siteShow } from '../rendu/lieu/verrous';
import { lyingOn, type LyingPose } from '../rendu/personnages/allonge';
import { CHARACTER_SETTINGS } from '../rendu/personnages/reglages';
import { seatPose } from '../simulation/habitants/planning';
import { PLACES } from '../simulation/lieux/reglages';
import { sillsOf } from '../simulation/lieux/portes';
import { isLockOpen } from '../simulation/lieux/verrous';
import {
  boxOf,
  decoOf,
  doorKeepClear,
  overlaps,
  placementRefusal,
  type PlacementRefusal,
  snap,
} from '../simulation/logement/pose';
import { HOUSING_TUNING } from '../simulation/logement/reglages';
import { bodyCollides, type Blockers, reachableCells } from '../simulation/noyau/grille';
import { footprintOf, placeBlockers } from '../simulation/noyau/obstacles';
import { type OpenSpace, type PlacedObject, round } from './donnees';
import { clockText, seasonNameOf } from './monde';
import type { LayerParams, LayerReport, Point } from './types';
import type { Box, Projection } from './vue';

/** Un objet de l'espace ouvert, avec sa fiche de meuble et sa présence au moment choisi. */
export interface SpaceObject extends PlacedObject {
  readonly def: PropDef | undefined;
  readonly present: boolean;
  /** Faux: objet déduit des données (porte posée d'office à un seuil). */
  readonly authored: boolean;
}

export interface LayerContext {
  readonly g: CanvasRenderingContext2D;
  readonly proj: Projection;
  readonly content: Content;
  readonly place: PlaceContent;
  readonly state: PlaceState;
  readonly world: WorldState;
  readonly space: OpenSpace;
  /** Sol à tracer: l'espace ouvert, borné à ce que l'image montre (carte du lieu, m). */
  readonly seen: Box;
  readonly objects: readonly SpaceObject[];
  readonly params: LayerParams;
  /** Point visé par la caméra (carte du lieu). */
  readonly target: Point;
  readonly selected: string | null;
  /** Légende de la vue (cartouche). */
  readonly caption: string;
  /** Étiquettes déjà posées: une étiquette qui en couvrirait une autre n'est pas tracée. */
  readonly taken: { x0: number; y0: number; x1: number; y1: number }[];
}

export interface Layer {
  readonly id: string;
  readonly titre: string;
  draw(ctx: LayerContext): LayerReport;
}

const INK = 'rgba(18, 22, 36, 0.9)';
const FONT = '600 11px system-ui, "DejaVu Sans", sans-serif';

export const REFUSAL_TEXT: Readonly<Record<PlacementRefusal, string>> = {
  outside: 'hors du logement',
  'room-not-ready': 'pièce pas restaurée',
  'wrong-room': 'pièce sans la fonction',
  'wrong-zone': 'dedans ou dehors seulement',
  wall: 'mur',
  overlap: 'chevauche un meuble',
  'no-surface': 'pas de surface dessous',
  'no-wall': 'pas contre un mur',
  'no-back-wall': 'dos pas au mur',
  'no-side-wall': 'aucun côté au mur',
  'no-against': 'ni mur ni meuble contre lui',
  'not-near': 'loin de son voisin',
  'too-many': 'déjà un dans la pièce',
  door: 'devant une porte',
  'blocks-path': 'coupe le passage',
};

function local(ctx: LayerContext, x: number, y: number): string {
  return `${String(round(x - ctx.space.origin.x))},${String(round(y - ctx.space.origin.y))}`;
}

function path(ctx: LayerContext, points: readonly (readonly [number, number])[], h = 0): void {
  const { g, proj } = ctx;
  g.beginPath();
  points.forEach(([x, y], i) => {
    const p = proj.toScreen(x, y, h);
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
}

function rect(ctx: LayerContext, b: Box, h = 0): void {
  path(
    ctx,
    [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x1, b.y1],
      [b.x0, b.y1],
    ],
    h,
  );
  ctx.g.closePath();
}

function line(ctx: LayerContext, x0: number, y0: number, x1: number, y1: number, h = 0): void {
  path(
    ctx,
    [
      [x0, y0],
      [x1, y1],
    ],
    h,
  );
  ctx.g.stroke();
}

/** Flèche au sol de (x0, y0) à (x1, y1). */
function arrow(ctx: LayerContext, x0: number, y0: number, x1: number, y1: number, h = 0): void {
  const { g, proj } = ctx;
  const a = proj.toScreen(x0, y0, h);
  const b = proj.toScreen(x1, y1, h);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 2) return;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const head = Math.min(7, length * 0.6);
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
  g.beginPath();
  g.moveTo(b.x, b.y);
  g.lineTo(b.x - ux * head - uy * head * 0.55, b.y - uy * head + ux * head * 0.55);
  g.lineTo(b.x - ux * head + uy * head * 0.55, b.y - uy * head - ux * head * 0.55);
  g.closePath();
  g.fill();
}

function disc(ctx: LayerContext, x: number, y: number, radius: number, h = 0): void {
  const points: [number, number][] = [];
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    points.push([x + Math.cos(a) * radius, y + Math.sin(a) * radius]);
  }
  path(ctx, points, h);
  ctx.g.closePath();
}

/**
 * Étiquette lisible sur le rendu (texte clair, liseré sombre), centrée sur un point de la carte.
 * Rend faux sans rien tracer si elle couvrirait une étiquette déjà posée (`force`: tracée quand même).
 */
function label(
  ctx: LayerContext,
  text: string,
  x: number,
  y: number,
  options: { h?: number; color?: string; force?: boolean; dy?: number } = {},
): boolean {
  const p = ctx.proj.toScreen(x, y, options.h ?? 0);
  return labelAt(ctx, text, p.x, p.y + (options.dy ?? 0), options.color, options.force);
}

function labelAt(
  ctx: LayerContext,
  text: string,
  px: number,
  py: number,
  color = '#ffffff',
  force = false,
  align: CanvasTextAlign = 'center',
): boolean {
  const { g, proj } = ctx;
  g.font = FONT;
  const width = g.measureText(text).width;
  const anchor = align === 'center' ? px - width / 2 : align === 'right' ? px - width : px;
  if (anchor + width < 0 || py < -7 || anchor > proj.width || py > proj.height + 7) return false;
  // Une étiquette à cheval sur le bord rentre dans l'image: un identifiant coupé ne sert à rien.
  const left = Math.max(3, Math.min(proj.width - width - 3, anchor));
  const box = { x0: left - 2, y0: py - 7, x1: left + width + 2, y1: py + 7 };
  if (
    !force &&
    ctx.taken.some((t) => box.x0 < t.x1 && t.x0 < box.x1 && box.y0 < t.y1 && t.y0 < box.y1)
  )
    return false;
  ctx.taken.push(box);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.strokeText(text, left, py);
  g.fillStyle = color;
  g.fillText(text, left, py);
  return true;
}

function inBox(b: Box, x: number, y: number, margin = 0): boolean {
  return x >= b.x0 - margin && x <= b.x1 + margin && y >= b.y0 - margin && y <= b.y1 + margin;
}

function spaceBox(space: OpenSpace): Box {
  const r = space.rect;
  return { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
}

function front(rotation: number): Point {
  return {
    x: rotation === 1 ? 1 : rotation === 3 ? -1 : 0,
    y: rotation === 0 ? 1 : rotation === 2 ? -1 : 0,
  };
}

function footprintBox(object: SpaceObject): Box {
  if (object.def === undefined)
    return { x0: object.x - 0.5, y0: object.y - 0.5, x1: object.x + 0.5, y1: object.y + 0.5 };
  return boxOf(object.def, object);
}

function blockersOf(ctx: LayerContext): Blockers {
  return placeBlockers(ctx.content, ctx.place, ctx.state, ctx.world);
}

/** Pas de grille lisible à ce zoom: 14 points d'écran au moins entre deux traits. */
function gridStep(pxPerMetre: number): number {
  return [1, 2, 5, 10, 20, 50].find((step) => step * pxPerMetre >= 14) ?? 100;
}

const grid: Layer = {
  id: 'grille',
  titre: 'Grille au mètre et coordonnées',
  draw(ctx) {
    const { g, seen, space, proj } = ctx;
    const step = gridStep(proj.pxPerMetre);
    const first = (v: number, origin: number): number =>
      origin + Math.ceil((v - origin) / step - 1e-9) * step;
    const every = Math.max(1, Math.ceil(30 / (step * proj.pxPerMetre)));
    g.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    for (let x = first(seen.x0, space.origin.x); x <= seen.x1 + 1e-6; x += step) {
      const index = Math.round((x - space.origin.x) / step);
      g.lineWidth = index % 5 === 0 ? 1.2 : 0.6;
      line(ctx, x, seen.y0, x, seen.y1);
      if (index % every === 0)
        label(ctx, String(round(x - space.origin.x)), x, seen.y0, { color: '#ffe9a8', dy: -9 });
    }
    for (let y = first(seen.y0, space.origin.y); y <= seen.y1 + 1e-6; y += step) {
      const index = Math.round((y - space.origin.y) / step);
      g.lineWidth = index % 5 === 0 ? 1.2 : 0.6;
      line(ctx, seen.x0, y, seen.x1, y);
      if (index % every === 0) {
        const p = proj.toScreen(seen.x0, y);
        labelAt(ctx, String(round(y - space.origin.y)), p.x - 6, p.y, '#ffe9a8', false, 'right');
      }
    }
    return { pas: step };
  },
};

const LAYER_COLORS = {
  floor: '#ffb347',
  rug: '#c59bff',
  top: '#ffe66d',
  wall: '#ff8fc7',
} as const;

const footprints: Layer = {
  id: 'emprises',
  titre: 'Emprises des meubles, identifiant et flèche de façade',
  draw(ctx) {
    const { g, seen } = ctx;
    const alerts: string[] = [];
    const walls = blockersOf(ctx);
    let hidden = 0;
    let drawn = 0;
    const solids: { id: string; box: Box }[] = [];
    for (const object of ctx.objects) {
      const box = footprintBox(object);
      const layer = object.def === undefined ? 'floor' : decoOf(object.def).layer;
      const onFloor = layer === 'floor' && object.on === undefined;
      if (object.present && object.authored && onFloor && object.def?.solid === true) {
        for (const other of solids)
          if (overlaps(box, other.box))
            alerts.push(`${object.id} et ${other.id}: emprises solides qui se chevauchent`);
        solids.push({ id: object.id, box });
        let onWall = false;
        for (let cy = Math.floor(box.y0 + 1e-6); cy < Math.ceil(box.y1 - 1e-6); cy += 1)
          for (let cx = Math.floor(box.x0 + 1e-6); cx < Math.ceil(box.x1 - 1e-6); cx += 1)
            if (walls.fixed[cy * walls.width + cx] === 1) onWall = true;
        if (onWall) alerts.push(`${object.id}: emprise sur une case de mur`);
      }
      if (!inBox(seen, object.x, object.y, 1)) continue;
      drawn += 1;
      const color =
        object.def?.solid === false && layer === 'floor' ? '#7fd3ff' : LAYER_COLORS[layer];
      g.setLineDash(object.present ? (object.on === undefined ? [] : [4, 3]) : [2, 4]);
      g.strokeStyle = object.present ? color : 'rgba(210, 210, 210, 0.8)';
      g.fillStyle = g.strokeStyle;
      g.lineWidth = object.id === ctx.selected ? 3 : 1.6;
      rect(ctx, box);
      g.stroke();
      g.setLineDash([]);
      const f = front(object.rotation);
      const depth = (f.x !== 0 ? box.x1 - box.x0 : box.y1 - box.y0) / 2;
      g.lineWidth = 1.6;
      arrow(
        ctx,
        object.x,
        object.y,
        object.x + f.x * (depth + 0.28),
        object.y + f.y * (depth + 0.28),
      );
      if (
        !label(ctx, object.id, object.x, object.y, {
          color: object.present ? '#ffffff' : '#cfcfcf',
        })
      )
        hidden += 1;
    }
    return {
      meubles: drawn,
      ...(hidden > 0 ? { etiquettesCachees: hidden } : {}),
      alertes: alerts,
    };
  },
};

/** Remplit des plages de cases d'une même ligne: un quadrilatère par plage. */
function fillCells(ctx: LayerContext, test: (cx: number, cy: number) => boolean): number {
  const { seen } = ctx;
  let count = 0;
  for (let cy = Math.floor(seen.y0); cy < Math.ceil(seen.y1); cy += 1) {
    let start: number | null = null;
    for (let cx = Math.floor(seen.x0); cx <= Math.ceil(seen.x1); cx += 1) {
      const on = cx < Math.ceil(seen.x1) && test(cx, cy);
      if (on) {
        count += 1;
        start ??= cx;
      } else if (start !== null) {
        rect(ctx, { x0: start, y0: cy, x1: cx, y1: cy + 1 });
        ctx.g.fill();
        start = null;
      }
    }
  }
  return count;
}

const collisions: Layer = {
  id: 'collisions',
  titre: 'Cases pleines: murs (rouge) et meubles solides (orange)',
  draw(ctx) {
    const b = blockersOf(ctx);
    const at = (cells: Uint8Array, cx: number, cy: number): boolean =>
      cx >= 0 && cy >= 0 && cx < b.width && cy < b.height && cells[cy * b.width + cx] === 1;
    ctx.g.fillStyle = 'rgba(214, 48, 49, 0.42)';
    const walls = fillCells(ctx, (cx, cy) => at(b.fixed, cx, cy));
    ctx.g.fillStyle = 'rgba(255, 159, 26, 0.5)';
    const props = fillCells(ctx, (cx, cy) => !at(b.fixed, cx, cy) && at(b.props, cx, cy));
    return { murs: walls, meubles: props };
  },
};

/** D'où l'on part à pied dans un espace: devant sa première porte, ou au point d'arrivée du lieu. */
export function arrivalSpot(place: PlaceContent, space: OpenSpace): Point | null {
  const box = spaceBox(space);
  if (space.interior !== null) {
    const sills = sillsOf(place);
    for (const [id, door] of Object.entries(place.map.doors ?? {})) {
      const sill = sills[id];
      if (sill === undefined || !inBox(box, door.x, door.y, 1.01)) continue;
      const out = sill.kind === 'floor' ? PLACES.floorArriveOffset : PLACES.arriveOffset;
      const spot = { x: sill.x + sill.nx * out, y: sill.y + sill.ny * out };
      if (inBox(box, spot.x, spot.y)) return spot;
    }
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  }
  return place.map.points[place.def.station.arrival] ?? null;
}

function walkStart(ctx: LayerContext): Point {
  return arrivalSpot(ctx.place, ctx.space) ?? ctx.target;
}

const reachCache = new WeakMap<WorldState, { key: string; cells: Set<number> }>();

function reachable(ctx: LayerContext): { from: Point; cells: Set<number> } {
  const from = walkStart(ctx);
  const key = `${ctx.space.interior ?? ''}:${String(from.x)}:${String(from.y)}`;
  const cached = reachCache.get(ctx.world);
  if (cached?.key === key) return { from, cells: cached.cells };
  const cells = reachableCells(blockersOf(ctx), from.x, from.y);
  reachCache.set(ctx.world, { key, cells });
  return { from, cells };
}

const walkable: Layer = {
  id: 'marche',
  titre: 'Cases où l’on marche (vert) et cases libres inaccessibles (jaune)',
  draw(ctx) {
    const b = blockersOf(ctx);
    const { from, cells } = reachable(ctx);
    const box = spaceBox(ctx.space);
    const free = (cx: number, cy: number): boolean =>
      cx >= 0 &&
      cy >= 0 &&
      cx < b.width &&
      cy < b.height &&
      inBox(box, cx + 0.5, cy + 0.5) &&
      b.fixed[cy * b.width + cx] !== 1 &&
      b.props[cy * b.width + cx] !== 1;
    ctx.g.fillStyle = 'rgba(46, 204, 113, 0.3)';
    const reached = fillCells(ctx, (cx, cy) => free(cx, cy) && cells.has(cy * b.width + cx));
    ctx.g.fillStyle = 'rgba(241, 196, 15, 0.6)';
    const lonely: string[] = [];
    const isolated = fillCells(ctx, (cx, cy) => {
      const alone = free(cx, cy) && !cells.has(cy * b.width + cx);
      if (alone && lonely.length < 6) lonely.push(local(ctx, cx + 0.5, cy + 0.5));
      return alone;
    });
    ctx.g.fillStyle = '#2ecc71';
    disc(ctx, from.x, from.y, 0.18);
    ctx.g.fill();
    // Dehors, les cases libres hors d'atteinte sont le décor (prés clos, toits): seul un intérieur alerte.
    const alerts =
      isolated > 0 && ctx.space.interior !== null
        ? [
            `${String(isolated)} case(s) libre(s) inaccessible(s) à pied depuis la porte (${lonely.join(' ; ')})`,
          ]
        : [];
    return {
      depuis: local(ctx, from.x, from.y),
      atteignables: reached,
      isolees: isolated,
      alertes: alerts,
    };
  },
};

/**
 * Le logement dont un morceau couvre l'espace ouvert. Ailleurs (un commerce, une école), une
 * fiche de circonstance: une seule pièce restaurée qui admet tout, ses portes pour entrées. Les
 * règles de `placementRefusal` valent alors pour n'importe quelle pièce.
 */
export function housingFor(
  place: PlaceContent,
  space: OpenSpace,
): { housing: HousingDef; real: boolean } | null {
  const box = spaceBox(space);
  for (const housing of Object.values(place.housings)) {
    const areas = [...housing.rooms.map((room) => room.area), housing.garden].filter(
      (area) => area !== null,
    );
    const touches = areas.some((a) =>
      overlaps({ x0: a.x, y0: a.y, x1: a.x + a.w, y1: a.y + a.h }, box),
    );
    if (touches) return { housing, real: true };
  }
  if (space.interior === null) return null;
  const doors = Object.values(place.map.doors ?? {})
    .filter((door) => inBox(box, door.x, door.y, 1.01))
    .map((door) => ({ x: door.x, y: door.y }));
  const entrance = doors[0] ?? { x: box.x0 + 0.5, y: box.y0 + 0.5 };
  return {
    real: false,
    housing: {
      schema: 1,
      id: 'atelier',
      name: 'Pièce hors logement',
      kind: 'house',
      entrance,
      doors: doors.slice(1),
      rooms: [
        {
          id: 'piece',
          name: 'Pièce',
          area: space.rect,
          floor: 0,
          start: 'restored',
          requires: [],
          stages: [],
          unlocks: ['sleep', 'cook', 'wash', 'store'],
          clue: null,
        },
      ],
      garden: null,
      stock: {},
    },
  };
}

const poseCache = new WeakMap<
  WorldState,
  Map<string, { x: number; y: number; refusal: PlacementRefusal | null }[]>
>();

const placement: Layer = {
  id: 'pose',
  titre: 'Où un meuble se poserait (vert) ou non (rouge, avec la raison)',
  draw(ctx) {
    const { g, content, seen } = ctx;
    const type = ctx.params.poseType ?? (content.props.chaise === undefined ? '' : 'chaise');
    const def = content.props[type];
    if (def === undefined)
      return { alertes: [`type de meuble inconnu pour le calque pose: « ${type} »`] };
    const found = housingFor(ctx.place, ctx.space);
    if (found === null)
      return {
        type,
        alertes: ['aucun logement ici: le calque pose ne juge que les logements et les pièces'],
      };
    const rotation = ctx.params.poseRotation ?? 0;
    const size = footprintOf(def, rotation);
    const step = HOUSING_TUNING.gridStep;
    // La règle du jeu vérifie le passage à chaque essai (plusieurs secondes dans un vrai logement):
    // le relevé d'un monde se garde tant que rien n'y change.
    const key = `${found.housing.id}:${type}:${String(rotation)}:${[seen.x0, seen.y0, seen.x1, seen.y1].join(',')}`;
    let byKey = poseCache.get(ctx.world);
    if (byKey === undefined) {
      byKey = new Map();
      poseCache.set(ctx.world, byKey);
    }
    let tries = byKey.get(key);
    if (tries === undefined) {
      tries = [];
      for (let y = snap(seen.y0, size.h); y <= seen.y1 + 1e-6; y += step)
        for (let x = snap(seen.x0, size.w); x <= seen.x1 + 1e-6; x += step) {
          const refusal = placementRefusal({
            content,
            place: ctx.place,
            state: ctx.state,
            world: ctx.world,
            housing: found.housing,
            candidate: { type, x, y, rotation },
            exclude: new Set(),
          });
          if (refusal !== 'outside') tries.push({ x, y, refusal });
        }
      byKey.set(key, tries);
    }
    const counts: Record<string, number> = {};
    let ok = 0;
    const cell = Math.max(2, step * ctx.proj.pxPerMetre * 0.16);
    for (const { x, y, refusal } of tries) {
      if (refusal === null) ok += 1;
      else counts[REFUSAL_TEXT[refusal]] = (counts[REFUSAL_TEXT[refusal]] ?? 0) + 1;
      const p = ctx.proj.toScreen(x, y);
      g.fillStyle = refusal === null ? 'rgba(46, 204, 113, 0.9)' : 'rgba(231, 76, 60, 0.9)';
      g.beginPath();
      g.arc(p.x, p.y, cell, 0, Math.PI * 2);
      g.fill();
    }
    return {
      type,
      rotation,
      logement: found.real ? found.housing.id : null,
      possibles: ok,
      refus: counts,
    };
  },
};

const doors: Layer = {
  id: 'portes',
  titre: 'Portes: seuil, sens d’arrivée, point d’arrivée et dégagement',
  draw(ctx) {
    const { g, place } = ctx;
    const box = spaceBox(ctx.space);
    const sills = sillsOf(place);
    const b = blockersOf(ctx);
    const radius = ctx.content.settings.movement.radius;
    const alerts: string[] = [];
    let count = 0;
    for (const [id, door] of Object.entries(place.map.doors ?? {})) {
      const sill = sills[id];
      if (sill === undefined || !inBox(box, door.x, door.y, 1.01)) continue;
      count += 1;
      const out = sill.kind === 'floor' ? PLACES.floorArriveOffset : PLACES.arriveOffset;
      const spot = { x: sill.x + sill.nx * out, y: sill.y + sill.ny * out };
      g.strokeStyle = '#48dbfb';
      g.fillStyle = '#48dbfb';
      g.lineWidth = 3.5;
      line(
        ctx,
        sill.x - sill.ny * sill.halfWidth,
        sill.y + sill.nx * sill.halfWidth,
        sill.x + sill.ny * sill.halfWidth,
        sill.y - sill.nx * sill.halfWidth,
      );
      g.lineWidth = 1.6;
      arrow(ctx, sill.x, sill.y, spot.x + sill.nx * 0.35, spot.y + sill.ny * 0.35);
      // Dégagement: ce que le mode déco garde libre (case d'arrivée et bande devant), la forme
      // du contrôle de cohérence.
      g.setLineDash([5, 4]);
      g.lineWidth = 1.2;
      for (const clear of doorKeepClear(place, null, door)) {
        rect(ctx, clear);
        g.stroke();
      }
      g.setLineDash([]);
      const blocked = bodyCollides(b, spot.x, spot.y, radius);
      if (blocked)
        alerts.push(`${id}: le point d'arrivée (${local(ctx, spot.x, spot.y)}) est bouché`);
      g.fillStyle = blocked ? '#ff4757' : '#48dbfb';
      disc(ctx, spot.x, spot.y, 0.16);
      g.fill();
      label(ctx, `${id} > ${door.to}`, sill.x, sill.y, { color: '#c8f4ff', dy: 12 });
    }
    return { portes: count, alertes: alerts };
  },
};

const lying: LyingPose = { x: 0, y: 0, facing: 0, height: 0 };

const seats: Layer = {
  id: 'assises',
  titre: 'Places assises et couchages: où le personnage sera vraiment',
  draw(ctx) {
    const { g, content } = ctx;
    const b = blockersOf(ctx);
    const radius = content.settings.movement.radius;
    const alerts: string[] = [];
    let sitting = 0;
    let beds = 0;
    const sideways: string[] = [];
    for (const object of ctx.objects) {
      const def = object.def;
      if (def === undefined || !object.present) continue;
      for (const brick of def.bricks) {
        if (brick.brick === 'sit') {
          const measured =
            CHARACTER_SETTINGS.seat.byModel[def.model] ?? CHARACTER_SETTINGS.seat.standIn;
          const height = brick.height ?? measured.height;
          if (DECOR_MANIFEST.models[def.model] === undefined && brick.height === undefined)
            alerts.push(
              `${object.id}: modèle « ${def.model} » sans assise mesurée (forme provisoire, ${String(height)} m)`,
            );
          for (let seat = 0; seat < brick.seats; seat += 1) {
            sitting += 1;
            const pose = seatPose(
              {
                id: object.id,
                type: object.type,
                x: object.x,
                y: object.y,
                rotation: object.rotation,
              },
              def,
              brick.seats,
              seat,
            );
            const f = front(object.rotation);
            const depth = footprintOf(def, object.rotation);
            const out = (f.x !== 0 ? depth.w : depth.h) / 2 + radius + 0.05;
            const stand = { x: pose.x + f.x * out, y: pose.y + f.y * out };
            // Devant bouché (une chaise face à sa table): le jeu relève alors sur la case libre la
            // plus proche. Ce n'est pas une faute, mais c'est bon à savoir: l'anneau passe à l'ambre.
            const blocked = bodyCollides(b, stand.x, stand.y, radius);
            if (blocked) sideways.push(`${object.id}:${String(seat)}`);
            g.strokeStyle = blocked ? '#ffb142' : '#55efc4';
            g.fillStyle = g.strokeStyle;
            g.lineWidth = 1.2;
            const foot = ctx.proj.toScreen(pose.x, pose.y, 0);
            const top = ctx.proj.toScreen(pose.x, pose.y, height);
            g.beginPath();
            g.moveTo(foot.x, foot.y);
            g.lineTo(top.x, top.y);
            g.stroke();
            g.lineWidth = 2;
            disc(ctx, pose.x, pose.y, 0.2, height);
            g.stroke();
            arrow(ctx, pose.x, pose.y, pose.x + f.x * 0.45, pose.y + f.y * 0.45, height);
            label(
              ctx,
              `${String(seat)}: ${String(round(height)).replace('.', ',')} m`,
              pose.x,
              pose.y,
              {
                h: height,
                color: '#b8ffe9',
                dy: -11,
              },
            );
          }
        } else if (brick.brick === 'sleep') {
          for (let seat = 0; seat < brick.places; seat += 1) {
            const pose = lyingOn(
              content,
              ctx.world,
              ctx.state,
              object.id,
              seat,
              1.55,
              CHARACTER_SETTINGS.lie.fallback,
              lying,
              brick.places,
            );
            if (pose === null) continue;
            beds += 1;
            const head = {
              x: pose.x - Math.cos(pose.facing) * 1.55,
              y: pose.y - Math.sin(pose.facing) * 1.55,
            };
            g.strokeStyle = '#a29bfe';
            g.fillStyle = '#a29bfe';
            g.lineWidth = 2.5;
            arrow(ctx, head.x, head.y, pose.x, pose.y, pose.height);
            disc(ctx, head.x, head.y, 0.13, pose.height);
            g.fill();
            if (
              !inBox(footprintBox(object), head.x, head.y, 0.05) ||
              !inBox(footprintBox(object), pose.x, pose.y, 0.3)
            )
              alerts.push(`${object.id} place ${String(seat)}: le dormeur dépasse du couchage`);
          }
        }
      }
    }
    return { assises: sitting, couchages: beds, releveDeCote: sideways, alertes: alerts };
  },
};

const reaches: Layer = {
  id: 'portees',
  titre: 'Portée de la touche d’action autour de chaque meuble qui sert',
  draw(ctx) {
    const { g, content } = ctx;
    const reach = content.settings.reach.action;
    const b = blockersOf(ctx);
    const { cells } = reachable(ctx);
    const alerts: string[] = [];
    let count = 0;
    for (const object of ctx.objects) {
      if (!object.present || object.on !== undefined || (object.def?.bricks.length ?? 0) === 0)
        continue;
      count += 1;
      const box = footprintBox(object);
      const outline: [number, number][] = [];
      const corners: [number, number, number][] = [
        [box.x1, box.y0, -Math.PI / 2],
        [box.x1, box.y1, 0],
        [box.x0, box.y1, Math.PI / 2],
        [box.x0, box.y0, Math.PI],
      ];
      for (const [cx, cy, start] of corners)
        for (let i = 0; i <= 4; i += 1) {
          const a = start + (i / 4) * (Math.PI / 2);
          outline.push([cx + Math.cos(a) * reach, cy + Math.sin(a) * reach]);
        }
      let usable = false;
      for (
        let cy = Math.floor(box.y0 - reach);
        cy <= Math.floor(box.y1 + reach) && !usable;
        cy += 1
      )
        for (let cx = Math.floor(box.x0 - reach); cx <= Math.floor(box.x1 + reach); cx += 1) {
          if (!cells.has(cy * b.width + cx)) continue;
          const dx = Math.max(box.x0 - (cx + 0.5), 0, cx + 0.5 - box.x1);
          const dy = Math.max(box.y0 - (cy + 0.5), 0, cy + 0.5 - box.y1);
          if (Math.hypot(dx, dy) <= reach) {
            usable = true;
            break;
          }
        }
      if (!usable)
        alerts.push(`${object.id} (${object.type}): aucune case où l'on marche à portée d'action`);
      g.strokeStyle = usable ? 'rgba(116, 185, 255, 0.85)' : '#ff4757';
      g.lineWidth = usable ? 1 : 2;
      g.setLineDash([3, 3]);
      path(ctx, outline);
      g.closePath();
      g.stroke();
      g.setLineDash([]);
    }
    return { meubles: count, portee: reach, alertes: alerts };
  },
};

const points: Layer = {
  id: 'points',
  titre: 'Points nommés de la carte',
  draw(ctx) {
    const { g, seen } = ctx;
    let count = 0;
    for (const [id, p] of Object.entries(ctx.place.map.points)) {
      if (!inBox(seen, p.x, p.y)) continue;
      count += 1;
      g.strokeStyle = '#fdcb6e';
      g.lineWidth = 2;
      line(ctx, p.x - 0.15, p.y - 0.15, p.x + 0.15, p.y + 0.15);
      line(ctx, p.x - 0.15, p.y + 0.15, p.x + 0.15, p.y - 0.15);
      label(ctx, id, p.x, p.y, { color: '#ffeaa7', dy: 11 });
    }
    return { points: count };
  },
};

const marks: Layer = {
  id: 'reperes',
  titre: 'Repères de quêtes, points d’intérêt et repères lointains',
  draw(ctx) {
    const { g, seen, place } = ctx;
    const at = new Map<string, { x: number; y: number; names: string[] }>();
    for (const line of Object.values(place.quests))
      for (const chapter of line.chapters)
        for (const step of chapter.steps) {
          const target = step.target;
          if (target === null) continue;
          const where =
            'point' in target
              ? place.map.points[target.point]
              : ctx.state.villagers[target.villager]?.body;
          if (where === undefined || !inBox(seen, where.x, where.y)) continue;
          const key = `${String(where.x)}:${String(where.y)}`;
          const entry = at.get(key) ?? { x: where.x, y: where.y, names: [] };
          entry.names.push(`${line.id}:${step.id}`);
          at.set(key, entry);
        }
    for (const entry of at.values()) {
      g.fillStyle = '#ff7675';
      disc(ctx, entry.x, entry.y, 0.22);
      g.fill();
      const more = entry.names.length > 1 ? ` (+${String(entry.names.length - 1)})` : '';
      label(ctx, `${entry.names[0] ?? ''}${more}`, entry.x, entry.y, { color: '#ffd0cf', dy: -12 });
    }
    let interests = 0;
    for (const [id, interest] of Object.entries(place.map.interests ?? {})) {
      if (!inBox(seen, interest.x, interest.y)) continue;
      interests += 1;
      g.fillStyle = '#00cec9';
      disc(ctx, interest.x, interest.y, 0.18);
      g.fill();
      label(ctx, `${id} (${interest.kind})`, interest.x, interest.y, { color: '#c6fffb', dy: 12 });
    }
    for (const [id, landmark] of Object.entries(place.map.landmarks ?? {})) {
      if (!inBox(seen, landmark.x, landmark.y)) continue;
      label(ctx, `▲ ${id} ${String(landmark.height)} m`, landmark.x, landmark.y, {
        color: '#ffffff',
        h: landmark.height,
      });
    }
    return { quetes: at.size, interets: interests };
  },
};

const ZONE_COLORS = ['#74b9ff', '#55efc4', '#ffeaa7', '#fab1a0', '#a29bfe', '#fd79a8'];

const zones: Layer = {
  id: 'zones',
  titre: 'Zones du plan et leur acte d’ouverture',
  draw(ctx) {
    const { g } = ctx;
    const all = Object.entries(ctx.place.map.zones ?? {});
    all.forEach(([id, zone], index) => {
      const color = ZONE_COLORS[index % ZONE_COLORS.length] ?? '#ffffff';
      g.strokeStyle = color;
      g.lineWidth = 2;
      path(ctx, zone.polygon);
      g.closePath();
      g.stroke();
      g.globalAlpha = 0.1;
      g.fillStyle = color;
      g.fill();
      g.globalAlpha = 1;
      let cx = 0;
      let cy = 0;
      for (const [x, y] of zone.polygon) {
        cx += x / zone.polygon.length;
        cy += y / zone.polygon.length;
      }
      label(ctx, `${id}: ${zone.name} (acte ${String(zone.act)})`, cx, cy, { color, force: true });
    });
    return { zones: all.length };
  },
};

const EDGE_COLORS: Readonly<Record<string, string>> = {
  route: '#dfe6e9',
  rue: '#ffeaa7',
  chemin: '#fdcb6e',
  sentier: '#e17055',
  voie: '#636e72',
  interieur: '#a29bfe',
  porte: '#48dbfb',
};

const paths: Layer = {
  id: 'chemins',
  titre: 'Graphe des chemins du plan (couleur par nature, verrous en rouge)',
  draw(ctx) {
    const { g, seen } = ctx;
    const graph = ctx.place.map.graph;
    if (graph === undefined) return { noeuds: 0, aretes: 0 };
    const open = spaceBox(ctx.space);
    let edges = 0;
    for (const edge of graph.edges) {
      const a = graph.nodes[edge.a];
      const b = graph.nodes[edge.b];
      if (a === undefined || b === undefined) continue;
      // Une porte relie le dehors à sa pièce, rangée loin sur la carte: ce trait-là traverserait
      // tout le plan. On ne trace que les arêtes dont les deux bouts sont dans l'espace ouvert.
      if (!inBox(open, a.x, a.y, 1.01) || !inBox(open, b.x, b.y, 1.01)) continue;
      if (!inBox(seen, a.x, a.y, 2) && !inBox(seen, b.x, b.y, 2)) continue;
      edges += 1;
      const closed = edge.lock !== null && !isLockOpen(ctx, edge.lock);
      g.strokeStyle = closed ? '#ff4757' : (EDGE_COLORS[edge.kind] ?? '#ffffff');
      g.lineWidth = closed ? 3 : 2;
      g.setLineDash(closed ? [6, 4] : []);
      line(ctx, a.x, a.y, b.x, b.y);
      g.setLineDash([]);
    }
    let nodes = 0;
    for (const [id, node] of Object.entries(graph.nodes)) {
      if (!inBox(seen, node.x, node.y) || !inBox(open, node.x, node.y, 1.01)) continue;
      nodes += 1;
      g.fillStyle = '#ffffff';
      disc(ctx, node.x, node.y, 0.2);
      g.fill();
      if (ctx.proj.pxPerMetre >= 6) label(ctx, id, node.x, node.y, { color: '#ffffff', dy: -10 });
    }
    return { noeuds: nodes, aretes: edges };
  },
};

const locks: Layer = {
  id: 'verrous',
  titre: 'Verrous d’histoire: emprise fermée (rouge) ou levée (vert), modèle montré',
  draw(ctx) {
    const { g, seen } = ctx;
    const closed: string[] = [];
    const open: string[] = [];
    const fallback: string[] = [];
    for (const [id, lock] of Object.entries(ctx.place.map.locks ?? {})) {
      const isOpen = isLockOpen(ctx, id);
      (isOpen ? open : closed).push(id);
      // Ce que le rendu montre à chaque pied: son modèle, le sol, ou la barrière de repli tant
      // que le modèle attend. Le rang d'une emprise est celui de son pied.
      if (lock.look !== undefined && !lockShow(lock).closed) fallback.push(id);
      lock.rects.forEach((r, i) => {
        const site = lock.look?.sites[i];
        const show = site === undefined ? null : siteShow(lock, site);
        const wanted = site?.model ?? lock.look?.model ?? null;
        const model =
          show === null
            ? ''
            : isOpen
              ? ` · ${show.open ?? 'rien'}`
              : ` · ${wanted ?? 'le sol'}${show.closed !== null || show.ground ? '' : ' (repli)'}`;
        const box = { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
        if (!overlaps(box, seen)) return;
        g.strokeStyle = isOpen ? '#2ecc71' : '#ff4757';
        g.fillStyle = isOpen ? 'rgba(46, 204, 113, 0.18)' : 'rgba(255, 71, 87, 0.35)';
        g.lineWidth = 2;
        rect(ctx, box);
        g.fill();
        g.stroke();
        label(ctx, `${id} ${isOpen ? 'levé' : 'fermé'}${model}`, r.x + r.w / 2, r.y + r.h / 2, {
          color: '#ffffff',
          force: true,
        });
      });
    }
    return { fermes: closed, leves: open, repli: fallback };
  },
};

const buildings: Layer = {
  id: 'batiments',
  titre: 'Bâtiments du plan: emprise, porte, intérieur',
  draw(ctx) {
    const { g, seen } = ctx;
    let count = 0;
    for (const [id, building] of Object.entries(ctx.place.map.buildings ?? {})) {
      const r = building.rect;
      const box = { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
      if (!overlaps(box, seen)) continue;
      count += 1;
      g.strokeStyle = '#fab1a0';
      g.lineWidth = 2;
      rect(ctx, box);
      g.stroke();
      if (building.door !== null) {
        g.fillStyle = '#48dbfb';
        disc(ctx, building.door.x + 0.5, building.door.y + 0.5, 0.3);
        g.fill();
      }
      const inside = building.interior === null ? '' : ` > ${building.interior}`;
      label(ctx, `${id}${inside}`, r.x + r.w / 2, r.y + r.h / 2, { color: '#ffe1d9' });
    }
    return { batiments: count };
  },
};

const villagers: Layer = {
  id: 'habitants',
  titre: 'Habitants à l’heure choisie, d’après leur planning',
  draw(ctx) {
    const { g, place, state } = ctx;
    const box = spaceBox(ctx.space);
    const list: Record<string, string> = {};
    for (const def of place.villagers) {
      const villager = state.villagers[def.id];
      if (villager === undefined) continue;
      const life = villager.life;
      const { x, y } = villager.body;
      if (life?.presence === 'away') {
        list[def.id] = 'absent du lieu';
        continue;
      }
      if (life?.presence === 'inside') {
        const entry = def.life?.schedule[life.entry];
        const home = entry !== undefined && 'indoors' in entry.at ? entry.at.indoors : '?';
        list[def.id] = `rentré chez soi (${home}), ${life.activity ?? entry?.activity ?? ''}`;
        continue;
      }
      const room = place.interiors.find(
        (r) => x >= r.at.x && y >= r.at.y && x <= r.at.x + r.width && y <= r.at.y + r.height,
      );
      const entry = life === undefined ? undefined : def.life?.schedule[life.entry];
      const doing = life?.activity ?? entry?.activity ?? 'sans planning';
      const where = room === undefined ? 'dehors' : room.id;
      const ox = room === undefined ? 0 : room.at.x;
      const oy = room === undefined ? 0 : room.at.y;
      list[def.id] =
        `${where} ${String(round(x - ox))},${String(round(y - oy))} ${doing} (${life?.pose ?? 'stand'})`;
      if (!inBox(box, x, y, 1) || !inBox(ctx.seen, x, y, 1)) continue;
      g.strokeStyle = '#fd79a8';
      g.lineWidth = 2;
      disc(ctx, x, y, 0.35);
      g.stroke();
      label(ctx, `${def.name}: ${doing}`, x, y, { h: 1.95, color: '#ffd3e4', force: true });
    }
    return { habitants: list };
  },
};

/** Silhouette humaine d'échelle (1,75 m), tracée à plat sur l'image. */
function silhouette(ctx: LayerContext, x: number, y: number): void {
  const { g, proj } = ctx;
  g.strokeStyle = '#ff5fd2';
  g.fillStyle = '#ff5fd2';
  g.lineCap = 'round';
  if (proj.pitch > 1.3) {
    // Vue du dessus: les épaules (0,46 m sur 0,26 m) et la tête.
    g.lineWidth = 2;
    const shoulders: [number, number][] = [];
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2;
      shoulders.push([x + Math.cos(a) * 0.23, y + Math.sin(a) * 0.13]);
    }
    path(ctx, shoulders);
    g.closePath();
    g.stroke();
    disc(ctx, x, y, 0.1);
    g.fill();
    label(ctx, '1,75 m', x, y, { color: '#ffc4f0', dy: 14, force: true });
    return;
  }
  const at = (side: number, h: number): { x: number; y: number } => {
    const p = proj.toScreen(x, y, h);
    return { x: p.x + side * proj.pxPerMetre, y: p.y };
  };
  const stroke = (a: { x: number; y: number }, b: { x: number; y: number }): void => {
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  };
  g.lineWidth = Math.max(2, proj.pxPerMetre * 0.07);
  stroke(at(0, 1.45), at(0, 0.85));
  stroke(at(-0.21, 1.42), at(0.21, 1.42));
  stroke(at(-0.21, 1.42), at(-0.26, 0.82));
  stroke(at(0.21, 1.42), at(0.26, 0.82));
  stroke(at(0, 0.85), at(-0.12, 0));
  stroke(at(0, 0.85), at(0.12, 0));
  const head = at(0, 1.63);
  g.beginPath();
  g.arc(head.x, head.y, proj.pxPerMetre * 0.12, 0, Math.PI * 2);
  g.fill();
  const top = at(0, 1.75);
  labelAt(ctx, '1,75 m', top.x, top.y - 9, '#ffc4f0', true);
}

const scale: Layer = {
  id: 'echelle',
  titre: 'Silhouette humaine d’échelle (1,75 m), posable',
  draw(ctx) {
    const at = (ctx.params.silhouettes ?? []).map((p) => ({
      x: p.x + ctx.space.origin.x,
      y: p.y + ctx.space.origin.y,
    }));
    const where = at.length > 0 ? at : [ctx.target];
    for (const p of where) silhouette(ctx, p.x, p.y);
    return { silhouettes: where.map((p) => local(ctx, p.x, p.y)) };
  },
};

/** Teinte d'une place selon son rang: les meilleures en vert franc, les autres plus pâles. */
const PLACE_TINT = {
  cell: 'rgba(46, 204, 113, 0.28)',
  best: 'rgba(39, 174, 96, 0.95)',
  arrow: 'rgba(20, 90, 50, 0.95)',
  ranked: 8,
} as const;

const places: Layer = {
  id: 'places',
  titre: 'Où ce meuble tient (cases vertes, flèche vers la façade, les huit meilleures numérotées)',
  draw(ctx) {
    const found = ctx.params.places;
    if (found === undefined) return { possibles: 0, alertes: ['calque places: lance « places »'] };
    const def = ctx.content.props[found.type];
    if (def === undefined) return { alertes: [`type inconnu « ${found.type} »`] };
    const { g } = ctx;
    // Les cases: chaque centre possible, quelle que soit la rotation, teinté une fois.
    const cells = new Set<string>();
    g.fillStyle = PLACE_TINT.cell;
    for (const c of found.liste) {
      const key = `${String(c.x)},${String(c.y)}`;
      if (cells.has(key)) continue;
      cells.add(key);
      rect(ctx, { x0: c.x - 0.25, y0: c.y - 0.25, x1: c.x + 0.25, y1: c.y + 0.25 });
      g.fill();
    }
    // Une flèche par rotation possible, du centre vers la façade.
    g.strokeStyle = PLACE_TINT.arrow;
    g.fillStyle = PLACE_TINT.arrow;
    g.lineWidth = 1.2;
    for (const c of found.liste) {
      const f = front(c.rotation);
      arrow(ctx, c.x, c.y, c.x + f.x * 0.32, c.y + f.y * 0.32);
    }
    // Les meilleures: leur emprise en entier, et leurs rangs réunis par case (« 1, 2 »).
    const ranks = new Map<string, { x: number; y: number; ranks: number[] }>();
    found.liste.slice(0, PLACE_TINT.ranked).forEach((c, i) => {
      g.strokeStyle = PLACE_TINT.best;
      g.lineWidth = i === 0 ? 3 : 1.6;
      g.setLineDash(i === 0 ? [] : [5, 4]);
      rect(ctx, boxOf(def, c));
      g.stroke();
      g.setLineDash([]);
      const key = `${String(c.x)},${String(c.y)}`;
      const cell = ranks.get(key) ?? { x: c.x, y: c.y, ranks: [] };
      cell.ranks.push(i + 1);
      ranks.set(key, cell);
    });
    for (const cell of ranks.values()) {
      const p = ctx.proj.toScreen(cell.x, cell.y);
      g.fillStyle = 'rgba(20, 90, 50, 0.92)';
      g.beginPath();
      g.arc(p.x, p.y, 9 + 3 * (cell.ranks.length - 1), 0, Math.PI * 2);
      g.fill();
      labelAt(ctx, cell.ranks.join(','), p.x, p.y, '#e9fff0', true);
    }
    return { type: found.type, possibles: found.liste.length, cases: cells.size };
  },
};

/** Les changements en attente: posés ou déplacés en orange, place d'avant en tirets gris. */
const changes: Layer = {
  id: 'changements',
  titre: 'Changements en attente: nouvelle place (orange), ancienne place (tirets)',
  draw(ctx) {
    const asked = ctx.params.changements;
    if (asked === undefined) return { objets: 0 };
    const { g } = ctx;
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(90, 90, 90, 0.95)';
    g.setLineDash([4, 4]);
    for (const old of asked.anciennes) {
      rect(ctx, old);
      g.stroke();
    }
    g.setLineDash([]);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(243, 156, 18, 0.98)';
    let seen = 0;
    for (const id of asked.ids) {
      const object = ctx.objects.find((o) => o.id === id);
      if (object === undefined) continue;
      seen += 1;
      rect(ctx, footprintBox(object));
      g.stroke();
    }
    return { objets: seen, anciennes: asked.anciennes.length };
  },
};

const selection: Layer = {
  id: 'selection',
  titre: 'Objet sélectionné',
  draw(ctx) {
    const object = ctx.objects.find((o) => o.id === ctx.selected);
    if (object === undefined) return { objet: null };
    const { g } = ctx;
    const box = footprintBox(object);
    const height = DECOR_MANIFEST.models[object.def?.model ?? '']?.size.h ?? 0.9;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.5;
    rect(ctx, box, 0);
    g.stroke();
    g.lineWidth = 1.2;
    rect(ctx, box, height);
    g.stroke();
    for (const [x, y] of [
      [box.x0, box.y0],
      [box.x1, box.y0],
      [box.x1, box.y1],
      [box.x0, box.y1],
    ] as const) {
      const a = ctx.proj.toScreen(x, y, 0);
      const b = ctx.proj.toScreen(x, y, height);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    return { objet: object.id };
  },
};

/** Longueur ronde (m) dont la barre d'échelle fait entre 60 et 160 points. */
function barLength(pxPerMetre: number): number {
  return [0.5, 1, 2, 5, 10, 20, 50, 100].find((m) => m * pxPerMetre >= 60) ?? 200;
}

const caption: Layer = {
  id: 'cartouche',
  titre: 'Cartouche: endroit, moment, vue, nord, barre d’échelle',
  draw(ctx) {
    const { g, proj } = ctx;
    const metres = barLength(proj.pxPerMetre);
    const length = metres * proj.pxPerMetre;
    const y = proj.height - 14;
    g.font = FONT;
    const text = ctx.caption;
    const width = Math.max(g.measureText(text).width + 16, length + 80);
    g.fillStyle = 'rgba(18, 22, 36, 0.72)';
    g.fillRect(6, proj.height - 44, width, 38);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#f3ead8';
    g.fillText(text, 14, proj.height - 32);
    g.strokeStyle = '#f3ead8';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(14, y - 4);
    g.lineTo(14, y + 2);
    g.lineTo(14 + length, y + 2);
    g.lineTo(14 + length, y - 4);
    g.stroke();
    g.fillText(`${String(metres).replace('.', ',')} m`, 22 + length, y);
    // Le nord: la direction de l'écran où part un pas vers le nord de la carte.
    const a = proj.toScreen(ctx.target.x, ctx.target.y);
    const b = proj.toScreen(ctx.target.x, ctx.target.y - 1);
    const norm = Math.hypot(b.x - a.x, b.y - a.y);
    const cx = proj.width - 26;
    const cy = 26;
    g.fillStyle = 'rgba(18, 22, 36, 0.72)';
    g.beginPath();
    g.arc(cx, cy, 20, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f3ead8';
    if (norm > 0.5) {
      const ux = (b.x - a.x) / norm;
      const uy = (b.y - a.y) / norm;
      g.beginPath();
      g.moveTo(cx + ux * 15, cy + uy * 15);
      g.lineTo(cx - ux * 8 - uy * 6, cy - uy * 8 + ux * 6);
      g.lineTo(cx - ux * 8 + uy * 6, cy - uy * 8 - ux * 6);
      g.closePath();
      g.fill();
    }
    g.textAlign = 'center';
    g.fillText('N', cx, cy + 30);
    return {};
  },
};

/** Tous les calques, dans l'ordre du tracé (du sol vers les étiquettes). */
export const LAYERS: readonly Layer[] = [
  collisions,
  walkable,
  zones,
  locks,
  grid,
  buildings,
  paths,
  placement,
  reaches,
  doors,
  footprints,
  seats,
  points,
  marks,
  villagers,
  scale,
  places,
  changes,
  selection,
  caption,
];

export function layerOf(id: string): Layer | undefined {
  return LAYERS.find((layer) => layer.id === id);
}

/** Légende d'une image: endroit, moment, vue. */
export function captionOf(
  content: Content,
  space: OpenSpace,
  world: WorldState,
  weather: string,
  view: string,
): string {
  const where = space.interior === null ? space.place : `${space.place} / ${space.interior}`;
  const season = seasonNameOf(content, world.common.day);
  return `${where} · jour ${String(world.common.day)} (${season}) ${clockText(world.minutes)} ${weather} · ${view}`;
}
