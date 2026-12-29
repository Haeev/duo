// Passage de Duo 0.4.0 à cette version, sur les deux ordinateurs: les joueurs ne doivent rien avoir à
// confirmer, et ne rien perdre. Dossiers écrits par le vrai code de la 0.4.0 (étiquette v0.4.0), figés.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves } from '../../src/main/data/local-saves';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import {
  GAME_ID,
  bootMachine,
  eventually,
  openSalon,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';
import frozen from './donnees/dossiers-0-4-0.json';

vi.setConfig({ testTimeout: 15_000 });

type Name = 'Camille' | 'Sacha';
type Files = Record<string, { modifie: string; texte: string }>;
const ADDRESSES = { Camille: '192.168.1.10', Sacha: '192.168.1.20' } as const;

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

/** Le dossier tel que la 0.4.0 l'a laissé, dates des fichiers comprises. */
async function restore(name: Name): Promise<string> {
  const dir = await tempDir(name);
  for (const [file, { modifie, texte }] of Object.entries(frozen[name].fichiers as Files)) {
    const target = path.join(dir, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, texte);
    await utimes(target, new Date(modifie), new Date(modifie));
  }
  return dir;
}

/** Comme `index.ts`: Duo sait que des sauvegardes sont déjà là, et n'admet donc plus un inconnu. */
async function update(
  net: SimNetwork,
  name: Name,
  dir: string,
  /** Ordinateurs qui ont demandé un code, d'après le journal de la liaison. */
  asked: string[],
): Promise<Machine> {
  const played = await new LocalSaves(dir).any();
  const made: NetworkLiaison[] = [];
  const machine = await bootMachine(net, name, dir, {
    version: '1.0.0',
    deps: {
      // Lu après le pilote de `bootMachine`, qu'il remplace à la même adresse.
      get liaison() {
        const liaison = new NetworkLiaison({
          partnerExpected: () => played,
          journal: {
            write: (_level, _module, event) => {
              if (event === 'rattachement-demande') asked.push(name);
            },
            flush: () => Promise.resolve(),
          },
          network: { peers: [], allowLoopback: false },
          storePath: path.join(dir, 'reseau.json'),
          computerName: name,
          driver: net.addHost(ADDRESSES[name]),
          displayNow: () => net.clock.now(),
        });
        made.push(liaison);
        return liaison;
      },
      now: () => net.clock.now(),
    },
  });
  const [liaison] = made;
  if (liaison === undefined || made.length !== 1) throw new Error('une seule liaison attendue');
  return { ...machine, liaison };
}

async function both(spoil: (dir: string) => Promise<void> = () => Promise.resolve()) {
  const net = new SimNetwork({ seed: 10 });
  const dirs = [await restore('Camille'), await restore('Sacha')] as const;
  for (const dir of dirs) await spoil(dir);
  const asked: string[] = [];
  const a = await update(net, 'Camille', dirs[0], asked);
  const b = await update(net, 'Sacha', dirs[1], asked);
  running = { net, machines: [a, b] };
  return { net, a, b, asked };
}

describe('de Duo 0.4.0 à cette version, des deux côtés', () => {
  it('la liaison se retrouve seule: aucun code à comparer, ni au premier lancement ni ensuite', async () => {
    const first = await both();
    const { net, asked } = first;
    let { a, b } = first;
    for (const turn of [1, 2]) {
      await together(net, a, b);
      await settle(net, 10_000);
      expect([a.state().pairing, b.state().pairing], String(turn)).toEqual([null, null]);
      expect(asked).toEqual([]);
      if (turn === 2) break;
      for (const machine of [a, b]) await shutdown(net, machine);
      a = await update(net, 'Camille', a.dir, asked);
      b = await update(net, 'Sacha', b.dir, asked);
      running = { net, machines: [a, b] };
    }
    expect([a.machineId, b.machineId]).toEqual([frozen.Camille.machineId, frozen.Sacha.machineId]);
  });

  it('les cinq sauvegardes sont là, lisibles, et la partie passe chez l’autre', async () => {
    const { net, a, b } = await both();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    expect(a.state().salon?.save?.label).toBe('Compteur 5');
    expect(a.state().salon?.saveNote ?? null).toBeNull();
    const texts = Object.entries(frozen.Camille.fichiers as Files)
      .filter(([file]) => /[0-9a-f]{64}\.json$/.test(file))
      .map(([, { texte }]) => texte)
      .sort();
    const slot = path.join(a.dir, 'sauvegardes-locales', GAME_ID, '1');
    const kept = new Map<string, string>();
    for (const folder of [slot, path.join(slot, 'anciennes')])
      for (const name of await readdir(folder).catch((): string[] => []))
        if (/^[0-9a-f]{64}\.json$/.test(name))
          kept.set(name, await readFile(path.join(folder, name), 'utf8'));
    expect(texts).toHaveLength(5);
    expect([...kept.values()].sort()).toEqual(texts);
    expect((await b.saves.head(GAME_ID))?.label).toBe('Compteur 5');
    expect((await a.saves.backups(GAME_ID)).length).toBe(4);
    for (const machine of [a, b]) expect(machine.state().salon?.total?.sessions).toBe(1);
  });

  it('les quatre précédentes: chacune se reprend, et arrive entière chez l’autre', async () => {
    const texts = Object.values(frozen.Camille.fichiers as Files).map(({ texte }) => texte);
    for (const count of [1, 2, 3, 4]) {
      const { net, a, b } = await both();
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
      const label = `Compteur ${String(count)}`;
      const head = await a.saves.head(GAME_ID);
      const file = texts.find((text) => text.startsWith(`{"count":${String(count)},`)) ?? '';
      const id = createHash('sha256').update(file).digest('hex');
      await a.platform.handleIntent('salon:restore-save', { id });
      await eventually(net, label, async () => (await b.saves.head(GAME_ID))?.sha256 === id);
      for (const machine of [a, b]) {
        const read = await machine.saves.read(GAME_ID);
        expect(new TextDecoder().decode(read?.data), machine.name).toBe(file);
        // Celle que l'on quitte reste proposée des deux côtés.
        await eventually(net, 'laissée', async () =>
          (await machine.saves.backups(GAME_ID)).some((copy) => copy.sha256 === head?.sha256),
        );
      }
      for (const machine of [a, b]) await shutdown(net, machine);
      running = null;
    }
  });

  it('contrôle: sans son reseau.json, la fenêtre s’ouvre bien; l’essai sait la voir', async () => {
    const { net, a, b, asked } = await both((dir) => rm(path.join(dir, 'reseau.json')));
    await until(net, 'code', () => (a.state().pairing?.code ?? null) !== null);
    await settle(net, 1000);
    expect(asked).toContain('Camille');
    expect(b.state().peer.status).not.toBe('present');
  });
});
