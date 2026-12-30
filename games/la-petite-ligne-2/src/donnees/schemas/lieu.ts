/**
 * Un lieu est un dossier autonome: `donnees/lieux/<id>/` avec `lieu.json`, `carte.json`, et les
 * dossiers `habitants/`, `dialogues/`, `commerces/`, `quetes/`, `interieurs/`. La carte est une
 * grille de 1 m par case (x vers l'est, y vers le sud, rotation en quarts de tour, 0 façade au
 * sud). Un grand lieu (ADR 0022) garde une seule grille, jusqu'à 512 m de côté; il est produit
 * depuis le plan vu du dessus par `outils/plan-vers-lieu.ts` et porte en plus, facultatifs, le
 * terrain, les zones, les verrous d'histoire, le graphe des chemins, les repères, les points
 * d'intérêt et les bâtiments. Le rendu le découpe en tuiles de `TILE_SIZE` m.
 */
import * as v from 'valibot';
import {
  CITY_CORNICE,
  CITY_LEVELS,
  FACADE_STYLES,
  GROUND_STYLES,
  LANDMARK_KINDS,
  ROOF_STYLES,
  SHOP_ID,
  SHOP_LIST_MAX,
  YARD_SIDES,
  SIGN_TEXT,
} from './immeubles';
import {
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  LabelSchema,
  PointSchema,
  PropIdSchema,
  RectSchema,
  TextSchema,
} from './communs';
import { AltitudeSchema } from './etages';
import { ConditionSchema } from './regles';

/** Côté maximal d'une carte, en cases de 1 m (ADR 0022; 128 avant les grands lieux). */
export const MAP_MAX_SIDE = 576;
/** Côté d'une tuile de rendu, en m (ADR 0022): le rendu ne garde que les tuiles proches du joueur local. */
export const TILE_SIZE = 32;
/** Côté maximal d'un intérieur, en cases (ADR 0022). */
export const INTERIOR_MAX_SIDE = 64;
/**
 * Meubles à état posés par la carte d'un lieu, intérieurs compris (ADR 0022). Il tenait la tranche
 * « lieu » en un seul message; elle part par morceaux depuis M3. Il borne ce qui grossit vraiment en
 * jeu: les morceaux d'une révision et la sauvegarde, mesurés lieu par lieu avec le vrai contenu
 * (`tests/tailles-reelles.test.ts`). Un meuble sans état ne compte pas: la sauvegarde l'omet.
 */
export const PLACE_BRICK_OBJECTS_MAX = 400;
import { FishingSpotSchema } from './peche';
/** Écart maximal, en m, entre deux meubles d'un même groupe (une table et ses chaises tiennent dans une pièce). */
export const GROUP_MAX_SPAN = 6;
/** Objets posés au sol que la carte déclare, par carte (le sol du lieu en garde 80 au plus). */
export const MAP_GROUND_MAX = 40;

export const PlaceSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
  station: v.strictObject({
    /** Point de la carte où les deux joueurs descendent du train. */
    arrival: IdSchema,
    /** Point du quai: il faut y être tous les deux pour monter. */
    platform: IdSchema,
    /** Rayon du quai autour de ce point (m). */
    platformRadius: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(10)),
    /**
     * Où regardent les joueurs qui descendent (quarts de tour comme `rotation`: 0 sud, 1 est,
     * 2 nord, 3 ouest; 0 par défaut). Ils se posent côte à côte de part et d'autre du point.
     */
    facing: v.exactOptional(v.picklist([0, 1, 2, 3])),
  }),
  /** Lieux reliés par le rail (le lien doit être écrit des deux côtés). */
  links: v.array(IdSchema),
  /** Activités offertes ici (réponse 28: selon le lieu). */
  activities: v.array(IdSchema),
  /**
   * Musique du lieu, de jour et de nuit: morceaux de `audio/musique/donnees/musique.json`, joués
   * quand aucune de ses règles ne convient; `null`: l'ambiance seule.
   */
  music: v.nullable(v.strictObject({ day: IdSchema, night: IdSchema })),
  /** Coins de pêche du lieu (`schemas/peche.ts`). */
  fishing: v.exactOptional(v.pipe(v.array(FishingSpotSchema), v.maxLength(12))),
  /**
   * Systèmes de simulation qui ne servent que dans des lieux comme lui (`tramway`): chargés avec
   * lui, avant qu'on y joue (ADR 0031, `simulation/noyau/systemes-de-lieu.ts`).
   */
  systems: v.exactOptional(v.pipe(v.array(IdSchema), v.maxLength(8))),
  /**
   * Le lieu est-il dans le jeu ? `true` par défaut. Un lieu fermé (`false`) est chargé (l'Atelier
   * et les tests le voient) mais reste hors du jeu: le départ vers lui se comporte comme s'il
   * n'existait pas (écran « À suivre »), voir `placeIsOpen` (`simulation/voyage`).
   */
  open: v.exactOptional(v.boolean()),
  /**
   * Carte du carnet à gagner: l'onglet Carte ne montre ce lieu qu'une fois ces conditions vraies
   * (le plan de ville reçu); avant, il dit `hint` (où le trouver). Absent: carte donnée d'office.
   */
  map: v.exactOptional(
    v.strictObject({
      when: v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8)),
      hint: TextSchema,
    }),
  ),
  /**
   * Décor au-delà de la carte (un chantier derrière sa palissade): on le voit, on n'y va pas. Le
   * modèle du catalogue des décors, sa place dans le repère de la carte (hors de ses bornes), son
   * cap en degrés et son échelle. Aucune collision, rien ne s'y vise.
   */
  beyond: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          model: IdSchema,
          x: FiniteSchema,
          y: FiniteSchema,
          yaw: v.exactOptional(FiniteSchema),
          scale: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(3))),
          pourquoi: v.exactOptional(TextSchema),
        }),
      ),
      v.maxLength(64),
    ),
  ),
  /** Note de placement: pourquoi ce lieu est là et fait ce qu'il fait. Ignorée du moteur (`donnees/pourquoi.ts`). */
  pourquoi: v.exactOptional(TextSchema),
  /**
   * Ambiance lumineuse d'un lieu clos (facultative): lumière des lampes du lieu la nuit et teinte
   * du dehors. Donnée seulement pour l'instant: le rendu ne la lit pas encore.
   */
  ambience: v.exactOptional(
    v.strictObject({
      indoor: v.boolean(),
      lamps: v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/)),
      outside: v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/)),
    }),
  ),
  /**
   * Falot des gardes (`rendu/falots.ts`): la lanterne que chaque joueur porte à la ceinture, dehors,
   * la nuit. Absent: aucune (un lieu éclairé n'en a pas besoin).
   */
  lantern: v.exactOptional(
    v.strictObject({
      /** Rayon de la flaque (m), court: on voit où l'on marche, pas la rue. */
      radius: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(4)),
      /** Force (1: celle d'un réverbère). */
      gain: v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(1)),
      /** Teinte ajoutée au sol; absente: celle des lampes de l'ambiance. */
      color: v.exactOptional(v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/))),
      /**
       * Pour une scène: la part du falot (0: éteint, 1: plein) quand ces conditions sont vraies; la
       * première qui l'est l'emporte.
       */
      dims: v.exactOptional(
        v.pipe(
          v.array(
            v.strictObject({
              when: v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8)),
              share: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
            }),
          ),
          v.minLength(1),
          v.maxLength(8),
        ),
      ),
    }),
  ),
});
export type PlaceDef = v.InferOutput<typeof PlaceSchema>;

const QuarterSchema = v.picklist([0, 1, 2, 3]);

/**
 * Un meuble ou un élément du décor posé sur la carte par le level designer. Ce qu'il fait vient
 * de son type (`commun/meubles/<type>.json` et ses briques). Règle de ressenti: il n'existe pas
 * de zone d'action sans objet visible.
 */
export const MapObjectSchema = v.strictObject({
  id: IdSchema,
  type: PropIdSchema,
  /** Centre de l'emprise (m). */
  x: FiniteSchema,
  y: FiniteSchema,
  /** Quarts de tour: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
  rotation: QuarterSchema,
  /**
   * Ensemble de meubles: tous les meubles de la carte qui portent le même nom forment un seul
   * ensemble pour le repas à deux (une table et ses chaises: les deux joueurs peuvent être assis
   * sur deux meubles différents du groupe). Un groupe a deux meubles au moins, dont un à brique
   * `sit`, tous à `GROUP_MAX_SPAN` m au plus l'un de l'autre.
   */
  group: v.exactOptional(IdSchema),
  /**
   * Meuble conditionné: il n'existe que si toutes ces conditions sont vraies (fait d'histoire,
   * pièce de logement restaurée: fait `<lieu>.<logement>.<pièce>`). Absent, il ne bloque pas, ne
   * se vise pas et ne se dessine pas (`simulation/lieux/presents.ts`). Sans ce champ: toujours là.
   */
  when: v.exactOptional(v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8))),
  /**
   * Point de récolte propre à cet endroit: sa fiche `commun/ressources/<id>.json` (sa table de
   * butin) remplace celle de la brique `harvest` du meuble. La roche aux fossiles et le ballast
   * sont le même « sol qui scintille », mais n'y dorment pas les mêmes trésors. Même geste et même
   * reste que la fiche du meuble (`kind`, `after`: contrôlés), pour un rendu identique. Absent: la
   * fiche du meuble.
   */
  resource: v.exactOptional(IdSchema),
  /**
   * Ardoise de boutique: le commerce de ce lieu dont ce meuble montre le besoin du jour, écrit à la
   * craie sur la face `slate-face` de son modèle (`rendu/lieu/ardoises.ts`). Écrit dans le plan par
   * `jeu.shop` du meuble. Absent: rien n'est écrit.
   */
  shop: v.exactOptional(IdSchema),
  /**
   * Objet posé sur un meuble (une lampe sur une table, des bocaux sur une étagère). Deux écritures:
   * l'identifiant d'un autre objet de la même carte (le porteur, dont la fiche déclare `top`: le
   * centre de l'objet doit tomber dans l'emprise du porteur), ou une hauteur en m (sur une
   * cheminée, un rebord). Il se dessine à cette hauteur, ne bloque jamais, ne se vise pas et suit
   * la présence de son porteur (`when` hérité). Décor seulement: sans brique. Voir `donnees/poses.ts`.
   */
  on: v.exactOptional(v.union([IdSchema, v.pipe(FiniteSchema, v.minValue(0.02), v.maxValue(4))])),
  /** Note de placement: pourquoi cet élément est ici, dans ce sens (règle « cohérence du monde »). Ignorée du moteur. */
  pourquoi: v.exactOptional(TextSchema),
});
export type MapObject = v.InferOutput<typeof MapObjectSchema>;

/**
 * Objet ramassable posé au sol par la carte, à une position (une pomme tombée, un sac oublié).
 * Il apparaît à la première visite du lieu; avec `respawnDaily`, il revient chaque matin s'il a
 * été ramassé. Sans `respawnDaily`, une fois ramassé, il ne revient pas.
 */
export const MapGroundSchema = v.strictObject({
  id: IdSchema,
  /** Objet (`commun/objets/<id>.json`); un sac se trouve ainsi. */
  item: ItemIdSchema,
  count: v.pipe(IntSchema, v.minValue(1), v.maxValue(99)),
  x: FiniteSchema,
  y: FiniteSchema,
  respawnDaily: v.exactOptional(v.boolean()),
  /** Note de placement: pourquoi cet objet est ici. Ignorée du moteur. */
  pourquoi: v.exactOptional(TextSchema),
});
export type MapGround = v.InferOutput<typeof MapGroundSchema>;

/**
 * Terrain d'affichage, case par case, en plages (`runs`: code, longueur, code, longueur...) lues
 * ligne après ligne depuis le coin nord-ouest. Il ne bloque rien: les collisions sont dans
 * `blocked`. Le rendu en tire le sol, les berges, les talus (`decodeTerrain` de `donnees/carte.ts`).
 */
export const TerrainSchema = v.strictObject({
  /** Nature de chaque code (`herbe`, `eau`, `route`...): le rendu associe un matériau à chacune. */
  legend: v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(64)),
  runs: v.array(v.pipe(IntSchema, v.minValue(0))),
});
export type TerrainDef = v.InferOutput<typeof TerrainSchema>;

const PolygonSchema = v.pipe(
  v.array(v.tuple([FiniteSchema, FiniteSchema])),
  v.minLength(3),
  v.maxLength(256),
);

/** Zone du lieu: nom sur la carte du carnet, musique et ambiance, acte d'ouverture. */
export const ZoneSchema = v.strictObject({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  /** Acte où l'histoire l'ouvre (1 au départ). C'est un verrou qui l'ouvre, jamais un mur invisible. */
  act: v.pipe(IntSchema, v.minValue(1), v.maxValue(9)),
  polygon: PolygonSchema,
});
export type ZoneDef = v.InferOutput<typeof ZoneSchema>;

/**
 * Où la musique du lieu change sans que la zone de jeu change (la berge du bourg entend la rivière).
 * Posée par-dessus `zones`, elle passe devant; `name`: le nom que lisent les règles de la musique.
 */
export const MusicZoneSchema = v.strictObject({ name: IdSchema, polygon: PolygonSchema });
export type MusicZoneDef = v.InferOutput<typeof MusicZoneSchema>;

/**
 * Verrou d'histoire: un passage fermé par un obstacle visible (`object`, `null` tant que le décor
 * n'est pas posé) qui s'ouvre quand toutes les conditions `opens` sont vraies (d'ordinaire un fait
 * retenu, `remembered`). Fermé, ses rectangles bloquent comme un mur (un portail et un portillon
 * de la même clôture font un seul verrou); ouvert, il ne bloque plus. Son état se déduit de la
 * progression: il n'a pas d'état à lui, ni dans la sauvegarde ni sur le réseau.
 */
export const LockSchema = v.strictObject({
  rects: v.pipe(v.array(RectSchema), v.minLength(1), v.maxLength(8)),
  object: v.nullable(IdSchema),
  /** Autres objets du même obstacle (ses tronçons, un second pied): visés et levés avec lui. */
  also: v.exactOptional(v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(32))),
  /**
   * Ce que le rendu montre (`rendu/lieu/verrous.ts`): le modèle du catalogue des décors fermé,
   * celui des restes une fois levé (`null`: rien), et un pied par emprise (centre au sol, cap
   * `yaw` du chemin en radians: axe long du modèle en travers du passage, façade vers le côté
   * ouvert). Le rendu pose le modèle au quart de tour `rotation`, celui de l'emprise.
   * Absent: les objets de la carte se dessinent seuls, sans transition. `model` à `null`:
   * l'obstacle est le sol de son emprise (le gué à la brèche, `relief.ts`), rien ne s'y pose.
   * Un pied peut avoir son propre modèle et ses restes (`model`, `open`; absents: ceux du verrou)
   * et nomme ses tronçons (`pieces`; absent: tous les objets du verrou).
   */
  look: v.exactOptional(
    v.strictObject({
      model: v.nullable(IdSchema),
      open: v.nullable(IdSchema),
      /** Levé, ce qui reste (édicule, vantaux pleins) s'efface devant le joueur qu'il cache. */
      fades: v.exactOptional(v.literal(true)),
      sites: v.pipe(
        v.array(
          v.strictObject({
            object: IdSchema,
            pieces: v.exactOptional(v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(32))),
            model: v.exactOptional(IdSchema),
            open: v.exactOptional(v.nullable(IdSchema)),
            /** Ce pied a son modèle et ses restes s'effacent aussi (`fades` du verrou ne vaut que pour les siens). */
            fades: v.exactOptional(v.literal(true)),
            x: FiniteSchema,
            y: FiniteSchema,
            yaw: FiniteSchema,
            rotation: QuarterSchema,
            width: v.pipe(FiniteSchema, v.minValue(0.5)),
            depth: v.pipe(FiniteSchema, v.minValue(0.5)),
          }),
        ),
        v.minLength(1),
        v.maxLength(8),
      ),
    }),
  ),
  opens: v.pipe(v.array(ConditionSchema), v.minLength(1)),
  /** Ce que le joueur voit et ce qui le lève, pour le level designer et le game designer. */
  note: v.optional(TextSchema),
  /** Phrase courte montrée par la touche d'action tant qu'il est fermé (« pas encore »). */
  says: v.optional(TextSchema),
});
export type LockDef = v.InferOutput<typeof LockSchema>;

export const EDGE_KINDS = [
  'route',
  'rue',
  'chemin',
  'sentier',
  'escalier',
  'voie',
  'interieur',
  'porte',
] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

/**
 * Graphe des chemins (celui du plan): les habitants y calculent leurs trajets longs, l'A* sur la
 * grille ne sert qu'entre deux nœuds proches. Une arête à verrou n'est passable qu'ouverte.
 */
export const PathGraphSchema = v.strictObject({
  nodes: v.record(IdSchema, PointSchema),
  edges: v.array(
    v.strictObject({
      a: IdSchema,
      b: IdSchema,
      kind: v.picklist(EDGE_KINDS),
      lock: v.nullable(IdSchema),
    }),
  ),
});
export type PathGraph = v.InferOutput<typeof PathGraphSchema>;

/** Repère visible de loin (clocher, château d'eau): le rendu le garde affiché à toute distance. */
export const LandmarkSchema = v.strictObject({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  x: FiniteSchema,
  y: FiniteSchema,
  /** Hauteur (m). */
  height: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(80)),
  /** Ce qu'il est (`clocher`, `arbre`, `signal`...), pour sa silhouette; absent: le rendu le déduit. */
  kind: v.optional(IdSchema),
});

/** Tracé d'une voie ferrée du plan (ligne, voie de garage, tunnel): le rendu y pose les rails. */
export const RailTrackSchema = v.strictObject({
  id: IdSchema,
  points: v.pipe(v.array(v.tuple([FiniteSchema, FiniteSchema])), v.minLength(2), v.maxLength(256)),
  /** Sous terre (le tunnel): rails sans ciel au-dessus. */
  tunnel: v.optional(v.boolean()),
  /** Noyée dans la chaussée (le tram en ville): rails à fleur du pavé, sans traverses ni ballast. */
  embedded: v.optional(v.boolean()),
});

/** Point d'intérêt du plan (pêche, fouille, banc, service), rattaché à son nœud de chemin. */
export const InterestSchema = v.strictObject({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  kind: IdSchema,
  node: IdSchema,
  x: FiniteSchema,
  y: FiniteSchema,
});

/**
 * Gabarit d'un immeuble de ville (ADR 0027): niveaux, hauteur de corniche (m), toit et variantes
 * de façade, réparties par lot le long de chaque face. Absent: le volume provisoire d'une maison.
 */
export const CityFormSchema = v.strictObject({
  kind: v.exactOptional(v.literal('immeuble')),
  levels: v.pipe(IntSchema, v.minValue(CITY_LEVELS.min), v.maxValue(CITY_LEVELS.max)),
  cornice: v.pipe(FiniteSchema, v.minValue(CITY_CORNICE.min), v.maxValue(CITY_CORNICE.max)),
  roof: v.picklist(ROOF_STYLES),
  facades: v.pipe(v.array(v.picklist(FACADE_STYLES)), v.minLength(1), v.maxLength(4)),
  /**
   * Rangée du rez-de-chaussée (`commerces` si absente): `edifice`, grandes baies et porte
   * monumentale; `gare`, arcades vitrées, porche, étages sans balcons et marquise.
   */
  ground: v.exactOptional(v.picklist(GROUND_STYLES)),
  /** Nom peint sur le fronton d'une gare (majuscules): sans lui, pas de fronton. */
  sign: v.exactOptional(v.pipe(v.string(), v.regex(SIGN_TEXT.pattern))),
  /** Genres de commerce du rez-de-chaussée; absents: déduits du trottoir ou tirés. */
  shops: v.exactOptional(
    v.pipe(
      v.array(v.pipe(v.string(), v.regex(SHOP_ID))),
      v.minLength(1),
      v.maxLength(SHOP_LIST_MAX),
    ),
  ),
  /** Côtés sur cour: de grandes baies au lieu des boutiques. */
  yard: v.exactOptional(
    v.pipe(v.array(v.picklist(YARD_SIDES)), v.minLength(1), v.maxLength(YARD_SIDES.length)),
  ),
});
export type CityForm = v.InferOutput<typeof CityFormSchema>;

/**
 * Repère de ville (gabarit du plan, base `tour`, `kiosque` ou `quai`): une forme de prototype à
 * lui, à la hauteur dite (m): tour d'horloge à quatre cadrans, kiosque à toit en pavillon,
 * plate-forme de quai à bordure de pierre, sans toit.
 */
export const LandmarkFormSchema = v.strictObject({
  kind: v.picklist(LANDMARK_KINDS),
  height: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(80)),
});
export type LandmarkForm = v.InferOutput<typeof LandmarkFormSchema>;

export const BuildingFormSchema = v.union([CityFormSchema, LandmarkFormSchema]);
export type BuildingForm = v.InferOutput<typeof BuildingFormSchema>;

/** La forme est-elle un repère (tour, kiosque, quai) plutôt qu'un immeuble ? */
export function isLandmark(form: BuildingForm): form is LandmarkForm {
  return form.kind !== undefined && form.kind !== 'immeuble';
}

/** Bâtiment du plan: emprise, porte sur un mur (`null`: plateforme sans mur), intérieur prévu. */
export const BuildingSchema = v.strictObject({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  rect: v.strictObject({ x: FiniteSchema, y: FiniteSchema, w: FiniteSchema, h: FiniteSchema }),
  door: v.nullable(PointSchema),
  /** Identifiant de l'intérieur prévu (`interieurs/<id>.json`, livré plus tard), `null` sans intérieur. */
  interior: v.nullable(IdSchema),
  /** Lampe de porte de sa maison provisoire: l'emporte sur `doorLamps` du lieu. */
  doorLamp: v.exactOptional(v.boolean()),
  /**
   * Immeuble de ville (gabarit du plan, base `immeuble`) ou repère (`tour`, `kiosque`, `quai`);
   * absent: volume provisoire d'une maison.
   */
  form: v.exactOptional(BuildingFormSchema),
  /**
   * États montrés du modèle livré (`etats` de sa fiche): le premier dont toutes les conditions
   * sont vraies l'emporte, sinon le modèle de base. Lus dans la progression, comme les meubles
   * conditionnés (rien de plus sur le réseau).
   */
  states: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          when: v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8)),
          state: IdSchema,
        }),
      ),
      v.minLength(1),
      v.maxLength(4),
    ),
  ),
  /**
   * Fumée de ses cheminées (conduits `fumee` de sa fiche): quand elle monte. `when` absent:
   * toujours; `hours`: de, à, en minutes depuis minuit (la plage peut passer minuit).
   */
  smoke: v.exactOptional(
    v.strictObject({
      when: v.exactOptional(v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8))),
      hours: v.exactOptional(
        v.tuple([
          v.pipe(IntSchema, v.minValue(0), v.maxValue(1440)),
          v.pipe(IntSchema, v.minValue(0), v.maxValue(1440)),
        ]),
      ),
    }),
  ),
});
export type BuildingDef = v.InferOutput<typeof BuildingSchema>;

/**
 * Porte qui relie deux grilles du même lieu (le dehors et un intérieur, ou deux intérieurs).
 * Entrer dans sa case mène à la porte `to`, tourné vers `facing`. Les portes vont par paires.
 * Les champs facultatifs règlent le passage dans ce sens-ci seulement: on ressort toujours.
 */
export const DoorSchema = v.strictObject({
  x: FiniteSchema,
  y: FiniteSchema,
  facing: QuarterSchema,
  to: IdSchema,
  /** `walk` (défaut): on passe en marchant dessus; `act`: par la touche d'action sur `object`. */
  enter: v.optional(v.picklist(['walk', 'act'])),
  /** Objet visible de la carte (brique `passage`): obligatoire pour `act`. */
  object: v.optional(IdSchema),
  /** Fermée à clé tant qu'une de ces conditions est fausse. */
  opens: v.optional(v.array(ConditionSchema)),
  /** Porte d'un commerce du lieu: fermée hors de ses heures d'ouverture. */
  shop: v.optional(IdSchema),
  /** Phrase courte montrée quand elle est fermée. */
  says: v.optional(TextSchema),
  /** Largeur du passage (m), pour une porte plus large qu'une case; absente: celle des réglages. */
  width: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.6), v.maxValue(5))),
});
export type DoorDef = v.InferOutput<typeof DoorSchema>;

/**
 * Sol dessiné d'un petit lieu (sans `terrain`): la nature de toutes les cases, puis des rectangles
 * d'autres natures, peints dans l'ordre. Les natures sont celles du rendu (`GROUND_LOOKS` de
 * `rendu/lieu/reglages-tuiles.ts`: `plancher`, `tapis-de-couloir`, `vide` pour ne rien dessiner).
 * Il ne bloque rien. Absent: la plaque d'essai.
 */
export const FloorSchema = v.strictObject({
  nature: IdSchema,
  areas: v.exactOptional(
    v.pipe(v.array(v.strictObject({ ...RectSchema.entries, nature: IdSchema })), v.maxLength(64)),
  ),
});
export type FloorDef = v.InferOutput<typeof FloorSchema>;

const mapCore = {
  schema: FileVersionSchema,
  /** Zones où l'on ne marche pas (murs, eau, bâtiments). */
  blocked: v.array(RectSchema),
  points: v.record(IdSchema, PointSchema),
  objects: v.array(MapObjectSchema),
  /** Objets ramassables posés au sol (facultatif). */
  groundItems: v.exactOptional(v.pipe(v.array(MapGroundSchema), v.maxLength(MAP_GROUND_MAX))),
  doors: v.optional(v.record(IdSchema, DoorSchema)),
} as const;

export const MapSchema = v.strictObject({
  ...mapCore,
  /** Taille en cases de 1 m, intérieurs compris (ADR 0022: 512 au plus par côté). */
  width: v.pipe(IntSchema, v.minValue(8), v.maxValue(MAP_MAX_SIDE)),
  height: v.pipe(IntSchema, v.minValue(8), v.maxValue(MAP_MAX_SIDE)),
  /**
   * Le dehors. Les intérieurs se posent hors de ce rectangle, sur la même grille (ADR 0016, 0022).
   * Absent: toute la carte est le dehors.
   */
  outdoor: v.optional(RectSchema),
  terrain: v.optional(TerrainSchema),
  /** Lampes de porte des maisons provisoires; absent: allumées (`rendu/lieu/lampes-de-porte.ts`). */
  doorLamps: v.exactOptional(v.boolean()),
  /** Relief en étages (ADR 0028): affichage seul, la simulation reste en plan. Absent: lieu plat. */
  altitude: v.exactOptional(AltitudeSchema),
  floor: v.optional(FloorSchema),
  zones: v.optional(v.record(IdSchema, ZoneSchema)),
  /** Dans l'ordre: la première qui contient le joueur l'emporte. */
  musicZones: v.exactOptional(v.array(MusicZoneSchema)),
  locks: v.optional(v.record(IdSchema, LockSchema)),
  /** Graphe des chemins tiré du plan: les habitants marchent dessus (absent: A* sur la grille). */
  graph: v.optional(PathGraphSchema),
  landmarks: v.optional(v.record(IdSchema, LandmarkSchema)),
  /** Voies ferrées tracées par le plan (absent: le rendu suit les arêtes `voie` du graphe). */
  rails: v.optional(v.pipe(v.array(RailTrackSchema), v.maxLength(32))),
  interests: v.optional(v.record(IdSchema, InterestSchema)),
  buildings: v.optional(v.record(IdSchema, BuildingSchema)),
});
export type MapDef = v.InferOutput<typeof MapSchema>;

/**
 * Un intérieur (`lieux/<lieu>/interieurs/<id>.json`): une petite grille à lui, posée sur la grille
 * du lieu à `at`, hors du dehors. Le chargement l'y fusionne (murs, points, meubles, portes) et
 * l'entoure d'un mur: la simulation, le réseau et la sauvegarde ne voient qu'une grille.
 */
export const InteriorSchema = v.strictObject({
  ...mapCore,
  id: IdSchema,
  name: LabelSchema,
  width: v.pipe(IntSchema, v.minValue(2), v.maxValue(INTERIOR_MAX_SIDE)),
  height: v.pipe(IntSchema, v.minValue(2), v.maxValue(INTERIOR_MAX_SIDE)),
  /** Coin nord-ouest sur la grille du lieu, hors du dehors et à une case au moins de tout autre intérieur. */
  at: v.strictObject({ x: IntSchema, y: IntSchema }),
  /** Note de placement de la pièce (pourquoi ici, à cette taille). Ignorée du moteur. */
  pourquoi: v.exactOptional(TextSchema),
  /**
   * Niveau dans son bâtiment (`niveau` du plan): 1 et plus à l'étage, négatif en cave; absent:
   * de plain-pied. Le rendu en tire les baies qu'une présence allume (`rendu/lieu/eclairage.ts`).
   */
  level: v.exactOptional(v.pipe(IntSchema, v.minValue(-3), v.maxValue(6))),
  /**
   * Style de la pièce pour le rendu (`ROOM_STYLES` de `rendu/lieu/reglages-pieces.ts`): matière
   * des murs et du sol, hauteur, plinthe, fenêtres, lampes. Absent: le style par défaut.
   */
  style: v.exactOptional(IdSchema),
  /**
   * Ce que la pièce a sous elle au dehors, sur la grille du lieu (une galerie sous un coteau): qui
   * est pris là dans la roche (une partie d'avant la pièce) reparaît dedans, à la même hauteur.
   */
  above: v.exactOptional(RectSchema),
  /**
   * Cloisons maçonnées (conduit de cheminée, pile): des rectangles de `blocked`, que le rendu
   * dessine en pierre sur toute leur emprise, jusqu'au plafond contre un mur du fond. Rendu seul:
   * la simulation ne lit que `blocked`. Fabriqué depuis `cloisons` du plan (terme `"massif"`).
   */
  masonry: v.exactOptional(v.pipe(v.array(RectSchema), v.maxLength(16))),
  /**
   * Fenêtres imposées (sinon elles se déduisent des façades du bâtiment): le mur, la place du
   * milieu le long de ce mur (m depuis son coin nord ou ouest), et au besoin les cotes.
   */
  windows: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          side: v.picklist(['nord', 'est', 'sud', 'ouest']),
          at: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(INTERIOR_MAX_SIDE)),
          width: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(4))),
          sill: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(3))),
          height: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(3))),
        }),
      ),
      v.maxLength(24),
    ),
  ),
  /** Tapis posés au sol (cases de la pièce, m); `color` en `#rrggbb`. Ils ne bloquent rien. */
  rugs: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          x: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(INTERIOR_MAX_SIDE)),
          y: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(INTERIOR_MAX_SIDE)),
          w: v.pipe(FiniteSchema, v.minValue(0.4), v.maxValue(12)),
          h: v.pipe(FiniteSchema, v.minValue(0.4), v.maxValue(12)),
          color: v.exactOptional(v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/))),
        }),
      ),
      v.maxLength(8),
    ),
  ),
});
export type InteriorDef = v.InferOutput<typeof InteriorSchema>;
