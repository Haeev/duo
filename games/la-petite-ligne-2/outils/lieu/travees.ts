/**
 * Les vitrines peintes des immeubles de ville, telles que le rendu les répartit. Une seule source:
 * `buildingsByTile` (`src/rendu/lieu/terrain-rendu.ts`), que la scène appelle aussi, chargé sous Node
 * par les crochets de `analyse/crochets.ts`. Rien n'est recopié ici, rien n'est écrit dans `donnees/`.
 */
import type { MapDef } from '../../src/donnees/schemas/lieu.ts';
import type { buildingsByTile } from '../../src/rendu/lieu/terrain-rendu.ts';
import { installerCrochets } from '../analyse/crochets.ts';

export interface Travee {
  /** Genre du commerce; `null`: la porte de l'immeuble. */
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
  readonly travees: readonly Travee[];
}

export interface Devantures {
  readonly pans: readonly Pan[];
  /** Pied du bandeau de l'enseigne, en part de la hauteur du rez-de-chaussée. */
  readonly bandeau: number;
  /** Façades d'immeubles et de repères (tour, kiosque) que le rendu dessine sans travées de commerce. */
  readonly sansTravees: readonly { readonly batiment: string; readonly cote: string }[];
}

function coteDe(nx: number, ny: number): string {
  return ny > 0.5 ? 'sud' : ny < -0.5 ? 'nord' : nx > 0.5 ? 'est' : 'ouest';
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
  const travees = (
    codes: readonly number[],
    suites: readonly { readonly bays: number; readonly bay: number }[] | undefined,
    pas: number,
  ): Travee[] => {
    const largeurs = suites?.flatMap((s) => Array.from({ length: s.bays }, () => s.bay));
    let bord = 0;
    return codes.map((code, i) => {
      const largeur = largeurs?.[i] ?? pas;
      bord += largeur;
      const genre = code === ENTRY_CODE ? null : (SHOP_KINDS[code - 1]?.id ?? null);
      return { genre, milieu: bord - largeur / 2, largeur };
    });
  };
  const formes = [...ranger(carte).values()].flat();
  const sansTravees = formes.flatMap(({ id, facades, doorSide }) => {
    if (doorSide === null) return [];
    const muettes = (facades ?? []).filter((f) => f.edifice === true);
    const cotes = new Set(muettes.map((f) => coteDe(f.nx, f.nz)));
    if (cotes.size === 0 && !(facades ?? []).some((f) => f.bays !== undefined))
      return [{ batiment: id, cote: 'tous les côtés' }];
    return [...cotes].map((cote) => ({ batiment: id, cote }));
  });
  const pans = formes.flatMap(({ id, facades }) =>
    (facades ?? []).flatMap((f): Pan[] =>
      f.bays === undefined
        ? []
        : [
            {
              batiment: id,
              x0: f.x0,
              y0: f.z0,
              x1: f.x1,
              y1: f.z1,
              nx: f.nx,
              ny: f.nz,
              rez: f.ground,
              travees: travees(f.bays, f.runs, f.bay),
            },
          ],
    ),
  );
  return { pans, bandeau: SHOP_SIGN[0], sansTravees };
}
