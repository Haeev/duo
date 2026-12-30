// Midi pile: les constats de la revue d'Hautefonte du 2026-12-28 (S03, S04, S06, S08, S21, S23, S25,
// S27), chacun tenu par un test court.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import { loadContent, type Content } from '../src/donnees/charger';
import { isDrowned, SHOUT } from '../src/interface/service/cri';
import { SERVICE_TEXTS } from '../src/interface/service/textes';
import { withClients } from '../src/rendu/service/clients';
import { feedbackFor } from '../src/rendu/gestes/retours';
import { aimOf } from '../src/simulation/briques/visee';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { closedReason } from '../src/simulation/service/lecture';
import { takeApron } from '../src/simulation/service/moteur';
import { SERVICE } from '../src/simulation/service/reglages';
import { HAUTEFONTE, hautefonteFiles } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { brasserieAt, brasserieOnly, HOOKS, SERVICE_ID, takeAprons } from './aides-midi';
import { ATTENTIVE, playService, standAt } from './aides-service';

/** Les clips que porte vraiment le corps des personnages (en-tête JSON du GLB). */
function bodyClips(): string[] {
  const glb = readFileSync(new URL('../assets/commun/personnages/body.glb', import.meta.url));
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as {
    animations: { name: string }[];
  };
  return json.animations.map((a) => a.name);
}

const { events: table } = loadTables();
type Files = Awaited<ReturnType<typeof hautefonteFiles>>;
/** Le lieu ne se fabrique qu'une fois pour tout le fichier; un essai en retouche une copie. */
let files: Files;
let content: Content;
/** La brasserie seule: même service, cinq fois moins de calcul (`service-brasserie-seule`). */
let alone: Content;
beforeAll(async () => {
  files = await hautefonteFiles();
  content = loadContent(files);
  alone = brasserieOnly(content);
}, 30_000);

/** Le jeu avec Hautefonte ouvert, après cette retouche de ses fiches. */
function edited(edit: (files: Files) => void): Content {
  const copy = structuredClone(files);
  edit(copy);
  return loadContent(copy);
}

const def = (): NonNullable<Content['places'][string]>['services'][string] => {
  const found = content.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
};
const stateOf = (sim: Sim): NonNullable<Sim['world']['places'][string]['service']> => {
  const found = sim.world.places[HAUTEFONTE]?.service;
  if (found === undefined) throw new Error('aucun service');
  return found;
};
const opened = (): Sim => {
  const sim = brasserieAt(alone, 720);
  takeAprons(sim);
  return sim;
};
const swaps = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'service_swap' ? [e.what] : []));

describe('S03, textes', () => {
  it('reprendre sa casquette n’est pas arriver trop tard', () => {
    const sim = opened();
    standAt(sim, 0, HOOKS.salle);
    act(sim, 0, { type: 'act' });
    expect(swaps(act(sim, 0, { type: 'act' }))).toEqual(['cancelled']);
    act(sim, 0, { type: 'act' });
    expect(swaps(wait(sim, SERVICE.swapSeconds + 0.1))).toEqual(['expired']);
    expect(SERVICE_TEXTS.swap.cancelled.mine).not.toContain('Trop tard');
    expect(SERVICE_TEXTS.end.bonus).not.toContain('attendu');
  });
});

describe('S04, sons du service', () => {
  it('ni cueillette, ni « réussite », un seul son de pièces, et la table ne lâche pas de feuilles', () => {
    const sim = opened();
    const { events } = playService(sim, ATTENTIVE);
    for (const player of [0, 1] as const) {
      const heard = events.flatMap((e) => soundsForEvent(table, e, player).map((s) => s.sound));
      expect(heard.filter((s) => s.startsWith('geste-') || s === 'reussite')).toEqual([]);
      expect(heard.filter((s) => s.includes('pieces'))).toEqual(['rue-service-pieces']);
      expect(heard).toContain('rue-service-vaisselle');
      expect(heard).toContain('poser');
    }
    const clips = Object.values(SERVICE.work).map((w) => w.clip);
    for (const clip of [...clips, SERVICE.gesture.clip]) {
      expect(bodyClips(), clip).toContain(clip);
      const feedback = feedbackFor(content, null, clip, null, null);
      expect(feedback?.reaction ?? null).toBeNull();
      expect(feedback?.particles?.shape).not.toBe('leaf');
    }
  }, 20_000);
});

it('S06: on prend encore son tablier à 13 h, et il reste du monde à servir', () => {
  expect(closedReason(brasserieAt(content, 780), def())).toBeNull();
  expect(closedReason(brasserieAt(content, 781), def())).toBe('service-too-late');
  const sim = brasserieAt(content, 780);
  takeAprons(sim);
  expect(stateOf(sim).clients.length).toBeGreaterThanOrEqual(4);
});

it('S08: la file d’attente suit la fiche du service, pas la brasserie', () => {
  const moved = edited((files) => {
    const file = `lieux/${HAUTEFONTE}/services/${SERVICE_ID}.json`;
    const service = files[file] as { room: Record<string, unknown> };
    service.room.queue = { x: 4, y: 2, toward: 'east' };
  });
  const sim = brasserieAt(moved, 720);
  takeAprons(sim);
  for (const c of stateOf(sim).clients.slice(0, 2)) c.state = 'door';
  const place = sim.world.places[HAUTEFONTE];
  const inside = moved.places[HAUTEFONTE]?.interiors.find((i) => i.id === 'brasserie')?.at;
  if (place === undefined || inside === undefined) throw new Error('lieu absent');
  const guests = Object.entries(withClients(moved, sim.world, place, 0).villagers)
    .filter(([id]) => id.startsWith('client.'))
    .map(([, v]) => [v.body.x - inside.x, v.body.y - inside.y]);
  expect(guests[0]).toEqual([4, 2]);
  expect(guests[1]?.[0]).toBeGreaterThan(4);
  expect(guests[1]?.[1]).toBe(2);
}, 20_000);

it('S21: la même mauvaise assiette ne coûte sa patience qu’une fois, et la salle l’entend', () => {
  const sim = opened();
  const state = stateOf(sim);
  const [client] = state.clients;
  if (client === undefined) throw new Error('personne');
  Object.assign(client, { state: 'waiting', table: 1, since: sim.world.tick, dish: 'pomme-cuite' });
  client.until = sim.world.tick + 1500;
  const first = state.tables[0];
  if (first !== undefined) first.state = 'taken';
  state.tickets.push({
    id: 5,
    client: 9,
    dish: 'soupe-de-legumes',
    plain: false,
    state: 'plated',
    station: null,
    grade: 3,
    garnished: true,
    until: sim.world.tick + 900,
    orphan: false,
    changed: false,
    rushed: false,
  });
  state.carry[0] = { what: 'plate', ticket: 5 };
  standAt(sim, 0, def().room.tables[0]?.table ?? '');
  const until = client.until;
  const wrong = [0, 1, 2]
    .flatMap(() => act(sim, 0, { type: 'act' }))
    .filter((e) => e.type === 'service_wrong');
  expect(wrong).toHaveLength(3);
  expect(until - client.until).toBe(SERVICE.client.wrongPlate * 30);
  for (const e of wrong) {
    expect(soundsForEvent(table, e, 0).map((s) => s.sound)).toEqual(['refus']);
    expect(soundsForEvent(table, e, 1)).toEqual([]);
  }
});

it('S23: crochets inversés, meuble en double et service inconnu se refusent au chargement', () => {
  // Les trois fautes d'un coup: un chargement du contenu entier prend plusieurs secondes.
  const refused = (): Content =>
    edited((files) => {
      const { room } = files[`lieux/${HAUTEFONTE}/services/${SERVICE_ID}.json`] as {
        room: Record<string, unknown>;
      };
      room.hooks = { salle: HOOKS.cuisine, cuisine: HOOKS.salle };
      room.sink = 'brasserie-plan-1';
      const hook = files['commun/meubles/crochet-a-tabliers-salle.json'] as { bricks: object[] };
      hook.bricks = [{ brick: 'apron', service: 'service-fantome', post: 'salle' }];
    });
  let text = '';
  try {
    refused();
  } catch (error) {
    text = String(error);
  }
  expect(text).toContain('donne le poste « cuisine »');
  expect(text).toContain('nommé deux fois');
  expect(text).toContain('service inconnu « service-fantome »');
}, 20_000);

it('S25: le tablier d’un autre service ne se mêle pas à celui qui attend', () => {
  const sim = brasserieAt(content, 720);
  standAt(sim, 0, HOOKS.salle);
  act(sim, 0, { type: 'act' });
  const place = sim.world.places[HAUTEFONTE];
  if (place?.service === undefined) throw new Error('aucun service');
  place.service.id = 'autre-service';
  takeApron(contextOf(sim), 1, SERVICE_ID, 'cuisine');
  expect(place.service).toMatchObject({ phase: 'gathering', posts: ['salle', null] });
});

it('S27: un besoin à zéro n’arrête pas un service commencé, mais empêche d’en commencer un', () => {
  const sim = opened();
  sim.world.players[0].needs.hunger = 0;
  standAt(sim, 0, def().room.tables[0]?.table ?? '');
  expect(aimOf(sim, 0)).toMatchObject({ action: 'service', refusal: null });
});

it('le toast de Léonce ne se fait pas couper par une commande', () => {
  expect(isDrowned('order', 'toast', SHOUT.seconds)).toBe(true);
  expect(isDrowned('order', 'toast', SHOUT.seconds - SHOUT.held)).toBe(false);
  expect(isDrowned('order', 'ready', SHOUT.seconds)).toBe(false);
  expect(isDrowned('end', 'toast', SHOUT.seconds)).toBe(false);
});
