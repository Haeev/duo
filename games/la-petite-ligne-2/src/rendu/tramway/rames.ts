/**
 * Les rames du tramway à l'écran (`simulation/tramway/rames.ts` dit où elles sont), leur fil, ses
 * consoles et les têtes d'ouvrage. Même corps, même pose et même fondu que les trains
 * (`lieu/trains.ts`). Aucune ligne nommée ici: tout vient des fiches du lieu.
 *
 * - Heure: celle de l'état, lissée d'une image à l'autre; les deux machines voient la même pose.
 * - Parties mobiles, lues au manifeste (`nodes`): portières du quai et marchepied glissent de leur
 *   `course`; le pantographe monte jusqu'au fil au-dessus de lui.
 * - Coût: deux rames par quai au plus, clonées à l'entrée du lieu; fil et consoles en un maillage.
 */
import type * as THREE from 'three';
import type { Content, PlaceContent } from '../../donnees/charger';
import type { TramLineDef } from '../../donnees/schemas/tramway';
import type { ReadonlyWorld } from '../../etat/monde';
import { MINUTES_PER_DAY } from '../../simulation/noyau/constantes';
import { rameAimId } from '../../simulation/tramway/cible';
import { rideOf } from '../../simulation/tramway/places';
import { ramePoses, serves, type RamePose } from '../../simulation/tramway/rames';
import { TRAMWAY } from '../../simulation/tramway/reglages';
import type { Aimable } from '../cible';
import { LAYER } from '../encre/couches';
import type { Lamp } from '../encre/matiere';
import type { Fadable as FadableModel } from '../fondu';
import type { DecorManifest } from '../lieu/decors-manifeste';
import type { ModelSource } from '../lieu/lieu';
import type { VehicleMaterials } from '../lieu/trains';
import { ShownClock } from '../horloge-affichee';
import type { Vec3 } from '../occultation';
import { borrowedTools } from './outils';
import { geometryOf } from './voyage-scene';
import { RIDE_SETTINGS, RideDecor } from './voyage-ville';

const {
  BoxGeometry,
  buildVehicleBody,
  Color,
  CylinderGeometry,
  DECOR_MANIFEST,
  Fadable,
  Float32BufferAttribute,
  Group,
  INK_INNER,
  INK_SETTINGS,
  inkifyModel,
  inkTag,
  isMesh,
  mergeGeometries,
  Mesh,
  Occlusion,
  Quaternion,
  RENDER_SETTINGS,
  ResourceTracker,
  Vector3,
  Vector4,
  vehicleBox,
} = borrowedTools();
type BufferGeometry = THREE.BufferGeometry;
type Fadable = FadableModel;
type Object3D = THREE.Object3D;

export const TRAM_LOOK = {
  /** Rames prêtes par quai: une part encore quand la suivante arrive. */
  spare: 2,
  halfWidth: 1.15,
  height: 3.05,
  /** Rame effacée devant un joueur: on y est monté, on doit encore la voir autour de soi. */
  faded: 0.42,
  /** Part de la lueur de visée: sur 13 m de tôle crème, la lueur entière éblouit. */
  glow: 0.35,
  /** Fil et consoles: rayon (m), teintes. */
  wire: { radius: 0.022, arm: 0.045, color: '#2a2c30', iron: '#2f4a3e' },
  /** Pantographe: échelles extrêmes de son nœud. */
  reach: [0.3, 1.6],
} as const;

interface TramLamp extends Lamp {
  x: number;
  y: number;
  z: number;
  share: number;
}

interface Car {
  readonly key: string;
  readonly object: Object3D;
  readonly fadable: Fadable;
  readonly lamp: TramLamp | null;
  readonly lightAt: readonly [number, number, number] | null;
  readonly doors: Readonly<Record<'left' | 'right', Object3D | null>>;
  readonly steps: Readonly<Record<'left' | 'right', Object3D | null>>;
  readonly bow: Object3D | null;
  /** Lettre de la ligne et numéro peint, si le modèle les a. */
  readonly number: Object3D | null;
  readonly min: { x: number; y: number; z: number };
  readonly max: { x: number; y: number; z: number };
  occluding: boolean;
  /** Plancher, banquettes et voyageurs: pleins, montrés quand la caisse s'efface. */
  readonly inside: Object3D;
}

interface RameView {
  readonly line: string;
  readonly stop: string;
  readonly cars: readonly Car[];
  shown: boolean;
}

type WirePath = readonly (readonly [number, number, number])[];

export interface TramStats {
  rames: number;
  triangles: number;
}

function tube(a: readonly number[], b: readonly number[], radius: number): BufferGeometry {
  // Repère de la scène: x est, y haut, z sud.
  const from = new Vector3(a[0], a[2], a[1]);
  const to = new Vector3(b[0], b[2], b[1]);
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), 5, 1, true);
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()),
  );
  const middle = from.add(to).multiplyScalar(0.5);
  geometry.translate(middle.x, middle.y, middle.z);
  return geometry;
}

function painted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const color = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

export class TramLayer {
  readonly root = new Group();
  readonly lamps: Lamp[] = [];
  readonly stats: TramStats = { rames: 0, triangles: 0 };
  /** Joueurs qu'on ne dessine pas: leur rame est entre deux quartiers. */
  readonly away: [boolean, boolean] = [false, false];
  private readonly views: RameView[] = [];
  private readonly pool: RamePose[] = [];
  private count = 0;
  private readonly clock: ShownClock;
  /** Heure affichée (minutes du jour): celle des rames, et de la scène du voyage. */
  minutes = 0;
  private readonly occlusion = new Occlusion();
  private readonly tracker = new ResourceTracker();
  private readonly glow = new Color(RENDER_SETTINGS.target.rimColor);
  private readonly wires: WirePath[] = [];

  constructor(
    private readonly place: PlaceContent,
    private readonly content: Content,
    private readonly models: ModelSource | null,
    private readonly materials: VehicleMaterials,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly manifest: DecorManifest = DECOR_MANIFEST,
  ) {
    this.root.name = 'tramway';
    this.clock = new ShownClock(60 / content.settings.clock.secondsPerHour, MINUTES_PER_DAY);
    const network = content.time.trams[place.def.id];
    const brackets: [WirePath[number], WirePath[number]][] = [];
    for (const stop of Object.values(network?.stops ?? {})) {
      for (const quay of stop.platform?.quays ?? []) {
        const line = network?.lines[quay.line];
        if (line === undefined) continue;
        for (let i = 0; i < TRAM_LOOK.spare; i++) this.views.push(this.buildRame(line, stop.id, i));
      }
      if (stop.works === undefined) continue;
      const origin = place.map.points[stop.works.origin];
      if (origin === undefined) continue;
      const placed = ([x, y, z]: WirePath[number]): WirePath[number] => [
        origin.x + x,
        origin.y + y,
        z,
      ];
      this.wires.push(...stop.works.wires.map((wire) => wire.map(placed)));
      for (const [wall, hold] of stop.works.brackets) brackets.push([placed(wall), placed(hold)]);
      stop.works.portals.forEach((portal, i) => {
        const key = `${stop.id}-${String(i)}`;
        const model = models?.instantiate(portal.model, key) ?? null;
        // Sans modèle livré: rien, le mur du plan reste ce qu'il est.
        if (model === null) return;
        const object = materials.ink === null ? model : inkifyModel(model, materials.ink);
        const x = origin.x + portal.x;
        const y = origin.y + portal.y;
        object.position.set(x, this.heightAt(x, y + 0.5), y);
        object.rotation.y = (portal.rotation * Math.PI) / 2;
        object.traverse((child) => {
          if (!isMesh(child)) return;
          child.castShadow = true;
          child.receiveShadow = true;
        });
        this.root.add(object);
      });
    }
    this.buildWires(brackets);
  }

  static wanted(content: Content, placeId: string): boolean {
    return content.time.trams[placeId] !== undefined;
  }

  private buildWires(brackets: readonly (readonly [readonly number[], readonly number[]])[]): void {
    const look = TRAM_LOOK.wire;
    const parts: BufferGeometry[] = [];
    for (const wire of this.wires)
      wire.forEach((point, i) => {
        const next = wire[i + 1];
        if (next !== undefined) parts.push(painted(tube(point, next, look.radius), look.color));
      });
    for (const [wall, hold] of brackets) {
      // Un bras horizontal et son tirant, scellés dans le mur; le fil pend au bout.
      const arm = [hold[0] ?? 0, hold[1] ?? 0, (hold[2] ?? 0) + 0.12];
      const foot = [wall[0] ?? 0, wall[1] ?? 0, (hold[2] ?? 0) + 0.12];
      parts.push(painted(tube(foot, arm, look.arm), look.iron));
      parts.push(painted(tube(wall, arm, look.radius * 1.2), look.iron));
      const plate = new BoxGeometry(0.08, 0.95, 0.24).toNonIndexed();
      plate.translate(foot[0] ?? 0, (foot[2] ?? 0) + 0.3, foot[1] ?? 0);
      parts.push(painted(plate, look.iron));
    }
    if (parts.length === 0) return;
    const geometry = mergeGeometries(parts.map((g) => (g.index === null ? g : g.toNonIndexed())));
    for (const part of parts) part.dispose();
    if (this.materials.ink !== null) inkTag(geometry, { layer: LAYER.plain });
    const mesh = new Mesh(this.tracker.track(geometry), this.materials.standIn);
    mesh.name = 'fil-de-contact';
    this.root.add(mesh);
  }

  private readonly insides = new Map<string, BufferGeometry>();

  /** L'intérieur d'une caisse, le même que dans la scène du voyage, l'avant vers +z. */
  private insideOf(vehicle: TramLineDef['consist'][number], rank: number): BufferGeometry {
    const key = `${vehicle.model} ${String(Math.min(rank, RIDE_SETTINGS.riders.length - 1))}`;
    let geometry = this.insides.get(key);
    if (geometry === undefined) {
      const seats = RIDE_SETTINGS.riders[Math.min(rank, RIDE_SETTINGS.riders.length - 1)] ?? [];
      geometry = geometryOf(
        new RideDecor(RIDE_SETTINGS).carInterior(vehicle.front + vehicle.back, seats),
      );
      geometry.rotateY(-Math.PI / 2);
      geometry.translate(0, TRAMWAY.seat.floor, (vehicle.front - vehicle.back) / 2);
      this.insides.set(key, this.tracker.track(geometry));
    }
    return geometry;
  }

  private buildRame(line: TramLineDef, stop: string, index: number): RameView {
    const cars = line.consist.map((vehicle, i): Car => {
      const key = `${rameAimId(line.id, stop)}-${String(index)}-${String(i)}`;
      const sheet = this.manifest.models[vehicle.model];
      const { object, delivered } = buildVehicleBody(
        this.models,
        this.materials,
        this.tracker,
        key,
        vehicle,
        { width: TRAM_LOOK.halfWidth * 2, height: TRAM_LOOK.height },
      );
      const light = delivered ? sheet?.light : undefined;
      const glass =
        light === undefined || this.materials.ink === null ? null : new Vector4(2, 0, 0, 0);
      object.traverse((child) => {
        if (!isMesh(child)) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (glass !== null) child.userData[INK_INNER] = glass;
      });
      object.name = key;
      object.visible = false;
      this.root.add(object);
      const inside = new Mesh(this.insideOf(vehicle, i), this.materials.standIn);
      inside.receiveShadow = true;
      inside.visible = false;
      this.root.add(inside);
      const lamp: TramLamp | null =
        light === undefined
          ? null
          : {
              x: 0,
              y: 0,
              z: 0,
              radius: light.radius * INK_SETTINGS.lamps.vehicle.radius,
              shadow: false,
              vehicle: true,
              share: 0,
              phase: 0,
              gain: (light.gain ?? 1) * INK_SETTINGS.lamps.vehicle.gain,
              ...(glass === null ? {} : { glass }),
            };
      if (lamp !== null) this.lamps.push(lamp);
      const part = (name: string): Object3D | null => object.getObjectByName(name) ?? null;
      for (const letter of ['A', 'B']) {
        const sign = part(`girouette-${letter.toLowerCase()}`);
        if (sign !== null) sign.visible = letter === line.letter;
      }
      return {
        key,
        object,
        fadable: new Fadable(object, this.glow),
        lamp,
        lightAt: light === undefined ? null : light.at,
        doors: { left: part('portes-gauche'), right: part('portes-droite') },
        steps: { left: part('marchepied-gauche'), right: part('marchepied-droite') },
        bow: part('pantographe'),
        number: part('numero-7'),
        min: { x: 0, y: 0, z: 0 },
        max: { x: 0, y: 0, z: 0 },
        occluding: false,
        inside,
      };
    });
    return { line: line.id, stop, cars, shown: false };
  }

  /** Avant les personnages: où sont les rames à cette image, et qui n'est pas à dessiner. */
  advance(dt: number, world: ReadonlyWorld): void {
    this.minutes = this.clock.advance(dt, world.minutes);
    this.count = ramePoses(this.content, this.place.def.id, this.minutes, this.pool);
    for (const p of [0, 1] as const) {
      const ride = rideOf(world.places[this.place.def.id], p);
      this.away[p] =
        ride !== null &&
        !this.current().some(
          (r) =>
            r.line === ride.line &&
            (serves(r.visit.leaving, ride.service, ride.departure) ||
              serves(r.visit.arriving, ride.service, ride.departure)),
        );
    }
  }

  /** Les rames de cette image (réécrites à la suivante). */
  current(): readonly RamePose[] {
    return this.pool.slice(0, this.count);
  }

  /** Hauteur du sol d'un personnage: le plancher de la rame où il se tient, sinon la rue. */
  floorAt(x: number, y: number): number {
    for (let i = 0; i < this.count; i++)
      for (const car of this.pool[i]?.vehicles ?? []) {
        const dx = x - car.x;
        const dy = y - car.y;
        const along = dx * Math.sin(car.yaw) + dy * Math.cos(car.yaw);
        const side = dx * Math.cos(car.yaw) - dy * Math.sin(car.yaw);
        if (Math.abs(side) < TRAM_LOOK.halfWidth && along < car.front && along > -car.back)
          return this.heightAt(car.x, car.y) + TRAMWAY.seat.floor;
      }
    return this.heightAt(x, y);
  }

  /** Hauteur du fil au-dessus de (x, y): le plus proche en plan. */
  private wireAt(x: number, y: number): number {
    let best = Number.POSITIVE_INFINITY;
    let height = 0;
    for (const wire of this.wires)
      for (let i = 0; i + 1 < wire.length; i++) {
        const a = wire[i];
        const b = wire[i + 1];
        if (a === undefined || b === undefined) continue;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const span = dx * dx + dy * dy;
        const t =
          span > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / span)) : 0;
        const d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
        if (d >= best) continue;
        best = d;
        height = a[2] + (b[2] - a[2]) * t;
      }
    return height;
  }

  /** Une image: pose les rames, ouvre celles qui cachent un joueur. */
  update(dt: number, subjects: readonly Vec3[], toCamera: Vec3): void {
    for (const view of this.views) view.shown = false;
    this.stats.rames = 0;
    this.stats.triangles = 0;
    for (let i = 0; i < this.count; i++) {
      const pose = this.pool[i];
      if (pose === undefined) continue;
      // Une même rame garde son exemplaire: les séjours se suivent, un sur deux.
      const mine = this.views.filter((v) => v.line === pose.line && v.stop === pose.stop);
      const slot = Math.round(pose.visit.depart / 2) % Math.max(1, mine.length);
      const view = mine[slot]?.shown === false ? mine[slot] : mine.find((v) => !v.shown);
      if (view !== undefined) this.poseRame(view, pose);
    }
    for (const view of this.views)
      for (const car of view.cars) {
        car.object.visible = view.shown;
        car.inside.visible = view.shown && this.opacityOf(car) < 1;
        if (car.lamp !== null) car.lamp.share = view.shown ? 1 : 0;
        if (view.shown || !car.occluding) continue;
        this.occlusion.remove(car.key);
        car.occluding = false;
        car.fadable.apply(1, 0);
      }
    for (const id of this.occlusion.update(dt, subjects, toCamera))
      for (const view of this.views)
        for (const car of view.cars) if (car.key === id) car.fadable.apply(this.opacityOf(car), 0);
  }

  /** Est-ce la rame qui porte son numéro (la 7, Gisèle) ? Une même rame revient tous les `cycle` départs. */
  private isNumbered(pose: RamePose): boolean {
    const line = this.content.time.trams[this.place.def.id]?.lines[pose.line];
    const call = pose.visit.leaving ?? pose.visit.arriving;
    if (line?.numbered === undefined || call === null) return false;
    const rank = Math.round((call.departure - call.service.from) / call.service.every);
    return rank % line.numbered.cycle === line.numbered.rank;
  }

  private poseRame(view: RameView, pose: RamePose): void {
    view.shown = true;
    this.stats.rames += 1;
    const numbered = this.isNumbered(pose);
    pose.vehicles.forEach((vehicle, i) => {
      const car = view.cars[i];
      if (car === undefined) return;
      if (car.number !== null) car.number.visible = numbered;
      const sheet = this.manifest.models[vehicle.model];
      this.stats.triangles += sheet?.triangles ?? 12;
      const ground = this.heightAt(vehicle.x, vehicle.y);
      const { object } = car;
      object.position.set(vehicle.x, ground, vehicle.y);
      object.rotation.y = vehicle.yaw;
      car.inside.position.copy(object.position);
      car.inside.rotation.y = vehicle.yaw;
      for (const side of ['left', 'right'] as const) {
        const open = side === pose.quay.doors ? pose.open : 0;
        const suffix = side === 'left' ? 'gauche' : 'droite';
        // Le marchepied sort avant que les portes ne glissent, et rentre après elles.
        const doors = Math.max(0, open * 1.5 - 0.5);
        const step = Math.min(1, open * 1.5);
        const leaf = car.doors[side];
        const foot = car.steps[side];
        if (leaf !== null)
          leaf.position.z = doors * (sheet?.nodes?.[`portes-${suffix}`]?.course ?? 0);
        if (foot !== null) {
          foot.position.x = step * (sheet?.nodes?.[`marchepied-${suffix}`]?.course ?? 0);
          foot.visible = step > 0;
        }
      }
      const node = sheet?.nodes?.pantographe;
      if (car.bow !== null && node !== undefined) {
        const [low, high] = TRAM_LOOK.reach;
        const rise = this.wireAt(vehicle.x, vehicle.y) - node.pivot[1];
        car.bow.scale.y = Math.min(high, Math.max(low, rise / (node.hauteur ?? 1)));
      }
      if (car.lamp !== null && car.lightAt !== null) {
        const [ax, ay, az] = car.lightAt;
        const sin = Math.sin(vehicle.yaw);
        const cos = Math.cos(vehicle.yaw);
        car.lamp.x = vehicle.x + ax * cos + az * sin;
        car.lamp.y = ground + ay;
        car.lamp.z = vehicle.y + az * cos - ax * sin;
      }
      vehicleBox(vehicle, TRAM_LOOK.halfWidth, ground, TRAM_LOOK.height, car.min, car.max);
      if (!car.occluding) {
        this.occlusion.add({ id: car.key, min: car.min, max: car.max });
        car.occluding = true;
      }
    });
  }

  private opacityOf(car: Car): number {
    return car.occluding ? Math.max(TRAM_LOOK.faded, this.occlusion.opacity(car.key)) : 1;
  }

  /** La rame visée, pour son liseré. */
  aimable(id: string): Aimable | null {
    for (const view of this.views)
      if (view.shown && rameAimId(view.line, view.stop) === id) {
        const car = view.cars[0];
        if (car === undefined) return null;
        return {
          object: car.object,
          setGlow: (glow: number): void => {
            car.fadable.apply(this.opacityOf(car), glow * TRAM_LOOK.glow);
          },
        };
      }
    return null;
  }

  dispose(): void {
    for (const view of this.views) for (const car of view.cars) car.fadable.dispose();
    this.views.length = 0;
    this.lamps.length = 0;
    this.tracker.dispose();
    this.root.removeFromParent();
  }
}
