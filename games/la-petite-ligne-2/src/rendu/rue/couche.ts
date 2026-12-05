/**
 * Rendu des briques de la rue: le groupe d'oiseaux qui accourt et picore quand un joueur le nourrit
 * (`fed`, `troupeau.ts`) et le petit cadran au-dessus de qui attend un passage (`wait`,
 * `attente.ts`). Déclenché par les événements déjà répliqués et lu dans l'état partagé: rien n'est
 * écrit dans la simulation, l'hôte et l'invité voient la même chose.
 *
 * Coût (machine de référence): trois appels de dessin au plus, tous cachés quand rien ne vit. Un
 * lot instancié pour les corps des oiseaux, un pour leurs ailes en vol (même matériau que les
 * formes provisoires: aucun programme de plus), un lot de deux quads pour les cadrans (nuanceur
 * sans texture). Tampons préalloués, aucune allocation par image. Tout est créé à la première
 * image d'un lieu et libéré à sa sortie (`release`).
 */
import {
  BufferAttribute,
  BufferGeometry,
  BoxGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Float32BufferAttribute,
  GLSL3,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { findProp } from '../../simulation/noyau/obstacles';
import { inkTag } from '../encre/conversion';
import { hashText } from '../gestes/retours';
import { emptyWait, waitShown } from './attente';
import { FLOCK_FALLBACK, FLOCKS, type FlockLook, STREET_LOOK } from './reglages';
import { type BirdPose, birdAt, flockCount, flockSeconds } from './troupeau';

/** Ce que la couche lit de la scène du moteur, à chaque image. */
export interface StreetStage {
  groundAt(x: number, y: number): number;
  /** Position affichée d'un joueur (repère de la carte), `null` s'il n'est pas dessiné. */
  playerPosition(index: 0 | 1): { readonly x: number; readonly y: number } | null;
  /** Ce point est-il dans l'espace affiché (dehors, ou la pièce du joueur local) ? */
  visibleAt(x: number, y: number): boolean;
}

interface Flock {
  active: boolean;
  look: FlockLook;
  seed: number;
  count: number;
  player: 0 | 1;
  age: number;
  seconds: number;
  /** Miettes: fixées à la première image (devant le joueur affiché). */
  placed: boolean;
  origin: { x: number; y: number };
  /** Où ils ne se posent pas: les joueurs tels qu'au geste, le meuble solide visé. */
  readonly ground: {
    readonly feet: [{ x: number; y: number }, { x: number; y: number }];
    box: { minX: number; minY: number; maxX: number; maxY: number } | null;
  };
  readonly box: { minX: number; minY: number; maxX: number; maxY: number };
}

const PLAYERS = [0, 1] as const;

function colored(geometry: BufferGeometry, hex: string): BufferGeometry {
  const plain = geometry.index === null ? geometry : geometry.toNonIndexed();
  if (plain !== geometry) geometry.dispose();
  plain.deleteAttribute('uv');
  const c = new Color(hex);
  const count = plain.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  plain.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return plain;
}

/**
 * Corps d'oiseau de prototype, long de 1 (mis à l'échelle par instance), l'avant vers +x, les
 * pieds à l'origine: corps, tête, bec, queue, ailes repliées, deux pattes.
 */
function birdBody(look: FlockLook): BufferGeometry {
  const c = look.colors;
  const body = new IcosahedronGeometry(0.5, 1);
  body.scale(0.58, 0.36, 0.36);
  body.translate(0, 0.33, 0);
  const head = new IcosahedronGeometry(0.15, 1);
  head.translate(0.3, 0.55, 0);
  const beak = new BoxGeometry(0.1, 0.04, 0.05);
  beak.translate(0.46, 0.53, 0);
  const tail = new BoxGeometry(0.3, 0.05, 0.17);
  tail.rotateZ(-0.25);
  tail.translate(-0.37, 0.39, 0);
  const wings = new BoxGeometry(0.42, 0.13, 0.4);
  wings.translate(-0.06, 0.4, 0);
  const legs = [-1, 1].map((side) => {
    const leg = new BoxGeometry(0.04, 0.17, 0.04);
    leg.translate(0.03, 0.085, side * 0.07);
    return colored(leg, c.feet);
  });
  const merged = mergeGeometries([
    colored(body, c.body),
    colored(head, c.head),
    colored(beak, c.feet),
    colored(tail, c.wing),
    colored(wings, c.wing),
    ...legs,
  ]);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Ailes ouvertes du vol, attache à l'origine: un V dont la hauteur des bouts suit `|z|`, de sorte
 * que l'échelle verticale de l'instance (de -1 à 1) les bat vers le bas puis vers le haut. Deux
 * faces par aile (le matériau ne dessine que l'avant).
 */
function birdWings(look: FlockLook): BufferGeometry {
  const positions: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    positions.push(...a, ...c, ...b, ...a, ...d, ...c);
  };
  for (const s of [-1, 1]) {
    const tip = 0.62 * s;
    quad([0.14, 0, 0.05 * s], [-0.18, 0, 0.05 * s], [-0.22, 0.35, tip], [0.02, 0.35, tip]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return colored(geometry, look.colors.wing);
}

const DIAL_VERTEX = /* glsl */ `
in vec4 aCenter;
in vec2 aDial;
out vec2 vCorner;
out vec2 vDial;
void main() {
  vCorner = position.xy * 2.0;
  vDial = aDial;
  vec4 view = modelViewMatrix * vec4(aCenter.xyz, 1.0);
  view.xy += position.xy * aCenter.w * aDial.y;
  gl_Position = aDial.y > 0.001 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
}
`;

const DIAL_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
#ifdef INK
layout(location = 1) out highp vec4 gAux;
#endif
in vec2 vCorner;
in vec2 vDial;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform vec3 uLeft;
const float TAU = 6.2831853;
void main() {
  vec2 p = vCorner;
  float r = length(p);
  if (r > 1.0) discard;
  // Angle compté depuis midi, dans le sens des aiguilles.
  float a = mod(atan(p.x, p.y) + TAU, TAU);
  vec3 color = a < vDial.x * TAU && r < 0.78 ? uLeft : uPaper;
  // Aiguille vers le passage (bout de la part qui reste), graduation de midi, bord d'encre.
  float hand = vDial.x * TAU;
  vec2 dir = vec2(sin(hand), cos(hand));
  float along = dot(p, dir);
  float across = abs(p.x * dir.y - p.y * dir.x);
  if (along > -0.08 && along < 0.7 && across < 0.07) color = uInk;
  if (abs(p.x) < 0.06 && p.y > 0.66 && p.y < 0.84) color = uInk;
  if (r > 0.84 || r < 0.1) color = uInk;
  gColor = vec4(color, 1.0);
#ifdef INK
  gAux = vec4(0.0);
#endif
}
`;

/** Les deux lots d'une allure d'oiseau: corps (toujours) et ailes ouvertes (en vol). */
interface BirdBatch {
  readonly body: BufferGeometry;
  readonly wingShape: BufferGeometry;
  readonly bodies: InstancedMesh;
  readonly wings: InstancedMesh;
  shown: number;
  flying: number;
}

export class StreetLayer {
  private dial: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  private dialCenter: InstancedBufferAttribute | null = null;
  private dialState: InstancedBufferAttribute | null = null;
  /** Lots par allure, créés au premier groupe de cette allure, libérés à la sortie du lieu. */
  private readonly batches = new Map<FlockLook, BirdBatch>();
  private built = false;
  private readonly flocks: Flock[] = [];
  private readonly pose: BirdPose = {
    x: 0,
    y: 0,
    lift: 0,
    yaw: 0,
    pitch: 0,
    flap: 0,
    flying: false,
    scale: 0,
    visible: false,
  };
  private readonly matrix = new Matrix4();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly tilt = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  private readonly forward = new Vector3(0, 0, 1);
  private readonly wait = [emptyWait(), emptyWait()] as const;
  private readonly dialAlpha = [0, 0];
  private world: ReadonlyWorld | null = null;
  private enabled = true;
  /** Images où les lots restent affichés vides après leur création: les programmes se compilent. */
  private warm = 0;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly view: {
      readonly content: Content;
      onEvent(listener: (event: GameEvent) => void): () => void;
    },
    private readonly root: Object3D,
    private readonly material: Material,
    private readonly ink: boolean,
  ) {
    for (let i = 0; i < STREET_LOOK.feed.maxFlocks; i++)
      this.flocks.push({
        active: false,
        look: FLOCK_FALLBACK,
        seed: 0,
        count: 0,
        player: 0,
        age: 0,
        seconds: 0,
        placed: false,
        origin: { x: 0, y: 0 },
        ground: {
          feet: [
            { x: 0, y: 0 },
            { x: 0, y: 0 },
          ],
          box: null,
        },
        box: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
      });
    this.unsubscribe = view.onEvent((event) => {
      this.observe(event);
    });
  }

  /** Option graphique des effets (et animations réduites): coupé, les oiseaux ne viennent plus. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) for (const f of this.flocks) f.active = false;
  }

  /** Groupes et oiseaux vivants, cadrans montrés (tests, panneau de mesure). */
  stats(): { flocks: number; birds: number; dials: number } {
    return {
      flocks: this.flocks.filter((f) => f.active).length,
      birds: [...this.batches.values()].reduce((sum, b) => sum + b.shown, 0),
      dials: this.dialAlpha.filter((a) => a > 0).length,
    };
  }

  private observe(event: GameEvent): void {
    if (event.type !== 'fed' || !this.enabled || this.world === null) return;
    const look = FLOCKS[event.flock] ?? FLOCK_FALLBACK;
    const count = flockCount(look, event.together);
    // La graine ne dépend que de ce que les deux machines reçoivent: même vol chez l'une et l'autre.
    const seed = hashText(
      `${event.target}|${String(event.player)}|${String(this.world.common.day)}|${event.flock}`,
    );
    const slot =
      this.flocks.find((f) => !f.active) ??
      this.flocks.reduce((oldest, f) => (f.age > oldest.age ? f : oldest));
    slot.active = true;
    slot.look = look;
    slot.seed = seed;
    slot.count = count;
    slot.player = event.player;
    slot.age = 0;
    slot.seconds = flockSeconds(look, seed, count);
    slot.placed = false;
    // Le meuble visé, s'il est solide: aucun oiseau ne se pose dessus.
    const placeId = this.world.common.place;
    const placeContent = this.view.content.places[placeId];
    const state = this.world.places[placeId];
    const prop =
      placeContent === undefined || state === undefined
        ? null
        : findProp(placeContent, state, event.target);
    const def = prop === null ? undefined : this.view.content.props[prop.type];
    if (prop !== null && def?.solid === true) {
      const quarter = prop.rotation % 2 === 1;
      const w = quarter ? def.size.h : def.size.w;
      const h = quarter ? def.size.w : def.size.h;
      slot.box.minX = prop.x - w / 2;
      slot.box.maxX = prop.x + w / 2;
      slot.box.minY = prop.y - h / 2;
      slot.box.maxY = prop.y + h / 2;
      slot.ground.box = slot.box;
    } else slot.ground.box = null;
  }

  /** Les lots de cette allure, créés à son premier groupe (hors de l'image: à l'événement). */
  private batchOf(look: FlockLook): BirdBatch {
    let batch = this.batches.get(look);
    if (batch !== undefined) return batch;
    const max = STREET_LOOK.feed.maxBirds;
    const body = birdBody(look);
    const wingShape = birdWings(look);
    if (this.ink) {
      inkTag(body);
      inkTag(wingShape);
    }
    const bodies = new InstancedMesh(body, this.material, max);
    const wings = new InstancedMesh(wingShape, this.material, max);
    const white = new Color(1, 1, 1);
    for (const mesh of [bodies, wings]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // Teinte d'instance blanche: les couleurs de la forme, et le programme des autres lots.
      for (let i = 0; i < max; i++) mesh.setColorAt(i, white);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
    }
    bodies.name = 'oiseaux';
    wings.name = 'ailes-des-oiseaux';
    batch = { body, wingShape, bodies, wings, shown: 0, flying: 0 };
    this.batches.set(look, batch);
    return batch;
  }

  private build(): void {
    this.built = true;
    // Le groupe de repli est prêt dès l'entrée: son programme se compile avant le premier repas.
    this.batchOf(FLOCK_FALLBACK);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
        3,
      ),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.dialCenter = new InstancedBufferAttribute(new Float32Array(8), 4).setUsage(
      DynamicDrawUsage,
    );
    this.dialState = new InstancedBufferAttribute(new Float32Array(4), 2).setUsage(
      DynamicDrawUsage,
    );
    geometry.setAttribute('aCenter', this.dialCenter);
    geometry.setAttribute('aDial', this.dialState);
    geometry.instanceCount = 2;
    const w = STREET_LOOK.wait;
    const material = new ShaderMaterial({
      uniforms: {
        uPaper: { value: new Color(w.paper) },
        uInk: { value: new Color(w.ink) },
        uLeft: { value: new Color(w.left) },
      },
      defines: this.ink ? { INK: 1 } : {},
      glslVersion: GLSL3,
      vertexShader: DIAL_VERTEX,
      fragmentShader: DIAL_FRAGMENT,
      depthWrite: false,
      // Comme les gerbes des gestes: mêlé à l'image sans toucher à celle du contour.
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    const dial = new Mesh(geometry, material);
    dial.name = 'cadran-d-attente';
    dial.frustumCulled = false;
    dial.matrixAutoUpdate = false;
    dial.renderOrder = 10;
    this.dial = dial;
    this.root.add(dial);
    this.warm = 1;
  }

  /** Une image. `world`: l'état affiché; `stage`: la scène du lieu (`null` hors d'un lieu). */
  update(dt: number, world: ReadonlyWorld | null, stage: StreetStage | null): void {
    this.world = world;
    if (stage === null || world === null) return;
    if (!this.built) this.build();
    this.drawBirds(Math.max(0, dt), world, stage);
    this.drawDials(Math.max(0, dt), world, stage);
    if (this.warm > 0) this.warm -= 1;
  }

  private drawBirds(dt: number, world: ReadonlyWorld, stage: StreetStage): void {
    const max = STREET_LOOK.feed.maxBirds;
    for (const batch of this.batches.values()) {
      batch.shown = 0;
      batch.flying = 0;
    }
    const p = this.pose;
    for (const f of this.flocks) {
      if (!f.active) continue;
      if (!f.placed) {
        // Les miettes tombent devant le joueur affiché, dans le sens de son regard.
        const at = stage.playerPosition(f.player);
        if (at === null) {
          f.active = false;
          continue;
        }
        const facing = world.players[f.player].body.facing;
        f.origin.x = at.x + Math.cos(facing) * STREET_LOOK.feed.ahead;
        f.origin.y = at.y + Math.sin(facing) * STREET_LOOK.feed.ahead;
        // Les joueurs tels qu'au geste: les places ne bougent plus ensuite.
        for (const index of PLAYERS) {
          const feet = stage.playerPosition(index);
          f.ground.feet[index].x = feet?.x ?? Number.POSITIVE_INFINITY;
          f.ground.feet[index].y = feet?.y ?? Number.POSITIVE_INFINITY;
        }
        f.placed = true;
      } else f.age += dt;
      if (f.age >= f.seconds) {
        f.active = false;
        continue;
      }
      if (!stage.visibleAt(f.origin.x, f.origin.y)) continue;
      const length = f.look.length;
      const batch = this.batchOf(f.look);
      for (let i = 0; i < f.count && batch.shown < max; i++) {
        birdAt(f.look, f.seed, i, f.count, f.age, f.origin, f.ground, p);
        if (!p.visible || p.scale <= 0) continue;
        const ground = stage.groundAt(p.x, p.y);
        // Repère de la scène: x de la carte, hauteur, y de la carte; le cap tourne autour de Y.
        this.turn.setFromAxisAngle(this.up, -p.yaw);
        this.tilt.setFromAxisAngle(this.forward, -p.pitch);
        this.turn.multiply(this.tilt);
        const s = length * p.scale;
        this.matrix.compose(
          this.at.set(p.x, ground + p.lift, p.y),
          this.turn,
          this.size.setScalar(s),
        );
        batch.bodies.setMatrixAt(batch.shown, this.matrix);
        batch.shown += 1;
        if (p.flying) {
          this.at.y += 0.4 * s;
          this.matrix.compose(this.at, this.turn, this.size.set(s, s * p.flap, s));
          batch.wings.setMatrixAt(batch.flying, this.matrix);
          batch.flying += 1;
        }
      }
    }
    for (const batch of this.batches.values()) {
      batch.bodies.count = batch.shown;
      batch.wings.count = batch.flying;
      if (batch.shown > 0) batch.bodies.instanceMatrix.needsUpdate = true;
      if (batch.flying > 0) batch.wings.instanceMatrix.needsUpdate = true;
      batch.bodies.visible = batch.shown > 0 || this.warm > 0;
      batch.wings.visible = batch.flying > 0 || this.warm > 0;
    }
  }

  private drawDials(dt: number, world: ReadonlyWorld, stage: StreetStage): void {
    const dial = this.dial;
    const center = this.dialCenter;
    const state = this.dialState;
    if (dial === null || center === null || state === null) return;
    const w = STREET_LOOK.wait;
    let shown = false;
    for (const index of PLAYERS) {
      const wait = this.wait[index];
      const waiting = waitShown(this.view.content, world, index, wait);
      const at = stage.playerPosition(index);
      const wanted = waiting && at !== null && stage.visibleAt(at.x, at.y) ? 1 : 0;
      const before = this.dialAlpha[index] ?? 0;
      const a = Math.min(1, Math.max(0, before + Math.sign(wanted - before) * (dt / w.popSeconds)));
      this.dialAlpha[index] = a;
      if (at !== null) {
        const ground = stage.groundAt(at.x, at.y);
        center.array[index * 4] = at.x;
        center.array[index * 4 + 1] = ground + (wait.seated ? w.seatedHeight : w.height);
        center.array[index * 4 + 2] = at.y;
        center.array[index * 4 + 3] = w.size;
      }
      state.array[index * 2] = wait.left;
      // Jaillit: un peu plus grand à mi-chemin, puis à sa taille.
      state.array[index * 2 + 1] = a <= 0 ? 0 : a * (1 + 0.25 * Math.sin(a * Math.PI));
      if (a > 0) shown = true;
    }
    center.needsUpdate = true;
    state.needsUpdate = true;
    dial.visible = shown || this.warm > 0;
  }

  /** Sortie du lieu: les groupes s'oublient, les lots et leurs géométries sont libérés. */
  release(): void {
    for (const f of this.flocks) f.active = false;
    this.dialAlpha[0] = 0;
    this.dialAlpha[1] = 0;
    for (const batch of this.batches.values()) {
      for (const mesh of [batch.bodies, batch.wings]) {
        mesh.removeFromParent();
        // Libère les tampons d'instances; le matériau est celui du moteur.
        mesh.dispose();
      }
      batch.body.dispose();
      batch.wingShape.dispose();
    }
    this.batches.clear();
    this.built = false;
    if (this.dial !== null) {
      this.dial.removeFromParent();
      this.dial.geometry.dispose();
      this.dial.material.dispose();
    }
    this.dial = null;
    this.dialCenter = null;
    this.dialState = null;
  }

  dispose(): void {
    this.unsubscribe();
    this.release();
  }
}
