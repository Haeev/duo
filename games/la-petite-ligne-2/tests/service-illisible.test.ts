// Un service de restaurant sauvé que le schéma ne reconnaît plus (relecture GE05): lui seul est
// perdu, dit aux joueurs et au journal. Avant, toute la sauvegarde était refusée comme abîmée.
import { startLocalDuo, createMemoryStore } from '@duo/sdk-dev';
import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import type { Content } from '../src/donnees/charger';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { SAVE_TEXTS } from '../src/sauvegarde/textes';
import { createSession } from '../src/session';
import { createPlaceState, createWorld } from '../src/simulation/noyau/monde';
import { idleInput } from '../src/simulation/noyau/entrees';
import { fingerprint, step } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { gameContent, MEMBERS } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { brasserieAt, takeAprons } from './aides-midi';
import { livedWorld } from './aides-sauvegarde';

const content = gameContent();
const HALTE = 'essai-halte';
let city: Content;
beforeAll(async () => {
  city = await openHautefonte();
}, 30_000);

/** Sans fiche: ni lieu, ni tabliers à reprendre. */
const SHORT = `Le service en cours n’a pas pu être repris. ${SAVE_TEXTS.keptRest}`;

interface Raw {
  places: Record<string, Record<string, unknown>>;
  players: { member: string }[];
}
function saved(edit: (raw: Raw) => void = () => undefined): unknown {
  const raw = JSON.parse(JSON.stringify(livedWorld(content))) as Raw;
  edit(raw);
  return raw;
}
/** Un service d'une autre fabrication: un champ de trop, tous les autres absents. */
const broken = (raw: Raw): void => {
  Object.assign(raw.places[HALTE] ?? {}, { service: { id: 'midi-pile', champ: 'inconnu' } });
};
const reopen = (data: unknown, members = MEMBERS) =>
  restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, members);

describe('un service sauvé illisible', () => {
  it('part seul: tout le reste est repris, et les joueurs le lisent', () => {
    const back = reopen(saved(broken));
    const clean = reopen(saved());
    if (!back.ok || !clean.ok) throw new Error('refusée');
    expect(fingerprint(back.world)).toBe(fingerprint(clean.world));
    expect(back.lost).toEqual([{ place: HALTE, service: 'midi-pile', tips: 0 }]);
    expect(back.notice).toEqual({ kind: 'info', message: SHORT });
    expect(clean.lost).toEqual([]);
    expect(clean.notice).toBeNull();
  });

  it('dit où il se tenait, d’après sa fiche', () => {
    const world = createWorld(city, 7, MEMBERS);
    const place = city.places[HAUTEFONTE];
    if (place === undefined) throw new Error(HAUTEFONTE);
    world.places[HAUTEFONTE] = createPlaceState(city, place);
    const data = JSON.parse(JSON.stringify(world)) as Raw;
    Object.assign(data.places[HAUTEFONTE] ?? {}, {
      service: { id: 'midi-pile', champ: 'inconnu' },
    });
    const back = restoreWorld(city, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
    expect(back.notice?.message).toMatch(
      /^Le service en cours à la brasserie n’a pas pu être repris\. /,
    );
  });

  it.each([
    ['à midi et quart', 735, 0, 'Reprenez vos tabliers pour en commencer un autre.'],
    ['à 13 h 30, sans le service du soir', 810, 0, 'Revenez demain pour en faire un autre.'],
    ['à 13 h 30, à quatre étoiles', 810, 7, 'Le prochain commence aujourd’hui à 19 h.'],
  ])('%s: dit quand en refaire un (GT02, JC05)', (_, minutes, wins, next) => {
    const { world } = brasserieAt(city, minutes, { wins });
    const data = JSON.parse(JSON.stringify(snapshotOf(world, city).data)) as Raw;
    Object.assign(data.places[HAUTEFONTE] ?? {}, {
      service: { id: 'midi-pile', champ: 'inconnu', tally: { tips: 100 } },
    });
    const back = restoreWorld(city, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
    expect(back.notice?.message.replaceAll('\u00a0', ' ')).toBe(
      `Le service en cours à la brasserie n’a pas pu être repris. ${next} ${SAVE_TEXTS.keptTips}`,
    );
  });

  it('s’ajoute au mot sur l’invité différent, sans l’effacer', () => {
    const back = reopen(saved(broken), [MEMBERS[0], { id: 'membre-c', name: 'Cléo' }]);
    expect(back.notice?.message).toMatch(/^Cléo prend la place de Bob/);
    expect(back.notice?.message).toContain(SHORT);
  });

  it('n’excuse rien d’autre: un autre champ abîmé refuse toujours la partie', () => {
    const back = reopen(
      saved((raw) => {
        broken(raw);
        Object.assign(raw.places[HALTE] ?? {}, { ground: 'abîmé' });
      }),
    );
    expect(back).toMatchObject({ ok: false, notice: { kind: 'refused' } });
  });

  it('les pourboires déjà gagnés vont aux deux bourses, et le message le dit (GT01)', () => {
    const world = livedWorld(content);
    const before = world.players.map((p) => p.money);
    const withTips = (tips: unknown): unknown =>
      saved((raw) => {
        const service = { id: 'midi-pile', champ: 'inconnu', tally: { tips } };
        Object.assign(raw.places[HALTE] ?? {}, { service });
      });
    const back = reopen(withTips(1235));
    if (!back.ok) throw new Error(back.reason);
    expect(back.world.players.map((p, i) => p.money - (before[i] ?? 0))).toEqual([618, 617]);
    expect(back.notice?.message).toContain(SAVE_TEXTS.keptTips);
    // Un compte abîmé ne vaut rien, et ne fait rien refuser.
    for (const tips of [-5, 1.5, 'mille', null]) {
      const odd = reopen(withTips(tips));
      if (!odd.ok) throw new Error(odd.reason);
      expect(odd.world.players.map((p) => p.money)).toEqual(before);
      expect(odd.notice?.message).toContain(SAVE_TEXTS.keptRest);
    }
  });

  it('un service lisible que sa fiche ne permet plus de finir se dit aussi (GT03)', () => {
    const sim = brasserieAt(city, 720, { seed: 7 });
    takeAprons(sim, 0);
    // Un service entamé, ses premiers pourboires posés là: le jouer jusque-là prenait des secondes.
    for (let i = 0; i < 60; i++) step(sim, [idleInput(0), idleInput(0)], []);
    const running = sim.world.places[HAUTEFONTE]?.service;
    if (running?.phase !== 'open') throw new Error('service pas ouvert');
    running.tally.tips = 245;
    const tips = serviceOf(sim)?.state.tally.tips ?? 0;
    expect(tips).toBeGreaterThan(0);
    const data: unknown = JSON.parse(JSON.stringify(snapshotOf(sim.world, city).data));
    const place = city.places[HAUTEFONTE];
    const def = place?.services['midi-pile'];
    if (place === undefined || def === undefined) throw new Error('fiche absente');
    const open = (services: typeof place.services, more: Partial<typeof city> = {}) => {
      const places = { ...city.places, [HAUTEFONTE]: { ...place, services } };
      const back = restoreWorld(
        { ...city, places, ...more },
        { dataSchema: DATA_SCHEMA, data },
        MEMBERS,
      );
      if (!back.ok) throw new Error(back.reason);
      return back;
    };
    // Rien n'a changé: il reprend, sans un mot.
    const same = open(place.services);
    expect(same.world.places[HAUTEFONTE]?.service).toBeDefined();
    expect(same.notice).toBeNull();
    const [table] = def.room.tables;
    if (table === undefined) throw new Error('table absente');
    const cases = [
      open({}),
      open({ 'midi-pile': { ...def, room: { ...def.room, tables: [table] } } }),
      open({ 'midi-pile': { ...def, levels: def.levels.filter(({ stars }) => stars === 5) } }),
      open(place.services, { recipes: {} }),
      // Un horaire changé: il fermerait au premier pas, compté comme raté (JC03).
      open({ 'midi-pile': { ...def, from: 600, lastStart: 660, to: 700 } }),
    ];
    // Restaurant disparu: aucun tablier à reprendre, aucun lendemain promis (JC05).
    expect(cases[0]?.notice?.message).toBe(
      `Le service en cours n’a pas pu être repris. ${SAVE_TEXTS.keptTips}`,
    );
    for (const back of cases) {
      expect(back.world.places[HAUTEFONTE]?.service).toBeUndefined();
      expect(back.lost).toEqual([{ place: HAUTEFONTE, service: 'midi-pile', tips }]);
      expect(back.notice?.message).toContain('n’a pas pu être repris');
      expect(back.notice?.message).toContain(SAVE_TEXTS.keptTips);
      const paid = back.world.players.map((p, i) => p.money - (sim.world.players[i]?.money ?? 0));
      expect((paid[0] ?? 0) + (paid[1] ?? 0)).toBe(tips);
    }
  });

  it('l’hôte le journalise', async () => {
    const store = createMemoryStore();
    // Les deux joueurs du faux hôte.
    const theirs = saved((raw) => {
      broken(raw);
      raw.players.forEach(
        (player, i) => (player.member = i === 0 ? 'membre-hote' : 'membre-invite'),
      );
    });
    await store.write(manifest.id, {
      ...{ slot: 1, label: 'Hier', dataSchema: DATA_SCHEMA, gameVersion: '0.0.1', moment: 'auto' },
      ...{ savedAt: '2026-12-29T20:00:00.000Z', data: JSON.stringify(theirs) },
    });
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, content });
      expect(host.notice?.kind).toBe('info');
      // Le journal passe par le pont du faux hôte: il arrive un peu après.
      const told = (): number =>
        duo.logs.filter((e) => e.message.includes('service en cours retiré')).length;
      await expect.poll(told).toBe(1);
      host.dispose();
    } finally {
      duo.dispose();
    }
  });
});
