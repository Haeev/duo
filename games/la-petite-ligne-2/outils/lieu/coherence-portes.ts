/**
 * Les portes des bâtiments dégagées, au dehors (demande du client du 2026-12-30: « des éléments
 * sont devant des portes »). La règle du dedans, tournée vers la rue: rien de posé au sol sur la
 * case d'arrivée d'une porte, ni dans la bande devant elle (`portes.degagement` de
 * `donnees-src/pose/regles.json`), dans le sens où la porte regarde. Mobilier, décor, arbre,
 * ressource, objet d'histoire ou de fête: tout ce que porte la carte, quelle que soit sa condition.
 *
 * GRAVITÉ: une alerte pour l'instant, parce que les trois lieux ont encore des cas. Elle passera en
 * erreur quand les trois relevés seront à zéro (`docs/jeux/jeu-1/refonte/portes-degagees.md`): c'est
 * `portes_dehors.gravite` de `regles.json`, rien à changer ici.
 *
 * Ce qui ne se juge pas: un objet que la fiche de son meuble accroche au mur (`placement.support`:
 * `wall`, de la fiche ou de sa famille), au plafond ou à plat au sol (`rug`), et ce qui est posé
 * sur un autre meuble (`on`: son porteur est jugé). Un cas voulu s'accepte par une exception
 * écrite, avec sa raison, dans `dehors/exceptions.json` du lieu.
 *
 * Les portes peintes des immeubles de ville (`travees.ts`) se jugent comme celle du plan. Limites:
 * ni les « porte-service » des fiches de bâtiment, ni la porte vitrée d'une boutique, dans sa vitrine.
 *
 * Module pur: ni fichier ni horloge.
 */
import type { CarteArbres, DiagnosticArbre } from '../coherence.ts';
import { bande, boite, chevauche, type Boite } from './coherence.ts';
import { facadeEtPlace } from './composer.ts';
import { resoudrePose, type DonneesPose } from './pose.ts';

export const REGLE_PORTE = 'porte-batiment';

/** Largeur d'une porte dont la fiche ne dit rien (m): une case, comme au dedans. */
const UNE_CASE = 1;
/** Façades dans l'ordre des quarts de tour: 0 sud, 1 est, 2 nord, 3 ouest. */
const FACADES = ['sud', 'est', 'nord', 'ouest'] as const;
/** Appuis d'un meuble qui ne tient pas debout sur le sol. */
const HORS_SOL: readonly string[] = ['wall', 'ceiling', 'rug', 'surface'];

function fr(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Une porte que le rendu peint sur la façade d'un immeuble de ville: son milieu, sa largeur (m). */
export interface PortePeinte {
  readonly batiment: string;
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

function estPoint(porte: unknown): porte is Point {
  return (
    typeof porte === 'object' &&
    porte !== null &&
    'x' in porte &&
    'y' in porte &&
    typeof porte.x === 'number' &&
    typeof porte.y === 'number'
  );
}

/**
 * La case où l'on arrive par une porte, élargie à la porte dessinée (centrée sur son point, qui
 * peut tomber entre deux cases), puis la bande à garder libre devant.
 */
function seuilDehors(
  rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  porte: Point,
  largeur: number,
  degagement: number,
): { arrivee: Boite; devant: Boite } {
  const { facade } = facadeEtPlace([rect.x, rect.y, rect.w, rect.h], [porte.x, porte.y]);
  const sens = Math.max(0, FACADES.indexOf(facade as (typeof FACADES)[number])) as 0 | 1 | 2 | 3;
  const le = sens % 2 === 0 ? porte.x : porte.y;
  const de = Math.min(Math.floor(le), le - largeur / 2);
  const a = Math.max(Math.floor(le) + 1, le + largeur / 2);
  const nu: Boite =
    sens % 2 === 0
      ? { x0: de, y0: porte.y, x1: a, y1: porte.y }
      : { x0: porte.x, y0: de, x1: porte.x, y1: a };
  const arrivee = bande(nu, sens, 1);
  return { arrivee, devant: bande(arrivee, sens, degagement) };
}

/** L'objet tient-il au sol ? Ni au mur, ni au plafond, ni posé sur un autre meuble. */
export function estAuSol(o: CarteArbres['objects'][number], donnees: DonneesPose): boolean {
  const fiche = donnees.fiches.get(o.type);
  return (
    fiche !== undefined &&
    typeof o.on !== 'string' &&
    !HORS_SOL.includes(resoudrePose(fiche, donnees.familles).appui)
  );
}

/**
 * Les objets posés devant la porte d'un bâtiment. `largeurs`: la largeur des portes plus larges
 * qu'une case, par bâtiment (`porte.largeur` de sa fiche). `peintes`: les portes d'immeuble que le
 * rendu peint en plus de celle du plan (`travees.ts`).
 */
export function controlerPortes(
  carte: CarteArbres,
  donnees: DonneesPose,
  largeurs: ReadonlyMap<string, number> = new Map(),
  peintes: readonly PortePeinte[] = [],
): DiagnosticArbre[] {
  const { portes, portes_dehors: reglage } = donnees.regles;
  if (!reglage.active) return [];
  const auSol = carte.objects.flatMap((o) => {
    const fiche = donnees.fiches.get(o.type);
    if (fiche === undefined || !estAuSol(o, donnees)) return [];
    const rotation = (((o.rotation % 4) + 4) % 4) as 0 | 1 | 2 | 3;
    return [{ o, emprise: boite(o.x, o.y, fiche.w, fiche.h, rotation) }];
  });
  return Object.entries(carte.buildings ?? {}).flatMap(([id, { rect, door }]) => {
    const siennes = peintes.filter((p) => p.batiment === id);
    // La porte du plan est peinte elle aussi: une seule porte, à la plus grande des deux largeurs.
    const memes = siennes.filter(
      (p) => estPoint(door) && Math.hypot(p.x - door.x, p.y - door.y) < p.largeur / 2,
    );
    const autres = siennes.filter((p) => !memes.includes(p));
    const largeur = Math.max(largeurs.get(id) ?? UNE_CASE, ...memes.map((p) => p.largeur));
    return [
      ...(estPoint(door) ? [{ x: door.x, y: door.y, largeur, dit: 'sa porte' }] : []),
      ...autres.map((p) => ({ x: p.x, y: p.y, largeur: p.largeur, dit: 'sa porte peinte' })),
    ].flatMap((porte) => devantPorte(id, rect, porte));
  });

  function devantPorte(
    id: string,
    rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
    porte: Point & { readonly largeur: number; readonly dit: string },
  ): DiagnosticArbre[] {
    const { arrivee, devant } = seuilDehors(rect, porte, porte.largeur, portes.degagement);
    return auSol.flatMap(({ o, emprise }): DiagnosticArbre[] => {
      const surSeuil = chevauche(emprise, arrivee);
      if (!surSeuil && !chevauche(emprise, devant)) return [];
      const condition = o.when === undefined ? '' : ', présent sous condition';
      const distance = fr(Math.hypot(o.x - porte.x, o.y - porte.y));
      return [
        {
          regle: REGLE_PORTE,
          id: o.id,
          x: o.x,
          y: o.y,
          gravite: reglage.gravite,
          raison: `(${o.type}${condition}) ${surSeuil ? 'sur le seuil' : 'devant la porte'} de « ${id} », à ${distance} m de ${porte.dit} (${fr(porte.x)}; ${fr(porte.y)})`,
        },
      ];
    });
  }
}
