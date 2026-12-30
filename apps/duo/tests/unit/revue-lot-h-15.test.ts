// Quinzième tranche du lot H: constats SA et SB de la relecture du 29 décembre 2026, 16 h 25.
import * as fs from 'node:fs/promises';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite, type WriteOptions } from '../../src/main/data/local-saves';
import type { SaveHead } from '../../src/main/data/save-head';
import { DEFAULT_SETTINGS, MachineStore } from '../../src/main/data/store';
import { startSafely } from '../../src/main/startup';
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

vi.setConfig({ testTimeout: 20_000 });

/** Fichiers tenus par un autre programme, comme l'antivirus de Windows au lancement. */
const held = new Map<string, number>();
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof fs>();
  const busy = (file: unknown): boolean =>
    typeof file === 'string' && (held.get(path.basename(file)) ?? 0) > Date.now();
  return {
    ...real,
    readFile: (...args: Parameters<typeof real.readFile>) =>
      busy(args[0])
        ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
        : real.readFile(...args),
  };
});
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  held.clear();
  vi.restoreAllMocks();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

const headFile = (machine: Machine): string =>
  path.join(machine.dir, 'sauvegardes-locales', GAME_ID, '1', 'head.json');
const FILES = ['format.json', 'machine.json', 'profile.json', 'settings.json'];

describe('SA03: fichiers de Duo tenus au lancement', () => {
  async function used(): Promise<{ dir: string; id: string }> {
    const dir = await tempDir('A');
    const store = new MachineStore(dir);
    const loaded = await store.load();
    await store.saveProfile({ pseudo: 'Camille', color: 'orb' });
    await store.saveSettings({ ...DEFAULT_SETTINGS, setupDone: true });
    return { dir, id: 'machineId' in loaded ? loaded.machineId : '' };
  }

  it('deux secondes: Duo patiente, et retrouve tout', async () => {
    // Les quatre dossiers d'abord: `held` vaut par nom, et tiendrait celui qu'un autre écrit encore.
    const ready = await Promise.all(FILES.map(async (name) => ({ name, ...(await used()) })));
    await Promise.all(
      ready.map(async ({ name, dir, id }) => {
        held.set(name, Date.now() + 2000);
        expect(await new MachineStore(dir).load(), name).toMatchObject({
          machineId: id,
          profile: { pseudo: 'Camille' },
          settings: { setupDone: true },
          recovered: [],
        });
      }),
    );
  });

  it('plus longtemps: refus, jamais un nouvel identifiant ni un fichier mis de côté', async () => {
    const { dir, id } = await used();
    held.set('machine.json', Date.now() + 60_000);
    await expect(new MachineStore(dir).load()).rejects.toMatchObject({ code: 'EBUSY' });
    held.clear();
    expect(await new MachineStore(dir).load()).toMatchObject({ machineId: id, recovered: [] });
    expect((await fs.readdir(dir)).filter((name) => name.includes('abime'))).toEqual([]);
  });

  it('le démarrage qui échoue se dit, s’écrit au journal, et rend la main', async () => {
    for (const [error, text] of [
      [Object.assign(new Error('EBUSY'), { code: 'EBUSY' }), 'Un autre programme'],
      [Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }), 'plus de place'],
      [new Error('autre'), 'n’a pas pu démarrer'],
    ] as const) {
      const steps: string[] = [];
      await startSafely(() => Promise.reject(error), {
        journal: async (message) => {
          steps.push(`journal ${message}`);
          await Promise.resolve();
        },
        tell: (title, body) => {
          steps.push(`dit ${title} ${body}`);
        },
        leave: () => {
          steps.push('sort');
        },
      });
      expect(steps).toHaveLength(3);
      expect(steps[0]).toContain(error.message);
      expect(steps[1]).toContain(text);
      expect(steps[1]).toContain('sauvegardes');
      expect(steps[2]).toBe('sort');
    }
  });

  it('un démarrage réussi ne dit rien', async () => {
    const leave = vi.fn();
    await startSafely(() => Promise.resolve(), {
      journal: () => Promise.resolve(),
      tell: leave,
      leave,
    });
    expect(leave).not.toHaveBeenCalled();
  });
});

describe('SA06: toutes les sauvegardes faites avec une horloge fausse', () => {
  const MONTH = 30 * 86_400_000;
  const save = (count: number): SaveWrite => ({
    label: `Compteur ${String(count)}`,
    progress: 0.5,
    dataSchema: 7,
    gameVersion: '1.0.0',
    data: new TextEncoder().encode(JSON.stringify({ count })),
  });
  const BOTH = { members: ['machine-du-mac', 'machine-du-pc'] };
  const doubted = async (saves: LocalSaves): Promise<boolean> =>
    (await saves.head(GAME_ID))?.clock === true;
  const at = (ms: number): { members: string[]; now: Date } => ({ ...BOTH, now: new Date(ms) });

  it('sont marquées jusqu’à dépasser la dernière date sûre, au-delà des copies citées', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const sure = Date.now();
    await saves.write(GAME_ID, save(0), at(sure));
    for (let count = 1; count <= 12; count += 1) {
      await saves.write(GAME_ID, save(count), at(sure - MONTH + count * 60_000));
      expect(await doubted(saves), String(count)).toBe(true);
    }
    await saves.write(GAME_ID, save(20), at(sure + 60_000));
    expect(await doubted(saves)).toBe(false);
  });

  it('une copie reprise ne fait pas oublier la dernière date sûre', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const sure = Date.now();
    const old = await saves.write(GAME_ID, save(0), at(sure - 2 * MONTH));
    await saves.write(GAME_ID, save(1), at(sure));
    await saves.restore(GAME_ID, old.sha256);
    expect(await doubted(saves)).toBe(false);
    await saves.write(GAME_ID, save(2), at(sure - MONTH));
    expect(await doubted(saves)).toBe(true);
  });

  it('les deux horloges tranchent: d’accord, la date est sûre; éloignées, aucune ne l’est', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const now = Date.now();
    await saves.write(GAME_ID, save(0), at(now + 12 * MONTH));
    await saves.write(GAME_ID, save(1), at(now));
    expect(await doubted(saves)).toBe(true);
    await saves.write(GAME_ID, save(2), { ...at(now + 1000), clocks: 'agree' });
    expect(await doubted(saves)).toBe(false);
    await saves.write(GAME_ID, save(3), at(now + 2000));
    expect(await doubted(saves)).toBe(false);
    await saves.write(GAME_ID, save(4), { ...at(now + MONTH), clocks: 'apart' });
    expect(await doubted(saves)).toBe(true);
    // Une avance que l'autre dément ne sert pas de date sûre.
    await saves.write(GAME_ID, save(5), at(now + 3000));
    expect(await doubted(saves)).toBe(false);
  });
});

describe('avis et rappel après un refus', () => {
  const asked = (machine: Machine): string | null => machine.state().pairing?.code ?? null;
  const kinds = (machine: Machine): string[] => machine.state().toasts.map((toast) => toast.kind);
  const both = (net: SimNetwork, a: Machine, b: Machine): Promise<void> =>
    until(net, 'demandé aux deux', () => asked(a) !== null && asked(b) !== null, 200_000);

  /** Le PC a perdu la clé du duo: les deux écrans demandent de comparer un code. */
  async function lost(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const first = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, first] };
    await together(net, a, first);
    await until(net, 'relié', () => a.journal.some((line) => line.event === 'duo-forme'));
    await shutdown(net, first);
    await rm(path.join(first.dir, 'reseau.json'));
    await rm(path.join(first.dir, 'reseau.json.bak'), { force: true });
    await first.saves.write(GAME_ID, {
      label: 'Compteur 1',
      progress: 0.5,
      dataSchema: 1,
      gameVersion: '1.0.0',
      data: new TextEncoder().encode('{"count":1}'),
    });
    const b = await bootMachine(net, 'Sacha', first.dir);
    running = { net, machines: [a, b] };
    await both(net, a, b);
    return { net, a, b };
  }

  /** Les dix minutes de silence, sans les attendre. */
  function silences(): (() => void)[] {
    const ends: (() => void)[] = [];
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((run: () => void, ms?: number) => {
      if (ms === 10 * 60_000) ends.push(run);
      return real(run, ms);
    });
    return ends;
  }

  async function refused(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
    await b.platform.handleIntent('pairing:refuse', null);
    await until(net, 'fini', () => a.state().pairing === null && b.state().pairing === null);
    await both(net, a, b);
  }

  it('refus répétés: un seul avis; reliés, il disparaît', async () => {
    const { net, a, b } = await lost();
    for (let round = 0; round < 3; round += 1) await refused(net, a, b);
    for (const machine of [a, b])
      expect(kinds(machine).filter((kind) => kind === 'pairing-refused')).toHaveLength(1);
    for (const machine of [a, b])
      await machine.platform.handleIntent('pairing:accept', { code: asked(machine) ?? '' });
    await together(net, a, b);
    for (const machine of [a, b]) expect(kinds(machine)).not.toContain('pairing-refused');
  });

  it('dix minutes sans fenêtre, puis elle s’ouvre d’elle-même', async () => {
    const { net, a, b } = await lost();
    const ends = silences();
    await refused(net, a, b);
    expect([a, b].map((machine) => machine.state().pairing?.open)).toEqual([false, false]);
    expect(ends).toHaveLength(2);
    ends.forEach((end) => {
      end();
    });
    expect([a, b].map((machine) => machine.state().pairing?.open)).toEqual([true, true]);
  });

  it('« Plus tard » reste le choix du joueur, silence fini ou non; rouvrir met fin au silence', async () => {
    const { net, a, b } = await lost();
    const ends = silences();
    await refused(net, a, b);
    await a.platform.handleIntent('pairing:open', null);
    expect(a.state().pairing?.open).toBe(true);
    await b.platform.handleIntent('pairing:later', null);
    ends.forEach((end) => {
      end();
    });
    expect(b.state().pairing?.open).toBe(false);
  });
});

describe('HQ01: reprise manquée chez l’invité', () => {
  it('une partie mise de côté, reçue comme simple précédente, reste ici', async () => {
    const saves = new LocalSaves(await tempDir('B'));
    const members = { members: ['machine-du-mac', 'machine-du-pc'] };
    const write = (count: number, options: WriteOptions = {}): Promise<SaveHead> =>
      saves.write(
        GAME_ID,
        {
          label: `Compteur ${String(count)}`,
          progress: 0.5,
          dataSchema: 7,
          gameVersion: '1.0.0',
          data: new TextEncoder().encode(JSON.stringify({ count })),
        },
        { ...members, ...options },
      );
    const aside = await write(40);
    await write(1, { replaces: 'replaced' });
    // L'hôte l'a reprise puis a continué: seule la tête d'après arrive, sans dire la reprise.
    await saves.updateHead(GAME_ID, (current) =>
      current === null
        ? null
        : {
            ...current,
            revision: current.revision + 2,
            backups: current.backups.map((copy) => ({ ...copy, reason: 'previous' as const })),
          },
    );
    for (const count of [50, 51, 52, 53, 54, 55]) await write(count);
    const left = (await saves.backups(GAME_ID)).filter((copy) => copy.sha256 === aside.sha256);
    expect(left).toMatchObject([{ place: 'archived', held: false }]);
  });
});

describe('dates douteuses, à deux ordinateurs', () => {
  const YEAR = 365 * 86_400_000;
  const save = (count: number): SaveWrite => ({
    label: `Compteur ${String(count)}`,
    progress: 0.5,
    dataSchema: 1,
    gameVersion: '1.0.0',
    data: new TextEncoder().encode(JSON.stringify({ count })),
  });

  async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine; members: string[] }> {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    return { net, a, b, members: [a.machineId, b.machineId] };
  }

  /** L'heure que `machine` annonce à l'autre, décalée. */
  function shift(machine: Machine, byMs: number): void {
    const send = machine.liaison.sendSave.bind(machine.liaison);
    machine.liaison.sendSave = (message) =>
      send(message.k === 'clock' ? { ...message, at: message.at + byMs } : message);
  }

  it('horloges éloignées: marquées pendant la partie, et encore à la sortie, lien coupé', async () => {
    const { net, a, b } = await pair();
    shift(b, -YEAR);
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 6;
    await a.game.save('auto');
    expect(await a.saves.head(GAME_ID)).toMatchObject({ label: 'Compteur 6', clock: true });
    expect(a.state().salon?.save?.writtenAt ?? 0).toBe(0);
    net.cut('192.168.1.10', '192.168.1.20');
    await settle(net, 11_000);
    a.game.count = 7;
    await a.platform.handleIntent('match:stop', null);
    await eventually(
      net,
      'sortie',
      async () => (await a.saves.head(GAME_ID))?.label === 'Compteur 7',
    );
    expect(await a.saves.head(GAME_ID)).toMatchObject({ clock: true });
    expect((await a.saves.summary(GAME_ID))?.writtenAt).toBe(0);
  });

  it('horloges d’accord: la date est sûre, et dément celle d’une copie venue du futur', async () => {
    const { net, a, b, members } = await pair();
    const future = await a.saves.write(GAME_ID, save(1), {
      members,
      now: new Date(Date.now() + YEAR),
    });
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 2;
    await a.game.save('auto');
    expect((await a.saves.head(GAME_ID))?.clock).toBeUndefined();
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.sha256 === future.sha256);
    expect(copy).toMatchObject({ clock: true });
  });

  it('retrouvée avec une date douteuse: aucune des deux machines ne montre cette date', async () => {
    const { net, a, b, members } = await pair();
    const now = Date.now();
    await a.saves.write(GAME_ID, save(1), { members, now: new Date(now) });
    const head = await readFile(headFile(a));
    await a.saves.write(GAME_ID, save(2), { members, now: new Date(now - YEAR) });
    // La tête n'a pas pu s'écrire: la sauvegarde est là, et rien ne la cite.
    await writeFile(headFile(a), head);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    for (const machine of [a, b])
      await until(net, 'dite', () => machine.state().salon?.saveNote?.kind === 'found');
    for (const machine of [a, b])
      expect(machine.state().salon?.saveNote, machine.name).toMatchObject({
        label: 'Compteur 2',
        writtenAt: 0,
        doubt: 'clock',
      });
  });

  it('reçue par-dessus une partie d’un autre duo, elle garde sa marque', async () => {
    const { net, a, b, members } = await pair();
    const sure = new Date();
    await a.saves.write(GAME_ID, save(1), { members, now: sure });
    await a.saves.write(GAME_ID, save(2), { members, now: new Date(Date.now() - YEAR) });
    await b.saves.write(GAME_ID, save(9), { members: [b.machineId, 'ancien-ordinateur'] });
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await eventually(
      net,
      'reçue',
      async () => (await b.saves.head(GAME_ID))?.label === 'Compteur 2',
    );
    expect(await b.saves.head(GAME_ID)).toMatchObject({
      clock: true,
      sureAt: sure.toISOString(),
    });
  });

  it('première sauvegarde douteuse: sa date ne sert pas de date sûre', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const members = ['machine-du-mac', 'machine-du-pc'];
    const ahead = new Date(Date.now() + YEAR);
    await saves.write(GAME_ID, save(1), { members, now: ahead, clocks: 'apart' });
    expect((await saves.write(GAME_ID, save(2), { members })).clock).toBeUndefined();
  });

  it('« n’est plus visible » disparaît quand l’autre revient', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await until(net, 'relié', () => a.journal.some((line) => line.event === 'duo-forme'));
    await shutdown(net, b);
    const key = path.join(b.dir, 'reseau.json');
    const [memory, copy] = [await readFile(key), `${key}.bak`];
    await rm(key);
    await rm(copy, { force: true });
    await b.saves.write(GAME_ID, save(1));
    const lost = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, lost] };
    await until(net, 'code', () => (a.state().pairing?.code ?? null) !== null, 20_000);
    await a.platform.handleIntent('pairing:accept', { code: a.state().pairing?.code ?? '' });
    await shutdown(net, lost);
    const kinds = (): string[] => a.state().toasts.map((toast) => toast.kind);
    await until(net, 'parti', () => kinds().includes('pairing-gone'), 20_000);
    // Il revient avec sa vraie clé: plus rien à comparer.
    await rm(copy, { force: true });
    await writeFile(key, memory);
    const back = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, back] };
    await together(net, a, back);
    expect(kinds()).not.toContain('pairing-gone');
  });
});
