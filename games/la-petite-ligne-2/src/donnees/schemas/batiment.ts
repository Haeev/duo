/**
 * `donnees/lieux/<lieu>/batiments/<id>.json`: la fiche d'un bâtiment, dont l'assembleur
 * (`assets-src/decors/batiments-aubrune/`) tire le modèle `assets/lieux/<lieu>/batiments/<id>.glb`.
 * L'identifiant est celui du bâtiment dans `buildings` de la carte du lieu. Le moteur lit le
 * manifeste `batiments.json` écrit à côté des modèles; de cette fiche, il ne lit que les niveaux
 * et l'`eclairage` (`rendu/lieu/eclairage.ts`). Les façades sont nommées dans le repère du monde
 * (le modèle se pose en rotation 0, au centre de l'emprise).
 */
import * as v from 'valibot';
import { ClockTimeSchema } from './horloge';
import { FileVersionSchema, FiniteSchema, IdSchema, IntSchema } from './communs';
import { FactKeySchema } from './regles';

export const BUILDING_SIDES = ['nord', 'est', 'sud', 'ouest'] as const;
const Side = v.picklist(BUILDING_SIDES);

/** Ouvertures qu'une façade peut porter; `porte` désigne la porte d'entrée de la fiche. */
export const BUILDING_OPENINGS = [
  'fenetre',
  'fenetre-etroite',
  'fenetre-close',
  'fenetre-nue',
  'fenetre-clouee',
  'petite-fenetre',
  'vitrail',
  'abat-sons',
  'porte',
  'porte-service',
  'vitrine',
  'vitrine-close',
  'grange',
  'cochere',
  'baie',
] as const;
const OpeningKind = v.picklist(BUILDING_OPENINGS);

const Fraction = v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1));
const Metres = v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(30));
const Cells = v.pipe(IntSchema, v.minValue(2), v.maxValue(40));
const Tint = v.pipe(v.string(), v.regex(/^[a-z][a-z_]{1,30}$/));

/** Une ouverture: son nom seul, ou avec sa place (0 à 1 depuis la gauche vue de dehors) et ses cotes. */
const Opening = v.union([
  OpeningKind,
  v.strictObject({
    type: OpeningKind,
    position: v.exactOptional(Fraction),
    largeur: v.exactOptional(Metres),
    hauteur: v.exactOptional(Metres),
    /** Hauteur du bas du tableau: l'ouverture sort alors du rang (baie de clocher). */
    bas: v.exactOptional(Metres),
    linteau: v.exactOptional(v.picklist(['bois', 'pierre'])),
    /** Pourquoi une ouverture placée n'est pas au milieu de sa travée (sinon l'assembleur refuse). */
    raison: v.exactOptional(v.pipe(v.string(), v.minLength(10), v.maxLength(200))),
  }),
]);
const Openings = v.pipe(v.array(Opening), v.maxLength(8));

const Facade = v.strictObject({
  rdc: v.exactOptional(Openings),
  etage: v.exactOptional(Openings),
  etage2: v.exactOptional(Openings),
  pignon: v.exactOptional(Openings),
});

const Roof = v.strictObject({
  forme: v.picklist(['deux-pans', 'croupe', 'appentis']),
  /** Pente en degrés. */
  pente: v.exactOptional(v.pipe(FiniteSchema, v.minValue(10), v.maxValue(70))),
  /** Sens du faîtage d'un toit à deux pans; absent: le long du grand côté. */
  faitage: v.exactOptional(v.picklist(['est-ouest', 'nord-sud'])),
  /** Côté bas d'un appentis. */
  basVers: v.exactOptional(Side),
  debord: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(1))),
  /** Toutes, aucune, ou les seules façades d'égout qui en ont (pas sous un égout qu'un appentis prolonge). */
  gouttieres: v.exactOptional(v.union([v.boolean(), v.array(Side)])),
});

const Colours = v.strictObject({
  murs: v.exactOptional(Tint),
  toit: v.exactOptional(Tint),
  volets: v.exactOptional(Tint),
  porte: v.exactOptional(Tint),
  menuiseries: v.exactOptional(Tint),
  enseigne: v.exactOptional(Tint),
});

export const BUILDING_OPTIONS = [
  'cheminee',
  'lucarne',
  'enseigne',
  'auvent',
  'pendule',
  'drapeau',
  'roue',
  'bassin',
  'croix',
  'escalier',
  'contrefort',
  'bucher',
] as const;

/** Une option: la pièce, puis où elle se pose et ses cotes (voir le gabarit commenté). */
const Option = v.strictObject({
  piece: v.picklist(BUILDING_OPTIONS),
  /** `fronton`: l'horloge (`pendule`) monte dans un fronton au-dessus de l'égout. */
  forme: v.exactOptional(v.picklist(['souche', 'four', 'potence', 'bandeau', 'fronton'])),
  facade: v.exactOptional(Side),
  position: v.exactOptional(Fraction),
  hauteur: v.exactOptional(Metres),
  largeur: v.exactOptional(Metres),
  profondeur: v.exactOptional(Metres),
  longueur: v.exactOptional(Metres),
  diametre: v.exactOptional(Metres),
  /** Horloge (`pendule`) arrêtée: l'heure du cadran, `h:mm`. Absente: une heure de jour tirée. */
  heure: v.exactOptional(ClockTimeSchema),
  /** Fait d'histoire qui remet en marche l'horloge arrêtée sur `heure`; absent: elle le reste. */
  repart: v.exactOptional(FactKeySchema),
  accroche: v.exactOptional(Metres),
  monte: v.exactOptional(Metres),
  sommet: v.exactOptional(Metres),
  ecart: v.exactOptional(FiniteSchema),
  enfonce: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2))),
  x: v.exactOptional(FiniteSchema),
  y: v.exactOptional(FiniteSchema),
  rotation: v.exactOptional(v.picklist([0, 90, 180, 270])),
  /**
   * Cheminée seulement: ce conduit est celui du foyer, il peut fumer. Son sommet va au manifeste;
   * quand il fume (fait de l'histoire, heures) se dit dans le plan du lieu (`fumee` du bâtiment).
   */
  fumee: v.exactOptional(v.boolean()),
});

/**
 * Un état du bâtiment (`etats`), variante que l'histoire choisit (plan du lieu, `etats` du
 * bâtiment): il habille autrement les mêmes baies (volets clos, devanture fermée) et retire des
 * options (enseigne déposée). Emprise, porte, collisions et pièces ne changent pas.
 */
const BuildingState = v.strictObject({
  pourquoi: v.pipe(v.string(), v.minLength(10), v.maxLength(200)),
  /** Par façade et par niveau, l'habillage de chaque baie de la fiche, dans le même ordre. */
  ouvertures: v.exactOptional(
    v.strictObject({
      nord: v.exactOptional(Facade),
      est: v.exactOptional(Facade),
      sud: v.exactOptional(Facade),
      ouest: v.exactOptional(Facade),
    }),
  ),
  /** Options retirées dans cet état. */
  sans: v.exactOptional(v.array(v.picklist(BUILDING_OPTIONS))),
  /** Aucune baie n'éclaire, ni dedans ni dehors (maison vide, lampe soufflée). */
  eteint: v.exactOptional(v.boolean()),
});

/** Ce qu'un corps de bâtiment décrit: le corps principal comme chaque annexe. */
const body = {
  /** Place du corps dans l'emprise (coin nord-ouest, en mètres); absent: toute l'emprise. */
  place: v.exactOptional(
    v.strictObject({
      x: v.pipe(FiniteSchema, v.minValue(0)),
      y: v.pipe(FiniteSchema, v.minValue(0)),
      largeur: Metres,
      profondeur: Metres,
    }),
  ),
  niveaux: v.pipe(IntSchema, v.minValue(1), v.maxValue(3)),
  /** Hauteur des murs sous l'égout; absente: 0,4 + 2,3 m par niveau. */
  hauteurMurs: v.exactOptional(v.pipe(FiniteSchema, v.minValue(2), v.maxValue(20))),
  /** Hauteur du plancher du premier étage (rez-de-chaussée d'atelier plus haut); absente: 2,3 m. */
  hauteurRdc: v.exactOptional(v.pipe(FiniteSchema, v.minValue(2.3), v.maxValue(5))),
  /** `poteaux`: corps ouvert, toit porté par des poteaux (lavoir, halle). */
  murs: v.exactOptional(v.picklist(['pleins', 'poteaux'])),
  finition: v.picklist(['crepi', 'pierre', 'bardage']),
  couleurs: v.exactOptional(Colours),
  toit: Roof,
  facades: v.exactOptional(
    v.strictObject({
      nord: v.exactOptional(Facade),
      est: v.exactOptional(Facade),
      sud: v.exactOptional(Facade),
      ouest: v.exactOptional(Facade),
    }),
  ),
  /** Façades sans mur (mitoyenneté entre deux corps). */
  sansMur: v.exactOptional(v.array(Side)),
  options: v.exactOptional(v.pipe(v.array(Option), v.maxLength(16))),
};

const Minute = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));

/**
 * Éclairage propre d'un bâtiment sans habitant ni commerce pour l'allumer (gare, église): des
 * plages d'heures où ses fenêtres sont éclairées de l'intérieur. Un commerce s'éclaire à ses
 * heures d'ouverture et une maison selon le planning de ses habitants, sans rien écrire ici.
 */
export const BuildingLightingSchema = v.pipe(
  v.array(
    v.strictObject({
      /** Plage en minutes depuis minuit (`de` inclus, `a` exclu; elle peut passer minuit). */
      de: Minute,
      a: Minute,
      /** Niveaux éclairés; absent: le rez-de-chaussée. */
      niveau: v.exactOptional(v.picklist(['rdc', 'etage', 'tout'])),
      /** Force de 0 à 1 (une veilleuse: 0,4); absente: 1. */
      force: v.exactOptional(Fraction),
      pourquoi: v.pipe(v.string(), v.minLength(10), v.maxLength(200)),
    }),
  ),
  v.maxLength(6),
);
export type BuildingLighting = v.InferOutput<typeof BuildingLightingSchema>;

/** Baies qu'allume une présence: celles du rez-de-chaussée, de l'étage, ou aucune (cave). */
export const LIT_LEVELS = ['rdc', 'etage', 'aucun'] as const;
/** Ce qu'allume une activité: un niveau de baies, ou le foyer au fond de la baie d'entrée. */
export const LIT_BY_ACTIVITY = ['rdc', 'etage', 'foyer'] as const;

/**
 * Qui allume quoi (rendu, `rendu/lieu/eclairage.ts`). Par défaut, un habitant éveillé allume les
 * baies du niveau de l'intérieur où il se tient (`level` de l'intérieur: rez-de-chaussée, étage,
 * cave sans baie); couché, sa chambre reste éclairée quelques minutes. On n'écrit ici que les
 * exceptions.
 */
export const BuildingLightsSchema = v.strictObject({
  /** Niveau de baies éclairé par une présence dans cet intérieur, à la place de son `level`. */
  interieurs: v.exactOptional(v.record(IdSchema, v.picklist(LIT_LEVELS))),
  /**
   * Une activité de planning qui allume ce bâtiment, où que l'habitant se tienne hors d'un autre
   * bâtiment (le meunier qui surveille depuis la cour), ou son foyer (`foyer`: le fond de la
   * baie d'entrée rougeoie; l'assembleur le construit en matériau `braise`).
   */
  activites: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({
          activite: IdSchema,
          allume: v.picklist(LIT_BY_ACTIVITY),
          pourquoi: v.pipe(v.string(), v.minLength(10), v.maxLength(200)),
        }),
      ),
      v.maxLength(8),
    ),
  ),
  /**
   * Flaque chaude que le foyer pose au sol devant sa baie (celle des `lueurs` à `foyer` du
   * manifeste) tant qu'on y travaille, et qui respire avec sa braise. Une flaque de lumière comme
   * celles des réverbères (aucune lumière de plus), allumée de jour comme de nuit.
   */
  flaque: v.exactOptional(
    v.strictObject({
      /** Rayon de la flaque (m). */
      rayon: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(6)),
      /**
       * Place du foyer de la lampe le long de la normale de la baie, depuis le nu du mur (m).
       * Négatif: dans la baie, derrière le nu; la façade autour ne s'éclaire pas alors (elle
       * tourne le dos à la lampe), seul le sol devant reçoit la flaque.
       */
      recul: v.pipe(FiniteSchema, v.minValue(-2), v.maxValue(3)),
      /** Hauteur du foyer de la lampe au-dessus du sol (m). */
      hauteur: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(4)),
      /** Force de la teinte ajoutée (1: celle d'un réverbère allumé). */
      force: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(2)),
      /** Teinte de la flaque, `#rrggbb` (couleur d'écran). */
      couleur: v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/)),
      pourquoi: v.pipe(v.string(), v.minLength(10), v.maxLength(200)),
    }),
  ),
});
export type BuildingLights = v.InferOutput<typeof BuildingLightsSchema>;
export type HearthPool = NonNullable<BuildingLights['flaque']>;

export const BuildingSheetSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  nom: v.pipe(v.string(), v.minLength(1), v.maxLength(60)),
  /** Le détail propre qui fait reconnaître le bâtiment de haut, et pourquoi il est ainsi. */
  detail: v.pipe(v.string(), v.minLength(1), v.maxLength(300)),
  /** Emprise au sol en cases de 1 m: largeur d'ouest en est, profondeur du nord au sud. */
  emprise: v.strictObject({ largeur: Cells, profondeur: Cells }),
  /** Budget de triangles; absent: 6 000. */
  budget: v.exactOptional(v.pipe(IntSchema, v.minValue(500), v.maxValue(15000))),
  /** La porte d'entrée, donnée sur l'emprise: façade, place de 0 à 1 depuis la gauche vue de dehors. */
  porte: v.exactOptional(
    v.strictObject({
      facade: Side,
      position: Fraction,
      modele: v.picklist(['pleine', 'vitree', 'grange', 'cochere', 'baie', 'ouverte']),
      largeur: v.exactOptional(Metres),
      hauteur: v.exactOptional(Metres),
    }),
  ),
  ...body,
  eclairage: v.exactOptional(BuildingLightingSchema),
  lumieres: v.exactOptional(BuildingLightsSchema),
  /** Variantes nommées du modèle (`<id>--<état>.glb`), choisies par le plan du lieu. */
  etats: v.exactOptional(v.record(IdSchema, BuildingState)),
  annexes: v.exactOptional(
    v.pipe(
      v.array(
        v.strictObject({ nom: v.pipe(v.string(), v.minLength(1), v.maxLength(40)), ...body }),
      ),
      v.maxLength(4),
    ),
  ),
});
export type BuildingSheet = v.InferOutput<typeof BuildingSheetSchema>;

/** Ouverture vitrée: milieu de l'appui sur le nu du mur (m depuis le centre de l'emprise), cotes, normale. */
const Glazing = v.object({
  x: FiniteSchema,
  appui: FiniteSchema,
  z: FiniteSchema,
  largeur: FiniteSchema,
  hauteur: FiniteSchema,
  nx: FiniteSchema,
  nz: FiniteSchema,
  /** Baie d'un foyer (forge): sa lueur dehors suit le foyer, pas les lampes du rez-de-chaussée. */
  foyer: v.optional(v.literal(true)),
});

/** Entrée du manifeste `assets/lieux/<lieu>/batiments/batiments.json`: ce que le rendu lit. */
export const BuildingManifestSchema = v.object({
  format: v.literal('duo-batiments/1'),
  lieu: IdSchema,
  materiaux: v.array(v.string()),
  batiments: v.record(
    IdSchema,
    v.object({
      fichier: v.string(),
      noeud: IdSchema,
      nom: v.string(),
      emprise: v.strictObject({ largeur: Cells, profondeur: Cells }),
      triangles: IntSchema,
      budget: IntSchema,
      octets: IntSchema,
      hauteur: FiniteSchema,
      /** Seuil de la porte, en mètres depuis le centre de l'emprise (x est, z sud). */
      porte: v.nullable(
        v.object({ facade: Side, position: Fraction, x: FiniteSchema, z: FiniteSchema }),
      ),
      /** Fenêtres du rez-de-chaussée: celles qui jettent leur lumière dehors la nuit. */
      fenetres: v.array(Glazing),
      /**
       * Autres ouvertures vitrées du rez-de-chaussée (devanture, porte à carreaux, vitrail):
       * éclairées, elles jettent aussi leur lumière dehors; les pièces n'en font pas des fenêtres.
       */
      lueurs: v.optional(v.array(Glazing)),
      /**
       * Variantes du modèle par état: ce qui diffère du modèle de base et les baies qui éclairent
       * (elles changent avec les volets). Un état ne livre que son habillage (`etats_legers.py`):
       * une surcouche `fichier` (absente quand il ne fait que retirer) et ses `retouches`.
       */
      etats: v.optional(
        v.record(
          IdSchema,
          v.object({
            fichier: v.nullable(v.string()),
            /**
             * Par matériau, `[début, fin, ajoutDébut, ajoutFin]` en triangles, dans l'ordre: les
             * triangles `début..fin` du modèle de base cèdent la place aux triangles
             * `ajoutDébut..ajoutFin` de la surcouche (même matériau).
             */
            retouches: v.optional(
              v.record(
                v.string(),
                v.array(
                  v.pipe(
                    v.tuple([IntSchema, IntSchema, IntSchema, IntSchema]),
                    v.check(([b0, b1, a0, a1]) => b0 >= 0 && b1 >= b0 && a0 >= 0 && a1 >= a0),
                  ),
                ),
              ),
            ),
            octets: v.optional(IntSchema),
            triangles: IntSchema,
            fenetres: v.array(Glazing),
            lueurs: v.optional(v.array(Glazing)),
            /** Rien n'éclaire dans cet état, même si la vie du bourg l'allumerait. */
            eteint: v.optional(v.boolean()),
          }),
        ),
      ),
      /** Sommets des conduits qui peuvent fumer (repère du bâtiment): où naît la fumée. */
      fumees: v.optional(v.array(v.object({ x: FiniteSchema, y: FiniteSchema, z: FiniteSchema }))),
    }),
  ),
});
export type BuildingManifest = v.InferOutput<typeof BuildingManifestSchema>;
