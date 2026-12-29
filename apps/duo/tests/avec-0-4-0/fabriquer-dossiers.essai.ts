// Fabrique les dossiers de ../unit/donnees/dossiers-0-4-0.json avec le vrai code de la 0.4.0:
// première rencontre des deux ordinateurs, puis cinq sauvegardes et une séance. Prénoms inventés.
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { expect, it } from 'vitest';
import type { Journal } from '../../src/main/journal';
import { GAME_ID, tempDir, until } from '../unit/aides-plateforme';
import frozen from '../unit/donnees/dossiers-0-4-0.json';
import * as old from './ancien';

type Files = Record<string, { modifie: string; texte: string }>;

const ORIGIN =
  "Dossiers de données écrits par le code de Duo 0.4.0 (étiquette v0.4.0): première rencontre des deux ordinateurs, puis cinq sauvegardes chez Camille. Prénoms et identifiants inventés pour l'essai.";
const PLAYERS = [
  { name: 'Camille', address: '192.168.1.10', color: 'orb', role: 'host' },
  { name: 'Sacha', address: '192.168.1.20', color: 'crescent', role: 'guest' },
] as const;

interface Made {
  readonly name: string;
  readonly dir: string;
  readonly role: 'host' | 'guest';
  readonly machineId: string;
  readonly seen: { peer: boolean };
}

const journal: Journal = { write: () => undefined, flush: () => Promise.resolve() };
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function dump(dir: string): Promise<Files> {
  const found: Files = {};
  for (const entry of (await readdir(dir, { recursive: true })).sort()) {
    const file = path.join(dir, entry);
    const about = await stat(file);
    if (about.isFile())
      found[entry.split(path.sep).join('/')] = {
        modifie: about.mtime.toISOString(),
        texte: await readFile(file, 'utf8'),
      };
  }
  return found;
}

/**
 * Noms de fichiers et champs, sans ce qui change à chaque fabrication: empreintes, dates, clés, et
 * l'adresse que retient seul celui des deux qui a appelé (tiré au sort par les identifiants).
 */
function shape(files: Files): string[] {
  const fields = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(fields)
      : typeof value === 'object' && value !== null
        ? Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
              key,
              key === 'addresses' ? 'liste' : fields(item),
            ]),
          )
        : typeof value;
  return Object.entries(files)
    .map(([name, { texte }]) => {
      const plain = name.replace(/[0-9a-f]{64}/, 'empreinte').replace(/\d{8}T\d{6}Z/, 'date');
      return `${plain} ${JSON.stringify(fields(JSON.parse(texte)))}`;
    })
    .sort();
}

it('fabrique des dossiers de la même forme que ceux qui sont figés', async () => {
  const net = new SimNetwork({ seed: 10 });
  const machines: Made[] = [];
  for (const { name, address, color, role } of PLAYERS) {
    const dir = await tempDir(name);
    const store = new old.MachineStore(dir);
    const loaded = await store.load();
    if ('kind' in loaded) throw new Error('dossier neuf attendu');
    const profile = { pseudo: name, color };
    await store.saveProfile(profile);
    await store.saveSettings({ ...loaded.settings, networkAccepted: true, setupDone: true });
    const liaison = new old.NetworkLiaison({
      journal,
      network: { peers: [], allowLoopback: false },
      storePath: path.join(dir, 'reseau.json'),
      computerName: name,
      driver: net.addHost(address),
      displayNow: () => net.clock.now(),
    });
    const seen = { peer: false };
    liaison.subscribe((event) => {
      if (event.type === 'peer') seen.peer = event.peer !== null;
    });
    await liaison.start({ machineId: loaded.machineId, appVersion: old.OLD_VERSION, profile });
    machines.push({ name, dir, role, machineId: loaded.machineId, seen });
  }
  await until(net, 'reliés', () => machines.every((machine) => machine.seen.peer));
  const [host] = machines;
  if (host === undefined) throw new Error('hôte attendu');
  const saves = new old.LocalSaves(host.dir);
  for (let count = 1; count <= 5; count += 1) {
    const joueurs = machines.map((machine) => machine.machineId);
    await saves.write(GAME_ID, {
      label: `Compteur ${String(count)}`,
      progress: count / 10,
      dataSchema: 7,
      gameVersion: '1.0.0',
      data: new TextEncoder().encode(JSON.stringify({ count, joueurs })),
    });
    // Des dates de fichiers distinctes, comme en vrai.
    await pause(60);
  }
  for (const { dir, role } of machines)
    await new old.LocalHistory(dir).record({
      schema: 1,
      matchId: 'soiree-1',
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      play: 'session',
      role,
      endedAt: new Date().toISOString(),
      durationMs: 3_600_000,
      reason: 'stopped',
      outcome: null,
      progress: 0.5,
      stats: [],
    });
  // La liaison écrit `reseau.json` sans que l'on puisse l'attendre.
  await pause(300);
  const made: Record<string, { machineId: string; fichiers: Files }> = {};
  for (const { name, dir, machineId } of machines)
    made[name] = { machineId, fichiers: await dump(dir) };
  for (const { name } of PLAYERS)
    expect(shape(made[name]?.fichiers ?? {}), name).toEqual(shape(frozen[name].fichiers as Files));
  const target = process.env.DUO_DOSSIERS ?? '';
  if (target !== '')
    await writeFile(target, `${JSON.stringify({ origine: ORIGIN, ...made }, null, 2)}\n`);
});
