// Un service de restaurant sauvé que le schéma ne reconnaît plus (relecture GE05): lui seul est
// perdu, dit aux joueurs et au journal. Avant, toute la sauvegarde était refusée comme abîmée.
import { startLocalDuo, createMemoryStore } from '@duo/sdk-dev';
import { describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { SAVE_TEXTS } from '../src/sauvegarde/textes';
import { createSession } from '../src/session';
import { createPlaceState, createWorld } from '../src/simulation/noyau/monde';
import { fingerprint } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { livedWorld } from './aides-sauvegarde';

const content = gameContent();
const HALTE = 'essai-halte';
/** Sans fiche, ou sans lieu dit par elle. */
const SHORT = SAVE_TEXTS.lostService.replace('{where}', '');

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
    expect(back.lost).toEqual([{ place: HALTE, service: 'midi-pile' }]);
    expect(back.notice).toEqual({ kind: 'info', message: SHORT });
    expect(clean.lost).toEqual([]);
    expect(clean.notice).toBeNull();
  });

  it('dit où il se tenait, d’après sa fiche', async () => {
    const city = await openHautefonte();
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
      /^Le service en cours à la brasserie n’a pas pu être repris : reprenez vos tabliers/,
    );
  }, 30_000);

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
        duo.logs.filter((e) => e.message.includes('service illisible')).length;
      await expect.poll(told).toBe(1);
      host.dispose();
    } finally {
      duo.dispose();
    }
  });
});
