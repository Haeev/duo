/**
 * L'atlas des façades peintes, côté moteur: la texture et ses uniformes. Le pinceau
 * (`facades-peintes.ts`, `devantures-peintes.ts`, `lettres-peintes.ts`) est un lot à part, embarqué,
 * chargé seulement quand un lieu a des immeubles de ville: il ne pèse pas sur le lot principal.
 */
import type { PaintedSign } from './terrain-rendu';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat } from 'three';
import type * as FacadePainter from './facades-peintes';
import { atlasRows, SHOP_KINDS } from './devantures';
import { CITY_SETTINGS, FACADE_ORDER } from './reglages-immeubles';

type Painter = typeof FacadePainter;

let painter: Painter | null = null;
let loading: Promise<void> | null = null;

/** Charge le pinceau (une fois); la même promesse ensuite. */
export function loadFacadePainter(): Promise<void> {
  loading ??= import('./facades-peintes').then((m) => {
    painter = m;
  });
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
    void loadFacadePainter().then(() => {
      if (!freed && painter !== null) paint(painter);
    });
  }
  return texture;
}

/** Uniformes de l'atlas pour le nuanceur: colonnes, rangées, marge d'une case, part allumée. */
export function facadeAtlasUniform(): [number, number, number, number] {
  return [
    FACADE_ORDER.length,
    atlasRows(SHOP_KINDS.length),
    1.5 / CITY_SETTINGS.atlas.cell,
    CITY_SETTINGS.litShare,
  ];
}
