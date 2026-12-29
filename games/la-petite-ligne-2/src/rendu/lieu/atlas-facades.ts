/**
 * L'atlas des façades peintes, côté moteur: la texture et ses uniformes. Le pinceau
 * (`facades-peintes.ts`, `devantures-peintes.ts`, `lettres-peintes.ts`) est un lot à part, embarqué,
 * chargé seulement quand un lieu a des immeubles de ville: il ne pèse pas sur le lot principal.
 */
import type { PaintedSign } from './terrain-rendu';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, Vector4 } from 'three';
import type { MapDef } from '../../donnees/schemas/lieu';
import type * as FacadePainter from './facades-peintes';
import { CITY_SETTINGS, FACADE_ORDER, FACADE_ROW_COUNT } from './reglages-immeubles';

type Painter = typeof FacadePainter;

/** Pour le nuanceur: colonnes, rangées (connues avec le pinceau), marge d'une case, part allumée. */
export const ATLAS_UNIFORM = new Vector4(
  FACADE_ORDER.length,
  FACADE_ROW_COUNT,
  1.5 / CITY_SETTINGS.atlas.cell,
  0,
);

/** Part des fenêtres de ville allumées à cette heure (`CITY_SETTINGS.litHours`). */
export function litWindows(minutes: number): number {
  let from: readonly [number, number] = CITY_SETTINGS.litHours[0];
  for (const to of CITY_SETTINGS.litHours) {
    if (minutes < to[0])
      return from[1] + ((to[1] - from[1]) * (minutes - from[0])) / (to[0] - from[0]);
    from = to;
  }
  return from[1];
}

let painter: Painter | null = null;
let loading: Promise<void> | null = null;
let settled = false;

/**
 * Charge le code de ville (pinceau et formes des immeubles), une fois; la même promesse ensuite.
 * Illisible, la partie continue: les immeubles restent en volumes provisoires.
 */
export function loadCityCode(): Promise<void> {
  loading ??= Promise.all([import('./facades-peintes'), import('./immeubles-ville')]).then(
    ([m]) => {
      painter = m;
      ATLAS_UNIFORM.y = m.ATLAS_ROWS;
      settled = true;
    },
    (error: unknown) => {
      settled = true;
      // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
      console.error(`Code de ville illisible: ${String(error)}`);
    },
  );
  return loading;
}

/**
 * Ce lieu peut-il se construire ? Oui s'il n'a aucun immeuble de ville, ou si leur code est là;
 * sinon la lecture part. Sans elle, la première vue serait un mur uni.
 */
export function cityCodeReady(map: Pick<MapDef, 'buildings'> | undefined): boolean {
  if (settled || !Object.values(map?.buildings ?? {}).some((b) => b.form !== undefined))
    return true;
  void loadCityCode();
  return false;
}

/**
 * La texture de l'atlas, filtrée et mipmappée; l'appelant la libère. Peinte tout de suite si le
 * pinceau est là (le moteur l'attend avant un lieu à immeubles); sinon un mur uni, repeint à son arrivée.
 */
export function createFacadeAtlas(signs: readonly PaintedSign[] = []): DataTexture {
  const texture = new DataTexture(new Uint8Array([216, 205, 180, 0]), 1, 1, RGBAFormat);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  let freed = false;
  texture.addEventListener('dispose', () => {
    freed = !painting;
  });
  let painting = false;
  const paint = (m: Painter): void => {
    // La taille change: la mémoire graphique de l'ancienne image se libère avant la nouvelle.
    painting = true;
    texture.dispose();
    painting = false;
    texture.image = m.paintFacadeAtlas(signs);
    texture.needsUpdate = true;
  };
  if (painter !== null) paint(painter);
  else {
    texture.needsUpdate = true;
    void loadCityCode().then(() => {
      if (!freed && painter !== null) paint(painter);
    });
  }
  return texture;
}
