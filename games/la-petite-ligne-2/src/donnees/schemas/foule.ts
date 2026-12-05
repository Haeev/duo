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
export const CrowdCorridorSchema = v.strictObject({
  /** Zone de densité (`zones` de ce fichier). */
  zone: IdSchema,
  nodes: v.pipe(v.array(IdSchema), v.minLength(2), v.maxLength(32)),
  /** Largeur libre (m): 2,5 au moins, la place du pas de côté (ADR 0026, décision 5). */
  width: v.pipe(FiniteSchema, v.minValue(2.5), v.maxValue(30)),
  /** Passants présents à la fois dans un sens, à densité 1. */
  capacity: v.pipe(IntSchema, v.minValue(1), v.maxValue(40)),
  /** Sens parcourus: les deux (défaut), ou du premier nœud au dernier, ou l'inverse. */
  flows: v.exactOptional(v.picklist(['both', 'forward', 'backward'])),
  /** Raison d'être de chaque bout: d'où viennent et où vont les passants. */
  ends: v.strictObject({ from: TextSchema, to: TextSchema }),
  pourquoi: TextSchema,
});
export type CrowdCorridorDef = v.InferOutput<typeof CrowdCorridorSchema>;

export const CrowdSchema = v.strictObject({
  schema: FileVersionSchema,
  pourquoi: TextSchema,
  /** Passants dessinés à la fois au plus (ADR 0026: 48). */
  cap: v.pipe(IntSchema, v.minValue(1), v.maxValue(CROWD_MAX_SHOWN)),
  zones: v.record(IdSchema, CrowdZoneSchema),
  corridors: v.pipe(
    v.record(IdSchema, CrowdCorridorSchema),
    v.check(
      (corridors) => Object.keys(corridors).length <= CROWD_MAX_CORRIDORS,
      `couloirs: ${String(CROWD_MAX_CORRIDORS)} au plus`,
    ),
  ),
});
export type CrowdDef = v.InferOutput<typeof CrowdSchema>;
