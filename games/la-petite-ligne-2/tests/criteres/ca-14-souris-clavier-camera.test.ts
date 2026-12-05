// CA-14: aucun clic dans le monde ne déplace le personnage; la caméra tourne de façon continue sur
// 360 degrés; hors mode déco, tout le jeu se joue sans souris (zoom aux flèches compris) et
// aucune action n'utilise la touche Alt. Partie qui se vérifie sans navigateur (la matrice du
// 5 décembre listait ces quatre manques).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifest from '../../duo-game.json';
import type { GameAction } from '../../src/actions';
import { createControls, worldMove } from '../../src/entrees/commandes';
import { CameraRig, screenToWorld, type CameraInput } from '../../src/rendu/camera';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import type { GameView } from '../../src/session';

const DT = 1 / 60;
const BOUNDS = { width: 60, height: 60 };
const still = { x: 30, y: 30, speed: 0, facing: 0 };

interface Pointer {
  left: boolean;
  right: boolean;
  middle: boolean;
  movementX: number;
  wheel: number;
}

function harness(withCamera: boolean) {
  const down = new Set<string>();
  const sent: string[] = [];
  const pushed: CameraInput[] = [];
  const pointer: Pointer = { left: false, right: false, middle: false, movementX: 0, wheel: 0 };
  const view = {
    world: () => null,
    localIndex: () => null,
    send: (intent: { type: string }) => sent.push(intent.type),
  } as unknown as GameView;
  const controls = createControls({
    input: {
      isDown: (action: GameAction) => down.has(action),
      wasPressed: (action: GameAction) => down.has(action),
      pointer,
    } as never,
    view,
    cameraYaw: () => 0,
    camera: withCamera
      ? {
          pushCameraInput: (input) => pushed.push({ ...input }),
          moveToWorld: (right, up) => screenToWorld(0, right, up),
        }
      : null,
    captured: () => false,
    now: () => 0,
    tuning: { actReleaseGuardMs: 0 },
  });
  return { controls, down, sent, pushed, pointer };
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(ts|html)$/.test(name)) out.push(path);
  }
  return out;
}

describe('CA-14: souris, caméra et clavier', () => {
  it('aucune action du manifeste n’utilise Alt, et le code ne lit jamais la touche Alt', () => {
    const keys = manifest.actions.flatMap((a) => a.keys);
    expect(keys.length).toBeGreaterThan(20);
    expect(keys.filter((k) => /alt/i.test(k))).toEqual([]);
    const root = fileURLToPath(new URL('../../src/', import.meta.url));
    const users = sourceFiles(root).filter((file) =>
      /altKey|AltLeft|AltRight|['"]Alt['"]/.test(readFileSync(file, 'utf8')),
    );
    expect(users).toEqual([]);
  });

  it('tout se joue au clavier: seules les actions de souris pure (glissé, clic de menu) n’ont pas de touche', () => {
    const mouseOnly = manifest.actions.filter((a) => a.keys.length === 0).map((a) => a.id);
    // `camera-drag` double Q et E; `click` choisit dans les menus et le mode déco (exception du critère).
    expect(mouseOnly.sort()).toEqual(['camera-drag', 'click']);
  });

  it('le zoom se fait aux flèches haut et bas, la rotation aux touches Q et E', () => {
    const keysOf = (id: string): readonly string[] =>
      manifest.actions.find((a) => a.id === id)?.keys ?? [];
    expect(keysOf('zoom-in')).toContain('ArrowUp');
    expect(keysOf('zoom-out')).toContain('ArrowDown');
    expect(keysOf('camera-left')).toEqual(['KeyQ']);
    expect(keysOf('camera-right')).toEqual(['KeyE']);
    const rig = new CameraRig();
    rig.update(DT, {}, still, BOUNDS);
    const before = rig.pose().width;
    for (let i = 0; i < 60; i += 1) rig.update(DT, { zoom: 1 }, still, BOUNDS);
    expect(rig.pose().width).toBeLessThan(before);
    for (let i = 0; i < 120; i += 1) rig.update(DT, { zoom: -1 }, still, BOUNDS);
    expect(rig.pose().width).toBeGreaterThan(before);
  });

  it('un clic dans le monde (gauche, milieu, action « click ») ne déplace pas, ne court pas, n’agit pas', () => {
    for (const camera of [false, true]) {
      const t = harness(camera);
      t.pointer.left = true;
      t.pointer.middle = true;
      t.pointer.movementX = 80;
      t.down.add('click');
      const input = t.controls.step();
      expect(input.moveX).toBe(0);
      expect(input.moveY).toBe(0);
      expect(input.run).toBe(false);
      expect(input.act).toBe(false);
      expect(t.sent).toEqual([]);
    }
  });

  it('témoin: la même harnais déplace bien au clavier, et le glissé de caméra ne part qu’au bouton droit', () => {
    const t = harness(true);
    t.down.add('up');
    expect(Math.hypot(t.controls.step().moveX, t.controls.step().moveY)).toBeCloseTo(1, 5);
    t.down.clear();
    t.pointer.left = true;
    t.pointer.movementX = 50;
    t.controls.step();
    expect(t.pushed.at(-1)?.dragPixels).toBe(0);
    t.pointer.left = false;
    t.pointer.right = true;
    t.controls.step();
    expect(t.pushed.at(-1)?.dragPixels).toBe(50);
  });

  it('la caméra fait le tour complet dans les deux sens, aux touches comme au glissé', () => {
    const TAU = Math.PI * 2;
    for (const turn of [1, -1]) {
      const rig = new CameraRig();
      const octants = new Set<number>();
      let last = rig.yawAngle();
      let total = 0;
      for (let i = 0; i < 60 * 8; i += 1) {
        rig.update(DT, { turn }, still, BOUNDS);
        const yaw = rig.yawAngle();
        let delta = yaw - last;
        if (delta > Math.PI) delta -= TAU;
        if (delta < -Math.PI) delta += TAU;
        total += delta;
        last = yaw;
        octants.add(Math.floor((yaw * 8) / TAU));
      }
      expect(octants.size).toBe(8);
      expect(Math.abs(total)).toBeGreaterThan(TAU);
      expect(Math.sign(total)).toBe(turn);
    }
    // Au glissé: un tour complet tient en moins de 1100 points de pointeur (0,35 degré par point).
    const drag = new CameraRig();
    const start = drag.yawAngle();
    const perPixel = RENDER_SETTINGS.camera.dragDegPerPixel;
    const pixels = Math.ceil(360 / perPixel);
    expect(pixels).toBeLessThan(1100);
    drag.update(DT, { dragPixels: pixels }, still, BOUNDS);
    const off = Math.abs(drag.yawAngle() - start);
    expect(Math.min(off, TAU - off)).toBeLessThan(0.02);
  });

  it('à tout angle de caméra, avancer va vers le haut de l’écran: le déplacement tourne avec la vue', () => {
    const out = { moveX: 0, moveY: 0 };
    for (let deg = 0; deg < 360; deg += 15) {
      const yaw = (deg * Math.PI) / 180;
      worldMove(1, 0, yaw, out);
      expect(Math.hypot(out.moveX, out.moveY)).toBeCloseTo(1, 6);
      // Le haut de l'écran regarde (sin yaw, -cos yaw) dans le repère de la carte (nord à yaw 0).
      expect(out.moveX).toBeCloseTo(Math.sin(yaw), 6);
      expect(out.moveY).toBeCloseTo(-Math.cos(yaw), 6);
    }
  });
});
