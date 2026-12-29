// Sixième tranche du lot H: constats HZ, HL et HE de la relecture du 29 décembre 2026, 0 h 45.
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import { HEAD_LIMITS, needsChoice } from '../../src/main/data/save-head';
import { SaveSync } from '../../src/main/data/save-sync';
import type { SaveMessage } from '../../src/main/data/save-wire';
import type { LiaisonEvent } from '../../src/main/liaison/liaison';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import type { PlatformDeps } from '../../src/main/platform';
import {
  GAME_ID,
  backToSalon,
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

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

async function pair(
  deps: Partial<PlatformDeps> = {},
  other: Partial<PlatformDeps> = deps,
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), { deps });
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: other });
  running = { net, machines: [a, b] };
  return { net, a, b };
}

const [MAC, PC] = ['machine-du-mac', 'machine-du-pc'];
const BOTH = { members: [MAC, PC] };
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 7,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const failure = (code: string): Error => Object.assign(new Error(code), { code });
const never = (): Promise<never> => new Promise(() => undefined);
const kind = (machine: Machine): string | null => machine.state().salon?.saveNote?.kind ?? null;
const labels = async (saves: LocalSaves): Promise<string[]> =>
  (await saves.backups(GAME_ID)).map((copy) => copy.label ?? '');
const current = async (machine: Machine): Promise<string | undefined> =>
  (await machine.saves.summary(GAME_ID))?.label;
const refresh = async (...machines: Machine[]): Promise<void> => {
  for (const machine of machines) await machine.platform.refreshSaveSummaries();
};

/** La même partie sur les deux machines. */
async function shared(a: Machine, b: Machine, count: number): Promise<string> {
  const head = await b.saves.write(GAME_ID, save(count), {
    members: [a.machineId, b.machineId],
  });
  await a.saves.storeRevision(GAME_ID, head.sha256, save(count).data);
  await a.saves.updateHead(GAME_ID, () => head);
  await refresh(a, b);
  return head.sha256;
}

describe('HZ01: ce que personne n’a pu lire n’entre pas dans la lignée', () => {
  for (const previous of [false, true])
    it(`fichier d’ici abîmé${previous ? ', précédente lisible' : ''}, l’exemplaire sain de l’autre tenu: il survit, et c’est dit`, async () => {
      const { net, a, b } = await pair();
      if (previous) {
        const old = await a.saves.write(GAME_ID, save(50), {
          members: [a.machineId, b.machineId],
        });
        await b.saves.storeRevision(GAME_ID, old.sha256, save(50).data);
        await b.saves.updateHead(GAME_ID, () => old);
        const last = await b.saves.write(GAME_ID, save(60));
        await a.saves.storeRevision(GAME_ID, last.sha256, save(60).data);
        await a.saves.updateHead(GAME_ID, () => last);
      } else await shared(a, b, 60);
      const sha = (await a.saves.head(GAME_ID))?.sha256 ?? '';
      await writeFile(path.join(slot(a.dir), `${sha}.json`), 'abîmée');
      await refresh(a, b);
      const [read, head] = [b.saves.revision.bind(b.saves), b.saves.head.bind(b.saves)];
      b.saves.revision = () => Promise.reject(failure('EBUSY'));
      b.saves.head = () => Promise.reject(failure('EBUSY'));
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'dit', () => kind(a) === 'unreceived');
      await a.platform.handleIntent('salon:accept-older', null);
      await play(net, a, b);
      for (const count of [1, 2, 3, 4, 5]) {
        a.game.count = count;
        await a.game.save('auto');
      }
      b.saves.revision = read;
      b.saves.head = head;
      await backToSalon(net, a, b);
      await b.platform.handleIntent('salon:retry-saves', null);
      await eventually(net, 'accord', async () => (await current(b)) === 'Compteur 5');
      await settle(net, 500);
      expect(await labels(b.saves)).toContain('Compteur 60');
      await until(net, 'dit aux deux', () => kind(a) === 'conflict' && kind(b) === 'conflict');
    });
});

describe('HZ02, HE01: rien ne s’enregistre, et les deux joueurs le savent', () => {
  it('écriture qui ne rend jamais la main: dite en jeu aux deux, puis à la fin', async () => {
    const { net, a, b } = await pair({
      timings: { writeGuardMs: 150, closingWritesMs: 100, closingTotalMs: 1500 },
    });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.saves.write = never;
    a.game.count = 4;
    expect(await a.game.save('auto')).toBe('write-error');
    expect(a.state().match?.saveTrouble).toMatchObject({ what: 'save', cause: 'stuck' });
    await until(net, 'dit à l’invité', () => b.state().match?.saveTrouble !== null);
    expect(b.state().match?.saveTrouble).toMatchObject({ what: 'host', cause: 'stuck' });
    expect(b.state().match?.saveBand).toBe('failed');
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => b.state().end !== null);
    await eventually(net, 'fin dite', () => Promise.resolve(b.state().end?.saveTrouble !== null));
    expect(b.state().end).toMatchObject({ saved: false, saveTrouble: { what: 'host' } });
  });

  it('disque plein chez l’hôte: l’invité le lit, puis lit que c’est réparé', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    const write = a.saves.write.bind(a.saves);
    a.saves.write = () => Promise.reject(failure('ENOSPC'));
    await a.game.save('auto');
    await until(net, 'dit', () => b.state().match?.saveTrouble?.cause === 'disk-full');
    a.saves.write = write;
    a.game.count = 3;
    await a.game.save('auto');
    await until(net, 'réparé', () => b.state().match?.saveTrouble === null);
    expect(b.state().match?.saveBand).toBe('recovered');
    await backToSalon(net, a, b);
    await until(net, 'enregistrée', () => b.state().end?.saved === true);
  });

  it('réception qui ne rend jamais la main: dite, et « Réessayer » repart de zéro', async () => {
    const { net, a, b } = await pair({ timings: { stallMs: 200 } });
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await refresh(b);
    const store = a.saves.storeRevision.bind(a.saves);
    a.saves.storeRevision = never;
    await together(net, a, b);
    await openSalon(net, a, b);
    await eventually(net, 'dit', () => Promise.resolve(kind(a) === 'unreceived'));
    expect(a.state().salon?.saveNote).toMatchObject({ cause: 'stuck' });
    expect(a.state().salon?.saveSyncing).toBe(false);
    a.saves.storeRevision = store;
    await a.platform.handleIntent('salon:retry-saves', null);
    await eventually(net, 'reçue', async () => (await current(a)) === 'Compteur 40');
  });
});

describe('HZ04, HZ05, HZ06: ce que la liste propose', () => {
  it('copie tenue par un autre programme: elle reste dans la liste, et au journal', async () => {
    const dir = await tempDir('A');
    const problems: string[] = [];
    const saves = new LocalSaves(dir, (event) => problems.push(event));
    await saves.write(GAME_ID, save(60), BOTH);
    await saves.write(GAME_ID, save(1), { ...BOTH, replaces: 'replaced' });
    vi.spyOn(safeWrite, 'withRetries').mockRejectedValueOnce(failure('EBUSY'));
    vi.spyOn(
      saves as unknown as { loadRevision(id: string, sha: string): Promise<unknown> },
      'loadRevision',
    ).mockRejectedValueOnce(failure('EBUSY'));
    const [held] = await saves.backups(GAME_ID);
    expect(held).toMatchObject({ label: 'Compteur 60', held: true });
    expect(problems).toContain('backup-held');
  });

  it('sixième partie mise de côté: encore proposée, et reprise sans le studio', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save(60), BOTH);
    for (let game = 0; game <= HEAD_LIMITS.setAside; game += 1)
      await saves.write(GAME_ID, save(game), { ...BOTH, replaces: 'replaced' });
    const copies = await saves.backups(GAME_ID);
    const old = copies.at(-1);
    expect(old).toMatchObject({ label: 'Compteur 60', place: 'archived' });
    const head = await saves.restore(GAME_ID, old?.sha256 ?? '');
    expect(head).toMatchObject({ label: 'Compteur 60', dataSchema: 7, members: BOTH.members });
    expect((await saves.read(GAME_ID))?.data).toEqual(save(60).data);
  });

  for (const how of ['abîmées', 'absentes'] as const)
    it(`les deux têtes ${how}: les sauvegardes saines sont proposées`, async () => {
      const dir = await tempDir('A');
      const saves = new LocalSaves(dir);
      for (const count of [1, 2]) await saves.write(GAME_ID, save(count), BOTH);
      for (const name of ['head.json', 'head.json.bak'])
        if (how === 'absentes') await rm(path.join(slot(dir), name));
        else await writeFile(path.join(slot(dir), name), '{');
      expect((await saves.status(GAME_ID)).kind).toBe('unreadable');
      const copies = await saves.backups(GAME_ID);
      expect(copies.map((copy) => [copy.label, copy.place])).toEqual([
        ['Compteur 2', 'found'],
        ['Compteur 1', 'found'],
      ]);
      await saves.restore(GAME_ID, copies[0]?.sha256 ?? '');
      expect(await saves.status(GAME_ID)).toMatchObject({
        kind: 'ok',
        summary: { label: 'Compteur 2' },
      });
    });

  it('transfert interrompu, sans tête: ce n’est pas une partie perdue', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const head = await new LocalSaves(await tempDir('B')).write(GAME_ID, save(1));
    await saves.storeRevision(GAME_ID, head.sha256, save(1).data);
    expect((await saves.status(GAME_ID)).kind).toBe('empty');
  });
});

describe('HL01, HL02: un hoquet du réseau', () => {
  it('réponse d’une comparaison abandonnée: elle ne clôt pas la nouvelle', async () => {
    const sent: SaveMessage[] = [];
    const sync = new SaveSync({
      saves: new LocalSaves(await tempDir('A')),
      selfId: MAC,
      games: () => [GAME_ID],
      maxBytes: () => 1000,
      send: (message) => {
        sent.push(message);
        return true;
      },
      frozen: () => false,
      onChange: () => Promise.resolve(),
      onConflict: () => undefined,
      onCopyFailure: () => undefined,
      onClaim: () => Promise.resolve(),
      onCopies: () => undefined,
      onProgress: () => undefined,
      journal: { write: () => undefined, flush: () => Promise.resolve() },
    });
    const asked = (): number[] =>
      sent.flatMap((message) => (message.k === 'compare' ? [message.n] : []));
    sync.connect(PC);
    sync.connect(PC);
    const [first, second] = asked();
    sync.receive({ k: 'compared', n: first ?? -1 });
    expect(sync.phase).toBe('comparing');
    sync.receive({ k: 'compared', n: second ?? -1 });
    expect(sync.phase).toBe('ready');
    sync.disconnect();
  });

  it('lien instable une seconde pendant le décompte: l’accord tient, la partie démarre', async () => {
    const { net, a, b } = await pair();
    await shared(a, b, 1);
    await b.saves.write(GAME_ID, save(100));
    a.saves.storeRevision = () => Promise.reject(failure('EBUSY'));
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'prévenu', () => JSON.stringify(b.state()).includes('"without":true'));
    await a.platform.handleIntent('salon:ready', { ready: true });
    await b.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'décompte', () => a.state().salon?.countdownEndsAt !== null);
    (a.platform as unknown as { onLiaison(event: LiaisonEvent): void }).onLiaison({
      type: 'connected',
    });
    await until(
      net,
      'partie ou retour',
      () => a.state().match?.phase === 'playing' || a.state().notice !== null,
    );
    expect(a.state().notice).toBeNull();
    expect(a.game.count).toBe(1);
  });
});

describe('HZ03, HL03, HL04: horloges fausses', () => {
  const DAY = 86_400_000;

  it('l’autre horloge avance de deux jours: la soirée sans elle est datée d’après elle', async () => {
    const { net, a, b } = await pair();
    await shared(a, b, 1);
    await b.saves.write(GAME_ID, save(100));
    a.saves.storeRevision = () => Promise.reject(failure('EBUSY'));
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(message.k === 'clock' ? { ...message, at: message.at + 2 * DAY } : message);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await play(net, a, b);
    a.game.count = 7;
    await a.game.save('auto');
    const head = await a.saves.head(GAME_ID);
    expect(Date.parse(head?.over ?? '')).toBeGreaterThan(Date.now() + 2 * DAY - 60_000);
    expect(head?.unsure).toBe(true);
  });

  it('deux soirées sans l’autre, horloges douteuses: les joueurs choisissent', async () => {
    const [mac, pc] = [new LocalSaves(await tempDir('A')), new LocalSaves(await tempDir('B'))];
    const one = await mac.write(GAME_ID, save(1), { ...BOTH, over: new Date(), unsure: true });
    const two = await pc.write(GAME_ID, save(2), { ...BOTH, over: new Date() });
    expect(needsChoice(one, two)).toBe(true);
    const sure = await mac.write(GAME_ID, save(3), { ...BOTH, over: new Date() });
    expect(needsChoice(sure, two)).toBe(false);
  });

  it('séances datées du futur: elles comptent, mais ne masquent pas une séance neuve', async () => {
    const history = new LocalHistory(await tempDir('A'));
    const entry = (id: string, at: number): HistoryEntry => ({
      schema: 1,
      matchId: id,
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      play: 'session',
      role: 'host',
      endedAt: new Date(at).toISOString(),
      durationMs: 3_600_000,
      reason: 'stopped',
      outcome: null,
      progress: null,
      stats: [],
    });
    const now = Date.now();
    await history.record(entry('hier', now - DAY));
    await history.absorb(GAME_ID, [entry('futur', now + 365 * DAY)]);
    vi.useFakeTimers({ now: now + 60_000, toFake: ['Date'] });
    await history.record(entry('ce-soir', now + 60_000));
    expect((await history.all(GAME_ID)).map((item) => item.matchId)).toEqual([
      'ce-soir',
      'futur',
      'hier',
    ]);
    vi.useRealTimers();
  });
});

describe('HE02, HE04: ce que l’invité lit', () => {
  it('hôte en 0.4.0: l’invité lit qu’une partie est ici, et de quand', async () => {
    const mute = vi.spyOn(NetworkLiaison.prototype, 'sendSave').mockReturnValue(true);
    const { net, a, b } = await pair({ appVersion: '0.4.0' }, {});
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await refresh(b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'ancien', () => b.state().salon?.peerCopy === 'unsupported');
    expect(b.state().salon?.localSave).toMatchObject({ label: 'Compteur 40' });
    expect(a.state().salon?.localSave).toBeNull();
    mute.mockRestore();
  });

  it('l’hôte reprend une autre partie: dit; Duo change de lui-même: rien', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 5;
    await backToSalon(net, a, b);
    await settle(net, 300);
    const told = (): unknown[] =>
      b.state().toasts.filter((toast) => 'kind' in toast && toast.kind === 'other-save');
    expect(told()).toEqual([]);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await until(net, 'nouvelle dite', () => told().length === 1);
    expect(told()[0]).toMatchObject({ save: null });
    await play(net, a, b);
    a.game.count = 1;
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 5');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'reprise dite', () => JSON.stringify(told()).includes('"save":"Compteur 5"'));
  });
});

it('anciennes/ ne montre que des parties lisibles', async () => {
  const dir = await tempDir('A');
  const saves = new LocalSaves(dir);
  await saves.write(GAME_ID, save(1), BOTH);
  await mkdir(path.join(slot(dir), 'anciennes'), { recursive: true });
  await writeFile(path.join(slot(dir), 'anciennes', `${'a'.repeat(64)}.fiche.json`), '{"x":1}');
  expect(await saves.backups(GAME_ID)).toEqual([]);
  expect(await readdir(path.join(slot(dir), 'anciennes'))).toHaveLength(1);
});

describe('relecture interne de la sixième tranche', () => {
  /** Une porte devant une méthode: elle ne passe qu'une fois ouverte. */
  function gate(): { wait: Promise<void>; open: () => void } {
    let open: () => void = () => undefined;
    const wait = new Promise<void>((resolve) => {
      open = resolve;
    });
    return { wait, open };
  }

  it('reprise qui aboutit après l’avis d’échec: le salon suit, et la partie se lance', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 200 } });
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
    const answer = await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    expect(answer.ok).toBe(false);
    open();
    await until(net, 'salon à jour', () => a.state().salon?.save?.label === 'Compteur 5');
    await eventually(net, 'suivie', async () => (await current(b)) === 'Compteur 5');
    await play(net, a, b);
    expect(a.game.count).toBe(5);
  });

  it('sauvegarde de sortie lente mais réussie: l’invité finit par le lire', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 100, closingWritesMs: 150 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    const { wait, open } = gate();
    const write = a.saves.write.bind(a.saves);
    a.saves.write = async (...args) => {
      await wait;
      return write(...args);
    };
    a.game.count = 4;
    await a.platform.handleIntent('match:stop', null);
    await eventually(net, 'échec dit', () =>
      Promise.resolve((b.state().end?.saveTrouble ?? null) !== null),
    );
    open();
    await until(net, 'réussite dite', () => b.state().end?.saved === true);
    expect(b.state().end?.saveTrouble).toBeNull();
  });

  it('un autre manque que celui accepté: l’accord tombe, et l’invité le sait', async () => {
    const { net, a, b } = await pair();
    await shared(a, b, 1);
    await b.saves.write(GAME_ID, save(100));
    const head = b.saves.head.bind(b.saves);
    b.saves.head = () => Promise.reject(failure('EBUSY'));
    a.saves.storeRevision = () => Promise.reject(failure('EBUSY'));
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'illisible', () => kind(a) === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'prévenu', () => JSON.stringify(b.state()).includes('"without":true'));
    b.saves.head = head;
    (a.platform as unknown as { onLiaison(event: LiaisonEvent): void }).onLiaison({
      type: 'connected',
    });
    await until(net, 'autre manque', () =>
      JSON.stringify(a.state().salon?.saveNote).includes('Compteur 100'),
    );
    expect(a.state().salon?.saveNote).toMatchObject({ accepted: false });
    await until(net, 'invité au courant', () =>
      JSON.stringify(b.state()).includes('"without":false'),
    );
  });

  it('l’hôte garde sa partie: l’invité est prévenu, et redit oui', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(12), { alone: true });
    await b.saves.write(GAME_ID, save(40), { alone: true });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'choix', () => kind(a) === 'choice');
    expect(b.state().salon?.selfReady).toBe(true);
    await a.platform.handleIntent('salon:choose-save', { keep: 'here' });
    await until(net, 'pas encore', () => b.state().salon?.selfReady === false);
    expect(JSON.stringify(b.state().toasts)).toContain('"save":"Compteur 12"');
  });

  it('disque bloqué: seule la dernière demande attend, et c’est elle qui s’écrit', async () => {
    const { net, a, b } = await pair({ timings: { writeGuardMs: 100 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    const { wait, open } = gate();
    const write = a.saves.write.bind(a.saves);
    const asked = vi.fn();
    a.saves.write = async (...args) => {
      asked();
      await wait;
      return write(...args);
    };
    for (const count of [1, 2, 3, 4]) {
      a.game.count = count;
      expect(await a.game.save('auto')).toBe('write-error');
    }
    expect(asked).toHaveBeenCalledTimes(1);
    open();
    await eventually(net, 'écrite', async () => (await current(a)) === 'Compteur 4');
    expect(asked).toHaveBeenCalledTimes(2);
    await until(net, 'réparé', () => a.state().match?.saveTrouble === null);
  });

  it('dossier des anciennes parties illisible un instant: leurs fiches restent', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(60), BOTH);
    for (let game = 0; game <= HEAD_LIMITS.setAside; game += 1)
      await saves.write(GAME_ID, save(game), { ...BOTH, replaces: 'replaced' });
    const folder = path.join(slot(dir), 'anciennes');
    await rename(folder, `${folder}-tenu`);
    // Ni absent, ni lisible: un fichier à sa place refuse la lecture (ENOTDIR).
    await writeFile(folder, '');
    await saves.write(GAME_ID, save(99), BOTH);
    await rm(folder);
    await rename(`${folder}-tenu`, folder);
    expect(await labels(saves)).toContain('Compteur 60');
  });

  it('courante abîmée d’une soirée aux horloges douteuses: le doute reste', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), BOTH);
    const last = await saves.write(GAME_ID, save(2), { ...BOTH, over: new Date(), unsure: true });
    await writeFile(path.join(slot(dir), `${last.sha256}.json`), 'abîmée');
    expect(await saves.fallBack(GAME_ID)).toMatchObject({ over: last.over, unsure: true });
  });
});
