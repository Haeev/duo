// État publié par le processus principal à la vue plateforme (ADR 0012, point 1):
// l'interface en est une projection et n'envoie que des intentions.
// Les heures (`...At`) sont en millisecondes de l'horloge `Date.now()` de cette
// machine: principal et vue la partagent.
import type { AppUpdateView } from './app-update';
import type { PlayerColor } from './players';
import type { GameUpdateView, UpdateCheckView } from './updates';

export interface Profile {
  readonly pseudo: string;
  readonly color: PlayerColor;
}

export type GameMode = 'coop' | 'versus';
export type GamePlay = 'match' | 'session';

export type MouseInput = 'left' | 'middle' | 'right' | 'wheel-up' | 'wheel-down';

export interface GameAction {
  readonly id: string;
  readonly label: string;
  /** Touches par position physique (`KeyboardEvent.code`). */
  readonly keys: readonly string[];
  readonly mouse: readonly MouseInput[];
}

export interface SaveSummary {
  /** Libellé donné par le jeu: « Jour 3 ». */
  readonly label: string;
  readonly writtenAt: number;
}

export interface GameSummary {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly mode: GameMode;
  readonly play: GamePlay;
  readonly durationMinutes: readonly [number, number];
  readonly description: string;
  /** Adresse `duo-game://` de la vignette. */
  readonly thumbnailUrl: string;
  readonly actions: readonly GameAction[];
  /** `null`: le jeu ne garde pas de sauvegarde. */
  readonly saves: { readonly help: string | null; readonly onExit: boolean } | null;
  /** Sauvegarde gardée sur cet ordinateur (prototype: un emplacement, non répliqué). */
  readonly lastSave: SaveSummary | null;
  /** Mise à jour en vue pour ce jeu (patch 0.3.1), `null` s'il est à jour. */
  readonly update: GameUpdateView | null;
  /** Version fournie avec Duo, jouée parce que la plus récente, installée, est abîmée. */
  readonly newerBroken?: 'mending' | 'waiting';
  /** Version plus récente, abîmée plusieurs fois ici: elle attend « Réessayer ». */
  readonly parkedVersion?: string;
  /** Le joueur l'a redemandée, et elle n'est pas encore revenue. */
  readonly returnAsked?: true;
  /** Duo la remet en ce moment depuis une archive d'ici. */
  readonly returning?: true;
  /** Pourquoi elle ne se répare pas, avec `waiting`. */
  readonly newerView?: BrokenGameView;
  /** Elle est seulement retenue par un autre programme. */
  readonly newerHeld?: true;
}

/**
 * Jeu installé dont il manque des fichiers: il garde sa carte, sans pouvoir se lancer.
 * `mending`: réparation en cours, ici ou en ligne. `offline`: rien ici ne le répare, et Internet
 * manque. `disk-full`, `failed`: Duo n'a pas pu, le joueur peut réessayer.
 */
export interface BrokenGameView {
  readonly id: string;
  /** Identifiant du jeu quand son manifeste est perdu. */
  readonly name: string;
  readonly state: 'mending' | 'disk-full' | 'offline' | 'failed';
  /**
   * Avec `failed`, ce que Duo sait de la cause. `held`: fichiers tenus par un autre programme. `stuck`:
   * le disque ne répond pas. `taken`:
   * remis, et repris aussitôt. `refused`: paquet reçu, et mauvais. `unsupported`: il faut un Duo plus
   * récent. `not-found`: rien au catalogue ne le répare.
   */
  readonly why?: 'held' | 'stuck' | 'taken' | 'refused' | 'unsupported' | 'not-found';
  readonly update: GameUpdateView | null;
  /** Retenu par un autre programme, et non abîmé. */
  readonly held?: true;
}

/** L'autre joueur a ouvert un salon que cet ordinateur ne peut pas rejoindre. */
export interface BlockedInvitationView {
  readonly from: Profile;
  readonly gameId: string;
  /** `null`: jeu absent d'ici, dont le nom est inconnu. */
  readonly gameName: string | null;
  readonly broken: boolean;
  /**
   * `reading`: Duo n'a pas fini de lire ses jeux. `downloading`: il arrive. `absent`: il viendra avec
   * Internet. `unavailable`: Duo ne peut pas le télécharger. `mending`, `broken`: voir sa carte.
   */
  /** Avec `unavailable`, ce qui empêche de l'installer. */
  readonly why?: 'disk-full' | 'held' | 'stuck' | 'unsupported';
  readonly reason?: 'reading' | 'downloading' | 'absent' | 'unavailable' | 'mending' | 'broken';
  /** Avec `mending` ou `broken`: retenu par un autre programme, et non abîmé. */
  readonly held?: true;
}

export type PeerView =
  | { readonly status: 'unknown' }
  | { readonly status: 'absent'; readonly profile: Profile }
  | { readonly status: 'present'; readonly profile: Profile };

export type SaveChoice = 'continue' | 'new';

export type PeerSeatState = 'waiting' | 'joined' | 'lost';

/** Une version dans les notes fournies par le jeu (`donnees/notes-de-version.json`). */
export interface ReleaseNote {
  readonly version: string;
  readonly title: string;
  readonly changes: readonly string[];
}

/** Encadré « Quoi de neuf » du salon. */
export interface SalonNews {
  /** Version installée sur cet ordinateur. */
  readonly version: string;
  /** Champ `whatsNew` du manifeste (peut être vide). */
  readonly whatsNew: string;
  /** `null`: le jeu ne fournit pas de notes, ou le fichier est illisible. */
  readonly notes: readonly ReleaseNote[] | null;
  /** La version a changé depuis la dernière ouverture du salon de ce jeu. */
  readonly isNew: boolean;
}

/** Une partie ou séance passée, vue de cette machine (salon, « Dernières séances »). */
export interface HistoryItemView {
  readonly matchId: string;
  readonly endedAt: number;
  /** Temps joué hors pauses. */
  readonly durationMs: number;
  /**
   * `session`: séance quittée normalement; `interrupted`: plantage, départ de l'autre ou
   * partie arrêtée avant sa fin; les autres, issue d'une partie vue de cette machine.
   */
  readonly result: 'session' | 'interrupted' | 'won' | 'lost' | 'draw' | 'success' | 'failure';
  /** Avancement déclaré par le jeu (0 à 1), `null` s'il n'en donne pas. */
  readonly progress: number | null;
  /** Trois nombres au plus, avec leur libellé, fournis par le jeu. */
  readonly stats: readonly { readonly label: string; readonly value: string }[];
  /** Jouée avec un autre ordinateur que celui d'en face (ordinateur remplacé, autre joueur). */
  readonly elsewhere: boolean;
}

/**
 * Score cumulé d'un jeu, calculé de l'historique que les deux ordinateurs partagent (F09,
 * ADR 0030). Une séance compte dès `minMinutes`; `ignored` dit combien n'ont pas compté.
 */
export interface ScoreView {
  readonly sessions: number;
  readonly ignored: number;
  /** Durée minimale; `null` si ce sont les séances interrompues qui ne comptent pas. */
  readonly minMinutes: number | null;
  /** Séances comptées, jouées avec un autre ordinateur que celui d'en face. */
  readonly elsewhere: number;
  readonly durationMs: number;
  /** Statistiques entières du jeu, additionnées d'une séance à l'autre. */
  readonly stats: readonly { readonly label: string; readonly value: number }[];
  /** Affrontement seulement, vu de cette machine. */
  readonly versus: { readonly won: number; readonly lost: number; readonly draw: number } | null;
}

/** Copie de secours d'une partie, que l'hôte peut reprendre. */
export interface SaveCopyView {
  /** Empreinte de la révision. */
  readonly id: string;
  readonly label: string;
  /** `null`: date inconnue (copie laissée par Duo 0.4). */
  readonly writtenAt: number | null;
  /** `archived`: partie plus ancienne, sortie des places de la tête; `found`: tête perdue. */
  readonly reason: 'previous' | 'replaced' | 'conflict' | 'refused' | 'archived' | 'found';
  /** Un autre programme tient son fichier: elle se reprendra plus tard. */
  readonly held: boolean;
  /** Avancement (0 à 1); `null` si le jeu n'en donne pas. */
  readonly progress: number | null;
  /** Jouée avec un autre ordinateur que celui d'en face. */
  readonly elsewhere: boolean;
  /** Gardée à part, et plus avancée que la partie en cours. */
  readonly ahead: boolean;
  /** L'horloge a changé: sa date est fausse, et ne se montre pas. */
  readonly clock?: true;
}

/** Seul nom d'une sauvegarde dont Duo 0.4 n'avait pas gardé le nom, avant comme après sa reprise. */
export const UNNAMED_SAVE = 'Sauvegarde sans nom';

/** Ce que Duo a à dire de la sauvegarde à l'ouverture du salon. */
export type SaveNoteView =
  /** Les deux ordinateurs avaient deux parties différentes (M-21). */
  | {
      readonly kind: 'conflict';
      readonly kept: string;
      readonly keptAt: number | null;
      readonly other: string;
      readonly otherAt: number | null;
      /** La partie mise de côté n'est que sur l'autre ordinateur. */
      readonly absent?: true;
      /** Elle avait été faite avec un autre ordinateur. */
      readonly foreign?: true;
    }
  /**
   * Partie faite avec un autre ordinateur (PC remplacé, dossier de Duo refait): ici, en face, ou
   * mise de côté en face par la partie des deux joueurs présents.
   */
  | { readonly kind: 'elsewhere'; readonly where: 'here' | 'there' | 'there-kept' | 'there-aside' }
  /** Deux parties que rien ne départage: l'hôte choisit laquelle continue. */
  | {
      readonly kind: 'choice';
      readonly here: SaveChoiceView;
      readonly there: SaveChoiceView;
    }
  /**
   * Une sauvegarde retrouvée est plus récente que celle qui serait continuée (sa tête n'avait pas pu
   * s'écrire). L'hôte choisit avant de lancer; `there`: elle est sur l'autre ordinateur.
   */
  | {
      readonly kind: 'found';
      readonly where: 'here' | 'there';
      /** Invité, `here`: l'hôte a choisi de continuer la partie proposée. */
      readonly left: boolean;
      readonly id: string;
      readonly label: string;
      readonly writtenAt: number | null;
      readonly progress: number | null;
      readonly current: string;
      readonly currentAt: number;
      readonly currentProgress: number | null;
      /**
       * Rien ne permet de la dire « plus récente ». `date`: seule la date de son fichier le dit
       * (Duo 0.4), et le départ reste libre; `clock`: datée d'avant la partie dont elle est la suite.
       */
      readonly doubt?: 'date' | 'clock';
      /** L'hôte joue sans la partie de l'autre ordinateur, qui n'est pas arrivée pour cette raison. */
      readonly missing?: {
        readonly cause: Extract<SaveNoteView, { kind: 'unreceived' }>['cause'];
        /** Vide: rien de sûr à nommer. */
        readonly label: string;
        readonly writtenAt: number | null;
        /** Face à la partie proposée: sa suite, une autre partie, ou inconnue. */
        readonly rank: 'ahead' | 'other' | null;
      };
      /** Aucune sauvegarde connue des deux ordinateurs n'est plus récente. */
      readonly latest?: true;
    }
  /** Le disque de l'hôte n'a pas encore répondu à une lecture ou à une reprise. */
  | { readonly kind: 'stuck'; readonly where: 'here' | 'there' }
  /** La dernière sauvegarde est abîmée: la version précédente sera reprise (M-20). */
  | { readonly kind: 'fallback'; readonly label: string }
  /** Aucune version lisible ici (M-20). */
  | { readonly kind: 'unreadable' }
  /** Écrite par une version plus récente du jeu: ni lue ni remplacée (M-34). */
  | { readonly kind: 'newer'; readonly version: string }
  /** L'autre ordinateur a une suite de la partie, ou une autre, qui n'a pas pu arriver ici. */
  | {
      readonly kind: 'unreceived';
      /** Vides (`unread`, `silent`): on ne sait pas ce que l'autre ordinateur a. */
      readonly label: string;
      readonly writtenAt: number | null;
      /** `set-aside`: derrière une partie d'un autre duo, reprise en face; réessayer n'y changera rien. */
      readonly cause:
        SaveTroubleView['cause'] | 'transfer' | 'unread' | 'damaged' | 'silent' | 'set-aside';
      /** Une autre partie, et non la suite de celle d'ici. */
      readonly other: boolean;
      /** Hôte: il a choisi de lancer malgré tout. */
      readonly accepted: boolean;
      /** `unread`: elle est arrivée, et c'est le Duo d'ici qui n'a pas pu la lire. */
      readonly refused?: true;
    }
  /** La partie d'ici n'a pas pu arriver en face (chez l'hôte: seulement si elle n'a pas pu se lire). */
  | {
      readonly kind: 'undelivered';
      readonly label: string;
      readonly writtenAt: number | null;
      readonly cause: SaveTroubleView['cause'] | 'transfer' | 'unread' | 'damaged';
      /** Invité: l'hôte a choisi de jouer sans elle. */
      readonly without: boolean;
      /** Elle est la suite de celle que l'hôte va jouer. */
      readonly ahead?: true;
    };

/** L'une des deux parties entre lesquelles l'hôte choisit. */
export interface SaveChoiceView {
  readonly label: string;
  readonly progress: number | null;
  /** Dernière sauvegarde; `null`: date inconnue. */
  readonly writtenAt: number | null;
  /** Durée de la séance où elle a été écrite; `null`: inconnue. */
  readonly durationMs: number | null;
}

/** Écriture impossible (M-22): la partie continue, ce qui suit `lastSavedAt` n'est pas gardé. */
export interface SaveTroubleView {
  /**
   * `save`: la partie elle-même; `copy`: seulement la copie de cet ordinateur (invité); `host`: la
   * partie, sur l'ordinateur de l'hôte (dit à l'invité).
   */
  readonly what: 'save' | 'copy' | 'host';
  /** `stuck`: le système n'a jamais répondu. */
  readonly cause: 'disk-full' | 'locked' | 'stuck' | 'too-large' | 'other';
  readonly lastSavedAt: number | null;
}

export interface SalonView {
  readonly role: 'host' | 'guest';
  readonly game: GameSummary;
  readonly news: SalonNews;
  /** Dernières parties ou séances de ce jeu sur cet ordinateur, la plus récente d'abord. */
  readonly history: readonly HistoryItemView[];
  /** Score cumulé de ce jeu; `null` avant la première séance. */
  readonly total: ScoreView | null;
  /** Tout l'historique du jeu, seulement quand sa fenêtre est ouverte. */
  readonly fullHistory: readonly HistoryItemView[] | null;
  readonly saveChoice: SaveChoice;
  /** Sauvegarde reprise, vue de l'hôte (l'invité la voit aussi). */
  readonly save: SaveSummary | null;
  /** Invité face à un Duo trop ancien: la partie de cet ordinateur, que l'hôte ne voit pas. */
  readonly localSave: SaveSummary | null;
  /** Hôte: copies de secours présentes sur cet ordinateur, la plus récente d'abord. */
  readonly setAside: readonly SaveCopyView[];
  /** D'autres copies, plus anciennes, restent sur le disque sans être montrées. */
  readonly moreCopies: boolean;
  readonly saveNote: SaveNoteView | null;
  /** Note `choice`: empreintes des deux parties montrées, que le choix de l'hôte renvoie. */
  readonly choiceIds?: { readonly here: string; readonly there: string };
  /** Avancement de la partie proposée (0 à 1); `null` si le jeu n'en donne pas. */
  readonly saveProgress: number | null;
  /** Les deux ordinateurs comparent encore leurs sauvegardes de ce jeu. */
  readonly saveSyncing: boolean;
  /** Invité: l'hôte doit d'abord choisir une partie; un « C'est parti » d'ici serait annulé. */
  readonly hostChooses: boolean;
  /**
   * Hôte: la même partie est-elle aussi chez l'autre ? `null`: rien à dire (pas de sauvegarde,
   * personne en face). `unsupported`, dit aussi à l'invité: son Duo est trop ancien pour en
   * garder une copie.
   */
  readonly peerCopy: 'up-to-date' | 'pending' | 'failed' | 'unsupported' | null;
  readonly selfReady: boolean;
  readonly peerReady: boolean;
  readonly peerSeat: PeerSeatState;
  readonly countdownEndsAt: number | null;
  /**
   * Versions différentes du jeu entre les deux machines; `null` si identiques, ou si l'autre Duo, trop
   * ancien, n'annonce pas la sienne.
   */
  readonly versionGap: {
    readonly kind: 'self-older' | 'peer-older';
    readonly peerVersion: string;
    readonly selfVersion: string;
    /** La version d'en face demande un Duo plus récent que celui-ci. */
    readonly needsDuo?: true;
    /** Le catalogue, lu, n'a pas la version d'en face. */
    readonly notFound?: true;
    /** Installée, mais encore tenue par un autre programme. */
    readonly settling?: true;
  } | null;
}

export interface InvitationView {
  readonly from: Profile;
  readonly game: GameSummary;
  /** Ce que l'hôte propose de jouer. */
  readonly saveChoice: SaveChoice;
  /** Partie qui sera continuée; `null` pour une partie neuve. */
  readonly save: SaveSummary | null;
}

export type MatchPhase = 'loading' | 'playing' | 'paused' | 'resuming' | 'link-lost';

export interface MatchView {
  readonly role: 'host' | 'guest';
  readonly game: GameSummary;
  readonly phase: MatchPhase;
  readonly selfLoading: number;
  readonly peerLoading: number | null;
  readonly loadingSince: number;
  readonly pausedBy: { readonly self: boolean; readonly peer: boolean };
  readonly resumeReady: { readonly self: boolean; readonly peer: boolean };
  readonly resumeEndsAt: number | null;
  readonly linkLostSince: number | null;
  /** Retour de l'autre après une coupure: la pause devient ordinaire. */
  readonly peerBack: boolean;
  /** Indice « Échap : pause » (ou « Échap : menu » pour un jeu qui a pris Échap) au début de la partie. */
  readonly hintUntil: number | null;
  /** Le jeu a pris Échap (pont 1.2, ADR 0025): elle ouvre son menu, Échap tenue ouvre la pause. */
  readonly escapeOwned: boolean;
  /** Panneau local ouvert par le menu du jeu, sur cette machine seulement; la partie continue. */
  readonly localPanel: 'settings' | 'leave' | null;
  /** Dernière écriture en échec, tant qu'une autre n'a pas réussi. */
  readonly saveTrouble: SaveTroubleView | null;
  /** Bandeau de sauvegarde par-dessus le jeu, quelques secondes. */
  readonly saveBand: 'failed' | 'recovered' | 'settings-unread' | null;
  /** Réglages du jeu illisibles au lancement: ceux d'origine servent, les autres sont gardés. */
  readonly settingsUnread: boolean;
}

/**
 * Ce qu'est devenue la dernière sauvegarde d'une soirée. `none`: rien à en dire (jeu sans
 * sauvegarde, Duo d'en face trop ancien); `unconfirmed`: l'hôte ne l'a pas dit à temps.
 */
export type SaveFate = 'none' | 'pending' | 'saved' | 'lost' | 'unconfirmed';

/** Une même règle partout: les deux joueurs l'apprennent, avec l'heure de la dernière réussie. */
export interface SaveFateView {
  readonly fate: SaveFate;
  readonly saveTrouble: SaveTroubleView | null;
  /** Dernière sauvegarde réussie, quand celle de sortie est perdue; `null`: aucune. */
  readonly lastSavedAt: number | null;
}

export interface EndView extends SaveFateView {
  readonly game: GameSummary;
  readonly kind: 'session' | 'match';
  readonly durationMs: number;
  /** Vrai seulement si la sauvegarde de sortie est bien écrite. */
  readonly saved: boolean;
  /** Issue vue de cette machine (`null` pour une séance ou un arrêt). */
  readonly outcome: 'won' | 'lost' | 'draw' | 'success' | 'failure' | null;
  /** Pseudo du vainqueur quand l'autre a gagné. */
  readonly winner: string | null;
  /** Jusqu'à trois statistiques fournies par le jeu. */
  readonly stats: readonly { readonly label: string; readonly value: string }[];
}

export type NoticeView =
  | ({
      readonly kind: 'game-crashed';
      readonly gameName: string;
      readonly where: 'self' | 'peer';
      /** Ses fichiers se sont révélés abîmés: le salon s'est fermé derrière cette fenêtre. */
      readonly salonClosed?: true;
      /** Avec `salonClosed`: retenus par un autre programme, et non abîmés. */
      readonly held?: true;
      /** Erreur que le jeu a transmise en se fermant, telle quelle. */
      readonly detail?: string;
    } & SaveFateView)
  /**
   * La fin d'une soirée n'a pas pu s'enregistrer, et aucun autre écran ne l'a dit: écran de fin
   * fermé trop tôt, ou Duo quitté (dit alors au lancement suivant).
   */
  | {
      readonly kind: 'unsaved-end';
      readonly gameName: string;
      /**
       * `failed`: l'écriture n'a pas abouti; `sudden`: Duo ou l'ordinateur s'est arrêté d'un coup;
       * `unconfirmed`: l'hôte a disparu sans rien en dire.
       */
      readonly how: 'failed' | 'sudden' | 'unconfirmed';
      /** Une sauvegarde plus récente a été retrouvée ici: le salon la propose. */
      readonly found: boolean;
      /** Sur quel ordinateur: celui-ci (hôte), ou l'autre. */
      readonly where: 'here' | 'there';
      readonly cause: SaveTroubleView['cause'] | null;
      readonly lastSavedAt: number | null;
    }
  /** Sauvegarde que le jeu n'a pas pu reprendre: rien n'a commencé, rien n'est effacé. */
  | {
      readonly kind: 'save-refused';
      readonly gameName: string;
      /** Texte du jeu; `null`: Duo n'a pas pu la lire. */
      readonly message: string | null;
    }
  /** Partie plus avancée de l'autre ordinateur pas arrivée à temps: rien n'a commencé. */
  | {
      readonly kind: 'save-not-received';
      readonly gameName: string;
      /**
       * `found`: une sauvegarde retrouvée attend le choix de l'hôte; `choice`: deux parties différentes sont apparues entre-temps; `replaced`: une autre partie a
       * pris la place de celle que le salon montrait.
       */
      readonly cause:
        Extract<SaveNoteView, { kind: 'unreceived' }>['cause'] | 'choice' | 'found' | 'replaced';
    }
  /** Chez l'invité: l'hôte n'a pas pu reprendre la partie, rien n'a commencé. */
  | {
      readonly kind: 'peer-save-refused';
      readonly gameName: string;
      /** Son disque ne répond pas: il n'a rien à choisir. */
      readonly stuck: boolean;
    }
  | {
      readonly kind: 'load-failed';
      readonly gameName: string;
      readonly where: 'self' | 'peer';
      readonly detail?: string;
    }
  /** Refusée au départ: les deux ordinateurs n'ont pas la même version du jeu. */
  | { readonly kind: 'versions-differ'; readonly gameName: string }
  /** Fichier choisi plus ancien que le jeu, abîmé: l'ancienne peut le remplacer. */
  | {
      readonly kind: 'older-package';
      readonly gameName: string;
      readonly version: string;
      readonly broken: string;
      /** Version saine en face, `null` si on ne la connaît pas: deux versions ne jouent pas ensemble. */
      readonly peer: { readonly name: string; readonly version: string } | null;
      /** Version qui se joue ici en ce moment, fournie avec Duo; `null`: aucune. */
      readonly playing: string | null;
    }
  /** Jeu trouvé abîmé ici: le salon s'est fermé. */
  | { readonly kind: 'game-broken'; readonly gameName: string; readonly held?: true };

/** Notification: le texte est choisi par l'interface (fichier de textes unique, ADR 0012). */
export type ToastKind =
  | 'joined'
  | 'left-salon'
  | 'closed-salon'
  /** Le même départ, ou la même fermeture, parce que le jeu est abîmé en face. */
  | 'left-broken'
  | 'closed-broken'
  /** De même, parce qu'un autre programme retient le jeu en face. */
  | 'left-held'
  | 'closed-held'
  | 'asked-wait'
  | 'other-save'
  /** Duo a changé de lui-même la partie proposée: un « C'est parti » est annulé. */
  | 'save-changed'
  /** Une reprise ou un choix que le disque retardait a finalement échoué. */
  | 'save-unchanged'
  /** Une sauvegarde de sortie donnée pour perdue a finalement abouti. */
  | 'saved-late'
  /** Rattachement: les deux ont confirmé le même code, ou l'un a dit qu'il différait. */
  | 'paired'
  /** Relié, mais ce Duo a des parties faites avec un autre ordinateur: elles n'ont pas suivi. */
  | 'paired-apart'
  | 'pairing-refused'
  /** L'autre ordinateur est parti après l'accord donné ici. */
  | 'pairing-gone'
  /** Le fichier qui retient l'autre ordinateur ne se lisait plus: gardé à part, et refait. */
  | 'memory-remade'
  /** Ce fichier est tenu ou muet depuis le lancement. */
  | 'memory-held'
  /** « Rejoindre » pendant que l'hôte ne répond pas. */
  | 'join-late'
  | 'back'
  | 'stopped-match'
  | 'quit-duo';

/** Notifications des jeux installés (ADR 0010): téléchargement ou import d'un fichier. */
export type GameToastKind =
  | 'game-updated'
  /** Version plus ancienne, choisie à la place d'un jeu abîmé. */
  | 'game-older'
  /** De même, et la récente ne reviendra que par « Réessayer ». */
  | 'game-older-parked'
  | 'game-installed'
  | 'install-invalid'
  | 'install-not-newer'
  /** Jeu abîmé: le fichier choisi est plus ancien que lui. */
  | 'install-older'
  | 'install-unsupported'
  | 'install-busy'
  | 'install-failed'
  | 'install-held'
  /** Posé, et tenu par un autre programme: il se montrera de lui-même. */
  | 'install-settling'
  | 'install-error'
  /** Jeu abîmé, réinstallé depuis son archive locale. */
  | 'game-repaired'
  /** Jeu abîmé, que rien sur cet ordinateur ne permet de réparer. */
  | 'game-unreadable'
  /** Un autre programme retient le jeu, ou sa version récente; puis il s'ouvre de nouveau. */
  | 'game-held'
  | 'game-newer-held'
  | 'game-released'
  | 'game-released-join'
  /** La récente est abîmée, celle fournie avec Duo se joue. */
  | 'game-newer-unreadable'
  /** Installé, sans que sa copie de secours ait pu se garder. */
  | 'archive-not-kept'
  /** Réglages du jeu non enregistrés sur cette machine (M-22). */
  | 'game-settings-failed';

export type Toast =
  | {
      readonly id: number;
      readonly kind: ToastKind;
      /** Pseudo de l'autre joueur. */
      readonly name: string;
      /** `other-save`, `save-changed`: partie proposée maintenant, `null` pour une partie neuve. */
      readonly save?: string | null;
    }
  | {
      readonly id: number;
      readonly kind: GameToastKind;
      /** Nom du jeu (vide si le fichier n'a pas pu être lu). */
      readonly game: string;
      /** Version installée, ou déjà présente pour `install-not-newer`. */
      readonly version: string;
    };

export interface Settings {
  /** `null`: suivre le réglage du système (`prefers-reduced-motion`). */
  readonly reducedMotion: boolean | null;
  readonly uiScale: 1 | 1.25 | 1.5;
}

/** Ordinateur à confirmer: rien ne passe entre les deux avant l'accord des deux joueurs (M-23). */
export interface ClockGapView {
  /** Celui dont l'heure est d'avant vos dernières sauvegardes; `unknown`: rien ne le dit. */
  readonly wrong: 'self' | 'peer' | 'unknown';
  readonly here: number;
  readonly there: number;
}

export interface PairingRequestView {
  /**
   * `known`: il se dit être celui du partenaire, sans pouvoir le prouver; `unknown`: jamais vu;
   * `asked`: c'est l'autre qui ne reconnaît plus celui-ci.
   */
  readonly kind: 'known' | 'unknown' | 'asked';
  /** Pseudo qu'il annonce. */
  readonly name: string;
  /** Six chiffres à comparer; `null` tant que l'autre n'a pas répondu. */
  readonly code: string | null;
  readonly accepted: boolean;
  readonly peerAccepted: boolean;
  /** Duo trop ancien en face pour ce rattachement. */
  readonly silent: boolean;
  /** Fenêtre à l'écran; sinon, l'accueil la rappelle. */
  readonly open: boolean;
}

export interface AppState {
  readonly appVersion: string;
  readonly platform: 'darwin' | 'win32' | 'linux';
  readonly profile: Profile | null;
  readonly setup: { readonly networkAccepted: boolean; readonly done: boolean };
  readonly settings: Settings;
  /** État réel de la fenêtre, suivi par ses événements. */
  readonly fullscreen: boolean;
  readonly peer: PeerView;
  readonly pairing: PairingRequestView | null;
  /** Les deux ordinateurs ne sont pas à la même heure: les dates ne veulent plus rien dire. */
  readonly clocks?: ClockGapView | null;
  readonly games: readonly GameSummary[];
  readonly salon: SalonView | null;
  readonly invitation: InvitationView | null;
  /** Jeux abîmés; absent: aucun. */
  readonly brokenGames?: readonly BrokenGameView[];
  /** Le dossier entier des jeux ne se lit pas encore, ou plus. */
  readonly gamesFolder?: 'reading' | 'unreadable' | null;
  /** Un fichier choisi par le joueur se contrôle et se pose. */
  readonly importing?: boolean;
  readonly blockedInvitation?: BlockedInvitationView | null;
  readonly match: MatchView | null;
  readonly end: EndView | null;
  readonly notice: NoticeView | null;
  readonly toasts: readonly Toast[];
  readonly quitConfirm: boolean;
  /** Duo enregistre la fin de la partie avant de se fermer. */
  readonly closing: boolean;
  /** Pendant cette fermeture: l'écriture échoue, ne rien promettre. */
  readonly closingTrouble: SaveTroubleView | null;
  /** Dernière recherche des mises à jour (patch 0.3.1). */
  readonly updateCheck: UpdateCheckView;
  /** Nouvelle version de Duo publiée (M-35); toujours `null` pendant une partie. */
  readonly appUpdate: AppUpdateView | null;
  /** Lu en ligne: aucun Duo plus récent n'est publié. */
  readonly duoIsLatest?: true;
}
