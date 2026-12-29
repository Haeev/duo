// Septième tranche du lot H: constats HA, HB et HC de la relecture du 29 décembre 2026, 1 h 45.
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import { MachineStore } from '../../src/main/data/store';
import { HEAD_LIMITS } from '../../src/main/data/save-head';
import type { LiaisonEvent } from '../../src/main/liaison/liaison';
import type { PlatformDeps } from '../../src/main/platform';
import { saveTroubleText, t, toastText, when } from '../../src/renderer/textes';
import type { Toast } from '../../src/shared/state';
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
const labels = async (saves: LocalSaves): Promise<string[]> =>
  (await saves.backups(GAME_ID)).map((copy) => copy.label ?? '');
const current = async (machine: Machine): Promise<string | undefined> =>
  (await machine.saves.summary(GAME_ID))?.label;
const refresh = async (...machines: Machine[]): Promise<void> => {
  for (const machine of machines) await machine.platform.refreshSaveSummaries();
};
const toasts = (machine: Machine, wanted: string): Toast[] =>
  machine.state().toasts.filter((toast) => toast.kind === wanted);
const hiccup = (machine: Machine): void => {
  (machine.platform as unknown as { onLiaison(event: LiaisonEvent): void }).onLiaison({
    type: 'connected',
  });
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

describe('HA01: la tête n’a pas pu s’écrire un soir', () => {
  it('le lendemain, une écriture ne supprime pas les sauvegardes retrouvées', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    const held = holdHead();
    for (const count of [40, 41])
      await expect(saves.write(GAME_ID, save(count), BOTH)).rejects.toThrow();
    held.release();
    const again = new LocalSaves(dir);
    expect(await again.status(GAME_ID)).toMatchObject({
      kind: 'ok',
      summary: { label: 'Compteur 1' },
      newer: { label: 'Compteur 41' },
    });
    for (const count of [2, 3, 4, 5, 6]) await again.write(GAME_ID, save(count), BOTH);
    expect(await labels(again)).toEqual(expect.arrayContaining(['Compteur 40', 'Compteur 41']));
    expect((await again.status(GAME_ID)).kind).toBe('ok');
    // Le ménage ordinaire, lui, continue: une précédente évincée s'efface.
    expect(await labels(again)).not.toContain('Compteur 1');
    expect(await again.status(GAME_ID)).toMatchObject({ newer: null });
  });

  it('au salon, l’hôte le lit avant « Continuer », et peut la reprendre', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(1), members);
    const held = holdHead();
    await expect(a.saves.write(GAME_ID, save(41), members)).rejects.toThrow();
    held.release();
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'found');
    const note = a.state().salon?.saveNote;
    expect(note).toMatchObject({ label: 'Compteur 41', current: 'Compteur 1' });
    if (note?.kind !== 'found') throw new Error('note absente');
    await a.platform.handleIntent('salon:restore-save', { id: note.id });
    await play(net, a, b);
    expect(a.game.count).toBe(41);
  });
});

describe('HZ06, HZ01, HA06, HA07: fiches, places et marques', () => {
  it('copie jamais courante ici: elle a sa fiche, et survit à la perte des têtes', async () => {
    const [mac, dir] = [new LocalSaves(await tempDir('A')), await tempDir('B')];
    const pc = new LocalSaves(dir);
    const other = await mac.write(GAME_ID, save(9), BOTH);
    const mine = await pc.write(GAME_ID, save(1), BOTH);
    await pc.storeRevision(GAME_ID, other.sha256, save(9).data);
    await pc.updateHead(GAME_ID, () => ({
      ...mine,
      backups: [
        {
          sha256: other.sha256,
          reason: 'conflict',
          at: 2,
          revision: 1,
          label: other.label,
          progress: null,
          dataSchema: 7,
          gameVersion: '1.0.0',
          size: other.size,
          writtenAt: other.writtenAt,
          members: BOTH.members,
        },
      ],
    }));
    for (const name of ['head.json', 'head.json.bak'])
      await writeFile(path.join(slot(dir), name), '{');
    expect(await labels(pc)).toContain('Compteur 9');
  });

  it('un fichier de sauvegarde sans tête ni fiche: « illisible », jamais « aucune partie »', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    const { rm } = await import('node:fs/promises');
    for (const name of ['head.json', 'head.json.bak', 'fiches'])
      await rm(path.join(slot(dir), name), { recursive: true, force: true });
    expect((await saves.status(GAME_ID)).kind).toBe('unreadable');
  });

  it('quarante sauvegardes sous un fichier tenu: l’ancienne partie reste dans la liste', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(60), BOTH);
    for (let game = 0; game <= HEAD_LIMITS.setAside; game += 1)
      await saves.write(GAME_ID, save(game), { ...BOTH, replaces: 'replaced' });
    const head = await saves.head(GAME_ID);
    if (head === null) throw new Error('tête absente');
    // Comme après un rangement resté en échec: la tête garde sa marque, plus aucun ménage.
    const file = path.join(slot(dir), 'head.json');
    const { readFile } = await import('node:fs/promises');
    for (let count = 100; count < 140; count += 1) {
      const stored = JSON.parse(await readFile(file, 'utf8')) as object;
      await writeFile(file, JSON.stringify({ ...stored, keepUncited: true }));
      await saves.write(GAME_ID, save(count), BOTH);
    }
    const listed = await labels(saves);
    expect(listed).toContain('Compteur 60');
    expect(listed.length).toBeLessThan(25);
  });

  it('reprendre une copie garde « jouée sans l’autre », et n’avale pas une courante abîmée', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const over = new Date();
    await saves.write(GAME_ID, save(1), { ...BOTH, over, unsure: true });
    const last = await saves.write(GAME_ID, save(2), { ...BOTH, over, unsure: true });
    await writeFile(path.join(slot(dir), `${last.sha256}.json`), 'abîmée');
    const [copy] = await saves.backups(GAME_ID);
    const restored = await saves.restore(GAME_ID, copy?.sha256 ?? '');
    expect(restored).toMatchObject({ over: last.over, unsure: true });
    expect(restored?.ancestors).not.toContain(last.sha256);
  });

  it('sa sauvegarde abîmée chez l’invité: l’hôte lit la vraie cause, sans promesse', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    const last = await b.saves.write(GAME_ID, save(60), members);
    await refresh(b);
    await writeFile(path.join(slot(b.dir), `${last.sha256}.json`), 'abîmée');
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived');
    expect(a.state().salon?.saveNote).toMatchObject({ cause: 'damaged' });
  });

  it('rôles inversés le lendemain: l’abîmé héberge, l’exemplaire sain survit encore', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    const last = await b.saves.write(GAME_ID, save(60), members);
    await a.saves.storeRevision(GAME_ID, last.sha256, save(60).data);
    await a.saves.updateHead(GAME_ID, () => last);
    await writeFile(path.join(slot(a.dir), `${last.sha256}.json`), 'abîmée');
    await refresh(a, b);
    const read = b.saves.revision.bind(b.saves);
    b.saves.revision = () => Promise.reject(failure('EBUSY'));
    await together(net, a, b);
    // Premier soir: l'invité abîmé, l'hôte sain mais tenu: la partie saine se joue.
    await openSalon(net, b, a);
    await play(net, b, a);
    expect(b.game.count).toBe(60);
    b.saves.revision = read;
    b.game.count = 61;
    await backToSalon(net, b, a);
    await eventually(net, 'suivie', async () => (await current(a)) === 'Compteur 61');
    await closeSalon(net, b, a);
    // Le lendemain, l'autre héberge: rien n'est perdu.
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(a.game.count).toBe(61);
  });
});

/** Disque plein: les sauvegardes sont refusées. */
const full = (machine: Machine): void => {
  machine.saves.write = () => Promise.reject(failure('ENOSPC'));
};

describe('sauvegarde de sortie en échec: dite aux deux, et gardée tant qu’elle n’est pas lue', () => {
  it('HA02: le jeu de l’invité plante, la sortie échoue: les deux avis donnent l’heure', async () => {
    const { net, a, b } = await started();
    a.game.count = 3;
    await a.game.save('auto');
    full(a);
    b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    await until(net, 'dit aux deux', () =>
      [a, b].every((machine) => {
        const { notice } = machine.state();
        return notice?.kind === 'game-crashed' && notice.saveTrouble?.cause === 'disk-full';
      }),
    );
    for (const machine of [a, b])
      expect(machine.state().notice).toMatchObject({ lastSavedAt: expect.any(Number) as unknown });
  });

  it('HB02, HC01: écran de fin fermé avant la réponse: une fenêtre le dit aux deux', async () => {
    const { net, a, b } = await started({
      timings: { writeGuardMs: 300, closingWritesMs: 400, closingTotalMs: 1500 },
    });
    a.game.count = 3;
    await a.game.save('auto');
    const release = jam(a);
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null && b.state().end !== null);
    expect([a.state().end?.fate, b.state().end?.fate]).toEqual(['pending', 'pending']);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await until(net, 'dit aux deux', () =>
      [a, b].every((machine) => machine.state().notice?.kind === 'unsaved-end'),
    );
    expect(a.state().notice).toMatchObject({ where: 'here', cause: 'stuck' });
    expect(b.state().notice).toMatchObject({ where: 'there', cause: 'stuck' });
    release();
  });

  it('HA05: soirée neuve où rien n’a été enregistré: dit aux deux', async () => {
    const { net, a, b } = await started();
    a.game.exitSave = false;
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'connu', () =>
      [a, b].every((machine) => machine.state().end?.fate === 'lost'),
    );
    for (const machine of [a, b])
      expect(machine.state().end).toMatchObject({
        saved: false,
        lastSavedAt: null,
      });
  });

  for (const leaver of ['l’hôte', 'l’invité'] as const)
    it(`HA03: ${leaver} quitte Duo, la sortie échoue: dit au lancement suivant, une fois`, async () => {
      const { net, a, b } = await started();
      a.game.count = 3;
      await a.game.save('auto');
      full(a);
      const quitter = leaver === 'l’hôte' ? a : b;
      await shutdown(net, quitter);
      const again = await bootMachine(net, quitter === a ? 'Camille' : 'Sacha', quitter.dir);
      running = { net, machines: [quitter === a ? b : a, again] };
      await until(net, 'dit', () => again.state().notice?.kind === 'unsaved-end');
      expect(again.state().notice).toMatchObject({
        cause: 'disk-full',
        lastSavedAt: expect.any(Number) as unknown,
      });
      await again.platform.handleIntent('notice:dismiss', null);
      await settle(net, 200);
      await shutdown(net, again);
      const third = await bootMachine(net, quitter === a ? 'Camille' : 'Sacha', quitter.dir);
      running.machines[1] = third;
      expect(third.state().notice).toBeNull();
    });

  it('tout s’est bien passé: aucun avis au lancement suivant', async () => {
    const { net, a } = await started();
    a.game.count = 3;
    await shutdown(net, a);
    const again = await bootMachine(net, 'Camille', a.dir);
    if (running !== null) running.machines[0] = again;
    expect(again.state().notice).toBeNull();
  });
});

describe('HA04, HC03, HC06: disque muet ou lent', () => {
  it('emplacement bloqué: le lancement revient au salon, qui garde le départ', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200, closingTotalMs: 1500 } });
    await together(net, a, b);
    await a.saves.write(GAME_ID, save(1), { members: [a.machineId, b.machineId] });
    await refresh(a);
    await openSalon(net, a, b);
    await until(net, 'prêt', () => a.state().salon?.saveSyncing === false);
    const release = jam(a);
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'retour', () => a.state().notice !== null && b.state().match === null);
    expect(a.state().notice).toMatchObject({ kind: 'save-not-received', cause: 'stuck' });
    expect(kind(a)).toBe('stuck');
    expect((await a.platform.handleIntent('salon:ready', { ready: true })).ok).toBe(false);
    release();
    await until(net, 'débloqué', () => kind(a) !== 'stuck');
  });

  it('disque lent mais vivant: une seule alerte dans la soirée', async () => {
    const { net, a, b } = await started({ timings: { writeGuardMs: 100 } });
    const write = a.saves.write.bind(a.saves);
    a.saves.write = async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return write(...args);
    };
    const bands: string[] = [];
    const watch = setInterval(() => {
      const band = a.state().match?.saveBand ?? null;
      if (band !== null && bands.at(-1) !== band) bands.push(band);
    }, 10);
    for (const count of [1, 2, 3, 4]) {
      a.game.count = count;
      await a.game.save('auto');
      await eventually(
        net,
        'écrite',
        async () => (await current(a)) === `Compteur ${String(count)}`,
      );
      await settle(net, 50);
    }
    clearInterval(watch);
    expect(bands).toEqual(['failed', 'recovered']);
    expect(b.state().match?.saveTrouble).toBeNull();
  });

  it('reprise que le disque retarde: « encore en route », départ gardé, puis dite', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 150 } });
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    const { wait, open } = gate();
    const restore = a.saves.restore.bind(a.saves);
    a.saves.restore = async (...args) => {
      await wait;
      return restore(...args);
    };
    const [copy] = await a.saves.backups(GAME_ID);
    expect(await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' })).toEqual(
      { ok: false, error: 'en route' },
    );
    expect(kind(a)).toBe('stuck');
    open();
    await until(net, 'dite à l’hôte', () => toasts(a, 'save-changed').length === 1);
    expect(kind(a)).not.toBe('stuck');
  });
});

describe('HB03 à HB08: « C’est parti » vaut pour une partie connue', () => {
  it('« Nouvelle partie » choisie avant l’invité: l’invitation le dit, rejoindre n’engage pas', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await refresh(a);
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await a.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'invitation', () => b.state().invitation?.saveChoice === 'new');
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
    await settle(net, 300);
    expect(b.state().salon).toMatchObject({ selfReady: false, countdownEndsAt: null });
  });

  it('salon sans choix particulier: rejoindre vaut toujours « C’est parti »', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    expect(b.state().salon?.selfReady).toBe(true);
  });

  it('« Jouer sans elle » avant l’invité, puis salon fermé: l’accord ne survit pas', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await refresh(b);
    a.saves.storeRevision = () => Promise.reject(failure('EBUSY'));
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'dit', () => kind(a) === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await a.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'au salon', () => b.state().salon !== null);
    await until(net, 'dit à l’invité', () => kind(b) === 'undelivered');
    expect(b.state().salon).toMatchObject({ selfReady: false, saveNote: { without: true } });
    await a.platform.handleIntent('salon:close', null);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    expect(a.state().salon?.saveNote).toMatchObject({ accepted: false });
  });

  it('un « C’est parti » donné pour une autre partie ne compte pas', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await b.platform.handleIntent('salon:ready', { ready: false });
    await until(net, 'pas prêt', () => a.state().salon?.peerReady === false);
    // Les deux gestes se croisent sur le réseau.
    void b.platform.handleIntent('salon:ready', { ready: true });
    void a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await settle(net, 500);
    expect(a.state().salon?.peerReady).toBe(false);
    expect(b.state().salon?.selfReady).toBe(false);
  });

  it('partie changée par Duo pendant le décompte: dite aux deux, sans accuser l’hôte', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    const base = await a.saves.write(GAME_ID, save(1), members);
    await b.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
    await b.saves.updateHead(GAME_ID, () => base);
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'décompte', () => b.state().salon?.countdownEndsAt !== null);
    const head = await b.saves.write(GAME_ID, save(2), members);
    b.liaison.sendSave({ k: 'head', game: GAME_ID, head });
    const both = (): boolean =>
      [a, b].every((machine) => toasts(machine, 'save-changed').length === 1);
    // Le décompte est en temps simulé, l'écriture sur un vrai disque: elle garde de l'avance.
    for (let step = 0; step < 200 && !both(); step += 1) {
      net.clock.advance(5);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(both()).toBe(true);
    expect(toasts(b, 'asked-wait')).toEqual([]);
    expect(toasts(b, 'save-changed')[0]).toMatchObject({ save: 'Compteur 2' });
  });

  it('reprise terminée en retard: elle ne touche pas au salon d’un autre jeu', async () => {
    const other = gameEntry();
    const entry = {
      ...other,
      manifest: { ...other.manifest, id: 'autre-jeu', name: 'Autre jeu' },
    } as typeof other;
    const { net, a, b } = await pair({
      timings: { writeGuardMs: 100 },
      games: [gameEntry(), entry],
    });
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await refresh(a);
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    const { wait, open } = gate();
    const restore = a.saves.restore.bind(a.saves);
    a.saves.restore = async (...args) => {
      await wait;
      return restore(...args);
    };
    const [copy] = await a.saves.backups(GAME_ID);
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await a.platform.handleIntent('salon:close', null);
    await a.platform.handleIntent('salon:open', { gameId: 'autre-jeu' });
    open();
    await eventually(net, 'reprise', async () => (await current(a)) === 'Compteur 5');
    await settle(net, 200);
    expect(a.state().salon).toMatchObject({ saveChoice: 'new', save: null });
  });
});

describe('HB05, HC05, HE01: deux pannes, et un retour à la normale manqué', () => {
  it('copie en échec, puis hôte en échec: le bandeau revient, l’hôte passe devant', async () => {
    const { net, a, b } = await started();
    b.saves.storeRevision = () => Promise.reject(failure('ENOSPC'));
    a.game.count = 1;
    await a.game.save('auto');
    await until(net, 'copie', () => b.state().match?.saveTrouble?.what === 'copy');
    const write = a.saves.write.bind(a.saves);
    a.saves.write = () => Promise.reject(failure('EBUSY'));
    await a.game.save('auto');
    await until(net, 'hôte', () => b.state().match?.saveTrouble?.what === 'host');
    hiccup(a);
    hiccup(b);
    await settle(net, 500);
    expect(b.state().match?.saveTrouble?.what).toBe('host');
    a.saves.write = write;
    a.game.count = 2;
    await a.game.save('auto');
    await until(net, 'copie encore', () => b.state().match?.saveTrouble?.what === 'copy');
  });

  it('réparé pendant une coupure: l’invité l’apprend au retour du lien', async () => {
    const { net, a, b } = await started();
    const write = a.saves.write.bind(a.saves);
    a.saves.write = () => Promise.reject(failure('ENOSPC'));
    await a.game.save('auto');
    await until(net, 'dit', () => b.state().match?.saveTrouble !== null);
    const send = a.liaison.sendSave.bind(a.liaison);
    a.liaison.sendSave = () => false;
    a.saves.write = write;
    a.game.count = 2;
    await a.game.save('auto');
    a.liaison.sendSave = send;
    hiccup(a);
    await until(net, 'réparé', () => b.state().match?.saveTrouble === null);
  });
});

describe('HA08: horloge en retard ou remise à l’heure', () => {
  const YEAR = 365 * 86_400_000;
  const entry = (id: string, at: number, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
    schema: 1,
    matchId: id,
    gameId: GAME_ID,
    gameVersion: '1.0.0',
    play: 'session',
    role: 'guest',
    endedAt: new Date(at).toISOString(),
    durationMs: 3_600_000,
    reason: 'stopped',
    outcome: null,
    progress: null,
    stats: [],
    ...more,
  });

  for (const shift of [-2 * YEAR, YEAR])
    it(`hôte décalé de ${String(shift / YEAR)} an(s): la soirée reste en tête, dans le même ordre`, async () => {
      const { a, b } = await pair();
      const now = Date.now();
      const old = entry('hier', now - 86_400_000);
      for (const machine of [a, b]) await machine.history.record(old);
      const host = entry('ce-soir', now + shift, { role: 'host' });
      const guest = entry('ce-soir', now);
      await a.history.record(host);
      await b.history.record(guest);
      // Chacun reçoit ce que l'autre a inscrit, vu de sa place.
      await a.history.absorb(GAME_ID, [{ ...guest, role: 'host' }]);
      await b.history.absorb(GAME_ID, [{ ...host, role: 'guest' }]);
      const orders = [];
      for (const machine of [a, b])
        orders.push((await machine.history.all(GAME_ID)).map((item) => item.matchId));
      expect(orders).toEqual([
        ['ce-soir', 'hier'],
        ['ce-soir', 'hier'],
      ]);
    });
});

it('le ménage continue après un fichier refusé', async () => {
  const dir = await tempDir('A');
  const saves = new LocalSaves(dir);
  for (const count of [1, 2, 3, 4]) await saves.write(GAME_ID, save(count), BOTH);
  const remove = vi.spyOn(safeWrite, 'removeFile').mockRejectedValueOnce(failure('EBUSY'));
  for (const count of [5, 6, 7]) await saves.write(GAME_ID, save(count), BOTH);
  remove.mockRestore();
  const names = (await readdir(slot(dir))).filter((name) => /^[0-9a-f]{64}\.json$/.test(name));
  expect(names.length).toBeLessThanOrEqual(5);
  expect(await labels(saves)).toEqual(['Compteur 6', 'Compteur 5', 'Compteur 4']);
});

describe('textes: HC02, HC04, HC08, HE03', () => {
  const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ');

  it('disque muet: ce que relancer Duo fera perdre, et d’où l’on repartira', () => {
    const at = new Date(2026, 11, 28, 21, 5).getTime();
    for (const what of ['save', 'host'] as const) {
      const text = plain(saveTroubleText({ what, cause: 'stuck', lastSavedAt: at }, 'Sacha'));
      expect(text).toContain('21 h 05');
      expect(text).toContain('vous repartirez de cette sauvegarde');
      expect(saveTroubleText({ what, cause: 'stuck', lastSavedAt: null }, 'Sacha')).toContain(
        'cette partie sera perdue',
      );
    }
  });

  it('une partie d’une autre année se date avec son année', () => {
    const now = new Date(2026, 11, 28).getTime();
    expect(when(new Date(2025, 8, 15, 20, 7).getTime(), now)).toContain('15 septembre 2025');
    expect(when(new Date(2026, 8, 15, 20, 7).getTime(), now)).not.toContain('2026');
  });

  it('héberger depuis le salon de l’autre: les gestes sont dits', () => {
    for (const text of [
      t.sauvegardes.copie.ancienInvitePartie('Sacha', 'Jour 40', 'hier'),
      t.sauvegardes.ailleurs.iciInvite('Sacha'),
      t.sauvegardes.pasRecue.pasLivree('Jour 40', 'Sacha', 'locked'),
    ])
      expect(plain(text)).toContain('quitte ce salon, choisis « Héberger une partie »');
  });

  it('ordinateur remplacé: le personnage à refaire est annoncé avant le départ', () => {
    for (const text of [
      t.sauvegardes.ailleurs.ici('Sacha'),
      t.sauvegardes.ailleurs.enFaceInvite('Sacha'),
    ])
      expect(text).toContain('refaire');
  });

  it('partie changée par Duo: la notification la nomme', () => {
    expect(toastText('save-changed', 'Sacha', 'Jour 40')).toContain('Jour 40');
    expect(toastText('save-changed', 'Sacha', null)).toContain('nouvelle partie');
  });
});

describe('relecture interne: sorts oubliés, fermeture, reprise en échec', () => {
  const inside = (machine: Machine): { settings: { unsavedEnd: { fate: string } | null } } =>
    machine.platform as unknown as { settings: { unsavedEnd: { fate: string } | null } };

  /** Le système s'arrête: Duo n'a que quelques instants. */
  async function cut(net: SimNetwork, machine: Machine): Promise<void> {
    let done = false;
    void machine.platform.systemShutdown().finally(() => {
      done = true;
    });
    await until(net, 'arrêt', () => done);
  }

  const SHORT = {
    writeGuardMs: 1000,
    closingWritesMs: 1000,
    systemClosingMs: 400,
    exitSaveMs: 300,
    deliveryMs: 300,
  };

  it('sortie en attente, Windows s’arrête: dit au lancement suivant', async () => {
    const { net, a, b } = await started({ timings: SHORT });
    a.game.count = 3;
    await a.game.save('auto');
    jam(a);
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null);
    await cut(net, a);
    const again = await bootMachine(net, 'Camille', a.dir);
    running = { net, machines: [b, again] };
    expect(again.state().notice).toMatchObject({
      kind: 'unsaved-end',
      where: 'here',
      cause: null,
      lastSavedAt: expect.any(Number) as unknown,
    });
  });

  it('partie neuve par-dessus une ancienne, rien d’écrit, arrêt brutal: dit aussi', async () => {
    const { net, a, b } = await pair({ timings: SHORT });
    await a.saves.write(GAME_ID, save(9), { members: [a.machineId, b.machineId] });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    jam(a);
    await cut(net, a);
    const again = await bootMachine(net, 'Camille', a.dir);
    running = { net, machines: [b, again] };
    expect(again.state().notice).toMatchObject({ kind: 'unsaved-end', lastSavedAt: null });
  });

  it('tête tenue un instant au lancement: pas de fausse alerte, la note attend', async () => {
    const { net, a, b } = await started({ timings: SHORT });
    a.game.count = 3;
    await a.game.save('auto');
    jam(a);
    await cut(net, a);
    const read = vi.spyOn(LocalSaves.prototype, 'head').mockRejectedValueOnce(failure('EBUSY'));
    const again = await bootMachine(net, 'Camille', a.dir, { deps: { timings: SHORT } });
    read.mockRestore();
    running = { net, machines: [b, again] };
    expect(again.state().notice).toBeNull();
    expect(inside(again).settings.unsavedEnd?.fate).toBe('pending');
    await until(net, 'relue', () => again.state().notice?.kind === 'unsaved-end');
  });

  it('les deux ont quitté: l’hôte le redit le lendemain, même après avoir fermé sa fenêtre', async () => {
    const { net, a, b } = await started({ timings: { exitSaveMs: 300 } });
    a.game.count = 3;
    await a.game.save('auto');
    const { wait, open } = gate();
    a.saves.write = async () => {
      await wait;
      throw failure('ENOSPC');
    };
    await shutdown(net, b);
    open();
    await until(net, 'dit à l’hôte', () => a.state().end?.fate === 'lost');
    await a.platform.handleIntent('end:dismiss', null);
    await shutdown(net, a);
    const first = await bootMachine(net, 'Camille', a.dir);
    const second = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [first, second] };
    expect(first.state().notice).toBeNull();
    await until(net, 'dit à l’invité', () => second.state().notice?.kind === 'unsaved-end');
    expect(second.state().notice).toMatchObject({ where: 'there', cause: 'disk-full' });
    // Lu une fois: un hoquet du lien ne le ramène pas.
    await second.platform.handleIntent('notice:dismiss', null);
    hiccup(first);
    await settle(net, 500);
    expect(second.state().notice).toBeNull();
  });

  it('issue non confirmée, puis Duo quitté: la note reste', async () => {
    const { net, a, b } = await started({ timings: { closingWritesMs: 200, exitSaveMs: 200 } });
    const send = a.liaison.sendSave.bind(a.liaison);
    a.liaison.sendSave = (message) => (message.k === 'exit' ? false : send(message));
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'doute', () => b.state().end?.fate === 'unconfirmed');
    await shutdown(net, b);
    expect(inside(b).settings.unsavedEnd?.fate).toBe('pending');
    running = { net, machines: [a] };
  });

  it('réglages refusés par le disque: Duo dit quand même au revoir', async () => {
    const { net, a } = await started();
    vi.spyOn(MachineStore.prototype, 'saveSettings').mockRejectedValue(failure('ENOSPC'));
    full(a);
    const stop = vi.spyOn(a.liaison, 'stop');
    await shutdown(net, a);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('reprise retardée qui échoue: dite à l’hôte', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 150 } });
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(1), { ...members, replaces: 'replaced' });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    const { wait, open } = gate();
    a.saves.restore = async () => {
      await wait;
      throw failure('ENOSPC');
    };
    const [copy] = await a.saves.backups(GAME_ID);
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    open();
    await until(net, 'dit', () => toasts(a, 'save-unchanged').length === 1);
    expect(toasts(a, 'save-changed')).toEqual([]);
  });

  it('Duo trop ancien en face et lien perdu à la fin: rien n’est attendu de lui', async () => {
    const { net, a, b } = await started();
    const guts = b.platform as unknown as {
      running: { tellsExit: boolean };
      onLiaison(event: LiaisonEvent): void;
    };
    guts.running.tellsExit = false;
    guts.onLiaison({ type: 'peer', peer: null });
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => b.state().end !== null);
    expect(b.state().end?.fate).toBe('none');
  });

  it('dossier de Duo 0.4, rattrapage, tête refusée: l’ancienne partie se lit toujours', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const { readFile, rm } = await import('node:fs/promises');
    for (const count of [1, 2, 3, 4]) await saves.write(GAME_ID, save(count));
    const file = path.join(slot(dir), 'head.json');
    const old = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
    const bare = Object.fromEntries(
      Object.entries(old).filter(
        ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
      ),
    );
    expect(Object.keys(bare).length).toBeLessThan(Object.keys(old).length);
    await writeFile(file, JSON.stringify(bare));
    await rm(path.join(slot(dir), 'fiches'), { recursive: true });
    const other = new LocalSaves(await tempDir('B'));
    let next = await other.write(GAME_ID, save(1));
    for (const count of [2, 3, 4, 5, 6, 7, 8, 9]) next = await other.write(GAME_ID, save(count));
    await saves.storeRevision(GAME_ID, next.sha256, save(9).data);
    const held = holdHead();
    await expect(saves.updateHead(GAME_ID, () => next)).rejects.toThrow();
    held.release();
    expect(await saves.status(GAME_ID)).toMatchObject({
      kind: 'ok',
      summary: { label: 'Compteur 4' },
    });
  });
});
