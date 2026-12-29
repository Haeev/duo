// Quinzième tranche du lot H: constats SA et SB de la relecture du 29 décembre 2026, 16 h 25.
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, MachineStore } from '../../src/main/data/store';
import { startSafely } from '../../src/main/startup';
import { tempDir } from './aides-plateforme';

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
afterEach(() => {
  held.clear();
  vi.restoreAllMocks();
});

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
    await Promise.all(
      FILES.map(async (name) => {
        const { dir, id } = await used();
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
