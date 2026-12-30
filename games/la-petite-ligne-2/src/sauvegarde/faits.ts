/**
 * La mémoire des faits dans la sauvegarde. Elle pesait plus de la moitié du pire poids: des milliers
 * de clés qui commencent pareil, et `"v"`, `"by"`, `"day"` écrits à chaque fois. Ici, les deux
 * premiers segments d'une clé s'écrivent une seule fois, et un fait tient en une petite liste.
 * L'ordre d'entrée des faits est gardé: le carnet départage par lui deux conversations du même jour.
 * La partie en mémoire et le réseau gardent leur forme: seul le fichier change.
 */
import * as v from 'valibot';
import { FactValueSchema } from '../donnees/schemas/regles';
import type { Fact, ProgressState } from '../etat/progression';

const IntIn = v.pipe(v.number(), v.integer());
/** Qui l'a écrit (`by`: 0, 1, 2 pour le duo), plus 3 ou 6 si `who` vaut 0 ou 1. */
const AuthorIn = v.pipe(IntIn, v.minValue(0), v.maxValue(8));
const DayIn = v.pipe(IntIn, v.minValue(1));
/** Écart de rang avec le fait d'avant sous le même début de clé: petit, donc court à écrire. */
const GapIn = IntIn;
/** Auteur, jour, écart, valeur; sans valeur, elle est `true`, le cas le plus courant. */
const PackedFactSchema = v.union([
  v.strictTuple([AuthorIn, DayIn, GapIn]),
  v.strictTuple([AuthorIn, DayIn, GapIn, FactValueSchema]),
]);
/** Par début de clé (deux segments), puis par fin de clé; fin vide: le début est la clé entière. */
const PackedFactsSchema = v.record(v.string(), v.record(v.string(), PackedFactSchema));
export type PackedFacts = v.InferOutput<typeof PackedFactsSchema>;

const AUTHORS = [0, 1, 'duo'] as const;

/**
 * Où couper la clé: après son deuxième segment. Entière si elle n'en a pas plus, ou si la fin est
 * vide (elle voudrait dire autre chose) ou un nombre (un objet JSON range ces clés-là devant).
 */
function cutOf(key: string): number {
  const first = key.indexOf('.');
  const cut = first < 0 ? -1 : key.indexOf('.', first + 1);
  return cut < 0 || /^\d*$/.test(key.slice(cut + 1)) ? key.length : cut;
}

export function packFacts(memory: ProgressState['memory']): PackedFacts {
  const packed: PackedFacts = {};
  const before = new Map<string, number>();
  let rank = 0;
  for (const key in memory) {
    const fact = memory[key];
    if (fact === undefined) continue;
    const cut = cutOf(key);
    const head = key.slice(0, cut);
    const author = AUTHORS.indexOf(fact.by) + (fact.who === undefined ? 0 : 3 * (fact.who + 1));
    const gap = rank - (before.get(head) ?? 0);
    (packed[head] ??= {})[key.slice(cut + 1)] =
      fact.v === true ? [author, fact.day, gap] : [author, fact.day, gap, fact.v];
    before.set(head, rank);
    rank += 1;
  }
  return packed;
}

/** L'inverse; `null` si la forme n'est pas la bonne (sauvegarde abîmée). */
export function unpackFacts(data: unknown): ProgressState['memory'] | null {
  const parsed = v.safeParse(PackedFactsSchema, data);
  // Pour Valibot, une liste passe pour un objet.
  if (!parsed.success || Array.isArray(data) || Object.values(data ?? {}).some(Array.isArray))
    return null;
  const found: { readonly key: string; readonly rank: number; readonly fact: Fact }[] = [];
  for (const [head, tails] of Object.entries(parsed.output)) {
    let rank = 0;
    for (const [tail, [author, day, gap, value = true]] of Object.entries(tails)) {
      rank += gap;
      const who = Math.floor(author / 3) - 1;
      found.push({
        key: tail === '' ? head : `${head}.${tail}`,
        rank,
        fact: {
          v: value,
          by: AUTHORS[author % 3] ?? 'duo',
          day,
          ...(who === 0 || who === 1 ? { who } : {}),
        },
      });
    }
  }
  found.sort((a, b) => a.rank - b.rank);
  return Object.fromEntries(found.map(({ key, fact }) => [key, fact]));
}
