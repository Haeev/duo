# Revue narrative d'Aubrune (rôle narrative-director, méthode review-all-gdds)

Date: 2026-12-05. Version publiée: 0.23.0. Périmètre: les trois actes d'Aubrune (suites `le-train-de-5h12`, `la-minute-d-ecart`, `ceux-qui-partent`), les suites secondaires, les dialogues et scènes, et les ponts vers Hautefonte et Combe-Veilleuse. Aucun fichier de code ou de données n'a été modifié.

## Méthode et limites

- Lus en entier ou en grande partie: `ecriture-actes-2-3.md`, `analyse-quetes-aubrune.md`, `points-mineurs-ecriture-2026-12-04.md`, `hautefonte/09-ponts-et-questions.md`, extraits de `cahier-des-charges.md` (CA-36, D20, 6.6) et de `combe-veilleuse/05` et `09`.
- Lus dans les données: `scenes/l-autorail-creme.json`, `en-voiture.json`, `la-dalle-des-lacombe.json`, `le-sac-postal.json`, `dialogues/lucie-lettre.json`, `firmin-apres.json`, `habitants/anatole.json`, structure de `quetes/ceux-qui-partent.json`.
- Non relu: les 108 dialogues d'actes 2 et 3 réplique par réplique, `ecriture-acte-1.md`, `robot-histoire.md`. Les constats sur ces parties sont donc des hypothèses.
- Hypothèse prudente: le contrat est le cahier 0.4.2; les écritures qui le précisent priment sur les notes plus anciennes.

## Verdict d'ensemble

**Solide, avec trois fils à solder avant Hautefonte.** L'histoire d'Aubrune est cohérente et tient sa promesse centrale: une minute d'écart qui est un deuil poli, trois lettres d'Émile qui servent de colonne vertébrale, un dénouement qui se voit (pendule, cloche, lanterne). La règle de ton (« chaque indice reçoit son explication dite par un habitant ») est tenue dans les documents. La décision du client sur le mot « fantôme » est respectée: `le-fantome-du-moulin` est une rumeur démentie (Barnabé, la brioche), et le seul vrai surnaturel (l'autorail crème et le Contrôleur) tombe dans le dernier chapitre de l'acte 3, ce qui est permis.

Les faiblesses sont de deux familles: des promesses posées à Aubrune que le reste de la ligne ne solde pas encore (dalle, marraine, indice dactylographié), et un rythme d'acte 2 et 3 qui repose trop sur des remises d'objets en chaîne.

Note: pas de bloquant narratif.

## Constats

### Important

**1. La dalle des Lacombe annonce un deuil que la suite ne solde pas.**
- Preuve: `scenes/la-dalle-des-lacombe.json` ("Pas d'Émile. Pas de date. Juste la place, laissée propre, comme un siège qu'on garde"). Les documents de Combe n'emploient « dalle » que comme vocabulaire (`combe-veilleuse/01-vision.md` l.102, `04` l.209), jamais comme scène de retrouvailles. Émile est vivant derrière la porte du château d'eau (`combe-veilleuse/05-suite-principale.md` l.214).
- Risque: Firmin fleurit chaque jeudi une pierre pour un oncle vivant, et le joueur ne le voit jamais corrigé. C'est la plus belle promesse d'Aubrune et elle reste sans écho.
- Proposition: ajouter à la scène de la Grande Veillée de Combe (05, l.380) une réplique d'Émile ou de Firmin sur la place laissée propre; au minimum un fait `aubrune.dalle.fleurie` lu à Combe.

**2. L'indice du « e » qui saute n'est pas planté à Aubrune.**
- Preuve: `hautefonte/09-ponts-et-questions.md` l.20 (document D13, « la même lettre e qui saute », annoncé comme « déjà dans le sac »). Recherche sans résultat sur « dactylo », « machine à écrire », « e qui saute » dans `donnees/lieux/aubrune` et `donnees-src`. `dialogues/lucie-lettre.json` donne le texte de la lettre 3 sans dire qu'elle est tapée.
- Risque: à Hautefonte, le joueur doit reconnaître un détail qu'il n'a jamais vu; la révélation de la signature « A. C. » perd son effet.
- Proposition: une phrase dans `lucie-lettre` ou `firmin-apres` (« Tapée à la machine, et le e boite un peu ») et, si l'objet existe, l'aspect de l'objet-lettre.

**3. Les ponts « à créer côté Aubrune » de Combe-Veilleuse n'existent pas.**
- Preuve: `combe-veilleuse/09-ponts-et-questions.md` l.22 (Ambroise et le `cran-d-arret`, dialogue `ambroise-cran`) et l.23 (Gaétan et le toit de l'église); `ls dialogues | grep cran` ne renvoie rien. Idem `marthe-carte` (Célestin Roux) et les deux coquilles de la flamme d'Aubrune de Firmin (l.286 de `05`).
- Risque: non bloquant (Combe a un repli: le cran vient du Contrôleur), mais D-33 et D-34 ne se jouent pas, et le crochet d'Ambroise, le plus joli, tombe.
- Proposition: les écrire avant ou avec Combe, en gabarit de dialogue d'après-dénouement (priorité 30, condition sur `aubrune.lanterne.allumee`).

**4. Trop de remises d'objets en chaîne dans l'acte 2 et le début de l'acte 3.**
- Preuve: `ecriture-actes-2-3.md` sections 2 et 3: bûches demandées à Basile (6), à Mado (2, puis 4 de frêne), à Firmin (5) et à Basile (8); radis, œufs, goujons, pierres plates (6). Le chapitre « Quatre conditions » pèse 2 h 10 sur les 3 h de l'acte; « Vingt âmes » compte 15 étapes en 1 h 37.
- Risque: le rythme émotionnel (la minute, Firmin, Honorine) est noyé dans des tâches de commerçant; deux joueurs qui ne cherchent pas à raconter peuvent finir sans retenir le fil.
- Proposition: pas de coupe de contenu; placer à intervalles fixes une réplique de rappel de l'enjeu (la pendule arrêtée) et grouper les remises du même fournisseur en une seule demande.

**5. Le secret de la marraine d'Honorine n'a pas de suite visible.**
- Preuve: `ecriture-actes-2-3.md` section 4 (« sa marraine partie depuis l'hiver »), `dialogues/honorine-train.json`; aucune mention de « marraine » dans `hautefonte/` ni dans `combe-veilleuse/` (recherche). `marthe-souvenir-marraine.json` existe, lien non vérifié.
- Hypothèse: la marraine est une présence possible parmi ceux qui attendent à Combe, ou un clin d'œil de Hautefonte.
- Proposition: l'auteur de Combe décide; si c'est voulu, l'écrire (idée au point 3 de `09`).

### Mineur

**6. Compte des habitants: 20 ou 21.** `cahier-des-charges.md` l.410 (21 à la fin) contre « Vingt âmes » (`ecriture-actes-2-3.md` section 10, point 1: 10 + vous deux + 3 + 5). L'écart (Rosalie et le Contrôleur) est expliqué ailleurs mais pas dans la scène `firmin-compte`. Proposition: une demi-phrase de Firmin (« sans compter ceux qui passent »).

**7. Verrous et défauts d'écriture notés en 2026-11-10 non rouverts.** `ecriture-actes-2-3.md` section 9 (point 1: habitant qui ne quitte pas son poste en conversation; point 2: verrous V2 contournables) date d'avant 0.23.0. Je n'ai pas pu vérifier s'ils sont corrigés. Si non, le dialogue d'Achille (« quitte le fournil pour la fosse ») et Jeanne (« file au tunnel ») se jouent avec la mauvaise personne présente.

**8. Mûres de Léon et d'Honorine hors saison.** Déjà connu (`analyse-quetes-aubrune.md`): non repris. Côté écriture, ajouter une réplique de patience dite par l'habitant (« reviens quand les ronces ont fleuri »).

### Idées

**9. Le Contrôleur comme guide de ligne.** `habitants/anatole.json` (arrivée conditionnée par `aubrune.autorail.en-gare`) est propre. Idée: une réplique d'adieu à Aubrune après le départ, à lire à Hautefonte comme à Combe pour que le même personnage change de ton selon la gare.

**10. Les rumeurs démenties comme motif.** Le fantôme du moulin (rumeur démentie) répond à la photo des « fenêtres » de Lucie: deux fausses pistes, deux explications aimables. À reprendre à Combe en inversant (la rumeur est vraie): le contraste est fort, il faut le préparer en laissant une phrase de Jeanne « je n'y crois pas, mais je note ».

## Ce qui est bien et ne doit pas bouger

- Les trois lettres d'Émile, dans l'ordre de l'embauche, de « Il reste la cave. » et de « Merci pour la lanterne. Bureau 512: frappez fort. »: un fil rouge lisible, qui sert d'amorce directe à Hautefonte (`lucie-lettre.json`, `hautefonte/09` l.20).
- Le secret de Firmin (il a tenu le registre six semaines, Émile est son oncle): le moment le plus tendre du personnage, et il explique pourquoi il occupe les joueurs ailleurs (`ecriture-actes-2-3.md` section 10, point 4).
- La pendule arrêtée sur 5 h 12 et la minute d'écart comme conflit à deux versions (Ambroise, Firmin) arbitré par Honorine, sans méchant.
- Les « explications raisonnables » (vent, gouttes sur l'objectif, camion de laitier, levure), qui tiennent la décision du client sur le surnaturel.
- Le fantôme du moulin comme fausse piste: titre conservé, apparition réelle à aucun moment, conforme à D20 et CA-36.
- Le Contrôleur qui n'arrive qu'après `aubrune.autorail.en-gare` (`anatole.json`, champ `arrives`): aucune fuite du vrai surnaturel avant le dernier chapitre de l'acte 3.
- Le repas « dos à dos » comme premier repas à deux, et la scène du sac postal (six plis, la sixième sans dos): écriture sobre, drôle, sans pathos.
- La table de raccord de `hautefonte/09-ponts-et-questions.md` section 1: les faits d'Aubrune y sont listés avec leur source, ce qui rend l'écart vérifiable.

## Ce qu'Aubrune prépare bien, et ce qu'elle oublie

| Pour | Préparé | Oublié ou fragile |
|---|---|---|
| Hautefonte | lettre d'embauche, ordre de mission, cartes de ligne, Rosalie et le dépôt, Firmin et les douze voies, Colette au pensionnat | le « e » qui saute (constat 2), la lettre de réponse de Lucie et le télégramme de Firmin (annoncés comme ajouts à valider) |
| Combe-Veilleuse | la lanterne rallumée, la montre d'Émile, la dalle, l'autorail qui passe | dalle sans payoff (1), `ambroise-cran` et coquilles de Firmin (3), marraine d'Honorine (5) |

## Prochaine étape recommandée

Régler les constats 1, 2 et 3 avant d'écrire plus de Hautefonte: ce sont des modifications d'Aubrune de quelques lignes, non bloquantes pour la production mais rentables pour la suite.

## Contrôle des constats

Hypothèse: un constat dont le fait est exact mais déjà documenté comme choix ou ajout à faire est noté « confirmé » avec la nuance, pas « réfuté ».

| Constat | Verdict | Raison |
|---|---|---|
| 1. Dalle des Lacombe sans écho à Combe | confirmé (connu, gravité surestimée) | La scène `la-dalle-des-lacombe.json` dit bien « Pas d'Émile. Pas de date. Juste la place, laissée propre » et Combe n'a aucune retrouvaille de la dalle, mais `combe-veilleuse/09-ponts-et-questions.md` point 9 règle le cas (rien à graver si Émile rentre, rose de Firmin s'il reste, « aucun texte à changer ») et `ecriture-actes-2-3.md` section 10 point 5 prévoit déjà de retirer la scène si elle est trop grave. |
| 2. Le « e » qui saute non planté à Aubrune | confirmé (ligne citée inexacte) | Aucune occurrence de « dactylo », « machine à écrire » ou « e qui saute » dans `donnees/lieux/aubrune`, et `lucie-lettre.json` ne mentionne que « Bureau 512: frappez fort »; mais le texte cité est à `hautefonte/09-ponts-et-questions.md` l.12 (pas l.20) et `hautefonte/05-suite-principale.md` l.59 (D13, « acte 1, déjà dans le sac »), et un défaut peut être porté par l'aspect du document sans texte: l'apparence de la lettre n'a pas été vérifiée. |
| 3. Ponts « à créer côté Aubrune » absents | confirmé (connu) | Aucun `ambroise-cran`, `marthe-carte` ni `firmin-flamme` dans `aubrune/dialogues`, mais `combe-veilleuse/09-ponts-et-questions.md` section 1.2 les marque « PROPOSITIONS », « à créer côté Aubrune, non bloquant » avec le repli par le Contrôleur: l'écart est documenté, pas une découverte (`marthe-coquilles.json` existe mais relève de la fête des lumignons, lien avec la flamme non établi). |
| 4. Trop de remises d'objets en chaîne | incertain | Les remises sont réelles (`ecriture-actes-2-3.md` l.34, 46, 49, 72 à 74, 93, 115; chapitres de 2 h 10 et 1 h 37 exacts) et les « trois fils en parallèle » du chapitre 2 atténuent le constat; le détail est inexact (Mado: 3 pierres et 2 bûches puis 4 bûches, pas « 2 puis 4 »), les « 15 étapes » ne sont pas vérifiées, et le jugement de rythme demande une séance de jeu. |
| 5. Marraine d'Honorine sans suite | confirmé en partie (gravité surestimée) | « Marraine » n'apparaît ni dans `hautefonte/` ni dans `combe-veilleuse/` (seul `combe-veilleuse/09` l.24 cite Honorine, pour les cartes), mais `marthe-souvenir-marraine.json` existe et donne l'explication raisonnable (fièvre, « j'ai vu des éléphants »), conforme à la règle de ton de `ecriture-actes-2-3.md` l.10; reste à savoir si le client veut un écho surnaturel, d'où l'idée « à instruire ». |
