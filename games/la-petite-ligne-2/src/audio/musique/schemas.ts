/**
 * Schémas de la table de musique (`donnees/musique.json`). Le moteur ne nomme aucun morceau: le
 * choix de ce qui joue vient des règles de cette table, validées au chargement.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema } from '../../donnees/schemas/communs';
import { SEASONS } from '../../donnees/schemas/prise';
import { PHASES, WEATHERS } from '../../etat/commun';

const Db = v.pipe(FiniteSchema, v.minValue(-60), v.maxValue(12));
/** Chemin d'un fichier sous `assets/commun/son/` (`musique/bourg-matin-air.ogg`). */
const FileSchema = v.pipe(v.string(), v.regex(/^[a-z0-9-]+\/[a-z0-9-]+\.ogg$/));
const Hour = v.pipe(FiniteSchema, v.minValue(0), v.maxValue(24));
const Range = v.tuple([v.pipe(FiniteSchema, v.minValue(0)), v.pipe(FiniteSchema, v.minValue(0))]);

/** Une tige: un fichier mono qui boucle avec les autres tiges du morceau. */
export const StemSchema = v.strictObject({
  file: FileSchema,
  /** Panoramique de -1 (gauche) à 1 (droite): les tiges sont mono, le panoramique les écarte un peu. */
  pan: v.pipe(FiniteSchema, v.minValue(-1), v.maxValue(1)),
  /** Défaut: le niveau du fichier. */
  volumeDb: v.exactOptional(Db, 0),
});

export const TrackSchema = v.strictObject({
  /** Durée de la boucle (s), sans les amorces (`timing.preroll` de chaque côté dans le fichier). */
  seconds: v.pipe(IntSchema, v.minValue(10), v.maxValue(180)),
  /** Tiges par rôle (`fond`, `air`): le même nom d'un morceau à l'autre, pour les couches. */
  stems: v.pipe(v.record(IdSchema, StemSchema), v.minEntries(1)),
});

export const JingleSchema = v.strictObject({
  file: FileSchema,
  volumeDb: Db,
  /** Écart (dB) dont la musique recule pendant le jingle. */
  duckDb: v.pipe(FiniteSchema, v.minValue(-24), v.maxValue(0)),
  /** Vrai: il attend `jingleGroupSeconds` avant de sonner, un plus important peut le suivre. */
  yields: v.exactOptional(v.boolean()),
  /** Durée du fichier (s), pour rendre la musique à la fin du jingle. */
  seconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(10)),
});

/** Conditions d'une règle: chaque champ présent doit convenir, une liste convient si elle contient la valeur. */
export const WhenSchema = v.strictObject({
  places: v.exactOptional(v.array(IdSchema)),
  /** Zone où se tient le joueur de cette machine: nom donné par le plan (`musicZones`) ou par `zones` de la table. */
  zones: v.exactOptional(v.array(IdSchema)),
  /** Zones où la règle ne vaut pas (la valse du quai loin du quai); sans zone, elle vaut. */
  outside: v.exactOptional(v.array(IdSchema)),
  bands: v.exactOptional(v.array(IdSchema)),
  weathers: v.exactOptional(v.array(v.picklist(WEATHERS))),
  seasons: v.exactOptional(v.array(v.picklist(SEASONS))),
  phases: v.exactOptional(v.array(v.picklist(PHASES))),
  /** Scène en cours (`common.story.scene.id`). */
  scenes: v.exactOptional(v.array(IdSchema)),
  /** Scène arrivée à ce temps au moins (à partir de 0). */
  fromBeat: v.exactOptional(v.pipe(IntSchema, v.minValue(0), v.maxValue(200))),
  /**
   * Secondes écoulées depuis que la scène a atteint `fromBeat`, lue vite ou non: la durée des coups
   * de cloche que l'air ne doit pas couvrir.
   */
  afterSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(60))),
  /** Scènes du lieu, dont une au moins a été vécue jusqu'au bout aujourd'hui. */
  seen: v.exactOptional(v.array(IdSchema)),
  /** Une de ces scènes du lieu a été vécue, quel que soit le jour (le train arrêté ne repart plus). */
  past: v.exactOptional(v.array(IdSchema)),
  /** L'histoire emmène le duo ailleurs (`travel_to`), ou l'écran de fin de chapitre est ouvert. */
  ending: v.exactOptional(v.literal(true)),
  /** Événements du calendrier en cours dans le lieu. */
  events: v.exactOptional(v.array(IdSchema)),
});
export type When = v.InferOutput<typeof WhenSchema>;

export const RuleSchema = v.strictObject({
  id: IdSchema,
  when: WhenSchema,
  /** Morceau à jouer, ou `null`: silence voulu (l'ambiance seule). */
  play: v.nullable(IdSchema),
  /**
   * Rythme des silences. Pour une règle de zone, seul `steady` compte (jamais de silence ici):
   * les silences suivent sinon le rythme du lieu hors de toute zone, pour tomber ensemble.
   */
  pacing: v.exactOptional(IdSchema, 'steady'),
  /**
   * Vrai: la règle a son propre calendrier, qui s'ouvre avec elle sur une plage de jeu entière; en
   * prenant la main, elle coupe donc le silence en cours, et l'air entre en `entranceFadeSeconds`. Pour ce qui dure peu et doit s'entendre dès son début (veillée, fête).
   */
  entrance: v.exactOptional(v.boolean()),
  /**
   * Quand la règle prend la main, ce qui joue ou s'éteint encore se tait en tant de secondes, au lieu
   * du fondu ordinaire: des coups de cloche vont sonner.
   */
  clearSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(4))),
  /** Couches (`modifiers`) que cette règle refuse, même quand leurs conditions conviennent. */
  without: v.exactOptional(v.array(IdSchema)),
});
export type Rule = v.InferOutput<typeof RuleSchema>;

/** Couches: appliquées toutes ensemble quand leurs conditions conviennent (somme des dB). */
export const ModifierSchema = v.strictObject({
  id: IdSchema,
  when: WhenSchema,
  /** Écart de niveau par rôle de tige (`air: -6`); -60 retire la tige. */
  stemsDb: v.exactOptional(v.record(IdSchema, Db), {}),
  /** Écart de niveau de tout le morceau. */
  gainDb: v.exactOptional(Db, 0),
  /** Passe-bas du morceau (Hz): plus feutré. Le plus bas des valeurs retenues gagne. */
  lowpassHz: v.exactOptional(v.pipe(FiniteSchema, v.minValue(500), v.maxValue(20000))),
});
export type Modifier = v.InferOutput<typeof ModifierSchema>;

/** Rythme des plages de calme: durée de jeu d'un morceau puis de silence (s), tirées dans chaque plage. */
export const PacingSchema = v.nullable(v.strictObject({ playSeconds: Range, quietSeconds: Range }));

export const JingleRuleSchema = v.strictObject({
  /** Type de l'événement de la simulation. */
  on: v.pipe(v.string(), v.regex(/^[a-z_]+$/)),
  /** Champs qui doivent valoir ceci (valeur exacte). */
  where: v.exactOptional(
    v.record(v.string(), v.union([v.string(), v.number(), v.boolean(), v.null()])),
    {},
  ),
  jingle: IdSchema,
  /** Champ de l'événement qui désigne le joueur acteur (absent de l'événement: les deux). */
  actor: v.exactOptional(v.picklist(['player', 'by']), 'player'),
  /** `own`: seul l'acteur l'entend; `both`: les deux, l'autre un peu plus bas. */
  audience: v.exactOptional(v.picklist(['own', 'both']), 'both'),
});
export type JingleRule = v.InferOutput<typeof JingleRuleSchema>;

export const MusicTableSchema = v.strictObject({
  timing: v.strictObject({
    /** Fréquence de décodage (Hz): les fichiers sont lus à cette fréquence, la mémoire en dépend. */
    decodeRate: v.picklist([16000, 24000, 32000, 44100, 48000]),
    /**
     * Au lancement, la partie attend les thèmes courts au plus ce délai (s): sans eux, elle
     * commencerait sans son thème d'arrivée. Au-delà, elle s'ouvre quand même.
     */
    openingWaitSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(10)),
    /** Amorce (s) de chaque côté de la boucle dans les fichiers. */
    preroll: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(4)),
    /** Fondu enchaîné entre deux morceaux, fondu d'entrée et de sortie autour d'un silence (s). */
    crossfadeSeconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(20)),
    fadeSeconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(20)),
    /**
     * Écoute d'un air depuis le carnet: fondu court (s) de l'ambiance qui s'efface, de l'air qui
     * entre et qui sort (le bouton doit répondre tout de suite). Absent: 1 s.
     */
    listenFadeSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(4))),
    /** Après un thème d'arrivée, la musique attend ce délai (s). */
    arrivalHoldSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(30)),
    /** Musique (s) qu'on entend au moins en arrivant dans un lieu, avant le premier silence voulu. */
    arrivalPlaySeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(600)),
    /**
     * Temps (s) passé hors d'une zone avant que la musique en change. 18 s: plus long que les
     * passages de la rivière d'Aubrune, la berge vers le moulin (25,4 m, 17 s à 1,5 m/s) et la
     * passerelle des Jardins (9 m, 12 s quand un besoin à zéro divise l'allure par deux).
     */
    zoneHoldSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(30)),
    /**
     * Le même temps (s) à l'arrêt, sans interruption: qui se pose (pêcher, s'asseoir) est là pour de
     * bon. À l'arrêt: sous `stillSpeed` (m/s).
     */
    stillHoldSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(30)),
    stillSpeed: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
    /** Le même temps (s) quand on passe une porte: entrer quelque part est un choix, pas un passage. */
    doorHoldSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(30)),
    /**
     * Un air se joue à la position que donne l'heure de session, pour que deux machines côte à côte
     * l'entendent ensemble. Écart (s) à partir duquel il se recale (après une pause), et temps (s)
     * pendant lequel cet écart doit durer.
     */
    resyncSeconds: v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(10)),
    resyncHoldSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(30)),
    /** Fondu (s) du recalage: court, pour ne pas entendre l'air sur lui-même. */
    resyncFadeSeconds: v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(2)),
    /** Fondu (s) d'entrée d'une veillée ou d'une fête (`entrance`). */
    entranceFadeSeconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(20)),
    /** Descente du train: le thème d'arrivée attend la fin du bruit du train qui s'arrête (s). */
    trainStopSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(20)),
    /**
     * Laissé à chaque machine pour dire son noir après l'arrivée, puis à l'heure annoncée du thème
     * pour lui parvenir (s).
     */
    themeNoticeSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(5)), 0.5),
    /**
     * Des jingles nés à moins de cet écart (s), seul le plus important sonne. Les quêtes ne se
     * relisent pas à chaque pas: la fin d'une suite arrive jusqu'à 0,2 s après sa dernière étape.
     */
    jingleGroupSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
    /** Un jingle à peine parti, repris par un plus important, s'éteint en tant de secondes, sans claquer. */
    jingleCutSeconds: v.pipe(FiniteSchema, v.minValue(0.01), v.maxValue(0.3)),
    /** Délai minimal (s) entre deux lectures du même jingle. */
    jingleCooldownSeconds: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(20)),
    /** Les gestes de l'autre joueur: jingle un peu plus bas (dB). */
    otherPlayerDb: Db,
    /** Morceaux décodés gardés en mémoire (en plus de celui qui joue). */
    residentTracks: v.pipe(IntSchema, v.minValue(1), v.maxValue(6)),
    /** Période de réévaluation du contexte (s). */
    tickSeconds: v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(5)),
  }),
  /**
   * Zones de la carte et intérieurs qui comptent pour la musique, par lieu: identifiant de la carte
   * (`r`) ou de l'intérieur (`eglise`) vers le nom que lisent les règles (`riviere`). Absent d'ici:
   * rien ne change.
   */
  zones: v.record(IdSchema, v.record(IdSchema, IdSchema)),
  /** Tranches horaires (heure de jeu de, à; peut passer minuit), la première qui convient. */
  bands: v.record(IdSchema, v.tuple([Hour, Hour])),
  tracks: v.record(IdSchema, TrackSchema),
  /** Du plus important au moins important: de ceux nés ensemble (`jingleGroupSeconds`), un seul sonne. */
  jingles: v.record(IdSchema, JingleSchema),
  pacings: v.record(IdSchema, PacingSchema),
  /** Le premier gabarit qui convient gagne: les cas précis d'abord, le général ensuite. */
  rules: v.array(RuleSchema),
  /** Musique propre à un lieu (`music` de son `lieu.json`): ses tranches de nuit et son rythme. */
  placeMusic: v.strictObject({ nightBands: v.array(IdSchema), pacing: IdSchema }),
  modifiers: v.array(ModifierSchema),
  jingleRules: v.array(JingleRuleSchema),
  /** Thème court joué à l'arrivée dans un lieu (lieu vers jingle). */
  arrivals: v.record(IdSchema, IdSchema),
  defaults: v.strictObject({
    /** Volume de la musique réglé par le joueur (0 à 1), séparé de tout le reste. */
    music: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    /**
     * Niveau de jeu de la musique sous les effets (dB), avant le volume général: à son réglage
     * d'origine (0,8, soit -1,94 dB), la musique sort à -6 dB.
     */
    levelDb: Db,
  }),
  storageKey: v.string(),
});
export type MusicTable = v.InferOutput<typeof MusicTableSchema>;
export type Track = v.InferOutput<typeof TrackSchema>;
export type Pacing = v.InferOutput<typeof PacingSchema>;
