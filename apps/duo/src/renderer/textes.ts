// Tous les textes de l'interface (ADR 0012, point 3), tels que la spécification UX
// les donne (docs/plateforme/ux/parcours.md): tutoiement, rédaction neutre.
// Les textes s'écrivent avec des espaces ordinaires; `fr` pose les espaces
// insécables, l'apostrophe typographique et les points de suspension (UX 0.3).
// Les noms variables (pseudos) ne sont jamais retouchés.
import type {
  NoticeView,
  GameMode,
  GameToastKind,
  SaveNoteView,
  SaveTroubleView,
  ToastKind,
} from '../shared/state';
import { UNNAMED_SAVE } from '../shared/state';

const NBSP = String.fromCharCode(0xa0);
const NNBSP = String.fromCharCode(0x202f);

/** Typographie française d'un texte littéral. */
export function typo(text: string): string {
  return text
    .replace(/'/g, '’')
    .replace(/\.\.\./g, '…')
    .replace(/« /g, `«${NBSP}`)
    .replace(/ »/g, `${NBSP}»`)
    .replace(/ :/g, `${NBSP}:`)
    .replace(/ ([;!?%])/g, `${NNBSP}$1`);
}

/** Gabarit étiqueté: typographie sur les parties littérales seulement. */
export function fr(strings: TemplateStringsArray, ...values: readonly (string | number)[]): string {
  let out = '';
  strings.forEach((part, index) => {
    out += typo(part);
    if (index < values.length) out += String(values[index]);
  });
  return out;
}

/** « de Sacha », « d’Inès », « d’Hélène » (UX 0.3). */
export function de(name: string): string {
  return /^[aeiouyhàâäéèêëîïôöùûüœæ]/i.test(name) ? `d’${name}` : `de ${name}`;
}

// Espace insécable entre un nombre et son unité: « 1 h 15 » ne se coupe jamais.
function minutes(value: number): string {
  if (value < 60) return `${value}${NBSP}min`;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest === 0
    ? `${hours}${NBSP}h`
    : `${hours}${NBSP}h${NBSP}${String(rest).padStart(2, '0')}`;
}

/** « 20 à 40 min », « 45 min à 1 h 30 » (UX 0.3: jamais de tiret). */
export function durationRange([min, max]: readonly [number, number]): string {
  if (min === max) return minutes(min);
  if (max < 60) return `${min} à ${max}${NBSP}min`;
  return `${minutes(min)} à ${minutes(max)}`;
}

/** « 3 min 12 s », « 1 h 12 ». */
export function playedDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return `${hours}${NBSP}h${NBSP}${String(mins).padStart(2, '0')}`;
  if (mins > 0) return `${mins}${NBSP}min${NBSP}${secs}${NBSP}s`;
  return `${secs}${NBSP}s`;
}

/**
 * « 42 min », « 1 h 05 », « moins d'une minute »: durée d'une séance passée. Vers le bas: 4 min 58
 * écrit « 5 min » contredirait « moins de 5 min, non comptée ».
 */
export function playedMinutes(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 60_000);
  return total === 0 ? typo("moins d'une minute") : minutes(total);
}

/** « 0:42 », compteur de la coupure (E12). */
export function clock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

/** « hier à 21 h 40 », « 12 octobre à 20 h 05 ». */
export function when(timestamp: number, now: number = Date.now()): string {
  // Zéro: une sauvegarde de Duo 0.4 dont le dossier a perdu les dates.
  if (timestamp <= 0) return t.sauvegardes.sansDate;
  const date = new Date(timestamp);
  // Insécables: « 21 h » en fin de ligne, « 05 » à la suivante, ne se lit pas.
  const time = `${date.getHours()}${NBSP}h${NBSP}${String(date.getMinutes()).padStart(2, '0')}`;
  const startOfDay = (value: Date): number =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(date)) / 86_400_000);
  if (days === 0) return typo(`aujourd'hui à ${time}`);
  if (days === 1) return `hier à ${time}`;
  // Une partie retrouvée peut dater de l'an dernier.
  const year =
    date.getFullYear() === new Date(now).getFullYear() ? '' : ` ${String(date.getFullYear())}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''}${year} à ${time}`;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}${NNBSP}%`;
}

/** « le 26 décembre à… », mais « hier à… ». */
function datee(at: string): string {
  return /^\d/.test(at) ? `le ${at}` : at;
}

export const t = {
  nav: {
    accueil: 'Accueil',
    bibliotheque: 'Bibliothèque',
    reglages: 'Réglages',
    principale: 'Navigation principale',
  },
  joueurs: {
    toi: '(toi)',
    et: 'et',
    heberge: 'héberge',
    aRejointSalon: 'a rejoint le salon',
  },
  etapes: {
    liste: fr`Profil · Réseau · L'autre ordinateur`,
    lecteur: (step: number): string => `Étape ${step} sur 3`,
  },
  bienvenue: {
    titre: 'Bienvenue dans Duo',
    texte1: 'Duo sert à jouer à deux, sur deux ordinateurs, dans la même pièce.',
    texte2: fr`Trois étapes et c'est prêt : ton profil, le réseau, puis l'autre ordinateur.`,
    commencer: 'Commencer',
  },
  profil: {
    titre: fr`Comment veux-tu t'appeler ?`,
    champ: 'Pseudo',
    aide: fr`C'est le nom que l'autre ordinateur affichera. 16 caractères au plus.`,
    groupe: 'Ta couleur',
    aideCouleur: fr`Chaque couleur a son symbole : vous restez faciles à distinguer, même sans voir les couleurs.`,
    apercu: fr`Aperçu :`,
    erreurVide: fr`Choisis un pseudo d'au moins 1 caractère.`,
    erreurCaractere: fr`Ce caractère n'est pas accepté : utilise des lettres, des chiffres, des espaces, - ou '.`,
    compteur: (count: number): string => `${count} sur 16`,
    retour: 'Retour',
    continuer: 'Continuer',
    prisePar: (name: string): string => `Prise par ${name}`,
  },
  reseau: {
    windows: {
      titre: fr`Windows va te demander d'autoriser Duo`,
      texte: fr`Pour que vos deux ordinateurs se trouvent tout seuls, le pare-feu de Windows doit laisser passer Duo sur le réseau de la maison.`,
      consigne: [
        fr`Dans la fenêtre qui va s'ouvrir :`,
        fr`Laisse « Réseaux privés » coché.`,
        fr`Clique sur « Autoriser ».`,
        fr`Si Windows demande l'accord d'un administrateur, réponds « Oui ».`,
      ],
      attente: 'En attente de ta réponse à Windows…',
    },
    macos: {
      titre: fr`macOS va te demander d'autoriser Duo`,
      texte: fr`Pour que vos deux ordinateurs se trouvent tout seuls, Duo doit pouvoir parler aux appareils de ton réseau local, c'est-à-dire le Wi-Fi de la maison.`,
      consigne: [fr`Dans la fenêtre qui va s'ouvrir, clique sur « Autoriser ».`],
      attente: 'En attente de ta réponse à macOS…',
    },
    rassurer: fr`Duo n'utilise Internet que pour télécharger les jeux. Pendant vos parties, tout reste chez vous.`,
    retour: 'Retour',
    continuer: 'Continuer',
    passer: 'Passer cette étape',
    passerConsequence: fr`Sans cette autorisation, l'autre ordinateur ne te trouvera pas. Tu pourras la donner plus tard dans Réglages > Réseau.`,
  },
  recherche: {
    titre: fr`Cherchons l'autre ordinateur`,
    texte: fr`Ouvre Duo sur l'autre ordinateur : il apparaîtra ici tout seul.`,
    etat: 'Recherche en cours…',
    aConfirmer: fr`L'autre ordinateur est là, à confirmer`,
    apres30s: fr`Toujours rien ? Vérifie que Duo est ouvert sur l'autre ordinateur et que les deux sont sur le même Wi-Fi.`,
    terminerSans: fr`Terminer sans l'autre ordinateur`,
    aideTerminerSans: fr`Tu pourras le retrouver plus tard depuis l'accueil.`,
    trouveTitre: (name: string): string => `${name} est là`,
    trouveTexte: 'Vous pouvez jouer ensemble.',
    terminer: 'Terminer',
    memeCouleur: (name: string): string =>
      fr`${name} a déjà cette couleur. Choisis-en une autre pour rester faciles à distinguer :`,
  },
  /** Un ordinateur que Duo ne reconnaît pas (M-23; reseau.md, 6.3). */
  rattachement: {
    titre: {
      known: (name: string): string => fr`Est-ce bien l'ordinateur ${de(name)} ?`,
      unknown: (): string => fr`Relier un nouvel ordinateur ?`,
      asked: (name: string): string => fr`Se relier à l'ordinateur ${de(name)} ?`,
    },
    quoi: {
      known: (name: string): string =>
        fr`Un ordinateur se présente comme celui ${de(name)}, mais Duo ne le reconnaît pas. C'est normal si Duo vient d'y être réinstallé.`,
      unknown: (name: string): string =>
        fr`Un ordinateur inconnu se présente sous le nom ${de(name)}. C'est normal si ${name} vient de changer d'ordinateur.`,
      asked: (name: string): string =>
        fr`L'ordinateur ${de(name)} ne reconnaît pas celui-ci. C'est normal si Duo vient d'être installé ici.`,
    },
    compare: (name: string): string =>
      fr`Compare avec l'écran ${de(name)} : le même code doit s'afficher.`,
    code: 'Code à comparer',
    recherche: fr`Duo demande le code à l'autre ordinateur...`,
    muetTitre: (name: string): string => fr`Le Duo ${de(name)} est à mettre à jour`,
    muet: (name: string): string =>
      fr`Mets Duo à jour sur l'ordinateur ${de(name)} : sa version ne sait pas se relier à celui-ci. Il n'y a pas de code à comparer d'ici là.`,
    rien: fr`Rien ne passe entre les deux ordinateurs avant vos deux accords.`,
    seul: (name: string): string =>
      fr`Si ${name} n'est pas là, choisis « Plus tard » : l'accueil te le rappellera. Vous ne pourrez pas jouer ensemble avant d'avoir comparé.`,
    meme: fr`C'est le même code`,
    plusTard: 'Plus tard',
    different: fr`Ce n'est pas le même code`,
    attente: (name: string): string =>
      fr`En attente ${de(name)}, qui doit répondre sur son écran. Tu peux fermer cette fenêtre. Si la connexion se coupe avant, vous comparerez un nouveau code.`,
    fermer: 'Fermer',
    autreOui: (name: string): string => fr`${name} a dit que c'est le même code.`,
    rappel: (name: string): string =>
      fr`Un ordinateur au nom ${de(name)} attend d'être relié à celui-ci.`,
    rouvrir: 'Comparer les codes',
    relies: fr`Vos deux ordinateurs sont reliés.`,
    reliesApart: (name: string): string =>
      fr`Vos deux ordinateurs sont reliés. Les parties faites avec un ordinateur d'avant restent sur celui-ci seulement : pour en continuer une avec ${name}, c'est à toi d'héberger.`,
    refuse: fr`Codes déclarés différents : les deux ordinateurs ne sont pas reliés. Rien n'a été envoyé ni effacé. Si c'était une erreur, l'accueil vous reproposera la comparaison dans une minute.`,
    parti: (name: string): string =>
      fr`L'ordinateur ${de(name)} n'est plus visible. Rien n'a été envoyé. À son retour, vous comparerez au besoin un nouveau code.`,
    compris: fr`J'ai compris`,
    memoireTenue: fr`Duo n'arrive pas à lire le fichier qui retient l'autre ordinateur : un autre programme le tient, souvent l'antivirus. Duo réessaie tout seul. D'ici là, il peut vous demander de comparer un code.`,
    memoireRefaite: fr`Duo n'arrivait plus à lire le fichier qui retient l'autre ordinateur. Il l'a gardé à part et en a refait un : le code ne sera plus redemandé à chaque lancement. Vos sauvegardes n'ont pas bougé.`,
  },
  horloges: {
    titre: {
      self: fr`L'heure de cet ordinateur paraît fausse`,
      peer: (name: string): string => fr`L'heure de l'ordinateur ${de(name)} paraît fausse`,
      unknown: fr`Vos deux ordinateurs ne sont pas à la même heure`,
    },
    heures: (here: string, there: string, name: string): string =>
      fr`Ici : ${here}. Chez ${name} : ${there}.`,
    /** Où la corriger, selon le système de cet ordinateur. */
    ici: {
      darwin: fr`Corrige-la dans Réglages Système, Général, Date et heure.`,
      win32: fr`Corrige-la dans Paramètres, Heure et langue, Date et heure.`,
      linux: fr`Corrige-la dans les réglages de date et d'heure.`,
    },
    labas: (name: string): string =>
      fr`${name} peut la corriger dans les réglages de date et d'heure de son ordinateur.`,
    deux: fr`Vérifiez la date et l'heure des deux ordinateurs dans leurs réglages.`,
    suite: fr`D'ici là, les nouvelles sauvegardes affichent « date inconnue ». Elles sont bien enregistrées.`,
  },
  presence: {
    la: (name: string): string => `${name} est là`,
    absent: (name: string): string => fr`${name} n'est pas visible pour l'instant.`,
    personne: fr`Personne pour l'instant`,
    jouerEnsemble: 'Vous pouvez jouer ensemble.',
  },
  accueil: {
    heberger: 'Héberger',
    hebergerTexte: (name: string | null): string =>
      name === null
        ? fr`Tu choisis le jeu, l'autre ordinateur reçoit l'invitation.`
        : fr`Tu choisis le jeu, ${name} reçoit l'invitation.`,
    hebergerBouton: 'Héberger une partie',
    rejoindre: 'Rejoindre',
    rejoindreVide: (name: string | null): string =>
      fr`Aucune partie ouverte pour l'instant. Quand ${name ?? "l'autre ordinateur"} en ouvrira une, l'invitation apparaîtra ici.`,
    salonTrouve: (name: string): string => fr`${name} a ouvert un salon`,
    rejoindreBouton: 'Rejoindre',
  },
  invitation: {
    titre: (name: string): string => fr`${name} t'invite à jouer`,
    sauvegarde: (detail: string): string => fr`Sauvegarde : ${detail}`,
    nouvellePartie: 'Nouvelle partie',
    rejoindre: 'Rejoindre',
    plusTard: 'Plus tard',
  },
  jeu: {
    mode: (mode: GameMode): string => (mode === 'coop' ? 'Coopération' : 'Affrontement'),
  },
  bibliotheque: {
    titre: 'Bibliothèque',
    sousTitre: (name: string | null): string =>
      fr`Choisis un jeu, puis Entrée pour l'héberger avec ${name ?? "l'autre ordinateur"}.`,
    sousTitreAbsent: (name: string): string =>
      fr`${name} n'est pas visible : tu peux ouvrir le salon, l'invitation partira dès que ${name} sera là.`,
    vide: fr`Aucun jeu n'est installé pour l'instant.`,
    enLecture: fr`Duo relit tes jeux. Attends un instant.`,
    controle: fr`Duo contrôle le fichier et installe le jeu. Attends un instant.`,
    illisible: fr`Duo n'arrive pas à lire le dossier de tes jeux. Tes sauvegardes ne sont pas touchées. Redémarre l'ordinateur, puis relance Duo. Si cela recommence, regarde si ton antivirus bloque Duo.`,
    installerFichier: 'Installer un jeu depuis un fichier',
    retour: 'Retour',
  },
  /** Jeu dont il manque des fichiers: sa carte dit pourquoi, et quoi faire. */
  abime: {
    mention: 'Abîmé sur cet ordinateur',
    /** Retenu par un autre programme: rien ne dit qu'il est abîmé. */
    mentionTenu: 'Retenu par un autre programme',
    ouvre: (game: string): string => fr`Duo réessaie d'ouvrir ${game}…`,
    recenteTenue: (game: string): string =>
      fr`Un autre programme retient la version plus récente ${de(game)} sur cet ordinateur, souvent l'antivirus. Duo réessaie tout seul.`,
    malgreTout: (version: string): string =>
      fr`Choisis « Jouer quand même » pour jouer à la version ${version} en attendant.`,
    enAttendant: (version: string): string => fr`En attendant, tu joues à la version ${version}.`,
    invitationTenu: (game: string, name: string): string =>
      fr`Un autre programme retient les fichiers ${de(game)}, souvent l'antivirus. Duo réessaie tout seul : tu pourras rejoindre ${name} dès que ce sera débloqué.`,
    /** L'ancienne version, fournie avec Duo, se joue en attendant. */
    recente: (game: string, version: string, mending: boolean): string =>
      mending
        ? fr`Une version plus récente ${de(game)} est abîmée sur cet ordinateur : Duo la répare. En attendant, tu joues à la version ${version}.`
        : fr`Une version plus récente ${de(game)} est abîmée sur cet ordinateur, et Duo n'a pas encore pu la réparer. En attendant, tu joues à la version ${version}.`,
    /** Elle se remet, et le jeu attend: rien ne se joue pour l'instant. */
    recenteEnRoute: (game: string): string =>
      fr`Une version plus récente ${de(game)} est abîmée sur cet ordinateur : Duo la remet en place.`,
    /** Le téléchargement a échoué: le bandeau dit pourquoi. */
    recenteManquee: (game: string, version: string): string =>
      fr`Une version plus récente ${de(game)} est abîmée sur cet ordinateur, et Duo n'a pas pu la remettre en place. Choisis « Jouer quand même » pour jouer à la version ${version} en attendant.`,
    /** Revenue deux fois d'elle-même, et deux fois abîmée. */
    recenteEnAttente: (game: string, version: string): string =>
      fr`La version ${version} ${de(game)} s'est abîmée plusieurs fois sur cet ordinateur : Duo ne la remet plus tout seul. Vérifie ton antivirus, puis choisis « Réessayer ».`,
    recenteRevient: (game: string, version: string): string =>
      fr`Duo remet la version ${version} ${de(game)}. Attends un instant.`,
    /** Redemandée, et Internet manque. */
    recenteRedemandee: (game: string, version: string): string =>
      fr`Duo remettra la version ${version} ${de(game)} dès qu'il aura Internet. Tu peux aussi l'installer depuis un fichier.`,
    repare: (game: string): string => fr`Duo répare ${game}…`,
    /** Dite à chaque état: c'est la première inquiétude. */
    sauvegardes: fr`Tes sauvegardes ne sont pas touchées.`,
    disquePlein: (game: string): string =>
      fr`Duo n'a pas pu réparer ${game} : il n'y a plus de place sur le disque. Libère un peu d'espace, puis réessaie.`,
    horsLigne: (game: string): string =>
      fr`Il manque des fichiers à ${game}. Duo le réinstallera dès qu'il aura Internet.`,
    tenu: (game: string): string =>
      fr`Un autre programme retient les fichiers ${de(game)}, souvent l'antivirus. Attends un instant, puis réessaie.`,
    muet: (game: string): string =>
      fr`Le disque ne répond pas : Duo n'a pas pu réparer ${game}. Redémarre l'ordinateur, puis relance Duo.`,
    repris: (game: string): string =>
      fr`Duo a remis les fichiers ${de(game)}, mais un autre programme les a retirés aussitôt, souvent l'antivirus. Vérifie ses réglages, puis réessaie.`,
    refuse: (game: string): string =>
      fr`Le fichier reçu pour ${game} n'est pas bon : Duo ne l'a pas installé. Réessaie plus tard, ou installe le jeu depuis un fichier.`,
    duoTropAncien: (game: string): string =>
      fr`${game} demande une version plus récente de Duo. Mets Duo à jour, puis réessaie.`,
    introuvable: (game: string): string =>
      fr`Il manque des fichiers à ${game}, et Duo n'a rien trouvé pour le réparer. Installe-le depuis un fichier.`,
    echec: (game: string): string =>
      fr`Duo n'a pas pu réparer ${game}. Réessaie ; si cela recommence, redémarre l'ordinateur.`,
    reessayer: 'Réessayer',
    installerFichier: 'Installer depuis un fichier',
    invitation: (game: string, name: string): string =>
      fr`Le jeu ${game} est abîmé sur cet ordinateur : répare-le dans la bibliothèque pour rejoindre ${name}.`,
    invitationRepare: (game: string, name: string): string =>
      fr`Duo répare ${game} : tu pourras rejoindre ${name} dès que ce sera fini.`,
    enLecture: (name: string): string =>
      fr`Duo relit tes jeux. Attends un instant pour rejoindre ${name}.`,
    enRoute: (game: string | null, name: string): string =>
      fr`Duo télécharge ${game ?? 'ce jeu'} : tu pourras rejoindre ${name} dès que le jeu sera installé.`,
    absent: fr`Tu n'as pas ce jeu sur cet ordinateur. Duo le télécharge dès qu'il a Internet ; sinon, installe-le depuis un fichier dans la bibliothèque.`,
    indisponible: fr`Tu n'as pas ce jeu sur cet ordinateur, et Duo ne peut pas le télécharger. Installe-le depuis un fichier dans la bibliothèque.`,
    sansPlace: fr`Tu n'as pas ce jeu sur cet ordinateur, et il n'y a plus de place sur le disque pour l'installer. Libère un peu d'espace, puis réessaie.`,
    absentTenu: fr`Tu n'as pas ce jeu sur cet ordinateur, et un autre programme empêche de l'installer, souvent l'antivirus. Attends un instant, puis réessaie.`,
    absentMuet: fr`Tu n'as pas ce jeu sur cet ordinateur, et le disque ne répond pas. Redémarre l'ordinateur, puis relance Duo.`,
    absentDuo: (name: string): string =>
      fr`Tu n'as pas ce jeu sur cet ordinateur, et il demande une version plus récente de Duo. Mets Duo à jour pour rejoindre ${name}.`,
    voir: 'Voir dans la bibliothèque',
  },
  /** Avis de nouvelle version de Duo (M-35, ADR 0011). */
  versionDuo: {
    /** Au salon, quand le jeu d'en face demande un Duo plus récent. */
    mettreAJour: 'Mettre Duo à jour',
    cherche: fr`Duo cherche sa mise à jour. Il lui faut Internet.`,
    aucune: fr`Aucune version plus récente de Duo n'est publiée pour l'instant. Duo continue de chercher.`,
    titre: (version: string): string => fr`Duo ${version} est disponible`,
    deuxOrdinateurs: fr`Installe-la par-dessus Duo sur les deux ordinateurs, pour continuer à jouer ensemble. Tes sauvegardes et tes jeux sont gardés.`,
    navigateur: fr`Le téléchargement s'ouvre dans ton navigateur.`,
    tropAncien: (system: string, minimum: string): string =>
      fr`Cette version demande ${system} ${minimum} ou plus récent : cet ordinateur ne peut pas l'installer.`,
    telecharger: 'Télécharger',
    plusTard: 'Plus tard',
  },
  reglages: {
    titre: 'Réglages',
    affichage: 'Affichage',
    aPropos: 'Version',
    version: (version: string): string => fr`Tu as Duo ${version} sur cet ordinateur.`,
    pleinEcran: 'Plein écran',
    pleinEcranAide: (key: string): string =>
      fr`La touche ${key} fait la même chose à tout moment, même en partie. Duo s'en souvient au prochain lancement.`,
  },
  salon: {
    entete: (game: string): string => `Salon · ${game}`,
    fermer: 'Fermer le salon',
    quitter: 'Quitter le salon',
    echap: 'Échap',
    cestParti: fr`C'est parti !`,
    pasEncore: 'Pas encore',
    puces: {
      cestParti: fr`C'est parti`,
      pasEncore: 'Pas encore',
      enAttente: 'En attente…',
      connexionPerdue: 'Connexion perdue',
    },
    aide: fr`La partie commence dès que vous avez dit « C'est parti » sur les deux ordinateurs.`,
    aideInvite: (host: string): string => fr`Tu as dit « C'est parti ». On attend ${host}.`,
    /** Sous « C'est parti »: ce qui va vraiment se lancer, sans avoir à le chercher plus loin. */
    lancera: (detail: string): string => fr`Partie qui se lancera : ${detail}.`,
    attente: (name: string): string => `Invitation envoyée à ${name}.`,
    attenteSansNom: fr`Invitation prête : elle partira dès que l'autre ordinateur sera là.`,
    sauvegarde: 'Sauvegarde',
    continuer: (label: string, at: string): string => fr`Continuer : ${label} (${at})`,
    nouvellePartie: 'Nouvelle partie',
    /** Rien n'est encore choisi: l'hôte a une autre sauvegarde sous les yeux. */
    proposeePour: (detail: string): string => fr`Partie proposée pour le moment : ${detail}`,
    choisiePar: (host: string, detail: string): string =>
      fr`Sauvegarde choisie par ${host} : ${detail}`,
    sansSauvegarde: fr`Ce jeu ne garde pas de sauvegarde : chaque partie repart de zéro.`,
    commandes: 'Commandes',
    pause: 'Pause',
    menuDuJeu: 'Menu du jeu',
    echapTenue: 'Échap tenue',
    nouveautes: {
      titre: 'Quoi de neuf',
      version: (version: string): string => `Version ${version} installée`,
      nouveau: 'Nouveau',
      toutesLesNotes: 'Toutes les notes',
      fenetreTitre: (game: string): string => `Notes de version · ${game}`,
      versionTitre: (version: string, title: string): string =>
        title === '' ? version : `${version} · ${title}`,
      fermer: 'Fermer',
    },
    // Texte à valider par ux-ui-designer: la fiche du jeu (E07) n'a pas encore son bloc d'historique.
    historique: {
      titre: (session: boolean): string => (session ? 'Dernières séances' : 'Dernières parties'),
      vide: (session: boolean): string =>
        session
          ? fr`Pas encore de séance sur cet ordinateur : la première s'inscrira ici.`
          : fr`Pas encore de partie sur cet ordinateur : la première s'inscrira ici.`,
      avancement: (value: string): string => fr`Avancement : ${value}`,
      ailleurs: 'Avec un autre ordinateur',
      resultat: {
        session: '',
        interrupted: 'Interrompue',
        won: 'Gagnée',
        lost: 'Perdue',
        draw: 'Égalité',
        success: 'Réussie',
        failure: 'Pas cette fois',
      },
    },
    decompte: (seconds: number): string => `La partie commence dans ${seconds}`,
    connexionPerdue: (name: string): string =>
      fr`Connexion perdue avec ${name}. Duo réessaie tout seul...`,
    fenetreFermer: {
      titre: fr`Fermer le salon ?`,
      texte: (name: string): string => fr`${name} reviendra à l'accueil.`,
      action: 'Fermer le salon',
      retour: 'Rester',
    },
    fenetreQuitter: {
      titre: fr`Quitter le salon ?`,
      texte: (host: string): string =>
        fr`${host} restera dans le salon et pourra t'inviter à nouveau.`,
      action: 'Quitter le salon',
      retour: 'Rester',
    },
  },
  /** Sauvegardes du salon, de la partie et de l'écran de fin (ADR 0030; M-20 à M-22, M-33, M-34). */
  sauvegardes: {
    comparaison: 'Duo compare les sauvegardes des deux ordinateurs…',
    miseDeCote: (label: string): string =>
      fr`« ${label} » sera mise de côté, pas effacée. Tu pourras la reprendre ici.`,
    copie: {
      aJour: (name: string): string =>
        fr`La même partie est aussi chez ${name} : vous pouvez héberger depuis l'un ou l'autre ordinateur.`,
      reessayer: (name: string): string => `Renvoyer la copie de la partie à ${name}`,
      enCours: (name: string): string => `Copie de la partie vers l’ordinateur ${de(name)}…`,
      echec: (name: string): string =>
        fr`La copie de la partie n'a pas pu s'enregistrer sur l'ordinateur ${de(name)}. Réessaie, ou héberge depuis ici la prochaine fois.`,
      ancien: (name: string): string =>
        fr`Le Duo ${de(name)} est plus ancien : les ordinateurs ne partagent pas la partie. Si votre dernière séance était chez ${name}, c'est à ${name} d'héberger. Mettez Duo à jour sur les deux.`,
      ancienInvite: (name: string): string =>
        fr`Le Duo ${de(name)} est plus ancien : la partie ne s'enregistre que sur son ordinateur. Mettez Duo à jour sur les deux.`,
      /** Seul le Duo de l'invité peut le savoir: la partie la plus récente est peut-être ici. */
      ancienInvitePartie: (name: string, label: string, at: string): string =>
        fr`Le Duo ${de(name)} est plus ancien : les ordinateurs ne partagent pas la partie. Cet ordinateur a aussi une partie : « ${label} », dernière sauvegarde ${at}. Pour continuer celle-ci, c'est à toi d'héberger : ${gestesHeberger(name)} Plus tard, mettez Duo à jour sur les deux : la partie sera partagée.`,
      ancienSansPartie: (name: string): string =>
        fr`Le Duo ${de(name)} est plus ancien : si votre partie est sur son ordinateur, c'est à ${name} d'héberger.`,
    },
    divergence: (kept: string, other: string): string =>
      fr`Vos deux ordinateurs avaient deux parties différentes. Duo continue avec « ${kept} ». L'autre, « ${other} », est mise de côté, pas effacée.`,
    /** La partie écartée n'est pas arrivée ici. */
    divergenceAbsente: (kept: string, other: string, name: string): string =>
      fr`Vos deux ordinateurs avaient deux parties différentes. Duo continue avec « ${kept} ». L'autre, « ${other} », est restée sur l'ordinateur ${de(name)}, pas effacée. Réessaie pour l'avoir ici aussi.`,
    /** Partie faite avec un autre ordinateur, remplacée par celle des deux joueurs présents. */
    divergenceAilleurs: (kept: string, other: string): string =>
      fr`Cet ordinateur avait une partie faite avec un autre ordinateur, « ${other} ». Elle est mise de côté, pas effacée. Duo continue avec votre partie, « ${kept} ».`,
    ailleurs: {
      ici: (name: string): string =>
        fr`Cette partie a été faite avec un autre ordinateur. Vous pouvez la continuer ici à deux : l'ancienne sera aussi mise de côté, pas effacée. Le jeu peut demander à ${name} de refaire son personnage.`,
      iciInvite: (name: string): string =>
        fr`Cet ordinateur a déjà une partie de ce jeu, faite avec un autre ordinateur. Pour la continuer, c'est à toi d'héberger : ${gestesHeberger(name)} Si vous jouez depuis chez ${name}, elle sera mise de côté ici, pas effacée.`,
      enFace: (name: string): string =>
        fr`L'ordinateur ${de(name)} a déjà une partie de ce jeu, faite avec un autre ordinateur. Pour la continuer, c'est à ${name} d'héberger. Si vous jouez depuis ici, elle y sera mise de côté, pas effacée.`,
      enFaceInvite: (name: string): string =>
        fr`La partie ${de(name)} a été faite avec un autre ordinateur. Vous pouvez la continuer à deux : l'ancienne sera aussi mise de côté, pas effacée. Le jeu te demandera peut-être de refaire ton personnage.`,
      enFaceDeCote: (name: string): string =>
        fr`La partie que ${name} avait faite avec un autre ordinateur est mise de côté sur son ordinateur, pas effacée. Pour y revenir, c'est à ${name} d'héberger.`,
    },
    /** Deux parties sans lien: rien ne se lance avant le choix de l'hôte. */
    choix: {
      hote: fr`Vos deux ordinateurs ont deux parties différentes. Choisis celle que vous continuez : l'autre sera mise de côté, pas effacée.`,
      invite: (name: string): string =>
        fr`Vos deux ordinateurs ont deux parties différentes. C'est à ${name} de choisir celle que vous continuez : l'autre sera mise de côté, pas effacée.`,
      ici: (name: string): string => fr`sur l'ordinateur ${de(name)} (cet ordinateur)`,
      enFace: (name: string): string => fr`sur l'ordinateur ${de(name)}`,
      derniere: (at: string): string => fr`dernière sauvegarde ${datee(at)}`,
      groupe: fr`Choix de la sauvegarde. Entrée ne lance rien ici : Tab mène aux boutons.`,
      enregistree: (at: string): string => fr`enregistrée ${datee(at)}`,
      seance: (duration: string): string => fr`dernière séance de ${duration}`,
      continuer: 'Continuer celle-ci',
      continuerNom: (label: string, where: string): string => `Continuer ${label}, ${where}`,
      court: fr`Choisis d'abord laquelle des deux parties vous continuez.`,
      attendHote: (name: string): string =>
        fr`${name} choisit d'abord laquelle des deux parties vous continuez.`,
      echec: fr`Ce choix n'a pas pu s'enregistrer. Rien n'a changé : essaie encore.`,
      enCours: 'Duo enregistre ce choix…',
    },
    abimee: (label: string): string =>
      fr`La dernière sauvegarde est abîmée. Duo reprendra la sauvegarde précédente : ${label}.`,
    /**
     * Sauvegarde plus récente que la courante, dont la tête n'avait pas pu s'écrire. Les deux salons
     * la disent; seul l'hôte choisit, et seulement si elle est chez lui.
     */
    retrouvee: {
      hote: (found: string, current: string): string =>
        fr`${found} est plus récente que ${current}. Choisis celle que vous continuez : l'autre sera mise de côté, pas effacée.`,
      invite: (name: string, found: string): string =>
        fr`Une sauvegarde plus récente que la partie proposée a été retrouvée sur l'ordinateur ${de(name)} : ${found}. C'est à ${name} de choisir : l'autre sera mise de côté, pas effacée.`,
      /** Chez celui qui a rejoint. */
      iciInvite: (name: string, found: string): string =>
        fr`Une sauvegarde plus récente que la partie proposée est sur cet ordinateur : ${found}. Pour la reprendre, c'est à toi d'héberger : ${gestesHeberger(name)} Si vous jouez depuis chez ${name}, elle restera ici, mise de côté, pas effacée.`,
      iciLaissee: (name: string, found: string): string =>
        fr`${name} a choisi de continuer la partie proposée. La sauvegarde plus récente de cet ordinateur, ${found}, reste ici, pas effacée.`,
      enFace: (name: string, found: string, current: string): string =>
        fr`Une sauvegarde plus récente que la partie proposée est sur l'ordinateur ${de(name)} : ${found}. Pour la reprendre, c'est à ${name} d'héberger. Si vous jouez depuis ici, vous continuerez ${current}, et l'autre restera chez ${name}, mise de côté, pas effacée.`,
      plusRecente: 'la plus récente',
      sansRang: (name: string): string => fr`retrouvée sur l'ordinateur ${de(name)}`,
      sansRangIci: (name: string): string =>
        fr`retrouvée sur l'ordinateur ${de(name)} (cet ordinateur)`,
      proposee: 'la partie proposée',
    },
    /** Les dates se contredisent, ou parlent seules: aucune des deux n'est dite « la plus récente ». */
    retrouveeDoute: {
      hote: (): string =>
        fr`Duo a retrouvé une autre sauvegarde. Les dates ne suffisent pas à dire laquelle est la dernière. Si tu choisis, l'autre sera mise de côté, pas effacée.`,
      libre: 'Sans choix, vous continuez la partie proposée.',
      libreNeuve: 'Sans choix, vous commencez une nouvelle partie.',
      invite: (name: string, found: string): string =>
        fr`Duo a retrouvé une autre sauvegarde sur l'ordinateur ${de(name)} : ${found}. Les dates ne suffisent pas à dire laquelle est la dernière. C'est à ${name} de choisir : l'autre sera mise de côté, pas effacée.`,
      iciInvite: (name: string, found: string): string =>
        fr`Duo a retrouvé une autre sauvegarde sur cet ordinateur : ${found}. Les dates ne suffisent pas à dire si elle suit la partie proposée. Pour la reprendre, c'est à toi d'héberger : ${gestesHeberger(name)} Si vous jouez depuis chez ${name}, elle restera ici, mise de côté, pas effacée.`,
      iciLaissee: (name: string, found: string): string =>
        fr`${name} a choisi de continuer la partie proposée. L'autre sauvegarde de cet ordinateur, ${found}, reste ici, pas effacée.`,
      enFace: (name: string, found: string, current: string): string =>
        fr`Duo a retrouvé une autre sauvegarde sur l'ordinateur ${de(name)} : ${found}. Les dates ne suffisent pas à dire laquelle est la dernière. Pour la reprendre, c'est à ${name} d'héberger : elle reste chez ${name}, pas effacée. La partie proposée : ${current}.`,
    },
    /** Datée d'avant, mais Duo sait qu'elle a été écrite après: l'horloge a changé entre-temps. */
    retrouveeHorloge: {
      hote: (): string =>
        fr`Duo a retrouvé une autre sauvegarde. L'heure d'un ordinateur a changé entre les deux : leurs dates ne valent rien. Choisis celle que vous continuez : l'autre sera mise de côté, pas effacée.`,
      invite: (name: string, found: string): string =>
        fr`Duo a retrouvé sur l'ordinateur ${de(name)} une sauvegarde écrite après la partie proposée : ${found}. C'est à ${name} de choisir : l'autre sera mise de côté, pas effacée.`,
      iciInvite: (name: string, found: string): string =>
        fr`Duo a retrouvé sur cet ordinateur une sauvegarde écrite après la partie proposée : ${found}. Pour la reprendre, c'est à toi d'héberger : ${gestesHeberger(name)} Si vous jouez depuis chez ${name}, elle restera ici, mise de côté, pas effacée.`,
      iciLaissee: (name: string, found: string): string =>
        fr`${name} a choisi de continuer la partie proposée. L'autre sauvegarde de cet ordinateur, ${found}, reste ici, pas effacée.`,
      enFace: (name: string, found: string, current: string): string =>
        fr`Duo a retrouvé sur l'ordinateur ${de(name)} une sauvegarde écrite après la partie proposée : ${found}. Pour la reprendre, c'est à ${name} d'héberger. Si vous jouez depuis ici, vous continuerez ${current}, et l'autre restera chez ${name}, mise de côté, pas effacée.`,
      ligne: 'écrite après la partie proposée',
    },
    disqueMuet: fr`Le disque tarde à répondre. Duo continue d'essayer : attendez avant de jouer.`,
    disqueMuetSuite: fr`Si cela dure, relance Duo : vous reprendrez la dernière sauvegarde.`,
    disqueMuetEnFace: (name: string): string =>
      fr`Le disque de l'ordinateur ${de(name)} tarde à répondre. La partie ne peut pas encore commencer.`,
    disqueOccupe: fr`Le disque n'a pas fini la demande précédente. Rien n'a changé : réessaie dès qu'il répond.`,
    illisible: fr`La sauvegarde de cet ordinateur est abîmée et ne peut pas être lue. Rien n'a été effacé.`,
    plusRecente: (version: string): string =>
      fr`Cette partie vient d'une version plus récente du jeu (${version}). Mets le jeu à jour pour la reprendre.`,
    plusRecenteCourt: fr`Mets le jeu à jour pour reprendre cette partie.`,
    ouvrirCopies: (count: number): string =>
      count === 0 ? 'Autres sauvegardes gardées' : `Reprendre une autre sauvegarde (${count})`,
    dateFaussee: fr`date incertaine, peut-être faussée par un changement d'heure`,
    change: fr`La sauvegarde affichée vient de changer : relis avant de choisir.`,
    /** Invité, quand l'hôte a choisi une partie neuve: la sienne n'est nommée nulle part ailleurs. */
    dejaLa: (current: string): string => fr`Partie déjà enregistrée : ${current}.`,
    /** L'autre ordinateur a une suite de la partie, ou une autre, pas arrivée ici (HR01). */
    pasRecue: {
      /** Tête refusée à la validation: les deux disent que c'est le Duo de l'hôte qui n'y arrive pas. */
      refusee: (name: string): string =>
        fr`La partie de l'ordinateur ${de(name)} est bien arrivée, mais ce Duo n'a pas pu la lire. Elle est peut-être plus avancée que celle d'ici.`,
      hote: (label: string, name: string, cause: PasRecueCause, other: boolean): string =>
        cause === 'set-aside'
          ? fr`Une partie ${other ? 'différente' : 'plus avancée'} (${label}) est sur l'ordinateur ${de(name)}, mise de côté derrière une partie faite avec un autre ordinateur. Pour la continuer, c'est à ${name} d'héberger et de la choisir dans « Reprendre une autre sauvegarde ».`
          : cause === 'unread'
            ? fr`L'ordinateur ${de(name)} n'arrive pas à lire sa sauvegarde. Elle est peut-être plus avancée que celle d'ici.`
            : cause === 'silent'
              ? fr`La comparaison des sauvegardes n'a pas abouti : le Duo ${de(name)} n'a pas répondu. Sa partie est peut-être plus avancée que celle d'ici.`
              : other
                ? fr`Une autre partie (${label}) est sur l'ordinateur ${de(name)}, mais elle n'a pas pu arriver ici : ${causePasRecue(cause)}.`
                : fr`Une partie plus avancée (${label}) est sur l'ordinateur ${de(name)}, mais elle n'a pas pu arriver ici : ${causePasRecue(cause)}.`,
      invite: (label: string, name: string, cause: PasRecueCause): string =>
        cause === 'unread'
          ? fr`L'ordinateur ${de(name)} n'arrive pas à lire sa sauvegarde.`
          : cause === 'silent'
            ? fr`La comparaison des sauvegardes n'a pas abouti : le Duo ${de(name)} n'a pas répondu.`
            : fr`La copie de votre partie (${label}) n'a pas pu arriver sur cet ordinateur : ${causePasRecue(cause)}. Elle est bien sur l'ordinateur ${de(name)}.`,
      pasLivree: (label: string, name: string, cause: PasLivreeCause): string =>
        label === '' || cause === 'unread'
          ? fr`La sauvegarde de cet ordinateur n'a pas pu être lue pour partir chez ${name}. Réessayez avant de jouer.`
          : sansEssai(cause)
            ? fr`Votre partie (${label}) est sur cet ordinateur et ne peut pas aller chez ${name} : ${cause === 'damaged' ? fr`ses informations sont abîmées` : 'elle est trop grosse pour Duo'}. Pour la continuer, c'est à toi d'héberger : ${gestesHeberger(name)}`
            : cause === 'other'
              ? fr`Votre partie (${label}) est sur cet ordinateur, mais le Duo ${de(name)} n'a pas pu la prendre. Réessayez avant de jouer, ou héberge depuis ici : ${gestesHeberger(name)}`
              : fr`Votre partie (${label}) est sur cet ordinateur, mais elle n'a pas pu arriver chez ${name}. Réessayez avant de jouer, ou héberge depuis ici : ${gestesHeberger(name)}`,
      /** Invité: l'hôte a confirmé « Jouer sans elle ». */
      laissee: (label: string, name: string, ahead: boolean): string =>
        label === ''
          ? fr`${name} a choisi de jouer sans la partie de cet ordinateur. Elle y reste : ce que vous jouerez maintenant ne la continuera pas.`
          : fr`${name} a choisi de jouer sans votre partie (${label})${ahead ? ', plus avancée' : ''}. Elle reste sur cet ordinateur : ce que vous jouerez maintenant ne la continuera pas.`,
      reessayer: (name: string): string => fr`Réessayer avec l'ordinateur ${de(name)}`,
      lancerQuandMeme: 'Jouer sans elle',
      attendre: (name: string): string => fr`Finalement, attendre la partie ${de(name)}`,
      /** Sous une sauvegarde retrouvée ici: « elle » seul désignerait celle-ci. */
      aussiSans: (name: string, label: string, rank: 'ahead' | 'other' | null): string =>
        label === ''
          ? fr`Vous jouerez aussi sans la partie de l'ordinateur ${de(name)} : elle y reste, pas effacée, et ne sera pas continuée.`
          : fr`Vous jouerez aussi sans ${label}${rangLaisse(rank)} : elle reste sur l'ordinateur ${de(name)}, pas effacée, et ne sera pas continuée.`,
      aussiSansInvite: (name: string, label: string, rank: 'ahead' | 'other' | null): string =>
        label === ''
          ? fr`${name} a choisi de jouer sans la partie de cet ordinateur : elle y reste, pas effacée, et ne sera pas continuée.`
          : fr`${name} a choisi de jouer sans ${label}${rangLaisse(rank)} : elle reste sur cet ordinateur, pas effacée, et ne sera pas continuée.`,
      acceptee: (name: string): string =>
        fr`Vous jouerez sans elle. Elle reste sur l'ordinateur ${de(name)}.`,
      court: (cause: PasRecueCause): string => {
        if (cause === 'set-aside')
          return fr`Cette partie est mise de côté sur l'autre ordinateur. L'autre joueur peut héberger et la reprendre, ou choisis de jouer sans elle.`;
        if (sansEssai(cause))
          return fr`Cette partie ne peut pas venir ici. Fais héberger l'autre joueur, ou choisis de jouer sans elle.`;
        if (cause === 'unread')
          return fr`La sauvegarde de l'autre ordinateur n'a pas pu être lue. Réessaie, ou choisis de jouer sans elle.`;
        if (cause === 'silent')
          return fr`Les sauvegardes n'ont pas pu être comparées. Réessaie, ou choisis de jouer sans celle de l'autre ordinateur.`;
        return fr`La partie de l'autre ordinateur n'est pas arrivée ici. Réessaie, ou choisis de jouer sans elle.`;
      },
      fenetre: {
        titre: (name: string): string => fr`Jouer sans la partie ${de(name)} ?`,
        texte: (label: string, name: string): string =>
          label === ''
            ? fr`Duo ne sait pas ce que contient la sauvegarde ${de(name)}. Elle restera sur son ordinateur : ce que vous jouerez maintenant ne la continuera pas.`
            : fr`« ${label} » restera sur l'ordinateur ${de(name)}, mise de côté : ce que vous jouerez maintenant ne la continuera pas.`,
        aLaisser: 'À laisser',
        aJouer: 'Vous jouerez',
        partieNeuve: 'Nouvelle partie',
        action: 'Jouer sans elle',
        retour: 'Retour au salon',
      },
    },
    reprendre: 'Reprendre',
    tenue: 'occupée par un autre programme pour le moment, réessaie plus tard',
    reprendreNom: (label: string, at: string): string => `Reprendre ${label}, ${at}`,
    sansNom: UNNAMED_SAVE,
    sansDate: 'date inconnue',
    /** Seul Duo 0.4 laissait des sauvegardes sans nom. */
    origineSansNom: fr`venue d'un Duo plus ancien`,
    raison: {
      previous: 'sauvegarde précédente',
      replaced: 'partie mise de côté',
      conflict: 'partie différente, mise de côté',
      refused: fr`partie que le jeu n'a pas su reprendre`,
      archived: 'partie plus ancienne',
      ahead: 'gardée à part, plus avancée que la partie en cours',
      found: 'sauvegarde retrouvée',
    },
    fenetreNouvelle: {
      titre: fr`Commencer une nouvelle partie ?`,
      texte: (label: string): string =>
        fr`Votre partie « ${label} » sera mise de côté, pas effacée. Tu pourras la reprendre depuis ce salon, avec « Reprendre une autre sauvegarde ».`,
      action: 'Nouvelle partie',
      retour: 'Garder notre partie',
    },
    fenetreCopies: {
      titre: 'Reprendre une autre sauvegarde',
      texte: fr`La partie en cours sera mise de côté à son tour : rien n'est effacé.`,
      anciennes: 'Autres parties gardées',
      davantage: fr`D'autres sauvegardes sont gardées sur cet ordinateur sans être montrées ici.`,
      sansNom: (at: string): string => fr`Sauvegarde sans nom, ${at}`,
      sansNomNi: (mark: string): string => fr`Sauvegarde sans nom ni date, repère ${mark}`,
      autresSansNom: (count: number): string =>
        fr`Montrer les ${count} autres sauvegardes sans nom`,
      ailleurs: 'avec un autre ordinateur',
      confirmer: (label: string): string => fr`Reprendre « ${label} » ?`,
      consequence: (current: string): string =>
        fr`« ${current} » sera mise de côté, pas effacée. Vous direz ensuite « C'est parti » tous les deux.`,
      enCours: 'Duo reprend cette sauvegarde…',
      retourListe: 'Retour à la liste',
      echec: fr`Cette sauvegarde n'a pas pu être reprise. La partie en cours n'a pas changé.`,
      fermer: 'Fermer',
    },
    cause: {
      'disk-full': fr`le disque de cet ordinateur est plein`,
      locked: fr`un autre programme ou un réglage bloque le dossier de Duo`,
      stuck: fr`le disque de cet ordinateur ne répond plus`,
      'too-large': 'la partie est trop grosse pour Duo',
      other: 'le fichier ne peut pas être écrit',
    },
    /** Les mêmes, dites à l'invité: tout se passe sur l'ordinateur de l'hôte. */
    causeHote: {
      'disk-full': 'son disque est plein',
      locked: fr`un autre programme ou un réglage y bloque le dossier de Duo`,
      stuck: 'son disque ne répond plus',
      'too-large': 'la partie est trop grosse pour Duo',
      other: fr`le fichier ne peut pas y être écrit`,
    },
    echecHote: (name: string, cause: string): string =>
      fr`La partie ne s'enregistre plus sur l'ordinateur ${de(name)} : ${cause}.`,
    echec: (cause: string): string => fr`Sauvegarde impossible : ${cause}.`,
    echecCopie: (cause: string): string =>
      fr`La copie de la partie n'a pas pu s'enregistrer ici : ${cause}. La partie de l'hôte n'est pas touchée.`,
    continue: (at: string): string => fr`La partie continue. Dernière sauvegarde : ${at}.`,
    continueRien: fr`La partie continue, mais rien n'est encore enregistré.`,
    /** Disque muet: relancer Duo est le seul recours, et il a un prix. */
    muet: (at: string | null): string =>
      at === null
        ? fr`Rien ne s'enregistre : le disque de cet ordinateur ne répond plus. Si vous relancez Duo, cette partie sera perdue.`
        : fr`Rien ne s'enregistre depuis la sauvegarde ${de0(at)} : le disque de cet ordinateur ne répond plus. Si vous relancez Duo, vous repartirez de cette sauvegarde.`,
    muetHote: (name: string, at: string | null): string =>
      at === null
        ? fr`Rien ne s'enregistre sur l'ordinateur ${de(name)} : son disque ne répond plus. Si ${name} relance Duo, cette partie sera perdue.`
        : fr`Rien ne s'enregistre sur l'ordinateur ${de(name)} depuis la sauvegarde ${de0(at)} : son disque ne répond plus. Si ${name} relance Duo, vous repartirez de cette sauvegarde.`,
    /** Avant d'arrêter ou de quitter: à la place de l'aide du jeu, qui promet un enregistrement. */
    perte: (at: string | null): string =>
      at === null
        ? fr`Attention, la partie ne s'enregistre pas. Duo essaiera encore en quittant ; s'il n'y arrive pas, tout ce que vous avez fait sera perdu.`
        : fr`Attention, la partie ne s'enregistre plus. Duo essaiera encore en quittant ; s'il n'y arrive pas, ce que vous avez fait depuis la sauvegarde ${de0(at)} sera perdu.`,
    retablie: 'La sauvegarde fonctionne de nouveau.',
    reglagesNonLus: fr`Tes réglages du jeu n'ont pas pu être lus. Ils sont gardés et reviendront à la prochaine partie. Ce que tu règles ce soir peut ne pas être gardé.`,
    finEchec: (trouble: SaveTroubleView, name: string): string =>
      trouble.what === 'host' ? hostFailureText(trouble, name) : saveFailureText(trouble.cause),
    finDerniere: (at: string): string => fr`Dernière sauvegarde : ${at}.`,
    finRien: fr`Rien n'a été enregistré pendant cette séance.`,
    finEnCours: 'Duo enregistre votre partie…',
    finInconnue: (name: string): string =>
      fr`Le Duo ${de(name)} n'a pas encore dit si la fin de la partie est enregistrée.`,
    /** Dite par une fenêtre quand aucun autre écran ne l'a dite, ou au lancement suivant. */
    perdue: {
      titre: fr`La fin de la partie n'est pas enregistrée`,
      ici: (game: string, cause: string | null): string =>
        cause === null
          ? fr`${game} : la dernière sauvegarde n'a pas abouti sur cet ordinateur.`
          : fr`${game} : la dernière sauvegarde n'a pas abouti, ${cause}.`,
      enFace: (game: string, name: string | null, cause: string | null): string => {
        const where = name === null ? fr`l'autre ordinateur` : fr`l'ordinateur ${de(name)}`;
        return cause === null
          ? fr`${game} : la dernière sauvegarde n'a pas abouti sur ${where}.`
          : fr`${game} : la dernière sauvegarde n'a pas abouti sur ${where}, ${cause}.`;
      },
      suite: (at: string): string => fr`Vous repartirez de la dernière sauvegarde : ${at}.`,
      /** Le salon propose mieux que cette dernière sauvegarde. */
      retrouvee: fr`Bonne nouvelle : une sauvegarde plus récente a été retrouvée. Le salon te la proposera.`,
      titreArret: fr`Duo s'est arrêté d'un coup`,
      titreArretHote: (name: string): string => fr`Le Duo ${de(name)} s'est arrêté d'un coup`,
      arret: (game: string): string =>
        fr`${game} : ce que vous avez fait après la dernière sauvegarde n'est pas enregistré.`,
      titreInconnue: fr`La partie s'est arrêtée`,
      inconnue: (game: string, name: string): string =>
        fr`${game} : le Duo ${de(name)} ne répond plus, et n'a pas dit si la fin de la partie est enregistrée. S'il s'est arrêté d'un coup, les dernières minutes peuvent manquer.`,
    },
    refusee: {
      titre: 'Cette partie ne peut pas être reprise',
      illisible: fr`Duo n'arrive pas à lire la sauvegarde sur cet ordinateur.`,
      suite: fr`Rien n'a été effacé. Dans le salon, tu peux reprendre une autre sauvegarde ou commencer une nouvelle partie.`,
      pasRecue: (cause: DepartCause): string =>
        cause === 'choice'
          ? fr`Vos deux ordinateurs ont deux parties différentes.`
          : cause === 'found'
            ? fr`Une sauvegarde plus récente que cette partie a été retrouvée.`
            : cause === 'replaced'
              ? fr`Une autre partie est arrivée de l'autre ordinateur et a pris la place de celle que vous alliez continuer.`
              : cause === 'stuck'
                ? fr`Le disque de cet ordinateur ne répond plus : la partie n'a pas pu être lue.`
                : cause === 'silent'
                  ? fr`Les sauvegardes des deux ordinateurs n'ont pas pu être comparées.`
                  : cause === 'unread'
                    ? fr`L'autre ordinateur n'arrive pas à lire sa sauvegarde.`
                    : fr`La partie de l'autre ordinateur n'a pas pu arriver ici à temps.`,
      pasRecueSuite: (cause: DepartCause): string =>
        cause === 'choice' || cause === 'found'
          ? fr`Rien n'a commencé et rien n'a été effacé. Choisis dans le salon celle que vous continuez.`
          : cause === 'replaced'
            ? fr`Rien n'a commencé et rien n'a été effacé. Le salon dit laquelle continue, et laquelle est mise de côté.`
            : cause === 'stuck'
              ? fr`Rien n'a commencé et rien n'a été effacé. Vous pourrez repartir dès que le disque répondra. Si cela dure, relance Duo : vous reprendrez la dernière sauvegarde.`
              : sansEssai(cause)
                ? fr`Rien n'a commencé et rien n'a été effacé. Fais héberger l'autre joueur, ou choisis dans le salon de jouer sans elle.`
                : fr`Rien n'a commencé et rien n'a été effacé. Le salon propose de réessayer.`,
      chezHoteMuet: (name: string): string =>
        fr`Le disque de l'ordinateur ${de(name)} ne répond plus : la partie n'a pas pu être lue. Rien n'a commencé et rien n'a été effacé. Vous pourrez repartir dès qu'il répondra.`,
      chezHote: (name: string): string =>
        fr`La partie n'a pas pu être reprise sur l'ordinateur ${de(name)}. Rien n'a commencé et rien n'a été effacé : ${name} choisit la suite dans le salon.`,
    },
  },
  /** Score cumulé et historique complet (F08, F09, ADR 0030). */
  score: {
    titre: (session: boolean): string =>
      session ? 'Toutes vos séances réunies' : 'Toutes vos parties réunies',
    parties: (count: number, session: boolean): string => {
      const word = session ? 'séance' : 'partie';
      return count > 1 ? `${count} ${word}s` : `${count} ${word}`;
    },
    ensemble: (duration: string): string => `${duration} ensemble`,
    affrontement: (won: number, lost: number, draw: number): string =>
      fr`Gagnées : ${won} · Perdues : ${lost} · Égalités : ${draw}`,
    nombre: (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP),
    /** Séances trop courtes, ou parties interrompues avant leur issue. */
    nonComptees: (count: number, session: boolean, minMinutes: number | null): string => {
      const plural = count > 1 ? 's' : '';
      if (session && minMinutes !== null)
        return fr`${count} séance${plural} de moins de ${minMinutes} min, non comptée${plural}`;
      const word = session ? 'séance' : 'partie';
      return fr`${count} ${word}${plural} interrompue${plural}, non comptée${plural}`;
    },
    /** Ordinateur remplacé, dossier de Duo refait, ou autre joueur. */
    ailleurs: (count: number, session: boolean): string => {
      const word = session ? 'séance' : 'partie';
      return count > 1
        ? fr`dont ${count} ${word}s avec un autre ordinateur`
        : fr`dont ${count} ${word} avec un autre ordinateur`;
    },
    tout: (count: number, session: boolean): string =>
      session ? `Voir les ${count} séances` : `Voir les ${count} parties`,
    fenetreTitre: (game: string): string => `Historique · ${game}`,
    fermer: 'Fermer',
  },
  chargement: {
    titre: (game: string): string => `Chargement · ${game}`,
    toi: (value: string): string => fr`Toi : ${value}`,
    autre: (name: string, value: string): string => fr`${name} : ${value}`,
    long: (name: string): string => `Le chargement prend du temps chez ${name}.`,
  },
  partie: {
    indice: fr`Échap : pause`,
    /** Jeu qui a pris Échap (ADR 0025); texte final à confirmer par l'ux-ui-designer (lot 5). */
    indiceMenu: fr`Échap : menu · Échap tenue : pause`,
  },
  /** Panneau local ouvert par le menu du jeu (ADR 0025, A, point 4): la partie continue. */
  panneauLocal: {
    reglagesTitre: 'Réglages et touches',
    commandes: 'Commandes',
    affichage: 'Affichage',
    aide: 'La partie continue pendant que tu règles. Ces réglages ne valent que sur cet ordinateur.',
    retour: 'Retour au jeu',
  },
  quitterPartie: {
    titre: fr`Quitter la partie ?`,
    action: 'Quitter la partie',
    continuer: 'Continuer à jouer',
    autre: (name: string): string => fr`La partie s'arrêtera aussi pour ${name}.`,
  },
  pause: {
    titre: 'Pause',
    parAutre: (name: string): string => `Pause demandée par ${name}.`,
    parToi: 'Tu as mis la partie en pause.',
    parDeux: (name: string, other: string): string => `Pause demandée par ${name} et ${other}.`,
    reprendre: 'Reprendre',
    commandes: 'Commandes',
    retourSalon: 'Retour au salon',
    puces: { enPause: 'En pause', veutReprendre: 'Veut reprendre' },
    aide: fr`La partie reprend quand vous avez choisi « Reprendre » sur les deux ordinateurs.`,
    reprise: (seconds: number): string => `Reprise dans ${seconds}`,
    retourCommandes: 'Retour',
    retourAutre: (name: string): string => `${name} est de retour. Reprenez quand vous voulez.`,
  },
  arret: {
    titre: fr`Arrêter la partie ?`,
    texteParDefaut: 'Ce que vous avez fait depuis la dernière sauvegarde sera perdu.',
    action: 'Arrêter la partie',
    continuer: 'Continuer à jouer',
    continuerAttendre: fr`Continuer d'attendre`,
  },
  coupure: {
    titre: (name: string): string => `Connexion perdue avec ${name}`,
    texte: (name: string): string =>
      fr`La partie est en pause. Elle reprendra là où vous en étiez dès que ${name} sera de retour.`,
    statut: (since: string): string => `Duo réessaie tout seul… depuis ${since}`,
    apres30s: (name: string): string =>
      fr`Vérifiez que Duo est toujours ouvert sur l'ordinateur ${de(name)} et que son Wi-Fi fonctionne.`,
    arreter: 'Arrêter la partie',
  },
  arretJeu: {
    /** Ce que le jeu a dit de son erreur: replié, pour qui aide le studio. */
    detail: fr`Détail pour le studio`,
    titreAbime: fr`Jeu abîmé`,
    abime: (game: string): string =>
      fr`${game} est abîmé sur cet ordinateur, et le salon s'est fermé. La bibliothèque dit quoi faire.`,
    titreTenu: 'Jeu retenu',
    tenuFerme: (game: string): string =>
      fr`Un autre programme retient les fichiers ${de(game)}, souvent l'antivirus : le salon s'est fermé. Duo réessaie tout seul.`,
    /** Suivi de la raison, quand elle est connue. */
    abimeFerme: (game: string): string =>
      fr`${game} est abîmé sur cet ordinateur, et le salon s'est fermé.`,
    ancienne: {
      titre: fr`Une version plus ancienne`,
      texte: (game: string, broken: string, version: string): string =>
        fr`La version ${broken} ${de(game)} est abîmée sur cet ordinateur. Ce fichier contient la version ${version}, plus ancienne.`,
      /** Deux versions différentes ne jouent pas ensemble: ce retour ne sert qu'à versions égales. */
      memeVersion: (name: string, version: string): string =>
        fr`${name} a aussi la version ${version} : si tu la remets, vous pourrez jouer ensemble en attendant.`,
      autreVersion: (name: string, theirs: string, version: string): string =>
        fr`Attention, ${name} a la version ${theirs} : avec la version ${version}, vous ne pourrez pas jouer ensemble. Cherche plutôt un fichier de la version ${theirs}.`,
      /** L'autre joueur a justement la version qui se joue ici: ce fichier n'apporterait rien. */
      dejaEnsemble: (name: string, theirs: string, version: string): string =>
        fr`Attention, ${name} a la version ${theirs}, comme toi en ce moment : avec la version ${version}, vous ne pourriez plus jouer ensemble.`,
      versionInconnue: (version: string): string =>
        fr`Vous ne pourrez jouer ensemble que si l'autre ordinateur a aussi la version ${version}.`,
      suite: fr`Une partie commencée avec la version plus récente devra attendre qu'elle revienne.`,
      remettre: (version: string): string => fr`Remettre la version ${version}`,
      laisser: 'Laisser comme ça',
    },
    titreVersions: fr`Versions différentes`,
    versions: fr`Vous n'avez pas la même version du jeu : la partie n'a pas commencé.`,
    titre: fr`Le jeu s'est arrêté`,
    texte: (game: string): string => fr`${game} a rencontré un problème et s'est fermé.`,
    echecChargement: (game: string, name: string | null): string =>
      name === null
        ? fr`${game} n'a pas pu démarrer. Retour au salon.`
        : fr`${game} n'a pas pu démarrer chez ${name}. Retour au salon.`,
    compris: 'Compris',
  },
  fin: {
    // Texte à valider par ux-ui-designer: la spécification n'a pas encore d'écran de fin de séance.
    titreSeance: 'Séance terminée',
    titrePartie: 'Partie terminée',
    gagne: fr`Tu as gagné !`,
    gagnePar: (name: string): string => `${name} a gagné`,
    egalite: fr`Égalité !`,
    reussite: fr`Vous avez réussi !`,
    echec: 'Pas cette fois',
    sousTitre: (game: string, duration: string): string => `${game} · ${duration}`,
    progression: 'Progression enregistrée.',
    retourSalon: 'Retour au salon',
    /** Invité qui a arrêté pendant une coupure: il a déjà quitté le salon. */
    retourAccueil: fr`Retour à l'accueil`,
  },
  quitter: {
    titre: fr`Quitter Duo ?`,
    texte: fr`La partie s'arrêtera pour vous deux.`,
    action: 'Quitter Duo',
    continuer: 'Continuer à jouer',
    enCours: fr`Duo enregistre et se ferme…`,
    enCoursPerte: fr`Duo essaie encore d'enregistrer, puis se ferme…`,
    auPlus: (seconds: number): string => fr`${seconds} secondes au plus.`,
  },
  notifications: {
    fermer: 'Fermer la notification',
  },
} as const;

/** « d'hier à 21 h 05 », « du 12 octobre à 20 h 05 ». */
function de0(at: string): string {
  return /^\d/.test(at) ? `du ${at}` : `d’${at}`;
}

/** L'invité est dans le salon de l'autre: héberger demande d'abord d'en sortir. */
function gestesHeberger(name: string): string {
  return fr`quitte ce salon, choisis « Héberger une partie », et ${name} te rejoindra.`;
}

type PasRecueCause = Extract<SaveNoteView, { kind: 'unreceived' }>['cause'];

type PasLivreeCause = Extract<SaveNoteView, { kind: 'undelivered' }>['cause'];
type DepartCause = Extract<NoticeView, { kind: 'save-not-received' }>['cause'];

/** Trop grosse, abîmée ou mise de côté là-bas: recommencer donnerait la même réponse. */
export function sansEssai(cause: PasRecueCause): boolean {
  return cause === 'too-large' || cause === 'damaged' || cause === 'set-aside';
}

function rangLaisse(rank: 'ahead' | 'other' | null): string {
  return rank === 'ahead' ? ', plus avancée' : rank === 'other' ? ', une partie différente' : '';
}

function causePasRecue(cause: PasRecueCause): string {
  if (cause === 'transfer' || cause === 'unread' || cause === 'silent')
    return fr`l'envoi s'est arrêté en route`;
  if (cause === 'set-aside')
    return fr`elle y est mise de côté, derrière une partie faite avec un autre ordinateur`;
  if (cause === 'damaged') return fr`les informations de cette sauvegarde sont abîmées là-bas`;
  return t.sauvegardes.cause[cause];
}

function hostFailureText(trouble: SaveTroubleView, name: string): string {
  return t.sauvegardes.echecHote(name, t.sauvegardes.causeHote[trouble.cause]);
}

function saveFailureText(cause: SaveTroubleView['cause']): string {
  return t.sauvegardes.echec(t.sauvegardes.cause[cause]);
}

/** M-22, pendant la partie: la cause, puis ce que ça change. */
export function saveTroubleText(trouble: SaveTroubleView, name: string): string {
  if (trouble.what === 'copy') return t.sauvegardes.echecCopie(t.sauvegardes.cause[trouble.cause]);
  if (trouble.cause === 'stuck') {
    const at = trouble.lastSavedAt === null ? null : when(trouble.lastSavedAt);
    return trouble.what === 'host' ? t.sauvegardes.muetHote(name, at) : t.sauvegardes.muet(at);
  }
  const rest =
    trouble.lastSavedAt === null
      ? t.sauvegardes.continueRien
      : t.sauvegardes.continue(when(trouble.lastSavedAt));
  const what =
    trouble.what === 'host' ? hostFailureText(trouble, name) : saveFailureText(trouble.cause);
  return `${what} ${rest}`;
}

/** Ce qu'arrêter ou quitter ferait perdre; `null`: la partie s'enregistre bien. */
export function lossText(trouble: SaveTroubleView | null): string | null {
  if (trouble === null || trouble.what === 'copy') return null;
  return t.sauvegardes.perte(trouble.lastSavedAt === null ? null : when(trouble.lastSavedAt));
}

/** Notifications (UX 2.5 et 3.6). « a quitté Duo » est provisoire (M-16, variante à écrire). */
/** `save`: partie que l'hôte vient de choisir; `null`: partie neuve; absent: Duo 0.4 en face. */
export function toastText(kind: ToastKind, name: string, save?: string | null): string {
  switch (kind) {
    case 'joined':
      return `${name} a rejoint le salon.`;
    case 'left-salon':
      return `${name} a quitté le salon.`;
    case 'left-broken':
      return fr`Le jeu est abîmé sur l'ordinateur ${de(name)} : ${name} a quitté le salon, le temps de le réparer.`;
    case 'left-held':
      return fr`Un autre programme retient le jeu sur l'ordinateur ${de(name)} : ${name} a quitté le salon, le temps que cela se débloque.`;
    case 'closed-held':
      return fr`Un autre programme retient le jeu sur l'ordinateur ${de(name)} : le salon s'est fermé, le temps que cela se débloque.`;
    case 'closed-broken':
      return fr`Le jeu est abîmé sur l'ordinateur ${de(name)} : le salon s'est fermé, le temps de le réparer.`;
    case 'closed-salon':
      return `${name} a fermé le salon.`;
    case 'asked-wait':
      return fr`${name} a demandé d'attendre.`;
    case 'other-save':
      if (save === undefined) return `${name} a choisi une autre sauvegarde.`;
      return save === null
        ? fr`${name} a choisi une nouvelle partie. L'ancienne sera mise de côté, pas effacée. Redis « C'est parti » quand tu es d'accord.`
        : fr`${name} a choisi « ${save} ». Redis « C'est parti » quand tu es d'accord.`;
    case 'paired':
      return t.rattachement.relies;
    case 'paired-apart':
      return t.rattachement.reliesApart(name);
    case 'pairing-refused':
      return t.rattachement.refuse;
    case 'pairing-gone':
      return t.rattachement.parti(name);
    case 'memory-held':
      return t.rattachement.memoireTenue;
    case 'memory-remade':
      return t.rattachement.memoireRefaite;
    case 'save-changed':
      return save === undefined || save === null
        ? fr`La partie proposée a changé : c'est une nouvelle partie. Dites « C'est parti » quand vous êtes d'accord.`
        : fr`La partie proposée a changé : vous continuez « ${save} ». Dites « C'est parti » quand vous êtes d'accord.`;
    case 'save-unchanged':
      return fr`Le changement de sauvegarde n'a pas pu s'enregistrer. Vous gardez la même partie : essaie encore.`;
    case 'saved-late':
      return fr`Finalement, la fin de la partie est bien enregistrée.`;
    case 'join-late':
      return fr`${name} ne répond pas en ce moment. Réessaie dans un instant.`;
    case 'back':
      return `${name} est de retour.`;
    case 'stopped-match':
      return `${name} a arrêté la partie.`;
    case 'quit-duo':
      return `${name} a quitté Duo.`;
  }
}

/**
 * Notifications des jeux installés (UX 7.4). La mise à jour s'écrit sans accord
 * avec le nom du jeu, dont le genre n'est pas connu (« La Petite Ligne », « Jeu témoin »).
 */
export function gameToastText(kind: GameToastKind, game: string, version: string): string {
  switch (kind) {
    case 'game-updated':
      return fr`${game} : mise à jour installée (version ${version}).`;
    case 'game-older':
      return fr`${game} est revenu à la version ${version}. Duo remettra la plus récente dès qu'il le pourra.`;
    case 'game-older-parked':
      return fr`${game} est revenu à la version ${version}. La plus récente attend « Réessayer » dans la bibliothèque.`;
    case 'game-installed':
      return fr`Nouveau jeu : ${game} est dans la bibliothèque.`;
    case 'install-invalid':
      return fr`Ce fichier n'est pas un jeu Duo valide : rien n'a été installé.`;
    case 'install-not-newer':
      return fr`Tu as déjà ${game} en version ${version}, rien à installer.`;
    case 'install-older':
      return fr`Ce fichier est plus ancien que ta version ${version} ${de(game)}. Choisis un fichier de la version ${version}, ou plus récente.`;
    case 'install-unsupported':
      return fr`${game} demande une version plus récente de Duo.`;
    case 'install-busy':
      return fr`Sors du salon ou termine la partie avant d'installer un jeu.`;
    case 'install-failed':
      return fr`L'installation n'a pas abouti. Vérifie la place sur le disque, puis réessaie.`;
    case 'install-settling':
      return fr`${game} est installé (version ${version}), mais un autre programme retient ses fichiers, souvent l'antivirus. Duo le montrera dès qu'il pourra le lire.`;
    case 'install-held':
      return fr`L'installation n'a pas abouti : un autre programme retient les fichiers, souvent l'antivirus. Attends un instant, puis réessaie.`;
    case 'install-error':
      return fr`L'installation n'a pas abouti. Réessaie ; si cela recommence, redémarre l'ordinateur.`;
    case 'game-repaired':
      return fr`${game} était abîmé sur cet ordinateur : Duo l'a réparé. Vos sauvegardes n'ont pas bougé.`;
    case 'archive-not-kept':
      return fr`Le jeu ${game} est installé, mais Duo n'a pas pu garder sa copie de secours : s'il s'abîme, il faudra Internet pour le réparer.`;
    case 'game-unreadable':
      return game === ''
        ? t.bibliotheque.illisible
        : fr`Le jeu ${game} est abîmé sur cet ordinateur. ${t.abime.sauvegardes} La bibliothèque dit quoi faire.`;
    case 'game-held':
      return fr`Un autre programme retient les fichiers ${de(game)}, souvent l'antivirus. Duo réessaie tout seul. ${t.abime.sauvegardes}`;
    case 'game-newer-held':
      return fr`${t.abime.recenteTenue(game)} ${t.abime.sauvegardes} ${t.abime.enAttendant(version)}`;
    case 'game-released':
      return fr`C'est débloqué : ${game} est de nouveau prêt.`;
    case 'game-released-join':
      return fr`C'est débloqué : ${game} est de nouveau prêt. Tu peux rejoindre le salon.`;
    case 'game-newer-unreadable':
      return fr`Une version plus récente ${de(game)} est abîmée sur cet ordinateur. ${t.abime.sauvegardes} En attendant, tu joues à la version ${version}.`;
    case 'game-settings-failed':
      return fr`${game} : tes réglages n'ont pas pu être enregistrés sur cet ordinateur.`;
  }
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  Space: 'Espace',
  Enter: 'Entrée',
  Escape: 'Échap',
  Tab: 'Tab',
  Backspace: 'Retour arrière',
  ShiftLeft: 'Maj',
  ShiftRight: 'Maj',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt Gr',
  MetaLeft: 'Cmd',
  MetaRight: 'Cmd',
  ArrowUp: 'Flèche haut',
  ArrowDown: 'Flèche bas',
  ArrowLeft: 'Flèche gauche',
  ArrowRight: 'Flèche droite',
};

export const MOUSE_NAMES = {
  left: 'Clic gauche',
  right: 'Clic droit',
  middle: 'Clic molette',
  'wheel-up': 'Molette vers le haut',
  'wheel-down': 'Molette vers le bas',
} as const;

/**
 * Libellé d'une touche (`KeyboardEvent.code`) selon la disposition réelle du clavier
 * (`navigator.keyboard.getLayoutMap()`): `KeyW` s'affiche Z sur un clavier AZERTY.
 */
export function keyLabel(code: string, layout: ReadonlyMap<string, string> | null): string {
  const named = KEY_NAMES[code];
  if (named !== undefined) return named;
  const fromLayout = layout?.get(code);
  if (fromLayout !== undefined && fromLayout.trim() !== '') return fromLayout.toUpperCase();
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter !== undefined) return letter;
  const digit = /^Digit(\d)$/.exec(code)?.[1];
  return digit ?? code;
}

/** Raccourci du plein écran: celui du menu sur Mac, F11 ailleurs (fenêtre principale). */
export function fullscreenKey(platform: 'darwin' | 'win32' | 'linux'): string {
  return platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11';
}
