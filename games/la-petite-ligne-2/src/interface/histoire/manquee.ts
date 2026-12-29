/** Ce qu'on lit quand une scène à heure s'abandonne: laquelle, pourquoi, et quand elle revient. */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Farewell } from '../../donnees/schemas/vie-habitant';
import type { ReadonlyWorld } from '../../etat/monde';
import { isLeaving } from '../../simulation/habitants/depart';
import { trainFor } from '../../simulation/monde/marchepied';
import { evaluateAll } from '../../simulation/regles/conditions';
import { lastCall } from '../../simulation/scenes/attente';
import { fill } from '../textes';
import { HISTOIRE_TEXTS } from './textes';

const T = HISTOIRE_TEXTS.missed;

/** Un congé tel que l'hôte l'envoie. */
interface Farewelled {
  readonly villager: string;
  readonly farewell: 'train' | 'foot';
  readonly turn?: number;
}

/** « 5 h 12 », « 23 h »: l'heure de jeu d'une minute du jour. */
function hourText(minute: number): string {
  const rest = minute % 60;
  const tail = rest === 0 ? '' : `\u00a0${String(rest).padStart(2, '0')}`;
  return `${String(Math.floor(minute / 60) % 24)}\u00a0h${tail}`;
}

/** La phrase de ce départ (`turn`); `world` absent: sans regarder leurs conditions. */
function pick(
  farewell: Farewell | undefined,
  content: Content,
  world: ReadonlyWorld | null,
  turn: number,
): string | undefined {
  if (farewell === undefined || typeof farewell === 'string') return farewell;
  const fit = farewell.filter(
    (f) => world === null || evaluateAll({ world, content, actor: null }, f.when ?? []),
  );
  return fit[turn % Math.max(1, fit.length)]?.says;
}

/** « Rosalie : « Je file. » »: ce que dit un habitant qui met fin à la conversation pour partir. */
export function farewellText(
  content: Content,
  placeId: string,
  id: string,
  how: 'train' | 'foot',
  world: ReadonlyWorld | null = null,
  turn = 0,
): string {
  const texts = HISTOIRE_TEXTS.farewell;
  const def = content.places[placeId]?.villagers.find((v) => v.id === id);
  if (def === undefined) return '';
  const own = how === 'train' ? def.life?.farewell : def.life?.leavesOnFoot?.says;
  return fill(texts.line, { nom: def.name, texte: pick(own, content, world, turn) ?? texts[how] });
}

/**
 * Le même congé, relu après coup (un écran le cachait): ses mots tant qu'ils sont vrais (sa rame est
 * là, ou il marche encore vers chez lui), sinon ce qui s'est passé.
 */
export function lateFarewellText(
  content: Content,
  world: ReadonlyWorld,
  event: Farewelled,
): string {
  const place = content.places[world.common.place];
  const def = place?.villagers.find((v) => v.id === event.villager);
  if (place === undefined || def === undefined) return '';
  const villager = world.places[world.common.place]?.villagers[event.villager];
  const fresh =
    event.farewell === 'train'
      ? trainFor({ content, world }, place) === 'here'
      : isLeaving(villager);
  return fresh
    ? farewellText(content, place.def.id, def.id, event.farewell, world, event.turn)
    : fill(HISTOIRE_TEXTS.farewell.gone[event.farewell], { nom: def.name });
}

/**
 * Le dernier appel d'une scène rangée dans ce lieu, `null`: aucune ne va s'arrêter. Pas par-dessus
 * une réplique: elle se lit d'abord. `read`: les scènes dont l'appel est déjà lu.
 */
export function pausedCall(
  content: Content,
  world: ReadonlyWorld,
  me: PlayerIndex,
  read: ReadonlySet<string>,
): { readonly scene: string; readonly text: string } | null {
  const story = world.common.story;
  if (!story?.paused) return null;
  const { scene: playing, paused } = story;
  const scenes = content.places[world.common.place]?.scenes;
  if (playing !== null && scenes?.[playing.id]?.beats[playing.beat]?.do === 'say') return null;
  for (const run of paused) {
    if (read.has(run.id)) continue;
    const def = run.place === world.common.place ? scenes?.[run.id] : undefined;
    const call = def === undefined ? null : lastCall({ world, content }, def, run, me);
    if (def === undefined || call === null) continue;
    const how = call.mine === 'stay' ? 'stay' : call.both ? 'both' : 'alone';
    const text = HISTOIRE_TEXTS.scene.pausedCall[how];
    return { scene: run.id, text: fill(text, { titre: def.title }) };
  }
  return null;
}

export function missedText(
  content: Content,
  placeId: string,
  sceneId: string,
  why: 'away' | 'late' = 'away',
): string {
  const scene = content.places[placeId]?.scenes[sceneId];
  const when = scene?.trigger?.when ?? [];
  const minute = scene?.trigger?.at ?? when.find((c) => c.type === 'time_is')?.from;
  if (scene === undefined || minute === undefined) return '';
  const feast = when.find((c) => c.type === 'event_is')?.events[0];
  // Une veillée de chaque soir n'est pas une fête à attendre un an.
  const name = (content.time.events[placeId] ?? []).find(
    (e) => e.id === feast && e.when.type === 'date',
  )?.name;
  const values = { titre: scene.title, heure: hourText(minute), fete: name ?? '' };
  if (why === 'late') return fill(name === undefined ? T.lateHour : T.lateFeast, values);
  return fill(name === undefined ? T.hour : T.feast, values);
}
