// Budgets de taille des messages (ADR 0019): tenus au départ et sur un état fabriqué « au pire ».
import * as v from 'valibot';
import { afterAll, describe, expect, it } from 'vitest';
import type { SceneRun, StoryState } from '../src/donnees/schemas/scene';
import { isDish } from '../src/simulation/quetes/auteurs';
import { isCalling, missedItsHour } from '../src/simulation/scenes/attente';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { SLICES, WorldSchema } from '../src/etat/monde';
import type { Stack } from '../src/etat/joueur';
import {
  BUDGET_BYTES,
  CommonWireSchema,
  FastSchema,
  SLICE_SCHEMAS,
  type CommonWire,
} from '../src/reseau/canaux';
import {
  byteLength,
  currentPlace,
  fastMessage,
  packCommon,
  sliceMessage,
  unpackCommon,
} from '../src/reseau/tranches';
import { snapshotOf } from '../src/sauvegarde/sauvegarde';
import { gameContent, newSim } from './aides';
import { contextOf } from './aides-l3';

/** Limite du SDK par message, et budget interne de la sauvegarde (la moitié du manifeste). */
const SDK_LIMIT = 64 * 1024;
const SAVE_BUDGET = 512 * 1024;

const content = gameContent();
/** Part du budget de « commun » qui reste libre au pire: l'histoire et le calendrier grandissent. */
const COMMON_FREE = 0.15;
/** Octets que peut prendre, dans la progression, qui a mis la main aux étapes ouvertes (`work`). */
const HANDS_MAX = 2560;

/** Le même contenu, où le lieu de l'état au pire a ses huit annonces, au bout d'un long calendrier. */
function withCalendar(world: ReturnType<typeof newSim>['world']): typeof content {
  const model = Object.values(content.time.events)
    .flat()
    .find((e) => e.announce);
  if (model === undefined) throw new Error('aucun événement annoncé');
  const other = Array.from({ length: 100 }, (_, i) => ({ ...model, id: `autre-${String(i)}` }));
  const announced = (world.common.outlook?.events ?? []).map((id) => ({ ...model, id }));
  const events = { ...content.time.events, [world.common.place]: [...other, ...announced] };
  return { ...content, time: { ...content.time, events } };
}

/**
 * L'histoire au plus chargé: une scène en plein geste à deux, la caméra posée, huit scènes rangées
 * qui attendent ailleurs, une rame appelée, la file pleine, un départ et une fin de chapitre.
 * Les noms sont les plus longs d'Aubrune.
 */
function worstStory(): StoryState {
  const tick = 9_999_999;
  const run = (id: string): SceneRun => ({
    id,
    place: 'combe-veilleuse',
    beat: 19,
    since: tick,
    roleA: 1,
    read: [false, false],
    parts: [false, false],
    camera: { focus: { point: 'halte-p-guichet' }, until: tick },
    fade: 'clear',
  });
  return {
    tracked: ['la-fete-des-barrieres-fleuries', 'la-fete-des-barrieres-fleuries'],
    scene: {
      ...run('la-repetition-de-la-fanfare'),
      readAt: tick,
      gestures: [
        // Un choix raté d'un côté, un geste tenu de l'autre: la paire la plus longue.
        { down: false, since: null, tried: 3 },
        { down: true, since: tick, offSince: tick },
      ],
    },
    queue: Array.from({ length: 4 }, () => 'la-veillee-du-premier-train'),
    paused: Array.from({ length: SCENE_WAITING.max }, () => run('le-lumignon-de-la-barriere')),
    train: {
      event: 'depart-du-train-du-samedi',
      place: 'combe-veilleuse',
      scene: 'la-repetition-de-la-fanfare',
      from: 123_456.789012345,
      to: 123_456.789012345,
      while: 'aubrune.autorail.en-gare',
    },
    departure: {
      to: 'combe-veilleuse',
      since: tick,
      ending: 'a-suivre-combe-veilleuse',
      arrival: { kind: 'night', minute: 480, wakeAt: 85 },
    },
    ending: { place: 'combe-veilleuse', id: 'a-suivre-combe-veilleuse', closed: [false, false] },
  };
}

/** Le pire que les règles du jalon 1 permettent: sacs pleins, sol jonché, mémoire et collections remplies. */
function worstCase(): ReturnType<typeof newSim> {
  const sim = newSim(content);
  const full: Stack = { item: 'hache-forgee', count: 1, wear: 120 };
  for (const player of sim.world.players) {
    player.toolbar = player.toolbar.map(() => ({ ...full }));
    player.bag = {
      id: 'malle-a-bretelles',
      slots: Array.from({ length: 20 }, () => ({ ...full })),
    };
    player.look = {
      shape: 'adult-medium',
      skin: 3,
      pieces: ['body', 'head', 'hair', 'top', 'bottom', 'shoes', 'hat', 'glasses', 'accessory'].map(
        (slot) => ({
          slot: slot as 'body',
          id: `${slot}-piece-au-nom-long-00`,
          colors: [10, 20, 30],
        }),
      ),
    };
    player.talk = { villager: 'cheffe-de-gare', dialogue: 'accueil', node: 'question' };
    player.gesture = { clip: 'reach-up', target: 'pommier', until: 999_999, long: false };
  }
  const place = currentPlace(sim.world);
  for (let i = 0; i < 80; i++)
    place.ground.push({ id: i, stack: { item: 'planche', count: 10 }, x: 12.345, y: 23.456 });
  for (let i = 0; i < 200; i++) {
    place.placed.push({ id: `pose-${i}`, type: 'banc', x: 12.5, y: 23.5, rotation: 1 });
    place.objects[`pose-${i}`] = { sit: [0, 1] };
  }
  for (let i = 0; i < 20; i++)
    place.villagers[`habitant-${i}`] = {
      met: [true, true],
      talkingWith: null,
      body: { x: 1, y: 1, facing: 0, speed: 0 },
    };
  // Les cinq silences annoncés par l'hôte (`simulation/ambiance/`).
  place.calm = Array.from({ length: 5 }, (_, i) => [
    1_798_000_000 + i * 300,
    1_798_000_145 + i * 300,
  ]);
  place.theme = 1_798_000_000;
  // Et les cinq de l'ambiance, écrits pour une scène (`simulation/ambiance/silence.ts`).
  place.hush = Array.from({ length: 5 }, (_, i) => [
    1_798_000_000 + i * 300,
    1_798_000_120 + i * 300,
  ]);
  sim.world.common.story = worstStory();
  sim.world.common.outlook = {
    weather: 'overcast',
    events: Array.from({ length: 8 }, (_, i) => `veillee-du-quai-printemps-${String(i)}`),
  };
  sim.world.common.chest = 9_999_999;
  const progress = sim.world.progress;
  for (let i = 0; i < 300; i++)
    progress.memory[`essai-gare.sujet-${i}.detail`] = { v: `valeur-${i}`, by: 'duo', day: 999 };
  for (let i = 0; i < 60; i++) progress.bonds[`habitant-${i}`] = 9999;
  for (let i = 0; i < 40; i++)
    progress.quests[`suite-de-quetes-${i}`] = {
      chapter: 'chapitre-final',
      step: 'derniere-etape',
      done: true,
    };
  for (let i = 0; i < 8; i++)
    progress.collections[`collection-${i}`] = Array.from({ length: 40 }, (_, n) => `entree-${n}`);
  return sim;
}

let TAILLES_AU_PIRE: Record<string, number> = {};

describe('tailles des messages', () => {
  afterAll(() => {
    // Relevé pour les comptes rendus et l'ADR 0019 (lu par `pnpm test -- --reporter=verbose`).
    process.stdout.write(`tailles au pire (octets): ${JSON.stringify(TAILLES_AU_PIRE)}\n`);
  });

  it('tiennent leur budget au départ, et chaque tranche passe son schéma', () => {
    const sim = newSim(content);
    for (const slice of SLICES) {
      const message = sliceMessage(sim.world, slice);
      expect(
        v.safeParse(SLICE_SCHEMAS[slice], JSON.parse(JSON.stringify(message))).success,
        slice,
      ).toBe(true);
      expect(byteLength(message), slice).toBeLessThanOrEqual(BUDGET_BYTES[slice]);
    }
    const fast = fastMessage(sim.world, content, -1);
    expect(v.safeParse(FastSchema, JSON.parse(JSON.stringify(fast))).success).toBe(true);
    expect(byteLength(fast)).toBeLessThanOrEqual(BUDGET_BYTES.fast);
  });

  it('tiennent leur budget sur l’état au pire', () => {
    const sim = worstCase();
    // L'état au pire respecte les bornes des schémas: c'est bien un état que le jeu peut atteindre.
    expect(v.safeParse(WorldSchema, sim.world).success).toBe(true);
    const sizes: Record<string, number> = {};
    for (const slice of SLICES) {
      // « commun » se mesure plus bas, tel qu'il voyage.
      if (slice === 'common') continue;
      sizes[slice] = byteLength(sliceMessage(sim.world, slice));
      expect(sizes[slice], slice).toBeLessThanOrEqual(BUDGET_BYTES[slice]);
    }
    sizes.fast = byteLength(fastMessage(sim.world, content, 123_456));
    expect(sizes.fast).toBeLessThanOrEqual(BUDGET_BYTES.fast);
    // La scène et la rame sont au lieu courant, le plus long nom des lieux livrés.
    sim.world.common.place = 'combe-veilleuse';
    // « commun » voyage avec ses annonces par leur rang: c'est cette taille que l'hôte mesure.
    // Les scènes rangées voyagent par leur rang: il leur faut des fiches, celles d'Aubrune.
    const { aubrune } = content.places;
    if (aubrune === undefined) throw new Error('aubrune');
    const calendar = {
      ...withCalendar(sim.world),
      places: { ...content.places, 'combe-veilleuse': aubrune },
    };
    const wire = packCommon(sliceMessage(sim.world, 'common'), calendar);
    sizes.common = byteLength(wire);
    expect(sizes.common).toBeLessThanOrEqual(BUDGET_BYTES.common * (1 - COMMON_FREE));
    const received = v.parse(CommonWireSchema, JSON.parse(JSON.stringify(wire)));
    expect(unpackCommon(received.common, calendar)).toEqual(
      sliceMessage(sim.world, 'common').common,
    );
    // Aucun budget n'approche la limite du SDK: un message refusé n'arrête jamais la partie.
    for (const budget of Object.values(BUDGET_BYTES))
      expect(budget).toBeLessThanOrEqual(SDK_LIMIT / 2);
    expect(Object.fromEntries(Object.entries(sizes).map(([k, n]) => [k, n > 0]))).toEqual({
      common: true,
      players: true,
      progress: true,
      place: true,
      fast: true,
    });
    // À l'embarquement, une scène encore en cours et le trajet voyagent ensemble.
    sim.world.common.phase = 'boarding';
    sim.world.common.travel = {
      to: 'combe-veilleuse',
      boarded: [false, false],
      loaded: [false, false],
      since: null,
    };
    sizes.commonBoarding = byteLength(packCommon(sliceMessage(sim.world, 'common'), calendar));
    expect(sizes.commonBoarding).toBeLessThanOrEqual(BUDGET_BYTES.common * (1 - COMMON_FREE));
    TAILLES_AU_PIRE = sizes;
  });

  it('« commun » tient aussi avec le dernier appel d’une scène rangée, partout où il part', () => {
    const sim = worstCase();
    const real = withCalendar(sim.world);
    // Les scènes d'Aubrune sous le plus long nom de lieu: le rang et le temps y ont deux chiffres.
    const aubrune = real.places.aubrune;
    if (aubrune === undefined) throw new Error('aubrune');
    sim.world.common.place = 'combe-veilleuse';
    const full = {
      ...withCalendar(sim.world),
      places: { ...real.places, 'combe-veilleuse': aubrune },
    };
    const story = sim.world.common.story;
    const def = aubrune.scenes['le-lumignon-de-la-barriere'];
    const run = story?.paused?.[0];
    if (story === undefined || run === undefined || def === undefined) throw new Error('scène');
    Object.assign(run, { beat: 4, parts: [true, true] });
    // L'hôte la marque lui-même: son heure est passée, la fête est finie.
    sim.world.minutes = 200;
    missedItsHour({ ...contextOf(sim), content: full }, def, run);
    expect(isCalling(run)).toBe(true);
    // Le temps le plus long qu'une fiche permette (200 temps, `SceneSchema`), pour chaque scène rangée.
    for (const shelved of story.paused ?? []) shelved.beat = 199;
    const size = (): number => byteLength(packCommon(sliceMessage(sim.world, 'common'), full));
    const wire = packCommon(sliceMessage(sim.world, 'common'), full);
    // Un nombre par scène rangée, et chacun rend la même scène.
    expect(wire.common.story?.paused?.map((code) => typeof code)).toEqual(
      Array.from({ length: SCENE_WAITING.max }, () => 'number'),
    );
    const back = unpackCommon(wire.common, full).story?.paused ?? [];
    expect(back.map(({ id, beat, roleA, parts }) => ({ id, beat, roleA, parts }))).toEqual(
      story.paused?.map(({ id, beat, roleA, parts }) => ({ id, beat, roleA, parts })),
    );
    const called = size();
    expect(called).toBeLessThanOrEqual(BUDGET_BYTES.common * (1 - COMMON_FREE));
    sim.world.common.travel = {
      to: 'combe-veilleuse',
      boarded: [false, false],
      loaded: [false, false],
      since: null,
    };
    sim.world.common.phase = 'boarding';
    expect(size()).toBeLessThanOrEqual(BUDGET_BYTES.common * (1 - COMMON_FREE));
    process.stdout.write(`« commun » au pire avec un dernier appel: ${String(called)} octets\n`);
  });

  /**
   * Le vrai pire de « commun »: l'histoire au plus chargé, et chaque nombre aussi long qu'une longue
   * partie peut l'écrire (92 heures de jeu, le jour 999, une graine de 32 bits), un joueur au noir.
   */
  function longestCommon(): { sim: ReturnType<typeof newSim>; full: typeof content } {
    const sim = worstCase();
    const real = withCalendar(sim.world);
    const aubrune = real.places.aubrune;
    const story = sim.world.common.story;
    if (aubrune === undefined || !story?.scene) throw new Error('histoire');
    sim.world.common.place = 'combe-veilleuse';
    // Les scènes d'Aubrune sous le plus long nom de lieu.
    const full = {
      ...withCalendar(sim.world),
      places: { ...real.places, 'combe-veilleuse': aubrune },
    };
    sim.world.tick = 9_999_999;
    sim.world.seed = 4_294_967_295;
    sim.world.common.day = 999;
    sim.world.common.weather = 'overcast';
    story.scene.heldAt = 9_999_999;
    return { sim, full };
  }
  const LIMIT = BUDGET_BYTES.common * (1 - COMMON_FREE);

  it('« commun » au vrai pire: en jeu, avec un dernier appel, à l’embarquement (QA04)', () => {
    const { sim, full } = longestCommon();
    const size = (): number => byteLength(packCommon(sliceMessage(sim.world, 'common'), full));
    const sizes: Record<string, number> = { jeu: size() };
    const run = sim.world.common.story?.paused?.[0];
    const def = full.places['combe-veilleuse']?.scenes['le-lumignon-de-la-barriere'];
    if (run === undefined || def === undefined) throw new Error('scène');
    Object.assign(run, { beat: 4, parts: [true, true] });
    sim.world.minutes = 200;
    missedItsHour({ ...contextOf(sim), content: full }, def, run);
    expect(isCalling(run)).toBe(true);
    run.beat = 14;
    sizes.appel = size();
    sim.world.common.phase = 'boarding';
    sim.world.common.travel = {
      to: 'combe-veilleuse',
      boarded: [false, false],
      loaded: [false, false],
      since: null,
    };
    sizes.embarquement = size();
    process.stdout.write(`« commun » au vrai pire (octets): ${JSON.stringify(sizes)}\n`);
    for (const [when, bytes] of Object.entries(sizes))
      expect(bytes, when).toBeLessThanOrEqual(LIMIT);
  });

  /** Le vrai pire d'un trajet: parti d'Aubrune en pleine fête, tout ce que l'hôte en garde encore. */
  function longestTravel(): ReturnType<typeof longestCommon> {
    const { sim, full } = longestCommon();
    const { common } = sim.world;
    const { story } = common;
    if (!story?.scene || story.train === undefined) throw new Error('histoire');
    // Demain dans le lieu quitté: ces annonces n'ont pas de rang dans le calendrier d'arrivée.
    const left = (content.time.events.aubrune ?? []).map((e) => e.id);
    const events = left.sort((a, b) => b.length - a.length).slice(0, 8);
    expect(events).toHaveLength(8);
    common.outlook = { weather: 'overcast', events };
    story.scene.place = 'aubrune';
    story.train.place = 'aubrune';
    common.phase = 'travel';
    common.travel = {
      to: common.place,
      boarded: [true, true],
      loaded: [false, false],
      since: 9_999_999,
      heldAt: 9_999_999,
      skip: [false, true],
      arrival: { kind: 'night', minute: 1439, wakeAt: 100 },
    };
    expect(v.safeParse(WorldSchema, sim.world).success).toBe(true);
    return { sim, full };
  }

  it('« commun » en plein trajet ne dit rien du lieu quitté, et tient (QF02)', () => {
    const { sim, full } = longestTravel();
    const { common } = sim.world;
    const send = (): CommonWire => packCommon(sliceMessage(sim.world, 'common'), full);
    const trip = send();
    const sizes: Record<string, number> = { trajet: byteLength(trip) };
    // La descente: demain est déjà celui du nouveau lieu, l'histoire se range au retour du jour.
    common.phase = 'arrival';
    common.travel = {
      to: common.place,
      boarded: [true, true],
      loaded: [true, true],
      since: 9_999_999,
    };
    common.outlook = {
      weather: 'overcast',
      events: Array.from({ length: 8 }, (_, i) => `veillee-du-quai-printemps-${String(i)}`),
    };
    const landing = send();
    sizes.descente = byteLength(landing);
    // Le jour est revenu mais un joueur est encore au noir: l'hôte n'a pas encore rangé la scène.
    common.phase = 'day';
    common.travel = null;
    const back = send();
    sizes.retour = byteLength(back);
    process.stdout.write(`« commun » au pire d’un trajet (octets): ${JSON.stringify(sizes)}\n`);
    for (const [when, bytes] of Object.entries(sizes))
      expect(bytes, when).toBeLessThanOrEqual(LIMIT);
    expect(trip.common).not.toHaveProperty('outlook');
    expect(landing.common.outlook?.events).toHaveLength(8);
    for (const { common: wire } of [trip, landing, back]) {
      expect(wire.story?.scene).toBeNull();
      expect(wire.story).not.toHaveProperty('train');
      // Ce qui n'est pas du lieu quitté part toujours.
      expect(wire.story?.tracked).toEqual(common.story?.tracked);
      expect(wire.story?.ending).toEqual(common.story?.ending);
    }
    expect(trip.common.travel).toMatchObject({ heldAt: 9_999_999, skip: [false, true] });
  });

  it('la scène en cours voyage par son rang et revient telle quelle, rang inconnu compris', () => {
    const { sim, full } = longestCommon();
    const story = sim.world.common.story;
    if (!story?.scene) throw new Error('scène');
    const trip = (): { wire: ReturnType<typeof packCommon>; back: unknown; sent: unknown } => {
      const message = sliceMessage(sim.world, 'common');
      const wire = v.parse(CommonWireSchema, JSON.parse(JSON.stringify(packCommon(message, full))));
      return { wire, back: unpackCommon(wire.common, full), sent: message.common };
    };
    const known = trip();
    expect(known.wire.common.story?.scene?.id).toBeTypeOf('number');
    // La file, toujours vide pour l'invité, ne voyage pas; il la retrouve vide.
    expect(known.wire.common.story).not.toHaveProperty('queue');
    expect(known.back).toEqual(known.sent);
    // Une scène sans fiche garde son nom; celle d'un autre lieu ne part jamais (AJ07).
    story.scene.id = 'une-scene-sans-fiche';
    expect(trip().wire.common.story?.scene?.id).toBe('une-scene-sans-fiche');
    expect(trip().back).toEqual(trip().sent);
    Object.assign(story.scene, { id: 'le-lumignon-de-la-barriere', place: 'aubrune' });
    expect(trip().wire.common.story?.scene).toBeNull();
    expect(trip().back).toEqual(trip().sent);
    story.scene = null;
    expect(trip().back).toEqual(trip().sent);
  });

  it('qui a mis la main aux étapes ouvertes: peu de place dans la progression, même au pire', () => {
    const sim = worstCase();
    const { quests } = sim.world.progress;
    const size = (): number => byteLength(sliceMessage(sim.world, 'progress'));
    // Pire que le jeu: dans chaque suite d'Aubrune, l'acte le plus long a toutes ses étapes ouvertes.
    const lines = Object.values(content.places.aubrune?.quests ?? {});
    const busiest = lines.map((line) => {
      const acts = line.chapters.map((c) => c.steps.map((s) => s.id));
      return { line, steps: acts.reduce((a, b) => (b.join().length > a.join().length ? b : a)) };
    });
    // Elles prennent la place d'autant de suites fabriquées: quarante en tout, comme au pire.
    for (const id of Object.keys(quests).slice(0, busiest.length))
      Reflect.deleteProperty(quests, id);
    for (const { line, steps } of busiest)
      quests[line.id] = { chapter: line.chapters[0]?.id ?? '', step: steps[0] ?? '', done: false };
    const without = size();
    for (const { line, steps } of busiest) {
      const quest = quests[line.id];
      // Les plats attendus en remise ont leur propre clé, chacun le sien (`plat:`).
      const open = line.chapters.flatMap((c) => c.steps).filter((s) => steps.includes(s.id));
      const dishes = open
        .flatMap((s) => s.done)
        .flatMap((c) =>
          c.type === 'deliver' && isDish(content, c.item) ? [`plat:${c.item}`] : [],
        );
      const keys = [...steps, ...dishes];
      if (quest !== undefined) quest.work = Object.fromEntries(keys.map((id) => [id, [0, 1]]));
    }
    const kept = Object.values(quests).flatMap((quest) => Object.keys(quest.work ?? {}));
    expect(kept.filter((key) => key.startsWith('plat:')).length).toBeGreaterThan(0);
    expect(v.safeParse(WorldSchema, sim.world).success).toBe(true);
    const share = size() - without;
    expect(lines.length).toBeGreaterThan(15);
    expect(share).toBeLessThanOrEqual(HANDS_MAX);
    expect(size()).toBeLessThanOrEqual(BUDGET_BYTES.progress);
    process.stdout.write(
      `progression au pire: ${String(size())} octets, dont ${String(share)} pour qui a mis la main\n`,
    );
  });

  it('gardent la sauvegarde au pire sous son budget', () => {
    expect(byteLength(snapshotOf(worstCase().world).data)).toBeLessThanOrEqual(SAVE_BUDGET);
  });

  it('ne transmettent pas les champs du canal rapide dans les tranches lentes', () => {
    const sim = newSim(content);
    const players = sliceMessage(sim.world, 'players').players;
    expect(Object.keys(players[0])).not.toContain('body');
    expect(Object.keys(players[0])).not.toContain('needs');
    const villager = sliceMessage(sim.world, 'place').place.villagers['cheffe-de-gare'];
    expect(villager).toEqual({ met: [false, false], talkingWith: null });
  });
});
