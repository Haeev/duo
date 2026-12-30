/**
 * Textes de l'histoire à l'écran: fin de chapitre et consignes des scènes à deux (tutoiement).
 * Espace insécable (U+00A0) avant « : ; ! ? ». `{nom}`, `{n}`: valeurs remplies à
 * l'affichage (`fill`); la logique n'écrit aucun texte.
 */
export const HISTOIRE_TEXTS = {
  end: {
    eyebrow: 'Fin du chapitre',
    continue: 'Continuer',
    waiting: 'On attend {nom}',
    waitingHint: 'La suite arrive dès que {nom} a continué.',
    otherDone: 'a fini de lire',
    otherReading: 'lit encore',
    you: 'Toi',
    youDone: 'tu as fini de lire',
    youReading: 'tu lis',
  },
  scene: {
    label: 'Consigne',
    role: 'Ton rôle : {role}',
    you: 'Toi',
    /** Verbe du geste, à côté de la touche ou du point. */
    verb: {
      hold: 'Tiens enfoncée',
      holding: 'Continue, ne lâche pas',
      press: 'Appuie',
      pressed: 'Appuyé',
      stand: 'Va sur le point marqué',
      standing: 'Reste là',
      choose: 'Choisis avec les touches',
      choosing: 'Choisit',
    },
    away: 'à {n} m',
    /** Pour un lecteur d'écran: où est le point à rejoindre, puis qu'on y est. */
    way: 'Le point est {cote}, à {n}\u00a0m',
    there: 'Tu y es',
    state: { idle: 'Pas encore', active: 'En cours', done: 'Fait' },
    otherIdle: 'Pas encore',
    otherActive: 'En cours',
    otherDone: 'Fait',
    togetherWait: 'À faire en même temps que {nom}',
    togetherNow: 'Ensemble !',
    done: 'Fait',
    /** Messages courts après un événement de geste. */
    events: {
      lost: 'Pas en même temps : on reprend',
      expiredMe: 'Trop tôt : attends {nom}',
      expiredOther: '{nom} a appuyé trop tôt',
      wrongMe: 'Pas celle-là. Parlez-en à deux.',
      /** Personne n'essaie le geste depuis un moment (question 75, mots validés par le client). */
      clockRuns: 'L’heure repart. Prenez votre temps, elle s’arrêtera dès que vous essaierez.',
      /** De même après des minutes d'essais ratés: le prochain n'arrête pas forcément l'heure. */
      clockRunsOn: 'L’heure repart, mais rien ne presse : continuez d’essayer.',
      wrongOther: '{nom} vient d’essayer : regarde ce que ça fait',
    },
    /**
     * Bien après l'heure, avant que la scène ne s'arrête: ce que chacun peut faire (`LastCall`),
     * suivi d'`again`: quand elle reviendra.
     */
    lastCall: {
      finish: {
        both: 'L’heure est passée : finissez maintenant',
        alone: 'L’heure est passée : finis maintenant',
      },
      go: {
        marked: 'L’heure est passée : va au point marqué',
        plain: 'L’heure est passée : fais ce que dit la consigne',
      },
      back: {
        both: 'L’heure est passée : revenez au point marqué',
        alone: 'L’heure est passée : reviens au point marqué',
      },
      /** Aucun point n'est marqué à l'écran: la consigne dit quoi faire, parfois ailleurs. */
      backPlain: {
        both: 'L’heure est passée : revenez faire ce que dit la consigne',
        alone: 'L’heure est passée : reviens faire ce que dit la consigne',
      },
      call: 'L’heure est passée : appelle {nom}, la scène l’attend',
      wait: 'L’heure est passée : {nom} doit finir maintenant',
    },
    /** `{retour}`: « rendez-vous l'an prochain, le 13 de l'hiver (jour 111), à 10 h » (`quetes/retour.ts`). */
    again: {
      same: ', sinon {retour}.',
      /** L'ouverture d'une fête emporte tout le reste. */
      opening: '. Sinon, fête manquée : {retour}.',
      /** Aucune heure n'est dite. */
      none: ', sinon tout s’arrête.',
    },
    /** La même chose pour une scène rangée derrière une autre: sa carte n'est plus à l'écran. */
    pausedCall: {
      /** Aller à son rendez-vous la rouvre. */
      mine: '« {titre} » : l’heure est passée. {consigne}',
      /** De même, mais c'est lui, ou eux deux, qui tiennent la scène en cours à leur poste. */
      mineHolding: '« {titre} » : l’heure est passée. Quitte « {autre} ». {consigne}',
      bothHolding: '« {titre} » : l’heure est passée. Quittez « {autre} ». {consigne}',
      /** De même, mais l'autre tient la scène en cours. */
      mineHeld: '« {titre} » : l’heure est passée. {consigne} {nom} doit quitter « {autre} »',
      /** Sa part est faite: tout dépend de l'autre, et de sa consigne. */
      other: '« {titre} » : l’heure est passée. Appelle {nom}, la scène l’attend : « {consigne} »',
      /** De même, et c'est lui qui bloque: il tient la scène en cours à son poste. */
      otherHeld:
        '« {titre} » : l’heure est passée. Quitte « {autre} » et appelle {nom}, la scène l’attend : « {consigne} »',
      /** Aucun rendez-vous ne la rouvre: elle reprend quand celle qui se joue est finie. */
      after:
        '« {titre} » : l’heure est passée. Finissez « {autre} » avant {heure}, elle reprendra ensuite',
      /** De même pour une scène de fête: la date qui suit prend la place. */
      afterFeast: '« {titre} » : l’heure est passée. Finissez « {autre} » avant {heure}',
      /** Rien ne la rouvre à temps. */
      over: '« {titre} » : l’heure est passée, la scène s’arrête bientôt',
    },
    pausedAgain: {
      same: ' Sinon, {retour}.',
      opening: ' Sinon, fête manquée : {retour}.',
      none: '',
    },
    gauge: 'Avancement de {nom}',
    pin: 'Point à atteindre',
  },
  /** Un habitant met fin à la conversation: sa rame l'attend, ou il rentre à pied. */
  farewell: {
    line: '{nom} : « {texte} »',
    train: 'Mon train part. À bientôt.',
    foot: 'Je rentre. À bientôt.',
    /** Relu trop tard, l'écran qui le cachait refermé. */
    gone: {
      train: '{nom} n’est plus là : son train est reparti.',
      foot: '{nom} n’est plus là : c’était l’heure de rentrer.',
    },
  },
  /** Une scène à heure s'est abandonnée: l'heure est passée et plus personne n'y était. */
  missed: {
    away: '« {titre} » : l’heure est passée. {suite}',
    /** Quelqu'un y est encore, mais elle n'est pas finie et l'heure est loin. */
    late: '« {titre} » : l’heure est passée avant la fin. {suite}',
    /** L'ouverture d'une fête n'a pas été jouée: ses heures sont passées sans le duo. */
    never: '{nom} : l’heure est passée. {suite}',
    /** De même pour sa clôture: l'ouverture a été vue, la récompense part. */
    closing: '{nom} : l’heure de la clôture est passée. {suite}',
    noReward: 'Pas de récompense cette fois : {retour}.',
    /** Au réveil: ce que la nuit dormie a fait perdre. */
    slept: {
      opening: 'Hier, {nom} : vous avez dormi sans voir l’ouverture. {suite}',
      closing: 'Hier, {nom} : vous avez dormi sans voir la clôture. {suite}',
      scene: 'Hier, « {titre} » : vous avez dormi avant la fin. {suite}',
    },
    /** `{Retour}`: la même formule, en début de phrase. */
    again: '{Retour}, pour tout recommencer.',
    opening: 'Ni vote, ni clôture, ni récompense cette fois : {retour}.',
  },
  /** Un joueur se couche un jour de fête: ce que dormir à deux ferait perdre. */
  bed: {
    opening:
      '{nom} : ce n’est pas fini. L’ouverture se joue avant {fin}. Dormir à deux, c’est la manquer.',
    closingLater:
      '{nom} : ce n’est pas fini. La clôture commence à {debut}. Dormir à deux, c’est la manquer.',
    closing:
      '{nom} : ce n’est pas fini. La clôture se joue avant {fin}. Dormir à deux, c’est la manquer.',
    /** Sa scène est commencée, en cours ou rangée: son heure limite ne compte plus. */
    begun:
      '{nom} : ce n’est pas fini. « {titre} » a commencé. Dormir à deux, c’est en manquer la fin.',
    /** La clôture est vue, mais une étape de la fête reste ouverte. */
    step: '{nom} : il reste une étape au carnet, avant {fin}. Dormir à deux, c’est manquer la récompense cette fois.',
  },
  /** Répliques des scènes (bandeau bas, même habillage que le dialogue). */
  line: {
    label: 'Réplique de la scène',
    sceneEyebrow: 'Scène',
    you: 'Toi',
    narrator: 'Récit',
    /** Réplique adressée à ce seul joueur (scène à deux rôles). */
    onlyYou: 'Rien que pour toi',
    meRead: 'lu',
    meReading: 'tu lis',
    otherRead: 'a lu',
    otherReading: 'lit encore',
    /** Tu as lu, l'autre pas encore: la suite attend. */
    waiting: 'On attend {nom}',
    /** La réplique ne s'adresse qu'à l'autre joueur. */
    otherOnly: '{nom} lit sa réplique',
    otherOnlyHint: 'La scène reprend dès que {nom} a lu.',
    next: 'Suite',
  },
} as const;
