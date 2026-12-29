// Onzième tranche du lot H: constats HJ et HK de la relecture du 29 décembre 2026, 6 h 50.
import { createHash } from 'node:crypto';
import { readFile, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import type { SaveNoteView } from '../../src/shared/state';
import { t } from '../../src/renderer/textes';
import {
  GAME_ID,
  bootMachine,
  openSalon,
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

interface Members {
  members: string[];
}

async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine; members: Members }> {
  const net = new SimNetwork({ seed: 10 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'));
  running = { net, machines: [a, b] };
  return { net, a, b, members: { members: [a.machineId, b.machineId] } };
}

const BOTH = { members: ['machine-du-mac', 'machine-du-pc'] };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 7,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const failure = (code: string): Error => Object.assign(new Error(code), { code });
const noteOf = (machine: Machine): SaveNoteView | null => machine.state().salon?.saveNote ?? null;
const kind = (machine: Machine): string | null => noteOf(machine)?.kind ?? null;
const ready = async (machine: Machine): Promise<boolean> =>
  (await machine.platform.handleIntent('salon:ready', { ready: true })).ok;
const compared = (net: SimNetwork, machine: Machine): Promise<void> =>
  until(net, 'comparées', () => machine.state().salon?.saveSyncing === false);

/** Écrit la révision et sa fiche, mais pas la tête: `head.json` est tenu par un autre programme. */
async function headless(saves: LocalSaves, count: number, members: Members, now?: Date) {
  const held = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
  await expect(
    saves.write(GAME_ID, save(count), { ...members, ...(now === undefined ? {} : { now }) }),
  ).rejects.toThrow();
  held.mockRestore();
}

/** La même partie sur les deux machines. */
async function shared(a: Machine, b: Machine, members: Members): Promise<void> {
  const base = await b.saves.write(GAME_ID, save(1), members);
  await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
  await a.saves.updateHead(GAME_ID, () => base);
}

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

/** Une révision sans fiche, dont le fichier porte cette date. */
async function orphan(dir: string, count: number, at: number): Promise<void> {
  const { data } = save(count);
  const file = path.join(slot(dir), `${createHash('sha256').update(data).digest('hex')}.json`);
  await writeFile(file, data);
  await utimes(file, at / 1000, at / 1000);
}

const missing = async (net: SimNetwork, machine: Machine): Promise<void> => {
  await until(net, 'pas reçue', () => kind(machine) === 'unreceived');
  await compared(net, machine);
};

/** Les octets de cette machine n'arrivent plus en face; ses fichiers, eux, sont sains. */
function lose(machine: Machine): () => void {
  const send = machine.liaison.sendSave.bind(machine.liaison);
  machine.liaison.sendSave = (message) =>
    send(message.k === 'part' ? { k: 'missing', game: message.game, sha: message.sha } : message);
  return () => {
    machine.liaison.sendSave = send;
  };
}

/** Retrouvée ici (41), partie plus avancée en face (4), dont les octets n'arrivent pas. */
async function torn() {
  const all = await pair();
  const { net, a, b, members } = all;
  await shared(a, b, members);
  await headless(a.saves, 41, members);
  for (const count of [2, 3, 4]) await b.saves.write(GAME_ID, save(count), members);
  for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
  lose(b);
  await together(net, a, b);
  await openSalon(net, a, b);
  await missing(net, a);
  return all;
}

/** L'hôte a repris une partie d'un autre duo; la commune (3), plus avancée, n'est pas arrivée. */
async function kept() {
  const all = await pair();
  const { net, a, b, members } = all;
  await shared(a, b, members);
  await a.saves.write(GAME_ID, save(480), {
    members: [a.machineId, 'ancien-pc'],
    replaces: 'replaced',
  });
  await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
  for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
  const heal = lose(a);
  await together(net, a, b);
  await openSalon(net, a, b);
  await missing(net, b);
  await compared(net, a);
  heal();
  const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
  const id = copy?.sha256 ?? '';
  expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
  await until(net, 'dit', () => kind(b) === 'elsewhere');
  return all;
}

describe('« la plus récente » seulement quand Duo le sait', () => {
  it('partie d’en face pas arrivée: pas de rang, et celle qui manque est nommée', async () => {
    const { a } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    const note = noteOf(a);
    expect(note).toMatchObject({ kind: 'found', missing: { label: 'Compteur 4' } });
    expect(note).not.toHaveProperty('latest');
  });

  it('les deux ordinateurs comparés, rien ne manque: elle l’est', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite', () => kind(a) === 'found');
    await compared(net, a);
    expect(noteOf(a)).toMatchObject({ latest: true });
  });
});

describe('ce que lit l’invité', () => {
  it('retrouvée choisie: ce que l’hôte laisse est nommé, pas la partie que l’on va jouer', async () => {
    const { net, a, b } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    const id = (noteOf(a) as { id: string }).id;
    expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    await until(net, 'dite aux deux', () => kind(a) === 'conflict' && kind(b) === 'conflict');
    expect(a.state().salon?.save).toMatchObject({ label: 'Compteur 41' });
    const sides = { kind: 'conflict', kept: 'Compteur 41', other: 'Compteur 4' };
    expect(noteOf(a)).toMatchObject(sides);
    expect(noteOf(b)).toMatchObject(sides);
  });

  it('HK02: il a réessayé lui-même: il lit quand même la retrouvée après l’accord', async () => {
    const { net, a, b } = await torn();
    await b.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 500);
    await missing(net, a);
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dite en face', () => kind(b) === 'found');
    expect(noteOf(b)).toMatchObject({ label: 'Compteur 41', missing: { cause: 'transfer' } });
  });

  it('HJ01: une sauvegarde aux dates douteuses ne cache pas la vraie suite, chez l’invité', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await as04(a.dir);
    const head = await a.saves.head(GAME_ID);
    await orphan(a.dir, 9, Date.parse(head?.writtenAt ?? '') + 60 * MINUTE);
    await headless(b.saves, 41, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    await compared(net, a);
    await settle(net, 300);
    expect(noteOf(a)).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(noteOf(b)).toMatchObject({ where: 'here', label: 'Compteur 41' });
    expect(await ready(a)).toBe(false);
  });
});

describe('HJ02, HK03: une partie d’un autre duo reprise en face n’efface pas ce qui manque', () => {
  it('échec puis avis: l’invité lit l’avis; s’il héberge, il lit ce qui manque', async () => {
    const { net, a, b } = await kept();
    await a.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, b, a);
    expect(noteOf(b)).toMatchObject({ kind: 'unreceived', label: 'Compteur 3', accepted: false });
    expect(await ready(b)).toBe(false);
  });

  it('même après « Réessayer », et jusqu’à ce que la partie commune revienne', async () => {
    const { net, a, b } = await kept();
    await b.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 500);
    await a.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, b, a);
    await compared(net, b);
    expect(kind(b)).toBe('unreceived');
    await b.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, a, b);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 3');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    await compared(net, b);
    expect((await b.saves.head(GAME_ID))?.label).toBe('Compteur 3');
    expect(kind(b)).not.toBe('unreceived');
  });
});

describe('HK04: une tête refusée à la validation ne vaut pas accord', () => {
  it('l’hôte lit que la sauvegarde d’en face n’a pas pu se lire, et choisit', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await b.saves.write(GAME_ID, save(2), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(
        message.k === 'head' ? { ...message, head: { ...message.head, revision: -1 } } : message,
      );
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, a);
    expect(noteOf(a)).toMatchObject({ cause: 'unread' });
    expect(await ready(a)).toBe(false);
    await until(net, 'dit en face', () => kind(b) === 'undelivered');
  });
});

describe('rang d’écriture', () => {
  it('HK01: reçue de l’autre ordinateur, sa tête non écrite: elle passe devant une plus ancienne', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const base = await saves.write(GAME_ID, save(1), BOTH);
    await headless(saves, 41, BOTH, new Date(Date.now() + DAY));
    const other = new LocalSaves(await tempDir('B'));
    await other.write(GAME_ID, save(1), BOTH);
    const theirs = await other.write(GAME_ID, save(50), BOTH);
    await saves.storeRevision(GAME_ID, theirs.sha256, save(50).data);
    const held = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
    await expect(saves.updateHead(GAME_ID, () => theirs)).rejects.toThrow();
    held.mockRestore();
    expect(await saves.status(GAME_ID)).toMatchObject({
      summary: { label: base.label },
      newerAll: [{ label: 'Compteur 50' }, { label: 'Compteur 41' }],
    });
  });

  it('HJ03: retrouvée déjà rangée, reprise, puis retour à la partie d’avant: rien ne revient', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const base = await saves.write(GAME_ID, save(1), BOTH);
    for (const count of [41, 42]) await headless(saves, count, BOTH);
    await saves.write(GAME_ID, save(2), BOTH);
    const last = (await saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 42');
    await saves.restore(GAME_ID, last?.sha256 ?? '');
    await saves.restore(GAME_ID, base.sha256);
    expect(await saves.status(GAME_ID)).toMatchObject({
      summary: { label: 'Compteur 1' },
      newer: null,
    });
    expect((await saves.backups(GAME_ID)).map((copy) => copy.label)).toEqual(
      expect.arrayContaining(['Compteur 41', 'Compteur 42', 'Compteur 2']),
    );
  });
});

describe('relecture interne', () => {
  it('une retrouvée de chaque côté: les deux salons parlent de celle que l’hôte doit choisir', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    await headless(b.saves, 42, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await compared(net, a);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    await settle(net, 500);
    expect(noteOf(a)).toMatchObject({ where: 'here', label: 'Compteur 41' });
    expect(noteOf(b)).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(noteOf(a)).not.toHaveProperty('latest');
  });

  it('reprendre une suite d’une autre partie ne règle pas celle-ci', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const base = await saves.write(GAME_ID, save(1), BOTH);
    await headless(saves, 41, BOTH);
    await saves.write(GAME_ID, save(52), { ...BOTH, replaces: 'conflict' });
    await headless(saves, 60, BOTH);
    const last = (await saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 60');
    await saves.restore(GAME_ID, last?.sha256 ?? '');
    await saves.restore(GAME_ID, base.sha256);
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: { label: 'Compteur 41' } });
  });

  it('partie pas arrivée, puis accord: la courante est nommée, pas une vieille mise de côté', async () => {
    const { net, a, b, members } = await pair();
    await b.saves.write(GAME_ID, save(99), members);
    const base = await b.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await b.saves.write(GAME_ID, save(2), members);
    await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await a.saves.updateHead(GAME_ID, () => ({ ...base, backups: [] }));
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    lose(b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, a);
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dit', () => (noteOf(b) as { without?: boolean } | null)?.without === true);
    expect(noteOf(b)).toMatchObject({ label: 'Compteur 2', without: true });
  });

  it('mêmes têtes, comparaison sans réponse, puis accord: rien n’est nommé à tort', async () => {
    const { net, a, b, members } = await pair();
    await b.saves.write(GAME_ID, save(99), members);
    const base = await b.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await a.saves.updateHead(GAME_ID, () => ({ ...base, backups: [] }));
    await b.saves.write(GAME_ID, save(1), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(message.k === 'head' ? { k: 'unread', game: message.game } : message);
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, a);
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dit', () => (noteOf(b) as { without?: boolean } | null)?.without === true);
    expect(noteOf(b)).toMatchObject({ kind: 'undelivered', label: 'Compteur 1' });
  });

  it('partie d’un autre duo en face: elle n’est jamais nommée comme « votre partie »', async () => {
    const { net, a, b } = await kept();
    await a.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, b, a);
    expect(noteOf(b)).toMatchObject({ kind: 'unreceived', cause: 'set-aside' });
    await b.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dit', () => (noteOf(a) as { without?: boolean } | null)?.without === true);
    expect(noteOf(a)).toMatchObject({ kind: 'undelivered', label: 'Compteur 3' });
  });
});

describe('mots lus par les joueurs', () => {
  it('ni « fiche » ni « transfert » dans ce que dit le salon', () => {
    const { pasRecue } = t.sauvegardes;
    for (const cause of [
      'transfer',
      'set-aside',
      'damaged',
      'too-large',
      'unread',
      'silent',
    ] as const)
      for (const text of [
        pasRecue.hote('Jour 45', 'Sacha', cause, false),
        pasRecue.invite('Jour 45', 'Sacha', cause),
        pasRecue.court(cause),
        ...(cause === 'silent' || cause === 'set-aside'
          ? []
          : [pasRecue.pasLivree('Jour 45', 'Sacha', cause)]),
      ])
        expect(text).not.toMatch(/fiche|transfert/i);
  });
});
