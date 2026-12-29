/**
 * Foule d'ambiance d'un lieu (`lieux/<lieu>/foule.json`, ADR 0026): des couloirs tracés sur le
 * graphe des chemins du plan, et une densité de 0 à 1 par zone et par heure. Les passants ne sont
 * ni sauvegardés ni transmis: chaque machine les calcule de l'heure (`simulation/foule/`). Un lieu
 * sans ce fichier n'a pas de foule et n'en paie rien.
 */
import * as v from 'valibot';
import { FileVersionSchema, FiniteSchema, IdSchema, IntSchema, TextSchema } from './communs';

/** Plus de couloirs qu'une ville n'en montre: l'identifiant d'un passant en tient compte. */
export const CROWD_MAX_CORRIDORS = 256;
/** Plafond absolu des passants dessinés à la fois (le tampon d'instances est fait à cette taille). */
export const CROWD_MAX_SHOWN = 64;

/** Repère horaire de densité: minute du jour (0 à 1440) et part des départs qui ont lieu (0 à 1). */
export const CrowdKeySchema = v.strictObject({
  minute: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1440)),
  density: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
});
export type CrowdKey = v.InferOutput<typeof CrowdKeySchema>;

/**
 * Densité d'une zone au fil du jour: repères interpolés comme ceux de la lumière, en boucle sur
 * minuit. Une seule courbe pilote passants et rumeur (`hautefonte/10` l.103).
 */
export const CrowdZoneSchema = v.strictObject({
  keys: v.pipe(
    v.array(CrowdKeySchema),
    v.minLength(1),
    v.maxLength(48),
    v.check(
      (keys) => keys.every((key, i) => i === 0 || key.minute > (keys[i - 1]?.minute ?? -1)),
      'repères: minutes strictement croissantes',
    ),
  ),
  pourquoi: TextSchema,
});
export type CrowdZoneDef = v.InferOutput<typeof CrowdZoneSchema>;

/**
 * Couloir de passants: une suite de nœuds du graphe des chemins (`graph` de la carte), parcourue
 * dans les deux sens (trottoir de droite pour chacun). Un passant entre par un bout et sort par
 * l'autre; chaque bout a sa raison (porte, arrêt, commerce, bord de carte).
 */
/**
 * Type de passant (employé pressé, flâneur, voyageur): sa part dans la foule, son allure et son
 * goût pour les vitrines. Absent du fichier: un seul type, l'allure de `simulation/foule/reglages.ts`.
 */
export const CrowdKindSchema = v.strictObject({
  /** Poids dans le tirage (relatif aux autres types du couloir). */
  share: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(100)),
  /** Allure (m/s réelles), tirée par passant entre ces bornes. */
  speed: v.pipe(
    v.tuple([
      v.pipe(FiniteSchema, v.minValue(0.6), v.maxValue(3)),
      v.pipe(FiniteSchema, v.minValue(0.6), v.maxValue(3)),
    ]),
    v.check(([low, high]) => low <= high, 'allure: la première borne est la plus lente'),
  ),
  /** Chance de s'arrêter devant chaque vitrine du couloir (0 à 1). */
  browse: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
  pourquoi: TextSchema,
});
export type CrowdKindDef = v.InferOutput<typeof CrowdKindSchema>;

/**
 * Vitrine d'un couloir: un nœud du couloir, et de combien de mètres au-delà (vers le nœud
 * suivant; négatif: vers le précédent). Le passant qui s'y arrête se tourne vers la façade de son
 * trottoir, le temps tiré entre les bornes (minutes de jeu), puis repart.
 */
export const CrowdWindowSchema = v.strictObject({
  node: IdSchema,
  offset: v.exactOptional(v.pipe(FiniteSchema, v.minValue(-60), v.maxValue(60))),
  minutes: v.pipe(
    v.tuple([
      v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(30)),
      v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(30)),
    ]),
    v.check(([low, high]) => low <= high, 'minutes: la première borne est la plus courte'),
  ),
  pourquoi: TextSchema,
});

/**
 * Arrêt de tram (ou quai) à un bout du couloir: on y arrive et on attend le prochain passage (un
 * toutes les `every` minutes de jeu, à partir de `phase`), puis on monte; ceux qui partent de ce
 * bout descendent ensemble d'un tram, au même passage. `tram` les accorde aux vraies rames de cette
 * ligne à cet arrêt; `every` et `phase` ne servent alors que de repli, sans le système « tramway ».
 */
export const CrowdStopSchema = v.strictObject({
  end: v.picklist(['from', 'to']),
  every: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(120)),
  phase: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(120))),
  /** Descente étalée sur ces minutes de jeu après le passage (on ne sort pas tous d'une porte). */
  spread: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(10))),
  tram: v.exactOptional(v.strictObject({ stop: IdSchema, line: IdSchema })),
  pourquoi: TextSchema,
});
export type CrowdStopDef = v.InferOutput<typeof CrowdStopSchema>;

export const CrowdCorridorSchema = v.strictObject({
  /** Zone de densité (`zones` de ce fichier). */
  zone: IdSchema,
  nodes: v.pipe(v.array(IdSchema), v.minLength(2), v.maxLength(32)),
  /** Largeur libre (m): 2,5 au moins, la place du pas de côté (ADR 0026, décision 5). */
  width: v.pipe(FiniteSchema, v.minValue(2.5), v.maxValue(30)),
  /** Passants présents à la fois dans un sens, à densité 1. */
  capacity: v.pipe(IntSchema, v.minValue(1), v.maxValue(40)),
  /**
   * Chaussée au milieu du couloir (m), où l'on ne marche pas: un nombre pour tout le couloir, ou
   * un par tronçon (entre deux nœuds; 0 sur une place). Présente: chaque passant prend l'un des
   * deux trottoirs, quel que soit son sens, et y tient sa droite. Absente: un sens par côté.
   */
  roadway: v.exactOptional(
    v.union([
      v.pipe(FiniteSchema, v.minValue(0), v.maxValue(26)),
      v.pipe(
        v.array(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(26))),
        v.minLength(1),
        v.maxLength(31),
      ),
    ]),
  ),
  /** Types de passants de ce couloir (`kinds` du fichier); absent: tous. */
  kinds: v.exactOptional(v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(8))),
  /** Vitrines où l'on s'arrête (selon le goût de chaque type). */
  windows: v.exactOptional(v.pipe(v.array(CrowdWindowSchema), v.maxLength(16))),
  /** Arrêts de tram aux bouts (un par bout au plus): on y attend, on en descend. */
  stops: v.exactOptional(
    v.pipe(
      v.array(CrowdStopSchema),
      v.maxLength(2),
      v.check(
        (stops) => new Set(stops.map((stop) => stop.end)).size === stops.length,
        'arrêts: un seul par bout',
      ),
    ),
  ),
  /**
   * Trottoirs pris, quand il y a une chaussée: les deux (défaut), ou seulement celui de droite
   * (`right`) ou de gauche (`left`) en allant du premier nœud au dernier (l'autre est barré). Pour
   * tout le couloir, ou un par tronçon déclaré: on change de trottoir à un nœud, en traversant la
   * rue au carrefour (jamais une voie de tram hors d'un passage piéton: le contrôle le dit).
   */
  sides: v.exactOptional(
    v.union([
      v.picklist(['both', 'right', 'left']),
      v.pipe(v.array(v.picklist(['both', 'right', 'left'])), v.minLength(1), v.maxLength(31)),
    ]),
  ),
  /**
   * Largeur d'un trottoir (m) le long d'une chaussée, pour tout le couloir ou par tronçon (un
   * arbre d'alignement en prend le bord); absente: celle des réglages (3 m).
   */
  sidewalk: v.exactOptional(
    v.union([
      v.pipe(FiniteSchema, v.minValue(1.2), v.maxValue(8)),
      v.pipe(
        v.array(v.pipe(FiniteSchema, v.minValue(1.2), v.maxValue(8))),
        v.minLength(1),
        v.maxLength(31),
      ),
    ]),
  ),
  /** Sens parcourus: les deux (défaut), ou du premier nœud au dernier, ou l'inverse. */
  flows: v.exactOptional(v.picklist(['both', 'forward', 'backward'])),
  /** Raison d'être de chaque bout: d'où viennent et où vont les passants. */
  ends: v.strictObject({ from: TextSchema, to: TextSchema }),
  pourquoi: TextSchema,
});
export type CrowdCorridorDef = v.InferOutput<typeof CrowdCorridorSchema>;

const CrowdMinuteSchema = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));

/**
 * Terrasses de café du lieu, facultatif: heures d'ouverture (minutes du jour) et, au besoin,
 * affluence. Sans ce champ: les valeurs de `simulation/foule/reglages.ts` (`TERRACE`).
 */
export const CrowdTerracesSchema = v.pipe(
  v.strictObject({
    opens: v.exactOptional(CrowdMinuteSchema),
    closes: v.exactOptional(CrowdMinuteSchema),
    keys: v.exactOptional(CrowdZoneSchema.entries.keys),
    pourquoi: TextSchema,
  }),
  v.check(
    (t) => (t.opens ?? 0) < (t.closes ?? 1440),
    'terrasses: `opens` vient avant `closes`, le même jour',
  ),
);

export const CrowdSchema = v.strictObject({
  schema: FileVersionSchema,
  pourquoi: TextSchema,
  /** Passants dessinés à la fois au plus (ADR 0026: 48). */
  cap: v.pipe(IntSchema, v.minValue(1), v.maxValue(CROWD_MAX_SHOWN)),
  zones: v.record(IdSchema, CrowdZoneSchema),
  /** Heures des terrasses de café; absent: celles des réglages. */
  terraces: v.exactOptional(CrowdTerracesSchema),
  /** Types de passants et leur allure; absent: un seul type (réglages de la simulation). */
  kinds: v.exactOptional(
    v.pipe(
      v.record(IdSchema, CrowdKindSchema),
      v.check((kinds) => Object.keys(kinds).length <= 8, 'types de passants: 8 au plus'),
    ),
  ),
  corridors: v.pipe(
    v.record(IdSchema, CrowdCorridorSchema),
    v.check(
      (corridors) => Object.keys(corridors).length <= CROWD_MAX_CORRIDORS,
      `couloirs: ${String(CROWD_MAX_CORRIDORS)} au plus`,
    ),
  ),
});
export type CrowdDef = v.InferOutput<typeof CrowdSchema>;
