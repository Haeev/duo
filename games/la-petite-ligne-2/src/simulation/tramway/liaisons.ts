/**
 * Les liaisons du tramway en jeu: d'un arrêt ouvert au suivant, ce qu'aucun chemin à pied ne relie
 * forcément. Une seule source, l'ordre des arrêts des lignes (`services[].calls` des fiches): la
 * table `liaisons` du plan ne sert qu'aux outils, et `tests/tramway.test.ts` la compare à celle-ci.
 * Lues par le déblocage (qui est descendu ailleurs n'est pas coincé), les zones (un quartier
 * qu'une ligne dessert n'est pas fermé) et les trajets des habitants. Sans autre dépendance.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { TramNetwork } from '../../donnees/charger-temps';
import type { TramLineDef, TramStopDef } from '../../donnees/schemas/tramway';

interface Spot {
  readonly x: number;
  readonly y: number;
}

export interface TramLink {
  /** Les lignes qui la font: elle passe dès que l'une est ouverte aux joueurs. */
  readonly lines: readonly TramLineDef[];
  /** Points de la carte des deux quais. */
  readonly from: string;
  readonly to: string;
  readonly a: Spot;
  readonly b: Spot;
}

/** On peut descendre à cet arrêt: son quai est sur la carte et rien ne le tient fermé. */
export function stopOpen(stop: TramStopDef | undefined): boolean {
  return stop !== undefined && stop.platform !== null && stop.closed === null;
}

const NONE: readonly TramLink[] = [];
const links = new WeakMap<TramNetwork, { readonly place: PlaceContent; list: TramLink[] }>();

/**
 * Les liaisons d'un lieu, chacune une fois, sans sens: une boucle ramène toujours. Un arrêt fermé
 * se traverse sans qu'on y descende: il ne coupe pas la ligne.
 */
export function tramLinks(content: Content, placeId: string): readonly TramLink[] {
  const network = content.time.trams[placeId];
  const place = content.places[placeId];
  if (network === undefined || place === undefined) return NONE;
  const known = links.get(network);
  if (known?.place === place) return known.list;
  const pairs = new Map<string, TramLink & { readonly lines: TramLineDef[] }>();
  for (const line of Object.values(network.lines))
    for (const service of line.services) {
      let before: string | null = null;
      for (const call of service.calls) {
        const stop = network.stops[call.stop];
        const point = stop?.platform?.point;
        if (!stopOpen(stop) || point === undefined) continue;
        const from = before;
        before = point;
        if (from === null || from === point) continue;
        const [first, second] = from < point ? [from, point] : [point, from];
        const a = place.map.points[first];
        const b = place.map.points[second];
        if (a === undefined || b === undefined) continue;
        const key = `${first} ${second}`;
        const pair = pairs.get(key) ?? { lines: [], from: first, to: second, a, b };
        if (!pair.lines.includes(line)) pair.lines.push(line);
        pairs.set(key, pair);
      }
    }
  const list = [...pairs.values()];
  links.set(network, { place, list });
  return list;
}

type Passages = Readonly<Record<string, Spot & { readonly to: string }>>;

const passages = new WeakMap<readonly TramLink[], Passages>();

/**
 * Les portes du lieu et les quais reliés, sous la même forme (deux jumelles). La ligne n'a pas à
 * être ouverte: qui est descendu là y est arrivé, il n'y est pas coincé.
 */
export function doorsAndTrams(content: Content, placeId: string): Passages | undefined {
  const doors = content.places[placeId]?.map.doors;
  const list = tramLinks(content, placeId);
  if (list.length === 0) return doors;
  let all = passages.get(list);
  if (all === undefined) {
    const twins: Record<string, Spot & { readonly to: string }> = { ...doors };
    for (const { from, to, a, b } of list) {
      const [here, there] = [`tram ${from} ${to}`, `tram ${to} ${from}`];
      twins[here] = { ...a, to: there };
      twins[there] = { ...b, to: here };
    }
    all = twins;
    passages.set(list, all);
  }
  return all;
}
