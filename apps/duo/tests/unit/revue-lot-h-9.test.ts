// Neuvième tranche du lot H: constats HG et réglages de la relecture du 29 décembre 2026, 4 h 20.
import { mkdir, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import type { PlatformDeps } from '../../src/main/platform';
import { GameStorageFiles } from '../../src/main/data/game-storage';
import { t } from '../../src/renderer/textes';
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

vi.setConfig({ testTimeout: 15_000 });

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

const BOTH = { members: ['machine-du-mac', 'machine-du-pc'] };
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 7,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const failure = (code: string): Error => Object.assign(new Error(code), { code });
const kind = (machine: Machine): string | null => machine.state().salon?.saveNote?.kind ?? null;
const refresh = async (...machines: Machine[]): Promise<void> => {
  for (const machine of machines) await machine.platform.refreshSaveSummaries();
};

/** `head.json` ne s'écrit plus (tenu par un autre programme); le reste, si. */
function holdHead(): { release: () => void } {
  const json = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
  return {
    release: () => {
      json.mockRestore();
    },
  };
}

async function started(deps: Partial<PlatformDeps> = {}) {
  const all = await pair(deps);
  await together(all.net, all.a, all.b);
  await openSalon(all.net, all.a, all.b);
  await play(all.net, all.a, all.b);
  return all;
}

/** Un soir, la tête n'a pas pu s'écrire: la sauvegarde 41 est saine, et « retrouvée ». */
async function lostHead(machine: Machine, members: { members: string[] }): Promise<void> {
  const held = holdHead();
  await expect(machine.saves.write(GAME_ID, save(41), members)).rejects.toThrow();
  held.release();
}

const ready = async (machine: Machine): Promise<boolean> =>
  (await machine.platform.handleIntent('salon:ready', { ready: true })).ok;

interface Members {
  members: string[];
}

/** La même partie sur les deux machines. */
async function shared(a: Machine, b: Machine, members: Members): Promise<void> {
  const base = await b.saves.write(GAME_ID, save(1), members);
  await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
  await a.saves.updateHead(GAME_ID, () => base);
}

describe('HG01: ce que le salon n’a pas montré ne refuse pas le départ', () => {
  for (const where of ['here', 'there'] as const)
    it(`retrouvée (${where}) et sauvegarde d’en face illisible: après l’accord, elle se choisit`, async () => {
      const { net, a, b } = await pair();
      const members = { members: [a.machineId, b.machineId] };
      await shared(a, b, members);
      await lostHead(where === 'here' ? a : b, members);
      await refresh(a, b);
      b.saves.head = () => Promise.reject(failure('EBUSY'));
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'pas reçue', () => kind(a) === 'unreceived');
      await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
      await a.platform.handleIntent('salon:accept-older', null);
      expect(a.state().salon?.saveNote).toMatchObject({ kind: 'found', where });
      expect(await ready(a)).toBe(false);
      expect((await a.platform.handleIntent('salon:keep-save', null)).ok).toBe(true);
      expect(a.state().salon?.saveNote).toMatchObject({ kind: 'unreceived', accepted: true });
      await play(net, a, b);
      expect(a.game.count).toBe(1);
    });

  it('partie d’un jeu plus récent, retrouvée, « Nouvelle partie »: le départ a lieu', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, { ...save(1), gameVersion: '9.0.0' }, members);
    await lostHead(a, members);
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'plus récente', () => kind(a) === 'newer');
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    expect(a.game.count).toBe(0);
  });

  it('« C’est parti » passé juste avant la note: retour au salon, qui dit pourquoi', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(1), members);
    await lostHead(a, members);
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    // Sans passer par l'intention, que le processus principal refuse déjà.
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'retour', () => a.state().notice !== null && a.state().match === null);
    expect(a.state().notice).toMatchObject({ kind: 'save-not-received', cause: 'found' });
    expect(kind(a)).toBe('found');
    expect(a.game.init).toBeNull();
  });
});

describe('réglages du jeu qui n’ont pas pu se lire', () => {
  it('une clé entière réécrite ne recouvre pas les réglages du joueur', async () => {
    const files = new GameStorageFiles(await tempDir('reglages'), () => undefined);
    const mine = { texte: 'tres-grand', volume: 0.3 };
    files.save(GAME_ID, { interface: JSON.stringify(mine), qualite: 'basse' });
    await files.flush();
    const read = vi.spyOn(files as unknown as { read(id: string): Promise<unknown> }, 'read');
    read.mockImplementationOnce(() => new Promise(() => undefined));
    await expect(files.load(GAME_ID, 20)).rejects.toThrow();
    // Le jeu est parti de ses réglages d'origine; deux gestes, donc deux écritures.
    for (const volume of [0.8, 0.9]) {
      const seen = { texte: 'normal', volume, aide: 'entiere' };
      files.save(GAME_ID, { interface: JSON.stringify(seen), carte: '1' });
      await files.flush();
    }
    const kept = await files.load(GAME_ID);
    expect(JSON.parse(kept.interface ?? '')).toEqual({ ...mine, aide: 'entiere' });
    expect(kept).toMatchObject({ qualite: 'basse', carte: '1' });
    // Relus pour de bon: le geste suivant compte.
    files.save(GAME_ID, { ...kept, interface: JSON.stringify({ ...mine, volume: 0.5 }) });
    await files.flush();
    const next = await files.load(GAME_ID);
    expect(JSON.parse(next.interface ?? '')).toEqual({ ...mine, volume: 0.5 });
  });

  it('le joueur concerné le lit, l’autre non', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200 } });
    const { deps } = b.platform as unknown as {
      deps: { gameStorage: { read(): Promise<unknown> } };
    };
    deps.gameStorage.read = () => new Promise(() => undefined);
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(b.state().match).toMatchObject({ settingsUnread: true, saveBand: 'settings-unread' });
    expect(a.state().match).toMatchObject({ settingsUnread: false, saveBand: null });
  });
});

describe('HG02 à HG06', () => {
  it('HG02: retrouvée d’un autre duo: le départ est libre, la liste la montre', async () => {
    const { net, a, b } = await pair();
    await shared(a, b, { members: [a.machineId, b.machineId] });
    for (const machine of [a, b])
      await lostHead(machine, { members: [machine.machineId, 'ancien-pc'] });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await settle(net, 300);
    expect([kind(a), kind(b)]).toEqual([null, null]);
    await until(net, 'liste', () =>
      (a.state().salon?.setAside ?? []).some(
        (copy) => copy.label === 'Compteur 41' && copy.elsewhere,
      ),
    );
    expect(await ready(a)).toBe(true);
  });

  it('HG03: tête réécrite par un choix, ou reprise de la précédente: toujours proposée', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    const held = holdHead();
    await expect(saves.write(GAME_ID, save(41), BOTH)).rejects.toThrow();
    held.release();
    await saves.updateHead(GAME_ID, (head) =>
      head === null ? null : { ...head, revision: head.revision + 1 },
    );
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: { label: 'Compteur 41' } });

    const dir = await tempDir('B');
    const other = new LocalSaves(dir);
    await other.write(GAME_ID, save(1), BOTH);
    const last = await other.write(GAME_ID, save(2), BOTH);
    const again = holdHead();
    await expect(other.write(GAME_ID, save(41), BOTH)).rejects.toThrow();
    again.release();
    await writeFile(path.join(slot(dir), `${last.sha256}.json`), 'abîmée');
    await other.fallBack(GAME_ID);
    expect(await other.status(GAME_ID)).toMatchObject({
      summary: { label: 'Compteur 1' },
      newer: { label: 'Compteur 41' },
    });
  });

  it('HG03: choix entre deux parties, une retrouvée derrière: dite ensuite aux deux', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(1), { members: [a.machineId, b.machineId], alone: true });
    await a.saves.write(GAME_ID, save(500), { members: [a.machineId, b.machineId], alone: true });
    await lostHead(a, { members: [a.machineId, b.machineId] });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'choix', () => kind(a) === 'choice');
    await a.platform.handleIntent('salon:choose-save', { keep: 'here' });
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    expect(a.state().salon?.saveNote).toMatchObject({ current: 'Compteur 500' });
  });

  for (const host of ['a', 'b'] as const)
    it(`HG04: laissée par l’hôte (${host === 'a' ? 'chez lui' : 'chez l’invité'}), elle reste dans la liste`, async () => {
      const { net, a, b } = await pair();
      const members = { members: [a.machineId, b.machineId] };
      await shared(a, b, members);
      await lostHead(a, members);
      await refresh(a, b);
      await together(net, a, b);
      const [first, second] = host === 'a' ? [a, b] : [b, a];
      await openSalon(net, first, second);
      await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
      await first.platform.handleIntent('salon:keep-save', null);
      await settle(net, 500);
      const held = holdHead();
      for (const count of [50, 51, 52, 53, 54, 55])
        await expect(a.saves.write(GAME_ID, save(count), members)).rejects.toThrow();
      held.release();
      const labels = (await a.saves.backups(GAME_ID)).map((copy) => copy.label);
      expect(labels).toContain('Compteur 41');
    });

  it('HG05: première ouverture après Duo 0.4: la sauvegarde sans tête se propose', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1));
    const file = path.join(slot(dir), 'head.json');
    const bare = Object.fromEntries(
      Object.entries(JSON.parse(await readFile(file, 'utf8')) as object).filter(
        ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
      ),
    );
    const at = Date.parse(head.writtenAt);
    await rm(path.join(slot(dir), 'fiches'), { recursive: true });
    const { createHash } = await import('node:crypto');
    const add = async (count: number, when: number): Promise<void> => {
      const { data } = save(count);
      const name = `${createHash('sha256').update(data).digest('hex')}.json`;
      await writeFile(path.join(slot(dir), name), data);
      await utimes(path.join(slot(dir), name), when / 1000, when / 1000);
    };
    await add(41, at + 240_000);
    // Une révision que la 0.4 ne citait déjà plus: ancienne, elle ne passe pas pour la dernière.
    await add(7, at - 86_400_000);
    await writeFile(file, JSON.stringify(bare));
    expect(await new LocalSaves(dir).status(GAME_ID)).toMatchObject({
      newer: { writtenAt: new Date(at + 240_000).toISOString() },
    });
    const found = (await saves.backups(GAME_ID)).filter((copy) => copy.place === 'found');
    expect(found).toHaveLength(1);
    expect((await saves.restore(GAME_ID, found[0]?.sha256 ?? ''))?.revision).toBeGreaterThan(1);
  });

  it('HG05: dossier recopié, dates de fichiers sans valeur: rien n’est inventé', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), { now: new Date(Date.now() - 86_400_000) });
    const file = path.join(slot(dir), 'head.json');
    const { schema, revision, sha256, label, progress, dataSchema, gameVersion, size, writtenAt } =
      JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
    const bare = { schema, revision, sha256, label, progress, dataSchema, gameVersion, size };
    await writeFile(file, JSON.stringify({ ...bare, writtenAt, previous: [] }));
    await rm(path.join(slot(dir), 'fiches'), { recursive: true });
    await mkdir(slot(dir), { recursive: true });
    const { createHash } = await import('node:crypto');
    const { data } = save(7);
    await writeFile(
      path.join(slot(dir), `${createHash('sha256').update(data).digest('hex')}.json`),
      data,
    );
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', newer: null });
  });

  it('HG06: retour à la partie commune: l’avis « autre ordinateur » s’efface', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    const restore = async (label: string): Promise<void> => {
      const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === label);
      await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    };
    await restore('Compteur 480');
    await until(net, 'dit', () => kind(b) === 'elsewhere');
    await restore('Compteur 3');
    await settle(net, 1000);
    expect(kind(b)).not.toBe('elsewhere');
  });

  it('partie jouée avec un tiers: son nom ne part jamais en face', async () => {
    const { net, a, b } = await pair();
    const sent: string[] = [];
    const send = a.liaison.sendSave.bind(a.liaison);
    a.liaison.sendSave = (message) => {
      sent.push(JSON.stringify(message));
      return send(message);
    };
    // La courante est à un tiers, la retrouvée aux deux joueurs présents.
    await a.saves.write(GAME_ID, save(777), { members: [a.machineId, 'ancien-pc'] });
    await lostHead(a, { members: [a.machineId, b.machineId] });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await settle(net, 1000);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.join()).not.toContain('Compteur 777');
  });
});

describe('relecture interne: retrouvées, réglages et bandeaux', () => {
  /** Tête comme Duo 0.4 l'écrivait: ni joueurs, ni lignée, ni fiches. */
  async function as04(dir: string): Promise<void> {
    const file = path.join(slot(dir), 'head.json');
    const bare = Object.fromEntries(
      Object.entries(JSON.parse(await readFile(file, 'utf8')) as object).filter(
        ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
      ),
    );
    await writeFile(file, JSON.stringify(bare));
    await rm(path.join(slot(dir), 'fiches'), { recursive: true, force: true });
  }

  /** Une révision écrite `minutes` après la tête, sans fiche. */
  async function orphan(dir: string, data: Uint8Array, minutes: number): Promise<void> {
    const { createHash } = await import('node:crypto');
    const file = path.join(slot(dir), `${createHash('sha256').update(data).digest('hex')}.json`);
    await writeFile(file, data);
    const at = Date.now() / 1000 + minutes * 60;
    await utimes(file, at, at);
  }

  it('partie de l’autre reçue sur une tête 0.4: jamais une « retrouvée » d’ici', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1));
    await as04(dir);
    const { data } = save(41);
    const { createHash } = await import('node:crypto');
    const sha = createHash('sha256').update(data).digest('hex');
    await saves.storeRevision(GAME_ID, sha, data);
    const later = Date.now() / 1000 + 240;
    await utimes(path.join(slot(dir), `${sha}.json`), later, later);
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', newer: null });
  });

  for (const known of [true, false])
    it(`sauvegarde 0.4 sans tête chez l’invité (${known ? 'joueurs dans la partie' : 'joueurs inconnus'}): l’hôte le lit`, async () => {
      const { net, a, b } = await pair();
      const players = known ? [a.machineId, b.machineId] : [];
      const with04 = (count: number): SaveWrite => ({
        ...save(count),
        data: new TextEncoder().encode(JSON.stringify({ count, players })),
      });
      const machines = known ? [b] : [a, b];
      for (const machine of machines) {
        await machine.saves.write(GAME_ID, with04(5));
        await as04(machine.dir);
      }
      await orphan(b.dir, with04(41).data, 4);
      await refresh(a, b);
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
      expect(a.state().salon?.saveNote).toMatchObject({ where: 'there' });
    });

  it('ordinateur remplacé: la suite de cette partie-là est quand même proposée', async () => {
    const { net, a, b } = await pair();
    const old = { members: [a.machineId, 'ancien-pc'] };
    await a.saves.write(GAME_ID, save(39), old);
    await lostHead(a, old);
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'proposée', () => kind(a) === 'found');
  });

  it('retrouvée d’un tiers plus récente: celle des deux joueurs n’est pas cachée', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await shared(a, b, members);
    await lostHead(a, members);
    const held = holdHead();
    await expect(
      a.saves.write(GAME_ID, save(777), { members: [a.machineId, 'ancien-pc'] }),
    ).rejects.toThrow();
    held.release();
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    expect(a.state().salon?.saveNote).toMatchObject({ label: 'Compteur 41' });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:keep-save', null);
    expect(kind(a)).not.toBe('found');
  });

  it('réglages toujours non lus à la partie suivante: redit, puis le vrai fichier revient', async () => {
    const files = new GameStorageFiles(await tempDir('reglages'), () => undefined);
    files.save(GAME_ID, { interface: '{"volume":30}' });
    await files.flush();
    let open: () => void = () => undefined;
    const wait = new Promise<void>((resolve) => {
      open = resolve;
    });
    const inner = files as unknown as { read(id: string): Promise<unknown> };
    const real = inner.read.bind(files);
    inner.read = async (id) => {
      await wait;
      return real(id);
    };
    await expect(files.load(GAME_ID, 20)).rejects.toThrow();
    files.save(GAME_ID, { interface: '{"volume":80}' });
    await new Promise((resolve) => setTimeout(resolve, 350));
    // Le disque se tait encore: ce que le jeu vient d'écrire ne passe pas pour une lecture.
    await expect(files.load(GAME_ID, 20)).rejects.toThrow();
    open();
    expect(await files.load(GAME_ID)).toEqual({ interface: '{"volume":30}' });
    files.save(GAME_ID, { interface: '{"volume":55}' });
    await files.flush();
    expect(await files.load(GAME_ID)).toEqual({ interface: '{"volume":55}' });
  });

  it('réglages non lus et place pleine: ceux du joueur restent', async () => {
    const files = new GameStorageFiles(await tempDir('reglages'), () => undefined);
    const mine = Object.fromEntries(
      Array.from({ length: 31 }, (_, index) => [`cle-${String(index)}`, '1']),
    );
    files.save(GAME_ID, { ...mine, liste: '[1,2]' });
    await files.flush();
    vi.spyOn(
      files as unknown as { read(id: string): Promise<unknown> },
      'read',
    ).mockRejectedValueOnce(failure('EBUSY'));
    await expect(files.load(GAME_ID)).rejects.toThrow();
    files.save(GAME_ID, { neuve: '1', liste: '[]' });
    await files.flush();
    expect(await files.load(GAME_ID)).toMatchObject({ ...mine, liste: '[1,2]' });
  });

  it('réglages non lus et sauvegarde en échec: l’échec d’abord, puis l’autre avis', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200, saveBandMs: 150 } });
    const { deps } = a.platform as unknown as {
      deps: { gameStorage: { read(): Promise<unknown> } };
    };
    deps.gameStorage.read = () => new Promise(() => undefined);
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(a.state().match?.saveBand).toBe('settings-unread');
    a.saves.write = () => Promise.reject(failure('ENOSPC'));
    await a.game.save('auto');
    expect(a.state().match?.saveBand).toBe('failed');
    await until(net, 'redit', () => a.state().match?.saveBand === 'settings-unread');
    await until(net, 'fini', () => a.state().match?.saveBand === null);
  });
});

it('« C’est parti » pendant la comparaison: refusé, puis accepté dès qu’elle est finie', async () => {
  const { net, a, b } = await pair();
  await shared(a, b, { members: [a.machineId, b.machineId] });
  await refresh(a, b);
  await together(net, a, b);
  await openSalon(net, a, b);
  await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
  await a.platform.handleIntent('salon:retry-saves', null);
  // Ce que l'écran montre à ce moment: la comparaison, donc un bouton inerte et sa raison.
  expect(a.state().salon?.saveSyncing).toBe(true);
  expect(await a.platform.handleIntent('salon:ready', { ready: true })).toEqual({
    ok: false,
    error: 'sauvegarde pas encore prête',
  });
  expect(a.state().salon).toMatchObject({ selfReady: false, countdownEndsAt: null });
  await until(net, 'finie', () => a.state().salon?.saveSyncing === false);
  expect(await ready(a)).toBe(true);
  await until(net, 'partie', () => a.state().match?.phase === 'playing');
});

it('réglages non lus: le joueur apprend que ceux de ce soir peuvent ne pas être gardés', () => {
  expect(t.sauvegardes.reglagesNonLus).toContain('sont gardés');
  expect(t.sauvegardes.reglagesNonLus).toContain('peut ne pas être gardé');
});

describe('coupure pendant l’écriture du marqueur: un `.tmp` reste sur le disque', () => {
  const live = (dir: string): string => path.join(dir, 'historique-local', 'en-cours.json');

  for (const alone of [false, true])
    for (const whole of [true, false])
      it(`${whole ? 'entier' : 'tronqué'}, ${alone ? 'seul' : 'à côté du vrai fichier'}`, async () => {
        const { net, a, b } = await started({ timings: { beatMs: 50 } });
        a.game.count = 3;
        await a.game.save('auto');
        await eventually(net, 'marqueur', async () =>
          (await readFile(live(a.dir), 'utf8').catch(() => '')).includes('matchId'),
        );
        const dir = await tempDir('coupé');
        const { cp } = await import('node:fs/promises');
        await cp(a.dir, dir, { recursive: true, filter: (file) => !file.endsWith('.tmp') });
        const real = JSON.parse(await readFile(live(dir), 'utf8')) as { matchId: string };
        // Une autre soirée dans le `.tmp`: le prendre pour le marqueur se verrait.
        const text = JSON.stringify({ ...real, matchId: 'jamais-aboutie' });
        await writeFile(`${live(dir)}.tmp`, whole ? text : text.slice(0, 40));
        if (alone) await rm(live(dir));
        void a.liaison.stop();

        const again = await bootMachine(net, 'Camille', dir);
        running = { net, machines: [again, b, a] };
        const written = (await again.history.all(GAME_ID)).map((entry) => entry.matchId);
        // Seul, c'est la toute première écriture du marqueur, à l'instant du départ: rien à perdre.
        expect(written).toEqual(alone ? [] : [real.matchId]);
        if (alone) expect(again.state().notice).toBeNull();
        else expect(again.state().notice).toMatchObject({ kind: 'unsaved-end', how: 'sudden' });
        expect((await again.saves.summary(GAME_ID))?.label).toBe('Compteur 3');
        const left = await readdir(path.dirname(live(dir)));
        expect(left.filter((name) => name.endsWith('.tmp'))).toEqual([]);
      });
});
