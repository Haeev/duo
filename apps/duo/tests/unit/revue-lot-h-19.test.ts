// Dix-neuvième tranche du lot H: constats SJ01 à SJ06 et SK01 à SK06 de la relecture du 30 décembre
// 2026, 0 h 37 (question 66: une séance compte dès 5 minutes de jeu).
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LocalHistory,
  mergeEntries,
  resultOf,
  type HistoryEntry,
} from '../../src/main/data/local-history';
import { SCORE_RULES, scoreOf } from '../../src/main/data/score';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import type { PlatformDeps } from '../../src/main/platform';
import { playedDuration, playedMinutes } from '../../src/renderer/textes';
import {
  GAME_ID,
  bootMachine,
  eventually,
  openSalon,
  play,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

// De vraies minutes de jeu simulées: plusieurs secondes par essai.
vi.setConfig({ testTimeout: 20_000 });

const [MAC, PC] = ['192.168.1.10', '192.168.1.20'];
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Battement réel court: le temps simulé file, et un trou entre deux battements passe pour une veille. */
const BEAT_MS = 5;

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

async function elapse(net: SimNetwork, minutes: number): Promise<void> {
  for (let minute = 0; minute < minutes; minute += 1) {
    for (let step = 0; step < 240; step += 1) {
      net.clock.advance(250);
      await new Promise((resolve) => setImmediate(resolve));
    }
    await new Promise((resolve) => setTimeout(resolve, BEAT_MS * 2));
  }
}

const boot = (
  net: SimNetwork,
  name: 'Camille' | 'Sacha',
  dir: string,
  deps: Partial<PlatformDeps> = {},
): Promise<Machine> =>
  bootMachine(net, name, dir, { deps: { timings: { beatMs: BEAT_MS }, ...deps } });

/** En jeu à deux, à la vraie règle du score. */
async function playing(
  hostDeps: Partial<PlatformDeps> = {},
  guestDeps: Partial<PlatformDeps> = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await boot(net, 'Camille', await tempDir('A'), hostDeps);
  const b = await boot(net, 'Sacha', await tempDir('B'), guestDeps);
  running = { net, machines: [a, b] };
  await together(net, a, b);
  await openSalon(net, a, b);
  await play(net, a, b);
  return { net, a, b };
}

/** Les deux Duo se retrouvent: une seule séance, la même, courte, et non comptée des deux côtés. */
async function shortForBoth(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
  await eventually(net, 'historiques réunis', async () => {
    const [mine] = await a.history.all(GAME_ID);
    const [theirs] = await b.history.all(GAME_ID);
    return mine !== undefined && mine.durationMs === theirs?.durationMs;
  });
  for (const machine of [a, b]) {
    const list = await machine.history.all(GAME_ID);
    expect(list).toHaveLength(1);
    expect(list[0]?.durationMs).toBeGreaterThanOrEqual(3 * MINUTE - 1000);
    // La coupure elle-même ne se voit qu'au bout de quelques secondes.
    expect(list[0]?.durationMs).toBeLessThan(3 * MINUTE + 10_000);
    expect(scoreOf(list, SCORE_RULES)).toMatchObject({ sessions: 0, ignored: 1 });
  }
}

const cutSeen = (net: SimNetwork, b: Machine): Promise<void> =>
  until(net, 'coupure vue', () => b.state().match?.phase === 'link-lost');

describe('SJ01 et SK01: une coupure ou une veille n’est pas du temps joué', () => {
  it('3 minutes de jeu, 4 de coupure, l’invité arrête: la séance ne compte chez personne', async () => {
    const { net, a, b } = await playing();
    await elapse(net, 3);
    net.cut(MAC, PC);
    await cutSeen(net, b);
    await elapse(net, 4);
    await b.platform.handleIntent('match:stop', null);
    await until(net, 'arrêtée ici', () => b.state().match === null);
    expect(b.state().end?.durationMs).toBeLessThan(3 * MINUTE + 10_000);
    net.restore(MAC, PC);
    await until(net, 'finie chez l’hôte', () => a.state().match === null);
    await shortForBoth(net, a, b);
  });

  it('hôte coupé net puis rallumé: la fausse durée ne l’emporte pas à la fusion', async () => {
    const { net, a, b } = await playing();
    await elapse(net, 3);
    const killed = path.join(await tempDir('eteint'), 'duo');
    // Ce que le disque de l'hôte porte quand le courant coupe.
    await cp(a.dir, killed, { recursive: true, filter: (file) => !file.endsWith('.tmp') });
    net.cut(MAC, PC);
    await cutSeen(net, b);
    await elapse(net, 4);
    await b.platform.handleIntent('match:stop', null);
    await until(net, 'arrêtée ici', () => b.state().match === null);
    await shutdown(net, a);
    net.restore(MAC, PC);
    const again = await boot(net, 'Camille', killed);
    running = { net, machines: [again, b] };
    await together(net, again, b);
    await shortForBoth(net, again, b);
  });

  it('capot de l’invité fermé 8 h, puis « Arrêter » au réveil', async () => {
    let asleep = 0;
    const net = new SimNetwork({ seed: 9 });
    const a = await boot(net, 'Camille', await tempDir('A'));
    const b = await boot(net, 'Sacha', await tempDir('B'), {
      now: () => net.clock.now() + asleep,
    });
    running = { net, machines: [a, b] };
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    await elapse(net, 3);
    net.cut(MAC, PC);
    asleep = 8 * HOUR;
    // L'horloge de la liaison dort aussi: la coupure ne se découvre qu'au réveil.
    const peer = b.liaison as unknown as { peerSession: { match: { playingSince: number } } };
    peer.peerSession.match.playingSince -= 8 * HOUR;
    await cutSeen(net, b);
    await b.platform.handleIntent('match:stop', null);
    await until(net, 'arrêtée ici', () => b.state().match === null);
    expect(b.state().end?.durationMs).toBeLessThan(3 * MINUTE + 10_000);
    net.restore(MAC, PC);
    await until(net, 'finie chez l’hôte', () => a.state().match === null);
    await shortForBoth(net, a, b);
  });
});

describe('SJ03 et SK02: hôte resté en Duo 0.4.0', () => {
  it('il compte sa veille; l’invité à jour garde la durée qu’il a mesurée', async () => {
    // Il ne sait ni comparer les sauvegardes ni réunir les historiques.
    vi.spyOn(NetworkLiaison.prototype, 'sendSave').mockReturnValue(true);
    const { net, a, b } = await playing({ appVersion: '0.4.0' }, { appVersion: '0.4.0' });
    await elapse(net, 3);
    const host = a.liaison as unknown as { own: { match: { playedMs: number } } };
    host.own = { ...host.own, match: { ...host.own.match, playedMs: 8 * HOUR } };
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'finie', () => b.state().match === null && b.state().end !== null);
    await eventually(net, 'inscrite', async () => (await b.history.all(GAME_ID)).length === 1);
    const [entry] = await b.history.all(GAME_ID);
    expect(entry?.durationMs).toBeLessThan(3 * MINUTE + 10_000);
    expect(b.state().end?.durationMs).toBe(entry?.durationMs);
  });
});

describe('SJ02 et SK03: heure du système reculée', () => {
  it('une heure en arrière pendant la partie: ce qu’un plantage de Duo laisserait reste juste', async () => {
    // Sans horloge d'essai: celle que Duo emploie vraiment.
    const { net, a } = await playing({ now: undefined as never });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const real = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => real() - HOUR);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await eventually(net, 'marqueur', async () => {
      const file = path.join(a.dir, 'historique-local', 'en-cours.json');
      return (JSON.parse(await readFile(file, 'utf8')) as HistoryEntry).durationMs >= 350;
    });
  });
});

const entry = (more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId: 'seance',
  gameId: GAME_ID,
  gameVersion: '1.0.0',
  play: 'session',
  role: 'host',
  endedAt: '2026-12-29T20:00:00.000Z',
  durationMs: 5 * MINUTE,
  reason: 'stopped',
  outcome: null,
  progress: 0.3,
  stats: [{ label: 'Jours vécus', value: '2' }],
  members: ['a', 'b'],
  measured: true,
  ...more,
});

describe('SK04 et SK05: deux inscriptions de la même séance', () => {
  /** Fusion vue des deux machines: elle doit y donner la même séance. */
  function both(host: Partial<HistoryEntry>, guest: Partial<HistoryEntry>): HistoryEntry {
    const mine = entry(host);
    const theirs = entry({ role: 'guest', ...guest });
    const here = mergeEntries(mine, theirs, 'peer');
    expect({ ...mergeEntries(theirs, mine, 'peer'), role: 'host' }).toEqual(here);
    return here;
  }

  it('deux arrêts brutaux: la plus longue, l’autre marqueur est seulement plus vieux', () => {
    const crash = { reason: 'crash' } as const;
    const late = { ...crash, durationMs: 5 * MINUTE - 20_000 };
    expect(both(late, { ...crash, durationMs: 5 * MINUTE + 5000 }).durationMs).toBe(
      5 * MINUTE + 5000,
    );
    expect(both({ ...crash, durationMs: 5 * MINUTE }, late).durationMs).toBe(5 * MINUTE);
  });

  it('un arrêt brutal et une vraie fin: la durée de la vraie fin', () => {
    expect(
      both({ reason: 'crash', durationMs: 9 * MINUTE }, { reason: 'guest-gone' }).durationMs,
    ).toBe(5 * MINUTE);
  });

  it('une durée mesurée l’emporte sur celle d’un Duo 0.4.0, quelle que soit la fin', () => {
    const old = entry({ durationMs: 8 * HOUR });
    delete old.measured;
    const guest = entry({ role: 'guest', reason: 'crash', durationMs: 3 * MINUTE });
    const here = mergeEntries(old, guest, 'peer');
    expect(here).toMatchObject({ durationMs: 3 * MINUTE, reason: 'stopped', measured: true });
    expect({ ...mergeEntries(guest, old, 'peer'), role: 'host' }).toEqual(here);
  });

  it('résumés aussi longs l’un que l’autre: celui de la séance la plus avancée', () => {
    const stats = (value: string): HistoryEntry['stats'] => [{ label: 'Jours vécus', value }];
    expect(
      both(
        { reason: 'crash', durationMs: 5 * MINUTE, stats: stats('10') },
        { reason: 'crash', durationMs: 6 * MINUTE, stats: stats('11') },
      ).stats,
    ).toEqual(stats('11'));
    expect(
      both({ reason: 'crash', stats: stats('10') }, { reason: 'guest-gone', stats: stats('9') })
        .stats,
    ).toEqual(stats('9'));
  });
});

describe('SJ04, SK06 et le seuil', () => {
  it('4 min 59,999 ne compte pas et ne s’affiche pas « 5 min »; 5 min 00 compte', () => {
    const [under, exact] = [5 * MINUTE - 1, 5 * MINUTE];
    const count = (durationMs: number): unknown => scoreOf([entry({ durationMs })], SCORE_RULES);
    expect(count(under)).toMatchObject({ sessions: 0, ignored: 1 });
    expect(count(exact)).toMatchObject({ sessions: 1, ignored: 0 });
    const plain = (text: string): string => text.replace(/\s/g, ' ');
    expect([under, exact].map((ms) => plain(playedMinutes(ms)))).toEqual(['4 min', '5 min']);
    expect([under, exact].map((ms) => plain(playedDuration(ms)))).toEqual([
      '4 min 59 s',
      '5 min 0 s',
    ]);
    expect(plain(playedMinutes(59_999))).toContain('moins d');
  });

  it('CA-PF-062: seules une coupure, une disparition ou un plantage disent « interrompue »', () => {
    const reasons = ['stopped', 'end', 'disconnect-stop', 'guest-gone', 'crash'] as const;
    expect(reasons.map((reason) => resultOf(entry({ reason })))).toEqual([
      'session',
      'session',
      'interrupted',
      'interrupted',
      'interrupted',
    ]);
  });
});

describe('SJ05: séance tenue par un autre programme', () => {
  it('le total ne reste pas faux: il se refait dès que le fichier se libère', async () => {
    const dir = await tempDir('A');
    const seed = new LocalHistory(dir);
    for (const matchId of ['une', 'deux']) await seed.record(entry({ matchId }));
    const folder = path.join(dir, 'historique-local', GAME_ID);
    const name = (await readdir(folder)).find((file) => file.includes('deux')) ?? '';
    const file = path.join(folder, name);
    const content = JSON.stringify(entry({ matchId: 'deux' }));
    // Un dossier à sa place: illisible, sans être abîmé.
    await rm(file);
    await mkdir(file);
    const net = new SimNetwork({ seed: 9 });
    const a = await boot(net, 'Camille', dir);
    running = { net, machines: [a] };
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'première lecture', () => a.state().salon?.total?.sessions === 1);
    await rm(file, { recursive: true });
    await writeFile(file, content);
    await until(net, 'total refait', () => a.state().salon?.total?.sessions === 2);
    await settle(net, 100);
  });
});
