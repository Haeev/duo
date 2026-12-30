/**
 * La table de musique et les timbres chez le joueur: une faute n'empêche jamais le jeu de démarrer
 * et ne coûte que ce qu'elle touche. L'entrée fautive (une règle, un morceau, une zone...) est
 * écartée et dite au journal; une référence morte (une couche, un rythme absents) laisse jouer ce
 * qui la porte. Le refus strict reste aux essais (`table.ts`, `contenu.ts`), qui lisent la même
 * table avant qu'elle ne parte.
 */
import type { Content } from '../../donnees/charger';
import { MAX_ROUNDS, readRepaired, repair, repairable, type Repair } from '../reparation';
import { contentFaults } from './contenu';
import type { MusicTable } from './schemas';
import { readMusicTable } from './table';
import { TimbreTableSchema, type TimbreTable } from './timbres';

/** Valeurs sûres: une partie illisible de la table reprend la sienne; toutes ensemble, le silence. */
const SAFE: MusicTable = {
  timing: {
    decodeRate: 24000,
    openingWaitSeconds: 0,
    preroll: 0,
    crossfadeSeconds: 1,
    fadeSeconds: 1,
    zoneHoldSeconds: 0,
    stillHoldSeconds: 0,
    stillSpeed: 0,
    doorHoldSeconds: 0,
    resyncSeconds: 1,
    resyncHoldSeconds: 1,
    resyncFadeSeconds: 0.3,
    entranceFadeSeconds: 2,
    arrivalHoldSeconds: 0,
    arrivalPlaySeconds: 60,
    jingleCooldownSeconds: 0,
    trainStopSeconds: 0,
    jingleGroupSeconds: 0,
    jingleCutSeconds: 0.05,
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
  placeMusic: { nightBands: ['nuit'], pacing: 'normal' },
  modifiers: [],
  jingleRules: [],
  arrivals: {},
  defaults: { music: 0.8, levelDb: -4 },
  storageKey: 'la-petite-ligne-2.musique',
};

const REPAIR: Repair = {
  entries: {
    rules: 2,
    modifiers: 2,
    jingleRules: 2,
    tracks: 2,
    jingles: 2,
    bands: 2,
    pacings: 2,
    arrivals: 2,
    zones: 3,
  },
  safe: { ...SAFE },
};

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
  const data = repairable(raw);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { table, faults } = readMusicTable(data);
    const all =
      table === null || content === null
        ? faults
        : [...faults, ...contentFaults(table, content, later).filter((f) => f.unsure !== true)];
    for (const fault of all) problems.add(fault.text);
    // `at` vide, table bien formée: une faute des fiches d'un lieu, à dire seulement.
    const broken = all.filter(
      (fault) => fault.harmless !== true && (table === null || fault.at.length > 0),
    );
    if (table !== null && broken.length === 0) {
      if (table.rules.length === 0) problems.add('aucune règle lisible: aucune musique ne jouera');
      return { table, problems: [...problems] };
    }
    // Sans ses durées, la régie n'a plus de repères: mieux vaut le silence qu'une musique au hasard.
    if (broken.some((fault) => fault.at[0] === 'timing')) break;
    repair(
      data,
      broken.map((fault) => fault.at),
      REPAIR,
    );
  }
  problems.add('table irréparable: aucune musique ne jouera');
  return { table: SAFE, problems: [...problems] };
}

const SAFE_TIMBRES: TimbreTable = {
  fallback: 'simple',
  countIn: { hz: 1320, accentHz: 1760, ms: 45, volumeDb: -14 },
  timbres: {
    simple: {
      harmonics: [1, 0.5, 0.25],
      attackMs: 30,
      decayMs: 180,
      sustain: 0.8,
      releaseMs: 90,
      lowpassHz: 4000,
      volumeDb: -10,
    },
  },
};

/** Les timbres des instruments joués; il en reste toujours un, celui de repli. */
export function playableTimbres(raw: unknown): {
  readonly table: TimbreTable;
  readonly problems: readonly string[];
} {
  const { table, problems } = readRepaired(TimbreTableSchema, 'timbres.json', raw, {
    entries: { timbres: 2 },
    safe: { ...SAFE_TIMBRES },
  });
  if (table.timbres[table.fallback] !== undefined) return { table, problems };
  const text = `timbres.json: le timbre de repli « ${table.fallback} » n'existe pas`;
  const [other] = Object.keys(table.timbres);
  return {
    table:
      other === undefined
        ? { ...table, fallback: SAFE_TIMBRES.fallback, timbres: SAFE_TIMBRES.timbres }
        : { ...table, fallback: other },
    problems: [...problems, text],
  };
}
