// Les quilles de la Halte (docs/jeux/jeu-1/refonte/quilles-du-cafe.md): le modèle d'une boule
// (sept cas de référence, déterminisme), puis le système de partie sur un jeu factice ajouté à la
// gare d'essai par les seules données (gabarit), et la fiche d'Aubrune.
import { fileURLToPath } from 'node:url';
import { createRandom } from '@duo/sdk/sim';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { CafeGameDef } from '../src/donnees/schemas/jeu-de-cafe';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { aimOf } from '../src/simulation/briques/visee';
import { matchOf, modelOf } from '../src/simulation/quilles/index';
import {
  pinPlace,
  closedReason,
  gameKey,
  recordOf,
  scoreBall,
  tillOf,
} from '../src/simulation/quilles/lecture';
import { createRoll, pinCount, rollBall } from '../src/simulation/quilles/modele';
import { SKITTLES } from '../src/simulation/quilles/reglages';
import { createSkittlesTable } from '../src/simulation/quilles/table';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { interruptForPause, type Sim } from '../src/simulation/noyau/pas';
import { plan } from '../outils/nouveau';
import { act, contentWith, newSim, wait } from './aides-l3';
import { gameContent } from './aides';

type Json = Record<string, unknown>;

const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

function aubruneGame(content: Content): CafeGameDef {
  const game = content.places.aubrune?.games['quilles-de-la-halte'];
  if (game === undefined) throw new Error('fiche des quilles absente');
  return game;
}

/** Repères des quilles tombées. */
function fallenIds(game: CafeGameDef, mask: number): string[] {
  return game.pins.layout.filter((_, i) => (mask & (1 << i)) !== 0).map((pin) => pin.id);
}

describe('quilles: le modèle (paragraphe 6)', () => {
  const content = gameContent();
  const game = aubruneGame(content);
  const model = modelOf(game);
  const roll = (aimTenths: number, spin: number, forceMilli: number, slope = 0) =>
    rollBall(model, { aimTenths, spin, forceMilli }, slope, 1);

  it('rend les sept cas de référence', () => {
    const cases: [number, number, number, number, string[], string | null][] = [
      [0, 0, 700, 0, ['1', '2', '3', '4', '5', '6', '7', '8', '9'], '1'],
      [10, 0, 700, 0, ['1', '2', '3', '4', '6', '8', '9'], '1'],
      [0, 0, 700, 2, ['1', '2', '3', '4', '6', '8'], '1'],
      [-10, 0, 700, 2, ['1', '2', '3', '4', '5', '6', '7', '8', '9'], '1'],
      [40, 0, 700, 0, ['3', '5', '6', '7'], '3'],
      [-34, 2, 420, 0, ['5', '7', '8', '9'], '5'],
      [0, 0, 200, 0, [], null],
    ];
    for (const [aim, spin, force, slope, fallen, first] of cases) {
      const r = roll(aim, spin, force, slope);
      expect(fallenIds(game, r.fallenMask), `${aim} ${spin} ${force} ${slope}`).toEqual(fallen);
      expect(r.first < 0 ? null : game.pins.layout[r.first]?.id).toBe(first);
    }
    // Le Départ vaut dix de plus que les quilles couchées; la boule molle ne rapporte rien.
    expect(scoreBall(game, roll(-34, 2, 420), -1)).toEqual({
      points: 14,
      special: ['chief', 'butt'],
    });
    expect(scoreBall(game, roll(0, 0, 700), -1).points).toBe(12);
    expect(scoreBall(game, roll(0, 0, 200), -1).special).toEqual(['soft']);
    expect(roll(0, 0, 950).outcome).toBe('jump');
    expect(roll(0, 0, 950).fallenMask).toBe(0);
  });

  it('la marque `out` sort une fois quand la boule quitte la planche sans rien coucher, pas sinon', () => {
    // Frôle une quille puis sort, rien ne tombe.
    const brushed = roll(0, 3, 250, -3);
    expect(brushed.outcome).toBe('out');
    expect(brushed.fallenMask).toBe(0);
    const marks = scoreBall(game, brushed, -1).special;
    expect(marks.filter((m) => m === 'out')).toHaveLength(1);
    expect(marks).not.toContain('gutter');
    // Sort aussi, mais couche des quilles: le bruit des quilles suffit.
    const knocked = roll(-100, -4, 500, 3);
    expect(knocked.outcome).toBe('out');
    expect(knocked.fallenMask).not.toBe(0);
    expect(scoreBall(game, knocked, -1).special).not.toContain('out');
    // Sort sans rien toucher: c'est la rigole, déjà marquée.
    expect(scoreBall(game, roll(-100, -4, 700), -1).special).not.toContain('out');
  });

  it('1 000 boules tirées au hasard donnent deux fois le même résultat', () => {
    const run = (): number[] => {
      const random = createRandom(42);
      const out: number[] = [];
      const buffer = createRoll(model);
      for (let i = 0; i < 1000; i++) {
        const t = {
          aimTenths: random.int(-50, 51),
          spin: random.int(-2, 3),
          forceMilli: random.int(0, 1001),
        };
        const r = rollBall(model, t, random.int(-3, 4), 1, buffer);
        out.push(r.fallenMask, r.first, r.steps);
      }
      return out;
    };
    const a = run();
    expect(run()).toEqual(a);
    // Le tirage n'est pas dégénéré: des boules nulles et des neuf.
    const masks = a.filter((_, i) => i % 3 === 0);
    expect(masks.some((m) => m === 0)).toBe(true);
    expect(masks.some((m) => pinCount(m) === 9)).toBe(true);
  });
});

/**
 * Un jeu factice dans la gare d'essai, par les seules données: les deux fichiers que donne
 * `pnpm nouveau jeu-de-cafe quilles-essai essai-gare` (le gabarit, tel quel) et un tonneau à
 * brique `skittles` posé sur la carte. Aucun code n'est touché: c'est le test du gabarit.
 */
function withFakeGame(files: Record<string, Json>): void {
  for (const file of plan(TEMPLATE_DIR, 'jeu-de-cafe', 'quilles-essai', 'essai-gare'))
    files[file.path] = file.value;
  files['commun/meubles/tonneau-essai.json'] = {
    schema: 1,
    id: 'tonneau-essai',
    name: 'Tonneau',
    model: 'barrel',
    size: { w: 1, h: 1 },
    solid: true,
    placeable: false,
    series: null,
    bricks: [{ brick: 'skittles', game: 'quilles-essai' }],
  };
  const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
  objects.push({ id: 'tonneau-essai', type: 'tonneau-essai', x: 20, y: 21.5, rotation: 0 });
}

function fakeContent(): Content {
  return contentWith(withFakeGame);
}

/** Une partie neuve dans la gare d'essai, les deux joueurs au tonneau du jeu factice. */
function fakeSim(): Sim {
  const sim = newSim(fakeContent());
  const spots: [number, number][] = [
    [19.4, 20.6],
    [20.6, 20.6],
  ];
  for (const p of [0, 1] as const) {
    const body = sim.world.players[p].body;
    body.x = spots[p]?.[0] ?? 0;
    body.y = spots[p]?.[1] ?? 0;
    body.facing = Math.PI / 2;
  }
  return sim;
}

function events(sim: Sim, type: GameEvent['type']): GameEvent[] {
  return sim.events.filter((e) => e.type === type);
}

/** Lance une boule pour ce joueur puis attend qu'elle ait fini de rouler. */
function throwAndWait(
  sim: Sim,
  player: PlayerIndex,
  t: Omit<Extract<Intent, { type: 'skittles_throw' }>, 'type'>,
): GameEvent[] {
  const out = act(sim, player, { type: 'skittles_throw', ...t });
  const match = matchOf(sim.world);
  const left = match === null ? 0 : Math.max(0, match.readyTick - sim.world.tick);
  return [...out, ...wait(sim, left * SIM_DT + SIM_DT)];
}

const GOOD = { aimTenths: 0, spin: 0, forceMilli: 700 } as const;
const SOFT = { aimTenths: 0, spin: 0, forceMilli: 200 } as const;

function money(sim: Sim): [number, number] {
  return [sim.world.players[0].money, sim.world.players[1].money];
}

describe('quilles: une partie (paragraphes 3, 5 et 11)', () => {
  it('le jeu factice apparaît: brique visée, bulle au prix', () => {
    const sim = fakeSim();
    expect(sim.content.places['essai-gare']?.games['quilles-essai']?.kind).toBe('skittles');
    const aim = aimOf({ content: sim.content, world: sim.world }, 0);
    expect(aim?.action).toBe('skittles');
    expect(aim?.verb).toBe('Jouer aux quilles (2 €)');
  });

  it('à deux: mises, rôles alternés, quille annoncée, lot partagé, tronc à jour', () => {
    const sim = fakeSim();
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    sim.world.players[0].money = 500;
    sim.world.players[1].money = 301;
    act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: true });
    expect(events(sim, 'skittles_invited')).toHaveLength(1);
    act(sim, 1, { type: 'skittles_join' });
    const started = events(sim, 'skittles_started')[0];
    expect(started?.type === 'skittles_started' && started.players).toEqual([0, 1]);
    expect(money(sim)).toEqual([400, 201]);
    expect(tillOf(sim.world, game)).toBe(1200);
    // Le guetteur annonce; le lanceur ne peut pas, l'autre ne lance pas hors de son tour.
    act(sim, 0, { type: 'skittles_announce', pin: '3' });
    expect(events(sim, 'skittles_announced')).toHaveLength(0);
    act(sim, 1, { type: 'skittles_announce', pin: '3' });
    expect(events(sim, 'skittles_announced')).toHaveLength(1);
    act(sim, 1, { type: 'skittles_throw', ...GOOD });
    expect(events(sim, 'skittles_rolled')).toHaveLength(0);
    // Le lanceur vise: le guetteur reçoit la visée.
    act(sim, 0, { type: 'skittles_aim', aimTenths: 3, spin: 1, gauge: null });
    expect(events(sim, 'skittles_aimed')).toHaveLength(1);
    const throwers: number[] = [];
    let total = 0;
    const all: GameEvent[] = [];
    for (let ball = 0; ball < 6; ball++) {
      const player = (ball % 2) as PlayerIndex;
      const out = throwAndWait(sim, player, GOOD);
      all.push(...out);
      const rolled = out.find((e) => e.type === 'skittles_rolled');
      if (rolled?.type !== 'skittles_rolled') throw new Error('boule absente');
      throwers.push(rolled.thrower);
      total = rolled.total;
      expect(rolled.points).toBe(12);
    }
    expect(throwers).toEqual([0, 1, 0, 1, 0, 1]);
    expect(total).toBe(72);
    const ended = all.find((e) => e.type === 'skittles_ended');
    if (ended?.type !== 'skittles_ended') throw new Error('fin absente');
    // 72 points: le palier de 6 €, partagé (le premier lanceur prend le centime impair).
    expect(ended.prize).toBe(600);
    expect(ended.shares).toEqual([300, 300]);
    expect(ended.record).toBe('pair');
    expect(money(sim)).toEqual([700, 501]);
    expect(tillOf(sim.world, game)).toBe(600);
    expect(recordOf(sim.world, game, 'pair')).toEqual({ score: 72, by: 'Ada et Bob', ours: true });
    expect(matchOf(sim.world)).toBeNull();
  });

  it('un joueur qui quitte: l’autre finit les boules, le lot se partage quand même', () => {
    const sim = fakeSim();
    sim.world.players[0].money = 500;
    sim.world.players[1].money = 500;
    act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: true });
    act(sim, 1, { type: 'skittles_join' });
    throwAndWait(sim, 0, GOOD);
    act(sim, 1, { type: 'skittles_quit' });
    expect(events(sim, 'skittles_left')).toHaveLength(1);
    const throwers: number[] = [];
    const all: GameEvent[] = [];
    for (let ball = 1; ball < 6; ball++) {
      const out = throwAndWait(sim, 0, GOOD);
      all.push(...out);
      const rolled = out.find((e) => e.type === 'skittles_rolled');
      if (rolled?.type === 'skittles_rolled') throwers.push(rolled.thrower);
    }
    expect(throwers).toEqual([0, 0, 0, 0, 0]);
    const ended = all.find((e) => e.type === 'skittles_ended');
    expect(ended?.type === 'skittles_ended' && ended.shares).toEqual([300, 300]);
  });

  it('quitter avant la première boule rend les mises', () => {
    const sim = fakeSim();
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    sim.world.players[0].money = 500;
    act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: false });
    expect(money(sim)[0]).toBe(300);
    act(sim, 0, { type: 'skittles_quit' });
    expect(money(sim)[0]).toBe(500);
    expect(tillOf(sim.world, game)).toBe(1000);
  });

  it('tronc vidé, puis parties pour l’honneur: 10 € nets au plus par jour', () => {
    const sim = fakeSim();
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    sim.world.players[0].money = 5000;
    sim.world.players[1].money = 5000;
    const before = money(sim)[0] + money(sim)[1];
    let honor = false;
    for (let match = 0; match < 8; match++) {
      const begun = [
        ...act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: true }),
        ...act(sim, 1, { type: 'skittles_join' }),
      ];
      const started = begun.find((e) => e.type === 'skittles_started');
      expect(started).toBeDefined();
      if (started?.type === 'skittles_started') honor = started.honor;
      for (let ball = 0; ball < 6; ball++) throwAndWait(sim, (ball % 2) as PlayerIndex, GOOD);
    }
    const after = money(sim)[0] + money(sim)[1];
    expect(after - before).toBe(1000);
    expect(honor).toBe(true);
    expect(tillOf(sim.world, game)).toBe(0);
    expect(sim.content.places['essai-gare']?.games['quilles-essai'] !== undefined).toBe(true);
  });

  it('chaque quille a un nom à elle, vu du lanceur', () => {
    const place = Object.values(gameContent().places).find((p) => Object.keys(p.games).length > 0);
    const game = Object.values(place?.games ?? {})[0];
    if (game === undefined) throw new Error('aucun jeu de café');
    // Toutes les quilles, pas seulement les six qu'on annonce: un nom ne désigne qu'une place.
    const noms = Object.fromEntries(
      game.pins.layout.map((pin) => [pin.id, pinPlace(game, pin.id)]),
    );
    expect(noms).toEqual({
      ...{ 1: 'tout devant', 2: 'devant à gauche', 3: 'devant à droite', 4: 'tout à gauche' },
      ...{ 5: 'du milieu', 6: 'tout à droite', 7: 'derrière à gauche', 8: 'derrière à droite' },
      ...{ 9: 'tout derrière' },
    });
    expect(new Set(Object.values(noms)).size).toBe(game.pins.layout.length);
  });

  it('pause pendant la jauge: Espace relâché, la jauge retombe, rien n’est lancé', () => {
    const sim = fakeSim();
    sim.world.players[0].money = 500;
    const table = createSkittlesTable(sim.content, () => 0);
    for (const event of act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: false }))
      table.onEvent(event);
    expect(table.roleOf(0)).toBe('solo');
    table.setGauge(0.62);
    for (const event of interruptForPause(sim)) table.onEvent(event);
    table.onEvent({ type: 'session_paused', reason: 'request' });
    expect(table.gauge()).toBeNull();
    expect(matchOf(sim.world)?.ball).toBe(0);
  });

  it('pause pendant le roulement: même résultat, la boule finit de rouler à la reprise', () => {
    const sim = fakeSim();
    sim.world.players[0].money = 500;
    act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: false });
    const rolled = act(sim, 0, { type: 'skittles_throw', ...GOOD }).find(
      (e) => e.type === 'skittles_rolled',
    );
    // La pause n'annule rien: la partie avance sur l'horloge des pas, arrêtée avec eux.
    const paused = interruptForPause(sim);
    expect(paused.filter((e) => e.type.startsWith('skittles'))).toEqual([]);
    expect(matchOf(sim.world)?.ball).toBe(1);
    const fakeGame = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (fakeGame === undefined) throw new Error('jeu factice absent');
    const again = rollBall(modelOf(fakeGame), GOOD, matchOf(sim.world)?.slope ?? 0, 1);
    expect(rolled?.type === 'skittles_rolled' && rolled.fallenMask).toBe(again.fallenMask);
  });

  it('trois parties ratées: Colette propose la planche du dimanche, jusqu’à une partie à lot', () => {
    const sim = fakeSim();
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    sim.world.players[0].money = 5000;
    const play = (t: typeof GOOD | typeof SOFT): GameEvent | undefined => {
      act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: false });
      const out: GameEvent[] = [];
      for (let ball = 0; ball < 6; ball++) out.push(...throwAndWait(sim, 0, t));
      return out.find((e) => e.type === 'skittles_ended');
    };
    const offers = [play(SOFT), play(SOFT), play(SOFT)].map(
      (e) => e?.type === 'skittles_ended' && e.offerHelp,
    );
    expect(offers).toEqual([false, false, true]);
    act(sim, 0, { type: 'skittles_help', accept: true });
    expect(sim.world.progress.memory[gameKey(game.id, SKITTLES.memory.help)]?.v).toBe(true);
    act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: false });
    const started = sim.events.find((e) => e.type === 'skittles_started');
    expect(started?.type === 'skittles_started' && started.help).toBe(true);
    for (let ball = 0; ball < 6; ball++) throwAndWait(sim, 0, GOOD);
    expect(sim.world.progress.memory[gameKey(game.id, SKITTLES.memory.help)]?.v).toBe(false);
  });

  it('record battu une seule fois: la quille d’honneur arrive une fois, égaler ne bat pas', () => {
    const sim = fakeSim();
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    sim.world.players[0].money = 5000;
    sim.world.players[1].money = 5000;
    const rewards: (string | null)[] = [];
    const records: (string | null)[] = [];
    for (let match = 0; match < 2; match++) {
      act(sim, 0, { type: 'skittles_start', game: 'quilles-essai', pair: true });
      act(sim, 1, { type: 'skittles_join' });
      const out: GameEvent[] = [];
      for (let ball = 0; ball < 6; ball++)
        out.push(...throwAndWait(sim, (ball % 2) as PlayerIndex, GOOD));
      const ended = out.find((e) => e.type === 'skittles_ended');
      if (ended?.type === 'skittles_ended') {
        rewards.push(ended.reward);
        records.push(ended.record);
      }
    }
    // 72 bat 54; la deuxième partie fait 72 aussi: égaler ne bat pas, pas de seconde quille.
    expect(records).toEqual(['pair', null]);
    expect(rewards).toEqual(['quille-d-honneur', null]);
  });
});

describe('quilles: fermeture (heure, météo, tenancier)', () => {
  const content = gameContent();
  const game = aubruneGame(content);

  function aubruneWorld(): Sim {
    const sim = newSim(content);
    sim.world.common.place = 'aubrune';
    sim.world.progress.memory['aubrune.acte2.train'] = { v: true, by: 'duo', day: 1 };
    return sim;
  }

  it('fermé hors des heures, sous la pluie, et sans Colette au comptoir', () => {
    const sim = aubruneWorld();
    const place = sim.world.places.aubrune;
    if (place === undefined) {
      // Aubrune pas encore visitée dans ce monde: on n'en lit que l'histoire et l'heure.
      expect(closedReason(content, sim.world, game)).not.toBeNull();
      return;
    }
    sim.world.minutes = 9 * 60;
    expect(closedReason(content, sim.world, game)).toBe('skittles-hours');
    sim.world.minutes = 21 * 60 + 5;
    expect(closedReason(content, sim.world, game)).toBe('skittles-hours');
    sim.world.minutes = 15 * 60;
    sim.world.common.weather = 'rain';
    expect(closedReason(content, sim.world, game)).toBe('skittles-weather');
    sim.world.common.weather = 'clear';
    const colette = place.villagers.colette;
    if (colette?.life !== undefined) {
      colette.life.presence = 'away';
      expect(closedReason(content, sim.world, game)).toBe('skittles-keeper');
    }
  });

  it('fermé tant que l’acte 2 n’a pas amené Colette', () => {
    const sim = newSim(content);
    sim.world.common.place = 'aubrune';
    sim.world.minutes = 15 * 60;
    expect(closedReason(content, sim.world, game)).toBe('skittles-locked');
  });
});
