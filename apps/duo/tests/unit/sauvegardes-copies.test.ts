// Deux copies d'une même partie (ADR 0030): règle d'accord, transfert par morceaux, coupures,
// divergence, fichiers abîmés, dossier d'un Duo 0.4. Vrais dossiers, tuyau de messages en mémoire
// que le test coupe quand il veut.
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import { contentOf, mergeHeads, nextHead, type SaveHead } from '../../src/main/data/save-head';
import { SaveSync, type SaveSyncDeps } from '../../src/main/data/save-sync';
import { SaveMessageSchema, type SaveMessage } from '../../src/main/data/save-wire';
import { GAME_ID, tempDir } from './aides-plateforme';

const A = '1a2b3c4d-0000-4000-8000-000000000001';
const B = '5e6f7a8b-0000-4000-8000-000000000002';
const C = '9c9c9c9c-0000-4000-8000-000000000003';
const BOTH = { members: [A, B] };

function content(label: string, extra: unknown = null): SaveWrite {
  return {
    label,
    progress: 0.1,
    dataSchema: 1,
    gameVersion: '1.0.0',
    data: new TextEncoder().encode(JSON.stringify({ label, extra })),
  };
}

function head(sha: string, revision: number, ancestors: string[] = []): SaveHead {
  const full = (short: string): string => createHash('sha256').update(short).digest('hex');
  return {
    schema: 1,
    revision,
    sha256: full(sha),
    label: sha,
    progress: null,
    dataSchema: 1,
    gameVersion: '1.0.0',
    size: 10,
    writtenAt: '2026-12-28T20:00:00.000Z',
    ancestors: ancestors.map(full),
    members: [A, B],
    backups: [],
  };
}

describe('règle d’accord entre deux têtes', () => {
  it('donne la même tête dans les deux sens, sur des milliers de lignées tirées au hasard', () => {
    let seed = 7;
    const random = (n: number): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((seed / 2_147_483_648) * n);
    };
    for (let round = 0; round < 3000; round += 1) {
      const grow = (start: SaveHead, steps: number, mark: string): SaveHead => {
        let current = start;
        for (let step = 0; step < steps; step += 1) {
          const rest = contentOf(head(`${String(round)}-${mark}-${String(step)}`, 1));
          current = nextHead(current, rest, {
            reason: random(4) === 0 ? 'replaced' : 'previous',
          });
        }
        return current;
      };
      const base = grow(head(`${String(round)}-racine`, 1), random(4), 'tronc');
      const one = grow(base, random(6), 'a');
      const two = grow(base, random(6), 'b');
      const forward = mergeHeads(one, two);
      const backward = mergeHeads(two, one);
      expect(forward.head).toEqual(backward.head);
      // Rejouer l'accord ne change plus rien.
      expect(mergeHeads(forward.head, two).head).toEqual(forward.head);
      expect(mergeHeads(forward.head, one).head).toEqual(forward.head);
      if (forward.relation === 'diverged') {
        const lost = forward.winner === 'first' ? two : one;
        expect(forward.head.backups.map((copy) => copy.sha256)).toContain(lost.sha256);
      }
    }
  });

  it('copie en retard: rattrapage sans conflit; divergence: le plus grand numéro, l’autre de côté', () => {
    const late = head('rev4', 4, ['rev3']);
    const early = head('rev5', 5, ['rev4', 'rev3']);
    expect(mergeHeads(late, early)).toMatchObject({ relation: 'second', head: { label: 'rev5' } });
    const other = head('autre', 9, ['ailleurs']);
    const merged = mergeHeads(early, other);
    expect(merged).toMatchObject({ relation: 'diverged', head: { label: 'autre', revision: 9 } });
    expect(merged.head.backups[0]).toMatchObject({ label: 'rev5', reason: 'conflict' });
  });
});

interface Side {
  readonly dir: string;
  readonly saves: LocalSaves;
  readonly sync: SaveSync;
  readonly conflicts: string[];
  readonly failures: unknown[];
}

class Wire {
  open = true;
  /** Messages encore livrés avant la coupure (`null`: pas de coupure). */
  left: number | null = null;
  readonly seen: SaveMessage[] = [];
  constructor(private readonly sides: () => readonly [Side, Side]) {}

  from(index: 0 | 1): (message: SaveMessage) => boolean {
    return (message) => {
      if (!this.open) return false;
      if (message.k === 'part' && this.left !== null) {
        this.left -= 1;
        if (this.left < 0) {
          this.open = false;
          for (const side of this.sides()) side.sync.disconnect();
          return false;
        }
      }
      this.seen.push(message);
      // Comme sur la liaison: du JSON, relu par son schéma.
      const copy = v.parse(SaveMessageSchema, JSON.parse(JSON.stringify(message)));
      setImmediate(() => {
        if (this.open) this.sides()[index === 0 ? 1 : 0].sync.receive(copy);
      });
      return true;
    };
  }
}

async function two(
  dirs?: readonly [string, string],
  deps: readonly [Partial<SaveSyncDeps>, Partial<SaveSyncDeps>] = [{}, {}],
): Promise<{ a: Side; b: Side; wire: Wire; connect: () => Promise<void> }> {
  const folders = dirs ?? [await tempDir('A'), await tempDir('B')];
  const wire = new Wire(() => [a, b]);
  const side = (index: 0 | 1): Side => {
    const saves = new LocalSaves(folders[index]);
    const conflicts: string[] = [];
    const failures: unknown[] = [];
    return {
      dir: folders[index],
      saves,
      conflicts,
      failures,
      sync: new SaveSync({
        saves,
        selfId: index === 0 ? A : B,
        games: () => [GAME_ID],
        maxBytes: () => 33_554_432,
        send: wire.from(index),
        frozen: () => false,
        onChange: () => Promise.resolve(),
        onConflict: (_game, kept, other) => conflicts.push(`${kept.label} > ${other.label}`),
        onCopyFailure: (_game, error) => failures.push(error),
        onClaim: () => Promise.resolve(),
        onCopies: () => undefined,
        onProgress: () => undefined,
        journal: { write: () => undefined, flush: () => Promise.resolve() },
        partTimeoutMs: 200,
        compareTimeoutMs: 300,
        ...deps[index],
      }),
    };
  };
  const a = side(0);
  const b = side(1);
  const connect = async (): Promise<void> => {
    wire.open = true;
    a.sync.connect(B);
    b.sync.connect(A);
    await idle(a, b);
  };
  return { a, b, wire, connect };
}

async function idle(...sides: Side[]): Promise<void> {
  // Deux passages: la réponse de l'un peut donner du travail à l'autre.
  for (let round = 0; round < 3; round += 1) {
    await new Promise((resolve) => setTimeout(resolve, 15));
    for (const side of sides) await side.sync.settled(GAME_ID, 3000);
  }
}

async function label(side: Side): Promise<string | null> {
  return (await side.saves.summary(GAME_ID))?.label ?? null;
}

function slot(side: Side): string {
  return path.join(side.dir, 'sauvegardes-locales', GAME_ID, '1');
}

describe('échange entre les deux machines', () => {
  it('une machine sans rien reçoit la partie, puis chaque écriture', async () => {
    const { a, b, connect } = await two();
    await a.saves.write(GAME_ID, content('jour 1'), BOTH);
    await connect();
    expect(await label(b)).toBe('jour 1');
    const second = await a.saves.write(GAME_ID, content('jour 2'), BOTH);
    a.sync.announce(GAME_ID, second);
    expect(a.sync.peerCopy(GAME_ID, second.sha256)).toBe('pending');
    await a.sync.delivered(GAME_ID, second, 3000);
    expect(a.sync.peerCopy(GAME_ID, second.sha256)).toBe('up-to-date');
    expect(await label(b)).toBe('jour 2');
    expect(await b.saves.head(GAME_ID)).toEqual(await a.saves.head(GAME_ID));
    expect([...a.conflicts, ...b.conflicts]).toEqual([]);
  });

  it('coupure pendant le transfert: les deux copies restent entières, la suite se rattrape', async () => {
    const { a, b, wire, connect } = await two();
    const old = content('avant', 'x');
    await a.saves.write(GAME_ID, old, BOTH);
    await connect();
    // Contenu incompressible: une dizaine de morceaux.
    const big = content('après', randomBytes(400_000).toString('base64'));
    const next = await a.saves.write(GAME_ID, big, BOTH);
    wire.left = 3;
    a.sync.announce(GAME_ID, next);
    await idle(a, b);
    expect(wire.open).toBe(false);
    expect(await label(b)).toBe('avant');
    expect((await b.saves.read(GAME_ID))?.data).toEqual(old.data);
    expect((await a.saves.read(GAME_ID))?.data).toEqual(big.data);
    expect((await readdir(slot(b))).filter((name) => name.endsWith('.tmp'))).toEqual([]);

    wire.left = null;
    await connect();
    expect((await b.saves.read(GAME_ID))?.data).toEqual(big.data);
    expect((await b.saves.backups(GAME_ID)).map((copy) => copy.label)).toEqual(['avant']);
    expect([...a.conflicts, ...b.conflicts]).toEqual([]);
  });

  it('copies divergentes: la même gagne des deux côtés, l’autre se reprend des deux côtés', async () => {
    const { a, b, connect } = await two();
    for (const day of [1, 2, 3]) await a.saves.write(GAME_ID, content(`A${String(day)}`), BOTH);
    await b.saves.write(GAME_ID, content('B1'), BOTH);
    await connect();
    await idle(a, b);
    for (const side of [a, b]) {
      expect(await label(side)).toBe('A3');
      expect(side.conflicts).toEqual(['A3 > B1']);
      const copies = await side.saves.backups(GAME_ID);
      expect(copies.find((copy) => copy.label === 'B1')?.reason).toBe('conflict');
    }
    // Reprise de la copie écartée chez B: A suit, sans nouveau conflit.
    const copy = (await b.saves.backups(GAME_ID)).find((item) => item.label === 'B1');
    const restored = await b.saves.restore(
      GAME_ID,
      copy?.sha256 ?? '',
      b.sync.peerRevision(GAME_ID),
    );
    if (restored === null) throw new Error('copie non reprise');
    b.sync.announce(GAME_ID, restored);
    await idle(a, b);
    expect(await label(a)).toBe('B1');
    expect(a.conflicts).toHaveLength(1);
    expect((await a.saves.backups(GAME_ID)).map((item) => item.label)).toContain('A3');
    await connect();
    expect([await label(a), await label(b)]).toEqual(['B1', 'B1']);
  });

  it('révision abîmée chez l’un: elle revient de l’autre, le fichier abîmé est gardé', async () => {
    const { a, b, connect } = await two();
    await a.saves.write(GAME_ID, content('jour 1'), BOTH);
    const current = await a.saves.write(GAME_ID, content('jour 2'), BOTH);
    await connect();
    await writeFile(path.join(slot(a), `${current.sha256}.json`), '{"tronq');
    expect(await a.saves.status(GAME_ID)).toMatchObject({
      kind: 'ok',
      fallback: true,
      summary: { label: 'jour 1' },
    });
    await connect();
    expect(await a.saves.status(GAME_ID)).toMatchObject({
      fallback: false,
      summary: { label: 'jour 2' },
    });
    expect((await readdir(slot(a))).some((name) => name.includes('.abime-'))).toBe(true);
    expect(await label(b)).toBe('jour 2');
  });

  it('tout est abîmé chez l’un: la version de l’autre est reprise, même plus ancienne', async () => {
    const { a, b, connect } = await two();
    await a.saves.write(GAME_ID, content('jour 1'), BOTH);
    await connect();
    const lost = await a.saves.write(GAME_ID, content('jour 2'), BOTH);
    for (const name of await readdir(slot(a)))
      if (/^[0-9a-f]{64}\.json$/.test(name)) await writeFile(path.join(slot(a), name), 'x');
    expect(await a.saves.status(GAME_ID)).toEqual({ kind: 'unreadable' });
    await connect();
    await idle(a, b);
    expect(await label(a)).toBe('jour 1');
    expect((await a.saves.head(GAME_ID))?.ancestors).toContain(lost.sha256);
    expect(await label(b)).toBe('jour 1');
  });

  it('un Duo qui ne répond pas: rien n’attend, chacun garde sa copie', async () => {
    const { a } = await two();
    await a.saves.write(GAME_ID, content('jour 1'), BOTH);
    a.sync.connect(B);
    expect(a.sync.isBusy(GAME_ID)).toBe(true);
    await a.sync.settled(GAME_ID, 2000);
    expect(a.sync.phase).toBe('silent');
    expect(await label(a)).toBe('jour 1');
  });

  it('une partie jouée avec quelqu’un d’autre ne sort pas, et ne remplace rien', async () => {
    const { a, b, wire, connect } = await two();
    await a.saves.write(GAME_ID, content('avec C', C), { members: [A, C] });
    await connect();
    expect(await label(b)).toBeNull();
    expect(wire.seen.filter((message) => message.k === 'head')).toEqual([]);
    await b.saves.write(GAME_ID, content('avec A'), BOTH);
    await connect();
    expect(await label(a)).toBe('avec A');
    expect((await a.saves.backups(GAME_ID))[0]).toMatchObject({
      label: 'avec C',
      reason: 'replaced',
    });
    await connect();
    expect((await b.saves.backups(GAME_ID)).map((copy) => copy.label)).not.toContain('avec C');
  });

  it('l’écriture échoue chez celui qui reçoit: dit, et sa copie d’avant reste', async () => {
    const { a, b, connect } = await two();
    await a.saves.write(GAME_ID, content('jour 1'), BOTH);
    await connect();
    b.saves.storeRevision = () =>
      Promise.reject(Object.assign(new Error('plein'), { code: 'ENOSPC' }));
    const next = await a.saves.write(GAME_ID, content('jour 2'), BOTH);
    a.sync.announce(GAME_ID, next);
    await idle(a, b);
    expect(b.failures).toHaveLength(1);
    expect(a.sync.peerCopy(GAME_ID, next.sha256)).toBe('failed');
    expect(await label(b)).toBe('jour 1');
  });
});

describe('dossier de Duo 0.4', () => {
  /** Écrit exactement ce que Duo 0.4 laissait: têtes sans ancêtres, révisions jamais effacées. */
  async function legacy(dir: string, days: number, players: readonly string[]): Promise<string[]> {
    const folder = path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
    await mkdir(folder, { recursive: true });
    const shas: string[] = [];
    let size = 0;
    for (let day = 1; day <= days; day += 1) {
      const data = JSON.stringify({ day, players });
      const sha = createHash('sha256').update(data).digest('hex');
      await writeFile(path.join(folder, `${sha}.json`), data);
      shas.unshift(sha);
      size = Buffer.byteLength(data);
    }
    await writeFile(
      path.join(folder, 'head.json'),
      JSON.stringify({
        schema: 1,
        revision: days,
        sha256: shas[0],
        label: `Jour ${String(days)}`,
        progress: 0.4,
        dataSchema: 2,
        gameVersion: '0.24.0',
        size,
        writtenAt: '2026-12-27T20:00:00.000Z',
        previous: shas.slice(1, 4),
      }),
    );
    return shas;
  }

  it('la partie 0.24.0 se relit, passe à l’autre machine et garde ses versions précédentes', async () => {
    const dirs = [await tempDir('A'), await tempDir('B')] as const;
    const shas = await legacy(dirs[0], 6, [A, B]);
    const { a, b, connect } = await two(dirs);
    expect((await a.saves.read(GAME_ID))?.dataSchema).toBe(2);
    // Les trois précédentes d'abord, puis les deux que la tête ne citait plus, sans date.
    const copies = await a.saves.backups(GAME_ID);
    expect(copies.slice(0, 3).map((copy) => copy.sha256)).toEqual(shas.slice(1, 4));
    expect(
      copies
        .slice(3)
        .map((copy) => copy.sha256)
        .sort(),
    ).toEqual(shas.slice(4).sort());
    expect(copies.slice(3).map((copy) => copy.writtenAt)).toEqual([null, null]);
    await connect();
    expect(await label(b)).toBe('Jour 6');
    expect((await a.saves.head(GAME_ID))?.members).toEqual([A, B]);

    // Révisions que la tête 0.4 ne citait plus: mises à part, jamais effacées.
    await a.saves.write(GAME_ID, content('jour 7'), BOTH);
    const kept = await readdir(path.join(slot(a), 'anciennes'));
    // La courante et les trois précédentes de 0.4 aussi (HS10): elles sortiront de la tête.
    expect(kept.sort()).toEqual(shas.map((sha) => `${sha}.json`).sort());
  });

  it('une tête écrite aujourd’hui se relit par Duo 0.4', async () => {
    const { a } = await two();
    for (const day of [1, 2, 3]) await a.saves.write(GAME_ID, content(`jour ${String(day)}`), BOTH);
    const raw: unknown = JSON.parse(await readFile(path.join(slot(a), 'head.json'), 'utf8'));
    // Schéma de Duo 0.4.0, recopié tel quel.
    const Head040 = v.object({
      schema: v.literal(1),
      revision: v.pipe(v.number(), v.integer(), v.minValue(1)),
      sha256: v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/)),
      label: v.pipe(v.string(), v.maxLength(40)),
      progress: v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
      dataSchema: v.pipe(v.number(), v.integer(), v.minValue(1)),
      gameVersion: v.string(),
      size: v.pipe(v.number(), v.integer(), v.minValue(0)),
      writtenAt: v.string(),
      previous: v.array(v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/))),
    });
    expect(v.parse(Head040, raw)).toMatchObject({ revision: 3, label: 'jour 3' });
    expect(v.parse(Head040, raw).previous).toHaveLength(2);
  });

  it('une partie 0.24.0 d’un autre duo reste chez elle', async () => {
    const dirs = [await tempDir('A'), await tempDir('B')] as const;
    await legacy(dirs[0], 2, [A, C]);
    const { b, connect } = await two(dirs);
    await connect();
    expect(await label(b)).toBeNull();
  });
});

describe('ménage', () => {
  it('ne garde sur le disque que les révisions citées par la tête', async () => {
    const { a } = await two();
    for (let day = 1; day <= 22; day += 1)
      await a.saves.write(GAME_ID, content(`jour ${String(day)}`), BOTH);
    const files = (await readdir(slot(a))).filter((name) => /^[0-9a-f]{64}\.json$/.test(name));
    expect(files).toHaveLength(4);
    expect(await a.saves.backups(GAME_ID)).toHaveLength(3);
  });
});
