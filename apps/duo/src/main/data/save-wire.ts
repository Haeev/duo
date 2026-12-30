// Messages qui tiennent les sauvegardes des deux machines d'accord (ADR 0030). Ils voyagent par
// les messages fiables de la liaison, type `save`: un Duo plus ancien ignore ce type sans erreur.
import * as v from 'valibot';
import { SaveHeadSchema } from './save-head';

/** Octets bruts par morceau: 64 Kio une fois en base64, sous la trame de 128 Kio de la liaison. */
export const PART_BYTES = 48 * 1024;

/** Ce qui empêche une partie d'arriver d'une machine à l'autre. */
export const MISS_CAUSES = [
  'disk-full',
  'locked',
  'stuck',
  'other',
  'transfer',
  'too-large',
  'damaged',
] as const;
export type MissCause = (typeof MISS_CAUSES)[number];

const Game = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
const Sha = v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/));
const Count = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
/** Date réelle, écrite sur quatre chiffres d'année: au-delà, la tête enregistrée avec elle serait refusée. */
const Moment = v.pipe(
  v.number(),
  v.safeInteger(),
  v.minValue(Date.UTC(1000, 0)),
  v.maxValue(Date.UTC(9000, 0)),
);
const Trouble = {
  cause: v.nullable(v.picklist(['disk-full', 'locked', 'stuck', 'too-large', 'other'])),
  /** Temps écoulé depuis la dernière sauvegarde réussie, sans passer par une horloge. */
  agoMs: v.nullable(Count),
};
const Described = {
  label: v.pipe(v.string(), v.maxLength(40)),
  writtenAt: v.nullable(Moment),
  progress: v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
};
const Offset = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(64 * 1024 * 1024));

export const SaveMessageSchema = v.variant('k', [
  /** Demande à l'autre toutes ses têtes (à chaque connexion). */
  v.object({ k: v.literal('compare'), n: Count }),
  /** Tête d'un emplacement: réponse à `compare`, ou écriture qui vient d'avoir lieu. */
  v.object({ k: v.literal('head'), game: Game, head: SaveHeadSchema }),
  /** Fin de la réponse à la comparaison `n`: celle d'une comparaison abandonnée ne vaut rien. */
  v.object({ k: v.literal('compared'), n: Count }),
  /** Cette machine a une sauvegarde de ce jeu, mais n'arrive pas à la lire (fichier tenu). */
  v.object({ k: v.literal('unread'), game: Game }),
  /** Heure de cette machine, au retour du lien puis pendant la partie: une horloge fausse se voit. */
  v.object({ k: v.literal('clock'), at: Moment }),
  /** Travail long en cours (rangement, lecture lente): ne pas conclure du silence. */
  v.object({ k: v.literal('busy') }),
  /** Le jeu du salon est abîmé ici: ce qui suit, départ ou fermeture, n'est pas un choix du joueur. */
  v.object({
    k: v.literal('broken'),
    game: Game,
    /** Retenu par un autre programme, et non abîmé. */
    held: v.optional(v.literal(true)),
  }),
  /**
   * Cette machine a une partie de ce jeu faite avec un autre ordinateur: en cours, ou mise de côté à
   * l'instant (`aside`) par celle des deux joueurs présents. `kept`: reprise exprès, celle des deux
   * joueurs ne prend pas sa place. Rien d'elle ne sort.
   */
  v.object({
    k: v.literal('elsewhere'),
    game: Game,
    aside: v.boolean(),
    kept: v.optional(v.boolean()),
  }),
  /**
   * Ce que l'autre salon doit dire de cet emplacement: une sauvegarde plus récente retrouvée ici
   * (`found`, face à la courante `current`), ou un disque qui ne répond pas. Rien n'en sort.
   */
  v.object({
    k: v.literal('slot'),
    game: Game,
    stuck: v.boolean(),
    found: v.nullable(
      v.object({
        sha: Sha,
        revision: SaveHeadSchema.entries.revision,
        /** Tête dont elle est la suite. */
        follows: v.optional(v.nullable(Sha)),
        /** Seule la date de son fichier la dit plus récente. */
        dated: v.optional(v.boolean()),
        /** Sa date est douteuse: elle n'est pas envoyée. */
        clock: v.optional(v.boolean()),
        ...Described,
        current: v.object(Described),
      }),
    ),
    /** Hôte: la retrouvée d'en face qu'il a choisi de laisser. */
    left: v.nullable(Sha),
    /** Hôte: il a une partie à choisir, le départ de l'invité ne tiendrait pas. */
    choosing: v.optional(v.boolean()),
  }),
  /** L'hôte a choisi de jouer sans la partie d'en face, ou y renonce. */
  v.object({ k: v.literal('without'), game: Game, on: v.boolean() }),
  /** Partie finie: la sauvegarde de sortie de l'hôte est écrite (sa tête est déjà partie), ou non. */
  v.object({
    k: v.literal('exit'),
    match: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
    ok: v.boolean(),
    /** Duo ou l'ordinateur de l'hôte s'était arrêté d'un coup. */
    sudden: v.optional(v.boolean()),
    ...Trouble,
  }),
  /** L'hôte n'arrive pas à enregistrer la partie en cours (`cause`), ou de nouveau (`null`). */
  v.object({
    k: v.literal('trouble'),
    match: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
    ...Trouble,
  }),
  /** Demande un morceau d'une révision: c'est toujours celui qui reçoit qui mène le transfert. */
  v.object({ k: v.literal('want'), game: Game, sha: Sha, offset: Offset }),
  v.object({
    k: v.literal('part'),
    game: Game,
    sha: Sha,
    offset: Offset,
    /** Taille totale compressée (gzip). */
    total: Offset,
    data: v.pipe(v.string(), v.maxLength(Math.ceil(PART_BYTES / 3) * 4), v.base64()),
  }),
  /** La révision demandée n'est plus lisible ici. */
  v.object({
    k: v.literal('missing'),
    game: Game,
    sha: Sha,
    /** Abîmée ou absente pour de bon: recommencer n'y changera rien. */
    damaged: v.optional(v.boolean()),
  }),
  /** Tête en vigueur après traitement: `ok` faux si cette machine n'a pas pu l'écrire. */
  v.object({
    k: v.literal('have'),
    game: Game,
    sha: v.nullable(Sha),
    ok: v.boolean(),
    /** Numéro de cette tête: celui que la partie jouée en face devra dépasser. */
    revision: v.optional(SaveHeadSchema.entries.revision),
    /** Pourquoi elle n'a pas pu être reçue. */
    cause: v.optional(v.picklist(MISS_CAUSES)),
  }),
]);
export type SaveMessage = v.InferOutput<typeof SaveMessageSchema>;
export type SlotState = Pick<
  Extract<SaveMessage, { k: 'slot' }>,
  'stuck' | 'found' | 'left' | 'choosing'
>;
