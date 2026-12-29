/**
 * Les voies en hauteur d'un plan (rampe et viaduc du tram): pente, hauteur au-dessus des voies
 * ferrées, hauteur libre où l'on passe à pied, passage autour des piles. Les mesures sont des
 * données (`hauteurs` de `donnees-src/pose/voies.json`). `pnpm lieu` refuse un plan fautif,
 * `pnpm coherence <lieu>` dit chaque mesure et sa valeur.
 */
import type { PlanSource } from './schema.ts';
import type { ReglesHauteurs } from './voies.ts';

type Hautes = NonNullable<PlanSource['eauRail']['voies_hautes']>;
type VoieHaute = Hautes['voies'][number];

export interface MesureHaute {
  /** Ce qui est mesuré, en clair. */
  readonly dit: string;
  readonly valeur: number;
  /** Plancher (`min`) ou plafond (`max`) tenu. */
  readonly sens: 'min' | 'max';
  readonly seuil: number;
  readonly tenu: boolean;
}

/** Pas auquel on suit une voie (m), et tolérance des altitudes, écrites au centième de millimètre. */
const PAS = 0.1;
const TOLERANCE = 0.0001;

/** Les points de la voie tous les `PAS` mètres: x, y, altitude. */
function suivre(voie: VoieHaute): (readonly [number, number, number])[] {
  return voie.pts.flatMap((b, i) => {
    const a = voie.pts[i - 1];
    if (a === undefined) return [b];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PAS));
    return Array.from({ length: n }, (_, k) => {
      const t = (k + 1) / n;
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ] as const;
    });
  });
}

/**
 * Le tablier, d'un bord à l'autre: chaque voie en porte la moitié, `demi` de part et d'autre de son
 * axe, à l'altitude de l'axe. Un quai peut passer sous le bord sans passer sous le rail.
 */
function bords(
  points: readonly (readonly [number, number, number])[],
  demi: number,
): (readonly [number, number, number])[] {
  return points.flatMap(([x, y, z], i) => {
    const a = points[Math.max(0, i - 1)] ?? [x, y, z];
    const b = points[Math.min(points.length - 1, i + 1)] ?? [x, y, z];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    return [-1, -0.5, 0, 0.5, 1].map((k) => [x + nx * demi * k, y + ny * demi * k, z] as const);
  });
}

/** Distance d'un point à une ligne brisée. */
function ecart(pts: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (const [i, b] of pts.entries()) {
    const a = pts[i - 1] ?? b;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const d2 = dx * dx + dy * dy;
    const t = d2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / d2));
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y));
  }
  return best;
}

function mesure(dit: string, valeur: number, sens: 'min' | 'max', seuil: number): MesureHaute {
  const tenu = sens === 'min' ? valeur >= seuil - TOLERANCE : valeur <= seuil + TOLERANCE;
  return { dit, valeur, sens, seuil, tenu };
}

/** Chaque mesure des voies en hauteur du plan; aucune: le lieu n'en a pas. */
export function mesurerVoiesHautes(src: PlanSource, regles: ReglesHauteurs): MesureHaute[] {
  const hautes = src.eauRail.voies_hautes;
  if (hautes === undefined) return [];
  const out: MesureHaute[] = [];
  const suivies = hautes.voies.map((voie) => ({ voie, points: suivre(voie) }));
  const trains = src.eauRail.rails.filter((r) => r.noyee !== true && r.tunnel !== true);
  for (const { voie, points } of suivies) {
    const pentes = voie.pts.flatMap((b, i) => {
      const a = voie.pts[i - 1];
      return a === undefined
        ? []
        : [Math.abs(b[2] - a[2]) / Math.max(PAS, Math.hypot(b[0] - a[0], b[1] - a[1]))];
    });
    out.push(mesure(`${voie.nom}: pente la plus raide`, Math.max(...pentes), 'max', regles.pente));
    for (const train of trains) {
      const dessus = points.filter(([x, y]) => ecart(train.pts, x, y) <= regles.abord);
      if (dessus.length > 0)
        out.push(
          mesure(
            `${voie.nom}: rail au-dessus de « ${train.nom} »`,
            Math.min(...dessus.map((p) => p[2])),
            'min',
            regles.rail,
          ),
        );
    }
  }
  // Sous le tablier: on marche sur les quais, à leur hauteur.
  const quais = src.batiments.batiments.filter((b) => b.porte === null);
  for (const quai of quais) {
    const [x, y, l, h] = quai.rect;
    const haut = quai.gabarit.hauteur;
    const sol = typeof haut === 'number' ? haut : 0;
    const dessus = suivies.flatMap(({ points }) =>
      bords(points, hautes.demi_largeur / 2).filter(
        (p) => p[0] >= x && p[0] <= x + l && p[1] >= y && p[1] <= y + h,
      ),
    );
    if (dessus.length > 0)
      out.push(
        mesure(
          `sous le tablier, sur « ${quai.nom} »`,
          Math.min(...dessus.map((p) => p[2])) - hautes.tablier - sol,
          'min',
          regles.pied,
        ),
      );
  }
  for (const arche of hautes.arches) {
    const [x, y, l, h] = arche.rect;
    const dessus = suivies.flatMap(({ points }) =>
      points.filter((p) => p[0] >= x && p[0] <= x + l && p[1] >= y && p[1] <= y + h),
    );
    out.push(mesure(`« ${arche.id} »: hauteur libre à pied`, arche.cle, 'min', regles.pied));
    out.push(
      mesure(
        `« ${arche.id} »: maçonnerie entre la clé et le rail`,
        Math.min(...dessus.map((p) => p[2])) - arche.cle,
        'min',
        regles.matiere,
      ),
    );
  }
  for (const pile of hautes.piles) {
    const [, y, , h] = pile.quai;
    const demi = pile.cote / 2;
    out.push(
      mesure(
        `« ${pile.id} »: passage le plus étroit sur son quai`,
        Math.min(pile.y - demi - y, y + h - pile.y - demi),
        'min',
        regles.pile,
      ),
    );
  }
  return out;
}

function fr(n: number): string {
  return n.toFixed(n < 1 ? 3 : 2).replace('.', ',');
}

/** Une mesure en une ligne: ce que c'est, sa valeur, son seuil. */
export function direMesure(m: MesureHaute): string {
  return `${m.dit}: ${fr(m.valeur)} (${m.sens === 'min' ? 'au moins' : 'au plus'} ${fr(m.seuil)})`;
}

/** Les mesures qui ne tiennent pas, et les voies qui ne prolongent rien. */
export function fautesVoiesHautes(src: PlanSource, regles: ReglesHauteurs): string[] {
  const fichier = 'dehors/eau-et-rail.json';
  const orphelines = (src.eauRail.voies_hautes?.voies ?? []).filter((voie) => {
    const rail = src.eauRail.rails.find((r) => r.id === voie.suite_de);
    const [x, y] = voie.pts[0] ?? [0, 0];
    return rail === undefined || ecart(rail.pts, x, y) > 1;
  });
  return [
    ...orphelines.map(
      (o) => `${fichier}: « ${o.id} » ne part pas du bout de la voie « ${o.suite_de} »`,
    ),
    ...mesurerVoiesHautes(src, regles)
      .filter((m) => !m.tenu)
      .map((m) => `${fichier}: voies en hauteur: ${direMesure(m)}`),
  ];
}
