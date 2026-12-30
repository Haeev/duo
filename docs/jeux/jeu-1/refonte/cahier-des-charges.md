# Cahier des charges: La Petite Ligne, la refonte

| Champ | Valeur |
|---|---|
| Identifiant | nouveau paquet de jeu à côté de l'ancien, identifiant `la-petite-ligne-2` (manifeste `games/la-petite-ligne-2/duo-game.json`, nom affiché « La Petite Ligne (refonte) »); l'ancien `la-petite-ligne` 0.13.0 est toujours dans le dépôt et son retrait, décidé pour l'Alpha du premier lieu (D8), reste à confirmer |
| Statut | validé sur le fond par le client le 2026-11-10; chapitres 2 (Hautefonte) et 3 (Combe-Veilleuse) validés par le manager par délégation du client le 2026-12-05 (décisions D23 à D51, section 14.1); questions restantes en section 14.2 |
| Version du document | 0.5.4 |
| Dernière mise à jour | 2026-12-30 |
| Rédaction | game-designer (sections 1 à 6, 11, propositions des sections 12 à 14); sections 7 à 10 résumées ici, leurs documents de référence font foi; 6.5 et 6.6 résument les dossiers `hautefonte/` et `combe-veilleuse/`, qui font foi pour le détail |
| Sources | réponses du client aux 75 questions: `docs/jeux/jeu-1/refonte/reponses-client-2026-11-10.md` (fait foi; les renvois « R23 » désignent ses réponses); ressenti visé: `docs/jeux/jeu-1/refonte/references-de-ressenti.md`; direction artistique: `bible-artistique.md`; interface: `interface.md`; technique: `technique.md` (même dossier); simulation: `docs/jeux/jeu-1/simulations/refonte_besoins_economie.py`; chapitres 2 et 3: dossiers `hautefonte/` (01 à 10) et `combe-veilleuse/` (01 à 10), arbitrage `decisions-cahier-0.5.md` (sa section 11, « Arbitrage du manager », fait foi; renvois « A01 » à « A32 » à ses fiches, « HF/05 » ou « CV/05 » au fichier 05 de chaque dossier); plan vu du dessus de Hautefonte: `hautefonte/plan/plan.md` (avec `plan-ensemble.png` et `dessiner_plan.py`), qui **prime sur HF/03, HF/05 et HF/08 pour les distances, les temps de marche et les horaires** (arbitrage du manager du 2026-12-05; corrections reportées dans ces dossiers, `plan.md` section 11); relecture indépendante de la 0.5: `docs/revues-cgs/2026-12-05/cahier-0.5.md`; caméra et hauteur de la ville: ADR 0027; économie de Hautefonte: `hautefonte/simulation-economie-hautefonte.py` (partie « Réconciliation »), qui relance `docs/jeux/jeu-1/simulations/economie_aubrune.py` |
| Remplace | pour tout le contenu: `docs/jeux/jeu-1/cahier-des-charges.md` et les documents de conception 0.12 et 0.13, qui deviennent des archives |

> Ce document tranche et chiffre. Chaque valeur est une valeur de départ, réglable, rangée dans un fichier de configuration. Ce que le client doit encore décider est en section 14, avec une recommandation à chaque fois.

## En bref

- **Le jeu**: une vie tranquille à deux (potager, pêche, collections, déco, voisins attachants) portée par une vraie histoire, tendre, drôle et mystérieuse, qui vous mène en train de lieu en lieu.
- **Surnaturel très doux à Aubrune**: jusqu'au dénouement, tout peut passer pour une coïncidence ou une légende; aucun fantôme au premier lieu (le mot reste permis pour une rumeur que l'histoire dément, comme le « fantôme » du moulin; aucun fantôme n'apparaît avant la fin de l'acte 3).
- **Trois lieux écrits**: Aubrune (le bourg où l'on apprend tout), Hautefonte (la métropole, qui doit se ressentir comme telle: foule, tramways, façades qui sortent du cadre, rumeur qui ne s'arrête pas, 6.5), Combe-Veilleuse (le village fantôme lugubre: déserté et silencieux le jour, des esprits qui se montrent la nuit; triste et tendre, jamais effrayant, 6.6). D'autres lieux viendront par mises à jour. Chaque lieu: une grande suite de quêtes, 6 suites secondaires (de 6 à 8), son logement, ses activités, ses fêtes, et un contrat de ressenti chiffré qui se vérifie sur captures. Objectif: 15 heures de jeu au moins par lieu à sa 1.0 (suites de la Bêta comprises), mesurées en séance; la version 1 de Hautefonte est estimée à 13 h 14 et celle de Combe-Veilleuse à 12 h 55 (6.5, 6.6).
- **Chapitres 2 et 3 validés** par le manager, par délégation du client (2026-12-05): ils entrent en production l'un après l'autre, Hautefonte d'abord, chacun par une fiche d'ouverture (6.0) et un prototype jouable à deux avant tout le reste (13.1).
- **Le fil rouge**: vous avez été embauchés comme gardes de la Petite Ligne par une lettre signée d'un homme disparu depuis trente ans, et le train qui vous a déposés ne figure sur aucun horaire.
- **Trois besoins qui comptent** (faim, sommeil, hygiène), simples: gêne sous 20 %, blocage à 0 %, petit bonus au-dessus de 50 %.
- **Prise en main refaite**: clavier seul pour marcher, une seule touche d'action, caméra proche qui tourne librement, pas de sac au début.
- **Page blanche pour le contenu**: les 78 quêtes, l'étal du marché, les métiers, la monnaie « aubrun » (remplacée par l'euro) et les sauvegardes de la 0.13 disparaissent. Les habitants d'Aubrune sont gardés et refondus: nouvelle apparence, nouvelle écriture, quêtes neuves.

## 1. Résumé (game-designer)

- **Pitch**: à deux, descendez d'un train que personne n'a vu passer, installez-vous dans la maison en ruine du garde-barrière et remontez la Petite Ligne de gare en gare pour comprendre qui vous a fait venir, en vivant dans chaque lieu une vie douce et une grande histoire.
- **Fantasme du joueur**: « Ce soir, on arrose, on pêche, on dîne chez nous à la table qu'on a fabriquée, et à 5 h 12 on guette ensemble, à la barrière, la lumière qui passe sur les rails. »
- **Genre**: jeu de vie tranquille et narratif en coopération.
- **Vue**: 3D, caméra proche du personnage, rotation libre à 360 degrés, zoom à la molette (R17). Rendu de bande dessinée encrée vu de haut, plongée de 50 degrés, personnages d'environ 7 têtes (décisions du client du 10 novembre après-midi, `bible-artistique.md`; elles remplacent R45 et R46).
- **Mode à deux**: coopération libre. Chacun va où il veut (R9); on se retrouve pour le train, les repas à deux et les grandes scènes de l'histoire. Manifeste: `mode: coop`, résultat `progress`.
- **Durée d'une séance**: 1 heure à 1 h 30 (R1), soit deux à trois journées de jeu. On quitte à tout moment sans rien perdre.
- **Piliers**:
  1. **Une histoire qui nous emmène**: chaque lieu est une saison de feuilleton, avec un mystère, des rebondissements et une fin qui change le lieu.
  2. **Un quotidien qui répond**: chaque geste a un son, un mouvement, une particule; chaque prise nouvelle se fête; rien ne meurt.
  3. **Des gens qu'on n'oublie pas**: des habitants au caractère marqué, qui se souviennent de ce que vous avez fait.

### 1.1 Public et séance type

Un couple, dans la même pièce, de niveaux de jeu différents. Séance type de 75 minutes:

| Minutes | Ce qui se passe |
|---|---|
| 0 à 5 | Réveil à la maison, 6 h. Petit déjeuner, toilette, coup d'œil au potager et au poulailler |
| 5 à 30 | Journée 1: chacun de son côté (une étape de quête, pêche, ventes), on se raconte à voix haute ce qu'on découvre |
| 30 à 35 | Soir: on cuisine, on dîne, on se couche (ou on veille: la nuit se joue) |
| 35 à 65 | Journée 2: une scène d'histoire à deux, un achat pour la maison, dix minutes de déco |
| 65 à 75 | Soir ou début de nuit: on range, on se couche, la sauvegarde se fait au coucher |

### 1.2 Ce qui change par rapport à la 0.13

| Sujet | 0.13 | Refonte | Réponse |
|---|---|---|---|
| Structure | un bourg, une vallée | des lieux reliés par le train, une histoire par lieu | R6, R75 |
| Quêtes | 78 petites quêtes d'habitants | une suite principale et 6 suites secondaires longues par lieu, très peu de petites demandes | R27, R40, R70 |
| Journée | 17 minutes | jour de 30 minutes, nuit jouable de 20 minutes | R3, R4 |
| Besoins | lus sur le visage, bonus seulement | trois jauges avec malus, blocage et bonus | R23 |
| Déplacement | clavier et clic | clavier seul, caméra libre | R16, R17 |
| Action | barre d'outils et gestes multiples | une touche contextuelle | R18 |
| Sac | 10 cases | aucun sac au début, puis 4, 6, 10, 15, 20; piles limitées | R20 |
| Outils | inusables | de base inusables et lents; améliorés qui s'usent et se réparent | R19 |
| Argent | « aubruns », bourse commune | l'euro, une bourse par joueur, un coffre commun | R10, R13, décision du 10 novembre |
| Vente | étal du marché | uniquement aux commerçants, selon leur métier, à des prix différents | R34 |
| Dialogues | bulles | bandeau bas avec portrait, lettre par lettre, babil | R37, R38, R63 |
| Amitié | lanternes | cœurs visibles | R39 |
| Maison | maisonnette | ruine à restaurer et agrandir, mode déco vu du dessus | R11, R52, R54 |
| Personnages | modèles fixes | catalogue de pièces à assembler, vrai éditeur; deux joueurs adultes, femme ou homme au choix | R47 à R51, décisions du 10 novembre |

### 1.3 Ce qui est abandonné

L'étal du marché, les cinq métiers et le « regard du métier », la bourse et le cellier communs, le carnet des habitudes des voisins (plannings à découvrir), les 78 quêtes et les scènes du village, le musée ou toute exposition de collections hors du carnet (R55), la décoration du bourg (R53), les émotes et signaux entre joueurs (R14), le déplacement au clic, la caméra à quatre angles, les sauvegardes existantes (R7). La commande du train du samedi est gardée, sans échec possible.

### 1.4 Création originale

Le client cite deux références de genre: un jeu de vie paisible très connu (pour le quotidien) et les versions portables d'un jeu de simulation de vie (pour l'histoire guidée et le ton). On garde le genre et l'intention. Ce qui nous distingue: une ligne de train qu'on remonte, des habitants humains, un couple de joueurs embauchés (ni héritage, ni panne, ni dette envers un commerçant), des noms à nous, une monnaie banale (l'euro), pas de musée, pas de voisins animaux. Points de vigilance signalés au manager en section 14 (babil, confidences, logement du troisième lieu).

### 1.5 Les deux personnages jouables

- **Deux adultes** (décision du 10 novembre). Les corps d'enfant et de personne âgée du catalogue servent aux habitants.
- **Genre au choix dans l'éditeur: femme ou homme** (correction du client, 10 novembre). Ce choix fait deux choses seulement: il règle les accords des textes qui parlent du joueur, et il propose une silhouette et des pièces de départ. Il ne ferme rien: toutes les pièces du catalogue (coiffures, vêtements, accessoires, corpulences) restent portables par tous, et le choix se change à tout moment chez Solange, sans coût.
- **Règle d'écriture des accords**: d'abord la tournure qui évite l'accord (« Te voilà enfin ! » plutôt que « Tu es arrivé »; « Quelle mine ! » plutôt que « Tu es fatigué »). Quand l'accord est le plus naturel, la réplique porte une variante accordée, rangée dans les données sous une balise à deux formes (féminin, masculin); l'outil de validation refuse une balise incomplète et signale tout participe ou adjectif accordé au joueur hors balise. Cible: moins d'une réplique sur dix avec balise. Une réplique adressée aux deux joueurs dit « vous » et s'accorde au pluriel selon les deux choix (féminin pluriel pour deux femmes, masculin pluriel sinon), par la même balise. « Ta moitié » désigne l'autre joueur sans accord.
- Les habitants parlent des joueurs par leur prénom. Aucune romance avec les habitants, aucun texte qui suppose la nature du lien entre les deux joueurs au-delà de « vous deux ».

## 2. Expérience à deux (game-designer)

### 2.1 Rôles et interactions

- Aucun rôle imposé: les deux personnages savent tout faire. Chacun a son sac, sa bourse, ses besoins, ses tenues, ses cœurs d'amitié.
- En commun: l'histoire (une étape franchie par l'un vaut pour les deux), le logement, le coffre commun, le carnet des collections (une prise de l'un s'inscrit pour les deux, avec le prénom de qui l'a trouvée), les plans et les recettes.
- Liberté totale de déplacement dans le lieu (R9). Trois moments demandent d'être ensemble: prendre le train, sauter la nuit en dormant, partager un repas spécial.
- Tout geste « à deux » (porter une poutre, scier, lever une vanne) reste faisable seul: à deux il va deux fois plus vite et rapporte 50 % de plus (R12).
- **Règle générale « à deux »** (décision D26, A04; ferme C6). Les deux joueurs sont toujours dans la même pièce et la partie se fige si l'un part (4.11): « à deux » ne coûte jamais l'absence de l'autre, seulement sa liberté du moment.
  - Une étape d'histoire peut être marquée ⚑: les deux au même endroit. Chacune offre « Plus tard », sans coût, et reste ouverte.
  - Toute étape non marquée ⚑ se franchit seul (CA-31). Une étape qui demande les deux joueurs est donc toujours marquée ⚑, sans exception: à Combe-Veilleuse, toute étape qui demande de percevoir un esprit (les deux porteurs à moins de 30 m) est marquée ⚑ et comptée dans le plafond du lieu. Une décision à deux (4.10) n'est pas une étape ⚑: elle a sa règle solo.
  - Un **dénouement** est un ensemble contigu de scènes ⚑ sans autre étape entre elles; il compte pour une seule ⚑ dans le plafond.
  - Plafond par lieu, trains non compris: Aubrune, 1 (le dénouement de l'acte 3), plus l'étape `depart`, qui est un train; Hautefonte, 1 (`conseil` et `classeur`, un seul dénouement), plus `en-voiture-2`, qui est un train; Combe-Veilleuse, exception assumée pour la perception à deux (la Veilleuse et le Cornet): au plus 20 étapes ⚑ dans la suite principale, scènes de perception comprises, jamais deux ⚑ d'affilée sans une étape faisable seul entre elles (CV/05 section 0; décompte refait au jalon C0).
  - Suites secondaires: au plus une scène ⚑ par suite, sa scène finale. Exception de Combe-Veilleuse: une suite peut avoir plusieurs scènes de perception (et les Veillées d'interprète en sont), jamais deux d'affilée sans une étape faisable seul entre elles; leur nombre par suite est fixé au jalon C0.
  - Hors plafond, partout: prendre le train (les deux joueurs sur le marchepied, 4.1) et le repas spécial. Ils demandent toujours les deux joueurs.

### 2.2 Ce que montre chaque écran

| Information | Chez les deux | Chez un seul |
|---|---|---|
| Heure, jour, saison, météo | oui | |
| Bourse, besoins, sac, barre d'outils | | les siens |
| Dialogue courant (bandeau bas) | pendant les scènes d'histoire à deux | pendant une conversation ordinaire; l'autre voit trois points au-dessus des têtes |
| Position de l'autre joueur | sur la carte plein écran | |
| Scènes asymétriques (6.3) | | chacun voit la moitié de l'information: l'un lit les étiquettes des leviers, l'autre voit le signal |
| Ligne de dialogue à canal (Combe-Veilleuse, D41, A20) | `parole` | `chuchoté` chez le seul porteur du Cornet, `mime` chez le seul porteur de la Veilleuse: le bandeau suit le canal de la ligne (CV/02 section 1) |

### 2.3 Ce qu'on a intérêt à se dire

« Achille paie les œufs 1 €, pas 60 centimes », « j'ai trouvé une clé dans la cave », « viens, il pleut, la truite sort », « attends-moi pour dîner ». Les scènes asymétriques obligent à se décrire ce qu'on voit. Rien à l'écran ne remplace la parole (R14).

### 2.4 Niveaux de jeu différents

- **Aide réglable par joueur**, trois crans (Normal, Coup de pouce, Grand coup de pouce), dans les options, changeable à tout moment, jamais montrée à l'autre: elle élargit les fenêtres des mini-jeux (pêche, cuisine, filet, musique) de 0, 25 et 50 %.
- **Fenêtre partagée** (D42, A21): quand un mini-jeu a une seule fenêtre pour les deux joueurs (Combe-Veilleuse, CV/09 E18), elle prend le cran le plus généreux des deux, et l'écran le dit chez les deux. Formule en 4.13.
- Aucun classement, aucun compteur comparé entre les deux joueurs. Les collections sont communes.
- Un mini-jeu raté ne coûte jamais d'objet rare: au pire un appât, ou un plat « simple » au lieu de « réussi ».
- Le joueur le plus à l'aise peut prendre le poste difficile d'une scène à deux; les postes s'échangent librement.

## 3. Boucles de jeu (game-designer)

- **Boucle de 30 secondes**: je vois une cible réagir (elle brille, une bulle dit l'action), j'appuie sur Espace, le geste répond (son, rebond, particules), l'objet rejoint mon sac ou la prise se fête.
- **Boucle d'une journée (30 minutes)**: se lever, manger, se laver; avancer une étape d'histoire ou une activité; remplir ses poches; vendre au bon commerçant; acheter ou fabriquer quelque chose pour soi ou pour la maison; dîner; dormir ou veiller.
- **Boucle d'un lieu (15 heures et plus)**: arriver en train, recevoir un logement, rencontrer les habitants, ouvrir les zones du lieu avec les actes de l'histoire, dénouer le mystère, voir le lieu changer (il se repeuple, il s'embellit), recevoir la prochaine destination.
- **Entre les lieux**: personnages, sacs, bourses, coffre commun, outils, tenues, collections, recettes, plans et amitiés se gardent. On revient en arrière quand on veut: les lieux déjà visités continuent de vivre (saisons, fêtes, suites secondaires restantes).

## 4. Règles (game-designer)

### 4.1 Les lieux et le train

| Règle | Valeur | Raison |
|---|---|---|
| Voyager | les deux personnages sur le quai, chacun valide « Monter » à la portière; l'un attend l'autre sans limite de temps | R9: seul moment où l'on doit être ensemble |
| Départs | à toute heure du jour entre 6 h et 20 h, dès que la ligne vers ce lieu est rouverte par l'histoire | pas d'attente subie |
| Durée | 2 heures de jeu ajoutées à l'horloge; à l'écran, une scène de wagon de 20 à 40 secondes (le temps de charger le lieu) où l'on peut parler au contrôleur | le trajet a un coût léger et un charme |
| Prix | gratuit avec la carte de ligne reçue à la fin d'Aubrune | l'argent sert à la maison, pas au billet (R33) |
| Retour | toujours possible vers tout lieu déjà rouvert | R6 |
| Train du samedi | à Aubrune, chaque samedi à 10 h: la commande de la semaine (3 à 5 lignes d'objets, payée en euros, ce qui manque est reporté sans pénalité), le courrier, parfois un nouvel habitant. Livré: une fois l'acte 2 fini, le train de Rosalie est à quai chaque samedi de 10 h 04 à 14 h 40 (événements `train-du-samedi` et `depart-du-train-du-samedi`), et son sifflet entre au carnet des musiques. La commande hebdomadaire est branchée (`commande.json`, `tests/commande-du-samedi.test.ts`): 3 à 5 lignes tirées dans ce que le duo sait produire, livrées à Rosalie sur le quai depuis le sac puis la consigne de la halte, payées au coffre commun, ce qui manque est reporté sans pénalité, et du courrier arrive avec le train | décision du premier tour |
| Autorail de 5 h 12 | à Aubrune, après le premier départ vers Hautefonte, l'autorail crème s'arrête chaque nuit de 5 h 12 à 5 h 45; le Contrôleur descend sur le quai, on peut lui parler; il ne prend personne (`autorail-de-5h12`, `depart-de-l-autorail`) | la récompense de la Veillée: le mystère devenu un horaire; sans lui, le Contrôleur ne reviendrait jamais |
| Une seule horloge | l'heure, le jour, la saison et la météo sont les mêmes dans tous les lieux; seul le lieu où se trouvent les joueurs est simulé en détail | simple à comprendre et à sauvegarder |
| Pendant l'absence | le potager pousse sans faner, le poulailler garde ses œufs jusqu'à la limite du pondoir, les habitants avancent leur calendrier | rien ne punit le voyage |

Ce qui persiste d'un lieu à l'autre: les deux personnages (apparence, tenues, besoins), les sacs et leur contenu, les bourses, le coffre commun (l'argent se verse et se retire depuis le carnet, partout; la consigne de la halte d'Aubrune garde en plus un coffre d'objets commun), les outils, le carnet (collections, recettes, plans, confidences), les cœurs d'amitié. Ce qui reste dans un lieu: le logement et ses meubles, le potager, les bêtes, les coffres de rangement.

### 4.1 bis Les liaisons entre les lieux

Un seul tableau pour toute la ligne (D27, A05). Il remplace les règles locales des dossiers (HF/09 l.28 et l.39, CV/05 l.69 et l.395, CV/08 l.96). Il n'existe dans le jeu qu'à mesure que les lieux de destination sont livrés.

| Liaison | Quand | Durée à l'horloge | Prix | Conditions |
|---|---|---|---|---|
| Aubrune et Hautefonte, train de jour | départs de 6 h à 20 h | 2 h | gratuit (carte de ligne) | les deux sur le marchepied |
| Aubrune et Combe-Veilleuse, train de jour | de 6 h à 20 h, dès la première arrivée à Combe (la ligne est classée à Hautefonte) | 2 h | gratuit | idem |
| Hautefonte et Combe-Veilleuse, train de jour | de 6 h à 20 h | 4 h (par Aubrune, sans arrêt) | gratuit | idem |
| Autorail de nuit | départ à 5 h 12 de toute halte en service | arrivée à 6 h 30 à destination, quelle qu'elle soit; on dort sur les banquettes | gratuit | les deux sur le marchepied |
| Premier départ d'Aubrune | autorail de 5 h 12, après la Veillée | arrivée à 6 h 30 | cartes de ligne | étape `depart` |
| Premier départ pour Combe-Veilleuse | autorail de 5 h 12, voie 9 bis | arrivée à 6 h 30 | les deux billets du bureau 512, poinçonnés une fois (objet d'histoire du premier voyage seulement) | étape `en-voiture-2` |
| Train du samedi (Rosalie) | samedi, 10 h 04 à 14 h 40 à Aubrune (publié). **Proposé, absent du jeu tant qu'A06 est ouverte**: après la Grande Veillée, il desservirait aussi Combe-Veilleuse (l'Omnibus des trois gares, A06, 14.2) | selon le tableau | gratuit | horaire seulement |

Règles de l'autorail (une seule règle pour toute la ligne):

- Il part à 5 h 12 de la halte où l'on monte, si elle est en service (6.1), et arrive à 6 h 30 à destination. Il **dépose toujours** ses voyageurs à destination, même dans une halte qui n'est pas en service: il s'y arrête le temps de les déposer, puis repart et s'efface (Combe-Veilleuse, 6.6, l'arrivée). Il ne prend personne dans une halte qui n'est pas en service.
- Ce que l'on guette « à 5 h 12 » dans un lieu est son passage de chaque nuit à cette halte: il s'y arrête si la halte est en service (Aubrune, 4.1: de 5 h 12 à 5 h 45), il passe sans s'arrêter sinon (Combe-Veilleuse jusqu'à l'acte 5, 6.6). C'est le même autorail que celui du voyage: un voyage qui dépose à Combe-Veilleuse à 6 h 30 ne contredit pas « le train qui ne s'arrête jamais à 5 h 12 ».
- À Combe-Veilleuse, avant l'acte 5, on repart par le train de jour (ligne 2 du tableau), jamais par l'autorail.

Règles communes:

- Sauter la scène de wagon (train) ou de tram raccourcit la scène, jamais le trajet: l'heure d'arrivée ne change pas (D49, A29; HF/02 l.109).
- Un départ demandé après 20 h attend le premier train du matin ou l'autorail de 5 h 12.
- « Retour toujours possible » (4.1) reste vrai partout. Aucun voyage n'est instantané, même après la fin du jeu.
- À Aubrune, la ligne « Autorail de 5 h 12 » du tableau 4.1 décrit le jeu publié et reste vraie tant qu'aucun autre lieu n'est livré: l'autorail ne prend des voyageurs qu'à partir du jalon où Hautefonte existe (13.1).

### 4.2 Le logement

| Lieu | Logement | Agrandissement | Décor extérieur |
|---|---|---|---|
| Aubrune | la maison du garde-barrière, en ruine | restauration par l'histoire (première pièce), puis cuisine, chambre, troisième pièce, étage, payés au coffre commun (4.6) | jardin autour de la maison seulement (R53) |
| Hautefonte | un appartement de fonction de la Compagnie, donné | aucun (R11); toute la décoration est libre | un balcon |
| Combe-Veilleuse | un wagon de service garé sur la voie de garage, à aménager | la maison du chef de gare s'ajoute au fil de l'histoire | le bout de quai devant le wagon |

- **Place** (R32): chaque logement terminé loge sans gêne le nécessaire (deux lits ou un lit double, table et deux chaises, cuisine complète de 3 m de linéaire, coin toilette, établi, deux coffres) et garde au moins 40 % de sol libre pour décorer. Repère pour le level-designer: maison d'Aubrune finie, 85 m² au sol plus l'étage; appartement, 70 m²; wagon, 30 m².
- **Mode déco** (R52): dans le logement, la touche B passe en vue du dessus; les meubles se glissent à la souris, tournent par quarts de tour à la molette, se rangent dans l'inventaire de la maison. Les deux joueurs peuvent décorer en même temps; un meuble tenu par l'un est verrouillé pour l'autre.
- **Meubles**: par séries assorties en plusieurs couleurs (R57). Fabriqués à l'établi sur plans dans les villages, achetés en métropole, certains seulement achetables (R59).
- **Logement lié à l'intrigue**: chaque pièce restaurée livre un indice de l'histoire (5.2). Une pièce n'est jamais qu'un achat.
- **Exception écrite: le bureau 512 de Hautefonte** (D34, A13). Après le conseil, le bureau 512 (16 m², HF/09 P3) devient une pièce de mémoire décorable, pas un logement: ni lit ni cuisine, un décor limité aux « Lettres de la ligne » (56 lettres écrites, une par jour de l'année du jeu, HF/09 H14) et aux souvenirs de la ligne. C'est une récompense de l'histoire, jamais un achat; l'appartement, lui, ne s'agrandit toujours pas.

### 4.3 Le temps

| Valeur | Départ | Plage | Raison |
|---|---|---|---|
| Une heure de jeu | 125 secondes réelles | 100 à 150 | donne exactement les durées demandées (R3) |
| Jour | de 6 h à 20 h 30: 30 minutes réelles | | |
| Nuit jouable | de 20 h 30 à 6 h: 20 minutes réelles | | R3, R4 |
| Dormir pour passer au lendemain | à partir de 15 h, quand les deux personnages sont au lit: fondu, réveil à 6 h. Un petit lit apparaît dans le cadran de l'horloge dès 15 h | 15 h fixe | R3, validé le 10 novembre |
| Sieste | à toute heure, seul, sur un lit ou un banc: le temps ne saute pas, le sommeil remonte (4.4) | | permet à l'un de dormir pendant que l'autre veille |
| Sans dormir | la nuit passe, 6 h sonne, le jour suivant commence où que l'on soit (R4) | | |
| Dormir hors du logement (D48, A28) | là où la dernière rame est passée (Hautefonte, après 23 h), un « lit de dépannage » par zone éloignée (canapé du studio de la radio, banquette de la loge du Moineau Gris, HF/01 section 4) vaut une nuit sur paillasse, sans autre pénalité; les deux joueurs couchés, même dans deux lits différents du lieu, font sauter la nuit | | on n'est jamais puni d'avoir flâné loin de chez soi |
| Trajet sauté (D49, A29) | sauter une scène de voyage (train, tram) raccourcit la scène, l'heure d'arrivée ne change pas (4.1 bis) | | une seule horloge |
| Semaine | 7 jours, du lundi au dimanche; le samedi est le jour du train | | |
| Saison | 14 jours de jeu, soit 2 semaines (validé le 10 novembre) | fixe | R5; une année de 56 jours dure environ 33 heures réelles si l'on dort presque chaque nuit |
| Météo | tirée par saison à 6 h, 13 h, 18 h et 21 h (`temps.json`, `weatherSlots`): à chaque créneau, le temps est gardé ou retiré (30 % de changement à Aubrune, `climat.json`). Six temps: beau, couvert, pluie, brume, neige (hiver) et orage (été, compté comme pluie pour l'arrosage) | | sert la rareté (R58) |
| Pause | bouton Pause du menu du jeu (D53; jusqu'à la Duo 0.4: Échap): l'horloge s'arrête pour les deux | | |
| Dialogue ordinaire, carnet, boutique | l'horloge continue (le monde ne se met jamais en pause dans un menu); les besoins du joueur qui lit un dialogue sont figés | | on ne perd rien à lire |
| Scène d'histoire à deux | horloge et besoins figés, avec trois exceptions (décision du client, 29 décembre 2026, question 70): l'heure court le temps qu'un train déjà en marche finisse son mouvement, les besoins restant figés; après 90 secondes sans que personne essaie le geste, l'heure et les besoins repartent (comptées à partir du moment où chacun est à son poste; un essai, même raté, les arrête de nouveau pour 90 secondes, et une petite ligne le dit quand l'heure repart: « L'heure repart. Prenez votre temps, elle s'arrêtera dès que vous essaierez. »; des essais ratés n'arrêtent l'heure que cinq minutes de suite: ensuite elle repart, et chaque nouvel essai l'arrête pour 90 secondes que d'autres essais ne prolongent pas; tant qu'un des deux n'est pas arrivé à son poste, l'heure continue: question 75, 30 décembre 2026); devant un choix affiché, chacun à son poste, l'heure reste arrêtée sans limite. Une scène ne fige rien si aucun des deux joueurs n'y est | | une scène ne coûte pas de temps à qui la joue, et n'arrête pas le monde pour qui n'y est pas |

Rareté (R58): chaque entrée de collection porte une plage d'heures, une ou plusieurs météos, une ou plusieurs saisons et un lieu. Le carnet affiche ces conditions dès qu'un habitant en a parlé ou après la première prise. Coup de pouce: une entrée jamais prise a un poids multiplié par 4 quand ses conditions sont réunies (apprentissage du carnet du game-designer: sans cela, les derniers 10 % d'une collection prennent 2 à 4 fois plus de temps que le reste).

### 4.4 Les besoins (R23 à R26)

Trois jauges de 0 à 100 par joueur. Elles n'apparaissent à l'écran que lorsqu'elles changent de palier (4 secondes, seul le médaillon concerné), pendant qu'on mange, dort ou se lave, au coup d'œil de la touche G (3 secondes), dans l'en-tête du carnet, et en permanence sous 20. Un réglage « besoins toujours visibles » existe par joueur (validé le 10 novembre). Le reste du temps, c'est le personnage qui parle: main sur le ventre, bâillement, petit nuage.

| Palier | Faim | Sommeil | Hygiène |
|---|---|---|---|
| 0: bloqué | vitesse à 50 %; la touche d'action ne sert plus qu'à manger (et à parler à un commerçant de bouche); le personnage se tient le ventre | vitesse à 50 %; la touche d'action ne sert plus qu'à s'allonger (lit, banc, herbe); il bâille | des mouches tournent autour du personnage; les habitants parlent encore, mais ne prennent et ne donnent rien avant une toilette (étapes de quête, cadeaux, petites demandes); les commerçants servent quand même, en se pinçant le nez |
| 1 à 20: malus | vitesse à 80 %, gestes d'outil 25 % plus lents | vitesse à 80 %, fenêtres des mini-jeux réduites de 20 % | chaque habitant fait une remarque (écrite pour lui) précédée d'un petit signe dessiné « pff » au-dessus de sa tête (décision du client, 5 décembre, Q13), aucun point d'amitié gagné, une étape où l'on écoute se franchit, un échange est refusé et se retente une fois lavé |
| 21 à 50: neutre | rien | rien | rien |
| 51 à 100: bonus | **Bien nourri**: gestes d'outil 15 % plus rapides | **Bien reposé**: marche et course 10 % plus rapides, fenêtres de pêche et de filet 15 % plus larges | **Soigné**: points d'amitié gagnés multipliés par 1,2 |
| Les trois au-dessus de 50 | **En pleine forme**: chance de trouver une entrée rare multipliée par 1,25 | | |

Les cinq bonus cochés par le client (R24) y sont tous, chacun attaché à une jauge. Un bonus dure tant que sa jauge reste au-dessus de 50 (R25). Aucun bonus ne dépasse 25 %: on ne devient pas un dieu parce qu'on a dîné. Le savon parfumé porte Soigné à 1,25, au plafond et pas au-delà (D52, décision du client du 2026-12-05; il montait à 1,3 jusqu'à la 0.23.0). Le cumul de l'aide, des bonus et des malus suit les formules de 4.13.

| Valeur | Départ | Plage | Raison |
|---|---|---|---|
| Faim: perte au repos | 2,0 points par minute réelle | 1,5 à 2,5 | de 100 à 0 en 50 minutes, soit un jour et une nuit |
| Faim: pendant un effort (outil, course) | perte multipliée par 1,5 | 1,2 à 2 | manger a du sens quand on travaille |
| Sommeil: perte éveillé | 1,6 point par minute | 1,3 à 2 | 52 après une journée, 20 après une journée et une nuit blanche: la nuit blanche se paie pile à l'aube |
| Hygiène: perte | 1,0 point par minute, plus 1 point par geste salissant (bêcher, fouiller, poulailler, pêche, pluie de boue) | | une toilette par jour suffit |
| Nuit au lit (saut) | sommeil à 100 (à 80 sur une paillasse ou un lit de dépannage, 4.3), faim moins 15, hygiène moins 10 | | on se lève avec l'envie d'un petit déjeuner |
| Sieste | plus 6 points de sommeil par minute réelle | 4 à 10 | de 20 à 60 en moins de 7 minutes |
| En-cas (fruit, pain) | faim plus 10 à plus 25 | | |
| Plat simple (réchaud) | faim plus 35 | | 2 à 3 par jour tiennent la faim au-dessus de 50 |
| Plat cuisiné (vraie cuisine) | faim plus 50 à plus 70, selon la réussite du mini-jeu | | |
| Repas spécial à deux | faim à 100 pour les deux, plus un bonus exclusif (ci-dessous) | | R26 |
| Se débarbouiller (pompe, rivière, fontaine) | hygiène plus 40, plafonnée à 60, geste de 1,5 seconde | | disponible dès le premier jour |
| Baquet (maison d'Aubrune) | hygiène à 100, 4 secondes derrière un paravent, l'anneau se remplit sous les yeux; on peut sortir avant la fin et garder ce qui est gagné | | un moment choisi, jamais subi |
| Douche ou bain (salle d'eau, bains publics de Hautefonte, source chaude de Combe-Veilleuse) | hygiène à 100, 3 secondes; avec un savon parfumé: bonus Soigné porté à 1,25 jusqu'à ce que la jauge repasse sous 50 | | un petit puits d'argent agréable |

**Repas spéciaux à deux** (R26): de gros repas en 4 étapes, cuisinés dans une vraie cuisine sur deux postes en même temps (l'un coupe pendant que l'autre remue; seul, on enchaîne les deux postes, deux fois plus longtemps), puis servis à table. Les deux s'assoient: une animation de repas de 15 secondes (on trinque, on se sert, vapeur et petits bruits de couverts). Le bonus exclusif vaut pour les deux tant que la faim de chacun reste au-dessus de 50.

| Repas spécial | Lieu d'origine | Bonus exclusif |
|---|---|---|
| Pot-au-feu du dimanche | Aubrune | **Bonne étoile**: une prise sur dix donne un exemplaire en plus |
| Tourte de la halte | Aubrune | **Mains sûres**: les outils améliorés et les outils fins (Hautefonte, 4.5) ne s'usent pas |
| Friture du canal | Hautefonte | **Beau parleur**: les commerçants paient 10 % de plus, dans la limite du plafond de rachat de 4.13 (prix final) |
| Fondue des veilleurs | Combe-Veilleuse | **Yeux de chat**: de nuit, les entrées rares se signalent par un scintillement |

Résultats de la simulation (60 journées, graine fixe):

| Profil | Habitudes | Faim en bonus | Sommeil en bonus | Hygiène en bonus | En pleine forme | Temps bloqué |
|---|---|---|---|---|---|---|
| Régulier | mange dès 55, dort chaque nuit, se lave dès 60 | 100 % | 100 % | 100 % | 100 % | 0 % |
| Tête en l'air | mange à 20, dort 6 nuits sur 10, se lave à 20 | 15 % | 67 % | 63 % | 6 % | 0 % |
| Noctambule | joue toutes les nuits, fait des siestes | 86 % | 24 % | 100 % | 21 % | 0 % |

Lecture: qui s'occupe de soi (2,5 plats simples et 1,3 toilette par journée) garde ses bonus toute la journée; qui néglige perd les bonus sans jamais être bloqué tant qu'il réagit au malus; le blocage à 0 ne touche que celui qui ignore le malus pendant plus de 6 minutes réelles (faim sous effort) à 12 minutes (sommeil). Veiller toutes les nuits est permis et coûte 1,7 sieste par journée.

### 4.5 Sac, barre d'outils, piles, outils

**Barre d'outils**: 5 emplacements dès le début, pour les outils comme pour les objets. Elle se replie 3 secondes après le dernier changement (l'outil se voit dans la main du personnage) et revient au changement d'outil, à un objet ramassé ou perdu, au coup d'œil et dans le carnet; un réglage la garde toujours visible. Il n'y a pas de sac au départ (R20): les poches sont la barre. Un objet ramassé sans place reste au sol, brille, et une bulle dit « Poches pleines ».

| Sac | Cases en plus de la barre | Où | Prix |
|---|---|---|---|
| Besace | 4 | Aubrune, offerte par Solange à l'acte 1 | quête |
| Sac de toile | 6 | Aubrune: offert par Rosalie à la fin de l'acte 2 (`rosalie-lettre`), et en vente à la mercerie de Solange pour qui est pressé, dès les besaces reçues | offert, ou 35 € |
| Sac à dos | 10 | Aubrune: offert par Solange à la fin de l'acte 3, après la Veillée (`solange-sac-a-dos`); la mercerie ne le vend pas | offert |
| Sac de voyage | 15 | Hautefonte, grand magasin | 250 € |
| Malle à bretelles | 20 | Combe-Veilleuse, plan trouvé, fabriquée à l'établi | matériaux |

Un sac remplace le précédent (repris à moitié prix). Les lieux suivants pourront monter à 25 et 30. À la maison: coffres de rangement de 20 cases (plan de Basile), mêmes piles.

| Famille d'objets | Pile maximale | Raison |
|---|---|---|
| Poisson, par espèce | 3 | R20 |
| Bûche | 5 | R20 |
| Planche | 10 | R20 |
| Pierre, ferraille | 5 | lourd |
| Légume, fruit, par espèce | 10 | une récolte de planche tient en une case |
| Œuf | 6 | fragile |
| Fleur, champignon, baie | 10 | |
| Insecte, par espèce | 3 | comme les poissons |
| Coquillage, plume | 10 | |
| Fossile, trésor | 1 | chaque trouvaille compte |
| Graines, par espèce | 20 | |
| Appât, fil, clous | 20 | consommables |
| Plat cuisiné, par recette | 3 | |
| Repas spécial | 1 | se mange à table |
| Meuble, vêtement, outil | 1 | |

**Outils** (R19). Les outils de base ne s'usent jamais et sont lents. Un outil amélioré remplace l'outil de base, travaille mieux et s'use; à 0 d'usure il est « émoussé »: toujours utilisable, mais plus lent que l'outil de base, jusqu'à réparation.

| Outil | De base (inusable) | Amélioré | Fin (Hautefonte) | Usure de l'amélioré | Émoussé | Réparation |
|---|---|---|---|---|---|---|
| Hache | arbre en 6 coups | 4 coups | 2 coups | 120 coups | 9 coups | meule de la forge: 2 € (atelier « Affûter »), le seul endroit où l'on répare; la pierre à aiguiser n'est plus vendue (décision du 5 décembre, Q12) |
| Bêche (potager, fouilles) | 1 case en 2 coups d'une seconde | 3 cases en ligne par coup | 9 cases par coup | 150 coups | 1 case en 3 coups | meule de la forge, comme la hache |
| Arrosoir | 3 cases par plein | 9 cases | 18 cases | 200 arrosages | fuit: 1 case par plein | rustine d'étain (1,50 € chez Mado), posée à l'établi |
| Canne à pêche | zone de tension étroite | zone 30 % plus large | 60 % plus large | 60 prises | zone plus étroite que la canne de base | bobine de fil neuf (2,50 €, épicerie) |
| Filet à insectes | portée 1 m | 1,5 m | 2 m | 80 coups | troué: une prise sur deux s'échappe | ficelle (1 €), raccommodé à la maison ou chez Solange |
| Marteau (restauration, établi) | fabrication en 6 coups d'une seconde | 4 coups | 2 coups | 100 fabrications | 9 coups | manche neuf: 1 planche, à l'établi |
| Appareil photo | un seul appareil, sans pellicule ni limite de poses (retrait du 11 novembre, q33) | | | ne s'use pas | | rien à réparer |
| Instrument | 3 airs | 6 airs | tous les airs | ne s'use pas, se désaccorde après 20 airs (fausses notes comiques) | | accordé par Armand, gratuit, ou soi-même avec un diapason (plan) |

Prix: amélioré 30 € et des matériaux, à la forge de Mado ou chez l'artisan concerné; fin 120 € à Hautefonte. L'usure restante se lit sur l'icône de l'outil (un petit arc qui se vide, hachuré quand il est usé), jamais par un chiffre. Aucun geste d'outil ne bloque plus de 1,5 seconde: la lenteur d'un outil de base ou émoussé, ce sont des coups en plus, chacun avec sa réponse, et l'on peut s'arrêter entre deux coups.

**Outils fins et réparation par lieu** (D30, A09). Un outil fin s'use 1,5 fois moins vite que l'outil amélioré (une usure 1,5 fois plus grande: 180 coups de hache, 225 de bêche, 300 arrosages, 90 prises, 120 coups de filet, 150 fabrications); émoussé, il travaille comme l'outil de base. La réparation se fait dans un lieu précis de chaque lieu:

| Lieu | Où l'on répare | Prix |
|---|---|---|
| Aubrune | la meule de la forge de Mado (inchangé) | 2 € |
| Hautefonte | la quincaillerie fine du Bazar Pivoine (l'atelier du dépôt en variante, au choix du plan) | 3 €: la ville est plus chère |
| Combe-Veilleuse | la forge d'Hugo dès que son comptoir ouvre (CV/08 4.2); avant cela, l'établi de la remise T6, avec une pièce à fabriquer (CV/03) | matériaux |

### 4.6 Économie

**Monnaie: l'euro** (décision du client, 10 novembre). Elle vaut dans tous les lieux et ne demande aucune explication. Tous les prix sont des multiples de 0,10 € et s'affichent « 1,20 € ». À l'écran, la bourse montre une pièce et un nombre. Les prix sont ceux d'un petit monde: justes pour un œuf ou un pain, volontairement modestes pour une pièce de maison (on paie les matériaux, pas un chantier).

- **Bourse** par joueur; **coffre commun** (R10), qui se verse et se retire depuis le carnet, partout, sans guichet (décision du client du 11 novembre, q33; touches V et R du carnet). Les deux y versent et en retirent librement. Le coffre commun paie seul les achats du foyer (pièces de la maison, cuisine, salle d'eau, établi); ces achats peuvent se compléter par les bourses. Tout le reste se paie de sa bourse.
- **Vente** (R34): uniquement aux commerçants, dans le thème de leur métier. Chaque commerçant affiche à son ardoise ce qu'il achète. Ce qu'il n'achète pas, il le dit avec son caractère (« Du goujon ? Ça sent la vase. »). Chaque matin, chaque commerçant a un **besoin du jour** écrit à la craie devant sa boutique: cet objet est payé 50 % de plus. Livré (5 décembre): l'ardoise est posée devant sept commerces (épicerie, fournil, mercerie, forge, atelier de Basile, ferme, café), à la craie, « Fermé » hors des heures, essuyée si le commerce n'est pas tenu, identique chez l'invité (`src/rendu/lieu/ardoises.ts`, `tests/rendu/ardoises.test.ts`); le besoin du jour se lit aussi dans l'écran de boutique.
- **Mémoire des prix** (validée le 10 novembre): le carnet retient, pour chaque objet, le prix vu chez chaque commerçant déjà visité, par l'un ou l'autre des joueurs. Dans le sac, la fiche d'un objet montre qui l'achète et à combien; un prix jamais vu reste un point d'interrogation.
- **Boutiques** (R64): un menu en images, deux onglets (Acheter, Vendre), les objets vendables du sac déjà triés, le prix de ce commerçant sous chaque objet, un bouton « Tout vendre de cette sorte ».
- **Derrière le comptoir** (livré le 11 novembre): Odette, Achille, Colette, Solange et Mado se tiennent derrière leur comptoir, hors de portée; on s'adresse à eux par-dessus. La touche d'action ouvre d'abord ce qu'ils ont à dire (histoire, quête, souvenir, décision à deux qui attend ta réponse), une fois par jour, puis la boutique; dans la boutique, « Parler » rouvre la conversation. Basile et Margot vendent dehors, là où ils travaillent. Règle: `src/simulation/commerces/README.md` (« Comptoir tenu »); emplacements: `economie-aubrune.md`.

Prix d'achat par les commerçants d'Aubrune (en euros, « non » = n'achète pas). Extrait des fiches `donnees/lieux/aubrune/commerces/`; la liste complète (poissons, plats, trouvailles de berge) est dans `economie-aubrune.md` section 2, et en cas d'écart les données font foi. Il n'y a pas de commerce à l'école: Armand ne rachète rien (décision du client du 11 novembre, q33).

| Objet | Odette, épicerie | Achille, fournil | Colette, café | Basile, menuiserie | Mado, forge | Solange, mercerie | Margot, ferme |
|---|---|---|---|---|---|---|---|
| Œuf | 0,60 | 1,00 | 0,70 | non | non | non | non |
| Radis | 0,50 | non | 0,70 | non | non | non | non |
| Carotte | 0,80 | non | 1,10 | non | non | non | non |
| Pomme | non | 0,70 | 0,60 | non | non | non | non |
| Goujon | non | non | 2,90 | non | non | non | non |
| Truite | 2,00 | non | 7,20 | non | non | non | non |
| Girolle | 1,00 | non | 1,60 | non | non | non | non |
| Bûche | non | 0,50 | non | 1,40 | 0,40 | non | non |
| Planche | non | non | non | non | non | non | non |
| Pierre | non | non | non | non | 0,60 | non | non |
| Plume de héron | non | non | non | non | non | 0,80 | non |
| Coquelicot (fleur des champs) | 0,40 | non | 0,50 | non | non | 0,60 | 0,50 |
| Coquille de rivière | non | non | 0,60 | non | non | 1,20 | non |
| Soupe de légumes (plat) | 1,50 | non | 2,00 | non | non | non | non |

Lecture: l'épicerie prend presque tout ce qui se mange, au prix le plus bas; l'artisan ou le café qui en a vraiment besoin paie nettement plus (l'œuf: 1,00 € au fournil contre 0,60 € à l'épicerie; la bûche: 1,40 € chez Basile contre 0,40 € à la forge; la truite: 7,20 € au café contre 2,00 € à l'épicerie). Basile ne rachète pas les planches qu'il vend, et l'épicerie ne rachète plus la pomme qu'elle vend. Les insectes et les fossiles ne se vendent à personne: ils vont au carnet. Chaque commerçant a un plafond de rachat par jour, de 6 € à la ferme des Delmas à 85 € au café.

Puits d'argent (R33): le logement, les meubles et la décoration, les vêtements, les outils, les sacs, les consommables. Embellir un lieu et rouvrir la ligne ne s'achètent jamais: ce sont des récompenses de quêtes. Exception voulue par le client (5 décembre, Q54): l'achat de la cuisine de la maison du garde (150 €) reste un passage obligé de l'acte 3, car l'étape `repas` (le pot-au-feu) ne se franchit qu'avec la cuisine payée; c'est un achat de logement, un puits d'argent permis, et non un embellissement de lieu ni la réouverture de la ligne, qui restent sans prix.

| Dépense | Prix en euros | Payé par |
|---|---|---|
| Pain (faim plus 25) | 1,20 | bourse |
| Plat du jour au café (faim plus 50) | 3,00 | bourse |
| Sachet de 5 graines | 1,00 à 4,00 | bourse |
| Savon parfumé | 1,50 | bourse |
| Vêtement | 6 à 40 | bourse |
| Meuble | 4 à 60 | bourse ou coffre |
| Outil amélioré | 30 | bourse |
| Maison d'Aubrune: cuisine | 150 | coffre commun |
| Maison d'Aubrune: chambre | 300 | coffre commun |
| Maison d'Aubrune: troisième pièce | 450 | coffre commun |
| Maison d'Aubrune: étage | 800 | coffre commun |
| Salle d'eau (baquet remplacé par une douche) | 120 | coffre commun |

Résultats de l'**ancien modèle** (`docs/jeux/jeu-1/simulations/refonte_besoins_economie.py`, version 0.2 du cahier: revenu moyen par pile, sacs achetés; deux joueurs, la moitié des gains versée au coffre, 10 % du coffre en meubles). **Archive**: ces deux tableaux ne sont plus la référence d'Aubrune; ils restent ici parce que le test de CA-13 les compare à la sortie de ce script. La référence est le modèle réparé (`economie_aubrune.py`), plus bas et dans « Revenus et puits par lieu ».

| Revenu d'un joueur | Euros par journée (40 % du temps à récolter et vendre) |
|---|---|
| sans sac, outils de base | 21,80 |
| besace de 4 | 26,70 |
| sac de 6, outils améliorés | 39,50 |
| sac de 10, outils améliorés | 41,10 |

Paliers atteints (les lignes des sacs et des outils viennent de l'ancien modèle, les lignes de la maison du modèle réparé):

| Palier atteint au jour de jeu | Duo tranquille (25 % du temps) | Duo médian (40 %) | Duo appliqué (55 %) |
|---|---|---|---|
| Sac de 6 pour chaque joueur | 5 | 7 | 3 |
| Cuisine | 7 | 6 | 6 |
| 3 outils améliorés par joueur | 16 | 9 | 7 |
| Sac de 10 pour chaque joueur | 23 | 14 | 11 |
| Salle d'eau (120 €, ajoutée le 4 décembre) | 9 | 9 | 9 |
| Chambre | 16 | 14 | 14 |
| Troisième pièce | 26 | 22 | 22 |
| Étage | 43 | 35 | 35 |

Durées de la maison calculées par `economie_aubrune.py` (réparé le 5 décembre: il lit les prix et les rayons dans les données du jeu, salle d'eau de 120 € et rayon tournant des commerces compris; corrigé le 30 décembre, question 78: il ne compte chaque chose qu'à partir de l'acte où l'on peut l'atteindre), dans l'ordre que propose le jeu: cuisine, puis salle d'eau (le devis de Basile suit la cuisine), chambre, troisième pièce, étage. La salle d'eau n'est exigée par aucune étape: payée en dernier, elle avance la chambre au jour 12 (médian, appliqué) ou 13 (tranquille) et l'étage au jour 33 (médian, appliqué) ou 40 (tranquille), ces jours sans la cueillette (avec elle, toujours salle d'eau en dernier: chambre au jour 11 (médian, appliqué) ou 13 (tranquille), étage au jour 30 (médian), 29 (appliqué) ou 39 (tranquille)); le détail est dans `economie-aubrune.md`. Décision du client (Q55): on garde le jeu tel qu'il est et le cahier suit. Les anciennes durées (chambre 11 ou 12, troisième pièce 18 à 22, étage 31 à 39) ne valent plus. Les prix (150, 300, 450 et 800 €) ne changent pas.

**Avec la cueillette** (décision du client, 29 décembre 2026, question 71: « Le cahier suit le jeu (19 et 32) »): un duo médian paie sa **troisième pièce au jour 20** (question 78, 30 décembre 2026: « Oui : le cahier prend le calcul plus juste (jour 20 et jour 32) », qui ne compte chaque chose qu'à partir du moment où l'on peut l'atteindre) et son **étage au jour 32**; le duo tranquille aux jours 25 (question 78) et 41, le duo appliqué aux jours 19 et 30 (`economie_aubrune.py --avec-cueillette`, détail dans `economie-aubrune-cueillette.md`). Ces jours font foi. Les trois autres pièces, avec la cueillette (même script, ordre conseillé; tranquille, médian, appliqué): cuisine aux jours 6, 6 et 6; salle d'eau aux jours 9, 8 et 8; chambre aux jours 15, 13 et 13. Le tableau ci-dessus reste la sortie du script sans la cueillette, que contrôle CA-13.

Rythme de la maison accéléré le 11 novembre, à la demande du client (« la maison trop lente »): rachats et plafonds des commerçants d'Aubrune relevés, prix des pièces inchangés. Les cinq lignes de la maison (salle d'eau comprise) viennent du modèle d'Aubrune (`docs/jeux/jeu-1/simulations/economie_aubrune.py`, détail dans `economie-aubrune.md`), les lignes du sac et des outils de l'ancien modèle.

**Ce que fait le jeu publié pour les sacs** (les deux lignes « Sac de 6 » et « Sac de 10 » ci-dessus sont celles de l'ancien modèle, où chaque sac s'achetait; elles ne sont pas monotones, le duo médian y paie son sac de 6 après le duo tranquille, et ne disent pas quand le jeu donne les sacs). Dans le jeu: la besace de 4 est offerte par Solange à l'acte 1; le sac de toile de 6 est offert par Rosalie à la fin de l'acte 2 (effet `give_bag` de `donnees/lieux/aubrune/dialogues/rosalie-lettre.json`) et vendu 35 € par Solange à qui le veut plus tôt (`donnees/lieux/aubrune/commerces/mercerie-merigot.json`); le sac à dos de 10 est offert par Solange à la fin de l'acte 3, après la Veillée (`give_bag` de `donnees/lieux/aubrune/dialogues/solange-sac-a-dos.json`), et ne se vend pas. Un duo qui n'achète rien a donc son sac de 6 vers le jour 10 et son sac de 10 vers le jour 17, aux jours de la suite principale (6.3). La cuisine ne s'achète qu'après la scène du règlement (jour 5) et la chambre après celle de la trappe (jour 11): la cuisine arrive au jour 6 (médian, appliqué) ou 7 (tranquille); la chambre, qui passe après la salle d'eau, arrive aux jours 14 (médian, appliqué) et 16 (tranquille), sans la cueillette; avec elle, la cuisine arrive au jour 6 pour les trois duos et la chambre au jour 13 (médian, appliqué) ou 15 (tranquille).

Lecture: le sac agrandit surtout le confort (moins d'allers-retours), ce sont les outils qui augmentent le revenu. Les trois duos ont leur cuisine au jour 6 avec la cueillette (sans elle, au jour 7 pour le tranquille), avant le pot-au-feu de l'acte 3 qui la demande (6.3), et leur étage entre les jours 30 et 41 avec la cueillette (appliqué 30, médian 32, tranquille 41; sans cueillette: 35, 35 et 43), au cours de la troisième saison (14 jours par saison): la maison reste un but au long cours, y compris quand on revient à Aubrune depuis un autre lieu. Les jours de la maison ont été recalculés le 5 décembre par le modèle réparé, puis le 30 décembre (question 78); ils ne sont plus ceux de la version 0.1. Le modèle réparé reste simple (pas de fêtes; la commande du samedi, environ 60 € par semaine au coffre, n'y est pas et avancerait l'étage de trois à cinq jours, `economie-aubrune.md` section 6.1).

**Économie entre les lieux** (D28, A07). Sacs et objets circulent (4.1); cinq règles empêchent qu'un aller-retour en train devienne une ferme à argent:

1. Un objet produit dans un lieu se rachète ailleurs au plus 1,5 fois son meilleur rachat dans ses lieux d'origine (formule en 4.13). Le plafond porte sur le **prix final payé au joueur**, besoin du jour (+50 %) et Beau parleur (+10 %) compris. L'œuf d'Aubrune, racheté 1,00 € au mieux au fournil, se rachète 1,40 € aux Halles de Hautefonte (HF/08 5.3): conforme; s'il y est le besoin du jour, il est payé 1,50 € et non 2,10 €, et Beau parleur n'y ajoute rien.
2. **Lieux d'origine.** Chaque fiche d'objet porte un champ `origine`: la liste des lieux où l'objet se produit (récolte, pêche, élevage, cueillette, fouille, fabrication). Le « meilleur rachat » de la règle 1 est le plus haut rachat parmi ces lieux. Un objet vendu dans l'un de ses lieux d'origine n'y a pas d'autre plafond que la règle 1: à Aubrune, le besoin du jour porte un objet au plus à 1,5 fois le prix du commerçant, donc au plus à 1,5 fois son meilleur rachat, et rien ne change dans le jeu publié. Une fiche sans `origine` est refusée par le validateur dès qu'un deuxième lieu existe.
3. Aucun objet vendu dans un lieu ne se rachète plus cher dans aucun lieu (règle d'Aubrune étendue à toute la ligne). La halle au poisson de Hautefonte vend le gardon 3,00 € et le rachète 2,40 € (HF/08 5.5): conforme.
4. **Plafonds de rachat par commerce et par jour**, la vraie borne. Ceux de Hautefonte sont une livraison obligatoire de sa fiche d'ouverture (6.0, point 5) et de la simulation du jalon H0, en euros par jour: chaque commerce a son plafond, et, dans ce plafond, une **part « autres lieux »** pour les objets dont aucun lieu d'origine n'est Hautefonte, au plus égale au plafond du commerce comparable d'Aubrune multiplié par 1,5. Aucun plafond n'est encore chiffré (4.6, « Revenus et puits »).
5. **Aucune boucle ne domine.** La simulation de H0 compare au revenu de la ville la boucle « produire à Aubrune, vendre en ville » (potager, poules et pêche d'Aubrune, aller-retour de 4 h de jeu, soit 8 min 20 s réelles, compris): par heure réelle de jour joué, elle doit rapporter moins que le revenu cible de Hautefonte, pour les trois profils. Si elle domine, on baisse la part « autres lieux » des plafonds, jamais les prix d'Aubrune.

Le pont « produits du terroir » reste un plaisir (« 18 œufs en poche rapportent 25 € », HF/08 5.9) sans devenir une boucle.

**Revenus et puits par lieu** (D29, A08). **Une seule unité**: euros **par heure réelle de jour joué, pour le duo**, revenu brut des ventes et des paies, avant les repas, mêmes profils (25, 40 et 55 % du jour à gagner de l'argent). Une journée de jeu compte ses 30 minutes de jour (1 812 s réelles, soit 1,99 journée par heure réelle de jour); la nuit jouable n'entre dans aucun des deux modèles. Chiffres de la partie « Réconciliation » de `hautefonte/simulation-economie-hautefonte.py` (graine 512), qui relance le modèle réparé d'Aubrune; ils remplacent le « 124 à 130 € par jour », le « par minute réelle » et les « 2 800 € » de la 0.5.

| Lieu | Revenu du duo médian | Puits | État |
|---|---|---|---|
| Aubrune | **référence: 124,97 € par journée, soit 248 € par heure réelle de jour** (acte 3, cuisine payée: `economie_aubrune.py`; 130,97 € avant la cuisine). Le duo appliqué a le même revenu (plafonds des commerçants atteints), le tranquille 100,54 € (200 € par heure) | maison, meubles, tenues, outils, sacs (tableau ci-dessus) | publié, inchangé |
| Hautefonte | **cible de départ, à simuler**: 1,2 à 1,5 fois Aubrune, soit 150 à 187 € par journée (298 à 372 € par heure réelle de jour) | **cible de départ, à simuler**: des puits désirables de **3 500 à 7 000 €**, valeur centrale **5 884 €**, détail ci-dessous: 45 meubles de ville en six séries, plus chers qu'à Aubrune; tenues de ville; sac de voyage de 15; outils fins; bains toniques; brasserie; tickets de tram avant la gratuité | à refaire: le modèle actuel du script donne au duo médian 62,30 € par journée, paie du lundi comprise (124 € par heure), soit 0,50 fois Aubrune; aucun prix de HF/08 section 5 n'est arrêté avant la nouvelle simulation |
| Combe-Veilleuse | aucune cible avant l'ouverture des comptoirs | on y vit de son épargne et des gamelles d'Émile (CV/08 4.2, phase 0: rien ne se vend ni ne s'achète), puis les comptoirs des vivants rouvrent un par un (phase 1) | la solitude du lieu passe aussi par l'argent |

**Épargne réelle à l'arrivée à Hautefonte** (même script; ordre de la maison conseillé par le jeu, la moitié du revenu net au coffre commun; commande du samedi non comptée). Le duo médian arrive après 16 à 18 journées à Aubrune (6.3). Au soir du jour 17, il a payé la cuisine, la salle d'eau et la chambre; il a **218 € au coffre commun et 807 € dans les deux bourses**, soit une épargne de **621 à 1 025 €** selon qu'il a dépensé la moitié de ses bourses (meubles, outils, tenues, comme `meubles_aubrune.py`) ou rien; aux jours 16 et 18: 531 à 905 € et 711 à 1 145 €. Il lui reste à payer à Aubrune la troisième pièce et l'étage, **1 278,80 €** matériaux compris: c'est un puits concurrent de la ville. Le duo tranquille arrive avec 413 à 746 € au jour 17, et le même reste de maison. Les 2 800 € de la revue d'équilibrage étaient le solde des jours 34 à 56, une fois la maison finie: ils ne sont pas dans les poches à l'arrivée. Les chiffres qui précèdent sont **sans cueillette** (sortie de `hautefonte/simulation-economie-hautefonte.py`, qui lit `economie_aubrune.py`, relancé le 30 décembre). **Avec la cueillette** (question 71; boucle du script reprise avec les jours cueillis le 30 décembre, sur le calcul corrigé: **aucune option d'un script ne donne les montants qui suivent**): le duo médian a au soir du jour 17 **309 € au coffre commun et 898 € dans les deux bourses**, soit une épargne de **757 à 1 206 €** (aux jours 16 et 18: 659 à 1 075 € et 856 à 1 338 €); le duo tranquille 453 à 800 €, l'appliqué 807 à 1 272 €; il leur reste la troisième pièce et l'étage, 1 278,80 €.

**Somme à absorber** pendant la suite principale (cible de départ, à simuler): revenu cible x séjour + épargne à l'arrivée, soit (150 à 187 €) x (28 à 32 journées, 6.5) + (621 à 1 025 €) = **4 820 à 7 023 €**. Les puits désirables de la ville visent cette somme, moins le reste de la maison d'Aubrune pour la borne basse: **3 541 à 7 023 €**, soit **111 à 251 € par journée de séjour**; valeur centrale (rapport 1,35, 30 journées, épargne au milieu): **5 884 € à absorber, dont 1 279 € peuvent aller à la maison d'Aubrune**. Ces montants sont sans cueillette (même sortie de script). Calculés le 30 décembre avec l'épargne cueillie (757 à 1 206 €), et donnés par aucune option d'un script: la même formule donne 4 956 à 7 205 €, puits désirables de 3 677 à 7 205 € (115 à 257 € par journée) et 6 043 € en valeur centrale. Ces cibles ne fixent aucun prix.

Méthode, au jalon H0 (13.1): refaire le modèle de Hautefonte dans `simulation-economie-hautefonte.py` sur celui d'Aubrune (mêmes profils, même graine, même unité, revenu par commerce et plafonds par commerce de la règle 4 ci-dessus), relancer la partie « Réconciliation », vérifier la règle 5 (aucune boucle ne domine), puis une revue d'équilibrage; ce n'est qu'ensuite qu'un prix s'écrit. La ville est chère et on y gagne plus, ce qui est aussi un signal de métropole (6.5).

### 4.7 Activités

Chaque activité existe dans une forme adaptée au lieu (R28). Règles communes: une touche; une prise nouvelle est fêtée (le personnage la montre, un jingle, une ligne de texte, l'entrée s'écrit au carnet); une prise connue va vite.

| Activité | Règle | Aubrune | Hautefonte | Combe-Veilleuse |
|---|---|---|---|---|
| Potager (R30) | rien ne meurt; une plante mûrit en 2 à 6 jours; un jour arrosé (ou de pluie) compte double et monte la qualité; 6 cases, puis 12, puis 24 | oui | jardinières du balcon (4 cases) | potager de la gare (8 cases), légumes de brume |
| Pêche (R29) | mini-jeu en trois temps: viser l'ombre (jauge de lancer), ferrer au bon plongeon du bouchon (il y a des feintes), puis tenir la ligne: le poisson tire à gauche ou à droite, on contre avec Q et D pour garder la tension dans la zone, on mouline avec Espace quand il fatigue. Ligne trop tendue 1,5 s: il s'échappe, on perd l'appât. Durée: 15 à 45 secondes selon l'espèce. À deux: l'autre peut donner le coup d'épuisette final (prise de qualité supérieure) | rivière, bief, étang | canal et port | lac de brume, de nuit surtout |
| Insectes (R28) | approche lente (marcher sans courir), coup de filet dans la fenêtre | prés, bois | papillons du parc, pigeons bagués à photographier plutôt qu'à attraper | lucioles et papillons de nuit |
| Fouilles | un sol qui scintille, la bêche; un fossile est une trouvaille entière (le fossile en plusieurs morceaux est retiré, q33) | le long de la voie, la Côte | les puces du dimanche: on chine dans des caisses (même mini-jeu, sans pelle) | les ruines |
| Coquillages et rivière | ramassage au bord de l'eau, selon l'heure et la pluie | berges | quais à marée basse | rives du lac |
| Photo | cadrer un sujet demandé ou un point de vue; les photos se collent au carnet; les cadres sont des meubles de décor, sans lien avec les photos (retrait du 11 novembre, q33) | paysages, habitants | scènes de rue | ce que l'œil ne voit pas (5.4) |
| Musique | mini-jeu de rythme à quatre touches (Q, S, D, F); à deux, deux instruments, un duo | fanfare de la halte | cabaret, musiciens de rue | kiosque |
| Cuisine (R32) | réchaud: une étape (retirer du feu dans la fenêtre), plats simples; vraie cuisine: 2 à 4 étapes (couper en rythme, régler le feu, assaisonner), trois réussites (simple, réussi, parfait), jamais de plat perdu | réchaud puis cuisine | cuisine de l'appartement, recettes de brasserie | poêle du wagon, recettes anciennes |
| Basse-cour (R31) | autonome: une trémie de 20 rations, chaque poule mange une ration et pond un œuf par jour dans un pondoir de 12. Deux gestes: remplir, ramasser tout. Un panneau unique en 3D montre les poules (nom, humeur), le niveau de grain, les œufs. Le niveau de grain se voit aussi sur la trémie dans le monde. Sans grain, elles ne pondent plus, rien d'autre. Caresser une poule: une chance sur dix d'un œuf roux le lendemain. 4 poules, puis 6, puis 8 | oui | non | non (une chouette apprivoisée, à nourrir, qui rapporte un objet par nuit) |
| Fabrication (R59) | à l'établi, sur plans (quêtes, amitié, fouilles, achat); matériaux en piles | meubles de campagne, coffres, outils | peu de fabrication: on achète | plans anciens, lanternes |

**Petites activités propres au lieu** (R13), qui rapportent un peu d'argent ou de ressources, toujours rejouables:

| Lieu | Activités |
|---|---|
| Aubrune | quilles au café (2 à 6 €); course de draisine sur la voie, à deux en pompant en alternance, ou seul contre le chrono. Ricochets et balles de foin sont retirés (décision du client du 11 novembre, q31) |
| Hautefonte | service du midi à la brasserie (Midi pile: prendre et porter les commandes, pourboires); tir à la ficelle de la fête foraine; la Vitrine du Bazar Pivoine; cabaret du Moineau Gris. Hors de la version 1 (D44, A24): le lâcher de journaux à vélo (la Tournée, à repenser), la course de triporteurs, qui attend la Tournée, et le Poste (la radio en direct, à reprendre avant prototype); l'étape `tournee` se joue en variante scène |
| Combe-Veilleuse | cache-cache avec les enfants fantômes; partie de cartes contre un revenant mauvais perdant; allumer les veilleuses de la grand-rue avant minuit |

**Événements** (R35), un par saison et par lieu, de 10 h à 22 h, sans rien à rater (ils reviennent chaque année). Règle générale des fêtes (D35, A14): chaque lieu a un jour de fête fixe dans la saison, jamais le même que les autres lieux; de 10 h à 22 h, ou de 10 h à 2 h quand la fête a une partie de nuit; une activité de repli par fête si sa mécanique propre manque. Jours retenus: Aubrune le jour 13 de la saison (un samedi, livré), Hautefonte le dimanche 14 (jours 14, 28, 42 et 56 de l'année, HF/08 section 2), Combe-Veilleuse le dimanche 7 (jours 7, 21, 35 et 49, de 10 h à 2 h: le jour avec les vivants, la nuit avec les esprits, CV/08 section 5). Le samedi 13 et le dimanche 14 font un week-end de fêtes à 2 h de train l'un de l'autre.

| Lieu | Printemps | Été | Automne | Hiver |
|---|---|---|---|---|
| Aubrune | Fête des barrières fleuries | Nuit des lumignons | Concours de la soupe | Veillée du premier train |
| Hautefonte | Grande braderie | Bal des quais | Salon de la radio | Vitrines de fin d'année |
| Combe-Veilleuse | Réveil du lac | Bal du kiosque | Nuit des veilleuses | Grand silence |

### 4.8 Collections

Dans le carnet seulement (R55), communes aux deux joueurs. Liste de R56:

| Collection | Aubrune | Hautefonte | Combe-Veilleuse | Comment |
|---|---|---|---|---|
| Poissons | 16 | 10 | 10 | pêche |
| Insectes | 16 | 6 | 12 | filet |
| Fossiles et trésors | 12 | 10 | 14 | fouilles, puces |
| Fleurs | 12 | 6 | 8 | cueillette (pas de croisement: non coché en R28) |
| Tenues | 15 pièces par catégorie au total du jeu (R50), réparties entre les lieux | | | boutiques, cadeaux, quêtes |
| Recettes | 18 | 14 | 10 | habitants, essais, quêtes |
| Cartes postales et photos | 12 | 12 | 12 | points de vue, sujets demandés |
| Musiques | 8 | 8 | 6 | partitions trouvées, airs appris |

Une collection complète dans un lieu donne un meuble trophée unique. Les meubles ne sont pas une collection (non cochés en R56).

Aucun lieu n'ouvre d'onglet de collection en plus (D50, A30): à Combe-Veilleuse, le Livre de réclamations d'Aglaé (12 pièces, CV/08 3.8) se range dans les cartes postales et photos du lieu, même carnet, même gabarit. Les « Lettres de la ligne » du bureau 512 (56 lettres, 4.2) sont une collection de lecture rangée dans la pièce elle-même. Les tickets d'époque de Hautefonte (10, HF/08 3.8) suivent la même règle: leur rangement dans un onglet existant se décide à la fiche d'ouverture du lieu (6.0, point 7).

### 4.9 Habitants

- **Habitants de la 0.13 gardés et refondus** (décision du 10 novembre): mêmes prénoms et mêmes métiers quand ils servent l'histoire, apparence recomposée depuis le nouveau catalogue, caractère resserré, tous les textes et toutes les quêtes réécrits.
- **Humains** (R43), **personnalités marquées** (R44): chaque habitant a un registre de langue, un tic, un sujet favori, une mauvaise foi bien à lui. Aucun habitant ne ressemble à un autre, y compris physiquement (R50); les habitants secondaires ont la même qualité de modèle et d'écriture que ceux des quêtes, avec moins de texte (R36).
- **Dialogue** (R37, R63): bandeau bas avec portrait, lettre par lettre (40 caractères par seconde), trois lignes au plus par page; Espace affiche tout, puis passe. **Babil** (R38): chaque habitant a un instrument pour voix (Firmin un basson, Jeanne un pipeau, Honorine une boîte à musique), dont les notes suivent les syllabes et la ponctuation. Émotions en onomatopées stylisées au-dessus de la tête (R51); avant de parler à un joueur à l'hygiène basse, l'habitant ouvre sa remarque par « Pff ! » (le signe retenu partout: bible, interface et dialogues; l'onomatopée dessinée au-dessus de la tête n'est pas livrée, question Q13), et le choix de dialogue qui échouerait porte une goutte barrée: on sait pourquoi avant de choisir.
- **Amitié** (R39): 5 cœurs de 100 points par habitant et par joueur. Jamais de perte.

| Geste | Points | Limite |
|---|---|---|
| Première conversation du jour | 5 | une par jour |
| Cadeau aimé, adoré | 15, 30 | un par jour |
| Petite demande rendue | 20 | |
| Étape d'une suite de quêtes où il joue | 50 | |
| Hygiène au-dessus de 50 | gains multipliés par 1,2 | |
| Hygiène sous 20 | aucun gain | |

- **Confidences** (vérifié: chaque habitant en a deux, aux seuils de 200 et 400 points): à 2 et à 4 cœurs, l'habitant confie quelque chose (un souvenir, un soupçon, un aveu), qui s'écrit à sa page du carnet. Certaines confidences sont des indices: elles ouvrent une étape d'une suite secondaire ou une piste de l'histoire principale. On les obtient par ce qu'on a fait pour lui, jamais en les achetant ni en les échangeant. Elles demandent aussi, selon l'habitant, d'avoir franchi une étape de l'histoire ou entendu la première confidence. Les révélations qu'une étape de quête ouvre après un service rendu (celles d'Honorine, en 6.3) ne passent pas par les cœurs.
- **Mémoire** (R41): le jeu tient un registre de souvenirs (étapes franchies et choix, premières prises, cadeaux, tenue portée, fois où l'on est venu sale, nuits blanches, fêtes). Chaque habitant a au moins 12 répliques conditionnées par un souvenir, dont 4 sur ce qu'a fait l'autre joueur (« Ta moitié m'a vendu douze œufs hier. Douze ! »). Une réplique de souvenir ne se dit qu'une fois. Livré (5 décembre): le souvenir de tenue, par une condition de données « porte telle pièce » (`src/donnees/schemas/regles.ts`) et une réplique chez huit habitants (Achille, Basile, Colette, Léon, Mado, Margot, Odette, Solange; `dialogues/*-souvenir-tenue.json`), dite une seule fois et seulement à celui qui porte la pièce (`tests/souvenir-de-tenue.test.ts`).
- **Petites demandes** (R40): au plus une par jour de jeu dans le lieu, portée par un seul habitant, signalée par une bulle (R69), jamais obligatoire, jamais requise par une suite. Moins de 10 % des répliques écrites.
- **Repeuplement** (R42): Aubrune compte 10 habitants à l'arrivée et 21 à la fin (trois au train de l'acte 2, cinq au deuxième train de l'acte 3, Martial après la Veillée, plus Rosalie et le Contrôleur qui viennent avec les trains); les nouveaux descendent du train après chaque acte, emménagent dans une maison rouverte, et le bourg change (volets ouverts, vitrine rallumée, fumée). À Hautefonte, c'est la clientèle du commerce aidé qui grossit, et la foule apprend le nom des gardes (HF/10 1.3); à Combe-Veilleuse, les vivants remontent de Pied-de-Combe un par un, chacun par le fait d'étape écrit à sa fiche, à mesure que les esprits sont apaisés et que les quartiers se rallument (CV/04 section 3). Le jeu compose aussi des passants depuis le catalogue de pièces, pour les quais et les rues: à Hautefonte, une foule de passants composés (une réplique chacun, jamais deux pareils à l'écran) autour de 20 habitants écrits; règle validée le 10 novembre: 20 habitants écrits par lieu (Aubrune en compte 21, voir 6.2).
- **Deux niveaux d'écriture** (D32, A11; C3 tenu). Un **habitant complet** suit le gabarit d'Aubrune: planning, cœurs, 12 souvenirs dont 4 sur l'autre joueur, deux confidences, cadeaux. Une **figure** a un planning et 6 répliques, sans cœurs (contrôleur de tram, vendeurs, retardataires). Chaque lieu compte 20 habitants complets; les figures et la foule composée s'y ajoutent. Hautefonte: les 20 complets sont ceux qui portent une étape ou une suite, choisis parmi les 25 habitants écrits et les 4 secondaires de HF/04; les autres passent figures. Combe-Veilleuse: 20 complets choisis parmi les quinze esprits, les neuf vivants et Émile (CV/04); les 12 retardataires sont des figures. Une métropole se ressent par la foule (6.5), pas par des fiches complètes de plus.

### 4.10 Quêtes et suivi

- Une suite principale et 6 suites secondaires par lieu, dans une plage de 6 à 8 (D33, A12); la version 1 d'un lieu peut n'en livrer qu'une partie, le reste à la Bêta du lieu (6.5, 6.6). Une suite se joue en étapes longues; chaque étape passe par une activité (pêcher, photographier, cuisiner, fouiller, veiller la nuit), par un déplacement dans une zone nouvelle ou par une conversation où l'on doit avoir compris quelque chose. Aucune étape ne se réduit à « rapporte N objets », sauf dans l'acte 1 d'Aubrune, qui apprend les gestes (R27).
- Histoire très guidée (R70): la page « Histoire » du carnet dit toujours quoi faire ensuite, en une phrase. Les suites secondaires s'ouvrent par les actes et par les cœurs.
- **Coup d'œil à la demande** (R68, validé le 10 novembre): la touche G montre pendant 3 secondes une flèche au sol vers l'objectif de la suite choisie au carnet (un losange sur l'objectif s'il est à l'écran), les trois besoins, la barre d'outils et un repère vers l'autre joueur au bord de l'écran. Puis tout disparaît.
- **Zones qui s'ouvrent**: chaque acte ouvre une partie du lieu (5.2).
- Deux joueurs, une histoire: une étape franchie par l'un l'est pour les deux; l'autre reçoit une ligne au bas de l'écran (« Étape franchie: la cave du garde-barrière ») et retrouve la scène au carnet, à relire.
- **Décisions à deux**: à la fin de certaines suites, un choix que les deux doivent valider du même côté. Aucune option n'est mauvaise; le lieu en garde la trace. **Règle solo** (une décision n'est jamais une étape ⚑, 2.1): le joueur présent propose son choix; l'autre le voit au carnet, où qu'il soit, et le confirme ou propose l'autre option, sans avoir à venir. Tant que les deux choix ne sont pas du même côté, la décision attend, sans coût ni limite de temps, et l'étape suivante de la suite reste ouverte; il n'y a jamais d'option par défaut. L'écran le dit chez les deux (« Ta moitié propose: ... »). On se le dit à voix haute: c'est le but.

### 4.11 Cas limites

| Cas | Règle |
|---|---|
| Deux joueurs sur le même objet | le premier appui (heure de l'hôte) gagne; l'autre voit l'objet partir et reçoit le son de refus doux |
| Deux joueurs parlent au même habitant | chacun sa conversation, l'habitant se tourne vers le dernier arrivé entre deux pages |
| L'un dort, l'autre veille | le dormeur fait une sieste (pas de saut); une ligne dit au veilleur « Ta moitié dort. Va te coucher pour passer au lendemain. » |
| 6 h arrive pendant un mini-jeu ou un dialogue | le jour change à la fin du geste, sans coupure |
| Faim à 0 sans rien à manger ni un euro | Odette (ou l'équivalent du lieu) offre une soupe par jour: « Ça me fait mal de vous voir comme ça. » Équivalents nommés (D30, A09): à Hautefonte, Thuy, à la friterie du Pont-Tournant (soupe de poissons, HF/08 5.6); à Combe-Veilleuse, Émile, qui laisse une soupe de plus sur le marchepied du wagon (CV/08 section 11) |
| Sommeil à 0 loin d'un lit | on s'allonge dans l'herbe ou sur un banc (sieste à demi-vitesse) |
| Plus de tram pour rentrer (Hautefonte, après la dernière rame) | le lit de dépannage de la zone (4.3) vaut une nuit sur paillasse, sans autre pénalité (D48, A28) |
| Lieu fermé à l'heure d'une étape (Hautefonte) | l'étape ne se déclenche pas; le carnet affiche l'objectif suivi de l'heure d'ouverture; un rendez-vous manqué est reporté au lendemain, même heure (HF/05 section 1). Pour que la ville ne devienne pas une file d'attente, tout rendez-vous à heure fixe affiche au carnet, dès qu'il est connu, « partir avant HH h MM », calculé sur la marche du plan (4.12, « Marche et horloge ») et sur la grille du tram depuis le lieu de l'étape précédente |
| Hygiène à 0 et étape de quête | écouter fait avancer l'étape; un échange attend, et le carnet dit alors « Un brin de toilette d'abord » |
| Sac plein pendant une récompense de quête | la récompense attend chez l'habitant, sans limite de temps |
| L'un veut prendre le train, pas l'autre | rien ne part; on peut redescendre du marchepied |
| Déconnexion d'un joueur | le jeu se met en pause pour l'autre (horloge, besoins, monde figés) jusqu'au retour, ou jusqu'à « Retour au salon », qui sauvegarde |
| Sauvegarde | automatique à chaque coucher, à chaque aube, à chaque arrivée en train, toutes les 5 minutes, à chaque pause et à la sortie (`duo-game.json`, `src/sauvegarde/README.md`); aucune sauvegarde propre à une étape de quête. Un emplacement (`technique.md` 2.3). Décision du 10 novembre: jusqu'à l'Alpha du premier lieu, la partie d'essai repart de zéro à chaque jalon, avec un message clair en jeu. Aujourd'hui le plancher de format vaut 1 (`STAGE_FLOOR`): un format plus ancien est migré, un format plus récent ou abîmé est refusé avec un message; le texte d'aide de `duo-game.json` ne parle plus de remise à zéro (corrigé le 5 décembre). Contenu: horloge, lieux (logement, potager, bêtes, coffres, état des suites, habitants présents), joueurs rattachés à leur identifiant stable (apparence, sac, bourse, besoins, cœurs), carnet, registre de souvenirs |
| Résultat d'une séance pour Duo | `progress`, un nombre de 0 à 1: la part de l'histoire franchie (étapes franchies sur toutes les étapes des suites principales en actes), portée par chaque sauvegarde. À l'arrêt, le jeu remet aussi à Duo un résumé de trois nombres: jours de jeu vécus, étapes de quête franchies, entrées de collection ajoutées pendant la séance (`src/sauvegarde/seance.ts`, ADR 0005, précision du 2026-11-11). Le classement d'une séance quittée par « Retour au salon » (issue `session`, ou `interrupted` que l'ADR 0009 section 8 cite aussi pour ce cas) reste à confirmer par l'architecte-technique |
| Pas de mode solo (R15) | la partie ne se lance qu'à deux |

### 4.12 Métriques

| Valeur | Départ | Raison |
|---|---|---|
| Marche, course | 1,5 m/s, 3,2 m/s (`reglages.json`, `movement`) | valeurs du jeu livré, plus lentes que celles de départ (3,0 et 5,0): la carte se parcourt à hauteur de personnage |
| Endurance (réponse du client du 11 novembre) | une jauge pleine fait 55 s de course; vide, on marche, et la course revient quand la jauge remonte à 30 %. Recharge complète en 90 s en marchant, 30 s arrêté, 15 s assis, 8 s couché. Les plats la remplissent et la renforcent: pomme 15 %, pain 25 %, sandwich 35 %, omelette 50 % et jauge plus grande de 25 % pendant 4 min, soupe de légumes 50 % et recharge 1,5 fois plus rapide pendant 4 min, tarte aux pommes de même pendant 5 min, pot-au-feu pleine jauge, plus grande de 50 % et recharge 1,5 fois plus rapide pendant 8 min (`besoins.json`, section `stamina`; bloc `food.stamina` des objets) | courir a un prix visible et court, sans punir: s'asseoir ou manger un vrai plat remet en route; la faim reste payée par l'effort (4.4) |
| Accélération, freinage | 0,15 s, 0,10 s | doux, sans glisser |
| Portée de la touche d'action | 1,2 m devant le personnage, cône de 100 degrés; une seule cible à la fois, la plus proche de l'axe | la cible se montre toujours avant l'appui |
| Réponse à une action | visible et audible en moins de 0,1 s; aucune action courante ne bloque plus de 1,5 s (toilette au baquet, repas spécial et mini-jeux sont des moments choisis, que l'on peut quitter) | note de ressenti |
| Caméra | orthographique, plongée de 50 degrés au zoom de jeu et au-delà (mesurée dans l'Atelier: 50 degrés à 18 et 28 m, 39,6 degrés à 8 m, ADR 0027; le 52 de `src/rendu/reglages.ts` est la lumière de nuit, pas la caméra), qui s'abaisse à 35 degrés en zoomant au plus près; largeur de vue de 6 à 28 m, 18 m par défaut; rotation continue de 110 degrés par seconde, suivi avec un léger retard; murs et toits s'effacent en fondu, sans à-coup (`src/rendu/encre/reglages.ts`, `src/rendu/reglages.ts`; décision du client du 10 novembre après-midi) | proche, lisible |
| Allure | le personnage se penche dans les virages | note de ressenti |
| Marche et horloge | à 1,5 m/s et 125 s réelles par heure de jeu, **une minute de jeu = 2,1 s réelles = 3,1 m de marche**, une heure de jeu = 188 m. Tout trajet à pied se dit en mètres, en temps réel et en temps de jeu; tout horaire d'étape à Hautefonte est calé sur la marche mesurée au plan (`hautefonte/plan/plan.md` sections 6 et 7), qui prime sur HF/03, HF/05 et HF/08 (corrections reportées, `plan.md` section 11). La marche est un coût accepté: elle prend 15 % du temps réel des actes 1 à 3 de Hautefonte, mais 7 à 9 heures de jeu par acte, d'où une suite étalée sur 28 à 32 journées; la ville n'est pas raccourcie | une seule horloge (4.1); « 5 minutes à pied » ne veut rien dire sans dire quelles minutes |
| Aubrune | 384 m sur 256 m de carte (`carte.json`; plan version 2 validé par le client le 10 novembre), dont 384 m sur 208 m utiles (le plan de Hautefonte compare ses surfaces à ces 208 m), zones ouvertes acte par acte, construite par tuiles autour des joueurs; budgets par vue: 350 000 triangles et 200 appels de dessin (`technique.md` 3.10, `tests/rendu/budget-tuiles.test.ts`) | « des cartes plus grandes » (R27); le budget de 128 m sur 128 m du premier cadrage ne vaut plus par lieu, il vaut par vue |
| Hautefonte | un seul lieu sur une grille de 512 m au plus, en tuiles de 32 m (ADR 0022); ses quatre quartiers (la Gare, les Quais, les Arcades, les Hauteurs) sont des zones de ce lieu, reliées par deux lignes de tramway, la Ceinture et la Rapide (HF/03). Budget par vue en pixels et en lectures de texture d'abord, fixé d'après le relevé F9 avant la 3D (6.0, point 3): les façades denses et la foule coûtent plus qu'un pré (HF/10 section 4). Le plan (`hautefonte/plan/plan.md`) occupe la grille entière, 512 m sur 512 m, sans marge: un agrandissement par mise à jour passerait par les rues fermées au sud par des palissades de chantier, ou par un autre lieu | D43, A23: un lieu, une grille; les tuiles d'Aubrune dépassent déjà le budget de triangles dans les bois (`budget-tuiles-2026-12-05.md`) |
| Combe-Veilleuse | un seul lieu en tuiles (ADR 0022), en six étages sur la pente: 160 m sur 224 m de carte (5 x 7 tuiles de 32 m, plan du 2026-12-05) et 55 m de dénivelé entre le quai et le col; le relief en étages est à l'étude (ADR 0028) (CV/03 section 1) | même règle; brume et flaques de lumière budgétées en pixels (6.6) |

### 4.13 Formules

Les cumuls écrits une fois pour tous les lieux (D31, A10; D28, A07; D29, A08). Aucune valeur du jeu publié ne change: avec les valeurs d'Aubrune, la fenêtre la plus large possible vaut 1,5 x 1,15 = 1,725 fois la base, sous le plafond, et la plus étroite 0,8 fois la base, au-dessus du plancher.

| Formule | Expression | Bornes | Source |
|---|---|---|---|
| Fenêtre d'un mini-jeu | base x (1 + aide) x (1 + bonus de jauge) x (1 - malus de jauge); un seul bonus et un seul malus par jauge | au plus 1,75 x base; au moins 0,6 x base | A10 |
| Aide | 0; 0,25; 0,50, par joueur (2.4) | fenêtre partagée: le cran le plus généreux des deux | 2.4, A21 |
| Amitié gagnée | points de base x Soigné (1,2; 1,25 avec le savon parfumé) | Soigné et savon ne se cumulent pas; hygiène sous 20: aucun gain | 4.4, 4.9 |
| Rachat (prix final payé au joueur) | min(prix affiché x (1 + besoin du jour) x (1 + Beau parleur), 1,5 x meilleur rachat parmi les lieux d'origine de l'objet, champ `origine`) | besoin du jour 0 ou 0,50; Beau parleur 0 ou 0,10; plafond du commerçant et part « autres lieux » en plus (4.6, règle 4); à Aubrune sans Beau parleur, le résultat est celui du jeu publié | A07; 4.6 |
| Revenu cible d'un lieu | revenu du duo médian du lieu / revenu du duo médian d'Aubrune (247 € par heure), en euros par heure réelle de jour joué, brut avant les repas, mêmes profils et même graine (4.6) | Hautefonte 1,2 à 1,5; Combe-Veilleuse sans cible avant ses comptoirs | A08 |

Le repas spécial est la seule exception écrite à « aucun bonus ne dépasse 25 % » (CA-11); le savon parfumé est au plafond (D52).

## 5. Contrôles (game-designer, ux-ui-designer)

Accordé avec `interface.md` (section 4, qui fait foi pour le détail des menus). Touches lues par position (`KeyboardEvent.code`), libellés selon le clavier réel. Tout se fait au clavier, sauf le mode déco; la souris reste un complément partout.

| Action | Touche (clavier AZERTY) | Souris |
|---|---|---|
| Se déplacer (relatif à la caméra) | Z, Q, S, D | non (R16) |
| Courir | Maj gauche maintenue | |
| Action contextuelle (R18); avec un plat en main et sans cible: manger | Espace | |
| Tourner la caméra, en continu sur 360 degrés | A et E, ou flèches gauche et droite | clic droit maintenu et glisser |
| Zoom | flèches haut et bas | molette |
| Choisir un emplacement de la barre | Tab (suivant), Maj+Tab (précédent), ou les cinq premières touches de la rangée du haut, sans Maj (jamais obligatoires) | |
| Ranger l'outil (mains libres) | X | |
| Carnet (s'ouvre à son dernier onglet) | C | clic sur un signet |
| Coup d'œil de 3 secondes: flèche de la quête, besoins, barre d'outils, autre joueur | G | |
| Mode déco (dans le logement) | B | saisir, glisser, poser; molette pour tourner |
| Dialogue: tout afficher, continuer | Espace | clic gauche |
| Dans un menu: se déplacer, valider, changer d'onglet | Z, Q, S, D ou flèches; Entrée; A et E | clic |
| Fermer un menu | Retour arrière (C pour le carnet) | bouton de fermeture |
| Menu du jeu | Échap: ferme l'écran ouvert, sinon ouvre le menu du jeu (Reprendre, Pause pour les deux, Réglages et touches, Quitter la partie); Échap tenue 1 s: pause de Duo (D53, ADR 0025; à partir de la Duo 0.5) | |
| Mini-jeux | Q, S, D, F et Espace | |

- Reconfiguration des touches: oui. Il n'y a plus de touche Alt (sous Windows, Alt et Espace ouvrent le menu de la fenêtre).
- **Touche d'action**: le jeu choisit l'action selon la cible et l'outil en main. La cible réagit dès qu'elle est à portée (un rebond, puis un liseré clair) et une petite bulle montre la touche et un seul verbe (« Arroser », « Parler », « Ramasser ») (R21). Une seule cible à la fois. Si l'action est impossible, la bulle montre ce qui manque en image et Espace joue un petit « non » de la tête. Pas de nom au survol dans le monde, seulement dans les menus, en 4 mots au plus (R65). Aucune zone d'action sans objet visible.
- **Ressenti** (R22): chaque geste a un son court, l'objet touché bouge (l'arbre tremble, la terre saute, l'eau éclabousse), des particules (feuilles, gouttes, étoiles d'une prise rare) et, sur les gros coups seulement (arbre qui tombe, poutre posée, gros poisson sorti), une vibration d'écran de 0,15 s réglable et désactivable.
- **À l'écran en permanence** (R60): l'horloge (avec la météo) et la bourse. C'est tout. La barre d'outils se replie après 3 secondes; les besoins suivent la règle de 4.4. Réglages par joueur: « barre d'outils toujours visible », « besoins toujours visibles ».
- **Carnet** (R61): un seul carnet animé, sept onglets en signets d'images, dans l'ordre du client: Sac, Quêtes (la page « Histoire » et les suites secondaires), Habitants, Collections, Carte, Tenues, Réglages. Sac: objets en 3D qui tournent au survol (R62). Carte: dessinée, plein écran, avec les habitants déjà rencontrés et l'autre joueur (R66). Quêtes, habitants rencontrés, carte et collections sont communs; sac, tenues, cœurs et réglages sont propres à chaque joueur.
- La molette quitte le choix d'outil (usage de la 0.13) pour le zoom: le prologue du train le dit.

## 6. Contenu (game-designer, level-designer)

### 6.0 Fiche d'ouverture d'un lieu

Un lieu n'entre en production que lorsque chaque ligne de sa fiche est remplie et relue par le manager (D36, A15). Le même gabarit sert aux lieux suivants; il se copie dans le dossier du lieu.

1. **Pitch et fantasme** du lieu, et sa phrase de ressenti (« métropole », « village fantôme lugubre ») traduite en signaux mesurables, chacun avec son chiffre de départ (6.5, 6.6).
2. **Plan vu du dessus à l'échelle**, regardé par `pnpm atelier planche`, relu (raison d'être de chaque bâtiment, distances, trajets des quêtes), montré au client avant toute 3D. Une fois relu, le plan prime sur le dossier du lieu pour les distances, les temps de marche et les horaires (4.12), et ses corrections sont reportées dans le dossier.
3. **Budget de rendu par vue**, en pixels et en lectures de texture d'abord, fixé d'après le dernier relevé F9 (machine de référence du manuel du studio), avant la 3D (le plan papier peut le précéder: c'est le cas de Hautefonte).
4. **Logement** et ce qu'il permet (pièces, décor, exception éventuelle comme le bureau 512).
5. **Économie**: commerces, rachats, **plafonds de rachat par commerce et par jour, avec leur part « autres lieux »** (4.6, règle 4), besoins du jour, champ `origine` des objets du lieu, puits, revenu cible par rapport à Aubrune dans l'unité de 4.13, épargne à l'arrivée, preuve qu'aucune boucle entre lieux ne domine (4.6, règle 5), simulation relancée et jointe.
6. **Liaisons**: sa ligne du tableau 4.1 bis.
7. **Collections** (aucun onglet de plus, 4.8), **fêtes** (jour fixe, 4.7), **activités** avec ce qui les ouvre.
8. **Habitants**: 20 complets, figures, foule composée (4.9).
9. **Suites**: principale, 6 secondaires (de 6 à 8), étapes ⚑ dans le plafond du lieu (2.1), durée estimée par étape, durée de la version 1 et écart aux 15 heures de la 1.0 (D38), horaires de rendez-vous calés sur la marche du plan (4.12).
10. **Volume d'écriture et d'assets**: répliques, documents, lettres; liste d'assets et budget de crédits (A32, à remonter au client).
11. **Critères d'acceptation du lieu** (12, blocs CA-H et CA-C).
12. **Raccords** vers et depuis les autres lieux, chacun conditionné par un fait, avec son test court (A22).
13. **Originalité**: relecture faite, ressemblances signalées.
14. **Questions ouvertes**, chacune avec une recommandation.

### 6.1 L'arc général: la Petite Ligne

**Ce que tout le monde croit.** La Compagnie a fermé la Petite Ligne il y a trente ans, en une nuit, parce qu'elle ne rapportait plus. Les gares se sont vidées l'une après l'autre.

**Ce que vous découvrez, lieu après lieu.** Le mystère monte d'un cran par lieu; il reste très doux à Aubrune (décision du 10 novembre).

| Lieu | Ce que l'on apprend | Dose de surnaturel |
|---|---|---|
| Aubrune | Vous avez répondu, de votre côté, à la même petite annonce: « La Compagnie de la Petite Ligne recrute deux gardes de ligne. Logement fourni. Sens de l'heure exigé. » Votre lettre d'embauche est signée « É. Lacombe, chef de ligne »; Émile Lacombe a disparu la nuit de la fermeture. On raconte qu'un train passe encore à 5 h 12. Les anciens laissaient un lumignon à la barrière « pour ceux qui partent » | très douce: une sonnerie, une lueur, une vieille coutume. Jusqu'au dénouement, tout s'explique aussi par le vent, le sommeil, une farce ou une légende. Aucun fantôme, aucune apparition |
| Hautefonte | Le 5 h 12 a bel et bien existé: un train de nuit hors horaire, supprimé par un comptable parce que ses voyageurs ne payaient pas de billet. Quelqu'un écrit encore au nom d'Émile | douce: une enquête dans des archives, un bureau qui ne devrait pas exister |
| Combe-Veilleuse | « Ceux qui partent », c'étaient ceux qui partent pour de bon. Depuis la fermeture, ils attendent au terminus, que les vivants ont fini par quitter. Émile n'est pas mort: il tient seul, depuis trente ans, les lanternes du terminus, et il a envoyé plus de quatre cents lettres d'embauche | assumée, tendre et taquine: les esprits se montrent, la nuit |

**Pourquoi le train.** Parce que chaque gare rouverte le laisse aller une gare plus loin: le 5 h 12 ne s'arrête à 5 h 12 que dans une halte « en service » (une pendule à l'heure, un signal, une barrière, des gens); ailleurs, il ne fait que déposer ses voyageurs (4.1 bis). Rouvrir un lieu est donc le but de chaque suite principale, et le voyage en est la récompense.

**Pourquoi nous.** Réponse tendre et drôle, donnée au troisième lieu: vous êtes les seuls à avoir répondu. En trente ans. Et il fallait deux personnes qui tiennent l'une à l'autre: la barrière et la lanterne ne se manœuvrent pas par des gens qui ne s'attendent pas.

**Ton.** Du surnaturel traité avec douceur et humour, dosé par lieu: à Aubrune, on hausse un sourcil et l'on sourit; le contrôleur du 5 h 12 est un petit homme tatillon, vexé par son retard; les esprits du troisième lieu sont de mauvaise foi, personne ne fait peur. Jamais sombre à Aubrune ni à Hautefonte; à Combe-Veilleuse, lugubre par l'abandon, jamais par la peur (6.6). On ne montre aucune mort, on parle de départs.

**Personnages de la ligne**: le Contrôleur (Anatole, casquette trop grande, on ne voit jamais ses yeux, connaît le règlement par cœur et l'applique à tout); Rosalie Vasseur, mécanicienne du train du samedi (bien vivante, rieuse, ne croit à rien de tout cela).

### 6.2 Aubrune: distribution

Bourg de campagne au bout de la partie vivante de la ligne. Lieu d'apprentissage. Habitants de la 0.13 gardés et refondus (décision du 10 novembre): apparence recomposée depuis le nouveau catalogue (`bible-artistique.md`), écriture neuve pour le nouveau ton. Aubrune en compte 21 écrits à la fin de l'histoire (dix au départ, trois au train de l'acte 2, cinq au deuxième train de l'acte 3, Martial après la Veillée, plus Rosalie et le Contrôleur de 6.1); Nour Belkacem et Inès Garrigue sont retirés d'Aubrune et gardés en réserve pour un autre lieu (décision du client du 11 novembre, q30).

| Habitant | Caractère, façon de parler | Rôle | Présence |
|---|---|---|---|
| Firmin Lacombe, 64 ans, chef de halte sans trains | bourru, ponctuel jusqu'à la manie, parle en horaires | neveu d'Émile; cœur de la suite principale; cache la lettre | dès le début |
| Odette Ferrand, 61 ans, épicière et logeuse | gourmande, bavarde, sait tout et le répète | vous loge le premier soir; apprend manger, se laver, vendre | dès le début |
| Basile Cornu, 72 ans, menuisier | taiseux, trois mots par phrase | restauration de la maison, établi, plans | dès le début |
| Achille Pradel, 38 ans, boulanger | à moitié endormi, poète de la pâte | vente (il paie mieux les œufs), pêche du lundi | dès le début |
| Solange Mérigot, 52 ans, mercière et coiffeuse | vive, moqueuse, ancienne du théâtre | sacs, tenues, coiffures; remarque la première votre hygiène | dès le début |
| Mado Cazals, 50 ans, forgeronne | forte, rieuse, impatiente | outils améliorés, réparations, signal | dès le début |
| Ambroise Pélissier, 74 ans, ancien régleur des horloges de la Compagnie | pointilleux, ronchon, sentimental en secret | la pendule de la halte; brouillé avec Firmin depuis trente ans pour « la minute » | dès le début |
| Honorine Valade, 89 ans, la doyenne | malicieuse, mémoire d'éléphant, ment pour s'amuser | témoin de la nuit de la fermeture | dès le début |
| Marthe Bousquet, 76 ans, sonneuse, sœur d'Honorine | sèche, exacte, drôle sans le vouloir | la cloche, les lumignons | dès le début |
| Jeanne Ribot, 10 ans, gardée par Solange | intrépide, parie sur tout | guide des fouilles et des cachettes; voit ce que les adultes ne regardent plus | dès le début |
| Lucie Arnaud, 41 ans, factrice et photographe | pressée, curieuse, rit fort | la photo du 5 h 12; les lettres en retard | train de l'acte 2 |
| Colette Lafon, 44 ans, cafetière | chaleureuse, franche | rouvre le café; cuisine, quilles | train de l'acte 2 |
| Armand Castagné, 34 ans, instituteur | timide en face, sûr de lui au pupitre | école, fanfare, archives (l'école n'est pas un commerce: il ne rachète rien) | train de l'acte 2 |
| Paulin, Margot et Léon Delmas, cultivateurs et leur fils de 11 ans | lui têtu, elle diplomate, le petit fanfaron | reprennent la ferme: graines, poules | train de l'acte 3 |
| Berthe Lavergne, 58 ans, meunière | franche, parle à sa meule | rouvre le moulin | train de l'acte 3 |
| Barnabé Tixier, 54 ans, bûcheron, mari de Mado | colosse doux, chante en travaillant | le « fantôme » du moulin | train de l'acte 3 |
| Martial Roques, curé à vélo | bavard | arrive après la fin; porte la fanfare, les fêtes et les collections | après la Veillée |
| Rosalie Vasseur, mécanicienne du train du samedi | rieuse (6.1) | livre la commande du samedi | avec le train de l'acte 2 |
| Le Contrôleur (Anatole) | tatillon (6.1) | descend de l'autorail de 5 h 12 | avec l'autorail, après le dénouement de l'acte 3 |

### 6.3 Aubrune: suite principale, « Le train de 5 h 12 »

Durée visée: 9 à 10 heures, soit 16 à 18 journées de jeu pour un duo médian.

**Prologue jouable: « Terminus » (10 minutes).** Un compartiment, la nuit. Les deux personnages sont assis face à face. Le Contrôleur demande vos papiers: la photo d'identité est l'éditeur de personnage (R47), sur chaque écran: deux adultes, femme ou homme au choix (1.5), toutes les pièces ouvertes à tous. On apprend en faisant (R71): marcher dans le couloir, tourner la caméra, la touche d'action (ouvrir une porte, prendre sa valise), le dialogue, et la faim (le chariot passe, on mange un sandwich, la jauge apparaît puis s'efface). Un tunnel, le ronron des roues: vous vous assoupissez (fondu). Vous vous réveillez à l'aube sur le banc du quai d'Aubrune, vos valises aux pieds. Pas de train en vue, des herbes entre les traverses. Firmin accourt en pantoufles: « Personne n'est descendu ici depuis trente ans. Vous êtes venus par le car, vous avez dormi, voilà tout. » Vous avez pourtant chacun un billet poinçonné en poche. « Ça se garde longtemps, un billet. »

**Acte 1: « Logement fourni » (jours 1 à 4, 2 heures). Zone ouverte: le bourg et le passage à niveau.**

- Firmin lit votre lettre, blêmit en voyant la signature, la met dans sa poche et change de sujet. Le « logement fourni » est la maison du garde-barrière: un toit crevé, des ronces, une porte qui tient par habitude. C'était la maison d'Émile.
- Première nuit à la pension d'Odette (dormir), toilette à la pompe (« Vous sentez le wagon. », hygiène), souper (faim).
- Basile prête les outils de base. On débroussaille, on abat deux arbres, on porte les planches (à deux ou seul), on pose le toit de la première pièce (marteau). Solange offre les besaces. On bêche le premier carré de potager, on reçoit deux poules d'Odette.
- Première vente: Odette prend les œufs à 0,60 €, et lâche qu'Achille « les paie n'importe quoi ». Il les paie 1 €. La leçon des commerçants tient en une scène.
- **Rebondissement**: première nuit dans la maison. À 5 h 12, la sonnerie du passage à niveau tinte, deux coups, et une lueur passe du côté de la voie, dans la brume. Qu'on dorme ou qu'on veille, la scène a lieu (réveil en sursaut ou vue en direct), et elle est brève: on n'est sûr de rien. Au matin, Firmin: « Le vent dans le fil de la sonnerie. Et le soleil se lève de ce côté-là. » Jeanne, elle, a noté l'heure.

**Acte 2: « La minute d'écart » (jours 5 à 10, 3 heures). Zones ouvertes: la rivière et le bief, la voie jusqu'au poste d'aiguillage.**

- But donné par Firmin, pour vous occuper ailleurs: faire revenir le vrai train, celui du samedi. Le règlement de la Compagnie (retrouvé dans la cuisine de la maison, une fois restaurée) exige une halte « en service »: une pendule à l'heure, un signal qui marche, une voie dégagée, une première commande prête sur le quai.
- **La pendule**: elle est arrêtée sur 5 h 12, comme la montre d'Émile que Firmin garde sans la remonter. Ambroise seul sait la régler, et les deux hommes ne se parlent plus depuis trente ans. Chacun vous donne sa version de « la minute »: la confidence d'Honorine, qu'elle livre en échange d'un service rendu (un œuf au plat que vous portez à Marthe, sans condition de cœurs), révèle qu'ils ont raison tous les deux. La nuit de la fermeture, Ambroise avait avancé la pendule d'une minute sur ordre de la Compagnie, pour que le dernier train parte sans Émile. Émile est parti quand même, à pied, sur la voie.
- **Le signal**: Mado refait le bras, il faut d'abord améliorer la hache pour dégager le poste d'aiguillage (outils améliorés, usure, meule). Scène asymétrique: dans la cabine, l'un voit des leviers aux étiquettes à demi effacées; dehors, l'autre voit le signal et les aiguilles bouger. Il faut se parler pour trouver la bonne combinaison. Seul, on fait les allers-retours (c'est plus long, pas bloquant).
- **La commande**: légumes du potager, œufs, poissons (la pêche s'apprend avec Achille), planches. Sans échec: ce qui manque part la semaine suivante.
- **Dénouement de l'acte**: le lendemain de l'annonce de Rosalie, en matinée (le train de 10 h 04, entre 8 h et 13 h), la pendule repart, Firmin et Ambroise se serrent la main sans se regarder, le train de Rosalie entre en gare dans un vacarme joyeux. Lucie, Colette et Armand en descendent; le café et l'école rouvrent.
- **Rebondissement**: Rosalie vous tend une lettre arrivée au dépôt. Expéditeur: É. Lacombe, postée à Hautefonte avant-hier. Et elle rit quand vous parlez de votre arrivée: « Mardi ? Pas de mon dépôt, en tout cas. Un train de travaux, peut-être. » La lettre dit seulement: « Bien arrivés ? Il reste la cave. » Firmin parle d'une mauvaise farce, d'un homonyme. Il garde la lettre.

**Acte 3: « Ceux qui partent » (jours 11 à 17, 4 heures). Zones ouvertes: la Côte, le moulin, la ferme, le tunnel.**

- Règle de ton de l'acte: chaque indice a son explication raisonnable, dite par un habitant; les joueurs choisissent ce qu'ils croient.
- **La cave**: elle n'existe sur aucun plan. On la trouve en restaurant la chambre (trappe sous le plancher). Dedans: le registre de nuit d'Émile, une colonne par jour, une seule ligne à chaque fois, « 5 h 12, passé », et une lanterne sans verre.
- **La photo**: Lucie, à qui vous avez appris l'heure, veille avec vous et photographie la lueur (activité photo, nuit jouable). Au développement, la pose longue montre une traînée claire au ras des rails, ponctuée de carrés réguliers. « Des fenêtres », dit Jeanne. « Des gouttes sur l'objectif », dit Lucie, pas très sûre. Firmin regarde longtemps, puis sort enfin la lettre de sa poche: il a reconnu l'écriture dès le premier jour.
- **La coutume**: Honorine (à l'étape où on lui demande si elle a vu le train, sans condition de cœurs) et Marthe racontent ce que les anciens savaient sans le dire: on laissait un lumignon à la barrière « pour ceux qui partent », et le garde levait sa lanterne à 5 h 12. On disait que cela portait bonheur aux voyageurs. Honorine jure avoir vu le train, petite; Marthe rappelle qu'Honorine jure aussi avoir dansé avec un préfet.
- **Le pot-au-feu** (livré): le prix d'Honorine pour raconter est un vrai pot-au-feu, fait à deux dans la cuisine de la maison du garde (légumes des Delmas, bœuf d'Odette), porté au café où Colette assoit Firmin et Ambroise à la même table. L'étape demande la cuisine payée; sans elle, Colette renvoie vers Basile pour le devis (`colette-repas`). Les trois duos simulés ont la cuisine au jour 6 avec la cueillette; sans elle, au jour 7 pour le duo tranquille (4.6).
- **Préparer la halte de nuit**: retrouver le verre de la lanterne (fouilles le long de la voie avec Jeanne, qui connaît la cachette d'Émile), le faire sertir par Mado, graisser la barrière, obtenir de Marthe qu'elle sonne à l'heure juste, remplir le registre de la halte (les Delmas, Berthe et Barnabé arrivent par le deuxième train, annoncé la veille au soir: la halte a ses « vingt âmes »).
- **Dénouement (scène à deux obligatoire)**: nuit du dernier jour, 5 h 12. L'un baisse la barrière, l'autre lève la lanterne. De la brume sort un vieil autorail crème, tout ce qu'il y a de plus réel, qui s'arrête dans un soupir de freins. Le Contrôleur du prologue descend, regarde sa montre: « Du retard. On va encore dire que c'est ma faute. » Il poinçonne vos lettres d'embauche, vous remet deux cartes de ligne et un ordre de mission: le siège de la Compagnie, à Hautefonte, bureau 512. « Monsieur Lacombe vous y attend. Enfin, il attend. » Il remonte, l'autorail repart dans la brume. C'est le seul moment d'Aubrune où le mystère se montre, et il a l'air d'un train en retard.
- **Départ pour Hautefonte**: il n'a pas lieu la même nuit. Une fois le dénouement et la Veillée passés, vous partez quand vous voulez, à deux sur le quai à 5 h 12 (étape `depart`, scène `en-voiture`).
- **Fin**: au matin, les habitants trouvent la barrière baissée et la lanterne chaude; personne d'autre n'a rien vu, et Rosalie assure qu'aucun autorail crème ne dort à son dépôt. Chacun garde son explication. Firmin remonte la montre d'Émile. Fête sur le quai (première Veillée du premier train).

**Ce que la suite débloque**: la ligne vers Hautefonte et les cartes de ligne; 11 habitants de plus (dont Rosalie et le Contrôleur); le café, l'école, le moulin, la ferme; le sac à dos de 10, offert par Solange; la cuisine, la chambre et la cave de la maison; les quatre fêtes; les suites secondaires restantes.

**Comment elle apprend le jeu**: prologue (marcher, caméra, action, dialogue, faim), acte 1 (dormir, se laver, outils de base, sac, potager, poules, vendre), acte 2 (outils améliorés et usure, pêche, cuisine au réchaud, commande du samedi, scène asymétrique, confidences), acte 3 (photo, fouilles, nuit jouable, vraie cuisine et premier repas spécial, offert à Firmin et Ambroise).

### 6.4 Aubrune: suites secondaires

Chacune dure 1 heure à 1 h 30, en 4 à 6 étapes.

| Suite | Habitants | Résumé | Rebondissement et fin | Débloque |
|---|---|---|---|---|
| **La Baronne** | Achille, Colette, Jeanne | Trois générations de boulangers ont raté la même perche énorme du bief. Achille s'endort toujours avant la touche. On apprend ses heures, ses appâts, ses météos | La Baronne, enfin sortie, porte une alliance prise dans la lèvre: celle de la grand-mère d'Achille, jetée à l'eau un jour de colère. Décision à deux: la relâcher ou l'offrir au café | une canne fine, la recette de la perche meunière |
| **La guerre de la soupe** | Odette, Colette, Honorine | Chacune jure faire la meilleure soupe du bourg et vous prend comme commis et comme espion. Quelqu'un sale les marmites la nuit | La coupable est Honorine, 89 ans, prise la main dans le sel: elle veut que les deux cuisinent ensemble, comme leurs mères. Fin: une soupe à quatre mains et le premier Concours de la soupe | deux recettes (tomates farcies, truite grillée), 2 soupes et 8 €, l'air de la Chanson des marmites, la fête d'automne (le Concours de la soupe); la vraie cuisine n'en dépend plus, elle s'achète 150 € chez Basile (4.6) |
| **Le « fantôme » du moulin** (une fausse piste: à Aubrune, tout fantôme a une explication) | Berthe, Barnabé, Léon, Jeanne | De la farine disparaît, des pas blancs traversent la cour, les enfants jurent avoir vu un géant pâle. Deux nuits de guet | Le géant est Barnabé, qui pétrit des brioches en cachette parce qu'« un bûcheron, ça ne fait pas de la brioche ». Fin: il entre en apprentissage chez Achille, la tête haute | la recette du pain perdu, l'air du Chant de la coupe, Barnabé apprenti au fournil, l'amitié de Berthe |
| **La fanfare de la halte** | Armand, Solange, Barnabé, Martial | Un train qui arrive mérite une fanfare. Il faut retrouver les instruments (grenier, forge, fond du bief), les remettre en état, répéter | Le jour du concert, Armand a disparu. On le retrouve au lavoir, dirigeant les grenouilles: il a le trac. Fin: il dirige de dos, face au train | un cornet, deux airs (Canon de la répétition, Marche de la halte), 10 € et des graines d'œillet; la clarinette vient de la seconde confidence d'Armand |
| **Les lettres en retard** | Lucie, Firmin, Basile, Marthe | Un sac postal oublié à la consigne depuis la fermeture: six lettres de trente ans. Chacune ouvre une petite histoire (une demande en mariage jamais reçue, une dette de quatre francs vingt, une recette) | La sixième est adressée « aux deux nouveaux gardes de la halte », datée d'il y a trente ans. Dedans: la clé de la draisine et « Merci d'avance. É. L. » | la draisine (la clé de la remise, puis la course), une pendule, 12 €, la recette de la tarte aux pommes, des plants de violette |
| **La robe et la cloche** | Marthe, Honorine, Mado | Les deux sœurs ne se parlent plus depuis quarante ans, pour une robe de noces. La petite cloche fêlée sonne toute seule certaines nuits | Ce sont Jeanne et Léon qui sonnent, pour forcer les deux vieilles à sortir en même temps. La robe était dans le clocher. Fin: la cloche est refondue, les sœurs se disputent à nouveau, mais ensemble | l'air du Carillon des deux sœurs, deux griffes de muguet, un cadre portrait, la robe du dimanche d'Honorine (une tenue) |

### 6.5 Hautefonte, la métropole (deuxième lieu)

> Résumé fidèle du dossier `hautefonte/` (01 à 11 et la relecture du 2026-12-04). **Le dossier fait foi pour le détail** (étapes, documents, dialogues, prix), sauf là où une décision de ce cahier le corrige: ces corrections sont dites ici, avec leur numéro. **Pour les distances, les temps de marche et les horaires, le plan `hautefonte/plan/plan.md` prime sur le dossier** (arbitrage du manager du 2026-12-05): ses 15 incohérences avec HF/03 (section 10) sont corrigées dans 03, 05 et 08 (section 11.2), et dans 04, 07, 09, 10 et 11 (section 11.4); les trois variantes de sa section 11.3 sont acceptées (ci-dessous). Arbitrage: `decisions-cahier-0.5.md`, section 11.

**Pitch** (HF/01). Une grande ville de pierre blonde où tout le monde est pressé et où deux gardes de ligne sans bureau enquêtent dans des archives, prennent le tramway aux mauvaises correspondances, relancent un petit magasin et finissent par ouvrir une porte cachée derrière un classeur.

**Fantasme du joueur.** « Ce soir, on se perd dans les rues en se donnant rendez-vous au troisième arrêt, on trouve une preuve dans un papier que personne n'avait relu depuis trente ans, et à minuit on joue ensemble la fin d'un feuilleton à la radio. »

**Prémisse.** La Compagnie a son siège (dix étages) sur la place de la Gare, à 84 m du hall de la Gare Centrale (105 m de la place; le quai 9 bis est entre les deux, `plan.md` section 6), pas dans la gare (HF/09 P15). Personne n'y sait à quoi sert la Petite Ligne; l'ascenseur saute le cinquième, et l'étage 5 s'arrête au bureau 511. Le mystère se lit dans des papiers, des tampons et des numéros de bureau qui manquent, jamais dans des ombres: à Hautefonte, la seule chose inexpliquée est l'autorail, et l'on n'y voit jamais d'esprit (HF/01 section 5, HF/09 2.4). Ton: bureaucratie tendre et drôle, aucun méchant (le directeur Valcourt vend pour payer 312 retraites), aucun compte à rebours (le conseil se tient le lendemain du dépôt du dossier).

**Le lieu** (HF/03). Un seul lieu sur une grille de 512 m (ADR 0022, D43): quatre quartiers qui sont des zones, la Gare (voie 9 bis, hall aux douze horloges, siège, brasserie du Terminus, Cité des cheminots, dépôt), les Quais (canal, Bains du Port, friterie du Pont-Tournant, écluse, halle au poisson, Gazette et triporteurs, commissariat), les Arcades (place et fontaine, Halles, Bazar Pivoine face aux Grands Magasins Galtier, Puces, cabaret du Moineau Gris, square de la Gantière) et les Hauteurs (radio et sa tour, parc, pigeonnier, belvédère, rue des Glycines). Deux lignes de tramway les relient: la Ceinture (ligne A, sens unique, 0,50 € puis gratuite après les visas) et la Rapide (ligne B, Gare et Arcades), sur une grille d'horaires fixe où la rame de 21 h 12 n'existe pas; deux passages à pied seulement (le chemin de halage, les Escaliers). Les commerces ont leurs horaires; une étape ne se déclenche jamais dans un lieu fermé (4.11).

**Logement** (HF/03 section 4). Un appartement de fonction de 70 m² au cinquième sans ascenseur (112 marches), 14 rue de la Lampisterie: entrée, séjour et cuisine complète, chambre, salle d'eau, cagibi de l'établi, balcon de 7 m² à quatre jardinières. Rien à agrandir, tout à décorer (R11): 45 meubles en six séries, trois couleurs chacun (HF/08 5.1). Le voisin du dessous tape au plafond après 22 h (il bat la mesure: c'est une suite). Exception écrite: le bureau 512 devient, après le conseil, une pièce de mémoire décorable (4.2, D34). Après la dernière rame, on dort sur place, sans pénalité (4.3, D48).

**Suite principale, « Le bureau 512 »** (HF/05: 5 actes, 47 étapes, 9 h 14 estimées, environ 28 à 32 journées de jeu pour un duo médian, la marche comprise: 7 à 9 heures de jeu de marche par acte, `plan.md` section 7):

1. **« Badge provisoire »**: arrivée à la voie 9 bis à 6 h 30 (autorail, 4.1 bis), sur la place vers 7 h 05, quatre visas qui sont quatre tutoriels de mécaniques (HF/09 P12), l'appartement; personne ne connaît Émile Lacombe, mais sa signature est au bas des fiches de paie.
2. **« Le registre volé »**: le registre des trains de nuit disparaît des archives pendant l'inventaire; l'inspectrice Clémence Aubier soupçonne les gardes, puis les embauche; la grille du tramway confond les alibis.
3. **« Les bonnes raisons »**: le directeur veut vendre l'emprise de la ligne pour payer les retraites; le promoteur est un maquettiste; la Compagnie elle-même avait rouvert la halte d'Aubrune par lettre.
4. **« Le comptable »**: le vieil archiviste, Alphonse Corbière, avait confié le registre au Contrôleur pour le sauver (repris la nuit à la voie 9 bis, étape `nuit-9bis`, jouable seul); c'est lui qui, jeune comptable en 1987, avait supprimé le train, et il répare depuis trente ans: il tape et poste les lettres d'Émile sans savoir qui les écrit (HF/09 P1, P5).
5. **« Le conseil »**: trois manches de Rapprochements au conseil (registre et procès-verbaux, photo de Lucie et Indicateur, lettres du Service des haltes); la ligne est classée. Derrière un classeur du bureau 511, le bureau 512, une machine à écrire encore tiède, 416 lettres revenues et deux billets pour Combe-Veilleuse, nommé ici pour la première fois. Étapes ⚑: `conseil` et `classeur` (un seul dénouement), puis `en-voiture-2` (2.1, D26).

Décisions à deux (HF/05 section 9): qui parlera pour Corbière, un mot à Tarride, un mot à Valcourt; aucune mauvaise réponse; règle solo de 4.10.

Variantes du plan acceptées (`plan.md` section 11.3, arbitrage du manager du 2026-12-05): (1) Corbière poste à la boîte jaune vers **6 h 55** et entre au siège **vers 7 h 20** (79 m, 25 minutes de jeu), aux archives dès 7 h 30; (2) **le vol se joue de 20 h 20 à 20 h 45**: les trois suspects disent être partis du siège vers 20 h 10 ou 20 h 15 (182 m jusqu'à l'arrêt « Gare », 58 minutes de jeu), le voleur sort à 20 h 45, est à l'arrêt vers 21 h 43 et prend la Ceinture de 21 h 48; la grille du tram, la rame de 21 h 12 qui n'existe pas, le talon de 21 h 48 et Jo (22 h 18) ne changent pas; (3) `visa-radio`: le bulletin de 7 h ne s'attrape que la veille (dernière rame utile à 22 h 00 de la Gare, nuit au canapé du studio de la radio, 4.3). Autres horaires recalés: la nuit de la voie et le départ des `billets`, sommeil arrêté à 3 h 45, départ vers 3 h 50, quai vers 5 h 02 (195 m, 1 h 02 de jeu); le conseil de 10 h demande de partir de la Cité avant 8 h (191 m, 1 h 01).

**Mécaniques propres à la ville** (HF/02; D44, A24), produites dans cet ordre: les **Rapprochements** (deux pupitres, deux documents, on souligne et l'on rapproche, chacun ne voit que le sien), les **correspondances** (tramway, rendez-vous, filatures), **Midi pile** (coup de feu à la brasserie, l'un en salle, l'autre en cuisine), puis la **Vitrine** (relancer le Bazar Pivoine, accueil et réserve). Hors de la version 1: le **Poste** (la radio en direct, à reprendre avant prototype) et la **Tournée** (triporteur et journaux, à repenser), jouée en variante scène dans l'histoire. Chaque mécanique a une variante scène tant qu'elle n'existe pas; le feuilleton de minuit garde une fin sans rythme.

**Suites secondaires** (HF/06: 6 suites, 50 étapes, 7 h 45). Version 1 (D33, A12): **Au Bazar Pivoine** (une vitrine à relancer, deux sœurs brouillées depuis trente ans de part et d'autre de la place; 1 h 15), **Les affaires de l'inspectrice Aubier** (les chaussures gauches, la statue qui bouge, le perroquet témoin; 1 h 30), **Le feuilleton de minuit** (l'auteur a disparu, on joue la fin en direct; 1 h 15). **Durée estimée de la version 1 du lieu: 13 h 14** (9 h 14 de suite principale et 4 h de suites, HF/06 l.25), sous les 15 heures de D38: l'objectif vaut pour la 1.0 du lieu, avec les trois suites de la Bêta (environ 3 h 45 de plus, soit environ 17 h), et l'écart se mesure au prototype, sans rien couper ni allonger avant (D38). À la Bêta: **La danseuse du dernier bal** (Zita Marchetti, qui prépare Combe-Veilleuse), **Le voisin du dessous**, **Le dernier numéro** (la Gazette, après la Tournée).

**Habitants** (HF/04; D32, A11). 20 habitants complets, ceux qui portent une étape ou une suite, parmi les 25 écrits et les 4 secondaires; les autres sont des figures; une foule composée autour d'eux.

**Vie quotidienne** (HF/08). Petits métiers de duo (Midi pile, Vitrine, tir à la ficelle, cabaret), pêche au canal et au port (pêche au trou quand le canal gèle), Puces du dimanche, photo de rue, Bains du Port, papillons du parc, jardinières, un rendez-vous par jour de la semaine (paie de 30 € le lundi, cabaret le mardi, arrivage du mercredi, Gazette du jeudi, service du vendredi soir, bain de minuit du samedi, Puces du dimanche), 12 lettres reçues. Repas spécial: la friture du canal (« Beau parleur »). Quatre fêtes le dimanche 14 de chaque saison (4.7, D35). Commande du Service des haltes chaque lundi (3 à 5 lignes, reportées sans pénalité): **en attendant A06 (14.2), elle se livre sur place, à Hautefonte**, au Service des haltes du siège (Casimir); aucune ligne, aucune réplique ni aucun horaire d'Aubrune ne change. La livraison à Aubrune et les répliques du lundi de Firmin, Odette et Solange restent une proposition soumise au client. Économie: la ville est chère et paie mieux qu'Aubrune (cibles en 4.6, D29); les prix de HF/08 section 5 sont à refaire contre ces cibles. Réparation au Bazar Pivoine, secours de faim chez Thuy (4.5, 4.11).

**Ponts** (HF/09 sections 1 et 2). Hautefonte suppose Aubrune sans la modifier (lettres d'Émile, registre de nuit, Anatole, Rosalie et son dépôt, Service des haltes); les répliques ajoutées dans Aubrune (télégramme de Firmin, lettre de Solange, réponse de Lucie, répliques du lundi) attendent l'accord du client (A22, A06). Hautefonte ne dit jamais qu'Émile est vivant et ne nomme Combe-Veilleuse qu'à l'étape `bureau-512` (H7).

#### Contrat de ressenti: une métropole qui se ressent (D25, A03; HF/10)

Ce qui fait « grande ville » à l'écran coûte surtout en personnages et en lumières sur le PC de référence: on le chiffre avant la 3D. À la caméra du jeu (orthographique, plongée de 50 degrés mesurée, ADR 0027; 18 m de large par défaut, fenêtre de 1536 x 864 points), une façade de cinq niveaux (17 m) dépasse la hauteur de l'écran et cache environ 14 m de sol derrière elle: on ne voit jamais le toit d'un immeuble qui fait face à la caméra, et un repère lointain n'entre pas dans le cadre (HF/10 section 0). Huit signaux, tous des **cibles de départ, à recaler après le relevé F9 et la rue témoin** (13.1); chacun se vérifie sur une capture de l'Atelier (`pnpm atelier voir hautefonte --vue jeu`) ou en jeu, Aubrune servant de témoin mesuré de la même façon.

| N° | Signal | Chiffre de départ | Détail (HF/10, section 3) |
|---|---|---|---|
| 1 | **Foule** | au zoom par défaut, de 7 h à 20 h, au moins 8 passants à l'écran sur la place de la Gare et la place des Arcades; au moins 18 place de la Gare aux pointes (7 h 30 à 9 h, 17 h 30 à 19 h) et au moins 12 place des Arcades à midi (alignés sur C3 en 0.5.1); hors de ces places, au moins 3, et au moins 2 aux Hauteurs (plancher de C3, retenu pour le test); jamais deux passants identiques à l'écran (A03) | plages cibles par quartier (C3): Gare 18 à 28 aux pointes, 8 à 14 au creux; Arcades 12 à 20 à midi; Quais 6 à 12; Hauteurs 2 à 6; 0 à 4 partout après 23 h; passants à 1,75 m/s au moins, plus vite que les joueurs au pas (C3c); courbe horaire à deux sommets, rapport pointe sur nuit de 5 au moins (C5). Témoin Aubrune: 1 à 3 personnages |
| 2 | **Mouvement permanent** | au moins 3 véhicules en mouvement dans le champ par minute réelle place de la Gare, de 7 h à 19 h (trams, rames, vélos, triporteurs; C4); péniches en figurants aux Quais (A03). L'ancien chiffre (un tram par minute réelle à tout arrêt) était acquis d'avance: la Ceinture passe toutes les 12 minutes de jeu, soit toutes les 25 s réelles | au moins 3 véhicules en mouvement par minute réelle place de la Gare, de 7 h à 19 h (C4); la pose d'un tram se calcule de l'heure, même image chez les deux joueurs (C4b); le tram visible roule à vitesse crédible, le trajet entre quartiers est la scène de voyage (HF/10, piège 6) |
| 3 | **Verticalité** | dans les quartiers Gare et Arcades, immeubles de **5 niveaux (corniche à 17 m) côté nord et est** des rues, ceux dont la façade regarde la caméra par défaut, et **de 3 à 4 niveaux côté sud et ouest**, ceux qui sont entre la caméra et la rue (arbitrage du manager, d'après ADR 0027 et `plan.md` section 2); le siège à dix étages; exceptions par fonction: Halles et Puces (`plan.md` section 8) (A03) | corniche des rues principales à 10 hauteurs de personnage au moins (17 m), toit jamais visible sur une façade qui fait face (C1); rez-de-chaussée commercial à 25 à 30 % de la hauteur de l'écran (C1b); 35 à 60 % du sol dans l'ombre des immeubles à 11 h et 15 h aux Arcades (C1c). La tour de l'Horloge ne peut pas être vue « de chaque quartier » à cette caméra: elle sert de repère par son carillon placé dans l'espace, son ombre, la carte et le coup d'œil G, et ne se montre qu'en scène (HF/10, ruse 7) |
| 4 | **Bruit de ville** | trois couches d'ambiance par quartier (fond de foule, trafic, signature: haut-parleur, accordéon, sifflet de péniche), jamais de silence entre 6 h et 23 h (A03) | rumeur faite du babil mêlé, sans voix enregistrée; à la pointe, 4 à 6 dB au-dessus de l'ambiance de jour d'Aubrune et toujours 6 dB sous les effets de geste; la nuit, 8 à 10 dB sous la pointe (C5b); bande de la parole (1 à 4 kHz) creusée: les joueurs se parlent dans la pièce |
| 5 | **Nuit éclairée** | enseignes et vitrines lumineuses en émission dans leur texture, pas en lampes (A03) | au moins 25 sources visibles à 22 h aux Arcades, dont 4 enseignes (C6); aucune enseigne allumée d'un commerce fermé: la lumière dit l'horaire (C6b); fenêtres allumées par la texture, sans lumière ni appel de dessin en plus. Témoin Aubrune: 2 à 6 sources |
| 6 | **Anonymat** | les passants ne connaissent pas les joueurs; une réplique de foule sur trois ignore le joueur (« Pardon, je suis pressé »), le contraire d'Aubrune (A03) | un passant répond par-dessus l'épaule sans s'arrêter, un habitant écrit se reconnaît à ce qu'il s'arrête; au fil de l'histoire, une part croissante des répliques parle des gardes: la ville apprend leur nom (HF/10 1.3) |
| 7 | **Échelle par le temps** | aller d'un quartier à l'autre à pied prend plus de 3 minutes réelles, d'où le tram; le plan à l'échelle le montre (A03): halage 303 m, 3 min 22 s; Escaliers 283 m, 3 min 09 s (`plan.md` section 6) | les « minutes à pied » de HF/03 sont recalées sur l'horloge du jeu (4.12, « Marche et horloge »; `plan.md` section 11) |
| 8 | **Une vue d'arrivée** | au premier matin, depuis la voie 9 bis puis depuis le balcon, un plan large qui montre la ville entière (toile de fond peinte ou vue de l'Atelier), le seul moment où l'on voit la ligne d'horizon (A03) | trente premières secondes mises en scène (HF/10 section 2): l'autorail arrive à 6 h 30 (scène d'histoire, horloge figée, 4.3), rumeur qui monte, rame de banlieue de **6 h 31** qui entre sur la voie 9 (chaque jour), flot de passants, ouverture du hall à 28 m de large, carillon de la demie; quai 9 bis de 47 m; à la sortie sur la place, vers 7 h 05, le tram de **7 h 00** vient de partir et sa sonnette s'éloigne (tranché au plan, `plan.md` section 11); reste à décider: la largeur de vue réglable dans les scènes |

Règles qui priment sur les huit signaux: **les deux joueurs se retrouvent en moins de 2 s** sur une capture en niveaux de gris à la pointe de midi, 5 captures sur 5, et leurs anneaux restent distincts dans la foule en simulation de daltonisme (L1, L2: une ville dense où l'on perd son partenaire est un échec); **le coût par point ne dépasse pas Aubrune** (P1: part de l'écran redessinée en transparence au plus celle de la pire vue d'Aubrune; P2: passes de contour et de scène au plus 10 % au-dessus de la place d'Aubrune au F9). Pistes bon marché du dossier, à mesurer avant d'être retenues: façades plates à fenêtres peintes, foule instanciée animée par texture, carte de lumière par tuile (HF/10 section 4). Aucun effet plein écran de plus.

**Occultation des immeubles côté caméra** (ADR 0027; arbitrage du manager du 2026-12-05). L'angle n'est plus en question: 50 degrés mesurés, la caméra relevée en ville (option E) et la ville basse (option D) sont écartées. Une rue de 14 à 18 m vue en travers est cachée à 80 à 100 % par le rang de façades côté caméra. **Le fondu actuel est gardé** (décision du client du 11 novembre); la **coupe pochée** (option B de l'ADR: l'immeuble est tranché au-dessus de son rez-de-chaussée, l'intérieur peint d'encre hachurée, l'ombre entière) sera **montrée plus tard au client, côte à côte avec le fondu**, sur la rue témoin (mêmes vues, mêmes heures, relevés F9); c'est le client qui choisit. Les façades peintes (option C) sont retenues sans condition. La règle « les deux joueurs se retrouvent en moins de 2 s » vaut aussi dans une rue vue en travers (CA-H13).

### 6.6 Combe-Veilleuse, le village fantôme lugubre (troisième lieu)

> Résumé fidèle du dossier `combe-veilleuse/` (01 à 10 et la relecture du 2026-12-04). **Le dossier fait foi pour le détail** (étapes, Veillées, dialogues, prix), sauf là où une décision de ce cahier le corrige: ces corrections sont dites ici, avec leur numéro. Arbitrage: `decisions-cahier-0.5.md`, section 11. La production de Combe-Veilleuse suit celle de Hautefonte; aucun prototype avant la relecture d'originalité (D51).

**Pitch** (CV/01). Dans un village de montagne où plus personne ne dort depuis trente ans parce que tout le monde attend poliment le même train, vous êtes les deux seuls qui, ensemble, voient et entendent: l'un tient la Veilleuse, l'autre le Cornet, et c'est en vous racontant ce que vous percevez chacun que vous rendez aux morts leur départ et aux vivants leur sommeil.

**Fantasme du joueur.** « Ce soir, on pose la lanterne sur le crochet du wagon, on souffle sur le thé, et à minuit on descend allumer la Grand-Rue pendant que ma moitié, au Cornet, me dit d'où viennent les soupirs. À 5 h 12, on guette ensemble, sur le quai, le train qui ne s'arrête jamais. Et un soir, il s'arrête. »

**Prémisse et surnaturel** (D23, A01: les esprits restent). Le terminus, dans la montagne, sous la brume. « Village fantôme » se lit dans ses deux sens: un village déserté, et des esprits qui se montrent la nuit. **Le jour**: maisons vides, volets qui battent, toits crevés, jardins en friche, aucune silhouette; une seule chose est entretenue, le quai, où le thé fume encore. **La nuit**: à 20 h 30, des fenêtres s'allument d'un vert d'eau pâle, et quinze esprits, de mauvaise humeur et très polis, attendent le 5 h 12 en pensant que c'est vous qui êtes en retard. Chaque nuit, l'autorail crème passe à 5 h 12 sans s'arrêter: la halte n'est pas en service. Il ne s'arrête que pour déposer des voyageurs (le duo, au prologue, à 6 h 30), sans prendre personne, et ne s'arrête à 5 h 12 qu'à l'acte 5 (règles de l'autorail, 4.1 bis). La décision D20 (« rumeurs démenties ») ne vise qu'Aubrune; le client peut revenir sur D23 avant la production de Combe-Veilleuse.

**Ton: lugubre par l'abandon, jamais par la peur** (D24, A02). Lugubre veut dire triste et désolé, pas effrayant: un couple joue en soirée, et la peur casserait la vie tranquille. Le lugubre est le point de départ, pas l'état final: chaque quartier apaisé se rallume (lumières, volets, fumée; Brume, Éveil, Habité; saturation de 35 % au plus), et la tristesse devient le moteur du plaisir de rallumer le village. Le jour vide inquiète un peu, la nuit peuplée console. Interdits: aucun sursaut, aucun son ponctuel plus fort que l'ambiance, aucune entité qui fonce vers un joueur, aucune mort montrée ni symbole de mort (croix, tombes, squelettes), aucun mot d'effroi (les esprits disent « partir », jamais « mort »), aucun esprit vaincu ou chassé: on apaise (CV/01 section 7).

**La règle des deux** (CV/02 section 0). Article 1 du service de nuit de la Compagnie: un garde de nuit se compose de deux gardes, l'un à la lanterne, l'autre au cornet. La **Veilleuse** montre les esprits dans sa flaque d'ambre de 6 m (gestes, objets, mimes), sans les chuchotements; le **Cornet** fait entendre les voix jusqu'à 30 m et, seul, les chuchotements, sans rien voir. Les deux porteurs doivent rester à moins de 30 m l'un de l'autre; ils échangent les objets face à face, à moins de 2 m, d'un appui de chacun à moins de 3 s d'écart. Chaque ligne d'un esprit porte un canal (`parole`, `chuchoté`, `mime`), et le bandeau suit le canal (2.2, D41). Seul, Émile n'a jamais vu ni entendu un seul de ses voyageurs: c'est la raison des lettres (CV/09 E3). Tout ce qui demande de percevoir un esprit se fait à deux; le reste se fait seul (2.1, D26).

**Le lieu** (CV/03). Un seul lieu en tuiles (ADR 0022, D43), en six étages sur la pente: le **Terminus** (quai, wagon, bureau, plaque tournante, château d'eau, potager, maison du chef de gare), la **Grand-Rue** (24 veilleuses, auberge, poste, dispensaire, tabac, fruitière), les **Écailles** (carrière d'ardoise, forge), les **Tilleuls** (kiosque, salle des fêtes, école, maison Barral), les **Bains** (lac de brume, source chaude), le **Col** (la Veilleuse de pierre, la cloche des brumes, la voie de brume). Une route en lacets, trois escaliers d'ardoisiers, une crémaillère à remettre en état; les zones s'ouvrent par les actes, jamais par un mur. Pied-de-Combe, hors carte, est le hameau où les familles sont parties de 1987 à 2004.

**Logement** (CV/08 section 8). Un wagon de service de 30 m² sur la voie de garage, avec son poêle et son bout de quai, puis la maison du chef de gare (60 m² plus un étage de deux chambres), habitable à l'acte 5. Quatre séries de meubles (Compagnie, Montagne, Veilleuse, Chef de gare).

**Suite principale, « Ceux qui attendent »** (CV/05: prologue, cinq actes, épilogue; 7 h 20 d'étapes estimées, environ 15 à 17 jours de jeu pour un duo médian jusqu'à la Grande Veillée):

- **Prologue, « Le train de nuit »**: le 5 h 12 de la voie 9 bis, les deux billets du bureau 512; arrivée à 6 h 30 (4.1 bis).
- **Acte 1, « Le quai chaud »**: un quai entretenu, du thé encore chaud, personne; à 20 h 30, les fenêtres s'allument; le comité d'accueil des esprits; la première veilleuse; l'attente de 5 h 12.
- **Acte 2, « Le dernier soir »**: on reconstitue, par des objets et des témoignages croisés (la frise du jour), pourquoi les vivants sont partis: personne n'a eu peur, on ne s'entendait plus dormir; on allume toute la Grand-Rue avant minuit.
- **Acte 3, « Le chef de ligne »**: les esprits font grève; Émile, 88 ans, bien vivant (D39), descend du château d'eau; la vérité des lettres (417 écrites, 416 revenues, la règle des deux); la maison du chef de gare hors d'eau.
- **Acte 4, « Le règlement »**: le tour des trois gares (Aubrune et Hautefonte, en train), la plaque tournante, la pendule, la cloche des brumes, la réclamation classée; cinq fenêtres rallumées à deux à l'allumoir, une par étage, obtenues en dénouant une affaire par étage (CV/09 E4).
- **Acte 5, « 5 h 12 »**: la Veilleuse du col rallumée, le thé des voyageurs; l'autorail s'arrête enfin; ceux qui sont prêts montent, puis l'autorail repart au sol vers le col et disparaît au col; Barthélemy laisse sa fenêtre éteinte et garde la flamme; au matin, les premières fumées.
- **Épilogue, « La Grande Veillée »**: le samedi, le train des retours amène les habitants d'Aubrune et les invités de Hautefonte (Corbière, Aubier, Zita si elle a promis); Veillées de retrouvailles; décision à deux pour Émile: rentrer à Aubrune avec Firmin, ou rester chef de gare. Invités: 8 en version 1, 17 si le relevé F9 de la scène tient 30 images par seconde (D46, A26). Pas de voyage instantané après la fin: l'Omnibus suit 4.1 bis.

Étapes ⚑: CV/05 section 10 en compte 18 distinctes (19 en comptant deux fois A1.7, scène puis activité). Au plafond de 2.1 (D26), la liste est à reprendre au jalon C0: au plus 20 ⚑, et jamais deux ⚑ d'affilée sans une étape faisable seul entre elles (les actes 1, 3 et 5 en enchaînent aujourd'hui).

**Mécaniques propres** (CV/02): la Veilleuse et le Cornet; les **veilleuses de la Grand-Rue** (24 flammes à garder avant minuit contre les soupirs); le **cache-cache à deux oreilles** (l'ouïe guide la lumière); les **Veillées d'interprète** (un vivant parle à un esprit par votre bouche, 14 Veillées); **le jour retrouvé** (une frise de 4 moments, vu et entendu); **le village qui se rallume** (chaque quartier passe de Brume à Éveil puis Habité); quatre mini-jeux de fête, jouables seul et plus rapides à deux. Hors de la version 1: **la pièce comme avant** (CV/rel section 6).

**Suites secondaires** (CV/06: 8 suites, 4 h 23 à 4 h 53 pour les cinq à fenêtre). Une fenêtre rallumée par étage: le Coup de sifflet (Terminus); une des trois de la Grand-Rue (La recette que personne n'a goûtée, Le facteur qui ne sait pas, La dernière donne); une des deux des Écailles (Le dernier cache-cache, La dernière fente); Le dernier bal (Tilleuls); L'ordonnance du lac (Bains). Version 1 (D33, A12): 6 suites sur 8. Toujours dans la version 1, parce qu'elles sont seules sur leur étage: **Le coup de sifflet** (Terminus), **Le dernier bal** (Tilleuls), **L'ordonnance du lac** (Bains). Plus trois des cinq autres, au moins une par étage à choix (Grand-Rue, Écailles), arrêtées à la fiche d'ouverture (C0). Recommandation: **La recette que personne n'a goûtée** et **La dernière donne** (Grand-Rue), **Le dernier cache-cache** (Écailles); à la Bêta, **Le facteur qui ne sait pas** (il attend Lucie, donc un raccord dans Aubrune soumis à A22) et **La dernière fente**. Depuis la relecture d'originalité de CV/06, chaque suite se clôt par la fenêtre de l'esprit rallumée à deux à l'allumoir; rien n'est servi aux esprits que le thé et la tisane. **Durée estimée de la version 1 du lieu: 12 h 55** (7 h 20 de suite principale et 5 h 35 pour ces six suites: 50, 85, 46, 45, 42 et 67 minutes, CV/06), sous les 15 heures de D38: l'objectif vaut pour la 1.0 du lieu, avec les deux suites de la Bêta, et se mesure en séance. Écarts retenus (CV/09 E1, E3 à E7, E9 à E11, E14, E15, D47): le facteur attend la décharge d'un sac de Combe signée par Lucie; les vivants vivent à Pied-de-Combe et montent un par un; pas de bains à restaurer. Les **retardataires** (12 figures en quatre arcs de trois) viennent après la 1.0 du lieu (D45, A25).

**Habitants** (CV/04; D32, A11). Quinze esprits, neuf vivants qui reviennent un à un, Émile; 20 habitants complets parmi eux, les autres en figures. Les esprits ne refusent pas la conversation à hygiène basse (ils ne sentent rien); les vivants suivent 4.4 (CV/09 E8).

**Vie quotidienne** (CV/08). Le jour, chantiers et ruines à démonter, potager de la gare (8 bacs, légumes de brume), fouilles, objets de mémoire; la nuit, veilleuses, cache-cache, la Table du Tour de voie (cartes contre un esprit mauvais perdant), la chouette du château d'eau, les vivants qui montent. Un village sans commerce au début: on vit des gamelles et du mot quotidien d'Émile, les comptoirs des vivants rouvrent un par un (4.6). Repas spécial: la fondue des veilleurs (« Yeux de chat »). Fêtes le dimanche 7 de chaque saison, de 10 h à 2 h (4.7). Réparation à l'établi de la remise puis à la forge d'Hugo, secours de faim par Émile (4.5, 4.11). Aucune étape ne dépend d'une saison, d'une météo ni d'un objet introuvable: l'armoire de dépannage T4 réassortit chaque matin tout consommable de l'histoire jusqu'à 3 exemplaires.

**Ponts** (CV/09 sections 1, 2 et 8). Combe-Veilleuse lit des faits d'Aubrune et de Hautefonte sans modifier leurs textes; les dialogues à ajouter dans Aubrune (Lucie fille d'Aurèle, Marthe et Célestin, Firmin, Ambroise, répliques de fête de la Grande Veillée) attendent l'accord du client (A22). Hautefonte, joué avant, fait foi quand les deux dossiers divergent; Combe plie (CV/09 section 2).

#### Contrat de ressenti: un village fantôme lugubre (D24, A02; CV/10)

Le ressenti visé en une phrase (CV/10 section 1): le jour, un village qui a été quitté et qui s'en souvient, où l'on baisse la voix sans savoir pourquoi et où l'on avance à deux un peu plus près l'un de l'autre; la nuit, des lumières dans ce vide, et l'on comprend qu'il n'était pas vide. Trois mots pour la revue: **déserté**, **en suspens**, **mélancolique**. Tous les chiffres sont des **cibles de départ, à mesurer** sur la planche d'ambiance et au prototype (13.2).

| Pilier (CV/10 section 2) | Ce qui le porte | Critère et chiffre de départ (CV/10 section 4) |
|---|---|---|
| P1 L'abandon lisible | toits d'ardoise crevés (le signe numéro un vu d'en haut), volets en trois états, herbes aux joints, vitres noires, enseignes délavées; un tiers des maisons de chaque étage reste à l'abandon jusqu'à la fin, pour que le village rallumé garde ses cicatrices | sur une capture de chaque étage avant Éveil, au zoom de 28 m: au moins 4 signes d'abandon distincts, dont au moins un toit crevé |
| P2 Le silence et les sons isolés | fond presque vide (vent très bas, ruisseau), un son isolé toutes les 20 à 45 s, jamais à moins de 8 m d'un joueur; de jour, un piano seul toutes les 3 à 5 minutes, pas de musique continue; on s'entend marcher | hors scène et hors geste: sonie momentanée sous -18 LUFS; aucune attaque de moins de 30 ms au-dessus de -24 LUFS; au plus un son isolé par 20 s en moyenne sur 5 minutes enregistrées |
| P3 Brume, lumière basse, palette éteinte | décor entre L* 20 et 66, tout ce qui compte au-dessus de 75 (lanternes, flaques des joueurs, esprits); décor sous 25 % de saturation; seules l'ambre des lanternes et le vert d'eau sont vives; trois ambiances proposées (jour, crépuscule, nuit), jamais de noir pur | en niveaux de gris, de jour et de nuit: aucune matière de décor au-dessus de L* 66; joueurs, lanternes et objets interactifs détachés d'au moins 20 points de L*; anneaux lisibles en deutéranopie et protanopie; luminance moyenne d'une capture de jour entre 35 et 45 L* |
| P4 La solitude à deux | le jour, les deux flaques des joueurs sont les seules taches chaudes de l'écran; la flaque de chacun se resserre quand ils sont à plus de 30 m l'un de l'autre; des lieux faits pour deux (le banc face à la combe, la plateforme du wagon, la source chaude): on récompense d'être ensemble, on ne punit jamais d'être seul | sur une capture de jour sans scène, hors quai et wagon, les deux flaques des joueurs sont les deux seules surfaces chaudes |
| P5 Les traces qui racontent | un objet laissé en plan par maison visitable (table mise pour trois, tricot, calendrier arrêté), chacun avec son « pourquoi » dans le plan | une trace par maison visitable, jamais plus de deux par pièce (`pnpm coherence combe-veilleuse`) |
| P6 L'inexpliqué discret | un volet qui bat sans vent, une chaise tournée vers le quai, des pas dans la rosée: au plus un par heure de jeu, lent, à plus de 8 m, dans le champ, jamais dans le dos; chacun expliqué avec tendresse au plus tard à l'acte 3 | aucun événement à moins de 8 m d'un joueur ni hors du champ; chacun a son explication écrite avant la fin de l'acte 3 |
| P7 Les ancres chaudes | le quai entretenu (jamais d'inexpliqué au quai), le wagon et sa fumée, la Veilleuse du col rallumée, les fumées des vivants installés, le samovar du matin | depuis 20 points tirés au hasard sur la pente, au moins une ancre chaude dans le champ ou à moins de 25 m |
| Ensemble | aucune scène ne fait sursauter | aucune image qui change plus de 30 % de l'écran en moins de 0,5 s hors fondu de scène; aucun son au-dessus de -18 LUFS non provoqué par le joueur |

Garde-fous des esprits (CV/10 section 0.2, option retenue par D23): jamais visibles de jour, jamais hors de la flaque de la Veilleuse, jamais en mouvement vers un joueur, jamais à moins de 1,5 m en apparition. Coût par pixel (CV/10 section 5.2): brume dans le matériau (brume linéaire, brume de hauteur, brume peinte), cartes de brume en dernier recours (6 visibles au plus, chacune sous 5 % de l'écran, toutes sous 15 %), aucune passe plein écran de plus; surface cumulée des flaques de lumière sous 20 % de l'écran, les plus lointaines réduites à un point lumineux peint. À corriger dans le dossier au jalon C0 (CV/10 section 6): le « houuu » du Cornet, le squelette en carton, le chuchotement « qui vous suit », les ruines de décor qui manquent au plan, la seule ambiance de nuit de la bible.

**L'arrivée** (CV/10 section 3): la brume blanche, l'autorail qui repart et s'efface, trois secondes de silence complet (le premier silence du jeu), la brume qui se lève sur les toits crevés, la vapeur du samovar comme seul signe de vie; aucun texte avant 18 s. Hautefonte arrive avec six sources sonores à la fois, Combe-Veilleuse avec une seule.

### 6.7 Difficulté

| Contenu | Intention | Difficulté (1 à 5) |
|---|---|---|
| Aubrune | apprendre tout, sans jamais se sentir en classe | 1 à 2 |
| Hautefonte | enquêter, parler, se donner rendez-vous, décorer; plus de monde, plus d'argent et plus de dépenses (4.6) | 2 à 3 |
| Combe-Veilleuse | la nuit, l'asymétrie (voir et entendre), les mini-jeux les plus fins; un lieu triste au départ qu'on rallume | 3 |

## 7. Direction artistique (directeur-artistique)

Résumé. Document de référence, qui fait foi: `docs/jeux/jeu-1/refonte/bible-artistique.md` (planches dans `planches/`).

- **Fil directeur, décidé par le client le 10 novembre après-midi: une bande dessinée de campagne, encrée à la main, qu'on regarde d'en haut.** Le trait d'encre, les aplats et les hachures donnent du caractère à un monde paisible; la lumière fait l'ambiance. Cela remplace le fil « maquette de train miniature » validé le matin (figurines lisses, aucune texture): la bible 0.2 le dit en section 0.
- **Moulin, dedans** (décision du 5 décembre, q50): la roue reste lisible du dehors seulement; à l'intérieur, le mécanisme se montre par les meules et les engrenages déjà posés, sans arbre de roue traversant le mur (ni le cahier ni la bible ne le promettaient).
- **Trois piliers**: encré (contour noir épais et un peu irrégulier, plis, joints et ombres de contact dessinés dans la texture, rien ne brille), trapu (formes anguleuses, un peu de guingois, quincaillerie surdimensionnée, silhouettes reconnaissables vues du dessus), lumineux (une teinte dominante et une lumière par lieu, chaude et claire à Aubrune de jour).
- **Personnages**: environ 7 têtes de haut (6,8 pour la femme adulte, 6,9 pour l'homme adulte, 5,9 pour l'enfant), mains et pieds grossis de 15 %; corps d'enfant, d'adulte et de personne âgée en 2 ou 3 corpulences (R48), les deux joueurs étant des adultes; **visage dessiné à l'encre dans la texture**, onze expressions par cellules de texture de rechange (la bible 0.2 abandonne les visages en relief à pièces de rechange), et des onomatopées stylisées au-dessus des têtes (R51). Catalogue d'une quinzaine de pièces par catégorie (R50), portables par tous; le choix femme ou homme de l'éditeur ne fait que proposer une silhouette et des pièces de départ (1.5).
- **Fabrication** (décisions du 10 novembre, d'après l'essai 2: `docs/production/essais-meshy/personnage-modulaire/README.md`, section 8, et la chaîne par gabarits de la bible 0.2, section 5): corps, têtes et vêtements par les scripts du studio (aucun crédit); Meshy réservé aux chapeaux, sacs, accessoires et coiffures élaborées, puis aux meubles, bâtiments et paysage, pièce par pièce et sur preuve.
- **Les deux joueurs**: écusson du profil Duo sur la poitrine et anneau au sol à la couleur et au symbole du profil, lisibles sans distinguer les teintes.
- **Lieux**: Aubrune chaude et claire de jour, tendre et un peu passée; Hautefonte vive et dense, pierre blonde, zinc et enseignes; Combe-Veilleuse voilée de brume, avec une seule couleur surnaturelle (un vert d'eau pâle) face à l'ambre des lanternes, et des quartiers qui se rallument (lumières, volets, fumée; saturation de 35 % au plus) à mesure qu'on apaise leurs esprits. L'ambiance sombre est réservée à ce village et à la nuit. La bible y parle d'esprits visibles: ils sont réservés au troisième lieu (6.1, D23).
- **Ressenti des lieux** (D25, D24): les contrats de 6.5 (métropole: façades qui sortent du cadre, ombres portées, enseignes en émission, foule à palette plus terne que les habitants écrits, `hautefonte/10-ressenti-metropole.md`) et de 6.6 (lugubre lisible: décor entre L* 20 et 66, tout ce qui compte au-dessus de 75, trois ambiances jour, crépuscule et nuit, `combe-veilleuse/10-ressenti-lugubre.md`). La bible doit recevoir une section par lieu et se recaler sur l'ADR 0023 et le PC réel (1920 x 1080, Ice Lake), au lieu de l'UHD 620 à 1366 x 768 qu'elle cite encore (HF/10 section 5, points 6 à 8; CV/10 section 6, points 12 à 14).
- **Budgets**: plancher de 30 images par seconde sur le PC (validé le 10 novembre); 350 000 triangles, coques de contour comprises, et 200 appels de dessin par vue, 6 000 triangles au plus par personnage assemblé, coque comprise (bible 4.6).
- **Demandes du design à la direction artistique**: une cible d'action toujours lisible (rebond, liseré); un portrait par habitant pour le bandeau de dialogue; un objet 3D par entrée de collection; l'autorail crème du 5 h 12, qui doit avoir l'air d'un vrai train, sans effet surnaturel.

## 8. Direction sonore (sound-designer)

À écrire par le sound-designer. Intentions connues, à tenir:

- **Musique**: un air selon l'heure, la météo et le lieu (R72). Chaque lieu a sa couleur d'instruments; la nuit jouable a ses propres airs, plus dépouillés.
- **Babil**: une voix par personnage (R38), sur un timbre d'instrument propre à chacun, dont les notes suivent les syllabes et la ponctuation du texte qui s'écrit (4.9).
- **Gestes**: un son court par geste, en moins d'un dixième de seconde (R22); un son de refus doux; un jingle pour une prise nouvelle; un son discret pour un changement de palier d'un besoin.
- **Sons du monde entendus par les deux joueurs**, dans tout le lieu: la cloche de Marthe, la sonnerie du passage à niveau, le sifflet du train du samedi (retours R03 et R19 du 4 novembre).
- **Le 5 h 12**: deux coups de sonnerie et un roulement lointain qu'on peut prendre pour le vent. Jamais de son inquiétant à Aubrune.
- **Repas spécial**: une petite scène sonore conviviale (couverts, rires, vapeur).
- **Hautefonte** (6.5, signal 4; HF/10 1.5): une rumeur continue faite du babil mêlé, en trois densités pilotées par la même valeur que le nombre de passants, sans voix enregistrée; trafic (tram et sa sonnette sol-mi, rames, péniches); signature par quartier (haut-parleur, accordéon, sifflet de péniche); le carillon de la tour placé dans l'espace sert de repère; jamais de silence entre 6 h et 23 h; la bande de la parole est creusée pour que les deux joueurs s'entendent dans la pièce. Couleur d'instruments propre et tempo plus vif qu'à Aubrune.
- **Combe-Veilleuse** (6.6, pilier P2; CV/10 P2): le silence est le premier instrument; un fond presque vide, des sons isolés rares et lointains, un piano seul par intermittence le jour; la nuit, les instruments des esprits. Jamais de son qui fasse sursauter, de gémissement, de cri, de nappe dissonante qui monte.
- `son.md` ne couvre encore qu'Aubrune: une section par lieu est à écrire par le sound-designer avant le prototype du lieu (HF/10 section 5, point 11; CV/10 section 6, point 15).

## 9. Interface et HUD (ux-ui-designer)

Résumé. Document de référence, qui fait foi: `docs/jeux/jeu-1/refonte/interface.md` (maquettes dans `maquettes/`). Les quatre écarts relevés en 12.1 de ce document sont levés par cette version 0.2 (barre repliée, touche G, zoom au clavier, onglets du client).

- **L'écran appartient au monde**: en permanence, l'horloge (cadran où le soleil puis la lune suivent un arc, météo, petit lit à partir de 15 h) et la bourse (une pièce et un nombre). Rien d'autre (R60).
- **Ce qui vient quand il sert**: la bulle d'action sur la cible (la touche et un verbe), la barre d'outils (repliée après 3 secondes), le médaillon d'un besoin qui change de palier (affiché en continu sous 20), la bulle « j'ai quelque chose » sur un habitant (R69), les onomatopées, le gain qui vole vers la bourse ou la barre, la présentation d'une prise nouvelle, un avis à la fois en haut à droite.
- **Coup d'œil** (G, 3 secondes): flèche de la quête, besoins, barre d'outils, repère de l'autre joueur.
- **Dialogue**: bandeau bas avec portrait, texte lettre par lettre, trois lignes au plus, Espace pour tout afficher puis continuer (R37, R63).
- **Carnet**: un seul objet animé, sept signets en images (Sac, Quêtes, Habitants, Collections, Carte, Tenues, Réglages), les besoins toujours visibles dans son en-tête (R61, R62, R66).
- **Menus de métier** (boutique, basse-cour, cuisine): même charpente, des vignettes à gauche, le détail à droite, les mêmes touches (R31, R64). Noms au survol dans les menus seulement, 4 mots au plus (R65); taille des textes actuelle (R67).
- **Mode déco** vu du dessus, à la souris (R52). **Éditeur de personnage** avec le choix femme ou homme en première page, modifiable ensuite (1.5).
- **Accessibilité**: rien n'est dit par la seule couleur ni par la seule animation; tout se fait au clavier sauf le mode déco; lisible à 1366 x 768.
- Signe de la remarque d'hygiène: « pff » partout (bible, interface et dialogues du jeu), dit dans la réplique et dessiné au-dessus de la tête de l'habitant qui fait la remarque (onomatopée de 1,5 s, décision du 5 décembre). L'écart avec « Pouah » est fermé.

## 10. Technique (architecte-technique, dev-reseau, tech-artist)

Résumé. Document de référence, qui fait foi: `docs/jeux/jeu-1/refonte/technique.md`.

- **Nouveau paquet de jeu à côté de l'ancien** (décision du 10 novembre): deux jeux dans Duo pendant la refonte, puis retrait de l'ancien à l'Alpha du premier lieu. Nouvel identifiant (proposition `petite-ligne`, nom affiché inchangé), modules sains de la 0.13 repris un par un, format de sauvegarde remis à 1.
- **Parties d'essai remises à zéro à chaque étape** tant que le jeu n'est pas complet (décision du 10 novembre), avec un message clair en jeu; à partir de l'Alpha du premier lieu, toute évolution du format est migrée (le plancher de format vaut 1 dans le jeu, voir 4.11).
- **Carte d'Aubrune reprise puis refaite en plan version 2**, 384 m sur 256 m (décisions du 10 novembre); seul le contenu repart de zéro.
- **Un seul lieu actif**: le train exige les deux joueurs, donc un seul lieu est simulé, chargé et transmis; les autres dorment dans l'état et se rattrapent à l'arrivée (ce qui porte la règle « pendant l'absence » de 4.1). Chargement d'un lieu en 8 secondes au plus sur le PC, couvert par la scène du wagon.
- **Réseau**: l'hôte fait autorité, l'invité prédit son déplacement et son geste; l'état part en tranches, une par canal, chacune avec un budget testé (le message unique de la 0.13 approchait la limite de 64 Kio).
- **Caméra libre** sur un angle continu; occultation dehors, ombres stables en rotation, fondu des coupes de murs et de toits.
- **Personnages modulaires**: squelette commun, pièces fusionnées en un seul maillage par personnage (un appel de dessin par personnage et par passe).
- **Performances**: 30 images par seconde tenues sur le PC au préréglage Moyenne (plancher validé le 10 novembre), 60 sur le Mac; 350 000 triangles et 200 appels par vue; le lieu se charge par tuiles autour des joueurs (le premier cadrage, un seul bloc chargé d'un coup, n'est plus une limite de la carte).
- **Grands lieux**: un lieu est une grille de 512 m au plus, en tuiles de rendu de 32 m chargées autour de chaque joueur (ADR 0022); Hautefonte et Combe-Veilleuse suivent cette règle (4.12, D43). Leurs budgets par vue se comptent en pixels et en lectures de texture d'abord, d'après le relevé F9, avant la 3D (6.0, point 3).
- **Points à caler avec le design**: le classement d'une séance quittée par « Retour au salon » (4.11); l'occultation des immeubles de ville, fondu ou coupe pochée (6.5, ADR 0027). Réglés: l'angle de la caméra (50 degrés mesurés, ADR 0027); l'étendue d'Aubrune (384 m sur 256 m), la vue (orthographique), le découpage de Hautefonte (un lieu, quatre zones).

## 11. Périmètre (game-designer, manager)

- **Version 1 de la refonte** (jalons J1 à J3 et finitions d'Aubrune): Aubrune complet (prologue, trois actes, six suites secondaires, 21 habitants, toutes les activités du tableau 4.7 hors celles retirées le 11 novembre, quatre fêtes, quatre saisons, maison jusqu'à l'étage, collections d'Aubrune), tous les systèmes du socle, le quai de départ vers Hautefonte.
- **Ensuite, par mises à jour**: Hautefonte, puis Combe-Veilleuse, puis d'autres lieux (R75). Sacs de 25 et 30, outils d'un quatrième rang, nouvelles séries de meubles.
- **Version 1 de Hautefonte** (13.1): la suite principale entière, les mécaniques Rapprochements, correspondances, Midi pile et Vitrine, 3 suites secondaires (Bazar Pivoine, Aubier, feuilleton), 20 habitants complets et la foule, l'économie de ville, une fête à l'Alpha puis les quatre à la Bêta; environ 13 h 14 de jeu estimées. À la Bêta du lieu: les 3 autres suites, les 45 meubles. Hors de la version 1: le Poste, la Tournée, la course de triporteurs (D44).
- **Version 1 de Combe-Veilleuse** (13.2): la suite principale entière, la Veilleuse et le Cornet, les canaux de ligne, les veilleuses, le cache-cache, les Veillées d'interprète, la frise du jour, le village qui se rallume, 6 suites sur 8 (liste en 6.6), la Grande Veillée à 8 invités (17 si le F9 le permet); environ 12 h 55 de jeu estimées. Hors de la version 1: la pièce comme avant, les retardataires (après la 1.0 du lieu), les 2 dernières suites (à la Bêta).
- **Hors périmètre**: mode solo; étal ou vente entre joueurs; musée; décoration du bourg; émotes et signaux; déplacement au clic; romance avec les habitants; combats, mort, échec de quête; horloge réelle; croisement de fleurs; reprise des sauvegardes de la 0.13; manette; personnages jouables enfants ou âgés; pièces de catalogue réservées à un genre.

## 12. Critères d'acceptation (proposition, à rendre testables par qa-testeur)

**Structure et train**

- CA-01: étant donné la ligne vers un lieu rouverte et un seul joueur sur le marchepied, quand il valide « Monter », alors le train ne part pas; il part quand le second valide. Même règle pour tout train et pour l'autorail de nuit du tableau 4.1 bis.
- CA-02: étant donné un voyage aller puis retour, quand on revient, alors sacs, bourses, coffre commun, outils, tenues, carnet et cœurs sont identiques, et le logement quitté est dans l'état laissé.
- CA-03: étant donné 10 jours passés ailleurs, quand on revient à Aubrune, alors aucune plante n'est morte et le pondoir contient au plus 12 œufs.

**Temps**

- CA-04: sans intervention, de 6 h à 20 h 30 il s'écoule 30 minutes réelles (à 15 secondes près) et de 20 h 30 à 6 h, 20 minutes.
- CA-05: avant 15 h, se coucher à deux ne fait pas sauter la nuit; à partir de 15 h, deux personnages au lit donnent un réveil à 6 h le lendemain.
- CA-06: sans dormir, le jour suivant commence à 6 h sans écran de chargement ni téléportation.
- CA-07: une saison dure 14 jours; une entrée de collection hors de ses conditions (heure, météo, saison) n'apparaît jamais.

**Besoins**

- CA-08: une jauge qui arrive dans le palier de malus (de 1 à 20 inclus) applique le malus du tableau 4.4 dans la seconde et s'affiche; de 0 à 20 inclus, son médaillon reste affiché en continu; au-dessus de 50, le médaillon s'affiche avec une étoile puis s'efface en 4 secondes; avec le réglage « besoins toujours visibles », les trois médaillons restent affichés.
- CA-09: faim à 0, la touche d'action sur un arbre ne fait rien d'autre que le geste de refus; sur un plat, elle mange.
- CA-10: hygiène sous 20, chaque habitant testé dit sa remarque et aucun point d'amitié n'est gagné; à 0, une étape où l'on écoute se franchit; un échange est refusé, et se fait après une toilette.
- CA-11: aucun bonus cumulé ne dépasse 25 % sur une même valeur, hors repas spécial (le savon parfumé porte Soigné à 1,25, au plafond); la largeur d'une fenêtre de mini-jeu suit la formule de 4.13 et reste entre 0,6 et 1,75 fois la base.
- CA-12: un repas spécial ne donne son bonus exclusif que si les deux personnages sont assis à la même table; il reste cuisinable par un joueur seul.
- CA-13: le script `refonte_besoins_economie.py` relancé donne le tableau de 4.4, le tableau des revenus de l'ancien modèle de 4.6 et les lignes des sacs et des outils des paliers; `economie_aubrune.py` relancé **sans la cueillette** donne les jours des cinq pièces de la maison du tableau de 4.6 (test `tests/criteres/ca-13-script-besoins-economie.test.ts`; les jours qui font foi sont ceux de CA-40). `hautefonte/simulation-economie-hautefonte.py` relancé donne les chiffres de « Revenus et puits par lieu » et de « Épargne réelle à l'arrivée » de 4.6 (CA-H11).

**Prise en main**

- CA-14: aucun clic dans le monde ne déplace le personnage; la caméra tourne de façon continue sur 360 degrés; hors mode déco, tout le jeu se joue sans souris (zoom aux flèches haut et bas compris) et aucune action n'utilise la touche Alt.
- CA-15: toute cible à portée réagit et affiche son verbe avant l'appui; aucune zone du monde ne propose d'action sans objet visible (balayage automatique de la carte).
- CA-16: chaque action de la liste des gestes a un son, une animation de l'objet touché et des particules, déclenchés en moins de 0,1 s. La liste des gestes est celle des clips déclarés par les ressources du monde et les briques de meubles (`games/la-petite-ligne-2/donnees/commun/ressources/` et `donnees/commun/meubles/`), qui jouent `gesture_started` puis `gesture_done`; le test `tests/criteres/ca-16-retour-des-gestes.test.ts` en fait l'inventaire.
- CA-17: au début d'une partie, le sac n'existe pas et la barre compte 5 emplacements; elle se replie 3 secondes après le dernier changement, sauf réglage contraire; chaque pile respecte le maximum du tableau 4.5.
- CA-18: un outil de base utilisé 1 000 fois ne change pas; un outil amélioré arrivé à 0 est plus lent que l'outil de base et retrouve ses valeurs après la réparation prévue.

**Économie**

- CA-19: un commerçant ne propose à la vente que les objets de son thème; le même œuf rapporte 0,60 € chez Odette et 1,00 € chez Achille; tout prix affiché est un multiple de 0,10 €.
- CA-20: le coffre commun ne paie que les achats du foyer; chaque joueur peut y verser et en retirer depuis le carnet, où qu'il soit.
- CA-21: aucun embellissement de lieu ni réouverture de ligne n'a de prix en euros. Seule exception voulue (5 décembre, Q54): l'achat de la cuisine de la maison du garde (150 €), passage obligé de l'acte 3; la lecture stricte du test n'a donc plus lieu d'être pour cet achat.

**Activités et collections**

- CA-22: au potager, 30 jours sans arroser ne font mourir aucune plante; une plante arrosée chaque jour mûrit en moitié moins de jours.
- CA-23: une pêche ratée ne coûte qu'un appât; avec l'aide au cran « Grand coup de pouce », la zone de tension est 50 % plus large.
- CA-24: le panneau du poulailler montre sur un seul écran les poules, le grain restant et les œufs; remplir et ramasser prennent chacun un appui.
- CA-25: une prise nouvelle déclenche la présentation (pose, jingle, texte) et s'inscrit au carnet des deux joueurs; une prise connue ne bloque pas plus de 1,5 s.

**Habitants et dialogues**

- CA-26: tout dialogue s'affiche dans le bandeau bas avec portrait, lettre par lettre, trois lignes au plus par page, avec le babil de l'habitant.
- CA-27: après un événement du registre de souvenirs, l'habitant concerné dit sa réplique de souvenir à la conversation suivante, une seule fois.
- CA-28: sur 14 jours simulés, jamais plus d'une petite demande par jour dans le lieu.
- CA-29: un habitant arrivé par le train a un logis, une page au carnet et des répliques dès son premier jour.

**Narration**

- CA-30: un duo neuf termine le prologue en moins de 15 minutes sans lire d'autre aide que les bulles d'action.
- CA-31: chaque étape non marquée ⚑ d'une suite principale peut être franchie par un joueur seul; les étapes ⚑ respectent le plafond de leur lieu (2.1). Aubrune: seuls le dénouement de l'acte 3 et l'étape `depart` (un train, hors plafond) demandent les deux joueurs; Hautefonte: `conseil` et `classeur` (un seul dénouement) et `en-voiture-2` (un train, hors plafond) (CA-H07); Combe-Veilleuse: au plus 20 étapes ⚑ dans la suite principale, toute étape de perception d'un esprit comprise, jamais deux d'affilée sans une étape faisable seul entre elles. Le test compte les ⚑ par dénouement (2.1), trains à part. Un robot seul joue chaque étape non ⚑ de bout en bout; un robot à deux joue les ⚑.
- CA-32: une étape franchie par l'un est marquée chez l'autre dans la seconde, et la scène est relisible au carnet.
- CA-33: la touche G affiche pendant 3 secondes la flèche de quête, les besoins, la barre d'outils et le repère de l'autre joueur, puis plus rien.

**Sauvegarde et réseau**

- CA-34: quitter au milieu d'une journée puis reprendre rend l'état du dernier point de sauvegarde, sans objet ni euro dupliqué.
- CA-35: quand un joueur se déconnecte, l'horloge et les besoins de l'autre se figent; ils reprennent au retour.

**Narration, écriture et mémoire des prix (ajoutés à la 0.4)**

- CA-36: jusqu'au dénouement de l'acte 3, aucune scène d'Aubrune ne montre de train sans explication proposée par un habitant, et aucun fantôme ni esprit n'apparaît à Aubrune (relecture du script de l'histoire). Précision du 5 décembre (Q53): le mot « fantôme » reste permis à Aubrune tant qu'il désigne une rumeur ou une légende que l'histoire dément (la suite « Le fantôme du moulin », titre et identifiants compris); est interdit un fantôme ou un esprit qui apparaît pour de vrai, sans explication, avant la fin de l'acte 3.
- CA-37: l'éditeur propose femme ou homme; les deux choix donnent accès aux mêmes pièces du catalogue; l'outil de validation ne trouve aucune balise d'accord incomplète ni aucun accord au joueur hors balise; un parcours de l'acte 1 joué en femme puis en homme n'affiche aucun accord fautif.
- CA-38: le carnet affiche, pour un objet déjà proposé à deux commerçants, les deux prix vus; un commerçant jamais visité montre un point d'interrogation.
- CA-39: une décision à deux (4.10) proposée par un joueur seul s'affiche au carnet de l'autre, où qu'il soit; elle ne se tranche que lorsque les deux choix sont du même côté, n'a pas d'option par défaut et ne bloque aucune autre étape (test réseau court).
- CA-40: `economie_aubrune.py --avec-cueillette` relancé, ordre conseillé, donne la troisième pièce aux jours 25, 20 et 19 et l'étage aux jours 41, 32 et 30 (tranquille, médian, appliqué); questions 71 et 78 du client (test `tests/criteres/ca-40-maison-avec-cueillette.test.ts`).

**Sauvegarde et réseau**

**Hautefonte** (D37, A16; à rendre testables par qa-testeur; chiffres de départ de 6.5, à recaler après le F9)

- CA-H01: toute rame de tram suit la grille de HF/03 section 3; la rame de 21 h 12 n'existe pas; aucune étape ne cite un jour de semaine (test de données).
- CA-H02: chacun des trois alibis de l'étape 24, `alibis` (HF/05), se confronte à la grille du tram et aux temps de marche du plan (trajets du graphe de `plan/dessiner_plan.py`, `plan.md` section 6) sans autre information: départ du siège, marche jusqu'à l'arrêt, rame, marche jusque chez soi; deux alibis citent la rame de 21 h 12, qui n'existe pas, et celui de Valcourt tient (test de données).
- CA-H03: aux Rapprochements, aucun document ne s'affiche chez les deux joueurs à la fois; à deux, une validation exige une sélection de chacun, et le second nomme la relation (test réseau court). Seul (l'autre est ailleurs), le joueur passe d'un pupitre à l'autre par le couloir en 20 secondes de jeu (HF/02), fait les deux sélections et nomme la relation; la manche se franchit (robot seul).
- CA-H04: aucune étape ne se déclenche dans un lieu fermé; le carnet affiche l'heure d'ouverture. Pour chaque rendez-vous à heure fixe de la suite principale, le carnet affiche « partir avant HH h MM », et un robot qui part du lieu de l'étape précédente à cette heure, à pied et en tram, arrive à l'heure (test de données sur le graphe du plan et la grille du tram).
- CA-H05: après minuit, un joueur aux Hauteurs ou aux Arcades atteint un lit de dépannage et se réveille sans pénalité (robot).
- CA-H06: toute fiche d'objet a un champ `origine` non vide; aucun objet n'est payé au joueur, prix final avec besoin du jour et Beau parleur compris, plus de 1,5 fois son meilleur rachat parmi ses lieux d'origine; aucun objet vendu ne se rachète plus cher nulle part; chaque commerce de Hautefonte a un plafond par jour et une part « autres lieux » au plus égale à 1,5 fois le plafond du commerce comparable d'Aubrune (test de données sur tous les commerces de la ligne, besoin du jour et Beau parleur actifs). La simulation de H0 montre que la boucle « produire à Aubrune, vendre en ville » rapporte moins par heure réelle de jour que le revenu cible de Hautefonte, pour les trois profils (4.6, règle 5).
- CA-H07: seules les étapes ⚑ de Hautefonte (`conseil` et `classeur`, un dénouement) et le train `en-voiture-2` demandent les deux joueurs; un robot seul joue toutes les autres de bout en bout, décisions à deux comprises par leur règle solo (4.10).
- CA-H08: au zoom par défaut, captures à chaque heure pleine de 7 h à 20 h: au moins 8 passants à l'écran sur les places de la Gare et des Arcades; place de la Gare, au moins 18 à 8 h et à 18 h (pointes de C3); place des Arcades, au moins 12 à 12 h; hors des places, au moins 3 dans une rue de la Gare, des Quais et des Arcades, au moins 2 aux Hauteurs; jamais deux passants identiques à l'écran; place de la Gare, au moins 3 véhicules en mouvement dans le champ par minute réelle de 7 h à 19 h, compté sur 5 minutes réelles (capture automatique, calques `foule` et un compteur de véhicules).
- CA-H09: 30 images par seconde sur le PC place de la Gare à midi et de nuit (relevé F9; à tester chez le client).
- CA-H10: aucune réplique de Hautefonte ne dit qu'Émile est vivant, et « Combe-Veilleuse » n'apparaît en clair qu'à partir de l'étape `bureau-512` (test de texte).
- CA-H11: la simulation d'économie de Hautefonte, refaite sur le modèle réparé d'Aubrune (`simulation-economie-hautefonte.py`, partie « Réconciliation » relancée), donne au duo médian 1,2 à 1,5 fois le revenu d'Aubrune en euros par heure réelle de jour joué (aujourd'hui 296 à 371 € pour une référence de 247 €), et des puits désirables de la ville dont la somme tombe dans la fourchette « somme à absorber » de 4.6, calculée avec l'épargne à l'arrivée et le reste de la maison d'Aubrune sortis du même script.
- CA-H12: sur les captures de 6.5, les signaux 3 à 5 tiennent: dans les quartiers Gare et Arcades, aucun immeuble côté nord ou est d'une rue sous 5 niveaux (17 m de corniche), aucun côté sud ou ouest au-dessus de 4 niveaux, hors Halles et Puces (contrôle du plan en données et capture), au moins 25 sources de lumière visibles à 22 h aux Arcades dont 4 enseignes, aucune enseigne allumée d'un commerce fermé, aucun silence d'ambiance entre 6 h et 23 h (captures de l'Atelier, enregistrement).
- CA-H13: protocole: 5 captures de l'Atelier à la caméra du jeu (1536 x 864, 18 m), en niveaux de gris, place de la Gare à 12 h 15 aux lacets 45 et 225 et place des Arcades à 12 h 15 aux lacets 45, 135 et 315, les deux joueurs placés au hasard dans la foule; un testeur du studio qui n'a jamais vu ces captures, sur un écran de 1536 x 864 points; chaque capture s'affiche seule et le testeur clique sur chaque joueur; réussite si les deux clics sont justes en moins de 2 s, chronométrés par la page de test; exigé: 5 sur 5, temps et réponses collés au rapport de recette. Anneaux distincts en simulation de deutéranopie et de protanopie (revue visuelle). Rue vue en travers (rue de la Lampisterie ou rue témoin, 18 m, lacets 0, 45, 90 et 135, occultation retenue): les deux joueurs restent visibles et au moins 80 % de la surface de la rue (chaussée et trottoirs) est lue sans volume opaque devant elle (calque de l'Atelier; cible de départ).
- CA-H14: anonymat (signal 6): sur 100 répliques de passants tirées au hasard (graine fixe), entre 30 et 40 % ignorent le joueur (« Pardon, je suis pressé »), et aucun passant ne s'arrête pour répondre; un habitant écrit s'arrête toujours (test de données).
- CA-H15: échelle par le temps (signal 7): sur le graphe à pied du plan, le plus court trajet entre deux quartiers voisins dure plus de 3 minutes réelles à la marche (aujourd'hui 3 min 22 s par le halage et 3 min 09 s par les Escaliers), et aucun passage à pied ne relie Gare et Arcades, Quais et Arcades, Quais et Hauteurs, Gare et Hauteurs (`python3 -I plan/dessiner_plan.py`, puis le même contrôle sur les données du lieu).
- CA-H16: vue d'arrivée (signal 8): le premier matin, l'autorail arrive à 6 h 30; dans les 30 premières secondes de la scène, la rumeur monte, la rame de banlieue de 6 h 31 entre sur la voie 9, la vue s'ouvre sur le hall (à 28 m de large si la largeur de vue des scènes est retenue, 14.2) et le carillon sonne la demie, dans cet ordre et aux temps de HF/10 section 2 à 2 s près; à la sortie sur la place, le tram de 7 h 00 est parti (enregistrement de la scène, journal des événements).

**Combe-Veilleuse** (D37, A16; chiffres de départ de 6.6, à mesurer)

- CA-C01: un esprit n'est jamais visible de jour ni hors de la flaque de la Veilleuse, n'apparaît jamais à moins de 1,5 m d'un joueur et ne se déplace jamais vers un joueur; aucune scène ne montre une mort ni un symbole de mort (test de données sur les déplacements, relecture du script).
- CA-C02: une ligne `chuchoté` ne s'affiche que chez le porteur du Cornet, une ligne `mime` que chez le porteur de la Veilleuse, une ligne `parole` chez les deux (test réseau).
- CA-C03: l'échange de la Veilleuse et du Cornet se fait face à face à moins de 2 m, d'un appui de chacun à moins de 3 s d'écart; au-delà de 30 m entre les deux porteurs, aucun esprit n'est perçu.
- CA-C04: la nuit, aucun son ponctuel ne dépasse l'ambiance du lieu de plus de 6 dB; aucune entité ne se dirige vers un joueur, à aucune vitesse (CA-C01) (mesure du mixage, test de données).
- CA-C05: sur les captures de nuit, la cible d'action et les deux joueurs restent lisibles (CA-15); la luminance moyenne de nuit ne descend pas sous L* 20, plancher du décor de P3 (« jamais de noir pur », 6.6), que le directeur artistique peut relever à la fiche d'ouverture (C0) sans le baisser; de jour, elle reste entre 35 et 45 L* (cibles de départ, CV/10 5.1).
- CA-C06: un voyage par l'autorail arrive à 6 h 30; un voyage de jour dure 2 h (4 h depuis Hautefonte).
- CA-C07: un robot à deux joue la suite principale de bout en bout, sans boucle (fenêtre de Théophile, venue de Jacqueline: CV/rel).
- CA-C08: l'armoire de dépannage T4 réassortit chaque matin tout consommable de l'histoire jusqu'à 3 exemplaires.
- CA-C09: chaque vivant arrive par le fait d'étape écrit à sa fiche, jamais avant.
- CA-C10: 30 images par seconde sur le PC avec les 24 veilleuses allumées et pendant la scène d'arrivée des invités; surface cumulée des flaques de lumière sous 20 % de l'écran (relevé F9; à tester chez le client).
- CA-C11: hors scène et hors geste, sonie momentanée sous -18 LUFS, aucune attaque de moins de 30 ms au-dessus de -24 LUFS, au plus un son isolé par 20 s en moyenne sur 5 minutes enregistrées (script de mesure du sound-designer).
- CA-C12: sur une capture de chaque étage avant Éveil, au moins 4 signes d'abandon dont un toit crevé; en niveaux de gris, aucune matière de décor au-dessus de L* 66, et joueurs, lanternes et objets interactifs détachés d'au moins 20 points de L* (planche de l'Atelier, revue visuelle).
- CA-C13: aucun événement inexpliqué à moins de 8 m d'un joueur ni hors du champ, chacun expliqué avant la fin de l'acte 3; depuis 20 points tirés au hasard sur la pente, au moins une ancre chaude dans le champ ou à moins de 25 m (test court, script de l'Atelier).
- CA-C14: aucune image ne change plus de 30 % de l'écran en moins de 0,5 s hors fondu de scène (relecture des scènes, enregistrement).

## 13. Jalons

Un seul découpage: celui de `technique.md` (section 5.1). Le contenu de ce cahier y est rangé ci-dessous. Dates à fixer par le manager.

| Jalon | Ce qu'on joue à deux (technique) | Contenu de ce cahier rangé dedans | Date visée | Validé le |
|---|---|---|---|---|
| **J1 Socle** | deux lieux de test en formes simples reliés par un train factice; caméra libre; action à une touche sur trois objets types; trois jauges avec leurs effets; barre et premier sac; un dialogue à choix dans la fenêtre lettre par lettre; un personnage modulaire chez chaque joueur | prise en main (sections 4.12 et 5), paliers des besoins (4.4), barre de 5 et besace (4.5), règle du voyage à deux (4.1); données de test: un habitant (Firmin), le dialogue de la lettre d'embauche avec un choix et une variante d'accord (1.5), manger, se débarbouiller, s'allonger | | |
| **J2 Vivre** | jour de 30 minutes et nuit jouable, dormir, outils qui s'usent et se réparent, commerces par commerçant, potager, mode déco, sac en 3D, habitants à planning avec cœurs, une première suite de quêtes de 5 étapes, éditeur de personnage | horloge complète (4.3), outils (4.5), économie en euros et mémoire des prix (4.6), potager, amitié et souvenirs (4.9), éditeur avec le choix femme ou homme; la suite de 5 étapes est l'acte 1 d'Aubrune, « Logement fourni », précédé du prologue du train, avec les 10 habitants du départ | | |
| **J3 Aubrune** (Alpha du premier lieu) | carte et art d'Aubrune, sa suite principale, pêche et cuisine en mini-jeux, basse-cour, collections au carnet, maison à restaurer, musique par heure et météo | actes 2 et 3 et leurs scènes à deux, train du samedi et arrivées d'habitants (21 à la fin, 4.9), photo, fouilles, insectes, repas spéciaux, confidences, maison jusqu'à l'étage, les six suites secondaires, les quatre fêtes, les petites activités, les collections d'Aubrune; retrait de l'ancien jeu | | |
| **J4 Métropole** | deuxième lieu réel, appartement, activités de ville, commerce en déclin | Hautefonte (6.5), découpé en jalons H0 à H 1.0 (13.1) | | |
| **J5 Village fantôme** | troisième lieu | Combe-Veilleuse (6.6), découpé en jalons C0 à C 1.0 (13.2) | | |

À placer par le manager: la Bêta et la 1.0 d'Aubrune (assets et son définitifs, recette sur les deux machines), entre J3 et J4. Si J3 est trop chargé, les suites secondaires et les fêtes peuvent glisser dans cette Bêta sans toucher à l'histoire principale.

Préalable commun aux deux chapitres: le cahier 0.5 relu par un relecteur indépendant, la Bêta d'Aubrune, un relevé F9 sur le PC. Ordre (arbitrage du manager, `decisions-cahier-0.5.md` section 11): Hautefonte d'abord (plan vu du dessus, prototype jouable à deux, rue témoin mesurée sur le PC); la réécriture et la relecture d'originalité de Combe-Veilleuse pendant que Hautefonte avance; le prototype de Combe-Veilleuse dès que Hautefonte est en Alpha. Chaque jalon est présenté au client; le prototype vient toujours avant l'art et le contenu.

### 13.1 Hautefonte

| Jalon | Ce qu'on joue à deux | Contenu | Sortie |
|---|---|---|---|
| **H0 Papier** | rien | fiche d'ouverture remplie (6.0); plan vu du dessus des quatre zones et du tram, à l'échelle (fait le 2026-12-05, `hautefonte/plan/`, à relire et à montrer); simulation d'économie refaite dans l'unité de 4.13, avec les plafonds par commerce, leur part « autres lieux » et la preuve qu'aucune boucle entre lieux ne domine (4.6); budget de foule et de lumières validé par l'architecte et le tech-artist d'après le F9; section sonore de Hautefonte | plan montré au client |
| **H1 Prototype** | la gare, son parvis (la place de la Gare), une rue (le coin témoin: 60 m d'une rue des Arcades, HF/10 section 6), un commerce et une étape d'histoire, en formes simples, avec la foule à la densité cible | ressenti de métropole sur captures (6.5, CA-H08, CA-H12, CA-H13), rue témoin mesurée sur le PC (CA-H09), où la coupe pochée est montrée au client à côté du fondu (6.5, ADR 0027) | on valide le plaisir à deux et le ressenti de métropole |
| **H1 bis Prototype des mécaniques** | quartiers Gare et Arcades en formes simples, la Ceinture | actes 1 et 2 (visas, vol, alibis); Rapprochements, correspondances, Midi pile; appartement nu | on valide les mécaniques à deux |
| **H2 Alpha** | les quatre zones, la Rapide | actes 3 à 5 (`nuit-9bis`, conseil, classeur, bureau 512); la Vitrine; 3 suites (Bazar Pivoine, Aubier, feuilleton); économie et prix; 20 habitants complets; une fête | toutes les fonctions de la version 1, assets provisoires |
| **H3 Bêta** | tout | art et son définitifs; quatre fêtes; les 3 autres suites; 45 meubles; raccords dans Aubrune s'ils sont accordés (A22) | aucun bug bloquant |
| **H 1.0** | recette sur les deux machines | | publication |

### 13.2 Combe-Veilleuse

| Jalon | Ce qu'on joue à deux | Contenu | Sortie |
|---|---|---|---|
| **C0 Papier** | rien | relecture d'originalité (D51); dossier remis aux décisions de ce cahier, chaque écart avec son propriétaire: étapes ⚑ au plafond et scènes de perception comptées (2.1; game-designer), « houuu » du Cornet (sound-designer), squelette en carton et ruines de décor qui manquent au plan (directeur-artistique, level-designer), chuchotement « qui vous suit » (game-designer), ambiance de nuit de la bible (directeur-artistique) (CV/10 section 6); suites de la version 1 arrêtées (6.6); fiche d'ouverture; plan des six étages; planche d'ambiance « Combe, trois heures » (même rue, jour, crépuscule, nuit); section sonore de Combe-Veilleuse | plan et planche montrés au client |
| **C1 Prototype** | le Terminus et la Grand-Rue en formes simples, de jour et de nuit | la Veilleuse et le Cornet, les canaux de ligne, une Veillée d'interprète, les veilleuses de la Grand-Rue; nuit lugubre et brume au budget (CA-C04, CA-C05, CA-C11, CA-C12, F9) | on valide le plaisir à deux et le ton lugubre sans peur |
| **C2 Alpha** | les six étages | actes 1 à 5, les suites de la version 1, le village qui se rallume, le wagon puis la maison, la frise du jour | toutes les fonctions de la version 1 |
| **C3 Bêta** | tout | art et son; quatre fêtes; Grande Veillée à 8 invités (17 si le F9 le permet); les 2 dernières suites; raccords s'ils sont accordés | aucun bug bloquant |
| **C 1.0** | recette | | publication |

Les briques réseau des canaux de ligne peuvent être prototypées par le dev réseau avant C1, sans contenu.

## 14. Questions ouvertes et décisions

Contradictions repérées dans les réponses (C), questions (Q) et décisions ajoutées par le client (D). Source des décisions: les deux dernières sections de `reponses-client-2026-11-10.md`.

### 14.1 Décidé

Les décisions D23 à D51 sont celles du manager, qui a reçu du client le 2026-12-05 la validation des chapitres 2 et 3 (« une fois que tu valides bien le chapitre deux et trois du jeu tu peux direct les commencer »); chacune applique une fiche d'arbitrage de `decisions-cahier-0.5.md` (colonne « Question », entre parenthèses), selon sa section 11. Le client peut rouvrir chacune.

| # | Question | Recommandation de la 0.1 | Décision du client | Date |
|---|---|---|---|---|
| C1 | R23 demande trois jauges, R60 presque rien à l'écran | visibles au changement de palier, sous 20 et sur une touche | oui, avec un réglage « toujours visibles »; la touche est G | 2026-11-10 |
| C2 | Si un seul joueur dort ? | deux au lit pour sauter la nuit, sieste libre pour un seul | oui | 2026-11-10 |
| C3 | Foule en métropole contre « aucun habitant vu deux fois » | passants composés depuis le catalogue, 20 habitants écrits par lieu | oui | 2026-11-10 |
| C5 | La beauté avant la fluidité, face au PC de référence | plancher de 30 images par seconde sur le PC | oui | 2026-11-10 |
| C7 | « Page blanche » et habitants de la 0.13 | les reprendre, réécrits | gardés, avec une refonte de l'apparence et de l'écriture | 2026-11-10 |
| Q1 | Nom de la monnaie | sou | **l'euro** (la recommandation n'est pas retenue; prix revus en 4.6) | 2026-11-10 |
| Q2 | Surnaturel dès Aubrune | l'assumer | oui, mais **très doux** dès Aubrune (arc et actes revus en 6.1 et 6.3) | 2026-11-10 |
| Q4 | Durée d'une saison | 14 jours | 14 jours | 2026-11-10 |
| D1 | Âge des personnages jouables | (non posée) | deux adultes | 2026-11-10 |
| D2 | Genre des personnages jouables | (non posée) | **choix femme ou homme dans l'éditeur** (correction du soir, qui remplace « aucun choix de genre »): il règle les accords et propose une silhouette et des pièces de départ; toutes les pièces restent portables par tous (1.5). Lecture du manager, à confirmer par le client | 2026-11-10 |
| D3 | Barre d'outils | (interface) | repliée après 3 secondes, réglage pour la garder | 2026-11-10 |
| D4 | Coup d'œil | (interface) | touche G: quête, besoins, autre joueur; plus de touche Alt | 2026-11-10 |
| D5 | Mémoire des prix par commerçant | (manager) | oui (4.6) | 2026-11-10 |
| D6 | Direction artistique | (bible 0.1) | fil « maquette de train miniature », visages à pièces de rechange (le matin); **remplacé le même après-midi par D11** | 2026-11-10 |
| D7 | Fabrication des personnages | (essai 2) | corps, visages et vêtements par les scripts du studio; Meshy pour chapeaux, sacs, accessoires et coiffures élaborées, puis meubles, bâtiments et paysage, sur preuve | 2026-11-10 |
| D8 | Ancien et nouveau jeu | (technique) | deux jeux dans Duo pendant la refonte, nouveau paquet et nouvel identifiant, puis retrait de l'ancien | 2026-11-10 |
| D9 | Carte d'Aubrune | (technique) | reprise et retouchée | 2026-11-10 |
| D10 | Parties d'essai | (technique) | remises à zéro à chaque étape tant que le jeu n'est pas complet | 2026-11-10 |
| D11 | Direction graphique définitive | (bible 0.2) | style « encré », bande dessinée vue de haut; caméra à 50 degrés de plongée, libre de tourner et de zoomer; personnages d'environ 7 têtes, mains et pieds grossis; Aubrune chaude et claire, ambiance sombre réservée au village hanté | 2026-11-10 (après-midi) |
| D12 | Actes 2 et 3 d'Aubrune: sept propositions de l'auteur | (écriture) | « vingt âmes » et non « douze foyers »; premier train « le lendemain » et non « le samedi »; confidences d'Honorine après un service rendu; Firmin a tenu le registre six semaines; scène de la dalle des Lacombe gardée; départ pour Hautefonte quand on veut après la Veillée; sac de toile offert en fin d'acte 2 et sac à dos en fin d'acte 3 | 2026-11-10 |
| D13 | Nour et Inès (q30) | en réserve | retirés d'Aubrune, gardés en réserve pour un autre lieu | 2026-11-11 |
| D14 | Petites activités d'Aubrune (q31) | draisine et quilles | ricochets et balles de foin retirés du contrat | 2026-11-11 |
| D15 | Musique (q32) | musique jouée sans désaccord | **contre la recommandation**: l'instrument se désaccorde et s'accorde chez Armand, diapason compris (4.5); fait | 2026-11-11 |
| D16 | Cinq retraits et deux points à acter (q33) | oui à tout | retirés: Armand acheteur, fossile en morceaux, pellicule et appareils améliorés, meule gratuite, repas spécial avec un habitant; actés: sacs offerts, coffre commun depuis le carnet | 2026-11-11 |
| D17 | Durées de la maison (q55) | garder les durées du 11 novembre | **garder le jeu tel qu'il est et mettre le cahier à jour**: cuisine jour 6, salle d'eau jour 8 (9 en jouant tranquillement), chambre jour 13, troisième pièce jour 21, étage jour 34 (jusqu'au jour 42 en jouant tranquillement); prix inchangés (4.6). Jours des cinq pièces remplacés par ceux de 4.6 avec la cueillette (D56, question 71) | 2026-12-05 |
| D18 | Réparer un outil (q51, Q12) | meule seule, ou pierre qui affûte | **garder la meule seule et retirer la pierre de la vente**: on répare à la meule de la forge pour 2 € (4.5) | 2026-12-05 |
| D19 | Signe de l'odeur (q52, Q13) | texte seul, ou texte et dessin | **oui**: un petit signe « pff » dessiné au-dessus de la tête de l'habitant qui fait la remarque à un joueur qui sent mauvais (4.4, 9) | 2026-12-05 |
| D20 | Mot « fantôme » à Aubrune (q53) | renommer la suite du moulin, ou préciser le critère | **le mot reste** tant que ce sont des rumeurs démenties et qu'aucun fantôme n'apparaît avant la fin de l'acte 3 (CA-36) | 2026-12-05 |
| D21 | Achat de la cuisine (q54) | cuisine offerte par l'histoire, ou passage obligé payant | **l'achat de la cuisine (150 €) reste un passage obligé de l'acte 3**, exception écrite à « rien ne s'achète » (4.6, CA-21) | 2026-12-05 |
| D22 | Roue du moulin (q50) | arbre de roue visible dans le moulin | **la roue reste lisible du dehors seulement**; dedans, le mécanisme se montre par les meules et les engrenages déjà posés; ni le cahier ni la bible ne promettaient l'arbre de roue dedans (7) | 2026-12-05 |
| D23 | Esprits à Combe-Veilleuse (A01) | option 1, garder les esprits visibles la nuit (cahier validé); options 2 et 3: aucun fantôme | **les esprits restent**, visibles la nuit à la Veilleuse; D20 ne vise qu'Aubrune; « village fantôme » dans ses deux sens; triste et tendre, jamais effrayant; le client peut revenir dessus avant la production de Combe-Veilleuse (6.6) | manager par délégation du client, 2026-12-05 |
| D24 | Combe-Veilleuse « lugubre » (A02) | lugubre par l'abandon (brume, vide, silence), jamais par la peur | adopté: le lugubre est le point de départ et recule à mesure que le village se rallume; interdits écrits (6.6, 8, CA-C04, CA-C05) | manager par délégation du client, 2026-12-05 |
| D25 | Une métropole qui se ressent (A03) | contrat de huit signaux mesurables | adopté: huit signaux avec leurs chiffres de départ, à recaler après le F9 (6.5, CA-H08, CA-H09, CA-H12, CA-H13) | manager par délégation du client, 2026-12-05 |
| D26 | Règle « à deux » (ferme C6) (A04) | règle générale des étapes ⚑ avec « Plus tard » et un plafond par lieu | adopté (2.1, CA-31) | manager par délégation du client, 2026-12-05 |
| D27 | Liaisons entre les lieux (A05) | un tableau unique | adopté: tableau 4.1 bis, arrivée de l'autorail à 6 h 30 partout, aucun voyage instantané | manager par délégation du client, 2026-12-05 |
| D28 | Prix entre les lieux (A07) | rachat hors du lieu d'origine plafonné à 1,5 fois | adopté, avec la règle anti-boucle d'Aubrune étendue à la ligne (4.6, 4.13, CA-H06) | manager par délégation du client, 2026-12-05 |
| D29 | Revenus et puits de Hautefonte (A08) | Hautefonte paie 1,2 à 1,5 fois Aubrune par minute, ses puits absorbent l'épargne | adopté comme cibles de départ, à vérifier par la simulation refaite (4.6, CA-H11); unité précisée en 0.5.1: euros par heure réelle de jour joué (4.13) | manager par délégation du client, 2026-12-05 |
| D30 | Réparation, outils fins, secours de faim (A09) | une règle par lieu | adopté (4.5, 4.11) | manager par délégation du client, 2026-12-05 |
| D31 | Cumul des bonus (A10) | formule multiplicative plafonnée | adopté (4.13); l'exception du savon est retirée par D52 | manager par délégation du client, 2026-12-05 |
| D32 | Habitants par lieu (A11) | 20 habitants complets plus des figures | adopté; C3 tenu (4.9) | manager par délégation du client, 2026-12-05 |
| D33 | Suites secondaires par lieu (A12) | 6 par lieu, plage de 6 à 8 | adopté: version 1 de Hautefonte à 3 suites, de Combe-Veilleuse à 6 sur 8 (4.10, 6.5, 6.6, 11) | manager par délégation du client, 2026-12-05 |
| D34 | Bureau 512 (A13) | pièce de mémoire décorable | adopté, exception écrite à 4.2 | manager par délégation du client, 2026-12-05 |
| D35 | Fêtes (A14) | un jour fixe par lieu, jamais deux lieux le même jour | adopté: Aubrune le jour 13, Hautefonte le dimanche 14, Combe-Veilleuse le dimanche 7 (4.7) | manager par délégation du client, 2026-12-05 |
| D36 | Ouverture d'un lieu (A15) | fiche d'ouverture avant toute production | adopté (6.0) | manager par délégation du client, 2026-12-05 |
| D37 | Critères par lieu (A16) | blocs CA-H et CA-C; corriger CA-08, CA-16, CA-31 | adopté (12) | manager par délégation du client, 2026-12-05 |
| D38 | Durée visée (ferme Q9) (A17) | 15 h au moins, mesurées au prototype | adopté: 15 h au moins par lieu, sans plafond; rien n'est coupé ni allongé avant la mesure en séance | manager par délégation du client, 2026-12-05 |
| D39 | Émile vivant (ferme Q3) (A18) | vivant | adopté; Hautefonte ne le dit jamais (CA-H10) | manager par délégation du client, 2026-12-05 |
| D40 | Noms des lieux (ferme Q5) (A19) | garder Hautefonte et Combe-Veilleuse | adopté; aucune commune de ces noms trouvée; contrôle de marque et de titres de jeux à faire avant toute image publique | manager par délégation du client, 2026-12-05 |
| D41 | Bandeau qui suit le canal (CV/09 E17) (A20) | oui | adopté (2.2, CA-C02) | manager par délégation du client, 2026-12-05 |
| D42 | Aide sur une fenêtre partagée (CV/09 E18) (A21) | le cran le plus généreux des deux | adopté (2.4, 4.13) | manager par délégation du client, 2026-12-05 |
| D43 | Budget de rendu des deux lieux (A23) | un lieu, une grille de 512 m (ADR 0022) | adopté; budgets par vue en pixels d'après le F9 (4.12, 10) | manager par délégation du client, 2026-12-05 |
| D44 | Mécaniques de Hautefonte (A24) | Rapprochements, correspondances, Midi pile, puis la Vitrine; Poste et Tournée hors de la version 1 | adopté (4.7, 6.5, 11) | manager par délégation du client, 2026-12-05 |
| D45 | Retardataires de Combe-Veilleuse (A25) | quatre arcs de trois, en figures, hors de la version 1 | adopté (6.6, 11) | manager par délégation du client, 2026-12-05 |
| D46 | Invités de la Grande Veillée (A26) | 8 en version 1, 17 si le F9 le permet | adopté (6.6, CA-C10) | manager par délégation du client, 2026-12-05 |
| D47 | Décisions d'écriture des deux dossiers (A27) | les valider en bloc | adopté: Hautefonte P1, P5 à P9, P11 à P15, H6 à H9, H13 à H16; Combe-Veilleuse E1, E3 à E11, E14, E15, (d) et (e), Lucie, Célestin, Barthélemy, les enfants, le titre de fin; raccords entre les deux dossiers (Alphonse Corbière, 416 lettres, « en montant », Hugo Roche, Clovis et Philomène). E3, E5 et E8 valent avec les esprits (D23); ce qui touche Aubrune attend A22 | manager par délégation du client, 2026-12-05 |
| D48 | Dormir hors du logement (Hautefonte) (A28) | lit de dépannage sans pénalité | adopté (4.3, 4.4, 4.11) | manager par délégation du client, 2026-12-05 |
| D49 | Saut de voyage (A29) | la scène raccourcit, l'heure d'arrivée ne change pas | adopté comme règle générale (4.1 bis, 4.3) | manager par délégation du client, 2026-12-05 |
| D50 | Huitième collection de Combe-Veilleuse (CV/09 E13) (A30) | la fondre dans les photos | adopté (4.8) | manager par délégation du client, 2026-12-05 |
| D51 | Originalité de Combe-Veilleuse (A31) | relecture d'originalité avant le prototype | adopté: relecture obligatoire avant tout prototype; la Veilleuse, le Cornet et le village qui se rallume portent la boucle (14.2, signalements) | manager par délégation du client, 2026-12-05 |
| D52 | Savon parfumé (q60) | garder 30 % et écrire l'exception | **ramener le savon à 25 %**: Soigné à 1,25 avec le savon, plus aucune exception hors repas spécial (4.4, 4.13, CA-11) | client, 2026-12-05 |
| D53 | Échap (q59) | fermer le menu ouvert d'abord, la pause ensuite | **Échap appartient au jeu**: il ferme l'écran ouvert, sinon ouvre le menu du jeu, qui propose Pause et Quitter; changement dans Duo (ADR 0025, Duo 0.5) | client, 2026-12-05 |
| D54 | Suite « La salle d'eau » (q58) | garder l'achat de la pièce | **garder**: une suite facultative peut demander l'achat de sa propre pièce; avant la salle d'eau, on se lave à la pompe ou au baquet | client, 2026-12-05 |
| D55 | Horloge pendant une scène à deux (q70) | horloge et besoins figés sans exception | **trois exceptions** (« D'accord pour les trois exceptions »): train déjà en marche, 90 secondes sans essai, choix affiché chacun à son poste; rien ne se fige sans joueur dans la scène (4.3) | 2026-12-29 |
| D56 | Argent de la cueillette (q71) | relever les prix ou baisser les plafonds pour garder 21 et 34 | **« Le cahier suit le jeu (19 et 32) »**: troisième pièce au jour 20, étage au jour 32 pour un duo médian (4.6, CA-40; jour 20 et non 19 depuis la question 78 du 30 décembre 2026) | 2026-12-29 |

Recommandations de la 0.1 appliquées dans le jeu publié (La Petite Ligne 0.23.0) sans décision écrite du client; elles sortent des questions ouvertes à la 0.5 et restent réversibles si le client les rouvre:

| # | Question | Ce que le jeu applique |
|---|---|---|
| C4 | R28 n'a pas coché « fleurs à planter et à croiser », R56 collectionne les fleurs | cueillette seule (4.8) |
| Q6 | Le titre « La Petite Ligne » | gardé (`technique.md` garde aussi le nom affiché) |
| Q11 | Changer de genre en cours de partie | libre et gratuit, chez Solange (1.5) |

Closes à la 0.5: C6 (D26), Q3 (D39), Q5 (D40), Q9 (D38), Q8 remplacée par A06 ci-dessous; Q12 et Q13 sont décidées (D18, D19).

### 14.2 Encore ouvert

Ne restent que les trois points hors de la délégation du manager (ils engagent de l'argent réel ou changent ce qui est publié) et ce qui attend une mesure. Le cahier applique la recommandation en attendant, sauf mention.

| # | Question | Options | Recommandation | Décision du client | Date |
|---|---|---|---|---|---|
| A06 | Commande hebdomadaire dans les autres lieux (remplace Q8) | Aubrune seulement; un équivalent par lieu; une commande unique pour la ligne | un équivalent par lieu, jamais deux le même jour: Aubrune le samedi (livré), Hautefonte le lundi (commande du Service des haltes, 3 à 5 lignes livrées à Aubrune, reportées sans pénalité), Combe-Veilleuse aucune avant la Grande Veillée, puis l'Omnibus du samedi. À confirmer par le client: la livraison à Aubrune, l'Omnibus et les répliques du lundi de Firmin, Odette et Solange, qui changent l'horaire et des dialogues d'Aubrune publiée. **En attendant** (0.5.1): la commande du lundi se livre sur place, à Hautefonte, au Service des haltes du siège; aucun texte ni horaire d'Aubrune ne change; l'Omnibus n'existe pas dans le jeu | | |
| A22 | Raccords dans Aubrune publiée (répliques et dialogues que Hautefonte et Combe-Veilleuse ajoutent à des habitants livrés) | les accepter; les refuser | une annexe unique « raccords dans Aubrune », chaque raccord conditionné par un fait d'un autre lieu, jamais requis pour finir Aubrune, avec son test court, produite après la Bêta d'Aubrune; l'indice de la lettre « e » qui saute touche la lettre 3 déjà publiée: le faire si le client l'accepte, sinon Hautefonte prend un autre indice (le tampon, la signature « A. C. »). En attendant, aucun texte d'Aubrune ne change | | |
| A32 | Budget de crédits Meshy et Suno pour les deux lieux | le fixer maintenant; le fixer au jalon Alpha de chaque lieu | le chiffrer au jalon Alpha de chaque lieu (directeur artistique et sound-designer), d'après la fiche d'ouverture (6.0, point 10); aucun crédit dépensé pour ces lieux avant l'accord du client | | |
| Q7 | Besoin à 0: le blocage est-il assez doux ? | comme écrit; plus sévère; sans blocage | comme écrit, avec la soupe d'Odette en secours (et ses équivalents, 4.11); à juger en séance | | |
| Q10 | Les prix en euros: une pièce de maison à 150 € sonne-t-elle juste ? | échelle actuelle; monter les prix du logement et les revenus | l'échelle actuelle, à juger en jouant; les prix de Hautefonte suivent les cibles de 4.6 | | |
| M1 | Occultation des immeubles de ville (l'angle est clos: 50 degrés mesurés, ADR 0027; le 52 est la lumière de nuit, le 28 et le 35 servent au rendu de secours en aplats; caméra relevée écartée) | fondu actuel; coupe pochée | fondu gardé; coupe pochée montrée au client côte à côte avec le fondu sur la rue témoin (13.1, H1), avec les relevés F9; aucun chiffre d'Aubrune ne change | | |
| M2 | Chiffres de départ des contrats de ressenti (6.5, 6.6) et revenus cibles (4.6) | | cibles de départ, à recaler après le relevé F9, la rue témoin, la planche d'ambiance de Combe-Veilleuse et la simulation d'économie refaite; écart du plancher de passants aux Hauteurs fermé en 0.5.1 (2 aux Hauteurs, 3 ailleurs hors des places, CA-H08) | | |
| M3 | Durées réelles des chapitres 2 et 3 (D38) | | estimées: Hautefonte 9 h 14 et 7 h 45, soit 13 h 14 en version 1 et environ 17 h à la 1.0; Combe-Veilleuse 7 h 20 de suite principale, 12 h 55 en version 1 et 14 h 17 d'étapes pour tout le lieu. Les versions 1 sont sous les 15 heures de D38, qui valent pour la 1.0 du lieu; mesurées en séance du client au prototype, rien n'est coupé ni allongé avant | | |

Points à trancher entre membres, sans le client: le classement d'une séance quittée normalement (architecte-technique, 4.11); les automobiles et la largeur de vue des scènes (questions de `hautefonte/10-ressenti-metropole.md` section 7). Tranchés au plan de Hautefonte: le quai 9 bis (47 m) et la rame de banlieue (6 h 31); la coupe pochée passe par le client (M1). Réglés: l'étendue d'Aubrune (384 m sur 256 m), le signe de la remarque d'hygiène (« pff »), le découpage de Hautefonte (un lieu, quatre zones, D43).

Signalements au manager (création originale): le babil est un procédé de genre, rendu distinct par les timbres d'instruments; les confidences sont des indices et non une monnaie d'échange, pour ne pas reprendre un mécanisme d'une référence; le logement du troisième lieu est un wagon et non un établissement à remettre en état avec des clients de l'intrigue; l'arrivée se fait par une embauche et non par une panne ou un accident. Le motif du train des défunts est un thème de conte, mais un jeu récent de gestion douce où l'on accompagne des esprits existe: nous nous en écartons par l'enquête sur le village, l'absence de bateau et de constructions pour les esprits, et ce motif n'apparaît pas avant le troisième lieu. Depuis la 0.5 (D51, A31): la boucle « un billet par voyageur, obtenu en dénouant son affaire » et la cuisine pour des esprits restaient proches de ce jeu (relecture d'originalité du 2026-12-05, CV/12: le billet est devenu une fenêtre rallumée à deux à l'allumoir, plus aucun plat cuisiné n'est offert à un esprit, le village se rallume au lieu de reprendre ses couleurs); une relecture d'originalité par le manager est obligatoire avant tout prototype de Combe-Veilleuse, et la signature du lieu (la Veilleuse et le Cornet, perçus à deux; le village qui se rallume par ses quartiers; aucun bateau, aucune construction pour les esprits, aucune liste de demandes quotidiennes) doit porter la boucle. À Hautefonte, « Les affaires de l'inspectrice » et « Le feuilleton de minuit » sont des genres courants: leur originalité tient aux Rapprochements à deux écrans et à la radio à deux postes (HF/09 section 4).

## 15. Historique

| Date | Version | Changement | Demandé par |
|---|---|---|---|
| 2026-11-10 | 0.1 | première rédaction de la refonte, d'après les 75 réponses du client | client, via le manager |
| 2026-11-10 | 0.2 | décisions du client reportées (section 14): monnaie en euros et prix revus, simulation relancée; surnaturel très doux à Aubrune (arc, prologue et trois actes adoucis, aucun fantôme au premier lieu); habitants de la 0.13 gardés et refondus; joueurs adultes, choix femme ou homme et règle d'écriture des accords; mémoire des prix; contrôles accordés avec `interface.md` (barre repliée, touche G, zoom au clavier, sept onglets); gestes ramenés sous 1,5 seconde; sections 7 à 10 résumées avec renvois; jalons alignés sur `technique.md` | client, via le manager |
| 2026-11-11 | 0.3 | 4.12: vitesses du jeu livré (marche 1,5 m/s, course 3,2 m/s) et jauge d'endurance (55 s de course, recharge selon la posture, renforts par les plats) | client, via le manager (endurance); game-designer (mise en conformité) |
| 2026-11-11 | 0.3 | 6.3: le pot-au-feu de l'acte 3 se cuisine dans la cuisine de la maison du garde, que l'étape demande | client, via le manager |
| 2026-11-11 | 0.3 | 4.6: rythme de la maison accéléré (cuisine au jour 6, étage entre les jours 31 et 39), d'après `economie_aubrune.py` | client, via le manager |
| 2026-11-11 | 0.3 | 4.1: horaires livrés du train du samedi (10 h 04 à 14 h 40, après l'acte 2) et nouvel autorail de 5 h 12 chaque nuit après le premier départ; commande hebdomadaire signalée comme non branchée | game-designer (mise en conformité), choix ouvert en `ecriture-habitants.md` 7.1 |
| 2026-11-11 | 0.3 | 4.6: les commerçants d'Aubrune servent derrière leur comptoir (Basile et Margot dehors), ce qu'ils ont à dire passe avant la boutique | règle livrée par l'équipe, consignée par game-designer |
| 2026-11-11 | 0.3 | Aubrune: le pommier du verger ne donne des pommes qu'en automne (comme le plan); la pomme reste en rayon chez Odette toute l'année; revenu des tables d'économie inchangé, 2,10 € par jour de pommes en moins hors automne au plus | level-designer (recommandation), game-designer |
| 2026-12-05 | 0.4 | mise à jour des contradictions listées par l'audit du 11 novembre (section D) et par l'inventaire du 5 décembre (`audit-aubrune-2026-11-11.md`, `inventaire-fin-aubrune-2026-12-05.md`), sur preuve des données et des tests; aucune règle de jeu changée, une ligne par changement ci-dessous | game-designer (mise en conformité) |
| 2026-12-05 | 0.4 | en-tête: identifiant du paquet `la-petite-ligne-2`, version et date | game-designer |
| 2026-12-05 | 0.4 | 1 et 7 (audit D.1): direction artistique alignée sur la bible 0.2 (encré, 7 têtes, visages dessinés, 50 degrés, 6 000 triangles par personnage); D6 marqué remplacé, décision D11 ajoutée | client (10 novembre), game-designer |
| 2026-12-05 | 0.4 | 6.3 (audit D.2): « douze foyers » devient « vingt âmes » | client (10 novembre) |
| 2026-12-05 | 0.4 | 6.3 (audit D.3): premier train le lendemain de l'annonce, en matinée, et non « le samedi »; arrivée des Delmas, de Berthe et de Barnabé au deuxième train, annoncé la veille | client (10 novembre) |
| 2026-12-05 | 0.4 | 6.3 (audit D.4): départ pour Hautefonte quand on veut après la Veillée, ajouté à la fin de l'acte 3 | client (10 novembre) |
| 2026-12-05 | 0.4 | 4.5 et 6.3 (audit D.5, retrait C.5): sac de toile offert en fin d'acte 2 et encore en vente (35 €), sac à dos offert en fin d'acte 3 et non vendu | client (10 et 11 novembre, q33) |
| 2026-12-05 | 0.4 | 4.9 (audit D.6): confidences vérifiées à 2 et 4 cœurs pour chaque habitant (aucun changement de seuil), conditions d'étape précisées; 6.3: les révélations d'Honorine viennent d'un service rendu, sans condition de cœurs | client (10 novembre) |
| 2026-12-05 | 0.4 | 6.4 (audit D.7 et D.16): colonne « Débloque » des six suites secondaires réécrite d'après les récompenses des quêtes; la vraie cuisine ne dépend plus de la guerre de la soupe (elle s'achète 150 €) | game-designer, q28 |
| 2026-12-05 | 0.4 | 4.9, 6.2, 6.3, 11 (audit D.8, retrait C.1): 21 habitants écrits à Aubrune (dont Martial, Rosalie et le Contrôleur), Nour et Inès retirés et mis en réserve | client (11 novembre, q30) |
| 2026-12-05 | 0.4 | 4.6 (audit D.9, retrait C.2): tableau des rachats réécrit d'après les fiches de commerces (bûche 1,40 € chez Basile, plus de rachat de planches ni de pommes chez Odette, colonne de l'école supprimée, colonne de Margot ajoutée) | client (11 novembre, q33) |
| 2026-12-05 | 0.4 | 4.11 (audit D.10): moments de sauvegarde alignés sur le jeu (coucher, aube, arrivée en train, toutes les 5 minutes, pause, sortie), plancher de format à 1 | game-designer |
| 2026-12-05 | 0.4 | 4.3 (audit D.11): six temps dont l'orage, tirés à 6 h, 13 h, 18 h et 21 h | game-designer |
| 2026-12-05 | 0.4 | 4.11 (audit D.12): résultat de séance défini d'après `seance.ts` (progression de 0 à 1 et résumé de trois nombres); classement d'une séance quittée laissé à l'architecte | game-designer |
| 2026-12-05 | 0.4 | 4.12, 10 (audit D.13): Aubrune en 384 m sur 256 m par tuiles, budgets par vue, caméra mesurée (6 à 28 m, 18 m par défaut, 110 degrés par seconde) | client (10 novembre), game-designer |
| 2026-12-05 | 0.4 | 4.9, 9 (audit D.14): signe de l'odeur « pff » partout, écart fermé; question Q13 sur l'onomatopée dessinée | game-designer |
| 2026-12-05 | 0.4 | 14.1 (audit D.15): le choix de genre du cahier suit déjà la correction du 10 novembre au soir (D2); la note de correction en tête de la liste des décisions de `reponses-client-2026-11-10.md` est ajoutée depuis le 0.4.1 | game-designer |
| 2026-12-05 | 0.4 | 4.1: commande hebdomadaire du samedi marquée branchée; coffre commun depuis le carnet et non depuis des guichets (retrait C.6, CA-20 réécrit) | client (11 novembre, q33) |
| 2026-12-05 | 0.4 | 4.5 (retraits C.4 et C.7): plus de pellicule ni de rangs d'appareil photo, plus de meule gratuite (réparation à 2 € à la meule); question Q12 sur la pierre à aiguiser | client (11 novembre, q33) |
| 2026-12-05 | 0.4 | 4.7 (retraits C.3 et C.8): plus de fossile en morceaux, plus de photo posée en cadre, plus de ricochets ni de balles de foin | client (11 novembre, q31 et q33) |
| 2026-12-05 | 0.4 | 4.9 (retrait C.9): plus de repas spécial partagé avec un habitant | client (11 novembre, q33) |
| 2026-12-05 | 0.4 | 14.1: décisions D11 à D16 ajoutées (encré, actes 2 et 3, q30 à q33, dont l'accordage gardé contre la recommandation) | client, game-designer |
| 2026-12-05 | 0.4.1 | 4.6 et 4.9: le besoin du jour sur ardoise (sept commerces, `2e57f7ef`, `d5be9b38`) et le souvenir de tenue (huit habitants, `cf4ce70f`) sont construits, plus seulement prévus; 4.11: texte d'aide de `duo-game.json` corrigé (la partie ne repart plus de zéro, plancher de format à 1); note de correction du choix de genre ajoutée à `reponses-client-2026-11-10.md`; en-tête passé en 0.4.1 | game-designer (mise en conformité), preuves: `86d10722`, `50477848`, `54fc431d` |
| 2026-12-05 | 0.4.2 | 4.6: durées de la maison mises à jour (cuisine jour 6, salle d'eau jour 8 ou 9, chambre jour 13, troisième pièce jour 21, étage jour 34, jusqu'au 42), prix inchangés; économie-aubrune.md alignée | client (q55), game-designer |
| 2026-12-05 | 0.4.2 | 4.6: durées de la maison recalculées par `economie_aubrune.py` réparé, tranquille et médian comprises (salle d'eau 9, 8, 8; chambre 15, 13, 13; troisième pièce 25, 21, 21; étage 42, 34, 34); la salle d'eau est au jour 8 et non 11 pour le duo médian; prix et jeu inchangés | client (q55), game-designer |
| 2026-12-05 | 0.4.2 | 4.5, 14.2 (Q12): la pierre à aiguiser n'est plus vendue, la meule de la forge (2 €) reste le seul endroit où l'on répare | client (q51) |
| 2026-12-05 | 0.4.2 | 4.4, 9, 14.2 (Q13): petit signe « pff » dessiné au-dessus de la tête de l'habitant qui fait la remarque | client (q52) |
| 2026-12-05 | 0.4.2 | 1, 12 (CA-36): le mot « fantôme » reste à Aubrune pour des rumeurs démenties, aucun fantôme n'apparaît avant la fin de l'acte 3 | client (q53) |
| 2026-12-05 | 0.4.2 | 4.6, 12 (CA-21): exception écrite, l'achat de la cuisine (150 €) reste un passage obligé de l'acte 3 | client (q54) |
| 2026-12-05 | 0.4.2 | 7: la roue du moulin reste lisible du dehors seulement, pas d'arbre de roue dedans | client (q50) |
| 2026-12-05 | 0.5 | chapitres 2 et 3 validés par le manager par délégation du client, d'après l'arbitrage de `decisions-cahier-0.5.md` (section 11): décisions D23 à D51 en 14.1, une par arbitrage adopté; aucune règle ni aucun chiffre d'Aubrune publiés ne change | manager par délégation du client, 2026-12-05; game-designer |
| 2026-12-05 | 0.5 | En bref, 1: Hautefonte, métropole qui se ressent; Combe-Veilleuse, village fantôme lugubre (esprits visibles la nuit, D23; lugubre sans peur, D24); fiche d'ouverture et prototype d'abord | manager (D23 à D25) |
| 2026-12-05 | 0.5 | 2.1: règle générale « à deux » (étapes ⚑, « Plus tard », plafond par lieu), C6 fermée; 2.2: bandeau qui suit le canal; 2.4: fenêtre partagée au cran le plus généreux | manager (D26, D41, D42) |
| 2026-12-05 | 0.5 | 4.1 bis: tableau unique des liaisons (autorail arrivé à 6 h 30 partout, 4 h entre Hautefonte et Combe-Veilleuse, aucun voyage instantané); saut de voyage sans changer l'heure | manager (D27, D49) |
| 2026-12-05 | 0.5 | 4.2: bureau 512 en pièce de mémoire; 4.3, 4.4, 4.11: lit de dépannage, secours de faim et cas de lieu fermé par lieu; 4.5: usure des outils fins et réparation par lieu | manager (D30, D34, D48) |
| 2026-12-05 | 0.5 | 4.6: économie entre les lieux (rachat plafonné à 1,5 fois, anti-boucle étendue) et revenus cibles par lieu; 4.13 (nouvelle): formules de fenêtre, d'aide, d'amitié, de rachat et de revenu | manager (D28, D29, D31) |
| 2026-12-05 | 0.5 | 4.7: fêtes à jour fixe par lieu, activités de Hautefonte hors version 1 (Tournée, course, Poste); 4.8: aucun onglet de collection de plus; 4.9: habitants complets et figures; 4.10: 6 suites par lieu, de 6 à 8 | manager (D32, D33, D35, D44, D50) |
| 2026-12-05 | 0.5 | 4.12, 10: Hautefonte et Combe-Veilleuse en un seul lieu chacun, en tuiles (ADR 0022); le passage « 4 quartiers, chacun dans le budget d'un lieu chargé » est retiré | manager (D43) |
| 2026-12-05 | 0.5 | 6.0 (nouvelle): fiche d'ouverture d'un lieu; 6.5 et 6.6 réécrites en résumé des dossiers `hautefonte/` et `combe-veilleuse/`, qui font foi pour le détail, avec les contrats de ressenti (huit signaux de la métropole, critères du lugubre) | manager (D24, D25, D36), game-designer |
| 2026-12-05 | 0.5 | 6.1, 6.7, 7, 8, 11: ton de Combe-Veilleuse, difficulté, ressenti des lieux, intentions sonores des deux lieux, versions 1 des deux chapitres | manager (D24, D25, D33) |
| 2026-12-05 | 0.5 | 12: CA-01 étendu à l'autorail, CA-08 précisé (palier de 1 à 20 inclus), CA-11 (savon et formule), CA-13 étendu à Hautefonte, CA-16 (fichiers de la liste des gestes), CA-31 réécrit par lieu avec l'étape `depart`; blocs CA-H01 à CA-H13 et CA-C01 à CA-C14 | manager (D37) |
| 2026-12-05 | 0.5 | 13: jalons H0 à H 1.0 et C0 à C 1.0, prototype d'abord; 14.2: ne restent que A06, A22, A32 et ce qui attend une mesure; C4, Q6 et Q11 notées comme appliquées dans le jeu publié | manager (D36, D38), game-designer |
| 2026-12-05 | 0.5.1 | corrections de la relecture indépendante (`docs/revues-cgs/2026-12-05/cahier-0.5.md`: 2 bloquants, 9 importants, mineurs 12 à 20) et arbitrages du manager du même jour; aucune règle ni aucun chiffre d'Aubrune publiés ne change. En-tête: sources (plan de Hautefonte, relecture, ADR 0027, script de réconciliation); le plan prime sur HF/03, HF/05 et HF/08 pour distances, marche et horaires. 4.12: règle « Marche et horloge » (une minute de jeu = 3,1 m), caméra à 50 degrés mesurés, Aubrune 384 x 256 m de carte dont 208 utiles, grille de Hautefonte sans marge. 4.11: « partir avant » au carnet. 6.5: siège à 84 m du hall, arrivée à 6 h 30, rame de banlieue de 6 h 31, tram de 7 h 00, Corbière à 6 h 55 puis au siège vers 7 h 20, vol de 20 h 20 à 20 h 45, trois variantes de `plan.md` 11.3 acceptées; verticalité à 5 niveaux (17 m) côté nord et est, 3 à 4 côté sud et ouest; fondu gardé, coupe pochée à montrer au client (M1 réécrite, angle clos); commande du lundi livrée sur place à Hautefonte en attendant A06, Omnibus marqué proposé (4.1 bis) | manager (arbitrages du 2026-12-05), game-designer |
| 2026-12-05 | 0.5.1 | 4.6: une seule unité (euros par heure réelle de jour joué, duo, brut avant repas); référence d'Aubrune 124,37 € par journée (247 € par heure); ancien modèle marqué archive (gardé pour le test de CA-13); épargne réelle à l'arrivée d'après le script (707 à 1 139 € au jour 17 pour le duo médian, 1 278,80 € de maison encore dus à Aubrune) au lieu de 2 800 €; cibles de départ, à simuler: revenu 149 à 187 € par journée, puits 3 607 à 7 109 € (centrale 5 960 €); règle des 1,5 fois fermée (prix final, besoin du jour et Beau parleur compris; champ `origine`; plafonds par commerce et part « autres lieux » à la fiche d'ouverture; aucune boucle entre lieux ne domine); aucun prix fixé. Texte des sacs aligné sur le jeu publié (`rosalie-lettre.json`, `solange-sac-a-dos.json`, `mercerie-merigot.json`); « mêmes jours qu'en 0.1 » retiré. 4.4: Beau parleur plafonné, Mains sûres étendu aux outils fins. 4.13: formules du rachat et du revenu cible réécrites. 6.0: points 2, 3, 5 et 9 | manager (bloquant 2), game-designer |
| 2026-12-05 | 0.5.1 | 2.1 et 4.10: étape ⚑ et dénouement définis, trains hors plafond, perception d'un esprit toujours ⚑ à Combe-Veilleuse, règle solo des décisions à deux; 4.1 bis: règles de l'autorail unifiées (dépose toujours, ne prend personne hors service, passe sans arrêt à 5 h 12 à Combe jusqu'à l'acte 5); 6.5 et 6.6: durées de version 1 (13 h 14 et 12 h 55), 15 heures pour la 1.0 du lieu, six suites de Combe nommées; 12: CA-13, CA-31, CA-H02 à CA-H04, CA-H06 à CA-H08, CA-H11 à CA-H13, CA-C04 et CA-C05 réécrits, CA-39 et CA-H14 à CA-H16 ajoutés, CA-34 et CA-35 rangés dans l'ordre; 13: J3 à 21 habitants, H0, H1, C0 (écarts avec leur propriétaire); 14.2: A06, M1, M2, M3 | game-designer |
| 2026-12-05 | 0.5.2 | report hors du dossier de Combe-Veilleuse des décisions de la relecture d'originalité (CV/12, CV/01 à 11): la fenêtre rallumée à deux à l'allumoir remplace le billet des esprits, plus de plat cuisiné offert à un esprit, le village se rallume (lumières, volets, fumée, saturation de 35 % au plus) au lieu de reprendre ses couleurs, l'autorail de 5 h 12 reste au sol et disparaît au col, carte de 160 x 224 m, relief en étages à l'étude (ADR 0028); texte seulement, aucune règle de jeu nouvelle | manager par délégation du client; game-designer |
| 2026-12-28 | 0.5.2 | correction de cohérence décidée par le manager, constat C47 de l'audit d'Aubrune: section des lettres en retard, la dette de Marthe est de quatre francs vingt | manager |
| 2026-12-29 | 0.5.3 | 4.3, question 70 du suivi (horloge pendant une scène): « D'accord pour les trois exceptions » (train déjà en marche; 90 secondes sans essai; choix affiché, chacun à son poste); une scène ne fige rien si aucun des deux joueurs n'y est | client (q70) |
| 2026-12-29 | 0.5.3 | 4.6, question 71 du suivi (argent de la cueillette): « Le cahier suit le jeu (19 et 32) »: troisième pièce au jour 19 et étage au jour 32 pour un duo médian, à la place de 21 et 34 | client (q71) |
| 2026-12-29 | 0.5.3 | 4.6, 12 et 14: conséquences de la question 71 (autres pièces, épargne à l'arrivée avec la cueillette, CA-13 précisé, CA-40 ajouté, D55 et D56) | maître, relecture QG05 à QG07 |
| 2026-12-30 | 0.5.3 | 4.6: revenu de référence, cibles de Hautefonte et épargne à l'arrivée rafraîchis depuis les scripts (les montants avec cueillette ne sortent d'aucune option, c'est écrit); 6.3: pot-au-feu au jour 6 au plus tard; D17: note étendue aux cinq pièces | manager |
| 2026-12-30 | 0.5.3 | 4.3, question 75 du suivi (horloge pendant une scène): « D'accord pour les trois précisions » (90 secondes comptées quand chacun est à son poste; un essai, même raté, arrête l'heure de nouveau pour 90 secondes, avec une ligne à l'écran quand elle repart; l'heure continue tant qu'un des deux n'est pas à son poste). Pour les accorder à la borne de cinq minutes (`struggleSeconds`, 300 s): elle devient la durée la plus longue d'un arrêt entretenu par des essais ratés, sans interdire à un nouvel essai d'arrêter l'heure | client (q75), maître pour la borne |
| 2026-12-30 | 0.5.3 | 4.4 (paliers 0 et 1 à 20), 4.11 et CA-10, question 72 du suivi (hygiène et étapes de quête): « La règle douce: écouter oui, donner ou recevoir non » | client (q72) |
| 2026-12-30 | 0.5.3 | 4.6 et D56, question 78 du suivi: « Oui : le cahier prend le calcul plus juste (jour 20 et jour 32) »: troisième pièce au jour 20 (et non 19) pour un duo médian, 25 (et non 24) pour le duo tranquille; le jeu ne change pas | client (q78) |
| 2026-12-30 | 0.5.4 | 4.6, CA-13 et CA-40, suite de la question 78 (« le cahier prend le calcul plus juste »): `economie_aubrune.py` ne compte chaque chose qu'à partir de l'acte où l'on peut l'atteindre, et tout le chapitre suit ce seul calcul. Sans la cueillette, troisième pièce 26, 22, 22 et étage 43, 35, 35 au lieu de 25, 21, 21 et 42, 34, 34 (cuisine 7, 6, 6 au lieu de 6, 6, 6; salle d'eau 9, 9, 9 au lieu de 9, 8, 8; chambre 16, 14, 14 au lieu de 15, 13, 13). Avec elle: cuisine 6, 6, 6 au lieu de 6, 5, 5; salle d'eau 9, 8, 8 au lieu de 8, 7, 7; chambre 15, 13, 13 au lieu de 15, 12, 12. Épargne du duo médian à l'arrivée à Hautefonte: 621 à 1 025 € au lieu de 715 à 1 150 € (avec la cueillette, 757 à 1 206 € au lieu de 812 à 1 280 €); somme à absorber 4 820 à 7 023 € au lieu de 4 914 à 7 148 €; puits désirables 3 541 à 7 023 € au lieu de 3 635 à 7 148 €, valeur centrale 5 884 € au lieu de 5 993 €. 6.3: la cuisine avant le pot-au-feu, mêmes jours. Aucun prix ni aucune règle du jeu ne change | maître (suite de q78) |
