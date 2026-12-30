/**
 * Contrôle de la table de musique contre le contenu du jeu: un lieu, une zone, un intérieur, une
 * scène ou une fête mal écrits rendraient une règle muette sans un mot. Strict dans les essais
 * (`checkMusicTable`); en jeu, `lancement.ts` écarte la faute et le reste joue.
 *
 * Un lieu à lots pas encore lu (ADR 0029) est connu par son nom seulement. Une règle qui le nomme
 * dans `places` n'est pas comparée à ce qu'il contient.
 */
import type { Content } from '../../donnees/charger';
import type { MusicTable, When } from './schemas';
import type { MusicFault } from './table';

export interface ContentFault extends MusicFault {
  /** Peut-être un nom d'un lieu pas encore lu: à préciser dans les données, pas une faute en jeu. */
  readonly unsure?: boolean;
}

export function contentFaults(
  table: MusicTable,
  content: Pick<Content, 'places' | 'time'>,
  later: ReadonlySet<string>,
): readonly ContentFault[] {
  const faults: ContentFault[] = [];
  const loaded = (place: string): boolean => place in content.places;
  const known = (place: string): boolean => loaded(place) || later.has(place);
  const unread = [...later].some((place) => !loaded(place));

  /** Noms de zones qu'on peut entendre dans ce lieu: ceux de la table et ceux du plan. */
  const zonesOf = (id: string): ReadonlySet<string> =>
    new Set([
      ...Object.values(table.zones[id] ?? {}),
      ...(content.places[id]?.map.musicZones ?? []).map((zone) => zone.name),
    ]);
  const hasZone = (place: string, name: string): boolean => zonesOf(place).has(name);

  const checkWhen = (when: When, at: MusicFault['at'], where: string): void => {
    const { places } = when;
    const say = (text: string, unsure = false): void => {
      faults.push({ at, text: `${where}: ${text}`, unsure });
    };
    for (const place of places ?? []) if (!known(place)) say(`lieu inconnu « ${place} »`);
    const checkNames = (
      names: readonly string[] | undefined,
      label: string,
      has: (place: string, name: string) => boolean,
    ): void => {
      // Un lieu nommé mais pas encore lu: rien à comparer.
      if (places?.some((place) => !loaded(place)) === true) return;
      const among = places ?? Object.keys(content.places);
      for (const name of names ?? []) {
        if (among.some((place) => has(place, name))) continue;
        if (places !== undefined) say(`${label} « ${name} » (${places.join(', ')})`);
        else if (unread)
          say(`${label} « ${name} » (d'un lieu à lots ? nomme-le dans « places »)`, true);
        else say(`${label} « ${name} »`);
      }
    };
    checkNames(when.zones, 'zone inconnue', hasZone);
    checkNames(when.outside, 'zone inconnue', hasZone);
    for (const scenes of [when.scenes, when.seen, when.past])
      checkNames(
        scenes,
        'scène inconnue',
        (place, id) => content.places[place]?.scenes[id] !== undefined,
      );
    checkNames(
      when.events,
      'fête inconnue',
      (place, id) => content.time.events[place]?.some((event) => event.id === id) ?? false,
    );
    // Une zone n'existe que dans son lieu: un lieu sans aucune zone de la règle ne la jouerait jamais.
    const { zones } = when;
    if (zones !== undefined)
      for (const place of places ?? [])
        if (loaded(place) && !zones.some((zone) => hasZone(place, zone)))
          say(`« ${place} » n'a aucune zone de la règle`);
  };
  for (const list of ['rules', 'modifiers'] as const)
    table[list].forEach((entry, i) => {
      checkWhen(entry.when, [list, i], `${list}.${String(i)} (${entry.id})`);
    });
  for (const list of ['arrivals', 'zones'] as const)
    for (const place of Object.keys(table[list]))
      if (!known(place))
        faults.push({ at: [list, place], text: `${list}.${place}: lieu inconnu « ${place} »` });
  for (const [id, names] of Object.entries(table.zones)) {
    const place = content.places[id];
    if (place === undefined) continue;
    for (const zone of Object.keys(names)) {
      const onMap = place.map.zones?.[zone] !== undefined;
      const room = place.interiors.some((interior) => interior.id === zone);
      const at = ['zones', id, zone];
      if (!onMap && !room)
        faults.push({ at, text: `${at.join('.')}: ni zone ni intérieur de ce lieu` });
      if (onMap && room)
        faults.push({ at, text: `${at.join('.')}: zone et intérieur du même nom` });
    }
  }
  for (const [id, rhythm] of Object.entries(table.pacings))
    if (rhythm !== null && rhythm.playSeconds[0] === rhythm.playSeconds[1])
      faults.push({
        at: ['pacings', id],
        text: `pacings.${id}: durées fixes, les silences battraient comme une horloge`,
        harmless: true,
      });
  // Fautes des fiches du lieu, hors de la table: `at` vide.
  const reads = (when: When, id: string, name: string): boolean =>
    (when.places?.includes(id) ?? true) &&
    (when.zones?.includes(name) === true || when.outside?.includes(name) === true);
  const whens = [...table.rules, ...table.modifiers].map((entry) => entry.when);
  for (const [id, place] of Object.entries(content.places)) {
    for (const { name } of place.map.musicZones ?? [])
      if (!whens.some((w) => reads(w, id, name)))
        faults.push({
          at: [],
          text: `lieux/${id}/carte.json: musicZones: aucune règle ne lit « ${name} »`,
        });
    for (const track of Object.values(place.def.music ?? {}))
      if (!(track in table.tracks))
        faults.push({
          at: [],
          text: `lieux/${id}/lieu.json: music: morceau inconnu « ${track} »`,
        });
  }
  return faults;
}

/** Contrôle strict: toutes les fautes, une par ligne; vide: la table suit le contenu. */
export function checkMusicTable(
  table: MusicTable,
  content: Pick<Content, 'places' | 'time'>,
  later: ReadonlySet<string>,
): readonly string[] {
  return contentFaults(table, content, later).map((fault) => `musique: ${fault.text}`);
}
