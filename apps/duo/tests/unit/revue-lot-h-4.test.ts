// Quatrième tranche du lot H: constats HT01 à HT05, HU01 à HU06 et restes de la relecture du
// 28 décembre 2026, 22 h 15.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import type { PlatformDeps } from '../../src/main/platform';
import {
  GAME_ID,
  backToSalon,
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

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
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
const days = (value: string): { label: string; value: string }[] => [
  { label: 'Jours vécus', value },
];
const counted = async (machine: Machine): Promise<string | undefined> =>
  (await machine.history.all(GAME_ID))[0]?.stats[0]?.value;
const current = async (machine: Machine): Promise<string | undefined> =>
  (await machine.saves.summary(GAME_ID))?.label;

/** A et B ont la même partie; B l'a continuée jusqu'à `ahead` révisions de plus. */
async function peerAhead(a: Machine, b: Machine, ahead: number): Promise<void> {
  const members = { members: [a.machineId, b.machineId] };
  const head = await b.saves.write(GAME_ID, save(1), members);
  await a.saves.storeRevision(GAME_ID, head.sha256, save(1).data);
  await a.saves.updateHead(GAME_ID, () => head);
  for (let count = 0; count < ahead; count += 1)
    await b.saves.write(GAME_ID, save(100 + count), members);
  for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
}

async function playTonight(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
  await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
  await a.platform.handleIntent('salon:accept-older', null);
  await play(net, a, b);
}

/** La partie de ce soir est la courante des deux côtés, et l'autre reste en copie. */
async function tonightWins(net: SimNetwork, a: Machine, b: Machine, kept: string): Promise<void> {
  await eventually(net, 'accord', async () => {
    const heads = [await a.saves.head(GAME_ID), await b.saves.head(GAME_ID)];
    return (
      heads[0]?.sha256 === heads[1]?.sha256 &&
      a.state().salon?.saveSyncing === false &&
      (await b.saves.backups(GAME_ID)).some((copy) => copy.label === kept)
    );
  });
  await settle(net, 1000);
  expect([await current(a), await current(b)]).toEqual(['Compteur 7', 'Compteur 7']);
}

describe('la partie jouée ce soir l’emporte sur celle qu’on n’a pas pu aller chercher', () => {
  it('HT01: tête d’ici tenue au moment où celle de l’autre arrive', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b, 20);
    const head = a.saves.head.bind(a.saves);
    a.saves.head = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    a.saves.head = head;
    await playTonight(net, a, b);
    for (const count of [5, 6, 7]) {
      a.game.count = count;
      await a.game.save('auto');
    }
    await backToSalon(net, a, b);
    await tonightWins(net, a, b, 'Compteur 119');
  });

  for (const back of ['pendant la partie', 'après la partie'] as const)
    it(`HT02: illisible en face, relue ${back}`, async () => {
      const { net, a, b } = await pair();
      await peerAhead(a, b, 20);
      const head = b.saves.head.bind(b.saves);
      const updateHead = b.saves.updateHead.bind(b.saves);
      b.saves.head = () => Promise.reject(locked());
      b.saves.updateHead = () => Promise.reject(locked());
      const readable = (): void => {
        b.saves.head = head;
        b.saves.updateHead = updateHead;
      };
      await together(net, a, b);
      await openSalon(net, a, b);
      await playTonight(net, a, b);
      a.game.count = 6;
      await a.game.save('auto');
      if (back === 'pendant la partie') readable();
      a.game.count = 7;
      await a.game.save('auto');
      await settle(net, 500);
      await backToSalon(net, a, b);
      readable();
      await b.platform.handleIntent('salon:retry-saves', null);
      await tonightWins(net, a, b, 'Compteur 119');
    });

  it('HT02: la réponse de l’autre porte son numéro, que la suite dépasse', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    const { sha256 } = await a.saves.write(GAME_ID, save(1));
    b.liaison.sendSave({ k: 'have', game: GAME_ID, sha: sha256, ok: true, revision: 500 });
    await settle(net, 300);
    a.game.count = 7;
    await a.game.save('auto');
    expect((await a.saves.head(GAME_ID))?.revision).toBeGreaterThan(500);
  });
});

describe('HR01: divergence dont l’autre moitié n’arrive pas', () => {
  it('la nôtre l’emporte, et le salon dit qu’une autre partie existe', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    for (const count of [1, 2, 3]) await a.saves.write(GAME_ID, save(count), members);
    const other = await b.saves.write(GAME_ID, save(40), members);
    const kept = await a.saves.head(GAME_ID);
    // Une inversion des deux dates se verrait.
    expect(kept?.writtenAt).not.toBe(other.writtenAt);
    b.saves.revision = () => Promise.resolve(null);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'conflict');
    expect(a.state().salon?.saveNote).toEqual({
      kind: 'conflict',
      kept: 'Compteur 3',
      keptAt: Date.parse(kept?.writtenAt ?? ''),
      other: 'Compteur 40',
      otherAt: Date.parse(other.writtenAt),
      absent: true,
    });
    expect(await current(a)).toBe('Compteur 3');
  });
});

describe('nombres de la séance', () => {
  async function played(deps: Partial<PlatformDeps> = {}) {
    const all = await pair(deps);
    await together(all.net, all.a, all.b);
    await openSalon(all.net, all.a, all.b);
    await play(all.net, all.a, all.b);
    return all;
  }

  it('HU01: fin ordinaire sans réponse du jeu: ceux de la dernière sauvegarde', async () => {
    const { net, a, b } = await played();
    a.game.stats = days('4');
    await a.game.save('auto');
    // Page figée: ni sauvegarde de sortie, ni résumé.
    a.game.host.stop = () => Promise.resolve();
    await backToSalon(net, a, b);
    for (const machine of [a, b])
      await eventually(net, 'comptée', async () => (await counted(machine)) === '4');
    const [entry] = await b.history.all(GAME_ID);
    expect(entry?.reason).toBe('stopped');
  });

  it('HU01: courant coupé pendant l’arrêt du jeu: le marqueur les porte encore', async () => {
    const { net, a } = await played();
    a.game.stats = days('4');
    await a.game.save('auto');
    a.game.host.stop = () => new Promise(() => undefined);
    await a.platform.handleIntent('match:stop', null);
    await eventually(net, 'inscrite', async () => (await a.history.all(GAME_ID)).length === 1);
    await settle(net, 300);
    const again = new SimNetwork({ seed: 10 });
    const reborn = await bootMachine(again, 'Camille', a.dir);
    expect(await reborn.history.all(GAME_ID)).toMatchObject([
      { reason: 'stopped', stats: days('4') },
    ]);
    await shutdown(again, reborn);
    running = running && { ...running, machines: running.machines.slice(1) };
  });

  it('HU02: sauvegarde de sortie qui échoue après la réponse du jeu', async () => {
    const { net, a, b } = await played();
    a.game.stats = days('2');
    await a.game.save('auto');
    a.game.stats = days('3');
    a.saves.write = async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      throw locked();
    };
    a.game.exitSave = false;
    const stop = a.game.host.stop.bind(a.game.host);
    a.game.host.stop = async (...args) => {
      void a.game.save('exit');
      await stop(...args);
    };
    await a.platform.handleIntent('match:stop', null);
    for (const machine of [a, b])
      await eventually(net, 'comptée', async () => (await counted(machine)) !== undefined);
    await settle(net, 500);
    expect([await counted(a), await counted(b)]).toEqual(['2', '2']);
  });

  it('HU03: jeu 0.24.0, seule la sauvegarde de sortie échoue: ses nombres restent', async () => {
    const { net, a, b } = await played();
    a.game.tellsProgress = false;
    a.game.stats = days('5');
    await a.game.save('auto');
    a.saves.write = () => Promise.reject(locked());
    await backToSalon(net, a, b);
    for (const machine of [a, b])
      await eventually(net, 'comptée', async () => (await counted(machine)) === '5');
  });
});

describe('copies et salon', () => {
  it('HT03: une copie vers anciennes/ est forcée sur le disque avant la tête', async () => {
    const dir = await tempDir('04');
    const saves = new LocalSaves(dir);
    const { sha256 } = await saves.write(GAME_ID, save(1));
    // Tête réduite à ce que Duo 0.4 écrivait.
    const file = path.join(slot(dir), 'head.json');
    const head = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
    const old = Object.entries(head).filter(
      ([key]) => !['ancestors', 'members', 'backups'].includes(key),
    );
    await writeFile(file, JSON.stringify(Object.fromEntries(old)));
    const order: string[] = [];
    const write = safeWrite.writeFileSafe;
    vi.spyOn(safeWrite, 'writeFileSafe').mockImplementation((target, data, options) => {
      order.push(path.relative(slot(dir), target));
      return write(target, data, options);
    });
    await saves.write(GAME_ID, save(2));
    expect(await readdir(path.join(slot(dir), 'anciennes'))).toEqual([`${sha256}.json`]);
    // `writeFileSafe` force l'écriture (fsync) avant de renommer.
    expect(order).toContain(path.join('anciennes', `${sha256}.json`));
  });

  it('HT04: l’invité qui ferme juste après la fin attend la sauvegarde de sortie', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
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
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'finie chez l’invité', () => b.state().match === null);
    await eventually(net, 'jeu arrêté', () => Promise.resolve(b.platform.canUpdate()));
    expect(b.platform.busy).toBe(true);
    expect(b.platform.interceptClose('window')).toBe(true);
    let closed = false;
    void b.platform.shutdown().then(() => (closed = true));
    await settle(net, 200);
    expect(closed).toBe(false);
    release();
    await until(net, 'fermée', () => closed);
    expect(await current(b)).toBe('Compteur 9');
  });

  for (const platform of ['win32', 'darwin'] as const)
    it(`HR18 (${platform}): jeu arrêté, dernière sauvegarde encore en route`, async () => {
      const { net, a, b } = await pair({ platform });
      await together(net, a, b);
      await openSalon(net, a, b);
      await play(net, a, b);
      const store = b.saves.storeRevision.bind(b.saves);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      b.saves.storeRevision = async (...args) => {
        await gate;
        await store(...args);
      };
      a.game.count = 9;
      await a.platform.handleIntent('match:stop', null);
      await until(net, 'finie', () => a.state().match === null);
      await eventually(net, 'jeu arrêté', () => Promise.resolve(a.platform.canUpdate()));
      await settle(net, 500);
      expect(a.platform.busy).toBe(true);
      // Sur Mac, Duo survit à sa fenêtre: l'envoi continue sans elle.
      expect(a.platform.interceptClose('window')).toBe(platform === 'win32');
      release();
      await eventually(net, 'reçue', () => Promise.resolve(!a.platform.busy));
      expect(a.platform.interceptClose('window')).toBe(false);
      expect(await current(b)).toBe('Compteur 9');
    });

  it('HT05: « Réessayer » réussi chez l’hôte efface aussi l’avis de l’invité', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await b.platform.refreshSaveSummaries();
    const head = b.saves.head.bind(b.saves);
    b.saves.head = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => b.state().salon?.saveNote?.kind === 'undelivered');
    b.saves.head = head;
    await a.platform.handleIntent('salon:retry-saves', null);
    await until(net, 'reçue', () => a.state().salon?.save?.label === 'Compteur 40');
    await until(net, 'avis effacé', () => b.state().salon?.saveNote === null);
  });

  it('HU06: même partie, numéro abîmé en face: rien ne bloque, et la suite passe', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b, 0);
    await b.saves.updateHead(GAME_ID, (head) => head && { ...head, revision: 5_000_000 });
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparé', () => a.state().salon?.saveSyncing === false);
    expect(a.state().salon?.saveNote).toBeNull();
    await play(net, a, b);
    a.game.count = 7;
    await backToSalon(net, a, b);
    await eventually(net, 'même partie', async () => (await current(b)) === 'Compteur 7');
    expect((await b.saves.head(GAME_ID))?.revision).toBeLessThan(100);
  });

  it('HU06: autre partie au numéro impossible: dite abîmée, et ce soir l’emporte', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(2), members);
    await b.saves.write(GAME_ID, save(40), { ...members, floor: 5_000_000 });
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    expect(a.state().salon?.saveNote).toMatchObject({ cause: 'damaged' });
    await playTonight(net, a, b);
    a.game.count = 7;
    await backToSalon(net, a, b);
    await tonightWins(net, a, b, 'Compteur 40');
  });
});

describe('historique', () => {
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

  it('HU04: séances 0.4 rattachées même si la partie a déjà ses joueurs', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(1), { members: [a.machineId, b.machineId] });
    await a.history.record(entry('ancienne'));
    await together(net, a, b);
    await eventually(net, 'rattachée', async () =>
      Boolean((await a.history.all(GAME_ID))[0]?.members?.includes(b.machineId)),
    );
  });

  it('HU04: rattachement en échec: la sauvegarde n’est pas dite illisible, et on réessaie', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await b.history.record(entry('ancienne'));
    const assign = b.history.assign.bind(b.history);
    b.history.assign = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'reçue', () => a.state().salon?.save?.label === 'Compteur 40');
    expect(a.state().salon?.saveNote).toBeNull();
    b.history.assign = assign;
    await a.platform.handleIntent('salon:retry-saves', null);
    await eventually(net, 'rattachée', async () =>
      Boolean((await b.history.all(GAME_ID))[0]?.members?.includes(a.machineId)),
    );
  });

  it('HU05: des séances écartées laissent une trace au journal', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    const members = [a.machineId, b.machineId];
    b.liaison.sendSave({
      k: 'h-entries',
      entries: [
        entry('bonne', { members }),
        entry('futur', { endedAt: '2999-01-01T00:00:00.000Z' }),
      ],
    });
    await eventually(net, 'bonne', async () => (await a.history.all(GAME_ID)).length === 1);
    expect(a.journal).toContainEqual(
      expect.objectContaining({ event: 'entries-refused', details: { refused: 1 } }),
    );
  });

  it('HS06: chez l’invité, le battement suffit à écarter la veille', async () => {
    const net = new SimNetwork({ seed: 9 });
    let asleep = 0;
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
      deps: { timings: { beatMs: 20 }, now: () => net.clock.now() + asleep },
    });
    running = { net, machines: [a] };
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    await settle(net, 4000);
    net.cut('192.168.1.10', '192.168.1.20');
    asleep = 8 * 3_600_000;
    await until(net, 'coupure vue', () => b.state().match?.phase === 'link-lost');
    await shutdown(net, b);
    // Seul: l'hôte n'a encore rien corrigé.
    const [alone] = await b.history.all(GAME_ID);
    expect(alone?.durationMs).toBeGreaterThanOrEqual(3900);
    expect(alone?.durationMs).toBeLessThan(10_000);
  });
});

describe('vieux jeu et dossier anciennes/', () => {
  it('HS14: la ligne de refus ne compte plus une fois la partie commencée', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await play(net, a, b);
    a.platform.gameEvents.saveIgnored();
    a.game.count = 41;
    await a.game.save('auto');
    const reasons = (await a.saves.backups(GAME_ID)).map((copy) => copy.reason);
    expect(reasons).toEqual(['previous']);
  });

  it('HS14: anciennes/ trop gros: dit au journal, rien d’effacé', async () => {
    const problems: string[] = [];
    const saves = new LocalSaves(await tempDir('gros'), (event) => problems.push(event), 10);
    for (let evening = 1; evening <= 5; evening += 1) {
      await saves.write(GAME_ID, save(evening * 100));
      await saves.write(GAME_ID, save(evening), { replaces: 'refused' });
    }
    expect(problems).toContain('archive-large');
    const dir = (saves as unknown as { dir: string }).dir;
    expect(await readdir(path.join(slot(dir), 'anciennes'))).toHaveLength(2);
  });

  it('HS11: courante abîmée que le vieux jeu refuse: c’est la copie lue qui est gardée', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(39), members);
    const broken = await a.saves.write(GAME_ID, save(40), members);
    await writeFile(path.join(slot(a.dir), `${broken.sha256}.json`), 'abîmé');
    b.saves.storeRevision = () => Promise.reject(locked());
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'repli', () => a.state().salon?.save?.label === 'Compteur 39');
    a.game.ignoresSave = true;
    await play(net, a, b);
    for (let count = 1; count <= 6; count += 1) {
      a.game.count = count;
      await a.game.save('auto');
    }
    const kept = await a.saves.backups(GAME_ID);
    expect(kept.find((copy) => copy.label === 'Compteur 39')?.reason).toBe('refused');
  });
});
