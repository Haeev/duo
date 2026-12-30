/**
 * La scène d'un lieu: son sol, ses volumes fixes (carte) et dynamiques (meubles posés, objets au
 * sol), ses volumes occultants. Tout ce qu'elle crée passe par son `ResourceTracker`: `dispose()`
 * rend la mémoire vidéo du lieu en entier (ADR 0018), le commun (matériaux, personnages) reste.
 */
import {
  Box3,
  type BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  type Texture,
  Vector3,
  Vector4,
} from 'three';
import type { Aimable } from '../cible';
import { glassFamily, inkifyModel, inkTag } from '../encre/conversion';
import { KIND, LAYER } from '../encre/couches';
import { burnsEmbers } from '../encre/lumieres';
import { INK_INNER, INK_SEASONLESS, INNER_SCALED, type InkInner } from '../encre/matiere';
import { createFloorMap } from '../encre/sol';
import { Fadable, isMesh } from '../fondu';
import { type HeightProfile, Occlusion, type OccluderBox, standingProfile } from '../occultation';
import { RENDER_SETTINGS } from '../reglages';
import { ResourceTracker } from '../ressources';
import { bundleGeometry } from './ballot';
import { DECOR_MANIFEST } from './decors-manifeste';
import {
  boxOf,
  footprint,
  groundOfVolume,
  type PlaceDescription,
  type SceneVolume,
} from './description';
import { DOOR_CUT_COUNT, DOOR_CUT_START, groundGeometry, standInGeometry } from './formes';
import { SKITTLES_STAND_INS } from '../quilles/formes';
import { MAP_STATES } from './presents';
import { HARVEST_LOOK } from './reglages-recoltes';
import { type FusedRange, showFused } from './fusion';
import { fusableShape, fuseShapes, type Shape, squareOf } from './meubles-fusionnes';
import { Coats } from './robes';
import { floorGeometry } from './sol';
import { gameClocks } from './aiguilles';
import type { Eye } from './tri-exemplaires';

/**
 * D'où viennent les modèles livrés. `instantiate` rend un objet neuf pour ce nom de modèle, ou
 * `null` s'il n'est pas livré (une forme provisoire le remplace). `key`: l'identifiant de
 * l'exemplaire (sa forme, son cap et sa taille en sont tirés: les mêmes chez les deux joueurs et à
 * chaque visite); `state`: l'état à montrer (`stump`, `bare`...). Les géométries et matériaux de
 * l'objet restent à la source: le lieu ne les libère pas.
 */
export interface ModelSource {
  instantiate(model: string, key?: string, state?: string | null): Object3D | null;
  /** Géométrie fusionnée d'un modèle, à poser en instances (végétation semée des grands lieux). */
  geometryOf?(model: string): BufferGeometry | null;
  /** Charge des fichiers qui n'étaient pas du lancement (`LATE_DECORS`). */
  need?(files: Iterable<string>): Promise<void>;
}

const bounds = new Box3();
const matrix = new Matrix4();
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const up = new Vector3(0, 1, 0);
const white = new Color('#ffffff');

/** Le modèle a-t-il des vitres à reconnaître (famille de `INK_SETTINGS.models.glass`) ? */
function glassOf(model: string | null): { glass: boolean } {
  return { glass: glassFamily(model === null ? undefined : DECOR_MANIFEST.models[model]?.family) };
}

/** Volumes d'un même modèle posés en un seul maillage instancié (cases et plants du potager). */
interface Batch {
  readonly mesh: InstancedMesh;
  readonly volumes: readonly SceneVolume[];
}

/** Meubles fixes réunis d'un carré de la carte; `stale`: à refaire (`regroup`). */
interface Square {
  mesh: Mesh | null;
  stale: boolean;
  /** Ses meubles, par identifiant (un meuble fixe ne change jamais de carré). */
  readonly ids: string[];
}

/** Même volume décrit (données simples: la comparaison se fait sur leur texte). */
function sameVolume(a: SceneVolume, b: SceneVolume): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function sameVolumes(a: readonly SceneVolume[], b: readonly SceneVolume[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x === undefined || y === undefined || !sameVolume(x, y)) return false;
  }
  return true;
}

/** Matériaux communs à tous les lieux, créés et libérés par le moteur. */
export interface PlaceMaterials {
  readonly ground: Material;
  readonly standIn: Material;
  /**
   * Rendu encré (ADR 0023): le matériau que reçoivent les modèles livrés, convertis à leur
   * arrivée; `null` dans l'ancien rendu (ils gardent leurs matériaux).
   */
  readonly ink?: Material | null;
  /** Rendu encré: teinte du dehors d'un lieu clos (cases `vide` du sol), `null`: l'encre. */
  readonly outside?: string | null;
}

class VolumeView implements Aimable {
  readonly fadable: Fadable;
  /** Porte coupée avec son mur (`cutDoors`): elle ne cache plus personne. */
  cut = false;
  private opacity = 1;
  private glow = 0;
  /** Son exemplaire parmi les meubles réunis de son carré (`meubles-fusionnes.ts`), s'il y est. */
  private range: FusedRange | null = null;
  /** Une couche tient son objet (barrière, ardoise): il reste à part. */
  private held = false;
  /** Un geste s'en sert à cette image: il reste à part tant qu'il est redemandé (`lend`). */
  private lent = false;
  private inSpace = true;
  private apart = true;

  constructor(
    readonly volume: SceneVolume,
    readonly object: Object3D,
    /** Vrai si un modèle livré l'affiche, faux pour une forme provisoire. */
    readonly modelled: boolean,
    glowColor: Color,
    /** État montré (`null`: l'état de base). */
    readonly state: string | null,
    /** Rien n'est dessiné (ressource prise, meuble absent): ni lampe ni cible. */
    readonly empty = false,
  ) {
    this.fadable = new Fadable(object, glowColor);
  }

  setOpacity(opacity: number): void {
    this.opacity = opacity;
    this.fadable.apply(this.opacity, this.glow);
    this.settle();
  }

  setGlow(glow: number): void {
    this.glow = glow;
    this.fadable.apply(this.opacity, this.glow);
    this.settle();
  }

  /** L'espace affiché est le sien ou non. */
  setInSpace(inSpace: boolean): void {
    this.inSpace = inSpace;
    this.settle();
  }

  /** Son objet est pris par une couche qui le fait bouger: il ne rentre plus dans son carré. */
  hold(): void {
    this.held = true;
    this.settle();
  }

  lend(lent: boolean): void {
    this.lent = lent;
    this.settle();
  }

  /** A-t-il une place dans le maillage de son carré ? */
  get joined(): boolean {
    return this.range !== null;
  }

  /** Visé ou en fondu: il a ses propres matériaux le temps que cela dure. */
  get busy(): boolean {
    return this.opacity < 1 || this.glow > 0;
  }

  get isHeld(): boolean {
    return this.held || this.lent;
  }

  /** Entre dans un maillage réuni (`null`: en sort, son objet le montre de nouveau). */
  join(range: FusedRange | null): void {
    this.range = range;
    this.apart = false;
    this.settle();
  }

  /** Montré par son objet, ou par son exemplaire: jamais les deux, jamais aucun. */
  private settle(): void {
    const apart = this.range === null || this.isHeld || this.busy;
    if (apart !== this.apart && this.range !== null) showFused(this.range, !apart);
    this.apart = apart;
    this.object.visible = this.inSpace && apart;
  }
}

export class PlaceScene {
  readonly root = new Group();
  readonly occlusion = new Occlusion();
  private readonly tracker = new ResourceTracker();
  private readonly coats = new Coats(this.tracker);
  private readonly fixed = new Map<string, VolumeView>();
  private readonly dynamic = new Map<string, VolumeView>();
  private readonly glowColor = new Color(RENDER_SETTINGS.target.rimColor);
  private readonly inked: Material | null;
  /** Rendu encré: carte du sol d'un petit lieu à sol déclaré (`floor`), `null` sinon. */
  groundMap: Texture | null = null;
  /** Ce volume est-il dans l'espace affiché ? `null`: tout est affiché. */
  private shown: ((volume: SceneVolume) => boolean) | null = null;
  /** États montrés des volumes qui ne sont pas à leur état de base (`setStates`). */
  private states: ReadonlyMap<string, string> = new Map();
  /** Ballot commun des objets au sol sans modèle, créé à la première demande. */
  private bundle: BufferGeometry | null = null;
  /** Volumes dynamiques groupés par modèle (`batch`): un appel de dessin par modèle. */
  private batches: Batch[] = [];
  /** Meubles fixes réunis par carré du dehors (`groupFixed`); `null`: chacun son appel de dessin. */
  private grouping: {
    readonly eye: Eye;
    readonly outdoor: (volume: SceneVolume) => boolean;
  } | null = null;
  private readonly squares = new Map<string, Square>();
  /** Meubles prêtés à un geste (`lend`): vrai s'ils ont été redemandés depuis le dernier `regroup`. */
  private readonly lent = new Map<string, boolean>();
  /** Meubles laissés hors de leur carré refait, visés ou prêtés: ils y rentrent une fois libres. */
  private readonly waiting = new Set<string>();
  /** Le dehors est l'espace affiché (les carrés réunis se montrent). */
  private outside = true;
  /** Verre des lampes posées (modèles à lumière déclarée), par identifiant de volume. */
  private readonly glasses = new Map<string, InkInner>();
  /** Aiguilles propres à un meuble de ce lieu (`clock`), rendues avec lui. */
  private readonly clocks: BufferGeometry[] = [];

  constructor(
    readonly description: PlaceDescription,
    private readonly materials: PlaceMaterials,
    private readonly models: ModelSource | null,
    /** Faux pour un grand lieu: son sol est dessiné tuile par tuile (`grand-lieu.ts`). */
    withGround = true,
    /** Sol en relief d'un grand lieu: hauteur sous un point de la carte; absent: sol plan. */
    private readonly heightAt: ((x: number, y: number) => number) | null = null,
    /** Grand lieu: surface de l'eau sur la case d'un point (`null` hors de l'eau); absent: aucune eau. */
    private readonly waterAt: ((x: number, y: number) => number | null) | null = null,
  ) {
    this.inked = materials.ink ?? null;
    this.root.name = 'lieu';
    if (withGround) {
      const { width, height, floor } = description;
      const geometry = this.tracker.track(
        floor === undefined ? groundGeometry(width, height) : floorGeometry(floor, width, height),
      );
      if (this.inked !== null) {
        // Encre: teinte et matière du sol lues dans la carte du sol (plancher lame par lame, tapis).
        inkTag(geometry, { layer: LAYER.grass, kind: KIND.ground });
        if (floor !== undefined)
          this.groundMap = this.tracker.track(
            createFloorMap(floor, width, height, materials.outside ?? null),
          );
      }
      const ground = new Mesh(geometry, materials.ground);
      ground.receiveShadow = true;
      ground.name = 'sol';
      this.root.add(ground);
    }
    for (const volume of description.volumes) this.fixed.set(volume.id, this.build(volume));
  }

  private build(volume: SceneVolume): VolumeView {
    const state = this.states.get(volume.id) ?? null;
    // Il ne reste rien (ressource prise, pas encore revenue), ou le meuble n'existe pas encore
    // (`when` de la carte): un objet vide garde sa place.
    const gone = state === HARVEST_LOOK.gone || state === MAP_STATES.absent;
    const model =
      volume.model === null || gone
        ? null
        : (this.models?.instantiate(volume.model, volume.id, state) ?? null);
    let object: Object3D;
    if (gone) object = new Group();
    else if (model !== null) {
      object = this.inked === null ? model : inkifyModel(model, this.inked, glassOf(volume.model));
    } else if (volume.standIn === 'bundle') {
      this.bundle ??= this.tracker.track(bundleGeometry());
      if (this.inked !== null) inkTag(this.bundle, { layer: LAYER.plain });
      object = new Mesh(this.bundle, this.materials.standIn);
    } else {
      // Les meubles du jeu de quilles ont leur forme simple construite en code (`rendu/quilles/`).
      const coded = volume.model === null ? undefined : SKITTLES_STAND_INS[volume.model];
      const geometry = this.tracker.track(
        coded?.() ?? standInGeometry(volume, undefined, undefined, state),
      );
      if (this.inked !== null) inkTag(geometry, { layer: LAYER.plain });
      object = new Mesh(geometry, this.materials.standIn);
    }
    // Lampe: son verre s'allume avec elle (le rendu encré écrit son état dans ce vecteur). Modèle
    // à braise sans lumière déclarée: sa braise suit sa part propre (foyer couvert), le reste
    // l'ambiance (mode `INNER_SCALED`, tout à 1 tant que rien ne l'a écrit).
    const sheet =
      model !== null && volume.model !== null && this.inked !== null
        ? DECOR_MANIFEST.models[volume.model]
        : undefined;
    const glass =
      sheet === undefined
        ? null
        : sheet.light !== undefined
          ? new Vector4(2, 0, 0, 0)
          : burnsEmbers(sheet)
            ? new Vector4(INNER_SCALED, 1, 0, 1)
            : null;
    if (glass === null) this.glasses.delete(volume.id);
    else this.glasses.set(volume.id, glass);
    object.traverse((child) => {
      if (isMesh(child)) {
        child.castShadow = volume.shape !== 'slab';
        child.receiveShadow = true;
        if (glass !== null) child.userData[INK_INNER] = glass;
        if (volume.seasonless === true) child.userData[INK_SEASONLESS] = true;
      }
    });
    if (volume.coat !== undefined && model !== null) this.coats.dress(object, volume.coat);
    // Une horloge à sa propre marche a ses propres aiguilles: ses sœurs gardent l'heure du monde.
    const { clock } = volume;
    if (clock !== undefined && volume.model !== null) {
      const { model: name } = volume;
      object.traverse((child) => {
        if (!isMesh(child)) return;
        child.geometry = this.tracker.track(child.geometry.clone());
        gameClocks.add(name, child.geometry, clock);
        this.clocks.push(child.geometry);
      });
    }
    object.name = volume.id;
    // Posé sur le sol tel qu'il est affiché: rien ne flotte ni ne s'enfonce sur un sol en relief
    // (sauf un décor flottant, posé à la surface de l'eau).
    const ground = groundOfVolume(volume, this.heightAt, this.waterAt);
    object.position.set(volume.x, volume.base + ground, volume.y);
    object.rotation.y = volume.yaw ?? (volume.rotation * Math.PI) / 2;
    if (volume.scale !== undefined) object.scale.multiplyScalar(volume.scale);
    this.root.add(object);
    const view = new VolumeView(
      volume,
      object,
      model !== null || gone,
      this.glowColor,
      state,
      gone,
    );
    if (volume.occludes && !gone)
      this.occlusion.add(model === null ? boxOf(volume) : modelBox(volume, object));
    view.setInSpace(this.shown?.(volume) ?? true);
    return view;
  }

  /**
   * Réunit les meubles fixes du dehors par carré de la carte: un appel de dessin par carré, fait
   * peu à peu par `regroup`. `eye`: caméra de la vue; `outdoor`: ce volume est-il dehors ?
   */
  groupFixed(eye: Eye, outdoor: (volume: SceneVolume) => boolean): void {
    this.grouping = { eye, outdoor };
    for (const [id, { volume }] of this.fixed) {
      if (!outdoor(volume)) continue;
      const key = squareOf(volume.x, volume.y);
      const square = this.squares.get(key);
      if (square === undefined) this.squares.set(key, { mesh: null, stale: true, ids: [id] });
      else square.ids.push(id);
    }
  }

  /** Le carré de ce meuble est à refaire (il a changé d'état, ou redevient libre). */
  private staleSquare(volume: SceneVolume): void {
    if (this.grouping?.outdoor(volume) !== true) return;
    const square = this.squares.get(squareOf(volume.x, volume.y));
    if (square !== undefined) square.stale = true;
  }

  /** Les gestes finis rendent leur meuble; un meuble libre sans place fait refaire son carré. */
  private takeBack(): void {
    for (const [id, asked] of this.lent) {
      if (asked) this.lent.set(id, false);
      else {
        this.lent.delete(id);
        (this.fixed.get(id) ?? this.dynamic.get(id))?.lend(false);
      }
    }
    for (const id of this.waiting) {
      const view = this.fixed.get(id);
      if (view !== undefined && (view.busy || view.isHeld)) continue;
      // Rentrer refait tout le carré: on attend que plus aucun voisin ne soit visé, effacé ou prêté.
      // Sinon la visée qui passe d'un meuble à l'autre le referait à chaque fois.
      if (view !== undefined && !view.joined && this.stirring(view.volume)) continue;
      this.waiting.delete(id);
      if (view !== undefined && !view.joined) this.staleSquare(view.volume);
    }
  }

  /** Un meuble de son carré sert-il en ce moment ? Une prise permanente (barrière) ne compte pas. */
  private stirring(volume: SceneVolume): boolean {
    const square = this.squares.get(squareOf(volume.x, volume.y));
    return (
      square?.ids.some((id) => this.lent.has(id) || this.fixed.get(id)?.busy === true) === true
    );
  }

  /**
   * Refait un carré à refaire, s'il y en a: une image en porte un seul, rien ne se fige. D'ici
   * là, chaque meuble se dessine à part, à la même place: l'image est la même. Un meuble visé, à
   * demi effacé ou prêté à un geste reste à part et n'empêche pas les autres d'être réunis; il
   * fait refaire son carré quand plus rien n'y bouge. Vrai si un carré a été refait.
   */
  regroup(): boolean {
    const { grouping, inked } = this;
    if (grouping === null || inked === null) return false;
    this.takeBack();
    for (const [key, square] of this.squares) {
      if (!square.stale) continue;
      const views = square.ids.flatMap((id) => this.fixed.get(id) ?? []);
      this.fillSquare(key, square, views, inked, grouping.eye);
      return true;
    }
    return false;
  }

  private fillSquare(
    key: string,
    square: Square,
    views: readonly VolumeView[],
    material: Material,
    eye: Eye,
  ): void {
    square.stale = false;
    for (const view of views) view.join(null);
    if (square.mesh !== null) {
      square.mesh.removeFromParent();
      this.tracker.release(square.mesh.geometry);
      square.mesh = null;
    }
    const joined: VolumeView[] = [];
    const shapes: Shape[] = [];
    for (const view of views) {
      if (view.empty || view.volume.shape === 'door') continue;
      if (view.busy || view.isHeld) {
        this.waiting.add(view.volume.id);
        continue;
      }
      const shape = fusableShape(view.object, material);
      if (shape === null) continue;
      joined.push(view);
      shapes.push(shape);
    }
    if (joined.length < 2) return;
    const { mesh, ranges } = fuseShapes(shapes, material, eye, this.tracker);
    mesh.name = `meubles-${key}`;
    mesh.visible = this.outside;
    this.root.add(mesh);
    square.mesh = mesh;
    joined.forEach((view, i) => {
      view.join(ranges[i] ?? null);
    });
  }

  /**
   * États montrés (`recoltes.ts`: souche, buisson cueilli, stock vide...), par identifiant de
   * volume; absent: l'état de base. Seuls les volumes dont l'état change sont refaits.
   */
  setStates(states: ReadonlyMap<string, string>): void {
    this.states = states;
    for (const map of [this.fixed, this.dynamic])
      for (const [id, view] of map) {
        if (view.state === (states.get(id) ?? null)) continue;
        this.drop(view);
        map.set(id, this.build(view.volume));
        if (map === this.fixed) this.staleSquare(view.volume);
      }
  }

  private drop(view: VolumeView): void {
    view.hold();
    view.fadable.dispose();
    view.object.removeFromParent();
    this.occlusion.remove(view.volume.id);
    this.glasses.delete(view.volume.id);
    if (!view.modelled && isMesh(view.object) && view.object.geometry !== this.bundle)
      this.tracker.release(view.object.geometry);
  }

  /**
   * Remplace les volumes dynamiques (meubles posés, objets au sol, cases du potager): appelé
   * quand l'état change. Seuls ceux qui changent sont refaits (revue de code mi3): une récolte
   * à l'autre bout du lieu ne reconstruit pas tout, et l'objet visé garde son liseré.
   */
  setDynamic(volumes: readonly SceneVolume[]): void {
    const wanted = new Map<string, SceneVolume>();
    const grouped = new Map<string, SceneVolume[]>();
    for (const volume of volumes) {
      // Un identifiant de la carte gagne: les instances posées ne les croisent jamais (`pose-<n>`).
      if (this.fixed.has(volume.id)) continue;
      if (volume.batch === true && volume.model !== null) {
        const list = grouped.get(volume.model) ?? [];
        list.push(volume);
        grouped.set(volume.model, list);
        continue;
      }
      wanted.set(volume.id, volume);
    }
    // Lots: gardés tels quels si leurs volumes n'ont pas bougé.
    const kept: Batch[] = [];
    for (const batch of this.batches) {
      const model = batch.mesh.name.slice('lot-'.length);
      const list = grouped.get(model);
      if (list !== undefined && sameVolumes(list, batch.volumes)) {
        kept.push(batch);
        grouped.delete(model);
        continue;
      }
      batch.mesh.removeFromParent();
      // Libère les tampons d'instances; la géométrie et le matériau restent à la source.
      batch.mesh.dispose();
    }
    this.batches = kept;
    for (const [model, list] of grouped) {
      const batch = this.batch(model, list);
      // Modèle absent ou en plusieurs morceaux: chaque volume garde son objet.
      if (batch === null) for (const volume of list) wanted.set(volume.id, volume);
      else this.batches.push(batch);
    }
    for (const [id, view] of this.dynamic) {
      const next = wanted.get(id);
      if (next !== undefined && sameVolume(next, view.volume)) {
        wanted.delete(id);
        continue;
      }
      this.drop(view);
      this.dynamic.delete(id);
    }
    for (const [id, volume] of wanted) this.dynamic.set(id, this.build(volume));
  }

  /**
   * Un maillage instancié pour tous les volumes de ce modèle (sans variante ni écart de pose):
   * la géométrie et le matériau du modèle, une instance par volume, posée sur le sol affiché.
   */
  private batch(model: string, volumes: readonly SceneVolume[]): Batch | null {
    const first = volumes[0];
    const sample = first === undefined ? null : (this.models?.instantiate(model, first.id) ?? null);
    // Un modèle à parties mobiles garde un objet par volume: ses parties bougent chacune.
    if (sample === null || !isMesh(sample) || sample.children.length > 0) return null;
    if (this.inked !== null) inkifyModel(sample, this.inked, glassOf(model));
    const mesh = new InstancedMesh(sample.geometry, sample.material, volumes.length);
    mesh.name = `lot-${model}`;
    volumes.forEach((volume, i) => {
      const ground = groundOfVolume(volume, this.heightAt, this.waterAt);
      turn.setFromAxisAngle(up, (volume.rotation * Math.PI) / 2);
      matrix.compose(
        at.set(volume.x, volume.base + ground, volume.y),
        turn,
        size.setScalar(volume.scale ?? 1),
      );
      mesh.setMatrixAt(i, matrix);
      // Teinte d'instance blanche: les couleurs du modèle, et le programme des autres instanciés.
      mesh.setColorAt(i, white);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Un lot ne réunit que des volumes du même modèle: une culture n'est jamais mêlée à un décor.
    if (first?.seasonless === true) mesh.userData[INK_SEASONLESS] = true;
    mesh.visible = this.shown === null || volumes.some(this.shown);
    this.root.add(mesh);
    return { mesh, volumes };
  }

  private dropBatches(): void {
    for (const batch of this.batches) {
      batch.mesh.removeFromParent();
      // Libère les tampons d'instances; la géométrie et le matériau restent à la source.
      batch.mesh.dispose();
    }
    this.batches = [];
  }

  /**
   * Ne dessine que les volumes de l'espace affiché (le dehors, ou la pièce du joueur local);
   * `null`: tout. Les volumes posés ensuite suivent la même règle.
   */
  showWhere(test: ((volume: SceneVolume) => boolean) | null): void {
    this.shown = test;
    for (const map of [this.fixed, this.dynamic])
      for (const view of map.values()) view.setInSpace(test?.(view.volume) ?? true);
    const { grouping } = this;
    this.outside =
      grouping !== null &&
      (test === null || this.description.volumes.some((v) => grouping.outdoor(v) && test(v)));
    for (const square of this.squares.values())
      if (square.mesh !== null) square.mesh.visible = this.outside;
    for (const batch of this.batches)
      batch.mesh.visible = test === null || batch.volumes.some(test);
  }

  /**
   * Portes des pièces selon la caméra: une porte dont le mur est entre la caméra et la pièce se
   * coupe avec lui (on n'en dessine que le bas de l'huisserie, chapeaux à l'encre, sans le
   * vantail); les autres restent entières.
   * `toCamera`: du sol vers la caméra; `threshold`: le seuil des murs (`ROOM_SETTINGS.frontDot`).
   */
  cutDoors(toCamera: { readonly x: number; readonly z: number }, threshold: number): void {
    const flat = Math.hypot(toCamera.x, toCamera.z) || 1;
    for (const view of this.fixed.values()) {
      const { volume, object } = view;
      if (volume.shape !== 'door' || view.modelled || !isMesh(object)) continue;
      const count: unknown = object.geometry.userData[DOOR_CUT_COUNT];
      const start: unknown = object.geometry.userData[DOOR_CUT_START];
      if (typeof count !== 'number') continue;
      // La porte regarde la pièce (+Z local): son mur est devant quand elle tourne le dos à la caméra.
      const angle = (volume.rotation * Math.PI) / 2;
      const facing = (Math.sin(angle) * toCamera.x + Math.cos(angle) * toCamera.z) / flat;
      const cut = facing < -threshold;
      if (cut === view.cut) continue;
      view.cut = cut;
      // Coupée, elle saute le bas de son vantail (`DOOR_CUT_START`): il reste l'huisserie.
      const from = typeof start === 'number' ? start : 0;
      if (cut) object.geometry.setDrawRange(from, count - from);
      else object.geometry.setDrawRange(0, Infinity);
      // Coupée, elle est plus basse qu'un genou: elle sort de l'occultation et redevient pleine.
      if (cut) {
        this.occlusion.remove(volume.id);
        view.setOpacity(1);
      } else if (volume.occludes) this.occlusion.add(boxOf(volume));
    }
  }

  /**
   * Tous les volumes affichés, fixes puis dynamiques (lampes du rendu encré); un meuble dont il
   * ne reste rien, ou absent, n'éclaire pas.
   */
  *volumes(): Generator<SceneVolume> {
    for (const view of this.fixed.values()) if (!view.empty) yield view.volume;
    for (const view of this.dynamic.values()) if (!view.empty) yield view.volume;
  }

  /** Verre de la lampe posée pour ce volume, si son modèle déclare une lumière. */
  glassOf(volume: string): InkInner | undefined {
    return this.glasses.get(volume);
  }

  /**
   * L'objet posé pour cet identifiant (carte ou meuble posé), `null` s'il n'y en a pas. Qui le
   * demande peut le faire bouger: il sort des meubles réunis.
   */
  objectOf(id: string): Object3D | null {
    const view = this.fixed.get(id) ?? this.dynamic.get(id);
    view?.hold();
    return view?.object ?? null;
  }

  /**
   * Comme `objectOf`, le temps d'un geste: redemandé à chaque image, il retourne dans son carré
   * dès qu'on ne le demande plus (`regroup`).
   */
  lend(id: string): Object3D | null {
    const view = this.fixed.get(id) ?? this.dynamic.get(id);
    if (view === undefined) return null;
    this.lent.set(id, true);
    view.lend(true);
    return view.object;
  }

  /** L'objet de la scène qui porte cet identifiant, s'il peut être visé. */
  aimable(id: string): Aimable | null {
    const view = this.fixed.get(id) ?? this.dynamic.get(id);
    return view?.volume.aimable === true && !view.empty ? view : null;
  }

  /** Applique les opacités que l'occultation vient de changer. */
  applyOcclusion(changed: readonly string[]): void {
    for (const id of changed) {
      const view = this.fixed.get(id) ?? this.dynamic.get(id);
      view?.setOpacity(this.occlusion.opacity(id));
    }
  }

  /** Volumes affichés, et combien le sont par une forme provisoire. */
  counts(): { volumes: number; standIns: number; fading: number } {
    let standIns = 0;
    let fading = 0;
    for (const map of [this.fixed, this.dynamic]) {
      for (const view of map.values()) {
        if (!view.modelled) standIns += 1;
        if (view.fadable.copies > 0) fading += 1;
      }
    }
    let batched = 0;
    for (const batch of this.batches) batched += batch.volumes.length;
    return { volumes: this.fixed.size + this.dynamic.size + batched, standIns, fading };
  }

  dispose(): void {
    this.dropBatches();
    for (const view of this.fixed.values()) view.fadable.dispose();
    for (const view of this.dynamic.values()) view.fadable.dispose();
    this.fixed.clear();
    this.dynamic.clear();
    this.squares.clear();
    this.occlusion.clear();
    this.root.removeFromParent();
    this.root.clear();
    for (const geometry of this.clocks) gameClocks.remove(geometry);
    this.clocks.length = 0;
    this.tracker.dispose();
  }
}

/** Relevé des parties debout d'un modèle posé (repère du monde). */
function objectProfile(object: Object3D): HeightProfile {
  const corner = new Vector3();
  const points: number[] = [];
  object.updateMatrixWorld(true);
  object.traverse((child) => {
    if (!isMesh(child)) return;
    const position = child.geometry.getAttribute('position');
    const { index } = child.geometry;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i++) {
      corner.fromBufferAttribute(position, index?.getX(i) ?? i).applyMatrix4(child.matrixWorld);
      points.push(corner.x, corner.y, corner.z);
    }
  });
  const { cell, spread } = RENDER_SETTINGS.occlusion.hollow;
  return standingProfile(points, cell, spread);
}

/**
 * Boîte d'occultation d'un volume à modèle: celle du modèle montré, tel qu'il est posé (variante,
 * cap, échelle, état), élargie à l'emprise du volume. Le houppier d'un arbre s'efface donc sur sa
 * largeur réelle, pas sur la seule case du tronc; une souche ne cache plus rien.
 */
function modelBox(volume: SceneVolume, object: Object3D): OccluderBox {
  bounds.setFromObject(object);
  const size = footprint(volume);
  return {
    id: volume.id,
    ...(volume.hollow === true ? { profile: objectProfile(object) } : {}),
    min: {
      x: Math.min(bounds.min.x, volume.x - size.w / 2),
      y: bounds.min.y,
      z: Math.min(bounds.min.z, volume.y - size.h / 2),
    },
    max: {
      x: Math.max(bounds.max.x, volume.x + size.w / 2),
      y: bounds.max.y,
      z: Math.max(bounds.max.z, volume.y + size.h / 2),
    },
  };
}
