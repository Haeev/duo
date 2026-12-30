/**
 * Schémas des tables sonores (`src/audio/donnees/*.json`). Le moteur ne nomme aucun son: tout ce
 * qui se joue vient de ces tables, validées au chargement (une faute nomme le fichier et le champ).
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema } from '../donnees/schemas/communs';
import { PlacesSchema } from '../simulation/ambiance/lieux';

/** Réglage joueur par catégorie; la plateforme garde ses propres bus par-dessus. */
export const CATEGORIES = ['effects', 'interface', 'babble', 'ambience'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CategorySchema = v.picklist(CATEGORIES);

const Db = v.pipe(FiniteSchema, v.minValue(-60), v.maxValue(12));
/** Chemin d'un fichier sous `assets/commun/son/` (`effets/page.ogg`). */
export const SoundFileSchema = v.pipe(v.string(), v.regex(/^[a-z0-9-]+\/[a-z0-9-]+\.ogg$/));

/** Les champs qui ont une valeur par défaut ne s'écrivent dans `sons.json` que s'ils en ont une autre. */
export const SoundDefSchema = v.strictObject({
  /** Variantes tirées sans répétition immédiate. */
  files: v.pipe(v.array(SoundFileSchema), v.minLength(1), v.maxLength(8)),
  /** Défaut: un effet. */
  category: v.exactOptional(CategorySchema, 'effects'),
  volumeDb: Db,
  /** Écart de hauteur tiré à chaque lecture (0,04 = plus ou moins 4 %). Défaut: aucun. */
  pitchVariation: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(0.2)), 0),
  /** Écart de niveau tiré à chaque lecture (dB). */
  gainVariationDb: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(6)), 0.5),
  /** 1 jamais coupé, 4 coupé en premier. */
  priority: v.exactOptional(v.picklist([1, 2, 3, 4]), 2),
  /** Lectures simultanées au plus de ce son. */
  maxVoices: v.exactOptional(v.pipe(IntSchema, v.minValue(1), v.maxValue(8)), 1),
  /** Délai minimal entre deux lectures (ms): deux joueurs qui font le même geste ne doublent pas. */
  minIntervalMs: v.exactOptional(v.pipe(IntSchema, v.minValue(0), v.maxValue(2000)), 0),
  /** Système sans lequel il ne sert pas (`arrivees.ts`): ses fichiers se chargent avec lui. */
  system: v.exactOptional(IdSchema),
  /**
   * Son tenu (une sonnerie): après une lecture jusqu'à `to`, il reprend de `from` à `to` (s, sur
   * des attaques du fichier) jusqu'à ce qu'une règle `stop` le fasse taire.
   */
  loop: v.exactOptional(
    v.strictObject({
      from: v.pipe(FiniteSchema, v.minValue(0)),
      to: v.pipe(FiniteSchema, v.minValue(0.1)),
    }),
  ),
});
export type SoundDef = v.InferOutput<typeof SoundDefSchema>;
export const SoundTableSchema = v.record(IdSchema, SoundDefSchema);
export type SoundTable = v.InferOutput<typeof SoundTableSchema>;

const Literal = v.union([v.string(), v.number(), v.boolean(), v.null()]);
/**
 * Condition sur un champ de l'événement: valeur exacte, bornes `gt` / `lt` pour un nombre, `notNull`,
 * ou `has` pour un champ liste qui contient cette valeur (les marques d'une boule de quilles).
 */
const Condition = v.union([
  Literal,
  v.strictObject({
    gt: v.exactOptional(FiniteSchema),
    lt: v.exactOptional(FiniteSchema),
    notNull: v.exactOptional(v.boolean()),
    has: v.exactOptional(v.string()),
  }),
]);

export const EventRuleSchema = v.strictObject({
  /** Type de l'événement de la simulation (`gesture_done`). */
  on: v.pipe(v.string(), v.regex(/^[a-z_]+$/)),
  /** Champs qui doivent valoir ceci. */
  where: v.exactOptional(v.record(v.string(), Condition), {}),
  sound: IdSchema,
  /** Champ de l'événement qui désigne le joueur acteur (`player` par défaut; `to`, `who`). */
  actor: v.exactOptional(v.picklist(['player', 'from', 'to', 'who']), 'player'),
  /**
   * `own`: seul l'acteur l'entend (retour privé); `both`: les deux, l'autre un peu plus bas;
   * `other`: seulement l'autre joueur (l'acteur a déjà eu son signal immédiat de l'interface).
   * Défaut: les deux.
   */
  audience: v.exactOptional(v.picklist(['own', 'both', 'other']), 'both'),
  /** Joué à la position de l'acteur (écoute placée) ou sans position (le défaut). */
  placed: v.exactOptional(v.boolean(), false),
  /** Fait taire `sound` (un son tenu) au lieu de le jouer. */
  stop: v.exactOptional(v.boolean()),
  /** Départ différé (s) après l'événement: l'impact d'une boule arrive quand elle arrive (quilles). */
  delay: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(10))),
  /** La recherche continue après cette règle: un même événement joue (ou fait taire) plusieurs sons. */
  also: v.exactOptional(v.boolean()),
});
export type EventRule = v.InferOutput<typeof EventRuleSchema>;

export const EventTableSchema = v.strictObject({
  /** Le premier gabarit qui convient gagne: les cas précis d'abord, le général ensuite. */
  rules: v.array(EventRuleSchema),
  /** Sons demandés par l'interface (nom de signal vers son): ouvrir le carnet, choisir... */
  cues: v.record(IdSchema, IdSchema),
  /** Son joué quand la cible visée change (retour immédiat avant l'appui). */
  aim: IdSchema,
});
export type EventTable = v.InferOutput<typeof EventTableSchema>;

const Midi = v.pipe(FiniteSchema, v.minValue(24), v.maxValue(108));

export const TimbreSchema = v.strictObject({
  file: SoundFileSchema,
  /** Note MIDI enregistrée dans le fichier. */
  rootMidi: Midi,
});

export const VoiceSchema = v.strictObject({
  timbre: IdSchema,
  /** Tonique de la voix (note MIDI). */
  tonicMidi: Midi,
  /** Demi-tons au-dessus de la tonique, dans l'ordre des degrés. */
  scale: v.pipe(v.array(IntSchema), v.minLength(3), v.maxLength(8)),
  /** Étendue des syllabes en degrés de la gamme (au-dessus de la tonique). */
  span: v.pipe(IntSchema, v.minValue(2), v.maxValue(12)),
  /** Durée d'une syllabe (ms), et écart minimal entre deux (le débit). */
  noteMs: v.pipe(IntSchema, v.minValue(40), v.maxValue(400)),
  minGapMs: v.pipe(IntSchema, v.minValue(20), v.maxValue(600)),
  /** Voyelle: plus longue. Consonne: plus brève. */
  vowelLength: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(2)),
  consonantLength: v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(1.5)),
  /** Tirage de hauteur en plus du caractère (demi-tons, 0 pour une voix très régulière). */
  wobble: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
  volumeDb: Db,
});
export type VoiceDef = v.InferOutput<typeof VoiceSchema>;

export const VoiceTableSchema = v.strictObject({
  timbres: v.record(IdSchema, TimbreSchema),
  voices: v.record(IdSchema, VoiceSchema),
  /** Voix des habitants dont la fiche en nomme une inconnue. */
  fallback: IdSchema,
  /** Ponctuation: demi-tons ajoutés à la dernière syllabe et facteur de durée. */
  punctuation: v.record(
    v.pipe(v.string(), v.length(1)),
    v.strictObject({
      semitones: FiniteSchema,
      length: v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(3)),
      gainDb: Db,
    }),
  ),
  /** Lettres qui comptent comme des voyelles. */
  vowels: v.pipe(v.string(), v.minLength(1)),
});
export type VoiceTable = v.InferOutput<typeof VoiceTableSchema>;

export const AmbienceLayerSchema = v.strictObject({
  file: SoundFileSchema,
  /** `day` et `night` se fondent selon l'heure; `travel` couvre tout pendant le voyage. */
  when: v.picklist(['day', 'night', 'travel']),
  volumeDb: Db,
});

export const AmbienceTableSchema = v.strictObject({
  layers: v.record(IdSchema, AmbienceLayerSchema),
  /** Heures de jeu (0 à 24) où le jour se lève (de, à) et se couche. */
  dawn: v.tuple([FiniteSchema, FiniteSchema]),
  dusk: v.tuple([FiniteSchema, FiniteSchema]),
  /** Durée du fondu entre deux états (s). */
  fadeSeconds: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(10)),
  /**
   * Lieux qui sont un wagon en marche (le prologue): la couche de voyage y joue, sauf pendant les
   * scènes `stopped` et après elles: le train ne repart plus, on entend la couche `outside`.
   */
  aboard: v.record(IdSchema, v.strictObject({ stopped: v.array(IdSchema), outside: IdSchema })),
  /** Ce que chaque lieu fait entendre. Un lieu absent est muet: il n'emprunte rien. */
  places: PlacesSchema,
  /** Fondu (s) d'un silence écrit: court, sinon l'ambiance ne serait pas partie quand il finit. */
  hushFadeSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(5)), 0.6),
});
export type AmbienceTable = v.InferOutput<typeof AmbienceTableSchema>;

const Rate = v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(2));
const EventName = v.pipe(v.string(), v.regex(/^[a-z_]+$/));

/**
 * Son tenu réglé par une valeur du monde (le roulement de la draisine selon sa vitesse): à chaque
 * image, l'allure dont le seuil `from` est atteint joue en boucle, fondue avec la précédente en
 * `crossfadeSeconds`; sous le premier seuil, silence. Dans une allure, la vitesse de lecture va
 * de `rate[0]` à son seuil à `rate[1]` au seuil suivant (à `top` pour la dernière).
 */
export const HeldSchema = v.strictObject({
  /**
   * `vehicle.speed`: la plus grande vitesse des véhicules de voie sortis du lieu (m/s);
   * `tram.riding`: 1 quand ce joueur roule en tram, 0 sinon.
   */
  source: v.picklist(['vehicle.speed', 'tram.riding']),
  steps: v.pipe(
    v.array(v.strictObject({ from: v.pipe(FiniteSchema, v.minValue(0)), sound: IdSchema })),
    v.minLength(1),
    v.maxLength(6),
  ),
  rate: v.tuple([Rate, Rate]),
  top: v.pipe(FiniteSchema, v.minValue(0.1)),
  crossfadeSeconds: v.pipe(FiniteSchema, v.minValue(0.02), v.maxValue(3)),
});
export type HeldDef = v.InferOutput<typeof HeldSchema>;

/**
 * Joints de rail: le moteur compte le chemin de chaque véhicule de voie sorti (sa vitesse, image
 * par image) et se donne l'événement `event` (`vehicle`, `axle`) chaque fois qu'un essieu passe un
 * joint, tous les `everyMeters`; `axles`: décalage de chaque essieu (m). Joué par `rules`.
 */
export const JointsSchema = v.strictObject({
  everyMeters: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(50)),
  axles: v.pipe(v.array(v.pipe(FiniteSchema, v.minValue(0))), v.minLength(1), v.maxLength(4)),
  /** Plus lent, on n'entend plus les joints (m/s). */
  minSpeed: v.pipe(FiniteSchema, v.minValue(0)),
  event: EventName,
});
export type JointsDef = v.InferOutput<typeof JointsSchema>;

export const TuningSchema = v.strictObject({
  space: v.strictObject({
    /** Distance (m) sous laquelle un son placé garde son plein niveau, et pente de l'atténuation. */
    refDistance: v.pipe(FiniteSchema, v.minValue(0.5)),
    rolloff: v.pipe(FiniteSchema, v.minValue(0)),
    /** Au-delà, le son n'est pas lancé. */
    cullDistance: v.pipe(FiniteSchema, v.minValue(1)),
    /** Écart latéral (m) qui donne le panoramique extrême, et amplitude de ce panoramique (0 à 1). */
    panWidth: v.pipe(FiniteSchema, v.minValue(0.5)),
    panAmount: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    /** Les gestes de l'autre joueur sont un peu plus bas que les siens. */
    otherPlayerDb: Db,
  }),
  steps: v.strictObject({
    /** Distance entre deux pas (m): calée sur la foulée des personnages. */
    strideMeters: v.pipe(FiniteSchema, v.minValue(0.2)),
    minSpeed: v.pipe(FiniteSchema, v.minValue(0)),
    /** Surface sous les pieds vers son, `default` quand elle est inconnue. */
    surfaces: v.record(IdSchema, IdSchema),
    default: IdSchema,
  }),
  /** Plafond de lectures simultanées d'effets: au-delà, les priorités 4 puis 3 cèdent. */
  maxVoices: v.pipe(IntSchema, v.minValue(4)),
  /** Fondu (s) d'un son tenu qu'une règle `stop` fait taire (la sonnerie s'éteint, pas de coupure). */
  heldFadeSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.02), v.maxValue(3)), 0.4),
  /** Sons tenus réglés par une valeur du monde. */
  held: v.exactOptional(v.array(HeldSchema), []),
  /** Joints de rail des véhicules de voie; absent: aucun. */
  joints: v.exactOptional(JointsSchema),
  defaults: v.strictObject({
    master: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    effects: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    interface: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    babble: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    ambience: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
  }),
  storageKey: v.string(),
});
export type Tuning = v.InferOutput<typeof TuningSchema>;
