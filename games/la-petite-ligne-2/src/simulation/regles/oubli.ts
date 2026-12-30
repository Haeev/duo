/**
 * Ce que la mémoire peut oublier quand elle atteint son seuil (`RULES.memory.maxFacts`): les faits
 * qui ne servaient que le jour même. Tout le reste se garde, au-delà du seuil s'il le faut: un fait
 * perdu bloquerait une étape sans un mot.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { WorldState } from '../../etat/monde';
import { DIALOGUES } from '../dialogues/reglages';
import { tellsOf } from '../quetes/recits-liens';

const TOLD = new WeakMap<PlaceContent, ReadonlySet<string>>();

/** Les conversations du lieu dont un récit du carnet dépend. */
function toldIn(place: PlaceContent): ReadonlySet<string> {
  const known = TOLD.get(place);
  if (known !== undefined) return known;
  const steps = Object.values(place.quests).flatMap((q) => q.chapters.flatMap((c) => c.steps));
  const told = new Set(
    place.dialogues.filter((d) => steps.some((step) => tellsOf(step, d))).map((d) => d.id),
  );
  TOLD.set(place, told);
  return told;
}

/**
 * Ce fait ne sert que le jour où il s'écrit: « échange refusé », ou « entendu » d'une conversation
 * qu'aucun récit ne reprend. Un lieu pas encore chargé garde tout: ses fiches ne disent rien.
 */
function servesOneDay(content: Pick<Content, 'places'>, key: string): boolean {
  const [family, place = '', dialogue = ''] = key.split('.');
  if (family === DIALOGUES.refusedPrefix) return true;
  if (family !== DIALOGUES.heardPrefix) return false;
  const known = Object.hasOwn(content.places, place) ? content.places[place] : undefined;
  return known !== undefined && !toldIn(known).has(dialogue);
}

/** Fait `count` places en oubliant les plus vieux de ces faits, jamais ceux du jour. */
export function forgetSpent(
  look: { readonly world: WorldState; readonly content: Pick<Content, 'places'> },
  count: number,
): void {
  const { memory } = look.world.progress;
  const today = look.world.common.day;
  const spent = Object.entries(memory)
    .filter(([key, fact]) => fact.day < today && servesOneDay(look.content, key))
    .sort(([, a], [, b]) => a.day - b.day);
  for (const [key] of spent.slice(0, count)) Reflect.deleteProperty(memory, key);
}
