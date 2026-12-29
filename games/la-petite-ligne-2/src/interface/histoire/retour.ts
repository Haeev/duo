/** Quand une scène à heure recommencera: à son heure, ou à la même fête l'an prochain. */
import type { Content } from '../../donnees/charger';
import { fill } from '../textes';
import { HISTOIRE_TEXTS } from './textes';

/** « 5 h 12 », « 23 h »: l'heure de jeu d'une minute du jour. */
function hourText(minute: number): string {
  const rest = minute % 60;
  const tail = rest === 0 ? '' : `\u00a0${String(rest).padStart(2, '0')}`;
  return `${String(Math.floor(minute / 60) % 24)}\u00a0h${tail}`;
}

/** L'heure et la fête du déclencheur; `null`: aucune heure n'est dite. */
export function returnOf(
  content: Content,
  placeId: string,
  sceneId: string,
): { readonly hour: string; readonly feast: string | null } | null {
  const trigger = content.places[placeId]?.scenes[sceneId]?.trigger;
  const when = trigger?.when ?? [];
  const minute = trigger?.at ?? when.find((c) => c.type === 'time_is')?.from;
  if (minute === undefined) return null;
  const id = when.find((c) => c.type === 'event_is')?.events[0];
  // Une veillée de chaque soir n'est pas une fête à attendre un an.
  const feast = (content.time.events[placeId] ?? []).find(
    (e) => e.id === id && e.when.type === 'date',
  );
  return { hour: hourText(minute), feast: feast?.name ?? null };
}

/**
 * « il faudra tout recommencer à 5 h 12 »: la fin d'un dernier appel. Une fête a sa date: on la
 * nomme, une autre fête ne ramènerait pas cette scène.
 */
export function againText(content: Content, placeId: string, sceneId: string): string {
  const back = returnOf(content, placeId, sceneId);
  const texts = HISTOIRE_TEXTS.scene.again;
  if (back === null) return texts.any;
  return back.feast === null
    ? fill(texts.hour, { heure: back.hour })
    : fill(texts.feast, { fete: back.feast });
}
