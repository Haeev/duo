// CA-24: le panneau du poulailler montre sur un seul écran les poules, le grain restant et les
// œufs; remplir et ramasser prennent chacun un appui.
// Vitest tourne sans DOM: on vérifie le modèle de vue que l'écran affiche (`coopModel`), la
// simulation qui répond à l'intention unique que chaque appui envoie, et le câblage de l'écran
// (un appui sur Espace = une intention). Le rendu à l'écran se voit en séance (check-list).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/donnees/charger';
import { coopModel } from '../../src/interface/basse-cour/modele';
import { shelterView } from '../../src/simulation/elevage/abri';
import { dataFiles, newSim } from '../aides';
import { run, send } from '../aides-noyau';

const COOP = 'poulailler';

/** Le poulailler d'essai posé à la gare d'essai (même montage que `tests/elevage.test.ts`). */
function coopContent(): ReturnType<typeof loadContent> {
  const files = dataFiles();
  const map = files['lieux/essai-gare/carte.json'] as { objects: unknown[] };
  map.objects.push({ id: COOP, type: 'poulailler-d-essai', x: 5.5, y: 24, rotation: 0 });
  return loadContent(files);
}
const content = coopContent();

describe('CA-24: l’écran du poulailler, un écran, un appui par geste', () => {
  it('un seul modèle montre les poules, le grain restant et les œufs, dans trois zones', () => {
    const sim = newSim(content);
    run(sim, 1 / 30);
    const model = coopModel({ content, world: sim.world }, 0, COOP, 0);
    expect(model).not.toBeNull();
    if (model === null) return;
    expect(model.view.animals.map((a) => a.name)).toEqual(['Bichette', 'Noisette', 'Plume']);
    expect(model.view.feeder).toMatchObject({ rations: 20, days: 6, level: 'full' });
    expect(model.view.nest.count).toBe(0);
    // Mangeoire, une zone par poule, nid: tout sur le même écran, rien de plus à ouvrir.
    expect(model.zones.map((z) => z.kind)).toEqual(['feeder', 'animal', 'animal', 'animal', 'nest']);
  });

  it('le geste de la mangeoire est « remplir » et celui du nid « ramasser », chacun en une intention', () => {
    const sim = newSim(content);
    run(sim, 1 / 30);
    const look = () => ({ content, world: sim.world });
    const feeder = coopModel(look(), 0, COOP, 0);
    expect(feeder?.gesture).toBe('fill');
    // Mangeoire pleine: l'appui est refusé, sans ouvrir d'autre écran.
    expect(feeder?.refusal).toBe('feeder-full');
    const place = sim.world.places[sim.world.common.place];
    const state = place?.objects[COOP]?.shelter;
    if (state === undefined) throw new Error('poulailler absent');
    state.feed = 2;
    sim.world.players[0].toolbar[2] = { item: 'grain', count: 10 };
    expect(coopModel(look(), 0, COOP, 0)?.refusal).toBeNull();
    // Un appui = une intention `shelter_fill`: la mangeoire est pleine, sans second geste.
    expect(send(sim, 0, { type: 'shelter_fill', target: COOP })).toContainEqual(
      expect.objectContaining({ type: 'shelter_filled' }),
    );
    expect(shelterView(sim, COOP)?.feeder.level).toBe('full');
    // Deux jours plus tard le nid a des œufs: un appui `shelter_collect` le vide en entier.
    sim.world.common.day += 2;
    run(sim, 1 / 30);
    const last = (coopModel(look(), 1, COOP, 99)?.zones.length ?? 1) - 1;
    const nest = coopModel(look(), 1, COOP, last);
    expect(nest?.gesture).toBe('collect');
    expect(nest?.refusal).toBeNull();
    expect(nest?.view.nest.count).toBeGreaterThan(0);
    expect(send(sim, 1, { type: 'shelter_collect', target: COOP })).toContainEqual(
      expect.objectContaining({ type: 'shelter_collected' }),
    );
    expect(shelterView(sim, COOP)?.nest.count).toBe(0);
  });

  it('l’écran envoie une seule intention par appui sur Espace, pas de confirmation', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../../src/interface/basse-cour/ecran.ts', import.meta.url)),
      'utf8',
    );
    const act = /function act\(\): void \{([\s\S]*?)\n  \}/.exec(source)?.[1] ?? '';
    expect(act.match(/send\(/g)).toHaveLength(3); // remplir, ramasser, caresser: une branche chacun
    expect(act).toContain("send({ type: 'shelter_fill', target })");
    expect(act).toContain("send({ type: 'shelter_collect', target })");
    expect(source).not.toMatch(/confirm|setTimeout/);
  });

  it('le jeu pose un vrai poulailler à Aubrune, qui porte la brique abri', () => {
    const files = dataFiles() as Record<string, unknown>;
    const map = files['lieux/aubrune/carte.json'] as { objects: { type: string }[] };
    expect(map.objects.some((o) => o.type === 'poulailler')).toBe(true);
    const props = files['commun/meubles/poulailler.json'] as { bricks: { brick: string }[] };
    expect(props.bricks.some((b) => b.brick === 'shelter')).toBe(true);
  });
});
