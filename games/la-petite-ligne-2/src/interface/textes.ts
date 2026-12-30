/**
 * Tous les textes de l'interface, en français, qui tutoient. La logique n'en écrit aucun: elle
 * lit ce fichier. `{nom}`, `{lieu}`, `{n}`, `{max}`, `{montant}`: valeurs remplies à l'affichage.
 */
import type { ExchangeRefusal } from '../simulation/dialogues/echanges';
export const TEXTS = {
  clock: {
    /** Pour un lecteur d'écran, quand l'argent change. */
    purse: '{gain}. Bourse\u00a0: {montant}',
    day: 'Jour {n}',
    sleep: 'Tu peux dormir',
    label: 'Jour {n}, {heure}. Bourse : {montant}.',
    weather: {
      clear: 'Beau temps',
      overcast: 'Ciel couvert',
      rain: 'Pluie',
      mist: 'Brume',
      snow: 'Neige',
      storm: 'Orage',
    },
  },
  needs: {
    hunger: 'Faim',
    sleep: 'Sommeil',
    hygiene: 'Hygiène',
    /** Aide de la jauge d'hygiène quand le meuble pour se laver est rangé. `{meuble}`: son nom, en minuscules. */
    washStowed: 'Pose le {meuble} dans la maison pour te laver',
    state: {
      blocked: 'à zéro',
      low: 'basse',
      neutral: 'correcte',
      bonus: 'en forme, bonus',
    },
  },
  toolbar: {
    label: 'Barre d’outils',
    empty: 'Case vide',
  },
  prompt: {
    board: 'Monter',
    boardTo: 'Monter vers {lieu}',
    tramAsleep: 'Plus de tram avant {heure}',
    unboard: 'Descendre',
    skipTrip: 'Passer le trajet',
    /** Un plat en main et rien à viser: la touche d'action le mange. */
    eat: 'Manger',
    waitOther: 'On attend {nom}',
  },
  /** Raison d'un refus (clé de la simulation): 4 mots au plus. */
  refusals: {
    'air-not-ready': 'Air sans partition',
    'air-unknown': 'Air pas encore appris',
    'already-cooking': 'Déjà en cuisine',
    'already-sharp': 'Déjà bien affûté',
    'already-watered': 'Déjà arrosé',
    'bag-not-bigger': 'Pas plus grand',
    'bed-taken': 'Lit déjà pris',
    busy: 'Tu es occupé·e',
    'cannot-cook': 'Rien à cuisiner',
    'cannot-repair': 'Pas réparable',
    'cannot-sharpen': 'Pas affûtable',
    'cannot-upgrade': 'Pas améliorable',
    'chest-empty': 'Le coffre est vide',
    'chest-full': 'Le coffre est plein',
    'deco-blocks-path': 'Bloque le passage',
    'deco-door': 'Devant une porte',
    'deco-empty-hands': 'Rien en main',
    'deco-hands-full': 'Mains prises',
    'deco-held-by-other': 'L’autre le tient',
    'deco-in-use': 'Déjà utilisé',
    'deco-no-surface': 'Pas de support',
    'deco-no-wall': 'Il faut un mur',
    'deco-no-back-wall': 'Dos contre un mur',
    'deco-no-side-wall': 'Un côté au mur',
    'deco-no-against': 'Contre un mur',
    'deco-not-near': 'Trop loin',
    'deco-too-many': 'Déjà un ici',
    'deco-not-decorating': 'Pas en mode déco',
    'deco-not-empty': 'Pas vide',
    'deco-not-home': 'Pas chez toi',
    'deco-not-in-stock': 'Plus en réserve',
    'deco-outside': 'Hors du logement',
    'deco-overlap': 'Place déjà prise',
    'deco-room-not-ready': 'Pièce pas prête',
    'deco-surface-busy': 'Déjà occupé',
    'deco-wall': 'Contre un mur',
    'deco-wrong-room': 'Pas dans cette pièce',
    'deco-wrong-zone': 'Pas ici',
    'door-locked': 'Porte fermée',
    'empty-hands': 'Rien en main',
    'empty-slot': 'Case vide',
    'feeder-full': 'Mangeoire pleine',
    'fish-no-water': 'Pas d’eau ici',
    'exhausted-hunger': 'Trop faim, mange d’abord',
    'exhausted-sleep': 'Épuisé·e, allonge-toi d’abord',
    'fish-none': 'Rien ne mord',
    'gift-already-today': 'Déjà offert aujourd’hui',
    gone: 'Plus là',
    // Jamais écrit: la bulle clignote (`hud.blink`).
    late: 'Appuie encore',
    'meal-busy': 'Repas déjà servi',
    'missing-ingredients': 'Il manque des ingrédients',
    'missing-item': 'Il te manque l’objet',
    'missing-materials': 'Il manque des matériaux',
    'instrument-too-simple': 'Instrument trop simple',
    'music-playing': 'Air en cours',
    'partner-loading': 'L’autre ouvre encore sa partition',
    'need-instrument': 'Il faut un instrument',
    'need-tuner': 'Il faut un diapason',
    'need-rod': 'Il faut une canne',
    'needs-axe': 'Il faut une hache',
    'needs-camera': 'Il faut un appareil',
    'needs-can': 'Il faut un arrosoir',
    'needs-hammer': 'Il faut un marteau',
    'needs-net': 'Il faut un filet',
    'needs-rod': 'Il faut une canne',
    'needs-seed': 'Prends des graines',
    'needs-spade': 'Il faut une bêche',
    'needs-tilling': 'Bêche d’abord',
    'nest-empty': 'Nid vide',
    'no-face-yet': 'Tu n’as pas encore de visage',
    'no-feed': 'Pas de grain',
    'no-line': 'Pas de train par là',
    'no-more-plots': 'Plus de parcelle',
    'no-slot': 'Pas de case',
    'no-target': 'Rien ici',
    'no-tool-in-hand': 'Prends un outil',
    'no-train-now': 'Pas de train maintenant',
    'no-work': 'Rien à faire ici',
    'not-a-bag': 'Pas un sac',
    'not-a-meal': 'Pas un repas',
    'not-edible': 'Ça ne se mange pas',
    'not-enough-money': 'Pas assez d’argent',
    'not-furniture': 'Pas un meuble',
    'not-here': 'Pas à ce poste',
    'not-hungry': 'Tu n’as plus faim',
    'not-needed': 'Pas besoin',
    'not-on-platform': 'Va sur le quai',
    'not-ripe': 'Pas encore mûr',
    'not-stuck': 'Tu n’es pas coincé·e',
    'not-together': 'Il faut être deux',
    'not-yet': 'Pas encore',
    'not-yet-back': 'Pas encore repoussé',
    'nothing-now': 'Rien pour l’instant',
    'nothing-to-learn': 'Rien à apprendre',
    'nothing-to-say': 'Rien à dire',
    'nothing-to-water': 'Rien à arroser',
    'order-pending': 'Commande déjà en cours',
    'other-destination': 'L’autre va ailleurs',
    'other-kitchen': 'Cuisine déjà prise',
    'other-missing-item': 'L’autre n’a pas l’objet',
    'other-not-enough-money': 'L’autre n’a pas assez',
    'other-pockets-full': 'Ses poches sont pleines',
    'piece-locked': 'Tenue pas encore gagnée',
    'plot-taken': 'Déjà semé',
    'pockets-full': 'Poches pleines',
    'purse-full': 'Bourse pleine',
    'recipe-unknown': 'Recette inconnue',
    refused: 'Pas possible',
    'room-already-paid': 'Déjà payé',
    'room-done': 'Pièce finie',
    'room-missing-materials': 'Il manque des matériaux',
    'room-needs-other': 'Une autre pièce avant',
    'room-not-paid': 'Pas encore payé',
    'room-nothing-to-give': 'Rien à apporter',
    'room-story-not-yet': 'Pas encore',
    'seat-taken': 'Place prise',
    'shelter-full': 'Abri plein',
    'archive-desk-full': 'Pupitre plein',
    'archive-desk-taken': 'Place déjà prise',
    'archive-hint-later': 'Encore un instant',
    'archive-no-pick': 'Choisis d’abord un détail',
    'archive-on-site': 'Consultation sur place',
    'archive-on-the-way': 'Encore en route',
    'service-cooking': 'Ça cuit encore',
    'service-done-today': 'Déjà fait aujourd’hui',
    'service-hands-full': 'Mains prises',
    'service-hours': 'Pas à cette heure-ci',
    'service-locked': 'Parle d’abord au patron',
    'service-no-garnish': 'Plus de garniture coupée',
    'service-no-plate': 'Plus d’assiette propre',
    'service-partner-busy': 'L’autre a les mains prises',
    'service-pass-full': 'Passe-plat plein',
    'service-post-taken': 'Poste déjà pris',
    'service-too-late': 'Le service est parti',
    'shop-closed': 'C’est fermé',
    'desk-empty': 'Personne au guichet',
    'skittles-busy': 'Partie en cours',
    'skittles-hours': 'Planche fermée à cette heure',
    'skittles-keeper': 'Personne ne tient le jeu',
    'skittles-locked': 'Pas encore',
    'skittles-weather': 'Planche bâchée par ce temps',
    'stack-full': 'Pile pleine',
    'store-full': 'Plus de place',
    'story-item': 'Objet d’histoire, gardé',
    'quest-meal': 'L’histoire en a besoin',
    'too-dirty': 'Lave-toi d’abord, à la pompe ou chez toi',
    'too-far': 'Trop loin',
    'train-due': 'Un train arrive',
    'tram-drop': 'Rien ne se pose dans la rame',
    'tram-gone': 'Trop tard, la rame est partie',
    'tram-doors': 'Les portes sont fermées',
    'tram-line-closed': 'Pas encore: appuie pour savoir pourquoi',
    'tram-nowhere': 'Cette ligne ne mène encore nulle part',
    'tram-no-fare': 'Il te faut un ticket',
    'tram-here': 'La rame est à quai: monte',
    'tram-asleep': 'Plus de tram ce soir',
    'tram-stop-closed': 'On ne descend pas ici',
    'tram-to-depot': 'Cette rame rentre au dépôt',
    'vehicle-moving': 'Ça roule encore',
    'too-fast': 'Trop vite',
    'tool-too-weak': 'Outil trop faible',
    'train-gone': 'Le train est parti',
    'unknown-plan': 'Plan inconnu',
    'wrong-season': 'Pas la saison',
    'wrong-station': 'Pas le bon poste',
    // Briques de la rue (`simulation/rue/`).
    'already-waiting': 'Tu attends déjà',
    'fed-today': 'Déjà nourris aujourd’hui',
    'no-window': 'Vitrine vide',
    'nothing-playing': 'Rien ne joue',
    'nothing-to-give': 'Rien à leur donner',
    'wishes-full': 'Liste d’envies pleine',
  } as Readonly<Record<string, string>>,
  refusalDefault: 'Pas possible',
  notices: {
    /** Un écran demandé dont le code n'est pas encore chargé (`a-la-demande.ts`). */
    screen: {
      waiting: 'Ça arrive…',
      giveUp: '{touche} : laisser tomber',
      /** Aux quilles, une boule déjà partie. */
      giveUpStaked: '{touche} : laisser tomber, ta mise reste en jeu',
      retry: 'Ça tarde à s’ouvrir : nouvel essai',
      lost: 'Impossible d’ouvrir {quoi}. La partie continue : réessaie dans un moment',
      /** Une partie de quilles vécue sans son écran. */
      skittles: {
        refunded: 'La partie de quilles s’arrête : ta mise est rendue',
        stopped: 'La partie de quilles s’arrête',
        refundedHere: 'Le jeu de quilles ne s’ouvre pas chez toi : ta mise est rendue',
        stoppedHere: 'Le jeu de quilles ne s’ouvre pas chez toi : la partie s’arrête',
        refundedThere: 'Le jeu de quilles ne s’est pas ouvert chez {nom} : ta mise est rendue',
        stoppedThere: 'Le jeu de quilles ne s’est pas ouvert chez {nom} : la partie s’arrête',
        invited: '{nom} lance une partie de quilles : {touche} au tonneau pour jouer aussi',
        leftStaked:
          'Le jeu de quilles ne s’ouvre pas chez toi : la partie continue, ta mise reste en jeu',
        left: 'Le jeu de quilles ne s’ouvre pas chez toi : la partie continue sans toi',
        over: 'La partie de quilles est finie, sans lot cette fois',
        won: 'La partie de quilles est finie : ta part du lot, {montant}',
      },
      names: {
        notebook: 'le carnet',
        store: 'le rangement',
        shop: 'la boutique',
        workshop: 'l’atelier',
        order: 'la commande',
        worksite: 'le chantier',
        street: 'la lecture',
        editor: 'l’éditeur de personnage',
        deco: 'le mode déco',
        kitchen: 'la cuisine',
        stage: 'la partition',
        coop: 'la basse-cour',
        fishing: 'l’écran de pêche',
        skittles: 'le jeu de quilles',
      },
    },
    pocketsFull: 'Poches pleines',
    chestIn: 'Coffre : {montant}',
    otherLoading: '{nom} charge encore',
    otherSleeping: '{nom} veut dormir',
    youSleepWait: 'On attend {nom}',
    otherAtTrain: '{nom} t’attend au train',
    otherLeftTrain: '{nom} a quitté le train',
    given: '{nom} te donne {objet}',
    /** Un des dons d'une même ligne, et ce qui n'y tient pas. */
    givenItem: '{objet}\u00a0×\u00a0{n}',
    givenMore: ', et {n} autres objets',
    givenOneMore: ', et un autre objet',
    toolBlunt: 'Outil émoussé',
    /** Décision à deux (`decision_changed`): l'autre a choisi, deux avis, décision prise. */
    decision: {
      waiting: '{nom} a dit son choix : à toi de dire le tien',
      split:
        '«\u00a0{decision}\u00a0»\u00a0: deux avis différents. Parlez-en\u00a0: l’un de vous peut changer le sien.',
      agreed: '«\u00a0{decision}\u00a0»\u00a0: c’est décidé, à deux',
    },
    /**
     * Rappel durable d'une décision à deux ouverte (bandeau du HUD et onglet Quêtes du carnet):
     * `{titre}` de la suite, `{nom}` de l'autre joueur, `{choix}`, `{mien}`, `{sien}`: les mots du
     * dialogue, `{habitant}`: à qui le dire.
     */
    decisionReminder: {
      head: 'Décision à deux : {titre}',
      theirs: '{nom} a choisi « {choix} ». À toi : dis ton choix à {habitant}.',
      mine: 'Tu as choisi « {choix} ». {nom} n’a pas encore dit le sien à {habitant}.',
      split:
        'Toi : « {mien} ». {nom} : « {sien} ». Parlez-en. Si tu changes d’avis, dis-le à {habitant}\u00a0: un seul de vous deux suffit.',
      nobody: 'l’habitant concerné',
      /** Le rappel lu, replié: la suite, qui a dit quoi, puis à qui de jouer. */
      short: {
        title: '{titre}\u00a0:',
        theirs: { said: '{nom} dit «\u00a0{choix}\u00a0».', turn: 'À toi\u00a0: vois {habitant}.' },
        mine: { said: 'tu dis «\u00a0{choix}\u00a0».', turn: 'À {nom} de voir {habitant}.' },
        split: { said: '', turn: 'pas d’accord. Parlez-en, puis vois {habitant}.' },
      },
    },
    /** Récompense qui n'est pas un objet (`reward_given`), par nature. */
    reward: {
      recipe: 'Nouvelle recette : {nom}',
      plan: 'Nouveau plan : {nom}',
      piece: 'Nouvelle pièce dans ta garde-robe : {nom}',
    },
    /**
     * Étape franchie par l'autre joueur (`etape-franchie.ts`): une annonce close par un point, le
     * fait, puis où lire la conversation que celui-ci n'a pas entendue.
     */
    step: {
      done: 'Étape franchie dans «\u00a0{suite}\u00a0».',
      doneBare: 'Étape franchie.',
      doneBy: 'Étape franchie par {nom}.',
      doneByIn: 'Étape franchie par {nom} dans «\u00a0{suite}\u00a0».',
      /** Les deux l'ont faite ensemble, ou chacun sa part. */
      together: 'Étape franchie à deux dans «\u00a0{suite}\u00a0».',
      togetherBare: 'Étape franchie à deux.',
      /** Étape à conversation sans texte à elle: qui a parlé à qui. */
      spoke: '{nom} a parlé {habitant}.',
      /** Plusieurs étapes en une ligne, avec les faits de toutes: leur nombre d'abord. */
      count: '{n} étapes franchies.',
      countBy: '{n} étapes franchies par {nom}.',
      countTogether: '{n} étapes franchies à deux.',
      countShort: '{n} étapes\u00a0:',
      /** Un seul fait pour plusieurs étapes; `Short` et `Colon`: pour un fait long. */
      one: '{n} étapes franchies, dont celle-ci.',
      oneBy: '{n} étapes franchies par {nom}, dont celle-ci.',
      oneTogether: '{n} étapes franchies à deux, dont celle-ci.',
      oneShort: '{n} étapes, dont celle-ci.',
      oneColon: '{n} étapes, dont\u00a0:',
      several: '{n} étapes franchies dans {suites}.',
      /** Jamais « relire »: ce joueur n'a pas entendu la conversation. */
      toRead: 'À\u00a0lire\u00a0au\u00a0carnet\u00a0({touche}).',
      toReadIn: 'À\u00a0lire\u00a0au\u00a0carnet\u00a0({touche})\u00a0: {suites}.',
      /** Un titre de suite dans ces lignes, et ce qui suit les premiers s'il y en a d'autres. */
      title: '«\u00a0{suite}\u00a0»',
      others: ' et d’autres',
    },
    /** Premier refus d'un plat gardé pour l'histoire, une fois (`astuce-plat-garde.ts`). */
    mealHint: 'Tu peux le manger depuis le carnet ({touche}).',
    /** Rappel de la course, une fois (`astuce-course.ts`); `{touche}` selon le clavier réel. */
    runHint: 'Maintiens {touche} pour courir (ça creuse un peu l’appétit)',
  },
  /** Indicateur d'un véhicule de voie (`vehicule.ts`). */
  vehicle: {
    pump: 'pomper',
    brake: 'frein',
    turn: 'changer de sens',
    leave: 'descendre',
    alone: 'Il manque ta moitié à bord',
    /** Pour un lecteur d'écran: le prochain arrêt, sans les mètres qui défilent. */
    nextSaid: 'Prochain arrêt\u00a0: {nom}',
    keySaid: '{touche}\u00a0: {verbe}',
    nextAt: '{nom} à {metres} m',
    then: '{ici}, puis {suite}',
    end: 'le bout de la voie',
  },
  /** Course de véhicule de voie, dans l'indicateur de la draisine (`{temps}`: « 1:05,2 »). */
  race: {
    cancel: 'annuler',
    target: '{nom} : {temps}',
    record: 'Votre record : {temps}',
    noRecord: 'Pas encore de record',
    next: 'Prochain passage : {nom}',
    finish: 'Arrivée : {nom}',
    set: 'Prêts',
    checkpoint: '{nom} en {temps}, on repart !',
    newRecord: 'Arrivés en {temps} : nouveau record !',
    firstTime: 'Arrivés en {temps} : votre premier temps.',
    arrived: 'Arrivés en {temps}. Votre record reste {record}.',
    cancelled: 'Course annulée.',
    left: 'Course abandonnée : il faut être deux à bord.',
    limit: 'Course abandonnée : le chrono a passé {temps}.',
  },
  /** Bulle d'une petite demande d'habitant (`{n}` exemplaires de `{objet}`). */
  request: {
    bubble: '{n} × {objet} ?',
    /** Pour un lecteur d'écran: qui demande. */
    said: '{nom} demande\u00a0: {n} × {objet}',
  },
  /** Huit côtés de l'écran, du haut et dans le sens horaire (`cote.ts`). */
  sides: [
    'en haut',
    'en haut à droite',
    'à droite',
    'en bas à droite',
    'en bas',
    'en bas à gauche',
    'à gauche',
    'en haut à gauche',
  ] as readonly string[],
  glance: {
    other: '{nom}, à {n} m',
    /** Pour un lecteur d'écran: l'autre et l'objectif, avec leur côté. */
    otherSaid: '{nom}, {cote}, à {n} m',
    questSaid: '{quoi}, {cote}, à {n} m',
    /** L'autre est entre deux quartiers: où et quand il descendra. */
    otherAway: '{nom}, en tram, de retour à {heure}',
    questSoon: 'Quête : bientôt',
  },
  dialogue: {
    provisional: 'Portrait provisoire',
    choices: 'Ta réponse',
    /** Sous les choix: la touche qui valide (Espace), ou Entrée pour une décision à deux. */
    choose: 'choisir',
    decide: 'décider à deux',
    choicesDecision: 'Décision à deux, {touche} pour décider',
    /** Pour un lecteur d'écran: les choix à leur arrivée, puis celui que l'on vise. */
    choicesSaid: '{titre}, {n} choix.',
    choiceSaid: '{i} sur {n}\u00a0: {choix}',
    choiceKey: '{touche}\u00a0: {verbe}.',
    /** Trop sale pour ce choix: la bulle de refus passerait sous la fenêtre, il le dit lui-même. */
    fails: 'Lave-toi d’abord, à la pompe ou chez toi',
    /** Option impossible pour l'instant: sa raison, écrite en clair (`{nom}`: l'autre joueur). */
    blocked: {
      'pockets-full': 'Poches pleines : fais de la place',
      'not-enough-money': 'Pas assez d’argent pour l’instant',
      'missing-item': 'Il te manque un objet',
      'other-pockets-full': 'Les poches de {nom} sont pleines',
      'other-not-enough-money': '{nom} n’a pas assez d’argent',
      'other-missing-item': 'Il manque un objet à {nom}',
    } as Readonly<Record<ExchangeRefusal, string>>,
    blockedDefault: 'Impossible pour l’instant',
    blockedLabel: 'Impossible',
    next: 'suite',
    close: 'fermer',
    speakerPlayer: 'Toi',
  },
  notebook: {
    label: 'Carnet',
    tabs: {
      bag: 'Sac',
      quests: 'Quêtes',
      villagers: 'Habitants',
      collections: 'Collections',
      strolls: 'Flâneries',
      board: 'Enquête',
      map: 'Carte',
      outfits: 'Tenues',
      settings: 'Réglages',
    },
    soon: 'À venir',
    soonLine: 'Cette page arrive bientôt.',
    noBag: 'Pas encore de sac',
    bagLabel: 'Sac de {n} cases',
    slotLabel: '{objet}, {n} sur {max}',
    slotFull: ', pile pleine',
    wear: 'Usure : {n} %',
    /** Accord d'un instrument (cahier 4.5): « juste », « un peu faux », « faux ». */
    tune: 'Accord : {mot}',
    count: '{n} sur {max}',
    eat: 'Manger',
    drop: 'Poser',
    give: 'Donner',
    equip: 'Équiper',
    stow: 'Ranger à la maison',
    stowDone: '{meuble}: rangé à la maison. Il t’attend dans le mode déco.',
    stowNotHome: 'Un meuble se range chez toi: rentre à la maison.',
    equipDone: '{sac} équipé : {n} cases.',
    equipDoneUnknown: 'Sac équipé.',
    equipSame: 'Tu portes déjà ce sac.',
    equipSmaller:
      'Ton sac a déjà {n} cases, celui-ci n’en a que {m}. Garde le tien ou donne celui-ci à l’autre.',
    scrollKeys: 'défiler',
    move: 'déplacer',
    tabsKeys: 'onglets',
    close: 'fermer',
    chest: 'Coffre commun',
    purse: 'Ta bourse',
    deposit: 'Verser',
    withdraw: 'Retirer',
    nothing: 'Choisis une case',
    /** Pour un lecteur d'écran: la pile prise attend sa place. */
    twinSaid: '{nom}, {i} sur {n}',
    /** Un refus qui arrive quand on vise déjà autre chose: il dit de quoi il parle. */
    lateRefusal: '{objet}\u00a0: {raison}',
    heldSaid: '{objet}, en main\u00a0: choisis où le poser',
  },
  /** « Déjà raconté »: relecture des conversations et des scènes, onglet Quêtes (`carnet/recits.ts`). */
  told: {
    title: 'Déjà raconté',
    open: 'Relire ({n})',
    /** Conversations que l'autre a entendues sans toi. */
    missedOne: '1 conversation entendue sans toi',
    missed: '{n} conversations entendues sans toi',
    /** Marque d'une suite dans la liste (`{n}` récits). */
    toRead: '{n} à lire',
    /** Près du numéro de page: ce qui reste à lire ailleurs, sur une page ou plusieurs. */
    toReadPage: '{page}, {n} à lire page {autre}',
    toReadPages: '{page}, {n} à lire, d’abord page {autre}',
    heardBy: 'Entendu par {nom}',
    heardBoth: 'Entendu par vous deux',
    talk: 'Conversation',
    scene: 'Scène à deux',
    /** Qui parlait, quand la partie ne l'a pas retenu. */
    oneOfYou: 'L’un de vous',
    /** Plusieurs réponses étaient possibles: elles sont toutes montrées. */
    eitherOr: 'On pouvait dire :',
    openKeys: 'relire',
    pickKeys: 'choisir',
    backKeys: 'retour aux quêtes',
  },
  store: {
    label: 'Rangement',
    mine: 'Tes affaires',
    furniture: 'Le meuble',
    put: 'ranger',
    take: 'reprendre',
  },
} as const;

/** Remplit `{clé}` dans un texte; « de » et « que » s'élident devant un prénom (« la canne d’Ada »). */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(
    /(?:\b(de|que) )?\{(\w+)\}/gi,
    (whole, link: string | undefined, key: string) => {
      const value = values[key];
      if (value === undefined) return whole;
      if (link === undefined) return String(value);
      // « y » (Yann, Yves) et les chiffres ne s'élident pas; œ et æ ne se décomposent pas.
      return /^[aeiouhœæ]/i.test(String(value).normalize('NFD'))
        ? `${link.slice(0, -1)}’${String(value)}`
        : `${link} ${String(value)}`;
    },
  );
}

export function refusalText(key: string): string {
  return TEXTS.refusals[key] ?? TEXTS.refusalDefault;
}

/** Raison écrite d'une option de dialogue impossible (`nom`: l'autre joueur, pour les raisons `other-`). */
export function blockedText(reason: ExchangeRefusal, otherName: string): string {
  return fill(TEXTS.dialogue.blocked[reason], { nom: otherName });
}
