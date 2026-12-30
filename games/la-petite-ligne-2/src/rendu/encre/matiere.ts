/**
 * Rendu encré: le matériau partagé et la lumière qu'il porte (ADR 0023). Aucun matériau standard
 * de Three.js: pas d'éclairage physique, pas de brillance. Tout se calcule en couleurs d'écran
 * (sRGB): un aplat ressort tel qu'il est écrit, multiplié par un des trois tons de la lumière.
 *
 * Un seul nuanceur de volumes pour le sol, le décor, le semis instancié, la végétation et les
 * personnages (variantes `CHARACTER` et `ATLAS`, squelette et morphoses compris). Il écrit deux
 * sorties: la couleur, et l'image du contour (morceau, normale, pièce et profondeur rangés dans
 * deux nombres, `AUX_PACKING` de `contour.ts`) que la passe de contour lit ensuite pour tracer le
 * trait.
 *
 * Ce que le nuanceur attend d'une géométrie: `position`, `normal`, une couleur de sommet
 * (`color`, linéaire, comme partout dans le moteur) et, s'il existe, `aInk` (x couche de traits,
 * y code de pièce, z nature, w code de morceau; voir `couches.ts` et `conversion.ts`). Sans
 * `aInk`, la pièce est rangée d'après sa place et la taille de son instance: une forme unité
 * instanciée n'a rien à déclarer.
 */
import {
  Color,
  CustomBlending,
  type DataArrayTexture,
  DoubleSide,
  DstAlphaFactor,
  DstColorFactor,
  GLSL3,
  type IUniform,
  Matrix4,
  ShaderMaterial,
  type ShaderMaterialParameters,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
} from 'three';
import type { Ambiance, Surfaces } from './ambiances';
import { AUX_GLSL } from './contour';
import { GROUND_SHIFT_SPAN } from '../lieu/reglages-lisieres';
import { SHOP_LIMITS } from '../lieu/codes-de-travee';
import {
  CITY_SETTINGS,
  EDIFICE_SHIFT,
  HOUSE_SHIFT,
  NEVER_LIT,
  FACADE_ORDER,
  FACADE_ROWS,
  FACADE_ROW_COUNT,
  LANDMARK_SETTINGS,
  PAINTED_KIND,
  SHOP_SETTINGS,
  SHOP_SIGN,
  STATION_SHIFT,
} from '../lieu/reglages-immeubles';
import { RELIEF_SETTINGS } from '../lieu/reglages-relief';
import { TILE_SETTINGS } from '../lieu/reglages-tuiles';
import {
  fireBeat,
  hex,
  KEEP_INK,
  KIND,
  LAYER,
  type LayerName,
  PAVING_PIECE,
  type Rgb,
  SLEEK_PART,
  TILE_METRES,
} from './couches';
import { INK_SETTINGS } from './reglages';
import { CROWD_POSE_GLSL, CROWD_TINT_GLSL } from '../foule/nuanceur';

/**
 * Bornes du nuanceur: lampes et fenêtres éclairées prises en compte à la fois, les plus proches
 * du point visé (`INK_SETTINGS.lights.reach`). Au-delà, une lampe garde son verre allumé mais ne
 * pose plus de flaque.
 */
export const MAX_LAMPS = 6;
export const MAX_WINDOWS = 8;

/** État de lumière propre d'un objet (`userData.inkInner` d'un maillage), lu à chaque dessin. */
export const INK_INNER = 'inkInner';

/**
 * Foyer d'un bâtiment (`userData.inkHearth` de son maillage, un `InkHearth`): part de 0 à 1 de la
 * lueur de ses faces `braise`, lue à chaque dessin comme `inkInner`.
 */
export const INK_HEARTH = 'inkHearth';
export interface InkHearth {
  value: number;
  /**
   * Sa baie (repère du lieu): milieu sur le nu extérieur du mur, demi-largeur et appui.
   * Connue, le nuanceur peint derrière elle l'atelier et le foyer (`hearthRoom`); absente, le fond
   * rougeoie en dégradé.
   */
  bay?: { x: number; z: number; halfWidth: number; sill: number; height?: number };
}

/**
 * `userData` d'un maillage que la saison ne touche pas (ni teinte, ni neige): une culture, dont
 * la couleur dit l'état de pousse (c'est du jeu, pas du décor).
 */
export const INK_SEASONLESS = 'inkSeasonless';

/**
 * `userData` d'une pièce mobile: hauteur de son pivot au-dessus du pied de son modèle (m). Sans
 * elle, le liseré noir du pied se tracerait autour du pivot: un collier au cou d'une vache.
 */
export const INK_RISE = 'inkRise';

/**
 * Lumière propre d'un objet: x mode (0 celle de l'ambiance, 1 part de la lueur des vitres de
 * l'ambiance, 2 part absolue: une lampe), y part du rez-de-chaussée, z part de l'étage, w hauteur
 * (m, monde) où l'étage commence. Mode 3 (`INNER_SCALED`): l'ambiance, multipliée par une part
 * propre: y pour les verres (globes des appliques d'une pièce éteinte, revue n° 5, N9), w pour les
 * braises et les langues de feu (foyer couvert); les vitres gardent la lueur de l'ambiance.
 */
export type InkInner = Vector4;

/** Mode 3 de `InkInner`: la lumière de l'ambiance, multipliée par des parts propres. */
export const INNER_SCALED = 3;

export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  /** La lampe peut porter l'ombre locale (une seule à la fois, la plus proche du joueur). */
  readonly shadow: boolean;
  /** Couleur ajoutée dans sa flaque, à la place de la teinte des lampes de l'ambiance. */
  readonly color?: Rgb;
  /** Lampe d'un véhicule (rame, train): elle ne prend une place de lumière qu'après celles de la rue. */
  readonly vehicle?: true;
  /** Force propre (1 par défaut). */
  readonly gain?: number;
  /**
   * Lampe du dehors: son rang d'allumage de 0 à 1 (elle s'allume à la tombée du jour, les
   * premières d'abord, `INK_SETTINGS.lamps`). Absent: allumée dès que l'ambiance a des lampes.
   */
  readonly phase?: number;
  /** Bâtiment qui la porte (lanterne de porte): elle suit son éclairage (`share`). */
  readonly follows?: string;
  /** Part d'allumage imposée de 0 à 1 (le bâtiment qui la porte); absente: 1. */
  share?: number;
  /** Verre de son modèle: le rendu y écrit son état à chaque image. */
  readonly glass?: InkInner;
  /**
   * Lampe tirée des braises du modèle (`emberLamp`): son verre (mode `INNER_SCALED`) ne porte que
   * la part de la braise, `burn`.
   */
  readonly embers?: boolean;
  /** Part de la braise du modèle (foyer couvert du bâtiment, `roomHearth`); absente: 1. */
  burn?: number;
  /**
   * Lampe d'un objet à flamme (`INK_SETTINGS.fire.families`): part de son intensité qui vacille,
   * au rythme du feu de l'objet (même phase que ses langues, tirée de la place de l'objet).
   */
  readonly flicker?: number;
  readonly flickerPhase?: number;
  /** Son feu brûle aussi le jour (feux de fête); sinon il suit l'allumage de la lampe. */
  readonly burnsByDay?: boolean;
  /**
   * Flaque douce: ses deux tons se fondent au lieu de se couper net. Les appliques d'une pièce:
   * plusieurs cœurs à bord net, qui se chevauchent à moitié, dessinaient au sol de grands lobes
   * sombres lus comme des ombres portées sans objet (revue visuelle du 2026-12-04, défaut 1).
   */
  readonly soft?: boolean;
  /**
   * Lampe qui ne suit pas l'allumage du bourg (flaque d'un foyer): sa part `share` seule, de jour
   * comme de nuit, à sa force propre.
   */
  readonly always?: boolean;
  /**
   * Flaque d'un foyer: elle respire avec sa braise (`INK_SETTINGS.fire.emberPeriod` et
   * `emberPulse`), à cette phase, la même que celle du nuanceur pour les faces `braise`.
   */
  readonly emberPhase?: number;
}

/**
 * Part d'allumage d'une lampe pour une force de lampes d'ambiance: les lampes du dehors
 * s'allument l'une après l'autre entre `from` et `from + spread + ramp`, les autres suivent
 * l'ambiance telle quelle.
 */
export function lampPower(
  amount: number,
  lamp: Pick<Lamp, 'phase' | 'share' | 'always'>,
  settings: typeof INK_SETTINGS.lamps = INK_SETTINGS.lamps,
): number {
  const share = lamp.share ?? 1;
  if (lamp.always === true) return share;
  if (amount <= 0) return 0;
  if (lamp.phase === undefined) return share;
  const start = settings.from + lamp.phase * settings.spread;
  return Math.min(1, Math.max(0, (amount - start) / settings.ramp)) * share;
}

/** Fenêtre éclairée de l'intérieur: elle pose son rectangle de lumière sur le sol dehors. */
export interface WindowLight {
  /** Milieu de l'appui, sur le nu extérieur du mur. */
  readonly x: number;
  readonly sill: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  /** Normale du mur, vers le dehors. */
  readonly nx: number;
  readonly nz: number;
  /** Bâtiment éclairé de l'intérieur (0: éteint, 1: plein); absent: 1. */
  power?: number;
  /** Baie d'un foyer: sa part suit le foyer du bâtiment (`InkHearth`), pas son rez-de-chaussée. */
  readonly hearth?: boolean;
  /**
   * Passage ouvert vu du dedans (`lieu/jour-des-passages.ts`): la lumière du dehors entre le long
   * de la normale (ici vers le dedans) et s'éteint à cette distance (m); `sill`: haut du vide.
   */
  readonly reach?: number;
}

/** Uniformes communs: une seule instance, partagée par tous les matériaux encrés. */
export interface InkUniforms {
  [name: string]: IUniform;
  uSunDir: IUniform<Vector3>;
  uLit: IUniform<Vector3>;
  uHalf: IUniform<Vector3>;
  uShade: IUniform<Vector3>;
  uInk: IUniform<Vector3>;
  /** x hachures de l'ombre propre, y de l'ombre portée, z noirs pleins, w part de l'ombre du soleil. */
  uHatch: IUniform<Vector4>;
  uRelief: IUniform<Vector2>;
  /** Détail selon le zoom (0 à 1): x trait peint des textures, y hachures, z traits du visage. */
  uDetail: IUniform<Vector3>;
  /** Personnages: x ombre relevée, y liseré clair, z saturation, w gain. */
  uCharacter: IUniform<Vector4>;
  /** Liseré des personnages: teinte, et part de cette teinte dans le liseré (0: leur couleur éclaircie). */
  uRim: IUniform<Vector4>;
  uViewDir: IUniform<Vector3>;
  /** Taille de la cible de la scène (points): elle suit l'échelle interne. */
  uScreen: IUniform<Vector2>;
  /** Points de la cible par point de l'écran de référence: tout ce qui se compte en points le suit. */
  uPixel: IUniform<number>;
  uTime: IUniform<number>;
  /** Vent: direction au sol fois la force (0: air immobile). */
  uWind: IUniform<Vector2>;
  uLampPos: IUniform<Vector4[]>;
  /** Couleur ajoutée par chaque lampe dans sa flaque (sa force comprise); w: sa part d'allumage. */
  uLampTint: IUniform<Vector4[]>;
  /** Numéro de la lampe qui porte l'ombre locale (-1: aucune). */
  uLampCaster: IUniform<number>;
  uLampShadowMap: IUniform<Texture | null>;
  uLampShadowMatrix: IUniform<Matrix4>;
  uLampShadowTexel: IUniform<number>;
  uWinA: IUniform<Vector4[]>;
  uWinB: IUniform<Vector4[]>;
  uWinColor: IUniform<Vector4>;
  uWindowGlow: IUniform<Vector4>;
  uGlint: IUniform<Vector4>;
  uFlameGlow: IUniform<Vector4>;
  /** Feux: x part du mouvement des langues (mouvement réduit), y part du vacillement des lampes. */
  uFire: IUniform<Vector4>;
  /** Brume au sol: x force, y épaisseur en mètres. */
  uMist: IUniform<Vector2>;
  uMistColor: IUniform<Vector3>;
  uShadowMap: IUniform<Texture | null>;
  uShadowMatrix: IUniform<Matrix4>;
  uShadowTexel: IUniform<number>;
  uLayers: IUniform<DataArrayTexture | null>;
  uNoise: IUniform<Texture | null>;
  /** Fenêtre de profondeur de l'image du contour (`depthWindow` de `contour.ts`). */
  uAuxDepth: IUniform<Vector2>;
  /** Carte du sol du lieu: teinte de chaque case, couche de traits et dureté dans l'alpha. */
  uGroundMap: IUniform<Texture | null>;
  /** xy décalage, zw échelle (mètres vers la carte); z nul: pas de carte, teinte de repli. */
  uGroundRect: IUniform<Vector4>;
  /** Limites de sol adoucies: décalage du point lu, un vecteur par sommet de la grille des cases. */
  uGroundShiftMap: IUniform<Texture | null>;
  /** xy échelle (mètres vers la carte des décalages), zw demi-point; x nul: pas de décalage. */
  uGroundShift: IUniform<Vector4>;
  /** Sol sans carte: teinte (sRGB) et code de couche. */
  uGroundFallback: IUniform<Vector4>;
  /** x ton clair de l'herbe, y ton sombre, z ondulation des bords (m), w échelle des motifs serrés. */
  uGroundTones: IUniform<Vector4>;
  /** Eau: x ton clair, y ton sombre, z vitesse. */
  uWater: IUniform<Vector3>;
  /**
   * Saison (`Surfaces` d'`ambiances.ts`): teinte de l'herbe et des tiges, deux teintes du
   * feuillage (couleur à clarté 1, part dans w), neige (couleur, part dans w), et x gain de
   * l'herbe, y gain du feuillage, z sol mouillé.
   */
  uGrassTint: IUniform<Vector4>;
  uLeafTintA: IUniform<Vector4>;
  uLeafTintB: IUniform<Vector4>;
  uSnow: IUniform<Vector4>;
  uSeason: IUniform<Vector4>;
  /**
   * Carte d'abri (`abri.ts`): hauteur du dessus de ce qui est bâti, vue d'en haut, moins la base
   * de sa boîte. `uShelterRect`: x et y mettent x (m) à l'échelle de la carte, z et w font de même
   * pour z. `uShelter`: x carte en service (0: rien n'est lu), y base (m), z hauteur au-dessus
   * d'un point où commence l'abri (m), w inverse de la marge du fondu.
   */
  uShelterMap: IUniform<Texture | null>;
  uShelterRect: IUniform<Vector4>;
  uShelter: IUniform<Vector4>;
}

export function createInkUniforms(): InkUniforms {
  const four = (count: number): Vector4[] => Array.from({ length: count }, () => new Vector4());
  const g = INK_SETTINGS.ground;
  const fallback = new Color(g.fallback.color);
  return {
    uSunDir: { value: new Vector3(0, 1, 0) },
    uLit: { value: new Vector3(1, 1, 1) },
    uHalf: { value: new Vector3(1, 1, 1) },
    uShade: { value: new Vector3(1, 1, 1) },
    uInk: { value: new Vector3() },
    uHatch: { value: new Vector4() },
    uRelief: { value: new Vector2(1.3, 1) },
    uDetail: { value: new Vector3(1, 1, 1) },
    uCharacter: {
      value: new Vector4(0.3, 0.2, INK_SETTINGS.character.saturation, INK_SETTINGS.character.gain),
    },
    uRim: { value: new Vector4(1, 1, 1, 0) },
    uViewDir: { value: new Vector3(0, 1, 0) },
    uScreen: { value: new Vector2(1366, 768) },
    uPixel: { value: 1 },
    uTime: { value: 0 },
    uWind: { value: new Vector2() },
    uLampPos: { value: four(MAX_LAMPS) },
    uLampTint: { value: four(MAX_LAMPS) },
    uLampCaster: { value: -1 },
    uLampShadowMap: { value: null },
    uLampShadowMatrix: { value: new Matrix4() },
    uLampShadowTexel: { value: 1 / INK_SETTINGS.lampShadow.size },
    uWinA: { value: four(MAX_WINDOWS) },
    uWinB: { value: four(MAX_WINDOWS) },
    uWinColor: { value: new Vector4() },
    uWindowGlow: { value: new Vector4() },
    uGlint: { value: new Vector4() },
    uFlameGlow: { value: new Vector4() },
    uFire: { value: new Vector4(1, 1, 0, 0) },
    uMist: { value: new Vector2() },
    uMistColor: { value: new Vector3() },
    uShadowMap: { value: null },
    uShadowMatrix: { value: new Matrix4() },
    uShadowTexel: { value: 1 / INK_SETTINGS.sunShadow.size },
    uLayers: { value: null },
    uNoise: { value: null },
    uAuxDepth: { value: new Vector2(0, 1) },
    uGroundMap: { value: null },
    uGroundRect: { value: new Vector4(0, 0, 0, 0) },
    uGroundShiftMap: { value: null },
    uGroundShift: { value: new Vector4(0, 0, 0, 0) },
    uGroundFallback: {
      // Teinte d'écran telle qu'écrite (sRGB): `getHexString` la rend sans conversion.
      value: new Vector4(
        Number.parseInt(fallback.getHexString().slice(0, 2), 16) / 255,
        Number.parseInt(fallback.getHexString().slice(2, 4), 16) / 255,
        Number.parseInt(fallback.getHexString().slice(4, 6), 16) / 255,
        LAYER[g.fallback.layer] + 16,
      ),
    },
    uGroundTones: { value: new Vector4(g.grassTones[0], g.grassTones[1], g.warp, g.fineScale) },
    uWater: {
      value: new Vector3(
        INK_SETTINGS.water.light,
        INK_SETTINGS.water.dark,
        INK_SETTINGS.water.speed,
      ),
    },
    uGrassTint: { value: new Vector4(1, 1, 1, 0) },
    uLeafTintA: { value: new Vector4(1, 1, 1, 0) },
    uLeafTintB: { value: new Vector4(1, 1, 1, 0) },
    uSnow: { value: new Vector4(1, 1, 1, 0) },
    uSeason: { value: new Vector4(1, 1, 0, 1) },
    uShelterMap: { value: null },
    uShelterRect: { value: new Vector4(0, 0, 0, 0) },
    uShelter: { value: new Vector4(0, 0, 1, 1) },
  };
}

/** Clarté d'une teinte d'écran, au même poids que le nuanceur (`seasonTint`). */
const LUMA: Rgb = [0.3, 0.59, 0.11];

/** Pose une teinte de saison dans un uniforme: la couleur ramenée à une clarté de 1, sa part. */
function setTint(slot: Vector4, tint: Rgb, share: number): void {
  const luma = Math.max(1e-3, tint[0] * LUMA[0] + tint[1] * LUMA[1] + tint[2] * LUMA[2]);
  slot.set(tint[0] / luma, tint[1] / luma, tint[2] / luma, share);
}

/** Pose les surfaces de la saison et de la météo dans les uniformes communs. */
export function applySurfaces(uniforms: InkUniforms, surfaces: Surfaces): void {
  setTint(uniforms.uGrassTint.value, surfaces.grass.tint, surfaces.grass.share);
  setTint(uniforms.uLeafTintA.value, surfaces.leaves.tints[0], surfaces.leaves.share);
  setTint(uniforms.uLeafTintB.value, surfaces.leaves.tints[1], surfaces.leaves.share);
  uniforms.uSnow.value.set(...surfaces.snowColor, surfaces.snow);
  uniforms.uSeason.value.set(
    surfaces.grass.gain,
    surfaces.leaves.gain,
    surfaces.wet,
    uniforms.uSeason.value.w,
  );
}

/**
 * Part du dehors (1 dehors, 0 dans une pièce ou un lieu clos): la saison ne pèse que dehors (une
 * plante en pot ne roussit pas, un carrelage ne prend pas la neige). Une pièce ne montre rien du
 * dehors autour d'elle (fond uni), le fondu ne fait donc rien disparaître sous les yeux.
 */
export function applyOutdoorShare(uniforms: InkUniforms, outdoor: number): void {
  uniforms.uSeason.value.w = outdoor;
}

/**
 * Force d'une lampe qui brûle à toute heure (flaque d'un foyer) selon l'allumage du bourg: en
 * plein soleil sa lueur se lit à peine (`INK_SETTINGS.fire.hearthPool.day`), pleine dès que les
 * lampes du soir atteignent `full`.
 */
export function dayShare(
  lamps: number,
  settings: typeof INK_SETTINGS.fire.hearthPool = INK_SETTINGS.fire.hearthPool,
): number {
  const t = Math.min(1, Math.max(0, lamps / settings.full));
  return settings.day + (1 - settings.day) * t * t * (3 - 2 * t);
}

/** Pose une ambiance, les lampes et les fenêtres proches dans les uniformes communs. */
export function applyAmbiance(
  uniforms: InkUniforms,
  ambiance: Readonly<Ambiance>,
  lamps: readonly Lamp[],
  windows: readonly WindowLight[],
  /** Lumière du dehors qui entre par les passages ouverts d'une pièce; `null`: aucune. */
  daylight: Rgb | null = null,
  /** Part de chaque lampe dans le fondu des places de lumière (`LampSlots`); absente: 1. */
  weights: readonly number[] = [],
): void {
  uniforms.uLit.value.set(...ambiance.lit);
  uniforms.uHalf.value.set(...ambiance.half);
  uniforms.uShade.value.set(...ambiance.shade);
  uniforms.uInk.value.set(...ambiance.ink);
  uniforms.uHatch.value.set(
    ambiance.hatchOwn,
    ambiance.hatchCast,
    ambiance.blackFill,
    ambiance.sunShadow,
  );
  uniforms.uRelief.value.set(ambiance.relief, ambiance.grime);
  uniforms.uCharacter.value.x = ambiance.characterLift;
  uniforms.uCharacter.value.y = ambiance.characterRim;
  uniforms.uRim.value.set(...ambiance.characterRimColor, ambiance.characterRimTint);
  const lit = ambiance.lamps > 0;
  uniforms.uLampPos.value.forEach((slot, i) => {
    const lamp = lamps[i];
    const tint = uniforms.uLampTint.value[i];
    const always = lamp?.always === true;
    const power =
      lamp === undefined || (!lit && !always)
        ? 0
        : lampPower(ambiance.lamps, lamp) * (weights[i] ?? 1);
    if (lamp === undefined || power <= 0) {
      slot.set(0, 0, 0, 0);
      tint?.set(0, 0, 0, 0);
      return;
    }
    // Lampe d'un objet à flamme: elle vacille avec son feu (intensité, et un peu le rayon);
    // flaque d'un foyer: elle respire avec sa braise, à la phase du nuanceur.
    const wave =
      lamp.emberPhase === undefined
        ? (lamp.flicker ?? 0) *
          uniforms.uFire.value.y *
          fireBeat(uniforms.uTime.value, lamp.flickerPhase ?? 0)
        : INK_SETTINGS.fire.emberPulse *
          Math.sin(
            (uniforms.uTime.value * Math.PI * 2) / INK_SETTINGS.fire.emberPeriod + lamp.emberPhase,
          );
    // Le signe du rayon dit au nuanceur la forme de la flaque (aucun uniforme de plus).
    slot.set(
      lamp.x,
      lamp.y,
      lamp.z,
      (lamp.soft === true ? -1 : 1) * lamp.radius * (1 + wave * 0.4),
    );
    const color = lamp.color ?? ambiance.lampColor;
    const force =
      (always ? dayShare(ambiance.lamps) : ambiance.lamps) * power * (lamp.gain ?? 1) * (1 + wave);
    tint?.set(color[0] * force, color[1] * force, color[2] * force, power);
  });
  const spill = daylight !== null || (ambiance.windowAmount > 0 && ambiance.spill > 0);
  uniforms.uWinA.value.forEach((slot, i) => {
    const w = spill ? windows[i] : undefined;
    const other = uniforms.uWinB.value[i];
    const power = w === undefined ? 0 : (w.power ?? 1);
    if (w !== undefined && power > 0) {
      slot.set(w.x, w.sill, w.z, w.width / 2);
      // Hauteur négative: un passage ouvert, et sa portée.
      other?.set(w.nx, w.nz, w.reach === undefined ? w.height : -w.reach, power);
    } else {
      slot.set(0, 0, 0, 0);
      other?.set(0, 0, 0, 0);
    }
  });
  if (daylight === null)
    uniforms.uWinColor.value.set(...ambiance.lampColor, spill ? ambiance.spill : 0);
  else uniforms.uWinColor.value.set(...daylight, 1);
  uniforms.uWindowGlow.value.set(...ambiance.windowGlow, ambiance.windowAmount);
  uniforms.uGlint.value.set(...ambiance.glint, ambiance.glintAmount);
  uniforms.uFlameGlow.value.set(1.0, 0.86, 0.5, lit ? 1 : 0);
  uniforms.uMist.value.set(ambiance.mist, ambiance.mistTop);
  uniforms.uMistColor.value.set(...ambiance.mistColor);
  const windAngle = (ambiance.windAzimuth * Math.PI) / 180;
  uniforms.uWind.value.set(Math.sin(windAngle), -Math.cos(windAngle)).multiplyScalar(ambiance.wind);
}

/**
 * Végétation fusionnée d'une tuile (`lieu/tuile.ts`, chemin `fusion`): le cap de l'exemplaire est
 * rangé décalé de tant dans `aPose.w`. La valeur par défaut d'un attribut absent (w = 1) laisse
 * ainsi tout autre maillage à sa matrice.
 */
export const FUSED_TURN = 8;

/**
 * Valeurs des attributs de pose pour les maillages qui n'en ont pas (`FUSED`): posées par Three.js
 * à chaque dessin, elles ne dépendent pas de ce qu'un autre programme a laissé à cet emplacement.
 */
function withPoseDefaults<T extends ShaderMaterial>(material: T): T {
  material.defaultAttributeValues = {
    ...material.defaultAttributeValues,
    aPose: [0, 0, 0, 1],
    aPoseScale: [1],
    // Foule (`foule/nuanceur.ts`): la passe d'ombre instanciée lit ces attributs pour tout
    // maillage instancié; à 0, rien ne bouge.
    aCrowdPart: [0, 0],
    aCrowdStep: [0, 0, 0, 0],
    aCrowdLook: [0, 0, 0, 0],
  } as ShaderMaterial['defaultAttributeValues'];
  return material;
}

/**
 * Pose de l'exemplaire portée par chaque sommet d'une végétation fusionnée: pied (x, y, z) et cap
 * plus `FUSED_TURN`; échelle, négative quand l'exemplaire est caché (houppier effacé, arbre abattu).
 * Le nuanceur en tire ce qu'une instance tire de sa matrice: vent, numéro de contour, hauteur au
 * pied. Les positions et normales sont déjà posées.
 */
const FUSED = /* glsl */ `
in vec4 aPose;
in float aPoseScale;
bool fusedPose() {
  return aPose.w > ${String(FUSED_TURN)}.0 - 0.5;
}
// Le sommet dans le repère de son exemplaire: cap défait (rotation inverse autour de y), échelle ôtée.
vec3 fusedLocal(vec3 p) {
  float s = max(abs(aPoseScale), 1e-6);
  float c = cos(aPose.w - ${String(FUSED_TURN)}.0);
  float n = sin(aPose.w - ${String(FUSED_TURN)}.0);
  vec3 d = (p - aPose.xyz) / s;
  return vec3(d.x * c - d.z * n, d.y, d.x * n + d.z * c);
}
`;

/**
 * Le vent, commun au rendu et à la passe d'ombre (sinon l'ombre d'un arbre ne suivrait pas son
 * feuillage). Tout ce qui est souple (nature 3: feuillage, 4: tige) plie selon sa hauteur
 * au-dessus de son pied; chaque pied a sa phase, tirée de sa place.
 */
const SWAY = /* glsl */ `
uniform float uTime;
uniform vec2 uWind;
vec3 sway(vec3 world, vec3 origin, float kind, float above, vec3 local) {
  if (kind < 2.5 || kind > 4.5) return world;
  float phase = origin.x * 0.37 + origin.z * 0.53;
  float gust = sin(uTime * 1.1 + phase) * 0.6 + sin(uTime * 2.3 + phase * 1.7) * 0.4;
  float h = max(above, 0.0);
  float bend = min(h, 0.5) * 0.08 + h * h * 0.004;
  world.xz += uWind * gust * bend;
  if (kind < 3.5) {
    float flutter = sin(uTime * 3.7 + dot(local, vec3(2.1, 1.7, 2.9)) + phase);
    world.xz += uWind * flutter * 0.022;
    world.y += flutter * 0.012 * length(uWind);
  }
  return world;
}
`;

/**
 * Feux vivants: le battement d'un feu (même somme que `fireBeat` côté processeur), après la
 * déclaration de `uTime` du nuanceur qui l'inclut.
 */
const FIRE = /* glsl */ `
uniform vec4 uFire;
float fireBeat(float phase) {
  return sin(uTime * 7.3 + phase) * 0.5 + sin(uTime * 12.7 + phase * 1.7) * 0.3
    + sin(uTime * 3.1 + phase * 0.6) * 0.2;
}
`;

/**
 * La lumière encrée.
 *
 * 1. Relief: la pente lue dans la texture (canaux B et A) penche la normale avant tout calcul.
 * 2. Trois tons francs (clair, demi-teinte, ombre) selon l'angle au soleil. L'ombre est une
 *    couleur de l'ambiance (prune le soir, bleu la nuit), jamais un simple assombrissement.
 * 3. Ombre portée: carte de profondeur lue en cinq points filtrés, puis seuillée; le point lu se
 *    décale selon un bruit: bord net, sans escalier, pas tout à fait droit.
 * 4. Lampes: une flaque à deux anneaux nets par lampe, qui efface hachures et noirs. La lampe la
 *    plus proche du joueur porte une ombre (seconde carte de profondeur, en cône).
 * 5. Fenêtres éclairées: chacune pose sur le sol dehors le rectangle de sa lumière, croisillon
 *    compris (calcul direct, sans texture ni passe).
 * 6. Encre de l'ombre: hachures ancrées au monde, serrées dans l'ombre propre, lâches dans
 *    l'ombre portée; aplats d'encre pleine la nuit; pied des objets noirci et hachuré.
 * 7. Brume au sol: deux voiles à bord net qui dérivent.
 */
/** Flaques des appliques de pièce (`Lamp.soft`). */
const RUTS = INK_SETTINGS.ground.ruts;
const POOL = INK_SETTINGS.roomPool;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Part de la flaque d'une applique (`Lamp.soft`) à `span` (distance à plat au pied de la lampe,
 * en part du rayon de la flaque à cette hauteur), sans le tremblé du bord: la même formule que le
 * nuanceur (`inkLight`), pour les tests et les mesures.
 */
export function softPoolShare(span: number, pool: typeof INK_SETTINGS.roomPool = POOL): number {
  return Math.max(
    1 - smoothstep(pool.core[0], pool.core[1], span),
    pool.haloShare * (1 - smoothstep(pool.halo[0], pool.halo[1], span)),
  );
}

const LIGHTING = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uLit;
uniform vec3 uHalf;
uniform vec3 uShade;
uniform vec3 uInk;
uniform vec4 uHatch;
uniform vec2 uRelief;
uniform vec4 uLampPos[${String(MAX_LAMPS)}];
uniform vec4 uLampTint[${String(MAX_LAMPS)}];
uniform float uLampCaster;
uniform highp sampler2DShadow uLampShadowMap;
uniform mat4 uLampShadowMatrix;
uniform float uLampShadowTexel;
uniform vec4 uWinA[${String(MAX_WINDOWS)}];
uniform vec4 uWinB[${String(MAX_WINDOWS)}];
uniform vec4 uWinColor;
uniform vec2 uMist;
uniform vec3 uMistColor;
uniform float uTime;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel;
uniform mediump sampler2DArray uLayers;
uniform sampler2D uNoise;

float sunSeen(vec3 wp, vec3 N, vec2 tremble) {
  // Ambiance sans ombre du soleil (dedans): cinq lectures de moins, la carte n'est pas dessinée.
  if (uHatch.w <= 0.0) return 1.0;
  // Le bord tremble parce que le point lu se décale de quelques centimètres, pas le seuil.
  vec4 sc = uShadowMatrix * vec4(wp + N * 0.03 + vec3(tremble.x, 0.0, tremble.y), 1.0);
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0) return 1.0;
  float z = sc.z - 0.0009;
  float t = uShadowTexel * 1.3;
  // Lecture au niveau 0 (la carte n'a pas d'autres niveaux): permise dans une branche.
  float seen = textureLod(uShadowMap, vec3(sc.xy, z), 0.0) * 0.4
    + textureLod(uShadowMap, vec3(sc.xy + vec2(t, t * 0.4), z), 0.0) * 0.15
    + textureLod(uShadowMap, vec3(sc.xy + vec2(-t * 0.4, t), z), 0.0) * 0.15;
  // Les deux dernières lectures pèsent 0,3 à elles deux: loin d'un bord d'ombre, les trois
  // premières ont déjà passé le seuil (0,58) ou ne peuvent plus l'atteindre (0,42), et le
  // résultat est le même sans elles.
  if (seen < 0.58 && seen > 0.1199)
    seen = seen
      + textureLod(uShadowMap, vec3(sc.xy + vec2(-t, -t * 0.4), z), 0.0) * 0.15
      + textureLod(uShadowMap, vec3(sc.xy + vec2(t * 0.4, -t), z), 0.0) * 0.15;
  return mix(1.0, smoothstep(0.42, 0.58, seen), uHatch.w);
}

// Ombre de la lampe locale: carte en cône sous la lampe; hors du cône, rien ne fait d'ombre.
float lampSeen(vec3 wp, vec3 N, vec2 tremble) {
  vec4 sc = uLampShadowMatrix * vec4(wp + N * 0.045 + vec3(tremble.x, 0.0, tremble.y), 1.0);
  if (sc.w <= 0.0) return 1.0;
  vec3 p = sc.xyz / sc.w;
  if (p.x < 0.01 || p.x > 0.99 || p.y < 0.01 || p.y > 0.99 || p.z > 1.0) return 1.0;
  float z = p.z - 0.0012;
  float t = uLampShadowTexel * 1.2;
  float seen = textureLod(uLampShadowMap, vec3(p.xy, z), 0.0) * 0.4
    + textureLod(uLampShadowMap, vec3(p.xy + vec2(t, t * 0.4), z), 0.0) * 0.15
    + textureLod(uLampShadowMap, vec3(p.xy + vec2(-t * 0.4, t), z), 0.0) * 0.15;
  // Comme pour le soleil: les deux dernières lectures seulement près d'un bord d'ombre.
  if (seen < 0.58 && seen > 0.1199)
    seen = seen
      + textureLod(uLampShadowMap, vec3(p.xy + vec2(-t, -t * 0.4), z), 0.0) * 0.15
      + textureLod(uLampShadowMap, vec3(p.xy + vec2(t * 0.4, -t), z), 0.0) * 0.15;
  return smoothstep(0.42, 0.58, seen);
}

// Rectangles de lumière des fenêtres: le point est éclairé si le rayon qui le joint à la lampe
// de la pièce (1,2 m derrière la vitre, sous le plafond) passe par le vide de la fenêtre, entre
// les petits bois. Deux tons: plein près du mur, moitié au bout.
float windowSpill(vec3 wp, vec3 N, vec2 tremble) {
  float lit = 0.0;
  for (int i = 0; i < ${String(MAX_WINDOWS)}; i++) {
    if (uWinB[i].w <= 0.0) continue;
    vec2 n = uWinB[i].xy;
    vec3 c = uWinA[i].xyz;
    vec2 rel = wp.xz + tremble - c.xz;
    float outward = dot(rel, n);
    if (uWinB[i].z < 0.0) {
      // Passage ouvert, vu du dedans: nappe large comme lui, un peu évasée, fondue au bout.
      float share = outward / -uWinB[i].z;
      if (outward < -0.6 || share > 1.0 || wp.y > c.y) continue;
      float aside = abs(dot(rel, vec2(-n.y, n.x))) - uWinA[i].w - outward * 0.12;
      float turned = max(smoothstep(0.3, 0.8, N.y), 0.5 - 0.5 * dot(N.xz, n));
      lit = max(lit, (1.0 - smoothstep(0.25, 1.0, share)) * (1.0 - smoothstep(-0.1, 0.25, aside)) * turned * uWinB[i].w);
      continue;
    }
    if (outward < 0.03 || outward > ${INK_SETTINGS.lights.windowReach.toFixed(2)} || wp.y > c.y + 0.2) continue;
    float along = dot(rel, vec2(-n.y, n.x));
    float lampY = c.y + uWinB[i].z + 0.55;
    float t = 1.2 / (1.2 + outward);
    float hitY = mix(wp.y, lampY, t);
    float hitAlong = along * t;
    float h = hitY - c.y;
    float inside = step(abs(hitAlong), uWinA[i].w) * step(0.0, h) * step(h, uWinB[i].z);
    // Petits bois: un montant au milieu, une traverse à 55 % de la hauteur.
    float bars = step(0.045, abs(hitAlong)) * step(0.04, abs(h - uWinB[i].z * 0.55));
    vec3 toLamp = normalize(vec3(-n.x * (outward + 1.2), lampY - wp.y, -n.y * (outward + 1.2)));
    float facing = step(0.05, dot(N, toLamp));
    lit = max(lit, inside * bars * facing * mix(1.0, 0.55, step(0.62, 1.0 - t)) * uWinB[i].w);
  }
  return lit;
}

// Part de hachures courtes permise sur ce point (le sol et les dalles), et taille d'un point
// d'écran au sol (m): posées par main(), hors de toute branche (dérivées).
float gTicks = 0.0;
float gTickPx = 0.01;

float tickHash(vec2 c, float salt) {
  return fract(sin(dot(c, vec2(12.9898, 78.233)) + salt) * 43758.5453);
}

// Hachures courtes du sol à l'ombre: dans une case sur deux d'une grille ancrée au monde, une
// touffe de deux ou trois traits parallèles de 25 à 40 cm, tournés à peu près comme les
// hachures de l'encre. Trait d'un point et demi à l'écran quelle que soit la vue.
float groundTicks(vec2 p) {
  const float cellSize = ${INK_SETTINGS.ground.ticks.cell.toFixed(3)};
  const float gap = ${INK_SETTINGS.ground.ticks.gap.toFixed(3)};
  const float len = ${INK_SETTINGS.ground.ticks.length.toFixed(3)};
  float px = gTickPx;
  vec2 cell = floor(p / cellSize);
  float h1 = tickHash(cell, 0.0);
  float h2 = tickHash(cell, 1.7);
  float h3 = tickHash(cell, 3.1);
  float present = step(h1, ${INK_SETTINGS.ground.ticks.share.toFixed(3)});
  vec2 centre = (cell + 0.3 + vec2(h2, h3) * 0.4) * cellSize;
  float a = 1.15 + (h2 - 0.5) * 0.45;
  vec2 u = vec2(cos(a), sin(a));
  vec2 d = p - centre;
  float along = dot(d, u);
  float count = 2.0 + step(0.5, h3);
  float across = dot(d, vec2(-u.y, u.x)) + (count - 1.0) * gap * 0.5;
  float k = clamp(floor(across / gap + 0.5), 0.0, count - 1.0);
  float off = across - k * gap;
  // Chaque trait a sa longueur et son décalage le long de la touffe.
  float hk = tickHash(cell + k * 7.31, 5.3);
  float reach = len * (0.6 + 0.4 * hk) * 0.5;
  float shift = (hk - 0.5) * len * 0.3;
  float w = px * 0.9;
  float line = 1.0 - smoothstep(w * 0.5, w * 1.5, abs(off));
  float ends = 1.0 - smoothstep(reach - px * 1.5, reach, abs(along - shift));
  return present * line * ends;
}

// foot: hauteur au-dessus du pied de l'objet (grande valeur: pas de pied, le sol par exemple).
// inkGain: part des hachures et des noirs gardée (0 sur les personnages et les petits objets).
// lift: part de l'ombre relevée vers le ton clair (les personnages restent lisibles à l'ombre).
vec3 inkLight(vec3 base, vec3 wp, vec3 flatN, vec3 N, float foot, float inkGain, float lift) {
  vec3 nz = texture(uNoise, wp.xz * 0.09 + wp.y * 0.071).rgb;
  vec3 fine = texture(uNoise, wp.xz * 0.47 + wp.y * 0.39 + 0.2).rgb;
  vec2 tremble = (fine.rg - 0.5) * 0.05 + (nz.rg - 0.5) * 0.07;
  float ndl = dot(N, uSunDir);
  float facing = smoothstep(0.05, 0.09, ndl);
  // Une face détournée du soleil est à l'ombre quoi que dise la carte (la valeur lue n'y sert à rien:
  // elle n'est prise que multipliée par facing): ses cinq lectures sont épargnées.
  float seen = facing > 0.0 ? sunSeen(wp, flatN, tremble) : 1.0;
  float full = smoothstep(0.46, 0.5, ndl);
  float sun = seen * facing;
  vec3 light = mix(uShade, mix(uHalf, uLit, full), sun);
  // Au-delà de 0,95 (le masque du visage), c'est le ton clair lui-même qui est garanti.
  light = mix(light, max(light, mix(uHalf, uLit, 0.4 + 0.55 * step(0.95, lift))), min(lift, 1.0));

  // Chaque lampe ajoute sa couleur dans sa flaque; la plus forte l'emporte là où deux se croisent.
  float pool = 0.0;
  vec3 lampLight = vec3(0.0);
  // Flaques douces: parts mêlées en « écran » (a + b - ab) et non par le plus fort, qui laissait
  // un pli sombre et net entre deux appliques.
  float softShare = 0.0;
  vec3 softTint = vec3(0.0);
  float casterSeen = uLampCaster >= 0.0 ? lampSeen(wp, flatN, tremble * 0.6) : 1.0;
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) {
    // Rayon négatif: flaque douce (applique d'une pièce, voir Lamp.soft).
    float radius = abs(uLampPos[i].w);
    if (radius > 0.0) {
      vec3 d = uLampPos[i].xyz - wp;
      vec3 dn = normalize(d);
      // Portée comptée à plat, sur le cercle que la sphère de la lampe découpe à cette hauteur:
      // le cœur de la flaque couvre le pied de la lampe, pas seulement le dessus de sa cage.
      float disc = sqrt(max(radius * radius - d.y * d.y, 1e-4));
      float span = length(d.xz) / disc;
      float reach = span + (nz.g - 0.5) * 0.12 + (fine.g - 0.5) * 0.05;
      float lampFacing = smoothstep(0.0, 0.08, dot(N, dn));
      // Flaque douce: sans les deux anneaux nets des lampes du dehors. Dans une pièce, les cœurs
      // à bord net de plusieurs appliques qui se chevauchaient dessinaient au sol des lobes pris
      // pour des ombres sans objet (revue du 2026-12-04). Un cœur chaud plein sous la lampe et un halo bas (INK_SETTINGS.roomPool, revue n° 3):
      // la flaque de chaque applique se lit seule, les coins loin des lampes restent au ton du
      // soir. Le bord du cœur tremble un peu avec le bruit déjà lu (aucune lecture de plus).
      float ring = uLampPos[i].w < 0.0
        ? max(1.0 - smoothstep(${POOL.core[0].toFixed(3)}, ${POOL.core[1].toFixed(3)}, span + (nz.g - 0.5) * 0.08),
            ${POOL.haloShare.toFixed(3)} * (1.0 - smoothstep(${POOL.halo[0].toFixed(3)}, ${POOL.halo[1].toFixed(3)}, span)))
        : (1.0 - smoothstep(0.97, 1.0, reach)) * 0.45 + (1.0 - smoothstep(0.56, 0.59, reach)) * 0.55;
      float visible = abs(float(i) - uLampCaster) < 0.5 ? casterSeen : 1.0;
      float amount = ring * lampFacing * visible;
      pool = max(pool, amount * uLampTint[i].w);
      if (uLampPos[i].w < 0.0) {
        softShare = softShare + amount - softShare * amount;
        softTint = max(softTint, uLampTint[i].rgb);
      } else lampLight = max(lampLight, uLampTint[i].rgb * amount);
    }
  }
  lampLight = max(lampLight, softTint * softShare);
  float spill = uWinColor.a > 0.0 ? windowSpill(wp, N, tremble * 0.5) : 0.0;
  light += lampLight + uWinColor.rgb * uWinColor.a * spill;
  float glow = max(pool, spill);
  vec3 color = base * light;

  // Plan de projection des hachures choisi par la normale: une seule lecture de texture, et
  // seulement là où elles se voient (ombre propre ou portée hachurée, pied d'un objet). Ailleurs
  // tout ce qu'elles pèsent est nul: un sol au soleil, un personnage, ne les lisent pas.
  vec3 an = abs(flatN);
  vec2 huv = (an.y > 0.7 ? wp.xz : (an.x > an.z ? wp.zy : wp.xy)) / ${TILE_METRES.toFixed(1)};
  vec2 hatchDx = dFdx(huv);
  vec2 hatchDy = dFdy(huv);
  float away = 1.0 - smoothstep(0.0, 0.08, ndl);
  float own = away * (1.0 - sun);
  float thrown = (1.0 - seen) * facing;
  float upright = (1.0 - smoothstep(0.45, 0.7, an.y)) * step(-0.02, foot);
  float dampTop = 0.2 + nz.g * 0.45;
  vec2 hatch = vec2(0.0);
  if (inkGain > 0.0 && uDetail.y > 0.0
      && (own * uHatch.x > 0.0 || thrown * uHatch.y > 0.0 || (upright > 0.0 && foot < dampTop)))
    hatch = textureGrad(uLayers, vec3(huv, ${String(LAYER.hatch)}.0), hatchDx, hatchDy).rg;
  // La densité suit la lumière: hachures lâches à peine détourné, serrées franchement à l'ombre.
  float deep = smoothstep(-0.15, -0.45, ndl);
  float ownHatch = mix(hatch.g, max(hatch.r, hatch.g), deep);
  float dark = max(own * ownHatch * uHatch.x, thrown * hatch.g * uHatch.y) * uDetail.y;
  float black = own * step(1.0 - uHatch.z * 0.6, nz.b * 0.75 + fine.b * 0.25 + deep * 0.12);
  // Sol à l'ombre: quelques touffes de hachures courtes (jamais dedans, où l'ombre portée n'a
  // pas de hachures: uHatch.y nul).
  if (gTicks > 0.0 && sun < 0.99) {
    float tick = groundTicks(wp.xz) * gTicks * (1.0 - sun) * smoothstep(0.0, 0.15, uHatch.y);
    dark = max(dark, tick * ${INK_SETTINGS.ground.ticks.strength.toFixed(2)} * uDetail.y);
  }
  dark = max(dark, black) * (1.0 - glow) * inkGain;

  // Pied de l'objet: un liseré d'encre pleine au ras du sol, puis des hachures qui s'éclaircissent.
  float base0 = upright * step(foot, 0.03 + fine.r * 0.06);
  float damp = upright * (1.0 - smoothstep(0.0, dampTop, foot)) * hatch.g * uDetail.y;
  dark = max(dark, max(base0, damp) * uRelief.y * inkGain);
  color = mix(color, uInk, dark);

  // Brume: deux nappes qui dérivent en sens contraires; le seuil du bruit monte avec la hauteur.
  if (uMist.x > 0.0) {
    float low = 1.0 - clamp(wp.y / uMist.y, 0.0, 1.0);
    float drift = texture(uNoise, wp.xz * 0.031 + uTime * vec2(0.006, 0.002)).r * 0.6
      + texture(uNoise, wp.xz * 0.083 - uTime * vec2(0.004, 0.007)).g * 0.4;
    float body = drift * low * (0.6 + 0.4 * low);
    float veil = smoothstep(0.50, 0.515, body) * 0.3 + smoothstep(0.6, 0.615, body) * 0.28;
    color = mix(color, uMistColor + lampLight * 0.35, veil * uMist.x);
  }
  return color;
}

// Normale penchée par la pente du relief (texture), dans le repère de la face.
vec3 reliefNormal(vec3 N, vec3 wp, vec2 uv, vec2 slope) {
  vec3 dpx = dFdx(wp);
  vec3 dpy = dFdy(wp);
  vec2 dux = dFdx(uv);
  vec2 duy = dFdy(uv);
  float det = dux.x * duy.y - dux.y * duy.x;
  if (abs(det) < 1e-12) return N;
  float s = sign(det);
  vec3 T = normalize((dpx * duy.y - dpy * dux.y) * s);
  vec3 B = normalize((dpy * dux.x - dpx * duy.x) * s);
  return normalize(N - (T * slope.x + B * slope.y) * uRelief.x);
}

// Normale sur deux octets (octaèdre), arrondis comme le ferait une texture de huit bits.
vec2 packNormal(vec3 n) {
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  vec2 e = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return floor((e * 0.5 + 0.5) * 255.0 + 0.5);
}
${AUX_GLSL}
`;

/**
 * Sommets. Le squelette, les morphoses, l'instanciation et le vent passent tous par ici: un
 * personnage animé, une façade fusionnée et un houppier instancié sortent du même source.
 */
/**
 * Carte d'abri (`abri.ts`), commune au matériau encré et aux précipitations: hauteur du dessus
 * de ce qui est bâti au-dessus d'un point, et part de ciel ouvert. Une seule lecture, et
 * seulement quand la carte est en service (neige au sol, sol mouillé, pluie ou neige qui tombe).
 */
export const SHELTER_GLSL = /* glsl */ `
uniform sampler2D uShelterMap;
uniform vec4 uShelterRect;
uniform vec4 uShelter;
float shelterTop(vec2 xz) {
  vec2 uv = vec2(xz.x * uShelterRect.x + uShelterRect.y, xz.y * uShelterRect.z + uShelterRect.w);
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return -1e4;
  return textureLod(uShelterMap, uv, 0.0).r + uShelter.y;
}
// 1 à ciel ouvert, 0 sous un toit, un auvent, un banc.
float openSky(vec3 p) {
  if (uShelter.x < 0.5) return 1.0;
  return 1.0 - clamp((shelterTop(p.xz) - p.y - uShelter.z) * uShelter.w, 0.0, 1.0);
}
`;

/** Réglages des surfaces de saison (`INK_SETTINGS.seasons`), écrits dans le nuanceur. */
const S = INK_SETTINGS.seasons;

/** Corps de `snowLayer`: la part de neige de chaque couche nommée, 1 pour les autres. */
function snowLayerGlsl(): string {
  const lines = Object.entries(S.snowByLayer).map(
    ([name, share]) =>
      `if (abs(layer - ${String(LAYER[name as LayerName])}.0) < 0.5) return ${share.toFixed(3)};`,
  );
  return [...lines, 'return 1.0;'].join('\n  ');
}

/**
 * Seuil du bruit sous lequel la neige tient, pour une part `c` (0 à 1): autour de la moyenne du
 * bruit (0,5), étalé sur son écart (`S.snowSpread`); à 1, plus haut que tout le bruit.
 */
function snowEdgeGlsl(c: string): string {
  return `(0.5 + (${c} - 0.5) * ${S.snowSpread.toFixed(3)} + step(0.999, ${c}))`;
}

const R = INK_SETTINGS.fire.hearthRoom;
const vec3Of = (color: string): string =>
  `vec3(${hex(color)
    .map((c) => c.toFixed(4))
    .join(', ')})`;

/**
 * L'atelier derrière la baie d'un foyer, peint sur le fond plat de la baie sans texture ni passe
 * (quelques dizaines d'opérations, sur les seuls points de ce fond). Le rayon de vue (caméra
 * orthographique: `-uViewDir` partout) part du fond, file dans l'embrasure (piédroits, seuil)
 * puis dans la pièce jusqu'au sol, à un mur, au plafond ou au fond; chaque surface prend
 * le jour qui entre par la baie (le ton d'ombre de l'ambiance, éteint en profondeur) et la lueur du
 * foyer, posé au fond face à la baie. Les braises du fond rougissent toujours un peu (feu couvert).
 */
/** Une masse de l'atelier (`hearthRoom.mass`, `hood`, `anvil`): coins bas et haut (u, y, d). */
function roomBoxGlsl(box: {
  readonly u: number;
  readonly halfWidth: number;
  readonly back: number;
  readonly depth: number;
  readonly y: readonly [number, number];
}): { lo: string; hi: string } {
  const far = R.reveal + R.depth;
  return {
    lo: `vec3(${(box.u - box.halfWidth).toFixed(3)}, ${box.y[0].toFixed(3)}, ${(far - box.back).toFixed(3)})`,
    hi: `vec3(${(box.u + box.halfWidth).toFixed(3)}, ${box.y[1].toFixed(3)}, ${(far - box.back + box.depth).toFixed(3)})`,
  };
}
const MASS = roomBoxGlsl(R.mass);
const HOOD = roomBoxGlsl(R.hood);
const ANVIL = roomBoxGlsl(R.anvil);

const HEARTH_ROOM = /* glsl */ `
// Entrée du rayon q0 + d (du, dy, 1) dans une boîte (repère de la baie: u, y, profondeur d),
// au-delà de dMin; rend la profondeur d'entrée (1e3 si manquée) et la face touchée (0 avant,
// 1 dessus, 2 flanc).
float roomBox(vec3 q0, float du, float dy, vec3 lo, vec3 hi, float dMin, out float face) {
  face = 0.0;
  vec2 su = abs(du) > 1e-4 ? vec2((lo.x - q0.x) / du, (hi.x - q0.x) / du) : vec2(-1e3, 1e3);
  vec2 sy = abs(dy) > 1e-4 ? vec2((lo.y - q0.y) / dy, (hi.y - q0.y) / dy) : vec2(-1e3, 1e3);
  if (abs(du) <= 1e-4 && (q0.x < lo.x || q0.x > hi.x)) return 1e3;
  vec2 u = vec2(min(su.x, su.y), max(su.x, su.y));
  vec2 y = vec2(min(sy.x, sy.y), max(sy.x, sy.y));
  float enter = max(max(u.x, y.x), lo.z);
  float leave = min(min(u.y, y.y), hi.z);
  if (enter > leave || enter < dMin) return 1e3;
  face = enter == lo.z ? 0.0 : (enter == y.x ? 1.0 : 2.0);
  return enter;
}

// Le segment a -> b traverse-t-il la boîte (lo, hi) ? (ombre d'une masse sur le sol)
float roomBlocked(vec3 a, vec3 b, vec3 lo, vec3 hi) {
  vec3 r = b - a;
  vec3 inv = 1.0 / (r + vec3(1e-5));
  vec3 t1 = (lo - a) * inv;
  vec3 t2 = (hi - a) * inv;
  vec3 tn = min(t1, t2);
  vec3 tf = max(t1, t2);
  float enter = max(max(tn.x, tn.y), max(tn.z, 0.0));
  float leave = min(min(tf.x, tf.y), min(tf.z, 1.0));
  return step(enter, leave);
}

vec3 hearthRoom(vec3 p, vec3 N, vec3 glow, float on) {
  vec2 n = normalize(N.xz + vec2(1e-5, 0.0));
  vec2 t = vec2(-n.y, n.x);
  vec3 r = -uViewDir;
  // Profondeur gagnée par mètre de rayon; pentes latérale et verticale par mètre de profondeur.
  float k = max(-dot(r.xz, n), 0.05);
  // Regard « de théâtre »: la vraie vue du jeu file de biais et de haut, et ne voit que le sol des
  // deux premiers mètres; on la redresse (réglage hearthRoom.peek) pour que la baie montre la pièce.
  float du = dot(r.xz, t) / k * ${R.peek.sideways.toFixed(3)};
  float dy = r.y / k * ${R.peek.plunge.toFixed(3)};
  float u0 = dot(p.xz - uBay.xy, t);
  float y0 = max(p.y - uBay.w, 0.0);
  float hw = uBay.z;
  float E = ${R.reveal.toFixed(3)};
  float dSide = du > 1e-4 ? (hw - u0) / du : (du < -1e-4 ? (-hw - u0) / du : 1e3);
  float dFloor = dy < -1e-4 ? -y0 / dy : 1e3;
  // Les vues du jeu plongent toujours: aucun rayon ne monte au linteau.
  float dT = min(dSide, dFloor);
  vec3 albedo;
  float d;
  float face;
  float coal = 0.0;
  if (dT < E) {
    // Embrasure: pierre de taille, le seuil plus clair (usé) que les piédroits.
    d = dT;
    albedo = ${vec3Of(R.stone)};
    face = dT == dFloor ? 1.1 : 0.75;
  } else {
    float W = ${R.halfWidth.toFixed(3)};
    float dWall = du > 1e-4 ? (W - u0) / du : (du < -1e-4 ? (-W - u0) / du : 1e3);
    float dCeil = dy > 1e-4 ? (${R.ceiling.toFixed(3)} - y0) / dy : 1e3;
    float dBack = E + ${R.depth.toFixed(3)};
    d = min(min(dWall, dFloor), min(dCeil, dBack));
    if (d == dFloor) {
      albedo = ${vec3Of(R.floor)};
      face = 1.0;
    } else if (d == dCeil) {
      albedo = ${vec3Of(R.ceilingColor)};
      face = 0.3;
    } else {
      albedo = ${vec3Of(R.wall)};
      face = 0.6;
    }
    if (d == dBack) {
      vec2 c = (vec2(u0 + du * d, y0 + dy * d) - vec2(0.0, ${R.hearthHeight.toFixed(3)}))
        / vec2(${R.coal[0].toFixed(3)}, ${R.coal[1].toFixed(3)});
      coal = 1.0 - smoothstep(0.6, 1.0, length(c));
    }
  }
  // Masses de l'atelier devant les murs: foyer, hotte (rétrécie vers le haut), enclume.
  vec3 q0 = vec3(u0, y0, 0.0);
  float boxFace = 0.0;
  float shape = 0.0;
  float hitFace = 0.0;
  float dBox = roomBox(q0, du, dy, ${MASS.lo}, ${MASS.hi}, E, hitFace);
  if (dBox < d) {
    d = dBox;
    shape = 1.0;
    boxFace = hitFace;
    albedo = ${vec3Of(R.mass.color)};
  }
  dBox = roomBox(q0, du, dy, ${HOOD.lo}, ${HOOD.hi}, E, hitFace);
  if (dBox < d) {
    float rise = clamp((y0 + dy * dBox - ${R.hood.y[0].toFixed(3)}) / ${(R.hood.y[1] - R.hood.y[0]).toFixed(3)}, 0.0, 1.0);
    float across = mix(${R.hood.halfWidth.toFixed(3)}, ${R.hood.narrow.toFixed(3)}, rise);
    if (abs(u0 + du * dBox - ${R.hood.u.toFixed(3)}) < across) {
      d = dBox;
      shape = 2.0;
      boxFace = hitFace;
      albedo = ${vec3Of(R.hood.color)};
    }
  }
  dBox = roomBox(q0, du, dy, ${ANVIL.lo}, ${ANVIL.hi}, E, hitFace);
  // L'enclume sur son billot, plus étroit qu'elle.
  if (dBox < d && y0 + dy * dBox < ${R.anvil.foot[0].toFixed(3)}
      && abs(u0 + du * dBox - ${R.anvil.u.toFixed(3)}) > ${R.anvil.foot[1].toFixed(3)}) dBox = 1e3;
  if (dBox < d) {
    d = dBox;
    shape = 3.0;
    boxFace = hitFace;
    albedo = ${vec3Of(R.anvil.color)};
  }
  if (shape > 0.5) {
    coal = 0.0;
    face = 0.5;
  }
  vec3 q = vec3(u0 + du * d, y0 + dy * d, d);
  vec3 hearth = vec3(0.0, ${R.hearthHeight.toFixed(3)}, E + ${(R.depth - R.hearthOut).toFixed(3)});
  // Le foyer est large: sa lumière tient d'un mur à l'autre et ne faiblit qu'en venant vers la baie
  // (la vue du jeu, de biais, file le long de la pièce: c'est ce dégradé qu'elle doit lire).
  vec3 off = (q - hearth) * vec3(${R.spread.toFixed(3)}, 1.0, 1.0);
  float fall = exp(-length(off) / ${R.reach.toFixed(3)});
  vec3 day = uShade * (face * ${R.day.toFixed(3)}) * exp(-max(d - 0.1, 0.0) * ${R.dayFall.toFixed(3)});
  // Tache de soleil (revue n° 5, N8): le soleil qui entre par la baie se pose sur le sol de
  // l'embrasure et de l'atelier, découpée par les piédroits et le linteau. La caméra du jeu ne
  // voit de l'atelier que ce sol, sur ses deux premiers mètres: c'est là que la forme doit se lire.
  if (d == dFloor && shape < 0.5) {
    vec3 sunBay = vec3(dot(uSunDir.xz, t), uSunDir.y, -dot(uSunDir.xz, n));
    if (sunBay.y > 0.0 && sunBay.z < -1e-3) {
      float lit = 1.0;
      // Le rayon vers le soleil passe le nu intérieur du mur (profondeur E), puis le nu extérieur.
      for (int i = 0; i < 2; i++) {
        float c = i == 0 ? E : ${(-R.sun.recess).toFixed(3)};
        if (q.z <= c) continue;
        float l = (c - q.z) / sunBay.z;
        lit *= step(abs(q.x + sunBay.x * l), hw) * step(q.y + sunBay.y * l, uBayTop);
      }
      day = mix(day, uLit * ${R.sun.gain.toFixed(3)}, lit * uHatch.w);
    }
  }
  // Saturation douce vers le plafond: le dégradé se lit encore près du feu.
  float heat = pow(on, ${R.onCurve.toFixed(3)}) * ${R.cap.toFixed(3)} * (1.0 - exp(-fall * ${(R.gain / R.cap).toFixed(3)}));
  if (shape > 0.5) {
    // Une masse: sa face avant et ses flancs tournent le dos au feu (contre-jour); seul un dessus
    // proche du foyer le reçoit. Le dessus du foyer porte ses braises.
    heat *= boxFace > 0.5 && boxFace < 1.5 ? ${R.topLit.toFixed(3)} : ${R.backLit.toFixed(3)};
    coal = shape < 1.5 && boxFace > 0.5 && boxFace < 1.5
      && q.y > ${(R.mass.y[1] - R.mass.coalTop).toFixed(3)} ? 1.0 : 0.0;
  } else if (d == dFloor && d > E) {
    // Sol de l'atelier: l'enclume et le foyer lui cachent une part du feu (vu depuis le haut des
    // flammes, au-dessus des braises). L'ombre de l'enclume s'allonge jusqu'au seuil: c'est la
    // silhouette que la caméra du jeu, qui ne voit que le sol derrière la baie, peut lire.
    vec3 flame = hearth + vec3(0.0, ${R.flameAbove.toFixed(3)}, 0.0);
    float hidden = max(
      roomBlocked(q, flame, ${ANVIL.lo}, ${ANVIL.hi}),
      roomBlocked(q, flame, ${MASS.lo}, ${MASS.hi}));
    heat *= mix(1.0, ${R.shadowKeep.toFixed(3)}, hidden);
  }
  vec3 color = albedo * (day + glow * heat);
  // Le trait de l'arête où l'embrasure débouche dans l'atelier.
  color = mix(color, uInk, (1.0 - smoothstep(0.0, 0.03, abs(dT - E))) * 0.8);
  float burn = max(on, ${R.banked.toFixed(3)});
  vec3 hot = mix(glow, ${vec3Of(R.coalCore)}, smoothstep(0.75, 1.0, coal) * burn);
  return mix(clamp(color, 0.0, 1.0), clamp(hot, 0.0, 1.0), coal * burn);
}
`;

const VOLUME_VERTEX = /* glsl */ `
in vec4 aInk;
#ifdef CROWD
${CROWD_POSE_GLSL}
${CROWD_TINT_GLSL}
#endif
uniform vec3 uTint;
uniform float uRise;
uniform vec4 uOwn;
out vec3 vWorld;
out vec3 vLocal;
out vec3 vNormal;
out vec3 vColor;
out float vFoot;
flat out vec4 vMeta;
flat out float vSwap;
// Sol en relief: 1 + la distance à l'eau (m, bornée à 2) du point affiché; 0: sol sans berge.
out float vShore;
// Feux: x place du sommet du pied à la pointe d'une langue, y battement (braise: sa phase).
out vec2 vFire;
uniform vec4 uInner;
#if defined(CHARACTER) || defined(ATLAS)
  flat out vec2 vAnchor;
  uniform vec2 uScreen;
#endif
#ifdef ATLAS
  in vec2 aFaceUv;
  out vec2 vUv;
  out vec2 vFaceUv;
  uniform sampler2D uAtlas;
#endif
#ifdef FACADE
  // Façade peinte (ADR 0027): variante, rez-de-chaussée, étage, travée; place le long du lot,
  // porte, tirage du lot et codes de ses travées marchandes.
  in vec4 aFacade;
  in vec4 aSpan;
  flat out vec4 vFacade;
  flat out vec3 vFacadeKey;
  out float vFacadeU;
#endif
${SWAY}
${FIRE}
${FUSED}
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <batching_pars_vertex>
vec3 toScreen(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main() {
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #ifdef CROWD
    // Passant de la foule: jambes et bras balancés selon sa phase de marche (ADR 0026).
    transformed = crowdPose(transformed, aCrowdPart, aCrowdStep);
    objectNormal = crowdNormal(objectNormal, aCrowdPart, aCrowdStep);
  #endif
  #ifdef FACADE
    vFacade = aFacade;
    vFacadeKey = aSpan.yzw;
    vFacadeU = aSpan.x;
  #endif
  #ifdef ATLAS
    vUv = uv;
    vFaceUv = aFaceUv;
    // Relief des vêtements: la hauteur peinte dans l'atlas (canal alpha) pousse les sommets.
    transformed += normalize(objectNormal) * (textureLod(uAtlas, uv, 0.0).a - 0.44) * aInk.x;
  #endif
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  mat4 model = modelMatrix;
  #ifdef USE_INSTANCING
    model = modelMatrix * instanceMatrix;
  #endif
  // Végétation d'une tuile regroupée en un seul maillage: la pose de chaque exemplaire.
  #ifdef USE_BATCHING
    #include <batching_vertex>
    model = modelMatrix * batchingMatrix;
  #endif
  // Langue de feu: plus elle monte, plus elle ondule et s'étire; son pied ne bouge pas (il tient
  // aux bûches). Phase tirée de la place de l'objet (deux marmites ne dansent pas ensemble) et du
  // numéro de la langue. Éteinte (lampe éteinte), elle se couche à son pied et n'est plus dessinée.
  float fireOn = uInner.x > 1.5 ? uInner.w : 1.0;
  bool tongue = aInk.z > ${String(KIND.fire - 0.5)} && aInk.z < ${String(KIND.fire + 0.5)};
  float seat = model[3].x * 2.37 + model[3].z * 3.53;
  // Foyer d'un bâtiment (uInner.x à 1): une seule phase, celle de sa place, que la flaque posée
  // devant sa baie reprend côté processeur (Lamp.emberPhase).
  vFire = vec2(0.0, seat + (uInner.x > 0.5 && uInner.x < 1.5 ? 0.0 : aInk.w * 2.399));
  if (tongue) {
    float tall = floor(aInk.x) * 0.01;
    float along = fract(aInk.x);
    float own = seat + aInk.w * 2.399;
    float beat = fireBeat(seat) * 0.6 + fireBeat(own) * 0.4;
    float lift = along * tall;
    transformed.y += lift * (${INK_SETTINGS.fire.stretch.toFixed(3)} * beat * uFire.x - (1.0 - fireOn));
    float lean = along * along * tall * ${INK_SETTINGS.fire.sway.toFixed(3)} * uFire.x;
    transformed.x += lean * sin(uTime * 6.1 + own * 1.3 - along * 2.2);
    transformed.z += lean * cos(uTime * 4.7 + own * 0.8 - along * 1.9);
    vFire = vec2(along, beat);
  }
  vec4 world = model * vec4(transformed, 1.0);
  vec3 origin = model[3].xyz;
  vec3 scale2 = vec3(dot(model[0].xyz, model[0].xyz), dot(model[1].xyz, model[1].xyz), dot(model[2].xyz, model[2].xyz));
  vec3 local = position;
  #if !defined(USE_INSTANCING) && !defined(USE_BATCHING) && !defined(USE_SKINNING)
    if (fusedPose()) {
      origin = (modelMatrix * vec4(aPose.xyz, 1.0)).xyz;
      scale2 = vec3(aPoseScale * aPoseScale);
      local = fusedLocal(position);
    }
  #endif

  // Au-delà de 15 (feu, braise), la nature n'a pas de bascule des traits.
  float swap = step(7.5, aInk.z) * step(aInk.z, 15.5);
  float kind = aInk.z - swap * 8.0;
  float code = aInk.y;
  float sizeBits = floor(code / 64.0);
  float number = code - sizeBits * 64.0;
  float part = aInk.w;
  if (code < 0.5) {
    // Forme unité instanciée: sa classe de taille se lit dans l'échelle de l'instance.
    float diagonal = sqrt(scale2.x + scale2.y + scale2.z);
    sizeBits = diagonal >= 2.5 ? 0.0 : (diagonal >= 1.0 ? 1.0 : (diagonal >= 0.4 ? 2.0 : 3.0));
    part = sizeBits * 64.0 + 1.0;
  }
  // Le numéro tourne d'une place à l'autre: deux exemplaires voisins du même modèle ont chacun
  // leur contour.
  float turn = fract(sin(dot(origin.xz, vec2(12.9898, 78.233)) + origin.y * 37.719) * 43758.5453);
  // Le dallage des rues (numéro 63) garde le sien: la passe de contour le reconnaît.
  if (number < ${String(PAVING_PIECE)}.0 - 0.5) number = mod(number + floor(turn * 61.0), 62.0) + 1.0;
  float piece = uOwn.x > 0.5 ? uOwn.x : sizeBits * 64.0 + number;
  if (uOwn.y > 0.5) part = ${String(SLEEK_PART + 64)}.0;
  vShore = 0.0;
  if (kind > 4.5 && kind < 6.5) {
    // Sol et eau: ni pièce ni morceau, le contour ne les cerne pas. Le quatrième nombre du sol
    // porte sa distance à l'eau.
    vShore = aInk.w;
    piece = 0.0;
    part = 0.0;
  }
  vFoot = world.y - origin.y + uRise;
  vLocal = world.xyz - origin;
  #if defined(CHARACTER) || defined(ATLAS)
    // Ancre des hachures du personnage: elles le suivent sans glisser, à pas constant à l'écran.
    vec4 anchor = projectionMatrix * viewMatrix * vec4(origin, 1.0);
    vAnchor = (anchor.xy / anchor.w * 0.5 + 0.5) * uScreen;
  #else
    world.xyz = sway(world.xyz, origin, kind, vFoot, local);
  #endif
  vWorld = world.xyz;
  vNormal = normalize(mat3(model) * (objectNormal / max(scale2, vec3(1e-8))));
  vec3 tint = uTint;
  #ifdef USE_COLOR
    tint *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    tint *= instanceColor;
  #endif
  #ifdef CROWD
    tint *= crowdTint(aCrowdPart.x, aCrowdLook);
  #endif
  vColor = toScreen(tint);
  vMeta = vec4(aInk.x, piece, kind, part);
  // Le premier nombre d'une langue de feu porte sa hauteur, pas une couche de traits.
  if (tongue) vMeta.x = 0.0;
  vSwap = swap;
  gl_Position = projectionMatrix * viewMatrix * world;
  if (tongue && fireOn < 0.02) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #if !defined(USE_INSTANCING) && !defined(USE_BATCHING) && !defined(USE_SKINNING)
    // Exemplaire caché d'une végétation fusionnée: ses sommets sortent du champ.
    if (fusedPose() && aPoseScale < 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #endif
}
`;

const VOLUME_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec3 vWorld;
in vec3 vLocal;
in vec3 vNormal;
in vec3 vColor;
in float vFoot;
flat in vec4 vMeta;
flat in float vSwap;
in float vShore;
in vec2 vFire;
uniform vec4 uWindowGlow;
uniform vec4 uGlint;
uniform vec4 uFlameGlow;
uniform vec3 uViewDir;
uniform vec3 uDetail;
uniform vec4 uCharacter;
uniform vec4 uRim;
uniform vec4 uInner;
uniform float uOpacity;
uniform float uFaded;
uniform float uPixel;
uniform vec4 uGlow;
uniform vec4 uOwn;
uniform vec4 uBay;
uniform float uBayTop;
uniform vec4 uGrassTint;
uniform vec4 uLeafTintA;
uniform vec4 uLeafTintB;
uniform vec4 uSnow;
uniform vec4 uSeason;
#if defined(CHARACTER) || defined(ATLAS)
  flat in vec2 vAnchor;
#endif
#ifdef ATLAS
  in vec2 vUv;
  in vec2 vFaceUv;
  uniform sampler2D uAtlas;
  uniform sampler2D uTraits;
  uniform float uCell;
  uniform vec2 uTraitGrid;
#else
  uniform sampler2D uGroundMap;
  uniform vec4 uGroundRect;
  uniform sampler2D uGroundShiftMap;
  uniform vec4 uGroundShift;
  uniform vec4 uGroundFallback;
  uniform vec4 uGroundTones;
  uniform vec3 uWater;
  // Limites de sol adoucies et chemins lissés: le sol affiché en g est celui de la grille en
  // g + décalage(g). Le décalage est rangé par noeud d'un treillis (octet 128: nul), lu en
  // filtrage linéaire (Relief.groundShiftBytes).
  vec2 groundPoint(vec2 g) {
    if (uGroundShift.x <= 0.0) return g;
    vec2 d = texture(uGroundShiftMap, g * uGroundShift.xy + uGroundShift.zw).rg * 255.0 - 128.0;
    return g + d * ${(GROUND_SHIFT_SPAN / 127).toFixed(6)};
  }
  // Deux points (m) tombent-ils dans la même case de la carte du sol ? La carte se lit au plus
  // proche: une seule lecture vaut alors pour les deux. À moins d'un centième de case d'un bord,
  // on ne se prononce pas (le choix de la case y dépend de l'arrondi du processeur graphique).
  bool sameGroundCell(vec2 a, vec2 b) {
    vec2 size = vec2(textureSize(uGroundMap, 0));
    vec2 ta = (a * uGroundRect.zw + uGroundRect.xy) * size;
    vec2 tb = (b * uGroundRect.zw + uGroundRect.xy) * size;
    vec2 edge = min(min(fract(ta), 1.0 - fract(ta)), min(fract(tb), 1.0 - fract(tb)));
    return floor(ta) == floor(tb) && min(edge.x, edge.y) > 0.01;
  }
  // La case lue est-elle de l'eau ? (bit 5 de l'alpha de la carte du sol)
  float waterCell(vec2 p) {
    float code = floor(texture(uGroundMap, p * uGroundRect.zw + uGroundRect.xy).a * 255.0 + 0.5);
    return step(31.5, mod(code, 64.0));
  }
  ${SHELTER_GLSL}
#endif
${LIGHTING}
${FIRE}
${HEARTH_ROOM}
// Teintes un peu poussées: de haut et de loin, chaque personnage se lit à sa couleur.
vec3 pushed(vec3 c) {
  return clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uCharacter.z) * uCharacter.w, 0.0, 1.0);
}
// Teinte de saison: la couleur visée (ramenée à une clarté de 1) à la clarté de la couleur du
// modèle, pour la part t.a. Le relief peint et les tons de la lumière restent ceux du modèle. Une
// couleur presque grise (pétales blancs, pierre) n'est pas une verdure: elle reste la sienne.
vec3 seasonTint(vec3 c, vec4 t) {
  float top = max(max(c.r, c.g), max(c.b, 1e-3));
  float sat = (top - min(c.r, min(c.g, c.b))) / top;
  return mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * t.rgb, t.a * smoothstep(0.12, 0.3, sat));
}
// Bruit de valeur sans texture (hachage arithmétique): de 0 à 1, une maille par unité.
float cellHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cellHash(i), cellHash(i + vec2(1.0, 0.0)), f.x),
    mix(cellHash(i + vec2(0.0, 1.0)), cellHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Part de la neige qui tient sur une couche de sol (un sol posé par l'homme est piétiné).
float snowLayer(float layer) {
  ${snowLayerGlsl()}
}
#ifdef FACADE
uniform sampler2D uFacades;
// Atlas des façades: colonnes (variantes), rangées, marge d'une case (part de la case), part des
// fenêtres allumées en pleine nuit.
uniform vec4 uFacadeAtlas;
flat in vec4 vFacade;
flat in vec3 vFacadeKey;
in float vFacadeU;
// Heure du jeu (minutes depuis minuit, dans x): les aiguilles des cadrans peints.
uniform vec4 uClock;
uniform vec4 uHouses;
// Trait d'une bande de largeur w (unités de d) sur une distance d, adouci sur un point (px).
float paintLine(float d, float w, float px) {
  return 1.0 - smoothstep(w * 0.5 - px * 0.5, w * 0.5 + px * 0.5, d);
}
// Distance d'un point au segment de l'origine à b.
float segmentDistance(vec2 p, vec2 b) {
  float h = clamp(dot(p, b) / dot(b, b), 0.0, 1.0);
  return length(p - b * h);
}
// Pan de zinc: bandes de ${CITY_SETTINGS.zinc.seam.toFixed(2)} m dans le sens de la pente, un joint debout
// entre deux (trait sombre côté ombre, filet clair côté jour), une teinte à peine changeante d'une
// bande à l'autre, et de loin en loin une tabatière. Aucune lecture de texture. Les joints
// s'effacent vers la teinte moyenne quand une bande tient en moins de quelques points.
vec3 zincPaint(float pxBand, float pxSlope, out float ink) {
  float s = vFacadeU / ${CITY_SETTINGS.zinc.seam.toFixed(3)};
  float k = floor(s);
  float f = fract(s);
  float seed = vFacade.w;
  float slope = clamp((vWorld.y - vFacade.y) / max(vFacade.z - vFacade.y, 0.01), 0.0, 1.0);
  vec3 c = vColor * (1.0 + (cellHash(vec2(k * 1.13, seed * 91.0 + 3.0)) - 0.5) * ${(CITY_SETTINGS.zinc.sheetTone * 2).toFixed(3)});
  float show = 1.0 - smoothstep(0.12, 0.3, pxBand);
  float w = ${CITY_SETTINGS.zinc.seamPx.toFixed(2)} * pxBand;
  float seam = paintLine(min(f, 1.0 - f), w, pxBand);
  float glint = paintLine(abs(f - w * 1.6), w, pxBand);
  c = mix(c, c * 1.16, glint * show * 0.6);
  ink = seam * show * ${CITY_SETTINGS.zinc.seamInk.toFixed(2)};
  if (seed >= 0.0
      && cellHash(vec2(k * 2.71 + 5.0, seed * 37.0)) < ${CITY_SETTINGS.zinc.skylight.share.toFixed(3)}) {
    // Tabatière: un châssis vitré couché dans la bande, cadre au trait.
    float m = 0.5 - ${(CITY_SETTINGS.zinc.skylight.width / CITY_SETTINGS.zinc.seam / 2).toFixed(3)};
    float from = ${CITY_SETTINGS.zinc.skylight.from.toFixed(3)};
    float to = ${CITY_SETTINGS.zinc.skylight.to.toFixed(3)};
    float inside = step(m, f) * step(f, 1.0 - m) * step(from, slope) * step(slope, to);
    float edge = max(paintLine(min(abs(f - m), abs(f - 1.0 + m)), pxBand * 1.5, pxBand) * step(from, slope) * step(slope, to),
      paintLine(min(abs(slope - from), abs(slope - to)), pxSlope * 1.5, pxSlope) * step(m, f) * step(f, 1.0 - m));
    c = mix(c, ${vec3Of(CITY_SETTINGS.zinc.skylight.glass)}, inside);
    ink = max(ink, edge * show);
  }
  return c;
}
// Dalle de gravillon: un tirage par grain, quelques grains sombres, une ondulation large; fondu
// vers la teinte moyenne quand un grain tient en moins d'un point.
vec3 gravelPaint(float pxGrain) {
  vec2 g = vWorld.xz / ${CITY_SETTINGS.terrace.gravel.grain.toFixed(3)};
  float h = cellHash(floor(g) + vFacade.w * 17.0);
  float show = 1.0 - smoothstep(0.5, 1.0, pxGrain);
  float tone = (h - 0.5) * ${(CITY_SETTINGS.terrace.gravel.tone * 2).toFixed(3)} - step(1.0 - ${CITY_SETTINGS.terrace.gravel.dark.toFixed(3)} * 0.25, h) * 0.18;
  float wide = (valueNoise(vWorld.xz * 0.35) - 0.5) * 0.08;
  return vColor * (1.0 + tone * show + wide);
}
// Cadran d'horloge peint au point p (repère du centre, m), de rayon R: pourtour de pierre, cadran
// clair cerclé, douze index, deux aiguilles à l'heure du jeu. « lit »: le cadran s'allume la nuit,
// pas les aiguilles.
void dialPaint(vec2 p, float R, float px, inout vec3 c, inout float ink, inout float lit) {
  float r = length(p);
  if (r < R * 1.22 + px) {
    float surround = 1.0 - smoothstep(R * 1.2 - px, R * 1.2 + px, r);
    c = mix(c, ${vec3Of(LANDMARK_SETTINGS.tower.trim)}, surround);
    float face = 1.0 - smoothstep(R - px, R + px, r);
    c = mix(c, ${vec3Of(LANDMARK_SETTINGS.tower.dial.face)}, face);
    float ring = paintLine(abs(r - R), R * 0.07, px) + paintLine(abs(r - R * 1.2), R * 0.035, px);
    float a = atan(p.x, p.y);
    float tick = abs(fract(a / 0.5235988 + 0.5) - 0.5) * 0.5235988 * r;
    float ticks = paintLine(tick, R * 0.06, px) * step(R * 0.74, r) * step(r, R * 0.9);
    float minutes = mod(uClock.x, 720.0);
    float ha = minutes / 720.0 * 6.2831853;
    float ma = mod(uClock.x, 60.0) / 60.0 * 6.2831853;
    float hands = max(paintLine(segmentDistance(p, vec2(sin(ha), cos(ha)) * R * 0.52), R * 0.09, px),
      paintLine(segmentDistance(p, vec2(sin(ma), cos(ma)) * R * 0.8), R * 0.055, px));
    float pen = clamp(max(max(ring, ticks), hands), 0.0, 1.0);
    c = mix(c, ${vec3Of(LANDMARK_SETTINGS.tower.dial.hands)}, pen * face);
    ink = max(ink, ring);
    lit = face * (1.0 - pen) * uWindowGlow.a;
  }
}
// Face d'une tour d'horloge: assises de pierre, chaînes d'angle, et le cadran (pourtour de pierre,
// cadran clair cerclé, douze index, deux aiguilles à l'heure du jeu). « lit »: le cadran s'allume
// la nuit, pas les aiguilles.
vec3 towerPaint(float pxU, float pxY, out float ink, out float lit) {
  float u = vFacadeU;
  float y = vWorld.y;
  float width = vFacadeKey.x;
  float course = ${LANDMARK_SETTINGS.tower.course.toFixed(3)};
  float row = floor(y / course);
  vec3 c = vColor;
  // Chaînes d'angle: un bloc long, un bloc court, d'une assise à l'autre.
  float quoin = mix(0.75, 0.45, mod(row, 2.0));
  float corner = max(step(u, quoin), step(width - quoin, u));
  c = mix(c, ${vec3Of(LANDMARK_SETTINGS.tower.trim)}, corner);
  ink = paintLine(abs(fract(y / course + 0.5) - 0.5) * course, 0.02, pxY) * 0.35;
  ink = max(ink, corner * paintLine(min(abs(u - quoin), abs(width - quoin - u)), 0.025, pxU) * 0.6);
  vec2 p = vec2(u - width * 0.5, y - vFacade.y);
  float px = max(pxU, pxY);
  lit = 0.0;
  dialPaint(p, vFacade.z, px, c, ink, lit);
  return c;
}
// Fronton de gare (pentagone peint): assises de pierre claire, rampants et base du fronton en
// bandeau clair cerné, le nom de la gare sur son bandeau sombre (rangée des noms de l'atlas,
// rangée en bandes, une lecture), et l'horloge dans le tympan, éclairée la nuit comme celle de
// la tour. vFacade: pied de l'attique, hauteur de l'attique, colonne du nom; vFacadeKey: largeur,
// hauteur du fronton.
vec3 frontonPaint(float pxU, float pxY, vec2 signDx, vec2 signDy, vec2 signAt, out float ink, out float lit) {
  float u = vFacadeU;
  float y = vWorld.y - vFacade.y;
  float width = vFacadeKey.x;
  float attic = vFacade.z;
  float peak = vFacadeKey.y;
  float course = ${CITY_SETTINGS.station.fronton.course.toFixed(3)};
  vec3 c = vColor;
  float px = max(pxU, pxY);
  ink = paintLine(abs(fract(y / course + 0.5) - 0.5) * course, 0.02, pxY) * 0.3;
  lit = 0.0;
  // Bandeaux: la base du fronton (au-dessus de l'attique) et les deux rampants.
  float halfW = width * 0.5;
  float slopeY = attic + peak * (1.0 - abs(u - halfW) / max(halfW, 0.01));
  float rake = (slopeY - y) * halfW / length(vec2(halfW, peak));
  float above = step(attic, y);
  float trim = max(step(abs(y - attic - 0.18), 0.18), step(rake, 0.34) * above);
  c = mix(c, ${vec3Of(CITY_SETTINGS.station.fronton.trim)}, trim);
  ink *= 1.0 - trim;
  ink = max(ink, paintLine(abs(rake - 0.34), 0.03, px) * above);
  ink = max(ink, paintLine(abs(y - attic - 0.36), 0.03, pxY) * step(0.34, rake));
  ink = max(ink, paintLine(abs(y - attic), 0.035, pxY));
  // Nom peint, dans l'attique.
  float margin = ${CITY_SETTINGS.station.fronton.band.margin.toFixed(3)};
  float inset = ${CITY_SETTINGS.station.fronton.band.inset.toFixed(3)};
  if (y > inset && y < attic - inset && u > margin && u < width - margin) {
    vec4 texel = textureGrad(uFacades, signAt, signDx, signDy);
    c = texel.rgb;
  }
  ink = max(ink, paintLine(min(abs(y - inset), abs(y - attic + inset)), 0.03, pxY) * step(margin, u) * step(u, width - margin));
  // Horloge dans le tympan.
  float R = peak * ${CITY_SETTINGS.station.fronton.dial.radius.toFixed(3)};
  vec2 p = vec2(u - halfW, y - attic - peak * ${CITY_SETTINGS.station.fronton.dial.center.toFixed(3)});
  dialPaint(p, R, px, c, ink, lit);
  return c;
}
// Étalage ou enseigne sous la lumière du dedans.
vec3 shopGlow(vec3 c) {
  return min(c * vec3(${SHOP_SETTINGS.night.tint.map((x) => x.toFixed(3)).join(', ')}) + uWindowGlow.rgb * ${SHOP_SETTINGS.night.warmth.toFixed(3)}, 1.0);
}
// Emprise d'un immeuble effacé: pierre sombre hachurée en biais, comme un plan coupé.
vec3 hollowPaint(float pxGrain, out float ink) {
  float pas = ${CITY_SETTINGS.hollow.hatch.step.toFixed(2)};
  float d = abs(fract(dot(vWorld.xz, vec2(0.95, 0.31)) / pas + 0.5) - 0.5) * pas;
  ink = paintLine(d, 0.035, pxGrain * ${CITY_SETTINGS.terrace.gravel.grain.toFixed(3)}) * ${CITY_SETTINGS.hollow.hatch.ink.toFixed(2)};
  return vColor;
}
// Couleur peinte du point d'une façade: la travée et l'étage où il tombe choisissent la case de
// l'atlas (vitrine ou porte au rez-de-chaussée, balcon au premier, étage courant au-dessus); une
// seule lecture. « lit »: 1 sur une vitre allumée (masque de l'atlas, tirage par fenêtre).
// « ink »: trait peint hors atlas (joints du zinc, cadran), mêlé à l'encre comme celui des couches.
// Les autres natures (zinc, gravillon, tour, aplat) se peignent sans lire l'atlas.
// « glow »: teinte de la vitre allumée: la lueur unie d'une fenêtre, ou l'étalage éclairé du dedans.
vec3 facadePaint(out float lit, out float ink, out vec3 glow) {
  lit = 0.0;
  ink = 0.0;
  glow = uWindowGlow.rgb;
  float bay = max(vFacade.w, 0.01);
  float s = vFacadeU / bay;
  float nb = floor(s);
  float y = vWorld.y;
  float ground = max(vFacade.y, 0.01);
  float storey = max(vFacade.z, 0.01);
  float tall = y < ground ? ground : storey;
  // Dérivées prises hors des branches, sur des coordonnées continues.
  vec2 cont = vec2(s, y / tall) / uFacadeAtlas.xy;
  vec2 contDx = dFdx(cont);
  vec2 contDy = dFdy(cont);
  float pxU = fwidth(vFacadeU);
  float pxY = fwidth(y);
  float pxGrain = length(fwidth(vWorld.xz)) / ${CITY_SETTINGS.terrace.gravel.grain.toFixed(3)};
  float slope = (y - vFacade.y) / max(vFacade.z - vFacade.y, 0.01);
  float pxSlope = fwidth(slope);
  // Bandeau du nom d'un fronton: place dans la bande (de 0 à 1), rangée en bandes d'une case
  // (la première en haut); dérivées prises ici, hors des branches.
  float strips = ${CITY_SETTINGS.station.sign.strips.toFixed(1)};
  float bandU = (vFacadeU - ${CITY_SETTINGS.station.fronton.band.margin.toFixed(3)}) / max(vFacadeKey.x - ${(2 * CITY_SETTINGS.station.fronton.band.margin).toFixed(3)}, 0.01);
  float bandV = (vWorld.y - vFacade.y - ${CITY_SETTINGS.station.fronton.band.inset.toFixed(3)}) / max(vFacade.z - ${(2 * CITY_SETTINGS.station.fronton.band.inset).toFixed(3)}, 0.01);
  vec2 signCont = vec2(bandU * strips, bandV / strips) / uFacadeAtlas.xy;
  vec2 signDx = dFdx(signCont);
  vec2 signDy = dFdy(signCont);
  float strip = clamp(floor(bandU * strips), 0.0, strips - 1.0);
  vec2 signCell = vec2(fract(bandU * strips), (strips - 1.0 - strip + clamp(bandV, 0.04, 0.96)) / strips);
  vec2 signAt = (vec2(max(vFacade.w, 0.0), ${String(FACADE_ROWS.sign)}.0) + clamp(signCell, vec2(uFacadeAtlas.z), vec2(1.0 - uFacadeAtlas.z))) / uFacadeAtlas.xy;
  float kind = vFacade.x;
  // Rang du commerce tenu (0: aucun), et tirage du lot (\`GeometryBuilder.facade\`).
  int slot = int(floor(vFacadeKey.y));
  float draw = fract(vFacadeKey.y);
  float house = slot > 0 && slot < ${String(NEVER_LIT)} ? uHouses[slot - 1] : 0.0;
  if (kind < ${(PAINTED_KIND.hollow + 0.5).toFixed(1)}) return hollowPaint(pxGrain, ink);
  if (kind < ${(PAINTED_KIND.plaque + 0.5).toFixed(1)}) {
    lit = house * uWindowGlow.a;
    if (vFacade.w < 0.0) return vColor;
    vec3 name = textureGrad(uFacades, signAt, signDx, signDy).rgb;
    glow = shopGlow(name);
    return name;
  }
  if (kind < ${(PAINTED_KIND.fronton + 0.5).toFixed(1)}) return frontonPaint(pxU, pxY, signDx, signDy, signAt, ink, lit);
  if (kind < ${(PAINTED_KIND.plain + 0.5).toFixed(1)}) return vColor;
  if (kind < ${(PAINTED_KIND.tower + 0.5).toFixed(1)}) return towerPaint(pxU, pxY, ink, lit);
  if (kind < ${(PAINTED_KIND.gravel + 0.5).toFixed(1)}) return gravelPaint(pxGrain);
  if (kind < ${(PAINTED_KIND.zinc + 0.5).toFixed(1)})
    return zincPaint(pxU / ${CITY_SETTINGS.zinc.seam.toFixed(3)}, pxSlope, ink);
  float held = step(${(HOUSE_SHIFT - 0.5).toFixed(1)}, kind);
  kind -= held * ${HOUSE_SHIFT.toFixed(1)};
  float station = step(${(STATION_SHIFT - 0.5).toFixed(1)}, kind);
  float edifice = step(${(EDIFICE_SHIFT - 0.5).toFixed(1)}, kind) * (1.0 - station);
  float column = kind - edifice * ${EDIFICE_SHIFT.toFixed(1)} - station * ${STATION_SHIFT.toFixed(1)};
  float level = y < ground ? 0.0 : 1.0 + floor((y - ground) / storey);
  float t = y < ground ? y / ground : fract((y - ground) / storey);
  float row = ${String(FACADE_ROWS.floor)}.0;
  float shop = 0.0;
  if (level < 0.5) {
    // Rez-de-chaussée: chaque travée marchande a son code (4 bits, \`devantures.ts\`): 0 une porte
    // d'immeuble, sinon le genre de commerce plus un, dont la case ne dépend pas de la variante.
    // Un entier exact, lu sans arrondi: 0,5 de plus près de 2^24 donnerait le code voisin.
    // Un édifice: porte monumentale à la porte, grandes baies ailleurs.
    float doorBay = vFacadeKey.x < 0.0 ? -10.0 : floor(vFacadeKey.x / bay);
    float atDoor = step(abs(nb - doorBay), 0.5);
    int code = int((uint(vFacadeKey.z) >> (4u * uint(clamp(nb, 0.0, ${(SHOP_LIMITS.bays - 1).toFixed(1)})))) & 15u);
    row = ${String(FACADE_ROWS.entry)}.0;
    if (code > 0 && edifice + station < 0.5) {
      shop = 1.0;
      int line = (code - 1) / ${String(FACADE_ORDER.length)};
      column = float((code - 1) - line * ${String(FACADE_ORDER.length)});
      row = line == 0 ? ${String(FACADE_ROWS.shop)}.0 : float(${String(FACADE_ROW_COUNT)} + line - 1);
    }
    if (edifice > 0.5)
      row = atDoor > 0.5 ? ${String(FACADE_ROWS.portal)}.0 : ${String(FACADE_ROWS.hall)}.0;
    if (station > 0.5)
      row = atDoor > 0.5 ? ${String(FACADE_ROWS.porch)}.0 : ${String(FACADE_ROWS.arcade)}.0;
  } else if (station > 0.5) row = ${String(FACADE_ROWS.station)}.0;
  else if (level < 1.5) row = ${String(FACADE_ROWS.balcony)}.0;
  float across = fract(s);
  if (held > 0.5 && shop > 0.5) {
    // Commerce tenu: son nom est sur un bandeau posé devant. Dessous, le bois nu de l'enseigne et
    // de la travée de porte (l'immeuble effacé laisse tout voir à travers).
    float atDoor = step(0.0, vFacadeKey.x) * step(abs(nb - floor(vFacadeKey.x / bay)), 0.5);
    float under = step(${SHOP_SIGN[0].toFixed(3)}, t) * step(t, ${SHOP_SIGN[1].toFixed(3)});
    if (under + atDoor > 0.5) {
      across = 0.04;
      t = ${((SHOP_SIGN[0] + SHOP_SIGN[1]) / 2).toFixed(3)};
    }
  }
  vec2 cell = clamp(vec2(across, t), vec2(uFacadeAtlas.z), vec2(1.0 - uFacadeAtlas.z));
  vec2 uv = (vec2(column, row) + cell) / uFacadeAtlas.xy;
  vec4 texel = textureGrad(uFacades, uv, contDx, contDy);
  float pick = cellHash(vec2(nb * 1.31 + draw * 53.0, level * 7.13 + draw * 11.0));
  // Une vitrine: toutes éclairées jusqu'à la fermeture, puis quelques veilleuses; l'étalage reste
  // lisible sous la lumière du dedans, sans autre lecture que celle de la case.
  // Une boutique anonyme ouvre et ferme à quelques minutes de sa voisine, toujours les mêmes.
  float shift = (fract(pick * 7.7) - 0.5) * ${SHOP_SETTINGS.night.spread.toFixed(1)};
  float open = step(${SHOP_SETTINGS.night.opens.toFixed(1)} + shift, uClock.x) * step(uClock.x + 0.01, ${SHOP_SETTINGS.night.closes.toFixed(1)} + shift);
  float share = shop > 0.5 ? mix(${SHOP_SETTINGS.night.late.toFixed(3)}, 1.01, open) : uFacadeAtlas.w;
  lit = step(0.5, texel.a) * step(pick, share * uWindowGlow.a);
  if (shop > 0.5 && slot > 0) lit = step(0.5, texel.a) * step(pick, uWindowGlow.a) * house;
  if (shop > 0.5) glow = shopGlow(texel.rgb);
  return texel.rgb;
}
#endif
#if defined(CHARACTER) || defined(ATLAS)
// Personnage: ni noir plein ni hachure du décor, des aplats francs et une ombre relevée; un
// troisième ton dans les creux, des hachures de près seulement, ancrées à lui, et un liseré
// clair du côté du soleil qui détache sa silhouette du décor.
vec3 figure(vec3 skin, vec3 N, vec3 lightN, float body) {
  vec3 color = inkLight(pushed(skin), vWorld, N, lightN, vFoot, 0.0, max(uCharacter.x, 1.0 - body));
  float ndl = dot(lightN, uSunDir);
  color *= mix(1.0, 0.82, smoothstep(-0.42, -0.5, ndl) * body);
  vec2 q = gl_FragCoord.xy - vAnchor;
  float stripe = fract((q.x - q.y * 0.85) / (5.5 * uPixel));
  float pen = smoothstep(-0.25, -0.8, ndl);
  color = mix(color, uInk, step(stripe, 0.3 * pen) * uDetail.z * body * 0.8);
  float rim = smoothstep(0.56, 0.64, 1.0 - dot(N, uViewDir)) * smoothstep(0.0, 0.12, dot(N, uSunDir));
  // Le liseré clair est sa couleur éclaircie le jour; la nuit il prend la teinte froide de
  // l'ambiance, qui détache la silhouette hors des flaques de lumière.
  vec3 edge = mix(min(color * 1.35 + 0.08, vec3(1.0)), uRim.rgb, uRim.a);
  return mix(color, edge, rim * uCharacter.y);
}
#endif
void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 color;
  // Part de l'opacité gardée (houppier effacé: voir plus bas).
  float keptAlpha = 1.0;
  #if defined(ATLAS)
    // Personnage à atlas: couleur, plis et hauteur viennent de son atlas (les niveaux de loin
    // sont des aplats: le détail s'efface de lui-même quand la vue s'élargit).
    vec4 texel = texture(uAtlas, vUv, -1.0);
    vec3 skin = texel.rgb;
    float body = vMeta.z;
    bool onFace = vFaceUv.x > 0.0 && vFaceUv.x < 1.0 && vFaceUv.y > 0.0 && vFaceUv.y < 1.0;
    // Traits à la plume du visage: lus un niveau et demi plus fin, épaissis en prenant le plus
    // fort de cinq points voisins (un demi-point d'écran autour).
    vec2 cell = vec2(mod(uCell, uTraitGrid.x), floor(uCell / uTraitGrid.x));
    vec2 fuv = (vFaceUv + cell) / uTraitGrid;
    vec2 fdx = dFdx(fuv) * 0.6;
    vec2 fdy = dFdy(fuv) * 0.6;
    if (onFace) {
      vec4 face = texture(uTraits, fuv, -1.5);
      float around = max(
        max(texture(uTraits, fuv + fdx, -1.5).a, texture(uTraits, fuv - fdx, -1.5).a),
        max(texture(uTraits, fuv + fdy, -1.5).a, texture(uTraits, fuv - fdy, -1.5).a));
      float line = clamp(max(face.a, around * 0.9) * 1.6, 0.0, 1.0);
      vec3 pen = mix(uInk * 1.5, face.rgb, smoothstep(0.1, 0.6, face.a));
      skin = mix(skin, pen, line * uDetail.z);
    }
    // Relief: la carte de hauteur (1 = 2 cm) incline la normale; le visage n'en reçoit pas.
    vec3 sx = dFdx(vWorld);
    vec3 sy = dFdy(vWorld);
    vec3 r1 = cross(sy, N);
    vec3 r2 = cross(N, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(texel.a) * r1 + dFdy(texel.a) * r2);
    vec3 bent = normalize(abs(det) * N - 0.036 * uRelief.x * body * grad);
    color = figure(skin, N, body > 0.5 ? bent : N, body);
  #elif defined(CHARACTER)
    // Personnage à couleurs de sommets: la tête (visage) est la zone au ton clair garanti.
    color = figure(vColor, N, N, 1.0 - step(0.5, uOwn.y));
  #else
    float kind = vMeta.z;
    float keepInk = step(${String(KEEP_INK - 0.5)}, vMeta.x);
    float layer = vMeta.x - keepInk * ${String(KEEP_INK)}.0;
    vec3 base = vColor;
    vec3 an = abs(N);
    vec2 tuv = an.y > 0.7 ? vLocal.xz : (an.x > an.z ? vLocal.zy : vLocal.xy);
    if (vSwap > 0.5) tuv = tuv.yx;
    float inkGain = max(step(floor(vMeta.y / 64.0), 1.5) * step(floor(vMeta.w / 64.0), 1.5), keepInk);
    gTickPx = length(fwidth(vWorld.xz));
    // Hachures courtes à l'ombre: le sol, et le dessus des dalles et pavés qui gardent l'encre.
    gTicks = max(step(4.5, kind) * step(kind, 5.5), max(keepInk, step(6.5, kind) * step(kind, 7.5)) * step(0.7, an.y));
    float border = 0.0;
    // Liseré d'eau claire au pied d'une berge: ni hachure ni trait dessus.
    float foam = 0.0;
    float flatGround = step(4.5, kind) * step(kind, 5.5);
    float water = step(5.5, kind) * step(kind, 6.5);
    vec3 waterTint = vColor;
    // Fond des joints d'un dallage: relevé à l'ombre (les hachures courtes s'y lisent encore).
    float joint = step(6.5, kind) * step(kind, 7.5);
    if (flatGround > 0.5) {
      // Sol: teinte et matière de la case lues dans la carte du lieu, au point décalé par les
      // limites adoucies (la frontière entre deux natures ne suit pas la grille); un léger
      // tremblé s'y ajoute. Le bord d'un sol posé par l'homme (quai, rue pavée) reste droit.
      vec2 g = vWorld.xz;
      vec3 nA = texture(uNoise, g * 0.33 + 0.11).rgb;
      vec3 nB = texture(uNoise, g * 0.085 + 0.37).rgb;
      vec4 cell = uGroundFallback;
      float code = uGroundFallback.a;
      if (uGroundRect.z > 0.0) {
        vec2 gs = groundPoint(g);
        // Tremblé du trait: un bruit serré, écrêté (il passe l'essentiel du temps près de son
        // maximum: le bord tremble franchement sans jamais dépasser l'écart permis).
        vec2 warp = clamp((nA.rg - 0.5) * 2.6 + (nB.gb - 0.5) * 0.8, -1.0, 1.0) * uGroundTones.z;
        // Loin d'une limite, le point tremblé et son voisin retombent dans la même case: la
        // carte n'est lue qu'une fois (trois près d'une limite).
        vec4 straight = textureLod(uGroundMap, gs * uGroundRect.zw + uGroundRect.xy, 0.0);
        vec4 bent = straight;
        if (!sameGroundCell(gs, gs + warp))
          bent = textureLod(uGroundMap, (gs + warp) * uGroundRect.zw + uGroundRect.xy, 0.0);
        float hard = max(step(127.5, straight.a * 255.0), step(127.5, bent.a * 255.0));
        cell = mix(bent, straight, hard);
        // Trait interrompu le long du bord, de près seulement.
        float dashed = step(0.3, nA.b) * uDetail.y;
        vec2 from = mix(gs + warp, gs, hard);
        vec2 probe = from + vec2(0.07, 0.05);
        if (dashed > 0.0 && !sameGroundCell(from, probe)) {
          vec4 next = textureLod(uGroundMap, probe * uGroundRect.zw + uGroundRect.xy, 0.0);
          border = step(0.012, distance(next.rgb, cell.rgb)) * dashed;
        }
        code = floor(cell.a * 255.0 + 0.5);
      }
      code = mod(code, 128.0);
      float fine = step(63.5, code);
      code = mod(code, 64.0);
      float wet = step(31.5, code);
      code = mod(code, 32.0);
      float grassy = step(15.5, code);
      layer = mod(code, 16.0);
      base = cell.rgb;
      // Au-delà de la carte, la case du bord se prolonge sans fin: un dallage y dessinait un damier
      // de deux tons coupé net. Derrière la palissade, la terre battue du chantier (un sol dessiné
      // comme un autre), jusqu'où porte la vue.
      vec2 past = abs(g * uGroundRect.zw + uGroundRect.xy - 0.5);
      if (uGroundRect.z > 0.0 && abs(layer - ${LAYER.slab.toFixed(1)}) < 0.5 && max(past.x, past.y) > 0.5) {
        base = vec3(${hex(INK_SETTINGS.ground.beyond)
          .map((c) => c.toFixed(4))
          .join(', ')});
        // Les ornières des tombereaux, qui longent la palissade; leur bourrelet plus clair.
        vec2 out2 = (past - 0.5) / uGroundRect.zw;
        float away2 = max(out2.x, out2.y);
        float run2 = out2.x > out2.y ? g.y : g.x;
        float wander = ${RUTS.sway.toFixed(2)} * (sin(run2 * 0.13) + 0.45 * sin(run2 * 0.37 + 1.7));
        float rut = 9.0;
        ${RUTS.at.map((at, i) => `rut = min(rut, abs(abs(away2 - ${at.toFixed(2)} - wander * ${i === 0 ? '1.0' : '-1.3'}) - ${(RUTS.gauge / 2).toFixed(2)}));`).join('')}
        rut += (nA.g - 0.5) * 0.12;
        base *= mix(${RUTS.shade.toFixed(2)}, mix(1.09, 1.0, step(${(RUTS.width * 1.7).toFixed(3)}, rut)), step(${RUTS.width.toFixed(3)}, rut));
        layer = ${String(LAYER.dirt)}.0;
        fine = 0.0;
        border = 0.0;
      }
      // Une rivière sort de la carte: son eau s'y prolonge, au lieu de la terre de son lit.
      if (uGroundRect.z > 0.0 && wet > 0.5 && max(past.x, past.y) > 0.5) {
        flatGround = 0.0;
        water = 1.0;
        waterTint = vec3(${hex(TILE_SETTINGS.water.color)
          .map((c) => c.toFixed(4))
          .join(', ')});
        border = 0.0;
      }
      // Berge: à moins de 80 cm environ de l'eau, l'herbe laisse voir la terre (bord tremblé, l'ourlet
      // d'herbe reste en haut de la pente); plus bas la terre est mouillée, et au ras de l'eau un
      // liseré clair bat lentement.
      float above = vWorld.y - (${RELIEF_SETTINGS.water.level.toFixed(3)});
      float bankEdge = ${RELIEF_SETTINGS.bank.earth.toFixed(3)} + (nA.b + nB.g - 1.0) * ${RELIEF_SETTINGS.bank.earthNoise.toFixed(3)};
      float bank = step(0.5, vShore) * max(grassy, wet) * step(vShore - 1.0, bankEdge);
      if (bank > 0.5) {
        base = vec3(${hex(RELIEF_SETTINGS.bank.color)
          .map((c) => c.toFixed(4))
          .join(', ')});
        base *= mix(1.0, ${RELIEF_SETTINGS.bank.wetShade.toFixed(2)}, step(above, ${RELIEF_SETTINGS.bank.wet.toFixed(3)} + (nA.r - 0.5) * 0.04));
        layer = ${String(LAYER.dirt)}.0;
        grassy = 0.0;
        border = 0.0;
        float lap = ${RELIEF_SETTINGS.bank.foam.toFixed(3)} + ${RELIEF_SETTINGS.bank.lap.toFixed(3)} * sin(uTime * 0.8 + nB.r * 19.0 + nA.g * 5.0);
        foam = step(above, lap);
      }
      // Saison: l'herbe prend sa teinte; la neige tient en plaques au bord net (le bruit déjà lu
      // pour le tremblé: aucune lecture de plus), sauf sur la berge; un sol mouillé fonce.
      vec4 grassTint = vec4(uGrassTint.rgb, uGrassTint.a * uSeason.w);
      base = mix(base, seasonTint(base, grassTint) * mix(1.0, uSeason.x, uSeason.w), grassy);
      // Sous un toit, un auvent, un banc (carte d'abri): ni neige ni sol mouillé.
      float sky = openSky(vWorld);
      // Un talus de terre (coteau.ts) se peint comme une berge, mais au sec: au-dessus du pré, il blanchit.
      float shoreline = bank * step(vWorld.y, ${S.shoreTop.toFixed(3)});
      float snowy = uSnow.a * uSeason.w * snowLayer(layer) * (1.0 - shoreline) * sky;
      float drift = nA.r * 0.55 + nB.g * 0.45;
      float snowCap = step(0.001, snowy) * step(drift, ${snowEdgeGlsl('snowy')});
      base *= mix(1.0, ${S.wetShade.toFixed(3)}, uSeason.z * uSeason.w * sky * (1.0 - snowCap));
      base = mix(base, uSnow.rgb, snowCap);
      grassy *= 1.0 - snowCap;
      layer = mix(layer, ${String(LAYER.plain)}.0, snowCap);
      // Herbe: trois tons en grandes plages, qui se déplacent avec l'heure comme sur un pré
      // bosselé. Les plages ne pèsent que sur l'herbe: leur bruit n'est pas lu ailleurs.
      vec3 big = grassy > 0.5 ? textureLod(uNoise, g * 0.021, 0.0).rgb : vec3(0.0);
      vec2 lay = vec2(big.r + nB.b * 0.7, big.g + nB.r * 0.7) - 0.85;
      vec2 sunward = normalize(uSunDir.xz + 1e-4);
      // Sol en relief: la pente vraie s'ajoute aux plages de l'herbe et vaut pour toute nature de
      // sol (un talus tourné vers le soleil prend le ton clair, son vis-à-vis le ton sombre). La
      // tranche d'un sol déclaré (face debout) garde la normale du dessus.
      N = N.y > 0.7 ? N : vec3(0.0, 1.0, 0.0);
      float toward = dot(lay, sunward) * 0.42 * grassy + dot(N.xz, sunward) * ${INK_SETTINGS.ground.slopeTone.toFixed(2)};
      base *= mix(1.0, uGroundTones.x, step(0.13, toward)) * mix(1.0, uGroundTones.y, step(toward, -0.15));
      base = mix(base, vec3(${hex(INK_SETTINGS.water.rim)
        .map((c) => c.toFixed(4))
        .join(', ')}), foam);
      tuv = g * mix(1.0, uGroundTones.w, fine);
      inkGain = 1.0 - foam;
    }
    // Dalles posées en volume (dessus du quai): même motif serré que le sol dallé.
    if (flatGround < 0.5 && abs(layer - ${String(LAYER.slab)}.0) < 0.5) tuv *= uGroundTones.w;
    tuv /= ${TILE_METRES.toFixed(1)};
    float leafy = step(2.5, kind) * step(kind, 3.5);
    #ifdef FACADE
      // Façade peinte: couleur, traits et vitres viennent de l'atlas (ou du nuanceur, pour le
      // zinc, le gravillon, la tour); ni tache de couche. L'ombre des façades et des toits peints
      // garde une part de ses hachures et de ses noirs: l'atlas porte déjà ses traits, l'encre
      // pleine en rajoutait jusqu'à les noyer.
      float facadeLit = 0.0;
      float facadeInk = 0.0;
      vec3 facadeGlow = vec3(0.0);
      base = facadePaint(facadeLit, facadeInk, facadeGlow);
      vec4 drawn = vec4(facadeInk / max(uDetail.x, 0.25), 0.0, 0.5, 0.5);
      inkGain *= abs(vFacade.x - (${PAINTED_KIND.zinc.toFixed(1)})) < 0.5
        ? ${CITY_SETTINGS.roofInkShare.toFixed(3)}
        : ${CITY_SETTINGS.inkShare.toFixed(3)};
    #else
      vec4 drawn = texture(uLayers, vec3(tuv, layer));
    #endif
    if (flatGround < 0.5 && water < 0.5) {
      // Saison des volumes: feuillage (deux teintes, choisies par objet d'après son numéro de
      // pièce, qui change d'une place à l'autre) et tiges comme l'herbe; neige sur le dessus des
      // toits et des touffes, au bord cassé par la tache de la texture déjà lue.
      float stem = step(3.5, kind) * step(kind, 4.5);
      // Une culture (INK_SEASONLESS) garde sa couleur et reste sans neige: elle dit sa pousse.
      float seasonal = uSeason.w * (1.0 - uOwn.z);
      vec4 leafTint = mix(uLeafTintA, uLeafTintB, step(0.5, fract(vMeta.y * 0.618034)));
      leafTint.a *= seasonal;
      vec4 stemTint = vec4(uGrassTint.rgb, uGrassTint.a * seasonal);
      base = mix(base, seasonTint(base, leafTint) * mix(1.0, uSeason.y, seasonal), leafy);
      // L'herbe d'un modèle (matière gazon) aussi; sa terre, plus rouge que verte, garde sa teinte.
      float turf = step(abs(layer - ${String(LAYER.grass)}.0), 0.5) * step(base.r, base.g);
      base = mix(base, seasonTint(base, stemTint) * mix(1.0, uSeason.x, seasonal), max(stem, turf));
      // Dessus des pavés et des dalles du sol (ils gardent l'encre) et fond de leurs joints.
      float roof = step(abs(layer - ${String(LAYER.roof)}.0), 0.5);
      float stone = keepInk * ${S.pavedShare.toFixed(3)} + joint;
      // Terre et herbe d'un modèle (planche de jardin, coteau du portail): la même part que le sol, sur
      // ce qui n'est pas plus raide qu'un toit.
      float soil = (step(abs(layer - ${String(LAYER.dirt)}.0), 0.5) * ${(S.snowByLayer.dirt ?? 1).toFixed(3)}
        + step(abs(layer - ${String(LAYER.grass)}.0), 0.5) * ${(S.snowByLayer.grass ?? 1).toFixed(3)})
        * smoothstep(${S.roofUp[0].toFixed(3)}, ${S.roofUp[1].toFixed(3)}, N.y);
      float up = roof * smoothstep(${S.roofUp[0].toFixed(3)}, ${S.roofUp[1].toFixed(3)}, N.y)
        + leafy * smoothstep(${S.leafUp[0].toFixed(3)}, ${S.leafUp[1].toFixed(3)}, N.y)
        + stone * step(0.7, N.y) + soil;
      float sky = openSky(vWorld);
      float snowy = uSnow.a * seasonal * sky;
      // Sur un dallage, la neige se loge d'abord dans les joints, puis tient en plaques au bord
      // déchiré (deux bruits de valeur calculés, sans texture, qui coupent les pierres en travers);
      // le tirage pierre par pierre ne vient que sous forte neige (plaques franches).
      float each = 0.0;
      if (snowy > 0.001 && stone > 0.0)
        each = (valueNoise(vWorld.xz * ${S.pavedPatch.toFixed(3)}) - 0.5) * 0.9
          + (valueNoise(vWorld.xz * ${S.pavedFine.toFixed(3)} + 17.0) - 0.5) * ${S.pavedFineShare.toFixed(3)}
          + (fract(vMeta.w * 0.618034 + vMeta.y * 0.1) - 0.5) * ${S.stoneSplit.toFixed(3)} * keepInk
            * smoothstep(${S.stoneFrom[0].toFixed(3)}, ${S.stoneFrom[1].toFixed(3)}, snowy)
          + joint * ${S.jointLead.toFixed(3)};
      // Sur la terre, des plaques plus menues, au grain de celles du sol voisin et à son seuil (la
      // force des toits est retirée: elle blanchissait un talus plus que le pré); la tache de la
      // texture, trop large pour une planche, n'y compte pas. Rien sur un flanc.
      if (snowy > 0.001 && soil > 0.0)
        each = ${snowEdgeGlsl('snowy * soil')} - soil * snowy * ${S.capGain.toFixed(3)} - step(soil, 0.05)
          - (valueNoise(vWorld.xz * ${S.soilPatch.toFixed(3)}) + valueNoise(vWorld.xz * ${(S.soilPatch * 2.3).toFixed(3)} + 17.0) - 1.0) * ${S.soilSpread.toFixed(3)};
      float cap = step(0.001, snowy) * step(0.5, up * snowy * ${S.capGain.toFixed(3)} + (drawn.g - 0.5) * 0.6 * step(soil, 0.0) + each);
      // Sous la pluie, toute face tournée vers le ciel d'une pierre, d'une dalle, d'une bordure ou
      // d'un meuble fonce (pas les toits, la végétation ni les vitres), sauf à l'abri.
      float wetFace = max(step(kind, 0.5) * (1.0 - roof), joint) * step(${S.wetUp.toFixed(3)}, N.y);
      base *= mix(1.0, ${S.wetShade.toFixed(3)}, uSeason.z * seasonal * sky * wetFace * (1.0 - cap));
      base = mix(base, uSnow.rgb, cap);
      drawn.r *= 1.0 - cap * 0.75;
    }
    // Feuillage: les accents de feuilles bousculent davantage la normale ronde, et le bord de
    // l'ombre devient dentelé.
    vec3 bent = reliefNormal(N, vWorld, tuv, (drawn.ba - 0.5) * (2.0 + leafy * 2.5));
    // Second ton peint: la tache de la texture fait passer du ton clair au ton de base.
    base *= mix(1.0, 0.85, smoothstep(0.4, 0.6, drawn.g));
    if (water > 0.5) {
      // Eau: trois tons en plages qui glissent lentement, un fil clair au bord des plages
      // claires, et une frange plus claire le long des berges (la carte du sol dit où est la
      // terre); ni hachure ni relief, l'ombre y reste un aplat.
      vec2 g = vWorld.xz;
      float t = uTime * uWater.z;
      float wave = texture(uNoise, g * 0.12 + vec2(t * 0.05, t * 0.02)).r
        + texture(uNoise, g * 0.31 - vec2(t * 0.03, t * 0.06)).g;
      float tone = mix(1.0, uWater.x, step(1.14, wave)) * mix(1.0, uWater.y, step(wave, 0.84));
      float glint = step(abs(wave - 1.17), 0.012) * step(0.62, texture(uNoise, g * 0.07 + 0.5).b);
      float shallow = 0.0;
      float shore = 0.0;
      if (vShore > 0.5) {
        // Nappe d'un grand lieu en relief: chaque sommet porte sa distance à la rive affichée
        // (rive arrondie comprise), la frange suit une courbe et non les marches de la grille.
        float wob = texture(uNoise, g * 0.21 + vec2(t * 0.02, 0.0)).b;
        float d = vShore - 1.0;
        shore = step(d, ${INK_SETTINGS.water.shore[0].toFixed(2)} * (0.75 + wob * 0.5));
        shallow = step(d, ${INK_SETTINGS.water.shore[1].toFixed(2)} * (0.75 + wob * 0.5));
      } else if (uGroundRect.z > 0.0) {
        vec2 gs = groundPoint(g);
        float wob = texture(uNoise, g * 0.21 + vec2(t * 0.02, 0.0)).b;
        float r1 = ${INK_SETTINGS.water.shore[0].toFixed(2)} * (0.75 + wob * 0.5);
        float r2 = ${INK_SETTINGS.water.shore[1].toFixed(2)} * (0.75 + wob * 0.5);
        shore = 1.0 - min(
          min(waterCell(gs + vec2(r1, 0.0)), waterCell(gs - vec2(r1, 0.0))),
          min(waterCell(gs + vec2(0.0, r1)), waterCell(gs - vec2(0.0, r1))));
        shallow = 1.0 - min(
          min(waterCell(gs + vec2(r2, r2) * 0.707), waterCell(gs - vec2(r2, r2) * 0.707)),
          min(waterCell(gs + vec2(r2, -r2) * 0.707), waterCell(gs - vec2(r2, -r2) * 0.707)));
      }
      shallow = max(shallow, shore);
      base = waterTint * tone * mix(1.0, ${INK_SETTINGS.water.shallow.toFixed(2)}, shallow);
      vec3 rim = vec3(${hex(INK_SETTINGS.water.rim)
        .map((c) => c.toFixed(4))
        .join(', ')});
      base = mix(base, rim, max(shore * ${INK_SETTINGS.water.rimShare.toFixed(2)}, glint * 0.55));
      bent = N;
      inkGain = 0.0;
      drawn = vec4(0.0, 0.0, 0.5, 0.5);
    }
    // Volume effacé devant le joueur: ni hachures ni noirs, sinon ils restent dessinés en gris
    // par-dessus le toit transparent (revue du 2026-12-04, défaut 6).
    inkGain *= 1.0 - step(0.5, uFaded);
    color = inkLight(base, vWorld, N, bent, flatGround > 0.5 ? 100.0 : vFoot, inkGain, joint * ${INK_SETTINGS.ground.jointLift.toFixed(2)});
    // Noir plein sous les touffes, du côté détourné du soleil: il détache une masse de la suivante.
    float under = leafy * smoothstep(0.0, -0.16, N.y) * smoothstep(0.3, -0.05, dot(N, uSunDir));
    color = mix(color, uInk, under * 0.9);
    // Houppier effacé devant le joueur: ses touffes se superposent sans écrire la profondeur (trois
    // à cinq couches au cœur), et leur vert, posé ainsi sur les pavés au-dessus de l'ombre de
    // l'arbre, se lisait comme une ombre verte sale. Effacé, il devient un voile léger presque
    // gris, au ton de la demi-teinte du moment, d'opacité réduite (aucune lecture de plus).
    if (uFaded > 0.5 && leafy > 0.5) {
      float veilLuma = dot(color, vec3(0.3, 0.59, 0.11));
      color = mix(mix(vec3(veilLuma), color, ${INK_SETTINGS.fadedLeaves.saturation.toFixed(3)}), uHalf, ${INK_SETTINGS.fadedLeaves.lift.toFixed(3)});
      keptAlpha = ${INK_SETTINGS.fadedLeaves.opacity.toFixed(3)};
    }
    // Le trait peint des textures s'efface quand la vue s'élargit: de loin, un aplat propre.
    color = mix(color, uInk, max(drawn.r * uDetail.x, border) * (1.0 - foam));
    #ifdef FACADE
      // Fenêtre allumée la nuit: un aplat chaud, ou l'étalage éclairé, sans lumière réelle.
      color = mix(color, facadeGlow, facadeLit);
    #endif
    float pane = step(0.5, kind) * step(kind, 1.5);
    float flame = step(1.5, kind) * step(kind, 2.5);
    if (pane > 0.5) {
      // Vitre. Éclairée de l'intérieur: un aplat chaud. De jour: le reflet du ciel dessiné en
      // deux bandes obliques nettes, qui glissent sur la vitre quand la caméra tourne.
      vec2 tangent = vec2(-N.z, N.x);
      float d = dot(vWorld.xz, tangent) + vWorld.y * 0.75 + dot(uViewDir.xz, tangent) * 0.9;
      float band = step(fract(d * 0.85), 0.2) + step(abs(fract(d * 0.85) - 0.34), 0.035);
      color = mix(color, uGlint.rgb, min(band, 1.0) * uGlint.a);
      // Éclairée ou non: l'objet le dit (bâtiment: rez-de-chaussée et étage), sinon l'ambiance.
      float inner = uInner.x > 0.5 && uInner.x < 2.5 ? (vWorld.y > uInner.w ? uInner.z : uInner.y) : 1.0;
      color = mix(color, uWindowGlow.rgb, uWindowGlow.a * inner);
    }
    if (flame > 0.5) {
      // Verre d'une lampe: allumé, il prend la teinte chaude des flammes, ou la sienne s'il est
      // franchement coloré (feu rouge d'un signal).
      float top = max(max(base.r, base.g), max(base.b, 0.001));
      vec3 hue = base / top;
      float vivid = smoothstep(0.5, 0.75, 1.0 - min(hue.r, min(hue.g, hue.b)));
      // Mode 3: l'allumage de l'ambiance, éteint avec sa pièce (globe d'une applique).
      float on = uInner.x > 2.5 ? uFlameGlow.a * uInner.y : (uInner.x > 1.5 ? uInner.y : uFlameGlow.a);
      color = mix(color, mix(uFlameGlow.rgb, hue, vivid), on);
    }
    if (kind > ${String(KIND.fire - 0.5)} && kind < ${String(KIND.fire + 0.5)}) {
      // Langue de feu: trois aplats sans lumière ni encre (elle éclaire, elle ne reçoit pas
      // d'ombre), jaune au cœur, orangé en pointe et sur les faces de biais; la limite entre deux
      // tons monte et descend avec le battement. Lisible le jour, lumineuse la nuit.
      float heat = vFire.x + (1.0 - max(dot(N, uViewDir), 0.0)) * 0.35 - vFire.y * 0.07;
      color = heat < ${INK_SETTINGS.fire.bands[0].toFixed(3)}
        ? vec3(${hex(INK_SETTINGS.fire.core)
          .map((c) => c.toFixed(4))
          .join(', ')})
        : (heat < ${INK_SETTINGS.fire.bands[1].toFixed(3)}
          ? vec3(${hex(INK_SETTINGS.fire.middle)
            .map((c) => c.toFixed(4))
            .join(', ')})
          : vec3(${hex(INK_SETTINGS.fire.tip)
            .map((c) => c.toFixed(4))
            .join(', ')}));
    }
    if (kind > ${String(KIND.ember - 0.5)} && kind < ${String(KIND.ember + 0.5)}) {
      // Braise: elle rougeoie lentement, chacune à sa phase, tant que son objet est allumé.
      float wave = sin(uTime * ${((Math.PI * 2) / INK_SETTINGS.fire.emberPeriod).toFixed(4)} + vFire.y);
      vec3 emberHue = vec3(${hex(INK_SETTINGS.fire.ember)
        .map((c) => c.toFixed(4))
        .join(', ')});
      if (uInner.x > 0.5 && uInner.x < 1.5) {
        // Foyer d'un bâtiment: il rougeoie quand on y travaille (part dans uOwn.w), sans lumière
        // reçue, de plus en plus sombre en montant (le bâtiment est posé à y = 0); la hauteur
        // chaude respire avec le battement.
        vec3 glow = emberHue * (1.0 + ${INK_SETTINGS.fire.emberPulse.toFixed(3)} * wave);
        if (uBay.z > 0.0) {
          // Baie connue: l'atelier sombre derrière elle, le foyer rougeoyant au fond.
          color = hearthRoom(vWorld, N, glow, uOwn.w);
        } else {
          float top = ${INK_SETTINGS.fire.hearthFade[1].toFixed(3)} * (1.0 + 0.12 * wave);
          float heat = 1.0 - smoothstep(${INK_SETTINGS.fire.hearthFade[0].toFixed(3)}, top, vWorld.y);
          color = mix(color, clamp(glow, 0.0, 1.0), uOwn.w * heat * heat);
        }
      } else {
        float on = uInner.x > 1.5 ? uInner.w : 1.0;
        vec3 hot = mix(base, emberHue, 0.5) * (1.0 + ${INK_SETTINGS.fire.emberPulse.toFixed(3)} * wave);
        color = mix(color, clamp(hot, 0.0, 1.0), on);
      }
    }
  #endif
  // Lueur de l'objet visé (liseré et brillance qui passe), ajoutée telle quelle.
  color += uGlow.rgb * uGlow.a;
  gColor = vec4(color, uOpacity * keptAlpha);
  // Un volume effacé (mur coupé, toit en fondu) ne laisse aucune trace dans l'image du contour:
  // avec le mélange alpha, une sortie nulle garde ce qui était dessous.
  gAux = uFaded > 0.5 ? vec4(0.0) : packAux(packNormal(N), vMeta.w, vMeta.y);
}
`;

const CONTACT_VERTEX = /* glsl */ `
out vec2 vUv;
out vec3 vWorld;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * Ombre de contact: une tache anguleuse posée au sol sous les pieds, qui multiplie la couleur du
 * dessous par le ton d'ombre de l'ambiance. La seconde sortie vaut 1 partout: la multiplication
 * la laisse intacte (au bit près, ses nombres sont à virgule), donc aucun trait de contour autour
 * de la tache.
 */
const CONTACT_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec2 vUv;
in vec3 vWorld;
uniform vec3 uShade;
uniform sampler2D uNoise;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  // Bord net et un peu cabossé, ancré au monde: la tache ne tremble pas sous un personnage immobile.
  float wobble = (texture(uNoise, vWorld.xz * 1.7).r - 0.5) * 0.35;
  float inside = 1.0 - step(0.82, length(q) + wobble);
  gColor = vec4(mix(vec3(1.0), mix(uShade, vec3(1.0), 0.3), inside), 1.0);
  gAux = vec4(1.0);
}
`;

/**
 * Nappe du fond d'une pièce: la teinte d'écran de ses sommets, assombrie avec l'heure comme le
 * reste (ton d'ombre de l'ambiance), sans trait ni contour (ni pièce ni morceau). Lampes de la
 * pièce allumées, le terre-plein en prend un reflet chaud, de la part que chaque sommet porte
 * dans `aInk.y`: la nuit, la pièce luit sur son sol au lieu de flotter dans le noir. Tout se
 * calcule par sommet: aucun travail de plus par pixel.
 */
const BACKDROP_VERTEX = /* glsl */ `
in vec4 aInk;
uniform vec3 uShade;
uniform vec4 uLampTint[${String(MAX_LAMPS)}];
out vec3 vColor;
void main() {
  vec3 glow = vec3(0.0);
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) glow = max(glow, uLampTint[i].rgb);
  vColor = color * (mix(vec3(1.0), uShade, 0.8) + min(glow, vec3(1.0)) * aInk.y);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const BACKDROP_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec3 vColor;
${AUX_GLSL}
void main() {
  gColor = vec4(vColor, 1.0);
  gAux = packAux(vec2(0.0), 0.0, 0.0);
}
`;

/** Pièce de l'aplat sans lumière: un numéro à lui, de la plus grande classe de taille. */
const FLAT_PIECE = 62;

/** Aplat sans lumière (liseré de l'objet visé): une couleur d'écran, sa propre pièce de contour. */
const FLAT_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
uniform vec3 uFlat;
${AUX_GLSL}
void main() {
  gColor = vec4(uFlat, 1.0);
  gAux = packAux(vec2(0.0), 0.0, ${String(FLAT_PIECE)}.0);
}
`;

const FLAT_VERTEX = /* glsl */ `
#include <skinning_pars_vertex>
#include <batching_pars_vertex>
uniform float uPush;
uniform float uBehind;
void main() {
  vec3 transformed = position + normalize(normal) * uPush;
  #include <skinbase_vertex>
  #include <skinning_vertex>
  mat4 model = modelMatrix;
  #ifdef USE_INSTANCING
    model = modelMatrix * instanceMatrix;
  #endif
  // Végétation d'une tuile regroupée en un seul maillage: la pose de chaque exemplaire.
  #ifdef USE_BATCHING
    #include <batching_vertex>
    model = modelMatrix * batchingMatrix;
  #endif
  vec4 seen = viewMatrix * model * vec4(transformed, 1.0);
  seen.z -= uBehind;
  gl_Position = projectionMatrix * seen;
}
`;

const DEPTH_VERTEX = /* glsl */ `
in vec4 aInk;
#ifdef USE_INSTANCING
${CROWD_POSE_GLSL}
#endif
#ifdef SHELTER
  out float vHeight;
#endif
${SWAY}
${FUSED}
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <batching_pars_vertex>
void main() {
  vec3 transformed = position;
  #ifdef USE_INSTANCING
    // L'ombre d'un passant de la foule marche avec lui (0 pour tout autre maillage instancié).
    transformed = crowdPose(transformed, aCrowdPart, aCrowdStep);
  #endif
  #include <morphinstance_vertex>
  #include <skinbase_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  mat4 model = modelMatrix;
  #ifdef USE_INSTANCING
    model = modelMatrix * instanceMatrix;
  #endif
  // Végétation d'une tuile regroupée en un seul maillage: la pose de chaque exemplaire.
  #ifdef USE_BATCHING
    #include <batching_vertex>
    model = modelMatrix * batchingMatrix;
  #endif
  vec4 world = model * vec4(transformed, 1.0);
  #ifndef USE_SKINNING
    float kind = aInk.z - step(7.5, aInk.z) * 8.0;
    vec3 foot = model[3].xyz;
    vec3 local = position;
    #if !defined(USE_INSTANCING) && !defined(USE_BATCHING)
      if (fusedPose()) {
        foot = (modelMatrix * vec4(aPose.xyz, 1.0)).xyz;
        local = fusedLocal(position);
      }
    #endif
    world.xyz = sway(world.xyz, foot, kind, world.y - foot.y, local);
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
  #if !defined(USE_INSTANCING) && !defined(USE_BATCHING) && !defined(USE_SKINNING)
    if (fusedPose() && aPoseScale < 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #endif
  // Une langue de feu ne porte pas d'ombre (elle éclaire).
  if (aInk.z > ${String(KIND.fire - 0.5)} && aInk.z < ${String(KIND.fire + 0.5)}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #ifdef SHELTER
    vHeight = world.y;
    // Feuillage et tiges n'abritent pas: la neige tient au pied d'une haie, la pluie passe.
    float leafKind = aInk.z - step(7.5, aInk.z) * 8.0;
    if (leafKind > ${String(KIND.leaf - 0.5)} && leafKind < ${String(KIND.stem + 0.5)}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #endif
}
`;

interface OwnUniforms {
  uTint: IUniform<Color>;
  uOpacity: IUniform<number>;
  uFaded: IUniform<number>;
  uGlow: IUniform<Vector4>;
  uOwn: IUniform<Vector4>;
  uRise: IUniform<number>;
  uInner: IUniform<Vector4>;
  /** Baie d'un foyer (`InkHearth.bay`): milieu (x, z) sur le nu du mur, demi-largeur, appui. */
  uBay: IUniform<Vector4>;
  /** Hauteur de cette baie au-dessus de son appui (m): le linteau borne la tache de soleil. */
  uBayTop: IUniform<number>;
}

const NO_INNER = new Vector4(0, 0, 0, 0);

/** `crowd`: les passants instanciés de la foule (ombrés comme un personnage, marche par sommet). */
export type InkVariant = 'volume' | 'character' | 'atlas' | 'crowd' | 'facade';

export interface InkMaterialOptions {
  readonly variant?: InkVariant;
  /** Code de pièce imposé (personnage: un numéro stable, quel que soit l'endroit où il marche). */
  readonly piece?: number;
  /** Zone « peau lisse »: ton clair garanti et aucune arête tracée dedans (tête d'un personnage). */
  readonly sleek?: boolean;
  readonly side?: ShaderMaterialParameters['side'];
}

/**
 * Le matériau encré. Tous ses exemplaires partagent les uniformes communs (lumière, ombres,
 * textures) et un même programme par variante; chacun garde en propre sa teinte, son opacité, sa
 * lueur et son numéro de pièce. Il parle comme un matériau standard là où le moteur en a besoin
 * (`color`, `opacity`, `transparent`, `emissive`, `emissiveIntensity`, `clone()`): le fondu des
 * murs et des toits et la lueur de la cible marchent sans le connaître.
 */
export class InkMaterial extends ShaderMaterial {
  readonly isInkMaterial = true;
  /** Teinte multipliée à la couleur des sommets (linéaire, comme `MeshStandardMaterial.color`). */
  readonly color: Color;
  readonly emissive = new Color(0, 0, 0);
  emissiveIntensity = 0;
  private readonly own: OwnUniforms;

  constructor(
    private readonly shared: InkUniforms,
    private readonly inkOptions: InkMaterialOptions = {},
    extra: Record<string, IUniform> = {},
  ) {
    const own: OwnUniforms = {
      uTint: { value: new Color(1, 1, 1) },
      uOpacity: { value: 1 },
      uFaded: { value: 0 },
      uGlow: { value: new Vector4() },
      uRise: { value: 0 },
      uOwn: { value: new Vector4(inkOptions.piece ?? 0, inkOptions.sleek === true ? 1 : 0, 0, 0) },
      uInner: { value: NO_INNER },
      uBay: { value: new Vector4() },
      uBayTop: { value: R.ceiling },
    };
    const variant = inkOptions.variant ?? 'volume';
    super({
      uniforms: { ...shared, ...extra, ...own },
      glslVersion: GLSL3,
      defines:
        variant === 'atlas'
          ? { ATLAS: 1 }
          : variant === 'character'
            ? { CHARACTER: 1 }
            : variant === 'crowd'
              ? { CHARACTER: 1, CROWD: 1 }
              : variant === 'facade'
                ? { FACADE: 1 }
                : {},
      vertexShader: VOLUME_VERTEX,
      fragmentShader: VOLUME_FRAGMENT,
      vertexColors: variant !== 'atlas',
      ...(inkOptions.side === undefined ? {} : { side: inkOptions.side }),
    });
    this.own = own;
    this.color = own.uTint.value;
    this.extra = extra;
    withPoseDefaults(this);
  }

  private readonly extra: Record<string, IUniform>;

  /**
   * Appelé par Three.js avant chaque dessin: l'état « standard » passe dans les uniformes, et la
   * lumière propre de l'objet dessiné (`userData.inkInner`: bâtiment éclairé, verre d'une lampe).
   * Un matériau partagé sert ainsi à des objets allumés et éteints, sans copie ni programme de plus.
   */
  override onBeforeRender(
    _renderer?: unknown,
    _scene?: unknown,
    _camera?: unknown,
    _geometry?: unknown,
    object?: { readonly userData: Record<string, unknown> },
  ): void {
    const own = this.own;
    const inner = object?.userData[INK_INNER];
    own.uInner.value = inner instanceof Vector4 ? inner : NO_INNER;
    const rise = object?.userData[INK_RISE];
    own.uRise.value = typeof rise === 'number' ? rise : 0;
    own.uOwn.value.z = object?.userData[INK_SEASONLESS] === true ? 1 : 0;
    const hearth = object?.userData[INK_HEARTH] as Partial<InkHearth> | undefined;
    own.uOwn.value.w = typeof hearth?.value === 'number' ? hearth.value : 0;
    const bay = hearth?.bay;
    if (bay === undefined) own.uBay.value.z = 0;
    else {
      own.uBay.value.set(bay.x, bay.z, bay.halfWidth, bay.sill);
      own.uBayTop.value = bay.height ?? R.ceiling;
    }
    own.uOpacity.value = this.opacity;
    own.uFaded.value = this.transparent ? 1 : 0;
    own.uGlow.value.set(this.emissive.r, this.emissive.g, this.emissive.b, this.emissiveIntensity);
    this.uniformsNeedUpdate = true;
  }

  /** Copie qui partage la lumière commune et le programme, avec son état propre. */
  override clone(): this {
    const copy = new InkMaterial(this.shared, this.inkOptions, this.extra);
    copy.color.copy(this.color);
    copy.opacity = this.opacity;
    copy.transparent = this.transparent;
    copy.depthWrite = this.depthWrite;
    copy.side = this.side;
    copy.emissive.copy(this.emissive);
    copy.emissiveIntensity = this.emissiveIntensity;
    copy.name = this.name;
    return copy as this;
  }
}

export function isInkMaterial(material: unknown): material is InkMaterial {
  return (material as Partial<InkMaterial> | null)?.isInkMaterial === true;
}

/** Matériau d'un personnage à atlas (corps de l'essai 4): atlas, traits du visage, expression. */
export function createAtlasMaterial(
  uniforms: InkUniforms,
  atlas: Texture,
  traits: Texture,
  grid: readonly [number, number],
  expression: number,
  piece: number,
): InkMaterial {
  return new InkMaterial(
    uniforms,
    { variant: 'atlas', piece },
    {
      uAtlas: { value: atlas },
      uTraits: { value: traits },
      uTraitGrid: { value: new Vector2(grid[0], grid[1]) },
      uCell: { value: expression },
    },
  );
}

export function createContactMaterial(uniforms: InkUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    glslVersion: GLSL3,
    vertexShader: CONTACT_VERTEX,
    fragmentShader: CONTACT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: ZeroFactor,
    blendSrcAlpha: DstAlphaFactor,
    blendDstAlpha: ZeroFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/** Matériau de la nappe du fond d'une pièce (couleurs de sommets en teintes d'écran). */
export function createBackdropMaterial(uniforms: InkUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    glslVersion: GLSL3,
    vertexShader: BACKDROP_VERTEX,
    fragmentShader: BACKDROP_FRAGMENT,
    vertexColors: true,
  });
}

/**
 * Aplat d'une couleur d'écran, poussé de `push` mètres le long des normales (liseré), et reculé de
 * `behind` mètres dans la profondeur, sans bouger à l'écran: il ne passe jamais devant son objet.
 */
export function createFlatMaterial(
  color: string,
  push: number,
  side: ShaderMaterialParameters['side'],
  shared: Pick<InkUniforms, 'uAuxDepth'>,
  behind = 0,
): ShaderMaterial {
  const value = Number.parseInt(color.slice(1), 16);
  return new ShaderMaterial({
    uniforms: {
      uFlat: {
        value: new Vector3(
          ((value >> 16) & 255) / 255,
          ((value >> 8) & 255) / 255,
          (value & 255) / 255,
        ),
      },
      uPush: { value: push },
      uBehind: { value: behind },
      uAuxDepth: shared.uAuxDepth,
    },
    glslVersion: GLSL3,
    vertexShader: FLAT_VERTEX,
    fragmentShader: FLAT_FRAGMENT,
    ...(side === undefined ? {} : { side }),
  });
}

/** Matériau des passes d'ombre: profondeur seule, vent, squelette et morphoses compris. */
export function createDepthMaterial(uniforms: InkUniforms): ShaderMaterial {
  return withPoseDefaults(
    new ShaderMaterial({
      uniforms,
      glslVersion: GLSL3,
      vertexShader: DEPTH_VERTEX,
      fragmentShader: 'void main() {}',
      colorWrite: false,
      side: DoubleSide,
    }),
  );
}

/**
 * Matériau de la carte d'abri: la hauteur de chaque point (moins la base de la boîte) dans une
 * cible à un canal; la profondeur garde le plus haut. Feuillage, tiges et feu n'y sont pas.
 */
export function createShelterMaterial(uniforms: InkUniforms): ShaderMaterial {
  return withPoseDefaults(
    new ShaderMaterial({
      uniforms,
      glslVersion: GLSL3,
      defines: { SHELTER: 1 },
      vertexShader: DEPTH_VERTEX,
      fragmentShader: /* glsl */ `
layout(location = 0) out highp vec4 gHeight;
in float vHeight;
uniform vec4 uShelter;
void main() {
  gHeight = vec4(vHeight - uShelter.y, 0.0, 0.0, 1.0);
}
`,
      side: DoubleSide,
    }),
  );
}
