/**
 * Gabarits de ville du plan (ADR 0027) vers le champ `form` de la carte. Un bâtiment de
 * `dehors/batiments.json` dont le gabarit a `"base": "immeuble"`, des `niveaux` et une `corniche`
 * devient un immeuble à façades peintes; sans eux, il garde le volume provisoire d'une maison.
 * Champs facultatifs: `toit` (`deux-pans` par défaut, `zinc`, `terrasse`), `facades` (variantes,
 * toutes par défaut), `rdc` (`commerces` par défaut, `edifice`, `gare`) et `enseigne` (nom peint au
 * fronton d'une gare, en majuscules), et `commerces` (genres de boutique du rez-de-chaussée, dans
 * l'ordre des travées marchandes; un genre est un fichier de `src/rendu/lieu/devantures/`, gabarit
 * `donnees-src/_gabarits/devanture.jsonc`), `cour` (côtés qui donnent sur une cour: pas de boutique).
 * Gabarit commenté:
 * `donnees-src/_gabarits/immeuble.jsonc`.
 *
 * Les repères `tour`, `kiosque` et `quai` se déclarent de la même façon (`"base": "tour"`), avec
 * une `hauteur` facultative (m; la tour accepte aussi `corniche`, écrit par les premiers plans).
 * Gabarit commenté: `donnees-src/_gabarits/repere.jsonc`.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import {
  CITY_CORNICE,
  CITY_LEVELS,
  FACADE_STYLES,
  type FacadeStyle,
  GROUND_STYLES,
  type GroundStyle,
  LANDMARK_HEIGHTS,
  LANDMARK_KINDS,
  type LandmarkKind,
  ROOF_STYLES,
  type RoofStyle,
  SHOP_LIST_MAX,
  SIGN_TEXT,
  YARD_SIDES,
} from '../../src/donnees/schemas/immeubles.ts';

/** Ce que la carte reçoit pour un immeuble (`CityFormSchema` de `src/donnees/schemas/lieu.ts`). */
export interface FormeImmeuble {
  readonly levels: number;
  readonly cornice: number;
  readonly roof: RoofStyle;
  readonly facades: readonly FacadeStyle[];
  readonly ground?: GroundStyle;
  readonly sign?: string;
  readonly shops?: readonly string[];
  readonly yard?: readonly (typeof YARD_SIDES)[number][];
}

/** Ce que la carte reçoit pour un repère (`LandmarkFormSchema`). */
export interface FormeRepere {
  readonly kind: LandmarkKind;
  readonly height: number;
}

export type FormeVille = FormeImmeuble | FormeRepere;

/** Les côtés du plan, dans l'ordre de `YARD_SIDES`. */
const COTES = ['nord', 'est', 'sud', 'ouest'] as const;

const DEVANTURES = path.join(import.meta.dirname, '../../src/rendu/lieu/devantures');

/** Genres de commerce livrés: un fichier chacun. */
export function genresDeCommerce(dossier: string = DEVANTURES): string[] {
  return readdirSync(dossier)
    .filter((nom) => nom.endsWith('.json'))
    .map((nom) => path.basename(nom, '.json'))
    .sort();
}

const ROOF_DEFAUT: RoofStyle = 'deux-pans';

const estToit = (x: unknown): x is RoofStyle => (ROOF_STYLES as readonly unknown[]).includes(x);
const estFacade = (x: unknown): x is FacadeStyle =>
  (FACADE_STYLES as readonly unknown[]).includes(x);
const estRdc = (x: unknown): x is GroundStyle => (GROUND_STYLES as readonly unknown[]).includes(x);
const estRepere = (x: unknown): x is LandmarkKind =>
  (LANDMARK_KINDS as readonly unknown[]).includes(x);

/** Le gabarit décrit-il un immeuble de ville ? */
function immeuble(gabarit: Readonly<Record<string, unknown>>): boolean {
  return gabarit.base === 'immeuble' && gabarit.niveaux !== undefined;
}

/** Hauteur déclarée d'un repère: `hauteur`, ou `corniche` pour une tour; `undefined`: le défaut. */
function hauteurRepere(gabarit: Readonly<Record<string, unknown>>): unknown {
  if (gabarit.hauteur !== undefined) return gabarit.hauteur;
  return gabarit.base === 'tour' ? gabarit.corniche : undefined;
}

/** Fautes du gabarit d'un immeuble ou d'un repère (aucune pour un autre bâtiment). */
export function fautesImmeuble(
  gabarit: Readonly<Record<string, unknown>>,
  genres: () => readonly string[] = genresDeCommerce,
): string[] {
  if (estRepere(gabarit.base)) {
    const borne = LANDMARK_HEIGHTS[gabarit.base];
    const hauteur = hauteurRepere(gabarit);
    if (
      hauteur !== undefined &&
      (typeof hauteur !== 'number' || hauteur < borne.min || hauteur > borne.max)
    )
      return [
        `« hauteur » (m) d'un repère « ${gabarit.base} »: un nombre de ${String(borne.min)} à ${String(borne.max)}`,
      ];
    return [];
  }
  if (!immeuble(gabarit)) return [];
  const fautes: string[] = [];
  const { niveaux, corniche, toit, facades, rdc, enseigne, commerces, cour } = gabarit;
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
  if (rdc !== undefined && !estRdc(rdc))
    fautes.push(`« rdc » inconnu: ${JSON.stringify(rdc)} (${GROUND_STYLES.join(', ')})`);
  if (enseigne !== undefined && (typeof enseigne !== 'string' || !SIGN_TEXT.pattern.test(enseigne)))
    fautes.push(
      `« enseigne »: ${String(SIGN_TEXT.max)} lettres au plus, en majuscules (le nom peint au fronton d'une gare)`,
    );
  if (enseigne !== undefined && rdc !== 'gare')
    fautes.push('« enseigne »: seulement avec « rdc »: « gare » (le fronton est celui de la gare)');
  if (
    cour !== undefined &&
    (!Array.isArray(cour) ||
      cour.length === 0 ||
      !cour.every((c) => (COTES as readonly unknown[]).includes(c)))
  )
    fautes.push(`« cour »: les côtés qui donnent sur une cour (${COTES.join(', ')})`);
  if (commerces !== undefined) {
    if (rdc === 'edifice' || rdc === 'gare')
      fautes.push('« commerces »: seulement avec « rdc »: « commerces » (le défaut)');
    if (
      !Array.isArray(commerces) ||
      commerces.length === 0 ||
      commerces.length > SHOP_LIST_MAX ||
      !commerces.every((c) => typeof c === 'string')
    )
      fautes.push(`« commerces »: une liste de 1 à ${String(SHOP_LIST_MAX)} genres`);
    else {
      const connus = genres();
      for (const genre of commerces)
        if (!connus.includes(genre))
          fautes.push(`« commerces »: genre inconnu « ${genre} » (${connus.join(', ')})`);
    }
  }
  return fautes;
}

/**
 * La forme de la carte d'un gabarit de repère valide (`null`: pas un repère, ou fautif). Un quai
 * ne devient repère que s'il dit sa `hauteur`: sans elle, il reste la plate-forme basse des quais
 * de village (le quai de la halte d'Aubrune, `porte: null`), que rien ne doit changer.
 */
export function formeRepere(gabarit: Readonly<Record<string, unknown>>): FormeRepere | null {
  if (!estRepere(gabarit.base) || fautesImmeuble(gabarit).length > 0) return null;
  const hauteur = hauteurRepere(gabarit);
  if (gabarit.base === 'quai' && hauteur === undefined) return null;
  return {
    kind: gabarit.base,
    height: typeof hauteur === 'number' ? hauteur : LANDMARK_HEIGHTS[gabarit.base].defaut,
  };
}

/**
 * La forme de la carte d'un gabarit d'immeuble valide (`null`: pas un immeuble, ou fautif), et
 * la note à afficher quand les niveaux déclarés dépassent ce que le gabarit dessine.
 */
export function formeVille(
  gabarit: Readonly<Record<string, unknown>>,
): { readonly forme: FormeImmeuble; readonly plafond: string | null } | null {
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
      // Le défaut (`commerces`) ne s'écrit pas dans la carte.
      ...(gabarit.rdc === 'edifice' || gabarit.rdc === 'gare' ? { ground: gabarit.rdc } : {}),
      ...(typeof gabarit.enseigne === 'string' ? { sign: gabarit.enseigne } : {}),
      ...(Array.isArray(gabarit.commerces)
        ? { shops: gabarit.commerces.filter((c): c is string => typeof c === 'string') }
        : {}),
      ...(Array.isArray(gabarit.cour)
        ? { yard: YARD_SIDES.filter((_, i) => (gabarit.cour as unknown[]).includes(COTES[i])) }
        : {}),
    },
    plafond:
      levels < niveaux
        ? `${String(niveaux)} niveaux déclarés, ${String(levels)} dessinés (corniche gardée)`
        : null,
  };
}
