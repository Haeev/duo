/**
 * Couche des personnages assemblés (lot L6, interface `CharacterLayer`): les deux joueurs et les
 * habitants du lieu, chacun assemblé depuis son look, animé par l'état (vitesse, assise, geste),
 * avec visage, ombre de contact, liseré de visée et niveau de détail. Tant que les GLB ne sont pas
 * chargés (ou s'ils manquent), les bonshommes provisoires tiennent la place.
 */
import {
  type AnimationAction,
  type BufferGeometry,
  AnimationMixer,
  BackSide,
  type Camera,
  DataTexture,
  Group,
  LinearFilter,
  type Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Mesh,
  type Object3D,
  type OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  SkinnedMesh,
  Color,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { DECOR_MANIFEST } from '../lieu/decors-manifeste';
import { clampAlongSeat, type Leg, LegPose, solveLeg } from './assise';
import type { Look, Slot } from '../../donnees/schemas/personnage';
import type { Post } from '../../donnees/schemas/service';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { Body, PlayerState } from '../../etat/joueur';
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { GameView } from '../../session';
import {
  type CharacterFrame,
  type CharacterLayer,
  type CharacterLayerDeps,
  type CharacterLayerFactory,
  createStandInCharacters,
} from '../bonshommes';
import { approach } from '../camera';
import { RELIEF_SETTINGS } from '../lieu/reglages-relief';
import type { Aimable } from '../cible';
import { Fadable } from '../fondu';
import { jumped } from '../passage';
import { RENDER_SETTINGS } from '../reglages';
import { type LyingPose, lyingOn, lyingPose } from './allonge';
import {
  Face,
  blendWeights,
  leanAngle,
  type Posture,
  strideRate,
  targetWeights,
  standingPosture,
  newPostureScratch,
} from './animation';
import {
  composeLook,
  defaultPlayerLook,
  lookKey,
  resolveLook,
  silhouetteLook,
  withoutSlots,
} from './apparence';
import { hashString } from './hasard';
import {
  type AssembledGeometry,
  assemble,
  type CharacterLibrary,
  createRig,
  headMorphs,
} from './assemblage';
import { CHARACTER_SETTINGS, type CharacterSettings } from './reglages';
import { heldToolFor, type HeldTool, type HeldToolLibrary, loadHeldTools } from './outils-en-main';
import { ActivityWatch, GestureIndex } from './activites';
import type { GestureDef } from '../../donnees/schemas/geste';
import { villagerView } from '../../simulation/habitants/lecture';
import { clientLook } from '../service/clients';
import { apronPost, withApron } from '../service/tablier';
import { lookRevealed } from '../../simulation/regles/apparence';

interface Shared {
  readonly geometry: AssembledGeometry;
  users: number;
}

/** Une tenue de joueur sous le tablier d'un poste. */
interface Aproned {
  readonly own: unknown;
  readonly apron: Post;
}

interface Figure extends Aimable {
  readonly id: string;
  readonly object: Group;
  readonly key: string;
  readonly shape: string;
  /** Taille choisie dans l'éditeur (cm), cuite dans l'échelle du squelette. */
  readonly chosenHeight: number | undefined;
  readonly height: number;
  readonly legScale: number;
  readonly root: Object3D;
  /** Entre le personnage et son squelette: bascule le corps sur le dos quand il est couché. */
  readonly tilt: Group;
  readonly skinned: SkinnedMesh;
  /** Matériaux propres à ce personnage (rendu encré: son numéro de pièce), libérés avec lui. */
  readonly owned: readonly Material[];
  /** Jambes posées au sol quand le personnage est assis, et la pose du clip gardée de côté. */
  readonly legs: readonly Leg[];
  readonly legPose: LegPose;
  readonly body: SkinnedMesh;
  readonly head: SkinnedMesh | null;
  readonly whole: SkinnedMesh;
  readonly rim: SkinnedMesh;
  readonly blob: Mesh;
  readonly morphs: Readonly<Record<string, number>>;
  readonly mixer: AnimationMixer;
  readonly actions: ReadonlyMap<string, AnimationAction>;
  readonly weights: Map<string, number>;
  /** Faux tant qu'il n'a pas pris sa pose à sa place (création, porte franchie): pas de fondu. */
  animated: boolean;
  readonly face: Face;
  readonly fadable: Fadable;
  lookRef: unknown;
  /** Emplacements ôtés pour la posture (`lie.removes` couché, aucun sinon). */
  strip: readonly Slot[];
  placed: boolean;
  x: number;
  y: number;
  lift: number;
  /** Hauteur du sol affiché sous ses pieds (relief d'un grand lieu), rattrapée en douceur. */
  ground: number;
  facing: number;
  /** Inclinaison dans les virages (rad, `leanAngle`). */
  lean: number;
  phase: number;
  far: boolean;
  /** Où l'état le posait à l'image passée (`seen`: connu), pour reconnaître une porte franchie. */
  readonly last: { x: number; y: number; seen: boolean };
  /** Pixels par mètre à l'écran, relevés au dernier rendu de son ombre de contact. */
  pixelsPerMeter: number;
  /** Outil montré dans la main pendant le geste en cours (`outils-en-main.ts`), `null`: mains nues. */
  tool: { readonly key: string; readonly mesh: Mesh } | null;
}

const target = new Map<string, number>();
/** Taille du gabarit adulte (m), à laquelle sont mesurées les longueurs des réglages. */
const ADULT_HEIGHT = 1.7;
const STILL: Posture = { kind: 'stand', speed: 0 };
const SIT: Posture = { kind: 'sit' };
const postureScratch = newPostureScratch();
/** Outils déclarés par un geste, une seule fois chacun (la clé est l'objet de données). */
const declaredTools = new WeakMap<object, HeldTool>();

function clipPosture(clip: string, at: number | null): Posture {
  postureScratch.clip.clip = clip;
  postureScratch.clip.at = at;
  return postureScratch.clip;
}

function declaredTool(declared: {
  readonly model: string;
  readonly hand: HeldTool['hand'];
}): HeldTool {
  let tool = declaredTools.get(declared);
  if (tool === undefined) {
    tool = { model: declared.model, hand: declared.hand, carry: null };
    declaredTools.set(declared, tool);
  }
  return tool;
}
const size = new Vector2();
const cameraPoint = new Vector3();
const blobPoint = new Vector3();
const lying: LyingPose = { x: 0, y: 0, facing: 0, height: 0 };
/** Aucun emplacement ôté (même référence partout: la comparaison de `ensure` est une identité). */
const NONE: readonly Slot[] = [];

/** Pastille dégradée de l'ombre de contact (texture calculée, sans canevas). */
function contactTexture(opacity: number): DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j += 1)
    for (let i = 0; i < n; i += 1) {
      const dx = (i + 0.5) / n - 0.5;
      const dy = (j + 0.5) / n - 0.5;
      const r = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = (1 - r * r) * (1 - r) * opacity;
      const o = (j * n + i) * 4;
      data[o] = 40;
      data[o + 1] = 32;
      data[o + 2] = 28;
      data[o + 3] = Math.round(Math.max(0, a) * 255);
    }
  const texture = new DataTexture(data, n, n, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Hauteur d'un personnage à l'écran (pixels CSS) par mètre, selon la caméra du rendu. */
function pixelsPerMeter(renderer: WebGLRenderer, camera: Camera, at: Vector3): number {
  renderer.getSize(size);
  const ortho = camera as Partial<OrthographicCamera>;
  if (ortho.isOrthographicCamera === true) {
    const c = camera as OrthographicCamera;
    return (size.y * c.zoom) / Math.max(1e-6, c.top - c.bottom);
  }
  const p = camera as PerspectiveCamera;
  camera.getWorldPosition(cameraPoint);
  const distance = Math.max(0.1, cameraPoint.distanceTo(at));
  return size.y / (2 * distance * Math.tan(((p.fov || 50) * Math.PI) / 360));
}

/** Assise tenue: dessus et bord avant, et, pour un meuble à accoudoirs, de quoi rester entre eux. */
interface Seat {
  readonly height: number;
  readonly front: number;
  readonly side?: {
    readonly x: number;
    readonly y: number;
    readonly halfWidth: number;
    readonly clear: number;
  };
}

const legTarget = new Vector3();
const shadeColor = new Color();
/** Référence de look d'une silhouette (et clé de son look composé). */
const SILHOUETTE = 'silhouette';

/** Clé de géométrie partagée: une silhouette ne partage pas la géométrie du même look en couleurs. */
function shadedKey(key: string, shade: string | null): string {
  return shade === null ? key : `${key}|ombre:${shade}`;
}

/** Peint tous les sommets d'une même teinte: plus de peau, de traits ni de couleur de tenue. */
function paintFlat(geometry: BufferGeometry, tint: Color): void {
  const colors = geometry.getAttribute('color');
  for (let i = 0; i < colors.count; i += 1) colors.setXYZ(i, tint.r, tint.g, tint.b);
  colors.needsUpdate = true;
}

export class AssembledCharacters implements CharacterLayer {
  private readonly material: MeshStandardMaterial;
  private readonly rimMaterial: Material;
  private readonly blobGeometry: PlaneGeometry;
  private readonly blobMaterial: Material;
  private readonly blobTexture: DataTexture;
  private readonly glowColor = new Color(RENDER_SETTINGS.target.rimColor);
  private readonly geometries = new Map<string, Shared>();
  private readonly composed = new Map<string, Look>();
  private readonly players: [Figure | null, Figure | null] = [null, null];
  private readonly aprons: [Aproned | null, Aproned | null] = [null, null];
  private readonly villagers = new Map<string, Figure>();
  /** Hauteur du sol affiché (relief d'un grand lieu), donnée par le moteur à chaque image. */
  private ground: ((x: number, y: number) => number) | null = null;
  private readonly unsubscribe: () => void;
  private library: CharacterLibrary | null = null;
  /** Modèles des outils tenus pendant les gestes; `null` tant qu'ils ne sont pas chargés (ou absents). */
  private tools: HeldToolLibrary | null = null;
  private fallback: CharacterLayer | null;
  private disposed = false;
  /** Activités des joueurs (pêche, cuisine, ouvrage, musique, draisine) et leurs gestes déclarés. */
  private readonly activities: ActivityWatch;
  private readonly gestures: GestureIndex;
  /** Dernier état affiché: les événements d'activité y lisent le pas et le lieu. */
  private world: ReadonlyWorld | null = null;
  /** Assemblages faits depuis la création (mesure et tests). */
  assemblies = 0;

  constructor(
    private readonly deps: CharacterLayerDeps,
    private readonly view: Pick<GameView, 'content' | 'onEvent'>,
    library: Promise<CharacterLibrary> | CharacterLibrary,
    private readonly settings: CharacterSettings = CHARACTER_SETTINGS,
    private readonly gestureTime: (() => number | null) | null = null,
    tools: Promise<HeldToolLibrary> | HeldToolLibrary | null = null,
  ) {
    this.material = new MeshStandardMaterial({
      vertexColors: true,
      roughness: settings.roughness,
      metalness: 0,
    });
    this.material.name = 'figurine';
    const ink = deps.ink ?? null;
    const width = settings.rim.width;
    const rim = new MeshBasicMaterial({ color: settings.rim.color, side: BackSide });
    this.rimMaterial = ink === null ? rim : ink.flatMaterial(settings.rim.color, width, BackSide);
    // Liseré: la coque gonfle le long des normales avant le skinning, elle suit donc la pose.
    rim.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize( normal ) * ${width.toFixed(4)};`,
      );
    };
    this.blobGeometry = new PlaneGeometry(settings.contact.width, settings.contact.depth).rotateX(
      -Math.PI / 2,
    );
    this.blobTexture = contactTexture(settings.contact.opacity);
    this.blobMaterial =
      ink?.contact ??
      new MeshBasicMaterial({
        map: this.blobTexture,
        transparent: true,
        depthWrite: false,
      });
    if (ink !== null) rim.dispose();
    this.activities = new ActivityWatch(settings);
    this.gestures = new GestureIndex(view.content.gestures);
    this.unsubscribe = view.onEvent((event) => {
      this.onEvent(event);
    });
    if (library instanceof Promise) {
      this.fallback = createStandInCharacters(deps);
      library.then(
        (ready) => {
          if (this.disposed) {
            ready.dispose();
            return;
          }
          this.library = ready;
          this.fallback?.dispose();
          this.fallback = null;
        },
        () => {
          // GLB absents ou illisibles: les bonshommes provisoires restent, le jeu continue.
        },
      );
    } else {
      this.fallback = null;
      this.library = library;
    }
    if (tools instanceof Promise)
      tools.then(
        (ready) => {
          if (this.disposed) ready.dispose();
          else this.tools = ready;
        },
        () => {
          // Outils absents ou illisibles: les gestes se jouent mains nues.
        },
      );
    else this.tools = tools;
  }

  /** Bibliothèque chargée (les bonshommes provisoires ont cédé la place). */
  ready(): boolean {
    return this.library !== null;
  }

  private onEvent(event: GameEvent): void {
    if (this.world !== null) this.activities.observe(this.view.content, this.world, event);
    if (this.library === null) return;
    if (event.type === 'talk_page') {
      const figure =
        event.speaker === 'player' ? this.players[event.player] : this.villagers.get(event.speaker);
      figure?.face.talk();
      return;
    }
    const rule = this.settings.eventExpressions[event.type];
    if (rule === undefined) return;
    let figure: Figure | null | undefined = null;
    if (rule.who === 'villager' && 'villager' in event) figure = this.villagers.get(event.villager);
    if (rule.who === 'player' && 'player' in event) figure = this.players[event.player];
    figure?.face.show(rule.expression, rule.seconds);
  }

  /** Fait prendre une expression à un personnage (`player-0`, `player-1` ou un habitant). */
  express(id: string, expression: string, seconds: number): void {
    const figure =
      id === 'player-0'
        ? this.players[0]
        : id === 'player-1'
          ? this.players[1]
          : this.villagers.get(id);
    figure?.face.show(expression, seconds);
  }

  private acquire(
    look: Look,
    library: CharacterLibrary,
    shade: string | null,
  ): { key: string; shared: Shared; shape: string } {
    const resolved = resolveLook(look, library.catalogue, library.morphologies);
    const key = shadedKey(lookKey(resolved), shade);
    let shared = this.geometries.get(key);
    if (shared === undefined) {
      const geometry = assemble(resolved, library);
      if (shade !== null) {
        shadeColor.set(shade);
        for (const part of [geometry.body, geometry.head, geometry.whole])
          if (part !== null) paintFlat(part, shadeColor);
      }
      shared = { geometry, users: 0 };
      this.assemblies += 1;
      this.geometries.set(key, shared);
    }
    shared.users += 1;
    return { key, shared, shape: resolved.shape };
  }

  private release(key: string): void {
    const shared = this.geometries.get(key);
    if (shared === undefined) return;
    shared.users -= 1;
    if (shared.users > 0) return;
    shared.geometry.body.dispose();
    shared.geometry.head?.dispose();
    shared.geometry.whole.dispose();
    this.geometries.delete(key);
  }

  private create(id: string, look: Look, library: CharacterLibrary, shade: string | null): Figure {
    const { key, shared, shape } = this.acquire(look, library, shade);
    const { root, skeletonOf } = createRig(library, shape, look.height);
    const parent = skeletonOf.parent ?? root;
    // Encre: chaque personnage a ses deux matériaux (même programme), donc son numéro de pièce.
    const inked = this.deps.ink?.characterMaterials() ?? null;
    const bind = (geometry: AssembledGeometry['body'], face = false): SkinnedMesh => {
      const material = inked === null ? this.material : face ? inked.head : inked.body;
      const mesh = new SkinnedMesh(geometry, material);
      mesh.bind(skeletonOf.skeleton, skeletonOf.bindMatrix);
      // Bornes du maillage au repos fausses une fois animé: on dessine toujours (14 personnages au plus).
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const body = bind(shared.geometry.body);
    const head = shared.geometry.head === null ? null : bind(shared.geometry.head, true);
    if (head !== null) head.updateMorphTargets();
    const whole = bind(shared.geometry.whole);
    whole.visible = false;
    const object = new Group();
    object.name = `personnage-${id}`;
    const tilt = new Group();
    tilt.add(root);
    object.add(tilt);
    const fadable = new Fadable(root, this.glowColor);
    // Liseré ajouté après le relevé du fondu: il garde son matériau propre.
    const rim = new SkinnedMesh(shared.geometry.whole, this.rimMaterial);
    rim.bind(skeletonOf.skeleton, skeletonOf.bindMatrix);
    rim.frustumCulled = false;
    rim.visible = false;
    parent.add(rim);
    const blob = new Mesh(this.blobGeometry, this.blobMaterial);
    blob.renderOrder = 1;
    object.add(blob);
    const mixer = new AnimationMixer(root);
    const actions = new Map<string, AnimationAction>();
    for (const [name, clip] of library.clipsFor(shape)) {
      const action = mixer.clipAction(clip);
      action.setEffectiveWeight(0);
      action.play();
      actions.set(name, action);
    }
    const legs: Leg[] = [];
    for (const [upperName, lowerName, footName] of this.settings.seat.legs) {
      const upper = root.getObjectByName(upperName);
      const lower = root.getObjectByName(lowerName);
      const foot = root.getObjectByName(footName);
      if (upper !== undefined && lower !== undefined && foot !== undefined)
        legs.push({ upper, lower, foot });
    }
    const lengths = library.morphologies.shapes[shape];
    const figure: Figure = {
      id,
      object,
      key,
      shape,
      chosenHeight: look.height,
      height: library.height(shape),
      legScale: (lengths?.legs ?? 1) * (lengths?.scale ?? 1),
      root,
      tilt,
      skinned: skeletonOf,
      owned: inked === null ? [] : [inked.body, inked.head],
      legs,
      legPose: new LegPose(legs),
      body,
      head,
      whole,
      rim,
      blob,
      morphs: shared.geometry.head === null ? {} : headMorphs(shared.geometry.head),
      mixer,
      actions,
      weights: new Map(),
      animated: false,
      face: new Face(hashString(id)),
      fadable,
      lookRef: null,
      strip: NONE,
      placed: false,
      x: 0,
      y: 0,
      lift: 0,
      ground: 0,
      facing: 0,
      lean: 0,
      phase: 0,
      far: false,
      last: { x: 0, y: 0, seen: false },
      pixelsPerMeter: 0,
      tool: null,
      setGlow: (glow) => {
        fadable.apply(1, glow);
        rim.visible = glow > 0;
      },
    };
    blob.onBeforeRender = (renderer, _scene, camera) => {
      blob.getWorldPosition(blobPoint);
      figure.pixelsPerMeter = pixelsPerMeter(renderer, camera, blobPoint);
    };
    this.deps.root.add(object);
    return figure;
  }

  private remove(figure: Figure): void {
    figure.fadable.dispose();
    figure.mixer.stopAllAction();
    figure.mixer.uncacheRoot(figure.root);
    figure.skinned.skeleton.dispose();
    for (const material of figure.owned) material.dispose();
    figure.object.removeFromParent();
    this.release(figure.key);
  }

  /** Le personnage de ce look, refait si le look a changé (éditeur, sauvegarde relue). */
  private ensure(
    current: Figure | null,
    id: string,
    lookRef: unknown,
    lookOf: () => Look,
    library: CharacterLibrary,
    /** Teinte unique d'une silhouette (apparence pas encore révélée), `null`: les vraies couleurs. */
    shade: string | null = null,
    /** Emplacements ôtés pour la posture du moment (coiffe au lit). */
    strip: readonly Slot[] = NONE,
  ): Figure {
    if (current !== null && current.lookRef === lookRef && current.strip === strip) return current;
    const look = withoutSlots(lookOf(), strip);
    const key = shadedKey(
      lookKey(resolveLook(look, library.catalogue, library.morphologies)),
      shade,
    );
    if (current !== null && current.key === key && current.chosenHeight === look.height) {
      current.lookRef = lookRef;
      current.strip = strip;
      return current;
    }
    const next = this.create(id, look, library, shade);
    next.lookRef = lookRef;
    next.strip = strip;
    if (current !== null) {
      next.x = current.x;
      next.y = current.y;
      next.facing = current.facing;
      next.ground = current.ground;
      next.placed = current.placed;
      this.remove(current);
    }
    return next;
  }

  private playerLook(
    index: 0 | 1,
    player: DeepReadonly<PlayerState>,
    library: CharacterLibrary,
  ): Look {
    if (player.look !== null) return player.look as Look;
    const key = `player-${String(index)}-${player.gender ?? ''}`;
    let look = this.composed.get(key);
    if (look === undefined) {
      look = defaultPlayerLook(
        index,
        player.gender,
        this.view.content.settings.start.shapes,
        this.deps.playerColors[index],
        library.catalogue,
        this.settings,
      );
      this.composed.set(key, look);
    }
    return look;
  }

  /** Repère stable de « cette tenue sous ce tablier »: le même objet tant que rien ne change. */
  private apronRef(index: 0 | 1, own: unknown, apron: Post): Aproned {
    const last = this.aprons[index];
    if (last !== null && last.own === own && last.apron === apron) return last;
    const next = { own, apron };
    this.aprons[index] = next;
    return next;
  }

  /** La silhouette commune des joueurs pas encore révélés (composée une fois). */
  private hiddenLook(library: CharacterLibrary): Look {
    let look = this.composed.get(SILHOUETTE);
    if (look === undefined) {
      look = silhouetteLook(
        this.view.content.settings.start.shapes,
        library.catalogue,
        this.settings,
      );
      this.composed.set(SILHOUETTE, look);
    }
    return look;
  }

  private villagerLook(
    placeId: string,
    id: string,
    library: CharacterLibrary,
  ): { ref: unknown; look: () => Look } {
    const guest = clientLook(this.view.content, placeId, id);
    // Un client de restaurant: sa fiche, sinon une apparence tirée de son type.
    const def = guest ?? this.view.content.places[placeId]?.villagers.find((v) => v.id === id);
    const seed = guest?.kind ?? id;
    if (def?.look !== null && def?.look !== undefined) {
      const look = def.look;
      return { ref: look, look: () => look };
    }
    return {
      ref: seed,
      look: () => {
        let look = this.composed.get(seed);
        if (look === undefined) {
          look = composeLook(seed, library.catalogue, {}, this.settings);
          this.composed.set(seed, look);
        }
        return look;
      },
    };
  }

  /** Dessus de l'assise que tient ce joueur dans le lieu, `null` s'il n'est pas assis. */
  private seatOf(frame: CharacterFrame, index: 0 | 1): Seat | null {
    const objects = frame.place.objects;
    for (const object in objects) {
      const seats = objects[object]?.sit;
      if (!(seats?.includes(index) ?? false)) continue;
      return this.seatOfObject(frame, object);
    }
    return null;
  }

  /** Assise d'un meuble du lieu (modèle livré, sinon forme provisoire). */
  private seatOfObject(frame: CharacterFrame, object: string): Seat {
    const placeId = frame.world.common.place;
    const placed =
      this.view.content.places[placeId]?.map.objects.find((o) => o.id === object) ??
      frame.place.placed.find((p) => p.id === object);
    const def = placed === undefined ? undefined : this.view.content.props[placed.type];
    const model = def?.model;
    const measured =
      (model === undefined ? undefined : this.settings.seat.byModel[model]) ??
      this.settings.seat.standIn;
    // Réglage par meuble dans ses données (brique `sit`), prioritaire sur le modèle.
    const brick = def?.bricks.find((b) => b.brick === 'sit');
    const seat =
      brick?.brick === 'sit'
        ? { height: brick.height ?? measured.height, front: brick.front ?? measured.front }
        : measured;
    const shape = model === undefined ? undefined : DECOR_MANIFEST.models[model];
    const clear = shape === undefined ? undefined : this.settings.seat.sideClear[shape.family];
    if (placed === undefined || shape === undefined || clear === undefined) return seat;
    return { ...seat, side: { x: placed.x, y: placed.y, halfWidth: shape.size.w / 2, clear } };
  }

  private follow(
    figure: Figure,
    body: Pick<DeepReadonly<Body>, 'x' | 'y' | 'facing'>,
    posture: Posture,
    seat: Seat | null,
    dt: number,
    /** Porté par un véhicule: hauteur de son plancher. Le personnage le suit d'un bloc. */
    carried: number | null = null,
  ): void {
    let x = body.x;
    let y = body.y;
    if (seat?.side !== undefined) {
      // Le long de l'assise: jamais dans l'accoudoir, quel que soit le gabarit.
      const lx = -Math.sin(body.facing);
      const ly = Math.cos(body.facing);
      const along = (x - seat.side.x) * lx + (y - seat.side.y) * ly;
      const kept = clampAlongSeat(along, seat.side.halfWidth, seat.side.clear);
      x += (kept - along) * lx;
      y += (kept - along) * ly;
    }
    if (seat !== null) {
      const s = this.settings.seat;
      const forward = Math.max(0, seat.front - s.clipKnee * figure.legScale + s.kneeMargin);
      x += Math.cos(body.facing) * forward;
      y += Math.sin(body.facing) * forward;
    }
    // Le bassin pose sur l'assise à sa vraie hauteur, quelle que soit celle du clip (0,50 m pour
    // le gabarit adulte): les jambes sont ensuite ramenées au sol une à une (`groundLegs`).
    const lift = seat === null ? 0 : seat.height - this.settings.seat.clipSeat * figure.legScale;
    const ground = carried ?? this.ground?.(x, y) ?? 0;
    if (!figure.placed) {
      figure.animated = false;
      figure.x = x;
      figure.y = y;
      figure.lift = lift;
      figure.ground = ground;
      figure.facing = body.facing;
      figure.lean = 0;
      figure.placed = true;
    } else {
      // À bord d'un véhicule qui roule, tout lissage laisserait le personnage derrière son banc.
      const k = carried === null ? approach(dt, this.settings.smoothHalfLife) : 1;
      figure.x += (x - figure.x) * k;
      figure.y += (y - figure.y) * k;
      figure.lift += (lift - figure.lift) * approach(dt, this.settings.locomotion.fadeHalfLife);
      // Une marche (bordure, quai) se monte en douceur: la hauteur ne saute pas d'une image à l'autre.
      figure.ground +=
        (ground - figure.ground) *
        (carried === null ? approach(dt, RELIEF_SETTINGS.stepHalfLife) : 1);
      const turn = Math.atan2(
        Math.sin(body.facing - figure.facing),
        Math.cos(body.facing - figure.facing),
      );
      const turned = turn * approach(dt, this.settings.turnHalfLife);
      figure.facing += turned;
      const speed = posture.kind === 'stand' ? posture.speed : 0;
      figure.lean = leanAngle(figure.lean, speed, dt > 0 ? turned / dt : 0, dt, this.settings);
    }
    figure.object.position.set(figure.x, figure.ground + figure.lift, figure.y);
    // Cap de l'état: 0 vers l'est, PI/2 vers le sud. Le personnage regarde vers +Z au repos.
    figure.object.rotation.y = Math.PI / 2 - figure.facing;
    figure.tilt.rotation.x = 0;
    // Autour de l'axe de la marche (+Z du personnage), pivot aux pieds: vers l'intérieur du virage.
    figure.tilt.rotation.z = figure.lean;
    figure.blob.visible = true;
    // L'ombre de contact se pose sur le plus haut du sol qu'elle couvre: sur un talus ou une
    // bordure, aucune de ses parties ne passe dessous.
    figure.blob.position.y =
      this.settings.contact.lift -
      figure.lift +
      this.contactRise(figure.x, figure.y, figure.ground);
    this.animate(figure, posture, dt);
    if (seat !== null) this.groundLegs(figure);
  }

  /** De combien le sol dépasse la hauteur des pieds sous l'ombre de contact (m), 0 sur un sol plan. */
  private contactRise(x: number, y: number, feet: number): number {
    const ground = this.ground;
    if (ground === null) return 0;
    const r = this.settings.contact.depth / 2;
    return Math.max(
      0,
      ground(x - r, y) - feet,
      ground(x + r, y) - feet,
      ground(x, y - r) - feet,
      ground(x, y + r) - feet,
    );
  }

  /**
   * Assis: chaque cheville revient à la hauteur qu'elle a dans le clip au-dessus du sol (le clip
   * est fait pieds au sol), donc au sol quelle que soit la hauteur de l'assise. Jambe trop
   * courte: elle garde la pose du clip, le pied pend.
   */
  private groundLegs(figure: Figure): void {
    if (figure.lift === 0 || figure.legs.length === 0) return;
    figure.object.updateMatrixWorld(true);
    figure.legPose.keep();
    for (const leg of figure.legs) {
      leg.foot.getWorldPosition(legTarget);
      legTarget.y -= figure.lift;
      solveLeg(leg, legTarget, this.settings.seat.legSlack);
    }
  }

  /** Taille affichée du personnage (m): celle de l'éditeur, sinon celle de sa silhouette. */
  private tallness(figure: Figure): number {
    return figure.chosenHeight === undefined ? figure.height : figure.chosenHeight / 100;
  }

  /**
   * Couché sur le dos: pieds vers la façade du lit, tête sur l'oreiller, dos sur le couchage. Le
   * corps garde sa pose de repos (bras le long du corps); il se pose d'un coup, comme la simulation.
   */
  private lie(figure: Figure, pose: LyingPose, dt: number): void {
    const scale = this.tallness(figure) / ADULT_HEIGHT;
    if (!figure.placed) figure.animated = false;
    figure.x = pose.x;
    figure.y = pose.y;
    figure.facing = pose.facing;
    figure.lift = pose.height + this.settings.lie.back * scale;
    figure.ground = this.ground?.(pose.x, pose.y) ?? 0;
    figure.placed = true;
    figure.object.position.set(figure.x, figure.ground + figure.lift, figure.y);
    figure.object.rotation.y = Math.PI / 2 - figure.facing;
    // Rotation de -90 degrés autour de l'axe gauche-droite: la tête part vers -Z (le dos du lit),
    // le visage vers le haut.
    figure.tilt.rotation.x = -Math.PI / 2;
    figure.tilt.rotation.z = 0;
    figure.lean = 0;
    figure.blob.visible = false;
    this.animate(figure, STILL, dt);
  }

  private animate(figure: Figure, posture: Posture, dt: number): void {
    const library = this.library;
    if (library === null) return;
    const c = this.settings.clips;
    // Les jambes posées à l'image passée reviennent à la pose du clip avant le mélange.
    figure.legPose.restore();
    const names = new Set(figure.actions.keys());
    targetWeights(posture, names, target, this.settings);
    // Un clip absent (geste pas livré, catalogue incomplet) laisserait le squelette au repos de
    // liaison, bras écartés: on joue le repos à sa place.
    let known = 0;
    for (const [name, weight] of target) if (figure.actions.has(name)) known += weight;
    if (known < 1e-3) {
      target.clear();
      const fallback = figure.actions.has(c.idle) ? c.idle : figure.actions.keys().next().value;
      if (fallback !== undefined) target.set(fallback, 1);
    }
    // Un geste qui commence part de son début (anticipation, puis temps fort): tous les clips
    // tournent en continu à poids nul, il aurait sinon commencé n'importe où.
    for (const name of target.keys()) {
      const action = figure.actions.get(name);
      if (posture.kind === 'clip' && action !== undefined && (figure.weights.get(name) ?? 0) < 1e-3)
        action.time = 0;
    }
    // Personnage qui vient de paraître (création, retour après une porte): il prend sa pose tout
    // de suite. Le fondu depuis zéro le montrait quelques images dans sa pose de liaison.
    if (figure.weights.size === 0 || !figure.animated) {
      figure.weights.clear();
      for (const [name, weight] of target) figure.weights.set(name, weight);
      figure.animated = true;
    } else blendWeights(figure.weights, target, dt, this.settings.locomotion.fadeHalfLife);
    const walk = figure.actions.get(c.walk);
    const run = figure.actions.get(c.run);
    if (posture.kind === 'stand' && walk !== undefined && run !== undefined) {
      const runWeight =
        (figure.weights.get(c.run) ?? 0) /
        Math.max(1e-3, (figure.weights.get(c.walk) ?? 0) + (figure.weights.get(c.run) ?? 0));
      const rate = strideRate(
        posture.speed,
        library.stride(c.walk) * figure.legScale,
        library.stride(c.run) * figure.legScale,
        Number.isFinite(runWeight) ? runWeight : 0,
        walk.getClip().duration,
        run.getClip().duration,
        this.settings,
      );
      // Marche et course partagent la phase: le fondu de l'une à l'autre ne fait pas trébucher.
      figure.phase = (figure.phase + rate * dt) % 1;
    }
    for (const [name, action] of figure.actions) {
      const weight = figure.weights.get(name) ?? 0;
      action.setEffectiveWeight(weight);
      if (action === walk || action === run) {
        action.timeScale = 0;
        action.time = figure.phase * action.getClip().duration;
      }
    }
    figure.mixer.update(dt);
    // Atelier: un geste figé à l'instant demandé (jamais en jeu, où `gestureTime` est absent).
    // Un geste d'activité peut imposer le sien, qui passe devant (`at`: le balancier de la draisine).
    const heldAction = posture.kind === 'clip' ? figure.actions.get(posture.clip) : undefined;
    const held = posture.kind === 'clip' ? (this.gestureTime?.() ?? null) : null;
    const at = posture.kind === 'clip' ? (posture.at ?? null) : null;
    if (heldAction !== undefined && (held !== null || at !== null)) {
      const duration = heldAction.getClip().duration;
      heldAction.time = at !== null ? Math.min(0.999, at) * duration : (held ?? 0) % duration;
      figure.mixer.update(0);
    }
    // Niveau de détail: loin, un seul maillage sans visage; une marge évite le va-et-vient.
    const pixels = figure.height * figure.pixelsPerMeter;
    const lod = this.settings.lod;
    if (figure.pixelsPerMeter > 0) {
      if (figure.far && pixels > lod.farPixels + lod.hysteresis) figure.far = false;
      else if (!figure.far && pixels < lod.farPixels - lod.hysteresis) figure.far = true;
    }
    figure.body.visible = !figure.far;
    if (figure.head !== null) figure.head.visible = !figure.far;
    figure.whole.visible = figure.far;
    const influences = figure.face.update(dt);
    const head = figure.head;
    if (head !== null && !figure.far && head.morphTargetInfluences !== undefined) {
      head.morphTargetInfluences.fill(0);
      for (const [name, weight] of influences) {
        const index = figure.morphs[name];
        if (index !== undefined) head.morphTargetInfluences[index] = weight;
      }
    }
  }

  /**
   * L'outil du geste en cours dans la main (`held` de l'objet tenu, ou l'objet montré d'office mains
   * vides), retiré dès que le geste finit. `inHand`: l'objet de la case choisie de la barre.
   */
  private hold(
    figure: Figure,
    posture: Posture,
    inHand: string | null,
    declared?: GestureDef['tool'],
  ): void {
    // Assis, la main est occupée à table ou au repos: l'outil se range, il revient au lever.
    // Un geste d'activité déclare son outil (`declared`, `null`: mains nues).
    const tool =
      declared !== undefined
        ? declared === null
          ? null
          : declaredTool(declared)
        : this.tools === null || posture.kind === 'sit'
          ? null
          : this.toolFor(posture.kind === 'clip' ? posture.clip : null, inHand);
    const key = tool === null ? null : `${tool.model}:${tool.hand}`;
    if ((figure.tool?.key ?? null) !== key) {
      figure.tool?.mesh.removeFromParent();
      figure.tool = null;
      if (tool === null || key === null || this.tools === null) return;
      const mesh = this.tools.attach(figure.root, tool, figure.owned[0] ?? this.material);
      if (mesh !== null) figure.tool = { key, mesh };
    }
    // Prise du geste, ou port hors geste qui suit le bras: reposé à chaque image, après l'animation.
    if (figure.tool !== null && tool !== null && this.tools !== null)
      this.tools.pose(figure.root, figure.tool.mesh, tool);
  }

  /** `clip`: le geste d'activité déclaré, qui passe devant le clip de la brique en cours. */
  private playerPosture(
    player: DeepReadonly<PlayerState>,
    seated: boolean,
    clip: string | null,
    at: number | null,
  ): Posture {
    if (seated) return SIT;
    return standingPosture(
      player.body.speed,
      clip ?? player.gesture?.clip ?? null,
      this.settings,
      at,
      postureScratch,
    );
  }

  /**
   * L'outil d'un clip hors activité: celui de l'objet en main ou déclaré d'office
   * (`heldToolFor`), sinon celui d'un geste d'activité qui joue ce clip (témoin de l'Atelier).
   */
  private toolFor(clip: string | null, inHand: string | null): HeldTool | null {
    const tool = heldToolFor(this.view.content.items, clip, inHand);
    if (tool !== null || clip === null) return tool;
    const declared = this.gestures.byClipWithTool(clip, inHand)?.tool ?? null;
    return declared === null ? null : declaredTool(declared);
  }

  reset(): void {
    this.activities.reset();
    if (this.fallback !== null) {
      this.fallback.reset();
      return;
    }
    for (const figure of this.players) if (figure !== null) figure.placed = false;
    for (const figure of this.villagers.values()) this.remove(figure);
    this.villagers.clear();
  }

  snap(index: 0 | 1): void {
    if (this.fallback !== null) this.fallback.snap(index);
    const figure = this.players[index];
    if (figure !== null) figure.placed = false;
  }

  update(frame: CharacterFrame): void {
    this.ground = frame.ground ?? null;
    this.world = frame.world;
    if (this.fallback !== null) {
      this.fallback.update(frame);
      return;
    }
    const library = this.library;
    if (library === null) return;
    for (const index of [0, 1] as const) {
      const player = frame.world.players[index];
      // Avant la photo (fait « apparence révélée » absent): une silhouette, la même pour les deux.
      const revealed = lookRevealed(frame.world, index);
      // En service: le tablier de son poste, par-dessus sa tenue.
      const apron = apronPost(this.view.content, frame.world, index);
      const own = player.look ?? `default-${player.gender ?? ''}`;
      const dress = (strip: readonly Slot[]): Figure =>
        revealed
          ? this.ensure(
              this.players[index],
              `player-${String(index)}`,
              apron === null ? own : this.apronRef(index, own, apron),
              () => withApron(this.playerLook(index, player, library), apron),
              library,
              null,
              strip,
            )
          : this.ensure(
              this.players[index],
              `player-${String(index)}`,
              SILHOUETTE,
              () => this.hiddenLook(library),
              library,
              this.settings.silhouette.color,
              strip,
            );
      // Posture de l'image passée d'abord (la taille ne dépend pas des pièces), corrigée ci-dessous.
      let figure = dress(this.players[index]?.strip ?? NONE);
      this.players[index] = figure;
      const seat = this.seatOf(frame, index);
      let held: string | null = null;
      for (const need in this.settings.needExpressions) {
        const tier = player.tiers[need as keyof typeof player.tiers] as string | undefined;
        const expression =
          tier === undefined ? undefined : this.settings.needExpressions[need]?.[tier];
        if (expression !== undefined) held = expression;
      }
      const headHeight =
        this.tallness(figure) * (1 - this.settings.lie.headBelowTop / ADULT_HEIGHT);
      const lies = lyingPose(
        this.view.content,
        frame.world,
        frame.place,
        index,
        headHeight,
        this.settings.lie.fallback,
        lying,
      );
      // Coiffe ôtée au coucher, remise au lever.
      figure = dress(lies === null ? NONE : this.settings.lie.removes);
      this.players[index] = figure;
      figure.face.hold(lies === null ? held : this.settings.lie.expression);
      const ride = frame.riders?.[index] ?? null;
      // L'activité en cours et son geste déclaré (pêche, cuisine, ouvrage, musique, draisine).
      const doing =
        lies !== null || seat !== null
          ? null
          : this.activities.of(this.view.content, frame.world, index, ride);
      const gesture = doing === null ? null : this.gestures.find(doing);
      const posture: Posture =
        ride !== null
          ? gesture === null
            ? SIT
            : clipPosture(gesture.clip, doing?.at ?? null)
          : this.playerPosture(player, seat !== null, gesture?.clip ?? null, doing?.at ?? null);
      if (lies !== null) this.lie(figure, lies, frame.dt);
      else if (ride !== null) this.follow(figure, ride, posture, ride, frame.dt, ride.floor);
      else this.follow(figure, player.body, posture, seat, frame.dt);
      const slot = player.selected === null ? null : (player.toolbar[player.selected] ?? null);
      const inHand = slot?.item ?? null;
      if (gesture !== null && posture.kind === 'clip') {
        // Le geste déclaré dit l'outil; `null`: mains nues, l'objet de la barre se range.
        this.hold(figure, posture, null, gesture.tool);
      } else {
        // Couché ou à bord d'un véhicule: les mains sont vides, l'outil de la barre ne paraît pas.
        const free = lies === null && ride === null;
        this.hold(figure, free ? posture : STILL, free ? inHand : null);
      }
      figure.object.visible =
        frame.hidden?.[index] !== true && (frame.visibleAt?.(player.body.x, player.body.y) ?? true);
    }
    const placeId = frame.world.common.place;
    for (const id in frame.place.villagers) {
      const state = frame.place.villagers[id];
      if (state === undefined) continue;
      const { ref, look } = this.villagerLook(placeId, id, library);
      const previous = this.villagers.get(id) ?? null;
      let figure = this.ensure(previous, id, ref, look, library, null, previous?.strip ?? NONE);
      this.villagers.set(id, figure);
      // La vie de l'habitant (planning): absent, assis sur une vraie place, ou en plein geste.
      const life = villagerView({ content: this.view.content, world: frame.world }, id);
      // Porte franchie (`villager_door`): l'état le pose d'un coup de l'autre côté, à 200 m. Il
      // ne glisse pas d'un seuil à l'autre: caché le temps du saut (chez l'invité, sa position
      // est interpolée entre les deux pendant quelques images), puis posé devant l'autre porte.
      const last = figure.last;
      const crossing = jumped(last.seen ? last : null, state.body);
      last.x = state.body.x;
      last.y = state.body.y;
      last.seen = true;
      if (crossing) figure.placed = false;
      figure.object.visible =
        !crossing &&
        (life?.visible ?? true) &&
        (frame.visibleAt?.(state.body.x, state.body.y) ?? true);
      const [seatId, seatIndex] = state.life?.seat ?? [null, 0];
      // Couché sur un lit (planning `bed`): la même pose qu'un joueur qui dort, à sa place du meuble.
      const lies =
        life?.pose === 'lie' && seatId !== null
          ? lyingOn(
              this.view.content,
              frame.world,
              frame.place,
              seatId,
              seatIndex,
              this.tallness(figure) * (1 - this.settings.lie.headBelowTop / ADULT_HEIGHT),
              this.settings.lie.fallback,
              lying,
            )
          : null;
      const strip = lies === null ? NONE : this.settings.lie.removes;
      if (strip !== figure.strip) {
        figure = this.ensure(figure, id, ref, look, library, null, strip);
        this.villagers.set(id, figure);
      }
      figure.face.hold(lies === null ? null : this.settings.lie.expression);
      if (lies !== null) {
        this.lie(figure, lies, frame.dt);
        this.hold(figure, STILL, null);
        continue;
      }
      // Un client n'a que l'état donné par le rendu (`service/clients.ts`), pas de planning.
      const seated = (life?.pose ?? state.life?.pose) === 'sit' && seatId !== null;
      const posture: Posture = seated
        ? { kind: 'sit' }
        : standingPosture(state.body.speed, life?.gesture ?? null, this.settings);
      const seat = seated ? this.seatOfObject(frame, seatId) : null;
      this.follow(figure, state.body, posture, seat, frame.dt);
      this.hold(figure, posture, null);
    }
    if (this.villagers.size > Object.keys(frame.place.villagers).length) {
      for (const [id, figure] of this.villagers) {
        if (id in frame.place.villagers) continue;
        this.remove(figure);
        this.villagers.delete(id);
      }
    }
  }

  playerPosition(index: 0 | 1): { readonly x: number; readonly y: number } | null {
    if (this.fallback !== null) return this.fallback.playerPosition(index);
    const figure = this.players[index];
    return figure?.placed === true ? figure : null;
  }

  /**
   * Somme des poids des clips joués par ce personnage (`player-0`, `player-1` ou l'identifiant
   * d'un habitant), `null` s'il n'est pas affiché. Sous 1, le reste est la pose de liaison (bras
   * écartés): contrôle des tests.
   */
  animationWeight(id: string): number | null {
    const figure =
      id === 'player-0'
        ? this.players[0]
        : id === 'player-1'
          ? this.players[1]
          : this.villagers.get(id);
    if (figure === null || figure === undefined) return null;
    let sum = 0;
    for (const action of figure.actions.values())
      // Marche et course ont une vitesse nulle (phase posée à la main): elles comptent quand même.
      if (action.enabled && action.isScheduled()) sum += action.getEffectiveWeight();
    return sum;
  }

  aimable(id: string): Aimable | null {
    if (this.fallback !== null) return this.fallback.aimable(id);
    return this.villagers.get(id) ?? null;
  }

  /** Compteurs (mesure, contrôle de fuite). */
  stats(): { figures: number; geometries: number; triangles: number; far: number } {
    let triangles = 0;
    let far = 0;
    const all = [...this.players, ...this.villagers.values()];
    let figures = 0;
    for (const figure of all) {
      if (figure === null) continue;
      figures += 1;
      if (figure.far) far += 1;
      const shared = this.geometries.get(figure.key);
      triangles += shared?.geometry.triangles ?? 0;
    }
    return { figures, geometries: this.geometries.size, triangles, far };
  }

  dispose(): void {
    this.disposed = true;
    this.unsubscribe();
    this.fallback?.dispose();
    this.fallback = null;
    for (const figure of this.players) if (figure !== null) this.remove(figure);
    this.players[0] = null;
    this.players[1] = null;
    for (const figure of this.villagers.values()) this.remove(figure);
    this.villagers.clear();
    for (const shared of this.geometries.values()) {
      shared.geometry.body.dispose();
      shared.geometry.head?.dispose();
      shared.geometry.whole.dispose();
    }
    this.geometries.clear();
    this.material.dispose();
    this.rimMaterial.dispose();
    this.blobGeometry.dispose();
    // L'ombre de contact encrée appartient au rendu encré, qui la libère.
    if ((this.deps.ink ?? null) === null) this.blobMaterial.dispose();
    this.blobTexture.dispose();
    this.library?.dispose();
    this.library = null;
    this.tools?.dispose();
    this.tools = null;
  }
}

export interface AssembledCharactersOptions {
  readonly view: Pick<GameView, 'content' | 'onEvent'>;
  /** Bibliothèque, ou sa promesse (chargement des GLB en cours). */
  readonly library: () => Promise<CharacterLibrary> | CharacterLibrary;
  /** Outil seulement (Atelier): instant (s) où figer le geste en cours, `null` pour le jouer. */
  readonly gestureTime?: () => number | null;
  /** Outils tenus pendant les gestes; absent: le GLB livré (`loadHeldTools`), `null`: aucun. */
  readonly tools?: () => Promise<HeldToolLibrary> | HeldToolLibrary | null;
}

/** Fabrique de la couche, à donner au moteur par `RenderOptions.characters`. */
export function assembledCharacters(options: AssembledCharactersOptions): CharacterLayerFactory {
  return (deps) =>
    new AssembledCharacters(
      deps,
      options.view,
      options.library(),
      CHARACTER_SETTINGS,
      options.gestureTime ?? null,
      options.tools === undefined ? loadHeldTools() : options.tools(),
    );
}
