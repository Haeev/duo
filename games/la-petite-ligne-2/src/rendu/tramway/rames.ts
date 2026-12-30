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
import type { TramPause } from '../../etat/tramway';
import { MINUTES_PER_DAY } from '../../simulation/noyau/constantes';
import { rameAimId } from '../../simulation/tramway/cible';
import { isNumbered } from '../../simulation/tramway/horaires';
import { rideOf } from '../../simulation/tramway/places';
import { eachDoor, ramePoses, serves, type RamePose } from '../../simulation/tramway/rames';
import { TRAMWAY } from '../../simulation/tramway/reglages';
import type { Visit } from '../../simulation/tramway/horaires';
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
import { castOf } from './equipage';
import { geometryOf, shelterRoof, writtenSign } from './voyage-scene';
import { Veil } from './voile';
import { clearBench, RIDE_SETTINGS, RideDecor } from './voyage-ville';

const {
  BoxGeometry,
  BufferGeometry,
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
type Mesh = THREE.Mesh;
type Object3D = THREE.Object3D;

export const TRAM_LOOK = {
  /** Rames prêtes par quai: une part encore quand la suivante arrive. */
  spare: 2,
  /** Demi-largeur hors tout du modèle livré (moulures et toit compris). */
  halfWidth: 1.22,
  height: 3.05,
  /**
   * Rame effacée devant un joueur, en une seule couche (`voile.ts`). `aboard`: il est dedans, on le voit
   * sur sa banquette; `beside`: il est derrière, sur le quai, et la rame reste une rame.
   */
  faded: { aboard: 0.42, beside: 0.8 },
  /**
   * Liseré de visée: le tour du marchepied sorti, mesuré au modèle livré (m; `sheet` et `out` depuis l'axe
   * de la caisse). `gap`: écart au bois; `radius`: épaisseur. Pas d'encadrement autour de la portière:
   * vu d'en haut, il se tasse en un trait noir contre la tôle.
   */
  rim: { gap: 0.08, radius: 0.03, half: 0.47, sheet: 1.21, out: 1.87, height: 0.28 },
  /** Part de la lueur de visée: sur 13 m de tôle crème, la lueur entière éblouit. */
  glow: 0.35,
  /** Une seule lampe pour les deux caisses: sa flaque est plus longue d'autant. */
  lampReach: 1.5,
  /** Le toit qui abrite suit la rame tous les tant de mètres. */
  roofStep: 0.6,
  /** Fil et consoles: rayon (m), teintes. */
  wire: { radius: 0.022, arm: 0.045, color: '#2a2c30', iron: '#2f4a3e' },
  /** Pantographe: échelles extrêmes de son nœud. */
  reach: [0.3, 1.6],
  /**
   * L'avance prise pendant une scène: le retard sur l'état se rattrape en tant de secondes, d'un coup
   * au-delà de tant de minutes de jeu; deux heures si proches (minutes) sont la même.
   */
  leadSeconds: 0.5,
  leadSnap: 2,
  sameMinute: 0.002,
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
  readonly triangles: number;
  readonly fadable: Fadable;
  readonly veil: Veil;
  readonly lightAt: readonly [number, number, number] | null;
  readonly doors: Readonly<Record<'left' | 'right', Object3D | null>>;
  readonly steps: Readonly<Record<'left' | 'right', Object3D | null>>;
  readonly bow: Object3D | null;
  /** Lettre de la ligne et numéro peint, si le modèle les a. */
  readonly number: Object3D | null;
  readonly min: { x: number; y: number; z: number };
  readonly max: { x: number; y: number; z: number };
  occluding: boolean;
  /** Plancher, banquettes, voyageurs, poste de conduite: pleins, montrés quand la caisse s'efface. */
  readonly inside: Mesh;
  /** Ce que porte `inside` en ce moment (`RideCast.key`). */
  cast: string;
  /** Girouettes: éteintes quand la rame rentre au dépôt. */
  readonly signs: readonly Object3D[];
  /** Abrite de la pluie celui qu'on voit dedans. */
  readonly roof: Mesh;
}

interface RameView {
  readonly line: string;
  readonly stop: string;
  readonly cars: readonly Car[];
  /** Une seule lampe par rame: la rue garde ses places de lumière (six en tout). */
  readonly lamp: TramLamp | null;
  shown: boolean;
  /** Un joueur est dedans, à quai ou au départ. */
  boarded: boolean;
  /** Le séjour qu'elle montre: elle le garde tant qu'il dure. */
  visit: Visit | null;
  phase: RamePose['phase'];
  /** Poignée de la visée: porte l'échelle du rebond, que la rame ne suit pas. */
  readonly handle: Object3D;
  /** Liseré du marchepied de la portière visée: il sort et rentre avec lui. */
  readonly rim: Mesh;
  /** La caisse de chaque portière, dans l'ordre d'`eachDoor`. */
  readonly doorCars: readonly Car[];
  /** La caisse de cette portière, `null`: aucune rame à quai. */
  rimCar: Car | null;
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

/** Les trois bords libres d'un marchepied sorti (vers le quai: +x); le quatrième est sous la caisse. */
function stepRim(): BufferGeometry {
  const { gap, radius, sheet, height, ...step } = TRAM_LOOK.rim;
  const [out, half] = [step.out + gap, step.half + gap];
  const near = [sheet, -half, height];
  const far = [sheet, half, height];
  const [a, b] = [
    [out, -half, height],
    [out, half, height],
  ];
  const parts = [tube(near, a, radius), tube(a, b, radius), tube(b, far, radius)];
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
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
  /** Toits des caisses où l'on voit dedans (`encre/abri.ts`), et combien de fois ils ont bougé. */
  readonly shelter = new Group();
  shelterRevision = 0;
  /** Joueurs qu'on ne dessine pas: leur rame est entre deux quartiers. */
  readonly away: [boolean, boolean] = [false, false];
  /** Le séjour de la rame où est chaque joueur, tant qu'on la voit dans la rue. */
  private readonly boardedVisits: (Visit | null)[] = [null, null];
  private readonly views: RameView[] = [];
  private readonly pool: RamePose[] = [];
  private count = 0;
  private readonly clock: ShownClock;
  /** L'avance prise par les rames pendant la scène en cours, lissée comme l'heure. */
  private lead: number | null = null;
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

  private buildRame(line: TramLineDef, stop: string, index: number): RameView {
    // Le verre de toutes les caisses suit la même lampe.
    const glass = this.materials.ink === null ? null : new Vector4(2, 0, 0, 0);
    let lamp: TramLamp | null = null;
    const cars = line.consist.map((vehicle, i): Car => {
      const key = `${rameAimId(line.id, stop)}-${String(index)}-${String(i)}`;
      const sheet = this.manifest.models[vehicle.model];
      const { object, delivered, triangles } = buildVehicleBody(
        this.models,
        this.materials,
        this.tracker,
        key,
        vehicle,
        { width: TRAM_LOOK.halfWidth * 2, height: TRAM_LOOK.height },
      );
      const light = delivered ? sheet?.light : undefined;
      object.traverse((child) => {
        if (!isMesh(child)) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (glass !== null && light !== undefined) child.userData[INK_INNER] = glass;
      });
      object.name = key;
      object.visible = false;
      this.root.add(object);
      const inside = new Mesh(new BufferGeometry(), this.materials.standIn);
      inside.receiveShadow = true;
      inside.visible = false;
      this.root.add(inside);
      const roof = shelterRoof(vehicle.front + vehicle.back, TRAM_LOOK.halfWidth * 2);
      roof.visible = false;
      this.shelter.add(roof);
      if (light !== undefined)
        lamp ??= {
          x: 0,
          y: 0,
          z: 0,
          radius: light.radius * INK_SETTINGS.lamps.vehicle.radius * TRAM_LOOK.lampReach,
          shadow: false,
          vehicle: true,
          share: 0,
          phase: 0,
          gain: (light.gain ?? 1) * INK_SETTINGS.lamps.vehicle.gain,
          ...(glass === null ? {} : { glass }),
        };
      const part = (name: string): Object3D | null => object.getObjectByName(name) ?? null;
      const known = Object.entries(RIDE_SETTINGS.tram.signs).flatMap(([name, letter]) => {
        const node = part(name);
        if (node !== null) node.visible = letter === line.letter;
        return node !== null && letter === line.letter ? [node] : [];
      });
      // Une lettre que le modèle n'a pas s'écrit à la même place.
      const written = known.length > 0 ? null : writtenSign(object, line.letter);
      if (written !== null) this.tracker.track(written.geometry);
      return {
        key,
        object,
        triangles,
        fadable: new Fadable(object, this.glow),
        veil: new Veil(object, this.materials.standIn),
        lightAt: light === undefined ? null : light.at,
        doors: { left: part('portes-gauche'), right: part('portes-droite') },
        steps: { left: part('marchepied-gauche'), right: part('marchepied-droite') },
        bow: part('pantographe'),
        number: part('numero-7'),
        min: { x: 0, y: 0, z: 0 },
        max: { x: 0, y: 0, z: 0 },
        occluding: false,
        inside,
        cast: '',
        signs: written === null ? known : [written],
        roof,
      };
    });
    const made = lamp as TramLamp | null;
    if (made !== null) this.lamps.push(made);
    // Le liseré est une ligne autour du marchepied. Une coque de la tôle, comme pour un meuble,
    // blanchirait l'intérieur dès que la rame s'efface devant un joueur.
    const unseen = this.tracker.track(this.materials.standIn.clone());
    unseen.visible = false;
    const rim = new Mesh(this.tracker.track(stepRim()), unseen);
    rim.name = 'lisere';
    rim.castShadow = false;
    this.root.add(rim);
    const handle = new Group();
    handle.traverse = (visit): void => {
      visit(rim);
    };
    this.root.add(handle);
    return {
      line: line.id,
      stop,
      cars,
      lamp: made,
      shown: false,
      boarded: false,
      visit: null,
      phase: 'stopped',
      handle,
      rim,
      doorCars: cars.flatMap((car, i) => (line.consist[i]?.doors ?? []).map(() => car)),
      rimCar: null,
    };
  }

  /**
   * Les scènes que l'heure n'a pas rattrapées, telles qu'on les montre. L'heure du jeu plus toute
   * l'avance prise coule à allure égale, que l'horloge soit figée ou non: c'est elle que l'on lisse, et
   * une rame en route ne sent ni le début ni la fin d'une scène.
   */
  private pausesShown(dt: number, world: ReadonlyWorld): readonly TramPause[] {
    const pauses = world.places[this.place.def.id]?.tramway?.pauses ?? [];
    const last = pauses.at(-1);
    if (last === undefined) {
      this.lead = null;
      return pauses;
    }
    const { leadSeconds, leadSnap, sameMinute } = TRAM_LOOK;
    const rate = 60 / this.content.settings.clock.secondsPerHour;
    const others = pauses.reduce((sum, { ran }) => sum + ran, 0) - last.ran;
    const goal = world.minutes + others + last.ran;
    // À la première image, l'heure affichée vient déjà d'avancer de `dt`.
    const step = this.lead === null ? 0 : dt;
    const shown = this.lead ?? this.minutes;
    const late = goal - shown;
    this.lead =
      Math.abs(late) > leadSnap
        ? goal
        : // Jamais plus d'une écriture d'avance sur l'état: le jeu en pause, la rame s'arrête aussi.
          Math.min(
            shown + Math.max(0, step * rate + late * Math.min(1, step / leadSeconds)),
            Math.max(shown, goal + TRAMWAY.pause.stepSeconds * rate),
          );
    // L'horloge affichée finit de se poser sur l'heure figée: pas de scène « encore à venir ».
    if (Math.abs(last.at - this.minutes) < sameMinute) this.minutes = last.at;
    return [
      ...pauses.slice(0, -1),
      { at: Math.min(last.at, this.minutes), ran: Math.max(0, this.lead - this.minutes - others) },
    ];
  }

  /** L'avance affichée des rames surprises par une scène (`surprisedLead`), lissée comme leurs poses. */
  get shownLead(): number {
    return Math.max(0, (this.lead ?? this.minutes) - this.minutes);
  }

  /** Avant les personnages: où sont les rames à cette image, et qui n'est pas à dessiner. */
  advance(dt: number, world: ReadonlyWorld): void {
    this.minutes = this.clock.advance(dt, world.minutes);
    const pauses = this.pausesShown(dt, world);
    this.count = ramePoses(this.content, this.place.def.id, this.minutes, this.pool, pauses);
    for (const p of [0, 1] as const) {
      const ride = rideOf(world.places[this.place.def.id], p);
      const rame =
        ride === null
          ? undefined
          : this.current().find(
              (r) =>
                r.line === ride.line &&
                (serves(r.visit.leaving, ride.service, ride.departure) ||
                  serves(r.visit.arriving, ride.service, ride.departure)),
            );
      this.away[p] = ride !== null && rame === undefined;
      this.boardedVisits[p] = rame?.visit ?? null;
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
      // Une rame garde son exemplaire tant qu'elle se voit; une nouvelle prend celui qui est libre.
      const mine = this.views.filter((v) => v.line === pose.line && v.stop === pose.stop);
      const held = (v: RameView): boolean =>
        this.pool.slice(0, this.count).some((p) => p.visit === v.visit);
      const view =
        mine.find((v) => v.visit === pose.visit) ?? mine.find((v) => !v.shown && !held(v));
      if (view === undefined) continue;
      this.poseRame(view, pose);
      // Le premier sujet est le joueur de cet écran (`occlusionSubjects`).
      this.poseRim(view, pose, subjects[0]);
    }
    for (const view of this.views) {
      if (!view.shown) view.visit = null;
      // Celle qui rentre au dépôt éteint sa salle dès qu'elle est à quai: on n'y monte plus.
      const off = view.visit?.leaving === null && view.phase !== 'arriving';
      if (view.lamp !== null) view.lamp.share = view.shown && !off ? 1 : 0;
      for (const car of view.cars) {
        car.object.visible = view.shown;
        const opacity = this.opacityOf(car, view);
        car.inside.visible = view.shown && view.boarded && opacity < 1;
        car.veil.show(view.shown && opacity < 1);
        this.cover(car, view.shown && opacity < 1);
        if (view.shown || !car.occluding) continue;
        this.occlusion.remove(car.key);
        car.occluding = false;
        car.fadable.apply(1, 0);
      }
    }
    for (const id of this.occlusion.update(dt, subjects, toCamera))
      for (const view of this.views)
        for (const car of view.cars)
          if (car.key === id) car.fadable.apply(this.opacityOf(car, view), 0);
    // À travers une caisse même à peine effacée, le liseré est un cadre vide: on ne le montre que devant
    // une caisse pleine. L'effacement a déjà sa marge: le liseré ne clignote pas plus que lui.
    for (const { rim, rimCar, shown } of this.views)
      rim.visible = shown && rimCar !== null && this.occlusion.opacity(rimCar.key) >= 1;
  }

  /** Il ne pleut pas dans une caisse dont on voit l'intérieur; son toit suit la rame, par petits pas. */
  private cover(car: Car, shown: boolean): void {
    const { roof, inside } = car;
    const far = Math.hypot(
      roof.position.x - inside.position.x,
      roof.position.z - inside.position.z,
    );
    if (roof.visible === shown && (!shown || far < TRAM_LOOK.roofStep)) return;
    roof.visible = shown;
    roof.position.copy(inside.position);
    roof.position.y += TRAM_LOOK.height;
    roof.rotation.y = inside.rotation.y + Math.PI / 2;
    this.shelterRevision += 1;
  }

  /** L'intérieur montre qui est vraiment dans cette rame; refait seulement quand cela change. */
  private fillInside(car: Car, rank: number, line: TramLineDef, pose: RamePose): void {
    // Elle arrive: ceux du tronçon qui finit; ensuite, ceux de celui qui commence.
    const next = pose.phase === 'arriving' ? null : pose.visit.leaving;
    const call = next ?? pose.visit.arriving ?? pose.visit.leaving;
    const vehicle = line.consist[rank];
    if (call === null || vehicle === undefined) return;
    const empty = pose.phase !== 'arriving' && pose.visit.leaving === null;
    const leg = next === null ? call.rank : call.rank + 1;
    const cast = castOf(this.content, this.place.def.id, line, call, leg, empty);
    if (car.cast === cast.key) return;
    car.cast = cast.key;
    car.inside.geometry.dispose();
    const geometry = geometryOf(
      new RideDecor(RIDE_SETTINGS).carInterior(
        vehicle.front + vehicle.back,
        cast.cars[rank] ?? [],
        rank === 0 ? cast.driver : null,
      ),
    );
    clearBench();
    geometry.rotateY(-Math.PI / 2);
    geometry.translate(0, TRAMWAY.seat.floor, (vehicle.front - vehicle.back) / 2);
    car.inside.geometry = geometry;
  }

  /** Le liseré suit le joueur d'une portière du quai à l'autre: celle où il monterait, comme la visée. */
  private poseRim(view: RameView, pose: RamePose, player: Vec3 | undefined): void {
    const line = this.content.time.trams[this.place.def.id]?.lines[pose.line];
    const { rim } = view;
    view.rimCar = null;
    if (line === undefined || pose.phase !== 'stopped') return;
    // À demi rentré, le marchepied garde son liseré au bord.
    const { doors } = pose.quay;
    const node = doors === 'left' ? 'marchepied-gauche' : 'marchepied-droite';
    const model = pose.vehicles[0]?.model ?? '';
    const course = Math.abs(this.manifest.models[model]?.nodes?.[node]?.course ?? 0);
    const back = course - Math.abs(view.cars[0]?.steps[doors]?.position.x ?? course);
    const { doorSide } = TRAMWAY;
    let best = Number.POSITIVE_INFINITY;
    eachDoor(line, pose, doorSide, ({ x, y, nx, ny }, index) => {
      const far = player === undefined ? 0 : Math.hypot(x - player.x, y - player.z);
      if (far >= best) return;
      best = far;
      view.rimCar = view.doorCars[index] ?? null;
      const [ax, ay] = [x - nx * doorSide, y - ny * doorSide];
      rim.position.set(ax - nx * back, this.heightAt(ax, ay), ay - ny * back);
      rim.rotation.y = Math.atan2(-ny, nx);
    });
  }

  private poseRame(view: RameView, pose: RamePose): void {
    view.shown = true;
    view.visit = pose.visit;
    view.phase = pose.phase;
    view.boarded = this.boardedVisits.includes(pose.visit);
    let lit = 0;
    this.stats.rames += 1;
    const line = this.content.time.trams[this.place.def.id]?.lines[pose.line];
    const call = pose.visit.leaving ?? pose.visit.arriving;
    const numbered = line !== undefined && call !== null && isNumbered(line, call);
    pose.vehicles.forEach((vehicle, i) => {
      const car = view.cars[i];
      if (car === undefined) return;
      if (car.number !== null) car.number.visible = numbered;
      for (const sign of car.signs) sign.visible = pose.visit.leaving !== null;
      if (line !== undefined && view.boarded && this.opacityOf(car, view) < 1)
        this.fillInside(car, i, line, pose);
      if (car.inside.visible) this.stats.triangles += (car.inside.geometry.index?.count ?? 0) / 3;
      const sheet = this.manifest.models[vehicle.model];
      this.stats.triangles += car.triangles;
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
      if (view.lamp !== null && car.lightAt !== null) {
        const [ax, ay, az] = car.lightAt;
        const sin = Math.sin(vehicle.yaw);
        const cos = Math.cos(vehicle.yaw);
        // Au milieu de la rame: la moyenne des foyers de ses caisses.
        const at = { x: vehicle.x + ax * cos + az * sin, z: vehicle.y + az * cos - ax * sin };
        const { lamp } = view;
        lamp.x = (lamp.x * lit + at.x) / (lit + 1);
        lamp.z = (lamp.z * lit + at.z) / (lit + 1);
        lamp.y = ground + ay;
        lit += 1;
      }
      vehicleBox(vehicle, TRAM_LOOK.halfWidth, ground, TRAM_LOOK.height, car.min, car.max);
      if (!car.occluding) {
        this.occlusion.add({ id: car.key, min: car.min, max: car.max });
        car.occluding = true;
      }
    });
  }

  private opacityOf(car: Car, view: RameView): number {
    const least = view.boarded ? TRAM_LOOK.faded.aboard : TRAM_LOOK.faded.beside;
    return car.occluding ? Math.max(least, this.occlusion.opacity(car.key)) : 1;
  }

  /** La rame à quai visée: la lueur sur ses caisses, le liseré au marchepied le plus proche, sans rebond. */
  aimable(id: string): Aimable | null {
    for (const view of this.views)
      // Celle d'avant s'éloigne encore sous le même nom: seule celle qui est à quai répond.
      if (view.shown && view.phase === 'stopped' && rameAimId(view.line, view.stop) === id)
        return {
          object: view.handle,
          setGlow: (glow: number): void => {
            for (const car of view.cars)
              car.fadable.apply(this.opacityOf(car, view), glow * TRAM_LOOK.glow);
          },
        };
    return null;
  }

  dispose(): void {
    for (const view of this.views)
      for (const car of view.cars) {
        car.fadable.dispose();
        car.veil.dispose();
        car.inside.geometry.dispose();
        car.roof.geometry.dispose();
      }
    this.shelter.removeFromParent();
    this.views.length = 0;
    this.lamps.length = 0;
    this.tracker.dispose();
    this.root.removeFromParent();
  }
}
