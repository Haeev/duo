// Douzième tranche du lot H: constats HL et HM, limites 1 et 2 de la relecture du 29 décembre 2026, 8 h 00.
import { createHash } from 'node:crypto';
import { readFile, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import { MachineStore } from '../../src/main/data/store';
import type { SaveNoteView } from '../../src/shared/state';
import { t } from '../../src/renderer/textes';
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

vi.setConfig({ testTimeout: 15_000 });

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  if (running === null) return;
  for (const machine of running.machines) await shutdown(running.net, machine);
  running = null;
});

interface Members {
  members: string[];
}

async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine; members: Members }> {
  const net = new SimNetwork({ seed: 10 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'));
  running = { net, machines: [a, b] };
  return { net, a, b, members: { members: [a.machineId, b.machineId] } };
}

const BOTH = { members: ['machine-du-mac', 'machine-du-pc'] };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const save = (count: number): SaveWrite => ({
  label: `Compteur ${String(count)}`,
  progress: 0.5,
  dataSchema: 7,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ count })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const failure = (code: string): Error => Object.assign(new Error(code), { code });
const noteOf = (machine: Machine): SaveNoteView | null => machine.state().salon?.saveNote ?? null;
const kind = (machine: Machine): string | null => noteOf(machine)?.kind ?? null;
const ready = async (machine: Machine): Promise<boolean> =>
  (await machine.platform.handleIntent('salon:ready', { ready: true })).ok;
const compared = (net: SimNetwork, machine: Machine): Promise<void> =>
  until(net, 'comparées', () => machine.state().salon?.saveSyncing === false);

async function strandedOn(dir: string): Promise<unknown[]> {
  const loaded = await new MachineStore(dir).load();
  return 'settings' in loaded ? Object.values(loaded.settings.strandedSaves) : [];
}

async function arrived(net: SimNetwork, machine: Machine, label: string): Promise<void> {
  const start = Date.now();
  const here = async (): Promise<boolean> =>
    (await machine.saves.head(GAME_ID))?.label === label ||
    (await machine.saves.backups(GAME_ID)).some((copy) => copy.label === label);
  while (!(await here())) {
    if (Date.now() - start > 6000) throw new Error(`jamais arrivée: ${label}`);
    await settle(net, 50);
  }
}

/** Noté dès l'attente, effacé à l'arrivée: le disque suit, un peu plus tard. */
async function notedOnly(net: SimNetwork, machine: Machine, count: number): Promise<void> {
  const start = Date.now();
  while ((await strandedOn(machine.dir)).length !== count) {
    if (Date.now() - start > 6000) throw new Error(`manques notés: jamais ${String(count)}`);
    await settle(net, 50);
  }
}

const sayYes = (machine: Machine): Promise<unknown> =>
  machine.platform.handleIntent('pairing:accept', { code: machine.state().pairing?.code ?? '' });

/** Un ordinateur inconnu en face d'un partenaire connu: le même code s'affiche des deux côtés. */
async function sameCode(net: SimNetwork, one: Machine, two: Machine): Promise<void> {
  const code = (machine: Machine): string | null => machine.state().pairing?.code ?? null;
  await until(net, 'même code', () => code(one) !== null && code(one) === code(two));
}

/** Écrit la révision et sa fiche, mais pas la tête: `head.json` est tenu par un autre programme. */
async function headless(saves: LocalSaves, count: number, members: Members, now?: Date) {
  const held = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
  await expect(
    saves.write(GAME_ID, save(count), { ...members, ...(now === undefined ? {} : { now }) }),
  ).rejects.toThrow();
  held.mockRestore();
}

/** La même partie sur les deux machines. */
async function shared(a: Machine, b: Machine, members: Members): Promise<void> {
  const base = await b.saves.write(GAME_ID, save(1), members);
  await a.saves.storeRevision(GAME_ID, base.sha256, save(1).data);
  await a.saves.updateHead(GAME_ID, () => base);
}

/** Tête comme Duo 0.4 l'écrivait: ni joueurs, ni lignée, ni fiches. */
async function as04(dir: string): Promise<void> {
  const file = path.join(slot(dir), 'head.json');
  const bare = Object.fromEntries(
    Object.entries(JSON.parse(await readFile(file, 'utf8')) as object).filter(
      ([key]) => !['backups', 'ancestors', 'members', 'alone'].includes(key),
    ),
  );
  await writeFile(file, JSON.stringify(bare));
  await rm(path.join(slot(dir), 'fiches'), { recursive: true, force: true });
}

/** Une révision sans fiche, dont le fichier porte cette date. */
async function orphan(dir: string, count: number, at: number): Promise<void> {
  const { data } = save(count);
  const file = path.join(slot(dir), `${createHash('sha256').update(data).digest('hex')}.json`);
  await writeFile(file, data);
  await utimes(file, at / 1000, at / 1000);
}

const missing = async (net: SimNetwork, machine: Machine): Promise<void> => {
  await until(net, 'pas reçue', () => kind(machine) === 'unreceived');
  await compared(net, machine);
};

/** Les octets de cette machine n'arrivent plus en face; ses fichiers, eux, sont sains. */
function lose(machine: Machine): () => void {
  const send = machine.liaison.sendSave.bind(machine.liaison);
  machine.liaison.sendSave = (message) =>
    send(message.k === 'part' ? { k: 'missing', game: message.game, sha: message.sha } : message);
  return () => {
    machine.liaison.sendSave = send;
  };
}

/** Retrouvée ici (41), partie plus avancée en face (4), dont les octets n'arrivent pas. */
async function torn() {
  const all = await pair();
  const { net, a, b, members } = all;
  await shared(a, b, members);
  await headless(a.saves, 41, members);
  for (const count of [2, 3, 4]) await b.saves.write(GAME_ID, save(count), members);
  for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
  lose(b);
  await together(net, a, b);
  await openSalon(net, a, b);
  await missing(net, a);
  return all;
}

/** L'hôte a repris une partie d'un autre duo; la commune (3), plus avancée, n'est pas arrivée. */
async function kept() {
  const all = await pair();
  const { net, a, b, members } = all;
  await shared(a, b, members);
  await a.saves.write(GAME_ID, save(480), {
    members: [a.machineId, 'ancien-pc'],
    replaces: 'replaced',
  });
  await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
  for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
  const heal = lose(a);
  await together(net, a, b);
  await openSalon(net, a, b);
  await missing(net, b);
  await compared(net, a);
  heal();
  const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
  const id = copy?.sha256 ?? '';
  expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
  await until(net, 'dit', () => kind(b) === 'elsewhere');
  return all;
}

const found = (machine: Machine): Extract<SaveNoteView, { kind: 'found' }> | null => {
  const note = noteOf(machine);
  return note?.kind === 'found' ? note : null;
};

describe('une sauvegarde qui n’a que sa date', () => {
  it('HM01: elle n’est jamais dite plus avancée que la partie en cours', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    await orphan(dir, 41, Date.parse(head.writtenAt) + 40 * MINUTE);
    const copies = await saves.backups(GAME_ID);
    expect(copies).toMatchObject([{ dated: true, ahead: false }]);
  });

  it('LIMITE-2: horloge reculée sous Duo 0.4: dans la liste, jamais proposée, reprenable', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    await orphan(dir, 41, Date.parse(head.writtenAt) - 35 * MINUTE);
    for (const round of [0, 1]) {
      expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', newer: null });
      const copy = (await saves.backups(GAME_ID)).find((item) => item.dated === true);
      expect(copy).toMatchObject({ label: null, ahead: false });
      // Une soirée passe: la révision part dans `anciennes/`, et garde sa ligne.
      if (round === 0) await saves.write(GAME_ID, save(2), BOTH);
      else expect(await saves.restore(GAME_ID, copy?.sha256 ?? '')).not.toBeNull();
    }
    expect((await saves.read(GAME_ID))?.data).toEqual(save(41).data);
  });

  it('LIMITE-2: dossier recopié: dans la liste, sans date', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), { ...BOTH, now: new Date(Date.now() - DAY) });
    await as04(dir);
    await orphan(dir, 7, Date.now());
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', newer: null });
    expect(await saves.backups(GAME_ID)).toMatchObject([{ label: null, writtenAt: null }]);
    await saves.write(GAME_ID, save(2), BOTH);
    const copy = (await saves.backups(GAME_ID)).find((item) => item.dated === true);
    expect(copy).toMatchObject({ label: null, writtenAt: null, ahead: false });
    expect(await saves.restore(GAME_ID, copy?.sha256 ?? '')).not.toBeNull();
  });

  it('LIMITE-2: des centaines de vieilles: trente au plus, et la fenêtre dit qu’il en reste', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    for (let k = 0; k < 40; k += 1)
      await orphan(dir, 100 + k, Date.parse(head.writtenAt) - (k + 1) * MINUTE);
    const copies = await saves.backups(GAME_ID);
    expect(copies).toHaveLength(30);
    expect(copies[0]?.writtenAt).toBe(new Date(Date.parse(head.writtenAt) - MINUTE).toISOString());
    expect(await saves.hasMore(GAME_ID)).toBe(true);
  });
});

describe('LIMITE-1: le manque survit à la fermeture de Duo', () => {
  it('Duo relancé: celui qui héberge le lit encore; la partie commune revenue, plus rien', async () => {
    const { net, a, b } = await kept();
    await shutdown(net, b);
    const again = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, again] };
    await together(net, a, again);
    await a.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, again, a);
    await compared(net, again);
    expect(noteOf(again)).toMatchObject({ kind: 'unreceived', label: 'Compteur 3' });
    await again.platform.handleIntent('salon:close', null);
    await settle(net, 300);
    await openSalon(net, a, again);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 3');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    await compared(net, again);
    expect(kind(again)).not.toBe('unreceived');
    await notedOnly(net, again, 0);
    const loaded = await new MachineStore(again.dir).load();
    expect('settings' in loaded ? loaded.settings.strandedSaves : null).toEqual({});
  });

  it('un autre ordinateur en face: ce manque-là ne le regarde pas', async () => {
    const { net, a, b } = await kept();
    await shutdown(net, a);
    const other = await bootMachine(net, 'Camille', await tempDir('C'));
    await other.saves.write(GAME_ID, save(700), { members: [other.machineId, 'ancien-pc'] });
    await other.platform.refreshSaveSummaries();
    running = { net, machines: [other, b] };
    await sameCode(net, other, b);
    for (const machine of [other, b]) await sayYes(machine);
    await together(net, other, b);
    await openSalon(net, b, other);
    await compared(net, b);
    expect(kind(b)).not.toBe('unreceived');
    // Même quand il propose à son tour une partie commune: le manque des deux joueurs reste noté.
    await other.saves.write(GAME_ID, save(701), {
      members: [other.machineId, b.machineId],
      replaces: 'replaced',
    });
    await other.platform.refreshSaveSummaries();
    await b.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 1000);
    await arrived(net, b, 'Compteur 701');
    await notedOnly(net, b, 1);
    const loaded = await new MachineStore(b.dir).load();
    const noted = 'settings' in loaded ? Object.values(loaded.settings.strandedSaves) : [];
    expect(noted).toMatchObject([{ head: { label: 'Compteur 3' } }]);
  });

  it('Duo arrêté pendant la copie, deux manques sur le disque: au retour, aucun de trop', async () => {
    const { net, a, b } = await kept();
    await shutdown(net, a);
    const other = await bootMachine(net, 'Camille', await tempDir('C'));
    const common = { members: [other.machineId, b.machineId] };
    await other.saves.write(GAME_ID, save(701), common);
    await other.platform.refreshSaveSummaries();
    running = { net, machines: [other, b] };
    // La partie de cet ordinateur est annoncée, et ses octets n'arrivent jamais.
    const send = other.liaison.sendSave.bind(other.liaison);
    other.liaison.sendSave = (message) => message.k === 'part' || send(message);
    await sameCode(net, other, b);
    for (const machine of [other, b]) await sayYes(machine);
    await together(net, other, b);
    await notedOnly(net, b, 2);
    for (const machine of [b, other]) await shutdown(net, machine);
    expect(await strandedOn(b.dir)).toHaveLength(2);

    const [again, back] = [
      await bootMachine(net, 'Camille', other.dir),
      await bootMachine(net, 'Sacha', b.dir),
    ];
    running = { net, machines: [again, back] };
    await together(net, again, back);
    await openSalon(net, again, back);
    await compared(net, again);
    await notedOnly(net, back, 1);
    // Reste celui de l'autre ordinateur, qui n'est toujours pas arrivé; rien n'est dit face à celui-ci.
    expect(await strandedOn(b.dir)).toMatchObject([{ head: { label: 'Compteur 3' } }]);
    expect([kind(again), kind(back)]).not.toContain('unreceived');
    const copies = (await back.saves.backups(GAME_ID)).map((copy) => copy.label);
    expect([(await back.saves.head(GAME_ID))?.label, ...copies]).toContain('Compteur 701');
  });

  it('sans accord, ou codes différents: ni salon, ni sauvegarde, ni séance ne passe', async () => {
    const { net, a, b } = await kept();
    await shutdown(net, a);
    const memory = async (): Promise<unknown> => {
      const read = JSON.parse(await readFile(path.join(b.dir, 'reseau.json'), 'utf8')) as {
        pairings: unknown;
      };
      return read.pairings;
    };
    const key = await memory();
    const other = await bootMachine(net, 'Camille', await tempDir('C'));
    await other.saves.write(GAME_ID, save(700), { members: [other.machineId, b.machineId] });
    await other.platform.refreshSaveSummaries();
    running = { net, machines: [other, b] };
    const head = await b.saves.head(GAME_ID);
    const got: string[] = [];
    b.liaison.subscribe((event) => {
      if (['save', 'game', 'connected'].includes(event.type)) got.push(event.type);
    });
    await sameCode(net, other, b);
    got.length = 0;
    const passed: boolean[] = [];
    const nothing = async (): Promise<void> => {
      await settle(net, 3000);
      passed.push(
        b.liaison.sendSave({ k: 'compare', n: 1 }),
        other.liaison.sendSave({ k: 'compare', n: 1 }),
        b.liaison.sendSave({ k: 'h-list' }),
        other.liaison.sendSave({ k: 'h-list' }),
      );
      expect(passed).not.toContain(true);
      expect(got).toEqual([]);
      expect(b.state().peer.status).not.toBe('present');
      expect(other.state().invitation).toBeNull();
      expect(await b.saves.head(GAME_ID)).toEqual(head);
      expect(await memory()).toEqual(key);
    };
    await b.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await nothing();
    // Un seul des deux dit oui: toujours rien.
    await sayYes(other);
    await nothing();
    // Les codes différaient: tout se ferme, et ne se redemande pas.
    await b.platform.handleIntent('pairing:refuse', null);
    await until(net, 'fermé', () => b.state().pairing === null && other.state().pairing === null);
    await nothing();
    expect([b.state().pairing, other.state().pairing]).toEqual([null, null]);
  });
});

describe('les deux salons, la même histoire', () => {
  it('HL01: tête reçue mais pas écrite chez l’invité: sa soirée plus avancée est dite aux deux', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    const held = vi.spyOn(safeWrite, 'writeJsonSafe').mockRejectedValue(failure('EBUSY'));
    await expect(b.saves.write(GAME_ID, save(41), { ...members, floor: 5 })).rejects.toThrow();
    held.mockRestore();
    const theirs = await a.saves.write(GAME_ID, save(2), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    b.saves.updateHead = async (gameId, change) => {
      // Seul le disque de l'invité refuse: l'hôte écrit au même moment, par le même module.
      const real = safeWrite.writeJsonSafe;
      const spy = vi
        .spyOn(safeWrite, 'writeJsonSafe')
        .mockImplementation((file, ...rest) =>
          file.startsWith(b.dir) ? Promise.reject(failure('EBUSY')) : real(file, ...rest),
        );
      try {
        return await LocalSaves.prototype.updateHead.call(b.saves, gameId, change);
      } finally {
        spy.mockRestore();
      }
    };
    await together(net, a, b);
    await openSalon(net, a, b);
    await compared(net, a);
    // Reçue sans pouvoir s'écrire: ses octets sont là, la tête non.
    await eventually(net, 'octets reçus', async () => {
      const read = await b.saves.status(GAME_ID);
      return read.kind === 'ok' && read.newerAll.some((copy) => copy.sha256 === theirs.sha256);
    });
    await b.platform.refreshSaveSummaries();
    await until(net, 'dite', () => found(a)?.label === 'Compteur 41');
    const status = await b.saves.status(GAME_ID);
    expect(status).toMatchObject({
      newerAll: [{ sha256: theirs.sha256 }, { label: 'Compteur 41' }],
    });
    expect(found(a)).toMatchObject({ where: 'there', label: 'Compteur 41' });
    expect(await ready(a)).toBe(false);
  });

  it('HL02: partie reprise en face, pas arrivée: la vraie raison, et « Réessayer »', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(5), members);
    await a.saves.write(GAME_ID, save(480), {
      members: [a.machineId, 'ancien-pc'],
      replaces: 'replaced',
    });
    await b.saves.write(GAME_ID, save(1), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'prise', () => a.state().salon?.save?.label === 'Compteur 1');
    await compared(net, a);
    lose(a);
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 5');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'pas reçue', () => kind(b) === 'unreceived');
    expect(noteOf(b)).toMatchObject({ cause: 'transfer', label: 'Compteur 5' });
  });

  it('HL03: une retrouvée laissée compte encore: l’autre n’est pas dite la plus récente', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    await headless(b.saves, 42, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'première', () => found(a)?.label === 'Compteur 41');
    await compared(net, a);
    await a.platform.handleIntent('salon:keep-save', { id: found(a)?.id ?? '' });
    await until(net, 'seconde', () => found(a)?.label === 'Compteur 42');
    expect(noteOf(a)).not.toHaveProperty('latest');
  });

  it('« la plus récente » ne se dit pas à côté d’une partie différente, écartée à l’instant', async () => {
    const { net, a, b, members } = await pair();
    for (const count of [3, 4, 5]) await a.saves.write(GAME_ID, save(count), members);
    await headless(a.saves, 41, members);
    await b.saves.write(GAME_ID, save(7), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'retrouvée', () => kind(a) === 'found');
    await until(net, 'écartée', () => a.journal.some((line) => line.event === 'sync-conflict'));
    await compared(net, a);
    await settle(net, 300);
    expect(found(a)?.label).toBe('Compteur 41');
    expect(noteOf(a)).not.toHaveProperty('latest');
  });

  it('HL04: après « garder », l’invité suit l’hôte sur la note suivante', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await as04(a.dir);
    const head = await a.saves.head(GAME_ID);
    await orphan(a.dir, 9, Date.parse(head?.writtenAt ?? '') + 60 * MINUTE);
    await headless(b.saves, 41, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'la vraie suite', () => found(a)?.label === 'Compteur 41');
    await compared(net, a);
    await a.platform.handleIntent('salon:keep-save', { id: found(a)?.id ?? '' });
    await until(net, 'la suivante', () => found(a)?.doubt === 'date');
    await until(net, 'la même en face', () => found(b)?.doubt === 'date');
    expect(found(b)).toMatchObject({ where: 'there', id: found(a)?.id });
  });

  it('HL05: la note a changé juste avant le clic: rien n’est écarté sans avoir été lu', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite', () => kind(a) === 'found');
    await compared(net, a);
    const other = 'f'.repeat(64);
    expect((await a.platform.handleIntent('salon:keep-save', { id: other })).ok).toBe(false);
    expect(kind(a)).toBe('found');
    expect((await a.platform.handleIntent('salon:keep-save', { id: found(a)?.id ?? '' })).ok).toBe(
      true,
    );
    expect(kind(a)).not.toBe('found');
  });

  it('HL06: invité sans sauvegarde, après « Réessayer »: il lit encore quelle partie se joue', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(480), { members: [a.machineId, 'ancien-pc'] });
    await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
    await a.platform.refreshSaveSummaries();
    const heal = lose(a);
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, b);
    await compared(net, a);
    heal();
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
    await a.platform.handleIntent('salon:restore-save', { id: copy?.sha256 ?? '' });
    await until(net, 'dit', () => kind(b) === 'elsewhere');
    await b.platform.handleIntent('salon:retry-saves', null);
    await settle(net, 500);
    await compared(net, b);
    expect(kind(b)).toBe('elsewhere');
  });

  it('HM03: tête refusée: les deux lisent que c’est le Duo de l’hôte qui n’a pas pu la lire', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await b.saves.write(GAME_ID, save(2), members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(
        message.k === 'head' ? { ...message, head: { ...message.head, revision: -1 } } : message,
      );
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, a);
    expect(noteOf(a)).toMatchObject({ refused: true });
    await until(net, 'dit en face', () => kind(b) === 'undelivered');
    expect(noteOf(b)).toMatchObject({ cause: 'other' });
    const { pasRecue } = t.sauvegardes;
    expect(pasRecue.refusee('Sacha')).toMatch(/ce Duo n’a pas pu la lire/);
    expect(pasRecue.pasLivree('Jour 45', 'Camille', 'other')).toMatch(/Duo de Camille n’a pas pu/);
  });

  it('retrouvée choisie après « Jouer sans elle »: une fois copiée, les deux lisent la même suite', async () => {
    const { net, a, b } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    await a.platform.handleIntent('salon:restore-save', { id: found(a)?.id ?? '' });
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    const sides = { kind: 'conflict', kept: 'Compteur 41', other: 'Compteur 4' };
    await until(net, 'dite aux deux', () => kind(a) === 'conflict' && kind(b) === 'conflict');
    expect(noteOf(a)).toMatchObject(sides);
    expect(noteOf(b)).toMatchObject(sides);
    expect((await b.saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('Compteur 4');
  });

  it('notes de passage: justes tant qu’elles durent, jamais affichées une fois la copie arrivée', async () => {
    const { net, a, b } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    await a.platform.handleIntent('salon:restore-save', { id: found(a)?.id ?? '' });
    const passing = ['unreceived', 'undelivered', 'found'];
    const seen: SaveNoteView[] = [];
    const settled = (): boolean => {
      for (const machine of [a, b]) {
        const note = noteOf(machine);
        if (note !== null && note.kind !== 'found' && passing.includes(note.kind)) seen.push(note);
      }
      return (
        a.state().salon?.peerCopy === 'up-to-date' &&
        [a, b].every((machine) => !passing.includes(kind(machine) ?? ''))
      );
    };
    await until(net, 'copiée, et les notes parties', settled);
    // Elles ne nommaient que la partie laissée, jamais celle que l'on va jouer.
    for (const note of seen) expect(note).toMatchObject({ label: 'Compteur 4' });
    for (let round = 0; round < 6; round += 1) {
      await settle(net, 1000);
      for (const machine of [a, b]) expect(passing).not.toContain(kind(machine));
    }
  });

  it('HM07: « Jouer sans elle »: les deux lisent que la partie laissée est plus avancée', async () => {
    const { net, a, b } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dite en face', () => found(b)?.missing !== undefined);
    expect(found(a)?.missing).toMatchObject({ label: 'Compteur 4', rank: 'ahead' });
    expect(found(b)?.missing).toMatchObject({ label: 'Compteur 4', rank: 'ahead' });
  });
});
