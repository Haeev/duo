/**
 * Scène de voyage du tramway d'Hautefonte: la rame au milieu, la ville qui défile derrière et
 * devant elle en plusieurs plans. Tous les morceaux de ville sont construits une fois; rouler ne
 * fait que replacer quelques maillages et changer leur géométrie, sans rien allouer. Un seul
 * matériau, celui du moteur. Rien n'y tient une horloge: la place de chaque chose vient du
 * `RideMoment` et de l'heure du jeu, donc l'hôte et l'invité voient la même image.
 */
import type * as THREE from 'three';
import type { Lamp } from '../encre/matiere';
import type { Fadable as FadableModel } from '../fondu';
import type { DecorManifest } from '../lieu/decors-manifeste';
import type { ModelSource } from '../lieu/lieu';
import type { Vec3 } from '../occultation';
import { borrowedTools } from './outils';
import { type RideCast, type Seat, seatsOf } from './equipage';
import { letterShape } from './girouette';
import { Veil } from './voile';
import type { Shape } from './voyage-formes';
import type { RideSettings } from './voyage-reglages';
import type {
  Drift,
  RideChunk,
  RideFrame,
  RideMoment,
  RideMotion,
  RidePlan,
  RideTraffic,
  Scenery,
  StopLook,
} from './voyage-sequence';
import {
  avenueX,
  cameraDepth,
  chunkAt,
  chunkUnder,
  clearBench,
  createRideFrame,
  distantTowerFrom,
  driftOf,
  outdoors,
  planRide,
  RIDE_SETTINGS,
  RideDecor,
  rideMotion,
  seeded,
  viewWidth,
  walkable,
  walkerShare,
  wrap,
} from './voyage-ville';

export { SCENERY } from '../../donnees/schemas/tramway';
export type { RideFrame, RideMoment, Scenery, StopLook } from './voyage-sequence';

const {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DECOR_MANIFEST,
  Fadable,
  Group,
  INK_INNER,
  INK_SETTINGS,
  inkifyModel,
  InstancedMesh,
  isMesh,
  Matrix4,
  Mesh,
  mergeGeometries,
  Quaternion,
  RENDER_SETTINGS,
  SHELTER_LAYER,
  Vector3,
  Vector4,
} = borrowedTools();
type BufferGeometry = THREE.BufferGeometry;
type Fadable = FadableModel;
type Group = THREE.Group;
type InstancedMesh = THREE.InstancedMesh;
type Material = THREE.Material;
type Mesh = THREE.Mesh;
type Object3D = THREE.Object3D;

/** Lampe de la scène: sa place et sa part sont réécrites à chaque image. */
interface RideLamp extends Lamp {
  x: number;
  y: number;
  z: number;
  share: number;
  always: boolean;
}

interface Car {
  readonly root: Group;
  readonly center: number;
  readonly half: number;
  readonly fadable: Fadable;
  readonly veil: Veil;
  readonly lamp: RideLamp;
  /** Foyer de la lampe dans la caisse (repère du modèle), et vantaux avec leur course (m). */
  readonly light: readonly [number, number, number];
  readonly doors: readonly {
    readonly node: Object3D;
    /** Axe de la longueur de la caisse: z dans un modèle livré, x dans la caisse provisoire. */
    readonly axis: 'x' | 'z';
    home: number;
    readonly slide: number;
  }[];
  /** Le modèle aux portes mobiles, montré quand elles s'ouvrent, et la caisse d'une pièce, le reste du temps. */
  readonly open: Object3D | null;
  readonly shut: Mesh | null;
  opacity: number;
  /** Plancher, banquette et voyageurs, refaits quand ils changent. */
  readonly inside: Mesh;
  readonly length: number;
}

interface Walker {
  readonly mesh: number;
  readonly slot: number;
  readonly home: number;
  readonly z: number;
  /** Allure signée (m/s): vers +x ou vers -x. */
  readonly pace: number;
  /** Rang de 0 à 1: la nuit, les premiers seuls sont dehors. */
  readonly rank: number;
  /** Dehors, ou rentré (`outdoors`): ne change que hors de l'image. */
  out: boolean;
}

const PLAYERS = [0, 1] as const;
/** Sol de l'autre rive (`RideDecor.midground`). */
const MID_FOOT = -2.35;
const UP = new Vector3(0, 1, 0);
const NO_INNER = new Vector4(0, 0, 0, 0);
/** Lampes allumées à toute heure (tunnel): part absolue de `InkInner`. */
const ALWAYS_LIT = new Vector4(2, 1, 1, 1);

/** La géométrie d'une forme, sa sphère calculée (les morceaux hors champ ne se dessinent pas). */
export function geometryOf(shape: Shape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(shape.normal, 3));
  geometry.setAttribute('color', new BufferAttribute(shape.color, 3));
  geometry.setAttribute('aInk', new BufferAttribute(shape.ink, 4));
  geometry.setIndex(new BufferAttribute(shape.index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Un toit que seule la carte d'abri voit (`encre/abri.ts`): rien ne tombe dessous. */
export function shelterRoof(length: number, depth: number): Mesh {
  const roof = new Mesh(new BoxGeometry(length, 0.1, depth));
  roof.layers.set(SHELTER_LAYER);
  return roof;
}

/**
 * La girouette d'un modèle livré: la lettre de la ligne si le modèle la porte, sinon écrite en
 * traits à la même place, aux teintes des siennes. `null`: ce modèle n'a pas de girouette.
 */
export function writtenSign(body: Object3D, letter: string): Mesh | null {
  let model: Mesh | null = null;
  const place = body.getObjectByName('girouette-a');
  place?.traverse((child) => {
    if (isMesh(child)) model ??= child;
  });
  const like = model as Mesh | null;
  if (place?.parent === null || place === undefined || like === null) return null;
  const first = (name: string, fallback: number[]): number[] => {
    const attribute = like.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (attribute === undefined) return fallback;
    return Array.from({ length: attribute.itemSize }, (_, i) => attribute.getComponent(0, i));
  };
  const [r = 1, g = 1, b = 1] = first('color', [1, 1, 1]);
  const [x = 0, y = 0, z = 0, w = 0] = first('aInk', [0, 0, 0, 0]);
  const shape = letterShape(letter, [r, g, b], [x, y, z, w]);
  if (shape === null) return null;
  const sign = new Mesh(geometryOf(shape), like.material);
  place.parent.add(sign);
  return sign;
}

/**
 * Soude en un seul maillage tout ce qui se voit sous le groupe `root`: une caisse livrée en compte une
 * dizaine, chacun un appel de dessin. Les pièces restent où elles sont, à cacher ou à retirer; `loose`:
 * celles qui ne se soudent pas. `null` si elles ne se laissent pas réunir.
 */
export function solder(
  root: Object3D,
  material: Material,
  loose: (node: Object3D) => boolean = () => false,
): Mesh | null {
  const parts: Mesh[] = [];
  const visit = (node: Object3D): void => {
    if (!node.visible || loose(node)) return;
    if (isMesh(node)) parts.push(node);
    node.children.forEach(visit);
  };
  root.updateMatrixWorld(true);
  visit(root);
  if (parts.length === 0) return null;
  const home = root.matrixWorld.clone().invert();
  // Chaque pièce garde son encre: refaite ici, une tôle verte passerait pour du feuillage et ondulerait.
  const copies = parts.map((part) =>
    part.geometry.clone().applyMatrix4(home.clone().multiply(part.matrixWorld)),
  );
  const merged = mergeGeometries(copies) as BufferGeometry | null;
  for (const copy of copies) copy.dispose();
  if (merged === null) return null;
  const whole = new Mesh(merged, material);
  whole.name = 'caisse-soudee';
  return whole;
}

type WalkLane = RideSettings['walkers']['lanes'][number];

/** La file d'un passant, tirée selon la part de chacune. */
function laneOf(lanes: RideSettings['walkers']['lanes'], draw: number): WalkLane {
  let left = draw;
  for (const lane of lanes) {
    left -= lane.share;
    if (left < 0) return lane;
  }
  return lanes[0];
}

function sameScenery(a: readonly Scenery[], b: readonly Scenery[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** Les deux arrêts d'un tronçon, en un mot: ils changent la ville comme ses décors. */
function endsKey(moment: RideMoment): string {
  const end = (look: StopLook): string => `${look.scenery}:${look.name}`;
  const ends = moment.ends === undefined ? moment.stopName : moment.ends.map(end).join('>');
  return moment.crosses === true ? `${ends}+` : ends;
}

function moverKey(mover: RideTraffic): string {
  return `${mover.kind}/${String(Math.sign(mover.pace))}`;
}

function moverShape(decor: RideDecor, mover: RideTraffic): Shape {
  return decor.vehicle(mover.kind === 'fiacre' ? 0 : 1, mover.pace > 0 ? 1 : -1);
}

/** Un ouvrage a une tête de pierre à ses deux bouts; le tunnel, un portail. */
function jointBetween(a: RideChunk, b: RideChunk): 'portal' | 'pier' | null {
  if (a.scenery === b.scenery) return null;
  if (a.scenery === 'tunnel' || b.scenery === 'tunnel') return 'portal';
  return walkable(a) && walkable(b) ? null : 'pier';
}

export class RideScene {
  readonly root = new Group();
  readonly lamps: Lamp[] = [];
  /** Ce qui abrite de la pluie et de la neige: le toit de chaque caisse, la roche du tunnel. */
  readonly shelter = new Group();
  /** Monte quand un toit a bougé: la carte d'abri se redessine. */
  shelterRevision = 0;
  private readonly rock = shelterRoof(1, 80);
  private readonly settings: RideSettings;
  private readonly owned: BufferGeometry[] = [];
  /** Les morceaux du tronçon en cours, par nom: ceux du précédent sont rendus à son arrivée. */
  private readonly built = new Map<string, BufferGeometry>();
  private city: { readonly slots: ReadonlyMap<RideChunk, BufferGeometry> } = { slots: new Map() };
  private readonly movers: Mesh[] = [];
  /** La rame d'en face: les modèles de la Compagnie, comme la nôtre. */
  private readonly oncoming = new Group();
  private readonly pier: BufferGeometry;
  private readonly portal: BufferGeometry;
  private readonly slots: Mesh[] = [];
  private readonly joints: Mesh[] = [];
  /** Le plan des maisons: celles de l'autre rive, ou, des Hauteurs, la ville en contrebas. */
  private readonly mid: Mesh;
  private readonly houses: BufferGeometry;
  private valleyTown: BufferGeometry | null = null;
  private readonly far: Mesh;
  private readonly tower = new Group();
  /** La tour vue de loin, au bout de l'avenue. */
  private readonly distantTower: Mesh;
  private readonly hourHand: Mesh;
  private readonly minuteHand: Mesh;
  private readonly tram = new Group();
  private readonly cars: Car[] = [];
  private readonly street: RideLamp[] = [];
  private readonly crowd: InstancedMesh[] = [];
  private readonly walkers: Walker[] = [];
  private readonly frame: RideFrame;
  private readonly motion: RideMotion = { distance: 0, speed: 0 };
  private readonly signs: { readonly node: Object3D; readonly letter: string }[] = [];
  private readonly bodies: Object3D[] = [];
  private cast: RideCast | null = null;
  /** Qui l'on voit dans chaque caisse: en retard sur `cast` pendant qu'on descend et qu'on monte. */
  private readonly aboard: (readonly Seat[])[] = [];
  /** Secondes avant que le suivant ne descende ou ne monte. */
  private nextChange = 0;
  private walkedAt = Number.NaN;
  private plan: RidePlan | null = null;
  private leg = '';
  private legSeed = 0;
  private legSeconds = 0;
  private legScenery: readonly Scenery[] = [];
  private legEnds = '';
  private doorOpen = -1;
  private midDrift: Drift = { from: 0, share: 0 };
  private farDrift: Drift = { from: 0, share: 0 };
  /** Distance du tronçon à partir de laquelle on voit la tour de loin. */
  private towerFrom = Infinity;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly place = new Vector3();
  private readonly size = new Vector3();

  constructor(
    private readonly material: Material,
    inked: boolean,
    models: ModelSource | null,
    consist: readonly { model: string; front: number; back: number }[],
    manifest: DecorManifest = DECOR_MANIFEST,
  ) {
    this.settings = RIDE_SETTINGS;
    this.frame = createRideFrame();
    const s = this.settings;
    const decor = new RideDecor(s);
    this.root.name = 'voyage-tramway';
    this.pier = this.own(decor.pier());
    this.portal = this.own(decor.portal());

    for (let i = 0; i < s.chunk.slots; i += 1) this.slots.push(this.mesh(this.pier, true));
    for (let i = 0; i < s.chunk.joints; i += 1) {
      const joint = this.mesh(this.pier, true);
      joint.visible = false;
      this.joints.push(joint);
    }
    for (let i = 0; i < s.traffic.movers; i += 1) {
      const mover = this.mesh(this.pier, true);
      mover.visible = false;
      this.movers.push(mover);
    }
    this.far = this.mesh(this.own(decor.skyline()), false);
    this.houses = this.own(decor.midground());
    this.mid = this.mesh(this.houses, false);
    this.mesh(this.own(decor.line()), false);

    this.tower.name = 'aiguilles';
    this.hourHand = this.mesh(this.own(decor.hand(0.7, 0.2)), false);
    this.minuteHand = this.mesh(this.own(decor.hand(1.05, 0.13)), false);
    this.minuteHand.position.z = 0.03;
    this.tower.add(this.hourHand, this.minuteHand);
    this.root.add(this.tower);

    this.distantTower = this.mesh(this.own(decor.distantTower()), false);
    this.distantTower.scale.setScalar(s.avenue.tower.scale);

    this.buildTram(decor, inked, models, consist, manifest);
    // Bien au-dessus de la vue: sous la colline, rien ne tombe, ni devant la coupe ni dedans.
    this.rock.position.y = 30;
    this.rock.visible = false;
    this.shelter.add(this.rock);
    this.buildOncoming(decor, inked, models, consist);
    this.oncoming.visible = false;
    this.showLine('A');
    this.buildCrowd(decor);
    clearBench();
    for (let i = 0; i < s.chunk.slots; i += 1) {
      const lamp: RideLamp = {
        x: 0,
        y: s.lamps.street.y,
        z: s.street.mastZ,
        radius: s.lamps.street.radius,
        gain: s.lamps.street.gain,
        // Bord fondu: une flaque nette dessinait un grand cercle sur les façades.
        soft: true,
        shadow: false,
        always: false,
        share: 1,
      };
      this.street.push(lamp);
      this.lamps.push(lamp);
    }
  }

  private own(shape: Shape): BufferGeometry {
    const geometry = geometryOf(shape);
    this.owned.push(geometry);
    return geometry;
  }

  private mesh(geometry: BufferGeometry, shadow: boolean): Mesh {
    const mesh = new Mesh(geometry, this.material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  private buildTram(
    decor: RideDecor,
    inked: boolean,
    models: ModelSource | null,
    consist: readonly { model: string; front: number; back: number }[],
    manifest: DecorManifest,
  ): void {
    const s = this.settings;
    const t = s.tram;
    this.tram.name = 'rame';
    this.root.add(this.tram);
    const door = this.own(decor.door());
    let head = t.head;
    // Tant que le moment ne dit pas qui est là (`cast`): du monde ordinaire.
    const seats = seatsOf('essai', 0, consist.length, 'calm');
    const uniform = s.riders.uniforms[0];
    consist.forEach((vehicle, i) => {
      const length = vehicle.front + vehicle.back;
      const center = head - vehicle.front;
      // Milieu de la caisse provisoire: le centre d'un modèle peut ne pas être à mi-longueur.
      const middle = (vehicle.front - vehicle.back) / 2;
      head -= length;
      const root = new Group();
      root.position.x = center;
      this.tram.add(root);
      const skin = new Group();
      root.add(skin);
      // Plancher, banquette et barres: ils restent pleins quand la coque s'efface.
      const inside = this.mesh(
        this.own(decor.carInterior(length, seats[i] ?? [], i === 0 ? uniform : null)),
        true,
      );
      inside.position.x = middle;
      root.add(inside);
      const doors: Car['doors'][number][] = [];
      let shut: Mesh | null = null;
      let open: Object3D | null = null;
      const delivered = models?.instantiate(vehicle.model, `voyage-${String(i)}`) ?? null;
      const sheet = delivered === null ? undefined : manifest.models[vehicle.model]?.light;
      const glass = sheet === undefined || !inked ? null : new Vector4(2, 0, 0, 0);
      if (delivered !== null) {
        const body = inked ? inkifyModel(delivered, this.material) : delivered;
        const holder = new Group();
        // L'avant du modèle (+z) vers la marche (+x), son pied au niveau de la chaussée.
        holder.rotation.y = Math.PI / 2;
        holder.position.y = -t.floor;
        holder.add(body);
        skin.add(holder);
        this.bodies.push(holder);
        const own: Object3D[] = [];
        body.traverse((node) => {
          const moving = t.moving[node.name];
          if (moving !== undefined)
            doors.push({ node, home: node.position[moving.axis], ...moving });
          if (t.unseen.includes(node.name)) node.visible = false;
          const sign = t.signs[node.name];
          if (sign !== undefined) {
            this.signs.push({ node, letter: sign });
            own.push(node);
          }
          if (node.name === t.pantograph.node)
            node.scale.y = (t.wire - t.roof) / t.pantograph.height;
        });
        if (inked) {
          // En route, portes fermées: une seule pièce. À l'arrêt: la caisse, et ses vantaux qui glissent.
          for (const sign of own) holder.attach(sign);
          shut = solder(body, this.material);
          const fixed = solder(body, this.material, (node) => node.name in t.moving);
          if (shut !== null && fixed !== null) {
            fixed.name = 'caisse-ouverte';
            open = new Group();
            holder.add(shut, open);
            open.add(fixed);
            for (const door of doors) {
              open.attach(door.node);
              door.home = door.node.position[door.axis];
            }
            body.removeFromParent();
            this.owned.push(shut.geometry, fixed.geometry);
          }
        }
      } else {
        const shell = this.mesh(this.own(decor.carShell(length, i === 0)), true);
        shell.position.x = middle;
        skin.add(shell);
        for (const side of [-1, 1]) {
          const leaf = this.mesh(door, false);
          const home = middle + t.door.x + (side * t.door.width) / 4;
          leaf.position.set(home, 0, t.halfWidth - 0.05);
          skin.add(leaf);
          doors.push({ node: leaf, axis: 'x', home, slide: side * t.door.slide });
        }
        if (i === 0) {
          const arm = this.mesh(this.own(decor.pantograph()), false);
          arm.position.x = middle - 1.2;
          skin.add(arm);
        }
      }
      root.traverse((child) => {
        if (!isMesh(child)) return;
        child.receiveShadow = true;
        if (delivered !== null) child.castShadow = true;
        if (glass !== null) child.userData[INK_INNER] = glass;
      });
      const car = s.lamps.car;
      const at = sheet?.at;
      const lamp: RideLamp = {
        x: center,
        y: car.y,
        z: 0,
        radius: sheet === undefined ? car.radius : sheet.radius * INK_SETTINGS.lamps.vehicle.radius,
        gain: sheet === undefined ? car.gain : (sheet.gain ?? 1) * INK_SETTINGS.lamps.vehicle.gain,
        shadow: false,
        // Comme dans la rue: allumée à la tombée du jour. Et dans le tunnel (`placeTram`).
        phase: 0,
        always: false,
        share: 1,
        ...(glass === null ? {} : { glass }),
      };
      this.lamps.push(lamp);
      this.cars.push({
        root,
        center: center + middle,
        half: length / 2,
        fadable: new Fadable(skin, new Color(0, 0, 0)),
        veil: new Veil(skin, this.material, (node) => node.name in t.signs),
        lamp,
        // Le modèle est tourné d'un quart: son z devient le x de la scène, son x le -z.
        light: at === undefined ? [middle, car.y, 0] : [at[2], at[1] - t.floor, -at[0]],
        doors,
        open,
        shut,
        opacity: 1,
        inside,
        length,
      });
      const roof = shelterRoof(length, t.roofWidth);
      roof.position.set(center + middle, t.roof - t.floor, 0);
      this.shelter.add(roof);
    });
  }

  private buildOncoming(
    decor: RideDecor,
    inked: boolean,
    models: ModelSource | null,
    consist: readonly { model: string; front: number; back: number }[],
  ): void {
    const t = this.settings.tram;
    this.root.add(this.oncoming);
    const length = consist.reduce((sum, v) => sum + v.front + v.back, 0);
    const bodies = consist.map((v, i) => models?.instantiate(v.model, `croisee-${String(i)}`));
    if (bodies.length === 0 || bodies.some((body) => body === null || body === undefined)) {
      this.oncoming.add(
        this.mesh(this.own(decor.crossing(length / Math.max(1, consist.length))), false),
      );
      return;
    }
    let head = -length / 2;
    bodies.forEach((made, i) => {
      const vehicle = consist[i];
      if (made === null || made === undefined || vehicle === undefined) return;
      const body = inked ? inkifyModel(made, this.material) : made;
      // L'avant du modèle (+z) vers l'ouest: elle vient à notre rencontre.
      body.rotation.y = -Math.PI / 2;
      body.position.set(head + vehicle.front, -t.floor, 0);
      head += vehicle.front + vehicle.back;
      body.traverse((node) => {
        const sign = t.signs[node.name];
        // Sur l'ouvrage qu'elles partagent, on croise toujours la Rapide.
        if (sign !== undefined) node.visible = sign === 'B';
        if (node.name === 'portes-droite' || node.name === 'marchepied-droite')
          node.visible = false;
        if (node.name === t.pantograph.node) node.scale.y = (t.wire - t.roof) / t.pantograph.height;
        if (isMesh(node)) node.receiveShadow = true;
      });
      // Du monde derrière ses vitres: contre le verre du côté que l'on voit, soudé avec la caisse.
      const crowd = new Mesh(this.own(decor.faces(i)), this.material);
      crowd.position.x = t.pane;
      crowd.rotation.y = Math.PI / 2;
      body.add(crowd);
      this.oncoming.add(body);
    });
    const whole = inked ? solder(this.oncoming, this.material) : null;
    if (whole === null) return;
    // Rien n'y bouge: les portes sont fermées, la girouette est posée.
    this.oncoming.clear();
    this.oncoming.add(whole);
    whole.receiveShadow = true;
    this.owned.push(whole.geometry);
  }

  private buildCrowd(decor: RideDecor): void {
    const w = this.settings.walkers;
    const random = seeded(this.settings.seed + 31);
    for (let look = 0; look < w.looks; look += 1) {
      const mesh = new InstancedMesh(this.own(decor.walker(look)), this.material, w.perLook);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Les passants bougent chacun de leur côté: une sphère commune ne dirait rien d'utile.
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.crowd.push(mesh);
      for (let slot = 0; slot < w.perLook; slot += 1) {
        // Chacun marche à droite: vers l'est au bord de la chaussée, vers l'ouest le long des murs.
        const lane = laneOf(w.lanes, random());
        this.walkers.push({
          mesh: look,
          slot,
          // Répartis sur la rue, chaque allure mêlée aux autres: ni grappe ni trou.
          home: ((look + slot * w.looks + random() * 0.5) / (w.looks * w.perLook)) * w.window,
          z: lane.z,
          pace: lane.pace,
          rank: random(),
          out: true,
        });
      }
    }
  }

  /** Girouette de la rame: la lettre de la ligne, `A` tant qu'on n'a rien dit. */
  showLine(letter: string): void {
    for (const sign of this.signs) sign.node.visible = sign.letter === letter;
    if (this.signs.some((sign) => sign.letter === letter)) return;
    for (const body of this.bodies) {
      const sign = writtenSign(body, letter);
      if (sign === null) continue;
      this.owned.push(sign.geometry);
      this.signs.push({ node: sign, letter });
    }
  }

  /** Place toute la scène pour cet instant; `minutes`: heure du jeu (0 à 1440, fraction comprise). */
  apply(moment: RideMoment, dt: number, minutes: number): RideFrame {
    const s = this.settings;
    let plan = this.plan;
    if (
      plan === null ||
      moment.leg !== this.leg ||
      moment.seed !== this.legSeed ||
      moment.seconds !== this.legSeconds ||
      !sameScenery(moment.scenery, this.legScenery) ||
      endsKey(moment) !== this.legEnds
    ) {
      plan = planRide(moment, s);
      this.plan = plan;
      this.leg = moment.leg;
      this.legSeed = moment.seed;
      this.legSeconds = moment.seconds;
      this.legScenery = moment.scenery;
      this.legEnds = endsKey(moment);
      this.build(plan, moment);
      this.midDrift = driftOf(plan, s.mid);
      this.farDrift = driftOf(plan, s.far);
      this.towerFrom = distantTowerFrom(plan, this.midDrift, s);
    }
    if (moment.cast !== undefined) this.changeRiders(moment.cast, moment.stopped, dt);
    const { distance } = rideMotion(moment.progress, moment.seconds, this.motion, s.motion);
    const width = viewWidth(plan, distance, s);
    this.placeCity(plan, distance);
    this.placeTower(plan, distance, minutes);
    this.placeWalkers(plan, distance, minutes);
    this.placeTraffic(plan, distance);
    const lift = this.placeTram(plan, moment, distance, dt);

    const camera = this.frame.camera;
    camera.width = width;
    camera.y = cameraDepth(width, s);
    const motor = this.cars[0];
    for (const i of PLAYERS) {
      const actor = this.frame.players[i];
      const spot = s.spots[i];
      actor.x = (motor?.center ?? 0) + spot.dx;
      actor.y = spot.z;
      actor.z = lift;
      actor.visible = moment.aboard[i];
    }
    return this.frame;
  }

  /**
   * Les voyageurs du moment. À un arrêt, ceux du tronçon suivant s'installent portes ouvertes, un par
   * un: d'abord ceux qui descendent, puis ceux qui montent. Repartie avant la fin, ou ailleurs qu'à un
   * arrêt, tout le monde est à sa place d'un coup.
   */
  private changeRiders(cast: RideCast, stopped: boolean, dt: number): void {
    const before = this.cast;
    const same = (a: Seat, b: Seat): boolean => a.every((value, i) => value === b[i]);
    const done = (i: number): boolean => this.aboard[i] === cast.cars[i];
    if (before !== null && cast.cars.every((_, i) => done(i)) && before.key === cast.key) return;
    if (before === null || !stopped || before.cars.length !== cast.cars.length) {
      this.cast = cast;
      cast.cars.forEach((seats, i) => {
        this.seat(i, seats);
      });
      return;
    }
    this.cast = cast;
    this.nextChange -= dt;
    if (this.doorOpen < 1 || this.nextChange > 0) return;
    this.nextChange = this.settings.riders.changeSeconds;
    for (const leaving of [true, false])
      for (const [i, goal] of cast.cars.entries()) {
        const now = this.aboard[i] ?? [];
        const [from, to] = leaving ? [now, goal] : [goal, now];
        const next = from.find((seat) => !to.some((other) => same(seat, other)));
        if (next === undefined) continue;
        this.seat(i, leaving ? now.filter((seat) => seat !== next) : [...now, next]);
        return;
      }
    // Plus personne ne bouge: chaque caisse a exactement ses gens.
    cast.cars.forEach((seats, i) => {
      this.aboard[i] = seats;
    });
  }

  /** De nouveaux voyageurs dans cette caisse: seule la géométrie de son intérieur change. */
  private seat(rank: number, seats: readonly Seat[]): void {
    const car = this.cars[rank];
    this.aboard[rank] = seats;
    if (car === undefined) return;
    const old = car.inside.geometry;
    const driver = rank === 0 ? (this.cast?.driver ?? null) : null;
    car.inside.geometry = this.own(
      new RideDecor(this.settings).carInterior(car.length, seats, driver),
    );
    this.owned.splice(this.owned.indexOf(old), 1);
    old.dispose();
    clearBench();
  }

  /**
   * Bâtit la ville d'un tronçon, la rame à l'arrêt, et rend celle du précédent: la mémoire et les
   * triangles ne portent jamais que les quartiers qu'on traverse. L'arrêt commun aux deux reste.
   */
  private build(plan: RidePlan, moment: RideMoment): void {
    // Les attelages du tronçon d'avant rendent leur forme avec lui.
    for (const mover of this.movers) mover.geometry = this.pier;
    const decor = new RideDecor(this.settings);
    const wanted = new Set<string>();
    const want = (key: string, shape: () => Shape): BufferGeometry => {
      wanted.add(key);
      let geometry = this.built.get(key);
      if (geometry === undefined) {
        geometry = this.own(shape());
        this.built.set(key, geometry);
      }
      return geometry;
    };
    const slots = new Map<RideChunk, BufferGeometry>();
    const place = (chunk: RideChunk, end: 0 | 1): void => {
      const { scenery, stop } = chunk;
      const variant = chunk.variant % this.settings.variants[scenery];
      const name = moment.ends?.[end].name ?? moment.stopName;
      slots.set(
        chunk,
        stop === null
          ? want(`${scenery}/${String(variant)}`, () => decor.chunk(scenery, variant))
          : want(`${name}/${scenery}/${String(stop)}`, () => decor.stop(stop, scenery, name)),
      );
    };
    place(plan.before, 0);
    plan.chunks.forEach((chunk, i) => {
      place(chunk, i < 2 ? 0 : 1);
    });
    place(plan.after, 1);
    for (const mover of plan.traffic)
      if (mover.kind !== 'rame') want(moverKey(mover), () => moverShape(decor, mover));
    // La ville en contrebas n'existe que sur les tronçons des Hauteurs.
    this.valleyTown = [plan.before, ...plan.chunks, plan.after].some((c) => c.scenery === 'jardins')
      ? want('contrebas', () => decor.valleyTown())
      : null;
    this.mid.geometry = this.houses;
    for (const [key, geometry] of this.built) {
      if (wanted.has(key)) continue;
      this.built.delete(key);
      this.owned.splice(this.owned.indexOf(geometry), 1);
      geometry.dispose();
    }
    this.city = { slots };
    clearBench();
  }

  /** Attelages et rame d'en face, à la seconde du tronçon: les deux machines les voient au même endroit. */
  private placeTraffic(plan: RidePlan, distance: number): void {
    const { cruise } = this.settings.motion;
    let used = 0;
    this.oncoming.visible = false;
    for (const mover of plan.traffic) {
      // Il est à `at` quand la rame y passe; avant et après, il roule.
      const x = (mover.at - distance) * (1 - mover.pace / cruise);
      // Hors de la vue la plus large (17 m), sa demi-longueur comprise.
      if (Math.abs(x) > (mover.kind === 'rame' ? 24 : 20.5)) continue;
      if (mover.kind === 'rame') {
        this.oncoming.position.set(x, 0, mover.z);
        this.oncoming.visible = true;
        continue;
      }
      const mesh = this.movers[used];
      const geometry = this.built.get(moverKey(mover));
      if (mesh === undefined || geometry === undefined) break;
      if (mesh.geometry !== geometry) mesh.geometry = geometry;
      mesh.position.set(x, 0, mover.z);
      mesh.visible = true;
      used += 1;
    }
    for (; used < this.movers.length; used += 1) {
      const mesh = this.movers[used];
      if (mesh !== undefined) mesh.visible = false;
    }
  }

  private placeCity(plan: RidePlan, distance: number): void {
    const s = this.settings;
    const size = s.chunk.length;
    // Le premier morceau tenu est celui dont le bord droit entre dans la vue la plus large.
    const first = Math.round(distance / size - (s.chunk.slots - 1) / 2);
    let joint = 0;
    let [west, east] = [Infinity, -Infinity];
    let valley = false;
    for (let i = 0; i < s.chunk.slots; i += 1) {
      const index = first + i;
      const chunk = chunkAt(plan, index);
      // Chaque morceau garde son maillage tant qu'il est là: seul celui qui sort change.
      const rank = wrap(index, s.chunk.slots);
      const mesh = this.slots[rank];
      const lamp = this.street[rank];
      const x = index * size - distance;
      if (mesh !== undefined) {
        const geometry = this.city.slots.get(chunk);
        if (geometry !== undefined && mesh.geometry !== geometry) mesh.geometry = geometry;
        mesh.position.x = x;
        mesh.userData[INK_INNER] = chunk.scenery === 'tunnel' ? ALWAYS_LIT : NO_INNER;
      }
      valley ||= chunk.scenery === 'jardins' && Math.abs(x) < 28;
      if (chunk.scenery === 'tunnel') {
        west = Math.min(west, x - size / 2);
        east = Math.max(east, x + size / 2);
      }
      if (lamp !== undefined) {
        lamp.x = x + s.street.lampX;
        lamp.share = walkable(chunk) ? 1 : 0;
      }
      const kind = jointBetween(chunk, chunkAt(plan, index + 1));
      const mark = kind === null ? undefined : this.joints[joint];
      if (kind === null || mark === undefined) continue;
      const geometry = kind === 'portal' ? this.portal : this.pier;
      if (mark.geometry !== geometry) mark.geometry = geometry;
      mark.position.x = x + size / 2;
      mark.visible = true;
      joint += 1;
    }
    this.coverRock(west, east);
    for (; joint < this.joints.length; joint += 1) {
      const mark = this.joints[joint];
      if (mark !== undefined) mark.visible = false;
    }
    // Avant qu'un jardin n'entre dans l'image, sous le tunnel: la ville descend sans qu'on la voie bouger.
    const town = valley ? (this.valleyTown ?? this.houses) : this.houses;
    if (this.mid.geometry !== town) this.mid.geometry = town;
    this.far.position.y = valley ? -s.valley.far : 0;
    const at = (drift: Drift, period: number): number =>
      -wrap(drift.from + distance * drift.share, period);
    this.mid.position.x = at(this.midDrift, valley ? s.valley.period : s.mid.period);
    this.far.position.x = at(this.farDrift, s.far.period);
  }

  /**
   * La roche au-dessus du tunnel. La carte d'abri ne se redessine que si la roche a bougé à l'image:
   * jamais en plein tunnel, et à ses têtes par pas d'un mètre, que cache l'épaisseur du portail.
   */
  private coverRock(west: number, east: number): void {
    const { rock } = this;
    const { reach, step } = this.settings.rock;
    const snap = (x: number): number =>
      Math.round(Math.min(reach, Math.max(-reach, x)) / step) * step;
    const [from, to] = [snap(west), snap(east)];
    const visible = to > from;
    if (
      visible === rock.visible &&
      (!visible || (rock.scale.x === to - from && rock.position.x === (from + to) / 2))
    )
      return;
    rock.visible = visible;
    if (visible) {
      rock.scale.x = to - from;
      rock.position.x = (from + to) / 2;
    }
    this.shelterRevision += 1;
  }

  private placeTower(plan: RidePlan, distance: number, minutes: number): void {
    const { tower: s, avenue } = this.settings;
    const near = plan.tower === null ? Infinity : plan.tower - distance;
    const far = this.distantTower;
    // Des quais, des ponts et du viaduc; pas des Hauteurs, ni quand la vraie est à l'image.
    far.visible = this.mid.geometry === this.houses && distance >= this.towerFrom;
    this.tower.visible = far.visible || Math.abs(near + s.x) < 20;
    if (!this.tower.visible) return;
    const { scale: k, dial, hands, z } = avenue.tower;
    if (far.visible) {
      // Elle tient à l'avenue, donc au plan des maisons; la rangée est posée en deux périodes.
      const x = avenueX(distance, this.midDrift, this.settings);
      far.position.set(x, MID_FOOT, z);
      this.tower.position.set(x, MID_FOOT + dial.y * k, z + (dial.z + 0.05) * k);
      this.tower.scale.setScalar(hands.scale * k);
    } else {
      // Les aiguilles sont posées sur la façade: elles défilent avec l'esplanade, comme la tour.
      const { ground, kerb } = this.settings.street;
      this.tower.position.set(near + s.x, ground + kerb + s.dial, s.z + 0.16);
      this.tower.scale.setScalar(1);
    }
    // De loin, des aiguilles épaisses: on lit l'heure du Port.
    this.hourHand.scale.x = far.visible ? hands.thick : 1;
    this.minuteHand.scale.x = this.hourHand.scale.x;
    this.hourHand.rotation.z = (-minutes / 720) * Math.PI * 2;
    this.minuteHand.rotation.z = (-minutes / 60) * Math.PI * 2;
  }

  private placeWalkers(plan: RidePlan, distance: number, minutes: number): void {
    const s = this.settings;
    const w = s.walkers;
    const seconds = minutes * w.secondsPerMinute;
    const foot = s.street.ground + s.street.kerb;
    const jumped = !(Math.abs(minutes - this.walkedAt) < w.turn.jump);
    this.walkedAt = minutes;
    for (const walker of this.walkers) {
      const mesh = this.crowd[walker.mesh];
      if (mesh === undefined) continue;
      const x = wrap(walker.home + walker.pace * seconds - distance, w.window) - w.window / 2;
      if (jumped || Math.abs(x) > w.turn.unseen) walker.out = outdoors(minutes, walker.rank, s);
      const share = walker.out ? walkerShare(plan, x + distance, s) : 0;
      const step = seconds * Math.abs(walker.pace) * 4.2 + walker.home;
      this.place.set(x, foot + Math.abs(Math.sin(step)) * 0.035, walker.z);
      this.turn.setFromAxisAngle(
        UP,
        (Math.sign(walker.pace) * Math.PI) / 2 + Math.sin(step) * 0.07,
      );
      this.size.setScalar(share);
      mesh.setMatrixAt(walker.slot, this.matrix.compose(this.place, this.turn, this.size));
    }
    for (const mesh of this.crowd) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Balancement, portes et lampes de la rame; rend la hauteur ajoutée aux pieds des joueurs (m). */
  private placeTram(plan: RidePlan, moment: RideMoment, distance: number, dt: number): number {
    const s = this.settings;
    const k = Math.PI * 2;
    // Nul aux deux arrêts: la distance d'un tronçon compte un nombre quelconque d'ondes.
    const calm = Math.min(1, this.motion.speed / 4);
    const lift = Math.sin((distance / s.sway.heightWave) * k) * s.sway.height * calm;
    this.tram.position.y = lift;
    this.tram.rotation.x = Math.sin((distance / s.sway.rollWave) * k) * s.sway.roll * calm;
    const goal = moment.stopped && moment.doorsOpen ? 1 : 0;
    if (this.doorOpen < 0) this.doorOpen = goal;
    const step = dt / s.tram.door.seconds;
    this.doorOpen =
      goal > this.doorOpen
        ? Math.min(goal, this.doorOpen + step)
        : Math.max(goal, this.doorOpen - step);
    const eased = this.doorOpen * this.doorOpen * (3 - 2 * this.doorOpen);
    for (const car of this.cars) {
      if (car.open !== null && car.shut !== null) {
        car.open.visible = eased > 0;
        car.shut.visible = eased === 0;
      }
      for (const door of car.doors) door.node.position[door.axis] = door.home + door.slide * eased;
      car.lamp.x = car.root.position.x + car.light[0];
      car.lamp.y = car.light[1] + lift;
      car.lamp.z = car.light[2];
      car.lamp.always = chunkUnder(plan, distance + car.center, s).scenery === 'tunnel';
    }
    return lift;
  }

  /**
   * La coque s'efface devant un joueur à bord (choix du client: le fondu, jamais la découpe).
   * `toCamera`: du sol vers la caméra.
   */
  fade(
    dt: number,
    players: readonly { readonly x: number; readonly y: number; readonly visible: boolean }[],
    toCamera: Vec3,
  ): void {
    const o = RENDER_SETTINGS.occlusion;
    const wall = this.settings.tram.halfWidth;
    for (const car of this.cars) {
      let hidden = false;
      for (const player of players) {
        if (!player.visible || player.y > wall) continue;
        // Où le regard vers ce joueur traverse la paroi sud.
        const x = player.x + (toCamera.x / Math.max(0.1, toCamera.z)) * (wall - player.y);
        if (Math.abs(x - car.center) < car.half + o.margin) hidden = true;
      }
      const goal = hidden ? o.fadedOpacity : 1;
      if (car.opacity === goal) continue;
      const step = ((1 - o.fadedOpacity) * dt) / (hidden ? o.fadeOutSeconds : o.fadeInSeconds);
      car.opacity = hidden
        ? Math.max(goal, car.opacity - step)
        : Math.min(goal, car.opacity + step);
      car.fadable.apply(car.opacity, 0);
      car.veil.show(car.opacity < 1);
    }
  }

  /** Triangles de toute la scène construite, modèles livrés et passants compris (budget). */
  get triangles(): number {
    const seen = new Set<BufferGeometry>(this.owned);
    this.root.traverse((child) => {
      if (isMesh(child)) seen.add(child.geometry);
    });
    const count = (geometry: BufferGeometry): number =>
      (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    let total = 0;
    for (const geometry of seen) total += count(geometry);
    for (const mesh of this.crowd) total += count(mesh.geometry) * (mesh.count - 1);
    return total;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.shelter.removeFromParent();
    this.shelter.traverse((roof) => {
      if (isMesh(roof)) roof.geometry.dispose();
    });
    for (const car of this.cars) {
      car.fadable.dispose();
      car.veil.dispose();
    }
    for (const mesh of this.crowd) mesh.dispose();
    // Les modèles livrés partagent leurs géométries avec leur source: elle les libère.
    for (const geometry of this.owned) geometry.dispose();
    this.owned.length = 0;
    this.lamps.length = 0;
  }
}
