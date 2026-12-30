/** `donnees/commun/objets/<id>.json`: tout ce qui tient dans une case (cahier 4.5). Un fichier par objet. */
import * as v from 'valibot';
import { ToolKindSchema } from './briques';
import { ToolWorkSchema } from './recolte';
import {
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  LabelSchema,
  PropIdSchema,
} from './communs';
import { FoodStaminaSchema } from './endurance';

export const ITEM_FAMILIES = [
  'food',
  'material',
  'crop',
  'catch',
  'treasure',
  'seed',
  'supply',
  'tool',
  'furniture',
  'clothing',
  'bag',
] as const;

const DirectionSchema = v.pipe(
  v.tuple([FiniteSchema, FiniteSchema, FiniteSchema]),
  v.check((d) => Math.hypot(d[0], d[1], d[2]) > 0.1, 'direction nulle'),
);

/**
 * Port d'un objet tenu hors de ses gestes (à l'arrêt, en marche): sans lui, le modèle reste dans
 * la prise du geste, qui ne vaut que pour frapper ou verser. Directions dans le repère du corps:
 * x vers l'extérieur (côté de la main qui tient), y vers le haut, z vers l'avant.
 */
export const HeldCarrySchema = v.pipe(
  v.strictObject({
    /** Où pointe l'axe du modèle côté pouce (+Y: la tête, la poignée, le bec de l'arrosoir). */
    thumb: DirectionSchema,
    /** Où pointe l'axe côté doigts (+Z: le tranchant, la face qui frappe, le corps de l'arrosoir). */
    fingers: DirectionSchema,
    /** Glissement du modèle le long de son axe côté pouce (m): 0,15 tient la hache par le bout du manche. */
    slide: v.pipe(FiniteSchema, v.minValue(-1), v.maxValue(1)),
    /** Part du balancement du bras suivie par l'objet: 1 il pend dans l'axe du bras, 0 il reste droit. */
    swing: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
  }),
  v.check(({ thumb: a, fingers: b }) => {
    const cross = Math.hypot(
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    );
    return cross > 0.1 * Math.hypot(...a) * Math.hypot(...b);
  }, 'carry: thumb et fingers ne doivent pas être parallèles'),
);
export type HeldCarry = v.InferOutput<typeof HeldCarrySchema>;

/** Un outil: celui de base ne s'use pas et travaille lentement (réponse 19). */
export const ToolSchema = v.strictObject({
  kind: ToolKindSchema,
  /** Usages avant d'être émoussé; 0: outil de base, inusable. */
  durability: v.pipe(IntSchema, v.minValue(0), v.maxValue(1000)),
  /** Durée d'un geste, en secondes, outil en état puis émoussé. */
  gestureSeconds: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(1.5)),
  bluntGestureSeconds: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(1.5)),
  /** Niveau, puissance par coup, amélioration et réparation (`recolte.ts`); absent: outil de base. */
  work: v.exactOptional(ToolWorkSchema),
  /** Portée du geste en m (le filet); absente: la portée commune (`temps.json`, `netReach`). */
  reach: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(4))),
  /** Émoussé: part des prises qui s'échappent (le filet troué: une sur deux). Absente: aucune. */
  bluntEscape: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1))),
});

/** Bonus exclusif d'un repas spécial pris à deux (cahier 4.4, R26): vocabulaire du moteur, pas un plat. */
export const MEAL_PERKS = [
  'extra_catch',
  'no_tool_wear',
  'better_prices',
  'night_rare_glow',
] as const;
export const MealPerkSchema = v.picklist(MEAL_PERKS);
export type MealPerk = (typeof MEAL_PERKS)[number];

export const ItemSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
  /** Modèle 3D (`assets-src/objets/gabarits.toml`); absent: vignette générique provisoire. */
  model: v.exactOptional(IdSchema),
  family: v.picklist(ITEM_FAMILIES),
  /** Pile maximale dans une case (1: ne s'empile pas). */
  stack: v.pipe(IntSchema, v.minValue(1), v.maxValue(99)),
  /**
   * Points de faim rendus en le mangeant, `null` s'il ne se mange pas. `stamina` (facultatif):
   * renfort d'endurance de la bouchée (`schemas/endurance.ts`).
   */
  food: v.nullable(
    v.strictObject({
      hunger: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(100)),
      stamina: v.exactOptional(FoodStaminaSchema),
    }),
  ),
  tool: v.nullable(ToolSchema),
  /**
   * Objet tenu (`assets-src/objets/en_main.toml`): dès qu'il est la case choisie de la barre, le
   * modèle `model` du manifeste `assets/commun/objets/en-main.json` paraît dans la main `hand`
   * (droite par défaut) de qui l'a en main, à l'arrêt, en marche et pendant les gestes. `clips`: les
   * gestes de l'objet; avec `fallback`, il est aussi montré pendant ces gestes par qui a les mains
   * vides (habitants, Atelier); un seul objet par geste. Moteur: `rendu/personnages/outils-en-main.ts`, sans cas par outil.
   */
  held: v.exactOptional(
    v.strictObject({
      model: IdSchema,
      clips: v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(8)),
      hand: v.exactOptional(v.picklist(['right', 'left'])),
      fallback: v.exactOptional(v.literal(true)),
      carry: v.exactOptional(HeldCarrySchema),
    }),
  ),
  /**
   * Savon (cahier 4.4): sur soi à la fin d'une toilette qui le prend (brique `relieve` à `soap`),
   * un exemplaire s'use et le bonus d'amitié du palier « Soigné » de l'hygiène vaut `bond` tant
   * que la jauge reste dans ce palier. Moteur: `simulation/besoins/parfum.ts`.
   */
  soap: v.exactOptional(
    v.strictObject({ bond: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(1.5)) }),
  ),
  /** Repas spécial (pile de 1): servi à table aux deux joueurs assis, il donne ce bonus. Absent: plat ordinaire. */
  meal: v.exactOptional(v.strictObject({ perk: MealPerkSchema })),
  /**
   * Sac (pile de 1, famille `bag`): l'équiper (intention `equip_bag`) donne le sac de `sacs.json`
   * de cet identifiant et rend le précédent. Il s'achète, se trouve au sol ou se reçoit comme
   * n'importe quel objet; l'effet `give_bag` des dialogues reste valable.
   */
  bag: v.exactOptional(IdSchema),
  /**
   * Objet d'histoire (règlement, lettre, lanterne): reçu et repris par les dialogues et les
   * étapes, il ne se vend pas et ne se jette pas (il peut se donner à l'autre ou se ranger).
   */
  story: v.exactOptional(v.literal(true)),
  /**
   * Instrument de musique (pile de 1, `tool: null`): en main à un endroit où jouer (brique
   * `perform`), il ouvre le cahier de fanfare. `timbre`: son nom dans la table des timbres
   * (`src/audio/musique/donnees/timbres.json`); `tier`: 0 de base (les trois premiers airs du
   * cahier), 1 amélioré (six), 2 fin (tous), cahier 4.5. `holds`: tenue d'accord, airs joués
   * avant qu'il ne se désaccorde (cahier 4.5: 20); 0: il ne se désaccorde jamais; absent: la
   * valeur des réglages (`MUSIC.tuning.holdAirs`). Moteur: `simulation/musique/accord.ts`.
   */
  instrument: v.exactOptional(
    v.strictObject({
      timbre: IdSchema,
      tier: v.picklist([0, 1, 2]),
      holds: v.exactOptional(v.pipe(IntSchema, v.minValue(0), v.maxValue(99))),
    }),
  ),
  /**
   * Diapason (pile de 1): avec lui dans les poches, ou tenu en main par l'autre joueur tout près,
   * on accorde soi-même son instrument depuis le cahier de fanfare. `midi`: la note de référence
   * qu'il donne (69: le la à 440 Hz).
   */
  tuner: v.exactOptional(
    v.strictObject({ midi: v.pipe(IntSchema, v.minValue(40), v.maxValue(96)) }),
  ),
  /**
   * Meuble (famille `furniture`): la fiche `commun/meubles/<id>.json` que cet objet
   * devient une fois rangé dans l'inventaire de la maison (dépôt à l'ouverture du mode déco, ou
   * « Ranger à la maison » depuis le sac). Fabriqué, acheté ou reçu comme tout objet.
   */
  prop: v.exactOptional(PropIdSchema),
});
export type ItemDef = v.InferOutput<typeof ItemSchema>;
