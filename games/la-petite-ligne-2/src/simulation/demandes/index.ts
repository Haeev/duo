/**
 * Système « petites demandes » (plan de fin d'Aubrune, ligne 3.5). Chez l'hôte, une fois par
 * seconde de jeu réelle, dans le lieu où l'on joue:
 * - au premier contrôle de chaque jour, tire (ou non) la demande du jour: jamais plus d'une,
 *   jamais le même habitant que la veille, jamais un habitant que l'histoire mobilise (scène en
 *   cours, en file, ou qui va partir aujourd'hui), jamais une demande dont l'objet ne s'obtient pas
 *   encore (les conditions de sa fiche), jamais rien un jour de fête;
 * - suspend la demande tant qu'une scène occupe son habitant, la rouvre ensuite.
 * Le dialogue de la demande est fabriqué au chargement (`donnees/demandes.ts`): remettre l'objet,
 * la récompense et le fait « honorée » passent par le moteur de dialogues. Tout l'état tient en
 * faits de la mémoire (`reglages.ts`): sauvegarde et réseau inchangés.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { RequestContent } from '../../donnees/charger';
import type { RequestDef } from '../../donnees/schemas/demande';
import type { SimContext, GameSystem } from '../noyau/systemes';
import { SIM_HZ } from '../noyau/constantes';
import { eventsOn } from '../monde/agenda';
import { placeKey, unitHash } from '../monde/meteo';
import { evaluateAll, type RuleContext } from '../regles/conditions';
import { recall, remember } from '../regles/memoire';
import { evaluateStepAll } from '../quetes/conditions';
import { sceneSeenOn } from '../quetes/faits';
import { sceneCast } from './lecture';
import { REQUESTS, requestKey, requestSeenKey } from './reglages';

/** Habitants occupés par la scène en cours ou en file; `upcoming`: aussi par celles qui vont partir. */
export function mobilizedVillagers(
  sim: Pick<SimContext, 'world' | 'content'>,
  place: PlaceContent,
  upcoming: boolean,
): Set<string> {
  const { world } = sim;
  const out = new Set<string>();
  const add = (id: string | null | undefined): void => {
    const scene = id === null || id === undefined ? undefined : place.scenes[id];
    if (scene !== undefined) for (const who of sceneCast(scene)) out.add(who);
  };
  add(world.common.story?.scene?.id);
  for (const id of world.common.story?.queue ?? []) add(id);
  if (!upcoming) return out;
  const ctx: RuleContext = { world, content: sim.content, actor: null };
  for (const scene of Object.values(place.scenes)) {
    const trigger = scene.trigger;
    if (trigger === null) continue;
    const seen = sceneSeenOn(world, place.def.id, scene.id);
    if (trigger.repeat === 'once' ? seen !== null : seen === world.common.day) continue;
    if (evaluateStepAll(ctx, trigger.when)) add(scene.id);
  }
  return out;
}

function eligible(
  sim: SimContext,
  placeId: string,
  place: PlaceContent,
  requests: RequestContent,
  mobilized: ReadonlySet<string>,
): RequestDef[] {
  const today = sim.world.common.day;
  const { settings } = requests;
  const ctx: RuleContext = { world: sim.world, content: sim.content, actor: null };
  const last = recall(sim.world, requestKey(placeId, REQUESTS.facts.last));
  const here = sim.world.places[placeId]?.villagers ?? {};
  // Arrivé et pas reparti: les conditions de sa fiche, et sa présence (« inside » reste permis, le
  // tirage se fait à l'aube).
  const around = (id: string): boolean => {
    const state = here[id];
    const def = place.villagers.find((v) => v.id === id);
    if (state === undefined || def === undefined) return false;
    const life = def.life;
    const presence = state.life?.presence;
    if (presence === 'away' || presence === 'leaving') return false;
    if (life === undefined) return true;
    if (life.arrives !== null && !evaluateAll(ctx, life.arrives)) return false;
    return life.leaves === null || !evaluateAll(ctx, life.leaves);
  };
  return requests.list.filter((request) => {
    if (!around(request.villager) || mobilized.has(request.villager)) return false;
    if (last?.v === request.villager && today - last.day < settings.villagerGapDays) return false;
    const seen = recall(sim.world, requestSeenKey(placeId, request.id))?.v;
    if (typeof seen === 'number' && today - seen < settings.repeatAfterDays) return false;
    return evaluateAll(ctx, request.when);
  });
}

/** Tire la demande du jour du lieu: au plus une, parfois aucune. */
export function drawRequest(sim: SimContext, placeId: string): void {
  const place = sim.content.places[placeId];
  const requests = place?.requests;
  if (place === undefined || requests === null || requests === undefined) return;
  const today = sim.world.common.day;
  const { settings } = requests;
  const where = placeKey(placeId);
  remember(sim, requestKey(placeId, REQUESTS.facts.day), today, 'duo');
  const none = (): void => {
    remember(sim, requestKey(placeId, REQUESTS.facts.today), REQUESTS.states.none, 'duo');
    remember(sim, requestKey(placeId, REQUESTS.facts.state), REQUESTS.states.none, 'duo');
  };
  if (
    today < settings.firstDay ||
    // Une fête a sa date; la première veillée du quai, elle, revient chaque soir jusqu'à ce qu'on y aille.
    eventsOn(sim, placeId, today).some(
      (e) => e.when.type === 'date' && REQUESTS.feastKinds.includes(e.kind),
    ) ||
    unitHash(sim.world.seed, where, today, REQUESTS.salts.chance) >= settings.chance
  ) {
    none();
    return;
  }
  const choices = eligible(sim, placeId, place, requests, mobilizedVillagers(sim, place, true));
  const index = Math.min(
    choices.length - 1,
    Math.floor(unitHash(sim.world.seed, where, today, REQUESTS.salts.pick) * choices.length),
  );
  const request = choices[index];
  if (request === undefined) {
    none();
    return;
  }
  remember(sim, requestKey(placeId, REQUESTS.facts.today), request.id, 'duo');
  remember(sim, requestKey(placeId, REQUESTS.facts.state), REQUESTS.states.open, 'duo');
  remember(sim, requestKey(placeId, REQUESTS.facts.last), request.villager, 'duo');
  remember(sim, requestSeenKey(placeId, request.id), today, 'duo');
}

/** Une demande ouverte se met en pause tant qu'une scène occupe son habitant, puis reprend. */
function syncPause(sim: SimContext, placeId: string, content: Content): void {
  const state = recall(sim.world, requestKey(placeId, REQUESTS.facts.state))?.v;
  if (state !== REQUESTS.states.open && state !== REQUESTS.states.paused) return;
  const id = recall(sim.world, requestKey(placeId, REQUESTS.facts.today))?.v;
  const place = content.places[placeId];
  const request = place?.requests?.list.find((r) => r.id === id);
  if (place === undefined || request === undefined) return;
  const busy = mobilizedVillagers(sim, place, false).has(request.villager);
  const wanted = busy ? REQUESTS.states.paused : REQUESTS.states.open;
  if (state !== wanted) remember(sim, requestKey(placeId, REQUESTS.facts.state), wanted, 'duo');
}

function step(sim: SimContext): void {
  // Une fois par seconde de jeu réelle: le jour et les scènes ne changent pas plus vite.
  if (sim.world.tick % SIM_HZ !== 0) return;
  const placeId = sim.world.common.place;
  if ((sim.content.places[placeId]?.requests ?? null) === null) return;
  if (recall(sim.world, requestKey(placeId, REQUESTS.facts.day))?.v !== sim.world.common.day)
    drawRequest(sim, placeId);
  else syncPause(sim, placeId, sim.content);
}

export const requestSystem: GameSystem = { id: 'demandes', step };
