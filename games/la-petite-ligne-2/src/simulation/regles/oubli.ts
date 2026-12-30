/**
 * Ce que la mémoire peut oublier quand elle atteint son seuil (`RULES.memory.maxFacts`): les faits
 * qui ne servaient que le jour même. Tout le reste se garde, au-delà du seuil s'il le faut: un fait
 * perdu bloquerait une étape sans un mot.
 */
import type { Content } from '../../donnees/charger';
import type { WorldState } from '../../etat/monde';
import { DIALOGUES } from '../dialogues/reglages';
import { tellsOf } from '../quetes/recits-liens';

type Places = Content['places'];

/** Relu quand un lieu de plus se charge: ses fiches peuvent citer une conversation. */
const KEPT = new WeakMap<Places, { readonly loaded: number; readonly keys: ReadonlySet<string> }>();

/** `<lieu>.<dialogue>` de chaque clé « entendu » citée dans ces fiches, avec ou sans `of`. */
function citedIn(node: unknown, out: Set<string>): void {
  if (typeof node !== 'object' || node === null) return;
  for (const [field, value] of Object.entries(node)) {
    if (field !== 'key' || typeof value !== 'string') citedIn(value, out);
    else {
      const [family, place, dialogue] = value.split('.');
      if (family === DIALOGUES.heardPrefix) out.add(`${String(place)}.${String(dialogue)}`);
    }
  }
}

/**
 * Les conversations dont l'« entendu » sert encore un autre jour: un récit du carnet les reprend, ou
 * une condition d'une fiche les lit (« une fois par an », le souvenir d'un savon). Lu une fois.
 */
function kept(places: Places): ReadonlySet<string> {
  const loaded = Object.keys(places).length;
  const known = KEPT.get(places);
  if (known?.loaded === loaded) return known.keys;
  const out = new Set<string>();
  for (const [id, sheets] of Object.entries(places)) {
    // La carte, de loin la plus lourde, ne porte aucune condition.
    for (const [part, sheet] of Object.entries(sheets)) if (part !== 'map') citedIn(sheet, out);
    const steps = Object.values(sheets.quests).flatMap((q) => q.chapters.flatMap((c) => c.steps));
    for (const d of sheets.dialogues)
      if (steps.some((step) => tellsOf(step, d))) out.add(`${id}.${d.id}`);
  }
  KEPT.set(places, { loaded, keys: out });
  return out;
}

/**
 * Ce fait ne sert que le jour où il s'écrit: « échange refusé », ou « entendu » d'une conversation
 * que rien ne relit. Un lieu pas encore chargé garde tout: ses fiches ne disent rien.
 */
function servesOneDay(places: Places, key: string): boolean {
  const [family, place = '', dialogue = ''] = key.split('.');
  if (family === DIALOGUES.refusedPrefix) return true;
  if (family !== DIALOGUES.heardPrefix || !Object.hasOwn(places, place)) return false;
  return !kept(places).has(`${place}.${dialogue}`);
}

/** Ce qui reste à oublier, par partie, le plus vieux à la fin; trié une fois par jour de jeu. */
const SPENT = new WeakMap<WorldState, { readonly day: number; readonly keys: string[] }>();

/** Fait `count` places en oubliant les plus vieux de ces faits, jamais ceux du jour. */
export function forgetSpent(
  look: { readonly world: WorldState; readonly content: Pick<Content, 'places'> },
  count: number,
): void {
  const { memory } = look.world.progress;
  const { day } = look.world.common;
  let spent = SPENT.get(look.world);
  if (spent?.day !== day) {
    // Seul un jour nouveau fait vieillir des faits: rien à relire d'ici là.
    const old = Object.entries(memory)
      .filter(([key, fact]) => fact.day < day && servesOneDay(look.content.places, key))
      .sort(([, a], [, b]) => b.day - a.day);
    spent = { day, keys: old.map(([key]) => key) };
    SPENT.set(look.world, spent);
  }
  for (let left = count; left > 0;) {
    const key = spent.keys.pop();
    if (key === undefined) return;
    // Réécrit aujourd'hui entre-temps, ou déjà effacé: il ne compte pas.
    if ((memory[key]?.day ?? day) >= day) continue;
    Reflect.deleteProperty(memory, key);
    left--;
  }
}
