/**
 * Réglages de l'interface (durées, seuils, mises en page), réglables sans toucher à la logique.
 * Valeurs d'`interface.md` (sections 3, 5.2, 6) et de `references-de-ressenti.md` (section 3).
 */
export interface UiTuning {
  /** Attente d'un écran à la demande avant de la montrer (ms): plus courte, elle clignoterait. */
  readonly awaitedSignMs: number;
  /** Repli de la barre d'outils après le dernier changement (ms). */
  readonly toolbarFoldMs: number;
  /** Durée du coup d'œil (ms). */
  readonly glanceMs: number;
  /** Médaillon montré après un changement de palier (ms). */
  readonly tierShowMs: number;
  /** En dessous (jauge de 0 à 100), le médaillon reste affiché. */
  readonly lowNeed: number;
  /** Vitesse d'écriture des répliques (caractères par seconde). */
  readonly typeCharsPerSecond: number;
  /** Pause après « . », « ! », « ? » (ms). */
  readonly punctuationPauseMs: number;
  /** Une syllabe de babil toutes les N lettres. */
  readonly babbleEvery: number;
  /** Mise en page d'une réplique: caractères par ligne, lignes par page. */
  readonly charsPerLine: number;
  readonly linesPerPage: number;
  /** Anti-double-appui à l'ouverture d'un écran (ms). */
  readonly openGuardMs: number;
  /**
   * Garde des choix d'un dialogue (ms): à leur apparition, Espace et Entrée ne valident rien
   * pendant ce temps (un joueur qui martèle Espace pour passer le texte ne répond pas par accident).
   */
  readonly choiceGuardMs: number;
  /** Durée du rappel « Entrée pour décider » après un Espace sur une décision à deux (ms). */
  readonly decisionHintMs: number;
  /**
   * Chantier: le travail restant se dit en mots, d'après les secondes qu'il faudrait au rythme du
   * moment (la règle compte en secondes, le joueur en « encore un peu »). Bornes hautes, en s.
   */
  readonly worksiteFeel: {
    readonly almostS: number;
    readonly littleS: number;
    readonly whileS: number;
  };
  /** Message court sous la bulle (refus) et avis en haut à droite (ms). */
  readonly refusalMs: number;
  /** Au-delà de tant de signes, un refus est une phrase à lire. */
  readonly refusalGlance: number;
  /** Bulle d'action éteinte puis rallumée, quand un appui s'est perdu (ms). */
  readonly blinkMs: number;
  /** La même bulle depuis tant de temps (ms) se dit au lecteur d'écran. */
  readonly promptSayMs: number;
  readonly noticeMs: number;
  /** Temps de lecture de la ligne « Étape franchie » (une phrase entière): `baseMs` plus la longueur. */
  readonly stepLine: {
    readonly baseMs: number;
    readonly perCharMs: number;
    readonly maxMs: number;
    /** Lignes lues une par une; au-delà, une seule ligne les résume toutes. */
    readonly maxLines: number;
    /** Attente (ms) au-delà de laquelle deux lignes ou plus se résument aussi. */
    readonly staleMs: number;
    /** Suites nommées dans ce résumé, au plus. */
    readonly maxNamed: number;
    /** Signes d'une ligne, au plus: trois lignes de l'avis, lues en jouant avant `maxMs`. */
    readonly maxChars: number;
  };
  /** Objets nommés dans la ligne qui réunit plusieurs dons. */
  readonly giftsNamed: number;
  /** Coupure (ms) entre deux avis de la file: le second se voit arriver. */
  readonly noticeGapMs: number;
  /** Fréquence (ms) à laquelle la file regarde si son avis est caché par un écran. */
  readonly noticeSeenMs: number;
  /** Temps passé sur un récit du carnet pour qu'il compte comme relu (ms). */
  readonly storyReadMs: number;
  /**
   * Après un avis « À lire », temps (ms) où la touche du carnet mène encore à la suite annoncée. Il
   * commence quand l'avis est lu, et ne s'arrête qu'en pause et image au noir.
   */
  readonly storyOpenMs: number;
  /** Jours de jeu, aujourd'hui compris, dont les récits manqués comptent sur l'onglet Quêtes. */
  readonly storyFreshDays: number;
  /**
   * Réplique de comptoir dans l'écran de boutique: durée au moins `baseMs`, allongée de
   * `perCharMs` par caractère (une phrase de la fiche du commerce se lit en entier), `maxMs` au plus.
   */
  readonly shopSay: { readonly baseMs: number; readonly perCharMs: number; readonly maxMs: number };
  /** Relecture du rappel des décisions à deux ouvertes (ms): quelques fois par seconde suffit. */
  readonly reminderReadMs: number;
  /** Gain d'argent qui flotte près de la bourse (ms). */
  readonly moneyFloatMs: number;
  /** Montée et fondu d'entrée de ce gain (ms). */
  readonly moneyRiseMs: number;
  /** Pas du coffre commun (centimes), et pas avec Maj. */
  readonly chestStepCents: number;
  readonly chestBigStepCents: number;
  /** Heure de jeu (minutes depuis minuit): début et fin de la nuit, heure où l'on peut dormir. */
  readonly nightFrom: number;
  readonly nightUntil: number;
  readonly sleepFrom: number;
  /** Colonnes des grilles du carnet (5 cases de 84 px, interface.md 5.3). */
  readonly gridColumns: number;
  /** Nom d'un objet dans les menus: 4 mots au plus. */
  readonly nameWords: number;
  /**
   * Encombrement du carnet ouvert à l'échelle 1 (px): livre de 1064 x 608 plus signet ouvert et
   * marges. Sert à ne pas agrandir l'interface au point que le carnet sorte de la fenêtre.
   */
  readonly notebookWidthPx: number;
  readonly notebookHeightPx: number;
  /** Pupitre d'archives à l'échelle 1 (px): deux papiers entiers, sans défilement. */
  readonly archiveDeskPx: { readonly width: number; readonly height: number };
  /** Bulle d'une petite demande au-dessus de l'habitant (`hud.ts`). */
  readonly requestBubble: {
    /**
     * Hauteur (m) où pointe sa queue: juste au-dessus de la tête d'un adulte (1,75 m), la queue
     * comprise; à 2,35 m, elle flottait sans attache.
     */
    readonly height: number;
    /** Distance (m) au-delà de laquelle elle se tait (pas de bulle à l'autre bout du bourg). */
    readonly range: number;
    /**
     * Écart (px) au-dessus de la bulle d'action quand l'habitant visé porte les deux: la queue
     * de la demande (0,7 rem) et un peu d'air.
     */
    readonly stackGap: number;
  };
}

export const UI_TUNING: UiTuning = {
  awaitedSignMs: 300,
  toolbarFoldMs: 3000,
  glanceMs: 3000,
  tierShowMs: 4000,
  lowNeed: 20,
  typeCharsPerSecond: 40,
  punctuationPauseMs: 150,
  babbleEvery: 3,
  charsPerLine: 60,
  linesPerPage: 3,
  openGuardMs: 300,
  choiceGuardMs: 600,
  decisionHintMs: 1600,
  worksiteFeel: { almostS: 5, littleS: 20, whileS: 60 },
  refusalMs: 1600,
  refusalGlance: 40,
  blinkMs: 240,
  promptSayMs: 400,
  noticeMs: 4000,
  stepLine: {
    baseMs: 2000,
    perCharMs: 60,
    maxMs: 9000,
    maxLines: 3,
    staleMs: 60_000,
    maxNamed: 3,
    maxChars: 100,
  },
  giftsNamed: 3,
  noticeGapMs: 200,
  noticeSeenMs: 200,
  storyReadMs: 1500,
  storyOpenMs: 30_000,
  storyFreshDays: 2,
  shopSay: { baseMs: 1800, perCharMs: 55, maxMs: 7000 },
  reminderReadMs: 250,
  moneyFloatMs: 1200,
  moneyRiseMs: 240,
  chestStepCents: 100,
  chestBigStepCents: 1000,
  nightFrom: 20 * 60,
  nightUntil: 6 * 60,
  sleepFrom: 15 * 60,
  gridColumns: 5,
  nameWords: 4,
  notebookWidthPx: 1260,
  notebookHeightPx: 640,
  archiveDeskPx: { width: 1536, height: 864 },
  requestBubble: { height: 2.1, range: 14, stackGap: 16 },
};

/** Un refus court se lit d'un coup d'œil; une phrase entière (une fiche) reste le temps de se lire. */
export function refusalTime(length: number): number {
  const { baseMs, perCharMs, maxMs } = UI_TUNING.stepLine;
  return length <= UI_TUNING.refusalGlance
    ? UI_TUNING.refusalMs
    : Math.min(maxMs, baseMs + length * perCharMs);
}

/** Temps de lecture en plus de `noticeMs` pour un avis de cette longueur (signes). */
export function readingExtraMs(length: number): number {
  const { baseMs, perCharMs, maxMs } = UI_TUNING.stepLine;
  return Math.max(0, Math.min(maxMs, baseMs + length * perCharMs) - UI_TUNING.noticeMs);
}
