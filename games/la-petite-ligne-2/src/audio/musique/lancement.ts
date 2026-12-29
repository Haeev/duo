/**
 * La table de musique chez le joueur: une faute n'empêche jamais le jeu de démarrer. L'entrée
 * fautive (une règle, un morceau, une zone...) est écartée et dite au journal, le reste joue; une
 * table illisible donne un jeu sans musique. Le refus strict reste aux essais (`table.ts`,
 * `contenu.ts`), qui lisent la même table avant qu'elle ne parte.
 */
import type { Content } from '../../donnees/charger';
import { contentFaults } from './contenu';
import type { MusicTable } from './schemas';
import { readMusicTable, type MusicFault } from './table';

/** Chaque tour écarte au moins une entrée; une table livrée n'en demande aucun. */
const MAX_ROUNDS = 50;
/** Longueur du chemin de ce qu'on écarte, par partie de la table; absente: indispensable. */
const REMOVABLE: Readonly<Record<string, number>> = {
  rules: 2,
  modifiers: 2,
  jingleRules: 2,
  tracks: 2,
  jingles: 2,
  bands: 2,
  pacings: 2,
  arrivals: 2,
  zones: 3,
};

const SILENT: MusicTable = {
  timing: {
    decodeRate: 24000,
    preroll: 0,
    crossfadeSeconds: 1,
    fadeSeconds: 1,
    zoneHoldSeconds: 0,
    stillHoldSeconds: 0,
    stillSpeed: 0,
    doorHoldSeconds: 0,
    resyncSeconds: 1,
    resyncHoldSeconds: 1,
    arrivalHoldSeconds: 0,
    jingleCooldownSeconds: 0,
    otherPlayerDb: 0,
    residentTracks: 1,
    tickSeconds: 1,
  },
  zones: {},
  bands: {},
  tracks: {},
  jingles: {},
  pacings: {},
  rules: [],
  placeMusic: { nightBands: [], pacing: 'aucun' },
  modifiers: [],
  jingleRules: [],
  arrivals: {},
  defaults: { music: 0, levelDb: 0 },
  storageKey: 'la-petite-ligne-2.musique-absente',
};

type Bag = Record<string | number, unknown>;
const isBag = (value: unknown): value is Bag => typeof value === 'object' && value !== null;

/** Écarte les entrées en faute; `false`: l'une d'elles est indispensable. */
function remove(data: Bag, faults: readonly MusicFault[]): boolean {
  const paths = new Map<string, readonly (string | number)[]>();
  for (const { at } of faults) {
    const depth = REMOVABLE[String(at[0])];
    if (depth === undefined || at.length < 2) return false;
    const path = at.slice(0, depth);
    paths.set(path.join('.'), path);
  }
  // Dans une liste, du dernier au premier: les rangs qui restent à lire ne bougent pas.
  const ordered = [...paths.values()].sort((a, b) => Number(b.at(-1)) - Number(a.at(-1)) || 0);
  for (const path of ordered) {
    let owner: unknown = data;
    for (const key of path.slice(0, -1)) owner = isBag(owner) ? owner[key] : undefined;
    const last = path.at(-1);
    if (last === undefined) return false;
    if (Array.isArray(owner)) owner.splice(Number(last), 1);
    else if (isBag(owner)) Reflect.deleteProperty(owner, last);
  }
  return true;
}

export interface PlayableMusic {
  readonly table: MusicTable;
  /** Ce qui a été écarté ou reste muet, à dire au journal; vide: rien. */
  readonly problems: readonly string[];
}

/** La table à jouer; `content` absent: elle n'est comparée qu'à elle-même. */
export function playableMusicTable(
  raw: unknown,
  content: Pick<Content, 'places' | 'time'> | null,
  later: ReadonlySet<string>,
): PlayableMusic {
  const problems = new Set<string>();
  const data = structuredClone(raw);
  if (!isBag(data)) return { table: SILENT, problems: ['table de musique illisible'] };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const read = readMusicTable(data);
    const faults =
      'faults' in read
        ? read.faults
        : content === null
          ? []
          : contentFaults(read.table, content, later).filter((fault) => fault.unsure !== true);
    for (const fault of faults) problems.add(fault.text);
    const inTable = 'faults' in read ? faults : faults.filter((fault) => fault.at.length > 0);
    if ('table' in read && inTable.length === 0)
      return { table: read.table, problems: [...problems] };
    if (!remove(data, inTable)) break;
  }
  return { table: SILENT, problems: [...problems] };
}
