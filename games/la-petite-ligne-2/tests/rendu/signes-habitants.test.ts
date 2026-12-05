// Onomatopée « pff » au-dessus de l'habitant qui remarque un joueur sale: elle vient de l'état
// répliqué (`emote`), apparaît quand la simulation la pose (palier `VILLAGERS.dirtyTiers`),
// s'éteint avec elle, et l'invité (qui ne lit que cet état) la voit comme l'hôte.
import { fileURLToPath } from 'node:url';
import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { SignLayer, type SignStage } from '../../src/rendu/signes/couche';
import { VILLAGERS } from '../../src/simulation/habitants/reglages';
import { createWorld } from '../../src/simulation/noyau/monde';
import { createSim, type Sim } from '../../src/simulation/noyau/pas';
import { plan } from '../../outils/nouveau';
import { wait } from '../aides-l3';
import { dataFiles, MEMBERS, SEED } from '../aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../../donnees/_gabarits/', import.meta.url));
const ID = 'facteur';
const stage: SignStage = { groundAt: () => 0, visibleAt: () => true };

/** La gare d'essai et un habitant du gabarit (qui réagit à l'hygiène: `act: dirty`, `smell`). */
function simWithVillager(): Sim {
  const files = dataFiles() as Record<string, Json>;
  for (const file of plan(TEMPLATE_DIR, 'habitant', ID, 'essai-gare'))
    files[file.path] = file.value;
  const content = loadContent(files);
  const world = createWorld(content, SEED, MEMBERS);
  world.minutes = 11 * 60 + 30;
  world.players[0].body = { x: 17, y: 18, facing: 0, speed: 0 };
  world.players[1].body = { x: 23, y: 18, facing: 0, speed: 0 };
  return createSim(content, world);
}

function lifeOf(world: WorldState) {
  return world.places[world.common.place]?.villagers[ID]?.life;
}

describe('onomatopée des habitants', () => {
  it('un joueur sale près de l’habitant le fait réagir; l’invité voit le même signe; il s’éteint', () => {
    const sim = simWithVillager();
    wait(sim, 0.5);
    const villager = sim.world.places[sim.world.common.place]?.villagers[ID];
    expect(villager?.life).toBeDefined();
    if (villager === undefined) return;
    const host = new SignLayer(new Group(), true);
    const invite = new SignLayer(new Group(), true);
    host.update(sim.world, stage);
    expect(host.stats().shown).toBe(0);

    // Le palier vient de la configuration des réactions, jamais d'un nombre ici.
    const player = sim.world.players[0];
    player.needs.hygiene = 5;
    player.tiers.hygiene = VILLAGERS.dirtyTiers.includes('low') ? 'low' : 'blocked';
    player.body.x = villager.body.x + 0.6;
    player.body.y = villager.body.y;
    // Il dit d'abord bonjour (« joy »), puis remarque l'odeur.
    for (let i = 0; i < 40 && lifeOf(sim.world)?.emote !== 'smell'; i += 1) wait(sim, 0.25);
    expect(lifeOf(sim.world)?.emote).toBe('smell');
    host.update(sim.world, stage);
    expect(host.stats()).toMatchObject({ shown: 1, drawn: true, emote: 'smell' });

    // L'invité reçoit cet état tel quel (tranche du lieu): une copie profonde le représente.
    invite.update(structuredClone(sim.world), stage);
    expect(invite.stats().shown).toBe(1);

    // Lavé: plus de réaction, et le signe s'éteint avec son délai.
    player.needs.hygiene = 100;
    player.tiers.hygiene = 'bonus';
    wait(sim, VILLAGERS.emoteSeconds + VILLAGERS.reactCooldown + 1);
    host.update(sim.world, stage);
    expect(host.stats()).toMatchObject({ shown: 0, drawn: false });
    host.dispose();
    invite.dispose();
  });
});
