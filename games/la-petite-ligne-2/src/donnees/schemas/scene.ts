/**
 * `donnees/lieux/<lieu>/scenes/<id>.json`: une scène scriptée, jouée par l'hôte chez les deux
 * joueurs à la fois (moteur: `src/simulation/scenes/`). Elle se lance par l'effet `play_scene`
 * d'une étape ou par son déclencheur de monde (heure, lieu, présence des deux, histoire).
 * Ce fichier porte aussi l'état d'une scène en cours et du suivi des quêtes (`StoryStateSchema`),
 * rangé dans la tranche « commun ».
 */
import * as v from 'valibot';
import {
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  LabelSchema,
  PlayerIndexSchema,
  TextSchema,
  TickSchema,
} from './communs';
import { EMOTES } from './dialogue';
import { StepConditionSchema, StepEffectSchema } from './quete';
import { FactKeySchema } from './regles';
import { TripArrivalSchema } from './trajet';

const Seconds = v.pipe(FiniteSchema, v.minValue(0), v.maxValue(60));
const Minutes = v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1440));

/** Rôle d'un joueur dans une scène à deux asymétrique (`roles` de la scène). */
export const RoleSchema = v.picklist(['a', 'b']);
export type Role = v.InferOutput<typeof RoleSchema>;

/** Qui parle ou bouge: un habitant du lieu, un rôle joué par un joueur, ou la voix du récit. */
const ActorSchema = v.union([IdSchema, v.literal('narrator')]);
/** Pour qui: les deux joueurs, ou le seul joueur d'un rôle (scène asymétrique). */
const AudienceSchema = v.picklist(['both', 'a', 'b']);
const FocusSchema = v.union([
  v.strictObject({ point: IdSchema }),
  v.strictObject({ villager: IdSchema }),
]);
export type Focus = v.InferOutput<typeof FocusSchema>;

/**
 * Geste d'une partie d'attente (scène à deux rôles), lu sur la touche d'action tenue (`act` des
 * commandes) ou la position du joueur, chez l'hôte: `hold`, tenir la touche `seconds`; `press`,
 * l'appuyer une fois; `stand`, rester `seconds` à moins de `radius` m du point.
 */
export const GestureSchema = v.variant('type', [
  v.strictObject({ type: v.literal('hold'), seconds: v.pipe(Seconds, v.minValue(0.2)) }),
  v.strictObject({ type: v.literal('press') }),
  v.strictObject({
    type: v.literal('stand'),
    point: IdSchema,
    radius: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(10))),
    seconds: Seconds,
  }),
  /**
   * `choose`: choisir parmi `options` (touches 1 à 4). Seul le joueur du rôle les lit; `answer`
   * est le rang de la bonne. Une autre ne coûte rien: `says` raconte à chaque rôle ce qu'il en
   * voit, et c'est en se le disant que les deux joueurs trouvent.
   */
  v.strictObject({
    type: v.literal('choose'),
    options: v.pipe(
      v.array(
        v.strictObject({
          label: LabelSchema,
          says: v.exactOptional(v.strictObject({ a: TextSchema, b: TextSchema })),
        }),
      ),
      v.minLength(2),
      v.maxLength(4),
    ),
    answer: v.pipe(IntSchema, v.minValue(0), v.maxValue(3)),
  }),
]);
export type GestureDef = v.InferOutput<typeof GestureSchema>;

/** Avancement d'un geste en cours: touche tenue, et pas où le maintien, l'appui ou la station a commencé. */
export const GestureRunSchema = v.strictObject({
  down: v.boolean(),
  since: v.nullable(TickSchema),
  /** Pas où la touche s'est lue relâchée pour la première fois; absent: tenue, ou geste arrêté. */
  offSince: v.exactOptional(TickSchema),
  /** `choose`: rang de la dernière option choisie; absent: aucune encore. */
  tried: v.exactOptional(v.pipe(IntSchema, v.minValue(0), v.maxValue(3))),
});
export type GestureRun = v.InferOutput<typeof GestureRunSchema>;

export const BeatSchema = v.variant('do', [
  /**
   * Une réplique. Elle passe quand chaque joueur concerné l'a lue (`scene_next`), ou au bout de
   * `seconds` si c'est donné; jamais plus que le plafond des réglages (un joueur parti ne bloque rien).
   */
  v.strictObject({
    do: v.literal('say'),
    /** Habitant, `a` ou `b` (le personnage d'un joueur), ou `narrator`. */
    who: ActorSchema,
    text: TextSchema,
    emote: v.nullable(v.picklist(EMOTES)),
    /** Onomatopée affichée en bulle (« Ding ! »), `null`: aucune. */
    sound: v.nullable(LabelSchema),
    to: AudienceSchema,
    seconds: v.nullable(Seconds),
  }),
  /** Un habitant marche en ligne droite vers un point; l'étape suivante attend son arrivée. */
  v.strictObject({ do: v.literal('walk'), who: IdSchema, to: IdSchema }),
  /** Une émotion ou une onomatopée, sans attendre. */
  v.strictObject({
    do: v.literal('emote'),
    who: ActorSchema,
    emote: v.nullable(v.picklist(EMOTES)),
    sound: v.nullable(LabelSchema),
  }),
  /**
   * Caméra suggérée: chaque machine s'y tourne pendant `seconds` (la caméra reste libre); `null`:
   * jusqu'au prochain temps `camera` ou la fin de la scène, si lentement qu'on lise.
   */
  v.strictObject({
    do: v.literal('camera'),
    focus: FocusSchema,
    /** Décalage du centre de l'image (m, est et sud): un sujet haut se cadre au-dessus du point. */
    offset: v.exactOptional(v.strictObject({ x: FiniteSchema, y: FiniteSchema })),
    /**
     * L'objet montré (bâtiment, repère ou meuble de la carte): il reste plein pendant ce plan,
     * même devant un joueur. Un plan sans durée (`seconds: null`) n'en a pas: il ne suspend rien.
     */
    shows: v.exactOptional(IdSchema),
    /**
     * Cadrage imposé le temps du plan, quand l'objet ne se voit que d'un côté (un cadran): lacet
     * (degrés, 45 par défaut en jeu) et largeur de la vue (m). La vue du joueur lui revient après.
     */
    view: v.exactOptional(
      v.strictObject({
        yaw: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(360)),
        width: v.pipe(FiniteSchema, v.minValue(8), v.maxValue(28)),
      }),
    ),
    seconds: v.nullable(Seconds),
  }),
  /** Fondu au noir (`black`) ou retour à l'image (`clear`), en `seconds`. */
  v.strictObject({ do: v.literal('fade'), to: v.picklist(['black', 'clear']), seconds: Seconds }),
  v.strictObject({ do: v.literal('wait'), seconds: Seconds }),
  /**
   * Attente d'une action des joueurs. Chaque partie a sa consigne et ses conditions; `role`
   * la confie à un joueur (scène asymétrique), `any`: l'un ou l'autre.
   */
  v.strictObject({
    do: v.literal('await'),
    parts: v.pipe(
      v.array(
        v.strictObject({
          role: v.picklist(['a', 'b', 'any']),
          hint: TextSchema,
          /** Conditions (toutes vraies); vide permis si la partie a un geste. */
          done: v.array(StepConditionSchema),
          /** Geste demandé au joueur du rôle (`a` ou `b`), en plus des conditions. */
          gesture: v.exactOptional(GestureSchema),
        }),
      ),
      v.minLength(1),
      v.maxLength(2),
    ),
    /**
     * Gestes ensemble: les parties à geste doivent être réussies en même temps, à `together`
     * secondes près (un appui compte pendant ce délai; tenir et se tenir comptent tant qu'ils
     * durent). Absent: chaque partie est acquise une fois réussie.
     */
    together: v.exactOptional(Seconds),
  }),
  /**
   * Une rame entre en gare pour la scène, à l'heure où elle se joue: `arrive` l'appelle (`event`:
   * l'événement du lieu dont le champ `train` la décrit) et la scène continue pendant qu'elle
   * approche; `wait` attend qu'elle soit arrêtée; `leave` la fait repartir. Sans `leave`, elle part
   * à la fin de la scène, ou quand le fait `while` n'est plus vrai (Rosalie reste à quai).
   */
  v.strictObject({
    do: v.literal('train'),
    move: v.picklist(['arrive', 'wait', 'leave']),
    event: v.exactOptional(IdSchema),
    while: v.exactOptional(FactKeySchema),
  }),
  v.strictObject({ do: v.literal('effects'), effects: v.array(StepEffectSchema) }),
]);
export type BeatDef = v.InferOutput<typeof BeatSchema>;

export const SceneSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  /** Titre au carnet (scènes à relire). */
  title: LabelSchema,
  /** Il faut les deux joueurs réunis pour qu'elle commence. */
  together: v.boolean(),
  /**
   * Scène à deux asymétrique: le nom de chaque rôle (`a`: le joueur qui la déclenche ou le
   * premier, `b`: l'autre); `null`: les deux voient la même chose.
   */
  roles: v.nullable(v.strictObject({ a: LabelSchema, b: LabelSchema })),
  /**
   * Rien ne départage les joueurs au déclencheur (ils arrivent ensemble): les rôles se tirent, au lieu
   * de donner toujours `a` à l'hôte. Les places de l'attente se valent alors pour l'un et l'autre.
   */
  draw: v.exactOptional(v.literal(true)),
  /**
   * Un moment qu'aucune étape n'attend (avec un déclencheur qui a un lieu): laissé en plein geste, il se
   * range dès que personne n'est plus sur place, carte et touches rendues, et reprend quand les joueurs
   * reviennent au déclencheur. Quitter le lieu le range aussi, au lieu de le perdre.
   */
  optional: v.exactOptional(v.literal(true)),
  /**
   * Déclencheur de monde, `null`: seulement par l'effet `play_scene`. `at`: heure (minutes depuis
   * minuit) à partir de laquelle elle part, avec le retard permis des réglages; `repeat`: une
   * seule fois ou chaque jour.
   */
  trigger: v.nullable(
    v.strictObject({
      at: v.nullable(Minutes),
      when: v.array(StepConditionSchema),
      repeat: v.picklist(['once', 'daily']),
    }),
  ),
  beats: v.pipe(v.array(BeatSchema), v.minLength(1), v.maxLength(200)),
});
export type SceneDef = v.InferOutput<typeof SceneSchema>;

/** Une scène en cours (tranche « commun »): de quoi la reprendre telle quelle après une reconnexion. */
export const SceneRunSchema = v.strictObject({
  id: IdSchema,
  place: IdSchema,
  /** Indice du temps en cours dans `beats`. */
  beat: v.pipe(IntSchema, v.minValue(0)),
  /** Pas où ce temps a commencé. */
  since: TickSchema,
  /** Pas où un joueur est passé au noir: les minuteries d'ici sont suspendues depuis (`voyage/noir.ts`). */
  heldAt: v.exactOptional(TickSchema),
  /** Joueur qui tient le rôle `a` (l'autre tient `b`). */
  roleA: PlayerIndexSchema,
  /** Chaque joueur a lu la réplique en cours. */
  read: v.tuple([v.boolean(), v.boolean()]),
  /** Pas où le premier joueur a lu la réplique en cours (le délai d'un lecteur seul part de là). */
  readAt: v.exactOptional(TickSchema),
  /** Parties de l'attente déjà faites. */
  parts: v.tuple([v.boolean(), v.boolean()]),
  camera: v.nullable(v.strictObject({ focus: FocusSchema, until: TickSchema })),
  fade: v.picklist(['black', 'clear']),
  /** Gestes de l'attente en cours, par partie; absent hors d'une attente à geste. */
  gestures: v.exactOptional(v.tuple([GestureRunSchema, GestureRunSchema])),
});
export type SceneRun = v.InferOutput<typeof SceneRunSchema>;

/** Histoire en cours (tranche « commun »): suite suivie par chaque joueur, scène jouée, file. */
export const StoryStateSchema = v.strictObject({
  tracked: v.tuple([v.nullable(IdSchema), v.nullable(IdSchema)]),
  scene: v.nullable(SceneRunSchema),
  queue: v.pipe(v.array(IdSchema), v.maxLength(4)),
  /**
   * Scènes arrêtées sur une attente qui ont cédé la place à une autre, avec leur temps en cours
   * (`simulation/scenes/attente.ts`); absent: aucune, et dans toute sauvegarde d'avant la 0.25.
   */
  paused: v.exactOptional(v.pipe(v.array(SceneRunSchema), v.maxLength(8))),
  /**
   * Rame appelée par une scène (`simulation/monde/trains-appeles.ts`): elle s'arrête à `from` et
   * repart à `to` (`null`: pas encore), en minutes de jeu depuis l'aube du premier jour. Absent:
   * aucune, et dans toute sauvegarde d'avant la 0.25. `scene` et `while` (qui la retient) ne
   * servent qu'à l'hôte: l'invité ne les reçoit pas.
   */
  train: v.exactOptional(
    v.strictObject({
      event: IdSchema,
      place: IdSchema,
      scene: v.exactOptional(IdSchema),
      from: v.pipe(FiniteSchema, v.minValue(0)),
      to: v.nullable(v.pipe(FiniteSchema, v.minValue(0))),
      while: v.exactOptional(FactKeySchema),
    }),
  ),
  /** Départ demandé par l'effet `travel_to`, pris quand la scène en cours est finie. */
  departure: v.exactOptional(
    v.strictObject({
      to: IdSchema,
      since: TickSchema,
      ending: v.nullable(IdSchema),
      arrival: v.exactOptional(TripArrivalSchema),
    }),
  ),
  /** Écran de fin de chapitre montré (`ending` d'un `travel_to` du lieu); `closed`: fermé par chacun. */
  ending: v.exactOptional(
    v.strictObject({ place: IdSchema, id: IdSchema, closed: v.tuple([v.boolean(), v.boolean()]) }),
  ),
});
export type StoryState = v.InferOutput<typeof StoryStateSchema>;
