/**
 * Transition courte quand un verrou change d'état (`verrous.ts`): l'obstacle s'affaisse et
 * disparaît, ses restes montent du sol. L'état lui-même change d'un coup dans la scène du lieu
 * (`PlaceScene.setStates`, le même chez les deux joueurs): on garde seulement, le temps de la
 * transition, une copie de ce qui part (géométries et matériaux partagés avec la source, rien à
 * libérer), et l'on fait monter ce qui arrive. À l'entrée dans un lieu, rien ne s'anime.
 */
import type { Object3D } from 'three';
import type { PlaceContent } from '../../donnees/charger';
import { isLockDefOpen, locksOf, type PlaceLook } from '../../simulation/lieux/verrous';
import type { PlaceScene } from './lieu';
import { LOCK_LOOK } from './reglages-verrous';
import { lockSwap } from './verrous';

interface Moving {
  readonly object: Object3D;
  readonly baseY: number;
  readonly scaleY: number;
  t: number;
}

/** Douceur d'entrée et de sortie (0 à 1). */
function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

export class LockTransitions {
  private scene: PlaceScene | null = null;
  private readonly known = new Map<string, boolean>();
  private readonly leaving: Moving[] = [];
  private readonly arriving: Moving[] = [];
  private pending: string[] = [];

  constructor(
    /** Mouvements réduits (réglage d'accessibilité): l'état change d'un coup, sans transition. */
    private readonly instant = false,
  ) {}

  /** Avant `setStates`: repère les verrous qui changent et copie ce qui va disparaître. */
  before(scene: PlaceScene, look: PlaceLook, place: PlaceContent): void {
    if (scene !== this.scene) {
      // Nouveau lieu (ou lieu refait): ses copies sont parties avec l'ancienne scène.
      this.scene = scene;
      this.known.clear();
      this.leaving.length = 0;
      this.arriving.length = 0;
    }
    this.pending = [];
    for (const [id, lock] of locksOf(place)) {
      const open = isLockDefOpen(look, lock);
      const was = this.known.get(id);
      this.known.set(id, open);
      if (was === undefined || was === open || this.instant) continue;
      const { leaving, arriving } = lockSwap(lock, open);
      for (const volume of leaving) {
        const shown = scene.objectOf(volume);
        if (shown?.visible !== true) continue;
        this.finish(shown);
        const copy = shown.clone();
        copy.name = `${volume}-depart`;
        shown.parent?.add(copy);
        this.leaving.push({ object: copy, baseY: copy.position.y, scaleY: copy.scale.y, t: 0 });
      }
      this.pending.push(...arriving);
    }
  }

  /** Après `setStates`: ce qui vient d'arriver part de rien et monte. */
  after(scene: PlaceScene): void {
    for (const volume of this.pending) {
      const object = scene.objectOf(volume);
      if (object === null) continue;
      this.finish(object);
      const moving = { object, baseY: object.position.y, scaleY: object.scale.y, t: 0 };
      this.arriving.push(moving);
      this.apply(moving, false);
    }
    this.pending = [];
  }

  /** Avance les transitions de `dt` secondes. */
  update(dt: number): void {
    if (this.leaving.length === 0 && this.arriving.length === 0) return;
    const step = dt / LOCK_LOOK.transition.seconds;
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const moving = this.leaving[i];
      if (moving === undefined) continue;
      moving.t = Math.min(1, moving.t + step);
      this.apply(moving, true);
      if (moving.t >= 1) {
        moving.object.removeFromParent();
        this.leaving.splice(i, 1);
      }
    }
    for (let i = this.arriving.length - 1; i >= 0; i--) {
      const moving = this.arriving[i];
      if (moving === undefined) continue;
      moving.t = Math.min(1, moving.t + step);
      this.apply(moving, false);
      if (moving.t >= 1) this.arriving.splice(i, 1);
    }
  }

  /** Transitions en cours (contrôle). */
  get active(): number {
    return this.leaving.length + this.arriving.length;
  }

  /** Termine (t = 1) la montée en cours de cet objet: la pose de repos relue ensuite est la vraie. */
  private finish(object: Object3D): void {
    for (let i = this.arriving.length - 1; i >= 0; i--) {
      const moving = this.arriving[i];
      if (moving?.object !== object) continue;
      moving.t = 1;
      this.apply(moving, false);
      this.arriving.splice(i, 1);
    }
  }

  private apply(moving: Moving, out: boolean): void {
    const k = out ? 1 - ease(moving.t) : ease(moving.t);
    // Écrasé vers le sol (jamais à zéro: une échelle nulle fausse les normales) et enfoncé.
    moving.object.scale.y = moving.scaleY * Math.max(0.02, k);
    moving.object.position.y = moving.baseY - (1 - k) * LOCK_LOOK.transition.sink;
  }
}
