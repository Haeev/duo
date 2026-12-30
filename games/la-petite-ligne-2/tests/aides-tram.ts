/** Le tramway dans les tests: Hautefonte ouvert, les deux joueurs en ville à l'heure voulue. */
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Content } from '../src/donnees/charger';
import { remember } from '../src/simulation/regles/memoire';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';
import { HAUTEFONTE, openHautefonte, QUEST } from './aides-hautefonte';

type Json = Record<string, unknown>;

/** Le jeu qui commence directement à Hautefonte. */
export function tramContent(
  edit: (files: Record<string, Json>) => void = () => undefined,
): Promise<Content> {
  return openHautefonte((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: HAUTEFONTE, minute: 600 };
    edit(files);
  });
}

/**
 * Scène d'exemple: « Onze portes » telle qu'un joueur seul la déclencherait, le temps de l'étape
 * `escalier`. Le jeu n'a plus de scène à lieu pour un seul; le moteur et ses avis la permettent toujours.
 */
export function landingForOne(files: Record<string, Json>): void {
  const file = files[`lieux/${HAUTEFONTE}/scenes/onze-portes.json`];
  if (file === undefined) throw new Error('scène absente');
  const when = [
    { type: 'remembered', key: 'hautefonte.acte1.escalier', equals: 'ouvert' },
    { type: 'reach', point: 'palier-cinquieme', who: 'one', radius: 2.5 },
  ];
  file.trigger = { at: null, when, repeat: 'once' };
}

/** Une partie en ville à `minutes`, la Ceinture ouverte (étape `kiosque` faite), scènes levées. */
export function inTown(content: Content, minutes: number, open = true): Sim {
  const sim = newSim(content);
  const ctx = contextOf(sim);
  if (open) remember(ctx, 'hautefonte.acte1.kiosque', 'fait', 'duo');
  // La suite s'ouvre au bout de quelques pas, avec la scène de l'arrivée: on la dit jouée.
  wait(sim, 0.5);
  const quest = sim.world.progress.quests[QUEST];
  if (open && quest !== undefined)
    Object.assign(quest, { step: 'guichet', passed: ['arrivee', 'kiosque'] });
  const { story } = sim.world.common;
  if (story !== undefined) {
    story.scene = null;
    story.queue = [];
  }
  // Cette scène a pu figer l'horloge un instant: on la dit rattrapée, puisqu'on change d'heure.
  const { tramway } = sim.world.places[HAUTEFONTE] ?? {};
  if (tramway !== undefined) Reflect.deleteProperty(tramway, 'pauses');
  sim.world.minutes = minutes;
  for (const p of [0, 1] as const) sim.world.players[p].money = 500;
  return sim;
}

/** Une place dite depuis le point « arret-gare »: les tests suivent la carte si elle bouge. */
export function byStop(content: Content, dx: number, dy: number): { x: number; y: number } {
  const point = content.places[HAUTEFONTE]?.map.points['arret-gare'];
  if (point === undefined) throw new Error('point « arret-gare » absent');
  return { x: point.x + dx, y: point.y + dy };
}

/** Pose ce joueur à `dx`, `dy` mètres du point de l'arrêt. */
export function putByStop(sim: Sim, p: PlayerIndex, dx: number, dy: number, facing: number): void {
  const { x, y } = byStop(sim.content, dx, dy);
  put(sim, p, x, y, facing);
}

/** Sur le quai, devant la portière `door` (0: la première de la motrice), face à la rame. */
export function atDoor(sim: Sim, player: PlayerIndex, door = 0): void {
  putByStop(sim, player, -0.05, [5.2, 1.4, -1.4, -5.2][door] ?? 5.2, Math.PI);
}

/** Avance jusqu'à `minutes` (minute du jour), au plus `limit` secondes de simulation. */
export function until(sim: Sim, minutes: number, limit = 400): ReturnType<typeof wait> {
  const events: ReturnType<typeof wait> = [];
  for (let t = 0; t < limit && sim.world.minutes < minutes; t += 0.1)
    events.push(...wait(sim, 0.1));
  return events;
}
