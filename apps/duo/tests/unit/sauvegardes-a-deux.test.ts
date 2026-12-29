// C16, C17, C18 de l'audit du 28 décembre 2026, joués par deux plateformes complètes.
import { symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it } from 'vitest';
import type { SaveWrite } from '../../src/main/data/local-saves';
import type { InitMessage } from '../../src/main/game-host/bridge';
import { forBridge } from '../../src/main/game-host/game-host';
import {
  GAME_ID,
  backToSalon,
  bootMachine,
  closeSalon,
  eventually,
  gameEntry,
  openSalon,
  play,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'));
  running = { net, machines: [a, b] };
  await together(net, a, b);
  return { net, a, b };
}

describe('C16: la partie se retrouve quel que soit celui qui héberge', () => {
  it('A héberge et joue, B héberge et reprend, puis A de nouveau', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 7;
    await backToSalon(net, a, b);
    await closeSalon(net, a, b);

    await openSalon(net, b, a);
    await until(net, 'partie reçue', () => b.state().salon?.save?.label === 'Compteur 7');
    expect(b.state().salon).toMatchObject({
      role: 'host',
      saveChoice: 'continue',
      save: { label: 'Compteur 7' },
    });
    await play(net, b, a);
    expect(b.game.count).toBe(7);
    b.game.count = 12;
    await backToSalon(net, b, a);
    await closeSalon(net, b, a);

    await openSalon(net, a, b);
    await play(net, a, b);
    expect(a.game.count).toBe(12);
  });

  it('l’hôte ferme Duo en pleine partie: la dernière sauvegarde est déjà chez l’autre', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 33;
    await shutdown(net, a);
    // Reçue avant la fermeture de la liaison: seul le disque de l'autre reste à finir.
    await eventually(
      net,
      'dernière sauvegarde reçue',
      async () => (await b.saves.summary(GAME_ID))?.label === 'Compteur 33',
    );
  });

  it('deux parties différentes au départ: la plus avancée, l’autre récupérable, dit aux deux', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    const members = { members: [a.machineId, b.machineId] };
    const save = (label: string, count: number): SaveWrite => ({
      label,
      progress: null,
      dataSchema: 1,
      gameVersion: '1.0.0',
      data: new TextEncoder().encode(JSON.stringify({ count })),
    });
    for (const day of [1, 2, 3])
      await a.saves.write(GAME_ID, save(`A${String(day)}`, day), members);
    await b.saves.write(GAME_ID, save('B1', 100), members);
    await Promise.all([a.platform.refreshSaveSummaries(), b.platform.refreshSaveSummaries()]);
    await together(net, a, b);
    await openSalon(net, b, a);
    await until(net, 'comparées', () =>
      [a, b].every((machine) => (machine.state().salon?.saveNote ?? null) !== null),
    );
    for (const machine of [a, b])
      expect(machine.state().salon?.saveNote).toEqual({
        kind: 'conflict',
        kept: 'A3',
        keptAt: expect.any(Number) as unknown,
        other: 'B1',
        otherAt: expect.any(Number) as unknown,
      });
    await play(net, b, a);
    expect(b.game.count).toBe(3);
    expect((await b.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('B1');
  });
});

describe('C26: réglages gardés par le jeu, sur chaque machine', () => {
  it('l’invité et l’hôte retrouvent chacun les leurs à la partie suivante, Duo relancé', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(b.game.init?.storage).toEqual({});
    b.platform.gameEvents.storageWrite({ reglages: '{"volume":40}' });
    b.platform.gameEvents.storageWrite({ reglages: '{"volume":10}' });
    a.platform.gameEvents.storageWrite({ qualite: 'basse' });
    await backToSalon(net, a, b);
    await shutdown(net, b);
    const again = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, again] };
    await together(net, a, again);
    await a.platform.handleIntent('end:dismiss', null);
    await until(net, 'invitation', () => again.state().invitation !== null);
    await again.platform.handleIntent('salon:join', null);
    await until(net, 'invité au salon', () => a.state().salon?.peerSeat === 'joined');
    await play(net, a, again);
    expect(again.game.init?.storage).toEqual({ reglages: '{"volume":10}' });
    expect(a.game.init?.storage).toEqual({ qualite: 'basse' });
  });

  it('un jeu plus ancien reçoit `init` sans ce champ, que son schéma refuserait', () => {
    const init = { type: 'init', storage: { a: '1' } } as unknown as InitMessage;
    expect(forBridge(init, '1.3')).toHaveProperty('storage');
    for (const bridge of ['1.0', '1.1', '1.2'])
      expect(forBridge(init, bridge)).not.toHaveProperty('storage');
  });
});

describe('C17: une partie neuve ne détruit pas l’ancienne', () => {
  it('l’ancienne partie reste proposée au salon après des dizaines d’écritures', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    await a.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    expect(a.game.count).toBe(0);
    for (let count = 1; count <= 12; count += 1) {
      a.game.count = count;
      await a.game.save('auto');
    }
    await backToSalon(net, a, b);
    const kept = a.state().salon?.setAside ?? [];
    expect(kept.map((item) => item.label)).toContain('Compteur 40');

    // Et elle se reprend: la partie neuve est mise de côté à son tour, chez les deux.
    const copy = a.state().salon?.setAside.find((item) => item.label === 'Compteur 40');
    expect(copy?.reason).toBe('replaced');
    await a.platform.handleIntent('end:dismiss', null);
    expect(await a.platform.handleIntent('salon:restore-save', { id: copy?.id ?? '' })).toEqual({
      ok: true,
    });
    await until(net, 'copie chez l’autre', () => a.state().salon?.peerCopy === 'up-to-date');
    expect(a.state().salon).toMatchObject({
      saveChoice: 'continue',
      save: { label: 'Compteur 40' },
    });
    await play(net, a, b);
    expect(a.game.count).toBe(40);
    await eventually(
      net,
      'partie reprise chez l’autre',
      async () => (await b.saves.summary(GAME_ID))?.label === 'Compteur 40',
    );
    // Les copies mises de côté se recopient sans presser, après la partie elle-même.
    await eventually(net, 'copie mise de côté chez l’autre', async () =>
      (await b.saves.backups(GAME_ID)).some((item) => item.label === 'Compteur 12'),
    );
  });

  it('sauvegarde que le jeu refuse: retour au salon, rien d’écrit, le choix revient à l’hôte', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 5;
    await backToSalon(net, a, b);
    await a.platform.handleIntent('end:dismiss', null);
    const before = await a.saves.head(GAME_ID);
    a.game.refuses = 'Format inconnu.';
    await a.platform.handleIntent('salon:ready', { ready: true });
    await b.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'refus dit', () => a.state().notice !== null);
    expect(a.state().notice).toMatchObject({ kind: 'save-refused', message: 'Format inconnu.' });
    await until(net, 'invité revenu', () => b.state().match === null);
    expect(a.state().salon).toMatchObject({
      saveChoice: 'continue',
      save: { label: 'Compteur 5' },
    });
    expect(await a.saves.head(GAME_ID)).toEqual(before);
  });

  it('partie d’une version plus récente du jeu: ni lancée ni remplacée sans choix (M-34)', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, {
      label: 'Du futur',
      progress: null,
      dataSchema: 9,
      gameVersion: '9.0.0',
      data: new TextEncoder().encode('{"count":1}'),
    });
    await a.platform.refreshSaveSummaries();
    await openSalon(net, a, b);
    expect(a.state().salon?.saveNote).toEqual({ kind: 'newer', version: '9.0.0' });
    expect((await a.platform.handleIntent('salon:ready', { ready: true })).ok).toBe(false);
  });

  it('dernière sauvegarde abîmée partout: la version précédente est reprise, et c’est dit', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 1;
    await a.game.save('auto');
    a.game.count = 2;
    await backToSalon(net, a, b);
    await closeSalon(net, a, b);
    const sha = (await a.saves.head(GAME_ID))?.sha256 ?? '';
    await eventually(net, 'copie reçue', async () => (await b.saves.head(GAME_ID))?.sha256 === sha);
    for (const machine of [a, b]) {
      const file = path.join(machine.dir, 'sauvegardes-locales', GAME_ID, '1', `${sha}.json`);
      await writeFile(file, '{');
      await machine.platform.refreshSaveSummaries();
    }
    await openSalon(net, a, b);
    expect(a.state().salon).toMatchObject({
      save: { label: 'Compteur 1' },
      saveNote: { kind: 'fallback', label: 'Compteur 1' },
    });
    await play(net, a, b);
    expect(a.game.count).toBe(1);
  });
});

describe('C18: un échec d’écriture se voit et ne s’annonce jamais réussi', () => {
  it('écriture de sortie en échec après une sauvegarde réussie: l’écran de fin ne ment pas', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 3;
    expect(await a.game.save('auto')).toBe('ok');
    a.saves.write = () => Promise.reject(Object.assign(new Error('plein'), { code: 'ENOSPC' }));
    a.game.count = 9;
    await backToSalon(net, a, b);
    const end = a.state().end;
    expect(end).not.toBeNull();
    expect(JSON.stringify(end)).not.toContain('"saved":true');
    expect(JSON.stringify(end)).toContain('disk-full');
  });

  it('échec en pleine partie: bandeau et rappel, puis effacé quand l’écriture remarche', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    await a.game.save('auto');
    // Vraie erreur ENOSPC du système: le fichier temporaire de la tête mène à /dev/full.
    const trap = path.join(a.dir, 'sauvegardes-locales', GAME_ID, '1', 'head.json.tmp');
    await symlink('/dev/full', trap);
    a.game.count = 4;
    expect(await a.game.save('auto')).toBe('write-error');
    expect(a.state().match).toMatchObject({
      saveBand: 'failed',
      saveTrouble: { what: 'save', cause: 'disk-full' },
    });
    expect(a.state().match?.saveTrouble?.lastSavedAt).toEqual(expect.any(Number));
    expect((await a.saves.summary(GAME_ID))?.label).toBe('Compteur 0');
    a.game.count = 5;
    expect(await a.game.save('auto')).toBe('ok');
    expect(a.state().match).toMatchObject({ saveBand: 'recovered', saveTrouble: null });
    await backToSalon(net, a, b);
    expect(a.state().end).toMatchObject({ saved: true, saveTrouble: null });
  });

  it('sauvegarde trop grosse, ou jeu qui ne répond pas à la sortie: jamais « enregistrée »', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(await a.game.save('auto')).toBe('ok');
    expect(await a.game.save('auto', 'x'.repeat(5_000_000))).toBe('too-large');
    expect(a.state().match?.saveTrouble?.cause).toBe('too-large');
    a.game.exitSave = false;
    await backToSalon(net, a, b);
    expect(a.state().end?.saved).toBe(false);
    expect(a.state().end?.lastSavedAt).toEqual(expect.any(Number));
  });
});

describe('cas limites de la relecture du 28 décembre 2026', () => {
  const save = (count: number, filler = ''): SaveWrite => ({
    label: `Compteur ${String(count)}`,
    progress: null,
    dataSchema: 1,
    gameVersion: '1.0.0',
    data: new TextEncoder().encode(JSON.stringify({ count, filler })),
  });

  it('partie plus avancée encore en route au départ: elle est attendue, puis jouée', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(4), members);
    await a.platform.refreshSaveSummaries();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const store = a.saves.storeRevision.bind(a.saves);
    a.saves.storeRevision = async (...args) => {
      await gate;
      await store(...args);
    };
    await openSalon(net, a, b);
    // La même partie, que l'autre a continuée.
    for (const count of [4, 5, 6, 10]) await b.saves.write(GAME_ID, save(count), members);
    const head = await b.saves.head(GAME_ID);
    if (head === null) throw new Error('tête absente');
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await b.platform.handleIntent('salon:ready', { ready: true });
    await a.platform.handleIntent('salon:ready', { ready: true });
    // La tête de l'autre arrive pendant le compte à rebours, sa révision traîne.
    b.liaison.sendSave({ k: 'head', game: GAME_ID, head });
    await until(net, 'chargement', () => a.state().match !== null);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(a.game.init).toBeNull();
    release();
    await until(net, 'partie commencée', () => a.state().match?.phase === 'playing');
    expect(a.game.count).toBe(10);
  });

  it('une tête reçue pendant la partie ne change pas la partie de l’hôte, même sans sauvegarde', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await openSalon(net, a, b);
    await play(net, a, b);
    await b.saves.write(GAME_ID, save(10), members);
    const head = await b.saves.head(GAME_ID);
    if (head === null) throw new Error('tête absente');
    b.liaison.sendSave({ k: 'head', game: GAME_ID, head });
    for (let round = 0; round < 5; round += 1) {
      await settle(net, 100);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    expect(await a.saves.head(GAME_ID)).toBeNull();
    for (let round = 1; round <= 6; round += 1) {
      a.game.count = round;
      await a.game.save('auto');
    }
    await backToSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.peerCopy === 'up-to-date');
    await settle(net, 500);
    for (const machine of [a, b]) {
      await eventually(
        net,
        'partie jouée gardée, l’autre mise de côté',
        async () =>
          (await machine.saves.summary(GAME_ID))?.label === 'Compteur 6' &&
          (await machine.saves.backups(GAME_ID)).some((copy) => copy.label === 'Compteur 10'),
      );
    }
  });

  it('jeu installé pendant que les deux se voient: sa sauvegarde arrive', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: { games: [] } });
    running = { net, machines: [a, b] };
    await a.saves.write(GAME_ID, save(20), { members: [a.machineId, b.machineId] });
    await together(net, a, b);
    await b.platform.setGames([gameEntry()]);
    await b.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'partie reçue', () => b.state().salon?.save?.label === 'Compteur 20');
  });

  it('copie de l’invité en échec: le rappel s’efface à la copie suivante réussie', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    const store = b.saves.storeRevision.bind(b.saves);
    b.saves.storeRevision = () =>
      Promise.reject(Object.assign(new Error('plein'), { code: 'ENOSPC' }));
    a.game.count = 1;
    await a.game.save('auto');
    await until(net, 'échec dit', () => b.state().match?.saveTrouble?.what === 'copy');
    b.saves.storeRevision = store;
    a.game.count = 2;
    await a.game.save('auto');
    await until(net, 'rappel effacé', () => b.state().match?.saveTrouble === null);
    expect(b.state().match?.saveBand).toBe('recovered');
  });

  it('partie d’un autre duo continuée avec quelqu’un d’autre: elle est mise de côté', async () => {
    const { net, a, b } = await pair();
    const other = '9c9c9c9c-0000-4000-8000-000000000003';
    await a.saves.write(GAME_ID, save(50), { members: [a.machineId, other] });
    await a.platform.refreshSaveSummaries();
    await openSalon(net, a, b);
    // Rien ne part chez l'autre: Duo ne promet aucune copie.
    expect(a.state().salon?.peerCopy).toBeNull();
    await play(net, a, b);
    for (let round = 1; round <= 6; round += 1) {
      a.game.count = round;
      await a.game.save('auto');
    }
    const copies = await a.saves.backups(GAME_ID);
    expect(copies.find((copy) => copy.label === 'Compteur 50')?.reason).toBe('replaced');
  });

  it('écritures simultanées au début d’une partie neuve: l’ancienne garde sa place', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    await a.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    const writes: Promise<string>[] = [];
    for (let round = 1; round <= 8; round += 1) {
      a.game.count = round;
      writes.push(a.game.save('auto'));
    }
    await Promise.all(writes);
    const labels = (await a.saves.backups(GAME_ID)).map((copy) => copy.label);
    expect(labels).toContain('Compteur 40');
  });

  it('fermer Duo n’attend pas une sauvegarde dépassée depuis', async () => {
    const { net, a, b } = await pair();
    for (const [host, guest, count] of [
      [a, b, 1],
      [b, a, 2],
    ] as const) {
      await openSalon(net, host, guest);
      await until(net, 'comparées', () => host.state().salon?.saveSyncing === false);
      await play(net, host, guest);
      host.game.count = count;
      await backToSalon(net, host, guest);
      await closeSalon(net, host, guest);
    }
    await settle(net, 500);
    const start = Date.now();
    await shutdown(net, a);
    expect(Date.now() - start).toBeLessThan(1500);
  });
});
