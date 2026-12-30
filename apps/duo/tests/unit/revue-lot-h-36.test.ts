// Trente-cinquième tranche du lot H (GF01): retenu par un autre programme n'est pas abîmé.
import type * as Fs from 'node:fs/promises';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { gameToastText, toastText } from '../../src/renderer/textes';
import type { GameLibrary } from '../../src/main/games/library';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import { bootMachine, shutdown, tempDir, together, until, type Machine } from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Fichiers tenus par un autre programme, par fin de chemin. */
const held = new Set<string>();
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    stat: (async (file: string) => {
      if ([...held].some((name) => file.endsWith(name)))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return real.stat(file);
    }) as typeof real.stat,
  };
});

let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  held.clear();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

interface Evening {
  readonly net: SimNetwork;
  readonly a: Machine;
  readonly b: Machine;
  readonly shelf: Shelf;
}

/** Camille héberge la 1.1.0; Sacha a la 1.0.0, une vraie bibliothèque, et choisit la 1.1.0 au besoin. */
async function evening(
  online: Partial<Shelf['online']>,
  onEvent: (event: string) => void = () => undefined,
): Promise<Evening> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      offeredVersion: (id) => library?.offeredVersion(id),
      settlingVersion: (id) => library?.settlingVersion(id) ?? null,
      installFromFile: () =>
        library?.importFile(packages.archive('1.1.0')) ?? Promise.resolve(null),
      updates: {
        checkIfStale: () => undefined,
        retry: () => library?.retry(),
        playAnyway: (id) => library?.updater?.playAnyway(id),
      },
    },
  });
  running = { net, machines: [a, b] };
  const host = await makeLibrary({ packages, host: () => a.platform });
  const shelf = await makeLibrary({ packages, host: () => b.platform, online, onEvent });
  ({ library } = shelf);
  libraries.push(host.library, library);
  await host.library.importFile(packages.archive('1.1.0'));
  await library.importFile(packages.archive('1.0.0'));
  library.start();
  await together(net, a, b);
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await join({ net, b });
  await until(net, 'écart', () => gap(b)?.kind === 'self-older');
  return { net, a, b, shelf };
}
const gap = (machine: Machine) => machine.state().salon?.versionGap ?? null;
async function join({ net, b }: Pick<Evening, 'net' | 'b'>): Promise<void> {
  await until(net, 'invitation', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => b.state().salon !== null);
}

const kinds = (machine: Machine): string[] => machine.state().toasts.map(({ kind }) => kind);
/** Sacha met à jour au salon; un antivirus retient, ou vide, la version posée. */
async function installed(act: (file: string) => Promise<void> | void): Promise<Evening> {
  let file = '';
  let examined = false;
  const all = await evening({}, (event) => {
    // L'antivirus examine ce fichier une fois, à sa première pose.
    if (event === 'game-installed' && !examined) {
      examined = true;
      void act(file);
    }
  });
  file = path.join(all.shelf.dir, '1.1.0', 'jeu.js');
  await all.b.platform.handleIntent('update:retry', null);
  return all;
}

describe('un fichier retenu ne se dit plus abîmé', () => {
  it('chez celui qui joue, en face, sur la carte, puis au retour', async () => {
    const { net, a, b } = await installed(() => {
      held.add(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    });
    const seen = new Set<string>();
    await until(net, 'fermé', () => b.state().salon === null);
    expect(b.state().notice).toMatchObject({ kind: 'game-broken', held: true });
    expect(b.state().brokenGames?.[0]).toMatchObject({ held: true });
    expect(b.state().blockedInvitation).toMatchObject({ held: true });
    await until(net, 'dit en face', () => kinds(a).includes('left-held'));
    expect(kinds(a)).not.toContain('left-broken');
    await until(net, 'dit ici', () => {
      for (const kind of kinds(b)) seen.add(kind);
      return seen.has('game-held');
    });
    held.clear();
    await until(net, 'débloqué', () => {
      for (const kind of kinds(b)) seen.add(kind);
      return seen.has('game-released-join');
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (const kind of kinds(b)) seen.add(kind);
    // Une seule nouvelle, et aucune ne parle d'un jeu abîmé.
    expect([...seen]).toEqual(['game-held', 'game-released-join']);
    expect(b.state().games.find(({ id }) => id === REAL_ID)?.version).toBe('1.1.0');
  });

  it('un fichier vraiment abîmé se dit toujours abîmé', async () => {
    const { net, a, b, shelf } = await evening({ version: '1.0.0' });
    await writeFile(path.join(shelf.dir, '1.0.0', 'jeu.js'), '');
    shelf.library.recheck();
    await until(net, 'fermé', () => b.state().salon === null);
    expect(b.state().notice).toEqual({ kind: 'game-broken', gameName: 'Essai du pont' });
    await until(net, 'dit en face', () => kinds(a).includes('left-broken'));
    await until(net, 'réparé', () => kinds(b).includes('game-repaired'));
    expect(kinds(b)).not.toContain('game-released-join');
  });
});

describe('les phrases', () => {
  const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
  for (const [text, expected] of [
    [
      toastText('left-held', 'Sacha'),
      "Un autre programme retient le jeu sur l'ordinateur de Sacha : Sacha a quitté le salon, le temps que cela se débloque.",
    ],
    [
      toastText('closed-held', 'Élise'),
      "Un autre programme retient le jeu sur l'ordinateur d'Élise : le salon s'est fermé, le temps que cela se débloque.",
    ],
    [
      gameToastText('game-held', 'Midi', ''),
      "Un autre programme retient les fichiers de Midi, souvent l'antivirus. Duo réessaie tout seul. Tes sauvegardes ne sont pas touchées.",
    ],
    [
      gameToastText('game-newer-held', 'Midi', '1.0.0'),
      "Un autre programme retient la version plus récente de Midi sur cet ordinateur, souvent l'antivirus. Duo réessaie tout seul. Tes sauvegardes ne sont pas touchées. En attendant, tu joues à la version 1.0.0.",
    ],
    [gameToastText('game-released', 'Midi', ''), "C'est débloqué : Midi est de nouveau prêt."],
    [
      gameToastText('game-released-join', 'Midi', ''),
      "C'est débloqué : Midi est de nouveau prêt. Tu peux rejoindre le salon.",
    ],
  ] as const)
    it(expected, () => {
      expect(plain(text)).toBe(expected);
    });
});
