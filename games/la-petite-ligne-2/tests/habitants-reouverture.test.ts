// Rouvrir, dormir ou revenir ne change pas la vie des habitants (BA01 à BA05): les faits du
// calendrier se posent dans l'ordre des heures, Rosalie tient sa soirée de fête, et le chargement
// refuse un habitant qui annoncerait un train absent.
import { describe, expect, it } from 'vitest';
import { orderReminder, orderScreenModel } from '../src/interface/commande/modele';
import { deskOpen, dueKey, lettersIn } from '../src/simulation/commandes/lecture';
import { ORDERS } from '../src/simulation/commandes/reglages';
import { createPlaceState } from '../src/simulation/noyau/monde';
import {
  onceKey,
  pickDialogue,
  startTalk,
  talkView,
} from '../src/simulation/dialogues/conversation';
import { talkBehaviour } from '../src/simulation/briques/parler';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { act, contentWith, contextOf, newSim, wait } from './aides-l3';
import {
  alreadyPlayed,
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
  alreadyPlayed(sim, 'l-appel-du-registre', 'la-lanterne-et-la-cloche');
  both(sim, 'quai');
  wait(sim, 1);
  if (day !== SATURDAY && (minutes > 880 || minutes < 360)) {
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
  it.each([870, 877, 879.5, 882])(
    'témoin, rouvert à %d min: elle est partie avec sa rame',
    (minutes) => {
      const sim = reopen(dayAt(SATURDAY, minutes - 1.5));
      sim.world.minutes = minutes;
      wait(sim, 30);
      expect(sim.world.minutes).toBeGreaterThan(880);
      expect(recall(sim.world, EN_GARE)?.v).toBe(false);
      expect(rosalie(sim).presence).toBe('away');
      sim.world.common.day += 3;
      wait(sim, 1);
      expect(rosalie(sim).presence).toBe('away');
    },
  );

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

describe('faits d’agenda (BA02, BC05)', () => {
  const event = (from: number, to: number) => ({
    schema: 1,
    id: 'factice',
    name: 'Événement factice',
    kind: 'other',
    when: { type: 'date', season: 'spring', day: 1 },
    days: 1,
    hours: { from, to },
    conditions: [],
    announce: false,
    activates: { facts: [{ key: 'essai-gare.qui', value: 'agenda' }], shop: null, tune: null },
  });
  const withEvent = (from: number, to: number) => () =>
    contentWith((files) => {
      files['lieux/essai-gare/evenements/factice.json'] = event(from, to);
    });

  it('un fait jamais écrit est posé, même manqué, et n’écrase pas ensuite l’histoire', () => {
    const sim = newSim(withEvent(600, 650)());
    sim.world.minutes = 500;
    wait(sim, 0.2);
    sim.world.minutes = 700;
    wait(sim, 0.2);
    expect(recall(sim.world, 'essai-gare.qui')?.v).toBe('agenda');
    remember(contextOf(sim), 'essai-gare.qui', 'histoire', 'duo');
    const back = reopen(sim);
    wait(back, 0.2);
    expect(recall(back.world, 'essai-gare.qui')?.v).toBe('histoire');
  });

  it('une plage qui passe l’aube est refusée s’il pose des faits, finir à l’aube est admis', () => {
    expect(withEvent(342, 365)).toThrow(/factice\.json, hours: la plage passe l'aube/);
    expect(withEvent(342, 360)).not.toThrow();
    expect(withEvent(1200, 120)).not.toThrow();
  });
});

describe('les soirs de fête (BA01, BA03, AZ02)', () => {
  it.each(FEASTS)(
    'témoin, %s: rouverte le soir, elle est là, puis elle part à pied',
    (_, day, end) => {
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
    },
  );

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
      // Rame à quai, son cadeau du premier samedi passe devant, une seule fois.
      const gift = content.places[AUBRUNE]?.dialogues.find((d) => d.id === 'rosalie-don-sifflet');
      if (gift === undefined) throw new Error('rosalie-don-sifflet');
      remember(contextOf(sim), onceKey(AUBRUNE, gift, 0), true, 0);
      const dialogue = pickDialogue(sim, 0, 'rosalie');
      expect(dialogue?.id, String(minutes)).toBe(`rosalie-fete-${feast}`);
      const said = Object.values(dialogue?.nodes ?? {})
        .map((n) => (n.kind === 'line' ? n.text : ''))
        .join(' ');
      expect(said).not.toMatch(/je repars|14 h 40|depuis la cabine/i);
      expect(said).toMatch(/pension/);
      // « Georgette et moi, je dors »: se lisait à l'envers.
      expect(said).not.toMatch(/Georgette et moi|sur le tampon/);
    }
  });
});

describe('jours de fête: elle vient par son train (BC01)', () => {
  it.each(FEASTS)('%s: personne au quai avant l’arrêt de 10 h 04, puis elle descend', (_, day) => {
    const sim = quietAubrune(content, 598, day, AFTER);
    remember(contextOf(sim), EN_GARE, false, 'duo');
    both(sim, 'quai');
    for (let i = 0; i < 20 * 30 && sim.world.minutes < 603.5; i++) {
      stepHeld(sim, []);
      expect(rosalie(sim).presence, String(sim.world.minutes)).toBe('away');
    }
    wait(sim, 3);
    expect(phase(sim)).toBe('stopped');
    expect(['arriving', 'here']).toContain(rosalie(sim).presence);
  });

  it.each(FEASTS)(
    '%s: levés à 15 h, ils la trouvent à son poste, pas au milieu des voies',
    (_, day) => {
      const sim = quietAubrune(content, 500, day, AFTER);
      remember(contextOf(sim), EN_GARE, false, 'duo');
      sim.world.minutes = 900;
      wait(sim, 2.5);
      const { x, y, presence } = rosalie(sim);
      expect(presence).toBe('here');
      wait(sim, 1);
      expect(Math.hypot(rosalie(sim).x - x, rosalie(sim).y - y)).toBeLessThan(0.5);
    },
  );
});

describe('la commande et le courrier du samedi (BC02, BC04)', () => {
  it('rame encore à quai, Rosalie appelée: le carnet dit pourquoi c’est fini', () => {
    const head = (sim: Sim): string => orderReminder(content, sim.world, AUBRUNE)?.head ?? '';
    const before = dayAt(SATURDAY, 870);
    expect(head(before)).toMatch(/le train est là/);
    expect(head(dayAt(SATURDAY, 877))).toMatch(/Rosalie.*remonte dans son train/);
    expect(head(dayAt(SATURDAY, 885))).toMatch(/jour \d+/);
  });

  it('le duo est ailleurs: le train du samedi apporte quand même le courrier', () => {
    const own = aubruneContent();
    const sim = quietAubrune(own, 700, SATURDAY - 1, AFTER);
    const away = own.places['essai-halte'];
    if (away === undefined) throw new Error('essai-halte');
    remember(contextOf(sim), EN_GARE, false, 'duo');
    sim.world.places['essai-halte'] = createPlaceState(own, away);
    sim.world.common.place = 'essai-halte';
    const mail = (): string[] =>
      lettersIn(own, sim.world, AUBRUNE, ORDERS.mailWaiting).map((letter) => letter.id);
    wait(sim, 1.5);
    expect(mail(), 'vendredi').toEqual([]);
    sim.world.common.day = SATURDAY;
    wait(sim, 1.5);
    expect(sim.world.common.place).toBe('essai-halte');
    expect(mail().length, 'samedi').toBeGreaterThan(0);
    expect(deskOpen(sim, AUBRUNE)).toBe(true);
  });

  const CLOSINGS: readonly (readonly [string, number, number])[] = [
    ['samedi ordinaire', SATURDAY, 876],
    ...FEASTS.map(([feast, day]) => [feast, day, 880] as const),
  ];
  it.each(CLOSINGS)(
    '%s: l’écran dit l’heure vraie où le guichet ferme (BE01)',
    (_, day, closes) => {
      const sim = dayAt(day, 700);
      remember(contextOf(sim), dueKey(AUBRUNE), day, 'duo');
      expect(orderScreenModel(content, sim.world, 0, AUBRUNE)?.closesAt).toBe(closes);
      sim.world.minutes = closes - 1;
      expect(deskOpen(sim, AUBRUNE)).toBe(true);
      sim.world.minutes = closes;
      expect(deskOpen(sim, AUBRUNE)).toBe(false);
      expect(orderScreenModel(content, sim.world, 0, AUBRUNE)).toMatchObject({
        closesAt: null,
        closed: true,
      });
      const desk = content.places[AUBRUNE]?.orders?.desk;
      for (const says of Object.values(desk?.says ?? {})) expect(says).not.toMatch(/je repars/i);
    },
  );
});

describe('ses autres répliques suivent la fête (BE06, BE07)', () => {
  const texts = (id: string): Record<string, string> =>
    Object.fromEntries(
      Object.entries(content.places[AUBRUNE]?.dialogues.find((d) => d.id === id)?.nodes ?? {}).map(
        ([name, n]) => [name, n.kind === 'line' ? n.text : ''],
      ),
    );
  /** Les nœuds lus en lui parlant, jusqu'au bout. */
  const read = (sim: Sim, option?: string): string[] => {
    expect(startTalk(contextOf(sim), 0, 'rosalie')).toBe(true);
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      const talk = sim.world.players[0].talk;
      if (talk === null) break;
      seen.push(`${talk.dialogue}#${talk.node}`);
      const choice = talkView(content, sim.world, 0)?.options.find((o) => o.id === option);
      act(sim, 0, choice ? { type: 'talk_choose', option: choice.id } : { type: 'talk_next' });
    }
    return seen;
  };

  it('le palmarès passé, elle ne l’attend plus', () => {
    const sim = dayAt(41, 1100);
    const all = (): string[] => [1, 2, 3].flatMap(() => read(sim));
    expect(all()).toEqual(['l1', 'l2', 'l3'].map((n) => `rosalie-fete-soupe#${n}`));
    remember(contextOf(sim), 'scenes.aubrune.tous-premiers', 41, 'duo');
    expect(all()).toEqual(['l1-apres', 'l2', 'l3-apres'].map((n) => `rosalie-fete-soupe#${n}`));
    expect(texts('rosalie-fete-soupe')['l1-apres']).not.toMatch(/je reste jusqu/i);
  });

  it('la confiture: Georgette n’est au quai que si elle y est', () => {
    for (const [minutes, node] of [
      [700, 'merci'],
      [1200, 'merci-soir'],
    ] as const) {
      const sim = dayAt(13, minutes);
      const gift = content.places[AUBRUNE]?.dialogues.find((d) => d.id === 'rosalie-don-sifflet');
      if (gift === undefined) throw new Error('rosalie-don-sifflet');
      remember(contextOf(sim), onceKey(AUBRUNE, gift, 0), true, 0);
      remember(contextOf(sim), 'aubrune.lettres.interets', 'ouvert', 'duo');
      sim.world.players[0].money = 1000;
      expect(read(sim, 'prendre'), String(minutes)).toContain(`rosalie-confiture#${node}`);
    }
    const said = texts('rosalie-confiture');
    for (const node of ['merci-soir', 'refus', 'poches'])
      expect(said[node]).not.toMatch(/Georgette|quai/);
  });

  it('elle n’annonce une veillée que le jour d’une veillée', () => {
    const picked = (day: number): string | undefined => {
      const sim = quietAubrune(content, 640, day, ['acte3.fini', 'veillee.premiere']);
      both(sim, 'quai');
      sim.world.minutes = 700;
      wait(sim, 1);
      const gift = content.places[AUBRUNE]?.dialogues.find((d) => d.id === 'rosalie-don-sifflet');
      if (gift !== undefined) remember(contextOf(sim), onceKey(AUBRUNE, gift, 0), true, 0);
      return pickDialogue(sim, 0, 'rosalie')?.id;
    };
    // Le samedi 6 de la saison, puis le samedi 13 de l'automne sans concours.
    expect(picked(6)).toBe('rosalie-veillee-du-quai');
    expect(picked(41)).not.toBe('rosalie-veillee-du-quai');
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
        // La touche ne dit pas « Rien à dire »: elle redit son congé, sans s'arrêter (BC03).
        expect(talkBehaviour.refuse(sim, p, 'rosalie')).toBeNull();
        const { events } = sim;
        const before = events.length;
        expect(startTalk(contextOf(sim), p, 'rosalie')).toBe(false);
        expect(sim.world.players[p].talk).toBeNull();
        expect(events.slice(before)).toEqual([
          { type: 'talk_ended', player: p, villager: 'rosalie', farewell: 'train' },
        ]);
        // Un cadeau non plus ne la retient pas.
        const player = sim.world.players[p];
        player.toolbar[0] = { item: 'pain', count: 1 };
        player.selected = 0;
        const heard = act(sim, p, { type: 'give_gift', villager: 'rosalie' });
        expect(heard).toContainEqual({
          type: 'refused',
          player: p,
          reason: 'nothing-to-say',
          target: 'rosalie',
        });
        expect(player.toolbar[0]).toEqual({ item: 'pain', count: 1 });
        if (rosalie(sim).presence !== 'leaving') break;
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

  it('témoin: sans faute, il est admis', () => {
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
      (b) => b.do === 'say' && b.text.includes('je file l’enlever'.replace('’', "'")),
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
