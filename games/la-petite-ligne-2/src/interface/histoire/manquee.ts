/** Ce qu'on lit quand une scène à heure s'abandonne: laquelle, pourquoi, et quand elle revient. */
import type { Content } from '../../donnees/charger';
import { fill } from '../textes';
import { HISTOIRE_TEXTS } from './textes';

const T = HISTOIRE_TEXTS.missed;

/** « 5 h 12 », « 23 h »: l'heure de jeu d'une minute du jour. */
function hourText(minute: number): string {
  const rest = minute % 60;
  const tail = rest === 0 ? '' : `\u00a0${String(rest).padStart(2, '0')}`;
  return `${String(Math.floor(minute / 60) % 24)}\u00a0h${tail}`;
}

/** « Rosalie : « Je file. » »: ce que dit un habitant qui met fin à la conversation pour partir. */
export function farewellText(
  content: Content,
  placeId: string,
  id: string,
  how: 'train' | 'foot',
): string {
  const texts = HISTOIRE_TEXTS.farewell;
  const def = content.places[placeId]?.villagers.find((v) => v.id === id);
  if (def === undefined) return '';
  const own = how === 'train' ? def.life?.farewell : def.life?.leavesOnFoot?.says;
  return fill(texts.line, { nom: def.name, texte: own ?? texts[how] });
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
