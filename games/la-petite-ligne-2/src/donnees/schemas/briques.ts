/**
 * Briques de comportement: ce qu'un meuble ou un élément de la carte sait faire, déclaré dans ses
 * données (`bricks`). Une chaise est « un meuble avec la brique s'asseoir », jamais un cas
 * particulier du moteur. Ajouter une brique: son schéma ici, son état dans `etat/briques.ts`, son
 * comportement dans `simulation/briques/`; ensuite tout contenu peut la déclarer sans code.
 *
 * Ne sont pas des briques: ramasser un objet au sol (`pickup`) et parler à un habitant (`talk`).
 * Ces deux actions visent des entités de l'état qui ne sont pas des meubles et qu'aucune donnée
 * de meuble ne déclare: elles restent des comportements d'entité du registre
 * (`simulation/briques/registre.ts`, `ENTITY_BEHAVIOURS`). Un habitant parle parce qu'il a des
 * dialogues; un objet au sol se ramasse parce qu'il est au sol.
 */
import * as v from 'valibot';
import {
  CountSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  NeedIdSchema,
} from './communs';
import { HARVEST_BRICK_SCHEMAS } from './recolte-briques';
import { SHELTER_BRICK_SCHEMAS } from './elevage';
import { STREET_BRICK_SCHEMAS } from './rue-briques';
import { CRAFT_SERVICES, CRAFT_STATIONS } from './plan';
import { PostSchema } from './service';

export const TOOL_KINDS = ['axe', 'spade', 'can', 'rod', 'net', 'hammer', 'camera'] as const;
export const ToolKindSchema = v.picklist(TOOL_KINDS);

/** Postes: réchaud, cuisinière, établi, puis four et plan de travail (cuisine). */
export const STATIONS = ['stove', 'kitchen', 'workbench', 'oven', 'counter'] as const;

/** Verbe de la bulle d'action (« Cueillir »), deux mots au plus. */
const Verb = v.pipe(v.string(), v.minLength(2), v.maxLength(20));
const AlarmText = v.pipe(v.string(), v.minLength(2), v.maxLength(60));
const GestureSeconds = v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(1.5));

export const BRICK_SCHEMAS = [
  /** Ramasser, cueillir, couper: un geste court qui donne un objet, avec ou sans stock. */
  v.strictObject({
    brick: v.literal('gather'),
    verb: Verb,
    clip: IdSchema,
    seconds: GestureSeconds,
    gives: v.strictObject({ item: ItemIdSchema, count: v.pipe(CountSchema, v.minValue(1)) }),
    /** Usages avant épuisement et retour, en minutes de jeu; `null`: sans limite. */
    stock: v.nullable(
      v.strictObject({
        count: v.pipe(IntSchema, v.minValue(1)),
        refillMinutes: v.pipe(IntSchema, v.minValue(1)),
      }),
    ),
    /** Outil à tenir en main, `null`: mains nues. */
    tool: v.nullable(ToolKindSchema),
  }),
  /** Soulager un besoin sur place (se laver à la pompe, boire): geste long, interruptible. */
  v.strictObject({
    brick: v.literal('relieve'),
    verb: Verb,
    clip: IdSchema,
    seconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(15)),
    need: NeedIdSchema,
    amount: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(100)),
    cap: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(100)),
    /** La toilette prend un savon du sac (objet à `soap`) quand la jauge atteint `cap`: douche, bain. */
    soap: v.exactOptional(v.literal(true)),
  }),
  /** S'asseoir: on y reste jusqu'à donner une direction; le sommeil remonte doucement (sieste). */
  v.strictObject({
    brick: v.literal('sit'),
    seats: v.pipe(IntSchema, v.minValue(1), v.maxValue(4)),
    /** Points de sommeil rendus par minute réelle assise. */
    restPerMinute: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(20)),
    /**
     * Réglage du rendu, facultatif: dessus de l'assise (m) et bord avant depuis le milieu du
     * meuble (m). Absents: l'assise mesurée du modèle, sinon son dessus et sa mi-profondeur.
     */
    height: v.optional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1.5))),
    front: v.optional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1))),
  }),
  /** Dormir: à deux au lit après l'heure permise, on passe au lendemain. */
  v.strictObject({
    brick: v.literal('sleep'),
    places: v.pipe(IntSchema, v.minValue(1), v.maxValue(2)),
    /** Sommeil au réveil (100 pour un vrai lit, 80 pour une paillasse). */
    wakeAt: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(100)),
    /**
     * Pose du dormeur au rendu, couché sur le dos, tête vers le dos du meuble: dessus du couchage
     * (m), du milieu du meuble au milieu de l'oreiller (m), écart entre deux places (m). Absente:
     * couché sur le dessus de la forme provisoire.
     */
    lie: v.optional(
      v.strictObject({
        height: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
        pillow: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
        spacing: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
      }),
    ),
  }),
  /**
   * Mettre le réveil, couché dans ce meuble: offert quand une étape ouverte attend une scène d'avant
   * l'aube et la laisse au choix (`alarm: "asked"` de l'étape). `says`: ce que lisent les deux joueurs
   * (`{nom}`: qui l'a réglé, `{heure}`: quand il sonne).
   */
  v.strictObject({
    brick: v.literal('alarm'),
    verb: Verb,
    stopVerb: Verb,
    /** L'autre réponse: dormir jusqu'au matin. */
    sleepVerb: Verb,
    says: v.strictObject({
      set: AlarmText,
      off: AlarmText,
      sleep: AlarmText,
      rings: AlarmText,
      both: AlarmText,
      waits: AlarmText,
    }),
  }),
  /** Ranger: des cases comme celles du sac, partagées par les deux joueurs. */
  v.strictObject({
    brick: v.literal('store'),
    slots: v.pipe(IntSchema, v.minValue(1), v.maxValue(40)),
  }),
  /**
   * Vendre et acheter: le comptoir d'un commerce du lieu (`commerces/<id>.json`). `held`: comptoir
   * tenu par son commerçant, qui se tient derrière; depuis le côté client, la touche d'action
   * s'adresse à lui quand il a quelque chose à dire (`simulation/commerces/brique.ts`).
   */
  v.strictObject({ brick: v.literal('shop'), shop: IdSchema, held: v.optional(v.boolean()) }),
  /**
   * Guichet tenu: un comptoir qui ne vend rien. Depuis le côté du public, la touche d'action parle
   * à l'habitant qui se tient derrière (`simulation/briques/guichet.ts`); personne derrière: refus.
   */
  v.strictObject({ brick: v.literal('desk') }),
  /** Cuisiner ou fabriquer: les recettes de ce poste. */
  v.strictObject({ brick: v.literal('cook'), station: v.picklist(STATIONS) }),
  /** Ouvrir et fermer (porte, portillon, volet). */
  v.strictObject({ brick: v.literal('open'), startsOpen: v.boolean() }),
  /** Réparer un outil émoussé (meule, établi). */
  v.strictObject({
    brick: v.literal('repair'),
    tools: v.pipe(v.array(ToolKindSchema), v.minLength(1)),
    seconds: GestureSeconds,
  }),
  /**
   * Prendre le train: la portière ou le poteau du quai. Les destinations sont les `links` du lieu;
   * il faut être deux à l'avoir validé pour partir (ADR 0018). C'est l'objet visible du voyage:
   * pas de zone d'embarquement sans objet.
   */
  v.strictObject({ brick: v.literal('travel') }),
  /**
   * Passage: l'objet visible d'un verrou d'histoire (barrière, éboulis) ou d'une porte à la touche
   * d'action (`simulation/lieux/`). Ce qu'il fait se lit dans la carte, qui le nomme.
   */
  v.strictObject({ brick: v.literal('passage') }),
  /** Points de récolte du monde et terre cultivable (`recolte-briques.ts`). */
  ...HARVEST_BRICK_SCHEMAS,
  /** Abri de la basse-cour (`elevage.ts`). */
  ...SHELTER_BRICK_SCHEMAS,
  /** Briques de la rue: lire, écouter, nourrir, attendre, regarder une vitrine (`rue-briques.ts`). */
  ...STREET_BRICK_SCHEMAS,
  /** Atelier: fabriquer sur plans, améliorer, réparer ou affûter un outil (`simulation/fabrication/`). */
  v.strictObject({
    brick: v.literal('craft'),
    station: v.picklist(CRAFT_STATIONS),
    services: v.pipe(v.array(v.picklist(CRAFT_SERVICES)), v.minLength(1), v.maxLength(4)),
  }),
  /** Se regarder: rouvre l'éditeur de personnage de ce joueur, avec son apparence courante. */
  v.strictObject({ brick: v.literal('mirror') }),
  /**
   * Jouer ici: instrument en main, on ouvre le cahier de fanfare et l'on joue un air, seul ou à
   * deux (`simulation/musique/`). À mettre en tête des briques d'un meuble qui sert aussi à autre
   * chose (un banc): sans instrument en main, elle s'efface devant les suivantes.
   */
  v.strictObject({ brick: v.literal('perform') }),
  /**
   * Jeu de café (les quilles): l'objet où l'on paie et lance une partie, ou qu'on rejoint
   * (`simulation/quilles/`). `game`: la fiche `jeux/<id>.json` du lieu, qui décrit tout le reste.
   */
  v.strictObject({ brick: v.literal('skittles'), game: IdSchema }),
  /**
   * Crochet à tabliers d'un service de restaurant (`services/<id>.json` du lieu): on y prend le
   * poste `post`; pendant le service, on y échange les casquettes (`simulation/service/`).
   */
  v.strictObject({ brick: v.literal('apron'), service: IdSchema, post: PostSchema }),
  /**
   * Chantier d'une pièce de logement: l'objet visible (une ardoise de devis) devant lequel on
   * apporte, paie et travaille. La pièce est celle qui le nomme (`site` de la pièce, dans
   * `logements/<id>.json`); sans pièce, ou pièce finie, il est inerte (`simulation/logement/chantier.ts`).
   * `stand` (facultatif): distance (m) du centre de l'objet, le long de sa façade, où se tient qui
   * y travaille (le marteau touche l'ouvrage); sans lui, `workStand.distance` des réglages du logement.
   */
  v.strictObject({
    brick: v.literal('worksite'),
    stand: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(3))),
  }),
  /**
   * Barrière de passage à niveau: liée au passage à niveau le plus proche de sa voie, elle se
   * baisse quand il sonne (un train va passer) et se relève quand il se tait. Baissée, elle barre
   * la route du côté de la route seulement: qui est déjà engagé sur la voie en sort
   * (`simulation/monde/barrieres.ts`). `node`: la partie mobile du modèle (son débattement est
   * dans le manifeste des décors, `baissee` et `levee`); `seconds`: durée de sa course à l'écran.
   * Rien n'est sauvegardé: l'état se déduit de l'heure et des trains. Pas une cible.
   */
  v.strictObject({
    brick: v.literal('barrier'),
    node: IdSchema,
    seconds: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(20)),
  }),
] as const;

export const BrickSchema = v.variant('brick', [...BRICK_SCHEMAS]);
export type Brick = v.InferOutput<typeof BrickSchema>;
export type BrickId = Brick['brick'];
export const BRICK_IDS: readonly BrickId[] = BRICK_SCHEMAS.map(
  (schema) => schema.entries.brick.literal,
);
