// Seconde tranche du lot H: constats HR01 à HR18 de la revue du 28 décembre 2026, joués par deux
// plateformes complètes ou directement sur le disque.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import * as v from 'valibot';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlatformDeps } from '../../src/main/platform';
import { GameStorageFiles } from '../../src/main/data/game-storage';
import type { HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import { SaveMessageSchema } from '../../src/main/data/save-wire';
import { SCORE_RULES, scoreOf } from '../../src/main/data/score';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import {
  GAME_ID,
  backToSalon,
  bootMachine,
  closeSalon,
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

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

async function pair(
  deps: Partial<PlatformDeps> = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), { deps });
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps });
  running = { net, machines: [a, b] };
  await together(net, a, b);
  return { net, a, b };
}

const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 1,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const locked = (): Error => Object.assign(new Error('tenu'), { code: 'EBUSY' });

describe('HR12: quitter Duo est une façon ordinaire de finir la soirée', () => {
  for (const [who, pick] of [
    ['l’hôte', 0],
    ['l’invité', 1],
  ] as const) {
    it(`${who} quitte en jeu: la séance s’inscrit chez les deux, avec sa durée et son résumé`, async () => {
      const { net, a, b } = await pair();
      await openSalon(net, a, b);
      await play(net, a, b);
      a.game.count = 9;
      a.game.stats = [{ label: 'Jours vécus', value: '3' }];
      await settle(net, 4000);
      const [leaver, other] = pick === 0 ? [a, b] : [b, a];
      await shutdown(net, leaver);
      await until(net, 'fin chez l’autre', () => other.state().match === null);
      const seen: HistoryEntry[] = [];
      for (const machine of [a, b]) {
        await eventually(net, `séance inscrite chez ${machine.name}`, async () => {
          const [entry] = await machine.history.all(GAME_ID);
          return entry?.stats.length === 1;
        });
        const entries = await machine.history.all(GAME_ID);
        expect(entries).toHaveLength(1);
        seen.push(...entries);
      }
      for (const entry of seen) {
        expect(entry.durationMs).toBeGreaterThanOrEqual(4000);
        expect(entry.durationMs).toBeLessThan(6000);
        expect(entry.reason).toBe('stopped');
      }
      expect((await b.saves.summary(GAME_ID))?.label).toBe('Compteur 9');
    });
  }

  it('arrêt brutal: la séance est inscrite au lancement suivant, avec sa durée', async () => {
    const { net, a, b } = await pair({ timings: { beatMs: 30 } });
    await openSalon(net, a, b);
    await play(net, a, b);
    await settle(net, 3000);
    // Le courant coupe chez l'hôte: on rallume sur ce que le disque porte à cet instant, écrit par
    // le seul battement (HS08).
    await eventually(net, 'marqueur à jour', async () => {
      const text = await readFile(path.join(a.dir, 'historique-local', 'en-cours.json'), 'utf8');
      return (JSON.parse(text) as HistoryEntry).durationMs >= 3000;
    });
    const again = new SimNetwork({ seed: 10 });
    const reborn = await bootMachine(again, 'Camille', a.dir);
    const entries = await reborn.history.all(GAME_ID);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ reason: 'crash' });
    expect(entries[0]?.durationMs).toBeGreaterThanOrEqual(3000);
    // Une seule fois.
    await shutdown(again, reborn);
    const third = await bootMachine(again, 'Camille', a.dir);
    expect(await third.history.all(GAME_ID)).toHaveLength(1);
    await shutdown(again, third);
  });

  it('HR18: une seconde fermeture attend la même fin que la première', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const write = a.saves.write.bind(a.saves);
    a.saves.write = async (...args) => {
      await gate;
      return write(...args);
    };
    let [first, second] = [false, false];
    void a.platform.shutdown().then(() => (first = true));
    void a.platform.shutdown().then(() => (second = true));
    await settle(net, 200);
    expect(a.state().closing).toBe(true);
    expect(a.platform.interceptClose('window')).toBe(true);
    expect([first, second]).toEqual([false, false]);
    release();
    await until(net, 'fermée', () => first && second);
    expect(a.platform.interceptClose('window')).toBe(false);
  });

  it('une dernière écriture en échec n’empêche jamais la fenêtre de se fermer', async () => {
    const { net, a, b } = await pair();
    running = { net, machines: [b] };
    const stop = a.liaison.stop.bind(a.liaison);
    a.liaison.stop = async () => {
      await stop();
      throw new Error('déjà fermée');
    };
    let done = false;
    void a.platform
      .shutdown()
      .catch(() => undefined)
      .then(() => (done = true));
    await until(net, 'fermée', () => done);
    expect(a.platform.interceptClose('window')).toBe(false);
  });
});

describe('HR02: les révisions de Duo 0.4 ne s’effacent jamais sans avoir été rangées', () => {
  async function legacy(days: number): Promise<{ dir: string; shas: string[] }> {
    const dir = await tempDir('04');
    await mkdir(slot(dir), { recursive: true });
    const shas: string[] = [];
    let size = 0;
    for (let day = 1; day <= days; day += 1) {
      const data = JSON.stringify({ day });
      const sha = createHash('sha256').update(data).digest('hex');
      await writeFile(path.join(slot(dir), `${sha}.json`), data);
      size = data.length;
      shas.unshift(sha);
    }
    await writeFile(
      path.join(slot(dir), 'head.json'),
      JSON.stringify({
        schema: 1,
        revision: days,
        sha256: shas[0],
        label: 'Jour',
        progress: null,
        dataSchema: 1,
        gameVersion: '0.24.0',
        size,
        writtenAt: '2026-12-27T20:00:00.000Z',
        previous: shas.slice(1, 4),
      }),
    );
    return { dir, shas };
  }

  async function onDisk(dir: string): Promise<Set<string>> {
    const kept = await readdir(path.join(slot(dir), 'anciennes')).catch(() => [] as string[]);
    return new Set(
      [...(await readdir(slot(dir))), ...kept].map((name) => name.replace(/\.json$/, '')),
    );
  }

  it('premier rangement en échec: dit au journal, rien d’effacé, repris à l’écriture suivante', async () => {
    const { dir, shas } = await legacy(8);
    // Un fichier à la place du dossier: le rangement échoue vraiment, comme un dossier tenu.
    await writeFile(path.join(slot(dir), 'anciennes'), 'x');
    const problems: string[] = [];
    const saves = new LocalSaves(dir, (event) => problems.push(event));
    for (let count = 1; count <= 6; count += 1) await saves.write(GAME_ID, save(count));
    expect(problems).toContain('uncited-not-moved');
    const kept = await onDisk(dir);
    for (const sha of shas.slice(4)) expect(kept).toContain(sha);

    const { unlink } = await import('node:fs/promises');
    await unlink(path.join(slot(dir), 'anciennes'));
    for (let count = 7; count <= 12; count += 1) await saves.write(GAME_ID, save(count));
    const archived = await readdir(path.join(slot(dir), 'anciennes'));
    for (const sha of shas) expect(archived).toContain(`${sha}.json`);
  });

  it('tête reprise de sa copie `.bak`: la dernière révision, non citée, n’est pas effacée', async () => {
    const dir = await tempDir('bak');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1));
    await saves.write(GAME_ID, save(2));
    const lost = await saves.write(GAME_ID, save(3));
    await writeFile(path.join(slot(dir), 'head.json'), '{"tronq');
    // Une simple lecture du salon consomme la réparation: la suite doit s'en souvenir.
    await saves.status(GAME_ID);
    for (let count = 4; count <= 9; count += 1) await saves.write(GAME_ID, save(count));
    expect(await onDisk(dir)).toContain(lost.sha256);
  });
});

describe('HR03 et HR04: têtes reçues du réseau ou relues du disque', () => {
  const head = {
    schema: 1,
    revision: 3,
    sha256: 'a'.repeat(64),
    label: 'Jour 3',
    progress: null,
    dataSchema: 1,
    gameVersion: '1.0.0',
    size: 10,
    writtenAt: '2026-12-28T20:00:00.000Z',
    ancestors: [],
    members: null,
    backups: [],
  };
  const received = (change: object): boolean =>
    v.is(SaveMessageSchema, { k: 'head', game: GAME_ID, head: { ...head, ...change } });

  it('refuse une date invalide et un numéro démesuré', () => {
    expect(received({})).toBe(true);
    for (const writtenAt of ['hier', '2026-13-45T99:00:00.000Z', ''])
      expect(received({ writtenAt })).toBe(false);
    for (const revision of [1e21, 2 ** 53, 1.5, -1]) expect(received({ revision })).toBe(false);
  });

  it('une date fausse déjà sur le disque ne rend pas la partie illisible ni la date fausse', async () => {
    const dir = await tempDir('date');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(4));
    const file = path.join(slot(dir), 'head.json');
    const raw = JSON.parse(await readFile(file, 'utf8')) as object;
    await writeFile(file, JSON.stringify({ ...raw, writtenAt: 'hier', revision: 1e21 }));
    const status = await saves.status(GAME_ID);
    if (status.kind !== 'ok') throw new Error(status.kind);
    expect(status.summary.label).toBe('Compteur 4');
    expect(Number.isFinite(status.summary.writtenAt)).toBe(true);
    const next = await saves.write(GAME_ID, save(5));
    expect(Number.isSafeInteger(next.revision)).toBe(true);
    expect((await saves.write(GAME_ID, save(6))).revision).toBe(next.revision + 1);
  });

  it('refuse une partie plus grosse que le plafond du jeu', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    const huge = { ...save(1), data: new TextEncoder().encode(`"${'x'.repeat(5_000_000)}"`) };
    const big = await b.saves.write(GAME_ID, huge, members);
    b.liaison.sendSave({ k: 'head', game: GAME_ID, head: big });
    await eventually(net, 'refus dit au journal', () =>
      Promise.resolve(a.journal.some((line) => line.event === 'sync-too-large')),
    );
    expect(await a.saves.head(GAME_ID)).toBeNull();
  });
});

describe('HR01: la partie plus avancée qu’on n’a pas pu recevoir', () => {
  for (const local of [null, 2]) {
    it(`${local === null ? 'sans sauvegarde ici' : 'avec une copie plus ancienne ici'}: dit aux deux, confirmation avant de lancer, Réessayer la ramène`, async () => {
      const net = new SimNetwork({ seed: 9 });
      const a = await bootMachine(net, 'Camille', await tempDir('A'));
      const b = await bootMachine(net, 'Sacha', await tempDir('B'));
      running = { net, machines: [a, b] };
      const members = { members: [a.machineId, b.machineId] };
      if (local !== null) await a.saves.write(GAME_ID, save(local), members);
      for (const count of [2, 3, 40]) await b.saves.write(GAME_ID, save(count), members);
      const store = a.saves.storeRevision.bind(a.saves);
      a.saves.storeRevision = () => Promise.reject(locked());
      await Promise.all([a.platform.refreshSaveSummaries(), b.platform.refreshSaveSummaries()]);
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'dit à l’hôte', () => a.state().salon?.saveNote?.kind === 'unreceived');
      await until(net, 'dit à l’invité', () => b.state().salon?.saveNote?.kind === 'undelivered');
      expect(a.state().salon?.saveNote).toMatchObject({ label: 'Compteur 40', cause: 'locked' });
      expect(a.state().salon?.peerCopy).toBeNull();
      expect((await a.platform.handleIntent('salon:ready', { ready: true })).ok).toBe(false);

      a.saves.storeRevision = store;
      await a.platform.handleIntent('salon:retry-saves', null);
      await until(net, 'partie reçue', () => a.state().salon?.save?.label === 'Compteur 40');
      expect(a.state().salon?.saveNote).toBeNull();
      await play(net, a, b);
      expect(a.game.count).toBe(40);
    });
  }

  it('confirmée malgré tout: la partie se lance, celle de l’autre reste en copie', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    const members = { members: [a.machineId, b.machineId] };
    await b.saves.write(GAME_ID, save(40), members);
    const store = a.saves.storeRevision.bind(a.saves);
    a.saves.storeRevision = () => Promise.reject(locked());
    await b.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await play(net, a, b);
    expect(a.game.count).toBe(0);
    a.saves.storeRevision = store;
    a.game.count = 1;
    await backToSalon(net, a, b);
    for (const machine of [a, b])
      await eventually(net, 'copie gardée', async () =>
        (await machine.saves.backups(GAME_ID)).some((copy) => copy.label === 'Compteur 40'),
      );
  });
});

describe('HR13 et HR15: ce qui compte dans le score', () => {
  const entry = (minutes: number, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
    schema: 1,
    matchId: `s-${String(minutes)}-${more.reason ?? 'stopped'}`,
    gameId: GAME_ID,
    gameVersion: '1.0.0',
    play: 'session',
    role: 'host',
    endedAt: '2026-12-28T20:00:00.000Z',
    durationMs: minutes * 60_000,
    reason: 'stopped',
    outcome: null,
    progress: 0.3,
    stats: [{ label: 'Jours vécus', value: '2' }],
    ...more,
  });
  const rules = { ...SCORE_RULES, sessions: 'played' as const };

  it('une séance compte dès 5 minutes, quelle que soit sa fin', () => {
    const total = scoreOf(
      [
        entry(60, { reason: 'crash' }),
        entry(50, { reason: 'guest-gone' }),
        entry(40, { reason: 'disconnect-stop' }),
        entry(30),
        entry(4),
      ],
      rules,
    );
    expect(total).toMatchObject({
      sessions: 4,
      ignored: 1,
      durationMs: 180 * 60_000,
      stats: [{ label: 'Jours vécus', value: 8 }],
    });
    expect(total).not.toHaveProperty('progress');
  });

  it('un jeu de partie garde sa règle: une partie interrompue ne compte pas', () => {
    const total = scoreOf(
      [
        entry(60, { play: 'match', reason: 'crash' }),
        entry(2, { play: 'match', reason: 'end', outcome: 'win-host' }),
      ],
      rules,
    );
    expect(total).toMatchObject({ sessions: 1, ignored: 1, versus: { won: 1, lost: 0, draw: 0 } });
  });

  it('l’avancement est celui de la partie en cours, dit à côté d’elle', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.progress = 0.4;
    await backToSalon(net, a, b);
    await until(net, 'avancement chez l’invité', () => b.state().salon?.saveProgress === 0.4);
    expect(a.state().salon?.saveProgress).toBe(0.4);
  });
});

describe('HR14: le même historique sur les deux écrans', () => {
  const entry = (id: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
    schema: 1,
    matchId: id,
    gameId: GAME_ID,
    gameVersion: '1.0.0',
    play: 'session',
    role: 'host',
    endedAt: '2026-12-20T20:00:00.000Z',
    durationMs: 3_600_000,
    reason: 'stopped',
    outcome: null,
    progress: null,
    stats: [],
    ...more,
  });

  it('union des séances, la plus complète l’emporte, place inversée, une seule fois', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    const members = [a.machineId, b.machineId];
    const stats = [{ label: 'Jours vécus', value: '4' }];
    await a.history.record(entry('seulement-a', { members, stats }));
    await b.history.record(
      entry('seulement-b', { members, role: 'host', endedAt: '2026-12-22T20:00:00.000Z' }),
    );
    await a.history.record(entry('commune', { members, reason: 'stopped', stats }));
    await b.history.record(
      entry('commune', { members, role: 'guest', reason: 'crash', durationMs: 1000 }),
    );
    await a.history.record(entry('avec-un-tiers', { members: [a.machineId, 'machine-tierce'] }));
    await together(net, a, b);
    await eventually(net, 'historiques réunis', async () => {
      const [mine, theirs] = [await a.history.all(GAME_ID), await b.history.all(GAME_ID)];
      return mine.length === 4 && theirs.length === 3;
    });
    const theirs = await b.history.all(GAME_ID);
    expect(theirs.map((item) => item.matchId)).toEqual(['seulement-b', 'commune', 'seulement-a']);
    expect(theirs.find((item) => item.matchId === 'seulement-a')?.role).toBe('guest');
    expect(theirs.find((item) => item.matchId === 'commune')).toMatchObject({
      reason: 'stopped',
      durationMs: 3_600_000,
      stats,
      role: 'guest',
    });
    await openSalon(net, a, b);
    await until(net, 'mêmes écrans', () => {
      const [mine, other] = [a.state().salon, b.state().salon];
      return mine?.total?.sessions === 4 && other?.total?.sessions === 3;
    });
    const [mine, other] = [a.state().salon, b.state().salon];
    // La séance avec un tiers ne sort pas de chez A, qui la montre avec sa mention.
    expect([mine?.total?.elsewhere, other?.total?.elsewhere]).toEqual([1, 0]);
    for (const machine of [a, b])
      await machine.platform.handleIntent('salon:history', { open: true });
    const common = (machine: Machine): unknown =>
      machine.state().salon?.fullHistory?.filter((item) => !item.elsewhere);
    expect(common(a)).toEqual(common(b));
    expect(common(a)).toHaveLength(3);
    expect(other?.history).toHaveLength(3);
    // Le temps suit le compte affiché; les sommes aussi (la séance du tiers n'en porte pas).
    const sums = [{ label: 'Jours vécus', value: 8 }];
    expect(mine?.total).toMatchObject({ durationMs: 4 * 3_600_000, stats: sums });
    expect(other?.total).toMatchObject({ durationMs: 3 * 3_600_000, stats: sums });
  });

  it('une entrée reçue hors limites est refusée', async () => {
    const { net, a, b } = await pair();
    const good = entry('bonne', { members: [a.machineId, b.machineId] });
    const bad = [
      { ...good, matchId: '../../evasion' },
      { ...good, matchId: 'futur', endedAt: '2999-01-01T00:00:00.000Z' },
      { ...good, matchId: 'longue', durationMs: 1e15 },
      { ...good, matchId: 'autre-jeu', gameId: 'pas-installe' },
    ];
    for (const item of [...bad, good])
      b.liaison.sendSave({ k: 'h-entries', entries: [item] } as never);
    await eventually(net, 'bonne reçue', async () => (await a.history.all(GAME_ID)).length === 1);
    expect((await a.history.all(GAME_ID))[0]?.matchId).toBe('bonne');
  });

  it('un plantage s’inscrit aussi sur la machine qui plante', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    await settle(net, 2000);
    b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    for (const machine of [a, b])
      await eventually(net, 'inscrite', async () => {
        const [item] = await machine.history.all(GAME_ID);
        return item?.reason === 'crash' && item.durationMs >= 2000;
      });
  });
});

describe('mineurs', () => {
  it('HR01: pas reçue au moment de lancer: retour au salon, rien n’est joué ni écrit', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    a.saves.storeRevision = () => Promise.reject(locked());
    await b.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    // Sans passer par le bouton: la garde du salon n'est pas la seule.
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'retour', () => a.state().notice?.kind === 'save-not-received');
    await until(net, 'sans partie', () => a.state().match === null && b.state().match === null);
    expect(a.game.init).toBeNull();
    expect(a.state().salon).not.toBeNull();
    expect(await a.saves.head(GAME_ID)).toBeNull();
  });

  it('HR10: le Duo d’en face ne partage pas les sauvegardes: l’invité le lit aussi', async () => {
    // Un hôte 0.4: aucun message des sauvegardes ne part jamais de lui.
    const mute = vi.spyOn(NetworkLiaison.prototype, 'sendSave').mockReturnValue(true);
    const { net, a, b } = await pair({ appVersion: '0.4.0' });
    b.platform.handleIntent('salon:retry-saves', null).catch(() => undefined);
    await openSalon(net, a, b);
    await eventually(net, 'dit à l’invité', () =>
      Promise.resolve(b.state().salon?.peerCopy === 'unsupported'),
    );
    mute.mockRestore();
  });

  it('HR05: réglages momentanément illisibles au lancement: rien n’est écrasé', async () => {
    const dir = await tempDir('reglages');
    const failures: unknown[] = [];
    const files = new GameStorageFiles(dir, (_game, error) => failures.push(error));
    files.save(GAME_ID, { volume: '40', qualite: 'basse' });
    await files.flush();
    const read = vi.spyOn(files as unknown as { read(id: string): Promise<unknown> }, 'read');
    read.mockRejectedValueOnce(locked());
    await expect(files.load(GAME_ID)).rejects.toThrow();
    files.save(GAME_ID, { volume: '10' });
    await files.flush();
    expect(await files.load(GAME_ID)).toEqual({ volume: '10', qualite: 'basse' });
    expect(failures).toEqual([]);
  });

  it('HR06: une copie d’une partie 0.4 jouée avec un tiers ne sort pas après reprise', async () => {
    const { net, a, b } = await pair();
    const third = '9c9c9c9c-0000-4000-8000-000000000003';
    const with3 = (day: number): SaveWrite => ({
      ...save(day),
      data: new TextEncoder().encode(JSON.stringify({ day, players: [a.machineId, third] })),
    });
    await a.saves.write(GAME_ID, with3(1));
    await a.saves.write(GAME_ID, with3(2));
    await a.platform.refreshSaveSummaries();
    await openSalon(net, a, b);
    const [copy] = await a.saves.backups(GAME_ID);
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await settle(net, 1500);
    expect((await a.saves.summary(GAME_ID))?.label).toBe('Compteur 1');
    expect(await b.saves.head(GAME_ID)).toBeNull();
  });

  it('HR08: partie que le jeu 0.24.0 refuse: jamais sortie des copies, chez aucun des deux', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    await a.platform.handleIntent('end:dismiss', null);
    a.game.ignoresSave = true;
    await play(net, a, b);
    for (let count = 1; count <= 12; count += 1) {
      a.game.count = count;
      await a.game.save('auto');
    }
    await backToSalon(net, a, b);
    // Puis bien d'autres parties mises de côté: les cinq places ordinaires se remplissent.
    for (let round = 100; round < 108; round += 1) {
      await a.saves.write(GAME_ID, save(round), { replaces: 'replaced' });
    }
    const labels = (await a.saves.backups(GAME_ID)).map((item) => item.label);
    expect(labels).toContain('Compteur 40');
    await eventually(net, 'gardée chez l’autre', async () =>
      (await b.saves.backups(GAME_ID)).some((item) => item.label === 'Compteur 40'),
    );
    await a.platform.handleIntent('end:dismiss', null);
    await b.platform.handleIntent('end:dismiss', null);
    await closeSalon(net, a, b);
  });

  it('HR08: même au-delà de ses places, une partie refusée est rangée, pas effacée', async () => {
    const dir = await tempDir('refus');
    const saves = new LocalSaves(dir);
    const refused: string[] = [];
    for (let evening = 1; evening <= 6; evening += 1) {
      refused.push((await saves.write(GAME_ID, save(evening * 100))).sha256);
      await saves.write(GAME_ID, save(evening), { replaces: 'refused' });
    }
    const kept = [
      ...(await readdir(slot(dir))),
      ...(await readdir(path.join(slot(dir), 'anciennes'))),
    ];
    for (const sha of refused) expect(kept).toContain(`${sha}.json`);
  });
});

describe('relecture de la seconde tranche', () => {
  const crash = (machine: Machine): void => {
    machine.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
  };

  it('plantage après « Nouvelle partie »: le salon propose de continuer celle-ci', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    a.game.count = 7;
    await a.game.save('auto');
    crash(a);
    await until(net, 'partie neuve proposée', () => {
      const salon = a.state().salon;
      return salon?.saveChoice === 'continue' && salon.save?.label === 'Compteur 7';
    });
    for (const machine of [a, b]) await machine.platform.handleIntent('notice:dismiss', null);
    await play(net, a, b);
    expect(a.game.count).toBe(7);
  });

  it('plantage, puis coupure pendant la partie suivante: elle n’est pas arrêtée', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    crash(b);
    await until(net, 'finie', () => a.state().match === null);
    for (const machine of [a, b]) await machine.platform.handleIntent('notice:dismiss', null);
    await settle(net, 500);
    await play(net, a, b);
    net.cut('192.168.1.10', '192.168.1.20');
    await until(net, 'coupure', () => b.state().match?.phase === 'link-lost');
    net.restore('192.168.1.10', '192.168.1.20');
    await until(net, 'retour', () => b.state().match?.phase === 'paused');
    await settle(net, 1000);
    expect(a.state().match?.phase).toBe('paused');
    expect(b.state().match?.phase).toBe('paused');
  });

  it('quitter pendant le chargement n’écrit rien par-dessus la partie', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    // L'invité ne finit jamais de charger.
    b.liaison.reportLoaded = () => undefined;
    // « C'est parti » vaut pour la partie affichée (HB07): l'invité voit d'abord le nouveau choix.
    await until(net, 'choix vu', () => b.state().salon?.saveChoice === 'new');
    for (const machine of [a, b])
      await machine.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'chargement', () => a.game.init !== null && a.state().match !== null);
    await settle(net, 200);
    await shutdown(net, a);
    expect((await a.saves.summary(GAME_ID))?.label).toBe('Compteur 40');
    expect(await a.history.all(GAME_ID)).toHaveLength(1);
  });

  it('la fermeture attend une sauvegarde de sortie plus lente que le jeu', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 9;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const write = a.saves.write.bind(a.saves);
    a.saves.write = async (...args) => {
      await gate;
      return write(...args);
    };
    // Comme le SDK au bout d'1,5 s: le résumé part sans attendre l'écriture, la vue est détruite.
    a.game.exitSave = false;
    const stop = a.game.host.stop.bind(a.game.host);
    a.game.host.stop = async (...args) => {
      void a.game.save('exit');
      await stop(...args);
    };
    let closed = false;
    void a.platform.shutdown().then(() => (closed = true));
    await settle(net, 500);
    expect(closed).toBe(false);
    release();
    await until(net, 'fermée', () => closed);
    for (const machine of [a, b])
      expect((await machine.saves.summary(GAME_ID))?.label).toBe('Compteur 9');
  });

  it('une clé retirée par le jeu ne revient pas après une lecture ratée au lancement', async () => {
    const files = new GameStorageFiles(await tempDir('cles'), () => undefined);
    files.save(GAME_ID, { volume: '40', qualite: 'basse' });
    await files.flush();
    const read = vi.spyOn(files as unknown as { read(id: string): Promise<unknown> }, 'read');
    read.mockRejectedValueOnce(locked());
    await expect(files.load(GAME_ID)).rejects.toThrow();
    files.save(GAME_ID, { volume: '10', essai: '1' });
    await files.flush();
    files.save(GAME_ID, { volume: '10' });
    await files.flush();
    // « qualite », que le jeu n'a jamais vue, reste; « essai », qu'il a retirée, ne revient pas.
    expect(await files.load(GAME_ID)).toEqual({ volume: '10', qualite: 'basse' });
  });
});
