/** Aides des tests du service de restaurant (Midi pile): un service joué par les deux robots. */
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Post } from '../src/donnees/schemas/service';
import { passDoor, doorChain, playerInterior } from '../src/simulation/lieux/index';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { pendingOffers } from '../src/simulation/service/offres';
import { HAUTEFONTE } from './aides-hautefonte';
import { contextOf } from './aides-l3';
import { createRobots, objectAt, pathTo, REASONABLE, type RobotSettings } from './robots-service';

export { ATTENTIVE, pathTo, REASONABLE } from './robots-service';

const PLAYERS = [0, 1] as const;

export interface Rhythm {
  /** Secondes de service, tickets pris, plus long temps mort et total de chaque poste. */
  seconds: number;
  tickets: number;
  readonly longest: Record<Post, number>;
  readonly idle: Record<Post, number>;
  /** Seconde du service où finit le plus long temps mort de chaque poste. */
  readonly at: Record<Post, number>;
}

export interface ServiceRun {
  readonly events: GameEvent[];
  readonly rhythm: Rhythm;
}

/** Entre par la porte et se tient au milieu de l'entrée de la brasserie. */
export function enterBrasserie(sim: Sim, player: PlayerIndex): void {
  const place = sim.content.places[HAUTEFONTE];
  const hook = place?.map.objects.find((o) => o.id === 'brasserie-comptoir');
  if (place === undefined || hook === undefined) throw new Error('brasserie absente');
  const { body } = sim.world.players[player];
  for (const hop of doorChain(place, body.x, body.y, hook.x, hook.y + 1.5) ?? []) {
    body.x = hop.fromX;
    body.y = hop.fromY;
    if (!passDoor(contextOf(sim), player, hop.door)) throw new Error(`porte ${hop.door}`);
  }
  if (playerInterior(sim, player) !== 'brasserie') throw new Error('pas entré');
}

/** Joue le service en cours jusqu'à sa fin (ou `until`) et mesure le rythme de chaque poste. */
export function playService(
  sim: Sim,
  settings: RobotSettings = REASONABLE,
  until: (sim: Sim) => boolean = () => false,
): ServiceRun {
  const robots = createRobots(settings);
  const events: GameEvent[] = [];
  const rhythm: Rhythm = {
    seconds: 0,
    tickets: 0,
    longest: { salle: 0, cuisine: 0 },
    idle: { salle: 0, cuisine: 0 },
    at: { salle: 0, cuisine: 0 },
  };
  const streak: Record<Post, number> = { salle: 0, cuisine: 0 };
  while (serviceOf(sim) !== null && !until(sim) && rhythm.seconds < 400) {
    const drives = PLAYERS.map((p) => robots.drive(sim, p));
    const [a, b] = drives;
    if (a === undefined || b === undefined) break;
    step(
      sim,
      [a.input, b.input],
      PLAYERS.flatMap((player) =>
        (drives[player]?.intents ?? []).map((intent) => ({ player, intent })),
      ),
    );
    events.push(...sim.events);
    rhythm.seconds += SIM_DT;
    const state = serviceOf(sim)?.state;
    if (state === undefined) break;
    for (const p of PLAYERS) {
      const post = state.posts[p];
      if (post === null) continue;
      const busy =
        state.work[p] !== null || state.carry[p] !== null || pendingOffers(sim, p).length > 0;
      streak[post] = busy ? 0 : streak[post] + SIM_DT;
      if (!busy) rhythm.idle[post] += SIM_DT;
      if (streak[post] > rhythm.longest[post]) {
        rhythm.longest[post] = streak[post];
        rhythm.at[post] = rhythm.seconds;
      }
    }
  }
  rhythm.tickets = events.filter((e) => e.type === 'service_ticket').length;
  return { events, rhythm };
}

/** Pose ce joueur à une place libre d'où la touche d'action vise ce meuble du service. */
export function standAt(sim: Sim, player: PlayerIndex, id: string): void {
  const last = pathTo(sim, player, id).at(-1);
  const target = objectAt(sim, id);
  const { body } = sim.world.players[player];
  if (last === undefined) throw new Error(`aucune place devant ${id}`);
  body.x = last.x;
  body.y = last.y;
  body.speed = 0;
  // Vers le point du meuble le plus proche, comme la visée.
  const x = Math.max(target.x - target.w / 2, Math.min(body.x, target.x + target.w / 2));
  const y = Math.max(target.y - target.h / 2, Math.min(body.y, target.y + target.h / 2));
  body.facing = Math.atan2(y - body.y, x - body.x);
}
