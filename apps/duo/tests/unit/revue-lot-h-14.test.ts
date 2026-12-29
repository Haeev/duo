// Quatorzième tranche du lot H: constats HP, HQ et HI de la relecture du 29 décembre 2026, 12 h 41.
import { createHash } from 'node:crypto';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import { savedAtOf } from '../../src/main/platform';
import { when } from '../../src/renderer/textes';
import { SAVE_CHANGED } from '../../src/shared/ipc';
import { MachineStore } from '../../src/main/data/store';
import {
  GAME_ID,
  bootMachine,
  openSalon,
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
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 7,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');

async function waitFor(check: () => Promise<boolean>): Promise<void> {
  for (let turn = 0; turn < 300; turn += 1) {
    if (await check()) return;
    running?.net.clock.advance(20);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('non atteint');
}

/** La liste de cette machine, et l'exemplaire rangé. */
async function kept(machine: Machine, sha: string): Promise<[boolean, boolean]> {
  const names = await readdir(path.join(slot(machine.dir), 'anciennes')).catch((): string[] => []);
  const list = await machine.saves.backups(GAME_ID);
  return [names.includes(`${sha}.json`), list.some((copy) => copy.sha256 === sha)];
}

const same = (net: SimNetwork, a: Machine, b: Machine): Promise<void> =>
  until(net, 'même partie', () => {
    const [one, two] = [a, b].map((machine) => machine.journal.length);
    return (one ?? 0) + (two ?? 0) > 0 && a.state().salon?.peerCopy === 'up-to-date';
  });

describe('HQ01: une partie reprise ne disparaît sur aucun des deux ordinateurs', () => {
  for (const [name, reason] of [
    ['mise de côté, citée par les deux', 'replaced'],
    ['précédente ordinaire', null],
  ] as const)
    it(name, async () => {
      const { net, a, b, members } = await pair();
      const old = await a.saves.write(GAME_ID, save(40), members);
      await a.saves.write(
        GAME_ID,
        save(1),
        reason === null ? members : { ...members, replaces: reason },
      );
      await a.platform.refreshSaveSummaries();
      await together(net, a, b);
      await openSalon(net, a, b);
      await same(net, a, b);
      await until(net, 'copie arrivée', () => a.state().salon?.saveSyncing === false);
      const has = async (): Promise<boolean> =>
        (await b.saves.backups(GAME_ID)).some((copy) => copy.sha256 === old.sha256);
      // Mise de côté, elle voyage; précédente ordinaire, elle reste chez l'hôte.
      if (reason === null) expect(await has()).toBe(false);
      else await waitFor(has);
      await a.platform.handleIntent('salon:restore-save', { id: old.sha256 });
      await waitFor(async () => (await b.saves.head(GAME_ID))?.sha256 === old.sha256);
      for (const count of [50, 51, 52, 53, 54]) {
        await a.saves.write(GAME_ID, save(count), members);
        await a.platform.refreshSaveSummaries();
        await a.platform.handleIntent('salon:retry-saves', null);
        const label = `Compteur ${String(count)}`;
        await until(net, label, () => b.state().salon?.save?.label === label);
        await waitFor(async () => (await b.saves.head(GAME_ID))?.label === label);
      }
      for (const machine of [a, b]) expect(await kept(machine, old.sha256)).toEqual([true, true]);
    });

  it('HQ05: reprise puis dépassée, elle reste une partie dans la liste, quel que soit le nombre de sauvegardes', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const first = await saves.write(GAME_ID, save(1), BOTH);
    await saves.write(GAME_ID, save(2), BOTH);
    await saves.restore(GAME_ID, first.sha256);
    for (let round = 0; round < 7; round += 1) {
      const next = await saves.write(GAME_ID, save(100 + round * 10), BOTH);
      await saves.write(GAME_ID, save(101 + round * 10), BOTH);
      await saves.restore(GAME_ID, next.sha256);
      for (const step of [2, 3, 4, 5])
        await saves.write(GAME_ID, save(100 + round * 10 + step), BOTH);
    }
    const mine = (await saves.backups(GAME_ID)).find((copy) => copy.sha256 === first.sha256);
    expect(mine).toMatchObject({ reason: 'replaced' });
  });
});

describe('HQ02: une tête reçue qui cite la nôtre ne l’efface pas quatre têtes plus tard', () => {
  it('la dernière sauvegarde faite ici garde un exemplaire', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const ours = await saves.write(GAME_ID, save(1), BOTH);
    const other = new LocalSaves(await tempDir('B'));
    await other.storeRevision(GAME_ID, ours.sha256, save(1).data);
    await other.updateHead(GAME_ID, () => ours);
    for (const count of [2, 3, 4, 5, 6]) {
      const theirs = await other.write(GAME_ID, save(count), BOTH);
      await saves.storeRevision(GAME_ID, theirs.sha256, save(count).data);
      await saves.updateHead(GAME_ID, () => theirs);
    }
    const names = await readdir(path.join(slot(dir), 'anciennes')).catch(() => []);
    // La nôtre, et elle seule: une soirée chez l'autre ne remplit pas le disque.
    expect(names).toEqual([`${ours.sha256}.json`]);
  });
});

describe('HQ06: l’identité de l’ordinateur a une copie de secours', () => {
  const idOf = async (dir: string): Promise<string> => {
    const loaded = await new MachineStore(dir).load();
    return 'machineId' in loaded ? loaded.machineId : '';
  };

  it('abîmée ou disparue, elle revient, dès le premier lancement', async () => {
    for (const harm of ['abîmée', 'disparue'] as const) {
      const dir = await tempDir('A');
      const file = path.join(dir, 'machine.json');
      const id = await idOf(dir);
      if (harm === 'abîmée') await writeFile(file, '{ "schema": 1, "mach');
      else await rm(file);
      expect(await idOf(dir)).toBe(id);
    }
  });

  it('écrite par un Duo d’avant, sans copie: le lancement en fait une', async () => {
    const dir = await tempDir('A');
    const id = await idOf(dir);
    await rm(path.join(dir, 'machine.json.bak'), { force: true });
    expect(await idOf(dir)).toBe(id);
    expect(await readFile(path.join(dir, 'machine.json.bak'), 'utf8')).toContain(id);
  });
});

describe('HP04: des sauvegardes déjà là', () => {
  it('se voient sans tête lisible, et un dossier neuf n’en a pas', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    expect(await saves.any()).toBe(false);
    await saves.write(GAME_ID, save(1), BOTH);
    expect(await saves.any()).toBe(true);
    await rm(path.join(slot(dir), 'head.json'));
    expect(await new LocalSaves(dir).any()).toBe(true);
  });
});

describe('HN03: les trois précédentes de Duo 0.4 ont le format qu’elles portent', () => {
  it('jeu mis à jour juste avant: la courante en 15, les précédentes en 14', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const at = (count: number, schema: number): SaveWrite => ({
      ...save(count),
      dataSchema: schema,
      data: new TextEncoder().encode(JSON.stringify({ schema, count })),
    });
    for (const count of [1, 2, 3]) await saves.write(GAME_ID, at(count, 14), BOTH);
    await saves.write(GAME_ID, at(4, 15), BOTH);
    const file = path.join(slot(dir), 'head.json');
    const bare = Object.fromEntries(
      Object.entries(JSON.parse(await readFile(file, 'utf8')) as object).filter(
        ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
      ),
    );
    await writeFile(file, JSON.stringify(bare));
    await rm(path.join(slot(dir), 'fiches'), { recursive: true, force: true });
    const copies = await new LocalSaves(dir).backups(GAME_ID);
    expect(copies.map((copy) => copy.dataSchema)).toEqual([14, 14, 14]);
  });
});

describe('HN04: l’hôte ne choisit que les deux parties qu’il a lues', () => {
  it('une tête neuve arrive avant le clic: refusé, puis accepté sur ce qui s’affiche', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(10), { ...members, alone: true });
    await b.saves.write(GAME_ID, save(20), { ...members, alone: true });
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    const read = (): Partial<Record<'here' | 'there', string>> => a.state().salon?.choiceIds ?? {};
    await until(net, 'choix', () => read().there !== undefined);
    const stale = { ...read(), there: createHash('sha256').update('autre').digest('hex') };
    expect(await a.platform.handleIntent('salon:choose-save', { keep: 'there', ...stale })).toEqual(
      { ok: false, error: SAVE_CHANGED },
    );
    expect(a.state().salon?.saveNote?.kind).toBe('choice');
    expect(
      await a.platform.handleIntent('salon:choose-save', { keep: 'there', ...read() }),
    ).toEqual({ ok: true });
  });
});

describe('HI07, HO06: une date faussée ne redevient jamais vraie', () => {
  it('écrite horloge reculée, puis courante, précédente citée, et reprise', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const day = 86_400_000;
    await saves.write(GAME_ID, save(1), BOTH);
    const wrong = await saves.write(GAME_ID, save(2), {
      ...BOTH,
      now: new Date(Date.now() - day),
    });
    const shown = async (): Promise<number | null> => {
      const status = await saves.status(GAME_ID);
      return status.kind === 'ok' ? status.summary.writtenAt : null;
    };
    expect(await shown()).toBe(0);
    await saves.write(GAME_ID, save(3), BOTH);
    expect(await shown()).toBeGreaterThan(day);
    const cited = (await saves.backups(GAME_ID)).find((copy) => copy.sha256 === wrong.sha256);
    expect(cited).toMatchObject({ clock: true, place: 'cited' });
    await saves.restore(GAME_ID, wrong.sha256);
    expect(await shown()).toBe(0);
  });
});

describe('avis du rattachement', () => {
  const kinds = (machine: Machine): string[] => machine.state().toasts.map((toast) => toast.kind);
  const codeOf = (machine: Machine): string | null => machine.state().pairing?.code ?? null;
  const yes = (machine: Machine): Promise<unknown> =>
    machine.platform.handleIntent('pairing:accept', { code: codeOf(machine) ?? '' });

  it('« n’est plus visible » s’en va au retour, et la fenêtre se rouvre avec le nouveau code', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await waitFor(async () => (await readFile(path.join(a.dir, 'reseau.json'), 'utf8')) !== '');
    await shutdown(net, b);
    for (const name of ['reseau.json', 'reseau.json.bak'])
      await rm(path.join(b.dir, name), { force: true });
    const first = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, first] };
    await until(net, 'code', () => codeOf(a) !== null && codeOf(first) !== null);
    await yes(a);
    await a.platform.handleIntent('pairing:later', null);
    await shutdown(net, first);
    await until(net, 'parti', () => kinds(a).includes('pairing-gone'));
    for (const name of ['reseau.json', 'reseau.json.bak'])
      await rm(path.join(b.dir, name), { force: true });
    const second = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, second] };
    await until(net, 'nouveau code', () => codeOf(a) !== null && codeOf(second) !== null);
    expect(kinds(a)).not.toContain('pairing-gone');
    expect(a.state().pairing).toMatchObject({ open: true, accepted: false });
    for (const machine of [a, second]) await yes(machine);
    await together(net, a, second);
    expect(kinds(a)).not.toContain('pairing-gone');
  });
});

describe('date inconnue, dite à l’autre ordinateur', () => {
  it('le temps écoulé depuis 1970 redevient « date inconnue », jamais une date', () => {
    expect(when(savedAtOf(Date.now()) ?? -1)).toBe('date inconnue');
    expect(savedAtOf(null)).toBeNull();
    expect(savedAtOf(60_000)).toBeGreaterThan(Date.now() - 70_000);
  });
});
