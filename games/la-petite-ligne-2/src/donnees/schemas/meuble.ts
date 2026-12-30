/**
 * `donnees/commun/meubles/<id>.json`: un meuble ou un élément interactif du décor (chaise, banc,
 * pompe, pommier, coffre). Ce qu'il fait tient dans ses briques. Les cartes le posent par son
 * identifiant; les joueurs posent ceux qui sont `placeable` (mode déco, jalon 2).
 */
import * as v from 'valibot';
import {
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { BrickSchema } from './briques';
import { DecoSchema } from './logement';
import { GestureFeedbackOverrideSchema } from './retour-geste';
import { ClockPaceSchema } from './horloge';
import { PlacementSchema } from './placement';

const Tint = v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/));

/** Robe d'une bête: chaque teinte du modèle à remplacer, et celle qui prend sa place. */
export const CoatSchema = v.record(Tint, Tint);
export type Coat = v.InferOutput<typeof CoatSchema>;

const Cells = v.pipe(IntSchema, v.minValue(1), v.maxValue(8));

export const PropSchema = v.pipe(
  v.strictObject({
    schema: FileVersionSchema,
    id: IdSchema,
    name: LabelSchema,
    /** Nœud du modèle 3D (`assets/`), ou d'une forme simple tant que le modèle n'est pas livré. */
    model: IdSchema,
    /** Emprise au sol en cases de 1 m, façade au sud (rotation 0). */
    size: v.strictObject({ w: Cells, h: Cells }),
    /** Bloque le passage sur son emprise. */
    solid: v.boolean(),
    /** Posable par les joueurs dans leur logement. */
    placeable: v.boolean(),
    /** Série de meubles assortis (réponse 57), `null`: aucune. */
    series: v.nullable(IdSchema),
    /** Pourquoi il existe, facultatif: l'objet attendu et son lien avec le lieu (brief de l'artiste). */
    pourquoi: v.exactOptional(TextSchema),
    /**
     * Hauteur de son plateau (m, depuis le sol): ce qu'on y pose (champ `on` d'un objet de carte)
     * se dessine à cette hauteur. Absent: rien ne se pose dessus.
     */
    top: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(3))),
    /** Marche de son cadran (`horloge.ts`); absent: une horloge suit l'heure du monde. */
    clock: v.exactOptional(ClockPaceSchema),
    /**
     * Passage ouvert sur le dehors (bouche de tunnel, porche, soupirail): la lumière du dehors, à sa
     * couleur de l'heure, entre au sol sur la largeur du passage et s'éteint à `reach` mètres;
     * `height`: hauteur du vide (m). Absent: rien n'entre.
     */
    daylight: v.exactOptional(
      v.strictObject({
        reach: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(8)),
        height: v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(6)),
      }),
    ),
    /**
     * Un être vivant (vache, chèvre, cheval): il ne s'efface jamais entre la caméra et un joueur.
     * Absent: un décor plus haut que les épaules s'efface.
     */
    neverFades: v.exactOptional(v.literal(true)),
    /** Sa robe, sur un modèle partagé entre plusieurs bêtes; absente: les teintes du modèle. */
    coat: v.exactOptional(CoatSchema),
    /** Ce qu'il sait faire, dans l'ordre de priorité de la touche d'action; une brique de chaque sorte au plus. */
    bricks: v.pipe(v.array(BrickSchema), v.maxLength(4)),
    /** Mode déco: couche, surface, dedans ou dehors, confort (`logement.ts`); absent: au sol, dedans, confort 1. */
    deco: v.exactOptional(DecoSchema),
    /**
     * Règle de pose (`placement.ts`): sa famille et ses exceptions (appui, dégagement, côté d'usage,
     * plateau). Lue par le contrôle de cohérence des intérieurs et l'Atelier, pas encore par le jeu.
     */
    placement: v.exactOptional(PlacementSchema),
    /** Retouche du retour de ses gestes (`retour-geste.ts`): réaction et particules propres au meuble. */
    feedback: v.exactOptional(GestureFeedbackOverrideSchema),
  }),
  // La robe, l'effacement et les gestes d'une bête se lisent sur les objets de la carte: posée par
  // un joueur, elle perdrait tout cela sans un mot.
  v.check(
    (prop) => !prop.placeable || (prop.neverFades === undefined && prop.coat === undefined),
    'une bête (neverFades, coat) ne se pose pas: écris "placeable": false',
  ),
);
export type PropDef = v.InferOutput<typeof PropSchema>;
