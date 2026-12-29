/**
 * Rien sur les rails: contrôle de l'emprise des voies de train et de tram d'un plan. Les règles et
 * leurs exceptions, chacune avec sa raison, sont des données (`donnees-src/pose/voies.json`).
 */
import type { PlanSource } from './schema.ts';

/** Gabarit d'une caisse qui roule sur une sorte de voie (m). */
export interface Caisse {
  readonly longueur: number;
  readonly largeur: number;
  readonly marge: number;
}

/** Où un type de meuble a sa place sur une voie. */
export type PlaceSurVoie =
  | { readonly place: 'bout' }
  | { readonly place: 'travers' }
  | { readonly place: 'voie'; readonly voies: readonly string[] };

export interface ReglesVoies {
  readonly caisses: { readonly train: Caisse; readonly tram: Caisse };
  /** Part de la demi-longueur d'une caisse où sont ses appuis (`TRAINS.bogieShare`). */
  readonly bogies: number;
  readonly permis: ReadonlyMap<string, PlaceSurVoie>;
  /** Objets admis sur une voie précise: identifiant du meuble -> identifiant de la voie. */
  readonly objets: ReadonlyMap<string, string>;
  /** Bâtiments que la voie traverse, par identifiant. */
  readonly batiments: ReadonlySet<string>;
  /** Hauteurs libres autour des voies en hauteur (`voies-hautes.ts`). */
  readonly hauteurs?: ReglesHauteurs;
}

/** Mesures des voies en hauteur (m, sauf la pente, en part de la longueur). */
export interface ReglesHauteurs {
  readonly pente: number;
  readonly rail: number;
  readonly abord: number;
  readonly pied: number;
  readonly pile: number;
  readonly matiere: number;
}

type Point = readonly [number, number];
type Voie = PlanSource['eauRail']['rails'][number];

interface Boite {
  readonly x: number;
  readonly y: number;
  readonly demiX: number;
  readonly demiY: number;
}

const EPSILON = 1e-6;
/** Pas auquel une caisse avance sur sa voie (m). */
const PAS = 0.25;
/** Ce qu'une voie garde libre au-delà de son bout, où se tient un butoir; écart d'un portail à l'axe (m). */
const BOUT = 1.5;
/** Autour d'un bout, la portion de clôture qui le ferme: la largeur d'un train et la garde (m). */
const DEMI_CLOTURE = 2.2;
const AXE = 0.1;
/** Un module de lisière tient au milieu de sa case: demi-épaisseur de ses piliers (m). */
const DEMI_PILIER = 0.25;

function fr(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Une caisse à un instant: son milieu, sa direction (unitaire), ses demi-dimensions. */
interface Pose {
  readonly x: number;
  readonly y: number;
  readonly ux: number;
  readonly uy: number;
  readonly demiLong: number;
  readonly demiLarge: number;
}

/** Point à `s` mètres du début de la voie. */
function pointA(pts: readonly Point[], s: number): Point {
  let reste = s;
  for (const [i, b] of pts.entries()) {
    const a = pts[i - 1];
    if (a === undefined) continue;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (reste <= d || i === pts.length - 1) {
      const t = d === 0 ? 0 : Math.min(1, reste / d);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    reste -= d;
  }
  return pts[0] ?? [0, 0];
}

/** Les vrais bouts d'une voie: un point qu'une autre voie touche (tunnel compris) se franchit. */
function boutsDe(voie: Voie, toutes: readonly Voie[]): Point[] {
  const ends = [voie.pts[0], voie.pts.at(-1)].filter((p) => p !== undefined);
  return ends.filter(
    (p) =>
      !toutes.some(
        (autre) =>
          autre !== voie &&
          autre.pts.some((q, i) => {
            const a = autre.pts[i - 1] ?? q;
            const [dx, dy] = [q[0] - a[0], q[1] - a[1]];
            const d2 = dx * dx + dy * dy;
            const s =
              d2 === 0
                ? 0
                : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d2));
            return Math.hypot(a[0] + dx * s - p[0], a[1] + dy * s - p[1]) <= AXE;
          }),
      ),
  );
}

/** La garde au-delà d'un bout: une rame qui s'arrête trop loin ne doit rien y trouver qu'un butoir. */
function garde(voie: Voie, bout: Point, regles: ReglesVoies): Pose | null {
  const caisse = voie.noyee === true ? regles.caisses.tram : regles.caisses.train;
  const voisin = bout === voie.pts[0] ? voie.pts[1] : voie.pts.at(-2);
  if (voisin === undefined) return null;
  const d = Math.hypot(bout[0] - voisin[0], bout[1] - voisin[1]);
  if (d === 0) return null;
  const [ux, uy] = [(bout[0] - voisin[0]) / d, (bout[1] - voisin[1]) / d];
  return {
    x: bout[0] + (ux * BOUT) / 2,
    y: bout[1] + (uy * BOUT) / 2,
    ux,
    uy,
    demiLong: BOUT / 2,
    demiLarge: caisse.largeur / 2 + caisse.marge,
  };
}

/**
 * Tout ce qu'une caisse occupe en parcourant la voie: ses poses tous les `PAS` mètres, d'un bout à
 * l'autre, appuyée sur ses deux bogies; et de courtes tranches le long de l'axe, pour les bouts et
 * les voies plus courtes qu'elle.
 */
function balayage(voie: Voie, regles: ReglesVoies): Pose[] {
  const caisse = voie.noyee === true ? regles.caisses.tram : regles.caisses.train;
  const demiLarge = caisse.largeur / 2 + caisse.marge;
  const poses: Pose[] = [];
  let longueur = 0;
  for (const [i, b] of voie.pts.entries()) {
    const a = voie.pts[i - 1];
    if (a === undefined) continue;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    longueur += d;
    if (d > 0)
      poses.push({
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
        ux: (b[0] - a[0]) / d,
        uy: (b[1] - a[1]) / d,
        demiLong: d / 2,
        demiLarge,
      });
  }
  const appui = (caisse.longueur / 2) * regles.bogies;
  for (let s = caisse.longueur / 2; s <= longueur - caisse.longueur / 2 + EPSILON; s += PAS) {
    const a = pointA(voie.pts, s - appui);
    const b = pointA(voie.pts, s + appui);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d === 0) continue;
    poses.push({
      x: (a[0] + b[0]) / 2,
      y: (a[1] + b[1]) / 2,
      ux: (b[0] - a[0]) / d,
      uy: (b[1] - a[1]) / d,
      demiLong: caisse.longueur / 2,
      demiLarge,
    });
  }
  return poses;
}

/** De combien une caisse mord sur une boîte (m); 0 si elles ne se touchent pas (axes séparateurs). */
function morsure(p: Pose, b: Boite): number {
  const dx = b.x - p.x;
  const dy = b.y - p.y;
  const cx = Math.abs(p.ux);
  const cy = Math.abs(p.uy);
  const jeux = [
    p.demiLong * cx + p.demiLarge * cy + b.demiX - Math.abs(dx),
    p.demiLong * cy + p.demiLarge * cx + b.demiY - Math.abs(dy),
    p.demiLong + b.demiX * cx + b.demiY * cy - Math.abs(dx * p.ux + dy * p.uy),
    p.demiLarge + b.demiX * cy + b.demiY * cx - Math.abs(dy * p.ux - dx * p.uy),
  ];
  return Math.max(0, Math.min(...jeux));
}

/** Les voies à ciel ouvert d'un plan, et ce que leurs caisses balaient. */
function emprises(
  src: PlanSource,
  regles: ReglesVoies,
): {
  readonly voie: Voie;
  readonly bouts: readonly Point[];
  /** Ce que la caisse balaie en roulant; `mord` y ajoute la garde au-delà des bouts. */
  readonly survole: (b: Boite) => number;
  readonly mord: (b: Boite) => number;
}[] {
  return src.eauRail.rails
    .filter((voie) => voie.tunnel !== true)
    .map((voie) => {
      const bouts = boutsDe(voie, src.eauRail.rails);
      const poses = balayage(voie, regles);
      const portee = Math.max(0, ...poses.map((p) => p.demiLong + p.demiLarge)) + BOUT;
      const xs = voie.pts.map((p) => p[0]);
      const ys = voie.pts.map((p) => p[1]);
      const [x0, x1] = [Math.min(...xs) - portee, Math.max(...xs) + portee];
      const [y0, y1] = [Math.min(...ys) - portee, Math.max(...ys) + portee];
      const gardes = bouts.map((p) => garde(voie, p, regles)).filter((p) => p !== null);
      const mordent =
        (caisses: readonly Pose[]) =>
        (b: Boite): number => {
          if (b.x + b.demiX < x0 || b.x - b.demiX > x1 || b.y + b.demiY < y0 || b.y - b.demiY > y1)
            return 0;
          let pire = 0;
          for (const p of caisses) pire = Math.max(pire, morsure(p, b));
          return pire;
        };
      return { voie, bouts, survole: mordent(poses), mord: mordent([...poses, ...gardes]) };
    });
}

/** Ce type de meuble, posé ici et dans ce sens, est-il à sa place sur cette voie ? */
function aSaPlace(
  regle: PlaceSurVoie | undefined,
  voie: Voie,
  bouts: readonly Point[],
  b: Boite,
): boolean {
  if (regle === undefined) return false;
  if (regle.place === 'voie') return regle.voies.includes(voie.id);
  // Un butoir ferme un bout, un portail s'ouvre n'importe où: tous deux le grand côté d'équerre à la voie.
  const auBout = regle.place === 'bout';
  if (auBout && !bouts.some((p) => Math.hypot(p[0] - b.x, p[1] - b.y) <= BOUT)) return false;
  const depasse = auBout ? BOUT : b.demiX + b.demiY;
  return voie.pts.some((q, i) => {
    const a = voie.pts[i - 1];
    if (a === undefined) return false;
    const d = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (d === 0) return false;
    const [ux, uy] = [(q[0] - a[0]) / d, (q[1] - a[1]) / d];
    const long = (b.x - a[0]) * ux + (b.y - a[1]) * uy;
    const ecart = Math.abs((b.y - a[1]) * ux - (b.x - a[0]) * uy);
    const equerre = b.demiX > b.demiY ? Math.abs(uy) : Math.abs(ux);
    return ecart <= AXE && equerre > 0.99 && long >= -depasse && long <= d + depasse;
  });
}

/** Ce que le plan pose sur une voie: meubles, arbres, ressources, bâtiments, trottoirs. */
export function fautesVoies(
  src: PlanSource,
  meubles: ReadonlyMap<string, { readonly w: number; readonly h: number }>,
  regles: ReglesVoies,
): string[] {
  const fautes: string[] = [];
  const voies = emprises(src, regles);
  const boite = (type: string | null, x: number, y: number, rotation: number): Boite => {
    const fiche = type === null ? undefined : meubles.get(type);
    const [l, h] = [(fiche?.w ?? 1) / 2, (fiche?.h ?? 1) / 2];
    return rotation % 2 === 1 ? { x, y, demiX: h, demiY: l } : { x, y, demiX: l, demiY: h };
  };
  const poses = [
    ...src.mobilier.meubles.map((m) => ({ ...m, dans: 'mobilier' })),
    ...src.nature.arbres.map((a) => ({ ...a, rotation: 0, dans: 'nature' })),
    ...src.nature.ressources.flatMap((r) => {
      const type = src.nature.type_ressource[r.nature];
      return type === undefined || r.x === undefined || r.y === undefined
        ? []
        : [{ id: r.id, type, x: r.x, y: r.y, rotation: 0, dans: 'nature' }];
    }),
  ];
  for (const pose of poses) {
    const b = boite(pose.type, pose.x, pose.y, pose.rotation);
    for (const { voie, bouts, mord } of voies) {
      const creux = mord(b);
      const regle = pose.type === null ? undefined : regles.permis.get(pose.type);
      if (creux <= EPSILON || aSaPlace(regle, voie, bouts, b)) continue;
      if (regles.objets.get(pose.id) === voie.id) continue;
      fautes.push(
        `dehors/${pose.dans}.json: « ${pose.id} » (${fr(pose.x)}; ${fr(pose.y)}) est sur l'emprise de la voie « ${voie.id} »: ce qui y roule mord de ${fr(creux)} m dessus${regle === undefined ? '' : ' (admis sur une voie, mais pas à cette place)'}`,
      );
    }
  }
  for (const bat of src.batiments.batiments) {
    if (bat.porte === null || regles.batiments.has(bat.id)) continue;
    const [x, y, l, h] = bat.rect;
    for (const { voie, mord } of voies)
      if (mord({ x: x + l / 2, y: y + h / 2, demiX: l / 2, demiY: h / 2 }) > EPSILON)
        fautes.push(
          `dehors/batiments.json: « ${bat.id} » est sur l'emprise de la voie « ${voie.id} »`,
        );
  }
  // Une rame ne survole pas un trottoir: la dernière parcelle qui couvre une case décide de son sol.
  for (const { voie, survole } of voies) {
    if (voie.noyee !== true) continue;
    const mordues: string[] = [];
    const xs = voie.pts.map((p) => p[0]);
    const ys = voie.pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)) - 3; y < Math.max(...ys) + 3; y++)
      for (let x = Math.floor(Math.min(...xs)) - 3; x < Math.max(...xs) + 3; x++) {
        const [cx, cy] = [x + 0.5, y + 0.5];
        const sol = src.sols.parcelles.findLast(
          ({ rect: [rx, ry, rw, rh] }) => cx >= rx && cx < rx + rw && cy >= ry && cy < ry + rh,
        );
        if (
          sol?.nature === 'trottoir' &&
          survole({ x: cx, y: cy, demiX: 0.5, demiY: 0.5 }) > EPSILON
        )
          mordues.push(`(${String(x)}; ${String(y)})`);
      }
    if (mordues.length > 0)
      fautes.push(
        `dehors/sols.json: une rame de la voie « ${voie.id} » survole le trottoir: ${String(mordues.length)} case(s), dont ${mordues.slice(0, 3).join(', ')}`,
      );
  }
  return fautes;
}

/** Ce que la carte fabriquée pose sur une voie: les clôtures de lisière dessinées en volume et l'emprise des verrous. */
export function fautesCarteVoies(
  src: PlanSource,
  carte: {
    readonly largeur: number;
    readonly sols: readonly (string | undefined)[];
    readonly verrous: ReadonlyMap<
      string,
      readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[]
    >;
  },
  regles: ReglesVoies,
): string[] {
  const fautes: string[] = [];
  // Un verrou posé sur une arête « voie » ferme la ligne exprès (ronces, grille): c'est son rôle.
  const barreLaVoie = (id: string): boolean => {
    const siennes = src.chemins.aretes.filter((e) => e.verrou?.toLowerCase() === id.toLowerCase());
    return siennes.length > 0 && siennes.every((e) => e.classe === 'voie');
  };
  for (const { voie, bouts, mord } of emprises(src, regles)) {
    const mordues: string[] = [];
    for (const [i, sol] of carte.sols.entries()) {
      if (sol?.startsWith('lisiere-') !== true) continue;
      const [x, y] = [i % carte.largeur, Math.floor(i / carte.largeur)];
      // Au bout d'une voie, la clôture la ferme, comme un butoir: rien n'y roule plus loin.
      if (bouts.some((p) => Math.hypot(p[0] - x - 0.5, p[1] - y - 0.5) <= DEMI_CLOTURE)) continue;
      if (mord({ x: x + 0.5, y: y + 0.5, demiX: DEMI_PILIER, demiY: DEMI_PILIER }) > EPSILON)
        mordues.push(`(${String(x)}; ${String(y)})`);
    }
    if (mordues.length > 0)
      fautes.push(
        `dehors/zones.json: la clôture de lisière est sur l'emprise de la voie « ${voie.id} »: ${String(mordues.length)} case(s), dont ${mordues.slice(0, 3).join(', ')}`,
      );
    for (const [id, rects] of carte.verrous)
      if (
        !barreLaVoie(id) &&
        rects.some(
          (r) =>
            mord({ x: r.x + r.w / 2, y: r.y + r.h / 2, demiX: r.w / 2, demiY: r.h / 2 }) > EPSILON,
        )
      )
        fautes.push(`verrou « ${id} »: son obstacle est sur l'emprise de la voie « ${voie.id} »`);
  }
  return fautes;
}
