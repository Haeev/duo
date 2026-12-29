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
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { tripSeconds } from '../src/simulation/voyage/index';
import { gameContent, MEMBERS, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  quietAubrune,
  sceneNow,
  stepHeld,
} from './aides-scenes';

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

  it('ne ramène pas l’autre au plan qu’il a refusé en marchant (JN02)', () => {
    const sim = ruin();
    wait(sim, 0.1);
    const key = sceneView(sim.world, content, 0)?.camera?.key;
    expect(key).toBeDefined();
    act(sim, 1, { type: 'picture', ready: false });
    for (let i = 0; i < 10; i++) {
      wait(sim, 0.3);
      expect(sceneView(sim.world, content, 0)?.camera?.key).toBe(key);
    }
    act(sim, 1, { type: 'picture', ready: true });
    wait(sim, 0.1);
    expect(sceneView(sim.world, content, 0)?.camera?.key).toBe(key);
  });

  it('arrête l’habitant en marche au lieu de le faire piétiner (JN06)', () => {
    const sim = quietAubrune(content, 600);
    both(sim, 'quai-e');
    queueScene(contextOf(sim), 'la-pendule-repart', 0, HOOKS);
    const body = (): { x: number; y: number; speed: number } | undefined =>
      sim.world.places[AUBRUNE]?.villagers.ambroise?.body;
    for (let i = 0; i < 200 && (body()?.speed ?? 0) === 0; i++) wait(sim, 0.05);
    expect(body()?.speed).toBeGreaterThan(0);
    act(sim, 1, { type: 'picture', ready: false });
    wait(sim, 0.1);
    const { x, y } = body() ?? { x: 0, y: 0 };
    wait(sim, 2);
    expect(body()).toMatchObject({ x, y, speed: 0 });
    act(sim, 1, { type: 'picture', ready: true });
    wait(sim, 0.3);
    expect(body()?.speed).toBeGreaterThan(0);
  });

  it('garde le geste de celui qui voit: il n’a pas à le refaire (JN06)', () => {
    const sim = quietAubrune(content, 600);
    both(sim, 'quai');
    queueScene(contextOf(sim), 'la-repetition', 0, HOOKS);
    const beats = content.places[AUBRUNE]?.scenes['la-repetition']?.beats ?? [];
    for (let i = 0; i < 200 && beats[sceneNow(sim)?.beat ?? 0]?.do !== 'await'; i++) wait(sim, 0.5);
    const at = sceneNow(sim)?.beat ?? 0;
    const beat = beats[at];
    const own = beat?.do === 'await' ? beat.parts[0] : undefined;
    const point = own?.done.find((c) => c.type === 'reach');
    if (point?.type !== 'reach') throw new Error('rendez-vous absent');
    act(sim, 1, { type: 'picture', ready: false });
    moveTo(sim, sceneNow(sim)?.roleA ?? 0, point.point);
    for (let i = 0; i < 20 * 30; i++) stepHeld(sim, [sceneNow(sim)?.roleA ?? 0]);
    expect(sceneNow(sim)).toMatchObject({ beat: at, parts: [true, false] });
  });

  it('suspend le trajet: chacun en voit les dix secondes, et le second noir a son délai (JW04, JN01)', () => {
    const essai = gameContent();
    const sim = newSim(essai);
    const { minSeconds } = essai.settings.travel;
    act(sim, 0, { type: 'board', to: 'essai-halte' });
    act(sim, 1, { type: 'board', to: 'essai-halte' });
    act(sim, 1, { type: 'picture', ready: false });
    for (const p of [0, 1] as const) act(sim, p, { type: 'place_loaded', place: 'essai-halte' });
    wait(sim, 8);
    expect(tripSeconds(sim)).toBeLessThan(0.5);
    act(sim, 1, { type: 'picture', ready: true });
    wait(sim, minSeconds - 1);
    expect(sim.world.common.phase).toBe('travel');
    expect(tripSeconds(sim)).toBeCloseTo(minSeconds - 1, 0);
    // Il repasse au noir juste avant l'arrivée, et y reste: le délai repart de l'arrivée.
    act(sim, 1, { type: 'picture', ready: false });
    for (let i = 0; i < 40 && sim.world.common.phase === 'travel'; i++) wait(sim, 0.5);
    expect(sim.world.common.phase).not.toBe('travel');
    expect(sim.world.common.dark).toBeUndefined();
    act(sim, 1, { type: 'picture', ready: false });
    wait(sim, DARK_WAIT_SECONDS - 1);
    expect(someoneInTheDark(sim.world)).toBe(true);
    wait(sim, 1.2);
    expect(someoneInTheDark(sim.world)).toBe(false);
  });

  it('ne s’écrit pas dans la sauvegarde, même faite au noir (aller et retour)', () => {
    const sim = ruin();
    act(sim, 1, { type: 'picture', ready: false });
    const file = JSON.stringify(snapshotOf(sim.world, content));
    expect(sim.world.common.dark).toBeDefined();
    expect(file).not.toContain('"dark"');
    const { data, dataSchema } = JSON.parse(file) as { data: never; dataSchema: number };
    const back = restoreWorld(content, { data, dataSchema }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    expect(back.world.common.dark).toBeUndefined();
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
