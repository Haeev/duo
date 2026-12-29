/**
 * Contrôle de la table de musique contre le contenu du jeu: un lieu, une zone, un intérieur, une
 * scène ou une fête mal écrits rendraient une règle muette sans un mot. Un lieu à lots pas encore
 * lu (ADR 0029) est connu par son nom; ce qu'il contient se contrôle quand il est là (les essais
 * lisent tous les lieux).
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { MusicTable, When } from './schemas';

/** Les fautes, une par ligne; vide: la table suit le contenu. */
export function checkMusicTable(
  table: MusicTable,
  content: Pick<Content, 'places' | 'time'>,
  later: ReadonlySet<string>,
): readonly string[] {
  const problems: string[] = [];
  const known = (place: string): boolean => place in content.places || later.has(place);
  const checkPlaces = (places: Iterable<string>, where: (place: string) => string): void => {
    for (const place of places)
      if (!known(place)) problems.push(`${where(place)}: lieu inconnu « ${place} »`);
  };

  const checkNames = (
    names: readonly string[] | undefined,
    places: readonly string[] | undefined,
    label: string,
    has: (place: string, name: string) => boolean,
  ): void => {
    const among = places ?? Object.keys(content.places);
    // Une règle qui vise un lieu pas encore lu: rien à comparer.
    if (among.some((place) => !(place in content.places))) return;
    for (const name of names ?? [])
      if (!among.some((place) => has(place, name)))
        problems.push(
          `${label} « ${name} »${places === undefined ? '' : ` (${places.join(', ')})`}`,
        );
  };
  const checkWhen = (when: When, where: string): void => {
    checkPlaces(when.places ?? [], () => where);
    checkNames(
      when.scenes,
      when.places,
      `${where}: scène inconnue`,
      (place, id) => content.places[place]?.scenes[id] !== undefined,
    );
    checkNames(
      when.events,
      when.places,
      `${where}: fête inconnue`,
      (place, id) => content.time.events[place]?.some((event) => event.id === id) ?? false,
    );
  };
  table.rules.forEach((rule, i) => {
    checkWhen(rule.when, `rules.${String(i)} (${rule.id})`);
  });
  table.modifiers.forEach((modifier, i) => {
    checkWhen(modifier.when, `modifiers.${String(i)} (${modifier.id})`);
  });
  checkPlaces(Object.keys(table.arrivals), (place) => `arrivals.${place}`);
  checkPlaces(Object.keys(table.zones), (place) => `zones.${place}`);
  for (const [id, names] of Object.entries(table.zones)) {
    const place: PlaceContent | undefined = content.places[id];
    if (place === undefined) continue;
    for (const zone of Object.keys(names)) {
      const onMap = place.map.zones?.[zone] !== undefined;
      const room = place.interiors.some((interior) => interior.id === zone);
      if (!onMap && !room) problems.push(`zones.${id}.${zone}: ni zone ni intérieur de ce lieu`);
      if (onMap && room) problems.push(`zones.${id}.${zone}: zone et intérieur du même nom`);
    }
  }
  for (const [id, place] of Object.entries(content.places))
    for (const track of Object.values(place.def.music ?? {}))
      if (!(track in table.tracks))
        problems.push(`lieux/${id}/lieu.json: music: morceau inconnu « ${track} »`);
  return problems.map((line) => `musique: ${line}`);
}
