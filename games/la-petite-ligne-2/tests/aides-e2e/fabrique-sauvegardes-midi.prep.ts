// Fabrique les sauvegardes de départ du parcours « Midi pile » (`tests/e2e/midi-pile.spec.ts`):
// le service joué par les deux robots, arrêté aux moments à montrer. Hautefonte n'est pas livrée:
// le lieu est assemblé en mémoire, comme dans les tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { aimOf } from '../../src/simulation/briques/visee';
import { SIM_HZ } from '../../src/simulation/noyau/constantes';
import { remember } from '../../src/simulation/regles/memoire';
import { serviceOf } from '../../src/simulation/service/lecture';
import { offerAt, pendingOffers } from '../../src/simulation/service/offres';
import { openHautefonte } from '../aides-hautefonte';
import { contextOf, wait } from '../aides-l3';
import { brasserieAt, HOOKS, STARS_AT, takeAprons } from '../aides-midi';
import { ATTENTIVE, playService, standAt } from '../aides-service';
import { FIXTURES } from './serveur';

const version = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

function write(name: string, world: WorldState): void {
  mkdirSync(FIXTURES, { recursive: true });
  const save = {
    slot: 1,
    label: 'Midi pile',
    dataSchema: world.schema,
    gameVersion: version,
    moment: 'jour',
    savedAt: new Date().toISOString(),
    data: JSON.stringify(world),
  };
  writeFileSync(join(FIXTURES, `${name}.json`), JSON.stringify(save));
}

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it('fabrique « midi-tabliers »: midi, chacun devant son crochet', () => {
  const sim = brasserieAt(content, 720);
  standAt(sim, 0, HOOKS.salle);
  standAt(sim, 1, HOOKS.cuisine);
  write('midi-tabliers', sim.world);
});

it('fabrique « midi-coup-de-feu »: des clients attendent, une assiette au passe-plat', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    if (state === undefined) return false;
    return (
      state.tickets.some((t) => t.state === 'pass') &&
      state.tickets.length >= 2 &&
      state.clients.filter((c) => c.table !== null && c.state !== 'gone').length >= 2
    );
  });
  expect(serviceOf(sim)).not.toBeNull();
  write('midi-coup-de-feu', sim.world);
  // Le même instant, chacun devant ce qui l'attend: le passe-plat, et le feu du prochain ticket.
  const start = pendingOffers(sim, 1).find((o) => o.act === 'start-dish');
  if (start === undefined) throw new Error('aucun plat à lancer');
  standAt(sim, 0, 'brasserie-passe-plat');
  standAt(sim, 1, start.object);
  write('midi-passe', sim.world);
});

it('fabrique « midi-mi-temps »: mi-service, chacun à son crochet, les mains vides', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    return (
      state?.halfTold === true &&
      state.carry.every((c) => c === null) &&
      state.work.every((w) => w === null)
    );
  });
  standAt(sim, 0, HOOKS.salle);
  standAt(sim, 1, HOOKS.cuisine);
  write('midi-mi-temps', sim.world);
});

it('fabrique « midi-fin »: cinq secondes avant 14 h', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    return state !== undefined && state.end - s.world.tick < 5 * 30;
  });
  write('midi-fin', sim.world);
});

it('fabrique « midi-deux-buts »: le cinquième étage et les visas ouverts ensemble', () => {
  write('midi-deux-buts', brasserieAt(content, 660, { climbed: false }).world);
});

// ---- Trois étoiles: un même service, arrêté là où il y a quelque chose à voir.

it('fabrique « etoiles-debut »: trois étoiles, midi, chacun devant son crochet', () => {
  const sim = brasserieAt(content, 720, { wins: STARS_AT[3], seed: 4 });
  standAt(sim, 0, HOOKS.salle);
  standAt(sim, 1, HOOKS.cuisine);
  write('etoiles-debut', sim.world);
});

/** Un service à trois étoiles, arrêté dès que `until` est vrai, les deux joueurs où ils sont. */
function threeStars(
  name: string,
  until: (state: NonNullable<ReturnType<typeof serviceOf>>['state'], tick: number) => boolean,
  then: (sim: ReturnType<typeof brasserieAt>) => void = () => undefined,
  options: Parameters<typeof brasserieAt>[2] = {},
  minutes = 720,
): ReturnType<typeof brasserieAt> {
  const late = options.wins !== undefined;
  // `options.seed`: où commencer, quand le moment est rare (chaque graine prend plusieurs secondes).
  const first = options.seed ?? 1;
  for (let seed = first; seed < first + 12; seed++) {
    const sim = brasserieAt(content, minutes, { wins: STARS_AT[3], ...options, seed });
    // Une assiette oubliée deux services plus tôt.
    remember(contextOf(sim), 'services.midi-pile.cloche', 'soupe-de-legumes', 'duo');
    remember(contextOf(sim), 'services.midi-pile.cloche-au', 1, 'duo');
    takeAprons(sim);
    let found = false as boolean;
    playService(sim, ATTENTIVE, (s) => {
      const state = serviceOf(s)?.state;
      // L'hôte est en salle: avant l'échange de mi-service, sauf pour les moments de la fin.
      const post = late || state?.posts[0] === 'salle';
      return state !== undefined && post && (found = until(state, s.world.tick));
    });
    if (!found) continue;
    then(sim);
    write(name, sim.world);
    return sim;
  }
  throw new Error(`${name}: moment introuvable`);
}

/** L'hôte vient à la table de ce client: elle est au milieu de son écran. */
const beside =
  (type: string, hold = 0) =>
  (sim: ReturnType<typeof brasserieAt>): void => {
    const found = serviceOf(sim);
    const at = found?.state.clients.find(
      (c) => c.type === type && c.table !== null && c.state !== 'gone',
    );
    const table = found?.def.room.tables[(at?.table ?? 0) - 1]?.table;
    if (table === undefined) throw new Error(`${type} n'est pas à table`);
    standAt(sim, 0, table);
    // Le chargement en rendu logiciel dure: les clients à table patientent d'autant (s).
    for (const c of sim.world.places.hautefonte?.service?.clients ?? [])
      if (c.table !== null && c.state !== 'gone') c.until += hold * SIM_HZ;
  };

type Seen = Parameters<Parameters<typeof threeStars>[1]>[0];
const seated = (state: Seen, type: string): boolean =>
  state.clients.some((c) => c.type === type && c.state === 'waiting');

it('fabrique « etoiles-couple »: la dame, le petit garçon qui la copie, les deux amoureux', () => {
  threeStars(
    'etoiles-couple',
    (s) =>
      s.clients.some((c) => c.type === 'amoureux' && c.table !== null && c.state !== 'gone') &&
      s.clients.some(
        (c) =>
          c.state === 'waiting' &&
          s.clients.some((m) => m.id === c.copies && m.table !== null && m.state !== 'gone'),
      ),
    beside('amoureux', 40),
    { seed: 3 },
  );
}, 60_000);

it('fabrique « etoiles-presse »: le pressé et le critique à table, un ticket corrigé', () => {
  threeStars(
    'etoiles-presse',
    (s) =>
      seated(s, 'presse') &&
      s.clients.some((c) => c.type === 'critique' && c.table !== null && c.state !== 'gone') &&
      s.tickets.some((t) => t.state === 'todo') &&
      s.tickets.length >= 2,
    (sim) => {
      beside('presse', 10)(sim);
      // Un client vient de changer d'avis: la coïncidence des trois est trop rare pour l'attendre.
      const state = sim.world.places.hautefonte?.service;
      const ticket = state?.tickets.find((t) => t.state === 'todo');
      const client = state?.clients.find((c) => c.id === ticket?.client);
      if (ticket === undefined || client === undefined) throw new Error('aucun ticket à corriger');
      client.plain = !client.plain;
      Object.assign(ticket, { plain: client.plain, changed: true });
    },
  );
}, 60_000);

it('fabrique « etoiles-tabliers »: chacun dans son tablier, face à nous', () => {
  threeStars(
    'etoiles-tabliers',
    (s) => s.tally.served >= 1 && s.work.every((w) => w === null) && s.carry.every((c) => !c),
    (sim) => {
      const [salle, cuisine] = sim.world.players;
      const hook = (id: string): { x: number; y: number } => {
        const found = content.places.hautefonte?.map.objects.find((o) => o.id === id);
        if (found === undefined) throw new Error(id);
        return found;
      };
      const at = [hook(HOOKS.salle), hook(HOOKS.cuisine)] as const;
      Object.assign(salle.body, { x: at[0].x - 1, y: at[0].y + 2.5, facing: Math.PI / 2 });
      Object.assign(cuisine.body, { x: at[1].x - 2, y: at[1].y + 4, facing: Math.PI / 2 });
    },
  );
}, 60_000);

it('fabrique « etoiles-cloche »: l’assiette oubliée au passe-plat, un client qui appelle', () => {
  threeStars(
    'etoiles-cloche',
    (s) =>
      s.bell?.state === 'pass' &&
      s.carry[0] === null &&
      s.work[0] === null &&
      s.tickets.every((t) => t.state !== 'pass') &&
      s.clients.some((c) => c.state === 'calling' || c.state === 'reading'),
    (sim) => {
      standAt(sim, 0, 'brasserie-passe-plat');
    },
  );
}, 60_000);

it('fabrique « etoiles-double »: deux tickets du même plat à cuire, la cuisine devant un feu', () => {
  const sim = threeStars(
    'etoiles-double',
    (s, tick) => {
      // Des clients qui patientent encore: partis à peine la partie chargée, ils emportent leurs tickets.
      const todo = s.tickets.filter(
        (t) =>
          t.state === 'todo' &&
          s.clients.some((c) => c.id === t.client && c.until - tick > 25 * SIM_HZ),
      );
      return (
        s.tickets.find((t) => t.state === 'todo') === todo[0] &&
        s.carry[1] === null &&
        s.work[1] === null &&
        todo.length >= 2 &&
        todo[0]?.dish !== 'salade-de-radis' &&
        todo.slice(1).some((t) => t.dish === todo[0]?.dish) &&
        s.tickets.filter((t) => t.state === 'cooking').length < 3
      );
    },
    (sim) => {
      const start = pendingOffers(sim, 1).find((o) => o.act === 'start-dish');
      if (start === undefined) throw new Error('aucun feu libre');
      standAt(sim, 1, start.object);
      // La commande d'un client pressé passerait devant les deux tickets: personne n'entre, ne finit
      // de lire la carte ni ne se fait noter par le patron avant une demi-minute.
      const later = 30 * SIM_HZ;
      for (const c of sim.world.places.hautefonte?.service?.clients ?? [])
        if (c.state === 'door')
          Object.assign(c, { state: 'expected', until: sim.world.tick + later });
        else if (c.state === 'expected' || c.state === 'reading') c.until += later;
        else if (c.state === 'calling') {
          c.until += later;
          c.since += later;
        }
    },
    // Relevé du 2026-12-29: les cinq premières graines n'ont pas ce moment.
    { seed: 6 },
  );
  // Le temps de charger la partie, le cuisinier se voit toujours offrir les deux.
  for (let second = 0; second < 20; second++) {
    const offer = offerAt(sim, 1, aimOf(sim, 1)?.id ?? '');
    expect(offer?.also, `après ${String(second)} s`).toBeDefined();
    wait(sim, 1);
  }
}, 60_000);

it('fabrique « etoiles-fin »: vingt secondes avant 14 h, le critique a mangé', () => {
  threeStars(
    'etoiles-fin',
    (s, tick) => s.review !== null && s.end - tick < 20 * SIM_HZ && s.tally.served >= 15,
    () => undefined,
    // Un service réussi de plus ouvre la quatrième étoile.
    { wins: STARS_AT[4] - 1 },
  );
}, 60_000);

it('fabrique « etoiles-fete »: la soirée spéciale, juste avant le toast', () => {
  threeStars(
    'etoiles-fete',
    (s, tick) => (tick - s.start) / (s.end - s.start) > 0.67,
    () => undefined,
    { wins: STARS_AT[4], day: 14 },
    1140,
  );
}, 60_000);
