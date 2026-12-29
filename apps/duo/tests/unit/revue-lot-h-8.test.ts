// Huitième tranche du lot H: constats HD et HF de la relecture du 29 décembre 2026, 3 h 15.
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import type { PlatformDeps } from '../../src/main/platform';
import { COMPARING, DISK_BUSY, STILL_RUNNING } from '../../src/shared/ipc';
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

/** Une porte: les appels d'une méthode n'avancent qu'une fois ouverte. */
function gate(): { wait: Promise<void>; open: () => void } {
  let open: () => void = () => undefined;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

/** Bloque la vraie file de l'emplacement, comme un disque qui ne répond plus. */
function jam(machine: Machine): () => void {
  const { wait, open } = gate();
  void (
    machine.saves as unknown as { exclusive(id: string, task: () => Promise<void>): Promise<void> }
  ).exclusive(GAME_ID, () => wait);
  return open;
}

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

describe('HF01, HD02: une sauvegarde retrouvée se choisit, et les deux salons la disent', () => {
  it('chez l’hôte: départ gardé, dite à l’invité, puis « garder l’ancienne » tient', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(1), members);
    await lostHead(a, members);
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    expect(a.state().salon?.saveNote).toMatchObject({
      where: 'here',
      label: 'Compteur 41',
      current: 'Compteur 1',
    });
    expect(b.state().salon?.saveNote).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(await ready(a)).toBe(false);
    expect((await a.platform.handleIntent('salon:keep-save', null)).ok).toBe(true);
    await until(net, 'choisi', () => kind(a) !== 'found' && kind(b) !== 'found');
    expect(b.state().salon?.selfReady).toBe(false);
    await refresh(a);
    expect(kind(a)).not.toBe('found');
    await play(net, a, b);
    expect(a.game.count).toBe(1);
    a.game.count = 2;
    await a.game.save('auto');
    // Gardée, et dite plus avancée au lieu de « plus ancienne » (HF02).
    const kept = (await a.saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 41');
    expect(kept).toMatchObject({ place: 'archived' });
  });

  it('chez celui qui rejoint: les deux le lisent avant de jouer', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    const base = await b.saves.write(GAME_ID, save(1), members);
    await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await a.saves.updateHead(GAME_ID, () => base);
    await lostHead(b, members);
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    expect(a.state().salon?.saveNote).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(b.state().salon?.saveNote).toMatchObject({ where: 'here', label: 'Compteur 41' });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    expect(await ready(a)).toBe(false);
    await a.platform.handleIntent('salon:keep-save', null);
    expect(kind(a)).not.toBe('found');
    expect(await ready(a)).toBe(true);
  });

  it('retrouvée avec un autre joueur: elle ne se dit pas à celui d’en face', async () => {
    const { net, a, b } = await pair();
    const base = await b.saves.write(GAME_ID, save(1), { members: [a.machineId, b.machineId] });
    await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await a.saves.updateHead(GAME_ID, () => base);
    await lostHead(b, { members: [b.machineId, 'ancien-pc'] });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await settle(net, 500);
    expect(kind(a)).toBeNull();
  });
});

describe('HD01, HD03, HD04, HD07, HF02: rien ne sort de la liste sans être dit', () => {
  it('disque plein après la révision: elle a sa fiche, et se propose le lendemain', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    const order: string[] = [];
    const write = safeWrite.writeFileSafe;
    const spy = vi.spyOn(safeWrite, 'writeFileSafe').mockImplementation((file, ...rest) => {
      order.push(file.includes('fiches') ? 'fiche' : 'révision');
      return write(file, ...rest);
    });
    const held = holdHead();
    await expect(saves.write(GAME_ID, save(41), BOTH)).rejects.toThrow();
    held.release();
    spy.mockRestore();
    expect(order.slice(0, 2)).toEqual(['fiche', 'révision']);
    // Fiche refusée: rien d'autre ne s'écrit, la sauvegarde est dite en échec.
    const full = vi
      .spyOn(safeWrite, 'writeFileSafe')
      .mockImplementation((file, ...rest) =>
        file.includes('fiches') ? Promise.reject(failure('ENOSPC')) : write(file, ...rest),
      );
    await expect(saves.write(GAME_ID, save(42), BOTH)).rejects.toThrow('ENOSPC');
    full.mockRestore();
    expect(await new LocalSaves(dir).status(GAME_ID)).toMatchObject({
      newer: { label: 'Compteur 41' },
    });
    const sound = (await readdir(slot(dir))).filter((name) => /^[0-9a-f]{64}\.json$/.test(name));
    expect(sound).toHaveLength(2);
  });

  it('partie rangée, reprise, puis cinq sauvegardes: toujours dans la liste', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(60), BOTH);
    for (let game = 0; game <= 5; game += 1)
      await saves.write(GAME_ID, save(game), { ...BOTH, replaces: 'replaced' });
    const find = async () =>
      (await saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 60');
    const old = await find();
    expect(old?.place).toBe('archived');
    await saves.restore(GAME_ID, old?.sha256 ?? '');
    for (const count of [61, 62, 63, 64, 65]) await saves.write(GAME_ID, save(count), BOTH);
    expect(await find()).toMatchObject({ place: 'archived' });
  });

  it('dossier de Duo 0.4, puis une soirée à tête tenue: ses copies restent proposées', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const { readFile, rm } = await import('node:fs/promises');
    const old: string[] = [];
    for (const count of [1, 2, 3, 4]) old.push((await saves.write(GAME_ID, save(count))).sha256);
    const file = path.join(slot(dir), 'head.json');
    const bare = Object.fromEntries(
      Object.entries(JSON.parse(await readFile(file, 'utf8')) as object).filter(
        ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
      ),
    );
    await writeFile(file, JSON.stringify(bare));
    await rm(path.join(slot(dir), 'fiches'), { recursive: true });
    await saves.write(GAME_ID, save(10), BOTH);
    const held = holdHead();
    for (const count of [11, 12, 13, 14, 15, 16, 17])
      await expect(saves.write(GAME_ID, save(count), BOTH)).rejects.toThrow();
    held.release();
    for (const count of [18, 19, 20, 21, 22]) await saves.write(GAME_ID, save(count), BOTH);
    const listed = (await saves.backups(GAME_ID)).map((copy) => copy.sha256);
    expect(listed).toEqual(expect.arrayContaining(old));
    // Sept sauvegardes ordinaires pour cinq lignes: la fenêtre dit qu'il en reste.
    expect(await saves.hasMore(GAME_ID)).toBe(true);
  });

  it('une rangée plus avancée que la courante le dit', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    const held = holdHead();
    for (const count of [40, 41])
      await expect(saves.write(GAME_ID, { ...save(count), progress: 0.9 }, BOTH)).rejects.toThrow();
    held.release();
    for (const count of [2, 3, 4, 5]) await saves.write(GAME_ID, save(count), BOTH);
    const kept = (await saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 41');
    expect(kept).toMatchObject({ place: 'archived', ahead: true });
  });

  it('rangement après une soirée à tête tenue: la taille d’anciennes/ est mesurée', async () => {
    const said: string[] = [];
    const saves = new LocalSaves(await tempDir('A'), (event) => said.push(event), 1);
    await saves.write(GAME_ID, save(1), BOTH);
    const held = holdHead();
    await expect(saves.write(GAME_ID, save(41), BOTH)).rejects.toThrow();
    held.release();
    expect(said).not.toContain('archive-large');
    await saves.write(GAME_ID, save(2), BOTH);
    expect(said).toContain('archive-large');
  });
});

describe('HA04, HF03, HF04, HF05: disque muet ou occupé', () => {
  it('réglages du jeu qui ne se lisent pas: la partie démarre quand même', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200 } });
    for (const machine of [a, b]) {
      const { deps } = machine.platform as unknown as {
        deps: { gameStorage: { read(): Promise<unknown> } };
      };
      deps.gameStorage.read = () => new Promise(() => undefined);
    }
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(b.state().match?.phase).toBe('playing');
  });

  it('demande pendant un blocage: refusée pour ce qu’elle est, et dite à l’invité', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 150 } });
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    const [copy] = await a.saves.backups(GAME_ID);
    const id = copy?.sha256 ?? '';
    const release = jam(a);
    expect(await a.platform.handleIntent('salon:restore-save', { id })).toEqual({
      ok: false,
      error: STILL_RUNNING,
    });
    expect(await a.platform.handleIntent('salon:restore-save', { id })).toEqual({
      ok: false,
      error: DISK_BUSY,
    });
    await until(net, 'dit à l’invité', () => kind(b) === 'stuck');
    expect(b.state().salon?.saveNote).toMatchObject({ where: 'there' });
    release();
    await until(net, 'fini', () => kind(a) !== 'stuck' && kind(b) !== 'stuck');
  });

  it('départ manqué: l’invité lit que c’est le disque, pas un choix de l’hôte', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200, closingTotalMs: 1500 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'prêt', () => a.state().salon?.saveSyncing === false);
    const release = jam(a);
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'dit', () => {
      const { notice } = b.state();
      return notice?.kind === 'peer-save-refused' && notice.stuck;
    });
    release();
  });

  it('reprise pendant une comparaison: remise à plus tard, sans faux échec', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    const [copy] = await a.saves.backups(GAME_ID);
    void a.platform.handleIntent('salon:retry-saves', null);
    expect(await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' })).toEqual(
      { ok: false, error: COMPARING },
    );
  });
});

describe('HD05, HD06: arrêt brutal, et soirée finalement retrouvée', () => {
  it('hôte coupé net: une fenêtre le dit aux deux', async () => {
    const { net, a, b } = await started({
      timings: { closingWritesMs: 200, exitSaveMs: 200, beatMs: 50 },
    });
    a.game.count = 3;
    await a.game.save('auto');
    await new Promise((resolve) => setTimeout(resolve, 120));
    // Comme une batterie vide: ni fin de partie, ni adieu.
    const dir = await tempDir('coupé');
    const { cp } = await import('node:fs/promises');
    await cp(a.dir, dir, { recursive: true, filter: (file) => !file.endsWith('.tmp') });
    void a.liaison.stop();
    await until(net, 'l’invité le lit', () => b.state().notice?.kind === 'unsaved-end');
    expect(b.state().notice).toMatchObject({ how: 'unconfirmed' });
    const again = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [again, b, a] };
    expect(again.state().notice).toMatchObject({
      kind: 'unsaved-end',
      how: 'sudden',
      where: 'here',
      lastSavedAt: expect.any(Number) as unknown,
    });
    await until(net, 'précisé à l’invité', () => {
      const { notice } = b.state();
      return notice?.kind === 'unsaved-end' && notice.how === 'sudden';
    });
  });

  it('sauvegarde perdue puis retrouvée et reprise: l’invité ne lit plus qu’elle est perdue', async () => {
    const { net, a, b } = await started();
    a.game.count = 3;
    await a.game.save('auto');
    const held = vi
      .spyOn(safeWrite, 'writeJsonSafe')
      .mockImplementation((file) =>
        file.endsWith('head.json') ? Promise.reject(failure('EBUSY')) : Promise.resolve(),
      );
    a.game.count = 4;
    await a.platform.handleIntent('match:stop', null);
    await until(
      net,
      'perdue',
      () => b.state().end?.fate === 'lost' && a.state().end?.fate === 'lost',
    );
    held.mockRestore();
    await a.platform.handleIntent('end:dismiss', null);
    await refresh(a);
    await until(net, 'retrouvée', () => kind(a) === 'found');
    const note = a.state().salon?.saveNote;
    if (note?.kind !== 'found') throw new Error('note absente');
    expect((await a.platform.handleIntent('salon:restore-save', { id: note.id })).ok).toBe(true);
    await until(net, 'dit à l’invité', () => b.state().end?.fate === 'saved');
    const { settings } = a.platform as unknown as { settings: { lastLostExit: unknown } };
    expect(settings.lastLostExit).toBeNull();
  });
});

it('partie d’un autre ordinateur reprise exprès: l’avis tient, quel que soit l’ordre d’arrivée', async () => {
  const { net, a, b } = await pair();
  await a.saves.write(GAME_ID, save(3), { members: [a.machineId, b.machineId] });
  await refresh(a);
  await together(net, a, b);
  await openSalon(net, a, b);
  await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
  await until(net, 'commune', () => b.state().salon?.saveSyncing === false);
  // La réponse à la comparaison, plus lente, passe après l'avis de reprise.
  a.liaison.sendSave({ k: 'elsewhere', game: GAME_ID, aside: false, kept: true });
  a.liaison.sendSave({ k: 'elsewhere', game: GAME_ID, aside: false });
  await settle(net, 300);
  expect(b.state().salon?.saveNote).toMatchObject({ kind: 'elsewhere', where: 'there-kept' });
});

describe('relecture interne: la note « retrouvée » ne se contourne pas', () => {
  interface Members {
    members: string[];
  }

  /** La même partie sur les deux machines. */
  async function shared(a: Machine, b: Machine, members: Members, over?: Date): Promise<void> {
    const base = await b.saves.write(GAME_ID, save(1), {
      ...members,
      ...(over === undefined ? {} : { over }),
    });
    await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await a.saves.updateHead(GAME_ID, () => ({ ...base, over: undefined }));
  }

  it('hôte prêt avant l’arrivée de l’autre: la note le remet à « Pas encore »', async () => {
    const net = new SimNetwork({ seed: 9 });
    const dir = await tempDir('B');
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const first = await bootMachine(net, 'Sacha', dir);
    running = { net, machines: [a] };
    const members = { members: [a.machineId, first.machineId] };
    await shared(a, first, members);
    await lostHead(first, members);
    await refresh(a);
    await shutdown(net, first);
    await settle(net, 20_000);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    expect(await ready(a)).toBe(true);
    const b = await bootMachine(net, 'Sacha', dir);
    running.machines.push(b);
    await until(net, 'note', () => kind(a) === 'found');
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await settle(net, 5000);
    expect(a.state().match).toBeNull();
    expect(a.state().salon?.selfReady).toBe(false);
  });

  it('tête tenue chez l’invité: la partie de l’hôte ne passe pas pour « retrouvée »', async () => {
    const { net, a, b } = await pair();
    await shared(a, b, { members: [a.machineId, b.machineId] });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    const real = safeWrite.writeJsonSafe;
    vi.spyOn(safeWrite, 'writeJsonSafe').mockImplementation((file, value) =>
      file.startsWith(b.dir) && file.endsWith('head.json')
        ? Promise.reject(failure('EBUSY'))
        : real(file, value),
    );
    a.game.count = 45;
    await a.game.save('auto');
    await settle(net, 500);
    a.game.count = 46;
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null && b.state().end !== null);
    await settle(net, 3000);
    await refresh(b);
    await settle(net, 500);
    for (const machine of [a, b]) {
      await machine.platform.handleIntent('end:dismiss', null);
      expect(kind(machine)).not.toBe('found');
    }
  });

  it('tête réécrite sans nouvelle partie: la retrouvée est toujours proposée', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await shared(a, b, members, new Date(Date.now() - 86_400_000));
    await lostHead(b, members);
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    await settle(net, 1000);
    expect([kind(a), kind(b)]).toEqual(['found', 'found']);
  });

  it('à avancement égal, la retrouvée rangée garde son nom', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    const held = holdHead();
    await expect(saves.write(GAME_ID, save(41), BOTH)).rejects.toThrow();
    held.release();
    for (const count of [2, 3, 4]) await saves.write(GAME_ID, save(count), BOTH);
    const kept = (await saves.backups(GAME_ID)).find((copy) => copy.label === 'Compteur 41');
    expect(kept).toMatchObject({ place: 'archived', lost: true });
    expect(await saves.status(GAME_ID)).toMatchObject({ newer: null });
  });

  it('dossier des fiches bloqué: la partie s’enregistre quand même', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(1), BOTH);
    const write = safeWrite.writeFileSafe;
    vi.spyOn(safeWrite, 'writeFileSafe').mockImplementation((file, ...rest) =>
      file.includes('fiches') ? Promise.reject(failure('EACCES')) : write(file, ...rest),
    );
    await saves.write(GAME_ID, save(2), BOTH);
    expect((await saves.summary(GAME_ID))?.label).toBe('Compteur 2');
  });

  it('choix de l’hôte dit à l’invité, et redemandé si l’autre héberge', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await shared(a, b, members);
    await lostHead(b, members);
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite aux deux', () => kind(a) === 'found' && kind(b) === 'found');
    expect(b.state().salon?.saveNote).toMatchObject({ left: false });
    await a.platform.handleIntent('salon:keep-save', null);
    await until(net, 'choix dit', () => {
      const note = b.state().salon?.saveNote;
      return note?.kind === 'found' && note.left;
    });
    await a.platform.handleIntent('salon:close', null);
    await until(net, 'fermé', () => b.state().salon === null);
    await openSalon(net, b, a);
    await until(net, 'dite encore', () => kind(a) === 'found' && kind(b) === 'found');
    expect(a.state().salon?.saveNote).toMatchObject({ where: 'there' });
  });

  it('coupé net pendant une pause déjà enregistrée: rien n’est perdu, rien n’alarme l’hôte', async () => {
    const { net, a, b } = await started({
      timings: { closingWritesMs: 200, exitSaveMs: 200, beatMs: 50 },
    });
    a.game.count = 3;
    await a.platform.handleIntent('match:pause', null);
    await until(net, 'pause', () => a.state().match?.phase === 'paused');
    await a.game.save('auto');
    await new Promise((resolve) => setTimeout(resolve, 150));
    const dir = await tempDir('coupé');
    const { cp } = await import('node:fs/promises');
    await cp(a.dir, dir, { recursive: true, filter: (file) => !file.endsWith('.tmp') });
    void a.liaison.stop();
    await until(net, 'l’invité doute', () => b.state().notice?.kind === 'unsaved-end');
    const again = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [again, b, a] };
    expect(again.state().notice).toBeNull();
    await until(net, 'l’invité rassuré', () => b.state().notice === null);
  });

  it('deux pertes non lues: chacune se lit, l’une après l’autre', async () => {
    const { net, a, b } = await started({ timings: { beatMs: 50 } });
    a.game.count = 3;
    await a.game.save('auto');
    await new Promise((resolve) => setTimeout(resolve, 120));
    const dir = await tempDir('coupé');
    const { cp, readFile } = await import('node:fs/promises');
    await cp(a.dir, dir, { recursive: true, filter: (file) => !file.endsWith('.tmp') });
    const file = path.join(dir, 'settings.json');
    const settings = JSON.parse(await readFile(file, 'utf8')) as object;
    const older = {
      matchId: 'avant-hier',
      gameId: GAME_ID,
      gameName: 'Jeu',
      where: 'here',
      fate: 'lost',
      cause: 'disk-full',
      lastSavedAt: 5,
    };
    await writeFile(file, JSON.stringify({ ...settings, unsavedEnd: older }));
    void a.liaison.stop();
    const again = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [again, b, a] };
    expect(again.state().notice).toMatchObject({ how: 'failed', cause: 'disk-full' });
    await again.platform.handleIntent('notice:dismiss', null);
    expect(again.state().notice).toMatchObject({ how: 'sudden' });
    await again.platform.handleIntent('notice:dismiss', null);
    expect(again.state().notice).toBeNull();
  });
});
