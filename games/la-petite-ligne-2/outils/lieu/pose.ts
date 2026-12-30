/**
 * Les données des règles de pose (outil C1 de l'Atelier) et leur lecture, sans accès aux fichiers:
 * familles de pose (`donnees-src/pose/familles.json`), fonctions des pièces (`fonctions.json`),
 * réglages des règles du contrôle (`regles.json`), et la règle de pose résolue d'une fiche de
 * meuble (valeurs par défaut, puis famille, puis exceptions de la fiche).
 *
 * Module pur (Valibot seul): il sert sous Node et dans une page.
 */
import * as v from 'valibot';
import type { Familles, FichePose } from '../../src/donnees/pose-regles.ts';
import type { PlacementFields } from '../../src/donnees/schemas/placement.ts';

const Texte = v.pipe(v.string(), v.minLength(1));
const Nom = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
const Metres = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(8));
const Version = v.literal(1);

// ---- familles.json, fiche d'un meuble et règle résolue: module partagé avec le jeu (mode déco)

export {
  FamillesSchema,
  lireFichePose,
  resoudrePose,
  type Familles,
  type FichePose,
  type PoseResolue,
} from '../../src/donnees/pose-regles.ts';

// ---- fonctions.json

/** Ce qu'une fonction attend d'une pièce: `nombre` meubles au moins, d'une de ces familles ou de ces fiches. */
const Attente = v.strictObject({
  dit: Texte,
  familles: v.exactOptional(v.array(Nom)),
  types: v.exactOptional(v.array(Nom)),
  nombre: v.exactOptional(v.pipe(v.number(), v.integer(), v.minValue(1))),
});

export const FonctionsSchema = v.strictObject({
  schema: Version,
  fonctions: v.record(Nom, v.strictObject({ nom: Texte, dit: Texte, attend: v.array(Attente) })),
});
export type Fonctions = v.InferOutput<typeof FonctionsSchema>;

// ---- regles.json

/** Les règles du contrôle de cohérence, dans l'ordre du relevé. */
export const REGLES = [
  'sans-regle',
  'hors-piece',
  'cloison',
  'chevauchement',
  'appui',
  'suspendu',
  'sur-plateau',
  'degagement',
  'degagement-encombre',
  'portes',
  'porte-encombree',
  'portes-reliees',
  'acces',
  'passage-etroit',
  'point',
  'recoin',
  'tourne',
  'tourne-loin',
  'face-au-mur',
  'regarde',
  'aupres',
  'fenetre',
  'piece-adaptee',
  'fonction',
  'doublon',
  'place-libre',
  'exception-inutile',
] as const;
export type Regle = (typeof REGLES)[number];

export const GRAVITES = ['erreur', 'alerte'] as const;
export type Gravite = (typeof GRAVITES)[number];

const ReglageRegle = v.strictObject({
  /** `false`: la règle est coupée. */
  active: v.boolean(),
  gravite: v.picklist(GRAVITES),
  /** Ce que la règle vérifie, en une phrase (reprise dans le relevé). */
  dit: Texte,
});

/** Une ouverture peinte: sa largeur au plus, et ce que ses piédroits prennent à sa travée (m). */
const Ouverture = { largeur: Metres, piedroits: Metres };
const Baie = v.strictObject({
  appui: Metres,
  ...Ouverture,
  porte: v.strictObject(Ouverture),
});

export const ReglesSchema = v.strictObject({
  schema: Version,
  grille: v.strictObject({
    /** Pas de la grille de marche (m). */
    pas: v.pipe(v.number(), v.minValue(0.1), v.maxValue(1)),
    /** Largeur de passage exigée: un pas d'adulte (m). */
    passage: Metres,
    /** Pas des positions proposées par le contrôle (m): les bords du meuble tombent dessus. */
    pose: v.pipe(v.number(), v.minValue(0.1), v.maxValue(1)),
    /** Au dehors, une proposition se cherche à cette distance du meuble au plus (m). */
    rayon: Metres,
  }),
  appui: v.strictObject({
    /** Écart admis entre le meuble et le mur (m). */
    tolerance: Metres,
    /** Part du côté qui doit toucher le mur (0 à 1). */
    couverture: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    /** Distance aux murs d'un meuble posé « au centre » (m). */
    ecart_centre: Metres,
    /** Appuis dont le défaut n'est qu'une alerte. */
    alertes: v.array(Texte),
  }),
  portes: v.strictObject({
    /** Profondeur à garder libre devant une porte ou un escalier, après sa case (m). */
    degagement: Metres,
    /** Une ouverture dans une cloison compte comme passage jusqu'à cette largeur (cases). */
    passage: v.pipe(v.number(), v.integer(), v.minValue(0)),
  }),
  /**
   * Portes des bâtiments, au dehors (`coherence-portes.ts`): la profondeur à garder libre est celle
   * de `portes.degagement`. Hors de `regles`, dont chaque règle se juge sur un intérieur ou une zone.
   */
  portes_dehors: ReglageRegle,
  /** Autres abords à garder libres au dehors (`coherence-abords.ts`), par règle. */
  abords_dehors: v.strictObject({
    /** Un objet moins haut est à fleur du sol: on marche dessus (m). */
    fleur: Metres,
    /** De chaque côté d'un passage piéton, la place d'une épaule (m). */
    marge: Metres,
    vitrine: ReglageRegle,
    /** Les devantures peintes des immeubles de ville. */
    devanture: v.strictObject({
      /** Pied de la vitre (m): celui que peint `paintShop` (`devantures-peintes.ts`). */
      appui: Metres,
      /** Porte d'immeuble peinte (`entryCell`, `facades-peintes.ts`): sa largeur au plus, et ce que
       * ses piédroits prennent à une travée plus étroite (m). */
      porte: Metres,
      piedroits: Metres,
      /** Familles de pose du mobilier d'un commerce, à sa place devant sa vitrine. */
      commerce: v.array(Nom),
      /** Grandes baies d'un édifice (`hallCell`, `portalCell`) et d'une gare (`stationArch`). */
      baies: v.strictObject({ edifice: Baie, gare: Baie }),
    }),
    debouche: ReglageRegle,
    'axe-de-chemin': ReglageRegle,
  }),
  points: v.strictObject({
    /**
     * Rôles dont le point se pose sur le meuble même, s'il a l'une de ces briques (un siège sur
     * une chaise): la chaîne en déduit la case d'où l'on y vient.
     */
    sur_meuble: v.record(Texte, v.array(Texte)),
  }),
  tourne: v.strictObject({
    /** Jusqu'où l'on cherche, devant un siège, la table dont il s'est éloigné (m). */
    loin: Metres,
  }),
  fenetres: v.strictObject({
    /** Un meuble haut à moins de cette distance du mur masque la fenêtre (m). */
    profondeur: Metres,
    /** Recouvrement toléré le long du mur (m). */
    marge: Metres,
    /** Largeur d'une fenêtre que l'intérieur déclare sans cote (m). */
    largeur: Metres,
  }),
  plateau: v.strictObject({
    /** Dépassement toléré d'un objet au bord du plateau (m). */
    tolerance: Metres,
    /** Deux objets posés sur le même plateau ne sont pas plus près que cela (m, de centre à centre). */
    ecart: Metres,
  }),
  hors_piece: v.strictObject({
    /** Appuis qui peuvent s'étendre sur deux pièces sans cloison entre elles (un tapis). */
    sauf: v.array(Texte),
  }),
  suspendu: v.strictObject({
    /** Hauteur du bas d'un objet pendu dont on se sert (une brique): à portée de main (m). */
    main: v.pipe(
      v.tuple([Metres, Metres]),
      v.check(([a, b]) => a <= b, 'main: [bas, haut]'),
    ),
  }),
  place_libre: v.strictObject({
    /** Cases libres au moins dans une pièce où le joueur pose ses meubles. */
    cases: v.pipe(v.number(), v.integer(), v.minValue(0)),
    /** Part de la pièce à garder libre (0 à 1). */
    part: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    /** Le meuble qu'on doit pouvoir poser pour chaque fonction que la pièce débloque (fiche). */
    gabarits: v.record(Texte, Nom),
  }),
  regles: v.strictObject(
    Object.fromEntries(REGLES.map((id) => [id, ReglageRegle])) as Record<
      Regle,
      typeof ReglageRegle
    >,
  ),
});
export type Regles = v.InferOutput<typeof ReglesSchema>;

/**
 * Les hauteurs que le plan ne dit pas, pour les objets pendus au plafond: celles du rendu (styles
 * des pièces, `src/rendu/lieu/reglages-pieces.ts`) et des modèles livrés (`decors.json`).
 */
export interface HauteursPose {
  /** Hauteur sous plafond de chaque style de pièce (m). */
  readonly plafonds: Readonly<Record<string, number>>;
  /** Style d'un intérieur qui n'en nomme pas (ou un inconnu). */
  readonly styleParDefaut: string;
  /** Longueur pendante du modèle de chaque fiche (m, de son haut à son bas); absente: pas de modèle livré. */
  readonly longueurs: ReadonlyMap<string, number>;
}

/** Tout ce dont le contrôle a besoin, hors du plan: fiches, familles, fonctions, réglages. */
export interface DonneesPose {
  readonly fiches: ReadonlyMap<string, FichePose>;
  readonly familles: Familles;
  readonly fonctions: Fonctions;
  readonly regles: Regles;
  /** Absentes: les hauteurs des objets pendus ne se contrôlent pas (le reste de la règle, si). */
  readonly hauteurs?: HauteursPose;
}

/** Fautes de cohérence entre les données de pose elles-mêmes (familles et fiches citées, gabarits). */
export function fautesDonneesPose(donnees: DonneesPose): string[] {
  const fautes: string[] = [];
  const familles = new Set(Object.keys(donnees.familles.familles));
  const citer = (ou: string, noms: readonly string[] | undefined): void => {
    for (const nom of noms ?? [])
      if (!familles.has(nom)) fautes.push(`${ou}: famille de pose inconnue « ${nom} »`);
  };
  const fonctions = new Set(Object.keys(donnees.fonctions.fonctions));
  const pieces = (ou: string, noms: readonly string[] | undefined): void => {
    for (const nom of noms ?? [])
      if (!fonctions.has(nom)) fautes.push(`${ou}: fonction de pièce inconnue « ${nom} »`);
  };
  const champs = (ou: string, p: PlacementFields): void => {
    citer(`${ou}, faces`, p.faces?.families);
    citer(`${ou}, near`, p.near?.families);
    pieces(`${ou}, rooms`, p.rooms);
  };
  champs('pose/familles.json: defaut', donnees.familles.defaut);
  for (const [nom, famille] of Object.entries(donnees.familles.familles))
    champs(`pose/familles.json: ${nom}`, famille.placement);
  for (const fiche of donnees.fiches.values()) {
    if (fiche.placement === undefined) continue;
    const ou = `donnees/commun/meubles/${fiche.id}.json: placement`;
    citer(ou, [fiche.placement.family]);
    champs(ou, fiche.placement);
  }
  for (const [nom, fonction] of Object.entries(donnees.fonctions.fonctions))
    for (const attente of fonction.attend) {
      citer(`pose/fonctions.json: ${nom} (${attente.dit})`, attente.familles);
      for (const type of attente.types ?? [])
        if (!donnees.fiches.has(type))
          fautes.push(`pose/fonctions.json: ${nom} (${attente.dit}): fiche inconnue « ${type} »`);
      if ((attente.familles ?? []).length + (attente.types ?? []).length === 0)
        fautes.push(`pose/fonctions.json: ${nom} (${attente.dit}): ni famille ni fiche attendue`);
    }
  for (const [fonction, type] of Object.entries(donnees.regles.place_libre.gabarits))
    if (!donnees.fiches.has(type))
      fautes.push(`pose/regles.json: place_libre.gabarits.${fonction}: fiche inconnue « ${type} »`);
  return fautes;
}
