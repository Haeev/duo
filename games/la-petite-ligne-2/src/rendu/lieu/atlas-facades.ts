/**
 * L'atlas des façades peintes, côté moteur: la texture et ses uniformes. Le pinceau
 * (`facades-peintes.ts`, `devantures-peintes.ts`, `lettres-peintes.ts`) est un lot à part, embarqué,
 * chargé seulement quand un lieu a des immeubles de ville: il ne pèse pas sur le lot principal.
 */
import type { PaintedSign } from './terrain-rendu';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, Vector4 } from 'three';
import type * as FacadePainter from './facades-peintes';
import { CITY_SETTINGS, FACADE_ORDER, FACADE_ROW_COUNT } from './reglages-immeubles';

type Painter = typeof FacadePainter;

/** Pour le nuanceur: colonnes, rangées (connues avec le pinceau), marge d'une case, part allumée. */
export const ATLAS_UNIFORM = new Vector4(
  FACADE_ORDER.length,
  FACADE_ROW_COUNT,
  1.5 / CITY_SETTINGS.atlas.cell,
  CITY_SETTINGS.litShare,
);

let painter: Painter | null = null;
let loading: Promise<void> | null = null;

/** Charge le code de ville (pinceau et formes des immeubles), une fois; la même promesse ensuite. */
export function loadCityCode(): Promise<void> {
  loading ??= Promise.all([import('./facades-peintes'), import('./immeubles-ville')]).then(
    ([m]) => {
      painter = m;
      ATLAS_UNIFORM.y = m.ATLAS_ROWS;
    },
  );
  return loading;
}

/**
 * La texture de l'atlas, filtrée et mipmappée; l'appelant la libère. Peinte tout de suite si le
 * pinceau est là (le jeu l'attend avant le premier lieu); sinon un mur uni, repeint à son arrivée.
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
