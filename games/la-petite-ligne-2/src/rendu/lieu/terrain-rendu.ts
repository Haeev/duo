/**
 * Ce que le rendu tire de la carte d'un grand lieu, sans Three.js: la nature dessinée de chaque
 * case, la surface sous les pas, le décor provisoire semé par tuile (arbres, buissons, haies des
 * lisières, cultures, traverses), les rails le long du graphe et les volumes des bâtiments. Tout
 * est déterministe (hachage des coordonnées): les deux machines voient le même bourg.
 */
import type { LayerName } from '../encre/couches';
import { TILE_SIZE, decodeTerrain } from '../../donnees/carte';
import { type BuildingForm, type LandmarkForm, type MapDef } from '../../donnees/schemas/lieu';
import type { Sill } from '../../donnees/seuils';
import type { PlacedShop, ShopHint } from './devantures';
import type { KeepOut } from './emprises';
import type { TradingHouse } from './eclairage';
import type { BayRun } from './travees';
import {
  DEFAULT_LOOK,
  GROUND_LOOKS,
  type GroundLook,
  type SurfaceKind,
  TILE_SETTINGS,
  type TileSettings,
} from './reglages-tuiles';
import { LANDMARK_LOOKS } from './reglages-files';
import { tileRect } from './tuiles';
import { laidTracks, subtract, trackLayout, TrackPath, type TrackWork } from './aiguillages';

/** Natures déduites par le rendu, ajoutées après celles de la légende. */
const DERIVED = ['pre', 'cour', 'labour', 'greve'] as const;
/** Les quatre directions de la grille. */
const STRAIGHT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
/** Ce qui compte comme « aménagé »: le bois s'épaissit loin de tout cela. */
const BUILT = new Set([
  'route',
  'rue',
  'chemin',
  'sentier',
  'voie',
  'ouvrage',
  'eau',
  'batiment',
  'quai',
  'cour',
  'labour',
  'champ',
]);

export interface GroundField {
  readonly width: number;
  readonly height: number;
  /** Nom de chaque nature (légende puis natures déduites) et son rendu. */
  readonly names: readonly string[];
  readonly looks: readonly GroundLook[];
  /** Nature dessinée de chaque case (`y * width + x`). */
  readonly cells: Uint8Array;
  /** Distance (cases, bornée à 255) à la case aménagée la plus proche. */
  readonly wild: Uint8Array;
  /**
   * Distance (cases, bornée à 255) au couloir de jeu: 0 partout où l'on peut aller, puis ce qu'il
   * faut franchir de cases hors du couloir (natures à `outside`) pour y revenir. Absente: tout est à 0.
   */
  readonly away?: Uint8Array;
}

/** Hachage entier de deux coordonnées et d'un sel, de 0 à 1 exclu. */
export function hash01(x: number, y: number, salt = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function neighbours4(i: number, width: number, height: number, out: number[]): number[] {
  out.length = 0;
  const x = i % width;
  if (x > 0) out.push(i - 1);
  if (x < width - 1) out.push(i + 1);
  if (i >= width) out.push(i - width);
  if (i < width * (height - 1)) out.push(i + width);
  return out;
}

/** Natures dessinées d'une carte (une carte sans terrain est toute en herbe). */
export function groundField(
  map: Pick<MapDef, 'terrain' | 'width' | 'height'> & Partial<Pick<MapDef, 'landmarks'>>,
  settings: TileSettings = TILE_SETTINGS,
  /** Aspect de chaque nature (les tests y ajoutent une nature factice). */
  table: Readonly<Record<string, GroundLook>> = GROUND_LOOKS,
): GroundField {
  const { width, height } = map;
  const legend = map.terrain?.legend ?? ['herbe'];
  const names = [...legend, ...DERIVED];
  const looks = names.map((name) => table[name] ?? DEFAULT_LOOK);
  const index = (name: string): number => names.indexOf(name);
  const cells = decodeTerrain(map) ?? new Uint8Array(width * height);
  const n = width * height;
  const near: number[] = [];

  // Parcelles (`champ`): leur taille dit ce qu'elles sont (labour, pré, cour de terre battue).
  const champ = index('champ');
  if (champ >= 0) {
    const seen = new Uint8Array(n);
    for (let start = 0; start < n; start++) {
      if (cells[start] !== champ || seen[start] === 1) continue;
      const part: number[] = [start];
      seen[start] = 1;
      // Le tableau grandit pendant le parcours: l'itérateur suit sa longueur (parcours en largeur).
      for (const cell of part)
        for (const j of neighbours4(cell, width, height, near))
          if (cells[j] === champ && seen[j] === 0) {
            seen[j] = 1;
            part.push(j);
          }
      const g = settings.ground;
      const kind =
        part.length >= g.fieldMinCells ? 'labour' : part.length <= g.yardMaxCells ? 'cour' : 'pre';
      const code = index(kind);
      for (const i of part) cells[i] = code;
    }
  }

  // Grève: l'herbe qui borde l'eau.
  const water = index('eau');
  const herbe = index('herbe');
  const greve = index('greve');
  if (water >= 0 && herbe >= 0)
    for (let i = 0; i < n; i++)
      if (cells[i] === herbe && neighbours4(i, width, height, near).some((j) => cells[j] === water))
        cells[i] = greve;

  // Abords des tabliers (`approach`): la route qui mène tout droit au gué devient sa rampe. La
  // nature des abords s'ajoute au bout des noms si la légende ne l'a pas.
  const tablier = looks.length;
  for (let code = 0; code < tablier; code++) {
    const approach = looks[code]?.approach;
    if (approach === undefined) continue;
    let target = index(approach.nature);
    if (target < 0) {
      target = names.length;
      names.push(approach.nature);
      looks.push(table[approach.nature] ?? DEFAULT_LOOK);
    }
    const over = new Set(approach.over.map(index).filter((i) => i >= 0));
    const marked: number[] = [];
    for (let i = 0; i < n; i++) {
      if (cells[i] !== code) continue;
      const x = i % width;
      const y = Math.floor(i / width);
      for (const [dx, dy] of STRAIGHT)
        for (let k = 1; k <= approach.cells; k++) {
          const ax = x + dx * k;
          const ay = y + dy * k;
          const j = ay * width + ax;
          if (ax < 0 || ay < 0 || ax >= width || ay >= height || !over.has(cells[j] ?? -1)) break;
          marked.push(j);
        }
    }
    for (const j of marked) cells[j] = target;
  }

  // Pied d'un grand ouvrage (`forecourt`): le sol de ses abords va jusqu'à lui.
  for (const mark of Object.values(map.landmarks ?? {})) {
    const forecourt = LANDMARK_LOOKS[mark.kind ?? '']?.forecourt;
    const ground = forecourt === undefined ? -1 : index(forecourt.nature);
    if (forecourt === undefined || ground < 0) continue;
    const over = new Set(forecourt.over.map(index));
    const reach = waves(cells, width, height, (code) => code === ground);
    for (let i = 0; i < n; i++)
      if (
        over.has(cells[i] ?? -1) &&
        (reach[i] ?? 255) <= forecourt.cells &&
        Math.hypot((i % width) + 0.5 - mark.x, Math.floor(i / width) + 0.5 - mark.y) <=
          forecourt.radius
      )
        cells[i] = ground;
  }

  // Distance à l'aménagé, par vagues depuis toutes les cases aménagées.
  const wild = waves(cells, width, height, (code) => BUILT.has(names[code] ?? ''));
  // Distance au couloir de jeu, par vagues depuis toute nature qui n'est pas `outside`.
  const away = waves(cells, width, height, (code) => looks[code]?.outside !== true);
  return { width, height, names, looks, cells, wild, away };
}

const fields = new WeakMap<object, { settings: TileSettings; field: GroundField }>();

/**
 * Le champ du sol d'une carte, calculé une fois par carte et par réglages: le moteur, le grand
 * lieu et les emprises des objets au sol le demandent tous à l'entrée d'un lieu (revue de code
 * du 2026-11-11, mi7). Le champ rendu ne se modifie pas.
 */
export function placeGroundField(
  map: Pick<MapDef, 'terrain' | 'width' | 'height'> & Partial<Pick<MapDef, 'landmarks'>>,
  settings: TileSettings = TILE_SETTINGS,
): GroundField {
  const known = fields.get(map);
  if (known?.settings === settings) return known.field;
  const field = groundField(map, settings);
  fields.set(map, { settings, field });
  return field;
}

/** Distance (cases, bornée à 255) de chaque case à la plus proche case de départ, par vagues. */
function waves(
  cells: Uint8Array,
  width: number,
  height: number,
  start: (code: number) => boolean,
): Uint8Array {
  const n = width * height;
  const near: number[] = [];
  const distance = new Uint8Array(n).fill(255);
  const queue: number[] = [];
  for (let i = 0; i < n; i++)
    if (start(cells[i] ?? 0)) {
      distance[i] = 0;
      queue.push(i);
    }
  // Le tableau grandit pendant le parcours: l'itérateur suit sa longueur (parcours en largeur).
  for (const i of queue) {
    const d = (distance[i] ?? 0) + 1;
    if (d >= 255) continue;
    for (const j of neighbours4(i, width, height, near))
      if ((distance[j] ?? 0) > d) {
        distance[j] = d;
        queue.push(j);
      }
  }
  return distance;
}

/** Nature dessinée sous le point (x, y), `null` hors de la carte. */
export function kindAt(field: GroundField, x: number, y: number): string | null {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= field.width || cy >= field.height) return null;
  return field.names[field.cells[cy * field.width + cx] ?? 0] ?? null;
}

/** Ce qu'on entend sous ses pas en (x, y): herbe, terre, pavé... (son des pas). */
export function surfaceAt(field: GroundField, x: number, y: number): SurfaceKind {
  const kind = kindAt(field, x, y);
  return kind === null ? 'herbe' : (GROUND_LOOKS[kind] ?? DEFAULT_LOOK).surface;
}

// ---- Décor semé par tuile ----

/** Boîte posée au sol: centre (x, z), bas `base`, tailles, lacet (radians). */
export interface BoxItem {
  x: number;
  z: number;
  base: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  color: string;
  /** Rendu encré: couche de traits de cette boîte (absente: celle du maillage qui la reçoit). */
  layer?: LayerName;
  /** Rendu encré: vitre (lueur, reflet du ciel) ou flamme (lampe allumée la nuit). */
  glow?: 'window' | 'flame';
}
export interface TreeItem {
  x: number;
  z: number;
  trunkRadius: number;
  trunkHeight: number;
  crownRadius: number;
  crownHeight: number;
  color: string;
  /** Hauteur du sol sous le tronc (sol en relief), posée à la construction de la tuile; absente: 0. */
  ground?: number;
  /** Distance (cases) au couloir de jeu (`GroundField.away`); absente: 0, dans le couloir. */
  away?: number;
  /** Une souche seulement (`trees.stumps` de la nature): ni houppier ni ombre portée. */
  stump?: boolean;
}
/** Boule (houppier, buisson): centre et demi-tailles. */
export interface BlobItem {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  color: string;
}

export interface TileDecor {
  readonly boxes: BoxItem[];
  readonly trees: TreeItem[];
  readonly bushes: BlobItem[];
}

/** Segments de voie ferrée (m), tirés des arêtes du graphe dont la classe suit une voie. */
export function railSegments(
  map: Pick<MapDef, 'graph' | 'rails'>,
  settings: TileSettings = TILE_SETTINGS,
): [number, number, number, number][] {
  // Voies tracées par le plan: elles font foi (schéma de la carte), posées par le rendu
  // (branchements arrondis, `aiguillages.ts`); sinon, les arêtes du graphe.
  if (map.rails !== undefined) {
    const traced: [number, number, number, number][] = [];
    for (const track of laidTracks(map, settings))
      for (let i = 0; i + 1 < track.points.length; i++) {
        const a = track.points[i];
        const b = track.points[i + 1];
        if (a !== undefined && b !== undefined) traced.push([a[0], a[1], b[0], b[1]]);
      }
    return traced;
  }
  return graphRails(map, settings);
}

function graphRails(
  map: Pick<MapDef, 'graph'>,
  settings: TileSettings,
): [number, number, number, number][] {
  const graph = map.graph;
  if (graph === undefined) return [];
  const kinds: readonly string[] = settings.rail.kinds;
  const out: [number, number, number, number][] = [];
  for (const edge of graph.edges) {
    if (!kinds.includes(edge.kind)) continue;
    const a = graph.nodes[edge.a];
    const b = graph.nodes[edge.b];
    if (a !== undefined && b !== undefined) out.push([a.x, a.y, b.x, b.y]);
  }
  return out;
}

/** Les voies à poser (une par arête du graphe sans tracé du plan) et ce qu'y changent les branchements. */
function railTracks(
  map: Pick<MapDef, 'graph' | 'rails'>,
  settings: TileSettings,
): { paths: readonly TrackPath[]; work: TrackWork | null; embedded: readonly boolean[] } {
  if (map.rails !== undefined) {
    const layout = trackLayout(map, settings);
    return {
      paths: layout.paths,
      work: layout.work,
      embedded: layout.tracks.map((t) => t.embedded),
    };
  }
  const paths = graphRails(map, settings).map(
    ([ax, ay, bx, by]) =>
      new TrackPath([
        [ax, ay],
        [bx, by],
      ]),
  );
  return { paths, work: null, embedded: paths.map(() => false) };
}

function pick<T>(list: readonly T[], t: number): T {
  const item = list[Math.min(list.length - 1, Math.floor(t * list.length))];
  if (item === undefined) throw new Error('liste vide');
  return item;
}

/** Le décor provisoire d'une tuile (sans bâtiments ni rails, construits à part). */
export function tileDecor(
  field: GroundField,
  map: Pick<MapDef, 'width' | 'height' | 'graph' | 'rails'>,
  tile: number,
  settings: TileSettings = TILE_SETTINGS,
  /** Emprises du lieu: aucun arbre ni buisson dans un meuble, un bâtiment, au bord d'un chemin. */
  keepOut: KeepOut | null = null,
  /** Faux quand les clôtures sont posées en modèles livrés (`fenceRuns`): pas de piquets en boîtes. */
  fences = true,
  /** Cases dessinées par des modules de file livrés (`files.ts`): plus de boîte sur elles. */
  runs: { covers(x: number, y: number): boolean } | null = null,
): TileDecor {
  const d = settings.decor;
  const clear = settings.semis.clear;
  const boxes: BoxItem[] = [];
  const trees: TreeItem[] = [];
  const bushes: BlobItem[] = [];
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  const { width, height, names, cells, wild } = field;
  const nameAt = (x: number, y: number): string =>
    x < 0 || y < 0 || x >= width || y >= height ? '' : (names[cells[y * width + x] ?? 0] ?? '');

  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * width + x;
      const name = names[cells[i] ?? 0] ?? '';
      const w = wild[i] ?? 255;
      const r = hash01(x, y, 1);
      const sown = field.looks[cells[i] ?? 0]?.trees;
      if (sown !== undefined) {
        const share = Math.min(1, Math.max(0, (w - d.wildStart) / (d.wildFull - d.wildStart)));
        const density = sown.near + ((sown.wild ?? sown.near) - sown.near) * share;
        if (w >= 2 && r < density) {
          const s = 0.75 + hash01(x, y, 2) * 0.6;
          const tx = x + 0.2 + hash01(x, y, 3) * 0.6;
          const tz = y + 0.2 + hash01(x, y, 4) * 0.6;
          if (keepOut?.free(tx, tz, clear.trees) === false) continue;
          trees.push({
            x: tx,
            z: tz,
            trunkRadius: 0.16 * s,
            trunkHeight: 1.7 * s,
            crownRadius: 1.25 * s,
            crownHeight: 1.6 * s,
            color: pick(d.crownColors, hash01(x, y, 5)),
            away: field.away?.[i] ?? 0,
            ...(hash01(x, y, 9) < (sown.stumps ?? 0) ? { stump: true } : {}),
          });
        } else if (sown.bushes === true && w >= 1 && w <= 4 && r > 1 - d.bushNear) {
          const s = 0.35 + hash01(x, y, 6) * 0.35;
          if (keepOut?.free(x + 0.5, y + 0.5, clear.bushes) === false) continue;
          bushes.push({
            x: x + 0.5,
            y: s * 0.7,
            z: y + 0.5,
            rx: s,
            ry: s * 0.8,
            rz: s,
            color: d.bushColor,
          });
        }
      } else if (runs?.covers(x, y) === true) {
        continue;
      } else if (name === 'labour' && x % 2 === 0) {
        // Rangs de culture, nord-sud.
        boxes.push({
          x: x + 0.5,
          z: y + 0.5,
          base: 0,
          w: 0.45,
          h: 0.25 + hash01(x, y, 7) * 0.15,
          d: 1,
          yaw: 0,
          color: d.cropColor,
        });
      } else if (name === 'lisiere') {
        boxes.push(...edgeDressing(x, y, nameAt, settings, fences));
      }
    }
  sleepersOf(map, tile, settings, boxes);
  return { boxes, trees, bushes };
}

/**
 * Habillage d'une case de lisière (jamais de mur invisible): talus au bord de l'eau, clôture le
 * long de la voie, haie partout ailleurs.
 */
function edgeDressing(
  x: number,
  y: number,
  nameAt: (x: number, y: number) => string,
  settings: TileSettings,
  fences: boolean,
): BoxItem[] {
  const d = settings.decor;
  const around = [nameAt(x - 1, y), nameAt(x + 1, y), nameAt(x, y - 1), nameAt(x, y + 1)];
  const jitter = hash01(x, y, 8);
  if (around.includes('eau'))
    return [
      {
        x: x + 0.5,
        z: y + 0.5,
        base: 0,
        w: 1.05,
        h: d.bankHeight * (0.85 + jitter * 0.3),
        d: 1.05,
        yaw: 0,
        color: d.bankColor,
      },
    ];
  if (around.includes('voie')) {
    if (!fences) return [];
    const out: BoxItem[] = [
      {
        x: x + 0.5,
        z: y + 0.5,
        base: 0,
        w: 0.12,
        h: d.fenceHeight,
        d: 0.12,
        yaw: 0,
        color: d.fenceColor,
      },
    ];
    // Lisses vers les voisines de lisière à l'est et au sud: la clôture se suit de case en case.
    if (nameAt(x + 1, y) === 'lisiere')
      for (const h of [0.45, 0.85])
        out.push({
          x: x + 1,
          z: y + 0.5,
          base: h,
          w: 1,
          h: 0.07,
          d: 0.05,
          yaw: 0,
          color: d.fenceColor,
        });
    if (nameAt(x, y + 1) === 'lisiere')
      for (const h of [0.45, 0.85])
        out.push({
          x: x + 0.5,
          z: y + 1,
          base: h,
          w: 0.05,
          h: 0.07,
          d: 1,
          yaw: 0,
          color: d.fenceColor,
        });
    return out;
  }
  return [
    {
      x: x + 0.5,
      z: y + 0.5,
      base: 0,
      w: 1.1,
      h: d.hedgeHeight * (0.85 + jitter * 0.3),
      d: 1.1,
      yaw: 0,
      color: d.hedgeColor,
    },
  ];
}

/** Une clôture le long de la voie: suite de cases de lisière alignées (m, bords compris). */
export interface FenceRun {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Vrai si elle court d'ouest en est. */
  readonly alongX: boolean;
}

/**
 * Clôtures du lieu (cases de lisière qui longent une voie, comme `edgeDressing`), regroupées en
 * suites droites: le rendu encré y pose le modèle livré de clôture au lieu de piquets en boîtes.
 */
export function fenceRuns(field: GroundField): FenceRun[] {
  const { width, height, names, cells } = field;
  const nameAt = (x: number, y: number): string =>
    x < 0 || y < 0 || x >= width || y >= height ? '' : (names[cells[y * width + x] ?? 0] ?? '');
  const fenced = (x: number, y: number): boolean => {
    if (nameAt(x, y) !== 'lisiere') return false;
    const around = [nameAt(x - 1, y), nameAt(x + 1, y), nameAt(x, y - 1), nameAt(x, y + 1)];
    return !around.includes('eau') && around.includes('voie');
  };
  const runs: FenceRun[] = [];
  const done = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (done[y * width + x] === 1 || !fenced(x, y)) continue;
      let x1 = x;
      while (fenced(x1 + 1, y) && done[y * width + x1 + 1] !== 1) x1 += 1;
      let y1 = y;
      if (x1 === x) while (fenced(x, y1 + 1) && done[(y1 + 1) * width + x] !== 1) y1 += 1;
      for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) done[j * width + i] = 1;
      runs.push({ x0: x, y0: y, x1: x1 + 1, y1: y1 + 1, alongX: y1 === y });
    }
  return runs;
}

/**
 * Traverses de la tuile, tous les `sleeperStep` m le long de chaque voie (le pas continue d'un
 * segment à l'autre); traverses longues communes sous un branchement.
 */
export function sleepersOf(
  map: Pick<MapDef, 'width' | 'height' | 'graph' | 'rails'>,
  tile: number,
  settings: TileSettings,
  out: BoxItem[],
): void {
  const rail = settings.rail;
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  const { paths, work, embedded } = railTracks(map, settings);
  const point = { x: 0, y: 0 };
  const dir = { x: 0, y: 0 };
  paths.forEach((path, track) => {
    if (path.length === 0) return;
    if (embedded[track] === true) {
      // Voie noyée: pas de traverses, mais une plaque de fonte entre les files de loin en loin.
      const plate = settings.rail.embedded.plate;
      for (let s = plate.every / 2; s < path.length; s += plate.every) {
        path.point(s, point);
        path.dir(s, dir);
        if (point.x < x0 || point.x >= x1 || point.y < y0 || point.y >= y1) continue;
        // À un branchement, une file de l'autre voie passerait sur la plaque.
        if (
          paths.some(
            (other) => other !== path && other.within(point, rail.halfGauge * 2 + plate.w / 2),
          )
        )
          continue;
        out.push({
          x: point.x,
          z: point.y,
          base: 0,
          w: plate.d,
          h: plate.h,
          d: plate.w,
          yaw: Math.atan2(-dir.y, dir.x),
          color: plate.color,
          layer: 'plain',
        });
      }
      return;
    }
    const skip = work?.skip.get(track);
    const long = work?.long.get(track);
    const steps = Math.floor(path.length / rail.sleeperStep + 1e-9);
    for (let k = 0; k <= steps; k++) {
      const s = k * rail.sleeperStep;
      if (skip?.some(([a, b]) => s >= a && s <= b) === true) continue;
      path.point(s, point);
      path.dir(s, dir);
      const zone = long?.find((z) => s >= z.s0 && s <= z.s1);
      const extra = zone === undefined ? 0 : zone.offset(s);
      const shift = zone === undefined ? 0 : (extra / 2) * zone.side;
      const x = point.x - dir.y * shift;
      const z = point.y + dir.x * shift;
      if (x < x0 || x >= x1 || z < y0 || z >= y1) continue;
      out.push({
        x,
        z,
        base: 0,
        w: rail.sleeper.w + extra,
        h: rail.sleeper.h,
        d: rail.sleeper.d,
        yaw: Math.atan2(-dir.y, dir.x) + Math.PI / 2,
        color: rail.sleeperColor,
      });
    }
  });
}

/**
 * Morceaux de rail (deux files) dont le milieu tombe dans la tuile, segment par segment; aux
 * branchements, les lames, le cœur et les contre-rails (`aiguillages.ts`).
 */
export function railPieces(
  map: Pick<MapDef, 'width' | 'height' | 'graph' | 'rails'>,
  tile: number,
  settings: TileSettings = TILE_SETTINGS,
): BoxItem[] {
  const rail = settings.rail;
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  const out: BoxItem[] = [];
  const { paths, work, embedded } = railTracks(map, settings);
  const sunk = rail.embedded;
  paths.forEach((path, track) => {
    const flush = embedded[track] === true;
    for (let i = 0; i + 1 < path.xs.length; i++) {
      const ax = path.xs[i] ?? 0;
      const ay = path.ys[i] ?? 0;
      const bx = path.xs[i + 1] ?? ax;
      const by = path.ys[i + 1] ?? ay;
      const at = path.at[i] ?? 0;
      const length = Math.hypot(bx - ax, by - ay);
      if (length === 0) continue;
      const ux = (bx - ax) / length;
      const uy = (by - ay) / length;
      const yaw = Math.atan2(-uy, ux);
      for (const side of [-1, 1]) {
        const cut = work?.gaps.get(`${String(track)}:${String(side)}`);
        // Hors branchement: le segment entier, comme avant les branchements.
        const parts: [number, number][] =
          cut === undefined
            ? [[0, length]]
            : subtract(at, at + length, cut).map(([a, b]): [number, number] => [a - at, b - at]);
        for (const [p0, p1] of parts) {
          const span = p1 - p0;
          const pieces = Math.max(1, Math.ceil(span / rail.pieceLength - 1e-9));
          const piece = span / pieces;
          for (let k = 0; k < pieces; k++) {
            const mid = p0 + piece * (k + 0.5);
            const mx = ax + ux * mid;
            const my = ay + uy * mid;
            if (mx < x0 || mx >= x1 || my < y0 || my >= y1) continue;
            if (flush) {
              // Champignon à fleur du pavé, et sa gorge sombre du côté intérieur de la voie.
              const inner = rail.halfGauge - sunk.headWidth / 2 - sunk.groove.width / 2;
              out.push(
                {
                  x: mx - uy * rail.halfGauge * side,
                  z: my + ux * rail.halfGauge * side,
                  base: 0,
                  w: piece + 0.06,
                  h: sunk.head,
                  d: sunk.headWidth,
                  yaw,
                  color: sunk.color,
                  layer: 'plain',
                },
                {
                  x: mx - uy * inner * side,
                  z: my + ux * inner * side,
                  base: 0,
                  w: piece + 0.06,
                  h: sunk.groove.height,
                  d: sunk.groove.width,
                  yaw,
                  color: sunk.groove.color,
                  layer: 'plain',
                },
              );
              continue;
            }
            out.push({
              x: mx - uy * rail.halfGauge * side,
              z: my + ux * rail.halfGauge * side,
              base: rail.sleeper.h,
              // Un rien plus long: pas de jour entre deux morceaux dans une courbe.
              w: piece + 0.06,
              h: rail.railHeight,
              d: rail.railWidth,
              yaw,
              color: rail.railColor,
            });
          }
        }
      }
    }
  });
  // Pièces d'un branchement (lames, cœur, contre-rails): posées sur les traverses, sauf sur une
  // voie noyée, où elles affleurent le pavé comme ses rails.
  const flushPaths = paths.filter((_, track) => embedded[track] === true);
  for (const piece of work?.pieces ?? []) {
    if (piece.x < x0 || piece.x >= x1 || piece.z < y0 || piece.z >= y1) continue;
    const onFlush = flushPaths.some(
      (path) => Math.abs(path.project(piece.x, piece.z).lat) < rail.halfGauge + 0.5,
    );
    out.push(onFlush ? { ...piece, base: 0, h: sunk.head } : { ...piece });
  }
  return out;
}

// ---- Bâtiments ----

export type Side = 'north' | 'south' | 'east' | 'west';

export interface BuildingShape {
  readonly id: string;
  /** Boîtes des murs (porte comprise), des fenêtres et lampe, et le toit. */
  readonly walls: BoxItem[];
  readonly glass: BoxItem[];
  readonly roof: {
    cx: number;
    cz: number;
    w: number;
    d: number;
    base: number;
    ridge: number;
    alongX: boolean;
    color: string;
    /** Rendu encré: couche de traits du toit (absente: tuiles). */
    layer?: LayerName;
    /** Rangs en travers du faîtage (joints debout du zinc); absent: le long, comme les tuiles. */
    across?: boolean;
    /** Forme: deux pans à pignons (absente), croupe (quatre pans), dalle plate. */
    form?: 'hip' | 'flat';
    /**
     * Peint par le programme des façades (rendu encré à atlas): pan de zinc à joints debout,
     * gravillon de terrasse; absent ou sans atlas: la couche `layer` du programme des volumes.
     */
    paint?: 'zinc' | 'gravel';
    /** Tirage propre au toit (de 0 à 1): tabatières, teinte des feuilles; négatif: sans tabatières. */
    seed?: number;
  } | null;
  /** Immeuble de ville (ADR 0027): un quadrilatère peint par lot de façade; absent: une maison. */
  readonly facades?: readonly FacadeQuad[];
  /** Porte où un joueur entre: le pied de mur de l'immeuble effacé la laisse ouverte. */
  readonly entrance?: { readonly x: number; readonly y: number };
  /** Plaques peintes devant une façade (nom d'un commerce tenu, pied d'une tour). */
  readonly plates?: readonly FacadeQuad[];
  /** Volumes posés sur le toit (souches, faîtage, édicule): ils s'effacent avec le toit. */
  readonly roofBoxes?: readonly BoxItem[];
  /** Repère de ville (tour, kiosque, quai) dessiné par `landmarkShape`. */
  readonly landmark?: LandmarkForm['kind'];
  readonly wallHeight: number;
  readonly doorSide: Side | null;
  readonly rect: { x: number; y: number; w: number; h: number };
  /** Rendu encré: foyer de la lampe de porte, et fenêtres (milieu de l'appui dehors, normale du mur). */
  readonly lamps: { x: number; y: number; z: number }[];
  readonly windows: {
    x: number;
    sill: number;
    z: number;
    width: number;
    height: number;
    nx: number;
    nz: number;
  }[];
}

/**
 * Un lot de façade d'immeuble: une face verticale plane, peinte par l'atlas des façades (travées
 * et étages répétés). Coins du bas vus du dehors, de gauche à droite; `u` court le long du lot.
 */
export interface FacadeQuad {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly top: number;
  readonly nx: number;
  readonly nz: number;
  /** Colonne de la variante dans l'atlas (`FACADE_ORDER`). */
  readonly variant: number;
  /** Hauteur du rez-de-chaussée, d'un étage, largeur d'une travée (m). */
  readonly ground: number;
  readonly floor: number;
  readonly bay: number;
  /** Place de la porte du bâtiment le long du lot (m), -1 si elle n'y est pas. */
  readonly door: number;
  /** Tirage propre au lot (de 0 à 1): portes d'immeuble et fenêtres allumées. */
  readonly seed: number;
  /** Teinte du mur, pour un rendu sans atlas. */
  readonly color: string;
  /** Rez-de-chaussée de commerces: code de chaque travée (`devantures.ts`), de gauche à droite. */
  readonly bays?: readonly number[];
  /** Rez-de-chaussée d'édifice (grandes baies, porte monumentale) plutôt que de commerces. */
  readonly edifice?: boolean;
  /** Façade de gare: arcades vitrées, porche à la porte, étages sans balcons. */
  readonly station?: boolean;
  /**
   * Fronton de gare posé sur la corniche (`bottom`): hauteur de l'attique et du fronton,
   * épaisseur (m), colonne du nom peint dans la rangée des noms de l'atlas.
   */
  readonly fronton?: {
    readonly attic: number;
    readonly peak: number;
    readonly depth: number;
    readonly sign: number;
  };
  /** Face d'une tour d'horloge: pierre peinte et cadran (centre en hauteur, rayon, m). */
  readonly dial?: { readonly y: number; readonly radius: number };
  /** Pied de la face (m); absent: 0. */
  readonly bottom?: number;
  /** Travées inégales du lot qui porte la porte (`fitBays`); absent: toutes de largeur `bay`. */
  readonly runs?: readonly BayRun[];
  /**
   * Commerce tenu ici: son rang (`TradingHouse.slot`), dont l'éclairage suit la simulation; -1:
   * jamais allumé. Absent: une boutique anonyme, aux heures de `SHOP_SETTINGS.night`.
   */
  readonly slot?: number;
  /** Plaque peinte: colonne du nom dans l'atlas, ou -1 (une vitre unie, allumée avec le commerce). */
  readonly plaque?: { readonly sign: number };
}

/** Le côté du rectangle le plus proche de la porte. */
export function doorSideOf(
  rect: { x: number; y: number; w: number; h: number },
  door: { x: number; y: number },
): Side {
  const options: [Side, number][] = [
    ['north', Math.abs(door.y - rect.y)],
    ['south', Math.abs(door.y - (rect.y + rect.h))],
    ['west', Math.abs(door.x - rect.x)],
    ['east', Math.abs(door.x - (rect.x + rect.w))],
  ];
  options.sort((a, b) => a[1] - b[1]);
  return options[0]?.[0] ?? 'south';
}

/** Un nom peint: celui d'une gare (son bandeau de fronton), ou une plaque à ses proportions. */
export type PaintedSign =
  | string
  | {
      readonly text: string;
      /** Largeur sur hauteur de la plaque posée. */
      readonly aspect: number;
      readonly band: string;
      readonly letters: string;
    };

/** Ce que les immeubles d'un lieu se partagent pendant qu'on les dessine. */
export interface CityContext {
  /** Noms peints du lieu, dans l'ordre de l'atlas. */
  readonly signs?: readonly PaintedSign[];
  /** Ce que le mobilier des trottoirs annonce, et les boutiques déjà posées. */
  readonly hints?: readonly ShopHint[];
  readonly placed?: PlacedShop[];
  /** Le commerce tenu dans l'immeuble. */
  readonly house?: TradingHouse;
  /** Un joueur entre par la porte de l'immeuble: elle reste ouverte dans son pied de mur. */
  readonly entered?: boolean;
}

/**
 * Les formes de ville (`immeubles-ville.ts`): un lot de code à part, chargé avec le pinceau des
 * façades, qui se déclare ici. Sans lui, un immeuble garde le volume provisoire d'une maison.
 */
export interface CityForms {
  shape(
    id: string,
    building: {
      readonly rect: { x: number; y: number; w: number; h: number };
      readonly door: { x: number; y: number } | null;
      readonly form: BuildingForm;
      readonly name?: string;
    },
    settings: TileSettings,
    city: CityContext,
  ): BuildingShape;
  signs(map: Pick<MapDef, 'buildings'>, houses: Houses): PaintedSign[];
  hints(map: Pick<MapDef, 'objects'>): ShopHint[];
}

type Houses = ReadonlyMap<string, TradingHouse>;

let cityForms: CityForms | null = null;

export function useCityForms(forms: CityForms): void {
  cityForms = forms;
}

/** Noms peints d'un lieu (`immeubles-ville.ts`); aucun tant que les formes de ville manquent. */
export function signsOf(map: Pick<MapDef, 'buildings'>, houses: Houses): PaintedSign[] {
  return cityForms?.signs(map, houses) ?? [];
}

/**
 * Les volumes d'un bâtiment du plan: quatre murs (ouverture et porte pleine du côté de la porte,
 * marche dehors, lampe au-dessus), fenêtres, toit à deux pans sur le grand côté. Sans porte: une
 * plateforme basse (le quai).
 */
export function buildingShape(
  id: string,
  building: {
    rect: { x: number; y: number; w: number; h: number };
    door: { x: number; y: number } | null;
    form?: BuildingForm;
    name?: string;
  },
  settings: TileSettings = TILE_SETTINGS,
  city: CityContext = {},
): BuildingShape {
  const b = settings.building;
  const { rect } = building;
  const walls: BoxItem[] = [];
  const glass: BoxItem[] = [];
  const lamps: BuildingShape['lamps'] = [];
  const windows: BuildingShape['windows'] = [];
  if (building.form !== undefined && cityForms !== null)
    return cityForms.shape(id, { ...building, form: building.form }, settings, city);
  if (building.door === null) {
    walls.push({
      x: rect.x + rect.w / 2,
      z: rect.y + rect.h / 2,
      base: 0,
      w: rect.w,
      h: b.platformHeight,
      d: rect.h,
      yaw: 0,
      color: b.platformEdgeColor,
      layer: 'slab',
    });
    return {
      id,
      walls,
      glass,
      roof: null,
      wallHeight: b.platformHeight,
      doorSide: null,
      rect,
      lamps,
      windows,
    };
  }
  const salt = Math.floor(hash01(rect.x, rect.y, 11) * 1000);
  const wallColor = pick(b.wallColors, hash01(salt, 1, 12));
  const roofColor = pick(b.roofColors, hash01(salt, 2, 13));
  const short = Math.min(rect.w, rect.h);
  const height = Math.min(b.wallMax, b.wallBase + b.wallPerMeter * short);
  const t = b.wallThickness;
  const side = doorSideOf(rect, building.door);
  const doorAt = side === 'north' || side === 'south' ? building.door.x : building.door.y;

  // Un mur: de `from` à `to` le long de son axe, à la position `fixed` sur l'autre axe.
  const wall = (s: Side, from: number, to: number, base: number, h: number): void => {
    if (to - from <= 0.01) return;
    const along = s === 'north' || s === 'south';
    const fixed =
      s === 'north'
        ? rect.y + t / 2
        : s === 'south'
          ? rect.y + rect.h - t / 2
          : s === 'west'
            ? rect.x + t / 2
            : rect.x + rect.w - t / 2;
    walls.push({
      x: along ? (from + to) / 2 : fixed,
      z: along ? fixed : (from + to) / 2,
      base,
      w: along ? to - from : t,
      h,
      d: along ? t : to - from,
      yaw: 0,
      color: wallColor,
    });
  };
  const sides: Side[] = ['north', 'south', 'west', 'east'];
  for (const s of sides) {
    const along = s === 'north' || s === 'south';
    // Les murs nord et sud courent sur toute la largeur, l'est et l'ouest entre eux.
    const from = along ? rect.x : rect.y + t;
    const to = along ? rect.x + rect.w : rect.y + rect.h - t;
    const outward = s === 'north' || s === 'west' ? -1 : 1;
    const fixedOut =
      s === 'north'
        ? rect.y
        : s === 'south'
          ? rect.y + rect.h
          : s === 'west'
            ? rect.x
            : rect.x + rect.w;
    const put = (
      a: number,
      w: number,
      h: number,
      base: number,
      depth: number,
      color: string,
      list: BoxItem[],
      ink: Pick<BoxItem, 'layer' | 'glow'> = {},
    ): void => {
      list.push({
        ...ink,
        x: along ? a : fixedOut + (outward * depth) / 2,
        z: along ? fixedOut + (outward * depth) / 2 : a,
        base,
        w: along ? w : Math.abs(depth),
        h,
        d: along ? Math.abs(depth) : w,
        yaw: 0,
        color,
      });
    };
    let gap: [number, number] | null = null;
    if (s === side) {
      const half = b.door.width / 2;
      const center = Math.min(to - half - 0.2, Math.max(from + half + 0.2, doorAt));
      gap = [center - half, center + half];
      wall(s, from, gap[0], 0, height);
      wall(s, gap[1], to, 0, height);
      wall(s, gap[0], gap[1], b.door.height, height - b.door.height);
      // Porte pleine, en retrait dans l'épaisseur du mur; marche et lampe dehors.
      const inner =
        s === 'north'
          ? rect.y + t * 0.6
          : s === 'south'
            ? rect.y + rect.h - t * 0.6
            : s === 'west'
              ? rect.x + t * 0.6
              : rect.x + rect.w - t * 0.6;
      walls.push({
        x: along ? center : inner,
        z: along ? inner : center,
        base: 0,
        w: along ? b.door.width : 0.1,
        h: b.door.height,
        d: along ? 0.1 : b.door.width,
        yaw: 0,
        color: b.door.color,
        layer: 'wood',
      });
      put(center, b.door.width + 0.4, 0.12, 0, 0.6, b.door.stepColor, walls, { layer: 'face' });
      put(center, b.lamp.size, b.lamp.size, b.door.height + 0.3, 0.3, b.lamp.color, glass, {
        glow: 'flame',
      });
      lamps.push({
        x: along ? center : fixedOut + outward * 0.3,
        y: b.door.height + 0.3 + b.lamp.size / 2,
        z: along ? fixedOut + outward * 0.3 : center,
      });
    } else wall(s, from, to, 0, height);
    // Fenêtres régulières, loin des coins et de la porte.
    const span = to - from;
    const count = Math.floor((span - 1.2) / b.window.spacing);
    for (let k = 0; k < count; k++) {
      const a = from + (span - (count - 1) * b.window.spacing) / 2 + k * b.window.spacing;
      if (
        gap !== null &&
        a + b.window.width / 2 > gap[0] - 0.4 &&
        a - b.window.width / 2 < gap[1] + 0.4
      )
        continue;
      put(a, b.window.width, b.window.height, b.window.sill, 0.06, b.window.color, glass, {
        glow: 'window',
      });
      windows.push({
        x: along ? a : fixedOut,
        sill: b.window.sill,
        z: along ? fixedOut : a,
        width: b.window.width,
        height: b.window.height,
        nx: along ? 0 : outward,
        nz: along ? outward : 0,
      });
    }
  }
  const alongX = rect.w >= rect.h;
  const roof = {
    cx: rect.x + rect.w / 2,
    cz: rect.y + rect.h / 2,
    w: rect.w + b.overhang * 2,
    d: rect.h + b.overhang * 2,
    base: height,
    ridge: Math.min(b.ridgeMax, short * b.ridgeShare),
    alongX,
    color: roofColor,
  };
  return { id, walls, glass, roof, wallHeight: height, doorSide: side, rect, lamps, windows };
}

/** Bâtiments rangés par tuile (celle de leur centre). */
export function buildingsByTile(
  map: Pick<MapDef, 'width' | 'height' | 'buildings'> & Partial<Pick<MapDef, 'objects' | 'doors'>>,
  settings: TileSettings = TILE_SETTINGS,
  houses: ReadonlyMap<string, TradingHouse> = new Map(),
): Map<number, BuildingShape[]> {
  const out = new Map<number, BuildingShape[]>();
  const cols = Math.ceil(map.width / TILE_SIZE);
  const signs = signsOf(map, houses);
  const passages = Object.values(map.doors ?? {});
  const hints = cityForms?.hints({ objects: map.objects ?? [] }) ?? [];
  const placed: PlacedShop[] = [];
  for (const [id, building] of Object.entries(map.buildings ?? {})) {
    const cx = building.rect.x + building.rect.w / 2;
    const cy = building.rect.y + building.rect.h / 2;
    const tile = Math.floor(cy / TILE_SIZE) * cols + Math.floor(cx / TILE_SIZE);
    const list = out.get(tile) ?? [];
    // Le passage où l'on entre, quand il y en a un: la porte dessinée est à sa place exacte.
    const at = building.door;
    const passage =
      at === null || building.form === undefined
        ? undefined
        : passages.find((d) => Math.hypot(d.x - at.x, d.y - at.y) < 1.5);
    const house = houses.get(id);
    list.push(
      buildingShape(id, { ...building, door: passage ?? at }, settings, {
        signs,
        hints,
        placed,
        entered: passage !== undefined,
        ...(house === undefined ? {} : { house }),
      }),
    );
    out.set(tile, list);
  }
  return out;
}

/** Emprise d'une pièce sur la grille du lieu (cases), et ses cloisons (cases de la pièce). */
export interface InteriorRect {
  readonly id: string;
  readonly at: { readonly x: number; readonly y: number };
  readonly width: number;
  readonly height: number;
  readonly blocked?: readonly {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  }[];
}

/**
 * Murs coupés d'une pièce: quatre côtés à hauteur d'appui avec leur soubassement, un vide à
 * chaque porte percée dans un de ces murs (`sills`: les seuils du lieu, repère de la carte), et
 * les cloisons. Logique pure.
 */
export function interiorWalls(
  room: InteriorRect,
  sills: readonly Pick<Sill, 'kind' | 'x' | 'y' | 'halfWidth'>[],
  settings: TileSettings = TILE_SETTINGS,
): BoxItem[] {
  const s = settings.interior;
  const out: BoxItem[] = [];
  const x0 = room.at.x;
  const y0 = room.at.y;
  const x1 = x0 + room.width;
  const y1 = y0 + room.height;
  const t = s.wallThickness;
  // `outX`, `outZ`: débord du soubassement, en travers du mur seulement (il ne mord pas sur une porte).
  const wall = (x: number, z: number, w: number, d: number, outX: number, outZ: number): void => {
    out.push({
      x,
      z,
      base: 0,
      w: w + outX * 2,
      h: s.plinthHeight,
      d: d + outZ * 2,
      yaw: 0,
      color: s.plinthColor,
      layer: 'wall',
    });
    out.push({
      x,
      z,
      base: s.plinthHeight,
      w,
      h: s.wallHeight - s.plinthHeight,
      d,
      yaw: 0,
      color: s.wallColor,
    });
  };
  // Chaque côté: son axe (x ou y), sa position fixe sur l'autre axe, vers le dehors de la pièce.
  const sides = [
    { alongX: true, fixed: y0 - t / 2, from: x0 - t, to: x1 + t, edge: y0 },
    { alongX: true, fixed: y1 + t / 2, from: x0 - t, to: x1 + t, edge: y1 },
    { alongX: false, fixed: x0 - t / 2, from: y0, to: y1, edge: x0 },
    { alongX: false, fixed: x1 + t / 2, from: y0, to: y1, edge: x1 },
  ];
  for (const side of sides) {
    const gaps: [number, number][] = [];
    for (const sill of sills) {
      if (sill.kind !== 'wall') continue;
      const across = side.alongX ? sill.y : sill.x;
      const along = side.alongX ? sill.x : sill.y;
      if (Math.abs(across - side.edge) > 1e-3 || along < side.from || along > side.to) continue;
      // Le seuil est bien sur ce mur de cette pièce (et non sur celui d'une pièce voisine).
      const other = side.alongX ? sill.x : sill.y;
      if (other < (side.alongX ? x0 : y0) || other > (side.alongX ? x1 : y1)) continue;
      const half = sill.halfWidth + s.doorJamb;
      gaps.push([along - half, along + half]);
    }
    gaps.sort((a, b) => a[0] - b[0]);
    let cursor = side.from;
    const spans: [number, number][] = [];
    for (const [a, b] of gaps) {
      if (a > cursor) spans.push([cursor, Math.min(a, side.to)]);
      cursor = Math.max(cursor, b);
    }
    if (cursor < side.to) spans.push([cursor, side.to]);
    for (const [a, b] of spans) {
      if (b - a < 0.05) continue;
      if (side.alongX) wall((a + b) / 2, side.fixed, b - a, t, 0, s.plinthOut);
      else wall(side.fixed, (a + b) / 2, t, b - a, s.plinthOut, 0);
    }
  }
  // Cloisons: chaque rectangle plein de la pièce, aminci en travers de sa rangée. Une case seule
  // suit la rangée (colonne ou ligne) qui porte le plus de cloisons.
  const blocked = room.blocked ?? [];
  const inColumn = (x: number): number =>
    blocked.reduce((n, r) => n + (x >= r.x && x < r.x + r.w ? r.h : 0), 0);
  const inRow = (y: number): number =>
    blocked.reduce((n, r) => n + (y >= r.y && y < r.y + r.h ? r.w : 0), 0);
  const thin = Math.min(1, s.partitionThickness);
  for (const r of blocked) {
    const vertical = r.h > r.w || (r.h === r.w && inColumn(r.x) >= inRow(r.y));
    const cx = x0 + r.x + r.w / 2;
    const cz = y0 + r.y + r.h / 2;
    // Un pavé plus large qu'une case (un massif) garde toute son emprise.
    const w = vertical && r.w === 1 ? thin : r.w;
    const d = !vertical && r.h === 1 ? thin : r.h;
    wall(cx, cz, w, d, 0, 0);
  }
  return out;
}

/** Semis d'une tuile (rendu encré): cailloux à demi enterrés et touffes dressées, par surface. */
export function tileSemis(
  field: GroundField,
  map: Pick<MapDef, 'width' | 'height'>,
  tile: number,
  settings: TileSettings = TILE_SETTINGS,
  /** Emprises du lieu: rien ne pousse dans un meuble, un potager, un bâtiment, ni à cheval sur un bord. */
  keepOut: KeepOut | null = null,
): { pebbles: BlobItem[]; tufts: BoxItem[] } {
  const s = settings.semis;
  const pebbles: BlobItem[] = [];
  const tufts: BoxItem[] = [];
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * field.width + x;
      const look = field.looks[field.cells[i] ?? 0];
      if (look === undefined || look.hidden === true || look.water === true) continue;
      const stones = s.pebbles[look.surface] ?? 0;
      const colors = s.pebbleColors[look.surface] ?? [];
      // Partie entière de la densité, plus un tirage pour le reste: 2,4 donne 2 ou 3 cailloux.
      const count = Math.floor(stones) + (hash01(x, y, 61) < stones % 1 ? 1 : 0);
      for (let k = 0; k < count && pebbles.length < s.maxPerTile; k++) {
        const size =
          s.pebbleSize[0] + hash01(x * 3 + k, y, 62) * (s.pebbleSize[1] - s.pebbleSize[0]);
        const px = x + hash01(x, y * 5 + k, 63);
        const pz = y + hash01(x * 7 + k, y, 64);
        if (keepOut?.free(px, pz, s.clear.pebbles) === false) continue;
        pebbles.push({
          x: px,
          // À demi enterré: son milieu est un peu sous le sol.
          y: size * 0.18,
          z: pz,
          rx: size * (0.8 + hash01(x, y + k, 65) * 0.7),
          ry: size * (0.45 + hash01(x + k, y, 66) * 0.4),
          rz: size * (0.8 + hash01(x - k, y, 67) * 0.7),
          color: pick(colors.length > 0 ? colors : ['#b6a890'], hash01(x, y + k * 3, 68)),
        });
      }
      const cover = look.cover;
      // Feuilles mortes: la forme de la touffe écrasée à plat (cinq triangles, aucun appel de
      // plus), couchée sur le sol, une teinte par feuille.
      const litter = cover?.litter ?? 0;
      const leaves = Math.floor(litter) + (hash01(x, y, 81) < litter % 1 ? 1 : 0);
      for (let k = 0; k < leaves && tufts.length < s.maxPerTile; k++) {
        const lx = x + hash01(x * 5 + k, y, 82);
        const lz = y + hash01(x, y * 3 + k, 83);
        if (keepOut?.free(lx, lz, s.clear.tufts) === false) continue;
        const size =
          s.litter.size[0] + hash01(x + k, y, 84) * (s.litter.size[1] - s.litter.size[0]);
        tufts.push({
          x: lx,
          z: lz,
          // Base non nulle: posée sur le relief telle quelle, sans être enfoncée (`settle`).
          base: 0.002,
          w: size,
          h: s.litter.height,
          d: size * 0.7,
          yaw: hash01(x, y + k, 85) * Math.PI * 2,
          color: pick(cover?.litterColors ?? s.tuftColors, hash01(x + k, y, 86)),
        });
      }
      const grass = cover?.tufts ?? s.tufts[look.surface] ?? 0;
      const thin = (field.wild[i] ?? 0) > s.wildThin ? 0.35 : 1;
      if (grass > 0 && hash01(x, y, 71) < grass * thin && tufts.length < s.maxPerTile) {
        const [wide, tall] = cover?.tuftSize ?? [1, 1];
        const h = (s.tuftHeight[0] + hash01(x, y, 72) * (s.tuftHeight[1] - s.tuftHeight[0])) * tall;
        const tx = x + hash01(x, y, 73);
        const tz = y + hash01(x, y, 74);
        if (keepOut?.free(tx, tz, s.clear.tufts * Math.max(1, wide * 0.5)) === false) continue;
        tufts.push({
          x: tx,
          z: tz,
          base: 0,
          w: s.tuftWidth * wide * (0.8 + hash01(x, y, 75) * 0.6),
          h,
          d: s.tuftWidth * wide * (0.8 + hash01(x, y, 76) * 0.6),
          yaw: hash01(x, y, 77) * Math.PI,
          color: pick(cover?.tuftColors ?? s.tuftColors, hash01(x, y, 78)),
        });
      }
    }
  return { pebbles, tufts };
}
