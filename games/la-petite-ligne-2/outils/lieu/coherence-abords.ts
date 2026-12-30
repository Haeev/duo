/**
 * Les abords à garder libres au dehors, hors des portes (`coherence-portes.ts`). Demande du client
 * du 2026-12-30: regarder ce qu'il y a autour de ce qu'on pose. Trois règles, en alerte tant que
 * les lieux ont des cas (gravité: `abords_dehors` de `donnees-src/pose/regles.json`):
 *
 * - `vitrine`: devant une ouverture vitrée du rez-de-chaussée (`fenetres.profondeur`), rien de plus
 *   haut que son appui. Les ouvertures viennent du manifeste des bâtiments livrés, et celles des
 *   immeubles de ville du calcul du rendu (`travees.ts`). Devant une devanture de ville, le mobilier
 *   du commerce (`devanture.commerce`: des familles de pose) est à sa place tant qu'il n'atteint pas
 *   l'enseigne; la marchandise dont le plan dit le commerce (champ `commerce` de sa pose), devant ce
 *   commerce-là seulement. Un lieu sans manifeste ni immeuble de ville n'est pas jugé (Combe-Veilleuse).
 * - `debouche`: au bout d'un passage piéton, la case où l'on arrive et la bande d'après
 *   (`portes.degagement`), sur toute la largeur des bandes blanches et `marge` de chaque côté.
 * - `axe-de-chemin`: la même longueur dans l'axe d'une arête du graphe, là où elle entre sur une
 *   `place`, sur la largeur d'une case.
 *
 * Mêmes objets jugés que les portes, mêmes exceptions (`dehors/exceptions.json`). Module pur.
 */
import type { CarteArbres, DiagnosticArbre, FicheArbre, Taille } from '../coherence.ts';
import { aire, boite, chevauche, type Boite } from './coherence.ts';
import { estAuSol } from './coherence-portes.ts';
import type { DonneesPose } from './pose.ts';
import type { ReglesRues } from './rues.ts';

export const REGLES_ABORDS = ['vitrine', 'debouche', 'axe-de-chemin'] as const;
type RegleAbords = (typeof REGLES_ABORDS)[number];

/** Pas de lecture du sol le long d'une arête (m). */
const PAS = 0.1;
/** Au-delà, ce n'est plus la largeur d'une chaussée (m). */
const PORTEE = 40;
const CASE = 1;

/** Une ouverture vitrée: milieu de son appui sur le mur, normale vers la rue, hauteur de l'appui (m). */
export interface Vitrage {
  readonly batiment: string;
  readonly x: number;
  readonly y: number;
  readonly nx: number;
  readonly ny: number;
  readonly largeur: number;
  readonly appui: number;
  /** Peinte sur un immeuble de ville, dans une suite serrée d'ouvertures. */
  readonly peinte?: boolean;
  /** Une devanture peinte: hauteur du pied de son enseigne (m), genre de son commerce. */
  readonly enseigne?: number;
  readonly genre?: string;
}

export interface CarteAbords extends CarteArbres {
  readonly graph?: {
    readonly nodes: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
    readonly edges: readonly { readonly a: string; readonly b: string; readonly kind?: string }[];
  };
}

export interface ContexteAbords {
  readonly donnees: DonneesPose;
  readonly fiches: ReadonlyMap<string, FicheArbre>;
  readonly tailles: ReadonlyMap<string, Taille>;
  readonly vitrages?: readonly Vitrage[];
  readonly passage?: ReglesRues['passage'];
  /** Le commerce que le plan donne à un meuble (champ `commerce` de sa pose), par identifiant. */
  readonly commerces?: ReadonlyMap<string, string>;
}

interface Zone {
  readonly regle: RegleAbords;
  readonly dit: string;
  readonly boite: Boite;
  /** Un objet qui ne dépasse pas cette hauteur ne gêne pas (m). */
  readonly bas: number;
  readonly peinte?: boolean;
  /** Pied de l'enseigne d'une devanture (m), et son commerce. */
  readonly enseigne?: number;
  readonly genre?: string;
}

function fr(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

function solDe(carte: CarteArbres): (x: number, y: number) => string | undefined {
  const { legend, runs } = carte.terrain ?? { legend: [], runs: [] };
  const sols: (string | undefined)[] = [];
  for (let i = 0; i + 1 < runs.length; i += 2)
    for (let k = 0; k < (runs[i + 1] ?? 0); k++) sols.push(legend[runs[i] ?? 0]);
  return (x, y) =>
    x < 0 || y < 0 || x >= carte.width
      ? undefined
      : sols[Math.floor(y) * carte.width + Math.floor(x)];
}

/** Bande de `longueur` m depuis (x; y) vers (dx; dy), large de deux `demi`. Axes de la carte. */
function couloir(
  x: number,
  y: number,
  dx: number,
  dy: number,
  longueur: number,
  demi: number,
): Boite {
  const [bx, by] = [x + dx * longueur, y + dy * longueur];
  const [lx, ly] = [Math.abs(dy) * demi, Math.abs(dx) * demi];
  return {
    x0: Math.min(x, bx) - lx,
    y0: Math.min(y, by) - ly,
    x1: Math.max(x, bx) + lx,
    y1: Math.max(y, by) + ly,
  };
}

type Debouche = readonly [x: number, y: number, dx: number, dy: number];

/**
 * Les deux bouts de chaque passage piéton d'une arête, tournés vers le trottoir, le refuge ou le
 * terre-plein où l'on arrive. Même lecture que le rendu (`CityGround.findCrossings`,
 * `src/rendu/lieu/bords-de-ville.ts`): un trajet assez long sur la chaussée, d'équerre à la rue.
 */
function debouches(
  [ax, ay, bx, by]: readonly [number, number, number, number],
  sol: (x: number, y: number) => string | undefined,
  chaussee: number,
): Debouche[] {
  const route = (x: number, y: number): boolean => sol(x, y) === 'route';
  const long = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(long / PAS);
  const [dx, dy] = Math.abs(bx - ax) >= Math.abs(by - ay) ? [1, 0] : [0, 1];
  const out: Debouche[] = [];
  let debut: number | null = null;
  for (let k = 0; k <= n; k++) {
    if (route(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n)) {
      debut ??= k;
      continue;
    }
    const de = debut;
    debut = null;
    if (de === null || de === 0 || ((k - de) / n) * long < chaussee) continue;
    const milieu = (de + k) / 2 / n;
    const [mx, my] = [ax + (bx - ax) * milieu, ay + (by - ay) * milieu];
    const jusqua = (ux: number, uy: number): number => {
      let d = 0;
      while (d < PORTEE && route(mx + ux * (d + PAS), my + uy * (d + PAS))) d += PAS;
      return d;
    };
    const [avant, apres] = [jusqua(-dx, -dy), jusqua(dx, dy)];
    if (avant + apres > jusqua(-dy, -dx) + jusqua(dy, dx)) continue;
    out.push(
      [mx - dx * avant, my - dy * avant, -dx, -dy],
      [mx + dx * apres, my + dy * apres, dx, dy],
    );
  }
  return out;
}

function zones(carte: CarteAbords, ctx: ContexteAbords): Zone[] {
  const { portes, fenetres, abords_dehors: abords } = ctx.donnees.regles;
  const longueur = CASE + portes.degagement;
  const out: Zone[] = [];
  for (const v of ctx.vitrages ?? [])
    out.push({
      regle: 'vitrine',
      dit: `devant une ouverture vitrée de « ${v.batiment} » (${fr(v.x)}; ${fr(v.y)}), dont l'appui est à ${fr(v.appui)} m`,
      boite: couloir(v.x, v.y, v.nx, v.ny, fenetres.profondeur, v.largeur / 2 - fenetres.marge),
      bas: v.appui,
      ...(v.peinte === true ? { peinte: true } : {}),
      ...(v.enseigne === undefined ? {} : { enseigne: v.enseigne }),
      ...(v.genre === undefined ? {} : { genre: v.genre }),
    });
  const sol = solDe(carte);
  const noeuds = carte.graph?.nodes ?? {};
  // Les pièces de l'annexe ont leurs arêtes à elles; elles ne traversent ni rue ni place.
  const aretes = (carte.graph?.edges ?? []).flatMap(({ a, b, kind }) => {
    const [p, q] = [noeuds[a], noeuds[b]];
    return p === undefined || q === undefined || kind === 'porte' || kind === 'interieur'
      ? []
      : [[p.x, p.y, q.x, q.y] as const];
  });
  if (ctx.passage !== undefined && carte.terrain?.legend.includes('trottoir') === true) {
    const demi = ctx.passage.largeur / 2 + abords.marge;
    for (const arete of aretes)
      for (const [x, y, dx, dy] of debouches(arete, sol, ctx.passage.chaussee))
        out.push({
          regle: 'debouche',
          dit: `au débouché du passage piéton (${fr(x)}; ${fr(y)})`,
          boite: couloir(x, y, dx, dy, longueur, demi),
          bas: abords.fleur,
        });
  }
  for (const [ax, ay, bx, by] of aretes) {
    const long = Math.hypot(bx - ax, by - ay);
    const n = Math.ceil(long / PAS);
    const at = (k: number): readonly [number, number] => [
      ax + ((bx - ax) * k) / n,
      ay + ((by - ay) * k) / n,
    ];
    const place = (k: number): boolean => sol(...at(k)) === 'place';
    for (let k = 1; k <= n; k++) {
      if (place(k) === place(k - 1)) continue;
      // Une chaussée ne débouche pas: seul ce qui se suit à pied a un axe à garder.
      if (sol(...at(place(k) ? k - 1 : k)) === 'route') continue;
      const vers = place(k) ? 1 : -1;
      const [x, y] = at(k);
      const [dx, dy] = [(vers * (bx - ax)) / long, (vers * (by - ay)) / long];
      out.push({
        regle: 'axe-de-chemin',
        dit: `dans l'axe du chemin qui entre sur la place en (${fr(x)}; ${fr(y)})`,
        boite: couloir(x, y, dx, dy, longueur, CASE / 2),
        bas: abords.fleur,
      });
    }
  }
  return out;
}

/** Ce qui est posé devant une vitrine, au débouché d'un passage ou dans l'axe d'un chemin. */
export function controlerAbords(carte: CarteAbords, ctx: ContexteAbords): DiagnosticArbre[] {
  const reglages = ctx.donnees.regles.abords_dehors;
  const aGarder = zones(carte, ctx).filter((z) => reglages[z.regle].active);
  const out = carte.objects.flatMap((o): DiagnosticArbre[] => {
    const fiche = ctx.fiches.get(o.type);
    if (fiche === undefined || !estAuSol(o, ctx.donnees)) return [];
    // La place prise au sol: celle du modèle, sans dépasser les cases de la fiche (la couronne d'un
    // arbre est au-dessus des têtes). Un modèle sans taille connue est tenu pour haut.
    const modele = ctx.tailles.get(fiche.model);
    const taille = {
      w: Math.min(modele?.w ?? Infinity, fiche.size.w),
      h: Math.min(modele?.h ?? Infinity, fiche.size.h),
    };
    const haut = modele?.haut ?? Infinity;
    const rotation = (((o.rotation % 4) + 4) % 4) as 0 | 1 | 2 | 3;
    const prise = boite(o.x, o.y, taille.w, taille.h, rotation);
    const pose = ctx.donnees.fiches.get(o.type)?.placement?.family;
    const marchand = pose !== undefined && reglages.devanture.commerce.includes(pose);
    const commerce = ctx.commerces?.get(o.id);
    const touchees = aGarder.filter((z) => haut > z.bas && chevauche(prise, z.boite));
    // À cheval sur deux ouvertures peintes, l'objet se juge une fois, devant celle qu'il masque le plus.
    const devanture = touchees
      .filter((z) => z.peinte === true)
      .sort((a, b) => aire(prise, b.boite) - aire(prise, a.boite))[0];
    // Un commerce sort son étal, sa terrasse et son ardoise devant sa vitrine, sous l'enseigne. Si le
    // plan dit de quel commerce est l'objet, sa famille ne l'excuse pas devant un autre.
    const chezLui =
      devanture?.enseigne !== undefined &&
      haut <= devanture.enseigne &&
      (commerce === undefined ? marchand : commerce === devanture.genre);
    const ailleurs = commerce === undefined ? '' : `, loin de son commerce (« ${commerce} »)`;
    return touchees
      .filter((z) => z.peinte !== true || (z === devanture && !chezLui))
      .map((z) => ({
        regle: z.regle,
        id: o.id,
        x: o.x,
        y: o.y,
        gravite: reglages[z.regle].gravite,
        raison: `(${o.type}${o.when === undefined ? '' : ', présent sous condition'}) ${z.dit}${z.enseigne !== undefined && haut > z.enseigne ? `, et coupe l’enseigne (à ${fr(z.enseigne)} m)` : ''}${z === devanture && commerce !== z.genre ? ailleurs : ''}`,
      }));
  });
  // Deux arêtes peuvent finir au même endroit: un cas ne se dit qu'une fois.
  const vus = new Set<string>();
  return out.filter((d) => {
    const cle = `${d.regle}|${d.id}|${d.raison}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
}
