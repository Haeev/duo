// L'heure s'arrête pendant une scène d'histoire (cahier 4.3, AR25), et ses deux écarts: un train qui
// roule finit son mouvement, une scène que personne ne regarde ou n'essaie plus ne retient rien.
import { describe, expect, it } from 'vitest';
import { NEED_IDS } from '../src/donnees/schemas/communs';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { tram } from '../src/simulation/tramway/porte';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  open,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const content = aubruneContent();
const SATURDAY = 6;

function phase(sim: Sim): string | null {
  const pool: TrainPose[] = [];
  return pool.slice(0, trainPoses(sim, AUBRUNE, sim.world.minutes, pool))[0]?.phase ?? null;
}

describe('pendant une scène jouée à deux', () => {
  it('le train du samedi attend l’accueil, puis arrive: il n’est pas raté', () => {
    const sim = quietAubrune(content, 595.5, SATURDAY);
    both(sim, 'quai');
    queueScene(contextOf(sim), 'firmin-en-pantoufles', 0, HOOKS);
    wait(sim, 0.1);
    const { minutes } = sim.world;
    playThrough(sim, 'firmin-en-pantoufles', {
      lineSeconds: 6,
      visit: () => {
        expect(phase(sim)).toBeNull();
        expect(sim.world.minutes).toBe(minutes);
      },
    });
    const seen = new Set<string | null>();
    for (let i = 0; i < 60; i++) {
      wait(sim, 0.5);
      seen.add(phase(sim));
    }
    expect([...seen]).toEqual([null, 'arriving', 'stopped']);
  });

  it('le congé de Rosalie arrive après l’appel du registre, une seule fois', () => {
    const day = 55;
    // Elle ne quitte pas le quartier de la gare: ses seuls meubles suffisent.
    const sim = quietAubrune(stationOnly(content), 640, day, [
      'acte3.fini',
      'soupe.fini',
      'veillee.premiere',
    ]);
    both(sim, 'quai');
    wait(sim, 1);
    // La rame du matin est repartie sans elle; il est presque 22 h, l'heure où elle rentre.
    sim.world.minutes = 880;
    wait(sim, 1);
    sim.world.minutes = 1319.5;
    const story = sim.world.common.story;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    queueScene(contextOf(sim), 'l-appel-du-registre', 0, HOOKS);
    const life = (): string | undefined =>
      sim.world.places[AUBRUNE]?.villagers.rosalie?.life?.presence;
    playThrough(sim, 'l-appel-du-registre', {
      lineSeconds: 5,
      visit: () => {
        expect(life()).toBe('here');
      },
    });
    let left = 0;
    for (let i = 0; i < 150 * 30; i++) {
      // Rien d'autre ne se joue: on regarde seulement l'heure passer.
      if (sceneNow(sim) !== null) Object.assign(sim.world.common.story ?? {}, { scene: null });
      stepHeld(sim, []);
      left += sim.events.filter((e) => e.type === 'villager_left').length;
    }
    expect(left).toBe(1);
    expect(life()).toBe('away');
  });
});

describe('les écarts', () => {
  it('un train en marche finit d’arriver, les besoins restent figés; à quai, l’heure s’arrête', () => {
    const sim = quietAubrune(content, 600, SATURDAY);
    both(sim, 'quai');
    wait(sim, 0.1);
    expect(phase(sim)).toBe('arriving');
    queueScene(contextOf(sim), 'firmin-en-pantoufles', 0, HOOKS);
    wait(sim, 0.1);
    const { hunger } = sim.world.players[0].needs;
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([true, false]);
    for (let i = 0; i < 60 && phase(sim) === 'arriving'; i++) wait(sim, 0.5);
    expect(phase(sim)).toBe('stopped');
    expect(sceneNow(sim)?.id).toBe('firmin-en-pantoufles');
    const { minutes } = sim.world;
    wait(sim, 3);
    expect(sim.world.minutes).toBeCloseTo(minutes, 1);
    expect(sim.world.players[0].needs.hunger).toBe(hunger);
  });

  it('une rame du tramway qui a son heure à elle (`ownClock`) ne la retient pas', () => {
    const real = tram.now();
    if (real === null) throw new Error('tramway fermé');
    const pose = { event: 'rame', phase: 'leaving', moving: true, vehicles: [] };
    const stands = (...poses: object[]): boolean => {
      const sim = quietAubrune(content, 700, 3);
      both(sim, 'quai');
      queueScene(contextOf(sim), 'firmin-en-pantoufles', 0, HOOKS);
      wait(sim, 0.1);
      expect(sceneHolds(contextOf(sim))).toBe(true);
      sim.world.minutes += 1;
      const ramePoses = (_c: unknown, _p: unknown, _m: unknown, pool: object[]): number => {
        pool.splice(0, pool.length, ...poses);
        return poses.length;
      };
      tram.provide({ ...real, ramePoses });
      try {
        return clockStands(contextOf(sim));
      } finally {
        tram.provide(real);
      }
    };
    expect(stands(pose), 'sans heure à elle, elle finit son mouvement').toBe(false);
    expect(stands({ ...pose, ownClock: true })).toBe(true);
    expect(stands({ ...pose, ownClock: true }, pose), 'une autre rame suit l’heure du jeu').toBe(
      false,
    );
  });

  it('une scène sans personne devant elle ne retient ni l’heure ni les besoins', () => {
    const sim = quietAubrune(content, 311.8, 3);
    both(sim, 'pn-s');
    queueScene(contextOf(sim), 'la-pose-longue', 0, HOOKS);
    wait(sim, 0.2);
    expect(clockStands(contextOf(sim))).toBe(true);
    // L'un reste, l'autre part: la même heure pour les deux, arrêtée.
    for (const p of [0, 1] as const) {
      expect(clockStands(contextOf(sim))).toBe(true);
      Object.assign(sim.world.players[p].body, { x: 40 + p, y: 160 });
    }
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
  });

  it('90 secondes sans essai, pas une de moins: figé à 89 s, reparti à 91 s', () => {
    // Décision du client, question 70 du suivi, 29 décembre 2026: ce nombre ne change pas sans elle.
    expect(SCENE_WAITING.untriedSeconds).toBe(90);
    const sim = quietAubrune(stationOnly(content), 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    const beat = content.places[AUBRUNE]?.scenes['la-draisine']?.beats[4];
    if (beat?.do !== 'await') throw new Error('la draisine n’attend plus de geste');
    both(sim, 'n2');
    // Un essai, relâché aussitôt: le délai part de là.
    stepHeld(sim, [0, 1]);
    for (let i = 0; i < 15; i++) stepHeld(sim, []);
    const { hunger } = sim.world.players[0].needs;
    const { minutes } = sim.world;
    wait(sim, 88.8);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([true, true]);
    expect(sim.world.minutes).toBe(minutes);
    expect(sim.world.players[0].needs.hunger).toBe(hunger);
    wait(sim, 2);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
    expect(sim.world.minutes).toBeGreaterThan(minutes);
    expect(sim.world.players[0].needs.hunger).toBeLessThan(hunger);
  });

  it.each(['un essai puis plus rien', 'personne n’a jamais essayé'])(
    'les trois jauges des deux joueurs: figées à 89 s, reparties à 91 s (%s)',
    (how) => {
      const sim = quietAubrune(stationOnly(content), 700, 3);
      queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
      both(sim, 'n2');
      playThrough(sim, 'la-draisine', { until: 4 });
      both(sim, 'n2');
      if (how === 'un essai puis plus rien') {
        stepHeld(sim, [0, 1]);
        for (let i = 0; i < 15; i++) stepHeld(sim, []);
      }
      const gauges = (): number[] =>
        sim.world.players.flatMap(({ needs }) => NEED_IDS.map((id) => needs[id]));
      const before = gauges();
      const { minutes } = sim.world;
      wait(sim, 88.8);
      expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([true, true]);
      expect(sim.world.minutes).toBe(minutes);
      expect(gauges()).toEqual(before);
      wait(sim, 2);
      expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
      expect(sim.world.minutes).toBeGreaterThan(minutes);
      gauges().forEach((now, i) => {
        expect(now, `jauge ${String(i)}`).toBeLessThan(before[i] ?? 0);
      });
    },
  );

  it('très en retard, un essai puis plus rien: l’heure repart, et l’abandon ne vient pas avant (AE02)', () => {
    const sim = quietAubrune(stationOnly(content), 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    // Au-delà des 120 minutes: rien d'autre que les essais ne la garde.
    sim.world.minutes = 355 + SCENE_WAITING.onStageMinutes + 1;
    for (let i = 0; i < 15; i++) stepHeld(sim, [0]);
    let stopped = 0;
    let dropped: number | null = null;
    for (let i = 0; i < 100 * 30 && dropped === null; i++) {
      if (clockStands(contextOf(sim))) stopped = i / 30;
      stepHeld(sim, []);
      if (sim.events.some((e) => e.type === 'scene_ended')) dropped = i / 30;
    }
    expect(stopped).toBeGreaterThan(SCENE_WAITING.untriedSeconds - 2);
    expect(dropped ?? 0).toBeGreaterThanOrEqual(stopped);
    expect(dropped ?? Infinity).toBeLessThan(SCENE_WAITING.untriedSeconds + 2);
  });

  it('très en retard, un choix qu’on cherche à deux arrête l’heure: la scène reste (AE02)', () => {
    const late = aubruneContent((files) => {
      const levers = files['lieux/aubrune/scenes/les-leviers.json'];
      Object.assign(levers ?? {}, {
        trigger: { at: null, when: [{ type: 'time_is', from: 600, to: 660 }], repeat: 'daily' },
      });
    });
    const sim = quietAubrune(stationOnly(late, 'po'), 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    moveTo(sim, 0, 'poste-cabine-leviers');
    moveTo(sim, 1, 'pg0');
    sim.world.minutes = 660 + SCENE_WAITING.onStageMinutes + 5;
    wait(sim, SCENE_WAITING.untriedSeconds + 30);
    expect(clockStands(contextOf(sim))).toBe(true);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    // L'un s'en va: plus personne ne cherche, elle s'arrête.
    moveTo(sim, 1, 'portail');
    wait(sim, 5);
    expect(sceneNow(sim)).toBeNull();
  });

  /** La draisine, où le second reste au point au lieu de pomper, son heure dite ou non. */
  function standing(trigger: object | null): Sim {
    const stands = aubruneContent((files) => {
      const def = files['lieux/aubrune/scenes/la-draisine.json'];
      const beats = def?.beats as { parts?: { gesture?: object }[] }[] | undefined;
      const part = beats?.[4]?.parts?.[1];
      if (def === undefined || part === undefined) throw new Error('la draisine a changé');
      part.gesture = { type: 'stand', point: 'n2', seconds: 30 };
      if (trigger !== null) Object.assign(def, { trigger });
    });
    const sim = quietAubrune(stationOnly(stands), 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'n2');
    wait(sim, 1);
    expect(sceneNow(sim)?.gestures?.[1].down, 'il se tient au point').toBe(true);
    return sim;
  }

  it('se tenir au point n’est pas un essai sans fin: l’heure repart (AE03)', () => {
    const sim = standing(null);
    const { minutes } = sim.world;
    wait(sim, SCENE_WAITING.untriedSeconds - 5);
    expect(sim.world.minutes).toBe(minutes);
    wait(sim, 10);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
    expect(sim.world.minutes).toBeGreaterThan(minutes);
    // Celui qui a la touche essaie: elle s'arrête de nouveau.
    for (let i = 0; i < 15; i++) stepHeld(sim, [0]);
    expect(clockStands(contextOf(sim))).toBe(true);
  });

  it('ni une raison de garder une scène bien après son heure (AE03)', () => {
    const when = [{ type: 'time_is', from: 600, to: 720 }];
    const sim = standing({ at: null, when, repeat: 'daily' });
    sim.world.minutes = 720 + SCENE_WAITING.onStageMinutes + 5;
    wait(sim, SCENE_WAITING.untriedSeconds + 5);
    expect(sceneNow(sim)).toBeNull();
  });

  it('le point quitté et repris en boucle ne fige pas l’heure: une arrivée compte, pas dix (GB04)', () => {
    const sim = standing(null);
    // Toutes les dix secondes, il sort du point et y revient.
    for (let i = 0; i < 12; i++) {
      Object.assign(sim.world.players[1].body, { x: sim.world.players[1].body.x + 8 });
      wait(sim, 1);
      moveTo(sim, 1, 'n2');
      wait(sim, 9);
    }
    expect(sceneNow(sim)?.gestures?.[1].down, 'il est au point').toBe(true);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
  });

  /** La draisine à deux gestes chacun pour soi: le premier a fini le sien, le second ne fait rien. */
  function halfDone(trigger: object | null): Sim {
    const alone = aubruneContent((files) => {
      const def = files['lieux/aubrune/scenes/la-draisine.json'];
      const beats = def?.beats as Record<string, unknown>[] | undefined;
      if (def === undefined || beats?.[4] === undefined) throw new Error('la draisine a changé');
      delete beats[4].together;
      if (trigger !== null) Object.assign(def, { trigger });
    });
    const sim = quietAubrune(stationOnly(alone), 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'n2');
    const first = sceneNow(sim)?.roleA ?? 0;
    for (let i = 0; i < 80; i++) stepHeld(sim, [first]);
    wait(sim, 0.5);
    expect(sceneNow(sim)?.parts).toEqual([true, false]);
    return sim;
  }

  it('un geste déjà réussi n’est plus un essai: l’heure repart (GB05)', () => {
    const sim = halfDone(null);
    const { minutes } = sim.world;
    wait(sim, SCENE_WAITING.untriedSeconds - 5);
    expect(sim.world.minutes).toBe(minutes);
    wait(sim, 10);
    expect(clockStands(contextOf(sim))).toBe(false);
    expect(sim.world.minutes).toBeGreaterThan(minutes);
  });

  it.each(['restés', 'partis'])('ni une raison de garder la scène en retard: %s (GB05)', (how) => {
    const when = [{ type: 'time_is', from: 600, to: 720 }];
    const sim = halfDone({ at: null, when, repeat: 'daily' });
    if (how === 'partis') both(sim, 'portail');
    sim.world.minutes = 720 + SCENE_WAITING.onStageMinutes + 5;
    wait(sim, SCENE_WAITING.untriedSeconds + 5);
    expect(sceneNow(sim)).toBeNull();
  });

  it('l’heure arrêtée, qui est assis ne regagne pas de sommeil; repartie, si (GB06)', () => {
    const sim = quietAubrune(stationOnly(content), 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'n2');
    // Un banc, tenu pour occupé: seule sa brique « s'asseoir » compte ici.
    const place = sim.world.places[AUBRUNE];
    const props = content.places[AUBRUNE]?.map.objects ?? [];
    const bench = props.find((o) =>
      content.props[o.type]?.bricks.some((b) => b.brick === 'sit' && b.restPerMinute > 0),
    );
    if (place === undefined || bench === undefined) throw new Error('aucun banc');
    place.objects[bench.id] = { ...place.objects[bench.id], sit: [0, null] } as never;
    sim.world.players[0].needs.sleep = 40;
    wait(sim, 5);
    expect(clockStands(contextOf(sim))).toBe(true);
    expect(sim.world.players[0].needs.sleep).toBe(40);
    wait(sim, SCENE_WAITING.untriedSeconds);
    expect(sim.world.players[0].needs.sleep).toBeGreaterThan(40);
  });

  it('un geste que personne n’essaie plus laisse repartir l’heure et les besoins', () => {
    const sim = quietAubrune(stationOnly(content), 600, 3);
    both(sim, 'quai');
    queueScene(contextOf(sim), 'la-repetition', 0, HOOKS);
    for (let i = 0; i < 200 && sceneNow(sim)?.beat !== 1; i++) {
      wait(sim, 0.5);
    }
    const beat = content.places[AUBRUNE]?.scenes['la-repetition']?.beats[1];
    if (beat?.do !== 'await') throw new Error('la répétition n’attend plus de geste');
    beat.parts.forEach((part, i) => {
      for (const c of part.done) if (c.type === 'reach') moveTo(sim, i === 0 ? 0 : 1, c.point);
    });
    wait(sim, 0.5);
    expect(clockStands(contextOf(sim))).toBe(true);
    wait(sim, SCENE_WAITING.untriedSeconds + 1);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
  });
});
