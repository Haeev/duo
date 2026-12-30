/**
 * Les vitrines peintes des immeubles de ville, telles que le rendu les répartit. Une seule source:
 * `buildingsByTile` (`src/rendu/lieu/terrain-rendu.ts`), que la scène appelle aussi, chargé sous Node
 * par les crochets de `analyse/crochets.ts`. Rien n'est recopié ici, rien n'est écrit dans `donnees/`.
 */
import type { MapDef } from '../../src/donnees/schemas/lieu.ts';
import type { BuildingShape, buildingsByTile } from '../../src/rendu/lieu/terrain-rendu.ts';
import { installerCrochets } from '../analyse/crochets.ts';

type Quad = NonNullable<BuildingShape['facades']>[number];

export interface Travee {
  /** Genre du commerce, ou `baie` (grande baie d'un édifice ou d'une gare); `null`: la porte. */
  readonly genre: string | null;
  /** Milieu le long du pan, depuis (`x0`; `y0`), et largeur: une façade à porte a deux pas. */
  readonly milieu: number;
  readonly largeur: number;
}

/** Un pan de façade et ses travées, de gauche à droite vu de la rue (repère de la carte, m). */
export interface Pan {
  readonly batiment: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly nx: number;
  readonly ny: number;
  /** Hauteur du rez-de-chaussée. */
  readonly rez: number;
  /** Ce que le rendu y peint: des boutiques, ou les grandes baies d'un édifice ou d'une gare. */
  readonly sorte: 'commerce' | 'edifice' | 'gare';
  readonly travees: readonly Travee[];
}

export interface Devantures {
  readonly pans: readonly Pan[];
  /** Pied du bandeau de l'enseigne, en part de la hauteur du rez-de-chaussée. */
  readonly bandeau: number;
  /** Repères (tour, kiosque) que le rendu dessine sans travées. */
  readonly sansTravees: readonly { readonly batiment: string; readonly cote: string }[];
}

/** Les devantures d'une carte; aucune (et rien de chargé) si elle n'a pas d'immeuble de ville. */
export async function devanturesDeLaCarte(
  carte: Parameters<typeof buildingsByTile>[0],
): Promise<Devantures> {
  const ville = Object.values<NonNullable<MapDef['buildings']>[string]>(carte.buildings ?? {}).some(
    (b) => b.form !== undefined,
  );
  if (!ville) return { pans: [], bandeau: 1, sansTravees: [] };
  // Vite lit déjà le code du jeu dans les essais; sous Node, ce sont les crochets.
  if (process.env.VITEST === undefined) installerCrochets();
  // Importer les formes de ville les déclare au rendu des tuiles (`useCityForms`).
  await import('../../src/rendu/lieu/immeubles-ville.ts');
  const { buildingsByTile: ranger } = await import('../../src/rendu/lieu/terrain-rendu.ts');
  const { ENTRY_CODE, SHOP_KINDS } = await import('../../src/rendu/lieu/devantures.ts');
  const { SHOP_SIGN } = await import('../../src/rendu/lieu/reglages-immeubles.ts');
  // Comme le nuanceur des façades (`encre/matiere.ts`): dans un édifice, la travée de la porte est
  // son portail, les autres de grandes baies; ailleurs, chaque travée a son code.
  const travees = (f: Quad): Travee[] => {
    const longueur = Math.hypot(f.x1 - f.x0, f.z1 - f.z0);
    const nombre = f.bays?.length ?? Math.max(1, Math.round(longueur / f.bay));
    const suites = f.runs ?? [{ bays: nombre, bay: f.bay }];
    const largeurs = suites.flatMap((s) => Array.from({ length: s.bays }, () => s.bay));
    let bord = 0;
    return largeurs.map((largeur, i) => {
      const de = bord;
      bord += largeur;
      const code = f.bays?.[i] ?? ENTRY_CODE;
      const genre =
        f.bays === undefined
          ? f.door >= de && f.door < bord
            ? null
            : 'baie'
          : code === ENTRY_CODE
            ? null
            : (SHOP_KINDS[code - 1]?.id ?? null);
      return { genre, milieu: de + largeur / 2, largeur };
    });
  };
  const formes = [...ranger(carte).values()].flat();
  const sorteDe = (f: Quad): Pan['sorte'] | null =>
    f.bays !== undefined
      ? 'commerce'
      : f.station === true
        ? 'gare'
        : f.edifice === true
          ? 'edifice'
          : null;
  const pans = formes.flatMap(({ id, facades }) =>
    (facades ?? []).flatMap((f): Pan[] => {
      const sorte = sorteDe(f);
      return sorte === null
        ? []
        : [
            {
              ...{ batiment: id, x0: f.x0, y0: f.z0, x1: f.x1, y1: f.z1 },
              ...{ nx: f.nx, ny: f.nz, rez: f.ground, sorte, travees: travees(f) },
            },
          ];
    }),
  );
  const lus = new Set(pans.map((p) => p.batiment));
  const sansTravees = formes
    .filter(({ id, doorSide }) => doorSide !== null && !lus.has(id))
    .map(({ id }) => ({ batiment: id, cote: 'tous les côtés' }));
  return { pans, bandeau: SHOP_SIGN[0], sansTravees };
}
