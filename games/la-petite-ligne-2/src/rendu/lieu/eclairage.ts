/**
 * Quels bâtiments sont éclairés de l'intérieur, à cet instant: la vie du bourg lue dans les
 * données, sans aucun bâtiment nommé (demande du client: la nuit se lit à ses foyers de lumière;
 * une fenêtre s'allume parce que quelqu'un est là).
 *
 * 1. Un commerce tenu et ouvert éclaire le rez-de-chaussée du bâtiment où son commerçant le tient.
 * 2. Un habitant éveillé dans un bâtiment, ou à sa porte, en allume les baies du niveau où il se
 *    tient (`level` de l'intérieur: rez-de-chaussée, étage, cave sans baie; `lumieres.interieurs`
 *    de la fiche pour une exception); couché, sa chambre reste éclairée quelques minutes.
 * 3. Une activité déclarée dans la fiche (`lumieres.activites`) allume un niveau ou le foyer
 *    (fond de la baie de la forge), que l'habitant soit dedans ou devant.
 * 4. La fiche d'un bâtiment peut déclarer des plages (`eclairage`: la gare, l'église).
 * 5. Un bâtiment dans un état éteint (`etats.<nom>.eteint`: maison vide, commerce fermé pour de
 *    bon) ne s'allume jamais.
 *
 * Tout se tire de l'état partagé et de l'heure (aucun hasard local): la même réponse chez les deux
 * joueurs. Logique pure: le rendu (`grand-lieu.ts`) fond les fenêtres vers ces cibles.
 */
import * as v from 'valibot';
import type { Content, PlaceContent } from '../../donnees/charger';
import { SIGN_TEXT } from '../../donnees/schemas/immeubles';
import { type DoorDef, isLandmark } from '../../donnees/schemas/lieu';
import type { HearthPool, LIT_BY_ACTIVITY, LIT_LEVELS } from '../../donnees/schemas/batiment';
import {
  BuildingLightingSchema,
  BuildingLightsSchema,
  type BuildingLighting,
} from '../../donnees/schemas/batiment';
import { isTrading } from '../../simulation/commerces/prix';
import { type ClockPace, ClockTimeSchema } from '../../donnees/schemas/horloge';
import { FactKeySchema } from '../../donnees/schemas/regles';
import { currentEntry, goalOf, inRange, type Look } from '../../simulation/habitants/planning';
import { roomAt, roomState } from '../../simulation/logement/pose';
import { doorRefusal } from '../../simulation/lieux/portes';
import { firePhase, hex } from '../encre/couches';
import type { LampHost } from '../encre/lumieres';
import type { Lamp, WindowLight } from '../encre/matiere';
import { INK_SETTINGS } from '../encre/reglages';
import { keyDraw } from './decors-manifeste';
import { HOUSE_SLOTS } from './reglages-immeubles';
import { buildingStates } from './presents';

/**
 * Parts éclairées d'un bâtiment, de 0 à 1: rez-de-chaussée et étage; `hearth`, son foyer
 * (absent: éteint).
 */
export interface BuildingLight {
  ground: number;
  upper: number;
  hearth?: number;
}

export type LitLevel = (typeof LIT_LEVELS)[number];
export type LitByActivity = (typeof LIT_BY_ACTIVITY)[number];

/** Ce que l'éclairage lit de la fiche d'un bâtiment. */
export interface LightSheet {
  readonly levels: number;
  readonly lighting: BuildingLighting;
  /** Exceptions au niveau des intérieurs (`lumieres.interieurs`). */
  readonly rooms: ReadonlyMap<string, LitLevel>;
  /** Activités qui l'allument (`lumieres.activites`). */
  readonly activities: ReadonlyMap<string, LitByActivity>;
  /** États où rien n'éclaire (`etats.<nom>.eteint`). */
  readonly darkStates: ReadonlySet<string>;
  /** Marche de sa pendule (`heure` et `repart` de la pièce); `null`: à l'heure du monde. */
  readonly clock: ClockPace | null;
  /** Flaque posée au sol devant la baie du foyer quand on y travaille (`lumieres.flaque`). */
  readonly pool: HearthPool | null;
}

export type LightSheets = ReadonlyMap<string, LightSheet>;
export type LightSettings = typeof INK_SETTINGS.buildingLights;

const SheetSchema = v.object({
  id: v.string(),
  niveaux: v.number(),
  eclairage: v.optional(BuildingLightingSchema),
  lumieres: v.optional(BuildingLightsSchema),
  options: v.optional(
    v.array(
      v.object({
        piece: v.string(),
        heure: v.optional(ClockTimeSchema),
        repart: v.optional(FactKeySchema),
      }),
    ),
  ),
  etats: v.optional(v.record(v.string(), v.object({ eteint: v.optional(v.boolean()) }))),
});

const FILES = import.meta.glob<unknown>('../../../donnees/lieux/*/batiments/*.json', {
  import: 'default',
  eager: true,
});

/** Fiches lues (niveaux, plages, qui allume quoi) à partir de fichiers `lieux/<lieu>/batiments/<id>.json`. */
export function lightSheets(
  files: Readonly<Record<string, unknown>>,
): ReadonlyMap<string, LightSheets> {
  const places = new Map<string, Map<string, LightSheet>>();
  for (const [path, raw] of Object.entries(files)) {
    const place = /lieux\/([^/]+)\/batiments\//.exec(path)?.[1];
    const parsed = v.safeParse(SheetSchema, raw);
    if (place === undefined || !parsed.success) continue;
    const sheet = parsed.output;
    const sheets = places.get(place) ?? new Map<string, LightSheet>();
    const pendule = sheet.options?.find((o) => o.piece === 'pendule' && o.heure !== undefined);
    sheets.set(sheet.id, {
      levels: sheet.niveaux,
      lighting: sheet.eclairage ?? [],
      rooms: new Map(Object.entries(sheet.lumieres?.interieurs ?? {})),
      activities: new Map((sheet.lumieres?.activites ?? []).map((a) => [a.activite, a.allume])),
      pool: sheet.lumieres?.flaque ?? null,
      clock:
        pendule?.heure === undefined
          ? null
          : {
              pace: 'stopped',
              at: pendule.heure,
              ...(pendule.repart === undefined ? {} : { until: pendule.repart }),
            },
      darkStates: new Set(
        Object.entries(sheet.etats ?? {}).flatMap(([name, s]) => (s.eteint === true ? [name] : [])),
      ),
    });
    places.set(place, sheets);
  }
  return places;
}

let shared: ReadonlyMap<string, LightSheets> | null = null;
const NO_SHEETS: LightSheets = new Map();

/** Les fiches livrées d'un lieu. */
export function gameLightSheets(place: string): LightSheets {
  shared ??= lightSheets(FILES);
  return shared.get(place) ?? NO_SHEETS;
}

const MINUTES_PER_DAY = 1440;
/** Salt du tirage de la durée du coucher d'un habitant. */
const BEDTIME_SALT = 43;

/** À quel bâtiment appartient chaque pièce: celle de sa porte, puis celles où mènent ses escaliers. */
export function roomBuildings(place: PlaceContent): Map<string, string> {
  const doorRoom = new Map<string, string>();
  for (const room of place.interiors)
    for (const id of Object.keys(room.doors ?? {})) doorRoom.set(id, room.id);
  const owner = new Map<string, string>();
  const queue: string[] = [];
  for (const [id, building] of Object.entries(place.map.buildings ?? {})) {
    const first = building.interior;
    if (first === null || owner.has(first)) continue;
    owner.set(first, id);
    queue.push(first);
  }
  while (queue.length > 0) {
    const roomId = queue.shift();
    const room = place.interiors.find((r) => r.id === roomId);
    const building = roomId === undefined ? undefined : owner.get(roomId);
    if (room === undefined || building === undefined) continue;
    for (const door of Object.values(room.doors ?? {})) {
      const next = doorRoom.get(door.to);
      if (next === undefined || owner.has(next)) continue;
      owner.set(next, building);
      queue.push(next);
    }
  }
  return owner;
}

/** Où se tient quelqu'un: le bâtiment, et la pièce s'il est dedans (`null`: à sa porte). */
export interface LitSpot {
  readonly building: string;
  readonly room: string | null;
}

/** Un immeuble de ville où un commerce est tenu: nom peint, fiches, rang parmi ceux du lieu. */
export interface TradingHouse {
  readonly name: string;
  readonly shops: readonly string[];
  /** Place de sa part allumée dans l'uniforme des façades; -1: aucune (kiosque, ou un de trop). */
  readonly slot: number;
}

/**
 * Les immeubles de ville où un commerçant tient boutique (son poste est dans l'immeuble): leur
 * devanture porte le nom de la première fiche, et s'éclaire tant que l'une d'elles est ouverte.
 */
export function tradingHouses(
  content: Content,
  place: PlaceContent,
): ReadonlyMap<string, TradingHouse> {
  const out = new Map<string, TradingHouse>();
  const find = buildingFinder(place);
  let slots = 0;
  for (const shop of Object.values(place.shops)) {
    const life = place.villagers.find((villager) => villager.id === shop.keeper)?.life;
    const post = life?.schedule.find((entry) => entry.shop === shop.id);
    const goal = post === undefined ? null : goalOf(content, place, post.at, () => false);
    const spot = goal === null ? null : find(goal.x, goal.y);
    const form = spot === null ? undefined : place.map.buildings?.[spot.building]?.form;
    if (spot === null || form === undefined) continue;
    const known = out.get(spot.building);
    if (known !== undefined) {
      out.set(spot.building, { ...known, shops: [...known.shops, shop.id] });
      continue;
    }
    const name = shop.name.toUpperCase();
    const slot = isLandmark(form) || slots >= HOUSE_SLOTS ? -1 : slots++;
    out.set(spot.building, {
      name: SIGN_TEXT.pattern.test(name) ? name : '',
      shops: [shop.id],
      slot,
    });
  }
  return out;
}

/**
 * Les immeubles dont un commerce est ouvert à cet instant, comme la simulation l'entend: heures de
 * la fiche (qui peuvent passer minuit), conditions d'histoire, fermeture d'un jour de fête.
 */
export function openHouses(
  look: Look,
  place: PlaceContent,
  houses: ReadonlyMap<string, TradingHouse>,
): ReadonlySet<string> {
  const open = new Set<string>();
  for (const [id, { shops }] of houses)
    if (
      shops.some((shop) => {
        const def = place.shops[shop];
        return def !== undefined && isTrading(look, def);
      })
    )
      open.add(id);
  return open;
}

/** Lanterne de porte d'un commerce tenu: posée au milieu de la case devant le mur (m). */
const HOUSE_LAMP_REACH = 0.25;

/** Les bâtiments d'un lieu qui portent des lampes (`hostOf`), ceux d'un commerce tenu élargis. */
export function lampHosts(content: Content, id: string): LampHost[] {
  const place = content.places[id];
  if (place === undefined) return [];
  const houses = tradingHouses(content, place);
  return Object.entries(place.map.buildings ?? {}).map(([host, { rect }]) => {
    const grow = houses.has(host) ? HOUSE_LAMP_REACH : 0;
    return {
      id: host,
      x: rect.x - grow,
      y: rect.y - grow,
      w: rect.w + grow * 2,
      h: rect.h + grow * 2,
    };
  });
}

/** Recherche du bâtiment d'un point: dans une de ses pièces, sinon devant sa porte. */
export function buildingFinder(
  place: PlaceContent,
  settings: LightSettings = INK_SETTINGS.buildingLights,
): (x: number, y: number) => LitSpot | null {
  const rooms = roomBuildings(place);
  const buildings = Object.entries(place.map.buildings ?? {});
  return (x, y) => {
    for (const room of place.interiors)
      if (
        x >= room.at.x &&
        y >= room.at.y &&
        x <= room.at.x + room.width &&
        y <= room.at.y + room.height
      ) {
        const building = rooms.get(room.id);
        return building === undefined ? null : { building, room: room.id };
      }
    let best: string | null = null;
    let nearest: number = settings.doorReach;
    for (const [id, building] of buildings) {
      const door = building.door;
      if (door === null) continue;
      const d = Math.hypot(door.x - x, door.y - y);
      if (d <= nearest) {
        nearest = d;
        best = id;
      }
    }
    return best === null ? null : { building: best, room: null };
  };
}

/** Niveau de baies qu'allume une présence dans une pièce: l'exception de la fiche, sinon son `level`. */
function roomLevel(place: PlaceContent, sheet: LightSheet | undefined, room: string): LitLevel {
  const declared = sheet?.rooms.get(room);
  if (declared !== undefined) return declared;
  const level = place.interiors.find((r) => r.id === room)?.level ?? 0;
  return level > 0 ? 'etage' : level < 0 ? 'aucun' : 'rdc';
}

/**
 * Les bâtiments éclairés à cet instant (absent de la table: éteint). `states`: état montré de
 * chaque bâtiment à états (`presents.ts`), lu par défaut dans la progression.
 */
export function buildingLights(
  look: Look,
  place: PlaceContent,
  sheets: LightSheets,
  settings: LightSettings = INK_SETTINGS.buildingLights,
  find: (x: number, y: number) => LitSpot | null = buildingFinder(place, settings),
  states: ReadonlyMap<string, string> = buildingStates(look, place),
): Map<string, BuildingLight> {
  const out = new Map<string, BuildingLight>();
  const light = (id: string, part: 'ground' | 'upper' | 'hearth', amount: number): void => {
    const entry = out.get(id) ?? { ground: 0, upper: 0 };
    // Un bâtiment d'un seul niveau n'a pas d'étage: tout ce qui l'éclaire éclaire ses fenêtres.
    const where = part === 'upper' && (sheets.get(id)?.levels ?? 2) < 2 ? 'ground' : part;
    entry[where] = Math.max(entry[where] ?? 0, amount);
    out.set(id, entry);
  };
  const lightLevel = (spot: LitSpot, fallback: LitLevel): void => {
    const level =
      spot.room === null ? fallback : roomLevel(place, sheets.get(spot.building), spot.room);
    if (level !== 'aucun') light(spot.building, level === 'etage' ? 'upper' : 'ground', 1);
  };
  const minute = Math.min(look.world.minutes, MINUTES_PER_DAY - 0.001);

  for (const [id, sheet] of sheets)
    for (const range of sheet.lighting) {
      if (!inRange(minute, range.de, range.a)) continue;
      const amount = range.force ?? 1;
      if (range.niveau !== 'etage') light(id, 'ground', amount);
      if (range.niveau === 'etage' || range.niveau === 'tout') light(id, 'upper', amount);
    }

  const spotOf = (spot: Parameters<typeof goalOf>[2]): LitSpot | null => {
    // Rentré chez lui: c'est sa maison qui s'éclaire (sans pièce connue).
    if ('indoors' in spot)
      return spot.indoors in (place.map.buildings ?? {})
        ? { building: spot.indoors, room: null }
        : null;
    const goal = goalOf(look.content, place, spot, () => false);
    return goal === null ? null : find(goal.x, goal.y);
  };

  for (const shop of Object.values(place.shops)) {
    if (!isTrading(look, shop)) continue;
    const keeper = place.villagers.find((villager) => villager.id === shop.keeper);
    const post = keeper?.life?.schedule.find((entry) => entry.shop === shop.id);
    const spot = post === undefined ? null : spotOf(post.at);
    if (spot !== null) light(spot.building, 'ground', 1);
  }

  // Activités déclarées par les fiches: activité -> bâtiments et ce qu'elle y allume.
  const byActivity = new Map<string, { id: string; lit: LitByActivity }[]>();
  for (const [id, sheet] of sheets)
    for (const [activity, lit] of sheet.activities)
      byActivity.set(activity, [...(byActivity.get(activity) ?? []), { id, lit }]);

  const state = look.world.places[look.world.common.place];
  for (const villager of place.villagers) {
    const life = villager.life;
    if (life === undefined) continue;
    if (state?.villagers[villager.id]?.life?.presence === 'away') continue;
    const entry = life.schedule[currentEntry(look, life)];
    if (entry === undefined) continue;
    const spot = spotOf(entry.at);
    for (const declared of byActivity.get(entry.activity) ?? []) {
      // Dedans ou devant ce bâtiment, ou hors de tout autre: c'est son travail qui l'allume.
      if (spot !== null && spot.building !== declared.id) continue;
      const part =
        declared.lit === 'foyer' ? 'hearth' : declared.lit === 'etage' ? 'upper' : 'ground';
      light(declared.id, part, 1);
    }
    if (spot === null) continue;
    const asleep = 'bed' in entry.at || settings.asleep.includes(entry.activity);
    if (!asleep) {
      lightLevel(spot, 'rdc');
      continue;
    }
    const since = (minute - entry.from + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    const [shortest, longest] = settings.bedtime;
    const awake = shortest + keyDraw(villager.id, BEDTIME_SALT) * (longest - shortest);
    // On se couche à l'étage quand on ne sait pas où est la chambre (maison sans intérieur).
    if (since < awake) lightLevel(spot, 'etage');
  }

  for (const [id, shown] of states)
    if (sheets.get(id)?.darkStates.has(shown) === true) out.delete(id);
  return out;
}

/** La fiche allume-t-elle un foyer (`lumieres.activites` vers `foyer`) ? Il couve alors la nuit. */
export function hasHearth(sheet: LightSheet | undefined): boolean {
  if (sheet === undefined) return false;
  for (const lit of sheet.activities.values()) if (lit === 'foyer') return true;
  return false;
}

/**
 * Part du foyer d'un bâtiment, de 0 à 1 (revue n° 5, N7): pleine quand on y travaille
 * (`light.hearth`), jamais sous la braise couverte (`hearthBanked`) pour un bâtiment à foyer;
 * nulle pour un bâtiment éteint (`dark`). C'est la seule horloge du feu: la baie vue de la rue
 * (`grand-lieu.ts`) et le foyer vu de l'intérieur (`roomHearth`) la lisent tous deux.
 */
export function hearthGoal(
  light: BuildingLight | undefined,
  sheet: LightSheet | undefined,
  dark = false,
  settings: LightSettings = INK_SETTINGS.buildingLights,
): number {
  if (dark) return 0;
  const worked = light?.hearth ?? 0;
  return hasHearth(sheet) ? Math.max(worked, settings.hearthBanked) : worked;
}

/**
 * Le foyer vu de l'intérieur: la part du foyer du bâtiment auquel appartient la pièce `roomId`
 * (`roomBuildings`), la même que celle de sa baie vue de la rue à cette minute. `null`: la pièce
 * n'appartient pas à un bâtiment à foyer (ses braises gardent leur propre allumage).
 */
export function roomHearth(
  look: Look,
  place: PlaceContent,
  sheets: LightSheets,
  roomId: string,
  settings: LightSettings = INK_SETTINGS.buildingLights,
  find: (x: number, y: number) => LitSpot | null = buildingFinder(place, settings),
  states: ReadonlyMap<string, string> = buildingStates(look, place),
): number | null {
  const building = roomBuildings(place).get(roomId);
  const sheet = building === undefined ? undefined : sheets.get(building);
  if (building === undefined || !hasHearth(sheet)) return null;
  const shown = states.get(building);
  const dark = shown !== undefined && sheet?.darkStates.has(shown) === true;
  const lights = buildingLights(look, place, sheets, settings, find, states);
  return hearthGoal(lights.get(building), sheet, dark, settings);
}

/**
 * Flaque d'un foyer pour sa part `share` (revue n° 5, N7): petite tache (`bankedRadius`,
 * `bankedPower`) quand il couve, le rayon de la fiche (`full`) et la pleine force au travail, entre
 * les deux pendant le fondu; sous la braise couverte (allumage, bâtiment qui s'éteint), elle
 * s'éteint avec le feu.
 */
export function hearthPoolLook(
  share: number,
  full: number,
  pool: typeof INK_SETTINGS.fire.hearthPool = INK_SETTINGS.fire.hearthPool,
  settings: LightSettings = INK_SETTINGS.buildingLights,
): { radius: number; share: number } {
  const banked = settings.hearthBanked;
  const small = Math.min(full, pool.bankedRadius);
  if (share < banked)
    return { radius: small, share: (Math.max(0, share) / banked) * pool.bankedPower };
  const t = Math.min(1, (share - banked) / Math.max(1e-6, 1 - banked));
  return {
    radius: small + (full - small) * t,
    share: pool.bankedPower + (1 - pool.bankedPower) * t,
  };
}

/**
 * Minute continue de la vraie horloge de la simulation, pour détecter un saut: `minutes` repart à
 * 0 à minuit mais `day` n'augmente qu'à l'aube (`dayStart`, voir `addMinutes`). On compte donc la
 * minute depuis l'aube, qui ne recule et ne bondit jamais quand la nuit s'écoule normalement.
 */
export function clockMinute(minutes: number, day: number, dayStart: number): number {
  return day * 1440 + ((((Math.floor(minutes) - dayStart) % 1440) + 1440) % 1440);
}

/**
 * Pas de temps du fondu de l'éclairage des bâtiments: `dt` d'ordinaire; infini après un saut du
 * temps du jeu de plus de `snapMinutes` (réveil, partie rechargée, moment choisi dans l'Atelier),
 * pour que l'éclairage prenne tout de suite son état. Sans cela, une forge éteinte depuis une
 * heure rougeoyait encore sans sa flaque (revue n° 4, N2). `previous` NaN: première image.
 */
export function fadeStep(
  previous: number,
  minute: number,
  dt: number,
  settings: LightSettings = INK_SETTINGS.buildingLights,
): number {
  return !Number.isNaN(previous) && Math.abs(minute - previous) > settings.snapMinutes
    ? Number.POSITIVE_INFINITY
    : dt;
}

/**
 * Une pièce dont les appliques restent éteintes (revue n° 4, N3: personne n'allume les lampes
 * d'une pièce où personne ne peut entrer). Deux règles lues dans les données, aucune pièce nommée:
 * 1. Elle n'existe pas encore: une pièce de logement à l'état `absent` la couvre (étage à rebâtir).
 * 2. Toutes ses entrées sont fermées: chaque porte d'une autre pièce qui y mène a des conditions
 *    (`opens`) non remplies; une porte vers le dehors compte par ses propres conditions.
 * Une pièce sans aucune porte reste éclairée (pièce de démonstration, décor).
 */
export function isRoomUnlit(look: Look, place: PlaceContent, roomId: string): boolean {
  const room = place.interiors.find((r) => r.id === roomId);
  if (room === undefined) return false;
  const cx = room.at.x + room.width / 2;
  const cy = room.at.y + room.height / 2;
  const state = look.world.places[look.world.common.place];
  for (const housing of Object.values(place.housings)) {
    const area = roomAt(housing, cx, cy);
    if (area !== null && roomState(area, state?.housing?.[housing.id]) === 'absent') return true;
  }
  const own = room.doors ?? {};
  const ids = new Set(Object.keys(own));
  // Une entrée est ouverte si l'un des deux joueurs peut la franchir, comme le jeu le juge
  // (`doorRefusal`: conditions `opens` et heures du commerce).
  const opens = (door: DoorDef): boolean =>
    ([0, 1] as const).some((player) => doorRefusal(look, player, door) === null);
  let ways = 0;
  for (const other of place.interiors) {
    if (other.id === roomId) continue;
    for (const door of Object.values(other.doors ?? {})) {
      if (!ids.has(door.to)) continue;
      ways += 1;
      if (opens(door)) return false;
    }
  }
  // Depuis le dehors, la condition d'entrée est sur la porte du dehors qui mène à la porte de la
  // pièce; celle de la porte de sortie ne règle que le sens inverse (schéma `DoorSchema`).
  for (const door of Object.values(place.map.doors ?? {})) {
    if (!ids.has(door.to)) continue;
    ways += 1;
    if (opens(door)) return false;
  }
  return ways > 0;
}

/** Flaque d'un foyer: une lampe dont on règle la part (`share`) d'après le travail au foyer. */
export interface HearthLamp extends Lamp {
  share: number;
  /** Rayon montré (m): il suit la part du foyer (`hearthPoolLook`). */
  radius: number;
  /** Rayon déclaré par la fiche, celui du travail au foyer. */
  readonly full: number;
}

/**
 * La flaque d'un foyer (`lumieres.flaque` de la fiche), posée devant sa baie (`window`, repère du
 * lieu, normale vers le dehors). `seatX`, `seatZ`: place du maillage du bâtiment (milieu de son
 * emprise), d'où le nuanceur tire la phase de sa braise. Éteinte (`share` nul) jusqu'à ce que
 * `lightBuildings` lui donne la part du foyer: elle n'existe que pendant le travail.
 */
export function hearthLamp(
  window: WindowLight,
  pool: HearthPool,
  seatX: number,
  seatZ: number,
  /** Sol du bâtiment (m). */
  base = 0,
): HearthLamp {
  return {
    x: window.x + window.nx * pool.recul,
    y: pool.hauteur + base,
    z: window.z + window.nz * pool.recul,
    radius: pool.rayon,
    full: pool.rayon,
    shadow: false,
    color: hex(pool.couleur),
    gain: pool.force,
    always: true,
    emberPhase: firePhase(seatX, seatZ),
    share: 0,
  };
}
