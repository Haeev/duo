/**
 * Retour des gestes au rendu: quand un geste porte (`gesture_done`, ou `gesture_started` pour un
 * geste qui touche dès le début), l'objet touché penche ou se tasse un instant et quelques
 * particules en partent. Déclenché par les événements déjà répliqués, lu dans l'état partagé:
 * rien n'est écrit dans la simulation, l'hôte et l'invité voient la même chose.
 *
 * Coût: un seul maillage instancié de quads (`GESTURE_FX.maxParticles` au plus), un seul appel
 * de dessin, sans texture ni passe; caché quand aucune gerbe ne vit. La réaction ne touche que
 * l'orientation et la hauteur de l'objet (jamais son échelle, que tient le liseré de la cible) et
 * les lui rend à la fin. Tout est créé à l'entrée d'un lieu et libéré à sa sortie (`release`).
 * Tampons préalloués, aucune allocation par image.
 */
import {
  BufferAttribute,
  CustomBlending,
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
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
import type { Content } from '../../donnees/charger';
import { PARTICLE_SHAPES } from '../../donnees/schemas/retour-geste';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { seasonOf } from '../../simulation/outils/saison';
import { GESTURE_FX, type GestureFxSettings } from './reglages';
import {
  type BurstOrigin,
  feedbackFor,
  hashText,
  particleAt,
  type ParticlePose,
  reactionAt,
  type ReactionPose,
  type ResolvedFeedback,
} from './retours';

/** Ce que la couche lit de la scène du moteur, à chaque image. */
export interface GestureStage {
  /** L'objet affiché pour cet identifiant (carte ou meuble posé), `null` s'il n'y en a pas. */
  objectOf(id: string): Object3D | null;
  /** Hauteur du sol affiché (repère de la carte). */
  groundAt(x: number, y: number): number;
  /** Position affichée d'un joueur (repère de la carte), `null` s'il n'est pas dessiné. */
  playerPosition(index: 0 | 1): { readonly x: number; readonly y: number } | null;
}

interface Burst {
  active: boolean;
  feedback: ResolvedFeedback;
  target: string | null;
  player: 0 | 1;
  seed: number;
  /** Secondes depuis le coup; le départ se fixe à la première image (`placed`). */
  age: number;
  placed: boolean;
  origin: { x: number; z: number; floor: number };
}

interface Reaction {
  active: boolean;
  target: string;
  age: number;
  seconds: number;
  feedback: ResolvedFeedback;
  /** Joueur qui a porté le coup; `aimed`: la direction est fixée (à la première image où l'objet paraît). */
  player: 0 | 1;
  aimed: boolean;
  /** Penche vers (dx, dz): à l'opposé du joueur, normé. */
  dx: number;
  dz: number;
  /** Objet déplacé et sa pose de repos, rendue à la fin ou s'il est refait. */
  object: Object3D | null;
  readonly restQ: Quaternion;
  restY: number;
}

const VERTEX = /* glsl */ `
in vec4 aCenter;
in vec4 aTint;
in vec2 aShape;
out vec2 vCorner;
out vec4 vTint;
flat out int vShape;
void main() {
  vCorner = position.xy * 2.0;
  vTint = aTint;
  vShape = int(aShape.x + 0.5);
  float c = cos(aShape.y);
  float s = sin(aShape.y);
  vec2 corner = mat2(c, s, -s, c) * position.xy * aCenter.w;
  vec4 view = modelViewMatrix * vec4(aCenter.xyz, 1.0);
  view.xy += corner;
  gl_Position = aTint.a > 0.001 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
#ifdef INK
layout(location = 1) out highp vec4 gAux;
#endif
in vec2 vCorner;
in vec4 vTint;
flat in int vShape;
uniform vec3 uInk;
uniform float uRim;
void main() {
  vec2 p = vCorner;
  float edge;
  if (vShape == 0) {
    // Feuille: deux disques qui se croisent, une amande en long.
    edge = min(1.0 - length(p - vec2(0.45, 0.0)), 1.0 - length(p + vec2(0.45, 0.0))) * 1.8;
  } else if (vShape == 1) {
    // Copeau: une lamelle.
    edge = min(1.0 - abs(p.x), (0.42 - abs(p.y)) * 2.4);
  } else if (vShape == 2) {
    // Motte: un disque cabossé.
    float a = atan(p.y, p.x);
    edge = 0.88 + 0.07 * sin(a * 3.0 + 1.7) + 0.04 * sin(a * 2.0) - length(p);
  } else {
    // Goutte: un disque.
    edge = 1.0 - length(p);
  }
  if (edge < 0.0) discard;
  vec3 color = edge < uRim ? uInk : vTint.rgb;
  gColor = vec4(color, vTint.a);
#ifdef INK
  gAux = vec4(0.0);
#endif
}
`;

const parsedColors = new Map<string, number>();

function rgb(hex: string, out: Float32Array, at: number): void {
  // Valeurs de la fiche telles quelles, comme la poussière de pose (`deco/pose-fx.ts`). Chaque
  // couleur n'est lue qu'une fois (cache) pour ne rien allouer par particule et par image.
  let value = parsedColors.get(hex);
  if (value === undefined) {
    value = Number.parseInt(hex.slice(1), 16);
    parsedColors.set(hex, value);
  }
  out[at] = ((value >> 16) & 255) / 255;
  out[at + 1] = ((value >> 8) & 255) / 255;
  out[at + 2] = (value & 255) / 255;
}

export class GestureFeedbackLayer {
  private mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  private center: InstancedBufferAttribute | null = null;
  private tint: InstancedBufferAttribute | null = null;
  private shape: InstancedBufferAttribute | null = null;
  private readonly bursts: Burst[] = [];
  private readonly reactions: Reaction[] = [];
  private enabled = true;
  /** Images où le lot reste affiché vide après sa création: le programme se compile au chargement. */
  private warm = 0;
  private world: ReadonlyWorld | null = null;
  private readonly unsubscribe: () => void;
  private readonly pose: ParticlePose = { x: 0, y: 0, z: 0, size: 0, alpha: 0, spin: 0, color: 0 };
  private readonly lean: ReactionPose = { tilt: 0, dip: 0 };
  private readonly axis = new Vector3();
  private readonly turn = new Quaternion();
  private readonly palette = new Float32Array(3);

  constructor(
    private readonly view: {
      readonly content: Content;
      onEvent(listener: (event: GameEvent) => void): () => void;
    },
    private readonly root: Object3D,
    private readonly ink: boolean,
    private readonly settings: GestureFxSettings = GESTURE_FX,
  ) {
    for (let i = 0; i < settings.maxBursts; i += 1)
      this.bursts.push({
        active: false,
        feedback: { moment: 'done', reaction: null, particles: null },
        target: null,
        player: 0,
        seed: 0,
        age: 0,
        placed: false,
        origin: { x: 0, z: 0, floor: 0 },
      });
    for (let i = 0; i < settings.maxReactions; i += 1)
      this.reactions.push({
        active: false,
        target: '',
        age: 0,
        seconds: 0,
        feedback: { moment: 'done', reaction: null, particles: null },
        player: 0,
        aimed: false,
        dx: 1,
        dz: 0,
        object: null,
        restQ: new Quaternion(),
        restY: 0,
      });
    this.unsubscribe = view.onEvent((event) => {
      this.observe(event);
    });
  }

  /** Option graphique des effets (et animations réduites): coupé, tout revient au repos. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stopAll();
  }

  /** Gerbes vivantes et objets qui réagissent (tests, panneau de mesure). */
  stats(): { bursts: number; reactions: number; quads: number; drawn: boolean } {
    return {
      bursts: this.bursts.filter((b) => b.active).length,
      reactions: this.reactions.filter((r) => r.active).length,
      quads: this.mesh?.geometry.instanceCount ?? 0,
      drawn: this.mesh?.visible === true,
    };
  }

  /** Le maillage du lot, `null` hors d'un lieu (tests). */
  batch(): Mesh | null {
    return this.mesh;
  }

  private observe(event: GameEvent): void {
    if (!this.enabled || this.world === null) return;
    if (event.type !== 'gesture_done' && event.type !== 'gesture_started') return;
    const world = this.world;
    const placeId = world.common.place;
    const map = this.view.content.places[placeId]?.map;
    const state = world.places[placeId];
    const place =
      map === undefined || state === undefined
        ? null
        : { objects: map.objects, placed: state.placed };
    const feedback = feedbackFor(
      this.view.content,
      place,
      event.clip,
      event.target,
      seasonOf(this.view.content.settings.clock, world.common.day),
    );
    const moment = event.type === 'gesture_done' ? 'done' : 'start';
    if (feedback?.moment !== moment) return;
    const seed = hashText(`${event.clip}|${event.target ?? ''}|${String(event.player)}`);
    if (feedback.particles !== null) {
      const slot =
        this.bursts.find((b) => !b.active) ??
        this.bursts.reduce((oldest, b) => (b.age > oldest.age ? b : oldest));
      slot.active = true;
      slot.feedback = feedback;
      slot.target = event.target;
      slot.player = event.player;
      slot.seed = seed;
      slot.age = 0;
      slot.placed = false;
    }
    if (feedback.reaction !== null && event.target !== null)
      this.react(event.target, event.player, feedback);
  }

  private react(target: string, player: 0 | 1, feedback: ResolvedFeedback): void {
    const reaction = feedback.reaction;
    if (reaction === null) return;
    // Deux coups sur le même objet (à deux sur le même arbre): la réaction repart, l'objet garde
    // sa pose de repos.
    let slot = this.reactions.find((r) => r.active && r.target === target);
    if (slot === undefined) {
      slot =
        this.reactions.find((r) => !r.active) ??
        this.reactions.reduce((oldest, r) => (r.age > oldest.age ? r : oldest));
      this.rest(slot);
      slot.object = null;
    }
    slot.active = true;
    slot.target = target;
    slot.age = 0;
    slot.seconds = reaction.seconds;
    slot.feedback = feedback;
    slot.player = player;
    slot.aimed = false;
  }

  /** Rend à l'objet sa pose de repos. */
  private rest(slot: Reaction): void {
    const object = slot.object;
    if (object === null) return;
    object.quaternion.copy(slot.restQ);
    object.position.y = slot.restY;
  }

  private stopAll(): void {
    for (const r of this.reactions) {
      if (r.active) this.rest(r);
      r.active = false;
      r.object = null;
    }
    for (const b of this.bursts) b.active = false;
    if (this.mesh !== null) this.mesh.visible = false;
  }

  private build(): void {
    const max = this.settings.maxParticles;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
        3,
      ),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.center = new InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    this.tint = new InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    this.shape = new InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(
      DynamicDrawUsage,
    );
    geometry.setAttribute('aCenter', this.center);
    geometry.setAttribute('aTint', this.tint);
    geometry.setAttribute('aShape', this.shape);
    geometry.instanceCount = 0;
    rgb(this.settings.inkColor, this.palette, 0);
    const material = new ShaderMaterial({
      uniforms: {
        uInk: { value: new Vector3(this.palette[0], this.palette[1], this.palette[2]) },
        uRim: { value: this.settings.rim },
      },
      defines: this.ink ? { INK: 1 } : {},
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: false,
      depthWrite: false,
      // Mêlé à l'image sans toucher à celle du contour (sortie auxiliaire à opacité nulle): le
      // liseré d'encre est dessiné dans la particule elle-même.
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = 'retour-des-gestes';
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = this.settings.renderOrder;
    mesh.matrixAutoUpdate = false;
    this.mesh = mesh;
    this.warm = 1;
    mesh.visible = true;
    this.root.add(mesh);
  }

  /**
   * Une image: avance les réactions et les gerbes. `world`: l'état affiché; `stage`: la scène du
   * lieu (`null` hors d'un lieu: rien ne se dessine).
   */
  update(dt: number, world: ReadonlyWorld | null, stage: GestureStage | null): void {
    this.world = world;
    if (stage === null) return;
    if (this.mesh === null) this.build();
    const step = Math.max(0, dt);
    for (const r of this.reactions) if (r.active) this.advanceReaction(r, step, world, stage);
    this.drawBursts(step, world, stage);
  }

  private advanceReaction(
    r: Reaction,
    dt: number,
    world: ReadonlyWorld | null,
    stage: GestureStage,
  ): void {
    const reaction = r.feedback.reaction;
    const object = stage.objectOf(r.target);
    if (object !== r.object) {
      // Objet refait (souche après le dernier coup): l'ancien retrouve sa pose, le nouveau est au repos.
      this.rest(r);
      r.object = object;
      if (object !== null) {
        r.restQ.copy(object.quaternion);
        r.restY = object.position.y;
      }
    }
    if (object !== null && !r.aimed) {
      // Penche à l'opposé du joueur qui a porté le coup; collé à l'objet, dans le sens de son regard.
      r.aimed = true;
      const player = stage.playerPosition(r.player);
      let dx = player === null ? 0 : object.position.x - player.x;
      let dz = player === null ? 0 : object.position.z - player.y;
      if (Math.hypot(dx, dz) < 1e-3) {
        const facing = world?.players[r.player].body.facing ?? 0;
        dx = Math.cos(facing);
        dz = Math.sin(facing);
      }
      const length = Math.hypot(dx, dz);
      r.dx = dx / length;
      r.dz = dz / length;
    }
    r.age += dt;
    if (reaction === null || r.age >= r.seconds || object === null) {
      this.rest(r);
      r.active = false;
      r.object = null;
      return;
    }
    reactionAt(reaction, r.age, this.lean);
    // Axe horizontal perpendiculaire à la direction: un angle positif penche le haut vers (dx, dz).
    this.axis.set(r.dz, 0, -r.dx);
    this.turn.setFromAxisAngle(this.axis, this.lean.tilt);
    object.quaternion.copy(this.turn).multiply(r.restQ);
    object.position.y = r.restY - this.lean.dip;
  }

  private placeBurst(b: Burst, world: ReadonlyWorld | null, stage: GestureStage): boolean {
    const particles = b.feedback.particles;
    if (particles === null) return false;
    const object = b.target === null ? null : stage.objectOf(b.target);
    // Ce qui est dans une autre pièce que celle affichée ne jette rien.
    if (object !== null && !object.visible) return false;
    const origin = b.origin;
    if (particles.from === 'target' && object !== null) {
      origin.x = object.position.x;
      origin.z = object.position.z;
      // Pose de repos si l'objet réagit déjà (il s'enfonce): le pied de la gerbe ne bouge pas.
      const reacting = this.reactions.find((r) => r.active && r.object === object);
      origin.floor = reacting?.restY ?? object.position.y;
      return true;
    }
    const at = stage.playerPosition(b.player);
    const body = world?.players[b.player].body;
    if (at === null || body === undefined) {
      if (object === null) return false;
      origin.x = object.position.x;
      origin.z = object.position.z;
      origin.floor = object.position.y;
      return true;
    }
    const ahead = particles.from === 'player' ? particles.ahead : this.settings.fallbackAhead;
    origin.x = at.x + Math.cos(body.facing) * ahead;
    origin.z = at.y + Math.sin(body.facing) * ahead;
    origin.floor = stage.groundAt(origin.x, origin.z);
    return true;
  }

  private drawBursts(dt: number, world: ReadonlyWorld | null, stage: GestureStage): void {
    const mesh = this.mesh;
    const center = this.center;
    const tint = this.tint;
    const shape = this.shape;
    if (mesh === null || center === null || tint === null || shape === null) return;
    const max = this.settings.maxParticles;
    let n = 0;
    for (const b of this.bursts) {
      if (!b.active) continue;
      const particles = b.feedback.particles;
      if (particles === null) {
        b.active = false;
        continue;
      }
      if (!b.placed) {
        if (!this.placeBurst(b, world, stage)) {
          b.active = false;
          continue;
        }
        b.placed = true;
      } else b.age += dt;
      if (b.age >= particles.seconds) {
        b.active = false;
        continue;
      }
      const origin: BurstOrigin = b.origin;
      const kind = PARTICLE_SHAPES.indexOf(particles.shape);
      for (let i = 0; i < particles.count && n < max; i += 1) {
        const p = particleAt(particles, b.seed, i, b.age, origin, this.pose, this.settings);
        center.array[n * 4] = p.x;
        center.array[n * 4 + 1] = p.y;
        center.array[n * 4 + 2] = p.z;
        center.array[n * 4 + 3] = p.size;
        rgb(particles.colors[p.color] ?? this.settings.inkColor, tint.array as Float32Array, n * 4);
        tint.array[n * 4 + 3] = p.alpha;
        shape.array[n * 2] = kind;
        shape.array[n * 2 + 1] = p.spin;
        n += 1;
      }
    }
    mesh.geometry.instanceCount = n;
    if (n > 0) {
      center.needsUpdate = true;
      tint.needsUpdate = true;
      shape.needsUpdate = true;
      center.clearUpdateRanges();
      center.addUpdateRange(0, n * 4);
      tint.clearUpdateRanges();
      tint.addUpdateRange(0, n * 4);
      shape.clearUpdateRanges();
      shape.addUpdateRange(0, n * 2);
    }
    // Rien à dessiner: le lot est caché (hors de l'image de chauffe qui suit sa création).
    mesh.visible = n > 0 || this.warm > 0;
    if (this.warm > 0) this.warm -= 1;
  }

  /** Sortie du lieu: les objets reprennent leur pose, le lot et sa matière sont libérés. */
  release(): void {
    this.stopAll();
    const mesh = this.mesh;
    if (mesh === null) return;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.mesh = null;
    this.center = null;
    this.tint = null;
    this.shape = null;
  }

  dispose(): void {
    this.unsubscribe();
    this.release();
  }
}
