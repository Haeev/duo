/** Les lots des lieux (ADR 0029): quels lieux en ont, et comment lire leurs fiches. */
import lots from 'virtual:lots/lieux';

const PREFIX = '/donnees/';

/** Chemins depuis la racine du paquet, ramenés à `donnees/`. */
export function dataTable(
  files: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(files).map(([path, value]) => [path.slice(PREFIX.length), value]),
  );
}

/** Les lieux dont le contenu n'est pas au démarrage. */
export const lotPlaces: ReadonlySet<string> = new Set(Object.keys(lots));

/** Les ressources absentes du démarrage, et le lieu dont le lot les réserve. */
export const reservedResources: ReadonlyMap<string, string> = new Map(
  Object.entries(lots).flatMap(([place, lot]) =>
    lot.reserved.map((id): [string, string] => [id, place]),
  ),
);

/** Les fichiers de décors d'un lieu, lus avec ses fiches. */
export const decorsOfPlace = (place: string): readonly string[] => lots[place]?.decors ?? [];

/** Tous ceux que le lancement n'attend pas: chacun vient avec son lieu. */
export const placeDecors: ReadonlySet<string> = new Set(
  Object.values(lots).flatMap((lot) => lot.decors),
);

/** Les fiches du lot d'un lieu, par chemin relatif à `donnees/`. */
export async function placeFiles(place: string): Promise<Readonly<Record<string, unknown>>> {
  const lot = lots[place];
  if (lot === undefined) throw new Error(`lieu sans lot: ${place}`);
  return dataTable(await lot.files());
}
