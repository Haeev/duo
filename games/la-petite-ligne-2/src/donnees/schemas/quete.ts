/**
 * `donnees/lieux/<lieu>/quetes/<id>.json`: une suite de quêtes en actes (`chapters`) et en
 * étapes (réponses 6, 27, 70). Moteur: `src/simulation/quetes/`. Les étapes ont, en plus des
 * conditions et effets communs (`regles.ts`), un vocabulaire propre à l'histoire (objet remis,
 * lieu atteint, dialogue tenu, joueurs réunis, scène vue; verrou de zone, arrivée d'habitant,
 * suite ou scène lancée).
 */
import * as v from 'valibot';
import {
  CountSchema,
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { ConditionSchema, EffectSchema, type Condition } from './regles';
import { TripArrivalSchema } from './trajet';

const Radius = v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(40));

/** Conditions propres à l'histoire (évaluées par `simulation/quetes/conditions.ts`). */
export const StoryConditionSchema = v.variant('type', [
  /** Un joueur parle à `villager` en tenant `count` exemplaires de `item`: ils lui sont remis. */
  v.strictObject({
    type: v.literal('deliver'),
    item: ItemIdSchema,
    count: v.pipe(CountSchema, v.minValue(1)),
    villager: IdSchema,
  }),
  /** Un joueur (`one`) ou les deux (`both`) à moins de `radius` m d'un point de la carte. */
  v.strictObject({
    type: v.literal('reach'),
    point: IdSchema,
    radius: v.exactOptional(Radius),
    who: v.picklist(['one', 'both']),
  }),
  /** Un joueur affiche ce dialogue (au nœud `node` s'il est donné), ou l'a déjà joué (`once`). */
  v.strictObject({
    type: v.literal('talked'),
    dialogue: IdSchema,
    node: v.exactOptional(IdSchema),
  }),
  /** Les deux joueurs à moins de `radius` m l'un de l'autre (défaut: réglages des quêtes). */
  v.strictObject({ type: v.literal('together'), radius: v.exactOptional(Radius) }),
  /**
   * Un joueur (`one`) ou les deux (`both`) tiennent cette posture sur un meuble du lieu: assis
   * (brique `sit`) ou couché (brique `sleep`).
   */
  v.strictObject({
    type: v.literal('posture'),
    posture: v.picklist(['sit', 'sleep']),
    who: v.picklist(['one', 'both']),
  }),
  /**
   * La scène a été jouée jusqu'au bout. Pour une scène qui revient (fête): `today`, ce jour de jeu;
   * `since`, le jour où cette autre scène l'a été pour la dernière fois, ou depuis (la clôture de
   * l'an dernier ne vaut pas pour la fête ouverte cette année).
   */
  v.strictObject({
    type: v.literal('scene_seen'),
    scene: IdSchema,
    today: v.exactOptional(v.literal(true)),
    since: v.exactOptional(IdSchema),
  }),
  /** Une étape d'une suite (ou, sans `step`, toute la suite) est franchie. */
  v.strictObject({
    type: v.literal('quest_step'),
    quest: IdSchema,
    step: v.exactOptional(IdSchema),
  }),
]);
export type StoryCondition = v.InferOutput<typeof StoryConditionSchema>;

const STORY_TYPES: ReadonlySet<unknown> = new Set(
  StoryConditionSchema.options.map((o) => o.entries.type.literal),
);
export type StepCondition = Condition | StoryCondition;
/** Choisi d'après `type`, et non par essais: une faute se dit alors là où elle est. */
export const StepConditionSchema: v.GenericSchema<StepCondition> = v.lazy((input) =>
  typeof input === 'object' &&
  input !== null &&
  STORY_TYPES.has((input as { readonly type?: unknown }).type)
    ? StoryConditionSchema
    : ConditionSchema,
);

/**
 * Écran de fin de chapitre (effet `travel_to` vers un lieu à venir): un titre et quelques lignes,
 * lus par l'interface. `id`: unique dans le lieu, c'est lui que retient l'état.
 */
export const ChapterEndSchema = v.strictObject({
  id: IdSchema,
  title: LabelSchema,
  lines: v.pipe(v.array(TextSchema), v.minLength(1), v.maxLength(6)),
});
export type ChapterEndDef = v.InferOutput<typeof ChapterEndSchema>;

/** Effets propres à l'histoire (appliqués par `simulation/quetes/effets.ts`). */
export const StoryEffectSchema = v.variant('type', [
  /** Ouvre une zone du lieu (fait `zones.<lieu>.<zone>`, lu par le déplacement et le rendu). */
  v.strictObject({ type: v.literal('unlock_zone'), zone: IdSchema }),
  /** Un habitant arrive (fait `habitants.<lieu>.<habitant>`, lu par la présence des habitants). */
  v.strictObject({ type: v.literal('villager_arrives'), villager: IdSchema }),
  /** Ouvre une suite du même lieu, même si ses `requires` ne sont pas vrais. */
  v.strictObject({ type: v.literal('open_quest'), quest: IdSchema }),
  /** Lance une scène du lieu (elle attend son tour si une autre se joue). */
  v.strictObject({ type: v.literal('play_scene'), scene: IdSchema }),
  /**
   * Départ en train vers `place` (les deux joueurs), une fois la scène en cours finie. Si ce lieu
   * n'existe pas encore dans le jeu, `ending` est montré aux deux à la place (obligatoire alors).
   */
  v.strictObject({
    type: v.literal('travel_to'),
    place: IdSchema,
    ending: v.exactOptional(ChapterEndSchema),
    /** Heure d'arrivée (`trajet.ts`); absente: `travel.clockHours` de `reglages.json`. */
    arrival: v.exactOptional(TripArrivalSchema),
  }),
]);
export type StoryEffect = v.InferOutput<typeof StoryEffectSchema>;

export const StepEffectSchema = v.union([EffectSchema, StoryEffectSchema]);
export type StepEffect = v.InferOutput<typeof StepEffectSchema>;

const StepTargetSchema = v.nullable(
  v.union([v.strictObject({ point: IdSchema }), v.strictObject({ villager: IdSchema })]),
);

export const QuestStepSchema = v.strictObject({
  id: IdSchema,
  /** Ligne du carnet: ce qu'il faut faire, en une phrase (R70). */
  objective: TextSchema,
  /**
   * L'étape à moitié faite: la première ligne dont tout le `when` est vrai remplace `objective`, pour
   * ne plus demander ce qui est déjà remis.
   */
  objectives: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          when: v.pipe(v.array(StepConditionSchema), v.minLength(1)),
          text: TextSchema,
          /** Le repère de cette ligne, s'il n'est pas celui de l'étape. */
          target: v.exactOptional(StepTargetSchema),
        }),
      ),
      v.minLength(1),
      v.maxLength(4),
    ),
  ),
  /**
   * L'étape une fois faite, au passé et en une phrase courte (« Étape franchie », carnet); absent:
   * `objective`. Obligatoire quand l'objectif change en chemin (`objectives`) ou cite une somme
   * (`{caisse}`, `{devis}`): après coup, il redemanderait ce qui est fait.
   */
  doneText: v.exactOptional(TextSchema),
  /**
   * `false`: l'avis « Étape franchie » n'invite pas à lire au carnet la conversation que l'autre seul a
   * entendue (chacun sa moitié d'une histoire, à se raconter). Absent: il y invite.
   */
  readHint: v.exactOptional(v.literal(false)),
  /** Où mène le repère affiché 3 secondes à la demande (réponse 68), `null`: aucun. */
  target: StepTargetSchema,
  /**
   * Étapes de l'acte à franchir avant celle-ci. Absent: la précédente de l'acte (suite ordonnée);
   * `[]`: ouverte dès le début de l'acte (en parallèle).
   */
  after: v.exactOptional(v.array(IdSchema)),
  /** Ce qui franchit l'étape (toutes vraies). */
  done: v.pipe(v.array(StepConditionSchema), v.minLength(1)),
  /**
   * Étape annoncée mais pas encore jouable: aucune donnée n'écrit encore ce que `done` attend. La
   * suite reste ouverte, son objectif le dit. Permis à la dernière étape d'une suite seulement; à
   * retirer dès que `done` peut devenir vrai (le contrôle le réclame).
   */
  coming: v.exactOptional(v.literal(true)),
  /**
   * Décision à deux que l'étape demande (`simulation/quetes/decisions.ts`): chaque joueur choisit
   * une option (effet `choose`), elle n'est prise que si les deux choix concordent; `done` attend
   * alors `{ "type": "decision_is", "decision": "<id>", "state": "agreed" }`. Identifiant unique
   * dans tout le jeu. `reopens`: événements du calendrier du lieu à chaque occurrence desquels
   * elle se rouvre (une tradition rejouée chaque année), la décision d'avant restant lisible par
   * `decision_is` à l'état `last`. Absent: prise une fois pour toutes.
   */
  decision: v.exactOptional(
    v.strictObject({
      id: IdSchema,
      options: v.pipe(v.array(IdSchema), v.minLength(2), v.maxLength(6)),
      reopens: v.exactOptional(v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(8))),
    }),
  ),
  /**
   * L'étape attend une scène d'avant l'aube (`scene_seen`) que le duo rejoint quand il veut: le réveil
   * ne sonne que s'il est mis au coucher (brique `alarm` du lit). Absent: il sonne d'office.
   */
  alarm: v.exactOptional(v.literal('asked')),
  /** Exige les deux joueurs ensemble (réponse 9); sinon, faisable seul. */
  together: v.boolean(),
  onStart: v.array(StepEffectSchema),
  onDone: v.array(StepEffectSchema),
});
export type QuestStepDef = v.InferOutput<typeof QuestStepSchema>;

export const QuestLineSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  /** `main`: la suite principale du lieu; `side`: secondaire; `errand`: petite demande (rare, réponse 40). */
  kind: v.picklist(['main', 'side', 'errand']),
  title: LabelSchema,
  /**
   * Regroupement au carnet: cette suite est l'acte `act` d'une histoire plus longue (`id`, `title`
   * communs à toutes ses suites). Absent: suite seule.
   */
  saga: v.exactOptional(
    v.strictObject({
      id: IdSchema,
      title: LabelSchema,
      act: v.pipe(IntSchema, v.minValue(1), v.maxValue(20)),
    }),
  ),
  giver: v.nullable(IdSchema),
  /** Ce qui l'ouvre (toutes vraies). */
  requires: v.array(StepConditionSchema),
  /**
   * Suite d'un moment (« ce jour-là, avant la nuit »): dès que tout est vrai, elle ne s'ouvre plus, et
   * ouverte elle se range sans rien donner ni rien annoncer. Absent: elle attend tant qu'il faut.
   */
  until: v.exactOptional(v.pipe(v.array(StepConditionSchema), v.minLength(1))),
  chapters: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        title: LabelSchema,
        /**
         * Liste à cocher de l'acte, montrée au carnet tant qu'il dure: une ligne par chose à réunir
         * (les quatre visas). `done`: ce qui la coche, `null` tant que rien dans le jeu ne le peut.
         */
        checklist: v.exactOptional(
          v.pipe(
            v.array(
              v.strictObject({
                text: LabelSchema,
                done: v.nullable(v.pipe(v.array(StepConditionSchema), v.minLength(1))),
              }),
            ),
            v.minLength(1),
            v.maxLength(8),
          ),
        ),
        steps: v.pipe(v.array(QuestStepSchema), v.minLength(1)),
      }),
    ),
    v.minLength(1),
  ),
});
export type QuestLineDef = v.InferOutput<typeof QuestLineSchema>;
