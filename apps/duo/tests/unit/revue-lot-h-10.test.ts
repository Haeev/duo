// Dixième tranche du lot H: constats HH, HG01 et HG05 de la relecture du 29 décembre 2026, 5 h 40.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import { SaveMessageSchema } from '../../src/main/data/save-wire';
import type { SaveNoteView } from '../../src/shared/state';
import {
  GAME_ID,
  bootMachine,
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

describe('HH02: « Jouer sans elle » ne cache pas la retrouvée d’ici', () => {
  /** La partie d'en face, plus loin que la retrouvée d'ici, n'arrive pas. */
  async function without() {
    const all = await pair();
    const { net, a, b, members } = all;
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    for (const count of [2, 3, 4]) await b.saves.write(GAME_ID, save(count), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    b.saves.revision = () => Promise.resolve(null);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'pas reçue', () => kind(a) === 'unreceived');
    await compared(net, a);
    await a.platform.handleIntent('salon:accept-older', null);
    return all;
  }

  it('elle s’affiche, garde le départ, et dit encore ce qui manque', async () => {
    const { net, a, b } = await without();
    expect(noteOf(a)).toMatchObject({ kind: 'found', where: 'here', label: 'Compteur 41' });
    expect(noteOf(a)).toHaveProperty('missing');
    expect(await ready(a)).toBe(false);
    expect((await a.platform.handleIntent('salon:keep-save', null)).ok).toBe(true);
    expect(noteOf(a)).toMatchObject({ kind: 'unreceived', accepted: true });
    await play(net, a, b);
    expect(a.game.count).toBe(1);
  });

  it('choisie, c’est elle que l’on joue; celle d’en face reste, et les deux salons le disent', async () => {
    const { net, a, b } = await without();
    const id = (noteOf(a) as { id: string }).id;
    expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    // Les fichiers de l'invité ne se lisent plus dans ce montage: les deux salons disent la reprise.
    await until(net, 'dite aux deux', () => kind(a) === 'fallback' && kind(b) === 'fallback');
    expect(noteOf(a)).toMatchObject({ kind: 'fallback', label: 'Compteur 41' });
    expect(noteOf(b)).toMatchObject({ kind: 'fallback', label: 'Compteur 41' });
    expect(a.state().salon?.save).toMatchObject({ label: 'Compteur 41' });
    const labels = (await b.saves.backups(GAME_ID)).map((copy) => copy.label);
    expect([...labels, (await b.saves.head(GAME_ID))?.label]).toContain('Compteur 4');
    await play(net, a, b);
    expect(a.game.count).toBe(41);
  });

  it('« Finalement, l’attendre » reste possible pendant que la retrouvée s’affiche', async () => {
    const { a } = await without();
    expect((await a.platform.handleIntent('salon:await-older', null)).ok).toBe(true);
    expect(noteOf(a)).toMatchObject({ kind: 'unreceived', accepted: false });
  });
});

describe('HH03, HG05: première ouverture après Duo 0.4, seule la date des fichiers parle', () => {
  it('vieilles sauvegardes datées du lendemain: montrées, jamais dites plus récentes, départ libre', async () => {
    const { net, a, b, members } = await pair();
    const head = await a.saves.write(GAME_ID, save(1), members);
    await as04(a.dir);
    const at = Date.parse(head.writtenAt);
    for (let k = 0; k < 6; k += 1) await orphan(a.dir, 10 + k, at + (60 + 10 * k) * MINUTE);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    for (const machine of [a, b])
      expect(noteOf(machine)).toMatchObject({ doubt: 'date', current: 'Compteur 1' });
    await compared(net, a);
    await play(net, a, b);
    expect(a.game.count).toBe(1);
  });

  it('laissée une fois, les autres du même soir ne se proposent pas à leur tour', async () => {
    const { net, a, b, members } = await pair();
    const head = await a.saves.write(GAME_ID, save(1), members);
    await as04(a.dir);
    const at = Date.parse(head.writtenAt);
    for (let k = 0; k < 6; k += 1) await orphan(a.dir, 10 + k, at + (60 + 10 * k) * MINUTE);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'proposée', () => kind(a) === 'found');
    await compared(net, a);
    await a.platform.handleIntent('salon:keep-save', null);
    await settle(net, 500);
    expect([kind(a), kind(b)]).not.toContain('found');
  });

  it('HG05: écrite quarante secondes après la tête, elle se propose', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    await orphan(dir, 41, Date.parse(head.writtenAt) + 40_000);
    expect(await new LocalSaves(dir).status(GAME_ID)).toMatchObject({
      newer: { dated: true, follows: head.sha256 },
    });
  });
});

describe('HH04, HH05: l’ordre d’écriture, jamais l’horloge', () => {
  it('HH04: horloge corrigée entre deux soirées: la seconde retrouvée se propose', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members, new Date(Date.now() + DAY));
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'première', () => kind(a) === 'found');
    await compared(net, a);
    await a.platform.handleIntent('salon:keep-save', null);
    await settle(net, 300);
    expect(kind(a)).not.toBe('found');
    await headless(a.saves, 42, members);
    await a.platform.refreshSaveSummaries();
    await until(net, 'seconde', () => kind(a) === 'found' && kind(b) === 'found');
    expect(noteOf(a)).toMatchObject({ label: 'Compteur 42' });
    await a.platform.handleIntent('salon:keep-save', null);
    await settle(net, 300);
    expect(kind(a)).not.toBe('found');
  });

  it('HH04: l’ordre survit au relancement de Duo', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    await headless(saves, 41, BOTH, new Date(Date.now() + DAY));
    await headless(new LocalSaves(dir), 42, BOTH);
    expect(await new LocalSaves(dir).status(GAME_ID)).toMatchObject({
      newerAll: [{ label: 'Compteur 42' }, { label: 'Compteur 41' }],
    });
  });

  it('HH04: horloge corrigée, six soirées après: la dernière reste reprenable', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    for (let k = 0; k < 6; k += 1)
      await headless(saves, 41 + k, BOTH, new Date(Date.now() + DAY + k * MINUTE));
    await headless(saves, 60, BOTH);
    const status = await saves.status(GAME_ID);
    expect(status).toMatchObject({ newer: { label: 'Compteur 60' } });
    const id = status.kind === 'ok' ? (status.newer?.sha256 ?? '') : '';
    expect((await saves.restore(GAME_ID, id))?.label).toBe('Compteur 60');
  });

  it('retrouvée datée d’avant la courante: les deux se montrent, sans dire laquelle est récente', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members, new Date(Date.now() - DAY));
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    for (const machine of [a, b]) expect(noteOf(machine)).toMatchObject({ doubt: 'clock' });
    await compared(net, a);
    // Sa fiche dit qu'elle est la suite: le choix reste à faire, l'horloge n'y est pour rien.
    expect(await ready(a)).toBe(false);
  });

  it('HH05: revenu à la partie d’avant: rien n’est redemandé, et les deux restent reprenables', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const base = await saves.write(GAME_ID, save(1), BOTH);
    await headless(saves, 41, BOTH, new Date(Date.now() + 5 * MINUTE));
    await headless(saves, 42, BOTH, new Date(Date.now() + 10 * MINUTE));
    const status = await saves.status(GAME_ID);
    const id = status.kind === 'ok' ? (status.newer?.sha256 ?? '') : '';
    expect((await saves.restore(GAME_ID, id))?.label).toBe('Compteur 42');
    await saves.restore(GAME_ID, base.sha256);
    expect(await saves.status(GAME_ID)).toMatchObject({
      summary: { label: 'Compteur 1' },
      newer: null,
    });
    const labels = (await saves.backups(GAME_ID)).map((copy) => copy.label);
    expect(labels).toEqual(expect.arrayContaining(['Compteur 41', 'Compteur 42']));
    // Une soirée de plus, elle aussi sans tête: celle-là est neuve.
    await headless(saves, 43, BOTH);
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: { label: 'Compteur 43' } });
  });
});

describe('relecture interne', () => {
  it('« Jouer sans elle »: la partie d’en face, à demi reçue, ne passe pas pour une retrouvée', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    for (const count of [2, 3, 4]) await b.saves.write(GAME_ID, save(count), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    a.saves.updateHead = async (gameId, change) => {
      const held = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
      try {
        return await LocalSaves.prototype.updateHead.call(a.saves, gameId, change);
      } finally {
        held.mockRestore();
      }
    };
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'pas reçue', () => kind(a) === 'unreceived');
    await compared(net, a);
    await a.platform.refreshSaveSummaries();
    await a.platform.handleIntent('salon:accept-older', null);
    expect(noteOf(a)).toMatchObject({ kind: 'unreceived', accepted: true });
    await play(net, a, b);
    expect(a.game.count).toBe(1);
  });

  it('« Nouvelle partie » choisie, puis « Continuer celle-ci »: la partie proposée se joue', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(b.saves, 41, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite', () => kind(a) === 'found');
    await compared(net, a);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await a.platform.handleIntent('salon:keep-save', null);
    await play(net, a, b);
    expect(a.game.count).toBe(1);
  });

  it('pendant « sans elle », l’invité lit aussi la retrouvée que l’hôte doit choisir', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    for (const count of [2, 3, 4]) await b.saves.write(GAME_ID, save(count), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    b.saves.revision = () => Promise.resolve(null);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'pas reçue', () => kind(a) === 'unreceived');
    await compared(net, a);
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dite en face', () => 'missing' in (noteOf(b) ?? {}));
    expect(noteOf(b)).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(noteOf(b)).toHaveProperty('missing');
    await a.platform.handleIntent('salon:keep-save', null);
    await until(net, 'laissée', () => kind(b) === 'undelivered');
  });

  it('l’hôte change de partie pendant que l’invité reçoit la précédente: l’avis est le bon', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
    await a.platform.refreshSaveSummaries();
    const waiting: (() => void)[] = [];
    let hold = true;
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) => {
      if (!hold || message.k !== 'want') return send(message);
      waiting.push(() => void send(message));
      return true;
    };
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'demandée', () => waiting.length > 0);
    await compared(net, a);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
    const id = copy?.sha256 ?? '';
    expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
    hold = false;
    for (const go of waiting) go();
    await until(net, 'dit', () => kind(b) === 'elsewhere');
    await settle(net, 500);
    expect(kind(b)).toBe('elsewhere');
  });

  it('fiche refusée un instant: la dernière garde son rang, et n’est jamais réglée', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const base = await saves.write(GAME_ID, save(1), BOTH);
    await headless(saves, 41, BOTH);
    const real = safeWrite.writeFileSafe;
    let refused = false;
    const cards = vi.spyOn(safeWrite, 'writeFileSafe').mockImplementation((file, ...rest) => {
      if (refused || !file.includes(`${path.sep}fiches${path.sep}`)) return real(file, ...rest);
      refused = true;
      return Promise.reject(failure('EBUSY'));
    });
    await headless(saves, 42, BOTH);
    cards.mockRestore();
    expect(refused).toBe(true);
    const status = await saves.status(GAME_ID);
    expect(status).toMatchObject({ newer: { label: 'Compteur 42', follows: base.sha256 } });
  });

  it('fiche tenue au relancement: la suivante passe quand même devant', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    for (const count of [40, 41]) await headless(saves, count, BOTH, new Date(Date.now() + DAY));
    const names = (await saves.backups(GAME_ID)).filter((copy) => copy.label === 'Compteur 41');
    const card = path.join(slot(dir), 'fiches', `${names[0]?.sha256 ?? ''}.json`);
    // Un dossier à sa place: le fichier existe, et ne se lit pas.
    await rename(card, `${card}.tenue`);
    await mkdir(card);
    await headless(new LocalSaves(dir), 42, BOTH);
    await rm(card, { recursive: true });
    await rename(`${card}.tenue`, card);
    expect(await saves.status(GAME_ID)).toMatchObject({
      newerAll: [{ label: 'Compteur 42' }, { label: 'Compteur 41' }, { label: 'Compteur 40' }],
    });
  });

  it('mêmes octets réécrits plus tard: c’est de nouveau la dernière', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    for (const count of [41, 42, 41]) await headless(saves, count, BOTH);
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: { label: 'Compteur 41' } });
  });

  it('dates seules: aucune n’en règle une autre, et toutes restent dans la liste', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    const at = Date.parse(head.writtenAt);
    await orphan(dir, 9, at + 2 * MINUTE);
    for (let k = 0; k < 7; k += 1) await orphan(dir, 10 + k, at + DAY + k * MINUTE);
    const status = await saves.status(GAME_ID);
    const all = status.kind === 'ok' ? status.newerAll : [];
    expect(all).toHaveLength(8);
    await saves.restore(GAME_ID, all[0]?.sha256 ?? '');
    await saves.restore(GAME_ID, head.sha256);
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: { dated: true } });
  });
});

describe('textes et protocole', () => {
  it('une sauvegarde sans nom n’en porte qu’un, avant et après sa reprise', async () => {
    const { t } = await import('../../src/renderer/textes');
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    await orphan(dir, 41, Date.parse(head.writtenAt) + 4 * MINUTE);
    const status = await saves.status(GAME_ID);
    const id = status.kind === 'ok' ? (status.newer?.sha256 ?? '') : '';
    expect((await saves.restore(GAME_ID, id))?.label).toBe(t.sauvegardes.sansNom);
    expect(t.sauvegardes).not.toHaveProperty('sansNomRetrouvee');
  });

  it('message « slot » sans la tête suivie: lu quand même', () => {
    const described = { label: 'Compteur 41', writtenAt: 1, progress: null };
    const found = { sha: 'a'.repeat(64), revision: 2, ...described, current: described };
    const message = { k: 'slot', game: GAME_ID, stuck: false, found, left: null };
    expect(v.safeParse(SaveMessageSchema, message).success).toBe(true);
  });
});
