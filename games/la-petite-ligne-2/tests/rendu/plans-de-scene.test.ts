// Ce que chaque plan de scène montre (relecture JX01, JX03): l'objet montré reste plein pendant son
// plan, un regard tenu ou un geste demandé ne suspend rien, et le cadran de la halte se voit
// quels que soient le lacet et le zoom du joueur.
import { afterEach, describe, expect, it } from 'vitest';
import { CameraRig, screenToWorld, towardCamera } from '../../src/rendu/camera';
import { CLOCK_FACES } from '../../src/rendu/lieu/aiguilles';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { suggestFocus } from '../../src/rendu/regard';
import { HOOKS } from '../../src/simulation/quetes/crochets';
import { queueScene } from '../../src/simulation/scenes/lecteur';
import { sceneView } from '../../src/simulation/scenes/lecture';
import { contextOf, wait } from '../aides-l3';
import { AUBRUNE, aubruneContent, both, playThrough, quietAubrune } from '../aides-scenes';

const content = aubruneContent();
const scenes = content.places[AUBRUNE]?.scenes ?? {};
const DEG = Math.PI / 180;

afterEach(() => {
  suggestFocus(null);
});

describe('objet montré', () => {
  it.each([
    ['la-maison-en-ruine', 'maison'],
    ['le-semaphore-manchot', 'semaphore'],
    ['le-wagon-oublie', 'wagon-oublie'],
  ])('%s montre %s, puis plus rien', (scene, shows) => {
    const sim = quietAubrune(content, 703, 3);
    queueScene(contextOf(sim), scene, 0, HOOKS);
    wait(sim, 0.1);
    expect(sceneView(sim.world, content, 0)?.camera?.shows).toBe(shows);
    wait(sim, 6);
    expect(sceneView(sim.world, content, 0)?.camera ?? null).toBeNull();
  });

  it('un regard tenu et un geste demandé ne montrent aucun objet', () => {
    for (const scene of Object.values(scenes))
      for (const beat of scene.beats)
        if (beat.do === 'camera' && beat.seconds === null)
          expect([scene.id, beat.shows]).toEqual([scene.id, undefined]);
    const sim = quietAubrune(content, 703, 3);
    both(sim, 'quai-e');
    let awaited = 0;
    queueScene(contextOf(sim), 'la-pendule-repart', 0, HOOKS);
    playThrough(sim, 'la-pendule-repart', {
      visit: () => {
        const view = sceneView(sim.world, content, 0);
        if (view?.beat.kind !== 'await') return;
        awaited += 1;
        expect(view.camera?.shows ?? null).toBeNull();
      },
    });
    expect(awaited).toBeGreaterThan(0);
  });
});

describe('le cadran de la halte (JX03)', () => {
  const shot = scenes['la-pendule-repart']?.beats.find(
    (b) => b.do === 'camera' && b.shows === 'halte',
  );
  const point = content.places[AUBRUNE]?.map.points['quai-e'];
  if (shot?.do !== 'camera' || point === undefined) throw new Error('plan de la pendule absent');
  const at = { x: point.x + (shot.offset?.x ?? 0), y: point.y + (shot.offset?.y ?? 0) };
  /** Centre du cadran posé, sur la face ouest de la halte (relevé de la relecture JX03). */
  const DIAL = { x: 214.9, y: 4.44, z: 102 };
  const RADIUS = 0.6;
  /** Hauteur du point que vise la caméra (m). */
  const { focusHeight } = gameCameraSettings('encre');
  /** Toutes les places libres d'où le geste d'avant se fait: 4 m autour du bout du quai. */
  const { blocked } = content.places[AUBRUNE]?.map ?? {};
  const MEETING: [number, number][] = [];
  for (let x = point.x - 4; x <= point.x + 4; x += 0.25)
    for (let z = point.y - 4; z <= point.y + 4; z += 0.25)
      if (
        Math.hypot(x - point.x, z - point.y) <= 4 &&
        blocked?.some((b) => x >= b.x && x < b.x + b.w && z >= b.y && z < b.y + b.h) === false
      )
        MEETING.push([x, z]);

  it('est de face et dans l’image pour huit lacets et trois zooms, puis la vue est rendue', () => {
    expect(CLOCK_FACES['aubrune/halte']).toBeDefined();
    expect(MEETING.length).toBeGreaterThan(300);
    for (let yaw = 0; yaw < 360; yaw += 45)
      for (const width of [8, 14, 28]) {
        const rig = new CameraRig(gameCameraSettings('encre'));
        rig.set(yaw, width);
        const target = { x: 212, y: 102, facing: 0, speed: 0 };
        const bounds = { width: 384, height: 224 };
        const run = (seconds: number): void => {
          for (let t = 0; t < seconds; t += 1 / 30) rig.update(1 / 30, {}, target, bounds);
        };
        run(0.5);
        suggestFocus({ ...at, key: yaw * 100 + width, shows: 'halte', view: shot.view ?? null });
        run(2.5);
        const pose = rig.pose();
        const to = towardCamera(pose);
        const label = `lacet ${String(yaw)}, largeur ${String(width)}`;
        // La face regarde l'ouest: la caméra doit y être, franchement.
        expect(-to.x, label).toBeGreaterThan(0.25);
        const dx = DIAL.x - pose.x;
        const dz = DIAL.z - pose.y;
        const right = dx * Math.cos(pose.yaw) + dz * Math.sin(pose.yaw);
        const back = -dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw);
        const up = (DIAL.y - focusHeight) * Math.cos(pose.pitch) - back * Math.sin(pose.pitch);
        expect(Math.abs(right) + RADIUS, label).toBeLessThan(pose.width / 2);
        const half = (pose.width * 9) / 16 / 2;
        expect(Math.abs(up) + RADIUS, label).toBeLessThan(half);
        // L'auvent reste plein pendant ce plan: les têtes de qui se tient au rendez-vous, sous lui,
        // sont hors de l'image (JE02), où qu'ils se tiennent dans son rayon (JH05).
        for (const [x, z] of MEETING) {
          const behind = -(x - pose.x) * Math.sin(pose.yaw) + (z - pose.y) * Math.cos(pose.yaw);
          const head = (1.8 - focusHeight) * Math.cos(pose.pitch) - behind * Math.sin(pose.pitch);
          const side = (x - pose.x) * Math.cos(pose.yaw) + (z - pose.y) * Math.sin(pose.yaw);
          const outside =
            head < -half || head - 0.3 > half || Math.abs(side) > pose.width / 2 + 0.2;
          expect(outside, `${label}, tête en (${String(x)}; ${String(z)})`).toBe(true);
        }
        // Au premier pas, « haut » monte à l'écran, puis la marche et la vue reviennent vite au lacet
        // du joueur (JH06): son pas ne tourne plus au-delà de 0,4 s.
        const up0 = screenToWorld(rig.walkYaw(), 0, 1);
        const climb = up0.x * Math.sin(rig.yawAngle()) - up0.y * Math.cos(rig.yawAngle());
        expect(climb, `${label}, premier pas`).toBeCloseTo(1, 6);
        suggestFocus(null);
        for (let t = 0; t < 0.4; t += 1 / 30)
          rig.update(1 / 30, {}, { ...target, speed: 3 }, bounds);
        for (const back of [rig.walkYaw(), rig.yawAngle()])
          expect(Math.cos(back - yaw * DEG), `${label}, après 0,4 s`).toBeGreaterThan(
            Math.cos(3 * DEG),
          );
        run(5);
        expect(Math.cos(rig.yawAngle() - yaw * DEG), label).toBeCloseTo(1, 4);
        expect(rig.pose().width, label).toBeCloseTo(width, 1);
      }
  });
});
