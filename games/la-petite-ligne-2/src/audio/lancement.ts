/**
 * Les tables sonores chez le joueur (effets, babil, ambiances, réglages): une faute se dit au
 * journal et ne coûte que ce qu'elle touche. Une référence morte (une règle vers un son absent)
 * reste muette d'elle-même: le moteur ne joue pas ce qu'il ne connaît pas.
 */
import { readRepaired, type Repair } from './reparation';
import {
  AmbienceTableSchema,
  EventTableSchema,
  SoundTableSchema,
  TuningSchema,
  VoiceTableSchema,
  type AmbienceTable,
  type EventTable,
  type Tuning,
  type VoiceTable,
} from './schemas';
import { crossProblems, type AudioTables, type RawTables } from './table';

const SAFE_EVENTS: EventTable = { rules: [], cues: {}, aim: 'aucun' };
const SAFE_VOICES: VoiceTable = {
  timbres: {},
  voices: {},
  fallback: 'aucune',
  punctuation: {},
  vowels: 'aeiouy',
};
const SAFE_AMBIENCE: AmbienceTable = {
  layers: {},
  dawn: [5.5, 7.5],
  dusk: [19, 21],
  fadeSeconds: 3,
  aboard: {},
  places: {},
  hushFadeSeconds: 0.6,
};
const SAFE_TUNING: Tuning = {
  space: {
    refDistance: 3,
    rolloff: 0.6,
    cullDistance: 40,
    panWidth: 8,
    panAmount: 0.8,
    otherPlayerDb: -3,
  },
  steps: { strideMeters: 0.85, minSpeed: 0.4, surfaces: {}, default: 'aucune' },
  maxVoices: 24,
  heldFadeSeconds: 0.4,
  held: [],
  defaults: { master: 0.8, effects: 1, interface: 0.9, babble: 0.8, ambience: 0.8 },
  storageKey: 'la-petite-ligne-2.son',
};

const REPAIRS = {
  sounds: { entries: { '*': 1 }, safe: {} },
  events: { entries: { rules: 2, cues: 2 }, safe: { ...SAFE_EVENTS } },
  voices: { entries: { timbres: 2, voices: 2, punctuation: 2 }, safe: { ...SAFE_VOICES } },
  ambience: { entries: { layers: 2, aboard: 2, places: 2 }, safe: { ...SAFE_AMBIENCE } },
  tuning: { entries: { held: 2 }, safe: { ...SAFE_TUNING } },
} as const satisfies Record<keyof AudioTables, Repair>;

/** Les surfaces des pas sont des entrées à l'intérieur d'une partie: on n'écarte que la fautive. */
function withoutBadSurfaces(raw: unknown): { readonly raw: unknown; readonly bad: string[] } {
  const copy = structuredClone(raw) as { steps?: { surfaces?: Record<string, unknown> } } | null;
  const surfaces = copy?.steps?.surfaces;
  const bad: string[] = [];
  if (typeof surfaces === 'object' && (surfaces as unknown) !== null)
    for (const [surface, sound] of Object.entries(surfaces))
      if (typeof sound !== 'string') {
        bad.push(`reglages.json: steps.surfaces.${surface}: son attendu`);
        Reflect.deleteProperty(surfaces, surface);
      }
  return { raw: copy, bad };
}

export function playableTables(raw: RawTables): {
  readonly tables: AudioTables;
  readonly problems: readonly string[];
} {
  const steps = withoutBadSurfaces(raw.tuning);
  const sounds = readRepaired(SoundTableSchema, 'sons.json', raw.sounds, REPAIRS.sounds);
  const events = readRepaired(EventTableSchema, 'evenements.json', raw.events, REPAIRS.events);
  const voices = readRepaired(VoiceTableSchema, 'voix.json', raw.voices, REPAIRS.voices);
  const ambience = readRepaired(
    AmbienceTableSchema,
    'ambiances.json',
    raw.ambience,
    REPAIRS.ambience,
  );
  const tuning = readRepaired(TuningSchema, 'reglages.json', steps.raw, REPAIRS.tuning);
  const tables: AudioTables = {
    sounds: sounds.table,
    events: events.table,
    voices: voices.table,
    ambience: ambience.table,
    tuning: tuning.table,
  };
  return {
    tables,
    problems: [
      ...[sounds, events, voices, ambience].flatMap((read) => read.problems),
      ...steps.bad,
      ...tuning.problems,
      ...crossProblems(tables),
    ],
  };
}
