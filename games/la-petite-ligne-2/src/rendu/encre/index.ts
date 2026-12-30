/**
 * Rendu encré de production (ADR 0023): ce que le moteur branche. `InkKit` tient les textures de
 * traits, les uniformes communs, les matériaux partagés, les deux cartes d'ombre, les particules
 * de l'air et la passe de contour; `frame()` dessine une image entière (ambiance de l'heure,
 * ombres, scène dans la cible à deux sorties, contour vers le canevas). Un seul niveau de rendu:
 * rien ici ne dépend des options graphiques, sauf la part des précipitations que le moteur passe
 * (`setPrecipitationShare`: l'option basse les coupe).
 */
import {
  Color,
  type DataArrayTexture,
  type DataTexture,
  type Material,
  type Object3D,
  OrthographicCamera,
  type Scene,
  type ShaderMaterial,
  type Texture,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { keySpan, lightDirection, roomLightDirection, roomMoonShare } from '../lumiere';
import { RENDER_SETTINGS } from '../reglages';
import {
  type Ambiance,
  ambianceAt,
  daylightThrough,
  type AmbianceBook,
  moonlitRoom,
  gameAmbiances,
  type WeatherLook,
  WeatherFade,
  weatherLook,
} from './ambiances';
import { COLOR_CHART, depthWindow, detailShare, InkPass } from './contour';
import { hex } from './couches';
import { InkScale, scaleFromAddress } from './echelle';
import {
  applyAmbiance,
  applyOutdoorShare,
  applySurfaces,
  createBackdropMaterial,
  createContactMaterial,
  createDepthMaterial,
  createFlatMaterial,
  createShelterMaterial,
  createInkUniforms,
  InkMaterial,
  type InkMaterialOptions,
  type InkUniforms,
  INNER_SCALED,
  type Lamp,
  lampPower,
  MAX_LAMPS,
  MAX_WINDOWS,
  type WindowLight,
} from './matiere';
import type { PaintedSign } from '../lieu/terrain-rendu';
import { ATLAS_UNIFORM, createFacadeAtlas, litWindows } from '../lieu/atlas-facades';
import { LampSlots } from './places-de-lampes';
import type { RenderSnapshot } from './mesure';
import { InkMeter } from './panneau-mesure';
import { createMotes, type Motes } from './particules';
import { createPrecipitations, type Precipitations } from './precipitations';
import { ShelterMap } from './abri';
import { LampShadow, StageSort, SunShadow, type ViewCull } from './ombres';
import { INK_SETTINGS } from './reglages';
import { createInkLayers, createNoise } from './textures';

export { inkifyModel, inkTag, inkUnit } from './conversion';
export { KIND, LAYER, SWAP } from './couches';
export { InkMaterial, isInkMaterial, type Lamp, type WindowLight } from './matiere';
export { INK_SETTINGS, type RenderStyle } from './reglages';

/** Lampes et fenêtres d'un lieu: le rendu encré garde à chaque image les plus proches du point visé. */
export interface InkLights {
  readonly lamps: readonly Lamp[];
  readonly windows: readonly WindowLight[];
}

export interface InkFrame {
  readonly dt: number;
  /** Minutes depuis minuit, identifiant d'ambiance du climat du lieu, météo du moment. */
  readonly minutes: number;
  readonly sheet: string | null;
  readonly weather: string | null;
  /** Le joueur local est dans une pièce. */
  readonly indoor: boolean;
  /** Cette pièce a sa coque d'ombre (pièce d'un grand lieu): ambiances `piece`, soleil par les fenêtres. */
  readonly room?: boolean;
  /** Pièce sans fenêtre (cave): l'ambiance de la nuit à toute heure, lampes allumées. */
  readonly blind?: boolean;
  /**
   * Ambiance déclarée par le lieu (`ambience` de `lieu.json`): lieu clos, teinte de ses lampes
   * et du dehors (`#rrggbb`); `null`: rien de plus que la fiche du climat.
   */
  readonly place: {
    readonly indoor: boolean;
    readonly lamps: string;
    readonly outside: string;
  } | null;
  /**
   * Fond uni imposé (`#rrggbb`): la pièce où est le joueur est un monde clos, rien autour.
   * Absent ou `null`: le fond de l'ambiance.
   */
  readonly backdrop?: string | null;
  /**
   * Image à rendre à coup sûr (outil de conception, capture à la demande): la respiration du rendu
   * saturé (`INK_SETTINGS.breath`) ne la saute pas. Absent ou faux en jeu.
   */
  readonly steady?: boolean;
  /** Point de sol visé (m, repère Three.js) et rayon du cercle vu. */
  readonly focusX: number;
  readonly focusZ: number;
  /** Hauteur du sol au point visé (m): pied du volume des précipitations. Absente: 0. */
  readonly focusY?: number;
  /** Altitude de base (m) du point visé dans un lieu en étages: ombres et contour s'y cadrent. */
  readonly rise?: number;
  readonly viewRadius: number;
  /**
   * Numéro de version du décor fixe qui abrite (tuiles chargées, pièce montrée): la carte d'abri
   * se redessine quand il change. Absent: 0.
   */
  readonly shelterRevision?: number;
  /** Direction du sol vers la caméra. */
  readonly toCamera: { readonly x: number; readonly y: number; readonly z: number };
  readonly lights: InkLights | null;
  /** 1 hors fondu, 0 au noir (sommeil, montée dans le train). */
  readonly exposure: number;
  /** Taille du tampon du canevas (points); la scène se calcule à l'échelle interne. */
  readonly width: number;
  readonly height: number;
}

/** Options d'un rendu encré. */
export interface InkKitOptions {
  /** Outil de mesure (F9) branché sur ce rendu; `false` pour un second rendu (aperçu de l'éditeur). */
  readonly meter?: boolean;
  /** Mouvement réduit (option du joueur): les feux bougent moins, les lampes ne vacillent pas. */
  readonly reducedMotion?: boolean;
}

const NO_LIGHTS: InkLights = { lamps: [], windows: [] };

/**
 * Particules qui tombent à cette image: aucune dès que le joueur entre dans une pièce (dès le
 * début du fondu), puis la part du dehors en sortant.
 */
export function fallCount(count: number, share: number, indoor: number, closed: boolean): number {
  return closed ? 0 : count * share * (1 - indoor);
}
const windowLit = (window: WindowLight): boolean => (window.power ?? 1) > 0;
const MINUTES_PER_DAY = 1440;
const BYTES_PER_MEGABYTE = 1024 * 1024;
/** Rendu logiciel (tests, banc): reconnu au nom du processeur graphique. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
const CHART_EXPECTED: readonly number[] = COLOR_CHART.flat();
/**
 * Extensions WebGL2 dont le rendu encré a besoin: une cible à virgule de 32 bits (image du
 * contour), qui se mêle (fondus) et se lit filtrée (masque du trait). Présentes sur tout
 * processeur graphique de bureau; sans elles, `inkContext` ne rend pas de contexte.
 */
const INK_EXTENSIONS = [
  'EXT_color_buffer_float',
  'EXT_float_blend',
  'OES_texture_float_linear',
] as const;
/** Distances de `nearest`, réutilisées d'un appel à l'autre. */
const distances: number[] = [];

/**
 * Contexte WebGL2 du canevas en rendu encré. Three.js demande toujours un canevas transparent,
 * avec profondeur et pochoir: le navigateur doit alors mêler chaque image à la page. En encre,
 * seul un triangle plein écran atteint le canevas: opaque (rien ne se voit à travers), ni
 * profondeur ni pochoir, ni anticrénelage. `undefined`: pas de WebGL2 (le moteur se replie).
 */
export function inkContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | undefined {
  const s = INK_SETTINGS.canvas;
  return (
    canvas.getContext('webgl2', {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: s.powerPreference,
      desynchronized: s.desynchronized,
    }) ?? undefined
  );
}

let supported: boolean | null = null;

/**
 * Le rendu encré peut-il tourner ici ? Essayé une fois sur un canevas à part (celui du jeu ne
 * peut pas changer de contexte après coup): WebGL2 et `INK_EXTENSIONS`. Hors navigateur: oui.
 */
export function inkSupported(): boolean {
  if (supported !== null) return supported;
  if (typeof document === 'undefined') return true;
  const gl = document.createElement('canvas').getContext('webgl2');
  supported = gl !== null && INK_EXTENSIONS.every((name) => gl.getExtension(name) !== null);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return supported;
}

/**
 * Plafond de l'échelle interne au départ (adaptative seulement): sur un processeur graphique
 * intégré reconnu à son nom, pas plus de `maxPixels` points internes; ailleurs, 1.
 */
export function startCap(
  gpu: string,
  width: number,
  height: number,
  settings: typeof INK_SETTINGS.resolution.integrated = INK_SETTINGS.resolution.integrated,
): number {
  if (!new RegExp(settings.match, 'i').test(gpu) || width * height <= 0) return 1;
  return Math.min(1, Math.sqrt(settings.maxPixels / (width * height)));
}

/**
 * Garde dans `out` les `max` éléments de `all` les plus proches de (x, z), du plus proche au plus
 * loin. `keep`: seuls ces éléments comptent (une lampe éteinte ne prend la place d'aucune autre).
 */
export function nearest<T extends { readonly x: number; readonly z: number }>(
  all: readonly T[],
  x: number,
  z: number,
  max: number,
  reach: number,
  out: T[],
  keep?: (item: T) => boolean,
): T[] {
  out.length = 0;
  distances.length = 0;
  for (const item of all) {
    if (keep !== undefined && !keep(item)) continue;
    const d = Math.hypot(item.x - x, item.z - z);
    if (d > reach) continue;
    let at = distances.length;
    while (at > 0 && (distances[at - 1] ?? 0) > d) at -= 1;
    if (at >= max) continue;
    distances.splice(at, 0, d);
    out.splice(at, 0, item);
    if (out.length > max) {
      out.length = max;
      distances.length = max;
    }
  }
  return out;
}

export class InkKit {
  readonly uniforms: InkUniforms;
  /** Matériau commun des volumes: sol, décor fusionné, formes provisoires, modèles livrés. */
  readonly volume: InkMaterial;
  /** Ombre de contact sous les personnages. */
  readonly contact: ShaderMaterial;
  /** Nappe du fond d'une pièce (teintes d'écran, sans lumière ni trait). */
  readonly backdrop: ShaderMaterial;
  private readonly depth: ShaderMaterial;
  private readonly layers: DataArrayTexture;
  private readonly noise: DataTexture;
  /** Atlas des façades peintes (ADR 0027): peint au premier lieu qui a des immeubles. */
  private facades: DataTexture | null = null;
  /** Noms peints de l'atlas en cours (rangée des gares): un autre lieu, d'autres noms, repeint. */
  private facadeSigns = '';
  /** Heure du jeu pour les cadrans peints (x: minutes depuis minuit), partagée par les façades. */
  private readonly clock = new Vector4();
  /** Part allumée (0 à 1) des commerces tenus en ville, par rang (`TradingHouse.slot`). */
  readonly houses = new Vector4();
  private readonly pass: InkPass;
  private readonly sun = new SunShadow();
  private readonly lamp = new LampShadow();
  private readonly motes: Motes;
  private readonly fall: Precipitations;
  /** Carte d'abri: où la neige ne tient pas et où la pluie ne tombe pas (`abri.ts`). */
  private readonly shelter: ShelterMap;
  /** Part des précipitations voulue par les options graphiques (0: coupées). */
  private fallShare = 1;
  /** Surfaces et précipitation de la dernière image, recalculées quand la fiche ou la météo change. */
  private look: WeatherLook | null = null;
  private lookSheet: string | null = null;
  private lookWeather: string | null = null;
  private lookFrom: string | null = null;
  /** Changement de temps en cours: la météo passe d'un état à l'autre sans saut. */
  private readonly weatherFade = new WeatherFade();
  private readonly book: AmbianceBook;
  private readonly focus = new Vector3();
  private readonly dirA = new Vector3();
  private readonly dirB = new Vector3();
  private readonly clear = new Color();
  private readonly lampSlots = new LampSlots(MAX_LAMPS, {
    fadeSeconds: INK_SETTINGS.lampSwapSeconds,
    reach: INK_SETTINGS.lights.reach,
  });
  private readonly windows: WindowLight[] = [];
  private readonly stages = new StageSort();
  /** Réutilisé à chaque image (la direction du soleil est celle de l'uniforme). */
  private readonly cull: ViewCull;
  /** Teinte des lampes du lieu (réécrite en place à chaque image) et sa source en `#rrggbb`. */
  private readonly lampColor: [number, number, number] = [0, 0, 0];
  /** Tons clair et demi-teinte d'une pièce sous la lune (`moonlit`): réécrits en place. */
  private readonly moonLit: [number, number, number] = [0, 0, 0];
  private readonly moonHalf: [number, number, number] = [0, 0, 0];
  private lampHex = '';
  private lampRgb: readonly [number, number, number] = [0, 0, 0];
  /** Force des lampes de l'image, lue par `lampLit` (une seule fonction, pas une par image). */
  private lampAmount = 0;
  private readonly lampLit = (lamp: Lamp): boolean => lampPower(this.lampAmount, lamp) > 0;
  private indoorShare = 0;
  private lastFrameAt = 0;
  /** Heure de la dernière image vraiment dessinée (les images sautées ne comptent pas). */
  private lastDrawnAt = 0;
  private toSkip = 0;
  /** L'image précédente a été sautée: on dessine celle-ci avant de juger à nouveau. */
  private resting = false;
  private current: Ambiance | null = null;
  private nextPiece = 0;
  /** Résolution interne adaptative et outil de mesure (ADR 0023, points 11 et 12). */
  private readonly scaler = new InkScale();
  private readonly meter = new InkMeter();
  /** L'outil de mesure se branche au premier rendu (faux: il reste débranché, sans touche). */
  private readonly metered: boolean;
  /**
   * Hauteur (points) sur laquelle se règle l'épaisseur du trait; `null`: celle du canevas. Un
   * petit canevas (aperçu de l'éditeur) donne celle de la fenêtre pour tracer le trait du jeu.
   */
  strokeHeight: number | null = null;
  private mustDraw = false;
  private software: boolean | null = null;
  /** Nom du processeur graphique, et plafond de l'échelle interne qui en découle (1: aucun). */
  private gpu = '';
  private cap = 1;
  private renderer: WebGLRenderer | null = null;
  private canvasWidth = 1;
  private canvasHeight = 1;
  private innerWidth = 1;
  private innerHeight = 1;
  private lastMinutes = 0;
  private lastSheet: string | null = null;
  private lastIndoor = false;
  private chartWanted = false;
  private chartDone = false;
  private readonly chartRead = new Uint8Array(COLOR_CHART.length * 3);

  constructor(book: AmbianceBook = gameAmbiances(), options: InkKitOptions = {}) {
    this.book = book;
    this.metered = options.meter ?? true;
    // Débranché, il ne mesure rien (ses relevés attendent un rendu) et F9 reste au jeu.
    if (!this.metered) this.meter.dispose();
    this.uniforms = createInkUniforms();
    if (options.reducedMotion === true)
      this.uniforms.uFire.value.set(INK_SETTINGS.fire.reducedMotion, 0, 0, 0);
    this.cull = {
      camera: new OrthographicCamera(),
      toSun: this.uniforms.uSunDir.value,
      sun: false,
    };
    this.layers = createInkLayers();
    this.noise = createNoise();
    this.uniforms.uLayers.value = this.layers;
    this.uniforms.uNoise.value = this.noise;
    this.volume = new InkMaterial(this.uniforms);
    this.volume.name = 'encre';
    this.contact = createContactMaterial(this.uniforms);
    this.backdrop = createBackdropMaterial(this.uniforms);
    this.depth = createDepthMaterial(this.uniforms);
    this.pass = new InkPass(4, 4, this.noise);
    this.motes = createMotes(this.uniforms, INK_SETTINGS.motes);
    this.fall = createPrecipitations(this.uniforms, INK_SETTINGS.precipitation.maxCount);
    this.shelter = new ShelterMap(createShelterMaterial(this.uniforms));
    const asked =
      typeof window === 'undefined' ? undefined : scaleFromAddress(window.location.search);
    if (asked !== undefined) this.scaler.fix(asked === 'auto' ? null : asked);
  }

  /** Échelle interne en vigueur (1: pleine finesse) et son mode. */
  scale(): { readonly scale: number; readonly fixed: boolean } {
    return { scale: this.scaler.scale(), fixed: this.scaler.fixedScale() !== null };
  }

  /** Fige l'échelle interne (`null`: adaptative). */
  setScale(scale: number | null): void {
    this.scaler.fix(scale);
  }

  /** Le relevé de l'outil de mesure (`null` tant que son panneau n'a jamais été ouvert). */
  report(): string | null {
    return this.meter.report();
  }

  /** État du rendu à la dernière image, pour l'outil de mesure et le banc. */
  snapshot(): RenderSnapshot {
    const renderer = this.renderer;
    const canvas = renderer?.domElement;
    return {
      cssWidth: canvas?.clientWidth ?? 0,
      cssHeight: canvas?.clientHeight ?? 0,
      pixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio,
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      innerWidth: this.innerWidth,
      innerHeight: this.innerHeight,
      scale: this.scaler.scale() * this.cap,
      scaleCap: this.cap,
      scaleMode: this.scaler.fixedScale() === null ? 'auto' : 'figée',
      scaleChanges: this.scaler.changeCount(),
      programs: renderer?.info.programs?.length ?? 0,
      textures: renderer?.info.memory.textures ?? 0,
      geometries: renderer?.info.memory.geometries ?? 0,
      textureMegabytes: this.textureBytes(this.canvasWidth, this.canvasHeight) / BYTES_PER_MEGABYTE,
      minutes: this.lastMinutes,
      sheet: this.lastSheet,
      indoor: this.lastIndoor,
      chart: this.chartDone ? { expected: CHART_EXPECTED, read: Array.from(this.chartRead) } : null,
    };
  }

  /** Teinte `#rrggbb` des lampes du lieu, relue seulement quand elle change. */
  private placeLamps(color: string): readonly [number, number, number] {
    if (color !== this.lampHex) {
      this.lampHex = color;
      this.lampRgb = hex(color);
    }
    return this.lampRgb;
  }

  /** Bouton « Échelle » du panneau: adaptative, puis chaque palier figé, puis adaptative. */
  private cycleScale(): string {
    const steps = INK_SETTINGS.resolution.steps;
    const fixed = this.scaler.fixedScale();
    const at = fixed === null ? -1 : steps.indexOf(fixed);
    const next =
      fixed !== null && (at < 0 || at === steps.length - 1) ? null : (steps[at + 1] ?? 1);
    this.scaler.fix(next);
    return next === null ? 'adaptative' : `figée à ${String(Math.round(next * 100))} %`;
  }

  /** Un matériau encré de plus (même programme, état propre): eau teintée, vitres, coupe en fondu. */
  material(options: InkMaterialOptions = {}): InkMaterial {
    return new InkMaterial(this.uniforms, options);
  }

  /**
   * Matériau des façades peintes des immeubles de ville (ADR 0027): un programme à lui, compilé
   * seulement dans un lieu qui en a. L'atlas se peint au premier appel et sert ensuite à tous;
   * il se repeint si le lieu nomme d'autres gares (`signs`, la rangée des noms peints).
   */
  facadeMaterial(signs: readonly PaintedSign[] = []): InkMaterial {
    const key = JSON.stringify(signs);
    if (this.facades !== null && key !== this.facadeSigns) {
      this.facades.dispose();
      this.facades = null;
    }
    this.facadeSigns = key;
    this.facades ??= createFacadeAtlas(signs);
    return new InkMaterial(
      this.uniforms,
      { variant: 'facade' },
      {
        uFacades: { value: this.facades },
        uFacadeAtlas: { value: ATLAS_UNIFORM },
        uHouses: { value: this.houses },
        uClock: { value: this.clock },
      },
    );
  }

  /**
   * Matériaux d'un personnage: un numéro de pièce à lui, stable où qu'il marche (son contour ne
   * clignote pas), et la zone « peau lisse » pour sa tête (ton clair garanti, aucune arête).
   */
  characterMaterials(): { body: InkMaterial; head: InkMaterial } {
    // Classe de taille 1 (de 1 à 2,5 m): trait épais de silhouette, comme un meuble.
    const piece = 64 + 1 + (this.nextPiece++ % 62);
    return {
      body: new InkMaterial(this.uniforms, { variant: 'character', piece }),
      head: new InkMaterial(this.uniforms, { variant: 'character', piece, sleek: true }),
    };
  }

  /** Aplat sans lumière (liseré), poussé le long des normales, et reculé derrière son objet. */
  flatMaterial(color: string, push: number, side?: Material['side'], behind = 0): ShaderMaterial {
    return createFlatMaterial(color, push, side, this.uniforms, behind);
  }

  /** Carte du sol du lieu courant (`null`: sol de repli des lieux sans terrain). */
  setGround(
    map: Texture | null,
    width: number,
    height: number,
    /**
     * Limites de sol adoucies d'un grand lieu (`createEdgeMap`) et noeuds de leur treillis par
     * mètre; absentes: la grille telle quelle.
     */
    shift: Texture | null = null,
    steps = 1,
  ): void {
    this.uniforms.uGroundMap.value = map ?? this.noise;
    this.uniforms.uGroundRect.value.set(0, 0, map === null ? 0 : 1 / width, 1 / height);
    if (map === null || shift === null) {
      this.uniforms.uGroundShiftMap.value = this.noise;
      this.uniforms.uGroundShift.value.set(0, 0, 0, 0);
      return;
    }
    // Un noeud au centre de chaque point de la texture: `width * steps + 1` noeuds par rangée.
    const columns = width * steps + 1;
    const rows = height * steps + 1;
    this.uniforms.uGroundShiftMap.value = shift;
    this.uniforms.uGroundShift.value.set(steps / columns, steps / rows, 0.5 / columns, 0.5 / rows);
  }

  /** Particules de l'air, à mettre dans la scène une fois. */
  get air(): Motes['mesh'] {
    return this.motes.mesh;
  }

  /** Pluie et neige qui tombent, à mettre dans la scène une fois. */
  get precipitation(): Precipitations['mesh'] {
    return this.fall.mesh;
  }

  /** Part des précipitations (option graphique des effets): 0 les coupe, 1 les donne entières. */
  setPrecipitationShare(share: number): void {
    this.fallShare = Math.min(1, Math.max(0, share));
  }

  /**
   * Décor fixe du lieu qui abrite de la pluie et de la neige (racines des tuiles et du lieu); vide
   * au départ d'un lieu: la carte d'abri se met hors service.
   */
  setShelterRoots(roots: readonly Object3D[]): void {
    this.shelter.setRoots(roots);
  }

  /** Nombre de fois où la carte d'abri a été dessinée (mesure, tests). */
  shelterDraws(): number {
    return this.shelter.draws;
  }

  /** Particules de pluie ou de neige dessinées à la dernière image (mesure, tests). */
  precipitationCount(): number {
    return this.fall.count();
  }

  /** Surfaces de la saison et de la météo à la dernière image (tests). */
  surfaces(): WeatherLook | null {
    return this.look;
  }

  /** La mise en route étalée des programmes est finie: tout ce qui est en scène se dessine. */
  warm(): boolean {
    return !this.stages.pending;
  }

  /**
   * Une scène neuve arrive au noir: `warm` attend qu'elle ait été triée (il répondait pour la
   * précédente), et l'image du chargement, longue, se dessine quand même: sinon l'ancienne
   * resterait à l'écran en pleine lumière.
   */
  expectScene(): void {
    this.stages.pending = true;
    this.mustDraw = true;
  }

  /** Ambiance de la dernière image (mesure, tests). */
  ambiance(): Readonly<Ambiance> | null {
    return this.current;
  }

  /**
   * Mémoire vidéo que le rendu encré ajoute, en octets (couches, bruit, ombres, cibles), pour un
   * canevas de `width` x `height` à l'échelle interne en vigueur.
   */
  textureBytes(width: number, height: number): number {
    const image = this.layers.image as { width: number; height: number; depth: number };
    const layers = image.width * image.height * image.depth * 4 * (4 / 3);
    const s = INK_SETTINGS;
    // Cartes d'ombre (profondeur, 4 octets) et carte d'abri (un canal à demi-précision, 2 octets,
    // et sa profondeur, 4).
    const shadows = (s.sunShadow.size ** 2 + s.lampShadow.size ** 2) * 4 + s.shelter.size ** 2 * 6;
    const scale = this.scaler.scale() * this.cap;
    // Couleur (4 octets par point), image du contour (8) et profondeur (4), plus l'image finie
    // avant sa mise à l'échelle; le masque du trait: deux octets par carré de quatre points de côté.
    const points = width * height * scale * scale;
    const inner = points * (this.pass.scaled ? 20 : 16) + points / 8;
    // Atlas des façades peintes (mipmaps compris), dans un lieu qui a des immeubles seulement.
    const atlas = this.facades?.image as { width: number; height: number } | undefined;
    const facades = atlas === undefined ? 0 : atlas.width * atlas.height * 4 * (4 / 3);
    return Math.round(layers + 128 * 128 * 4 + shadows + inner + facades);
  }

  /**
   * Pièce sous la lune: la nappe des fenêtres ne garde que `roomSun.moonShare` de son écart au
   * ton d'ombre (tons clair et demi-teinte ramenés vers lui), et l'ombre du soleil autant: à 0,
   * la lune n'entre plus, et la carte d'ombre n'est pas dessinée.
   */
  private moonlit(ambiance: Ambiance, minutes: number): void {
    const moon = roomMoonShare(minutes, RENDER_SETTINGS.lightKeys);
    moonlitRoom(ambiance, moon, INK_SETTINGS.roomSun.moonShare, this.moonLit, this.moonHalf);
  }

  private sunDirection(minutes: number, ambiance: Readonly<Ambiance>, room: boolean): void {
    const out = this.uniforms.uSunDir.value;
    if (ambiance.sun !== null) {
      lightDirection(ambiance.sun[0], ambiance.sun[1], out);
      return;
    }
    const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (room) {
      // Dans une pièce: plafond de hauteur, et ni zénith ni autre fenêtre après le coucher.
      roomLightDirection(m, RENDER_SETTINGS.lightKeys, INK_SETTINGS.roomSun.maxElevationDeg, out);
      return;
    }
    const { from, to, t } = keySpan(m, RENDER_SETTINGS.lightKeys);
    lightDirection(from.azimuthDeg, from.elevationDeg, this.dirA);
    lightDirection(to.azimuthDeg, to.elevationDeg, this.dirB);
    out.copy(this.dirA).lerp(this.dirB, t).normalize();
  }

  /** Caméra de la vue et soleil: ce que les passes écartent (personnages hors champ, ombres inutiles). */
  private viewCull(camera: OrthographicCamera, sun: boolean): ViewCull {
    this.cull.camera = camera;
    this.cull.sun = sun;
    return this.cull;
  }

  /** Une image entière, du calcul de l'ambiance au contour sur le canevas. */
  frame(renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, frame: InkFrame): void {
    const u = this.uniforms;
    const s = INK_SETTINGS;
    const step = frame.dt / Math.max(0.01, s.indoorFadeSeconds);
    const closed = frame.indoor || frame.place?.indoor === true;
    this.indoorShare = closed
      ? Math.min(1, this.indoorShare + step)
      : Math.max(0, this.indoorShare - step);
    const fade = this.weatherFade;
    const sheetChanged = this.look !== null && frame.sheet !== this.lookSheet;
    fade.step(frame.weather, frame.dt, frame.minutes, frame.steady === true || sheetChanged);
    const query = {
      sheet: frame.sheet,
      // Minuit: la première heure repère, toujours la nuit.
      minutes: frame.blind === true ? 0 : frame.minutes,
      indoor: this.indoorShare,
      weather: frame.weather,
      weatherFrom: fade.from,
      weatherShare: fade.share,
      room: frame.room === true,
    };
    const ambiance = ambianceAt(this.book, query);
    if (frame.place !== null) {
      // Le lieu donne la teinte de ses lampes et celle du dehors (vitres, vide autour).
      const lamps = this.placeLamps(frame.place.lamps);
      const gain = s.placeLamps.gain;
      // Réécrit en place: aucun tableau neuf par image (l'ambiance rendue partage ceux du livre).
      const color = this.lampColor;
      color[0] = lamps[0] * gain;
      color[1] = lamps[1] * gain;
      color[2] = lamps[2] * gain;
      ambiance.lampColor = color;
      ambiance.lamps = Math.max(ambiance.lamps, s.placeLamps.minimum);
      ambiance.background = hex(frame.place.outside);
    }
    if (frame.backdrop !== undefined && frame.backdrop !== null)
      ambiance.background = hex(frame.backdrop);
    if (frame.room === true) this.moonlit(ambiance, frame.blind === true ? 0 : frame.minutes);
    this.current = ambiance;
    const lights = frame.lights ?? NO_LIGHTS;
    // Le verre de chaque lampe du lieu suit son allumage, qu'elle pose une flaque ou non.
    const amount = ambiance.lamps;
    for (const lamp of lights.lamps) {
      if (lamp.glass === undefined) continue;
      if (lamp.embers === true) {
        lamp.glass.set(INNER_SCALED, 1, 0, lamp.burn ?? 1);
        continue;
      }
      const power = lampPower(amount, lamp);
      // Quatrième nombre: le feu de l'objet brûle-t-il (langues et braises dessinées) ?
      lamp.glass.set(2, power, power, lamp.burnsByDay === true ? 1 : power);
    }
    this.lampAmount = amount;
    // Au noir (on change de pièce ou de lieu) ou dans une image imposée, rien à fondre.
    const snap = frame.steady === true || frame.exposure <= 0;
    this.lampSlots.update(lights.lamps, frame.focusX, frame.focusZ, frame.dt, snap, this.lampLit);
    nearest(
      lights.windows,
      frame.focusX,
      frame.focusZ,
      MAX_WINDOWS,
      s.lights.reach,
      this.windows,
      windowLit,
    );
    // Une pièce n'a de fenêtres à éclairer que ses passages ouverts: la lumière du dehors, à l'heure
    // vraie (une pièce aveugle est à minuit).
    const daylight =
      frame.room === true && this.windows.length > 0
        ? daylightThrough(
            ambianceAt(this.book, { ...query, minutes: frame.minutes, indoor: 0, room: false }),
            ambiance,
          )
        : null;
    applyAmbiance(
      u,
      ambiance,
      this.lampSlots.lamps,
      this.windows,
      daylight,
      this.lampSlots.weights,
    );
    if (
      this.look === null ||
      frame.sheet !== this.lookSheet ||
      frame.weather !== this.lookWeather ||
      fade.moving() ||
      fade.from !== this.lookFrom
    ) {
      this.look = weatherLook(this.book, frame.sheet, frame.weather, fade.from, fade.share);
      this.lookFrom = fade.from;
      this.lookSheet = frame.sheet;
      this.lookWeather = frame.weather;
      applySurfaces(u, this.look.surfaces);
    }
    const look = this.look;
    applyOutdoorShare(u, 1 - this.indoorShare);
    this.sunDirection(frame.minutes, ambiance, frame.room === true);
    u.uTime.value += frame.dt;
    if (this.renderer !== renderer) {
      this.renderer = renderer;
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = info === null ? '' : String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
      // L'image du contour est à virgule (`AUX_PACKING`): le fondu d'un mur et l'ombre de contact
      // s'y mêlent, ce qu'une cible de 32 bits ne permet qu'avec cette extension.
      for (const name of INK_EXTENSIONS) gl.getExtension(name);
      this.software = info !== null && SOFTWARE.test(this.gpu);
      if (this.metered)
        this.meter.attach(renderer, {
          snapshot: () => this.snapshot(),
          cycleScale: () => this.cycleScale(),
          requestChart: () => {
            this.chartWanted = true;
          },
          setScale: (scale) => {
            this.scaler.fix(scale);
            this.chartWanted = true;
          },
        });
    }
    this.lastMinutes = frame.minutes;
    this.clock.x = frame.minutes;
    ATLAS_UNIFORM.w = litWindows(frame.minutes);
    this.lastSheet = frame.sheet;
    this.lastIndoor = closed;
    // Rendu saturé: on laisse la main au reste du jeu (voir `INK_SETTINGS.breath`).
    const now = performance.now();
    const gap = this.lastFrameAt === 0 ? 0 : now - this.lastFrameAt;
    const slow = gap > s.breath.slowMs;
    this.lastFrameAt = now;
    // Échelle interne: jugée sur l'écart entre deux images, jamais pendant la mise en route d'un
    // lieu; en rendu logiciel (tests, banc) elle ne bouge pas, les captures restent à pleine finesse.
    if (this.stages.pending) this.scaler.hold();
    if (this.software !== true || !s.resolution.softwareFixed) {
      if (this.scaler.sample(gap)) this.meter.log.noteScale(this.scaler.scale());
    }
    if (frame.steady === true || this.mustDraw) this.toSkip = 0;
    else if (slow && this.toSkip === 0 && !this.resting)
      this.toSkip = Math.min(s.breath.maxSkip, Math.floor(gap / s.breath.slowMs));
    if (this.toSkip > 0) {
      this.toSkip -= 1;
      this.resting = true;
      return;
    }
    this.resting = false;
    this.mustDraw = false;
    u.uViewDir.value.set(frame.toCamera.x, frame.toCamera.y, frame.toCamera.z);
    // Plafond de départ sur un processeur graphique intégré (adaptative seulement): les paliers
    // de l'échelle s'appliquent à partir de lui.
    this.cap =
      this.scaler.fixedScale() === null && this.software !== true
        ? startCap(this.gpu, frame.width, frame.height)
        : 1;
    const scale = this.scaler.scale() * this.cap;
    const innerWidth = scale >= 1 ? frame.width : Math.max(1, Math.round(frame.width * scale));
    const innerHeight = scale >= 1 ? frame.height : Math.max(1, Math.round(frame.height * scale));
    this.canvasWidth = frame.width;
    this.canvasHeight = frame.height;
    this.innerWidth = innerWidth;
    this.innerHeight = innerHeight;
    u.uScreen.value.set(innerWidth, innerHeight);
    // Les seuils de détail se comptent en points du canevas, pas de la cible interne: la
    // composition de l'image ne dépend pas de l'échelle interne, seule sa finesse varie.
    const reference = s.resolution.sameOnEveryScreen ? s.resolution.referenceWidth : frame.width;
    u.uPixel.value = innerWidth / reference;
    const pixelsPerMetre = reference / Math.max(1e-3, camera.right - camera.left);
    u.uDetail.value.set(
      detailShare(pixelsPerMetre, s.detail.painted),
      detailShare(pixelsPerMetre, s.detail.hatch),
      detailShare(pixelsPerMetre, s.detail.face),
    );
    this.motes.update(ambiance, frame.focusX, frame.focusZ);
    // Dans une pièce, rien ne tombe: coupé dès le début du fondu d'entrée (un flocon ne passe
    // pas sur la pièce qui apparaît), rendu peu à peu en sortant.
    const fall = look.precipitation;
    this.fall.update(
      fall?.def ?? null,
      fallCount(fall?.count ?? 0, this.fallShare, this.indoorShare, closed || frame.room === true),
      frame.focusX,
      frame.focusZ,
      (frame.focusY ?? 0) - s.precipitation.below,
    );
    if (this.pass.target.width !== innerWidth || this.pass.target.height !== innerHeight)
      this.pass.setSize(innerWidth, innerHeight);
    if (this.chartWanted) {
      this.chartWanted = false;
      this.pass.probe(renderer, frame.width, frame.height, this.chartRead);
      this.chartDone = true;
    }
    this.pass.setAmbiance(ambiance);

    // Compteurs: le total de toutes les passes de l'image (ombres, scène, contour).
    const meter = this.meter;
    renderer.info.autoReset = false;
    renderer.info.reset();
    const background = scene.background;
    scene.background = null;
    camera.updateMatrixWorld();
    this.stages.sort(scene, this.viewCull(camera, ambiance.sunShadow > 0));
    this.focus.set(frame.focusX, frame.rise ?? 0, frame.focusZ);
    // Carte d'abri: seulement quand il y a de la neige au sol, un sol mouillé ou quelque chose qui
    // tombe, dehors; redessinée rarement (voir `abri.ts`).
    const outdoor = this.indoorShare < 1;
    const wanted =
      outdoor && (look.surfaces.snow > 0 || look.surfaces.wet > 0 || this.fall.count() > 0);
    this.shelter.update(
      renderer,
      scene,
      u,
      wanted,
      frame.focusX,
      frame.focusY ?? 0,
      frame.focusZ,
      frame.viewRadius,
      frame.shelterRevision ?? 0,
    );
    if (ambiance.sunShadow > 0) {
      meter.begin(0);
      this.sun.update(renderer, scene, this.depth, u, this.focus, frame.viewRadius);
      meter.end(0, this.sun.size * this.sun.size);
    } else {
      this.sun.idle(renderer, u);
      meter.skip(0);
    }
    // Ombre locale: la plus proche des lampes retenues qui peut en porter une, lampes allumées.
    const caster = ambiance.lamps > 0 ? this.lampSlots.caster() : -1;
    if (caster >= 0) meter.begin(1);
    this.lamp.update(renderer, scene, this.depth, u, this.lampSlots.lamps[caster] ?? null, caster);
    if (caster >= 0) meter.end(1, this.lamp.size * this.lamp.size);
    else meter.skip(1);

    // Profondeur de l'image du contour: une fenêtre autour du point visé, bien plus fine que
    // l'étendue de la caméra.
    const depth = depthWindow(
      this.dirA.copy(this.focus).sub(camera.position).dot(camera.getWorldDirection(this.dirB)),
      camera.near,
      camera.far,
      (camera.top - camera.bottom) / camera.zoom,
    );
    u.uAuxDepth.value.set(depth.from, depth.scale);
    meter.begin(2);
    renderer.setRenderTarget(this.pass.target);
    // La cible garde des valeurs d'écran (sRGB), comme tout ce que le matériau encré y écrit:
    // le fond s'y pose tel quel. Avec un espace de couleur, Three.js le convertirait en linéaire
    // pour une cible (le fond sortait bien plus sombre que la donnée).
    renderer.setClearColor(this.clear.setRGB(...ambiance.background), 1);
    renderer.clear();
    this.pass.clearAux(renderer, ambiance.background);
    renderer.render(scene, camera);
    meter.end(2, innerWidth * innerHeight);
    const o = s.outline;
    const stroke = (this.strokeHeight ?? frame.height) / Math.max(1, frame.height);
    const zoom =
      stroke *
      Math.min(
        o.zoomRange[1],
        Math.max(o.zoomRange[0], o.zoomWidth / Math.max(1e-3, camera.right - camera.left)),
      );
    meter.begin(3);
    this.pass.render(
      renderer,
      camera,
      pixelsPerMetre,
      frame.exposure,
      depth.span,
      zoom,
      frame.width,
      frame.height,
    );
    // Contour à l'échelle interne et son masque, plus la mise à l'échelle vers le canevas quand
    // il y en a une.
    meter.end(
      3,
      innerWidth * innerHeight +
        this.pass.maskPixels +
        (scale >= 1 ? 0 : frame.width * frame.height),
    );
    scene.background = background;
    meter.frame(this.lastDrawnAt === 0 ? 0 : now - this.lastDrawnAt, performance.now() - now, now);
    this.lastDrawnAt = now;
  }

  dispose(): void {
    this.volume.dispose();
    this.contact.dispose();
    this.backdrop.dispose();
    this.depth.dispose();
    this.motes.dispose();
    this.fall.dispose();
    this.shelter.dispose();
    this.pass.dispose();
    this.meter.dispose();
    this.sun.dispose();
    this.lamp.dispose();
    this.layers.dispose();
    this.noise.dispose();
    this.facades?.dispose();
  }
}
