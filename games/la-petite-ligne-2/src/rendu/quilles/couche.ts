/**
 * Les quilles à l'écran: neuf quilles, la boule et le fanion de la quille annoncée, posés sur la
 * planche de chaque jeu de café du lieu (fiches `jeux/`). Tout se lit dans la table de la partie
 * (`simulation/quilles/table.ts`): la boule suit le chemin calculé par le modèle, chaque quille
 * tombe en tournant autour de son pied (0,35 s, petit rebond) selon le résultat de l'hôte, branle
 * si elle a été touchée sans tomber, puis le relevoir les redresse. Aucune allocation par image.
 *
 * Modèles: ceux de la fiche (`quille-cheminot`, `quille-chef-de-gare`, `boule-de-buis`), livrés
 * par l'artiste quand ils existent, sinon les formes construites en code (`formes.ts`).
 */
import {
  type BufferGeometry,
  type Material,
  Group,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { PlaceContent } from '../../donnees/charger';
import type { CafeGameDef } from '../../donnees/schemas/jeu-de-cafe';
import { laneToWorld } from '../../simulation/quilles/index';
import { showSeconds, type SkittlesTable } from '../../simulation/quilles/table';
import { SKITTLES } from '../../simulation/quilles/reglages';
import type { Roll } from '../../simulation/quilles/modele';
import { inkifyModel, inkTag } from '../encre/conversion';
import { LAYER } from '../encre/couches';
import { isMesh } from '../fondu';
import { ResourceTracker } from '../ressources';
import type { ModelSource } from '../lieu/lieu';
import { ballGeometry, flagGeometry, pinGeometry, SKITTLES_LOOK } from './formes';

/** Réglages de l'animation (s, rad). */
export const SKITTLES_MOTION = {
  fallSeconds: 0.35,
  /** Une quille couchée penche de ce plus que l'horizontale vers le sol (elle repose sur la boule de tête). */
  lieAngle: 1.45,
  bounce: 0.12,
  chainDelay: 0.06,
  wobbleSeconds: 0.5,
  wobbleAngle: 0.12,
  wobbleHertz: 7,
  /** Saut au joint: hauteur (m) et durée (s), puis la boule file de côté dans l'herbe. */
  jumpHeight: 0.35,
  jumpSeconds: 0.6,
  jumpSide: 0.9,
  /** Rigole: la boule descend de quelques centimètres. */
  gutterDrop: 0.04,
} as const;

interface LaneView {
  readonly game: CafeGameDef;
  readonly root: Group;
  readonly pins: Object3D[];
  readonly ball: Object3D;
  readonly flag: Object3D;
  readonly base: number;
  /** Temps de la boule à la dernière image: elle tourne de ce qu'elle a avancé, donc pas en pause. */
  rolledTo: number;
  /** Direction du monde (x, y de la carte) d'un pas le long de `u` et de `v`. */
  readonly ux: number;
  readonly uy: number;
  readonly vx: number;
  readonly vy: number;
}

const axis = new Vector3();
const turn = new Quaternion();
const roll = new Quaternion();

/** Avance douce puis petit rebond: 0 à 1 en `fallSeconds`, dépasse puis revient. */
function fallCurve(t: number): number {
  const m = SKITTLES_MOTION;
  if (t <= 0) return 0;
  if (t >= m.fallSeconds * 1.4) return 1;
  if (t < m.fallSeconds) {
    const k = t / m.fallSeconds;
    return k * k;
  }
  const k = (t - m.fallSeconds) / (m.fallSeconds * 0.4);
  return 1 - m.bounce * Math.sin(k * Math.PI);
}

export class SkittlesLayer {
  readonly root = new Group();
  private readonly lanes: LaneView[] = [];
  private readonly tracker = new ResourceTracker();

  constructor(
    place: PlaceContent,
    private readonly models: ModelSource | null,
    private readonly material: Material,
    private readonly inked: boolean,
    heightAt: (x: number, y: number) => number,
  ) {
    this.root.name = 'quilles';
    for (const game of Object.values(place.games)) this.lanes.push(this.build(game, heightAt));
  }

  static wanted(place: PlaceContent): boolean {
    return Object.keys(place.games).length > 0;
  }

  private mesh(model: string | undefined, key: string, make: () => BufferGeometry): Object3D {
    const delivered = model === undefined ? null : (this.models?.instantiate(model, key) ?? null);
    if (delivered !== null) return this.inked ? inkifyModel(delivered, this.material) : delivered;
    const geometry = this.tracker.track(make());
    if (this.inked) inkTag(geometry, { layer: LAYER.plain });
    return new Mesh(geometry, this.material);
  }

  private build(game: CafeGameDef, heightAt: (x: number, y: number) => number): LaneView {
    const root = new Group();
    root.name = `quilles-${game.id}`;
    const o = laneToWorld(game, 0, 0);
    const u1 = laneToWorld(game, 1, 0);
    const v1 = laneToWorld(game, 0, 1);
    const base = heightAt(o.x, o.y) + SKITTLES_LOOK.plankTop;
    // Une forme par modèle de quille, partagée par les quilles du même modèle.
    const shared = new Map<string, BufferGeometry>();
    const pins = game.pins.layout.map((pin, i) => {
      const chief = pin.role === 'chief';
      const object = this.mesh(pin.model, `${game.id}-quille-${pin.id}`, () => {
        const known = shared.get(pin.model);
        if (known !== undefined) return known;
        const made = pinGeometry(game.pins.height, game.pins.radius, chief);
        shared.set(pin.model, made);
        return made;
      });
      object.name = `quille-${String(i)}`;
      root.add(object);
      return object;
    });
    const ball = this.mesh(game.ball.model, `${game.id}-boule`, () =>
      ballGeometry(game.ball.radius),
    );
    ball.name = 'boule';
    const flag = this.mesh(undefined, `${game.id}-fanion`, flagGeometry);
    flag.name = 'fanion';
    root.add(ball, flag);
    root.traverse((child) => {
      if (!isMesh(child)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    this.root.add(root);
    const view: LaneView = {
      game,
      root,
      pins,
      ball,
      flag,
      base,
      rolledTo: 0,
      ux: u1.x - o.x,
      uy: u1.y - o.y,
      vx: v1.x - o.x,
      vy: v1.y - o.y,
    };
    this.rest(view);
    return view;
  }

  /** Point du monde (Three.js: x, z) d'un point de la planche. */
  private place(view: LaneView, object: Object3D, u: number, v: number, lift: number): void {
    const [x0, y0] = view.game.place.origin;
    object.position.set(
      x0 + view.ux * u + view.vx * v,
      view.base + lift,
      y0 + view.uy * u + view.vy * v,
    );
  }

  /** Toutes les quilles debout, la boule sur la ligne, le fanion rangé. */
  private rest(view: LaneView): void {
    view.game.pins.layout.forEach((pin, i) => {
      const object = view.pins[i];
      if (object === undefined) return;
      this.place(view, object, pin.u, pin.v, 0);
      object.quaternion.identity();
    });
    this.place(view, view.ball, 0.12, 0, 0);
    view.ball.quaternion.identity();
    view.ball.visible = true;
    view.rolledTo = 0;
    view.flag.visible = false;
  }

  /** Penche une quille de `angle` vers la direction de la planche (du, dv). */
  private tilt(view: LaneView, object: Object3D, du: number, dv: number, angle: number): void {
    const dx = view.ux * du + view.vx * dv;
    const dz = view.uy * du + view.vy * dv;
    const n = Math.sqrt(dx * dx + dz * dz);
    if (n < 1e-6 || angle === 0) {
      object.quaternion.identity();
      return;
    }
    axis.set(dz / n, 0, -dx / n);
    object.quaternion.setFromAxisAngle(axis, angle);
  }

  update(table: SkittlesTable): void {
    for (const view of this.lanes) {
      const show = table.game?.id === view.game.id ? table.show() : null;
      const model = table.model;
      // Entre deux boules, la table garde la dernière: une fois les quilles relevées, c'est le repos.
      if (show === null || model === null || table.ready()) {
        this.rest(view);
        if (table.game?.id === view.game.id && table.active()) this.flag(view, table.announced());
        continue;
      }
      const m = SKITTLES_MOTION;
      const r = show.roll;
      const t = show.t;
      const end = r.steps * model.dt;
      const resetAt = showSeconds(model, r) - SKITTLES.resetSeconds;
      // Le relevoir: de couchées à debout en `resetSeconds`.
      const reset = t <= resetAt ? 1 : Math.max(0, 1 - (t - resetAt) / SKITTLES.resetSeconds);
      const mask = show.hostMask ?? r.fallenMask;
      view.game.pins.layout.forEach((pin, i) => {
        const object = view.pins[i];
        if (object === undefined) return;
        this.place(view, object, pin.u, pin.v, 0);
        const falls = (mask & (1 << i)) !== 0;
        if (falls) {
          const local = r.fallStep[i] ?? -1;
          // Tombée chez l'hôte mais pas dans le calcul local: elle tombe à la fin du roulement.
          const at = local >= 0 ? local * model.dt + (r.fallDepth[i] ?? 0) * m.chainDelay : end;
          const du = local >= 0 ? (r.fallU[i] ?? 1) : 1;
          const dv = local >= 0 ? (r.fallV[i] ?? 0) : 0;
          this.tilt(view, object, du, dv, m.lieAngle * fallCurve(t - at) * reset);
          return;
        }
        const touch = r.touchStep[i] ?? -1;
        const since = t - touch * model.dt;
        if (touch >= 0 && since >= 0 && since < m.wobbleSeconds) {
          const fade = 1 - since / m.wobbleSeconds;
          const swing = Math.sin(since * m.wobbleHertz * Math.PI * 2) * m.wobbleAngle * fade;
          this.tilt(view, object, 1, 0, swing);
        } else object.quaternion.identity();
      });
      this.ballAt(view, model.dt, r, t, end, Math.max(0, t - view.rolledTo));
      view.rolledTo = t;
      // L'annonce de la boule suivante, dès que sa quille est debout: jamais un fanion en l'air.
      const next = table.announced();
      const down = (mask & (1 << next)) !== 0 && reset > 0;
      this.flag(view, next < 0 || down ? -1 : next);
    }
  }

  private flag(view: LaneView, announced: number): void {
    const pin = view.game.pins.layout[announced];
    if (pin === undefined) {
      view.flag.visible = false;
      return;
    }
    view.flag.visible = true;
    this.place(view, view.flag, pin.u, pin.v + view.game.pins.radius + 0.02, view.game.pins.height);
  }

  private ballAt(
    view: LaneView,
    dt: number,
    r: Roll,
    t: number,
    end: number,
    frameDt: number,
  ): void {
    const m = SKITTLES_MOTION;
    const radius = view.game.ball.radius;
    const ball = view.ball;
    if (t > end + SKITTLES.settleSeconds) {
      ball.visible = false;
      return;
    }
    ball.visible = true;
    const k = Math.min(r.steps, Math.max(0, t / dt));
    const i = Math.floor(k);
    const f = k - i;
    const j = Math.min(r.steps, i + 1);
    const u = (r.path[i * 2] ?? 0) * (1 - f) + (r.path[j * 2] ?? 0) * f;
    const v = (r.path[i * 2 + 1] ?? 0) * (1 - f) + (r.path[j * 2 + 1] ?? 0) * f;
    let lift = 0;
    let side = 0;
    if (r.outcome === 'jump' && t >= end) {
      const s = Math.min(1, (t - end) / m.jumpSeconds);
      lift = m.jumpHeight * 4 * s * (1 - s);
      side = m.jumpSide * s * (v >= 0 ? 1 : -1);
    } else if (r.outcome === 'gutter' && t >= end) lift = -m.gutterDrop;
    this.place(
      view,
      ball,
      u + (r.outcome === 'jump' && t >= end ? (t - end) * 1.2 : 0),
      v + side,
      lift,
    );
    // Elle roule: un tour de son rayon par 2 pi r parcourus, autour de l'axe en travers.
    const du = (r.path[j * 2] ?? 0) - (r.path[i * 2] ?? 0);
    const dv = (r.path[j * 2 + 1] ?? 0) - (r.path[i * 2 + 1] ?? 0);
    const step = Math.sqrt(du * du + dv * dv);
    if (step > 1e-6 && t < end) {
      const dx = view.ux * du + view.vx * dv;
      const dz = view.uy * du + view.vy * dv;
      axis.set(dz / step, 0, -dx / step);
      roll.setFromAxisAngle(axis, ((step / dt) * frameDt) / radius);
      turn.copy(ball.quaternion);
      ball.quaternion.multiplyQuaternions(roll, turn);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.tracker.dispose();
  }
}
