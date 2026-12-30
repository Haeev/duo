/**
 * Relief en étages d'un lieu (ADR 0028): `dehors/etages.json` déclare les étages, les liaisons
 * (rampes, escaliers) et les murs de soutènement; ce module en tire l'altitude de chaque coin de
 * case, les cases où l'on ne marche pas (talus, murs) et les contrôles de pente et de marches.
 *
 * Le talus ne se dessine pas: hors des étages et des liaisons, le sol monte depuis ce qui est plus
 * bas à la pente du talus, jamais davantage. Là où l'étage du dessus est encore plus haut que lui,
 * il reste une marche: c'est un mur, et un mur se déclare avec son pourquoi. Le talus s'arrête au
 * niveau de l'étage qu'il rejoint; dans un versant (la montagne hors du jeu), il continue de monter.
 */
import * as v from 'valibot';
import {
  encodeAltitudes,
  stairHeight,
  stairMeasures,
} from '../../src/donnees/schemas/altitude-champ.ts';
import type { AltitudeDef, StairDef } from '../../src/donnees/schemas/etages.ts';
import { dans, type Point } from './geometrie.ts';
import { REGLES_ETAGES } from './reglages-etages.ts';

const Num = v.pipe(v.number('un nombre est attendu'), v.finite('un nombre fini est attendu'));
const Pt = v.tuple([Num, Num], 'un point est attendu: [x, y]');
/** Un point et son altitude: x, y, m. */
const PtHaut = v.tuple([Num, Num, Num], 'un point et son altitude sont attendus: [x, y, m]');
const Texte = v.pipe(v.string('un texte est attendu'), v.minLength(1, 'texte vide'));
/** Un nombre borné, dit en clair quand il sort de ses bornes. */
const entre = (min: number, max: number): typeof Num =>
  v.pipe(
    Num,
    v.check(
      (n) => n >= min && n <= max,
      (issue) => `${String(issue.input)}: entre ${String(min)} et ${String(max)} attendu`,
    ),
  ) as unknown as typeof Num;
/** Un rang de marche ou un compte: un entier à partir de `min`. */
const entier = (min: number): typeof Num =>
  v.pipe(
    Num,
    v.check(
      (n) => Number.isInteger(n) && n >= min,
      (issue) => `${String(issue.input)}: un entier à partir de ${String(min)} est attendu`,
    ),
  ) as unknown as typeof Num;
const Id = v.pipe(
  v.string(),
  v.regex(
    /^[a-z][a-z0-9-]{0,39}$/,
    "identifiant: minuscules, chiffres et traits d'union, 40 au plus",
  ),
);
const Pourquoi = v.pipe(
  v.string('le « pourquoi » est obligatoire'),
  v.check((t) => t.trim().length >= 3, 'le « pourquoi » est obligatoire'),
);

export const EtagesSchema = v.strictObject({
  schema: v.literal(1, 'schema: 1 est attendu'),
  /** Montée du talus en m par m, partout hors des étages et des liaisons. */
  talus: v.strictObject({
    pente: entre(0.2, 0.7),
    pourquoi: Pourquoi,
  }),
  etages: v.pipe(
    v.array(
      v.strictObject({
        id: Id,
        nom: Texte,
        poly: v.pipe(v.array(Pt), v.minLength(3, 'trois points au moins')),
        /** Un niveau (m), ou un plan incliné le long d'un axe, tenu au-delà de ses deux bouts. */
        altitude: v.union(
          [
            Num,
            v.pipe(
              v.strictObject({ axe: v.picklist(['x', 'y'], 'axe: « x » ou « y »'), de: Pt, a: Pt }),
              v.check(
                ({ de, a }) => de[0] !== a[0],
                '« de » et « a » sont à la même place sur l’axe',
              ),
            ),
          ],
          'altitude: un nombre, ou { axe, de: [place, altitude], a: [place, altitude] }',
        ),
        pourquoi: Pourquoi,
      }),
    ),
    v.minLength(1, 'un étage au moins'),
  ),
  liaisons: v.array(
    v.variant(
      'sorte',
      [
        v.strictObject({
          id: Id,
          sorte: v.literal('rampe'),
          largeur: entre(1, 12),
          pts: v.pipe(v.array(PtHaut), v.minLength(2, 'deux points au moins')),
          pourquoi: Pourquoi,
        }),
        v.strictObject({
          id: Id,
          sorte: v.literal('escalier'),
          largeur: entre(1, 12),
          /** Pied, puis haut. */
          de: PtHaut,
          a: PtHaut,
          marches: entier(2),
          /** Rang des marches qui portent un palier, et longueur de chaque palier (m). */
          paliers: v.array(entier(1)),
          palier: Num,
          garde_corps: v.boolean('garde_corps: true ou false'),
          pourquoi: Pourquoi,
        }),
      ],
      'sorte: « rampe » ou « escalier »',
    ),
  ),
  /** Hors du jeu, la montagne continue: le talus y monte au-delà de l'étage voisin. */
  versants: v.array(
    v.strictObject({
      id: Id,
      poly: v.pipe(v.array(Pt), v.minLength(3, 'trois points au moins')),
      /** Altitude où il s'aplanit (m): au-delà, on ne le voit plus. */
      sommet: Num,
      pourquoi: Pourquoi,
    }),
  ),
  murs: v.array(
    v.strictObject({
      id: Id,
      /** Son tracé: il prend les marches du terrain à moins de `portee` m de lui. */
      pts: v.pipe(v.array(Pt), v.minLength(2, 'deux points au moins')),
      portee: entre(0.5, 4),
      parapet: entre(0, 1.2),
      pourquoi: Pourquoi,
    }),
  ),
});
export type Etages = v.InferOutput<typeof EtagesSchema>;
type Rampe = Extract<Etages['liaisons'][number], { sorte: 'rampe' }>;
type Escalier = Extract<Etages['liaisons'][number], { sorte: 'escalier' }>;

/** Pente (m par m) au-delà de laquelle un talus est un mur. */
const RAIDE = Math.tan((REGLES_ETAGES.talusDegres * Math.PI) / 180);

export type NatureEtage = 'talus' | 'mur' | 'escalier' | 'rampe' | 'etage' | 'assise';

/** Un bâtiment à porte du plan: son emprise (x, y, largeur, profondeur) se tient au niveau de sa porte. */
export interface Assise {
  readonly id: string;
  readonly rect: readonly [number, number, number, number];
  readonly porte: readonly [number, number];
}

/** Les bâtiments à porte d'un plan (une plateforme, sans mur, suit le sol). */
export function assisesDe(
  batiments: readonly {
    readonly id: string;
    readonly rect: readonly [number, number, number, number];
    readonly porte: readonly [number, number] | null;
  }[],
): Assise[] {
  return batiments.flatMap(({ id, rect, porte }) => (porte === null ? [] : [{ id, rect, porte }]));
}

export interface ReliefEtages {
  readonly altitude: AltitudeDef;
  /** Altitude (mm) de chaque coin nord-ouest. */
  readonly valeurs: Int32Array;
  readonly natures: readonly NatureEtage[];
  /** Fautes de pente, de marches, de raccord et de murs, en clair. */
  readonly fautes: readonly string[];
  /** Plancher de chaque bâtiment à porte (m), et ce que le sol de son emprise le dépasse. */
  readonly planchers: ReadonlyMap<string, { readonly sol: number; readonly depasse: number }>;
  /** Hauteur la plus grande de chaque mur (m), et pente la plus forte des talus (degrés). */
  readonly murs: ReadonlyMap<string, number>;
  readonly penteTalus: number;
}

function altitudeEtage(etage: Etages['etages'][number], x: number, y: number): number {
  const { altitude } = etage;
  if (typeof altitude === 'number') return altitude;
  const [p0, h0] = altitude.de;
  const [p1, h1] = altitude.a;
  const t = ((altitude.axe === 'x' ? x : y) - p0) / (p1 - p0);
  return h0 + (h1 - h0) * Math.min(1, Math.max(0, t));
}

/** Point le plus proche d'un tracé: sa distance, et l'altitude interpolée là. */
function surTrace(
  pts: readonly (readonly [number, number, number])[],
  x: number,
  y: number,
): { d: number; h: number } {
  let best = { d: Number.POSITIVE_INFINITY, h: 0 };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a === undefined || b === undefined) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.min(
      1,
      Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)),
    );
    const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    if (d < best.d) best = { d, h: a[2] + (b[2] - a[2]) * t };
  }
  return best;
}

/**
 * Où l'on s'arrête contre un mur qui borde une rampe en biais: le bord de la chaussée, tronçon par
 * tronçon, sur la longueur du mur. Le rendu tend la route et ce mur sur le même bord.
 */
function arretsDe(
  cases: readonly number[],
  largeur: number,
  natures: readonly (NatureEtage | undefined)[],
  rampes: readonly Rampe[],
): { stops?: [number, number, number, number][] } {
  const touche = cases.filter((i) =>
    [i - largeur, i + largeur, i - 1, i + 1].some((k) => natures[k] === 'rampe'),
  );
  if (touche.length < REGLES_ETAGES.borde * cases.length) return {};
  const stops: [number, number, number, number][] = [];
  for (const { pts, largeur: chaussee } of rampes)
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      if (a === undefined || b === undefined) continue;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      if (Math.min(Math.abs(ux), Math.abs(uy)) < REGLES_ETAGES.droite) continue;
      for (const cote of [1, -1]) {
        // Le sens du trait met le mur à sa droite: la normale (-uy, ux) le regarde.
        const [dx, dy] = [ux * cote, uy * cote];
        const [ox, oy] = cote === 1 ? [a[0], a[1]] : [b[0], b[1]];
        const [bx, by] = [ox - (dy * chaussee) / 2, oy + (dx * chaussee) / 2];
        let [de, vers] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
        for (const i of touche) {
          const x = (i % largeur) + 0.5 - bx;
          const y = Math.floor(i / largeur) + 0.5 - by;
          const [t, d] = [x * dx + y * dy, y * dx - x * dy];
          if (d < -1 || d > 2 || t < -1 || t > long + 1) continue;
          de = Math.min(de, t - 0.5);
          vers = Math.max(vers, t + 0.5);
        }
        if (vers <= de) continue;
        const point = (t: number): [number, number] => {
          const s = Math.min(long, Math.max(0, t));
          return [Math.round((bx + dx * s) * 100) / 100, Math.round((by + dy * s) * 100) / 100];
        };
        stops.push([...point(de), ...point(vers)]);
      }
    }
  return stops.length === 0 ? {} : { stops };
}

/** Distance (m) d'un point à un polygone, 0 dedans. */
function aPolygone(poly: readonly Point[], x: number, y: number): number {
  if (dans(poly, x, y)) return 0;
  const tour = [...poly, ...poly.slice(0, 1)].map(([px, py]) => [px, py, 0] as const);
  return surTrace(tour, x, y).d;
}

/**
 * Le plus haut que monte le talus en (x, y): le niveau du plus haut des deux étages les plus
 * proches; dans un versant, la pente reprend depuis le bord qui touche le jeu.
 */
function plafond(source: Etages, x: number, y: number, bords: readonly Bords[]): number {
  const proches = source.etages
    .map((e) => ({ d: aPolygone(e.poly, x, y), h: altitudeEtage(e, x, y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);
  const h = Math.max(...proches.map((p) => p.h));
  const versant = bords.find((b) => dans(b.poly, x, y));
  if (versant === undefined) return h;
  const recul = Math.min(...versant.cotes.map((cote) => surTrace(cote, x, y).d));
  return Math.max(h, Math.min(versant.sommet, h + source.talus.pente * recul));
}

/** Un versant et ceux de ses côtés qui ne sont pas au bord de la carte. */
interface Bords {
  readonly poly: readonly Point[];
  readonly sommet: number;
  readonly cotes: readonly (readonly (readonly [number, number, number])[])[];
}

function bordsDuVersant(
  { poly, sommet }: Etages['versants'][number],
  largeur: number,
  hauteur: number,
): Bords {
  const cotes = poly.flatMap((a, k) => {
    const b = poly[(k + 1) % poly.length] ?? a;
    const dehors =
      (a[0] === b[0] && (a[0] <= 0 || a[0] >= largeur)) ||
      (a[1] === b[1] && (a[1] <= 0 || a[1] >= hauteur));
    return dehors ? [] : [[[a[0], a[1], 0] as const, [b[0], b[1], 0] as const]];
  });
  return { poly, sommet, cotes };
}

/** L'escalier du plan, tel que la carte du jeu le porte. */
export function escalierDuJeu(e: Escalier): StairDef {
  return {
    id: e.id,
    from: [e.de[0], e.de[1]],
    to: [e.a[0], e.a[1]],
    width: e.largeur,
    low: e.de[2],
    high: e.a[2],
    steps: e.marches,
    landings: [...e.paliers],
    landing: e.palier,
    rails: e.garde_corps,
  };
}

/** Place d'un point le long d'un escalier et à côté de son axe (m). */
function surEscalier(stair: StairDef, x: number, y: number): { along: number; aside: number } {
  const { length } = stairMeasures(stair);
  const ux = (stair.to[0] - stair.from[0]) / length;
  const uy = (stair.to[1] - stair.from[1]) / length;
  const dx = x - stair.from[0];
  const dy = y - stair.from[1];
  return { along: dx * ux + dy * uy, aside: Math.abs(dx * uy - dy * ux) };
}

/** Le relief d'un lieu de `largeur` x `hauteur` cases (annexe des intérieurs comprise, à 0). */
export function calculerEtages(
  source: Etages,
  largeur: number,
  hauteur: number,
  /** Hauteur du dehors: au-delà, l'annexe reste à l'altitude 0. */
  dehors: number = hauteur,
  assises: readonly Assise[] = [],
): ReliefEtages {
  const { etages, liaisons, murs, talus } = source;
  const rampes = liaisons.filter((l): l is Rampe => l.sorte === 'rampe');
  const marches = liaisons
    .filter((l): l is Escalier => l.sorte === 'escalier')
    .map((e) => ({ source: e, jeu: escalierDuJeu(e) }));
  const n = largeur * hauteur;
  const natures = new Array<NatureEtage>(n).fill('talus');
  const rang = new Int16Array(n).fill(-1);
  const at = (x: number, y: number): number => y * largeur + x;

  for (let y = 0; y < dehors; y++)
    for (let x = 0; x < largeur; x++) {
      const i = at(x, y);
      const cx = x + 0.5;
      const cy = y + 0.5;
      const escalier = marches.findIndex(({ jeu }) => {
        const { along, aside } = surEscalier(jeu, cx, cy);
        return along > 0 && along < stairMeasures(jeu).length && aside < jeu.width / 2;
      });
      const rampe = rampes.findIndex((r) => surTrace(r.pts, cx, cy).d <= r.largeur / 2);
      const etage = etages.findIndex((e) => dans(e.poly, cx, cy));
      const assise = assises.findIndex(
        ({ rect: [rx, ry, w, h] }) => cx > rx && cx < rx + w && cy > ry && cy < ry + h,
      );
      if (escalier >= 0) [natures[i], rang[i]] = ['escalier', escalier];
      else if (rampe >= 0) [natures[i], rang[i]] = ['rampe', rampe];
      else if (assise >= 0) [natures[i], rang[i]] = ['assise', assise];
      else if (etage >= 0) [natures[i], rang[i]] = ['etage', etage];
    }

  // Le plancher de chaque bâtiment: le sol devant sa porte, celui de la rampe ou de l'étage.
  const planchers = assises.map(({ porte: [px, py], rect: [rx, ry, w, h] }) => {
    const [ux, uy] = [px - (rx + w / 2), py - (ry + h / 2)];
    const long = Math.hypot(ux, uy) || 1;
    for (const d of [0.5, 0, 1.5]) {
      const [x, y] = [px + (ux / long) * d, py + (uy / long) * d];
      const rampe = rampes.find((r) => surTrace(r.pts, x, y).d <= r.largeur / 2);
      if (rampe !== undefined) return surTrace(rampe.pts, px, py).h;
      const etage = etages.find((e) => dans(e.poly, x, y));
      if (etage !== undefined) return altitudeEtage(etage, px, py);
    }
    return null;
  });

  // Les coins que tient une rampe, un bâtiment ou un étage: leur altitude est dite, le talus part d'eux.
  const metres = new Float64Array(n);
  const tenu = new Uint8Array(n);
  const sources: [number, number, number][] = [];
  for (let y = 0; y <= Math.min(dehors, hauteur - 1); y++)
    for (let x = 0; x < largeur; x++) {
      const autour = [
        [x - 1, y - 1],
        [x, y - 1],
        [x - 1, y],
        [x, y],
      ].flatMap(([cx = 0, cy = 0]) =>
        cx < 0 || cy < 0 || cx >= largeur || cy >= dehors ? [] : [at(cx, cy)],
      );
      const rampe = autour.find((i) => natures[i] === 'rampe');
      const etage = autour.find((i) => natures[i] === 'etage');
      const assise = autour.find((i) => natures[i] === 'assise');
      const plancher = assise === undefined ? null : (planchers[rang[assise] ?? 0] ?? null);
      const trace = rampe === undefined ? undefined : rampes[rang[rampe] ?? 0];
      const sol = etage === undefined ? undefined : etages[rang[etage] ?? 0];
      let h: number;
      if (trace !== undefined) h = surTrace(trace.pts, x, y).h;
      else if (plancher !== null) h = plancher;
      else if (sol !== undefined) h = altitudeEtage(sol, x, y);
      else continue;
      metres[at(x, y)] = h;
      tenu[at(x, y)] = 1;
      if (autour.some((i) => natures[i] === 'talus' || natures[i] === 'escalier'))
        sources.push([x, y, h]);
    }
  for (const { jeu } of marches) {
    const { length } = stairMeasures(jeu);
    for (let s = 0; s <= length; s += 0.5)
      for (const side of [-1, -0.5, 0, 0.5, 1]) {
        const t = s / length;
        const [ax, ay] = jeu.from;
        const [bx, by] = jeu.to;
        const w = (side * jeu.width) / 2;
        sources.push([
          ax + (bx - ax) * t - ((by - ay) / length) * w,
          ay + (by - ay) * t + ((bx - ax) / length) * w,
          stairHeight(jeu, s) - REGLES_ETAGES.sousMarches,
        ]);
      }
  }
  // Du plus bas au plus haut: passé la hauteur trouvée, plus aucun ne peut l'abaisser.
  sources.sort((a, b) => a[2] - b[2]);
  const plats = Float64Array.from(sources.flat());
  const bords = source.versants.map((versant) => bordsDuVersant(versant, largeur, dehors));
  for (let y = 0; y <= Math.min(dehors, hauteur - 1); y++)
    for (let x = 0; x < largeur; x++) {
      if (tenu[at(x, y)] === 1) continue;
      let h = plafond(source, x, y, bords);
      for (let k = 0; k < plats.length; k += 3) {
        const sh = plats[k + 2] ?? 0;
        if (sh >= h) break;
        const dx = x - (plats[k] ?? 0);
        const dy = y - (plats[k + 1] ?? 0);
        h = Math.min(h, sh + talus.pente * Math.sqrt(dx * dx + dy * dy));
      }
      metres[at(x, y)] = h;
    }
  // Un sol dit s'écrit au millimètre; un talus, au centimètre: ses plages sont deux fois plus longues.
  const valeurs = Int32Array.from(metres, (h, i) =>
    tenu[i] === 1 ? Math.round(h * 1000) : Math.round(h * 100) * 10,
  );

  // Les marches du terrain: ce qui est plus raide qu'un talus est un mur, et se déclare.
  const coin = (x: number, y: number): number =>
    (valeurs[at(Math.min(largeur - 1, x), Math.min(hauteur - 1, y))] ?? 0) / 1000;
  const fautes: string[] = [];
  const prises = new Map<string, number[]>(murs.map((m) => [m.id, []]));
  const hauteurs = new Map<string, number>(murs.map((m) => [m.id, 0]));
  const oublis: string[] = [];
  let pire = 0;
  for (let y = 0; y < dehors; y++)
    for (let x = 0; x < largeur; x++) {
      const i = at(x, y);
      if (natures[i] === 'escalier') continue;
      const [no, ne, so, se] = [coin(x, y), coin(x + 1, y), coin(x, y + 1), coin(x + 1, y + 1)];
      // La pente du milieu de la case, et celle de son côté le plus raide.
      const pente = Math.max(
        Math.hypot(ne - no + se - so, so - no + se - ne) / 2,
        Math.abs(ne - no),
        Math.abs(se - so),
        Math.abs(so - no),
        Math.abs(se - ne),
      );
      if (natures[i] === 'talus' && pente <= RAIDE + REGLES_ETAGES.tolerance)
        pire = Math.max(pire, pente);
      if (pente <= RAIDE + REGLES_ETAGES.tolerance) continue;
      const mur = murs.find(
        (m) =>
          surTrace(
            m.pts.map(([px, py]) => [px, py, 0] as const),
            x + 0.5,
            y + 0.5,
          ).d <= m.portee,
      );
      const ecart = Math.max(no, ne, so, se) - Math.min(no, ne, so, se);
      if (mur === undefined) {
        oublis.push(`(${String(x)}, ${String(y)}): ${ecart.toFixed(1)} m`);
        continue;
      }
      natures[i] = 'mur';
      prises.get(mur.id)?.push(i);
      hauteurs.set(mur.id, Math.max(hauteurs.get(mur.id) ?? 0, ecart));
    }
  if (oublis.length > 0)
    fautes.push(
      `${String(oublis.length)} case(s) plus raides que ${String(REGLES_ETAGES.talusDegres)} degrés sans mur déclaré: ${oublis.slice(0, 6).join(', ')}`,
    );
  for (const [id, cases] of prises)
    if (cases.length === 0) fautes.push(`mur « ${id} »: il ne tient aucune marche du terrain`);

  // Un bâtiment n'est ni percé par son sol, ni posé dans une pente sans porte atteignable.
  const releve = new Map<string, { sol: number; depasse: number }>();
  assises.forEach(({ id, rect: [rx, ry, w, h] }, k) => {
    const sol = planchers[k] ?? null;
    if (sol === null) {
      fautes.push(`bâtiment « ${id} »: sa porte ne donne sur aucun étage ni aucune rampe`);
      return;
    }
    let haut = Number.NEGATIVE_INFINITY;
    for (let y = Math.ceil(ry); y <= ry + h; y++)
      for (let x = Math.ceil(rx); x <= rx + w; x++) haut = Math.max(haut, coin(x, y));
    const depasse = Math.max(0, haut - sol);
    releve.set(id, { sol, depasse });
    if (depasse > REGLES_ETAGES.seuil)
      fautes.push(
        `bâtiment « ${id} »: le sol dépasse de ${depasse.toFixed(1).replace('.', ',')} m son plancher`,
      );
  });
  fautes.push(...fautesLiaisons(source), ...doublons(source));
  const walls = murs.flatMap((m) => {
    const cases = prises.get(m.id) ?? [];
    return cases.length === 0
      ? []
      : [
          {
            id: m.id,
            rows: enRangs(cases, largeur),
            parapet: m.parapet,
            ...arretsDe(cases, largeur, natures, rampes),
          },
        ];
  });
  return {
    altitude: {
      runs: encodeAltitudes(valeurs, largeur),
      ...(marches.length === 0 ? {} : { stairs: marches.map((m) => m.jeu) }),
      ...(walls.length === 0 ? {} : { walls }),
    },
    valeurs,
    natures,
    fautes,
    planchers: releve,
    murs: hauteurs,
    penteTalus: (Math.atan(pire) * 180) / Math.PI,
  };
}

/**
 * Pose les étages sur le sol de la carte: talus et murs prennent la nature `talus`, qui arrête la
 * marche, et les marches la nature `escalier`. Une case `intouchable` (eau, bâtiment, hors du jeu)
 * garde la sienne. Rend le code du talus.
 */
export function poserEtages(
  relief: ReliefEtages,
  sol: Uint8Array,
  intouchable: ReadonlySet<number>,
  codeDe: (nature: string) => number,
): number {
  const talus = codeDe('talus');
  const escalier = codeDe('escalier');
  relief.natures.forEach((nature, i) => {
    if (intouchable.has(sol[i] ?? 0)) return;
    if (nature === 'escalier') sol[i] = escalier;
    else if (nature === 'talus' || nature === 'mur') sol[i] = talus;
  });
  return talus;
}

/** Les mesures du relief d'un lieu, une ligne chacune (`pnpm coherence <lieu>`). */
export function direEtages(
  source: Etages,
  largeur: number,
  hauteur: number,
  assises: readonly Assise[] = [],
): string[] {
  const relief = calculerEtages(source, largeur, hauteur, hauteur, assises);
  const n = (value: number, digits: number): string => value.toFixed(digits).replace('.', ',');
  return [
    `${relief.penteTalus <= REGLES_ETAGES.talusDegres + 0.05 ? 'tenu  ' : 'ERREUR'}  talus: ${n(relief.penteTalus, 1)} degrés au plus raide (${String(REGLES_ETAGES.talusDegres)} au plus)`,
    ...[...relief.murs].map(([id, haut]) => `mesure  mur « ${id} »: ${n(haut, 1)} m au plus haut`),
    ...(relief.altitude.stairs ?? []).map((stair) => {
      const { riser, going } = stairMeasures(stair);
      return `mesure  escalier « ${stair.id} »: ${String(stair.steps)} marches de ${n(riser * 100, 1)} cm, giron ${n(going * 100, 1)} cm`;
    }),
    ...[...relief.planchers].map(
      ([id, { sol }]) => `mesure  bâtiment « ${id} »: plancher à ${n(sol, 1)} m, sol à niveau`,
    ),
    ...relief.fautes.map((faute) => `ERREUR  ${faute}`),
  ];
}

/** Identifiants en double: étages, liaisons, murs et versants partagent leurs noms dans les messages. */
function doublons({ etages, liaisons, murs, versants }: Etages): string[] {
  const vus = new Set<string>();
  return [...etages, ...liaisons, ...murs, ...versants].flatMap(({ id }) => {
    if (vus.has(id)) return [`identifiant en double « ${id} »`];
    vus.add(id);
    return [];
  });
}

/** Une arête du graphe, avec la place de ses deux bouts. */
export interface AreteDuPlan {
  readonly nom: string;
  readonly classe: string;
  readonly largeur: number | undefined;
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
}

/**
 * Le graphe et les étages disent la même chose: une arête `escalier` a ses marches et inversement,
 * bouts à un mètre près et même largeur; une rampe est suivie par des arêtes de sa largeur.
 */
export function fautesGraphe(source: Etages | undefined, aretes: readonly AreteDuPlan[]): string[] {
  const pres = (p: readonly number[], q: readonly number[]): boolean =>
    Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0)) <= REGLES_ETAGES.arete;
  const fautes: string[] = [];
  const marches = (source?.liaisons ?? []).filter((l): l is Escalier => l.sorte === 'escalier');
  const suit = (e: Escalier, { a, b }: AreteDuPlan): boolean =>
    (pres(a, e.de) && pres(b, e.a)) || (pres(b, e.de) && pres(a, e.a));
  for (const arete of aretes) {
    if (arete.classe !== 'escalier') continue;
    const e = marches.find((m) => suit(m, arete));
    if (e === undefined)
      fautes.push(
        `arête ${arete.nom}: classe « escalier » sans escalier à ses bouts dans les étages`,
      );
    else if (arete.largeur !== e.largeur)
      fautes.push(
        `arête ${arete.nom}: largeur ${String(arete.largeur ?? 'absente')}, l'escalier « ${e.id} » fait ${String(e.largeur)} m`,
      );
  }
  for (const e of marches)
    if (!aretes.some((arete) => arete.classe === 'escalier' && suit(e, arete)))
      fautes.push(`escalier « ${e.id} »: aucune arête de classe « escalier » ne le suit`);
  for (const r of (source?.liaisons ?? []).filter((l): l is Rampe => l.sorte === 'rampe')) {
    const dessus = aretes.filter(
      ({ a, b }) =>
        surTrace(r.pts, ...a).d <= REGLES_ETAGES.arete &&
        surTrace(r.pts, ...b).d <= REGLES_ETAGES.arete,
    );
    for (const { nom, largeur } of dessus)
      if (largeur !== r.largeur)
        fautes.push(
          `arête ${nom}: largeur ${String(largeur ?? 'absente')}, la rampe « ${r.id} » fait ${String(r.largeur)} m`,
        );
    for (const [x, y] of r.pts)
      if (
        !aretes.some(
          ({ a, b }) =>
            surTrace(
              [
                [...a, 0],
                [...b, 0],
              ],
              x,
              y,
            ).d <= REGLES_ETAGES.arete,
        )
      )
        fautes.push(`rampe « ${r.id} »: aucune arête ne passe en (${String(x)}; ${String(y)})`);
  }
  return fautes;
}

/** Objets pleins posés dans des marches: on ne passerait plus. `w`, `h`: l'emprise une fois tournée. */
export function fautesMarches(
  source: Etages,
  objets: readonly { id: string; x: number; y: number; w: number; h: number }[],
): string[] {
  const marches = source.liaisons.filter((l): l is Escalier => l.sorte === 'escalier');
  return marches.flatMap((e) => {
    const jeu = escalierDuJeu(e);
    const { length } = stairMeasures(jeu);
    return objets
      .filter(({ x, y, w, h }) =>
        [-0.5, -0.25, 0, 0.25, 0.5].some((i) =>
          [-0.5, -0.25, 0, 0.25, 0.5].some((j) => {
            const { along, aside } = surEscalier(jeu, x + i * w * 0.99, y + j * h * 0.99);
            return along > 0 && along < length && aside < jeu.width / 2;
          }),
        ),
      )
      .map(({ id }) => `« ${id} » est posé dans les marches de « ${e.id} »: on ne passerait plus`);
  });
}

/** Suites de cases d'une même ligne: x, y, longueur. */
function enRangs(cases: readonly number[], largeur: number): [number, number, number][] {
  const rangs: [number, number, number][] = [];
  for (const i of cases) {
    const x = i % largeur;
    const y = (i - x) / largeur;
    const last = rangs.at(-1);
    if (last?.[1] === y && last[0] + last[2] === x) last[2] += 1;
    else rangs.push([x, y, 1]);
  }
  return rangs;
}

/** Marches à taille humaine, rampes praticables, bouts posés sur le sol qu'ils rejoignent. */
export function fautesLiaisons({ etages, liaisons }: Etages): string[] {
  const fautes: string[] = [];
  const nombre = (value: number, digits = 2): string => value.toFixed(digits).replace('.', ',');
  const raccord = (
    id: string,
    [x, y, h]: readonly [number, number, number],
    ux: number,
    uy: number,
  ): void => {
    // Le bout est sur le bord de l'étage: on lit le sol juste au-delà.
    const sol = [0, 0.6, 1.2]
      .map((d) => [x + ux * d, y + uy * d] as const)
      .flatMap(([px, py]) =>
        etages.filter((e) => dans(e.poly, px, py)).map((e) => altitudeEtage(e, x, y)),
      )[0];
    if (sol === undefined)
      fautes.push(
        `liaison « ${id} »: son bout (${nombre(x, 1)}; ${nombre(y, 1)}) ne touche aucun étage`,
      );
    else if (Math.abs(sol - h) > REGLES_ETAGES.raccord)
      fautes.push(
        `liaison « ${id} »: son bout (${nombre(x, 1)}; ${nombre(y, 1)}) est à ${nombre(h)} m, l'étage à ${nombre(sol)} m`,
      );
  };
  for (const l of liaisons) {
    const pts = l.sorte === 'rampe' ? l.pts : [l.de, l.a];
    for (const [bout, voisin] of [
      [pts[0], pts[1]],
      [pts.at(-1), pts.at(-2)],
    ]) {
      if (bout === undefined || voisin === undefined) continue;
      const d = Math.hypot(bout[0] - voisin[0], bout[1] - voisin[1]) || 1;
      raccord(l.id, bout, (bout[0] - voisin[0]) / d, (bout[1] - voisin[1]) / d);
    }
    if (l.sorte === 'rampe') {
      l.pts.slice(1).forEach((b, k) => {
        const a = l.pts[k] ?? b;
        const pente = Math.abs(b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (pente > REGLES_ETAGES.rampe)
          fautes.push(
            `rampe « ${l.id} »: ${nombre(pente * 100, 1)} % au tronçon ${String(k + 1)} (${nombre(REGLES_ETAGES.rampe * 100, 0)} % au plus)`,
          );
      });
      continue;
    }
    const { riser, going } = stairMeasures(escalierDuJeu(l));
    const { contremarche, giron, volee } = REGLES_ETAGES;
    if (riser < contremarche[0] || riser > contremarche[1])
      fautes.push(
        `escalier « ${l.id} »: contremarche de ${nombre(riser * 100, 1)} cm (${nombre(contremarche[0] * 100, 0)} à ${nombre(contremarche[1] * 100, 0)})`,
      );
    if (going < giron[0] || going > giron[1])
      fautes.push(
        `escalier « ${l.id} »: giron de ${nombre(going * 100, 1)} cm (${nombre(giron[0] * 100, 0)} à ${nombre(giron[1] * 100, 0)})`,
      );
    const bornes = [0, ...l.paliers, l.marches];
    if (bornes.some((b, k) => k > 0 && b <= (bornes[k - 1] ?? 0)))
      fautes.push(`escalier « ${l.id} »: ses paliers ne sont pas dans l'ordre des marches`);
    else if (bornes.some((b, k) => k > 0 && b - (bornes[k - 1] ?? 0) > volee))
      fautes.push(
        `escalier « ${l.id} »: une volée de plus de ${String(volee)} marches sans palier`,
      );
  }
  return fautes;
}
