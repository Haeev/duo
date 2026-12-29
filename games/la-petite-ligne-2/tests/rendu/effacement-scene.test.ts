// Pendant un regard de scène, ce qui cache le sujet filmé s'efface comme ce qui cache le joueur
// (relecture du lot A, AR11); hors scène, le joueur seul.
import { afterEach, describe, expect, it } from 'vitest';
import { CameraRig, type CameraTarget } from '../../src/rendu/camera';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { Occlusion, occlusionSubjects } from '../../src/rendu/occultation';
import { suggestFocus } from '../../src/rendu/regard';

const PLAYER: CameraTarget = { x: 100, y: 100, facing: 0, speed: 0 };
const WAGON = { x: 104, y: 100 };
const BOUNDS = { width: 384, height: 208 };
const toCamera = { x: 0, y: 0.7, z: 0.7 };

afterEach(() => {
  suggestFocus(null);
});

describe('sujets de l’effacement pendant une scène', () => {
  it('efface ce qui cache le point regardé, puis le rend quand la vue revient', () => {
    const rig = new CameraRig(gameCameraSettings('encre'));
    const occlusion = new Occlusion();
    // Un volume au sud du wagon seulement, entre lui et la caméra.
    occlusion.add({ id: 'rame', min: { x: 103, y: 0, z: 101 }, max: { x: 105, y: 3, z: 102 } });
    const run = (seconds: number): number => {
      let count = 0;
      for (let t = 0; t < seconds; t += 0.05) {
        rig.update(0.05, {}, PLAYER, BOUNDS);
        const subjects = occlusionSubjects(PLAYER, rig.gaze(), () => 0.4, []);
        for (const s of subjects) expect(s.y).toBe(0.4);
        count = subjects.length;
        occlusion.update(0.05, subjects, toCamera);
      }
      return count;
    };
    expect(run(2)).toBe(1);
    expect(occlusion.isHidden('rame')).toBe(false);
    // La scène montre un lieu: le point regardé n'est pas un sujet, le joueur le reste.
    suggestFocus({ ...WAGON, key: 1, person: null });
    expect(run(2)).toBe(1);
    expect(occlusion.isHidden('rame')).toBe(false);
    // Elle filme un habitant: ce qui le cache s'efface.
    suggestFocus({ ...WAGON, key: 2, person: WAGON });
    expect(run(2)).toBe(2);
    expect(occlusion.isHidden('rame')).toBe(true);
    suggestFocus(null);
    expect(run(3)).toBe(1);
    expect(occlusion.isHidden('rame')).toBe(false);
  });

  it('le joueur reste sujet: seul l’objet montré reste plein devant lui (JX01, AR11)', () => {
    const occlusion = new Occlusion();
    const volume = (id: string): void => {
      occlusion.add({ id, min: { x: 99, y: 0, z: 101 }, max: { x: 101, y: 3, z: 102 } });
    };
    for (const id of ['maison-murs', 'maison-toit', 'repere-maison', 'maison', 'halte-toit'])
      volume(id);
    const feet = occlusionSubjects(PLAYER, null, () => 0, []);
    occlusion.shown = 'maison';
    occlusion.update(1, feet, toCamera);
    for (const id of ['maison-murs', 'maison-toit', 'repere-maison', 'maison'])
      expect(occlusion.isHidden(id), id).toBe(false);
    expect(occlusion.isHidden('halte-toit')).toBe(true);
    occlusion.shown = null;
    occlusion.update(1, feet, toCamera);
    expect(occlusion.isHidden('maison-murs')).toBe(true);
  });

  it('un plan qui finit, ou refusé en marchant, ne montre plus rien aussitôt (JX04)', () => {
    const rig = new CameraRig(gameCameraSettings('encre'));
    const step = (target = PLAYER): void => {
      rig.update(0.05, {}, target, BOUNDS);
    };
    suggestFocus({ ...WAGON, key: 1, shows: 'maison' });
    step();
    expect(rig.shows()).toBe('maison');
    suggestFocus(null);
    step();
    expect(rig.shows()).toBeNull();
    suggestFocus({ ...WAGON, key: 2, shows: 'maison' });
    step({ ...PLAYER, speed: 2 });
    expect(rig.shows()).toBeNull();
  });

  it('une vue de plan n’efface rien', () => {
    expect(occlusionSubjects(null, WAGON, () => 0, [{ x: 1, y: 1, z: 1 }])).toEqual([]);
  });
});
