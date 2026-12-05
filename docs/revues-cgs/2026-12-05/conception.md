# Revue de conception: cahier des charges de la refonte (v0.4.2)

Date: 2026-12-05. Méthode: compétence design-review, mode « lean » (aucun spécialiste lancé, consigne). Document revu: `docs/jeux/jeu-1/refonte/cahier-des-charges.md` (877 lignes, lu en entier). Lus aussi: `hautefonte/09-ponts-et-questions.md`, `hautefonte/relecture-2026-12-04.md`, `hautefonte/01-vision.md`, `combe-veilleuse/09-ponts-et-questions.md`, `combe-veilleuse/01-vision.md`, ADR 0022, `matrice-criteres-2026-12-05.md`. Non relus (hors périmètre, déjà couverts): revue de code et inventaire d'Aubrune. Les écarts déjà connus de la matrice (CA-13, CA-21, CA-36, CA-31) ne sont pas répétés, sauf quand ils éclairent un manque.

Hypothèses: `project.yaml` absent, donc niveau « standard » (5 sections exigées, Formulas si règles chiffrées). Aucun `design/registry/entities.yaml`: valeurs non recoupées avec un registre, seulement avec les documents cités. Je ne tranche rien pour le client: chaque proposition est une recommandation.

## Verdict d'ensemble: NEEDS REVISION (pour lancer Hautefonte et Combe-Veilleuse)

- Pour Aubrune, le cahier est un contrat solide: chiffré, relié aux réponses du client, avec historique complet et décisions datées.
- Pour les deux lieux suivants, il est en retard sur les dossiers d'écriture: les sections 6.5 et 6.6 tiennent en une page chacune, alors que `hautefonte/` (47 étapes, 25 habitants) et `combe-veilleuse/` (15 esprits, 8 suites) vont bien plus loin et proposent une trentaine d'écarts au cahier.
- Trois points bloquent le lancement d'une production: une règle technique périmée (constat 1), un contrat qui ne dit plus la même chose que ses annexes (2), la règle « à deux » non tranchée (3).
- Aucun défaut de fond sur le plaisir de jeu ou la cohérence d'Aubrune n'est apparu: les corrections sont documentaires et de décision, pas de refonte.

## Complétude (standard)

| Section exigée | État |
|---|---|
| Overview | présent (En bref, section 1) |
| Detailed Rules | présent (sections 4 à 6) |
| Edge Cases | présent (4.11), mais seulement pour Aubrune et le socle |
| Dependencies | ABSENTE comme section: seulement les renvois de la section 10 et les « ponts » des annexes, sans contrat « ce que le lieu exige du socle / des lieux précédents » |
| Acceptance Criteria | présent (section 12), 100 % centré Aubrune |
| Formulas (règles chiffrées) | éparpillées en tableaux (4.3 à 4.6); aucune formule de combinaison (constat 6) |
| Tuning Knobs (conseillé) | partiel: plages en 4.3 et 4.4, aucune en 4.5 et 4.6 |
| Player Fantasy (conseillé) | présent (section 1) |

## Bloquants

**1. Hautefonte décrit comme « 4 quartiers, chacun dans le budget d'un lieu chargé »: règle périmée.**
Preuve: cahier l.451 (4.12), l.686 (section 10, « points à caler ») et l.770 (J4). L'ADR 0022 (l.30) fixe un seul lieu, grille de 512 m, tuiles de 32 m; `hautefonte/01-vision.md` l.88 et la relecture du 04/12 (section 2, fichier 03) disent « un seul lieu, quartiers en zones ». Le cahier garde donc un « point à trancher entre membres » déjà tranché.
Proposition: réécrire ces trois passages (Hautefonte et Combe: un lieu, une grille, budget par vue) et fermer le point l.833.

**2. Le contrat (6.5, 6.6, J4, J5) ne reflète plus les dossiers, et les écarts attendent le client.**
Preuve: 4.10 (l.414) et En bref exigent « 6 suites secondaires par lieu »; 6.5 (l.597-602) et 6.6 (l.619-623) en listent 3 chacune; `hautefonte/` en écrit 6 (7 h 45), `combe-veilleuse/` 8 plus 12 retardataires (14 h 17). 4.9 (l.410) et C3 fixent 20 habitants écrits par lieu; Hautefonte en propose 25 (09 l.81, P2) et Combe 15 esprits plus 9 vivants. P3 (le bureau 512 devient une pièce décorable, 09 l.82) contredit 4.2 « aucun agrandissement ». J4 (l.770) et J5 disent « à détailler dans une version de ce cahier avant production »: pas fait. Les questions H1 à H16 et E1 à E18 n'ont aucune réponse du client.
Proposition: une version 0.5 qui (a) réécrit 6.5 et 6.6 en résumé des dossiers avec renvoi « fait foi », (b) passe en 14.2 chaque écart retenu (25 habitants, 6 ou 8 suites, bureau 512, fêtes) avec sa recommandation, (c) ne lance aucune production avant ces réponses. Prudent: ne rien valider à la place du client.

**3. La règle « à deux obligatoire » est contradictoire et la question est ouverte.**
Preuve: 2.1 (l.91) promet « le train, le repas spécial et les quatre scènes de dénouement »; 6.3 n'en liste qu'une (acte 3); C6 (l.821) recommande « un dénouement par lieu » et reste sans réponse; CA-31 (l.749) n'excepte que l'acte 3 (et oublie l'étape `depart`, qui exige les deux sur le quai, l.563). Hautefonte tranche `nuit-9bis` en solo et compte `conseil` plus `classeur` comme un seul dénouement (09 l.126); Combe-Veilleuse pose l'inverse, E16 (09 l.79): toutes les scènes avec un esprit se jouent à deux.
Proposition: décider C6 avant d'écrire plus: soit « un dénouement à deux par lieu » (et Combe se plie, la perception d'esprit restant faisable seul avec un accessoire de repli), soit une exception assumée « les scènes d'esprit de Combe » écrite en 2.1 et CA-31. Recommandation: la seconde, la perception partagée est le sens du lieu.

## Importants

**4. Le voyage à trois lieux n'est pas défini.**
Preuve: 4.1 (l.128-130) dit départs de 6 h à 20 h, 2 h de trajet, retour libre; 6.3 (l.563) fait partir pour Hautefonte à 5 h 12; Hautefonte 09 l.28 pose « autorail à 5 h 12 partout, sans durée, n'obéit pas à la règle des 2 heures » mais « arrive à Combe à 6 h 30 » (contradiction interne); « deux billets pour Combe » (6.5) cohabitent avec « gratuit avec la carte de ligne ». Le retour de Combe n'existerait qu'au 5 h 12 suivant, donc « retour toujours possible » (R6) devient « une nuit sur deux ». Le train du samedi (Q8, l.826, ouverte) a déjà deux réponses divergentes: « service des haltes du lundi » (P10) et « Omnibus des trois gares » (Combe E12).
Proposition: un tableau 4.1 bis « liaisons »: pour chaque couple de lieux, horaires, durée, prix, qui peut monter; décider Q8 une fois pour trois lieux.

**5. L'économie n'est écrite que pour Aubrune; aucune règle ne couvre l'arbitrage entre lieux.**
Preuve: 4.6 ne donne prix et plafonds que pour 7 commerces d'Aubrune. Les sacs et objets circulent (4.1 l.137), donc vendre à Hautefonte les œufs d'Aubrune est possible; la relecture (section 2, fichier 08 l.139-141) a déjà trouvé un gain de 70 € par jour sans pêcher. 4.5 (l.256) fait de la meule d'Aubrune « le seul endroit où l'on répare »: ni `hautefonte/` ni `combe-veilleuse/` ne disent comment on répare ailleurs (Combe 03 E4 a une forge, sans règle), et la colonne « usure » ne définit que l'outil amélioré, pas l'outil fin de Hautefonte (120 €). Le filet de sécurité de la faim (4.11 l.429: « Odette, ou l'équivalent du lieu ») n'a pas d'équivalent nommé. Le jalon « sac de 10 » des tableaux (l.329) suppose un achat, alors que le sac à dos est offert et non vendu (l.228).
Proposition: ajouter en 4.6 une règle générale (prix de rachat d'un objet hors de son lieu d'origine plafonnés à 1,5 fois le meilleur prix du lieu d'origine, plafond de revenu par lieu), une règle de réparation par lieu, l'usure des outils fins, le secours de faim par lieu, et corriger la ligne « sac de 10 » de la simulation.

**6. Formules de bonus incohérentes ou absentes (4.4, 2.4).**
Preuve: l.183 « aucun bonus ne dépasse 25 % » et CA-11, mais le savon parfumé porte Soigné à 1,3 (l.199, soit 30 %). L'aide (2.4, +25 ou +50 % sur les fenêtres) s'empile avec « Bien reposé » (+15 %, l.180) et le malus (-20 %, l.178): rien n'écrit la combinaison; Combe E18 invente « le cran le plus généreux des deux » pour une fenêtre partagée. Sans formule, CA-11 et CA-23 ne se testent pas de la même façon chez deux développeurs.
Proposition: une section Formules: largeur = base x (1 + aide) x (1 + bonus) x (1 - malus), plafond global à décider (recommandation: 1,75), exception « savon » écrite ou ramenée à 1,25.

**7. Critères d'acceptation: tous Aubrune, plusieurs non testables tels quels.**
Preuve: CA-16 (l.722) renvoie à « la liste des gestes » qui n'existe pas dans le cahier; CA-26 (l.741) « avec le babil » sans seuil; CA-08 (l.711) dit « sous 20 » alors que le palier est « 1 à 20 » (l.178), donc la valeur 20 est ambiguë; CA-13 prend la sortie d'un script comme oracle. Le titre de la section 12 dit encore « proposition, à rendre testables » alors que le cahier est validé. Aucun CA ne vise Hautefonte (grille de tramway, alibis vérifiables) ni Combe (canaux de ligne par joueur, aucune mort montrée).
Proposition: citer la liste des gestes (ou son fichier de données), choisir « de 0 à 20 inclus », réécrire CA-13 en plage, et prévoir un bloc « CA par lieu » à remplir à l'ouverture de chaque lieu.

**8. Pas de gabarit d'ouverture de lieu, pourtant exigé par le manuel (gabarits).**
Preuve: 6.5 et 6.6 ne listent pas ce qu'un lieu doit livrer. Les dossiers rappellent la charge: Hautefonte 09 l.141 (environ 1 250 répliques ordinaires dont 300 souvenirs, 56 lettres, 25 documents de rapprochement); Combe 09 l.108-116 (environ 4 000 lignes). Le plan relu avant la 3D, la simulation d'économie, la vérification des noms, les habitants-gabarits ne sont écrits nulle part comme étapes de sortie de J4 et J5.
Proposition: une « fiche d'ouverture de lieu » en section 6 (plan relu, logement, table des prix et plafonds, collections 4.8, fêtes, activités, volume d'écriture, CA du lieu, raccords) servant de porte à passer pour passer en production.

**9. Raccords vers Aubrune non recensés, alors qu'Aubrune est à 98 %.**
Preuve: Hautefonte 09 l.30 (télégramme de Firmin, lettre de Solange, réponse de Lucie) et Combe 09 l.18-28 (Lucie fille du facteur, Célestin Roux, stage de Firmin, cran d'arrêt d'Ambroise, lauzes de Gaétan Roche, répliques de fête) ajoutent des dialogues à des habitants déjà livrés. CA-36 et la matrice montrent que toucher Aubrune casse des tests. Aucune liste unique, aucun responsable.
Proposition: une annexe « raccords à reporter dans Aubrune » (conditionnés par un fait d'un autre lieu, jamais obligatoires pour finir Aubrune), avec un test court par raccord, traitée après la Bêta d'Aubrune.

**10. Questions ouvertes déjà consommées en aval.**
Preuve: Q3 (l.822, Émile vivant) est tenue pour acquise par `combe-veilleuse/01-vision.md` l.93; Q9 (15 h) laisse Hautefonte à environ 17 h; Q5 (l.823): la vérification d'homonymie n'était pas faite. Fait ici le 2026-12-05: une recherche web n'a trouvé aucune commune « Hautefonte » ni « Combe-Veilleuse » (voisins: Hautefontaine, Hautefond, Villers-la-Combe); preuve limitée, pas de contrôle de marque ni de jeu vidéo.
Proposition: demander au client Q3, Q5 (avec ce résultat) et Q9 dans un seul message; ne pas lancer la mise en plan avant.

## Mineurs

**11. Détails à corriger au passage de la 0.5.** J3 (l.769) annonce « 20 à la fin » pour 21 habitants (l.410, l.507); les critères CA-34 à CA-38 sont rangés dans le désordre (l.752-759); l.328-333 de nombreuses cases « non recalculé » restent dans un tableau de contrat; la saison de fêtes diffère par lieu (samedi 13, dimanche 7, dimanche 14) sans règle générale en 4.7; Combe E9 porte la fête de 10 h à 2 h contre « 10 h à 22 h » (l.366).

## Idée

**12. Originalité de Combe-Veilleuse: la boucle plus que le décor.** Le cahier (l.835) cite la parade « pas de bateau, enquête sur le village ». Mais la boucle de 6.6 (étape 4: « un billet par voyageur, obtenu en dénouant son affaire ») et la suite « La recette que personne n'a goûtée » (cuisiner pour des esprits) restent proches du jeu de gestion douce cité. Combe 09 (E4, E11) réduit déjà la ressemblance (cinq billets, cadence irrégulière). Proposition: relecture d'originalité par le manager avant tout prototype, en retenant l'asymétrie Veilleuse/Cornet comme signature, plus difficile à confondre.

## Ce qui est bien et ne doit pas bouger

- La séparation en couches (En bref, pitch, boucles de 30 secondes, d'une journée, d'un lieu: section 3) et les trois piliers nommés (l.34-36): chaque règle s'y rattache.
- Les tableaux chiffrés avec « plage » et « raison » (4.3, 4.4) et la simulation arrêtée en jours par profil de duo (l.324): c'est le bon outil d'équilibrage (modèle puits d'argent / robinets).
- Les cas limites de 4.11 (un seul dort, 6 h pendant un mini-jeu, déconnexion, sac plein): rares à ce niveau; ils ont tenu au passage en code.
- La règle « un mini-jeu raté ne coûte jamais un objet rare » (2.4) et l'aide réglable par joueur et invisible de l'autre: bonne réponse à l'écart de niveau (autonomie et compétence).
- L'arc 6.1 par dose de surnaturel et le garde-fou CA-36: il a produit une écriture cohérente sur trois lieux rédigés en parallèle.
- L'historique du cahier (section 15) et les décisions datées (14.1): traçabilité exemplaire; les documents de Hautefonte et Combe signalent eux-mêmes leurs écarts comme PROPOSITION.
- Points forts des dossiers à préserver (relecture Hautefonte, section 5): la mécanique des alibis, le fil du 511 et du 512, la voix de Casimir, le rattrapage commun (« Plus tard », variante scène, rien de rare perdu).

## Ordre de travail conseillé (sans lancer d'autre agent)

1. Corriger 4.12, section 10 et J4/J5 (constat 1), trois lignes, sans décision client.
2. Poser au client, en un message: C6, Q3, Q5, Q8, Q9, 25 habitants, 6 ou 8 suites, bureau 512 (constats 2, 3, 4, 10), chacun avec sa recommandation.
3. Rédiger la version 0.5: sections Dépendances, Formules, liaisons de voyage, économie multi-lieux, fiche d'ouverture de lieu (constats 4 à 8).
4. Hautefonte avant Combe (l'ordre du cahier): la relecture du 04/12 et le suivi de corrections (section 8) le rendent prêt à plan après l'étape 2; Combe attend les réponses de l'étape 2 et la relecture d'originalité (constat 12).

Contrôle de typographie du rapport: aucun tiret cadratin ni demi-cadratin écrit.
