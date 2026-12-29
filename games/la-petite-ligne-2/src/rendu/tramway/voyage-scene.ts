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
import { type RideCast, seatsOf } from './equipage';
import { letterShape } from './girouette';
import type { Shape } from './voyage-formes';
import type { RideSettings } from './voyage-reglages';
import type {
  RideChunk,
  RideFrame,
  RideMoment,
  RideMotion,
  RidePlan,
  Scenery,
} from './voyage-sequence';
import {
  cameraDepth,
  chunkAt,
  chunkUnder,
  clearBench,
  createRideFrame,
  layerShare,
  planRide,
  quietHour,
  RIDE_SETTINGS,
  RideDecor,
  rideMotion,
  sceneryModels,
  seeded,
  viewWidth,
  walkerShare,
  wrap,
} from './voyage-ville';

export { SCENERY } from '../../donnees/schemas/tramway';
export type { RideFrame, RideMoment, Scenery } from './voyage-sequence';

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
  readonly lamp: RideLamp;
  /** Foyer de la lampe dans la caisse (repère du modèle), et vantaux avec leur course (m). */
  readonly light: readonly [number, number, number];
  readonly doors: readonly {
    readonly node: Object3D;
    /** Axe de la longueur de la caisse: z dans un modèle livré, x dans la caisse provisoire. */
    readonly axis: 'x' | 'z';
    readonly home: number;
    readonly slide: number;
  }[];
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
}

const PLAYERS = [0, 1] as const;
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

function sameScenery(a: readonly Scenery[], b: readonly Scenery[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** Un ouvrage a une tête de pierre à ses deux bouts; le tunnel, un portail. */
function jointBetween(a: RideChunk, b: RideChunk): 'portal' | 'pier' | null {
  if (a.scenery === b.scenery) return null;
  if (a.scenery === 'tunnel' || b.scenery === 'tunnel') return 'portal';
  const open = (chunk: RideChunk): boolean =>
    chunk.scenery === 'pont' || chunk.scenery === 'viaduc';
  return open(a) || open(b) ? 'pier' : null;
}

export class RideScene {
  readonly root = new Group();
  readonly lamps: Lamp[] = [];
  /** Ce qui abrite de la pluie et de la neige: le toit de chaque caisse, la roche du tunnel. */
  readonly shelter = new Group();
  /** Monte quand un toit a bougé: la carte d'abri se redessine. */
  shelterRevision = 0;
  private readonly rocks: Mesh[] = [];
  private readonly settings: RideSettings;
  private readonly owned: BufferGeometry[] = [];
  private readonly models: Readonly<Record<Scenery, readonly BufferGeometry[]>>;
  private readonly stops: readonly [BufferGeometry, BufferGeometry, BufferGeometry];
  private readonly pier: BufferGeometry;
  private readonly portal: BufferGeometry;
  private readonly slots: Mesh[] = [];
  private readonly joints: Mesh[] = [];
  private readonly mid: Mesh;
  private readonly far: Mesh;
  private readonly tower = new Group();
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
  private cast = '';
  private plan: RidePlan | null = null;
  private leg = '';
  private legSeed = 0;
  private legSeconds = 0;
  private legScenery: readonly Scenery[] = [];
  private quiet = false;
  private doorOpen = -1;
  private midShare = 0;
  private farShare = 0;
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
    const shapes = sceneryModels(decor);
    const built = (scenery: Scenery): readonly BufferGeometry[] =>
      shapes[scenery].map((shape) => this.own(shape));
    this.models = {
      rue: built('rue'),
      boulevard: built('boulevard'),
      pont: built('pont'),
      quai: built('quai'),
      viaduc: built('viaduc'),
      tunnel: built('tunnel'),
      jardins: built('jardins'),
      tour: built('tour'),
    };
    this.stops = [this.own(decor.stop(-1)), this.own(decor.stop(0)), this.own(decor.stop(1))];
    this.pier = this.own(decor.pier());
    this.portal = this.own(decor.portal());

    for (let i = 0; i < s.chunk.slots; i += 1) this.slots.push(this.mesh(this.stops[1], true));
    for (let i = 0; i < s.chunk.joints; i += 1) {
      const joint = this.mesh(this.pier, true);
      joint.visible = false;
      this.joints.push(joint);
    }
    this.far = this.mesh(this.own(decor.skyline(4)), false);
    this.mid = this.mesh(this.own(decor.midground(2)), false);
    this.mesh(this.own(decor.line()), false);

    this.tower.name = 'tour-horloge';
    this.tower.add(this.mesh(this.own(decor.clockTower()), false));
    this.hourHand = this.mesh(this.own(decor.hand(0.3, 0.09)), false);
    this.minuteHand = this.mesh(this.own(decor.hand(0.45, 0.06)), false);
    this.hourHand.position.set(0, 4.35, 1.09);
    this.minuteHand.position.set(0, 4.35, 1.11);
    this.tower.add(this.hourHand, this.minuteHand);
    this.root.add(this.tower);

    this.buildTram(decor, inked, models, consist, manifest);
    for (let i = 0; i < s.chunk.slots; i += 1) {
      // Bien au-dessus de la vue: sous la colline, rien ne tombe, ni devant la coupe ni dedans.
      const rock = shelterRoof(s.chunk.length, 80);
      rock.position.y = 30;
      rock.visible = false;
      this.rocks.push(rock);
      this.shelter.add(rock);
    }
    this.showLine('A');
    this.buildCrowd(decor);
    clearBench();
    for (let i = 0; i < s.chunk.slots; i += 1) {
      const lamp: RideLamp = {
        x: 0,
        y: s.lamps.street.y,
        z: s.street.lampZ,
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
        this.bodies.push(body);
        body.traverse((node) => {
          const moving = t.moving[node.name];
          if (moving !== undefined)
            doors.push({ node, home: node.position[moving.axis], ...moving });
          if (t.unseen.includes(node.name)) node.visible = false;
          const sign = t.signs[node.name];
          if (sign !== undefined) this.signs.push({ node, letter: sign });
          if (node.name === t.pantograph.node)
            node.scale.y = (t.wire - t.roof) / t.pantograph.height;
        });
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
        lamp,
        // Le modèle est tourné d'un quart: son z devient le x de la scène, son x le -z.
        light: at === undefined ? [middle, car.y, 0] : [at[2], at[1] - t.floor, -at[0]],
        doors,
        opacity: 1,
        inside,
        length,
      });
      const roof = shelterRoof(length, t.halfWidth * 2);
      roof.position.set(center + middle, t.roof - t.floor, 0);
      this.shelter.add(roof);
    });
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
        const south = random() < 0.2;
        const speed = w.speeds[0] + random() * (w.speeds[1] - w.speeds[0]);
        // Chacun marche à droite: vers l'est au bord de la chaussée, vers l'ouest le long des murs.
        const east = random() < 0.5;
        this.walkers.push({
          mesh: look,
          slot,
          // Répartis sur la rue, chaque allure mêlée aux autres: ni grappe ni trou.
          home: ((look + slot * w.looks + random() * 0.8) / (w.looks * w.perLook)) * w.window,
          z: south ? 4 + random() * 0.8 : east ? -6.35 - random() * 0.35 : -6.95 - random() * 0.3,
          pace: (south ? random() < 0.5 : east) ? speed : -speed,
          rank: random(),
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
      !sameScenery(moment.scenery, this.legScenery)
    ) {
      plan = planRide(moment, s);
      this.plan = plan;
      this.leg = moment.leg;
      this.legSeed = moment.seed;
      this.legSeconds = moment.seconds;
      this.legScenery = moment.scenery;
      this.quiet = quietHour(minutes, s);
      this.midShare = layerShare(plan.distance, s.mid.period, s.mid.share);
      this.farShare = layerShare(plan.distance, s.far.period, s.far.share);
    }
    if (moment.cast !== undefined && moment.cast.key !== this.cast) this.seat(moment.cast);
    const { distance } = rideMotion(moment.progress, moment.seconds, this.motion, s);
    const width = viewWidth(plan, distance, s);
    this.placeCity(plan, distance);
    this.placeTower(plan, distance, minutes);
    this.placeWalkers(plan, distance, minutes);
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

  /** De nouveaux voyageurs à bord: seule la géométrie de l'intérieur change. */
  private seat(cast: RideCast): void {
    this.cast = cast.key;
    const decor = new RideDecor(this.settings);
    this.cars.forEach((car, i) => {
      const old = car.inside.geometry;
      const driver = i === 0 ? cast.driver : null;
      car.inside.geometry = this.own(decor.carInterior(car.length, cast.cars[i] ?? [], driver));
      this.owned.splice(this.owned.indexOf(old), 1);
      old.dispose();
    });
    clearBench();
  }

  private placeCity(plan: RidePlan, distance: number): void {
    const s = this.settings;
    const size = s.chunk.length;
    // Le premier morceau tenu est celui dont le bord droit entre dans la vue la plus large.
    const first = Math.round(distance / size - (s.chunk.slots - 1) / 2);
    let joint = 0;
    let rock = 0;
    for (let i = 0; i < s.chunk.slots; i += 1) {
      const index = first + i;
      const chunk = chunkAt(plan, index);
      // Chaque morceau garde son maillage tant qu'il est là: seul celui qui sort change.
      const rank = wrap(index, s.chunk.slots);
      const mesh = this.slots[rank];
      const lamp = this.street[rank];
      const x = index * size - distance;
      if (mesh !== undefined) {
        const list = this.models[chunk.scenery];
        const geometry =
          chunk.stop === null
            ? list[chunk.variant % list.length]
            : this.stops[chunk.stop === -1 ? 0 : chunk.stop === 0 ? 1 : 2];
        if (geometry !== undefined && mesh.geometry !== geometry) mesh.geometry = geometry;
        mesh.position.x = x;
        mesh.userData[INK_INNER] = chunk.scenery === 'tunnel' ? ALWAYS_LIT : NO_INNER;
      }
      const roof = chunk.scenery === 'tunnel' ? this.rocks[rock] : undefined;
      if (roof !== undefined) {
        roof.position.x = x;
        roof.visible = true;
        rock += 1;
        this.shelterRevision += 1;
      }
      if (lamp !== undefined) {
        lamp.x = x;
        const dark =
          chunk.scenery === 'pont' || chunk.scenery === 'viaduc' || chunk.scenery === 'tunnel';
        lamp.share = dark ? 0 : 1;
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
    for (; rock < this.rocks.length; rock += 1) {
      const roof = this.rocks[rock];
      if (roof?.visible === true) this.shelterRevision += 1;
      if (roof !== undefined) roof.visible = false;
    }
    for (; joint < this.joints.length; joint += 1) {
      const mark = this.joints[joint];
      if (mark !== undefined) mark.visible = false;
    }
    this.mid.position.x = -wrap(distance * this.midShare, s.mid.period) - s.mid.period / 2;
    this.far.position.x = -wrap(distance * this.farShare, s.far.period) - s.far.period;
  }

  private placeTower(plan: RidePlan, distance: number, minutes: number): void {
    const s = this.settings.tower;
    const x = plan.tower === null ? 0 : (plan.tower - distance) * s.share + s.x;
    this.tower.visible = plan.tower !== null && Math.abs(x) < 26;
    if (!this.tower.visible) return;
    this.tower.position.set(x, this.settings.street.ground + this.settings.street.kerb, s.z);
    this.hourHand.rotation.z = (-minutes / 720) * Math.PI * 2;
    this.minuteHand.rotation.z = (-minutes / 60) * Math.PI * 2;
  }

  private placeWalkers(plan: RidePlan, distance: number, minutes: number): void {
    const s = this.settings;
    const w = s.walkers;
    const seconds = minutes * w.secondsPerMinute;
    const foot = s.street.ground + s.street.kerb;
    for (const walker of this.walkers) {
      const mesh = this.crowd[walker.mesh];
      if (mesh === undefined) continue;
      const x = wrap(walker.home + walker.pace * seconds - distance, w.window) - w.window / 2;
      const out = this.quiet && walker.rank > w.nightShare;
      const share = out ? 0 : walkerShare(plan, x + distance, s);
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
    for (const car of this.cars) car.fadable.dispose();
    for (const mesh of this.crowd) mesh.dispose();
    // Les modèles livrés partagent leurs géométries avec leur source: elle les libère.
    for (const geometry of this.owned) geometry.dispose();
    this.owned.length = 0;
    this.lamps.length = 0;
  }
}
