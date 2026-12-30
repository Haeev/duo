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
/** Sans les fiches de foule: leur contrôle coûte 3 s par chargement. Pour qui ne la regarde pas. */
export function sansFoule(files: Record<string, unknown>): void {
  for (const file of Object.keys(files))
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- fichiers indexés par chemin
    if (file.endsWith('/foule.json')) delete files[file];
}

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
  // Sans l'attente du compte: la réplique suffit à ces essais, et le rôle suit le lieu du déclencheur.
  file.beats = (file.beats as Json[]).filter((beat) => beat.do !== 'await');
  // Une étape l'attend: c'est la suite qui ne continue pas sans l'autre.
  const quest = files[`lieux/${HAUTEFONTE}/quetes/${QUEST}.json`] as {
    chapters: { steps: { id: string; done: Json[] }[] }[];
  };
  const step = quest.chapters.flatMap((c) => c.steps).find((s) => s.id === 'escalier');
  step?.done.push({ type: 'scene_seen', scene: 'onze-portes' });
}

/** La partie dit l'acte des visas ouvert à cette étape, celles d'avant franchies. */
export function atStep(sim: Sim, step: string, passed: readonly string[]): void {
  const quest = sim.world.progress.quests[QUEST];
  if (quest === undefined) throw new Error('suite');
  const before = ['arrivee', 'kiosque', 'guichet', ...passed];
  Object.assign(quest, { chapter: 'quatre-visas', step, passed: before });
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
