// La file des scènes quand on s'éloigne: d'un pas (RA02), l'heure passée ne la coûte pas; de lieu (RA04),
// une scène lancée par une étape attend le retour, sans prendre la place d'une scène du lieu où l'on est.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { createPlaceState } from '../src/simulation/noyau/monde';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { HAUTEFONTE } from './aides-hautefonte';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  open,
  pointOf,
  quietAubrune,
  reopen,
  sceneNow,
} from './aides-scenes';
import { inTown, tramContent } from './aides-tram';

const queue = (sim: Sim): readonly string[] => sim.world.common.story?.queue ?? [];
const kept = (sim: Sim): readonly string[] =>
  (sim.world.common.story?.paused ?? []).map((run) => run.id);
const launch = (sim: Sim, id: string): boolean => queueScene(contextOf(sim), id, 0, HOOKS);
function clearStage(sim: Sim): void {
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
}

describe('resté dans le secteur quand son heure passe (RA02)', () => {
  const content = aubruneContent();
  const SCENE = 'le-trombone-du-bief';
  /** Le trombone en file derrière la Baronne, à 20 h; chaque joueur à tant de mètres de la fosse. */
  function late(first: number, second: number): Sim {
    const sim = quietAubrune(content, 1200, 3);
    open(sim, 'aubrune.baronne.affut');
    open(sim, 'aubrune.fanfare.trombone');
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(queue(sim)).toEqual([SCENE]);
    const at = pointOf(sim, 'peche-fosse');
    [first, second].forEach((gap, p) => {
      Object.assign(sim.world.players[p === 0 ? 0 : 1].body, { x: at.x - gap, y: at.y });
    });
    clearStage(sim);
    return sim;
  }
  const missed = (events: Sim['events']): boolean =>
    events.some((e) => e.type === 'scene_ended' && e.scene === SCENE && e.missed !== undefined);

  it('les deux à vingt mètres: à l’heure, elle attend qu’on revienne; l’heure passée, elle se joue', () => {
    const sim = late(20, 20.8);
    wait(sim, 0.3);
    expect(queue(sim)).toEqual([SCENE]);
    sim.world.minutes = 1290;
    expect(missed(wait(sim, 0.3))).toBe(false);
    expect(sceneNow(sim)?.id).toBe(SCENE);
  });

  it('partis tous les deux au-delà du secteur: elle s’oublie, et on le lit', () => {
    const gap = SCENE_WAITING.nearbyRadius + 15;
    const sim = late(gap, gap + 0.8);
    sim.world.minutes = 1290;
    expect(missed(wait(sim, 0.3))).toBe(true);
    expect(queue(sim)).toEqual([]);
    expect(sceneNow(sim)).toBeNull();
  });
});

describe('le duo change de lieu avec des scènes en file (RA04)', () => {
  let content: Content;
  beforeAll(async () => {
    content = await tramContent();
  }, 60_000);

  function goTo(sim: Sim, id: string): void {
    const place = content.places[id];
    const at = place?.map.points[place.def.station.arrival];
    if (place === undefined || at === undefined) throw new Error(id);
    sim.world.places[id] ??= createPlaceState(content, place);
    sim.world.common.place = id;
    sim.world.players.forEach((player, i) => {
      Object.assign(player.body, { x: at.x + i * 0.8, y: at.y });
    });
  }
  /** À Hautefonte, une scène tient la place; ces scènes d'étape attendent derrière elle. */
  function leaving(scenes: readonly string[]): Sim {
    const sim = inTown(content, 600);
    expect(launch(sim, 'onze-portes')).toBe(true);
    for (const id of scenes) expect(launch(sim, id), id).toBe(true);
    expect(queue(sim)).toEqual(scenes);
    clearStage(sim);
    return sim;
  }
  const fromSteps = (id: string): string[] =>
    Object.values(content.places[id]?.scenes ?? {}).flatMap((scene) =>
      scene.trigger === null && !scene.together ? [scene.id] : [],
    );

  it('lancée par une étape, elle attend le retour, partie sauvée comprise, et se joue', () => {
    let sim = leaving(['quatre-visas']);
    goTo(sim, AUBRUNE);
    wait(sim, 1.2);
    expect(queue(sim)).toEqual([]);
    expect(kept(sim)).toEqual(['quatre-visas']);
    sim = reopen(sim);
    wait(sim, 1.2);
    expect(kept(sim)).toEqual(['quatre-visas']);
    expect(sceneNow(sim)?.id).not.toBe('quatre-visas');
    clearStage(sim);
    goTo(sim, HAUTEFONTE);
    const events = wait(sim, 0.3);
    // Elle commence, et le dit: ni la musique ni l'écran ne la prennent pour une reprise.
    expect(events).toContainEqual({ type: 'scene_started', scene: 'quatre-visas', roleA: 0 });
    expect(sceneNow(sim)).toMatchObject({ id: 'quatre-visas', place: HAUTEFONTE });
    expect(kept(sim)).toEqual([]);
  });

  it('une file entière venue d’ailleurs ne prend aucune des quatre places d’Aubrune', () => {
    const away = fromSteps(HAUTEFONTE).slice(0, 4);
    expect(away.length).toBeGreaterThan(1);
    const sim = leaving(away);
    goTo(sim, AUBRUNE);
    // Avant même le premier contrôle: la place est tenue, et une scène d'Aubrune attend son lieu.
    expect(launch(sim, 'la-sonnerie-de-5h12')).toBe(true);
    const local = ['le-trombone-du-bief', 'les-leviers', 'la-draisine', 'le-sac-postal'];
    for (const id of local) {
      expect(launch(sim, id), id).toBe(true);
      expect(sim.events.filter((e) => e.type === 'scene_ended')).toEqual([]);
    }
    expect(queue(sim)).toEqual(local);
    expect(kept(sim)).toEqual(away);
    // Au retour, elles reviennent dans l'ordre; celles d'Aubrune qu'une étape a lancées attendent à leur tour.
    clearStage(sim);
    goTo(sim, HAUTEFONTE);
    wait(sim, 0.1);
    expect([sceneNow(sim)?.id, ...queue(sim)]).toEqual(away);
    expect(kept(sim)).toEqual(local.slice(1));
  });

  it('d’un lieu à l’autre, encore et encore: rien ne se perd, la réserve ne déborde pas', () => {
    const away = fromSteps(HAUTEFONTE).slice(0, 4);
    const sim = leaving(away);
    const started = new Set<string>();
    for (let i = 0; i < 6; i += 1) {
      goTo(sim, i % 2 === 0 ? AUBRUNE : HAUTEFONTE);
      if (i % 2 === 0) for (const id of ['les-leviers', 'la-draisine']) launch(sim, id);
      const now = sceneNow(sim)?.id;
      if (now !== undefined) started.add(now);
      for (const event of wait(sim, 0.1))
        if (event.type === 'scene_started') started.add(event.scene);
      clearStage(sim);
      expect(kept(sim).length).toBeLessThanOrEqual(SCENE_WAITING.max);
      expect(queue(sim).length).toBeLessThanOrEqual(4);
      expect(new Set([...queue(sim), ...kept(sim)]).size).toBe(
        queue(sim).length + kept(sim).length,
      );
    }
    // Chacune a commencé, ou attend encore.
    const known = new Set([...started, ...queue(sim), ...kept(sim)]);
    for (const id of [...away, 'les-leviers', 'la-draisine']) expect(known, id).toContain(id);
  });
});
