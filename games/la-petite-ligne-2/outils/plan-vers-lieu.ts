/**
 * Du plan vu du dessus à la carte du lieu (ADR 0022, règle « le plan avant le volume »):
 *   node outils/plan-vers-lieu.ts <plan.json> <carte.json> [--lieu <id>] [--annexe <m>]
 * Le plan composé (`donnees/lieux/<lieu>/plan.json`, fabriqué du plan en données par `pnpm lieu`, ADR 0024) est l'entrée;
 * la carte produite (grille, collisions, terrain, zones, verrous, graphe, repères, points
 * d'intérêt, bâtiments) ne se retouche jamais à la main: on corrige le plan et on relance.
 * Lancé par Node tel quel (types effacés): aucun import d'un autre fichier TypeScript.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { galeriesDuPlan } from './lieu/bouches.ts';
import { assisesDe, calculerEtages, EtagesSchema, poserEtages } from './lieu/etages.ts';

// ---- Le plan (format `plan-de-lieu`, version 1, composé par `outils/lieu/composer.ts`) ----

const Num = v.pipe(v.number(), v.finite());
const Pt = v.tuple([Num, Num]);
const Name = v.nullable(v.string());

const PlanSchema = v.looseObject({
  format: v.literal('plan-de-lieu'),
  version: v.literal(1),
  id: v.string(),
  taille: v.looseObject({
    largeur: v.pipe(v.number(), v.integer()),
    hauteur: v.pipe(v.number(), v.integer()),
  }),
  zones: v.record(
    v.string(),
    v.looseObject({ nom: v.string(), acte: v.number(), poly: v.array(Pt) }),
  ),
  eaux: v.array(v.looseObject({ id: v.string(), largeur: Num, pts: v.array(Pt) })),
  plans_eau: v.array(v.looseObject({ id: v.string(), cx: Num, cy: Num, rx: Num, ry: Num })),
  rails: v.array(
    v.looseObject({
      id: v.string(),
      pts: v.array(Pt),
      tunnel: v.optional(v.boolean()),
      noyee: v.optional(v.boolean()),
    }),
  ),
  noeuds: v.record(
    v.string(),
    // `dans`: sous terre, dans un intérieur (rien ne se perce au dehors, l'assemblage le place).
    v.looseObject({ x: Num, y: Num, zone: v.string(), dans: v.optional(v.string()) }),
  ),
  aretes: v.array(
    v.looseObject({
      a: v.string(),
      b: v.string(),
      classe: v.string(),
      nom: Name,
      verrou: Name,
      largeur: v.optional(Num),
      trottoir: v.optional(Num),
      peint: v.optional(v.boolean()),
    }),
  ),
  /** Liaisons entre deux arrêts (tram): hors du graphe, lues par le seul contrôle d'accès. */
  liaisons: v.optional(v.array(v.looseObject({ a: v.string(), b: v.string(), verrou: Name }))),
  habillages_rendus: v.optional(v.array(v.string())),
  bordures: v.optional(
    v.record(
      v.string(),
      v.array(
        v.looseObject({ de: v.tuple([Num, Num]), a: v.tuple([Num, Num]), habillage: v.string() }),
      ),
    ),
  ),
  /** Les pièces: seul compte ici ce qui les relie au dehors et entre elles. */
  interieurs: v.optional(
    v.array(
      v.looseObject({
        id: v.string(),
        batiment: v.optional(v.nullable(v.string())),
        porte: v.optional(v.unknown()),
        escaliers: v.optional(v.array(v.looseObject({ vers: v.string() }))),
        passages: v.optional(
          v.array(
            v.looseObject({
              id: v.string(),
              dehors: v.looseObject({ x: Num, y: Num, regard: v.number() }),
              verrou: v.optional(v.string()),
            }),
          ),
        ),
      }),
    ),
  ),
  verrous: v.record(
    v.string(),
    v.looseObject({
      acte: v.number(),
      x: Num,
      y: Num,
      obstacle: v.string(),
      leve: v.string(),
      modele: v.nullable(v.string()),
      modele_ouvert: v.optional(v.nullable(v.string())),
      efface: v.optional(v.string()),
      emprise: v.looseObject({ largeur: Num, profondeur: Num }),
      pied: v.optional(v.picklist(['limite', 'plan'])),
      pieds: v.optional(
        v.array(
          v.looseObject({
            arete: v.tuple([v.string(), v.string()]),
            modele: v.optional(v.string()),
            modele_ouvert: v.optional(v.nullable(v.string())),
            emprise: v.optional(v.looseObject({ largeur: Num, profondeur: Num })),
            efface: v.optional(v.string()),
          }),
        ),
      ),
    }),
  ),
  ouvrages: v.array(v.looseObject({ id: v.string(), nature: v.string(), x: Num, y: Num, r: Num })),
  lampes_de_porte: v.optional(v.looseObject({ allumees: v.boolean() })),
  batiments: v.array(
    v.looseObject({
      id: v.string(),
      nom: v.string(),
      rect: v.tuple([Num, Num, Num, Num]),
      porte: v.nullable(Pt),
      noeud: v.string(),
      interieur: Name,
      /** Immeuble de ville: la forme posée par le composeur (`ville`), validée par la carte du jeu. */
      gabarit: v.optional(
        v.looseObject({
          facade_porte: v.optional(v.string()),
          ville: v.optional(v.looseObject({})),
        }),
      ),
      /** États du modèle, condition déjà résolue par le composeur (`when`). */
      etats: v.optional(v.array(v.looseObject({ etat: v.string(), when: v.array(v.unknown()) }))),
      lampe_de_porte: v.optional(v.looseObject({ allumee: v.boolean() })),
      fumee: v.optional(
        v.looseObject({
          when: v.optional(v.array(v.unknown())),
          heures: v.optional(v.tuple([Num, Num])),
        }),
      ),
    }),
  ),
  reperes: v.array(
    v.looseObject({
      id: v.string(),
      nom: v.string(),
      x: Num,
      y: Num,
      h: Num,
      nature: v.optional(v.string()),
    }),
  ),
  points_interet: v.array(
    v.looseObject({
      id: v.string(),
      nom: v.string(),
      type: v.string(),
      noeud: v.string(),
      x: Num,
      y: Num,
    }),
  ),
  /** Relief en étages (ADR 0028); absent: le lieu est plat, la carte n'en porte rien. */
  etages: v.optional(EtagesSchema),
  parcelles: v.array(
    v.looseObject({
      nom: v.string(),
      rect: v.tuple([Num, Num, Num, Num]),
      nature: v.optional(v.string()),
    }),
  ),
});
export type Plan = v.InferOutput<typeof PlanSchema>;

// ---- Réglages de l'outil (dessin du blockout, pas du gameplay) ----

/** Largeur au sol de chaque classe de chemin du plan (m). */
const PATH_WIDTH: Readonly<Record<string, number>> = {
  route: 5,
  rue: 4,
  chemin: 3,
  sentier: 2,
  escalier: 2,
  voie: 3,
  interieur: 3,
};
/** Habillages de lisière que la carte sait dessiner en volumes (nature `lisiere-<nom>`, `RUN_SORTS`). */
const DRESSINGS: readonly string[] = ['grille', 'mur', 'cloture'];
/** Distance maximale (m) entre une case de lisière et le tronçon de bordure qui la déclare. */
const DRESSING_REACH = 6;
/** Demi-largeur du ballast autour d'un rail (m). */
const RAIL_HALF_WIDTH = 1.5;
/** Ouvrages qu'on ne franchit pas à pied. */
const NOT_CROSSABLE = new Set(['déversoir']);
/** Hauteur de l'annexe où se posent les intérieurs, sous le dehors (m): 208 + 48 = 8 tuiles de 32 m. */
const DEFAULT_ANNEX = 48;

/** Terrain d'affichage: l'ordre fixe les codes. */
const LEGEND = [
  'hors-jeu',
  'herbe',
  'champ',
  'route',
  'rue',
  'chemin',
  'sentier',
  'voie',
  'ouvrage',
  'eau',
  'batiment',
  'quai',
  'lisiere',
  'annexe',
] as const;
type Ground = (typeof LEGEND)[number];
const CODE = Object.fromEntries(LEGEND.map((name, i) => [name, i])) as Record<Ground, number>;
/** Ce qui bloque la marche. Un verrou fermé bloque en plus (son rectangle, dans `locks`). */
const SOLID = new Set<number>([CODE['hors-jeu'], CODE.eau, CODE.batiment, CODE.lisiere]);

/**
 * Habillage déclaré de chaque case de lisière (`habillages_rendus` du plan): la case prend la
 * nature `lisiere-<habillage>` du tronçon de bordure le plus proche (à `DRESSING_REACH` m au
 * plus), que le rendu dessine en grille, mur ou clôture. Sans `habillages_rendus`, ou pour une case
 * dont l'habillage n'est pas de la liste, la lisière reste une haie.
 */
function dressLisieres(
  plan: Plan,
  ground: Uint8Array,
  W: number,
  H: number,
  codeOf: (name: string) => number,
  solid: Set<number>,
): void {
  const wanted = plan.habillages_rendus ?? [];
  if (wanted.length === 0) return;
  const unknown = wanted.filter((name) => !DRESSINGS.includes(name));
  if (unknown.length > 0)
    throw new Error(
      `habillages_rendus: « ${unknown.join(', ')} » inconnu (grille, mur ou cloture)`,
    );
  const pieces = Object.values(plan.bordures ?? {})
    .flat()
    .filter((b) => wanted.includes(b.habillage));
  if (pieces.length === 0) return;
  const all = Object.values(plan.bordures ?? {}).flat();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (ground[i] !== CODE.lisiere) continue;
      let best: { habillage: string; d: number } | null = null;
      for (const b of all) {
        const d = distToSegment(x + 0.5, y + 0.5, b.de[0], b.de[1], b.a[0], b.a[1]);
        if (d <= DRESSING_REACH && (best === null || d < best.d))
          best = { habillage: b.habillage, d };
      }
      if (best !== null && wanted.includes(best.habillage)) {
        const code = codeOf(`lisiere-${best.habillage}`);
        solid.add(code);
        ground[i] = code;
      }
    }
}

// ---- Géométrie ----

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function insidePolygon(
  px: number,
  py: number,
  poly: readonly (readonly [number, number])[],
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a === undefined || b === undefined) continue;
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside;
  }
  return inside;
}

/** Identifiant du jeu: minuscules sans accent, `_` devient `-` (`quai_o` donne `quai-o`). */
export function gameId(id: string): string {
  const out = id
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(out)) throw new Error(`identifiant impossible: « ${id} »`);
  return out;
}

class Grid {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  /** Appelle `fn` pour chaque case dont le centre est à `radius` au plus du segment. */
  stampSegment(
    a: readonly [number, number],
    b: readonly [number, number],
    radius: number,
    fn: (i: number) => void,
  ): void {
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(Math.max(a[0], b[0]) + radius));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - radius));
    const y1 = Math.min(this.height - 1, Math.ceil(Math.max(a[1], b[1]) + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        if (distToSegment(x + 0.5, y + 0.5, a[0], a[1], b[0], b[1]) <= radius)
          fn(y * this.width + x);
  }
  stampPolyline(
    pts: readonly (readonly [number, number])[],
    radius: number,
    fn: (i: number) => void,
  ): void {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      if (a !== undefined && b !== undefined) this.stampSegment(a, b, radius, fn);
    }
  }
  /** Cases dont le centre est dans le rectangle [x, x + w[ x [y, y + h[. */
  stampRect(x: number, y: number, w: number, h: number, fn: (i: number) => void): void {
    for (let cy = Math.max(0, Math.ceil(y - 0.5)); cy < Math.min(this.height, y + h - 0.5); cy++)
      for (let cx = Math.max(0, Math.ceil(x - 0.5)); cx < Math.min(this.width, x + w - 0.5); cx++)
        fn(cy * this.width + cx);
  }
}

/** Rectangles pleins qui couvrent exactement les cases vraies (plages par ligne, fusionnées d'une ligne à l'autre). */
export function rectsOf(
  solid: (i: number) => boolean,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number }[] {
  const done: { x: number; y: number; w: number; h: number }[] = [];
  let open = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (let y = 0; y < height; y++) {
    const next = new Map<string, { x: number; y: number; w: number; h: number }>();
    let x = 0;
    while (x < width) {
      if (!solid(y * width + x)) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < width && solid(y * width + x + w)) w++;
      const key = `${String(x)},${String(w)}`;
      const rect = open.get(key);
      if (rect !== undefined) {
        rect.h++;
        open.delete(key);
        next.set(key, rect);
      } else next.set(key, { x, y, w, h: 1 });
      x += w;
    }
    for (const rect of open.values()) done.push(rect);
    open = next;
  }
  for (const rect of open.values()) done.push(rect);
  return done.sort((a, b) => a.y - b.y || a.x - b.x);
}

// ---- Verrous: où se pose l'obstacle ----

/** Un rectangle de cases entières. */
interface CellRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Un obstacle de verrou posé sur son chemin: son emprise de collision (des cases entières), son
 * pied (centre de l'emprise, au sol) et son cap. `yaw` (radians, rotation autour de la verticale
 * du rendu) tourne l'axe long du modèle (son x) en travers du passage et sa façade (+z) vers le
 * côté ouvert, celui d'où l'on arrive; `rotation` est le quart de tour le plus proche.
 */
export interface LockSite {
  readonly rect: CellRect;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly rotation: 0 | 1 | 2 | 3;
  /** Axe de la carte en travers du passage (celui de la largeur de l'emprise). */
  readonly across: 'x' | 'y';
  /** Rang dans `pieds` du verrou du pied qui surcharge modèle et emprise, -1: aucun. */
  readonly pied?: number;
}

/** Cap du modèle dont la façade regarde vers (`ux`, `uy`) (repère de la carte, y au sud). */
function yawFacing(ux: number, uy: number): { yaw: number; rotation: 0 | 1 | 2 | 3 } {
  const yaw = Math.atan2(ux, uy);
  const quarter = (((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  return { yaw: Math.round(yaw * 1e4) / 1e4, rotation: quarter };
}

/**
 * Emprise d'un obstacle adossé à la limite d'acte: `cell` est la première case du côté fermé, le
 * long du passage de direction (`ux`, `uy`) vers ce côté; `lateral` est la place du passage en
 * travers. La largeur se centre sur le passage, la profondeur part de la limite vers le côté fermé.
 */
function siteAgainst(
  cell: readonly [number, number],
  lateral: number,
  ux: number,
  uy: number,
  width: number,
  depth: number,
): LockSite {
  const w = Math.ceil(width - 1e-6);
  const d = Math.ceil(depth - 1e-6);
  const alongX = Math.abs(ux) >= Math.abs(uy);
  const rect: CellRect = alongX
    ? { x: ux > 0 ? cell[0] : cell[0] - d + 1, y: Math.round(lateral - w / 2), w: d, h: w }
    : { x: Math.round(lateral - w / 2), y: uy > 0 ? cell[1] : cell[1] - d + 1, w, h: d };
  return {
    rect,
    x: rect.x + rect.w / 2,
    y: rect.y + rect.h / 2,
    ...yawFacing(-ux, -uy),
    across: alongX ? 'y' : 'x',
  };
}

/**
 * Où chaque verrou pose son obstacle. `limite`: à chaque passage d'un acte à l'autre le long de
 * ses arêtes (le portail et le portillon du moulin en font deux); `plan`: centré sur le point du
 * verrou, dans l'axe de l'arête verrouillée la plus proche. Sans passage trouvé, au point du verrou.
 * L'emprise est celle de l'obstacle (`emprise` du plan, ou celle du pied posé sur cette arête
 * dans `pieds`): fermé, on bute contre ce qu'on voit.
 */
function lockSites(
  plan: Plan,
  id: string,
  actAt: (x: number, y: number) => number,
  nodeAt: (id: string) => readonly [number, number],
): LockSite[] {
  const lock = plan.verrous[id];
  if (lock === undefined) return [];
  // L'obstacle se dresse au dehors: l'arête d'un passage porte le même verrou, mais c'est sa porte qui ferme.
  const under = (n: string): boolean => plan.noeuds[n]?.dans !== undefined;
  const edges = plan.aretes.filter((e) => e.verrou === id && !under(e.a) && !under(e.b));
  const sites: LockSite[] = [];
  // Le pied posé sur une arête peut avoir son modèle et son emprise (`pieds` du verrou).
  const piedOf = (e: { a: string; b: string }): number =>
    (lock.pieds ?? []).findIndex(
      (p) =>
        (p.arete[0] === e.a && p.arete[1] === e.b) || (p.arete[0] === e.b && p.arete[1] === e.a),
    );
  const empriseOf = (pied: number): { largeur: number; profondeur: number } =>
    lock.pieds?.[pied]?.emprise ?? lock.emprise;
  const near = (x: number, y: number, size: number): boolean =>
    sites.some((s) => Math.hypot(s.x - x, s.y - y) < size);
  // Centré sur le point du verrou ramené sur l'arête verrouillée la plus proche (le milieu du
  // passage), dans son axe: un ouvrage entier (`plan`), ou un verrou entre deux cases du même acte.
  const centred = (): LockSite => {
    let best: { ux: number; uy: number; x: number; y: number; d: number; pied: number } | null =
      null;
    for (const e of edges) {
      const [ax, ay] = nodeAt(e.a);
      const [bx, by] = nodeAt(e.b);
      const len = Math.hypot(bx - ax, by - ay);
      if (len === 0) continue;
      const t = Math.max(
        0,
        Math.min(1, ((lock.x - ax) * (bx - ax) + (lock.y - ay) * (by - ay)) / (len * len)),
      );
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const d = Math.hypot(lock.x - x, lock.y - y);
      // Façade vers le nœud du plus petit acte (le côté d'où l'on arrive); à égalité, vers `a`.
      const sign = actAt(ax, ay) <= actAt(bx, by) ? -1 : 1;
      if (best === null || d < best.d)
        best = {
          ux: (sign * (bx - ax)) / len,
          uy: (sign * (by - ay)) / len,
          x,
          y,
          d,
          pied: piedOf(e),
        };
    }
    const ux = best?.ux ?? 0;
    const uy = best?.uy ?? 1;
    const cx = best?.x ?? lock.x;
    const cy = best?.y ?? lock.y;
    const pied = best?.pied ?? -1;
    const { largeur, profondeur } = empriseOf(pied);
    const alongX = Math.abs(ux) >= Math.abs(uy);
    const w = Math.ceil(largeur - 1e-6);
    const d = Math.ceil(profondeur - 1e-6);
    const rw = alongX ? d : w;
    const rh = alongX ? w : d;
    const rect = { x: Math.round(cx - rw / 2), y: Math.round(cy - rh / 2), w: rw, h: rh };
    return {
      rect,
      x: rect.x + rect.w / 2,
      y: rect.y + rect.h / 2,
      ...yawFacing(-ux, -uy),
      across: alongX ? 'y' : 'x',
      ...(pied < 0 ? {} : { pied }),
    };
  };
  if (lock.pied === 'plan') return [centred()];
  for (const e of edges) {
    const [ax, ay] = nodeAt(e.a);
    const [bx, by] = nodeAt(e.b);
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    const pied = piedOf(e);
    const { largeur, profondeur } = empriseOf(pied);
    const steps = Math.ceil(len * 4);
    for (let k = 1; k <= steps; k++) {
      const t0 = (k - 1) / steps;
      const t1 = k / steps;
      const before = actAt(ax + (bx - ax) * t0, ay + (by - ay) * t0);
      const after = actAt(ax + (bx - ax) * t1, ay + (by - ay) * t1);
      if (before <= 0 || after <= 0 || before === after) continue;
      // Le côté fermé est celui du plus grand acte; sa première case touche la limite.
      const closedT = after > before ? t1 : t0;
      const sign = after > before ? 1 : -1;
      const px = ax + (bx - ax) * closedT;
      const py = ay + (by - ay) * closedT;
      const ux = (sign * (bx - ax)) / len;
      const uy = (sign * (by - ay)) / len;
      const alongX = Math.abs(ux) >= Math.abs(uy);
      const site = siteAgainst(
        [Math.floor(px), Math.floor(py)],
        alongX ? py : px,
        ux,
        uy,
        largeur,
        profondeur,
      );
      if (!near(site.x, site.y, Math.max(largeur, profondeur)))
        sites.push(pied < 0 ? site : { ...site, pied });
    }
  }
  if (sites.length === 0) sites.push(centred());
  return sites;
}

/** Restes d'un obstacle levé: `<modele>-open` par défaut, rien pour un obstacle sans modèle. */
function openModel(model: string | null, open: string | null | undefined): string | null {
  if (model === null) return null;
  return open === undefined ? `${model}-open` : open;
}

/** Largeur d'un tronçon d'obstacle (m): celle de la fiche `obstacle-de-verrou` (2 x 1). */
export const LOCK_PIECE = 2;

/** Un tronçon d'obstacle de verrou: un objet de la carte (fiche `obstacle-de-verrou`). */
export interface LockPiece {
  readonly id: string;
  /** Rang du pied qu'il compose (`LockSite`). */
  readonly site: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: 0 | 1 | 2 | 3;
}

/**
 * Les tronçons de l'obstacle d'un verrou: un par `LOCK_PIECE` m en travers du passage, pour
 * qu'on le vise de n'importe quel bout. Le premier de chaque pied est celui du milieu; il porte le
 * modèle. Noms stables: `verrou-<id>`, puis `verrou-<id>-<pied>-<rang>`.
 */
export function lockPieces(
  id: string,
  sites: readonly { x: number; y: number; width: number; depth: number; rotation: number }[],
): LockPiece[] {
  const out: LockPiece[] = [];
  sites.forEach((site, s) => {
    const n = Math.max(1, Math.ceil(site.width / LOCK_PIECE - 1e-6));
    const offsets = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * LOCK_PIECE).sort(
      (a, b) => Math.abs(a) - Math.abs(b) || a - b,
    );
    // Une emprise profonde (un ouvrage entier) a ses tronçons aux deux bouts: on bute contre ce
    // qu'on voit, d'un côté comme de l'autre.
    const half = site.depth / 2 - 0.5;
    const rows = site.depth >= 3 ? [-half, half] : [0];
    // Le tronçon est long en x (son axe long en travers, comme le modèle): quart pair, en
    // travers d'un passage nord-sud.
    const acrossX = site.rotation % 2 === 0;
    let k = 0;
    for (const row of rows)
      for (const offset of offsets) {
        out.push({
          id:
            s === 0 && k === 0 ? `verrou-${id}` : `verrou-${id}-${String(s + 1)}-${String(k + 1)}`,
          site: s,
          x: site.x + (acrossX ? offset : row),
          y: site.y + (acrossX ? row : offset),
          rotation: (((site.rotation % 4) + 4) % 4) as 0 | 1 | 2 | 3,
        });
        k += 1;
      }
  });
  return out;
}

/** Cases fermées au plus de chaque côté d'un obstacle (au-delà, la fuite est signalée). */
const CLOSE_REACH = 8;

/**
 * Ferme d'une lisière, sur chaque rangée de l'emprise et de chaque côté en travers du passage,
 * les cases franchissables jusqu'au premier plein (`CLOSE_REACH` au plus). Sans plein à portée,
 * rien n'est fermé de ce côté (le contrôle des fuites le dira).
 */
function closeBeside(
  site: LockSite,
  ground: Uint8Array,
  W: number,
  H: number,
  pleins: ReadonlySet<number>,
): void {
  const { rect, across } = site;
  const solid = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= W || y >= H || pleins.has(ground[y * W + x] ?? 0);
  const rows = across === 'x' ? rect.h : rect.w;
  for (let k = 0; k < rows; k++)
    for (const side of [-1, 1]) {
      const cells: number[] = [];
      for (let step = 1; step <= CLOSE_REACH; step++) {
        const x =
          across === 'x' ? (side < 0 ? rect.x - step : rect.x + rect.w - 1 + step) : rect.x + k;
        const y =
          across === 'y' ? (side < 0 ? rect.y - step : rect.y + rect.h - 1 + step) : rect.y + k;
        if (solid(x, y)) {
          for (const i of cells) ground[i] = CODE.lisiere;
          break;
        }
        cells.push(y * W + x);
      }
    }
}

// ---- La conversion ----

export interface Options {
  /** Identifiant du lieu dans le jeu (préfixe des faits qui ouvrent les verrous). */
  readonly place: string;
  /** Hauteur de l'annexe des intérieurs, sous le dehors (m). */
  readonly annex: number;
}

export interface Report {
  readonly cells: number;
  readonly tiles: number;
  readonly blockedRects: number;
  readonly terrainRuns: number;
  /** Cases des zones d'un acte suivant atteintes depuis le quai, verrous fermés: une fuite à reboucher dans le plan. */
  readonly leaks: Record<string, number>;
  /** Nœuds hors d'atteinte depuis le quai, verrous ouverts (chemin coupé par l'eau, un bâtiment, une lisière). */
  readonly unreachableNodes: string[];
  /** Nœuds posés sur une case pleine. */
  readonly blockedNodes: string[];
  /** Arêtes à pied qui traversent du plein (mur, eau, lisière): `a - b (mètres dans le plein)`. */
  readonly blockedEdges: string[];
  /** Nœuds du premier acte hors d'atteinte depuis le quai, verrous fermés: le début du jeu serait coupé. */
  readonly firstActCut: string[];
  /** Passages d'une pièce sans bâtiment qui ne s'ouvrent pas sur un sol atteint: des phrases. */
  readonly badPassages: readonly string[];
}

export function planToMap(
  input: unknown,
  options: Options,
): { map: Record<string, unknown>; report: Report } {
  const plan = v.parse(PlanSchema, input);
  const W = plan.taille.largeur;
  const H = plan.taille.hauteur;
  const height = H + options.annex;
  const grid = new Grid(W, height);
  const n = W * height;

  // Zones et actes, case par case (la première zone qui contient le centre l'emporte).
  const zoneIds = Object.keys(plan.zones);
  const actOf = new Int8Array(n); // 0: hors des zones
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (const id of zoneIds) {
        const zone = plan.zones[id];
        if (zone !== undefined && insidePolygon(x + 0.5, y + 0.5, zone.poly)) {
          actOf[y * W + x] = zone.acte;
          break;
        }
      }

  const water = new Uint8Array(n);
  for (const w of plan.eaux) grid.stampPolyline(w.pts, w.largeur / 2, (i) => (water[i] = 1));
  for (const pond of plan.plans_eau)
    grid.stampRect(pond.cx - pond.rx, pond.cy - pond.ry, 2 * pond.rx, 2 * pond.ry, (i) => {
      const dx = ((i % W) + 0.5 - pond.cx) / pond.rx;
      const dy = (Math.floor(i / W) + 0.5 - pond.cy) / pond.ry;
      if (dx * dx + dy * dy <= 1) water[i] = 1;
    });
  const crossing = new Uint8Array(n);
  for (const o of plan.ouvrages)
    if (!NOT_CROSSABLE.has(o.nature))
      grid.stampSegment([o.x, o.y], [o.x, o.y], o.r, (i) => (crossing[i] = 1));
  const rail = new Uint8Array(n);
  // Une voie noyée (le tram) court dans le pavé: ni ballast ni changement de sol sous elle.
  for (const r of plan.rails)
    if (r.noyee !== true) grid.stampPolyline(r.pts, RAIL_HALF_WIDTH, (i) => (rail[i] = 1));
  // Chemin: code de terrain de la classe la plus large qui passe sur la case.
  const path = new Uint8Array(n);
  const pathWidth = new Float32Array(n);
  const nodeAt = (id: string): readonly [number, number] => {
    const node = plan.noeuds[id];
    if (node === undefined) throw new Error(`arête vers un nœud inconnu: ${id}`);
    return [node.x, node.y];
  };
  const widthOf = (e: { classe: string; largeur?: number | undefined }): number =>
    e.largeur ?? PATH_WIDTH[e.classe] ?? 2;
  const under = (id: string): boolean => plan.noeuds[id]?.dans !== undefined;
  const surface = plan.aretes.filter((e) => !under(e.a) && !under(e.b));
  const sidewalk = new Uint8Array(n);
  // Une arête non peinte ne change pas le sol, mais elle passe: le tablier d'un ouvrage reste sous elle.
  const unpainted = new Uint8Array(n);
  for (const e of surface) {
    const width = widthOf(e);
    if (e.peint === false) {
      grid.stampSegment(nodeAt(e.a), nodeAt(e.b), width / 2, (i) => (unpainted[i] = 1));
      continue;
    }
    if (e.trottoir !== undefined && e.trottoir > 0)
      grid.stampSegment(nodeAt(e.a), nodeAt(e.b), width / 2 + e.trottoir, (i) => (sidewalk[i] = 1));
    // Classe inconnue du terrain (et le tunnel, classé « intérieur » par le plan): dessinée en chemin ou en voie.
    const known = LEGEND.find((name) => name === e.classe);
    const code =
      e.classe === 'interieur' ? CODE.voie : known === undefined ? CODE.chemin : CODE[known];
    grid.stampSegment(nodeAt(e.a), nodeAt(e.b), width / 2, (i) => {
      if (width > (pathWidth[i] ?? 0)) {
        pathWidth[i] = width;
        path[i] = code;
      }
    });
  }
  // Un chemin entre deux nœuds du même acte appartient à cet acte, même s'il mord sur une zone
  // voisine (le ponton avance sur la rivière): ses bords seront une lisière, pas une fuite.
  const actOfNode = (id: string): number => plan.zones[plan.noeuds[id]?.zone ?? '']?.acte ?? 0;
  for (const e of surface) {
    const act = actOfNode(e.a);
    if (act === 0 || act !== actOfNode(e.b)) continue;
    grid.stampSegment(nodeAt(e.a), nodeAt(e.b), widthOf(e) / 2, (i) => {
      if (Math.floor(i / W) < H) actOf[i] = act;
    });
  }
  const building = new Uint8Array(n); // 1: plein, 2: plateforme
  for (const b of plan.batiments) {
    const [bx, by, bw, bh] = b.rect;
    grid.stampRect(bx, by, bw, bh, (i) => (building[i] = b.porte === null ? 2 : 1));
  }
  // Parcelle: sa nature (place, cimetière, labour...) devient un code ajouté au bout de la légende,
  // les 14 premiers ne bougent pas; une parcelle sans nature reste un `champ`.
  const legend: string[] = [...LEGEND];
  const field = new Uint8Array(n);
  for (const p of plan.parcelles) {
    const [px, py, pw, ph] = p.rect;
    let code: number = CODE.champ;
    if (p.nature !== undefined) {
      const name = gameId(p.nature);
      if (!legend.includes(name)) legend.push(name);
      code = legend.indexOf(name);
    }
    grid.stampRect(px, py, pw, ph, (i) => (field[i] = code));
  }

  // Natures ajoutées au bout de la légende à la demande (les 14 premières ne bougent pas).
  const codeOf = (name: string): number => {
    const known = legend.indexOf(name);
    if (known >= 0) return known;
    legend.push(name);
    return legend.length - 1;
  };
  const sidewalkCode = sidewalk.includes(1) ? codeOf('trottoir') : -1;
  const ground = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const y = Math.floor(i / W);
    const act = actOf[i] ?? 0;
    let g: number;
    if (y >= H) g = CODE.annexe;
    else if (act === 0) g = CODE['hors-jeu'];
    else if (building[i] === 1) g = CODE.batiment;
    else if (path[i] !== 0)
      g = water[i] === 1 ? (crossing[i] === 1 ? CODE.ouvrage : CODE.eau) : (path[i] ?? 0);
    else if (water[i] === 1) g = unpainted[i] === 1 && crossing[i] === 1 ? CODE.ouvrage : CODE.eau;
    else if (rail[i] === 1) g = CODE.voie;
    else if (building[i] === 2) g = CODE.quai;
    else if (sidewalk[i] === 1 && sidewalkCode >= 0) g = sidewalkCode;
    else if ((field[i] ?? 0) !== 0) g = field[i] ?? CODE.champ;
    else g = CODE.herbe;
    ground[i] = g;
  }
  // Étages: talus et murs arrêtent la marche, les marches ont leur nature.
  const relief =
    plan.etages === undefined
      ? null
      : calculerEtages(plan.etages, W, height, H, assisesDe(plan.batiments));
  const talus = relief === null ? -1 : poserEtages(relief, ground, SOLID, codeOf);
  // Un talus arrête déjà la marche: aucune haie ne s'y plante.
  const solid = new Set(SOLID);
  if (talus >= 0) solid.add(talus);
  // Verrous: un obstacle là où le chemin verrouillé passe d'un acte à l'autre (sinon on le
  // contournerait par l'herbe de la zone fermée); à défaut, à la place du verrou dans le plan.
  const locks: Record<string, unknown> = {};
  const lockRects: { x: number; y: number; w: number; h: number }[] = [];
  const actAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= W || y >= H ? 0 : (actOf[Math.floor(y) * W + Math.floor(x)] ?? 0);
  for (const [id, lock] of Object.entries(plan.verrous)) {
    // L'emprise de chaque obstacle (`lockSites`), adossée à la limite côté fermé: on bute contre
    // ce qu'on voit. La lisière ferme la limite partout ailleurs.
    const sites = lockSites(plan, id, actAt, nodeAt);
    const rects = sites.map((s) => s.rect);
    lockRects.push(...rects);
    // Ce qui reste du passage de part et d'autre de l'obstacle (l'herbe au bord du sentier, un
    // coin de limite d'acte) se ferme d'une lisière jusqu'au premier plein: on ne contourne pas
    // l'obstacle, et ce qui arrête est visible (une haie), pas un mur invisible.
    for (const s of sites) closeBeside(s, ground, W, H, solid);
    // Les objets de la carte qui forment l'obstacle (posés par l'assemblage, mêmes noms).
    const pieces = lockPieces(
      gameId(id),
      sites.map((s) => ({
        ...s,
        width: s.across === 'x' ? s.rect.w : s.rect.h,
        depth: s.across === 'x' ? s.rect.h : s.rect.w,
      })),
    );
    locks[gameId(id)] = {
      rects,
      object: pieces[0]?.id ?? null,
      ...(pieces.length > 1 ? { also: pieces.slice(1).map((p) => p.id) } : {}),
      opens: [{ type: 'remembered', key: `${options.place}.verrou.${gameId(id)}`, equals: true }],
      note: `${lock.obstacle}. Levé: ${lock.leve}`.slice(0, 400),
      // Ce que le rendu montre: modèle fermé, modèle levé, et un pied par emprise, porté par le
      // premier objet de ce pied, avec ses tronçons. Un pied décrit dans `pieds` a son modèle.
      // Sans modèle (`null`), l'obstacle est le sol: rien ne reste à montrer une fois levé.
      look: {
        model: lock.modele,
        open: openModel(lock.modele, lock.modele_ouvert),
        ...(lock.efface !== undefined ? { fades: true } : {}),
        sites: sites.map((s, i) => {
          const pied = s.pied === undefined ? undefined : lock.pieds?.[s.pied];
          const model = pied?.modele;
          return {
            object: pieces.find((p) => p.site === i)?.id ?? '',
            pieces: pieces.filter((p) => p.site === i).map((p) => p.id),
            x: s.x,
            y: s.y,
            yaw: s.yaw,
            rotation: s.rotation,
            width: s.across === 'x' ? s.rect.w : s.rect.h,
            depth: s.across === 'x' ? s.rect.h : s.rect.w,
            ...(model === undefined ? {} : { model }),
            ...(pied === undefined || (model === undefined && pied.modele_ouvert === undefined)
              ? {}
              : { open: openModel(model ?? lock.modele, pied.modele_ouvert) }),
            ...(pied?.efface === undefined ? {} : { fades: true }),
          };
        }),
      },
    };
  }

  const inLock = new Uint8Array(n);
  for (const r of lockRects) grid.stampRect(r.x, r.y, r.w, r.h, (i) => (inLock[i] = 1));
  // Lisière: une case pleine du côté de la zone d'acte suivant, partout où deux actes se touchent,
  // chemins compris, sauf dans les verrous: on n'entre dans une zone fermée que par un verrou.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const act = actOf[i] ?? 0;
      if (act <= 1 || inLock[i] === 1 || solid.has(ground[i] ?? 0)) continue;
      const lower = [i - 1, i + 1, i - W, i + W].some((j, k) => {
        if ((k === 0 && x === 0) || (k === 1 && x === W - 1) || j < 0 || j >= W * H) return false;
        const other = actOf[j] ?? 0;
        return other > 0 && other < act;
      });
      if (lower) ground[i] = CODE.lisiere;
    }

  dressLisieres(plan, ground, W, H, codeOf, solid);

  const solidAt = (i: number): boolean => solid.has(ground[i] ?? 0);
  const blocked = rectsOf(solidAt, W, height);
  // Mur entre le dehors et l'annexe des intérieurs.
  if (options.annex > 0) blocked.push({ x: 0, y: H, w: W, h: 1 });

  // Contrôles par remplissage depuis le quai, à pied et par les liaisons: fuites (verrous fermés) et
  // nœuds coupés (verrous ouverts).
  const cellOf = (x: number, y: number): number => Math.floor(y) * W + Math.floor(x);
  const fill = (seen: Uint8Array, start: number, closed: boolean): void => {
    const queue = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const i = queue.pop() ?? 0;
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H || seen[j] === 1 || solidAt(j) || (closed && inLock[j] === 1))
          continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
  };
  const stops = (plan.liaisons ?? []).map((l) => {
    const [ax, ay] = nodeAt(l.a);
    const [bx, by] = nodeAt(l.b);
    return { a: cellOf(ax, ay), b: cellOf(bx, by), locked: l.verrou !== null };
  });
  // Bouches d'un même groupe de pièces: en atteindre une mène aux autres, par la galerie.
  const galleries = galeriesDuPlan(plan.interieurs ?? [], plan.batiments).map((g) =>
    g.bouches.map((m) => ({ cell: cellOf(m.x, m.y), locked: m.verrou !== null })),
  );
  const flood = (start: number, closed: boolean): Uint8Array => {
    const seen = new Uint8Array(n);
    fill(seen, start, closed);
    // Une liaison dont un bout est atteint ouvre l'autre, jusqu'à stabilité (une ligne en chaîne).
    for (let grown = true; grown;) {
      grown = false;
      for (const { a, b, locked } of stops) {
        if ((closed && locked) || seen[a] === seen[b]) continue;
        const other = seen[a] === 1 ? b : a;
        if (solidAt(other) || (closed && inLock[other] === 1)) continue;
        fill(seen, other, closed);
        grown = true;
      }
      for (const mouths of galleries) {
        const usable = mouths.filter((m) => !(closed && m.locked));
        if (!usable.some((m) => seen[m.cell] === 1)) continue;
        for (const { cell } of usable) {
          if (seen[cell] === 1 || solidAt(cell) || (closed && inLock[cell] === 1)) continue;
          fill(seen, cell, closed);
          grown = true;
        }
      }
    }
    return seen;
  };
  const start = plan.noeuds.quai ?? Object.values(plan.noeuds)[0];
  if (start === undefined) throw new Error('plan sans nœud');
  const closed = flood(cellOf(start.x, start.y), true);
  const open = flood(cellOf(start.x, start.y), false);
  const leaks: Record<string, number> = {};
  for (let i = 0; i < W * H; i++) {
    if (closed[i] !== 1 || (actOf[i] ?? 0) <= 1) continue;
    const id = zoneIds.find((z) => {
      const zone = plan.zones[z];
      return zone !== undefined && insidePolygon((i % W) + 0.5, Math.floor(i / W) + 0.5, zone.poly);
    });
    if (id !== undefined) leaks[id] = (leaks[id] ?? 0) + 1;
  }
  const unreachableNodes: string[] = [];
  const blockedNodes: string[] = [];
  const firstActCut: string[] = [];
  for (const [id, node] of Object.entries(plan.noeuds)) {
    if (under(id)) continue;
    const i = cellOf(node.x, node.y);
    if (solidAt(i)) blockedNodes.push(id);
    else if (open[i] !== 1) unreachableNodes.push(id);
    else if (actOfNode(id) === 1 && closed[i] !== 1) firstActCut.push(id);
  }

  // Une arête est une ligne droite que l'on suit (habitants, foule): rien de plein dessous. Rasante
  // (moins d'un demi-mètre), elle passe un coin.
  const blockedEdges: string[] = [];
  for (const e of surface) {
    if (e.classe === 'voie' || e.classe === 'interieur') continue;
    const [ax, ay] = nodeAt(e.a);
    const [bx, by] = nodeAt(e.b);
    const length = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(length / 0.1));
    let inside = 0;
    for (let k = 0; k <= steps; k++)
      if (solidAt(cellOf(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps)))
        inside += length / (steps + 1);
    if (inside >= 0.5) blockedEdges.push(`${e.a} - ${e.b} (${inside.toFixed(1)} m dans le plein)`);
  }

  // Un passage s'ouvre sur du sol: sa case, et celle où l'on fait son premier pas dehors.
  const AHEAD = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  const badPassages: string[] = [];
  for (const it of plan.interieurs ?? [])
    for (const p of it.passages ?? []) {
      const [dx, dy] = AHEAD[p.dehors.regard] ?? [0, 0];
      const at = `interieurs/${it.id}.json: le passage « ${p.id} »`;
      const cells = [cellOf(p.dehors.x, p.dehors.y), cellOf(p.dehors.x + dx, p.dehors.y + dy)];
      if (cells.some((i) => i < 0 || i >= W * H || solidAt(i)))
        badPassages.push(`${at} sort sur une case pleine, ou face à une case pleine`);
      else if (cells.some((i) => open[i] !== 1))
        badPassages.push(`${at} sort là où l'on ne va pas depuis le quai, verrous ouverts`);
    }

  const runs = encode(ground);
  const nodes = Object.fromEntries(
    Object.entries(plan.noeuds)
      .filter(([id]) => !under(id))
      .map(([id, p]) => [gameId(id), { x: p.x, y: p.y }]),
  );
  const map = {
    schema: 1,
    width: W,
    height,
    outdoor: { x: 0, y: 0, w: W, h: H },
    ...(plan.lampes_de_porte === undefined ? {} : { doorLamps: plan.lampes_de_porte.allumees }),
    blocked,
    // Les nœuds du plan servent aussi de points nommés (postes des habitants, cibles de quête).
    points: Object.fromEntries(
      Object.entries(nodes).filter(([id]) => !blockedNodes.map(gameId).includes(id)),
    ),
    objects: [],
    terrain: { legend, runs },
    ...(relief === null ? {} : { altitude: relief.altitude }),
    // Tracés des voies ferrées (ligne, voies de garage, tunnel): le rendu y pose les rails, même
    // là où aucun chemin du graphe ne les suit.
    rails: plan.rails.map((r) => ({
      id: gameId(r.id),
      points: r.pts.map(([x, y]) => [x, y] as const),
      ...(r.tunnel === true ? { tunnel: true } : {}),
      ...(r.noyee === true ? { embedded: true } : {}),
    })),
    zones: Object.fromEntries(
      Object.entries(plan.zones).map(([id, z]) => [
        gameId(id),
        { name: z.nom, act: z.acte, polygon: z.poly },
      ]),
    ),
    locks,
    graph: {
      nodes,
      // Les nœuds souterrains viennent avec leur pièce, à l'assemblage: ses passages font le lien.
      edges: surface.map((e) => ({
        a: gameId(e.a),
        b: gameId(e.b),
        kind: e.classe,
        lock: e.verrou === null ? null : gameId(e.verrou),
      })),
    },
    landmarks: Object.fromEntries(
      plan.reperes.map((r) => [
        gameId(r.id),
        {
          name: r.nom,
          x: r.x,
          y: r.y,
          height: r.h,
          ...(r.nature === undefined ? {} : { kind: gameId(r.nature) }),
        },
      ]),
    ),
    interests: Object.fromEntries(
      // Celui d'un nœud souterrain vient avec sa pièce, à l'assemblage.
      plan.points_interet
        .filter((p) => !under(p.noeud))
        .map((p) => [
          gameId(p.id),
          { name: p.nom, kind: gameId(p.type), node: gameId(p.noeud), x: p.x, y: p.y },
        ]),
    ),
    buildings: Object.fromEntries(
      plan.batiments.map((b) => [
        gameId(b.id),
        {
          name: b.nom,
          rect: { x: b.rect[0], y: b.rect[1], w: b.rect[2], h: b.rect[3] },
          door: b.porte === null ? null : { x: b.porte[0], y: b.porte[1] },
          interior: b.interieur === null ? null : gameId(b.id),
          ...(b.lampe_de_porte === undefined ? {} : { doorLamp: b.lampe_de_porte.allumee }),
          ...(b.gabarit?.ville === undefined ? {} : { form: b.gabarit.ville }),
          ...(b.etats === undefined
            ? {}
            : { states: b.etats.map((e) => ({ when: e.when, state: e.etat })) }),
          ...(b.fumee === undefined
            ? {}
            : {
                smoke: {
                  ...(b.fumee.when === undefined ? {} : { when: b.fumee.when }),
                  ...(b.fumee.heures === undefined ? {} : { hours: b.fumee.heures }),
                },
              }),
        },
      ]),
    ),
  };
  return {
    map,
    report: {
      cells: n,
      tiles: Math.ceil(W / 32) * Math.ceil(height / 32),
      blockedRects: blocked.length,
      terrainRuns: runs.length / 2,
      leaks,
      unreachableNodes,
      blockedNodes,
      blockedEdges,
      firstActCut,
      badPassages,
    },
  };
}

function encode(codes: Uint8Array): number[] {
  const runs: number[] = [];
  let i = 0;
  while (i < codes.length) {
    const code = codes[i] ?? 0;
    let k = 1;
    while (i + k < codes.length && codes[i + k] === code) k++;
    runs.push(code, k);
    i += k;
  }
  return runs;
}

function main(args: readonly string[]): void {
  const [from, to] = args.filter(
    (a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'),
  );
  if (from === undefined || to === undefined) {
    process.stderr.write(
      'usage: node outils/plan-vers-lieu.ts <plan.json> <carte.json> [--lieu <id>] [--annexe <m>]\n',
    );
    process.exitCode = 1;
    return;
  }
  const flag = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i < 0 ? undefined : args[i + 1];
  };
  const started = performance.now();
  const input = JSON.parse(readFileSync(from, 'utf8')) as unknown;
  const place = flag('--lieu') ?? gameId(v.parse(v.looseObject({ id: v.string() }), input).id);
  const { map, report } = planToMap(input, {
    place,
    annex: Number(flag('--annexe') ?? DEFAULT_ANNEX),
  });
  const text = `${JSON.stringify(map)}\n`;
  writeFileSync(to, text);
  const ms = performance.now() - started;
  process.stdout.write(
    `${to}: ${String(Buffer.byteLength(text))} octets en ${ms.toFixed(0)} ms\n${JSON.stringify(report, null, 1)}\n`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
