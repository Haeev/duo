/**
 * La tranche « lieu » au pire, calculée (constat IP04). Le schéma du lieu donne la forme et les
 * bornes de chaque champ, le contenu donne les noms et les nombres: un champ ajouté à
 * `PlaceSlowSchema`, un commerce ou un meuble de plus comptent sans rien écrire ici.
 */
import type { Content, PlaceContent } from '../src/donnees/charger';
import { IdSchema } from '../src/donnees/schemas/communs';
import { BrickStatesSchema, initialBrickStates } from '../src/etat/briques';
import { StackSchema, type Stack } from '../src/etat/joueur';
import { PlaceSlowSchema, type PlaceSlow, type PlaceState } from '../src/etat/lieu';
import { placementRefusal, snap, snapCandidate } from '../src/simulation/logement/pose';
import { ensureHousings } from '../src/simulation/logement/etat';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { byteLength } from '../src/reseau/tranches';
import { newSim } from './aides';

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null;

/** Un pas, un compteur ou une position sans borne écrite: 92 heures de jeu, un nombre à virgule entier. */
const LONG_INT = 9_999_999;
/** Un jour ou un compte d'une très longue partie. */
const LONG_DAY = 999;
const LONG_FLOAT = 319.1234567890123;

interface Names {
  /** Clés d'un dictionnaire, d'après son chemin (`shops`, `shops.*.sold`). */
  readonly keys: Readonly<Record<string, readonly string[]>>;
  /** L'identifiant le plus long que ce champ peut porter, d'après son chemin. */
  id(path: string): string;
  /** La pile la plus lourde qu'une case peut vraiment tenir. */
  readonly stack: Stack;
}

const heavier = (a: unknown, b: unknown): unknown =>
  JSON.stringify(b).length > JSON.stringify(a).length ? b : a;

/** Les contrôles d'un schéma, ceux des schémas qu'il prolonge compris. */
function steps(schema: Node): Node[] {
  const pipe = Array.isArray(schema.pipe) ? schema.pipe.filter(isNode) : [];
  return pipe.flatMap((step) => (step === schema ? [] : [step, ...steps(step)]));
}

function bound(schema: Node, type: string): number | undefined {
  const found = steps(schema).find((step) => step.type === type);
  return typeof found?.requirement === 'number' ? found.requirement : undefined;
}

/** La valeur la plus lourde que ce schéma accepte, avec les noms du contenu. */
function heaviest(schema: unknown, names: Names, path = ''): unknown {
  if (schema === StackSchema) return names.stack;
  if (!isNode(schema)) throw new Error(`schéma illisible: ${path}`);
  // `IdSchema`, ou l'un de ceux qui le prolongent pour dire ce qu'ils nomment (objet, meuble).
  if (schema === IdSchema || steps(schema).some((step) => step === IdSchema))
    return names.id(path);
  const inner = (sub: unknown, at: string): unknown => heaviest(sub, names, at);
  const list = (value: unknown): unknown[] => {
    if (!Array.isArray(value)) throw new Error(`liste attendue: ${path}`);
    return value;
  };
  switch (schema.type) {
    case 'strict_object': {
      const entries = isNode(schema.entries) ? schema.entries : {};
      return Object.fromEntries(
        Object.entries(entries).map(([key, sub]) => [
          key,
          inner(sub, path ? `${path}.${key}` : key),
        ]),
      );
    }
    case 'exact_optional':
    case 'optional':
      return inner(schema.wrapped, path);
    case 'nullable':
      return heavier(null, inner(schema.wrapped, path));
    case 'tuple':
    case 'strict_tuple':
      return list(schema.items).map((item) => inner(item, `${path}.*`));
    case 'array': {
      const max = bound(schema, 'max_length') ?? bound(schema, 'length');
      if (max === undefined) throw new Error(`liste sans borne: ${path}`);
      return Array.from({ length: max }, () => inner(schema.item, `${path}.*`));
    }
    case 'record': {
      const keys = names.keys[path];
      if (keys === undefined) throw new Error(`dictionnaire sans noms: ${path}`);
      return Object.fromEntries(keys.map((key) => [key, inner(schema.value, `${path}.*`)]));
    }
    case 'picklist':
      return list(schema.options).reduce(heavier);
    case 'union':
    case 'variant':
      return list(schema.options)
        .map((option) => inner(option, path))
        .reduce(heavier);
    case 'literal':
      return schema.literal;
    case 'boolean':
      return false;
    case 'string':
      // Une ombre de pêche, seul texte du lieu qui ne soit pas un identifiant.
      return `9999999-${names.id('spot')}-9`;
    case 'number': {
      const whole = steps(schema).some((step) => step.type === 'integer');
      const max = bound(schema, 'max_value');
      if (whole) return Math.min(LONG_INT, max ?? LONG_INT);
      // Un nombre à virgule, aussi long que sous sa borne.
      return max === undefined || max > LONG_FLOAT ? LONG_FLOAT : max - 0.12345678901234;
    }
    default:
      throw new Error(`type non prévu: ${String(schema.type)} (${path})`);
  }
}

const longest = (ids: readonly string[]): string =>
  ids.reduce((a, b) => (b.length > a.length ? b : a), 'a');

/** L'état le plus lourd de chaque brique que ce meuble a vraiment. */
function heaviestBricks(initial: object, names: Names): PlaceSlow['objects'][string] {
  const all = heaviest(BrickStatesSchema, names) as PlaceSlow['objects'][string];
  const own = Object.entries(all).map(([brick, state]): [string, unknown] => {
    const start: unknown = Reflect.get(initial, brick);
    // Autant de places et de cases que le meuble en a, pas autant que le schéma en admet.
    return [
      brick,
      Array.isArray(start) && Array.isArray(state) ? state.slice(0, start.length) : state,
    ];
  });
  return Object.fromEntries(own.filter(([brick]) => brick in initial));
}

/** Les identifiants qu'un champ de ce nom peut porter; un champ absent d'ici prend le plus long de tous. */
function idsOf(content: Content, place: PlaceContent): Record<string, readonly string[]> {
  const items = Object.keys(content.items);
  const spots = place.map.objects.map((o) => o.id);
  const people = place.villagers.map((one) => one.id);
  const tram = content.time.trams[place.def.id];
  return {
    item: items,
    bait: items,
    dish: Object.keys(content.recipes),
    catch: Object.keys(content.catches),
    crop: Object.keys(content.crops),
    s: Object.keys(content.book.insects),
    z: (content.book.nature[place.def.id]?.zones ?? []).map((zone) => zone.id),
    spot: (place.def.fishing ?? []).map((one) => one.id),
    gaze: people,
    seat: spots,
    station: spots,
    prop: ['pose-199'],
    line: Object.keys(tram?.lines ?? {}),
    race: Object.keys(place.races),
  };
}

/** La pile la plus lourde: au plus de ce qui s'empile, ou un outil presque usé. */
export function heaviestStack(content: Content): Stack {
  const stacks = Object.entries(content.items).map(([item, def]): Stack => {
    const wear = def.tool?.durability;
    return { item, count: def.stack, ...(wear === undefined ? {} : { wear }) };
  });
  return stacks.reduce((a, b) => (byteLength(b) > byteLength(a) ? b : a));
}

/**
 * Les rangements que deux joueurs peuvent vraiment poser: la maison toute restaurée et vidée, remplie
 * une pose après l'autre par les règles du mode déco (dos au mur, passage libre), le plus grand
 * meuble d'abord. Un cas atteignable, pas un maximum prouvé.
 */
export function placedStores(content: Content, place: PlaceContent): PlaceState['placed'] {
  const sim = newSim(content);
  const { world } = sim;
  const state = createPlaceState(content, place);
  world.places[place.def.id] = state;
  world.common.place = place.def.id;
  ensureHousings(content, world.players, place, state, 1);
  state.placed = [];
  const slots = (type: string): number =>
    initialBrickStates(content.props[type]?.bricks ?? []).store?.length ?? 0;
  // Ceux qui s'achètent ou se fabriquent: un meuble des seuls lieux d'essai n'a pas d'objet.
  const types = Object.values(content.items)
    .flatMap((item) => (item.prop === undefined ? [] : [item.prop]))
    .filter((type) => content.props[type]?.placeable === true && slots(type) > 0)
    .sort((a, b) => slots(b) - slots(a));
  for (const housing of Object.values(place.housings)) {
    for (const room of Object.values(state.housing?.[housing.id]?.rooms ?? {}))
      room.state = 'restored';
    for (const type of types)
      for (const { area } of housing.rooms)
        for (let y = area.y; y <= area.y + area.h; y += 0.5)
          for (let x = area.x; x <= area.x + area.w; x += 0.5)
            for (const rotation of [0, 1, 2, 3] as const) {
              const candidate = snapCandidate(content, { type, x, y, rotation });
              const exclude = new Set<string>();
              if (placementRefusal({ content, place, state, world, housing, candidate, exclude }))
                continue;
              const id = `pose-${String(state.placed.length)}`;
              state.placed.push({ id, type, x: candidate.x, y: candidate.y, rotation });
              break;
            }
  }
  return state.placed;
}

/** Le lieu le plus lourd que ce contenu permet, meubles compris. */
export function worstPlace(content: Content, place: PlaceContent): PlaceSlow {
  const here = place.def.id;
  const housings = Object.values(place.housings);
  const shops = Object.values(place.shops);
  const kept = Object.entries(content.props).filter(([, def]) => def.deco !== undefined);
  const archives = content.book.archives[here];
  const known = idsOf(content, place);
  const any = longest([...Object.values(known).flat(), ...kept.map(([type]) => type)]);
  const names: Names = {
    stack: heaviestStack(content),
    id(path) {
      const field = path.split('.').findLast((part) => part !== '*') ?? '';
      return longest(known[field] ?? [any]);
    },
    keys: {
      objects: [],
      villagers: place.villagers.map((one) => one.id),
      shops: shops.map((one) => one.id),
      'shops.*.sold': [],
      housing: housings.map((one) => one.id),
      'housing.*.rooms': [],
      'housing.*.rooms.*.delivered': [],
      'housing.*.stock': kept.map(([type]) => type),
      'housing.*.granted': [],
      vehicles: Object.keys(place.vehicles),
      'tramway.meetings': Object.keys(content.time.trams[here]?.meetings ?? {}),
      archives: Object.keys(archives?.cases ?? {}),
    },
  };
  const worst = heaviest(PlaceSlowSchema, names) as PlaceSlow;
  for (const shop of shops) {
    const day = worst.shops?.[shop.id];
    const lines = [...shop.sells, ...(shop.rotating?.lines ?? [])];
    if (day !== undefined)
      day.sold = Object.fromEntries(lines.map((line) => [line.item, [LONG_DAY, LONG_DAY]]));
  }
  for (const def of housings) {
    const state = worst.housing?.[def.id];
    if (state === undefined) continue;
    state.rooms = Object.fromEntries(
      def.rooms.map((room) => {
        const lists = room.stages.map((stage) =>
          stage.materials.map((m): [string, number] => [m.item, 9999]),
        );
        const delivered = lists.reduce((a, b) => (byteLength(b) > byteLength(a) ? b : a), []);
        const progress = { stage: 8, paid: 10_000_000, work: 599.1234567890123 };
        return [
          room.id,
          { state: 'restored' as const, ...progress, delivered: Object.fromEntries(delivered) },
        ];
      }),
    );
    const given = [...Object.keys(def.stock), ...(def.furnished ?? []).map((one) => one.prop)];
    state.granted = Object.fromEntries(given.map((type) => [type, 9999]));
  }
  // Un champ dont ce lieu n'a aucune fiche n'existe pas dans son état.
  if (Object.keys(place.services).length === 0) delete worst.service;
  if (housings.length === 0) delete worst.housing;
  if (shops.length === 0) delete worst.shops;
  if (Object.keys(place.vehicles).length === 0) delete worst.vehicles;
  if (content.time.trams[here] === undefined) delete worst.tramway;
  if (archives === undefined || Object.keys(archives.cases).length === 0) delete worst.archives;
  if (content.book.nature[here] === undefined) delete worst.insects;
  if ((place.def.fishing ?? []).length === 0) delete worst.fishing;
  const start = createPlaceState(content, place).objects;
  worst.objects = Object.fromEntries(
    Object.entries(start).map(([key, initial]) => [key, heaviestBricks(initial, names)]),
  );
  worst.placed.forEach((prop, i) => {
    prop.id = `pose-${String(i)}`;
    // Une pose suit la grille du mode déco: jamais un long nombre à virgule.
    prop.x = snap(LONG_FLOAT, 1);
    prop.y = snap(LONG_FLOAT, 1);
  });
  // Le mode déco ne pose que dans un logement. Des rangements pleins, puis d'autres meubles jusqu'au
  // plafond du lieu.
  if (housings.length === 0) worst.placed = [];
  else
    placedStores(content, place).forEach((store, i) => {
      worst.placed[i] = store;
    });
  for (const { id, type } of worst.placed) {
    const initial = initialBrickStates(content.props[type]?.bricks ?? []);
    worst.objects[id] = heaviestBricks(initial, names);
  }
  worst.ground.forEach((pile, i) => {
    pile.id = LONG_INT - i;
  });
  return worst;
}

/** Le poids de chaque champ du lieu, du plus lourd au plus léger. */
export function weights(place: PlaceSlow): [string, number][] {
  return Object.entries(place)
    .map(([field, value]): [string, number] => [field, byteLength(value)])
    .sort((a, b) => b[1] - a[1]);
}
