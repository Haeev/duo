// Troisième tranche du lot H: constats HS01 à HS15 et restes de HR01 à HR18 (revue du 28 décembre
// 2026, « Lot H, seconde tranche »), joués par deux plateformes ou directement sur le disque.
import { createHash } from 'node:crypto';
import { access, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalHistory, mergeEntries, type HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import { HEAD_LIMITS } from '../../src/main/data/save-head';
import { SCORE_RULES, scoreOf } from '../../src/main/data/score';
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

const HOUR = 3_600_000;
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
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
const save = (count: number, more: object = {}): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 1,
  gameVersion: '1.0.0',
  data: bytes({ count, ...more }),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const headFile = (dir: string): string => path.join(slot(dir), 'head.json');
const locked = (): Error => Object.assign(new Error('tenu'), { code: 'EBUSY' });
const labels = async (machine: Pick<Machine, 'saves'>): Promise<(string | null)[]> =>
  (await machine.saves.backups(GAME_ID)).map((copy) => copy.label);

/** Dossier tel que Duo 0.4 le laissait, une révision par contenu, la dernière en tête. */
async function legacy(dir: string, contents: readonly object[]): Promise<string[]> {
  await mkdir(slot(dir), { recursive: true });
  const shas: string[] = [];
  let size = 0;
  for (const content of contents) {
    const data = bytes(content);
    const sha = createHash('sha256').update(data).digest('hex');
    await writeFile(path.join(slot(dir), `${sha}.json`), data);
    shas.unshift(sha);
    size = data.byteLength;
  }
  await writeFile(
    headFile(dir),
    JSON.stringify({
      schema: 1,
      revision: contents.length,
      sha256: shas[0],
      label: 'Jour',
      progress: null,
      dataSchema: 1,
      gameVersion: '1.0.0',
      size,
      writtenAt: '2026-12-27T20:00:00.000Z',
      previous: shas.slice(1, 4),
    }),
  );
  return shas;
}

const entry = (id: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId: id,
  gameId: GAME_ID,
  gameVersion: '1.0.0',
  play: 'session',
  role: 'host',
  endedAt: '2026-12-20T20:00:00.000Z',
  durationMs: HOUR,
  reason: 'stopped',
  outcome: null,
  progress: null,
  stats: [],
  ...more,
});

describe('HS10: aucune révision écrite par Duo 0.4 ne disparaît', () => {
  for (const first of ['une écriture', 'une simple reconnaissance des joueurs'] as const)
    it(`rangement réussi du premier coup, après ${first}`, async () => {
      const dir = await tempDir('04');
      const shas = await legacy(
        dir,
        Array.from({ length: 8 }, (_, day) => ({ day })),
      );
      const problems: string[] = [];
      const saves = new LocalSaves(dir, (event) => problems.push(event));
      if (first !== 'une écriture')
        await saves.updateHead(GAME_ID, (head) => head && { ...head, members: ['a', 'b'] });
      for (let count = 1; count <= 6; count += 1) await saves.write(GAME_ID, save(count));
      expect(problems).toEqual([]);
      const kept = [
        ...(await readdir(slot(dir))),
        ...(await readdir(path.join(slot(dir), 'anciennes'))),
      ];
      for (const sha of shas) expect(kept).toContain(`${sha}.json`);
      // Entières, et pas de copie à moitié faite.
      for (const sha of shas) {
        const data = await readFile(path.join(slot(dir), 'anciennes', `${sha}.json`));
        expect(createHash('sha256').update(data).digest('hex')).toBe(sha);
      }
      expect(kept.filter((name) => name.endsWith('.tmp'))).toEqual([]);
    });
});

describe('HR04 et HS13: tête relue avec une date ou un numéro faux', () => {
  async function damaged(change: (head: Record<string, unknown>) => void): Promise<LocalSaves> {
    const dir = await tempDir('faux');
    const saves = new LocalSaves(dir);
    for (let count = 1; count <= 6; count += 1) await saves.write(GAME_ID, save(count));
    const head = JSON.parse(await readFile(headFile(dir), 'utf8')) as Record<string, unknown>;
    change(head);
    await writeFile(headFile(dir), JSON.stringify(head));
    await rm(`${headFile(dir)}.bak`);
    return new LocalSaves(dir);
  }

  it('une copie de secours à la date fausse ne rend pas la partie illisible', async () => {
    const saves = await damaged((head) => {
      Object.assign((head.backups as object[])[0] ?? {}, { writtenAt: 'hier' });
    });
    expect(await saves.status(GAME_ID)).toMatchObject({
      kind: 'ok',
      summary: { label: 'Compteur 6' },
    });
    expect((await saves.backups(GAME_ID)).map((copy) => copy.writtenAt)).toContain(null);
  });

  it('une copie irrécupérable est retirée, et sa révision gardée', async () => {
    let sha = '';
    const saves = await damaged((head) => {
      const [copy] = head.backups as { sha256: string; reason: string }[];
      if (copy === undefined) throw new Error('copie attendue');
      sha = copy.sha256;
      copy.reason = 'inconnue';
    });
    for (let count = 7; count <= 12; count += 1) await saves.write(GAME_ID, save(count));
    const dir = (saves as unknown as { dir: string }).dir;
    expect(await readdir(path.join(slot(dir), 'anciennes'))).toContain(`${sha}.json`);
  });

  it('un numéro faux repart du plus grand connu: la partie d’avant reste la plus récente', async () => {
    const saves = await damaged((head) => {
      head.revision = 1e21;
    });
    const next = await saves.write(GAME_ID, save(7));
    expect(next.revision).toBeGreaterThan(5);
    expect((await saves.backups(GAME_ID))[0]?.label).toBe('Compteur 6');
  });

  it('au plafond des numéros, la partie tout juste mise de côté garde sa place', async () => {
    const dir = await tempDir('plafond');
    const saves = new LocalSaves(dir);
    const floor = HEAD_LIMITS.revision;
    for (let count = 1; count <= 9; count += 1) {
      await saves.write(GAME_ID, save(count * 100), { floor });
      await saves.write(GAME_ID, save(count), { floor, replaces: 'replaced' });
      const kept = (await saves.backups(GAME_ID)).map((copy) => copy.label);
      expect(kept).toContain(`Compteur ${String(count * 100)}`);
    }
  });

  it('un numéro reçu démesuré est refusé, et ne contamine pas les nôtres', async () => {
    const { net, a, b } = await pair();
    const members = [a.machineId, b.machineId];
    await b.saves.write(GAME_ID, save(1), { members, floor: 50_000_000 });
    await b.platform.refreshSaveSummaries();
    await together(net, a, b);
    await eventually(net, 'refusé', () =>
      Promise.resolve(a.journal.some((line) => line.event === 'sync-revision-refused')),
    );
    expect(await a.saves.head(GAME_ID)).toBeNull();
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
  });
});

describe('HS11 et HS12: « mise de côté, pas effacée »', () => {
  it('courante abîmée: c’est la copie vraiment proposée qui est mise de côté', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, save(39), members);
    const broken = await a.saves.write(GAME_ID, save(40), members);
    await writeFile(path.join(slot(a.dir), `${broken.sha256}.json`), 'abîmé');
    // L'autre machine n'a rien: un Duo 0.4, ou une copie jamais arrivée.
    b.saves.storeRevision = () => Promise.reject(locked());
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'repli proposé', () => a.state().salon?.save?.label === 'Compteur 39');
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    for (let count = 1; count <= 6; count += 1) {
      a.game.count = count;
      await a.game.save('auto');
    }
    expect(await labels(a)).toContain('Compteur 39');
  });

  it('première écriture en échec pendant qu’une seconde attend', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 40;
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await play(net, a, b);
    // La première écriture échoue dans la file de l'emplacement, la seconde l'y attend déjà.
    await mkdir(`${headFile(a.dir)}.tmp`);
    a.game.count = 1;
    const first = a.game.save('auto');
    a.game.count = 2;
    const second = first.then(() => rm(`${headFile(a.dir)}.tmp`, { recursive: true }));
    const third = a.game.save('auto');
    expect(await first).toBe('write-error');
    await second;
    expect(await third).toBe('ok');
    for (let count = 3; count <= 8; count += 1) {
      a.game.count = count;
      await a.game.save('auto');
    }
    expect(await labels(a)).toContain('Compteur 40');
  });
});

describe('HR06 et HS15: copies 0.4 d’une partie avec un tiers', () => {
  it('courante avec le partenaire, précédente avec un tiers: la reprendre ne l’envoie pas', async () => {
    const dir = await tempDir('A');
    const first = await bootMachine(new SimNetwork({ seed: 1 }), 'Camille', dir);
    const other = await tempDir('B');
    const second = await bootMachine(new SimNetwork({ seed: 1 }), 'Sacha', other);
    const [me, peer] = [first.machineId, second.machineId];
    const third = '9c9c9c9c-0000-4000-8000-000000000003';
    const shas = await legacy(dir, [
      { count: 1, players: [me, third] },
      { count: 2, players: [me, third] },
      { count: 3, players: [me, peer] },
    ]);
    const { net, a, b } = await pair({}, { a: dir, b: other });
    await together(net, a, b);
    await eventually(net, 'partie commune reçue', async () =>
      Promise.resolve((await b.saves.head(GAME_ID))?.sha256 === shas[0]),
    );
    const sent = await b.saves.head(GAME_ID);
    expect(sent?.backups).toEqual([]);
    await openSalon(net, a, b);
    await a.platform.handleIntent('salon:restore-save', { id: shas[1] ?? '' });
    await settle(net, 1500);
    expect((await a.saves.head(GAME_ID))?.members).toEqual([me]);
    expect((await b.saves.head(GAME_ID))?.sha256).toBe(shas[0]);
    expect(await b.saves.revision(GAME_ID, shas[1] ?? '')).toBeNull();
  });
});

describe('HR01: chemins encore muets', () => {
  const said = (machine: Machine): unknown => machine.state().salon?.saveNote;

  it('transfert sans réponse: l’autre n’a plus la révision', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    b.saves.revision = () => Promise.resolve(null);
    await b.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    expect(said(a)).toMatchObject({ label: 'Compteur 40', cause: 'transfer' });
    await until(net, 'dit à l’invité', () => b.state().salon?.saveNote?.kind === 'undelivered');
  });

  for (const failure of ['transfert', 'écriture'] as const)
    it(`l’hôte a une partie avec un tiers, plus avancée: ${failure} en échec`, async () => {
      const { net, a, b } = await pair();
      for (let count = 1; count <= 9; count += 1)
        await a.saves.write(GAME_ID, save(count), { members: [a.machineId, 'machine-tierce'] });
      await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
      if (failure === 'transfert') b.saves.revision = () => Promise.resolve(null);
      else a.saves.storeRevision = () => Promise.reject(locked());
      for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
      await together(net, a, b);
      await openSalon(net, a, b);
      await until(net, 'dit aux deux', () =>
        [a, b].every((machine) => said(machine) !== null && said(machine) !== undefined),
      );
      expect(said(a)).toMatchObject({
        kind: 'unreceived',
        label: 'Compteur 40',
        cause: failure === 'transfert' ? 'transfer' : 'locked',
      });
      expect(said(b)).toMatchObject({ kind: 'undelivered' });
      expect((await a.platform.handleIntent('salon:ready', { ready: true })).ok).toBe(false);
    });

  it('l’autre n’arrive pas à lire sa propre sauvegarde', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    await b.platform.refreshSaveSummaries();
    const head = b.saves.head.bind(b.saves);
    b.saves.head = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    expect(said(a)).toMatchObject({ cause: 'unread', label: '', accepted: false });
    expect(said(b)).toMatchObject({ kind: 'undelivered', label: 'Compteur 40' });
    b.saves.head = head;
    await a.platform.handleIntent('salon:retry-saves', null);
    await b.platform.handleIntent('salon:retry-saves', null);
    await until(net, 'reçue', () => a.state().salon?.save?.label === 'Compteur 40');
    expect(said(a)).toBeNull();
  });

  it('attente du lancement expirée: retour au salon, rien n’est joué', async () => {
    const { net, a, b } = await pair({ timings: { syncWaitMs: 100 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparé', () => a.state().salon?.saveSyncing === false);
    // Une révision qui n'arrive jamais: ni réponse, ni refus.
    const big = await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    b.saves.revision = () => new Promise(() => undefined);
    b.liaison.sendSave({ k: 'head', game: GAME_ID, head: big });
    a.liaison.setReady(true);
    b.liaison.setReady(true);
    await until(net, 'retour', () => a.state().notice?.kind === 'save-not-received');
    expect(a.game.init).toBeNull();
    expect(await a.saves.head(GAME_ID)).toBeNull();
  });

  it('acceptée sans elle, une partie d’une version plus récente du jeu bloque toujours', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    await a.saves.write(GAME_ID, { ...save(2), gameVersion: '9.0.0' }, members);
    for (const count of [3, 4, 40]) await b.saves.write(GAME_ID, save(count), members);
    a.saves.storeRevision = () => Promise.reject(locked());
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    expect(said(a)).toEqual({ kind: 'newer', version: '9.0.0' });
    expect((await a.platform.handleIntent('salon:ready', { ready: true })).ok).toBe(false);
  });
});

describe('HS06: la veille n’est pas du jeu', () => {
  for (const announced of [true, false])
    it(`capot fermé 8 h chez l’invité, ${announced ? 'annoncé' : 'sans que le système le dise'}: durée juste chez les deux`, async () => {
      const net = new SimNetwork({ seed: 9 });
      let asleep = 0;
      const timings = { beatMs: 20 };
      const a = await bootMachine(net, 'Camille', await tempDir('A'), { deps: { timings } });
      const dirB = await tempDir('B');
      const b = await bootMachine(net, 'Sacha', dirB, {
        deps: { timings, now: () => net.clock.now() + asleep },
      });
      running = { net, machines: [a] };
      await together(net, a, b);
      await openSalon(net, a, b);
      await play(net, a, b);
      await settle(net, 4000);
      if (announced) b.platform.suspend();
      net.cut('192.168.1.10', '192.168.1.20');
      asleep = 8 * HOUR;
      await until(net, 'coupure vue', () => b.state().match?.phase === 'link-lost');
      if (announced) b.platform.wake();
      await a.platform.handleIntent('match:stop', null);
      await until(net, 'finie chez l’hôte', () => a.state().match === null);
      await shutdown(net, b);
      net.restore('192.168.1.10', '192.168.1.20');
      const again = await bootMachine(net, 'Sacha', dirB);
      running.machines.push(again);
      await together(net, a, again);
      await eventually(net, 'réunis', async () => {
        const [mine] = await a.history.all(GAME_ID);
        const [theirs] = await again.history.all(GAME_ID);
        return mine !== undefined && mine.durationMs === theirs?.durationMs;
      });
      const seen = [await a.history.all(GAME_ID), await again.history.all(GAME_ID)];
      for (const list of seen) {
        expect(list).toHaveLength(1);
        expect(list[0]?.durationMs).toBeGreaterThanOrEqual(3900);
        expect(list[0]?.durationMs).toBeLessThan(10_000);
      }
      expect(seen[0]?.[0]?.durationMs).toBe(seen[1]?.[0]?.durationMs);
    }, 15_000);

  it('à fin égale, l’heure et la durée de l’hôte l’emportent chez les deux (HS04)', () => {
    const members = ['a', 'b'];
    const host = entry('x', { members, durationMs: 90 * 60_000 });
    const guest = entry('x', {
      members,
      role: 'guest',
      durationMs: 10 * HOUR,
      endedAt: '2026-12-20T17:00:00.000Z',
    });
    const atHost = mergeEntries(host, { ...guest, role: 'host' }, 'peer');
    const atGuest = mergeEntries(guest, { ...host, role: 'guest' }, 'peer');
    for (const merged of [atHost, atGuest])
      expect(merged).toMatchObject({ durationMs: host.durationMs, endedAt: host.endedAt });
  });
});

describe('HS07, HS09, HR18: fermeture', () => {
  it('une écriture qui ne rend jamais la main n’empêche pas de fermer', async () => {
    const { net, a, b } = await pair({ timings: { closingTotalMs: 400 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.history.record = () => new Promise(() => undefined);
    await shutdown(net, a);
    expect(a.platform.interceptClose('window')).toBe(false);
    expect(a.journal.map((line) => line.event)).toContain('closing-abandoned');
    running = { net, machines: [b] };
  });

  it('arrêt du système en pleine partie: séance et sauvegarde chez les deux, sans question', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 9;
    let done = false;
    void a.platform.systemShutdown().then(() => (done = true));
    expect(a.state().quitConfirm).toBe(false);
    await until(net, 'fermée', () => done);
    for (const machine of [a, b]) {
      await eventually(
        net,
        'inscrite',
        async () => (await machine.history.all(GAME_ID)).length === 1,
      );
      expect((await machine.saves.summary(GAME_ID))?.label).toBe('Compteur 9');
    }
    expect(a.journal.map((line) => line.event)).not.toContain('closing-abandoned');
  });

  it('la croix juste après « Retour au salon » attend la sauvegarde de sortie', async () => {
    let asked = 0;
    const { net, a, b } = await pair({ requestQuit: () => (asked += 1) });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const write = a.saves.write.bind(a.saves);
    a.saves.write = async (...args) => {
      await gate;
      return write(...args);
    };
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'finie', () => a.state().match === null);
    expect(a.platform.interceptClose('window')).toBe(true);
    expect(asked).toBe(1);
    release();
    await eventually(net, 'tout rangé', () =>
      Promise.resolve(!a.platform.interceptClose('window')),
    );
  });

  it('le marqueur disparaît après une fin normale, et se met à jour à la pause (HS08)', async () => {
    const { net, a, b } = await pair();
    const file = path.join(a.dir, 'historique-local', 'en-cours.json');
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    await settle(net, 3000);
    await a.platform.handleIntent('match:pause', null);
    await eventually(net, 'à la pause', async () => {
      const live = JSON.parse(await readFile(file, 'utf8')) as HistoryEntry;
      return live.durationMs >= 3000;
    });
    await backToSalon(net, a, b);
    await expect(access(file)).rejects.toThrow();
  });
});

describe('HR13: ce qu’un plantage laisse de la séance', () => {
  it('le jeu de l’hôte plante: les jours enregistrés comptent, chez les deux', async () => {
    const { net, a, b } = await pair({ scoreRules: { sessions: 'played', minSessionMs: 0 } });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.stats = [{ label: 'Jours vécus', value: '3' }];
    await a.game.save('auto');
    // Joué depuis, jamais enregistré: la suite repartira d'avant.
    a.game.stats = [{ label: 'Jours vécus', value: '4' }];
    a.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    for (const machine of [a, b])
      await eventually(net, 'jours gardés', async () => {
        const [item] = await machine.history.all(GAME_ID);
        return item?.reason === 'crash' && item.stats[0]?.value === '3';
      });
    await openSalonTotals(net, a, b);
  });

  async function openSalonTotals(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
    await until(net, 'total', () =>
      [a, b].every((machine) => machine.state().salon?.total?.stats[0]?.value === 3),
    );
  }

  it('la règle du score tient en un réglage, dans les deux sens', () => {
    const list = [
      entry('longue', { stats: [{ label: 'Jours', value: '2' }] }),
      entry('coupée', { reason: 'crash', stats: [{ label: 'Jours', value: '5' }] }),
      entry('courte', { durationMs: 60_000, stats: [{ label: 'Jours', value: '1' }] }),
    ];
    // Le cahier validé (F08, Q5) tant que le client n'a pas répondu.
    expect(SCORE_RULES).toEqual({ sessions: 'finished', minSessionMs: 300_000 });
    expect(scoreOf(list, { ...SCORE_RULES, sessions: 'played' })).toMatchObject({
      sessions: 2,
      ignored: 1,
      minMinutes: 5,
      stats: [{ label: 'Jours', value: 7 }],
    });
    expect(scoreOf(list, SCORE_RULES)).toMatchObject({
      sessions: 2,
      ignored: 1,
      minMinutes: null,
      stats: [{ label: 'Jours', value: 3 }],
    });
  });
});

describe('HR14, HS01 à HS05: historique', () => {
  it('l’identifiant de l’autre machine a changé: rien ne disparaît, ce qu’il connaît lui revient', async () => {
    const { net, a, b } = await pair();
    const old = [a.machineId, 'ancien-ordinateur'];
    await a.history.record(entry('connue-des-deux', { members: old }));
    await a.history.record(entry('perdue-chez-lui', { members: old }));
    await b.history.record(
      entry('connue-des-deux', { members: ['ancien-ordinateur', a.machineId], role: 'guest' }),
    );
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'rattachée', () => {
      const salon = a.state().salon;
      return salon?.total?.sessions === 2 && salon.total.elsewhere === 1;
    });
    const list = await a.history.all(GAME_ID);
    expect(list.find((item) => item.matchId === 'connue-des-deux')?.members).toEqual([
      a.machineId,
      b.machineId,
    ]);
    const shown = a.state().salon?.history ?? [];
    expect(shown.map((item) => [item.matchId, item.elsewhere])).toEqual([
      ['connue-des-deux', false],
      ['perdue-chez-lui', true],
    ]);
    // Écrit sur le disque, pas seulement en mémoire.
    const reread = await new LocalHistory(a.dir).all(GAME_ID);
    expect(reread).toEqual(list);
  });

  it('HS01: une date qui n’est pas de la forme écrite par Duo est refusée', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    const good = entry('bonne', { members: [a.machineId, b.machineId] });
    for (const endedAt of ['2026-12-20T20:00:00+02:00', '2026-12-20 20:00:00Z'])
      b.liaison.sendSave({
        k: 'h-entries',
        entries: [{ ...good, matchId: 'bizarre', endedAt }],
      } as never);
    b.liaison.sendSave({ k: 'h-entries', entries: [good] });
    await eventually(net, 'bonne', async () => (await a.history.all(GAME_ID)).length === 1);
    expect(await readdir(path.join(a.dir, 'historique-local', GAME_ID))).toHaveLength(1);
  });

  for (const peerHasSave of [false, true])
    it(`HS03: séances 0.4 avec un tiers, ${peerHasSave ? 'l’autre a une partie' : 'l’autre n’a rien'}: elles ne sortent pas`, async () => {
      const dir = await tempDir('A');
      const me = (await bootMachine(new SimNetwork({ seed: 1 }), 'Camille', dir)).machineId;
      await legacy(dir, [{ count: 1, players: [me, 'un-tiers'] }]);
      const { net, a, b } = await pair({}, { a: dir });
      await a.history.record(entry('avec-un-tiers'));
      if (peerHasSave)
        await b.saves.write(GAME_ID, save(5), { members: [a.machineId, b.machineId] });
      await together(net, a, b);
      await settle(net, 2000);
      expect(await b.history.all(GAME_ID)).toEqual([]);
      expect((await a.history.all(GAME_ID))[0]?.members).toEqual([me]);
    });

  it('HS05: le dossier n’est lu qu’une fois, et pas comparé en pleine partie', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    let asked = 0;
    const send = a.liaison.sendSave.bind(a.liaison);
    a.liaison.sendSave = (message) => {
      if (message.k === 'h-list') asked += 1;
      return send(message);
    };
    net.cut('192.168.1.10', '192.168.1.20');
    await until(net, 'coupure', () => a.state().match?.phase === 'link-lost');
    net.restore('192.168.1.10', '192.168.1.20');
    await until(net, 'retour', () => a.state().match?.phase === 'paused');
    await settle(net, 1000);
    expect(asked).toBe(0);
    // Le dossier disparaît: la mémoire suffit.
    const dir = path.join(a.dir, 'historique-local', GAME_ID);
    await a.history.all(GAME_ID);
    await cp(a.dir, `${a.dir} copie`, { recursive: true });
    await rm(dir, { recursive: true, force: true });
    await backToSalon(net, a, b);
    await eventually(net, 'comparé à la fin', () => Promise.resolve(asked === 1));
    expect(await a.history.all(GAME_ID)).toHaveLength(1);
  });
});

describe('HR10', () => {
  it('Duo d’en face trop ancien: dit aussi à l’invité dont la partie est à un autre duo', async () => {
    const { net, a, b } = await pair({ appVersion: '0.4.0' });
    await b.saves.write(GAME_ID, save(5), { members: [b.machineId, 'machine-tierce'] });
    await b.platform.refreshSaveSummaries();
    a.liaison.sendSave = () => true;
    await together(net, a, b);
    await openSalon(net, a, b);
    await eventually(net, 'dit', () =>
      Promise.resolve(b.state().salon?.peerCopy === 'unsupported'),
    );
  });
});

describe('relecture de la troisième tranche', () => {
  const days = (value: string): { label: string; value: string }[] => [
    { label: 'Jours vécus', value },
  ];
  const counted = async (machine: Machine): Promise<string | undefined> =>
    (await machine.history.all(GAME_ID))[0]?.stats[0]?.value;

  it('le jeu de l’invité plante: celui de l’hôte, sain, enregistre ce que la séance compte', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.count = 9;
    a.game.stats = days('4');
    b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    await eventually(net, 'comptée', async () => (await counted(a)) === '4');
    expect((await a.saves.summary(GAME_ID))?.label).toBe('Compteur 9');
  });

  it('sauvegarde de sortie en échec: la séance ne compte que ce qui est enregistré', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.stats = days('2');
    await a.game.save('auto');
    a.game.stats = days('3');
    a.saves.write = () => Promise.reject(locked());
    await backToSalon(net, a, b);
    for (const machine of [a, b])
      await eventually(net, 'comptée', async () => (await counted(machine)) === '2');
  });

  it('plantage pendant une écriture: ses jours comptent', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.stats = days('5');
    const saved = a.game.save('auto');
    a.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    expect(await saved).toBe('ok');
    for (const machine of [a, b])
      await eventually(net, 'comptée', async () => (await counted(machine)) === '5');
  });

  it('le marqueur de partie en cours suit chaque sauvegarde', async () => {
    const { net, a, b } = await pair();
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    a.game.stats = days('6');
    await a.game.save('auto');
    await eventually(net, 'à jour', async () => {
      const file = path.join(a.dir, 'historique-local', 'en-cours.json');
      return (JSON.parse(await readFile(file, 'utf8')) as HistoryEntry).stats[0]?.value === '6';
    });
  });

  it('courante abîmée: une copie plus vieille de l’autre ne passe pas devant celle d’ici', async () => {
    const { net, a, b } = await pair();
    const members = { members: [a.machineId, b.machineId] };
    for (const count of [1, 2, 3]) await b.saves.write(GAME_ID, save(count), members);
    const head = await b.saves.head(GAME_ID);
    const data = await b.saves.revision(GAME_ID, head?.sha256 ?? '');
    if (head === null || data === null) throw new Error('partie attendue');
    await a.saves.storeRevision(GAME_ID, head.sha256, data);
    await a.saves.updateHead(GAME_ID, () => head);
    for (const count of [4, 5]) await a.saves.write(GAME_ID, save(count), members);
    const last = await a.saves.write(GAME_ID, save(6), members);
    await writeFile(path.join(slot(a.dir), `${last.sha256}.json`), 'abîmé');
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await settle(net, 1500);
    expect(a.state().salon).toMatchObject({
      save: { label: 'Compteur 5' },
      saveNote: { kind: 'fallback' },
    });
  });

  it('jouer sans la partie illisible en face s’accepte à chaque fois', async () => {
    const { net, a, b } = await pair();
    await b.saves.write(GAME_ID, save(40), { members: [a.machineId, b.machineId] });
    b.saves.head = () => Promise.reject(locked());
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dit', () => a.state().salon?.saveNote?.kind === 'unreceived');
    await a.platform.handleIntent('salon:accept-older', null);
    await play(net, a, b);
    await backToSalon(net, a, b);
    await eventually(net, 'redit', () =>
      Promise.resolve(a.state().salon?.saveNote?.kind === 'unreceived'),
    );
    expect(a.state().salon?.saveNote).toMatchObject({ accepted: false });
  });

  it('une tête abîmée reste dite après la première lecture', async () => {
    const dir = await tempDir('tete');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1));
    await writeFile(headFile(dir), '{"tronq');
    for (let times = 0; times < 3; times += 1)
      expect((await saves.status(GAME_ID)).kind).toBe('unreadable');
    await saves.write(GAME_ID, save(2));
    expect((await saves.status(GAME_ID)).kind).toBe('ok');
  });
});
