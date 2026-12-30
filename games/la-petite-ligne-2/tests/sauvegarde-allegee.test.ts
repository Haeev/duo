// La sauvegarde n'écrit pas les meubles de la carte qui n'ont rien à retenir: la reprise les refait
// depuis la carte (`completeMapObjects`). Tout ce qui a un état, tout ce que les joueurs ont posé et
// tout ce que la carte ne connaît pas reste écrit. Et le jeu prévient avant le mur de 1 Mio.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SaveSnapshot } from '@duo/sdk';
import { createMemoryStore, startLocalDuo } from '@duo/sdk-dev';
import { describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { loadContent } from '../src/donnees/charger';
import type { PlaceState } from '../src/etat/lieu';
import { DATA_SCHEMA, type WorldState } from '../src/etat/monde';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { byteLength } from '../src/reseau/tranches';
import { createWeightWatch } from '../src/sauvegarde/poids';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { SAVE_TEXTS } from '../src/sauvegarde/textes';
import { createSession } from '../src/session';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createSim, fingerprint } from '../src/simulation/noyau/pas';
import { gameContent, gameDataFiles, MEMBERS } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { livedWorld } from './aides-sauvegarde';

const content = loadContent(gameDataFiles());
const FOLDER = fileURLToPath(new URL('./donnees/sauvegardes-0.24.0/', import.meta.url));
const OLD = readdirSync(FOLDER).filter((name) => name.endsWith('.json'));

/** Ce qui se lit sur le disque: l'instantané passé par JSON, comme le SDK l'écrit. */
function written(world: WorldState, light = true): WorldState {
  const { data } = light ? snapshotOf(world, content) : snapshotOf(world);
  return JSON.parse(JSON.stringify(data)) as WorldState;
}

function reopen(data: unknown, dataSchema = DATA_SCHEMA): WorldState {
  const restored = restoreWorld(content, { dataSchema, data }, MEMBERS);
  if (!restored.ok) throw new Error(restored.reason);
  return restored.world;
}

function old(name: string): WorldState {
  return reopen(JSON.parse(readFileSync(FOLDER + name, 'utf8')), 2);
}

function aubrune(world: WorldState): PlaceState {
  const place = world.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  return place;
}

describe('les meubles de la carte sans état ne s’écrivent pas', () => {
  it('eux seuls: ni un meuble à état, ni un meuble posé, ni un meuble inconnu de la carte', () => {
    const world = old('concert-geste.json');
    const place = aubrune(world);
    place.placed.push({ id: 'pose-900', type: 'tapis', x: 3, y: 3, rotation: 0 });
    place.objects['pose-900'] = {};
    place.objects['meuble-disparu'] = {};
    const onMap = new Set(content.places.aubrune?.map.objects.map((o) => o.id));
    const kept = Object.keys(aubrune(written(world)).objects);
    const wanted = Object.entries(place.objects).flatMap(([id, state]) =>
      onMap.has(id) && Object.keys(state).length === 0 ? [] : [id],
    );
    // Les seules différences, pour qu'un échec se lise.
    expect(kept.filter((id) => !wanted.includes(id)).slice(0, 5), 'écrits pour rien').toEqual([]);
    expect(
      wanted.filter((id) => !kept.includes(id)),
      'perdus',
    ).toEqual([]);
    expect(kept).toContain('pose-900');
    expect(kept).toContain('meuble-disparu');
    expect(kept.length).toBeLessThan(Object.keys(place.objects).length);
    // L'état joué, lui, n'est pas touché.
    expect(Object.keys(place.objects).length).toBeGreaterThan(onMap.size);
  });

  it('un lieu dont les fiches ne sont pas chargées s’écrit entier', () => {
    const world = old('concert-geste.json');
    const { data } = snapshotOf(world, { ...content, places: {} });
    expect((data as WorldState).places).toEqual(written(world, false).places);
  });

  it('un coffre vidé reste vide: il s’écrit, et son ancien contenu ne revient pas', () => {
    const world = old('concert-geste.json');
    const found = Object.entries(aubrune(world).objects).find(([, s]) => s.store !== undefined);
    const [id = '', chest] = found ?? [];
    if (chest?.store === undefined) throw new Error('aucun rangement');
    chest.store[0] = { item: 'planche', count: 7 };
    const full = reopen(written(world));
    const store = aubrune(full).objects[id]?.store;
    if (store === undefined) throw new Error('rangement perdu');
    expect(store[0]).toEqual({ item: 'planche', count: 7 });
    store[0] = null;
    const saved = written(full);
    expect(aubrune(saved).objects[id]?.store?.[0]).toBeNull();
    expect(aubrune(reopen(saved)).objects[id]?.store?.[0]).toBeNull();
  });
});

describe('les 16 parties de la 0.24.0, rouvertes puis réécrites', () => {
  it('rendent le même monde qu’écrites en entier, en bien moins d’octets', () => {
    expect(OLD).toHaveLength(16);
    const gains = OLD.map((name) => {
      const world = old(name);
      const light = written(world);
      const whole = written(world, false);
      expect(fingerprint(reopen(light)), name).toBe(fingerprint(reopen(whole)));
      expect(fingerprint(reopen(light)), name).toBe(fingerprint(reopen(written(reopen(light)))));
      return byteLength(whole) - byteLength(light);
    });
    process.stdout.write(
      `sauvegarde allégée: ${String(Math.min(...gains))} à ${String(Math.max(...gains))} octets gagnés\n`,
    );
    expect(Math.min(...gains)).toBeGreaterThan(10_000);
  });

  it('après la reprise, l’invité tient les mêmes meubles que l’hôte', () => {
    const sim = createSim(content, reopen(written(old('concert-geste.json'))));
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 5, lossPercent: 0 }, 11, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    for (let i = 1; i <= 60; i++) {
      now += 1000 / 30;
      link.deliver(now);
      host.step(idleInput(0));
      guest.step(idleInput(i));
      link.deliver(now);
    }
    const mine = aubrune(sim.world);
    const seen = guest.world()?.places.aubrune;
    expect(Object.keys(mine.objects).length).toBeGreaterThan(100);
    expect(seen?.objects).toEqual(mine.objects);
    expect(seen?.placed).toEqual(mine.placed);
  });
});

describe('une sauvegarde d’un format plus récent', () => {
  it('ne s’ouvre pas, le dit, et reste identique à l’octet', async () => {
    const trial = gameContent();
    const store = createMemoryStore();
    const data = JSON.stringify({ ...livedWorld(trial), futur: { rien: 'de connu ici' } });
    await store.write(manifest.id, {
      ...{ slot: 1, label: 'Demain', dataSchema: DATA_SCHEMA + 1, gameVersion: '99.0.0' },
      ...{ moment: 'auto', savedAt: '2027-06-01T20:00:00.000Z', data },
    });
    const before = structuredClone(await store.read(manifest.id, 1));
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, content: trial });
      expect(host.notice?.kind).toBe('refused');
      expect(host.notice?.message).toContain(SAVE_TEXTS.refused.newer);
      const sim = host.hostSim();
      if (sim !== null) sim.world.minutes = 359.99;
      for (let i = 1; i <= 5; i++) host.step(idleInput(i));
      await host.saveNow();
      await new Promise((resolve) => setTimeout(resolve, 50));
      host.dispose();
    } finally {
      duo.dispose();
    }
    const after = await store.read(manifest.id, 1);
    expect(after?.data).toBe(data);
    expect(after).toEqual(before);
  });

  it('la phrase dit quoi faire, et que rien n’est perdu', () => {
    expect(SAVE_TEXTS.refused.newer).toBe(
      'Cette partie a été jouée avec une version plus récente du jeu. Mets le jeu à jour sur cet ordinateur pour la reprendre. Rien n’a été effacé.',
    );
  });
});

describe('le poids de la sauvegarde se voit venir (GB02, GK01, GK02)', () => {
  it('le journal à 90 % du budget, les joueurs à 90 % du mur seulement, une fois chacun', () => {
    const told: string[] = [];
    const watch = (max: number | undefined): ReturnType<typeof createWeightWatch> =>
      createWeightWatch({
        ...{ max, budget: 1000 },
        warn: (message) => told.push(message),
        tell: () => told.push('joueurs'),
      });
    const weigh = watch(2000);
    weigh(899);
    expect(told).toEqual([]);
    weigh(900);
    weigh(1799);
    expect(told).toEqual(['sauvegarde proche du budget du studio']);
    weigh(1800);
    weigh(1900);
    expect(told.slice(1)).toEqual(['sauvegarde proche de sa taille maximale', 'joueurs']);
    told.length = 0;
    watch(undefined)(5000);
    expect(told).toEqual(['sauvegarde proche du budget du studio']);
  });

  it('un avis qui échoue ne lève jamais: la sauvegarde part, et l’autre avis se donne', () => {
    const told: string[] = [];
    const broken = (what: string) => (): never => {
      told.push(what);
      throw new Error(what);
    };
    // Le bandeau casse: le journal dit pourquoi.
    const screen = createWeightWatch({
      ...{ max: 2000, budget: 1000 },
      warn: (message) => told.push(message),
      tell: broken('joueurs'),
    });
    expect(() => {
      screen(1900);
    }).not.toThrow();
    expect(told).toEqual([
      'sauvegarde proche du budget du studio',
      'sauvegarde proche de sa taille maximale',
      'joueurs',
      'avis de poids en échec',
    ]);
    // Le journal casse: les joueurs sont prévenus quand même.
    told.length = 0;
    const journal = createWeightWatch({
      ...{ max: 2000, budget: 1000 },
      warn: broken('journal'),
      tell: () => told.push('joueurs'),
    });
    expect(() => {
      journal(1900);
    }).not.toThrow();
    expect(told).toContain('joueurs');
  });

  it('sans budget donné, le journal prévient à 90 % de 524 288', () => {
    const told: unknown[] = [];
    const weigh = createWeightWatch({
      max: 1_048_576,
      warn: (message, details) => told.push([message, details]),
      tell: () => told.push('joueurs'),
    });
    weigh(471_859);
    expect(told).toEqual([]);
    weigh(471_860);
    expect(told).toEqual([
      [
        'sauvegarde proche du budget du studio',
        { bytes: 471_860, budget: 524_288, max: 1_048_576 },
      ],
    ]);
  });

  it('la séance pèse les écritures du jeu (coucher, aube, arrivée, demande) et le dit au journal', async () => {
    const trial = gameContent();
    const small = { ...manifest, saves: { ...manifest.saves, maxBytes: 4000 } };
    const duo = await startLocalDuo<GameAction>({ manifest: small, seed: 5 });
    try {
      await duo.start();
      const told: [string, unknown][] = [];
      const log = {
        ...memoryLog(),
        warn: (message: string, details?: unknown) => told.push([message, details]),
      };
      const hostGame = Object.create(duo.hostGame, { log: { value: log } }) as typeof duo.hostGame;
      const host = createSession({ duo: hostGame, content: trial });
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      for (let i = 0; i < 20; i++)
        sim.world.progress.memory[`essai-gare.fait-${String(i)}.vu`] = { v: true, by: 0, day: 1 };
      // Rien n'est demandé par Duo ici: seule cette écriture passe la limite.
      expect(await host.saveNow()).toBe('ok');
      const bytes = byteLength(snapshotOf(sim.world, trial).data);
      expect(told.filter(([message]) => message.startsWith('sauvegarde'))).toEqual([
        ['sauvegarde proche de sa taille maximale', { bytes, max: 4000 }],
      ]);
      host.dispose();
    } finally {
      duo.dispose();
    }
  });

  it('la séance pèse aussi les écritures que Duo demande, et les deux joueurs le lisent', async () => {
    const trial = gameContent();
    const small = { ...manifest, saves: { ...manifest.saves, maxBytes: 4000 } };
    const duo = await startLocalDuo<GameAction>({ manifest: small, seed: 5 });
    try {
      await duo.start();
      const theirs = duo.hostGame;
      if (theirs.role !== 'host') throw new Error('hôte attendu');
      const provided: (() => SaveSnapshot | null)[] = [];
      const saves = Object.create(theirs.saves, {
        provide: { value: (provider: () => SaveSnapshot | null) => provided.push(provider) },
      }) as typeof theirs.saves;
      const hostGame = Object.create(theirs, {
        saves: { value: saves },
      }) as typeof theirs;
      const host = createSession({ duo: hostGame, content: trial });
      const guest = createSession({ duo: duo.guestGame, content: trial });
      const read: string[] = [];
      host.onAlert((alert) => read.push(`hôte: ${alert.text}`));
      guest.onAlert((alert) => read.push(`invité: ${alert.text}`));
      await host.saveNow();
      expect(read).toEqual([]);
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      for (let i = 0; i < 20; i++)
        sim.world.progress.memory[`essai-gare.fait-${String(i)}.vu`] = { v: true, by: 0, day: 1 };
      // Ce que Duo demande toutes les 300 s, à la pause et à la sortie.
      const snapshot = provided[0]?.();
      if (snapshot === undefined || snapshot === null) throw new Error('aucun fournisseur');
      await theirs.saves.write('auto', snapshot);
      await expect.poll(() => read.length).toBe(2);
      await host.saveNow();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(read.sort()).toEqual([`hôte: ${SAVE_TEXTS.heavy}`, `invité: ${SAVE_TEXTS.heavy}`]);
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });
});
