/**
 * Le tramway d'un lieu et ses rendez-vous (moteur: `src/simulation/tramway/`, conception:
 * hautefonte/02-gameplay-exclusif.md, section 4). Un dossier plat, `lieux/<lieu>/tramway/<id>.json`,
 * trois types de fiches reconnues à leur champ `kind`:
 *
 * - `ligne-de-tram`: ses services (parcours, durées, départs), sa rame, son tarif;
 * - `arret`: où l'on monte et descend, et par quelle voie la rame y passe; `platform` absent
 *   (`null`): l'arrêt est à l'horaire, pas encore ouvert, et `closed` dit pourquoi;
 * - `rendez-vous`: deux endroits, une heure, une moitié d'énoncé par joueur.
 */
import * as v from 'valibot';
import {
  CentsSchema,
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { ConditionSchema, EffectSchema } from './regles';
import { TRACK_ENDS, TrainVehicleSchema } from './temps';

const Minute = v.pipe(IntSchema, v.minValue(0), v.maxValue(1439));
const Meters = v.pipe(FiniteSchema, v.minValue(1), v.maxValue(400));
/** Une phrase lue pendant le trajet: courte, elle passe en quelques secondes. */
const Line = v.pipe(v.string(), v.minLength(2), v.maxLength(110));

/** Décors qui défilent derrière la rame pendant un tronçon (`rendu/tramway/`). */
export const SCENERY = [
  'rue',
  'boulevard',
  'pont',
  'quai',
  'viaduc',
  'tunnel',
  'jardins',
  'tour',
  'arcades',
  'tournant',
  'voies',
] as const;
export type Scenery = (typeof SCENERY)[number];

/**
 * Une phrase du trajet: dite n'importe quand, ou seulement quand ce décor passe derrière la vitre
 * (`scenery`) et entre ces heures (`from`, `to`: minutes du jour où l'on quitte l'arrêt).
 */
const SaidSchema = v.union([
  Line,
  v.strictObject({
    text: Line,
    scenery: v.exactOptional(v.picklist(SCENERY)),
    from: v.exactOptional(Minute),
    to: v.exactOptional(Minute),
    /** Dite seulement quand il pleut. */
    rain: v.exactOptional(v.literal(true)),
  }),
]);
export type Said = v.InferOutput<typeof SaidSchema>;
const Lines = v.pipe(v.array(SaidSchema), v.maxLength(6));

/** Portières, vues dans le sens du modèle (+z devant): +x est à gauche. */
export const DOOR_SIDES = ['left', 'right'] as const;
export type DoorSide = (typeof DOOR_SIDES)[number];

/** Un arrêt du parcours; `leg`: le tronçon qui y mène (absent du premier). */
const CallSchema = v.strictObject({
  stop: IdSchema,
  leg: v.nullable(
    v.strictObject({
      /** Minutes de jeu depuis l'arrêt précédent. */
      minutes: v.pipe(IntSchema, v.minValue(1), v.maxValue(60)),
      scenery: v.pipe(v.array(v.picklist(SCENERY)), v.minLength(1), v.maxLength(4)),
      /** Phrases des voyageurs, tirées au fil du trajet. */
      riders: Lines,
      /**
       * Un détail à voir par la vitre, au milieu de ce décor du tronçon: un voyageur le montre quand il
       * passe, puis il se note à l'Indicateur de chacun.
       */
      sight: v.exactOptional(v.strictObject({ text: Line, scenery: v.picklist(SCENERY) })),
      /** On croise une rame sur l'autre voie du pont ou du viaduc; absent: elle est à sens unique. */
      crosses: v.exactOptional(v.literal(true)),
    }),
  ),
});
export type TramCall = v.InferOutput<typeof CallSchema>;

/** Un sens de circulation: son parcours et ses départs du premier arrêt. */
export const TramServiceSchema = v.strictObject({
  id: IdSchema,
  calls: v.pipe(v.array(CallSchema), v.minLength(2), v.maxLength(12)),
  /** Départs du rythme régulier: le premier, le dernier, l'écart. */
  from: Minute,
  to: Minute,
  every: v.pipe(IntSchema, v.minValue(1), v.maxValue(240)),
  /** Départs hors du rythme (la dernière rame). */
  extra: v.pipe(v.array(Minute), v.maxLength(12)),
  /** Départs du rythme supprimés; `note` s'imprime au bas de l'Indicateur. */
  cancelled: v.pipe(v.array(v.strictObject({ at: Minute, note: TextSchema })), v.maxLength(6)),
});
export type TramServiceDef = v.InferOutput<typeof TramServiceSchema>;

/** Qui conduit à cette heure, et ce qu'elle dit. `villager`: une habitante du lieu. */
const CrewSchema = v.strictObject({
  from: Minute,
  to: v.pipe(IntSchema, v.minValue(1), v.maxValue(1440)),
  name: LabelSchema,
  /** Une personne par rame (rang dans le `cycle` de la ligne): jamais la même dans deux rames. */
  names: v.exactOptional(v.pipe(v.array(LabelSchema), v.minLength(1), v.maxLength(24))),
  villager: v.nullable(IdSchema),
  /** Elle ne conduit que la rame qui porte son numéro (`numbered` de la ligne): une seule à la fois. */
  numbered: v.exactOptional(v.literal(true)),
  /** En poinçonnant le ticket. */
  punch: v.pipe(v.array(Line), v.minLength(1), v.maxLength(6)),
  /** Annonces par arrêt vers lequel on roule (identifiant d'arrêt); la première est celle du départ. */
  towards: v.record(IdSchema, Lines),
  /** Au terminus, quand tout le monde descend. */
  terminus: Line,
  /** Phrase d'un jour de la semaine, dite au départ. */
  weekday: v.exactOptional(
    v.strictObject({
      day: v.picklist([
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday',
      ]),
      line: Line,
    }),
  ),
});
export type TramCrew = v.InferOutput<typeof CrewSchema>;

export const TramLineSchema = v.strictObject({
  schema: FileVersionSchema,
  kind: v.literal('ligne-de-tram'),
  id: IdSchema,
  pourquoi: TextSchema,
  /** Avec son article: « la Ceinture ». */
  name: LabelSchema,
  letter: v.pipe(v.string(), v.regex(/^[A-Z]$/)),
  /** Pastille de la ligne (interface). */
  color: v.pipe(v.string(), v.regex(/^#[0-9A-Fa-f]{6}$/)),
  services: v.pipe(v.array(TramServiceSchema), v.minLength(1), v.maxLength(4)),
  /** Minutes à quai: avant l'heure dite à un arrêt de passage; attente la plus longue au terminus. */
  dwell: v.pipe(IntSchema, v.minValue(1), v.maxValue(10)),
  layover: v.pipe(IntSchema, v.minValue(1), v.maxValue(30)),
  /** Rame mise en place avant son premier départ, et rangée après son dernier terminus (minutes). */
  lead: v.pipe(IntSchema, v.minValue(1), v.maxValue(10)),
  rest: v.pipe(IntSchema, v.minValue(1), v.maxValue(10)),
  /** Allure à l'approche des arrêts (m/s, m/s²): celle d'un tram de rue. */
  speed: v.strictObject({
    cruise: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(12)),
    accel: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(2)),
    /** Dans les aiguilles du dépôt. */
    depot: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(6)),
  }),
  /** Les caisses, de la tête à la queue, et leurs portières (m depuis leur centre, +z devant). */
  consist: v.pipe(
    v.array(
      v.strictObject({
        ...TrainVehicleSchema.entries,
        doors: v.pipe(
          v.array(v.pipe(FiniteSchema, v.minValue(-15), v.maxValue(15))),
          v.maxLength(4),
        ),
      }),
    ),
    v.minLength(1),
    v.maxLength(4),
  ),
  /** La rame qui porte son numéro: une sur `cycle`, celle de rang `rank` depuis le premier départ. */
  numbered: v.exactOptional(
    v.strictObject({
      cycle: v.pipe(IntSchema, v.minValue(1), v.maxValue(24)),
      rank: v.pipe(IntSchema, v.minValue(0), v.maxValue(23)),
    }),
  ),
  fare: v.strictObject({
    cents: CentsSchema,
    /** Objet qui vaut un trajet (acheté d'avance), `null`: on ne paie qu'à bord. */
    ticket: v.nullable(ItemIdSchema),
    /** Gratuit quand ces conditions sont vraies; `null`: jamais. */
    free: v.nullable(v.array(ConditionSchema)),
  }),
  /**
   * À qui a vu tous les détails de la ligne: des tickets, et le mot de la Compagnie. `{cadeau}` y dit ce
   * qui a vraiment été donné: les tickets, ou leur prix si le sac est plein.
   */
  gift: v.exactOptional(
    v.strictObject({
      tickets: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
      said: v.pipe(Line, v.includes('{cadeau}', 'le mot du cadeau dit {cadeau}')),
    }),
  ),
  /** Ligne ouverte aux joueurs quand ces conditions sont vraies; sinon la phrase `closed`. */
  open: v.array(ConditionSchema),
  closed: Line,
  crew: v.pipe(v.array(CrewSchema), v.minLength(1), v.maxLength(4)),
});
export type TramLineDef = v.InferOutput<typeof TramLineSchema>;

/** Par où la rame d'une ligne arrive et repart devant ce quai. */
const QuaySchema = v.strictObject({
  line: IdSchema,
  pourquoi: TextSchema,
  /** Voie de la carte (`rails`), le bout d'où elle vient et celui vers lequel elle repart. */
  track: IdSchema,
  comesFrom: v.picklist(TRACK_ENDS),
  leavesTo: v.picklist(TRACK_ENDS),
  /** Le centre de la caisse `vehicle` au droit de ce point, décalé de `shift` m dans le sens d'arrivée. */
  align: v.strictObject({
    point: IdSchema,
    vehicle: v.pipe(IntSchema, v.minValue(0), v.maxValue(3)),
    shift: v.pipe(FiniteSchema, v.minValue(-30), v.maxValue(30)),
  }),
  /** Mètres visibles avant l'arrêt, et après. */
  approach: Meters,
  exit: Meters,
  /** Flanc des portières qui s'ouvrent à ce quai. */
  doors: v.picklist(DOOR_SIDES),
  /**
   * Les halles du dépôt: une voie (`rails`) qui quitte celle du quai en aval, les mètres parcourus
   * jusque dans la halle, et les rames qui y dorment la nuit (rangs dans le `cycle` de la ligne;
   * absent: toutes). Entre deux courses d'une même journée, une rame attend dans la première.
   */
  depot: v.nullable(
    v.pipe(
      v.array(
        v.strictObject({
          track: IdSchema,
          run: Meters,
          rames: v.exactOptional(v.array(v.pipe(IntSchema, v.minValue(0), v.maxValue(23)))),
        }),
      ),
      v.minLength(1),
      v.maxLength(4),
    ),
  ),
});
export type TramQuay = v.InferOutput<typeof QuaySchema>;
export type TramDepot = NonNullable<TramQuay['depot']>[number];

/** Point du fil: x et y depuis l'origine des ouvrages (`works.origin`), hauteur au-dessus du sol (m). */
const WirePoint = v.tuple([
  FiniteSchema,
  FiniteSchema,
  v.pipe(FiniteSchema, v.minValue(2), v.maxValue(9)),
]);

export const TramStopSchema = v.strictObject({
  schema: FileVersionSchema,
  kind: v.literal('arret'),
  id: IdSchema,
  pourquoi: TextSchema,
  /** Nom peint sur la plaque: « Gare ». */
  name: LabelSchema,
  district: LabelSchema,
  /** Ce qu'on voit du quartier en y arrivant (scène du voyage); absent: une rue. */
  scenery: v.exactOptional(v.picklist(SCENERY)),
  /** `null`: à l'horaire, mais son quartier n'est pas dans la carte. */
  platform: v.nullable(
    v.strictObject({
      /** Point de la carte où l'on est posé si aucune portière n'est libre. */
      point: IdSchema,
      /** Objets de la carte où se lit l'horaire (touche d'action). */
      boards: v.pipe(v.array(IdSchema), v.maxLength(6)),
      /** Abri ou banc où l'on attend (brique `wait`): il suit l'horaire de la ligne nommée. */
      shelter: v.nullable(v.strictObject({ object: IdSchema, line: IdSchema })),
      quays: v.pipe(v.array(QuaySchema), v.maxLength(6)),
    }),
  ),
  /** Pourquoi on n'y descend pas; `null`: l'arrêt est ouvert. */
  closed: v.nullable(Line),
  /** Fil de contact et ses consoles, portails des voies (rendu seul). */
  works: v.exactOptional(
    v.strictObject({
      /** Point nommé de la carte d'où se mesurent tous les x et y: les ouvrages suivent l'arrêt. */
      origin: IdSchema,
      pourquoi: TextSchema,
      wires: v.pipe(v.array(v.pipe(v.array(WirePoint), v.minLength(2))), v.maxLength(8)),
      /** Consoles: du mur (premier point) au fil (second). */
      brackets: v.pipe(v.array(v.tuple([WirePoint, WirePoint])), v.maxLength(24)),
      /** Têtes d'ouvrage: un modèle posé contre un mur, façade vers `rotation` (0 sud, 1 est, 2 nord, 3 ouest). */
      portals: v.pipe(
        v.array(
          v.strictObject({
            model: IdSchema,
            x: FiniteSchema,
            y: FiniteSchema,
            rotation: v.picklist([0, 1, 2, 3]),
          }),
        ),
        v.maxLength(8),
      ),
    }),
  ),
});
export type TramStopDef = v.InferOutput<typeof TramStopSchema>;

/** Où il faut être à l'heure dite. */
const SpotSchema = v.variant('type', [
  /** Dans un rayon autour d'un point de la carte. */
  v.strictObject({
    type: v.literal('point'),
    name: LabelSchema,
    point: IdSchema,
    radius: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(20)),
  }),
  /** Monté dans une rame de cette ligne; `departure`: celle qui part à cette minute, et elle seule. */
  v.strictObject({
    type: v.literal('aboard'),
    name: LabelSchema,
    line: IdSchema,
    departure: v.exactOptional(Minute),
  }),
]);
export type RendezvousSpot = v.InferOutput<typeof SpotSchema>;

const HalfSchema = v.strictObject({
  title: LabelSchema,
  lines: v.pipe(v.array(TextSchema), v.minLength(1), v.maxLength(6)),
});

export const RendezvousSchema = v.strictObject({
  schema: FileVersionSchema,
  kind: v.literal('rendez-vous'),
  id: IdSchema,
  pourquoi: TextSchema,
  title: LabelSchema,
  /** Donné quand ces conditions sont vraies (d'ordinaire un fait écrit par un dialogue). */
  when: v.pipe(v.array(ConditionSchema), v.minLength(1)),
  /** Les deux endroits: un joueur à chacun, dans un ordre quelconque. */
  spots: v.tuple([SpotSchema, SpotSchema]),
  at: Minute,
  /** Minutes de jeu avant et après l'heure dite. */
  tolerance: v.pipe(IntSchema, v.minValue(1), v.maxValue(15)),
  /** Une moitié d'énoncé par joueur: aucune ne suffit seule. */
  halves: v.tuple([HalfSchema, HalfSchema]),
  /** Réussi, manqué (« Demain, même heure »). */
  met: TextSchema,
  missed: TextSchema,
  effects: v.array(EffectSchema),
});
export type RendezvousDef = v.InferOutput<typeof RendezvousSchema>;

export const TramSheetSchema = v.variant('kind', [
  TramLineSchema,
  TramStopSchema,
  RendezvousSchema,
]);
export type TramSheet = v.InferOutput<typeof TramSheetSchema>;
