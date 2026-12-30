/**
 * Ce que la règle `vitrine` (`coherence-abords.ts`) n'a pas pu juger, faute de savoir où sont les
 * vitres. Sans ces lignes, un lieu sans manifeste rendait zéro alerte, comme un lieu sans défaut.
 * Module pur: ni fichier ni horloge.
 */
import type { CarteArbres } from '../coherence.ts';

export interface NonJugees {
  /** Une donnée manque: le mode strict échoue. */
  readonly manques: readonly string[];
  /** Le rendu ne dit pas les vitres de ces façades: à savoir, rien à corriger au plan. */
  readonly dites: readonly string[];
}

export function vitrinesNonJugees(
  carte: CarteArbres,
  /** Les bâtiments du manifeste du lieu; `null`: pas de manifeste. */
  manifeste: ReadonlySet<string> | null,
  sansTravees: readonly { readonly batiment: string; readonly cote: string }[],
): NonJugees {
  const batiments = carte.buildings ?? {};
  // Un quai n'a pas de porte; un immeuble de ville a ses vitrines par le calcul du rendu.
  const attendus = Object.entries(batiments)
    .filter(([, b]) => b.door !== null && b.form === undefined)
    .map(([id]) => id);
  const manques: string[] = [];
  if (manifeste === null) {
    if (attendus.length > 0)
      manques.push(
        `vitrines non jugées: pas de manifeste des bâtiments (${String(attendus.length)} bâtiment${attendus.length > 1 ? 's' : ''}: ${attendus.join(', ')})`,
      );
  } else {
    for (const id of attendus)
      if (!manifeste.has(id))
        manques.push(`vitrines non jugées: « ${id} » est sur la carte, pas au manifeste`);
    for (const id of manifeste)
      if (batiments[id] === undefined)
        manques.push(`vitrines non jugées: « ${id} » est au manifeste, pas sur la carte`);
  }
  const cotes = new Map<string, string[]>();
  for (const { batiment, cote } of sansTravees)
    cotes.set(batiment, [...(cotes.get(batiment) ?? []), cote]);
  const dites =
    cotes.size === 0
      ? []
      : [
          `façades sans travée de commerce, non jugées: ${[...cotes].map(([id, c]) => `${id} (${c.join(', ')})`).join('; ')}`,
        ];
  return { manques, dites };
}
