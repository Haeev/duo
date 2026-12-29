// La caméra suggérée par une scène (temps `camera`): la vue y glisse, y reste, et revient au
// joueur à la fin ou dès qu'il marche. Elle ne montre jamais une tuile que la machine n'a pas
// construite (l'anneau suit le joueur). Audit du 28 décembre 2026, C04; revue du lot A, AR07 à AR12.
import { afterEach, describe, expect, it } from 'vitest';
import { CameraRig, type CameraTarget } from '../src/rendu/camera';
import { focusFor, suggestFocus } from '../src/rendu/regard';
import { TileRing } from '../src/rendu/lieu/tuiles';
import { TILE_SIZE } from '../src/donnees/carte';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneView } from '../src/simulation/scenes/lecture';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  open,
  playThrough,
  quietAubrune,
  sceneNow,
} from './aides-scenes';

const BOUNDS = { width: 384, height: 224 };
const PLAYER: CameraTarget = { x: 182, y: 102, speed: 0, facing: 0 };
const PLATFORM = { x: 204, y: 102 };

function run(rig: CameraRig, seconds: number, target: CameraTarget = PLAYER): number {
  let step = 0;
  let before = rig.pose().x;
  for (let t = 0; t < seconds; t += 1 / 60) {
    rig.update(1 / 60, {}, target, BOUNDS);
    step = Math.max(step, Math.abs(rig.pose().x - before));
    before = rig.pose().x;
  }
  return step;
}

afterEach(() => {
  suggestFocus(null);
});

describe('regard d’une scène', () => {
  it('la vue glisse jusqu’au point, sans saut, puis revient au joueur', () => {
    const rig = new CameraRig();
    run(rig, 0.5);
    suggestFocus({ ...PLATFORM, key: 1 });
    expect(run(rig, 3), 'pas de saut (m par image)').toBeLessThan(1);
    expect(rig.pose().x).toBeCloseTo(PLATFORM.x, 0);
    suggestFocus(null);
    run(rig, 3);
    expect(rig.pose().x).toBeCloseTo(PLAYER.x, 0);
  });

  it('qui a marché garde sa vue à l’arrêt, jusqu’au prochain temps `camera` (AR09)', () => {
    const rig = new CameraRig();
    suggestFocus({ ...PLATFORM, key: 1 });
    run(rig, 1);
    run(rig, 1, { ...PLAYER, speed: 2 });
    // Un habitant filmé bouge: le point change, le regard est le même.
    suggestFocus({ x: PLATFORM.x + 1, y: PLATFORM.y, key: 1 });
    run(rig, 3);
    expect(rig.pose().x).toBeCloseTo(PLAYER.x, 0);
    suggestFocus({ ...PLATFORM, key: 2 });
    run(rig, 3);
    expect(rig.pose().x).toBeCloseTo(PLATFORM.x, 0);
  });

  it('le regard ne sort jamais des tuiles que l’anneau tient autour du joueur (AR07)', () => {
    const map = { width: 384, height: 224 };
    for (const viewRadius of [6, 11.2, 17.5])
      for (let px = 20; px < 370; px += 7)
        for (const away of [-45, -27, -15, 15, 27, 45]) {
          const player = { x: px, y: 97.5, speed: 0 };
          const ring = new TileRing(map);
          ring.update(player.x, player.y, viewRadius);
          suggestFocus({ x: px + away, y: 97.5, key: px * 100 + away });
          const at = focusFor(player, viewRadius);
          if (at === null) continue;
          for (const dx of [-viewRadius, 0, viewRadius])
            for (const dy of [-viewRadius, 0, viewRadius]) {
              if (dx !== 0 && dy !== 0) continue;
              const x = at.x + dx;
              if (x < 0 || x >= map.width) continue;
              const tile =
                Math.floor((at.y + dy) / TILE_SIZE) * (map.width / TILE_SIZE) +
                Math.floor(x / TILE_SIZE);
              expect(ring.has(tile), `joueur ${String(px)}, regard ${String(px + away)}`).toBe(
                true,
              );
            }
        }
  });

  it('de la barrière, on voit bien le quai: ces tuiles-là sont tenues', () => {
    suggestFocus({ ...PLATFORM, key: 9 });
    expect(focusFor(PLAYER, 11.2)).toMatchObject(PLATFORM);
  });
});

describe('temps `camera` d’une scène (AR10, AR12)', () => {
  const content = aubruneContent();

  it('les deux joueurs reçoivent le point pendant sa durée, puis plus rien', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'pg0');
    queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
    wait(sim, 0.1);
    const mast = content.places[AUBRUNE]?.map.landmarks?.semaphore ?? { x: 0, y: 0 };
    for (const p of [0, 1] as const) {
      const camera = sceneView(sim.world, content, p)?.camera ?? { x: 0, y: 0 };
      // Le mât fait dix mètres: l'image se centre derrière son pied, en gardant son axe au milieu.
      expect(Math.abs(camera.x - mast.x + (camera.y - mast.y)) / Math.SQRT2).toBeLessThan(2);
      expect((camera.x - mast.x - (camera.y - mast.y)) / Math.SQRT2).toBeGreaterThan(3);
    }
    wait(sim, 5);
    for (const p of [0, 1] as const)
      expect(sceneView(sim.world, content, p)?.camera ?? null).toBeNull();
  });

  it('le wagon oublié est au milieu de l’image (AR08)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'wagon-vue');
    queueScene(contextOf(sim), 'le-wagon-oublie', 0, HOOKS);
    wait(sim, 0.1);
    const wagon = content.places[AUBRUNE]?.map.objects.find((o) => o.id === 'wagon-oublie');
    const camera = sceneView(sim.world, content, 0)?.camera;
    expect(camera).toMatchObject({ x: 69.5, y: 96.5 });
    expect(Math.hypot(69.5 - (wagon?.x ?? 0), 96.5 - (wagon?.y ?? 0))).toBeLessThan(3.5);
  });

  it('le final: la vue tient le quai et le Contrôleur tant qu’on lit, sans aller-retour', () => {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 7 });
    let lost = 0;
    playThrough(sim, 'l-autorail-creme', {
      lineSeconds: 15,
      visit: () => {
        if (sceneNow(sim) !== null && sceneView(sim.world, content, 0)?.camera === null) lost += 1;
      },
    });
    expect(lost).toBe(0);
    expect(sceneView(sim.world, content, 0)).toBeNull();
  });
});

describe('ce que la scène montre', () => {
  it.each(['la-maison-en-ruine', 'le-semaphore-manchot', 'le-wagon-oublie'])(
    '%s montre un lieu: aucun sujet à dégager',
    (scene) => {
      const content = aubruneContent();
      const sim = quietAubrune(content, 703, 3);
      const def = content.places[AUBRUNE]?.scenes[scene];
      expect(def?.beats.some((b) => b.do === 'camera' && 'point' in b.focus)).toBe(true);
      queueScene(contextOf(sim), scene, 0, HOOKS);
      let shown = 0;
      for (let i = 0; i < 40; i++) {
        wait(sim, 0.1);
        const camera = sceneView(sim.world, content, 0)?.camera ?? null;
        if (camera === null) continue;
        shown += 1;
        expect(camera.person).toBeNull();
      }
      expect(shown).toBeGreaterThan(0);
    },
  );
});
