/**
 * Le plan d'un lieu en données (ADR 0024): les fichiers de `donnees-src/lieux/<lieu>/plan/`.
 * C'est la source; `plan.json`, `carte.json` et les intérieurs de `donnees/lieux/<lieu>/` en sont
 * fabriqués (`pnpm lieu <lieu>`). Ce qui se calcule (surfaces, distances, densité, lisières,
 * modèle d'un meuble typé) ne s'écrit pas ici. Objets stricts: une clé inconnue est une faute.
 * Unité: 1 m; x vers l'est, y vers le sud; un intérieur a son repère (0, 0 au coin nord-ouest).
 */
import * as v from 'valibot';
import { EtagesSchema, type Etages } from './etages.ts';

const Num = v.pipe(v.number(), v.finite());
const Int = v.pipe(v.number(), v.integer());
const Positif = v.pipe(v.number(), v.integer(), v.minValue(1));
const Pt = v.tuple([Num, Num]);
const Rect = v.tuple([Num, Num, Num, Num]);
const RectEntier = v.tuple([Int, Int, Int, Int]);
const Texte = v.pipe(v.string(), v.minLength(1));
/** Identifiant du plan (`quai_o`, `V2b`, `maison-rdc`): il ne change jamais, les sauvegardes le citent. */
const Id = v.pipe(
  v.string(),
  v.regex(
    /^[A-Za-z][A-Za-z0-9_-]{0,39}$/,
    'identifiant: une lettre puis des lettres sans accent, chiffres, « - » ou « _ » (40 au plus)',
  ),
);
/** Le « pourquoi » d'un élément: pourquoi il est là, dans ce sens, à cette taille (CLAUDE.md). */
const Pourquoi = v.pipe(
  v.string('le « pourquoi » est obligatoire'),
  v.check(
    (text) => text.trim().length >= 3,
    'le « pourquoi » est obligatoire: dis pourquoi cet élément est ici, dans ce sens',
  ),
);
/** Quart de tour: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
const Rotation = v.picklist([0, 1, 2, 3]);
/** Condition du jeu (`src/simulation/regles/conditions.ts`), recopiée telle quelle. */
const Condition = v.looseObject({ type: Texte });
/** Champs du jeu recopiés tels quels sur l'élément fabriqué (`when`, `group`, `opens`, `says`, `style`...). */
const Jeu = v.record(v.string(), v.unknown());

export const SCHEMA_PLAN = 1;
const Version = v.literal(SCHEMA_PLAN);

// ---- lieu.json

export const LieuSchema = v.strictObject({
  schema: Version,
  id: Id,
  nom: Texte,
  revision: Int,
  statut: Texte,
  echelle: Texte,
  taille: v.strictObject({ largeur: Positif, hauteur: Positif }),
  /** Vitesses du jeu (m/s) pour les temps de trajet des tableaux. */
  vitesses: v.objectWithRest({ marche: Num, course: Num }, Num),
  /** Hauteur de l'annexe des intérieurs, sous le dehors (m). */
  annexe: Positif,
  /**
   * Lampes de porte des maisons sans modèle livré, la nuit: absent, allumées. Un bâtiment fait
   * exception par sa `lampe_de_porte` (`dehors/batiments.json`).
   */
  lampes_de_porte: v.exactOptional(v.strictObject({ allumees: v.boolean(), pourquoi: Pourquoi })),
  /** Notes d'histoire du plan, recopiées telles quelles en tête du plan composé. */
  annotations: v.record(v.string(), v.unknown()),
  /** Les intérieurs du lieu, dans l'ordre où ils entrent dans le graphe (un fichier chacun). */
  interieurs: v.array(Id),
  outils: v.strictObject({
    /** Dossier des documents du plan (dessins, `plan.md`), depuis la racine du dépôt. */
    documents: v.nullable(Texte),
    /** Scripts de contrôle lancés après la fabrication (`python3 -I`), depuis la racine du dépôt. */
    controles: v.array(Texte),
    /** Script qui dessine le plan et remplit les tableaux de `plan.md` (`--dessins`). */
    dessins: v.nullable(Texte),
  }),
});

// ---- dehors/zones.json

const memePoint = (p: readonly [number, number], q: readonly [number, number]): boolean =>
  p[0] === q[0] && p[1] === q[1];

const ZoneSchema = v.pipe(
  v.strictObject({
    nom: Texte,
    acte: Int,
    couleur: Texte,
    poly: v.array(Pt),
    /** Raison d'un bout du contour, du sommet `de` au sommet `a` en suivant `poly`, s'il surprend. */
    contours: v.exactOptional(v.array(v.strictObject({ de: Pt, a: Pt, pourquoi: Pourquoi }))),
  }),
  v.check(
    ({ poly, contours = [] }) =>
      contours.every(
        ({ de, a }) =>
          !memePoint(de, a) && [de, a].every((bout) => poly.some((p) => memePoint(p, bout))),
      ),
    'contours: « de » et « a » sont deux sommets différents de « poly »',
  ),
);

export const ZonesSchema = v.strictObject({
  schema: Version,
  zones: v.record(Id, ZoneSchema),
  /**
   * Où la musique change sans que la zone de jeu change, posé par-dessus les zones; `nom`: celui que
   * lisent les règles de la musique (`riviere`). La première qui contient le joueur l'emporte.
   */
  musique: v.exactOptional(
    v.array(
      v.strictObject({ nom: Id, poly: v.pipe(v.array(Pt), v.minLength(3)), pourquoi: Pourquoi }),
    ),
  ),
  /** Habillage des lisières: ce qui se voit là où une zone s'arrête (jamais un mur nu). */
  bordures: v.strictObject({
    /** Les habillages possibles, chacun avec son pourquoi. */
    habillages: v.record(Texte, Pourquoi),
    defaut: Texte,
    /**
     * Habillages que la carte dessine en volumes (`grille`, `mur`, `cloture`): la lisière qui les
     * porte devient une nature `lisiere-<habillage>`. Absent: toute lisière est une haie (Aubrune).
     */
    rendus: v.exactOptional(v.array(Texte)),
    /** Habillage par paire « zone|voisin »; voisin: une zone, `hors` (décor) ou `bord` (bord de carte). */
    regle: v.record(Texte, Texte),
    /** Exceptions par position (milieu du tronçon strictement entre les bornes), dans l'ordre. */
    exceptions: v.array(
      v.strictObject({
        zone: Id,
        voisin: Texte,
        x_min: v.exactOptional(Num),
        x_max: v.exactOptional(Num),
        y_min: v.exactOptional(Num),
        y_max: v.exactOptional(Num),
        habillage: Texte,
        pourquoi: Pourquoi,
      }),
    ),
  }),
});

// ---- dehors/eau-et-rail.json

const Raccord = v.strictObject({
  type: Texte,
  id: v.exactOptional(Id),
  poi: v.exactOptional(Id),
});

export const EauRailSchema = v.strictObject({
  schema: Version,
  eaux: v.array(
    v.strictObject({
      id: Id,
      nom: Texte,
      largeur: Num,
      pts: v.array(Pt),
      source: Raccord,
      exutoire: Raccord,
      raison: Pourquoi,
    }),
  ),
  plans_eau: v.array(
    v.strictObject({
      id: Id,
      nom: Texte,
      cx: Num,
      cy: Num,
      rx: Num,
      ry: Num,
      alimente_par: Id,
      raison: Pourquoi,
    }),
  ),
  rails: v.array(
    v.strictObject({
      id: Id,
      nom: Texte,
      tunnel: v.exactOptional(v.boolean()),
      /** Voie noyée dans la chaussée (le tram en ville): rails à fleur du pavé, sans traverses. */
      noyee: v.exactOptional(v.boolean()),
      pts: v.array(Pt),
      raison: v.exactOptional(Pourquoi),
    }),
  ),
  /**
   * Franchissements (pont, gué, passage à niveau...). `tablier`: nature de sol des cases d'eau
   * qu'il couvre (une entrée de `GROUND_LOOKS` du rendu, `gue` pour des dalles affleurantes);
   * absent: `ouvrage`, un tablier de planches.
   */
  ouvrages: v.array(
    v.strictObject({
      id: Id,
      nature: Texte,
      tablier: v.exactOptional(Id),
      x: Num,
      y: Num,
      r: Num,
      raison: Pourquoi,
    }),
  ),
  /**
   * Voies en hauteur (rampe et viaduc du tram): chaque point porte l'altitude du rail au-dessus du
   * sol. Source du plan seulement: ni la carte ni le rendu ne les lisent encore. Leurs hauteurs
   * libres se contrôlent dans `voies-hautes.ts`.
   */
  voies_hautes: v.exactOptional(
    v.strictObject({
      /** Épaisseur du tablier, et sa demi-largeur autour du milieu des voies (m). */
      tablier: Num,
      demi_largeur: Num,
      voies: v.array(
        v.strictObject({
          id: Id,
          /** La voie noyée (`rails`) qu'elle prolonge. */
          suite_de: Id,
          nom: Texte,
          /** x, y, altitude du rail (m). */
          pts: v.pipe(v.array(v.tuple([Num, Num, Num])), v.minLength(2)),
          raison: Pourquoi,
        }),
      ),
      piles: v.array(
        v.strictObject({
          id: Id,
          x: Num,
          y: Num,
          /** Côté de la pile, et le quai qui la porte (x, y, largeur, profondeur). */
          cote: Num,
          quai: v.tuple([Num, Num, Num, Num]),
          raison: Pourquoi,
        }),
      ),
      arches: v.array(
        v.strictObject({
          id: Id,
          rect: v.tuple([Num, Num, Num, Num]),
          /** Hauteur de l'arche à la clé (m). */
          cle: Num,
          raison: Pourquoi,
        }),
      ),
    }),
  ),
});

// ---- dehors/chemins.json

export const CheminsSchema = v.strictObject({
  schema: Version,
  noeuds: v.record(
    Id,
    v.strictObject({
      x: Num,
      y: Num,
      zone: Id,
      impasse: v.exactOptional(Pourquoi),
      /**
       * Le nœud est sous terre, dans cet intérieur: le plan garde sa vraie place (distances), le
       * jeu prend celle du point du même nom dans la pièce. Rien ne se dessine ni ne se perce au dehors.
       */
      dans: v.exactOptional(Id),
    }),
  ),
  aretes: v.array(
    v.pipe(
      v.strictObject({
        a: Id,
        b: Id,
        classe: Texte,
        nom: v.nullable(Texte),
        verrou: v.nullable(Id),
        /** Largeur de la chaussée (m, 1 à 40); absente: celle de la classe (`PATH_WIDTH`). */
        largeur: v.exactOptional(v.pipe(Num, v.minValue(1), v.maxValue(40))),
        /** Trottoir de chaque côté de la chaussée (m, 0,5 à 6); absent: pas de trottoir. */
        trottoir: v.exactOptional(v.pipe(Num, v.minValue(0.5), v.maxValue(6))),
        /** `false`: l'arête se marche mais ne peint aucun sol; ce que les parcelles ont posé dessous reste (un trottoir devant une porte). */
        peint: v.exactOptional(v.boolean()),
      }),
      v.check(
        (e) => e.peint !== false || (e.largeur === undefined && e.trottoir === undefined),
        'une arête non peinte ("peint": false) n’a ni largeur ni trottoir: ce sont les parcelles de sols.json qui dessinent la rue',
      ),
    ),
  ),
  /**
   * Liaisons entre deux arrêts qu'aucun chemin à pied ne relie (le tram d'un quartier à l'autre).
   * Pas une arête: rien ne se dessine, personne n'y marche. Le contrôle d'accès repart de l'autre
   * bout quand l'un est atteint; `verrou`: fermée tant qu'il n'est pas levé.
   */
  liaisons: v.exactOptional(
    v.array(
      v.strictObject({
        id: Id,
        a: Id,
        b: Id,
        ligne: Texte,
        verrou: v.nullable(Id),
        pourquoi: Pourquoi,
      }),
    ),
  ),
  /** Verrous d'histoire: l'obstacle, ce qui le lève, l'objet posé et la phrase « pas encore ». */
  verrous: v.record(
    Id,
    v.strictObject({
      acte: Int,
      x: Num,
      y: Num,
      obstacle: Texte,
      sens: v.exactOptional(Texte),
      leve: Texte,
      objet: Texte,
      /**
       * Modèle du catalogue des décors montré fermé (ou nommé dans `modeles_attendus`). `null`:
       * l'obstacle est le sol lui-même (`sous`, obligatoire alors): le gué dessiné avec sa brèche,
       * qui se referme à la levée; aucun modèle ne se pose par-dessus.
       */
      modele: v.nullable(Id),
      /**
       * Modèle montré une fois levé (les restes: billes de saule, portail rabattu). Absent:
       * `<modele>-open`, s'il est au catalogue; `null`: rien ne reste.
       */
      modele_ouvert: v.exactOptional(v.nullable(Id)),
      /**
       * Présent (sa raison): levé, ce qui reste cache le joueur qui passe dessous ou derrière (un édicule, des
       * vantaux de planches), et s'efface alors devant lui. Une grille ou une perche, où l'on voit
       * à travers, restent pleines.
       */
      efface: v.exactOptional(Pourquoi),
      /**
       * L'obstacle vu de face (m): `largeur` en travers du passage, `profondeur` le long. C'est
       * aussi son emprise de collision fermé: on bute contre ce qu'on voit, pas plus large.
       */
      emprise: v.strictObject({
        largeur: v.pipe(Num, v.minValue(1), v.maxValue(16)),
        profondeur: v.pipe(Num, v.minValue(1), v.maxValue(16)),
      }),
      /**
       * `limite` (défaut): l'obstacle se pose là où chaque arête verrouillée passe d'un acte à
       * l'autre, adossé à la limite côté fermé. `plan`: centré sur `x`, `y` (l'obstacle est
       * l'ouvrage entier, un gué ou une passerelle); son emprise doit couvrir la limite.
       */
      pied: v.exactOptional(v.picklist(['limite', 'plan'])),
      /**
       * Nature du sol sous l'emprise, à la place du tablier d'un ouvrage (les dalles du gué, les
       * planches d'une passerelle): ce que le modèle montre ne se dessine pas deux fois.
       */
      sous: v.exactOptional(Id),
      /**
       * Pieds qui ne ressemblent pas aux autres (le portillon de la berge à côté du portail de la
       * cour): repérés par l'arête verrouillée où ils se posent, ils surchargent `modele`,
       * `modele_ouvert` et `emprise`. Un champ absent: celui du verrou.
       */
      pieds: v.exactOptional(
        v.array(
          v.strictObject({
            arete: v.tuple([Id, Id]),
            modele: v.exactOptional(Id),
            modele_ouvert: v.exactOptional(v.nullable(Id)),
            /** Sa raison de rester plein quand le verrou s'efface: un pied à son propre modèle ne s'efface pas. */
            plein: v.exactOptional(Pourquoi),
            emprise: v.exactOptional(
              v.strictObject({
                largeur: v.pipe(Num, v.minValue(1), v.maxValue(16)),
                profondeur: v.pipe(Num, v.minValue(1), v.maxValue(16)),
              }),
            ),
            /** Sa raison: une fois levé, les restes de ce pied s'effacent devant qui ils cachent. */
            efface: v.exactOptional(Pourquoi),
            raison: Pourquoi,
          }),
        ),
      ),
      pas_encore: Texte,
    }),
  ),
  /**
   * Liste d'attente: modèles de verrou commandés à l'artiste et pas encore au catalogue des
   * décors, chacun avec sa raison. Tant qu'il y est, le verrou montre une barrière de repli; un
   * modèle livré doit en sortir (la fabrication le refuse sinon). Vide quand tout est livré.
   */
  modeles_attendus: v.exactOptional(v.record(Id, Pourquoi)),
});

// ---- dehors/batiments.json

export const BatimentsSchema = v.strictObject({
  schema: Version,
  batiments: v.array(
    v.strictObject({
      id: Id,
      nom: Texte,
      /** Emprise: x, y, largeur, profondeur. */
      rect: Rect,
      /** La porte, sur un côté de l'emprise (`null`: une plateforme). */
      porte: v.nullable(Pt),
      /** Le nœud du graphe qui dessert la porte. */
      noeud: Id,
      qui: Texte,
      raison: Pourquoi,
      acte: Int,
      ancien: v.nullable(Texte),
      /** Ce que contient l'intérieur, en une phrase (`null`: pas d'intérieur prévu). */
      interieur: v.nullable(Texte),
      sur_rail: v.nullable(Id),
      /**
       * Gabarit du modèle: `base` vaut `fiche` quand le bâtiment a sa fiche
       * (`donnees/lieux/<lieu>/batiments/<id>.json`), sinon le nom d'un modèle à part. Largeur,
       * profondeur et porte se calculent de l'emprise. `immeuble` avec `niveaux` et `corniche`
       * (et, facultatifs, `toit` et `facades`): un immeuble de ville à façades peintes, contrôlé
       * par `immeubles.ts` (gabarit commenté: `donnees-src/_gabarits/immeuble.jsonc`).
       */
      gabarit: v.objectWithRest({ base: Texte }, v.unknown()),
      /**
       * États du modèle selon l'histoire (`etats` de sa fiche): le premier dont la condition
       * nommée (`conditions.json`) est vraie l'emporte, sinon le modèle de base.
       */
      etats: v.exactOptional(
        v.pipe(
          v.array(v.strictObject({ etat: Id, quand: Id, pourquoi: Pourquoi })),
          v.minLength(1),
          v.maxLength(4),
        ),
      ),
      /** Sa lampe de porte, quand elle n'est pas comme celles du lieu (`lampes_de_porte`). */
      lampe_de_porte: v.exactOptional(v.strictObject({ allumee: v.boolean(), pourquoi: Pourquoi })),
      /**
       * Fumée des conduits `fumee` de sa fiche: condition nommée (absente: toujours) et plage
       * d'heures en minutes depuis minuit (absente: toute la journée).
       */
      fumee: v.exactOptional(
        v.strictObject({
          quand: v.exactOptional(Id),
          heures: v.exactOptional(v.tuple([Int, Int])),
          pourquoi: Pourquoi,
        }),
      ),
    }),
  ),
});

// ---- dehors/sols.json

export const SolsSchema = v.strictObject({
  schema: Version,
  parcelles: v.array(
    v.strictObject({ nom: Texte, rect: Rect, couleur: Texte, nature: v.exactOptional(Texte) }),
  ),
  par_zone: v.record(Id, Texte),
  par_chemin: v.record(Texte, Texte),
  par_parcelle: v.record(Texte, Texte),
  /** Rectangles de sol particuliers, posés après les parcelles. */
  rects: v.array(v.strictObject({ sol: Texte, rect: Rect, pourquoi: Pourquoi })),
  /** Taches de sol au contour libre (herbe qui gagne une friche), posées après les rectangles. */
  taches: v.exactOptional(
    v.array(
      v.strictObject({
        sol: Texte,
        poly: v.pipe(v.array(v.tuple([v.number(), v.number()])), v.minLength(3)),
        pourquoi: Pourquoi,
      }),
    ),
  ),
});

// ---- dehors/reperes.json

export const ReperesSchema = v.strictObject({
  schema: Version,
  /** Repères visibles de loin. */
  reperes: v.array(
    v.strictObject({
      id: Id,
      nom: Texte,
      x: Num,
      y: Num,
      h: Num,
      nature: v.exactOptional(Texte),
      raison: Pourquoi,
    }),
  ),
  points_interet: v.array(
    v.strictObject({ id: Id, nom: Texte, type: Texte, noeud: Id, x: Num, y: Num, acte: Int }),
  ),
  /** Points nommés du dehors (postes et sièges des habitants). */
  points_nommes: v.array(
    v.strictObject({
      id: Id,
      x: Num,
      y: Num,
      role: Texte,
      qui: v.nullable(Texte),
      pourquoi: Pourquoi,
      acte: v.exactOptional(Int),
    }),
  ),
});

// ---- dehors/nature.json

/** Un arbre singulier du dehors. */
export const ArbreSchema = v.strictObject({
  id: Id,
  type: Id,
  x: Num,
  y: Num,
  pourquoi: Pourquoi,
});
export type Arbre = v.InferOutput<typeof ArbreSchema>;

export const NatureSchema = v.strictObject({
  schema: Version,
  vegetation: v.array(
    v.strictObject({
      zone: Id,
      densite: Num,
      essences: v.array(Texte),
      sous_etage: v.array(Texte),
      modeles: v.array(Texte),
      recul_chemins: Num,
      pourquoi: Pourquoi,
    }),
  ),
  /** Arbres singuliers (repères, arbres à abattre): un meuble du jeu chacun. */
  arbres: v.array(ArbreSchema),
  ressources: v.array(
    v.strictObject({
      id: Id,
      nature: Texte,
      eau: v.exactOptional(Id),
      x: v.exactOptional(Num),
      y: v.exactOptional(Num),
      rect: v.exactOptional(Rect),
      noeud: v.exactOptional(Id),
      acte: Int,
      saisons: v.exactOptional(v.array(Texte)),
      heures: v.exactOptional(Texte),
      pourquoi: Pourquoi,
      /** Fiche de ressource (`donnees/commun/ressources/<fiche>.json`) portée par l'objet posé. */
      fiche: v.exactOptional(Id),
    }),
  ),
  /** Type de meuble posé pour une nature de ressource (`fouille`: `point-de-fouille`). */
  type_ressource: v.record(Texte, Id),
  peche_lieu: v.array(
    v.strictObject({ id: Id, ressource: Id, ombres: Positif, table: v.record(Id, Positif) }),
  ),
});

// ---- dehors/conditions.json et dehors/mobilier.json

export const ConditionsSchema = v.strictObject({
  schema: Version,
  /** Conditions de présence nommées (une fête, une plage d'heures): un meuble les cite par `quand`. */
  conditions: v.record(Id, v.strictObject({ pourquoi: Pourquoi, when: v.array(Condition) })),
});

export const MeubleDehorsSchema = v.strictObject({
  id: Id,
  /** Type du jeu (`donnees/commun/meubles/<type>.json`), ou `null` pour un modèle encore à créer. */
  type: v.nullable(Id),
  /** Nom du modèle à créer; inutile quand le type existe (le modèle est celui de sa fiche). */
  modele: v.exactOptional(Texte),
  x: Num,
  y: Num,
  rotation: Rotation,
  on: v.exactOptional(Id),
  pourquoi: Pourquoi,
  /** Ce que le meuble regarde (un banc fait face à quelque chose): le contrôle le vérifie. */
  regarde: v.exactOptional(Pt),
  acte: Int,
  /** Vue de contrôle visuel à laquelle ce décor appartient. */
  vue: v.exactOptional(Texte),
  /** Condition de présence nommée (`conditions.json`); `when` pour une condition propre. */
  quand: v.exactOptional(Id),
  when: v.exactOptional(v.array(Condition)),
  /** Nom court de la fête dont c'est le décor (contrôles et tableau de `plan.md`). */
  fete: v.exactOptional(Texte),
  /**
   * Le commerce dont c'est la marchandise ou l'étalage (genre d'une devanture:
   * `src/rendu/lieu/devantures/<genre>.json`): devant sa vitrine il est à sa place, devant une autre
   * il gêne (règle `vitrine` de `pnpm coherence`). Hors du jeu: rien n'en est fabriqué.
   */
  commerce: v.exactOptional(Id),
  jeu: v.exactOptional(Jeu),
});
export type MeubleDehors = v.InferOutput<typeof MeubleDehorsSchema>;

export const MobilierSchema = v.strictObject({
  schema: Version,
  meubles: v.array(MeubleDehorsSchema),
});

// ---- histoire.json

const Etape = v.tuple([Id, Texte]);

export const HistoireSchema = v.strictObject({
  schema: Version,
  /** Sentiers de quête: les nœuds par où passe l'histoire (longueurs calculées). */
  quetes: v.array(
    v.strictObject({
      id: Id,
      acte: Int,
      titre: Texte,
      forme: Texte,
      etapes: v.pipe(v.array(Etape), v.minLength(1)),
      retour: v.array(Etape),
      guidage: Texte,
    }),
  ),
  points_cles: v.array(v.strictObject({ noeud: Id, nom: Texte })),
  /** Paires de points clés dont la distance figure au tableau des distances. */
  paires: v.array(v.tuple([Id, Id])),
  ordre_histoire: v.array(
    v.strictObject({
      acte: Int,
      etape: Texte,
      verrous: v.array(Id),
      zones: v.array(Id),
      effet: Texte,
    }),
  ),
  antichambres: v.record(Id, v.strictObject({ noeuds: v.array(Id), raison: Pourquoi })),
  manques: v.array(v.strictObject({ besoin: Texte, type_a_creer: Texte, en_attendant: Texte })),
});

// ---- interieurs/<id>.json

/** Une exception justifiée au contrôle de cohérence (`outils/lieu/coherence.ts`). */
export const ExceptionSchema = v.strictObject({
  /** Identifiant de la règle (`appui`, `degagement`, `fonction`...). */
  regle: Texte,
  /** Sujet du diagnostic accepté: identifiant du meuble ou du point, nom de la pièce. */
  sujet: Texte,
  raison: Pourquoi,
});
export type ExceptionCoherence = v.InferOutput<typeof ExceptionSchema>;

export const MeubleInterieurSchema = v.strictObject({
  id: Id,
  type: v.nullable(Id),
  modele: v.exactOptional(Texte),
  /** Centre du meuble, en mètres depuis le coin nord-ouest de la pièce. */
  x: Num,
  y: Num,
  rotation: Rotation,
  /** Porteur (un meuble de la même pièce): l'objet est posé sur son plateau. */
  on: v.exactOptional(Id),
  when: v.exactOptional(v.array(Condition)),
  pourquoi: Pourquoi,
  jeu: v.exactOptional(Jeu),
});
export type MeubleInterieur = v.InferOutput<typeof MeubleInterieurSchema>;

export const InterieurSchema = v.strictObject({
  schema: Version,
  id: Id,
  /** Le bâtiment du dehors auquel appartient ce niveau (`null`: aucun, un souterrain). */
  batiment: v.nullable(Id),
  nom: Texte,
  largeur: Positif,
  hauteur: Positif,
  /** 0: de plain-pied; 1: étage; -1: cave. */
  niveau: Int,
  /** Place de la pièce dans l'annexe du lieu (case du coin nord-ouest): elle ne bouge plus une fois jouée. */
  annexe: v.strictObject({ x: Int, y: Int }),
  /** Le pourquoi de la pièce: ce qu'elle est, comment elle s'organise. */
  note: Pourquoi,
  pieces: v.array(v.tuple([Texte, RectEntier])),
  /**
   * La fonction de chaque pièce, par son nom (`donnees-src/pose/fonctions.json`: cuisine, chambre,
   * boutique...): le contrôle de cohérence vérifie ce qu'elle attend. Hors du jeu: rien n'en est fabriqué.
   */
  fonctions: v.exactOptional(v.record(Texte, v.array(Id))),
  /**
   * Cloisons pleines: x, y, largeur, hauteur, en cases. Un cinquième terme `"massif"` en fait une
   * maçonnerie (conduit de cheminée, pile): dessinée en pierre sur toute sa case, montée jusqu'au
   * plafond quand elle touche un mur du fond, au lieu d'un mur de refend aminci et coupé bas.
   */
  cloisons: v.array(v.union([RectEntier, v.tuple([Int, Int, Int, Int, v.literal('massif')])])),
  meubles: v.array(MeubleInterieurSchema),
  points: v.array(v.strictObject({ id: Id, x: Num, y: Num, role: Texte, qui: v.nullable(Texte) })),
  /** Porte vers le dehors, côté intérieur, et le regard de qui entre (`null`: on arrive par un escalier). */
  porte: v.nullable(
    v.strictObject({
      x: Num,
      y: Num,
      regard: Rotation,
      /** Champs du jeu de la porte du dedans, puis de celle du dehors (`opens`, `says`). */
      jeu: v.exactOptional(Jeu),
      jeu_dehors: v.exactOptional(Jeu),
    }),
  ),
  escaliers: v.array(
    v.strictObject({
      x: Num,
      y: Num,
      vers: Id,
      regard: Rotation,
      jeu: v.exactOptional(Jeu),
    }),
  ),
  /**
   * Passages vers le dehors sans bâtiment (la bouche d'un tunnel, une tête d'escalier): la case de
   * la pièce et le regard de qui entre, la case du dehors et le regard de qui sort, le nœud des
   * chemins qui y mène. Gabarit: `donnees-src/_gabarits/plan/passage.jsonc`.
   */
  passages: v.exactOptional(
    v.array(
      v.strictObject({
        id: Id,
        x: Num,
        y: Num,
        regard: Rotation,
        dehors: v.strictObject({ x: Num, y: Num, regard: Rotation }),
        noeud: Id,
        /**
         * Verrou qui ferme ce passage dans les deux sens; il ferme aussi une arête du dehors, où se
         * dresse son obstacle. L'arête du plan vers la pièce porte le même.
         */
        verrou: v.exactOptional(Id),
        /** Phrase dite devant le passage fermé; absente: le « pas encore » du verrou. */
        refus: v.exactOptional(Texte),
        /** Meuble de la pièce montré à ce passage (brique `passage`); absent: la porte ordinaire. */
        objet: v.exactOptional(Id),
        /** Largeur du passage (m), des deux côtés; absente: celle des réglages du jeu. */
        largeur: v.exactOptional(v.pipe(Num, v.minValue(0.6), v.maxValue(5))),
        pourquoi: Pourquoi,
      }),
    ),
  ),
  /** Champs du jeu de la pièce (habillage du rendu: `style`, `rugs`, `windows`). */
  jeu: v.exactOptional(Jeu),
  /**
   * Diagnostics du contrôle de cohérence acceptés tels quels: la règle, son sujet (un meuble, une
   * pièce, un point) et la raison écrite. Hors du jeu: rien n'en est fabriqué.
   */
  exceptions: v.exactOptional(v.array(ExceptionSchema)),
});
export type Interieur = v.InferOutput<typeof InterieurSchema>;

// ---- Le plan entier

export interface PlanSource {
  readonly lieu: v.InferOutput<typeof LieuSchema>;
  readonly zones: v.InferOutput<typeof ZonesSchema>;
  readonly eauRail: v.InferOutput<typeof EauRailSchema>;
  readonly chemins: v.InferOutput<typeof CheminsSchema>;
  readonly batiments: v.InferOutput<typeof BatimentsSchema>;
  readonly sols: v.InferOutput<typeof SolsSchema>;
  readonly reperes: v.InferOutput<typeof ReperesSchema>;
  readonly nature: v.InferOutput<typeof NatureSchema>;
  readonly conditions: v.InferOutput<typeof ConditionsSchema>;
  readonly mobilier: v.InferOutput<typeof MobilierSchema>;
  readonly histoire: v.InferOutput<typeof HistoireSchema>;
  /** Relief en étages (ADR 0028); absent: le lieu est plat. */
  readonly etages?: Etages;
  /** Par identifiant, dans l'ordre de `lieu.interieurs`. */
  readonly interieurs: Readonly<Record<string, Interieur>>;
}

/** Fichier facultatif: les étages d'un lieu en pente. */
export const FICHIER_ETAGES = { chemin: 'dehors/etages.json', schema: EtagesSchema } as const;
/** Fichier facultatif: les incohérences voulues du dehors, lues par `pnpm coherence` seule. */
export const FICHIER_EXCEPTIONS = 'dehors/exceptions.json';

/** Les fichiers du dehors et de l'histoire: clé du plan, chemin dans le dossier, schéma. */
export const FICHIERS = {
  lieu: { chemin: 'lieu.json', schema: LieuSchema },
  zones: { chemin: 'dehors/zones.json', schema: ZonesSchema },
  eauRail: { chemin: 'dehors/eau-et-rail.json', schema: EauRailSchema },
  chemins: { chemin: 'dehors/chemins.json', schema: CheminsSchema },
  batiments: { chemin: 'dehors/batiments.json', schema: BatimentsSchema },
  sols: { chemin: 'dehors/sols.json', schema: SolsSchema },
  reperes: { chemin: 'dehors/reperes.json', schema: ReperesSchema },
  nature: { chemin: 'dehors/nature.json', schema: NatureSchema },
  conditions: { chemin: 'dehors/conditions.json', schema: ConditionsSchema },
  mobilier: { chemin: 'dehors/mobilier.json', schema: MobilierSchema },
  histoire: { chemin: 'histoire.json', schema: HistoireSchema },
} as const;
export type CleFichier = keyof typeof FICHIERS;

/** Identifiant du jeu d'un identifiant du plan (`quai_o` donne `quai-o`). */
export function idJeu(id: string): string {
  return id.replaceAll('_', '-').toLowerCase();
}

/** Chemin du fichier d'un intérieur dans le dossier du plan. */
export function cheminInterieur(id: string): string {
  return `interieurs/${id}.json`;
}

/** Longueur la plus grande d'un identifiant du jeu. */
export const ID_MAX = 40;

/** Les deux portes qu'un passage fabrique: dans la pièce (`iid`, identifiant du jeu), et dehors. */
export function nomsDuPassage(iid: string, passage: string): { ici: string; dehors: string } {
  const ici = `${iid}-${idJeu(passage)}`;
  return { ici, dehors: `passage-${ici}` };
}

/** Une faute du plan, dite en clair: le fichier, le champ, ce qui cloche. */
export class ErreurPlan extends Error {
  readonly fautes: readonly string[];
  constructor(fautes: readonly string[]) {
    super(`plan refusé:\n${fautes.map((faute) => `- ${faute}`).join('\n')}`);
    this.name = 'ErreurPlan';
    this.fautes = fautes;
  }
}

function decrire(issue: v.BaseIssue<unknown>): string {
  const path = v.getDotPath(issue);
  const key = path === null ? '' : (path.split('.').at(-1) ?? '');
  const where = path === null ? '' : `${path}: `;
  if (issue.received === 'undefined' && (key === 'pourquoi' || key === 'raison' || key === 'note'))
    return `${where}le « pourquoi » est obligatoire (champ « ${key} »)`;
  if (issue.received === 'undefined') return `${where}champ obligatoire manquant`;
  if (issue.type === 'strict_object') return `${where}champ inconnu`;
  return `${where}${issue.message}`;
}

/** Valide un fichier du plan et rend la donnée telle qu'elle a été lue (ordre des clés conservé). */
export function validerFichier<const TSchema extends v.GenericSchema>(
  schema: TSchema,
  data: unknown,
  chemin: string,
): v.InferOutput<TSchema> {
  const result = v.safeParse(schema, data);
  if (!result.success)
    throw new ErreurPlan(result.issues.map((issue) => `${chemin}: ${decrire(issue)}`));
  // Les schémas ne transforment rien: la donnée lue vaut la sortie, avec l'ordre des clés du fichier.
  return data;
}
