// Cinquième tranche du lot H: constats HV, HW, HX et HY de la relecture du 28 décembre 2026,
// 23 h 15. Règle de fond: Duo n'efface jamais une partie que les joueurs n'ont pas choisi
// d'effacer, et n'en remplace jamais une sans que les deux salons le disent.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import { HEAD_LIMITS, mergeHeads, type SaveHead } from '../../src/main/data/save-head';
import { GAME_ID, tempDir } from './aides-plateforme';

afterEach(() => {
  vi.restoreAllMocks();
});

const [MAC, PC] = ['machine-du-mac', 'machine-du-pc'];
const BOTH = { members: [MAC, PC] };
const save = (label: string): SaveWrite => ({
  label,
  progress: 0.5,
  dataSchema: 1,
  gameVersion: '1.0.0',
  data: new TextEncoder().encode(JSON.stringify({ label })),
});
const slot = (dir: string): string => path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
const files = async (dir: string): Promise<string[]> => [
  ...(await readdir(slot(dir))),
  ...(await readdir(path.join(slot(dir), 'anciennes')).catch(() => [])),
];

/** Remet d'accord deux dossiers, comme deux Duo reliés: contenus d'abord, puis la tête commune. */
async function agree(a: LocalSaves, b: LocalSaves): Promise<SaveHead> {
  const [first, second] = [await a.head(GAME_ID), await b.head(GAME_ID)];
  if (first === null || second === null) throw new Error('sauvegarde absente');
  const { head } = mergeHeads(first, second);
  for (const [from, to] of [
    [a, b],
    [b, a],
  ] as const)
    for (const { sha256 } of [head, ...head.backups]) {
      const data = await from.revision(GAME_ID, sha256);
      if (data !== null) await to.storeRevision(GAME_ID, sha256, data);
    }
  for (const saves of [a, b]) await saves.updateHead(GAME_ID, () => head);
  return head;
}

describe('HV01, HV02: une partie mise de côté ne s’efface jamais', () => {
  it('deux divergences rapprochées: la première partie écartée reste citée et présente', async () => {
    const dirs = [await tempDir('A'), await tempDir('B')] as const;
    const [mac, pc] = [new LocalSaves(dirs[0]), new LocalSaves(dirs[1])];
    for (const day of [1, 2, 3]) await mac.write(GAME_ID, save(`M${String(day)}`), BOTH);
    const aside = await pc.write(GAME_ID, save('Q'), BOTH);
    await agree(mac, pc);
    // Chacun continue de son côté: M d'un côté, N de l'autre, qui l'emporte.
    await mac.write(GAME_ID, save('M4'), BOTH);
    for (const day of [1, 2, 3]) await pc.write(GAME_ID, save(`N${String(day)}`), BOTH);
    const head = await agree(mac, pc);
    expect(head.label).toBe('N3');
    expect(head.backups.map((copy) => copy.label)).toEqual(expect.arrayContaining(['Q', 'M4']));
    for (const dir of dirs) expect(await files(dir)).toContain(`${aside.sha256}.json`);
  });

  for (const reason of ['replaced', 'conflict'] as const)
    it(`une copie « ${reason} » qui perd sa place part dans anciennes/`, async () => {
      const dir = await tempDir('A');
      const saves = new LocalSaves(dir);
      const first = await saves.write(GAME_ID, save('60 heures'), BOTH);
      for (let game = 0; game <= HEAD_LIMITS.setAside; game += 1)
        await saves.write(GAME_ID, save(`essai ${String(game)}`), { ...BOTH, replaces: reason });
      const head = await saves.head(GAME_ID);
      expect(head?.backups.map((copy) => copy.label)).not.toContain('60 heures');
      expect(await readdir(path.join(slot(dir), 'anciennes'))).toEqual([`${first.sha256}.json`]);
    });

  it('la partie écartée garde sa place même face à cinq copies plus récentes', async () => {
    const mac = new LocalSaves(await tempDir('A'));
    const dir = await tempDir('B');
    const pc = new LocalSaves(dir);
    for (let game = 0; game < 8; game += 1)
      await mac.write(GAME_ID, save(`essai ${String(game)}`), { ...BOTH, replaces: 'replaced' });
    const mine = await mac.head(GAME_ID);
    if (mine === null) throw new Error('sauvegarde absente');
    await mac.updateHead(GAME_ID, () => ({
      ...mine,
      backups: mine.backups.map((copy) => ({ ...copy, at: mine.revision, revision: 9 })),
    }));
    const lost = await pc.write(GAME_ID, save('seule partie du PC'), BOTH);
    const head = await agree(mac, pc);
    expect(head.backups.map((copy) => copy.sha256)).toContain(lost.sha256);
    expect(await files(dir)).toContain(`${lost.sha256}.json`);
  });
});

describe('règles de l’accord entre deux têtes', () => {
  const chain = async (dir: string, labels: readonly string[]): Promise<LocalSaves> => {
    const saves = new LocalSaves(dir);
    for (const label of labels) await saves.write(GAME_ID, save(label), BOTH);
    return saves;
  };
  const headOf = async (saves: LocalSaves): Promise<SaveHead> => {
    const head = await saves.head(GAME_ID);
    if (head === null) throw new Error('sauvegarde absente');
    return head;
  };

  it('HV09, HW08: cent sauvegardes de retard restent un simple rattrapage', async () => {
    const saves = await chain(await tempDir('A'), ['départ']);
    const late = await headOf(saves);
    for (let count = 0; count < 100; count += 1)
      await saves.write(GAME_ID, save(`suite ${String(count)}`), BOTH);
    expect(mergeHeads(late, await headOf(saves)).relation).toBe('second');
  });

  it('HV08: une sauvegarde reprise exprès n’est pas annulée par celle qui en descend', async () => {
    const [here, there] = [await tempDir('A'), await tempDir('B')];
    const mac = await chain(here, ['478', '480']);
    const pc = await chain(there, ['478', '480', '485']);
    const old = (await headOf(mac)).backups[0];
    const restored = await mac.restore(GAME_ID, old?.sha256 ?? '', (await headOf(pc)).revision);
    if (restored === null) throw new Error('copie non reprise');
    const merge = mergeHeads(restored, await headOf(pc));
    expect(merge).toMatchObject({ relation: 'diverged', winner: 'first', head: { label: '478' } });
    expect(merge.head.backups).toContainEqual(
      expect.objectContaining({ label: '485', reason: 'conflict' }),
    );
    // Une fois d'accord, la suite redevient un rattrapage ordinaire, des deux côtés.
    const both = await agree(mac, pc);
    await pc.write(GAME_ID, save('479 bis'), BOTH);
    expect(mergeHeads(both, await headOf(pc)).relation).toBe('second');
  });

  it('HV06: la dernière soirée jouée sans l’autre partie l’emporte, quels que soient les numéros', async () => {
    const mac = await chain(await tempDir('A'), ['commune']);
    const pc = await chain(await tempDir('B'), ['commune', 'suite du PC']);
    const first = new Date('2026-12-26T20:00:00.000Z');
    const second = new Date('2026-12-27T20:00:00.000Z');
    await mac.write(GAME_ID, save('soir 1'), { ...BOTH, floor: 10_500, over: first });
    await pc.write(GAME_ID, save('soir 2'), { ...BOTH, floor: 10_200, over: second });
    const [one, two] = [await headOf(mac), await headOf(pc)];
    const merge = mergeHeads(one, two);
    expect(merge).toMatchObject({ winner: 'second', head: { label: 'soir 2' } });
    expect(merge.head.revision).toBeGreaterThan(one.revision);
    expect(mergeHeads(two, one).head).toEqual(merge.head);
    expect(mergeHeads(merge.head, one).head).toEqual(merge.head);
  });
});

describe('HT03, HV07: ce qui est abîmé se dit', () => {
  it('révision abîmée au moment de la ranger: une ligne au journal', async () => {
    const dir = await tempDir('A');
    const problems: string[] = [];
    const saves = new LocalSaves(dir, (event) => problems.push(event));
    const old = await saves.write(GAME_ID, save('ancienne'), BOTH);
    const file = path.join(slot(dir), 'head.json');
    const { previous, backups, ancestors, ...legacy } = JSON.parse(
      JSON.stringify({ ...old, previous: [] }),
    ) as Record<string, unknown>;
    expect([previous, backups, ancestors]).toBeDefined();
    await writeFile(file, JSON.stringify({ ...legacy, previous: [] }));
    await writeFile(path.join(slot(dir), `${old.sha256}.json`), 'abîmée');
    await saves.write(GAME_ID, save('suite'), BOTH);
    expect(problems).toContain('archive-damaged');
  });

  it('tête revenue de sa copie: le salon le sait jusqu’à la sauvegarde suivante', async () => {
    const dir = await tempDir('A');
    const problems: string[] = [];
    const saves = new LocalSaves(dir, (event) => problems.push(event));
    for (const label of ['1', '2']) await saves.write(GAME_ID, save(label), BOTH);
    await writeFile(path.join(slot(dir), 'head.json'), '{');
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', recovered: true });
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', recovered: true });
    expect(problems.filter((event) => event === 'head-recovered')).toHaveLength(1);
    await saves.write(GAME_ID, save('3'), BOTH);
    expect(await saves.status(GAME_ID)).toMatchObject({ kind: 'ok', recovered: false });
  });
});

describe('relecture interne: copies et places', () => {
  it('les précédentes d’une partie écartée ne prennent pas celles de la partie qui continue', async () => {
    const [mac, pc] = [new LocalSaves(await tempDir('A')), new LocalSaves(await tempDir('B'))];
    for (const day of [1, 2, 3]) await mac.write(GAME_ID, save(`M${String(day)}`), BOTH);
    await mac.write(GAME_ID, save('M4'), { ...BOTH, over: new Date() });
    for (let day = 1; day <= 9; day += 1) await pc.write(GAME_ID, save(`P${String(day)}`), BOTH);
    const head = await agree(mac, pc);
    expect(head.label).toBe('M4');
    const previous = head.backups.filter((copy) => copy.reason === 'previous');
    expect(previous.map((copy) => copy.label)).toEqual(['M3', 'M2', 'M1']);
  });

  it('partie neuve abîmée: la précédente d’une autre partie ne se fait pas passer pour elle', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    for (const day of [1, 2]) await saves.write(GAME_ID, save(`ancienne ${String(day)}`), BOTH);
    const fresh = await saves.write(GAME_ID, save('neuve'), { ...BOTH, replaces: 'replaced' });
    await writeFile(path.join(slot(dir), `${fresh.sha256}.json`), 'abîmée');
    expect((await saves.status(GAME_ID)).kind).toBe('unreadable');
    expect((await saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('ancienne 2');
  });

  it('partie remplacée aux joueurs inconnus: elle prend ceux de la partie neuve', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    await saves.write(GAME_ID, save('sans joueurs'));
    const head = await saves.write(GAME_ID, save('neuve'), { ...BOTH, replaces: 'replaced' });
    expect(head.backups[0]).toMatchObject({ label: 'sans joueurs', members: BOTH.members });
  });

  it('tête impossible à écrire: la copie qui devait sortir se reprend toujours', async () => {
    const dir = await tempDir('A');
    const saves = new LocalSaves(dir);
    await saves.write(GAME_ID, save('60 heures'), BOTH);
    for (let game = 0; game < HEAD_LIMITS.setAside; game += 1)
      await saves.write(GAME_ID, save(`essai ${String(game)}`), { ...BOTH, replaces: 'replaced' });
    // Le fichier temporaire de la tête est un dossier: son écriture échoue.
    await mkdir(path.join(slot(dir), 'head.json.tmp'));
    await expect(
      saves.write(GAME_ID, save('dernier'), { ...BOTH, replaces: 'replaced' }),
    ).rejects.toThrow();
    expect((await saves.backups(GAME_ID)).map((copy) => copy.label)).toContain('60 heures');
  });
});
