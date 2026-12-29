// Treizième tranche du lot H: constats HN et HO de la relecture du 29 décembre 2026, 10 h 20.
import { createHash } from 'node:crypto';
import { readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import * as safeWrite from '../../src/main/data/safe-write';
import { DEFAULT_SETTINGS, MachineStore } from '../../src/main/data/store';
import type { SaveNoteView } from '../../src/shared/state';
import { t, when } from '../../src/renderer/textes';
import {
  GAME_ID,
  bootMachine,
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
const compared = (net: SimNetwork, machine: Machine): Promise<void> =>
  until(net, 'comparées', () => machine.state().salon?.saveSyncing === false);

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

const found = (machine: Machine): Extract<SaveNoteView, { kind: 'found' }> | null => {
  const note = noteOf(machine);
  return note?.kind === 'found' ? note : null;
};

describe('EFFACEMENT: une sauvegarde reprise garde toujours un exemplaire', () => {
  const REPRISES = [
    ['de Duo 0.4, reprise avant d’être rangée', -35],
    ['de Duo 0.4, datée d’après la tête', 35],
  ] as const;
  for (const [name, minutes] of REPRISES)
    it(name, async () => {
      const dir = await tempDir('A');
      const saves = new LocalSaves(dir);
      const head = await saves.write(GAME_ID, save(1), BOTH);
      await as04(dir);
      await orphan(dir, 41, Date.parse(head.writtenAt) + minutes * MINUTE);
      const copy = (await saves.backups(GAME_ID)).find((item) => item.dated === true);
      const sha = copy?.sha256 ?? '';
      expect(await saves.restore(GAME_ID, sha)).not.toBeNull();
      for (const count of [50, 51, 52, 53, 54]) await saves.write(GAME_ID, save(count), BOTH);
      expect(await readdir(path.join(slot(dir), 'anciennes'))).toContain(`${sha}.json`);
      expect((await saves.backups(GAME_ID)).map((item) => item.sha256)).toContain(sha);
      expect(await saves.restore(GAME_ID, sha)).not.toBeNull();
    });

  it('retrouvée d’ici, ou précédente ordinaire: de même', async () => {
    for (const lost of [true, false]) {
      const dir = await tempDir('A');
      const saves = new LocalSaves(dir);
      const first = await saves.write(GAME_ID, save(1), BOTH);
      if (lost) await headless(saves, 41, BOTH);
      else await saves.write(GAME_ID, save(2), BOTH);
      const status = await saves.status(GAME_ID);
      const sha = lost && status.kind === 'ok' ? (status.newer?.sha256 ?? '') : first.sha256;
      await saves.restore(GAME_ID, sha);
      for (const count of [50, 51, 52, 53, 54]) await saves.write(GAME_ID, save(count), BOTH);
      expect(await readdir(path.join(slot(dir), 'anciennes'))).toContain(`${sha}.json`);
      expect((await saves.backups(GAME_ID)).map((item) => item.sha256)).toContain(sha);
    }
  });

  it('tête reçue qui remplace celle d’ici sans la citer: la nôtre est rangée, pas effacée', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const ours = await saves.write(GAME_ID, save(1), BOTH);
    const { data } = save(66);
    const sha256 = createHash('sha256').update(data).digest('hex');
    await saves.storeRevision(GAME_ID, sha256, data);
    await saves.updateHead(GAME_ID, () => ({
      ...ours,
      sha256,
      revision: 9,
      size: data.byteLength,
      ancestors: [ours.sha256],
      backups: [],
    }));
    expect(await readdir(path.join(slot(dir), 'anciennes'))).toContain(`${ours.sha256}.json`);
    expect((await saves.backups(GAME_ID)).map((item) => item.label)).toContain('Compteur 1');
  });
});

describe('HO01: reprise sans date, elle reste sans date', () => {
  it('chez l’hôte, chez l’invité, et de retour dans la liste', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(1), { ...members, now: new Date(Date.now() - DAY) });
    await as04(a.dir);
    await orphan(a.dir, 41, Date.now());
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'première copie', () => a.state().salon?.peerCopy === 'up-to-date');
    const copy = (await a.saves.backups(GAME_ID)).find((item) => item.writtenAt === null);
    const id = copy?.sha256 ?? '';
    expect((await a.platform.handleIntent('salon:restore-save', { id })).ok).toBe(true);
    await until(net, 'copiée', () => a.state().salon?.peerCopy === 'up-to-date');
    expect(a.state().salon?.save).toMatchObject({ label: t.sauvegardes.sansNom, writtenAt: 0 });
    expect(b.state().salon?.save).toMatchObject({ writtenAt: 0 });
    expect(when(0)).toBe('date inconnue');
    const other = await a.saves.write(GAME_ID, save(2), { ...members, replaces: 'replaced' });
    expect(other.label).toBe('Compteur 2');
    const back = (await a.saves.backups(GAME_ID)).find((item) => item.sha256 === id);
    expect(back).toMatchObject({ writtenAt: null });
  });
});

describe('LIMITE-1: Duo s’arrête pendant la copie', () => {
  it('la partie commune en route est retenue, même si l’autre en reprend une d’un autre duo', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await a.saves.write(GAME_ID, save(480), {
      members: [a.machineId, 'ancien-pc'],
      replaces: 'replaced',
    });
    const common = await a.saves.write(GAME_ID, save(3), { ...members, replaces: 'replaced' });
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    // Les octets ne viennent jamais, et rien ne le dit: Duo s'arrête avant.
    const send = a.liaison.sendSave.bind(a.liaison);
    let asked = false;
    a.liaison.sendSave = (message) => {
      if (message.k !== 'part') return send(message);
      asked = true;
      return true;
    };
    await together(net, a, b);
    await until(net, 'en route', () => asked);
    await shutdown(net, b);
    const foreign = (await a.saves.backups(GAME_ID)).find((item) => item.label === 'Compteur 480');
    await a.saves.restore(GAME_ID, foreign?.sha256 ?? '');
    await a.platform.refreshSaveSummaries();
    a.liaison.sendSave = send;
    const again = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, again] };
    await together(net, a, again);
    await openSalon(net, again, a);
    await compared(net, again);
    expect(noteOf(again)).toMatchObject({ kind: 'unreceived', label: common.label });
  });
});

describe('notes de passage', () => {
  it('juste après la reprise: l’accord tient, et seule la partie laissée est nommée', async () => {
    const { net, a, b } = await torn();
    await a.platform.handleIntent('salon:accept-older', null);
    await until(net, 'dite en face', () => found(b)?.missing !== undefined);
    const seen: Record<string, SaveNoteView[]> = { a: [], b: [] };
    const watch = (): boolean => {
      for (const [name, machine] of [
        ['a', a],
        ['b', b],
      ] as const) {
        const note = noteOf(machine);
        if (note?.kind === 'unreceived' || note?.kind === 'undelivered') seen[name]?.push(note);
      }
      return a.state().salon?.peerCopy === 'up-to-date';
    };
    await a.platform.handleIntent('salon:restore-save', { id: found(a)?.id ?? '' });
    watch();
    await until(net, 'copiée', watch);
    expect(seen.a?.length).toBeGreaterThan(0);
    expect(seen.b?.length).toBeGreaterThan(0);
    for (const note of seen.a ?? [])
      expect(note).toMatchObject({ kind: 'unreceived', accepted: true, label: 'Compteur 4' });
    for (const note of seen.b ?? [])
      expect(note).toMatchObject({ kind: 'undelivered', without: true, label: 'Compteur 4' });
  });
});

describe('dossier de Duo 0.4', () => {
  it('recopié: ses sauvegardes sont dans la liste dès la première ouverture', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save(1), { ...BOTH, now: new Date(Date.now() - DAY) });
    await as04(dir);
    await orphan(dir, 7, Date.now());
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', newer: null });
    expect(await saves.backups(GAME_ID)).toMatchObject([{ label: null, writtenAt: null }]);
    expect(await saves.hasMore(GAME_ID)).toBe(false);
  });

  it('HN03: une vieille sauvegarde garde le format qu’elle porte, pas celui de la tête', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    const head = await saves.write(GAME_ID, save(1), BOTH);
    await as04(dir);
    const data = new TextEncoder().encode(JSON.stringify({ schema: 3, count: 7 }));
    const file = path.join(slot(dir), `${createHash('sha256').update(data).digest('hex')}.json`);
    await writeFile(file, data);
    const at = Date.parse(head.writtenAt) / 1000 - 3600;
    await utimes(file, at, at);
    await orphan(dir, 9, Date.parse(head.writtenAt) - 2 * 60 * MINUTE);
    const formats = (await saves.backups(GAME_ID)).map((item) => item.dataSchema);
    expect(formats).toEqual([3, 7]);
  });
});

describe('horloge changée: la date fausse ne revient nulle part', () => {
  it('laissée par l’hôte, sa ligne reste sans date', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members, new Date(Date.now() - DAY));
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'dite', () => found(a)?.doubt === 'clock');
    await compared(net, a);
    await a.platform.handleIntent('salon:keep-save', { id: found(a)?.id ?? '' });
    await until(net, 'dans la liste', () =>
      (a.state().salon?.setAside ?? []).some((copy) => copy.label === 'Compteur 41'),
    );
    const copy = a.state().salon?.setAside.find((item) => item.label === 'Compteur 41');
    expect(copy).toMatchObject({ clock: true });
  });
});

describe('réglages: un rappel abîmé n’emporte rien d’autre', () => {
  it('une entrée fausse est écartée seule; les autres et les réglages restent', async () => {
    const dir = await tempDir('A');
    const store = new MachineStore(dir);
    await store.load();
    const saves = new LocalSaves(await tempDir('B'));
    const head = await saves.write(GAME_ID, save(3), BOTH);
    const good = { head: { ...head, ancestors: [], backups: [] }, other: false };
    const base = { ...DEFAULT_SETTINGS, uiScale: 1.25 as const, setupDone: true };
    await store.saveSettings({ ...base, strandedSaves: { 'jeu-essai/b': good } });
    const file = path.join(dir, 'settings.json');
    const raw = JSON.parse(await readFile(file, 'utf8')) as { strandedSaves: object };
    const broken = { ...raw, strandedSaves: { ...raw.strandedSaves, 'jeu-essai/c': { head: 1 } } };
    await writeFile(file, JSON.stringify(broken));
    const loaded = await new MachineStore(dir).load();
    if (!('settings' in loaded)) throw new Error('illisible');
    expect(loaded.settings).toMatchObject({ uiScale: 1.25, setupDone: true });
    expect(Object.keys(loaded.settings.strandedSaves)).toEqual(['jeu-essai/b']);
    // Même tout entier abîmé.
    await writeFile(file, JSON.stringify({ ...raw, strandedSaves: 'non' }));
    const after = await new MachineStore(dir).load();
    if (!('settings' in after)) throw new Error('illisible');
    expect(after.settings).toMatchObject({ uiScale: 1.25, strandedSaves: {} });
  });
});

describe('textes que rien ne gardait', () => {
  const { pasRecue, retrouvee, retrouveeDoute, retrouveeHorloge } = t.sauvegardes;
  it('HM02: partie mise de côté en face: qui héberge, et où elle se reprend', () => {
    const text = pasRecue.hote('Jour 45', 'Sacha', 'set-aside', false);
    expect(text).toMatch(/c’est à Sacha d’héberger/);
    expect(text).toMatch(/Reprendre une autre sauvegarde/);
    expect(pasRecue.court('set-aside')).not.toMatch(/ne peut pas venir ici/);
  });

  it('HM06: l’invité qui a la retrouvée lit ce qui arrive s’il reste', () => {
    for (const texts of [retrouvee, retrouveeDoute, retrouveeHorloge])
      expect(texts.iciInvite('Camille', '« Jour 41 »')).toMatch(
        /Si vous jouez depuis chez Camille, elle restera ici, mise de côté, pas effacée/,
      );
  });
});

describe('HN01: un ordinateur que Duo ne reconnaît pas', () => {
  const asked = (machine: Machine): string | null => machine.state().pairing?.code ?? null;

  /** Le Duo de Sacha a perdu la clé du duo, pas ses sauvegardes. */
  async function lostKey(): Promise<{ net: SimNetwork; a: Machine; b: Machine; sent: string[] }> {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await a.saves.write(GAME_ID, save(5), members);
    await a.platform.refreshSaveSummaries();
    await together(net, a, b);
    await until(net, 'même partie', () => a.journal.some((line) => line.event === 'duo-forme'));
    await shutdown(net, b);
    await rm(path.join(b.dir, 'reseau.json'));
    await rm(path.join(b.dir, 'reseau.json.bak'), { force: true });
    const sent: string[] = [];
    const again = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [a, again] };
    for (const machine of [a, again]) {
      const send = machine.liaison.sendSave.bind(machine.liaison);
      machine.liaison.sendSave = (message) => {
        const gone = send(message);
        if (gone) sent.push(message.k);
        return gone;
      };
    }
    await until(net, 'demandé aux deux', () => asked(a) !== null && asked(again) !== null);
    return { net, a, b: again, sent };
  }

  it('rien ne part avant les deux accords; ensuite, la soirée reprend comme avant', async () => {
    const { net, a, b, sent } = await lostKey();
    expect(asked(a)).toBe(asked(b));
    expect(a.state().pairing).toMatchObject({ kind: 'known', name: 'Sacha', open: true });
    expect(b.state().pairing).toMatchObject({ kind: 'asked', name: 'Camille', open: true });
    expect(a.state().peer.status).not.toBe('present');
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await a.platform.handleIntent('pairing:accept', { code: asked(a) ?? '' });
    await until(net, 'dit en face', () => b.state().pairing?.peerAccepted === true);
    expect(b.state().invitation).toBeNull();
    // Le vrai Duo d'en face a pu se croire à une première rencontre: rien n'en est arrivé ici.
    expect(sent.filter((kind) => kind === 'head' || kind === 'part')).toEqual([]);
    await b.platform.handleIntent('pairing:accept', { code: asked(b) ?? '' });
    await together(net, a, b);
    expect([a.state().pairing, b.state().pairing]).toEqual([null, null]);
    await until(net, 'invité', () => b.state().invitation !== null);
    await until(net, 'même partie', () => a.state().salon?.peerCopy === 'up-to-date');
  });

  it('« Plus tard »: l’accueil le rappelle, et la fenêtre se rouvre', async () => {
    const { a } = await lostKey();
    await a.platform.handleIntent('pairing:later', null);
    expect(a.state().pairing).toMatchObject({ open: false });
    await a.platform.handleIntent('pairing:open', null);
    expect(a.state().pairing).toMatchObject({ open: true });
  });

  it('codes différents: rien n’est relié, rien n’est effacé, et c’est dit', async () => {
    const { net, a, b } = await lostKey();
    const before = await a.saves.head(GAME_ID);
    await b.platform.handleIntent('pairing:refuse', null);
    await until(net, 'fini', () => a.state().pairing === null && b.state().pairing === null);
    expect(a.state().toasts.map((toast) => toast.kind)).toContain('pairing-refused');
    expect(a.state().peer.status).not.toBe('present');
    expect(await a.saves.head(GAME_ID)).toEqual(before);
    // Un refus par erreur se rattrape: l'accueil le repropose, sans fenêtre qui surgit.
    await until(net, 'reproposé', () => asked(a) !== null && asked(b) !== null, 120_000);
    expect([a.state().pairing?.open, b.state().pairing?.open]).toEqual([false, false]);
  });

  it('un oui donné à un autre code que celui de l’écran ne vaut rien', async () => {
    const { net, a } = await lostKey();
    await a.platform.handleIntent('pairing:accept', { code: '000000' });
    await settle(net, 500);
    expect(a.state().pairing?.accepted).toBe(false);
  });
});

describe('l’invité n’attend que si l’hôte a vraiment à choisir', () => {
  const chooses = (machine: Machine): boolean => machine.state().salon?.hostChooses === true;

  it('deux parties: il attend; l’hôte joue sans la sienne: il n’attend plus', async () => {
    const { net, a, b, members } = await pair();
    await a.saves.write(GAME_ID, save(10), { ...members, alone: true });
    await b.saves.write(GAME_ID, save(20), { ...members, alone: true });
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    lose(b);
    await together(net, a, b);
    await openSalon(net, a, b);
    await missing(net, a);
    await until(net, 'choix lu en face', () => kind(b) === 'choice');
    await a.platform.handleIntent('salon:accept-older', null);
    await settle(net, 500);
    expect(chooses(b)).toBe(false);
  });

  it('retrouvée d’un autre duo chez lui: l’hôte n’en sait rien, il n’attend pas', async () => {
    const { net, a, b } = await pair();
    const other = { members: [b.machineId, 'ancien-pc'] };
    await b.saves.write(GAME_ID, save(1), other);
    await headless(b.saves, 41, other);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await compared(net, a);
    await settle(net, 500);
    expect(kind(b)).toBe('found');
    expect(chooses(b)).toBe(false);
  });

  it('retrouvée chez l’hôte: il attend, jusqu’au choix', async () => {
    const { net, a, b, members } = await pair();
    await shared(a, b, members);
    await headless(a.saves, 41, members);
    for (const machine of [a, b]) await machine.platform.refreshSaveSummaries();
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'choix dit', () => chooses(b));
    expect(chooses(a)).toBe(false);
    await a.platform.handleIntent('salon:keep-save', { id: found(a)?.id ?? '' });
    await until(net, 'choisi', () => !chooses(b));
  });
});
