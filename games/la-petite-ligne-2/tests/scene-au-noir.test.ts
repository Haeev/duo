// L'histoire attend l'image des deux joueurs (relecture JW03): tant que l'un est au noir, ni le
// délai de lecture seul ni les temps minutés ne courent, avec un plafond.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { sliceMessage } from '../src/reseau/tranches';
import { settleForResume } from '../src/sauvegarde/reprise';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { STORY } from '../src/simulation/quetes/reglages';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneView } from '../src/simulation/scenes/lecture';
import { DARK_WAIT_SECONDS, someoneInTheDark } from '../src/simulation/voyage/noir';
import { TRIP_SETTINGS } from '../src/rendu/voyage/reglages';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { IntentSchema } from '../src/simulation/noyau/entrees';
import { interruptForPause } from '../src/simulation/noyau/pas';
import { storyOf } from '../src/simulation/quetes/faits';
import { gameContent, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';
import { aubruneContent, both, quietAubrune, sceneNow } from './aides-scenes';

const content = aubruneContent();

function ruin(): ReturnType<typeof quietAubrune> {
  const sim = quietAubrune(content, 703, 3);
  both(sim, 'hd');
  queueScene(contextOf(sim), 'la-maison-en-ruine', 0, HOOKS);
  return sim;
}

describe('un joueur au noir', () => {
  it('ne perd pas la réplique que l’autre a lue: le délai part de la lumière', () => {
    const sim = ruin();
    wait(sim, 0.2);
    act(sim, 1, { type: 'picture', ready: false });
    const line = sceneNow(sim)?.beat;
    act(sim, 0, { type: 'scene_next' });
    wait(sim, STORY.soloReadSeconds + 1);
    expect(sceneNow(sim)?.beat).toBe(line);
    act(sim, 1, { type: 'picture', ready: true });
    wait(sim, STORY.soloReadSeconds - 0.5);
    expect(sceneNow(sim)?.beat).toBe(line);
    wait(sim, 1);
    expect(sceneNow(sim)?.beat).toBe((line ?? 0) + 1);
  });

  it('voit le plan en entier: sa durée ne court pas au noir', () => {
    const sim = ruin();
    wait(sim, 0.1);
    act(sim, 0, { type: 'picture', ready: false });
    wait(sim, 8);
    expect(sceneView(sim.world, content, 0)?.camera?.shows).toBe('maison');
    act(sim, 0, { type: 'picture', ready: true });
    wait(sim, 2.5);
    expect(sceneView(sim.world, content, 0)?.camera ?? null).not.toBeNull();
    wait(sim, 1);
    expect(sceneView(sim.world, content, 0)?.camera ?? null).toBeNull();
  });

  it('ne retient pas la partie au-delà du plafond, plus long que le plus long noir', () => {
    expect(DARK_WAIT_SECONDS).toBeGreaterThan(TRIP_SETTINGS.holdSeconds + 3);
    const sim = ruin();
    wait(sim, 0.2);
    act(sim, 1, { type: 'picture', ready: false });
    const line = sceneNow(sim)?.beat ?? 0;
    act(sim, 0, { type: 'scene_next' });
    wait(sim, DARK_WAIT_SECONDS + STORY.soloReadSeconds + 0.5);
    expect(sceneNow(sim)?.beat).toBe(line + 1);
  });

  it('ne retient l’autre ni par des répétitions, ni par un message mal formé', () => {
    for (const bad of [
      { type: 'picture' },
      { type: 'picture', ready: 'non' },
      { type: 'picture', ready: false, player: 0 },
    ])
      expect(v.safeParse(IntentSchema, bad).success).toBe(false);
    expect(v.safeParse(IntentSchema, { type: 'picture', ready: false }).success).toBe(true);
    const sim = ruin();
    wait(sim, 0.2);
    const line = sceneNow(sim)?.beat ?? 0;
    act(sim, 0, { type: 'scene_next' });
    const until = sim.world.tick + (DARK_WAIT_SECONDS + STORY.soloReadSeconds + 0.5) * SIM_HZ;
    // Une machine qui redit son noir à chaque pas ne gagne pas une seconde de plus.
    while (sim.world.tick < until) act(sim, 1, { type: 'picture', ready: false });
    expect(sceneNow(sim)?.beat).toBe(line + 1);
  });

  it('une machine qui n’a rien dit est tenue pour éclairée, et un noir ne suit pas d’un lieu à l’autre', () => {
    const sim = ruin();
    wait(sim, 0.2);
    const line = sceneNow(sim)?.beat ?? 0;
    act(sim, 0, { type: 'scene_next' });
    wait(sim, STORY.soloReadSeconds + 0.2);
    expect(sceneNow(sim)?.beat).toBe(line + 1);
    const trip = newSim(gameContent());
    act(trip, 1, { type: 'picture', ready: false });
    expect(someoneInTheDark(trip.world)).toBe(true);
    storyOf(trip.world).departure = { to: 'essai-halte', since: trip.world.tick, ending: null };
    wait(trip, STORY.departureDelaySeconds + 0.2);
    expect(trip.world.common.place).toBe('essai-halte');
    expect(someoneInTheDark(trip.world)).toBe(false);
  });

  it('un joueur dont la liaison tombe au noir libère l’autre aussitôt', () => {
    const sim = ruin();
    act(sim, 1, { type: 'picture', ready: false });
    expect(someoneInTheDark(sim.world)).toBe(true);
    // La plateforme met la partie en pause quand une liaison tombe (`hote.ts`, `pause`).
    interruptForPause(sim);
    expect(someoneInTheDark(sim.world)).toBe(false);
  });

  it('ne laisse de trace ni chez l’invité, ni après une reprise, ni une fois les deux éclairés', () => {
    const sim = ruin();
    act(sim, 0, { type: 'picture', ready: false });
    act(sim, 1, { type: 'picture', ready: false });
    expect(JSON.stringify(sliceMessage(sim.world, 'common'))).not.toContain('"dark"');
    act(sim, 0, { type: 'picture', ready: true });
    expect(someoneInTheDark(sim.world)).toBe(true);
    act(sim, 1, { type: 'picture', ready: true });
    expect(sim.world.common.dark).toBeUndefined();
    act(sim, 1, { type: 'picture', ready: false });
    settleForResume(content, sim.world);
    expect(sim.world.common.dark).toBeUndefined();
  });
});
