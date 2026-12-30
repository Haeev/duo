// Cinquième tranche du lot H, jouée par deux plateformes complètes: ce que chaque salon dit d'une
// partie écartée, ailleurs, muette ou à choisir (constats HV, HW, HX et HY du 28 décembre 2026).
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry } from '../../src/main/data/local-history';
import type { SaveWrite } from '../../src/main/data/local-saves';
import type { SaveMessage } from '../../src/main/data/save-wire';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import type { PlatformDeps } from '../../src/main/platform';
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
  vi.restoreAllMocks();
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

async function pair(
  deps: Partial<PlatformDeps> = {},
  dirs: { a?: string; b?: string } = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', dirs.a ?? (await tempDir('A')), { deps });
  const b = await bootMachine(net, 'Sacha', dirs.b ?? (await tempDir('B')), { deps });
  running = { net, machines: [a, b] };
  return { net, a, b };
}

const bytes = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 1,
  gameVersion: '1.0.0',
  data: bytes({ count }),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const locked = (): Error => Object.assign(new Error('tenu'), { code: 'EBUSY' });
const note = (machine: Machine): unknown => machine.state().salon?.saveNote ?? null;
const kind = (machine: Machine): string | null => machine.state().salon?.saveNote?.kind ?? null;
const current = async (machine: Machine): Promise<string | undefined> =>
  (await machine.saves.summary(GAME_ID))?.label;
const refresh = async (...machines: Machine[]): Promise<void> => {
  for (const machine of machines) await machine.platform.refreshSaveSummaries();
};

/** Dossier laissé par Duo 0.4: une partie, son numéro d'écriture et sa dernière séance. */
async function legacy(
  dir: string,
  count: number,
  revision: number,
  writtenAt: string,
): Promise<void> {
  const data = bytes({ count });
  const sha256 = createHash('sha256').update(data).digest('hex');
  await mkdir(slot(dir), { recursive: true });
  await writeFile(path.join(slot(dir), `${sha256}.json`), data);
  await writeFile(
    path.join(slot(dir), 'head.json'),
    JSON.stringify({
      schema: 1,
      revision,
      sha256,
      label: `Compteur ${String(count)}`,
      progress: 0.25,
      dataSchema: 1,
      gameVersion: '1.0.0',
      size: data.byteLength,
      writtenAt,
      previous: [],
    }),
  );
}

/** A et B ont la même partie; B l'a continuée d'une sauvegarde. */
async function peerAhead(a: Machine, b: Machine): Promise<void> {
  const members = { members: [a.machineId, b.machineId] };
  const head = await b.saves.write(GAME_ID, save(1), members);
  await a.saves.storeRevision(GAME_ID, head.sha256, save(1).data);
  await a.saves.updateHead(GAME_ID, () => head);
  await b.saves.write(GAME_ID, save(100), members);
  await refresh(a, b);
}

/** Messages des sauvegardes envoyés par cette machine. */
function spy(machine: Machine): SaveMessage[] {
  const sent: SaveMessage[] = [];
  const send = machine.liaison.sendSave.bind(machine.liaison);
  machine.liaison.sendSave = (message) => {
    sent.push(message as SaveMessage);
    return send(message);
  };
  return sent;
}

describe('HX03, HW05: deux parties de Duo 0.4 sans lien', () => {
  async function firstMeeting() {
    const dirs = { a: await tempDir('A'), b: await tempDir('B') };
    await legacy(dirs.a, 12, 60, '2026-12-27T21:00:00.000Z');
    await legacy(dirs.b, 40, 240, '2026-11-15T21:00:00.000Z');
    const all = await pair({}, dirs);
    const session: HistoryEntry = {
      schema: 1,
      matchId: 'seance-du-27',
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      play: 'session',
      role: 'host',
      endedAt: '2026-12-27T21:00:02.000Z',
      durationMs: 80 * 60_000,
      reason: 'stopped',
      outcome: null,
      progress: null,
      stats: [],
    };
    await all.a.history.record(session);
    await together(all.net, all.a, all.b);
    await openSalon(all.net, all.a, all.b);
    await until(
      all.net,
      'choix montré aux deux',
      () => kind(all.a) === 'choice' && kind(all.b) === 'choice',
    );
    return all;
  }

  it('rien ne se tranche ni ne se lance: les deux parties sont montrées aux deux', async () => {
    const { net, a, b } = await firstMeeting();
    await until(net, 'historique lu', () => JSON.stringify(note(a)).includes('4800000'));
    expect(note(a)).toEqual({
      kind: 'choice',
      here: {
        label: 'Compteur 12',
        progress: 0.25,
        writtenAt: Date.parse('2026-12-27T21:00:00.000Z'),
        durationMs: 80 * 60_000,
      },
      there: {
        label: 'Compteur 40',
        progress: 0.25,
        writtenAt: Date.parse('2026-11-15T21:00:00.000Z'),
        durationMs: null,
      },
    });
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
    expect([await current(a), await current(b)]).toEqual(['Compteur 12', 'Compteur 40']);
    // L'invité regarde, l'hôte choisit.
    expect(await b.platform.handleIntent('salon:choose-save', { keep: 'here' })).toMatchObject({
      ok: false,
    });
  });

  for (const [keep, kept, other] of [
    ['here', 'Compteur 12', 'Compteur 40'],
    ['there', 'Compteur 40', 'Compteur 12'],
  ] as const)
    it(`l’hôte garde « ${keep} »: les deux continuent la même, l’autre reste des deux côtés`, async () => {
      const { net, a, b } = await firstMeeting();
      expect(await a.platform.handleIntent('salon:choose-save', { keep })).toEqual({ ok: true });
      await eventually(net, 'même partie', async () => (await current(b)) === kept);
      await eventually(net, 'copie des deux côtés', async () => {
        for (const machine of [a, b])
          if (!(await machine.saves.backups(GAME_ID)).some((copy) => copy.label === other))
            return false;
        return true;
      });
      expect(note(a)).toBeNull();
      await until(net, 'dit à l’invité', () => kind(b) === 'conflict');
      expect(note(b)).toMatchObject({ kept, other });
      await play(net, a, b);
      expect(a.game.count).toBe(Number(kept.slice(9)));
    });

  it('un choix apparu après « C’est parti »: retour au salon, avec sa vraie raison', async () => {
    const { net, a, b } = await firstMeeting();
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'retour', () => a.state().notice !== null);
    expect(a.state().notice).toMatchObject({ kind: 'save-not-received', cause: 'choice' });
    await until(net, 'invité revenu', () => b.state().notice !== null);
    // HY08: l'invité n'y lit pas une panne du jeu.
    expect(b.state().notice).toMatchObject({ kind: 'peer-save-refused' });
  });
});

describe('HV03, HW03: PC remplacé ou dossier de Duo refait', () => {
  it('les deux salons le disent avant la partie neuve, et après qu’elle a pris la place', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await refresh(a, b);
    const sent = spy(a);
    await together(net, a, b);
    await openSalon(net, b, a);
    await until(net, 'dit aux deux', () => kind(a) === 'elsewhere' && kind(b) === 'elsewhere');
    expect([note(a), note(b)]).toEqual([
      { kind: 'elsewhere', where: 'here' },
      { kind: 'elsewhere', where: 'there' },
    ]);
    await play(net, b, a);
    b.game.count = 3;
    await backToSalon(net, b, a);
    await until(net, 'remplacement dit', () => kind(a) === 'conflict' && kind(b) === 'elsewhere');
    expect(note(a)).toEqual({
      kind: 'conflict',
      kept: 'Compteur 3',
      keptAt: expect.any(Number) as unknown,
      other: 'Compteur 480',
      otherAt: expect.any(Number) as unknown,
      foreign: true,
    });
    expect(note(b)).toEqual({ kind: 'elsewhere', where: 'there-aside' });
    expect((await a.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('Compteur 480');
    // Rien de cette partie n'est sorti.
    expect(JSON.stringify(sent)).not.toContain('Compteur 480');
  });

  it('la reprendre chez celui qui l’a: aucune surprise ensuite', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'elsewhere');
    await play(net, a, b);
    expect(a.game.count).toBe(480);
    a.game.count = 481;
    await backToSalon(net, a, b);
    expect(note(a)).toBeNull();
    expect((await a.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('Compteur 480');
  });
});

describe('HW01, HW02, HV04: un silence n’est pas un Duo trop ancien', () => {
  it('comparaison relancée en face pendant sa réponse: la réponse due arrive quand même', async () => {
    const { net, a, b } = await pair({ timings: { compareMs: 1500 } });
    await peerAhead(a, b);
    const head = b.saves.head.bind(b.saves);
    let slow = true;
    b.saves.head = async (gameId) => {
      const read = await head(gameId);
      if (slow) await new Promise((resolve) => setTimeout(resolve, 150));
      return read;
    };
    await until(net, 'vus', () => a.state().peer.status === 'present');
    await settle(net, 50);
    await b.platform.setGames([gameEntry('1.0.1')]);
    slow = false;
    await openSalon(net, a, b);
    await eventually(net, 'partie reçue', async () => (await current(a)) === 'Compteur 100');
    expect(a.journal.map((line) => line.event)).not.toContain('sync-silent');
    expect(a.journal.map((line) => line.event)).not.toContain('sync-unsupported');
  });

  it('l’autre Duo ne répond pas: départ gardé, cause dite, « Réessayer » aboutit', async () => {
    const { net, a, b } = await pair({ timings: { compareMs: 300 } });
    await peerAhead(a, b);
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = () => true;
    await together(net, a, b);
    await openSalon(net, a, b);
    await eventually(net, 'dit', () => Promise.resolve(kind(a) === 'unreceived'));
    expect(note(a)).toMatchObject({ cause: 'silent', accepted: false });
    expect(a.state().salon?.peerCopy).toBeNull();
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
    b.liaison.sendSave = send;
    await a.platform.handleIntent('salon:retry-saves', null);
    await eventually(net, 'partie reçue', async () => (await current(a)) === 'Compteur 100');
    await until(net, 'plus rien à dire', () => note(a) === null);
  });

  it('un long rangement en face se dit, et l’attente continue', async () => {
    const { net, a, b } = await pair({ timings: { compareMs: 2500 } });
    await peerAhead(a, b);
    const head = b.saves.head.bind(b.saves);
    let first = true;
    b.saves.head = async (gameId) => {
      if (first) {
        first = false;
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
      return head(gameId);
    };
    const start = Date.now();
    await until(net, 'vus', () => a.state().peer.status === 'present');
    await until(
      net,
      'partie reçue',
      () => a.journal.some((line) => line.event === 'sync-applied'),
      9000,
    );
    expect(Date.now() - start).toBeGreaterThan(3000);
    expect(a.journal.map((line) => line.event)).not.toContain('sync-silent');
  }, 15_000);

  it('partie de Duo 0.4: sa tête part avant son rangement', async () => {
    const dir = await tempDir('B');
    await legacy(dir, 40, 240, '2026-11-15T21:00:00.000Z');
    const { net, a, b } = await pair({}, { b: dir });
    const order: string[] = [];
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) => {
      if (message.k === 'head' || message.k === 'compared') order.push(message.k);
      return send(message);
    };
    vi.spyOn(b.saves, 'membersOf').mockResolvedValue([a.machineId, b.machineId]);
    const update = b.saves.updateHead.bind(b.saves);
    b.saves.updateHead = async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      order.push('rangement');
      return update(...args);
    };
    await together(net, a, b);
    await eventually(net, 'rangée', () => Promise.resolve(order.includes('rangement')));
    expect(order.slice(0, 3)).toEqual(['head', 'compared', 'rangement']);
  });
});

describe('HV05, HY05, HV10: jouer sans la partie de l’autre', () => {
  it('l’accord vaut pour ce manque-là, pas pour une panne d’un autre soir', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b);
    const [head, updateHead] = [b.saves.head.bind(b.saves), b.saves.updateHead.bind(b.saves)];
    const hold = (): void => {
      b.saves.head = () => Promise.reject(locked());
      b.saves.updateHead = () => Promise.reject(locked());
    };
    hold();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    expect(note(a)).toMatchObject({ cause: 'unread', accepted: true });
    // Relu en face, puis tenu de nouveau: l'accord ne ressort pas tout seul.
    b.saves.head = head;
    b.saves.updateHead = updateHead;
    await b.platform.handleIntent('salon:retry-saves', null);
    await eventually(net, 'reçue', async () => (await current(a)) === 'Compteur 100');
    hold();
    await b.platform.handleIntent('salon:retry-saves', null);
    await until(net, 'dit encore', () => kind(a) === 'unreceived');
    expect(note(a)).toMatchObject({ cause: 'unread', accepted: false });
    b.saves.head = head;
    b.saves.updateHead = updateHead;
  });

  it('l’invité l’apprend, repasse à « Pas encore », et l’hôte peut y renoncer', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b);
    a.saves.storeRevision = () =>
      Promise.reject(Object.assign(new Error('plein'), { code: 'ENOSPC' }));
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived' && kind(b) === 'undelivered');
    expect(note(b)).toMatchObject({ cause: 'disk-full', without: false });
    await b.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'invité prêt', () => a.state().salon?.peerReady === true);
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'invité prévenu', () => JSON.stringify(note(b)).includes('"without":true'));
    await until(net, 'pas encore', () => a.state().salon?.peerReady === false);
    await a.platform.handleIntent('salon:await-older', null);
    await until(net, 'accord retiré', () => JSON.stringify(note(b)).includes('"without":false'));
    expect(note(a)).toMatchObject({ accepted: false });
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
  });

  it('HV10: un numéro démesuré en face n’est jamais repris', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(1), members);
    await b.saves.write(GAME_ID, save(40), { ...members, floor: 999_999_997 });
    await refresh(a, b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived');
    expect(note(a)).toMatchObject({ cause: 'damaged' });
    await a.platform.handleIntent('salon:accept-older', null);
    await play(net, a, b);
    a.game.count = 7;
    await backToSalon(net, a, b);
    await eventually(net, 'ce soir l’emporte', async () => (await current(b)) === 'Compteur 7');
    for (const machine of [a, b])
      expect((await machine.saves.head(GAME_ID))?.revision).toBeLessThan(100);
    expect((await b.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('Compteur 40');
  });
});

describe('HW04, HY04, HR01, HV07: ce que le salon dit d’une partie écartée ou abîmée', () => {
  async function apart(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
    const all = await pair();
    const members = { members: [all.a.machineId, all.b.machineId] };
    for (const count of [1, 2, 3]) await all.a.saves.write(GAME_ID, save(count), members);
    await all.b.saves.write(GAME_ID, save(40), members);
    await refresh(all.a, all.b);
    return all;
  }

  it('Duo relancé avant d’ouvrir le salon: l’avis est encore là, puis s’efface une fois joué', async () => {
    const { net, a, b } = await apart();
    await together(net, a, b);
    await eventually(net, 'accord', async () => (await current(b)) === 'Compteur 3');
    await settle(net, 500);
    await shutdown(net, a);
    await shutdown(net, b);
    const [again, other] = [
      await bootMachine(net, 'Camille', a.dir),
      await bootMachine(net, 'Sacha', b.dir),
    ];
    running = { net, machines: [again, other] };
    await together(net, again, other);
    await openSalon(net, again, other);
    await until(
      net,
      'dit aux deux',
      () => kind(again) === 'conflict' && kind(other) === 'conflict',
    );
    for (const machine of [again, other])
      expect(note(machine)).toEqual({
        kind: 'conflict',
        kept: 'Compteur 3',
        keptAt: expect.any(Number) as unknown,
        other: 'Compteur 40',
        otherAt: expect.any(Number) as unknown,
      });
    await play(net, again, other);
    await backToSalon(net, again, other);
    expect([note(again), note(other)]).toEqual([null, null]);
  });

  it('écartée mais pas arrivée: le salon dit où elle est, et « Réessayer » la ramène', async () => {
    const { net, a, b } = await apart();
    const store = a.saves.storeRevision.bind(a.saves);
    a.saves.storeRevision = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'conflict');
    expect(note(a)).toMatchObject({ other: 'Compteur 40', absent: true });
    expect(await current(b)).toBeDefined();
    a.saves.storeRevision = store;
    await a.platform.handleIntent('salon:retry-saves', null);
    await eventually(net, 'arrivée', async () =>
      (await a.saves.backups(GAME_ID)).some((copy) => copy.label === 'Compteur 40'),
    );
    await until(net, 'dit autrement', () => !JSON.stringify(note(a)).includes('absent'));
  });

  it('tête et copie de la tête illisibles chez l’invité: l’hôte ne part pas sans le savoir', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b);
    for (const name of ['head.json', 'head.json.bak'])
      await writeFile(path.join(slot(b.dir), name), '{');
    await refresh(b);
    const sent = spy(b);
    await together(net, a, b);
    await eventually(net, 'dit', () =>
      Promise.resolve(sent.some((message) => message.k === 'unread')),
    );
  });

  it('HV07: tête revenue de sa copie: le salon dit que la dernière sauvegarde manque', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    for (const count of [1, 2]) await a.saves.write(GAME_ID, save(count), members);
    await writeFile(path.join(slot(a.dir), 'head.json'), '{');
    await refresh(a);
    await openSalon(net, a, b);
    // Elle est encore sur le disque: le salon la nomme (HA01), au lieu de la dire abîmée.
    expect(note(a)).toMatchObject({
      kind: 'found',
      label: 'Compteur 2',
      current: 'Compteur 1',
    });
  });

  it('HY06: sauvegarde d’ici illisible au départ: l’hôte le lit, au lieu d’une copie sans fin', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(1), { members: [a.machineId, b.machineId] });
    await refresh(a);
    a.saves.head = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'undelivered');
    expect(note(a)).toMatchObject({ cause: 'unread' });
    expect(a.state().salon?.peerCopy).toBe('failed');
  });
});

describe('HW06, HW07, HX05: fermer Duo après la partie', () => {
  async function played() {
    const all = await pair({ timings: { exitSaveMs: 3000 } });
    await together(all.net, all.a, all.b);
    await openSalon(all.net, all.a, all.b);
    await play(all.net, all.a, all.b);
    return all;
  }

  it('l’invité attend la sauvegarde de sortie, pas la première tête venue', async () => {
    const { net, a, b } = await played();
    const write = a.saves.write.bind(a.saves);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    a.game.count = 5;
    const pause = await write(GAME_ID, save(5), { members: [a.machineId, b.machineId] });
    a.saves.write = async (...args) => {
      await gate;
      return write(...args);
    };
    a.game.count = 9;
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin chez l’invité', () => b.state().end !== null);
    // La tête d'une sauvegarde de pause arrive après la fin.
    a.liaison.sendSave({ k: 'head', game: GAME_ID, head: pause });
    await eventually(net, 'pause reçue', async () => (await current(b)) === 'Compteur 5');
    await settle(net, 200);
    expect(b.platform.busy).toBe(true);
    release();
    await eventually(net, 'sortie reçue', async () => (await current(b)) === 'Compteur 9');
    await until(net, 'libre', () => !b.platform.busy);
  });

  it('rôles échangés dans la soirée: rien à livrer chez celui qui a hébergé d’abord', async () => {
    const { net, a, b } = await played();
    a.game.count = 5;
    await backToSalon(net, a, b);
    await closeSalon(net, a, b);
    await openSalon(net, b, a);
    await play(net, b, a);
    b.game.count = 9;
    await backToSalon(net, b, a);
    await eventually(net, 'reçue', async () => (await current(a)) === 'Compteur 9');
    await until(net, 'libre', () => !a.platform.busy);
  });

  it('hôte en Duo 0.4.0: rien ne viendra, rien ne s’attend', async () => {
    vi.spyOn(NetworkLiaison.prototype, 'sendSave').mockReturnValue(true);
    const { net, a, b } = await pair({ appVersion: '0.4.0' });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    // HU04: sa partie dit quand même qui la joue, sans aucune comparaison.
    a.game.count = 2;
    await backToSalon(net, a, b);
    expect(b.platform.busy).toBe(false);
  });
});

describe('score, à la règle active', () => {
  it('le jeu de l’hôte plante: une séance de moins de 5 minutes, dite non comptée aux deux', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.stats = [{ label: 'Jours vécus', value: '3' }];
    await a.game.save('auto');
    a.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    await until(net, 'total', () =>
      [a, b].every((machine) => machine.state().salon?.total?.ignored === 1),
    );
    for (const machine of [a, b])
      expect(machine.state().salon?.total).toMatchObject({ minMinutes: 5, stats: [] });
  });
});

describe('HU04, HU05, HX06: historique', () => {
  const entry = (id: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
    schema: 1,
    matchId: id,
    gameId: GAME_ID,
    gameVersion: '1.0.0',
    play: 'session',
    role: 'host',
    endedAt: '2026-12-20T20:00:00.000Z',
    durationMs: 3_600_000,
    reason: 'stopped',
    outcome: null,
    progress: null,
    stats: [],
    ...more,
  });

  it('HU04: héberger face à un Duo 0.4.0 rattache quand même les séances 0.4', async () => {
    vi.spyOn(NetworkLiaison.prototype, 'sendSave').mockReturnValue(true);
    const dir = await tempDir('A');
    await legacy(dir, 12, 60, '2026-12-27T21:00:00.000Z');
    const { net, a, b } = await pair({ appVersion: '0.4.0' }, { a: dir });
    vi.spyOn(a.saves, 'membersOf').mockResolvedValue([a.machineId, b.machineId]);
    await a.history.record(entry('ancienne'));
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    await eventually(net, 'rattachée', async () =>
      Boolean((await a.history.all(GAME_ID))[0]?.members?.includes(b.machineId)),
    );
  });

  it('HU05: horloge d’ici revenue en arrière: les séances de l’autre passent quand même', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    const twoYears = 2 * 365 * 86_400_000;
    vi.spyOn(a.liaison, 'peerClockAheadMs').mockReturnValue(twoYears);
    const endedAt = new Date(Date.now() + twoYears - 60_000).toISOString();
    b.liaison.sendSave({
      k: 'h-entries',
      entries: [entry('vraie', { endedAt, members: [a.machineId, b.machineId] })],
    });
    await eventually(net, 'reçue', async () => (await a.history.all(GAME_ID)).length === 1);
  });

  it('HX06: un arrêt pendant une coupure reste lisible par Duo 0.4.0, et se relit juste', async () => {
    const { a } = await pair();
    await a.history.record(entry('coupee', { reason: 'disconnect-stop' }));
    const dir = path.join(a.dir, 'historique-local', GAME_ID);
    const [name] = await readdir(dir);
    const file = JSON.parse(await readFile(path.join(dir, name ?? ''), 'utf8')) as {
      reason: string;
    };
    expect(file.reason).toBe('stopped');
    expect((await a.history.recent(GAME_ID, 1))[0]?.reason).toBe('disconnect-stop');
  });
});

describe('relecture interne: chemins encore muets ou bloqués', () => {
  const abime = (machine: Machine, sha256: string): Promise<void> =>
    writeFile(path.join(slot(machine.dir), `${sha256}.json`), 'abîmée');

  it('tête illisible ici, partie plus ancienne en face: reprise, et dite aux deux', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b);
    for (const name of ['head.json', 'head.json.bak'])
      await writeFile(path.join(slot(b.dir), name), '{');
    await refresh(b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit aux deux', () => kind(a) === 'fallback' && kind(b) === 'fallback');
    expect([await current(a), await current(b)]).toEqual(['Compteur 1', 'Compteur 1']);
  });

  it('courante abîmée et parties différentes: la précédente d’ici continue, l’autre est dite', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    for (const count of [1, 2, 3]) await a.saves.write(GAME_ID, save(count), members);
    const last = await a.saves.write(GAME_ID, save(4), { ...members, over: new Date() });
    for (let count = 40; count < 49; count += 1) await b.saves.write(GAME_ID, save(count), members);
    await abime(a, last.sha256);
    await refresh(a, b);
    await together(net, a, b);
    await eventually(net, 'accord', async () => (await current(b)) === 'Compteur 3');
    expect(await current(a)).toBe('Compteur 3');
    expect((await a.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('Compteur 48');
  });

  for (const previous of [true, false])
    it(`choix à faire, courante d’ici abîmée, ${previous ? 'précédente lisible' : 'rien d’autre'}: pas de blocage`, async () => {
      const dirs = { a: await tempDir('A'), b: await tempDir('B') };
      await legacy(dirs.b, 40, 240, '2026-11-15T21:00:00.000Z');
      const { net, a, b } = await pair({}, dirs);
      if (previous) await a.saves.write(GAME_ID, save(11), { alone: true });
      const last = await a.saves.write(GAME_ID, save(12), { alone: true });
      await abime(a, last.sha256);
      await refresh(a, b);
      await together(net, a, b);
      await openSalon(net, a, b);
      if (previous) {
        await until(net, 'choix', () => kind(a) === 'choice');
        expect(await a.platform.handleIntent('salon:choose-save', { keep: 'here' })).toEqual({
          ok: true,
        });
      }
      await play(net, a, b);
      expect(a.game.count).toBe(previous ? 11 : 40);
    });

  it('une autre partie prend la place entre « C’est parti » et le lancement: retour au salon', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(1), members);
    for (const count of [40, 41, 42]) await b.saves.write(GAME_ID, save(count), members);
    await refresh(a, b);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const store = a.saves.storeRevision.bind(a.saves);
    a.saves.storeRevision = async (...args) => {
      await gate;
      await store(...args);
    };
    await together(net, a, b);
    await openSalon(net, a, b);
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'lancement', () => a.state().match !== null);
    release();
    await until(net, 'retour', () => a.state().notice !== null);
    expect(a.state().notice).toMatchObject({ kind: 'save-not-received', cause: 'replaced' });
    expect(a.game.init).toBeNull();
    await until(net, 'dit', () => kind(a) === 'conflict');
  });

  it('partie d’un autre ordinateur reprise exprès: une comparaison ne défait pas ce choix', async () => {
    const { net, a, b } = await pair();
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await a.saves.write(GAME_ID, save(3), {
      members: [a.machineId, b.machineId],
      replaces: 'replaced',
    });
    await refresh(a, b);
    await together(net, a, b);
    await eventually(net, 'commune', async () => (await current(b)) === 'Compteur 3');
    await openSalon(net, a, b);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'dit aux deux', () => kind(a) === 'elsewhere');
    await b.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 1500);
    await until(net, 'comparées', () =>
      [a, b].every((machine) => machine.state().salon?.saveSyncing === false),
    );
    expect(await current(a)).toBe('Compteur 480');
    expect(kind(a)).toBe('elsewhere');
    expect(kind(b)).toBe('elsewhere');
    // Rien à livrer: elle ne sort pas d'ici.
    expect(a.platform.busy).toBe(false);
  });

  it('« Réessayer » après l’accord: l’invité n’en garde pas un faux message', async () => {
    const { net, a, b } = await pair();
    await peerAhead(a, b);
    a.saves.storeRevision = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'unreceived' && kind(b) === 'undelivered');
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'prévenu', () => JSON.stringify(note(b)).includes('"without":true'));
    await a.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 500);
    await until(net, 'dit encore', () => kind(a) === 'unreceived' && kind(b) === 'undelivered');
    expect(note(a)).toMatchObject({ accepted: false });
    expect(note(b)).toMatchObject({ without: false });
  });

  it('copie écartée reprise: un avis déjà lu ne revient pas chez l’invité', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    // Deux divergences déjà lues: la plus récente est ensuite reprise par l'hôte.
    for (const count of [1, 2])
      await a.saves.write(GAME_ID, save(count), { ...members, replaces: 'conflict' });
    await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'conflict' });
    await refresh(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => kind(a) === 'conflict' && kind(b) === 'conflict');
    await play(net, a, b);
    await backToSalon(net, a, b);
    expect([note(a), note(b)]).toEqual([null, null]);
    await a.platform.handleIntent('end:dismiss', null);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 2');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await eventually(net, 'suivie', async () => (await current(b)) === 'Compteur 2');
    await settle(net, 500);
    expect(note(b)).toBeNull();
  });
});
