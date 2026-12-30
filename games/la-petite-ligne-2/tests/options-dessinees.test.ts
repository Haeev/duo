// Le choix fait, la carte dessinée n'offre plus d'options (GV03): rien d'autre ne change dans la ligne
// du joueur, et l'attente continue parce que l'autre cherche encore.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createSceneCards } from '../src/interface/histoire/consignes';
import { sceneCardModel, type SceneCardModel } from '../src/interface/histoire/modele';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { installDom } from './aides-dom';
import { contextOf } from './aides-l3';
import { aubruneContent, both, quietAubrune, stationOnly } from './aides-scenes';

const content = stationOnly(aubruneContent(), 'po');

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

/** Le même modèle, les options de ce joueur en moins: sa partie est acquise. */
function answered(model: SceneCardModel): SceneCardModel {
  const rows = model.rows.map((row) =>
    row.gesture === null ? row : { ...row, gesture: { ...row.gesture, options: [] } },
  );
  return { ...model, rows };
}

it('la bonne réponse donnée, les options quittent la carte', () => {
  const sim = quietAubrune(content, 700, 3);
  both(sim, 'po');
  queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
  const run = storyOf(sim.world).scene;
  if (run === null) throw new Error('pas de scène');
  run.beat = 4;
  const asked = sceneCardModel(sim.world, content, run.roleA);
  if (asked === null) throw new Error('pas de carte');
  let model = asked;
  const root = document.createElement('div');
  page.body.append(root as never);
  const cards = createSceneCards(
    { root, content, keyLabel: (code) => code, keyTarget: window, busy: () => false },
    () => model,
  );
  const drawn = () => root.querySelectorAll('.scene-choice').length;
  cards.frame(sim.world, run.roleA, 100);
  expect(drawn()).toBe(3);
  model = answered(asked);
  cards.frame(sim.world, run.roleA, 200);
  expect(drawn()).toBe(0);
  expect(root.querySelector<HTMLElement>('.scene-choices')?.hidden).toBe(true);
  cards.dispose();
});
