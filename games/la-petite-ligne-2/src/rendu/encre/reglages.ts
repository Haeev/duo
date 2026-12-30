/**
 * Réglages du rendu encré (ADR 0023): tout ce qui se règle sans toucher aux nuanceurs. Un seul
 * niveau de rendu pour le Mac et le PC: aucune de ces valeurs ne dépend de la machine. Les
 * ambiances (tons, encre, lampes, vignette) sont des données: `ambiances.json`.
 */
import { EDGE_SETTINGS } from '../lieu/reglages-lisieres';
import type { SurfaceKind } from '../lieu/reglages-tuiles';
import type { LayerName } from './couches';

/** Style du rendu: `encre` (défaut) ou l'ancien rendu en aplats, gardé le temps de la transition. */
export type RenderStyle = 'encre' | 'aplats';

/** Règle de conversion d'un modèle livré: une teinte (degrés) et une saturation donnent une couche. */
export interface LayerRule {
  /** Teinte de 0 à 360 (intervalle fermé; `from` > `to` passe par 360). */
  readonly hue: readonly [number, number];
  /** Saturation minimale (0 à 1) et clarté maximale (0 à 1) pour que la règle s'applique. */
  readonly minSaturation: number;
  readonly maxLightness: number;
  readonly layer: LayerName;
  /** Feuillage: l'ombre se dentelle, le dessous se noircit, le vent le fait frémir. */
  readonly leafy?: boolean;
}

export const INK_SETTINGS = {
  /** Style au démarrage; `?rendu=aplats` dans l'adresse du jeu, ou `RenderOptions.style`. */
  style: 'encre' as RenderStyle,

  /** Paramètre d'adresse qui force un style (recette, comparaison). */
  styleParam: 'rendu',

  /**
   * Caméra du style encré (règle du client): 50 degrés de plongée au zoom de jeu et au-delà, la
   * caméra s'abaisse en zoomant plus près (les visages se voient), zoom de jeu de 18 m de large.
   */
  camera: {
    minWidth: 6,
    maxWidth: 28,
    defaultWidth: 18,
    pitchFarDeg: 50,
    pitchNearDeg: 35,
    /** Largeur à partir de laquelle la plongée est entière (m). */
    pitchFullWidth: 18,
    /**
     * Petit lieu clos (ambiance `indoor` de son `lieu.json`, sol déclaré): à l'arrivée, la vue
     * se cadre pour que son plancher occupe cette part de la largeur de l'écran (`cadrage.ts`).
     */
    closedShare: 0.6,
  },

  /** Passe de contour: demi-épaisseur du trait en points d'écran à 768 points de haut. */
  outline: {
    radius: 1.55,
    referenceHeight: 768,
    /** Le trait épaissit en zoomant: facteur `zoomWidth / largeur de vue`, borné. */
    zoomWidth: 18,
    zoomRange: [0.75, 1.7] as const,
    /** Tremblé du trait, en part de son épaisseur. */
    wobble: 0.7,
    /** Épaisseur le long du trait, en part de `radius`: du plus fin au plus épais (bruit). */
    widthRange: [0.55, 1.45] as const,
    /** Saut de profondeur (m) qui trace un trait dans un même objet (un toit devant son mur). */
    leapMetres: 0.3,
    /**
     * Fenêtre de profondeur de l'image du contour (m), autour du point visé, à laquelle s'ajoute
     * deux fois la hauteur de la vue: tout ce qui se voit doit y tenir (un clocher devant, le fond
     * d'une rivière derrière). Plus elle est courte, plus la profondeur y est fine.
     */
    depthSpan: 96,
    /**
     * Masque du trait (ADR 0023, point 18): il écarte les points où rien ne change à portée de
     * prise. Prudent par construction, il ne retire aucun trait.
     * - `sameTolerance`: écart admis entre un point et la moyenne de ses voisins sur le nombre
     *   « morceau et normale » (un morceau différent l'écarte de 16 384 au moins, un cran de
     *   normale de 64; l'arrondi d'une moyenne, de 1 au plus).
     * - `creaseShare`: part du saut de profondeur qu'un pli du sol laisse voir au masque dans le
     *   pire cas (un quart), prise de moitié par sûreté. Le seuil du masque en découle.
     * - `minSteps`: sous ce seuil (en pas de profondeur), l'arrondi de la profondeur (deux pas
     *   au plus sur un écart au plan) ferait marquer des plans: le masque se retire et tout est
     *   cherché, comme avant (vue d'ensemble, dont la profondeur s'étend sur deux kilomètres).
     * - `steepShare`: part du saut de profondeur admise sur un plan vu presque de chant, où le
     *   tremblé du trait suffit à tracer.
     */
    mask: { sameTolerance: 3, creaseShare: 0.125, minSteps: 2.05, steepShare: 0.5 },
    /** Un rang de trait apparaît quand ce qu'il cerne dépasse `fadeFrom` points, plein à `fadeTo`. */
    fadeFrom: 12,
    fadeTo: 28,
    /** Taille représentative de chaque rang (m): de la maison au bouton de porte. */
    rankMetres: [4, 1.6, 0.6, 0.25, 0.14] as const,
    /**
     * Part d'encre des joints du dallage des rues (`PAVING_PIECE`): à mi-encre, plus clairs que
     * les contours des bâtiments (revue n° 2 du 2026-12-04, défaut N12). Un produit de plus par
     * prise, aucune lecture.
     */
    jointInk: 0.5,
  },

  /**
   * Détail selon le zoom, en points d'écran par mètre: nul sous `from`, plein à `to`. Trait peint
   * des textures, hachures et gravillons, plis des personnages.
   */
  detail: {
    painted: { from: 45, to: 85 },
    hatch: { from: 30, to: 70 },
    face: { from: 34, to: 80 },
  },

  /** Ombre du soleil: une carte de profondeur cadrée sur la vue, calée sur ses texels. */
  sunShadow: {
    size: 2048,
    /** Recul de la caméra d'ombre (m), plans de coupe, marge autour du cercle vu (m). */
    distance: 90,
    near: 10,
    far: 170,
    margin: 6,
    /** Rayon maximal couvert (m): au-delà (vue haute de contrôle), l'ombre s'arrête au cadre. */
    maxRadius: 34,
    /**
     * Volumes écartés de la passe (`StageSort`): ceux dont l'ombre ne peut tomber nulle part dans
     * le champ. On suit les rayons du soleil jusqu'à `cullFloor` (m, sous le fond de l'eau), et
     * jamais moins raide que `cullMinSine` (sinus de la hauteur du soleil): au ras de l'horizon,
     * la longueur est bornée par le cadre de la carte.
     */
    cullFloor: -0.7,
    cullMinSine: 0.05,
    /** Ce dont le vent peut écarter un sommet de sa boîte (m). */
    cullSway: 0.6,
    /**
     * Rayon (m) de la sphère d'un personnage autour de la racine de son squelette, pour l'écarter
     * des passes quand il est hors du champ (Three.js le dessine sinon toujours, partout dans le
     * lieu): tout le corps y tient, debout, assis ou couché.
     */
    characterRadius: 1.6,
  },

  /**
   * Pièce à fenêtres (ambiances `piece`): le soleil y suit l'heure, mais jamais plus haut que
   * `maxElevationDeg`, pour que la nappe de lumière d'une fenêtre entre dans la pièce même à midi.
   */
  roomSun: {
    maxElevationDeg: 40,
    /**
     * Part de la nappe des fenêtres gardée quand la lumière qui entre est celle de la lune (après
     * le coucher, `roomMoonShare` de `lumiere.ts`): 0 l'éteint. La lune basse de 20 h 30 posait au
     * sol de longues traînées bleues sans forme, lues comme des salissures (revue n° 3 du
     * 2026-12-04, défaut L5). Éteinte, la carte d'ombre du soleil n'est plus dessinée la nuit.
     */
    moonShare: 0,
  },

  /**
   * Flaque au sol d'une applique de pièce (`Lamp.soft`), en part du rayon de la flaque à la
   * hauteur du point: un cœur chaud plein jusqu'à `core[0]`, éteint à `core[1]`, puis un halo de
   * `haloShare` qui s'éteint entre `halo[0]` et `halo[1]`. Revue n° 3 du 2026-12-04 (point 4):
   * l'ancien dégradé sur tout le rayon se fondait d'une applique à l'autre, aucune flaque ne se
   * lisait. Le cœur d'une applique (rayon 3,2 m à 1,78 m) couvre 1,4 m autour de son pied: deux
   * appliques à 4,2 m l'une de l'autre gardent un creux entre leurs flaques.
   */
  roomPool: { core: [0.3, 0.6] as const, halo: [0.45, 1.15] as const, haloShare: 0.28 },

  /**
   * Lampe d'un modèle sans lumière déclarée mais dont un matériau est une braise (`ember` au
   * manifeste: four de la forge, marmite sur le feu): la gueule du feu, à `heightShare` de la
   * hauteur du modèle (au plus `maxHeight` m), `forward` de la demi-profondeur vers l'avant.
   */
  emberLamp: {
    heightShare: 0.25,
    maxHeight: 0.5,
    forward: 1,
    radius: 2.2,
    color: '#E2843A',
    gain: 0.9,
  },

  /** Ombre de la lampe la plus proche du joueur local: une seule carte en cône. */
  lampShadow: { size: 512, fovDeg: 130, near: 0.28 },

  /** Lampes et fenêtres retenues autour du point visé (les plus proches), et portée de recherche (m). */
  /** Fondu d'une lampe qui prend ou perd l'une des six places de lumière (s). */
  lampSwapSeconds: 0.35,
  lights: { reach: 26, lampRadius: 5.2, lampHeightShare: 0.86, windowReach: 3.4 },

  /**
   * Allumage du dehors, un seul réglage pour les lampes et les fenêtres, selon la force des
   * lampes de l'ambiance (0 le jour, 1 la nuit). Lampes: rien sous `from`; chaque lampe a son
   * rang (tiré de son identifiant) et s'allume entre `from + rang x spread` et `ramp` plus loin.
   * À la tombée du jour elles s'allument l'une après l'autre, à l'aube elles s'éteignent de même.
   * Fenêtres: leur lueur (et la lumière qu'elles posent dehors) ne commence que quand la
   * dernière lampe est pleinement allumée, et monte sur `windowRamp` (revue du 2026-11-11: une
   * rue aux fenêtres allumées sous un réverbère éteint). Avec l'ambiance livrée: lampes de 17 h 50
   * à 18 h 35, fenêtres de 18 h 35 à 18 h 55; le matin, fenêtres éteintes avant les lampes.
   * `vehicle`: la lampe d'une voiture éclairée (`light` d'un véhicule au manifeste) est au milieu
   * de la caisse, à 1,5 m du bord du quai; force et rayon multipliés pour que sa flaque sur le quai
   * vaille celle d'une lanterne de maison (revue du 2026-11-11: l'autorail éclairait moins).
   */
  lamps: {
    from: 0.3,
    spread: 0.2,
    ramp: 0.1,
    windowRamp: 0.1,
    vehicle: { gain: 1.8, radius: 1.25 },
  },

  /**
   * Bâtiments éclairés de l'intérieur (`lieu/eclairage.ts`): d'après les heures des commerces, les
   * plannings des habitants et l'`eclairage` des fiches de bâtiments, sans aucun bâtiment nommé.
   */
  buildingLights: {
    /** Durée de l'allumage ou de l'extinction d'un bâtiment (s). */
    fadeSeconds: 2.5,
    /**
     * Saut du temps du jeu (minutes) au-delà duquel l'éclairage prend son état d'un coup, sans
     * fondu: réveil, partie rechargée, moment imposé par l'Atelier.
     */
    snapMinutes: 20,
    /** Activités de planning où l'habitant dort (en plus d'une ligne tenue dans un lit). */
    asleep: ['dormir'] as readonly string[],
    /**
     * On ne s'endort pas en passant la porte: la chambre reste éclairée entre `bedtime[0]` et
     * `bedtime[1]` minutes après l'heure du coucher (durée tirée de l'identifiant de l'habitant).
     */
    bedtime: [15, 50] as const,
    /** Un habitant à moins de `doorReach` mètres d'une porte est chez celui dont c'est la porte. */
    doorReach: 3,
    /** Une lampe à moins de `attachReach` mètres d'une façade est portée par ce bâtiment. */
    attachReach: 0.35,
    /** Hauteur où commence l'étage d'un bâtiment à plusieurs niveaux (m au-dessus de son pied). */
    upperFrom: 2.7,
    /**
     * Foyer couvert (revue n° 5, N7): un bâtiment dont la fiche allume un foyer (`lumieres.activites`)
     * garde ses braises sous la cendre quand personne n'y travaille, la nuit comme à la pause; sa
     * part ne descend pas sous `hearthBanked`. Une seule horloge pour la baie vue de la rue et pour
     * le foyer vu de l'intérieur (`hearthGoal`, `roomHearth`). Un bâtiment éteint (état `eteint`)
     * n'a plus de feu du tout.
     */
    hearthBanked: 0.2,
  },

  /**
   * Lampes des modèles livrés sans lumière déclarée au manifeste (`light`), par famille: hauteur
   * du foyer en part de la hauteur du modèle, rayon de la flaque (m). Une famille absente
   * n'éclaire pas. Un modèle de la chaîne des décors déclare sa lumière lui-même (`lumiere` de
   * son entrée, voir le README): rien à ajouter ici.
   */
  lampFamilies: {
    reverbere: { heightShare: 0.86, radius: 5.2, shadow: true },
    lampe: { heightShare: 0.82, radius: 3.6, shadow: true },
    applique: { heightShare: 0.92, radius: 3.4, shadow: false },
  } as Readonly<Record<string, { heightShare: number; radius: number; shadow: boolean }>>,

  /** Sol: couche de traits par surface entendue, et sols « durs » dont le bord reste droit. */
  ground: {
    /** Terre battue au-delà d'une carte bordée d'un dallage (le chantier derrière la palissade). */
    beyond: '#c9b48c',
    /**
     * Ornières de cette terre: paires de traces le long du bord, à ces distances (m), écartées de
     * `gauge`, larges de `width`, qui serpentent de `sway`. Du calcul, aucune lecture de texture.
     */
    ruts: { at: [3.4, 8.6], gauge: 1.5, width: 0.17, sway: 0.7, shade: 0.74 },
    layers: {
      herbe: 'grass',
      terre: 'dirt',
      pave: 'slab',
      gravier: 'ballast',
      bois: 'wood',
      sable: 'dirt',
      eau: 'plain',
      tapis: 'plain',
    } as Readonly<Record<SurfaceKind, LayerName>>,
    /**
     * Surfaces au motif serré: leur couche de traits est lue `fineScale` fois plus petite (une
     * dalle de quai fait 0,6 à 0,9 m, pas 2 m).
     */
    fine: ['pave'] as readonly SurfaceKind[],
    fineScale: 2.3,
    /** Surfaces posées par l'homme: leur bord n'ondule pas. */
    hard: ['pave', 'bois', 'tapis'] as readonly SurfaceKind[],
    /** La table (sol hors des tuiles, plancher des pièces) passe juste sous le sol des tuiles (m). */
    tableDrop: 0.012,
    /**
     * Tremblé du bord entre deux natures de sol (m, écart maximal): le trait d'encre n'est pas
     * tiré à la règle. La forme de la frontière vient des limites adoucies (`lisieres.ts`), dont
     * `EDGE_SETTINGS.ragged` réserve cet écart.
     */
    warp: EDGE_SETTINGS.ragged,
    /** Sol d'un lieu sans terrain (lieux d'essai): un pré. */
    fallback: { color: '#A3B659', layer: 'grass' as LayerName },
    /** Écart des trois tons de l'herbe autour de sa teinte (clair, sombre). */
    grassTones: [1.09, 0.87] as const,
    /**
     * Sol en relief: poids de la pente vraie dans le choix du ton (clair vers le soleil, sombre à
     * l'opposé). À 2,5, une pente de 5 % suffit à changer de ton: un talus de chemin se lit.
     */
    slopeTone: 2.5,
    /**
     * Hachures courtes du sol à l'ombre (revue du 2026-11-11: « le sol reste en aplats »): une
     * touffe de deux ou trois traits dans `share` des cases d'une grille de `cell` m ancrée au
     * monde; longueur d'un trait et écart entre deux (m), force de l'encre (0 à 1). Calcul dans
     * le nuanceur, sans texture ni passe. Rien dedans, ni sur un sol au soleil.
     */
    ticks: { cell: 1.1, share: 0.45, length: 0.42, gap: 0.075, strength: 0.85 },
    /**
     * Fond des joints d'un dallage à l'ombre: part relevée vers le demi-ton (0: noir comme le
     * reste de l'ombre). Les joints restaient presque noirs et mangeaient les hachures courtes.
     */
    jointLift: 0.6,
  },

  /**
   * Eau: tons des plages et vitesse de leur glissement (lent: une rivière de plaine); frange
   * plus claire le long des berges (`shore`: largeurs en mètres de la frange vive et du haut-fond,
   * `shallow`: ton du haut-fond, `rim`: teinte de l'eau claire, `rimShare`: sa part dans la frange).
   */
  water: {
    light: 1.14,
    dark: 0.84,
    speed: 0.22,
    shore: [0.3, 0.95] as const,
    shallow: 1.13,
    rim: '#b5dcd9',
    rimShare: 0.5,
  },

  /** Personnages: teintes poussées (1: inchangées) pour qu'ils se lisent de haut. */
  character: { saturation: 1.18, gain: 1.06 },

  /**
   * Conversion automatique des modèles livrés: la couche de traits d'un morceau se tire de sa
   * teinte moyenne (première règle qui convient, sinon `fallback`). Un nouvel objet en profite
   * sans une ligne de code.
   */
  models: {
    rules: [
      { hue: [70, 170], minSaturation: 0.18, maxLightness: 0.75, layer: 'leaf', leafy: true },
      { hue: [10, 50], minSaturation: 0.16, maxLightness: 0.62, layer: 'grain' },
      { hue: [0, 360], minSaturation: 0, maxLightness: 1, layer: 'face' },
    ] as readonly LayerRule[],
    fallback: 'plain' as LayerName,
    /** Écart en dessous duquel deux sommets sont le même point (m): les morceaux se comptent ainsi. */
    weld: 0.001,
    /** Au-delà de ce nombre de morceaux, les plus petits partagent un numéro (63 au plus). */
    maxParts: 62,
    /**
     * Vitres des modèles livrés: dans les familles listées, un morceau bleu (verre sombre ou son
     * reflet peint) devient une vitre qui suit l'heure (ciel pâle le jour, reflets des lampes
     * la nuit). Le wagon n'avait que des vitres de nuit, même au matin (revue du 2026-11-11).
     */
    glass: {
      families: ['paroi-voiture', 'porte-voiture'] as readonly string[],
      rule: {
        hue: [195, 250],
        minSaturation: 0.2,
        maxLightness: 0.75,
        layer: 'plain',
      } as LayerRule,
      /**
       * Dans ces familles, un morceau vert n'est pas du feuillage (la caisse verte du wagon
       * frémissait au vent et dentelait son ombre): il prend cette règle, un panneau de bois peint.
       */
      body: { hue: [0, 360], minSaturation: 0, maxLightness: 1, layer: 'grain' } as LayerRule,
    },
  },

  /**
   * Bâtiments livrés: couche de traits d'après le NOM du matériau du modèle (la teinte reste
   * celle des sommets). `window`: vitre (reflet du ciel le jour, lueur la nuit).
   */
  materials: {
    pierre: { layer: 'face' },
    moellon: { layer: 'slab' },
    crepi: { layer: 'wall' },
    tuile: { layer: 'roof' },
    bois: { layer: 'grain' },
    bardage: { layer: 'wood' },
    volet: { layer: 'grain' },
    vitre: { layer: 'plain', window: true },
    metal: { layer: 'plain' },
    /** Fond d'une baie de foyer (forge): il rougeoie quand on y travaille. */
    braise: { layer: 'plain', ember: true },
  } as Readonly<Record<string, { layer: LayerName; window?: boolean; ember?: boolean }>>,

  /**
   * Houppier effacé devant le joueur (`occlusion` des réglages du rendu): part de sa couleur
   * gardée (`saturation`, 0: gris), part de la demi-teinte de l'ambiance qui le remplace
   * (`lift`), et part de l'opacité d'effacement gardée (`opacity`: ses touffes se superposent).
   * Un voile léger se lit comme « un arbre est là », pas comme une ombre verte sur le sol.
   */
  fadedLeaves: { saturation: 0.2, lift: 0.4, opacity: 0.5 },

  /** Particules de l'air (un appel instancié): nombre et emprise autour du point visé (m). */
  motes: { count: 90, span: 26 },

  /**
   * Saisons et météo sur les surfaces (les teintes et la neige de chaque saison sont des données:
   * `surfaces` des fiches et `weather` d'`ambiances.json`). Ici, ce qui ne change pas d'une
   * saison à l'autre:
   * - `snowByLayer`: part de la neige qui tient selon la couche du sol (absente: 1). Un sol posé
   *   par l'homme est piétiné; un plancher de bois et l'eau n'en prennent pas.
   * - `snowSpread`: étalement du seuil de neige sur le bruit du sol (écart type du bruit lu
   *   d'environ 0,08: 0,25 fait d'une part de 0,35 environ un tiers du sol en plaques).
   * - `roofUp`, `leafUp`: pente (composante haute de la normale) où la neige commence à tenir
   *   sur un toit et sur une touffe, et où elle est pleine; `capGain`: force sur ces volumes.
   * - `pavedShare`: part de la neige sur le dessus des pavés et dalles du sol (piétinés); leurs
   *   joints la prennent entière; `pavedPatch`: mailles par mètre des plaques de neige d'un
   *   dallage (0,45: des plaques de 2 m environ).
   * - `pavedFine`: mailles par mètre du second bruit qui déchire le bord des plaques (il coupe
   *   les pierres en travers: plus de damier pierre par pierre); `pavedFineShare`: son poids.
   * - `soilPatch`: mailles par mètre des plaques de neige sur la terre d'un meuble (planche de
   *   jardin), au grain de celles du sol; sa part est celle de la même couche du sol
   *   (`snowByLayer`); `soilSpread` donne à ces plaques l'écart du bruit du sol, donc la même part
   *   blanchie qu'au pré voisin.
   * - `shoreTop`: hauteur (m, le pré est à 0) sous laquelle une berge reste sans neige, au bord de
   *   l'eau; la terre nue d'un coteau, peinte comme elle mais plus haute, la prend.
   * - `jointLead`: avance de la neige dans les joints d'un dallage et sur les bordures (elle s'y
   *   loge avant de couvrir les pierres).
   * - `stoneSplit`: poids du tirage pierre par pierre, et `stoneFrom`: parts de neige entre
   *   lesquelles il apparaît (plaques franches sous forte neige seulement).
   * - `wetShade`: clarté d'un sol détrempé (sol mouillé 1); `wetUp`: pente (composante haute de
   *   la normale) d'une face de pierre ou de dalle qui fonce sous la pluie.
   */
  seasons: {
    snowByLayer: { slab: 0.75, dirt: 0.9, ballast: 0.9, wood: 0, plain: 0 } as Readonly<
      Partial<Record<LayerName, number>>
    >,
    snowSpread: 0.25,
    roofUp: [0.35, 0.6] as const,
    leafUp: [0.35, 0.7] as const,
    capGain: 1.3,
    pavedShare: 0.8,
    pavedPatch: 0.45,
    pavedFine: 2.3,
    pavedFineShare: 0.35,
    soilPatch: 3.2,
    soilSpread: 0.366,
    shoreTop: -0.1,
    jointLead: 0.3,
    stoneSplit: 0.14,
    stoneFrom: [0.8, 1] as const,
    wetShade: 0.74,
    wetUp: 0.7,
  },

  /**
   * Carte d'abri (`abri.ts`): hauteur du dessus de ce qui est bâti, vue d'en haut, autour du
   * point visé. Elle dit où la neige ne tient pas et où la pluie ne tombe pas (sous un auvent,
   * un toit, un banc). Dessinée seulement quand il y a de la neige au sol, un sol mouillé ou
   * quelque chose qui tombe, et seulement quand le point visé s'éloigne de `moveShare` fois son
   * rayon ou que les tuiles du lieu changent: presque jamais. `size`: côté (points); `margin`:
   * marge au-delà du rayon de vue (m); `maxRadius`: rayon au plus (m); `depth`: hauteur de la
   * boîte vue (m, de `below` sous le point visé à `depth - below` au-dessus); `cover`: hauteur
   * (m) au-dessus d'un point à partir de laquelle il est abrité, et `coverRamp` la marge du fondu.
   */
  shelter: {
    size: 512,
    margin: 8,
    maxRadius: 48,
    depth: 60,
    below: 20,
    cover: 0.35,
    coverRamp: 0.25,
    moveShare: 0.3,
  },

  /**
   * Précipitations (`precipitations` d'`ambiances.json`): elles se coupent dans une pièce (part
   * du dedans) et selon l'option graphique des effets (`GRAPHICS_RENDER_SETTINGS.precipitation`).
   * `maxCount`: taille du tampon d'instances, la plus grande précipitation possible; `below`:
   * le pied du volume passe sous le sol du point visé de tant de mètres (un creux voisin);
   * `flakeRim`: ton du bord d'un flocon (part de sa couleur), qui le détache de la neige au sol,
   * et `flakeRimFrom`: où commence ce bord (0: centre, 1: pointe du losange); `flakeSizes`:
   * écart de taille d'un flocon à l'autre (facteurs mini et maxi); `splashSize`: demi-largeur
   * d'un impact de pluie au sol (m, à plat), `splashGrow`: sa croissance pendant sa durée.
   */
  precipitation: {
    maxCount: 1500,
    below: 1.5,
    flakeRim: 0.42,
    flakeRimFrom: 0.42,
    flakeSizes: [0.75, 1.3] as const,
    splashSize: 0.07,
    splashGrow: 1.8,
  },

  /**
   * Souffle: quand le rendu est saturé (rendu logiciel des tests et du banc: plus de
   * `slowMs` entre deux images), on saute autant d'images que de `slowMs` perdus (`maxSkip` au plus). Les appels WebGL en
   * attente bloquent le fil principal; sans ces images sautées, minuteries et réseau n'ont plus
   * la main et le jeu passe pour bloqué. Jamais atteint sur une vraie carte graphique.
   */
  breath: { slowMs: 250, maxSkip: 12 },

  /**
   * Lieu clos qui déclare son ambiance (`ambience` de `lieu.json`): part de la teinte de ses
   * lampes ajoutée dans leur flaque, et force plancher de ses lampes (elles restent allumées).
   */
  placeLamps: { gain: 0.78, minimum: 0.9 },

  /**
   * Étalonnage commun à toutes les ambiances: facteurs sur leur saturation et leur contraste.
   * 1 et 1: rien de plus que les ambiances validées. Une hausse légère (proposée: 1,08 et 1,04,
   * voir `essai-encre.md`, « Couleurs d'un écran à l'autre ») se décide avec le directeur
   * artistique: elle vaut pour les deux machines.
   */
  grade: { saturation: 1, contrast: 1 },

  /** Durée du passage d'une ambiance à l'autre quand le joueur entre ou sort (s). */
  indoorFadeSeconds: 0.6,

  /**
   * Changement de temps (`WeatherFade` d'`ambiances.ts`): la lumière, le sol mouillé, la neige et
   * ce qui tombe passent d'une météo à l'autre en `seconds` (s); après un saut du temps du jeu de
   * plus de `snapMinutes` (réveil, partie rechargée), à l'ouverture d'un lieu ou dans une vue
   * imposée (Atelier, banc), la nouvelle météo est prise d'un coup. La météo vient de l'état
   * partagé: les deux joueurs voient le même fondu.
   */
  weatherFade: { seconds: 8, snapMinutes: 20 },

  /**
   * Résolution interne adaptative (ADR 0023, point 11): toujours le même rendu, calculé à une
   * échelle interne (part du côté du tampon du canevas) qui descend d'un palier quand la moyenne
   * des images dépasse le budget, et remonte quand il y a de la marge. Ce n'est pas un second
   * niveau de rendu: mêmes passes, mêmes effets, même composition; seule la finesse varie.
   */
  resolution: {
    /** `auto`: adaptative; `fixed`: figée à `fixedScale` (aussi `?echelle=0.8` dans l'adresse). */
    mode: 'auto' as 'auto' | 'fixed',
    fixedScale: 1,
    /** Paramètre d'adresse: `auto` ou une échelle de 0,5 à 1 (recette, comparaison). */
    param: 'echelle',
    /** Paliers, du plus fin au plus grossier. Jamais sous 70 % par défaut. */
    steps: [1, 0.85, 0.75, 0.7] as readonly number[],
    /** Budget d'une image (ms): le plancher de 30 images par seconde. */
    budgetMs: 33.4,
    /** On descend quand la moyenne dépasse `budgetMs * downRatio` pendant `downSeconds`. */
    downRatio: 1.04,
    downSeconds: 1.5,
    /**
     * On remonte quand le temps prévu au palier du dessus (moyenne x rapport des surfaces) reste
     * sous `budgetMs * upRatio` pendant `upSeconds`. Une remontée ratée (redescente dans les
     * `retrySeconds`) multiplie l'attente par `retryFactor`, jusqu'à `maxUpSeconds`: pas de va-et-vient.
     */
    upRatio: 0.8,
    upSeconds: 8,
    retrySeconds: 20,
    retryFactor: 2,
    maxUpSeconds: 240,
    /** Fenêtre de la moyenne (s), images ignorées (onglet caché, chargement), repos après un changement (s). */
    averageSeconds: 1.5,
    ignoreFrameMs: 250,
    cooldownSeconds: 3,
    /** Attente après l'arrivée dans un lieu (compilation des programmes, tuiles) avant de juger (s). */
    warmupSeconds: 4,
    /**
     * Unité des seuils de détail et de rang du trait, du pas des hachures des personnages et de
     * la taille des particules. `false` (défaut): le point du canevas, comme avant; l'échelle
     * interne n'y change rien, la composition reste la même à tous les paliers. `true`: le point
     * d'un écran de `referenceWidth` de large, quel que soit l'écran. Essayé et écarté le
     * 2026-11-10: sur un écran dense le trait peint, plus fin, pâlissait (montage
     * `encre-perf-ecran-dense.png`); l'ancien comptage donne le rendu le plus proche d'un écran
     * à l'autre.
     */
    sameOnEveryScreen: false as boolean,
    referenceWidth: 1366,
    /** Rendu logiciel (tests, banc de captures): l'échelle ne s'adapte pas, elle reste à 1. */
    softwareFixed: true as boolean,
    /**
     * Départ sur un processeur graphique intégré (nom lu par `WEBGL_debug_renderer_info`, Intel
     * chez le client): l'échelle adaptative part d'au plus `maxPixels` points internes au lieu
     * de la pleine définition du canevas (le PC de référence affichait 1920 x 1080 internes pour
     * un écran de 1536 x 864 points). Ses paliers s'appliquent ensuite à ce départ. Rien ne
     * change ailleurs (Mac, rendu logiciel), ni quand l'échelle est figée.
     *
     * 1600 x 900 depuis la baisse du coût par point (ADR 0023, point 18; 1366 x 768 avant). Le
     * plafond reste parce que l'échelle adaptative juge sur l'écart entre deux images: à 30 images
     * par seconde calées sur l'écran, elle sait descendre mais ne remonte pas. Elle part donc
     * d'un départ sûr; la pleine définition se lève ici quand un relevé du PC à l'échelle figée
     * à 100 % la montre tenable dehors.
     */
    integrated: { match: 'intel', maxPixels: 1600 * 900 },
  },

  /**
   * Contexte du canevas en rendu encré (`inkContext`): préférence de processeur graphique, et
   * `desynchronized` (faible latence) laissé à faux: il change la composition selon le système.
   */
  canvas: {
    powerPreference: 'high-performance' as WebGLPowerPreference,
    desynchronized: false,
  },

  /**
   * Outil de mesure (ADR 0023, point 12): panneau ouvert par `F9`, par `Ctrl + Maj + M`, ou par
   * `?mesure=1` dans l'adresse. Rien n'est mesuré sur le processeur graphique tant qu'il est fermé.
   */
  meter: {
    param: 'mesure',
    key: 'F9',
    /** Rafraîchissement du panneau (ms). */
    refreshMs: 500,
    /** Histogramme des durées d'image: pas (ms) et nombre de cases (la dernière: tout le reste). */
    binMs: 0.5,
    bins: 400,
    /** Écart entre deux images au-delà duquel ce n'est plus du rendu (fenêtre cachée, chargement). */
    ignoreFrameMs: 1000,
  },

  /**
   * Budgets du style encré par vue (ADR 0022, bible 4.6, technique 3.10), toutes passes comprises.
   * `decor`: la part du décor et du terrain dans les triangles; les personnages en ont 120 000 et
   * les effets 30 000 (technique 3.10). Mémoire: celle que le rendu encré ajoute au lieu (couches de traits, cartes d'ombre, cibles).
   */
  budget: { triangles: 350_000, decor: 200_000, calls: 200, programs: 14, textureMegabytes: 64 },

  /**
   * Feux vivants (matériaux `flamme` et `braise` des modèles, `conversion.ts`), tout dans le
   * nuanceur des volumes: aucun programme ni passe de plus.
   */
  fire: {
    /**
     * Une pièce en `flamme` est une langue de feu si elle finit en pointe: la tranche du haut
     * (`tipBand` de sa hauteur) tient dans `tipShare` de sa largeur. Sinon c'est un verre de lampe
     * (lanterne, abat-jour, lampion): il luit sans bouger, comme avant.
     */
    tipBand: 0.12,
    tipShare: 0.3,
    /** Balancement de la pointe (part de la hauteur de la langue) et étirement vertical (part). */
    sway: 0.16,
    stretch: 0.18,
    /** Tons d'écran du cœur, du milieu et de la pointe; seuils de hauteur (0 pied, 1 pointe). */
    core: '#ffe58a',
    middle: '#ffb43c',
    tip: '#ec5f24',
    bands: [0.38, 0.72] as const,
    /** Braise: ton chaud ajouté, période du rougeoiement (s) et part qui varie. */
    ember: '#ff6a2a',
    emberPeriod: 3.2,
    emberPulse: 0.3,
    /**
     * Foyer d'un bâtiment (fond `braise` d'une baie de forge, allumé par `lumieres` de la fiche):
     * lueur pleine jusqu'à `hearthFade[0]` m au-dessus du sol, éteinte à `hearthFade[1]`.
     */
    hearthFade: [0.2, 2.5] as const,
    /**
     * Atelier vu par la baie d'un foyer (le fond `braise` à 10 cm derrière le nu du mur), peint
     * par le nuanceur sans texture ni passe: la vue file dans l'embrasure (`reveal` m de plus que
     * le creux du modèle: un mur de 45 cm), puis dans une pièce de `depth` m de fond, `halfWidth`
     * m de demi-largeur et `ceiling` m sous plafond. Le jour entre par la baie (`day` fois le ton
     * d'ombre de l'ambiance) et s'éteint en profondeur (`dayFall` par mètre); le foyer est au
     * fond, à `hearthHeight` m du sol et `hearthOut` m du mur, et éclaire avec `gain`, sa lumière
     * divisée par e tous les `reach` m (une flaque qui s'éteint vers la baie, pas un voile), plafonnée à `cap` (orangé plein,
     * jamais blanc); ses braises, `coal` (demi-largeur et
     * demi-hauteur, m), gardent `banked` de leur lueur quand personne n'y travaille.
     */
    hearthRoom: {
      reveal: 0.35,
      depth: 5.1,
      /**
       * Redressement du rayon de vue dans l'atelier (N8): fraction de la dérive latérale et de la
       * plongée de la vraie caméra gardée. À 1, la vue du jeu ne voit que le sol et le piédroit
       * des deux premiers mètres; plus bas, elle atteint l'enclume et le foyer. La vue de face
       * (hauteur d'œil) n'en est pas changée.
       */
      /**
       * Courbe de la part du foyer (`on`, 0 à 1) sur la lumière qu'il donne à l'atelier: 1 est
       * linéaire; plus bas, un foyer couvert (`banked`) garde une lueur lisible. À pleine part,
       * rien ne change (N14: sans cette courbe, la braise couverte saturait déjà tout le fond).
       */
      onCurve: 0.6,
      peek: { sideways: 0.03, plunge: 0.1 },
      halfWidth: 3.05,
      ceiling: 3.2,
      day: 0.9,
      dayFall: 2,
      hearthHeight: 0.85,
      hearthOut: 0.6,
      reach: 0.72,
      gain: 120,
      cap: 1.5,
      /** Part de l'écart en travers comptée dans la distance au foyer (foyer large). */
      spread: 1,
      coal: [0.6, 0.24] as const,
      banked: 0.22,
      stone: '#8a7e6c',
      floor: '#6b5644',
      wall: '#3e342c',
      ceilingColor: '#241b16',
      coalCore: '#ffd27a',
      /**
       * Masses de l'atelier peintes devant le fond (revue n° 4: un dégradé uni ne disait pas
       * « forge »), en boîtes plates dans le repère de la baie: aucun triangle ni lecture de
       * texture, quelques opérations sur les seuls points du fond de baie. `u`: milieu en travers
       * (m, positif à gauche vu du dehors), `halfWidth`; `back`: distance de leur face avant au
       * fond (m), `depth`: épaisseur; `y`: bas et haut (m). Éclairées par le seul foyer (face
       * avant à contre-jour: une silhouette sombre sur le fond rougeoyant). Le foyer garde ses
       * braises sur le dessus (`coalTop`); la hotte se rétrécit vers le haut (`narrow`: demi-
       * largeur en haut); l'enclume, entre foyer et porte, porte une ombre sur le sol devant la
       * baie (seule silhouette que la caméra du jeu voie, de biais et de haut). Mesures prises à
       * l'intérieur de la forge d'Aubrune (foyer et hotte contre le mur du fond dans l'axe de la
       * porte, enclume à 2,5 m du seuil et 1 m à l'ouest).
       */
      mass: {
        u: 0,
        halfWidth: 0.5,
        back: 0.92,
        depth: 0.92,
        y: [0, 0.78] as const,
        color: '#4a382c',
        coalTop: 0.06,
      },
      hood: {
        u: 0,
        halfWidth: 0.75,
        narrow: 0.32,
        back: 0.8,
        depth: 0.8,
        y: [1.8, 3.2] as const,
        color: '#3e2f25',
      },
      anvil: {
        u: 1,
        halfWidth: 0.32,
        back: 2.85,
        depth: 0.5,
        y: [0, 0.8] as const,
        color: '#342b26',
        /** Billot: hauteur (m) et demi-largeur, plus étroit que l'enclume posée dessus. */
        foot: [0.55, 0.17] as const,
      },
      /** Part de la lumière du foyer reçue par le dessus d'une masse, et par ses faces à contre-jour. */
      topLit: 0.6,
      backLit: 0.3,
      /** Part de la lumière du foyer gardée dans l'ombre d'une masse (lueur diffuse de la pièce). */
      shadowKeep: 0.3,
      /** Hauteur des flammes au-dessus du point du foyer (m): d'où partent les ombres des masses. */
      flameAbove: 0.6,
      /**
       * Tache de soleil sur le sol de la baie et de l'atelier (revue n° 5, N8: la caméra du jeu,
       * qui plonge, ne voit que ce sol): `recess`, creux du modèle entre le nu extérieur du mur et
       * le fond de baie (m); `gain`, part du ton clair de l'ambiance reçue dans la tache.
       */
      sun: { recess: 0.1, gain: 1 },
    },
    /**
     * Flaque posée devant la baie d'un foyer (`lumieres.flaque` de la fiche): part de sa force en
     * plein jour (le soleil l'écrase), pleine quand les lampes du soir atteignent `full`.
     */
    hearthPool: {
      day: 0.2,
      full: 0.4,
      /**
       * Flaque du foyer couvert (`buildingLights.hearthBanked`), revue n° 5, N7: rayon de la lampe
       * (m; posée à 1 m de haut et 40 cm dans la baie, elle mord environ 1,5 m de pavé devant le
       * seuil) et force gardée (la braise seule ne la rendrait pas lisible). Au travail: le rayon
       * de la fiche (`lumieres.flaque.rayon`) et la pleine force.
       */
      bankedRadius: 2.1,
      bankedPower: 0.75,
    },
    /**
     * Lampe portée par un objet à flamme, par famille de modèle: `flicker`, part de l'intensité qui
     * vacille (la flaque respire aussi un peu: 40 % de cette part sur son rayon); `day`: le feu
     * brûle aussi le jour (feux de fête), sinon il suit l'allumage de la lampe. Une famille
     * absente ne vacille pas (lanternes, véhicules).
     */
    families: {
      fete: { flicker: 0.12, day: true },
      objet: { flicker: 0.07, day: false },
    } as Readonly<Record<string, { readonly flicker: number; readonly day: boolean }>>,
    /** Mouvement réduit (option du joueur): part du mouvement des langues gardée, lampes fixes. */
    reducedMotion: 0.3,
  },
} as const;

export type InkSettings = typeof INK_SETTINGS;

/**
 * Style demandé par l'adresse (`?rendu=aplats` ou `?rendu=encre`), sinon le style par défaut. Le
 * jeu et l'aperçu de l'éditeur de personnage le lisent ici: le joueur voit le même rendu partout.
 */
export function addressStyle(search: string): RenderStyle {
  const asked = new URLSearchParams(search).get(INK_SETTINGS.styleParam);
  return asked === 'aplats' || asked === 'encre' ? asked : INK_SETTINGS.style;
}
