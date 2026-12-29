// Rouvrir, dormir ou revenir ne change pas la vie des habitants (BA01 à BA05): les faits du
// calendrier se posent dans l'ordre des heures, Rosalie tient sa soirée de fête, et le chargement
// refuse un habitant qui annoncerait un train absent.
import { describe, expect, it } from 'vitest';
import { deskOpen } from '../src/simulation/commandes/lecture';
import { pickDialogue, startTalk } from '../src/simulation/dialogues/conversation';
import { talkBehaviour } from '../src/simulation/briques/parler';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { contentWith, contextOf, newSim, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  playThrough,
  quietAubrune,
  reopen,
  stepHeld,
} from './aides-scenes';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { HOOKS } from '../src/simulation/quetes/crochets';

const content = aubruneContent();
const SATURDAY = 6;
const AFTER = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
const EN_GARE = 'aubrune.train.en-gare';
const FEASTS = [
  ['barrieres', 13, 1320],
  ['lumignons', 27, 120],
  ['soupe', 41, 1320],
  ['premier-train', 55, 1320],
] as const;

function rosalie(sim: Sim) {
  const villager = sim.world.places[AUBRUNE]?.villagers.rosalie;
  if (villager?.life === undefined) throw new Error('rosalie');
  return { ...villager.body, presence: villager.life.presence };
}

/** Un jour de train, Rosalie arrivée, puis l'heure dite; les joueurs à côté d'elle. */
function dayAt(day: number, minutes: number, own = content): Sim {
  const sim = quietAubrune(own, 640, day, AFTER);
  both(sim, 'quai');
  wait(sim, 1);
  if (day !== SATURDAY) {
    sim.world.minutes = 880;
    wait(sim, 1);
  }
  sim.world.minutes = minutes;
  wait(sim, 3);
  for (const p of [0, 1] as const)
    Object.assign(sim.world.players[p].body, { x: rosalie(sim).x + p * 2 - 1, y: rosalie(sim).y });
  return sim;
}

function phase(sim: Sim): string | null {
  const pool: TrainPose[] = [];
  return pool.slice(0, trainPoses(sim, AUBRUNE, sim.world.minutes, pool))[0]?.phase ?? null;
}

describe('le samedi, rouvert ou dormi (BA02)', () => {
  it.each([870, 877, 879.5, 882])('rouvert à %d min: elle est partie avec sa rame', (minutes) => {
    const sim = reopen(dayAt(SATURDAY, minutes - 1.5));
    sim.world.minutes = minutes;
    wait(sim, 30);
    expect(sim.world.minutes).toBeGreaterThan(880);
    expect(recall(sim.world, EN_GARE)?.v).toBe(false);
    expect(rosalie(sim).presence).toBe('away');
    sim.world.common.day += 3;
    wait(sim, 1);
    expect(rosalie(sim).presence).toBe('away');
  });

  it('toute la plage dormie: au réveil, le train n’est plus en gare', () => {
    const sim = dayAt(SATURDAY, 800);
    sim.world.minutes = 360;
    sim.world.common.day += 1;
    wait(sim, 1);
    expect(recall(sim.world, EN_GARE)?.v).toBe(false);
    expect(rosalie(sim).presence).toBe('away');
  });

  it('partie du samedi midi rouverte trois jours plus loin (la 0.24.0 l’a laissée ainsi)', () => {
    const sim = dayAt(SATURDAY, 800);
    sim.world.common.day += 3;
    sim.world.minutes = 700;
    const back = reopen(sim);
    wait(back, 1);
    expect(recall(back.world, EN_GARE)?.v).toBe(false);
    expect(rosalie(back).presence).toBe('away');
  });

  it('un fait que l’histoire a récrit depuis reste comme elle l’a laissé', () => {
    const sim = dayAt(SATURDAY, 800);
    remember(contextOf(sim), EN_GARE, false, 'duo');
    const back = reopen(sim);
    wait(back, 1);
    expect(recall(back.world, EN_GARE)?.v).toBe(false);
  });

  it('deux événements ensemble: le dernier commencé l’emporte, pas l’ordre des fichiers', () => {
    const event = (id: string, from: number, to: number, value: string) => ({
      schema: 1,
      id,
      name: 'Événement factice',
      kind: 'other',
      when: { type: 'date', season: 'spring', day: 1 },
      days: 1,
      hours: { from, to },
      conditions: [],
      announce: false,
      activates: { facts: [{ key: 'essai-gare.qui', value }], shop: null, tune: null },
    });
    const own = contentWith((files) => {
      files['lieux/essai-gare/evenements/a-tard.json'] = event('a-tard', 650, 700, 'tard');
      files['lieux/essai-gare/evenements/z-tot.json'] = event('z-tot', 600, 720, 'tot');
    });
    for (const minutes of [660, 710]) {
      const sim = newSim(own);
      sim.world.minutes = 605;
      if (minutes === 710) wait(sim, 0.5);
      sim.world.minutes = minutes;
      wait(sim, 0.5);
      expect(recall(sim.world, 'essai-gare.qui')?.v, String(minutes)).toBe('tard');
    }
  });
});

describe('les soirs de fête (BA01, BA03, AZ02)', () => {
  it.each(FEASTS)('%s: rouverte le soir, elle est là, puis elle part à pied', (_, day, end) => {
    const sim = reopen(dayAt(day, 1200));
    wait(sim, 1);
    expect(rosalie(sim).presence).toBe('here');
    sim.world.minutes = (end + 1439) % 1440;
    for (const p of [0, 1] as const)
      Object.assign(sim.world.players[p].body, { x: rosalie(sim).x + 1 + p, y: rosalie(sim).y });
    const left: unknown[] = [];
    for (let i = 0; i < 90 * 30 && rosalie(sim).presence !== 'away'; i++) {
      stepHeld(sim, []);
      left.push(...sim.events.filter((e) => e.type === 'villager_left'));
    }
    expect(left).toHaveLength(1);
    // Rouverte ensuite: elle dort à la pension.
    const after = reopen(sim);
    wait(after, 1);
    expect(rosalie(after).presence).toBe('away');
  });

  it('qui n’arrive que rame à quai reste aussi, partie rouverte après le départ de la rame', () => {
    const strict = aubruneContent((files) => {
      const { life } = files['lieux/aubrune/habitants/rosalie.json'] as { life: object };
      Object.assign(life, { arrives: [{ type: 'remembered', key: EN_GARE, equals: true }] });
    });
    const sim = reopen(dayAt(13, 1200, strict));
    expect(recall(sim.world, EN_GARE)?.v).toBe(false);
    wait(sim, 1);
    expect(rosalie(sim).presence).toBe('here');
  });

  it.each(FEASTS)('%s: tant qu’elle est là, elle tient son dialogue de fête', (feast, day, end) => {
    for (const minutes of [700, 885, 1300, (end + 1435) % 1440]) {
      const sim = dayAt(day, minutes);
      const dialogue = pickDialogue(sim, 0, 'rosalie');
      // Les cadeaux et souvenirs à usage unique passent parfois d'abord; aucun ne parle de départ.
      expect(dialogue?.id, String(minutes)).toBe(`rosalie-fete-${feast}`);
      const said = Object.values(dialogue?.nodes ?? {})
        .map((n) => (n.kind === 'line' ? n.text : ''))
        .join(' ');
      expect(said).not.toMatch(/je repars|14 h 40|depuis la cabine/i);
      expect(said).toMatch(feast === 'soupe' ? /au chauffeur/ : /pension/);
    }
  });
});

describe('de 14 h 36 à 14 h 40 (BA04, BA05)', () => {
  it('le guichet ferme quand elle est appelée; le train, lui, est toujours en gare', () => {
    expect(deskOpen(dayAt(SATURDAY, 870), AUBRUNE)).toBe(true);
    const sim = dayAt(SATURDAY, 877);
    expect(deskOpen(sim, AUBRUNE)).toBe(false);
    expect(phase(sim)).toBe('stopped');
    expect(recall(sim.world, EN_GARE)?.v).toBe(true);
  });

  it('on ne lui reparle pas pendant qu’elle part: elle a sa rame', () => {
    const sim = dayAt(SATURDAY, 873);
    expect(startTalk(contextOf(sim), 0, 'rosalie')).toBe(true);
    let last = phase(sim);
    let refused = 0;
    for (let i = 0; i < 25 * 30 && rosalie(sim).presence !== 'away'; i++) {
      stepHeld(sim, []);
      last = phase(sim);
      if (rosalie(sim).presence !== 'leaving') continue;
      refused += 1;
      for (const p of [0, 1] as const) {
        expect(talkBehaviour.refuse(sim, p, 'rosalie')).toBe('nothing-to-say');
        expect(startTalk(contextOf(sim), p, 'rosalie')).toBe(false);
      }
    }
    expect(refused).toBeGreaterThan(10);
    expect(rosalie(sim).presence).toBe('away');
    expect(last).toBe('stopped');
  });

  it('sa rame repart pendant qu’elle marche: elle rentre à la pension', () => {
    const sim = dayAt(SATURDAY, 873);
    Object.assign(sim.world.places[AUBRUNE]?.villagers.rosalie?.body ?? {}, { x: 194, y: 122 });
    both(sim, 'pl');
    for (let i = 0; i < 120 * 30 && rosalie(sim).presence !== 'away'; i++) {
      const { x, y } = rosalie(sim);
      if (x > 0)
        for (const p of [0, 1] as const)
          Object.assign(sim.world.players[p].body, { x: x + 3 + p, y: y + 3 });
      const before = rosalie(sim);
      stepHeld(sim, []);
      if (rosalie(sim).presence === 'away')
        expect(Math.hypot(before.x - 194, before.y - 116), JSON.stringify(before)).toBeLessThan(4);
    }
    expect(rosalie(sim).presence).toBe('away');
  });
});

describe('le chargement refuse un départ fautif (gabarit)', () => {
  type Life = Record<string, unknown> & { leaves: unknown };
  const withLife = (edit: (life: Life) => void) => () =>
    aubruneContent((files) => {
      const factice = structuredClone(files['lieux/aubrune/habitants/rosalie.json']) as {
        id: string;
        life: Life;
      };
      factice.id = 'factice';
      edit(factice.life);
      files['lieux/aubrune/habitants/factice.json'] = factice;
    });

  it('sans faute, il est admis', () => {
    expect(withLife(() => undefined)).not.toThrow();
  });
  it.each([{ point: 'nulle-part' }, { indoors: 'nulle-part' }])('rentre nulle part: %o', (at) => {
    const load = withLife((life) => {
      life.leavesOnFoot = { at, says: 'Je rentre.' };
    });
    expect(load).toThrow(/factice\.json, life, leavesOnFoot.*nulle-part/);
  });
  it('un congé « train » un soir sans rame', () => {
    expect(withLife((life) => delete life.leavesOnFoot)).toThrow(
      /factice\.json, life, leaves: il part le jour 13 à 22 h 00 sans rame à quai/,
    );
  });
  it('appelé trop tard pour monter', () => {
    const load = withLife((life) => {
      life.leaves = [
        { type: 'event_is', events: ['train-du-samedi'], when: 'begun' },
        { type: 'not', condition: { type: 'time_is', from: 600, to: 879 } },
      ];
    });
    expect(load).toThrow(/factice\.json, life, leaves: il part le jour 6 à 14 h 39, 1 min avant/);
  });
});

describe('la cachette d’Émile: Jeanne ôte la barre (KW02)', () => {
  it('elle le dit, part devant, et la barre ne s’ôte qu’à son arrivée', () => {
    const sim = quietAubrune(content, 700, 3, [], ['verrou.v10']);
    both(sim, 'tu3');
    queueScene(contextOf(sim), 'la-cachette-d-emile', 0, HOOKS);
    const niche = content.places[AUBRUNE]?.map.points.tu2;
    const jeanne = () => sim.world.places[AUBRUNE]?.villagers.jeanne?.body ?? { x: 0, y: 0 };
    const away = (): number =>
      Math.hypot(jeanne().x - (niche?.x ?? 0), jeanne().y - (niche?.y ?? 0));
    const open = (): boolean => recall(sim.world, 'aubrune.verrou.v10') !== null;
    const beats = content.places[AUBRUNE]?.scenes['la-cachette-d-emile']?.beats ?? [];
    const line = beats.findIndex(
      (b) => b.do === 'say' && b.text.includes('je file l’ôter'.replace('’', "'")),
    );
    playThrough(sim, 'la-cachette-d-emile', { until: line });
    expect(open()).toBe(false);
    expect(away()).toBeGreaterThan(5);
    playThrough(sim, 'la-cachette-d-emile', { until: line + 1 });
    expect(open()).toBe(false);
    let last = away();
    for (let i = 0; i < 20 * 30 && !open(); i++) {
      last = away();
      stepHeld(sim, []);
    }
    expect(open()).toBe(true);
    expect(last).toBeLessThan(1);
  });
});
