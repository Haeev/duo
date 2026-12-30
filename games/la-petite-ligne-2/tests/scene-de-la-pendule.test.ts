// L'ordre du moment où la pendule repart, et ce qu'une vraie scène filme (relecture du lot J).
import { describe, expect, it } from 'vitest';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneView } from '../src/simulation/scenes/lecture';
import { SWEEP_SECONDS } from '../src/rendu/lieu/aiguilles';
import { SCENE_LOOK } from '../src/rendu/regard';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  open,
  playThrough,
  pointOf,
  quietAubrune,
  sceneNow,
} from './aides-scenes';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { CameraRig, towardCamera } from '../src/rendu/camera';
import { gameCameraSettings } from '../src/rendu/moteur';

const content = aubruneContent();

it('aucune réplique ne dit une heure que le cadran peut contredire (JX02)', () => {
  for (const id of ['la-pendule-repart', 'le-train-des-cinq'])
    for (const beat of content.places[AUBRUNE]?.scenes[id]?.beats ?? [])
      if (beat.do === 'say')
        // 5 h 12: l'heure où elle s'était arrêtée, vraie quelle que soit l'heure.
        expect(beat.text.replace('5 h 12', '')).not.toMatch(/\d+ h/);
});

describe('la pendule repart', () => {
  it('la vue est sur le cadran, puis elle repart, puis on lit « Tic. Tac. »', () => {
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const looks = beats.findIndex((b) => b.do === 'camera' && b.shows === 'halte');
    const mends = beats.findIndex(
      (b) =>
        b.do === 'effects' &&
        b.effects.some((e) => e.type === 'remember' && e.key === 'aubrune.halte.pendule'),
    );
    const ticks = beats.findIndex((b) => b.do === 'say' && b.text.startsWith('Tic. Tac.'));
    expect(looks).toBeGreaterThan(0);
    expect(mends).toBeGreaterThan(looks);
    expect(ticks).toBeGreaterThan(mends);
    // La vue a le temps d'arriver sur 5 h 12 avant que l'aiguille parte, et de la voir finir (JD05).
    const waited = beats
      .slice(looks, mends)
      .reduce((sum, b) => sum + (b.do === 'wait' ? b.seconds : 0), 0);
    expect(0.5 ** (waited / SCENE_LOOK.halfLife)).toBeLessThan(0.07);
    const shot = beats[looks];
    expect(shot?.do === 'camera' ? shot.seconds : 0).toBeGreaterThan(waited + SWEEP_SECONDS);
  });

  /** La scène jouée du début à l'entrée de la poignée de main, chaque réplique lue en 0,3 s. */
  function shaking(minute: number) {
    const sim = quietAubrune(
      content,
      minute,
      2,
      [],
      ['acte2.fini', 'acte2.train', 'halte.pendule'],
    );
    open(sim, 'aubrune.acte2.le-train');
    both(sim, 'quai-e');
    wait(sim, 0.5);
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const shake = beats.findIndex(
      (b) => b.do === 'say' && b.text.startsWith('Firmin tend la main'),
    );
    let mended = Number.NaN;
    let back = Number.NaN;
    playThrough(sim, 'la-pendule-repart', {
      until: shake,
      visit: (run) => {
        const beat = beats[run.beat - 1];
        if (beat?.do === 'effects') mended = sim.world.tick;
        if (beat?.do === 'camera' && Number.isFinite(mended)) back = sim.world.tick;
      },
    });
    expect(sceneNow(sim)?.beat).toBe(shake);
    return { sim, mended, back };
  }

  it('l’aiguille finit sa course avant que la vue parte, même si l’on lit vite (JJ01)', () => {
    const { sim, mended, back } = shaking(540);
    expect((back - mended) * SIM_DT).toBeGreaterThanOrEqual(SWEEP_SECONDS);
    // La réplique de la poignée de main attend que la vue soit revenue au quai.
    const waited = (sim.world.tick - back) * SIM_DT;
    expect(0.5 ** (waited / SCENE_LOOK.halfLife)).toBeLessThan(0.07);
    expect(sceneView(sim.world, content, 0)?.camera?.shows).toBeNull();
  });

  it.each([540, 725])(
    'ils se serrent la main pour de bon, tous deux dans l’image (JJ02, minute %i)',
    (minute) => {
      const { sim } = shaking(minute);
      const people = ['firmin', 'ambroise'].map((id) => {
        const body = sim.world.places[AUBRUNE]?.villagers[id]?.body;
        if (body === undefined) throw new Error(id);
        return { id, x: body.x, y: body.y };
      });
      const [firmin, ambroise] = people;
      if (firmin === undefined || ambroise === undefined) throw new Error('absents');
      expect(Math.hypot(firmin.x - ambroise.x, firmin.y - ambroise.y)).toBeLessThan(2);
      const settings = gameCameraSettings('encre');
      const at = pointOf(sim, 'quai-e');
      for (let yaw = 0; yaw < 360; yaw += 45) {
        const rig = new CameraRig(settings);
        rig.set(yaw, settings.defaultWidth);
        rig.update(1 / 30, {}, { ...at, facing: 0, speed: 0 }, { width: 384, height: 224 });
        const pose = rig.pose();
        const to = towardCamera(pose);
        expect(to.y).toBeGreaterThan(0);
        for (const { id, x, y } of people)
          for (const height of [0, 2]) {
            const dx = x - pose.x;
            const dz = y - pose.y;
            const right = dx * Math.cos(pose.yaw) + dz * Math.sin(pose.yaw);
            const back = -dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw);
            const up =
              (height - settings.focusHeight) * Math.cos(pose.pitch) - back * Math.sin(pose.pitch);
            const label = `${id}, lacet ${String(yaw)}`;
            expect(Math.abs(right) + 0.4, label).toBeLessThan(pose.width / 2);
            expect(Math.abs(up), label).toBeLessThan((pose.width * 9) / 32);
          }
      }
    },
  );

  it('la poignée de main se lit sur le quai, jamais sur le toit de la halte (JH05)', () => {
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const shake = beats.findIndex(
      (b) => b.do === 'say' && b.text.startsWith('Firmin tend la main'),
    );
    expect(shake).toBeGreaterThan(0);
    const shot = beats.slice(0, shake).findLast((b) => b.do === 'camera');
    if (shot?.do !== 'camera') throw new Error('aucun plan avant la poignée de main');
    expect(shot.shows).toBeUndefined();
    expect(shot.focus).toEqual({ point: 'quai-e' });
  });
});

it('une vraie scène qui filme un habitant donne sa place, là où il est', () => {
  const sim = quietAubrune(content, 600);
  queueScene(contextOf(sim), 'firmin-en-pantoufles', 0, HOOKS);
  wait(sim, 0.1);
  const camera = sceneView(sim.world, content, 0)?.camera;
  const firmin = sim.world.places[AUBRUNE]?.villagers.firmin?.body;
  expect(firmin).toBeDefined();
  expect(camera?.person).toEqual({ x: firmin?.x, y: firmin?.y });
  expect(camera?.shows).toBeNull();
});
