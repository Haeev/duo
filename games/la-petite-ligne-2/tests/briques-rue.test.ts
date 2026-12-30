// Briques de la rue (12-densite.md 2.1, CA-H20, CA-H22 à CA-H25): lire, écouter, nourrir,
// attendre, regarder une vitrine. Chaque élément d'essai est un meuble tiré du gabarit `meuble`,
// ajouté par le test aux données de la gare d'essai, sans une ligne de code: il paraît en jeu,
// se vise, sert chez l'hôte, et l'invité en reçoit l'effet. Graine fixe, quelques secondes.
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it, vi } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import { loadContent, type Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { validateContent } from '../src/donnees/valider';
import { DATA_SCHEMA } from '../src/etat/monde';
import { createStreetScreen } from '../src/interface/rue/ecran';
import { readCard, waitView, windowView } from '../src/interface/rue/modele';
import { strollsModel } from '../src/interface/carnet/flaneries';
import { emptyWait, waitShown } from '../src/rendu/rue/attente';
import { FLOCK_FALLBACK, FLOCKS } from '../src/rendu/rue/reglages';
import {
  birdAt,
  flockCount,
  flockSeconds,
  landingSpot,
  type BirdPose,
  type FlockGround,
} from '../src/rendu/rue/troupeau';
import { refusalText, TEXTS } from '../src/interface/textes';
import { SLICE_SCHEMAS } from '../src/reseau/canaux';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { sliceMessage } from '../src/reseau/tranches';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { aimOf } from '../src/simulation/briques/visee';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import { GameEventSchema, type GameEvent } from '../src/simulation/noyau/evenements';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { createSim, step, type Sim } from '../src/simulation/noyau/pas';
import { createWorld } from '../src/simulation/noyau/monde';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneHolds } from '../src/simulation/scenes/tenue';
import { densityOf } from '../src/simulation/rue/densite';
import { streetEarn, streetEarnedToday } from '../src/simulation/rue/gains';
import { readVariant, wishesOf } from '../src/simulation/rue/lecture';
import { STREET } from '../src/simulation/rue/reglages';
import { contextOf } from './aides-l3';
import { installDom } from './aides-dom';
import { put } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { dataFiles, MEMBERS, SEED } from './aides';
import { plan } from '../outils/nouveau';

const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const NORTH = -Math.PI / 2;
type Json = Record<string, unknown>;

/** Les cinq éléments d'essai, chacun un meuble du gabarit avec une seule brique de la rue. */
const STREET_PROPS: Record<string, { at: number; bricks: Json[] }> = {
  'colonne-essai': {
    at: 15.5,
    bricks: [
      {
        brick: 'read',
        title: 'Colonne d’affichage',
        texts: ['Bal samedi.', 'Cabaret jeudi.', 'Avis de la Compagnie.'],
        rotation: 'day',
        notebook: 'essai.colonne.lue',
      },
    ],
  },
  'musicien-essai': {
    at: 18.5,
    bricks: [{ brick: 'listen', entry: 'air-valse-de-la-minute', hours: { from: 480, to: 1200 } }],
  },
  'pigeons-essai': {
    at: 21.5,
    bricks: [
      {
        brick: 'feed',
        verb: 'Émietter du pain',
        clip: 'reach',
        seconds: 0.5,
        accepts: ['pain'],
        flock: 'pigeons',
        bond: 'pigeon-boiteux',
      },
    ],
  },
  'abri-essai': {
    at: 24.5,
    bricks: [{ brick: 'wait', what: 'la rame', every: 12, from: 360, to: 1320 }],
  },
  'vitrine-essai': {
    at: 27.5,
    bricks: [{ brick: 'browse', shop: 'buvette-de-la-gare' }],
  },
};
const ROW_Y = 27.5;
/** Un banc d'abri (attendre et s'asseoir), pour la pose d'attente; à part des cinq briques seules. */
const BENCH_PROPS: typeof STREET_PROPS = {
  'banc-abri-essai': {
    at: 30.5,
    bricks: [
      { brick: 'wait', what: 'la rame', every: 12, from: 360, to: 1320 },
      { brick: 'sit', seats: 2, restPerMinute: 2 },
    ],
  },
};

/** Le contenu du jeu, plus les meubles tirés du gabarit et posés sur la gare d'essai. */
function streetContent(
  props: typeof STREET_PROPS = STREET_PROPS,
  more: Record<string, Json> = {},
): Content {
  const files = { ...(dataFiles() as Record<string, Json>), ...more };
  for (const [id, { at, bricks }] of Object.entries(props)) {
    for (const file of plan(TEMPLATE_DIR, 'meuble', id, null)) {
      expect(files[file.path], `${file.path} existe déjà`).toBeUndefined();
      // Seules les briques changent: le reste de la fiche est celui du gabarit.
      files[file.path] = { ...file.value, bricks, placeable: false };
    }
    (files['lieux/essai-gare/carte.json']?.objects as Json[]).push({
      id,
      type: id,
      x: at,
      y: ROW_Y,
      rotation: 0,
    });
  }
  return loadContent(files);
}

const content = streetContent();

function newStreetSim(): Sim {
  return createSim(content, createWorld(content, SEED, MEMBERS));
}

/** Un pas avec ces intentions; renvoie les événements du pas. */
function stepWith(sim: Sim, intents: { player: PlayerIndex; intent: Intent }[]): GameEvent[] {
  step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], intents);
  return [...sim.events];
}

/** Avance de `seconds` secondes sans intention; renvoie les événements. */
function run(sim: Sim, seconds: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) out.push(...stepWith(sim, []));
  return out;
}

/** Place le joueur devant le meuble (au sud, tourné vers lui). */
function before(sim: Sim, player: PlayerIndex, id: string, shift = 0): void {
  put(sim, player, (STREET_PROPS[id]?.at ?? 0) + shift, ROW_Y + 1.1, NORTH);
}

function press(sim: Sim, player: PlayerIndex): GameEvent[] {
  return stepWith(sim, [{ player, intent: { type: 'act' } }]);
}

describe('briques de la rue', () => {
  it('les cinq meubles du gabarit se chargent, passent le validateur et paraissent en jeu', () => {
    expect(validateContent(content)).toEqual([]);
    const sim = newStreetSim();
    const objects = sim.world.places['essai-gare']?.objects ?? {};
    expect(objects['abri-essai']).toEqual({ wait: [null, null] });
    expect(objects['pigeons-essai']).toEqual({ feed: { days: [0, 0], ticks: [0, 0] } });
    // La tranche « lieu » les porte vers l'invité, et son schéma les accepte.
    const message = JSON.parse(JSON.stringify(sliceMessage(sim.world, 'place'))) as unknown;
    expect(v.safeParse(SLICE_SCHEMAS.place, message).success).toBe(true);
    // Densité (12-densite.md 1.5): chaque brique de la rue compte VOIR et INTERAGIR, sauf attendre: INTERAGIR seul.
    for (const id of Object.keys(STREET_PROPS))
      expect(densityOf(content.props[id]?.bricks ?? [])).toEqual({
        voir: content.props[id]?.bricks.some((b) => b.brick === 'wait') === true ? 0 : 1,
        faire: 0,
        interagir: 1,
      });
    // Un banc: « Jouer ici » s'efface sans instrument en main, il reste s'asseoir.
    expect(densityOf(content.props.banc?.bricks ?? [])).toEqual({
      voir: 0,
      faire: 0,
      interagir: 1,
    });
  });

  it('lire: la bulle dit « Lire », les deux lisent la même variante, le carnet commun la retient', () => {
    const sim = newStreetSim();
    before(sim, 0, 'colonne-essai');
    expect(aimOf(sim, 0)).toMatchObject({ id: 'colonne-essai', verb: 'Lire', refusal: null });
    const first = press(sim, 0).find((e) => e.type === 'read_opened');
    expect(first).toMatchObject({ player: 0, prop: 'colonne-essai', noted: true });
    expect(sim.world.progress.memory['essai.colonne.lue']).toMatchObject({ v: true, by: 0 });
    before(sim, 1, 'colonne-essai', 0.3);
    const second = press(sim, 1).find((e) => e.type === 'read_opened');
    expect(second).toMatchObject({ player: 1, noted: false });
    if (first?.type !== 'read_opened' || second?.type !== 'read_opened') throw new Error('lecture');
    expect(second.variant).toBe(first.variant);
    const card = readCard(content, 'colonne-essai', first.variant);
    expect(STREET_PROPS['colonne-essai']?.bricks[0]?.texts).toContain(card?.text);
    // Le lendemain, une autre affiche (jamais deux jours de suite la même).
    const brick = content.props['colonne-essai']?.bricks[0];
    if (brick?.brick !== 'read') throw new Error('brique');
    const days = Array.from({ length: 14 }, (_, d) => {
      sim.world.common.day = d + 1;
      return readVariant(sim, 'colonne-essai', brick);
    });
    for (let d = 1; d < days.length; d++) expect(days[d]).not.toBe(days[d - 1]);
  });

  it('écouter: un air jamais entendu entre au carnet, une fois par joueur; hors des heures rien ne joue', () => {
    const sim = newStreetSim();
    before(sim, 0, 'musicien-essai');
    expect(aimOf(sim, 0)).toMatchObject({ verb: 'Écouter', refusal: null });
    expect(press(sim, 0)).toContainEqual({
      type: 'listened',
      player: 0,
      target: 'musicien-essai',
      entry: 'air-valse-de-la-minute',
      fresh: true,
    });
    expect(sim.world.progress.album?.f['air-valse-de-la-minute']).toBeDefined();
    expect(press(sim, 0)).toContainEqual(
      expect.objectContaining({ type: 'listened', fresh: false }),
    );
    sim.world.minutes = 1300;
    expect(aimOf(sim, 0)?.refusal).toBe('nothing-playing');
    expect(refusalText('nothing-playing')).toBe('Rien ne joue');
  });

  it('nourrir: le pain quitte le sac au bout du geste, une fois par jour; à deux le groupe accourt', () => {
    const sim = newStreetSim();
    before(sim, 0, 'pigeons-essai');
    expect(aimOf(sim, 0)).toMatchObject({ verb: 'Émietter du pain', refusal: 'nothing-to-give' });
    sim.world.players[0].toolbar[1] = { item: 'pain', count: 2 };
    sim.world.players[1].toolbar[1] = { item: 'pain', count: 1 };
    expect(press(sim, 0)).toContainEqual(
      expect.objectContaining({ type: 'gesture_started', clip: 'reach' }),
    );
    const fed = run(sim, 0.6).find((e) => e.type === 'fed');
    expect(fed).toMatchObject({
      player: 0,
      item: 'pain',
      flock: 'pigeons',
      together: false,
      bond: 1,
    });
    expect(sim.world.players[0].toolbar[1]).toEqual({ item: 'pain', count: 1 });
    expect(aimOf(sim, 0)?.refusal).toBe('fed-today');
    // L'autre, quelques secondes après: ensemble, et le lien ne compte qu'un jour.
    before(sim, 1, 'pigeons-essai', 0.4);
    press(sim, 1);
    expect(run(sim, 0.6).find((e) => e.type === 'fed')).toMatchObject({
      player: 1,
      together: true,
      bond: 1,
    });
    expect(sim.world.players[1].toolbar[1]).toBeNull();
  });

  it('attendre: seul, l’heure passe à son rythme; à deux devant le même passage, elle file jusqu’à lui', () => {
    const sim = newStreetSim();
    sim.world.minutes = 600.5;
    before(sim, 0, 'abri-essai');
    expect(press(sim, 0)).toContainEqual({
      type: 'wait_started',
      player: 0,
      target: 'abri-essai',
      at: 612,
    });
    expect(waitView(content, sim.world, 0)?.line).toBe('On attend la rame : 12 min');
    // Pour un lecteur d'écran: dit une fois, les minutes défilent en silence.
    const page = installDom();
    const street = createStreetScreen(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      (code) => code,
      0,
      () => 'Alix',
    );
    const zone = page.body.querySelector('.attente-de-rue-dite');
    street.frame(sim.world, 0);
    expect(zone?.textContent).toBe('On attend la rame : 12 min');
    // Seul: une seconde réelle fait moins d'une minute de jeu.
    run(sim, 1);
    expect(sim.world.minutes).toBeLessThan(601.5);
    street.frame({ ...sim.world, minutes: 606 }, 0);
    expect(page.body.querySelector('.lpl-street-wait')?.textContent).toContain('6 min');
    expect(zone?.textContent).toBe('On attend la rame : 12 min');
    street.dispose();
    vi.unstubAllGlobals();
    before(sim, 1, 'abri-essai', 0.4);
    press(sim, 1);
    const events = run(sim, 2.5);
    expect(sim.world.minutes).toBeCloseTo(612, 0);
    expect(events.filter((e) => e.type === 'wait_ended' && e.arrived)).toHaveLength(2);
    expect(sim.world.places['essai-gare']?.objects['abri-essai']?.wait).toEqual([null, null]);
  });

  it('attendre à deux: pendant une scène, l’heure ne file pas; elle reprend ensuite (JF02)', () => {
    const scene = {
      schema: 1,
      id: 'annonce',
      title: 'Une annonce',
      together: false,
      roles: { a: 'Au banc', b: 'Au banc' },
      trigger: null,
      beats: [
        {
          do: 'say',
          who: 'narrator',
          text: 'Une voix, au loin.',
          emote: null,
          sound: null,
          to: 'both',
          seconds: 3,
        },
      ],
    };
    const told = streetContent(STREET_PROPS, { 'lieux/essai-gare/scenes/annonce.json': scene });
    const sim = createSim(told, createWorld(told, SEED, MEMBERS));
    sim.world.minutes = 600.5;
    for (const [player, shift] of [
      [0, 0],
      [1, 0.4],
    ] as const) {
      before(sim, player, 'abri-essai', shift);
      press(sim, player);
    }
    const spoken = waitView(told, sim.world, 0)?.line ?? '';
    queueScene(contextOf(sim), 'annonce', 0, HOOKS);
    run(sim, 0.1);
    expect(sceneHolds(contextOf(sim))).toBe(true);
    const { minutes } = sim.world;
    // La carte ne promet pas que l'heure file quand elle est tenue (JJ03).
    const line = (player: 0 | 1): string => waitView(told, sim.world, player)?.line ?? '';
    for (const player of [0, 1] as const) expect(line(player)).not.toContain('l’heure file');
    run(sim, 1.5);
    expect(sim.world.minutes).toBe(minutes);
    const events = run(sim, 5);
    expect(sim.world.common.story?.scene ?? null).toBeNull();
    expect(events.filter((e) => e.type === 'wait_ended' && e.arrived)).toHaveLength(2);
    expect(spoken).toContain('À deux, l’heure file');
  });

  it('attendre: qui repart n’attend plus, et l’autre ne voit aucun saut d’heure', () => {
    const sim = newStreetSim();
    sim.world.minutes = 700;
    before(sim, 0, 'abri-essai');
    before(sim, 1, 'abri-essai', 0.4);
    press(sim, 0);
    press(sim, 1);
    // Le joueur 1 s'en va (à 3 m): l'attente se clôt, seul le joueur 0 attend.
    put(sim, 1, 24.5, ROW_Y + 4, NORTH);
    const events = run(sim, 0.2);
    expect(events).toContainEqual({
      type: 'wait_ended',
      player: 1,
      target: 'abri-essai',
      arrived: false,
    });
    const start = sim.world.minutes;
    run(sim, 2);
    expect(sim.world.minutes - start).toBeLessThan(1.1);
  });

  it('vitrine: l’assortiment, la nouveauté de la semaine, et l’envie de l’un que l’autre voit', () => {
    const sim = newStreetSim();
    before(sim, 0, 'vitrine-essai');
    expect(aimOf(sim, 0)).toMatchObject({ verb: 'Regarder la vitrine', refusal: null });
    expect(press(sim, 0)).toContainEqual({
      type: 'browse_opened',
      player: 0,
      target: 'vitrine-essai',
      shop: 'buvette-de-la-gare',
    });
    const view = windowView(content, sim.world, 0, 'buvette-de-la-gare');
    expect(view?.rows.map((r) => r.item)).toEqual(['pain', 'pomme', 'hache-forgee']);
    expect(view?.rows.filter((r) => r.novelty)).toHaveLength(1);
    const note = { type: 'wish_note', target: 'vitrine-essai', item: 'pomme' } as const;
    expect(stepWith(sim, [{ player: 0, intent: note }])).toContainEqual({
      type: 'wish_noted',
      player: 0,
      item: 'pomme',
      on: true,
    });
    expect(wishesOf(sim.world, 0)).toEqual(['pomme']);
    expect(windowView(content, sim.world, 1, 'buvette-de-la-gare')?.rows[1]).toMatchObject({
      mine: false,
      theirs: true,
    });
    // Un article que la vitrine ne montre pas ne se note pas; noter de nouveau raye.
    stepWith(sim, [{ player: 0, intent: { ...note, item: 'cornet' } }]);
    stepWith(sim, [{ player: 0, intent: note }]);
    expect(wishesOf(sim.world, 0)).toEqual([]);
  });

  it('gains de rue: le duo ne gagne pas plus que le plafond du jour, tous éléments confondus', () => {
    const sim = newStreetSim();
    const ctx = contextOf(sim);
    expect(streetEarn(ctx, 0, 600)).toBe(600);
    expect(streetEarn(ctx, 1, 600)).toBe(STREET.earnings.dailyCapCents - 600);
    expect(streetEarn(ctx, 0, 100)).toBe(0);
    expect(streetEarnedToday(sim.world)).toBe(STREET.earnings.dailyCapCents);
    sim.world.common.day += 1;
    expect(streetEarn(ctx, 0, 100)).toBe(100);
    expect(STREET.earnings.dailyCapCents).toBeLessThanOrEqual(1000);
  });

  it('sauvegarde: attente, repas des pigeons et envies reviennent tels quels', () => {
    const sim = newStreetSim();
    sim.world.players[0].toolbar[1] = { item: 'pain', count: 1 };
    before(sim, 0, 'pigeons-essai');
    press(sim, 0);
    run(sim, 0.6);
    before(sim, 1, 'vitrine-essai');
    stepWith(sim, [
      { player: 1, intent: { type: 'wish_note', target: 'vitrine-essai', item: 'pain' } },
    ]);
    before(sim, 1, 'abri-essai');
    press(sim, 1);
    const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world, content).data)) as unknown;
    const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved }, MEMBERS);
    if (!restored.ok) throw new Error(restored.reason);
    const objects = restored.world.places['essai-gare']?.objects;
    expect(objects?.['pigeons-essai']?.feed?.days[0]).toBe(sim.world.common.day);
    expect(objects?.['abri-essai']?.wait?.[1]).not.toBeNull();
    expect(wishesOf(restored.world, 1)).toEqual(['pain']);
  });

  it('réseau: l’invité agit, l’hôte fait autorité, l’invité reçoit événements et état', () => {
    const sim = newStreetSim();
    sim.world.minutes = 600.5;
    sim.world.players[1].toolbar[1] = { item: 'pain', count: 1 };
    const clock = { now: 0 };
    const link = createVirtualLink(
      { latencyMs: 30, jitterMs: 5, lossPercent: 0 },
      5,
      () => clock.now,
    );
    const log = memoryLog();
    const host = createHost(sim, link.host, log, 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => clock.now });
    const received: GameEvent[] = [];
    guest.onEvent((event) => {
      expect(v.safeParse(GameEventSchema, event).success).toBe(true);
      received.push(event);
    });
    host.sendAll();
    const tick = (frames: number): void => {
      for (let i = 0; i < frames; i++) {
        clock.now += 1000 / 30;
        link.deliver(clock.now);
        host.step(idleInput(0));
        guest.step(idleInput(i + 1));
        link.deliver(clock.now);
      }
    };
    tick(10);
    const steps: [string, Intent][] = [
      ['colonne-essai', { type: 'act' }],
      ['musicien-essai', { type: 'act' }],
      ['pigeons-essai', { type: 'act' }],
      ['vitrine-essai', { type: 'act' }],
      ['vitrine-essai', { type: 'wish_note', target: 'vitrine-essai', item: 'pomme' }],
      ['abri-essai', { type: 'act' }],
    ];
    for (const [id, intent] of steps) {
      before(sim, 1, id);
      tick(3);
      guest.queueIntent(intent);
      tick(30);
    }
    const types = received.filter((e) => 'player' in e && e.player === 1).map((e) => e.type);
    expect(types).toEqual(
      expect.arrayContaining([
        'read_opened',
        'listened',
        'fed',
        'browse_opened',
        'wish_noted',
        'wait_started',
      ]),
    );
    const seen = guest.world();
    expect(seen?.places['essai-gare']?.objects['abri-essai']?.wait?.[1]).toBe(612);
    expect(seen?.places['essai-gare']?.objects['pigeons-essai']?.feed?.days[1]).toBe(
      sim.world.common.day,
    );
    expect(seen === null ? [] : wishesOf(seen, 1)).toEqual(['pomme']);
    // Seul à attendre: aucun saut d'heure chez l'invité.
    const start = seen?.minutes ?? 0;
    tick(30);
    expect((guest.world()?.minutes ?? 0) - start).toBeLessThan(1);
    expect(log.entries.filter((e) => e.level === 'error')).toEqual([]);
    guest.dispose();
  });

  it('textes: chaque refus des briques de la rue a son texte, à tutoyer', () => {
    for (const key of [
      'already-waiting',
      'fed-today',
      'no-window',
      'nothing-playing',
      'nothing-to-give',
      'wishes-full',
    ])
      expect(TEXTS.refusals[key], key).toBeDefined();
  });
});

describe('briques de la rue: rendu et carnet', () => {
  const pose = (): BirdPose => ({
    x: 0,
    y: 0,
    lift: 0,
    yaw: 0,
    pitch: 0,
    flap: 0,
    flying: false,
    scale: 0,
    visible: false,
  });

  it('nourrir: le groupe nommé par la fiche accourt de loin, se pose autour des miettes, picore et repart', () => {
    // Le gabarit d'essai nomme « pigeons »: le rendu le connaît, un nom inconnu a son repli.
    const brick = content.props['pigeons-essai']?.bricks[0];
    if (brick?.brick !== 'feed') throw new Error('brique');
    const look = FLOCKS[brick.flock] ?? FLOCK_FALLBACK;
    expect(FLOCKS[brick.flock]).toBeDefined();
    expect(flockCount(look, true)).toBeGreaterThan(flockCount(look, false));
    const origin = { x: 10, y: 10 };
    const feeder = { x: 10, y: 11 };
    const ground: FlockGround = {
      feet: [feeder, { x: 10.6, y: 11 }],
      box: { minX: 9.5, minY: 9, maxX: 10.5, maxY: 9.6 },
    };
    const seed = 1234;
    const count = flockCount(look, true);
    const spots = Array.from({ length: count }, (_, i) =>
      landingSpot(look, seed, i, count, origin, ground, { x: 0, y: 0 }),
    );
    for (let i = 0; i < count; i++) {
      const a = spots[i];
      if (a === undefined) continue;
      // Ni dans les pieds des joueurs, ni sur le meuble solide, et pas trop loin des miettes.
      for (const foot of ground.feet)
        expect(Math.hypot(a.x - foot.x, a.y - foot.y)).toBeGreaterThanOrEqual(look.clear - 1e-9);
      const inBox = a.x > 9.5 && a.x < 10.5 && a.y > 9 && a.y < 9.6;
      expect(inBox).toBe(false);
      expect(Math.hypot(a.x - origin.x, a.y - origin.y)).toBeLessThan(look.spread + look.clear);
    }
    // Sans gêne autour, deux voisins ne se marchent pas dessus.
    const open: FlockGround = { feet: [], box: null };
    const free = Array.from({ length: count }, (_, i) =>
      landingSpot(look, seed, i, count, origin, open, { x: 0, y: 0 }),
    );
    for (let i = 0; i < count; i++)
      for (let j = i + 1; j < count; j++) {
        const a = free[i];
        const b = free[j];
        if (a !== undefined && b !== undefined)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(look.gap);
      }
    // Le vol: de loin et de haut, posé et picorant, puis plus personne. Même graine, même vol.
    const p = pose();
    const end = flockSeconds(look, seed, count);
    let pecks = 0;
    let landed = 0;
    for (let i = 0; i < count; i++) {
      birdAt(look, seed, i, count, look.arrive.stagger + 0.01, origin, ground, p);
      if (p.visible) {
        expect(p.flying).toBe(true);
        expect(p.lift).toBeGreaterThan(1);
        expect(Math.hypot(p.x - origin.x, p.y - origin.y)).toBeGreaterThan(3);
      }
      for (let t = look.arrive.stagger + look.arrive.seconds[1]; t < end; t += 0.1) {
        birdAt(look, seed, i, count, t, origin, ground, p);
        if (p.visible && !p.flying) {
          landed++;
          expect(p.lift).toBe(0);
          if (p.pitch > look.peck.tilt * 0.5) pecks++;
        }
      }
      birdAt(look, seed, i, count, end + 0.01, origin, ground, p);
      expect(p.visible).toBe(false);
      const again = pose();
      birdAt(look, seed, i, count, 5, origin, ground, p);
      birdAt(look, seed, i, count, 5, origin, ground, again);
      expect(again).toEqual(p);
    }
    expect(landed).toBeGreaterThan(count * 50);
    expect(pecks).toBeGreaterThan(count * 5);
  });

  it('attendre: assis quand le meuble a un banc (brique sit), debout sinon; le cadran suit le passage', () => {
    const benchContent = streetContent({ ...STREET_PROPS, ...BENCH_PROPS });
    const sim = createSim(benchContent, createWorld(benchContent, SEED, MEMBERS));
    sim.world.minutes = 603;
    put(sim, 0, (BENCH_PROPS['banc-abri-essai']?.at ?? 0) - 0.4, ROW_Y + 1.1, NORTH);
    expect(aimOf(sim, 0)).toMatchObject({ id: 'banc-abri-essai', verb: 'Attendre' });
    press(sim, 0);
    const seats = sim.world.places['essai-gare']?.objects['banc-abri-essai']?.sit;
    expect(seats).toContain(0);
    const shown = emptyWait();
    expect(waitShown(benchContent, sim.world, 0, shown)).toBe(true);
    expect(shown).toMatchObject({ target: 'banc-abri-essai', at: 612, seated: true });
    expect(shown.left).toBeCloseTo(9 / 12, 2);
    // L'abri sans banc: on attend debout.
    before(sim, 1, 'abri-essai');
    press(sim, 1);
    expect(waitShown(benchContent, sim.world, 1, shown)).toBe(true);
    expect(shown).toMatchObject({ target: 'abri-essai', seated: false });
    // Qui n'attend pas n'a pas de cadran.
    const idle = createSim(benchContent, createWorld(benchContent, SEED, MEMBERS));
    expect(waitShown(benchContent, idle.world, 0, shown)).toBe(false);
  });

  it('carnet, onglet Flâneries: ce que le duo a lu, écouté et chiné, au nom de qui l’a fait', () => {
    const sim = newStreetSim();
    expect(strollsModel(content, sim.world, 0)).toEqual({ read: [], heard: [], wishes: [] });
    before(sim, 1, 'colonne-essai');
    press(sim, 1);
    before(sim, 0, 'musicien-essai');
    press(sim, 0);
    before(sim, 0, 'vitrine-essai');
    before(sim, 1, 'vitrine-essai', 0.4);
    const note = (item: string): Intent => ({ type: 'wish_note', target: 'vitrine-essai', item });
    stepWith(sim, [
      { player: 0, intent: note('pomme') },
      { player: 1, intent: note('pomme') },
    ]);
    stepWith(sim, [{ player: 1, intent: note('pain') }]);
    const mine = strollsModel(content, sim.world, 0);
    expect(mine.read).toEqual([
      { id: 'essai.colonne.lue', name: 'Colonne d’affichage', who: 'other' },
    ]);
    expect(mine.heard).toEqual([
      expect.objectContaining({ id: 'air-valse-de-la-minute', who: 'me' }),
    ]);
    expect(mine.wishes.map((w) => [w.id, w.who])).toEqual([
      ['pain', 'other'],
      ['pomme', 'both'],
    ]);
    // Vu de l'autre machine, les rôles s'inversent.
    expect(strollsModel(content, sim.world, 1).read[0]?.who).toBe('me');
  });
});

describe('briques de la rue: sons et fiches de ville', () => {
  it('chaque brique joue son son de rue (sons.json), chez qui agit, et chez l’autre quand il se voit', () => {
    const fed: GameEvent = {
      type: 'fed',
      player: 0,
      target: 'p',
      item: 'pain',
      flock: 'pigeons',
      together: false,
      bond: null,
    };
    const cases: { event: GameEvent; sound: string; other: boolean }[] = [
      {
        event: { type: 'read_opened', player: 0, target: 'c', prop: 'c', variant: 0, noted: false },
        sound: 'rue-lire',
        other: false,
      },
      {
        event: { type: 'listened', player: 0, target: 'm', entry: 'air', fresh: true },
        sound: 'rue-ecouter',
        other: true,
      },
      { event: fed, sound: 'rue-nourrir', other: true },
      {
        event: { type: 'wait_started', player: 0, target: 'a', at: 600 },
        sound: 'rue-attendre',
        other: false,
      },
      {
        event: { type: 'browse_opened', player: 0, target: 'v', shop: 'mercerie-merigot' },
        sound: 'rue-chiner',
        other: true,
      },
    ];
    const table = loadTables().events;
    for (const { event, sound, other } of cases) {
      expect(v.safeParse(GameEventSchema, event).success, event.type).toBe(true);
      expect(soundsForEvent(table, event, 0).map((hit) => hit.sound)).toContain(sound);
      expect(soundsForEvent(table, event, 1).some((hit) => hit.sound === sound)).toBe(other);
    }
    // Nourrir à deux: le son des pigeons, puis la réussite.
    expect(soundsForEvent(table, { ...fed, together: true }, 0).map((hit) => hit.sound)).toEqual([
      'rue-nourrir',
      'reussite',
    ]);
  });

  it('les fiches de ville (affiches, kiosque, abri, quai, pigeons, étal) ont leur brique de rue', () => {
    const real = loadContent(dataFiles());
    const bricksOf = (id: string): string[] =>
      real.props[id]?.bricks.map((brick) => brick.brick) ?? [];
    expect(bricksOf('colonne-d-affiches')).toEqual(['read']);
    expect(bricksOf('manchette-du-kiosque')).toEqual(['read']);
    expect(bricksOf('abri-de-tram')).toEqual(['wait', 'sit']);
    expect(bricksOf('banc-de-quai')).toEqual(['wait', 'sit']);
    expect(bricksOf('poste-a-pigeons')).toEqual(['feed']);
    expect(bricksOf('etal-des-quatre-saisons')).toEqual(['browse']);
    expect(validateContent(real)).toEqual([]);
  });
});
