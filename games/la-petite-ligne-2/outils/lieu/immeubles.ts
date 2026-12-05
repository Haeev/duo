/**
 * Gabarit d'immeuble de ville du plan (ADR 0027) vers le champ `form` de la carte. Un bâtiment de
 * `dehors/batiments.json` dont le gabarit a `"base": "immeuble"`, des `niveaux` et une `corniche`
 * devient un immeuble à façades peintes; sans eux, il garde le volume provisoire d'une maison.
 * Champs facultatifs: `toit` (`deux-pans` par défaut, `zinc`, `terrasse`) et `facades` (variantes,
 * toutes par défaut). Gabarit commenté: `donnees-src/_gabarits/immeuble.jsonc`.
 */
import {
  CITY_CORNICE,
  CITY_LEVELS,
  FACADE_STYLES,
  type FacadeStyle,
  ROOF_STYLES,
  type RoofStyle,
} from '../../src/donnees/schemas/immeubles.ts';

/** Ce que la carte reçoit (`BuildingFormSchema` de `src/donnees/schemas/lieu.ts`). */
export interface FormeVille {
  readonly levels: number;
  readonly cornice: number;
  readonly roof: RoofStyle;
  readonly facades: readonly FacadeStyle[];
}

const ROOF_DEFAUT: RoofStyle = 'deux-pans';

const estToit = (x: unknown): x is RoofStyle => (ROOF_STYLES as readonly unknown[]).includes(x);
const estFacade = (x: unknown): x is FacadeStyle =>
  (FACADE_STYLES as readonly unknown[]).includes(x);

/** Le gabarit décrit-il un immeuble de ville ? */
function immeuble(gabarit: Readonly<Record<string, unknown>>): boolean {
  return gabarit.base === 'immeuble' && gabarit.niveaux !== undefined;
}

/** Fautes du gabarit d'un immeuble (aucune pour un autre bâtiment). */
export function fautesImmeuble(gabarit: Readonly<Record<string, unknown>>): string[] {
  if (!immeuble(gabarit)) return [];
  const fautes: string[] = [];
  const { niveaux, corniche, toit, facades } = gabarit;
  if (typeof niveaux !== 'number' || !Number.isInteger(niveaux) || niveaux < CITY_LEVELS.min)
    fautes.push(`« niveaux » doit être un entier d'au moins ${String(CITY_LEVELS.min)}`);
  if (typeof corniche !== 'number' || corniche < CITY_CORNICE.min || corniche > CITY_CORNICE.max)
    fautes.push(
      `« corniche » (m) doit être un nombre de ${String(CITY_CORNICE.min)} à ${String(CITY_CORNICE.max)}`,
    );
  if (toit !== undefined && !estToit(toit))
    fautes.push(`« toit » inconnu: ${JSON.stringify(toit)} (${ROOF_STYLES.join(', ')})`);
  if (
    facades !== undefined &&
    (!Array.isArray(facades) ||
      facades.length === 0 ||
      facades.length > 4 ||
      !facades.every(estFacade))
  )
    fautes.push(`« facades »: une à quatre variantes parmi ${FACADE_STYLES.join(', ')}`);
  return fautes;
}

/**
 * La forme de la carte d'un gabarit d'immeuble valide (`null`: pas un immeuble de ville), et la
 * note à afficher quand les niveaux déclarés dépassent ce que le gabarit dessine.
 */
export function formeVille(
  gabarit: Readonly<Record<string, unknown>>,
): { readonly forme: FormeVille; readonly plafond: string | null } | null {
  if (!immeuble(gabarit) || fautesImmeuble(gabarit).length > 0) return null;
  const niveaux = Number(gabarit.niveaux);
  const levels = Math.min(CITY_LEVELS.max, niveaux);
  const facades = Array.isArray(gabarit.facades) ? gabarit.facades.filter(estFacade) : [];
  return {
    forme: {
      levels,
      cornice: Number(gabarit.corniche),
      roof: estToit(gabarit.toit) ? gabarit.toit : ROOF_DEFAUT,
      facades: facades.length > 0 ? facades : [...FACADE_STYLES],
    },
    plafond:
      levels < niveaux
        ? `${String(niveaux)} niveaux déclarés, ${String(levels)} dessinés (corniche gardée)`
        : null,
  };
}
