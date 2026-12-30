export { fill as fillText } from '../elision';

/** Textes de la sauvegarde et de la reprise (français, impersonnels: ils s'adressent aux deux joueurs). */
export const SAVE_TEXTS = {
  /** Fiche du salon (40 caractères au plus): `{place}`, `{day}`, `{hours}`, `{minutes}`, `{players}`. */
  label: '{place}, jour {day}, {hours} h {minutes}',
  labelWithPlayers: '{place}, jour {day}, {hours} h {minutes} ({players})',
  labelWithoutPlace: 'Jour {day}, {hours} h {minutes}',
  playersJoin: ' et ',
  /** Statistiques d'une séance pour l'historique de Duo (32 caractères au plus). */
  session: {
    days: 'Jours vécus',
    steps: 'Étapes de quête franchies',
    entries: 'Entrées de collection ajoutées',
  },
  refused: {
    olderStage:
      'Cette partie d’essai date d’une étape précédente du jeu et ne peut plus être reprise.',
    newer:
      'Cette partie a été jouée avec une version plus récente du jeu. Mets le jeu à jour sur cet ordinateur pour la reprendre. Rien n’a été effacé.',
    damaged: 'Cette sauvegarde est abîmée et ne peut pas être lue.',
    otherDuo: 'Cette sauvegarde appartient à un autre duo.',
    unknownPlace: 'Cette sauvegarde se déroule dans un lieu que le jeu ne connaît plus.',
  },
  /** Duo trop ancien pour revenir au salon après un refus: la partie neuve n'est pas enregistrée. */
  refusedAnyway:
    'Une partie neuve commence, mais elle ne sera pas enregistrée : ta sauvegarde reste intacte.',
  /** Rappel de `refusedAnyway` aux deux joueurs, au départ et à chaque pause. */
  unsaved:
    'Cette partie ne s’enregistre pas : la sauvegarde n’a pas pu être reprise, et elle reste intacte. Pour garder la suite, quittez et mettez Duo à jour. « Nouvelle partie », dans le salon, s’enregistre aussi, mais remplace l’ancienne.',
  /** Le jeu n'a pas su préparer la sauvegarde: le disque n'y est pour rien. */
  unprepared:
    'Le jeu n’a pas réussi à préparer la sauvegarde. Ce qui est joué depuis la dernière sauvegarde n’est pas gardé : revenez au salon et relancez la partie.',
  /** Bientôt trop lourde pour s'écrire. La mémoire de la partie, elle, ne s'allège pas en jouant. */
  heavy:
    'La sauvegarde de cette partie devient très lourde. Bientôt, elle ne pourra plus s’écrire : vendez ou utilisez ce qui dort dans vos rangements et au sol pour gagner un peu de temps, et parlez-en au studio.',
  /** Échec d'écriture, dit par le jeu quand Duo ne sait pas le dire lui-même. */
  failed:
    'La sauvegarde n’a pas pu être écrite sur cet ordinateur. La partie continue, mais vérifie la place libre sur le disque.',
  /** La même, lue par l'invité: rien à vérifier sur son ordinateur. */
  failedAtHost:
    'La sauvegarde n’a pas pu être écrite chez l’hôte ({nom}). La partie continue, mais la place libre est à vérifier sur son disque.',
  /**
   * Le service en cours ne peut plus reprendre: lui seul est perdu. `{where}`: « à la brasserie » et
   * son espace, ou rien; `{next}`: l'un des trois suivants et son espace, ou rien; `{kept}`: `keptTips` ou `keptRest`.
   */
  lostService: 'Le service en cours{where} n’a pas pu être repris.{next} {kept}',
  /** Quand en refaire un (`{next}`), d'après la fiche et l'heure; rien si le restaurant n'ouvre plus. */
  nextNow: 'Reprenez vos tabliers pour en commencer un autre.',
  nextToday: 'Le prochain commence aujourd’hui à {heure}.',
  nextTomorrow: 'Revenez demain pour en faire un autre.',
  keptTips: 'Vos pourboires sont gardés, comme le reste de la partie.',
  keptRest: 'Le reste de la partie est intact.',
  /** Même joueur, ordinateur remplacé ou dossier de Duo refait. */
  newComputer:
    '{name} joue depuis un nouvel ordinateur. Le personnage est à recréer, le reste est repris.',
  replacedGuest:
    '{name} prend la place de {previous}. Le personnage est à recréer, le reste est repris.',
} as const;
