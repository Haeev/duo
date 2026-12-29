// Rosalie s'en va comme quelqu'un (AZ01, AZ02): le samedi elle monte dans son train avant qu'il
// parte; un soir de fête, sans train, elle rentre à pied à la pension. Personne ne la voit s'effacer.
import { describe, expect, it } from 'vitest';
import { farewellText } from '../src/interface/histoire/manquee';
import { startTalk } from '../src/simulation/dialogues/conversation';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { gameMinutes } from '../src/simulation/monde/trains-appeles';
import { VILLAGERS } from '../src/simulation/habitants/reglages';
import type { Sim } from '../src/simulation/noyau/pas';
import { storyOf } from '../src/simulation/quetes/faits';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import {
  alreadyPlayed,
  AUBRUNE,
  aubruneContent,
  both,
  quietAubrune,
  reopen,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';

const content = aubruneContent();
/** Pour les longs essais qui ne quittent pas la gare: un pas y coûte bien moins. */
const station = stationOnly(content);
const SATURDAY = 6;

function rosalie(sim: Sim) {
  const villager = sim.world.places[AUBRUNE]?.villagers.rosalie;
  if (villager?.life === undefined) throw new Error('rosalie');
  return { ...villager.body, presence: villager.life.presence };
}

function phase(sim: Sim): string | null {
  const pool: TrainPose[] = [];
  const count = trainPoses(sim, AUBRUNE, sim.world.minutes, pool);
  return pool.slice(0, count)[0]?.phase ?? null;
}

/** Les joueurs à côté d'elle, un peu avant l'heure. */
function beside(day: number, minutes: number, town = content): Sim {
  const after = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
  const sim = quietAubrune(town, 640, day, after);
  alreadyPlayed(sim, 'l-appel-du-registre', 'la-lanterne-et-la-cloche');
  both(sim, 'quai');
  wait(sim, 1);
  // Un soir de fête, la rame du matin est repartie sans elle.
  if (day !== SATURDAY) sim.world.minutes = 880;
  wait(sim, 1);
  sim.world.minutes = (minutes + 1400) % 1440;
  wait(sim, 30);
  // Trois secondes de plus: l'heure réglée par l'essai ne compte plus pour un saut.
  sim.world.minutes = minutes - 1.4;
  wait(sim, 2.9);
  expect(rosalie(sim).presence).toBe('here');
  for (const p of [0, 1] as const) {
    sim.world.players[p].body.x = rosalie(sim).x + (p === 0 ? -1 : 1);
    sim.world.players[p].body.y = rosalie(sim).y;
  }
  return sim;
}

/** Joue jusqu'à son départ; rend sa dernière place, le plus grand bond, et la rame juste avant. */
function untilGone(sim: Sim, seconds: number) {
  let last = rosalie(sim);
  const start = last;
  let jump = 0;
  let train = phase(sim);
  const said: unknown[] = [];
  for (let i = 0; i < seconds * 30; i++) {
    stepHeld(sim, []);
    for (const e of sim.events) if (e.type === 'talk_ended') said.push(e.farewell);
    const now = rosalie(sim);
    if (now.presence === 'away') return { start, last, jump, said, train };
    if (now.presence !== 'inside')
      jump = Math.max(jump, Math.hypot(now.x - last.x, now.y - last.y));
    last = now;
    train = phase(sim);
  }
  throw new Error(`toujours là: ${JSON.stringify(last)}, ${String(sim.world.minutes)}`);
}

describe('le samedi, elle prend son train (AZ01)', () => {
  it.each([false, true])('de 14 h 34 à 14 h 41, en conversation: %s', (talking) => {
    const sim = beside(SATURDAY, 874);
    if (talking) expect(startTalk(contextOf(sim), 1, 'rosalie')).toBe(true);
    const { start, last, jump, said, train } = untilGone(sim, 20);
    expect(Math.hypot(last.x - start.x, last.y - start.y), 'elle a marché').toBeGreaterThan(1);
    expect(jump).toBeLessThan(0.2);
    expect(train, 'la rame est encore à quai').toBe('stopped');
    expect(sim.world.minutes).toBeLessThan(880);
    // Les deux sont tout près: chacun lit son congé, en conversation ou non (BC03).
    expect(said).toEqual(['train', 'train']);
  });

  it('qui parle à un autre, ou se tient loin, ne reçoit pas son congé (BC03)', () => {
    const sim = beside(SATURDAY, 874);
    sim.world.players[0].talk = { villager: 'firmin', dialogue: 'essai', node: 'essai' };
    sim.world.players[1].body.x += VILLAGERS.farewellRadius + 2;
    expect(untilGone(sim, 20).said).toEqual([]);
  });

  it('une scène se joue: son congé ne tombe pas par-dessus (BF02)', () => {
    const sim = beside(SATURDAY, 874);
    queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
    let playing = 0;
    const said: unknown[] = [];
    for (let i = 0; i < 20 * 30 && rosalie(sim).presence !== 'away'; i++) {
      // Pendant une scène, l'heure ne court plus que si un train roule (AR25): on la pousse à la main.
      if (sceneNow(sim) !== null) sim.world.minutes += 0.016;
      stepHeld(sim, []);
      if (sceneNow(sim) !== null) playing += 1;
      said.push(...sim.events.filter((e) => e.type === 'talk_ended'));
    }
    expect(playing).toBeGreaterThan(100);
    expect(rosalie(sim).presence).toBe('away');
    expect(said).toEqual([]);
  });

  it('une scène, aucun train: l’heure attend, et son congé tombe juste après, une seule fois', () => {
    const sim = beside(SATURDAY, 874);
    queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
    wait(sim, 0.1);
    const { minutes } = sim.world;
    for (let i = 0; i < 20 * 30; i++) {
      stepHeld(sim, []);
      expect(sceneNow(sim)).not.toBeNull();
      expect(sim.events.filter((e) => e.type === 'talk_ended')).toEqual([]);
    }
    expect(sim.world.minutes).toBe(minutes);
    expect(rosalie(sim).presence).toBe('here');
    // La scène finie, elle s'en va: un mot pour chacun des deux, et plus rien ensuite.
    storyOf(sim.world).scene = null;
    expect(untilGone(sim, 20).said).toEqual(['train', 'train']);
    const after = wait(sim, 10);
    expect(after.filter((e) => e.type === 'talk_ended')).toEqual([]);
  });

  it('la rame appelée par l’histoire (la farce) l’attend, puis repart', () => {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'quai');
    const story = storyOf(sim.world);
    remember(contextOf(sim), 'aubrune.train.en-gare', true, 'duo');
    story.train = {
      event: 'train-du-samedi',
      place: AUBRUNE,
      scene: 'la-pendule-repart',
      from: Math.round(gameMinutes(sim)),
      to: null,
      while: 'aubrune.train.en-gare',
    };
    wait(sim, 20);
    expect(rosalie(sim).presence).toBe('here');
    remember(contextOf(sim), 'aubrune.train.en-gare', false, 'duo');
    const { jump, train } = untilGone(sim, 60);
    expect(jump).toBeLessThan(0.2);
    expect(train).toBe('stopped');
    wait(sim, 1);
    expect(sim.world.common.story?.train?.to).not.toBeNull();
  });

  it('la rame partie sans elle et les joueurs là: elle rentre à pied, elle ne s’efface pas', () => {
    const sim = beside(SATURDAY, 874);
    // Retenue: l'heure passe sans saut, sa rame aussi.
    for (let m = 874; m < 884; m += 1.5) {
      sim.world.minutes = m;
      const life = sim.world.places[AUBRUNE]?.villagers.rosalie?.life;
      if (life?.presence === 'leaving') life.presence = 'here';
      stepHeld(sim, []);
    }
    const before = rosalie(sim);
    wait(sim, 1);
    expect(['here', 'leaving']).toContain(rosalie(sim).presence);
    expect(Math.hypot(rosalie(sim).x - before.x, rosalie(sim).y - before.y)).toBeLessThan(6);
  });

  it('l’heure saute par-dessus son départ: elle était dans le train', () => {
    const sim = beside(SATURDAY, 860);
    sim.world.minutes = 890;
    wait(sim, 1);
    expect(rosalie(sim).presence).toBe('away');
  });
});

describe('les soirs de fête, elle rentre à pied (AZ02)', () => {
  it.each([
    ['fete-des-barrieres-fleuries', 13, 1319],
    ['nuit-des-lumignons', 27, 119],
    ['concours-de-la-soupe', 41, 1319],
    ['veillee-du-premier-train', 55, 1319],
  ])('%s', (_, day, minutes) => {
    const sim = beside(day, minutes);
    // L'appel du registre, ouvert en passant sur le quai: pendant une scène, pas de congé (BF02).
    if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
    expect(startTalk(contextOf(sim), 0, 'rosalie')).toBe(true);
    const { start, last, jump, said } = untilGone(sim, 120);
    expect(said).toEqual(['foot', 'foot']);
    expect(jump).toBeLessThan(0.2);
    expect(Math.hypot(last.x - start.x, last.y - start.y)).toBeGreaterThan(5);
    expect(Math.hypot(last.x - 194, last.y - 116), 'à la porte de la pension').toBeLessThan(3);
  });

  it('ses mots suivent l’heure et le jour, jamais « vous deux » à un joueur seul (BE04, BE08)', () => {
    const text = (id: string, how: 'train' | 'foot', day: number, minutes: number): string => {
      const { world } = quietAubrune(content, minutes, day);
      return farewellText(content, AUBRUNE, id, how, world);
    };
    expect(text('rosalie', 'foot', 13, 1320)).toMatch(/Bonne nuit/);
    expect(text('rosalie', 'foot', 27, 120)).toMatch(/Bonne nuit/);
    expect(text('rosalie', 'foot', 6, 881)).not.toMatch(/Bonne nuit/);
    for (const at of [881, 1320]) expect(text('rosalie', 'foot', 13, at)).not.toMatch(/vous deux/);
    // Le Contrôleur ne redit pas la même phrase deux départs de suite.
    const turns = [0, 1, 2].map((turn) =>
      farewellText(content, AUBRUNE, 'anatole', 'train', quietAubrune(content, 342).world, turn),
    );
    expect(new Set(turns).size).toBe(3);
  });

  it('un visiteur de quatorze en quatorze jours ne redit pas la même phrase (BK07)', () => {
    const sim = beside(SATURDAY, 874, station);
    const turns: unknown[] = [];
    // Deux samedis sans fête, à quatorze jours: un tour lu sur le jour retomberait sur le même.
    for (const day of [SATURDAY, SATURDAY + 14, SATURDAY + 28]) {
      sim.world.common.day = day;
      sim.world.minutes = 700;
      wait(sim, 30);
      sim.world.minutes = 874.5;
      for (const p of [0, 1] as const)
        Object.assign(sim.world.players[p].body, { x: rosalie(sim).x + p + 1, y: rosalie(sim).y });
      for (let i = 0; i < 20 * 30 && rosalie(sim).presence !== 'away'; i++) {
        stepHeld(sim, []);
        for (const e of sim.events)
          if (e.type === 'talk_ended' && e.player === 0) turns.push(e.turn ?? 0);
      }
    }
    expect(turns).toEqual([0, 1, 2]);
  });

  it.each([2, 7])(
    'chaque samedi, %d variantes: jamais deux fois la même, partie rouverte comprise (BK07)',
    (n) => {
      const own = stationOnly(
        aubruneContent((files) => {
          const { life } = files['lieux/aubrune/habitants/rosalie.json'] as { life: object };
          const farewell = Array.from({ length: n }, (_, i) => ({
            says: `Variante ${String(i)}.`,
          }));
          Object.assign(life, { farewell });
        }),
      );
      let sim = quietAubrune(own, 700, SATURDAY);
      both(sim, 'quai');
      const heard: string[] = [];
      // Un samedi de plus que de variantes, sans fête (l'histoire n'est pas finie).
      for (let week = 0; week <= n; week++) {
        sim.world.common.day = SATURDAY + 7 * week;
        sim.world.minutes = 700;
        wait(sim, 25);
        sim = reopen(sim);
        sim.world.minutes = 874.5;
        const read: string[] = [];
        for (let i = 0; i < 20 * 30 && rosalie(sim).presence !== 'away'; i++) {
          // Ils marchent à ses côtés: la partie rouverte l'a posée là où elle doit être à cette heure.
          const at = rosalie(sim);
          for (const p of [0, 1] as const)
            Object.assign(sim.world.players[p].body, { x: at.x + p + 1, y: at.y });
          stepHeld(sim, []);
          for (const e of sim.events)
            if (e.type === 'talk_ended' && e.farewell !== undefined)
              read.push(farewellText(own, AUBRUNE, e.villager, e.farewell, sim.world, e.turn));
        }
        // Les deux joueurs lisent la même phrase.
        expect(read).toHaveLength(2);
        expect(read[0]).toBe(read[1]);
        heard.push(read[0] ?? '');
      }
      const cycle = Array.from({ length: n + 1 }, (_, i) => `Variante ${String(i % n)}.`);
      expect(heard.map((text) => /Variante \d\./.exec(text)?.[0])).toEqual(cycle);
    },
  );

  it('dit au revoir sans parler d’un train', () => {
    expect(farewellText(content, AUBRUNE, 'rosalie', 'foot')).toMatch(/pension/);
    expect(farewellText(content, AUBRUNE, 'rosalie', 'foot')).not.toMatch(/train/);
    expect(farewellText(content, AUBRUNE, 'rosalie', 'train')).toMatch(/train/);
    expect(farewellText(content, AUBRUNE, 'anatole', 'foot')).not.toMatch(/train/);
  });
});
