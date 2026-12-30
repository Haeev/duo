// Question 75: l'heure qui repart devant un geste que personne n'essaie se dit d'une petite ligne, la même
// chez les deux; un essai, même raté, l'arrête de nouveau.
import { afterEach, beforeEach, expect, it } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands } from '../src/simulation/scenes/tenue';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  aubruneContent,
  both,
  moveTo,
  obstaclesOnly,
  playThrough,
  quietAubrune,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const content = obstaclesOnly(stationOnly(aubruneContent()));
const LINE = 'L’heure repart. Prenez votre temps, elle s’arrêtera dès que vous essaierez.';

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

/** Les deux écrans devant la draisine, où le geste se fait à deux; ce que chacun lit sous la carte. */
function draisine(): { sim: Sim; play: (seconds: number) => void; said: () => string[] } {
  const sim = quietAubrune(content, 700, 3);
  queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
  both(sim, 'n2');
  playThrough(sim, 'la-draisine', { until: 4 });
  both(sim, 'n2');
  const roots = ([0, 1] as const).map((me) => {
    const root = document.createElement('div');
    page.body.append(root as never);
    const overlay = createSceneOverlay(
      { root, content, keyLabel: () => 'Espace', keyTarget: window, busy: () => false },
      { get: () => screens, load: () => undefined, lost: () => false },
    );
    return { me, root, overlay };
  });
  let now = 0;
  return {
    sim,
    play(seconds) {
      for (let t = 0; t < seconds; t += 0.5) {
        wait(sim, 0.5);
        now += 500;
        for (const { me, overlay } of roots) overlay.frame(sim.world, me, now);
      }
    },
    said: () =>
      roots.map(({ root }) => {
        const node = root.querySelector<HTMLElement>('.scene-card__msg');
        return node === null || node.hidden ? '' : node.textContent;
      }),
  };
}

it('personne n’essaie: la ligne se lit chez les deux quand l’heure repart, puis s’efface', () => {
  const { play, said } = draisine();
  play(SCENE_WAITING.untriedSeconds - 5);
  expect(said()).toEqual(['', '']);
  play(8);
  expect(said()).toEqual([LINE, LINE]);
  play(12);
  expect(said()).toEqual(['', '']);
});

it('un essai raté arrête l’heure de nouveau; elle repart 90 s après, et cela se redit', () => {
  const { sim, play, said } = draisine();
  play(SCENE_WAITING.untriedSeconds + 20);
  expect(clockStands(contextOf(sim))).toBe(false);
  for (let i = 0; i < 6; i++) stepHeld(sim, [0]);
  for (let i = 0; i < 30; i++) stepHeld(sim, []);
  expect(clockStands(contextOf(sim))).toBe(true);
  play(SCENE_WAITING.untriedSeconds - 5);
  expect(said()).toEqual(['', '']);
  play(8);
  expect(said()).toEqual([LINE, LINE]);
});

it('l’un des deux n’est pas à son poste: l’heure court, sans la ligne', () => {
  const { sim, play, said } = draisine();
  moveTo(sim, 1, 'portail');
  play(5);
  expect(clockStands(contextOf(sim))).toBe(false);
  expect(said()).toEqual(['', '']);
});
