/**
 * La règle de pose d'un meuble (champ `placement` de sa fiche, `meuble.ts`): comment il se pose
 * pour avoir du sens. Une fiche nomme sa famille (`donnees-src/pose/familles.json`: les valeurs par
 * défaut) et n'écrit que ses exceptions. Le contrôle de cohérence des intérieurs
 * (`outils/lieu/coherence.ts`) et l'Atelier s'en servent; le jeu ne la lit pas encore (le mode déco
 * pourra s'en servir: mêmes mots, mêmes côtés).
 *
 * Côtés: ceux du meuble, façade au sud en rotation 0. `front`: sa façade; `back`: son dos;
 * `left` et `right`: ceux de qui est assis dans le meuble, tourné vers la façade.
 *
 * Module sans autre import que Valibot: les outils Node l'importent tel quel.
 */
import * as v from 'valibot';

/**
 * L'appui: `back` dos au mur; `side` dos ou un flanc au mur; `against` un côté contre un mur ou
 * contre un meuble plein (le petit mobilier d'appoint); `centre` loin des murs; `free` n'importe
 * où; `wall` accroché au mur (ne prend pas le sol); `surface` posé sur le plateau d'un porteur;
 * `rug` à plat au sol, sous les meubles; `ceiling` pendu au plafond, sans mur (son emprise au sol,
 * `extent` sur `depth`, reste libre de meubles; le rendu accroche le haut du modèle au plafond).
 */
export const PLACEMENT_SUPPORTS = [
  'back',
  'side',
  'against',
  'centre',
  'free',
  'wall',
  'surface',
  'rug',
  'ceiling',
] as const;
export type PlacementSupport = (typeof PLACEMENT_SUPPORTS)[number];

export const PLACEMENT_SIDES = ['front', 'back', 'left', 'right'] as const;
export type PlacementSide = (typeof PLACEMENT_SIDES)[number];

const Metres = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(8));
const Name = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
const Names = v.pipe(v.array(Name), v.maxLength(12));
/** Une relation à d'autres meubles: leurs familles, et la distance bord à bord où elle vaut (m). */
const Relation = v.strictObject({ families: v.pipe(Names, v.minLength(1)), reach: Metres });

/** Les champs d'une règle de pose. Tous facultatifs: ce qui manque vient de la famille. */
export const PLACEMENT_FIELDS = {
  support: v.exactOptional(v.picklist(PLACEMENT_SUPPORTS)),
  /** Bande à garder libre le long d'un côté, sur toute sa largeur (m de profondeur). */
  clearance: v.exactOptional(
    v.strictObject({
      front: v.exactOptional(Metres),
      back: v.exactOptional(Metres),
      left: v.exactOptional(Metres),
      right: v.exactOptional(Metres),
    }),
  ),
  /**
   * Côtés d'où l'on s'en sert: l'un d'eux (ou chacun, avec `all`: un comptoir a son client et son
   * commerçant) doit s'atteindre à pied depuis une porte. `null`: on ne s'en sert pas.
   */
  use: v.exactOptional(
    v.nullable(
      v.strictObject({
        sides: v.pipe(v.array(v.picklist(PLACEMENT_SIDES)), v.minLength(1), v.maxLength(4)),
        all: v.exactOptional(v.boolean()),
      }),
    ),
  ),
  /** Ce vers quoi sa façade se tourne quand il en a un à portée (une chaise vers sa table). */
  faces: v.exactOptional(v.nullable(Relation)),
  /** Ce près de quoi il se pose (un chevet près d'un lit). */
  near: v.exactOptional(v.nullable(Relation)),
  /**
   * Emprise du plateau (m; `width` le long de la façade, `depth` du dos à la façade). `shift`:
   * décalage de son milieu vers la façade (négatif: vers le dos, pour un meuble dessiné contre
   * le mur). `inset`: à défaut de cotes, le retrait du plateau depuis le bord de l'emprise au
   * sol. Sa hauteur est le champ `top` de la fiche; sans `top`, rien ne se pose dessus.
   */
  tabletop: v.exactOptional(
    v.strictObject({
      width: v.exactOptional(Metres),
      depth: v.exactOptional(Metres),
      shift: v.exactOptional(v.pipe(v.number(), v.finite(), v.minValue(-4), v.maxValue(4))),
      inset: v.exactOptional(Metres),
    }),
  ),
  /**
   * Encombrement réel d'un objet posé sur un plateau, accroché au mur ou pendu au plafond (m):
   * `extent` sa largeur le long de sa façade, `depth` sa profondeur du dos à la façade (à défaut:
   * `extent`). Pendu au plafond, c'est l'emprise au sol qu'il garde libre.
   */
  extent: v.exactOptional(Metres),
  depth: v.exactOptional(Metres),
  /** Fonctions des pièces où il a du sens (`donnees-src/pose/fonctions.json`); vide: partout. */
  rooms: v.exactOptional(Names),
  /** Haut: il masque un mur, il ne se met pas devant une fenêtre. */
  tall: v.exactOptional(v.boolean()),
  /**
   * Flottant (nénuphars, bouée): posé sur une case d'eau, il est rendu à la surface de l'eau de
   * cette case, pas sur le fond; sur la terre, il se pose sur le sol comme les autres.
   */
  floats: v.exactOptional(v.boolean()),
  /** Exemplaires de ce meuble au plus dans une même pièce; `null`: autant qu'on veut. */
  max: v.exactOptional(v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(99)))),
} as const;

/** Les réglages de pose d'une famille ou les exceptions d'une fiche. */
export const PlacementFieldsSchema = v.strictObject(PLACEMENT_FIELDS);
export type PlacementFields = v.InferOutput<typeof PlacementFieldsSchema>;

/** Champ `placement` d'une fiche de meuble: sa famille, puis ses seules exceptions. */
export const PlacementSchema = v.strictObject({ family: Name, ...PLACEMENT_FIELDS });
export type PlacementDef = v.InferOutput<typeof PlacementSchema>;
