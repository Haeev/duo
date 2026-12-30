/**
 * Réglages de la scène de voyage du tramway d'Hautefonte (rendu seul): mouvement, caméra, mesures
 * de la rame et de la rue, couleurs. Repère de la scène: x le long de la voie (la rame roule vers
 * +x), y en hauteur (0: le plancher de la rame, donc les pieds des joueurs à bord), z vers le sud
 * et la caméra. La rame ne bouge pas: la ville défile.
 */
import type { Scenery } from '../../donnees/schemas/tramway';
import { TRAMWAY } from '../../simulation/tramway/reglages';

export const RIDE_SETTINGS = {
  /** Mouvement et découpage: ceux de la simulation, dont les paroles suivent le même décor. */
  motion: TRAMWAY.ride,
  /** Balancement de la caisse: hauteur (m), roulis (radians) et longueurs d'onde (m parcourus). */
  sway: { height: 0.01, roll: 0.006, heightWave: 9.5, rollWave: 15 },

  /**
   * Caméra: milieu visé en x (m), lacet et inclinaison (degrés). `rail`: où tombe le plancher de la
   * rame, en part de la hauteur de vue sous le milieu de l'écran (la bande d'interface reste en
   * dessous). `aspect`: format pour lequel ce cadrage est calculé. `focusHeight`: hauteur visée par
   * le moteur (`RENDER_SETTINGS.camera.focusHeight`). `ease`: longueur (m) sur laquelle la largeur
   * de vue passe d'un décor à l'autre.
   */
  camera: {
    x: 0.4,
    yawDeg: 6,
    pitchDeg: 16,
    rail: 0.235,
    aspect: 16 / 9,
    focusHeight: 1,
    ease: 14,
  },
  /** Largeur de vue (m) par décor: serrée dans la rue et le tunnel, large sur les ouvrages. */
  widths: {
    rue: 29,
    boulevard: 31,
    pont: 32,
    quai: 32,
    viaduc: 33,
    tunnel: 26,
    jardins: 31,
    tour: 34,
    arcades: 30,
    tournant: 32,
    voies: 32,
  },
  /** Modèles de chaque décor. Le premier porte le détail à voir: un seul par traversée, au milieu. */
  variants: {
    rue: 4,
    boulevard: 2,
    pont: 2,
    quai: 2,
    viaduc: 2,
    tunnel: 2,
    jardins: 2,
    tour: 2,
    arcades: 2,
    tournant: 3,
    voies: 2,
  },

  /** Le premier morceau d'une traversée d'au moins trois a son modèle: la rive et le pivot du pont. */
  banks: { tournant: 2 } as Readonly<Partial<Record<Scenery, number>>>,

  /** Longueur d'un morceau de décor (m) et nombre de morceaux tenus prêts devant la caméra. */
  chunk: { length: TRAMWAY.ride.chunk, slots: 4, joints: 4 },
  /** Un arrêt occupe trois morceaux: le sien et ses deux voisins (toujours les mêmes). */

  /** Plans lointains: période (m), part de la vitesse visée. */
  /**
   * `at`: où en est le plan quand on est arrêté dans ce quartier (m de sa période; `rue` pour les
   * autres décors): chaque arrêt a son fond, et l'on y retrouve toujours le même. Les écarts tiennent
   * la part voulue sur tous les tronçons des deux lignes, de 0,3 à 0,5 pour les maisons.
   */
  mid: {
    period: 96,
    share: 0.4,
    at: { rue: 20, tour: 2, quai: 70, arcades: 46, jardins: 14 },
  },
  far: {
    period: 48,
    share: 0.12,
    at: { rue: 20, tour: 2, quai: 14, arcades: 26, jardins: 38 },
  },
  /** Un plan lointain est bâti jusqu'à tant de mètres au-delà de sa période, de chaque côté. */
  spill: 24,
  /**
   * L'avenue ouverte dans les maisons de l'autre rive (m dans leur période), et la tour de l'Horloge
   * au bout, entière, vue des quais: le cadre est trop bas pour la montrer entière de près. `low`: les
   * maisons basses qui la bordent, de proche en proche (m); au-delà, l'autre rive reprend sa hauteur. `foot`: hauteur des arbres qui cachent son pied (m du modèle).
   * `dial`: centre du cadran, son nu et son échelle. `real`: à moins de tant de mètres de la vraie, on
   * ne montre pas celle-ci; `edge`: elle ne paraît qu'au-delà de cette abscisse, hors de l'image
   * (`distantTowerFrom`).
   */
  avenue: {
    from: 74.6,
    to: 79.4,
    low: [
      { within: 4.5, levels: 2 },
      { within: 10, levels: 3 },
    ],
    tower: {
      z: -31.2,
      scale: 0.87,
      foot: 1.9,
      dial: { y: 4.57, z: 1.2, scale: 1.52 },
      hands: { scale: 0.6, thick: 1.5 },
      real: 22,
      edge: 19.5,
    },
  },
  /**
   * Des Hauteurs, la ville est en contrebas (`valleyTown`): hauteur de la terrasse et son bord, puis
   * les rangs de toits: combien, le premier (z, égout), l'écart et la pente de l'un à l'autre. `far`: la
   * ligne des toits descend d'autant.
   */
  valley: {
    period: 48,
    terrace: 1.15,
    edge: -12.4,
    rows: 4,
    z: -22.5,
    step: 6,
    roof: -1.5,
    fall: 0.15,
    far: 1,
  },
  /** Tour de l'Horloge: 50 m, le cadre coupe le haut. Place dans son morceau, nu de sa façade. */
  tower: { x: -3.6, z: -14.6, half: 5, height: 50, door: 2.7, dial: 7.4 },
  /** Le bout du hall de la Gare, à l'ouest de la tour: nu de sa façade, hauteur bâtie (m). */
  hall: { z: -15.2, height: 13.8 },
  /**
   * La place de la Gare est fermée par des immeubles à l'échelle de ceux qui la traversent, coupés par
   * le cadre: la ville miniature du fond ne se voit jamais derrière des gens. Nu des façades et arbres.
   */
  square: { z: -20.4, trees: -18.4, levels: 5 },

  /** Rame provisoire et commune: demi-largeur, plancher au-dessus de la rue, hauteurs (m). */
  tram: {
    /**
     * Demi-largeur de ce qui se bâtit à l'intérieur (plancher, parois, bancs) et de la rame
     * provisoire: la tôle du modèle livré, sans ses moulures ni son toit (1,22, `TRAM_LOOK`). Plus
     * large, le plancher dépasserait de la coque.
     */
    halfWidth: 1.15,
    /** Largeur hors tout du modèle livré: ce que son toit abrite. */
    roofWidth: 2.44,
    floor: 0.55,
    roof: 3.05,
    wire: 4.6,
    /** Avant de la motrice (m): la rame s'étend derrière, vers -x. */
    head: 5.6,
    /** Largeur et milieu des portes provisoires, depuis le centre de chaque caisse (m). */
    door: { x: -1.7, width: 1.3, slide: 0.62, seconds: 0.8 },
    /**
     * Parties mobiles d'un modèle livré, du côté de l'arrêt (sud: la droite de la marche): portes
     * et marchepied, axe et course dans le repère du modèle (m), notés par l'artiste au manifeste.
     */
    moving: {
      'portes-droite': { axis: 'z', slide: -0.8 },
      'marchepied-droite': { axis: 'x', slide: -0.7 },
    } as Readonly<Record<string, { readonly axis: 'x' | 'z'; readonly slide: number }>>,
    /** Flanc nord d'un modèle livré: jamais vu, pas dessiné. */
    unseen: ['portes-gauche', 'marchepied-gauche'] as readonly string[],
    /** Nu des vitres d'un modèle livré, un rien devant (m): les visages de la rame d'en face. */
    pane: 1.11,
    /** Girouettes d'un modèle livré: une par ligne, une seule se montre (`showLine`). */
    signs: { 'girouette-a': 'A', 'girouette-b': 'B' } as Readonly<Record<string, string>>,
    /** Archet d'un modèle livré: sa hauteur à l'échelle 1 (m); on l'étire jusqu'au fil. */
    pantograph: { node: 'pantographe', height: 1 },
  },
  /**
   * Qui est à bord (`equipage.ts`). `places`: places assises de la banquette et places debout de
   * chaque caisse, en part de la demi-longueur, hors des portes et des deux joueurs. `loads`: combien
   * en sont prises. `rush` et `night`: minutes du jour, comme la foule de la place (`foule.json`).
   * `uniforms`: la Compagnie habille qui conduit et n'a pas de fiche d'habitant.
   */
  riders: {
    looks: 12,
    /** Aux arrêts, portes ouvertes: ceux qui descendent puis ceux qui montent, un toutes les tant de secondes. */
    changeSeconds: 0.12,
    places: [
      { seated: [-0.72, -0.44, -0.16, 0.16, 0.44], standing: [-0.3, -0.78] },
      { seated: [-0.68, -0.42, -0.14, 0.2, 0.62], standing: [0.32, 0.02, -0.3, 0.74] },
    ],
    loads: {
      night: { seated: 1, standing: 0 },
      calm: { seated: 3, standing: 0 },
      rush: { seated: 5, standing: 4 },
    },
    rush: [
      [435, 540],
      [1020, 1140],
    ],
    night: [1290, 390],
    uniforms: [
      { coat: '#2C3B57', skin: '#C6906C', trousers: '#26282E', hat: '#2C3B57' },
      { coat: '#2C3B57', skin: '#8A5A3B', trousers: '#3E434D', hat: '#4A4D52' },
      { coat: '#2C3B57', skin: '#EBC7A8', trousers: '#26282E', hat: '#2C3B57' },
      { coat: '#33415E', skin: '#6B432E', trousers: '#4A4D52', hat: '#26282E' },
      { coat: '#2C3B57', skin: '#E3B796', trousers: '#3E434D', hat: '#8F3B34' },
    ],
    /** Poste de conduite: recul de la silhouette depuis l'avant de la caisse (m). */
    post: 0.95,
  },
  /** Places des deux joueurs dans la motrice, face à la fenêtre sud: écart au centre, puis z (m). */
  spots: [
    { dx: 0, z: 0.5 },
    { dx: 1.5, z: 0.5 },
  ],

  /** Lampes: rayon et force de la salle, des réverbères, hauteur du foyer (m). */
  lamps: {
    car: { radius: 4.2, gain: 0.9, y: 2.1 },
    street: { radius: 4, gain: 0.85, y: 2.9 },
  },

  /** Passants animés: nombre, allures (m/s), secondes réelles par minute de jeu, part de la nuit. */
  walkers: {
    looks: 5,
    perLook: 6,
    /**
     * Couloirs des passants (z de la rue), un sens et une allure (m/s) par file: ils ne se
     * traversent jamais. `share`: part de la foule. `clear`: ce que chaque trottoir garde libre
     * pour eux (m), sans meuble ni flâneur; `test/rendu/tramway-voyage` le vérifie.
     */
    lanes: [
      { z: -5.94, pace: 1.55, share: 0.4 },
      { z: -6.82, pace: -1.4, share: 0.4 },
      { z: 4.68, pace: 1.6, share: 0.1 },
      { z: 3.98, pace: -1.45, share: 0.1 },
    ],
    clear: [
      [-7.2, -5.58],
      [3.62, 5.05],
    ],
    secondsPerMinute: 2.07,
    window: 48,
    nightShare: 0.35,
    nightFrom: 1290,
    nightTo: 390,
    /**
     * Le soir, ils rentrent un par un, et reparaissent de même au matin: le dernier `span` minutes de
     * jeu après le premier. Aucun ne paraît ni ne s'en va à l'image: seulement à plus de `unseen` m du
     * milieu (la vue la plus large en montre 17). Une heure qui saute de plus de `jump` minutes (autre
     * partie, essai) remet chacun à sa place d'un coup.
     */
    turn: { span: 25, unseen: 18.5, jump: 5 },
    /** Distance (m) sur laquelle un passant s'efface au bord d'un ouvrage fermé aux piétons. */
    margin: 1.6,
  },
  /**
   * Circulation (`trafficOf`): files de la chaussée sud, puis de la seconde voie, qui est pavée, à
   * droite de chacun (z, m/s); la rame d'en face, à l'allure de la nôtre. `movers`: combien à la fois.
   */
  traffic: {
    lanes: [
      { z: 8, pace: 2.6 },
      { z: 10.6, pace: -2.9 },
      { z: -3.1, pace: -2.2 },
    ],
    tram: -11,
    movers: 3,
  },
  /** Part des fenêtres d'étage allumées la nuit, tirée une fois pour toutes par fenêtre. */
  litShare: 0.42,
  seed: 1913,

  /** Rue: hauteur de la chaussée, trottoirs, voies (m). */
  street: {
    ground: -0.55,
    kerb: 0.13,
    north: -8.2,
    northKerb: -5.1,
    southKerb: 1.9,
    southWalk: 5.6,
    south: 24,
    secondTrack: -3.1,
    gauge: 1.44,
    /** Mâts du trottoir nord (un par morceau, en son milieu): ils portent le fil et une lanterne. */
    mastZ: -5.4,
    /** La lanterne est à côté de son mât, à l'opposé de la potence du fil: rien ne la cache. */
    lampX: -0.62,
    water: -3,
    below: -6,
    /** Sous le viaduc de la Mirande: ses rails sont à 3,96 m de la rue, comme au plan (`voies_hautes`). */
    underViaduct: -4.51,
    farBank: -28,
  },

  /** Tunnel en coupe: clé de voûte, nu du mur nord et plan de la coupe (m). */
  tunnel: { crown: 6, wall: -4.7, cut: 3.6 },
  /** Abri de la roche: au-delà de `reach` (m) rien ne se voit; il suit les têtes par pas (m). */
  rock: { reach: 32, step: 1 },

  colors: {
    sky: ['#E3E6D8', '#CFDDDD', '#B5CFD8', '#9DC0D0'],
    cloud: '#F1EFE4',
    haze: '#8E9FA8',
    skyline: ['#A9B8BE', '#B5C1C3', '#9FB0B9'],
    road: '#A39C92',
    pavement: '#CDC3B1',
    kerb: '#E4DBC9',
    rail: '#6E7378',
    groove: '#4A4744',
    stone: ['#DCCDAE', '#D2BF9C', '#E3D7BE', '#CDB994', '#C8A98A', '#B9785E'],
    trim: '#EFE5D0',
    base: '#B8A88D',
    zinc: '#8D9AA3',
    slate: '#6C7884',
    chimney: '#B36A4C',
    glass: ['#7E95A0', '#8AA0A6', '#74899A'],
    dark: ['#4C5A68', '#56636D', '#45505F'],
    curtain: '#D9CFBC',
    shutter: ['#7F9A8E', '#A5AFA6', '#6F8796', '#9B8468'],
    iron: '#2F4A45',
    ironLight: '#48695F',
    shop: ['#7A2F2A', '#2C4A4A', '#33415E', '#5B4630', '#6B5A2E', '#4A5B3C'],
    awning: ['#C2483C', '#D9A441', '#4F7F78', '#C46A3F'],
    awningPale: '#F0E4CB',
    sign: ['#D9A441', '#C2483C', '#3F6E77'],
    lamp: '#F4E3B0',
    trunk: '#7A5E45',
    leaf: ['#7E9C5C', '#6E8E55', '#8FA963', '#64845A'],
    wisteria: ['#A98BC0', '#BFA2CF', '#9479B2'],
    flower: ['#D9685C', '#E7B84F', '#E9DCCB'],
    hedge: '#5F7F52',
    water: '#6F9AA0',
    waterLight: '#A7C6C4',
    quay: '#B3A78F',
    quayDark: '#8F8573',
    hull: ['#3C4650', '#7A3B32', '#2F5552'],
    deck: '#B08E63',
    cabin: '#E6DAC0',
    truss: '#4E6F78',
    trussDark: '#37525A',
    rock: ['#574C50', '#453D47', '#62554F', '#3A3440'],
    brick: ['#6A4C48', '#614541', '#74544E'],
    vault: '#3A3238',
    halo: ['#8A6A54', '#A98460'],
    tramRed: '#A63A32',
    tramCream: '#EFE3C6',
    tramRoof: '#8E8C86',
    tramFrame: '#33363C',
    floor: '#A98863',
    bench: '#8A6440',
    brass: '#C8A150',
    interior: '#CDBB96',
    coat: ['#5E6F86', '#8C5A4A', '#6E7F5E', '#B08A4E', '#77607F', '#4C5157'],
    skin: ['#E3B796', '#C6906C', '#EBC7A8', '#A8765A'],
    hat: ['#3C3A40', '#6B4B3A', '#A63A32', '#C9BCA2'],
    trousers: ['#3E434D', '#54493F', '#4B5560'],
  },
} as const;

export type RideSettings = typeof RIDE_SETTINGS;
