# ADR 0026: Foule et trafic d'ambiance d'une métropole (La Petite Ligne, Hautefonte): calculés de l'heure sur chaque machine, dessinés en instances

| Champ | Valeur |
|---|---|
| Statut | proposée (en attente de relecture par le manager) |
| Date | 2026-12-05 |
| Rédacteur | architecte-technique |
| À relire par | dev-gameplay-3d (simulation et rendu), tech-artist (animation cuite, nuanceur encré), dev-reseau (rien de transmis), level-designer (couloirs dans le plan), game-designer (habitants, figures, répliques de foule), sound-designer (rumeur), qa-testeur |
| Jeu | `games/la-petite-ligne-2`; dossiers `docs/jeux/jeu-1/refonte/hautefonte/` (01 à 10), `faisabilite-chapitres-2-3.md` (3.3, 3.4), `decisions-cahier-0.5.md` (A03, A11, A23, section 11) |
| Liens | prolonge l'ADR 0022 (point 6, habitants allégés) d'un cran: sans état du tout; s'appuie sur 0019 (canaux), 0020 (prédiction chez l'invité), 0021 (squelette commun de 24 os), 0023 (rendu encré, coût par point), 0024 (plan en données); voisin de l'ADR 0027 (hauteur de la ville) |

## Contexte

Le client exige qu'Hautefonte « se ressente » comme une métropole. L'arbitrage A03 (`decisions-cahier-0.5.md` l.95 à 110, adopté en section 11, l.454) fixe des cibles de départ: au zoom de jeu, de 7 h à 20 h, au moins 8 passants à l'écran sur les deux grandes places, 14 aux pointes de midi et de 18 h, 3 ailleurs, jamais deux identiques; un tram dans le champ au moins une fois par minute réelle à tout arrêt en journée. Le critère C5 (`hautefonte/10-ressenti-metropole.md` l.175) demande une courbe horaire à deux sommets et un rapport pointe sur nuit d'au moins 5; une seule valeur de densité par quartier et par heure pilote passants et rumeur (même fichier, l.103).

### Faits vérifiés dans le code (2026-12-05, branche `claude/stoic-lamport-lueey2`)

1. **Les trains sont déjà une fonction pure de l'heure.** `src/simulation/monde/trains.ts` l.1 à 13: « l'hôte et l'invité voient la même rame au même endroit [...] Rien de plus n'est sauvegardé ni transmis ». Phase tirée de l'heure (`trainMoment`, l.142), pose sur le tracé (`poseOnTrack`, l.184; `poseTrain`, l.209), trains présents écrits dans un tableau réutilisé (`trainPoses`, l.271 à 296). Côté rendu, `src/rendu/lieu/trains.ts` lisse l'heure de l'état d'une image à l'autre (`clock`, l.298 à 308: avance à l'image, recalage par part de 0,1, saut au-delà de 0,5 minute, `TRAIN_LOOK` l.38 à 46): « l'hôte et l'invité calculent la même pose » (l.6 et 7).
2. **Les trains pèsent dans la simulation**: leurs cases bloquent les joueurs (`markTrainCells` l.363, `touchesTrain` l.385, marge de 3 m en mouvement, `reglages-trains.ts` l.12), un joueur surpris sur la voie est dégagé (`clearTrainPath`, `src/simulation/monde/index.ts` l.26, appelé l.137), l'arrivée s'annonce (`minutesToTrain`, l.421). Calculé de l'heure, rien n'en part sur le réseau.
3. **L'heure de jeu passe par le canal rapide** (`src/etat/monde.ts` l.22: `minutes`, « canal rapide »); la graine du monde est dans l'état (l.18). Une heure de jeu dure 125 s réelles (`donnees/commun/reglages.json` l.16).
4. **Les habitants transmis sont plafonnés à 32** (`villagers`, `src/reseau/canaux.ts` l.100). Ils évitent les joueurs dans la simulation de l'hôte (`avoidRadius` 0,9 m, `sidestep` 0,8 m, `src/simulation/habitants/reglages.ts` l.76 et 77), et s'allègent loin des joueurs (l.80 et 81).
5. **Un personnage complet coûte cher**: chaque corps et chaque tête est un `SkinnedMesh` jamais élagué (`src/rendu/personnages/couche.ts` l.417 à 431, `frustumCulled = false` l.422) animé par son mélangeur; estimé à 5 appels de dessin par personnage proche (`faisabilite-chapitres-2-3.md` 3.2, non mesuré).
6. **Le matériau encré sait déjà l'instanciation** (`#ifdef USE_INSTANCING`, `src/rendu/encre/matiere.ts` l.1150 et l.1794) et ses variantes par `defines` (`CHARACTER`, `ATLAS`, l.1915 à 1919). Le moteur dessine déjà en instances (signes, `src/rendu/signes/couche.ts` l.118; fumées, `src/rendu/lieu/fumees.ts` l.17 et 18).
7. **Les ombres se dessinent avec un matériau de profondeur unique posé sur toute la scène** (`scene.overrideMaterial`, `src/rendu/encre/ombres.ts` l.233 à 250; matériau `createDepthMaterial`, `matiere.ts` l.2061). Un sommet déplacé par un code propre au nuanceur (animation lue dans une texture) n'y serait pas déplacé.
8. **Passes mesurées par F9**: ombre du soleil, ombre de la lampe, scène, contour (`src/rendu/encre/mesure.ts` l.10). Le contour est une passe plein écran: il ne compte pas d'appel par objet.
9. **Graphe du plan**: nœuds et arêtes typées (`route`, `rue`, `chemin`, `sentier`, `voie`, `interieur`, `porte`; `src/donnees/schemas/lieu.ts` l.235 à 243, `PathGraphSchema` l.250); voies ferrées du plan, 32 au plus (`rails`, l.401).
10. **Three.js 0.187.0** (installé, `node_modules/three/package.json`): `InstancedMesh` porte `instanceColor`, `setColorAt` et `count` (`@types/three/src/objects/InstancedMesh.d.ts` l.58 et l.126). Aucune animation par squelette en instances dans Three.js: c'est à faire dans le nuanceur.

### Correction au brief

- « Les trams comme les trains »: oui pour la pose, mais un train d'Aubrune ne cède pas aux joueurs, il les écarte (fait 2). Le dossier d'Hautefonte veut un tram qui « cède aux joueurs comme la draisine » (`hautefonte/10` l.93). La draisine est un véhicule tenu par l'hôte, avec un état transmis (`src/simulation/vehicules/passants.ts` l.1 à 5): céder suppose un retard, donc un état. Point tranché en décision 6, et remonté en question.

## Options

### Rendu de la foule

| | A. Personnages complets | B. Une `InstancedMesh` par silhouette, positions cuites par image | C. Une seule `InstancedMesh`, squelette commun cuit en texture | D. Imposteurs (images plates) |
|---|---|---|---|---|
| Appels | 5 par passant: 40 passants, 200 appels, tout le budget de la vue | 8 silhouettes: 8 par passe, 16 à 24 en tout | **1 par passe**: 2 de jour, 3 de nuit avec l'ombre de la lampe | 1 par passe |
| Processeur | 40 mélangeurs et 40 squelettes par image | une matrice et une phase par passant | idem B | idem B |
| Animation | toutes les actions | cuite: une texture de positions par silhouette et par cycle (lourd en mémoire, 8 fois) | cuite une fois pour les 24 os (ADR 0021): marche, marche pressée, attente; les silhouettes partagent le cycle | aucune, ou par planches |
| Variété | totale | 8 formes, teintes par instance | formes par clés de forme au repos (corpulence, taille, âge), pièces masquables (chapeau, parapluie, sac, manteau long), trois teintes par instance | faible |
| Contour encré, caméra qui tourne | juste | juste | juste (vrais volumes) | cassé: trait d'une image plate, profil faux en tournant |
| Nouveauté dans le nuanceur | aucune | lecture de positions par sommet | lecture de 24 os par sommet, clés de forme, masque de pièces | autre programme |

### Simulation de la foule

| | 1. Habitants allégés transmis | 2. Foule calculée de l'heure sur chaque machine | 3. Foule de l'hôte, graine transmise, intégrée pas à pas |
|---|---|---|---|
| Réseau | 40 entrées de plus dans `villagers`: au-delà du plafond de 32 | **rien** | une graine par minute; dérive dès qu'un pas diffère |
| Mêmes images à deux | oui | oui à l'essentiel (règles plus bas) | oui tant qu'aucun écart ne s'accumule |
| Coût chez l'hôte | pas de simulation par passant (ADR 0022, 2 ms au pire) | nul, tout est local | pas par passant |
| Après une nuit sautée, un chargement, une reconnexion | à recalculer et transmettre | immédiat: fonction de l'heure | à rejouer |

### Trafic

| | i. Calculé de l'heure, écarte les joueurs (comme les trains) | ii. Tenu par l'hôte, cède aux joueurs (comme la draisine) |
|---|---|---|
| Réseau | rien | état transmis par véhicule, prédiction à prévoir chez l'invité |
| Horaire | exact, lisible sur l'Indicateur | dérive à chaque cession, l'horaire affiché ment |
| Code | `trains.ts` presque tel quel | véhicule de voie (`passants.ts`) multiplié par le nombre de trams |

## Décision recommandée

1. **Rendu: option C.** Toute la foule d'un lieu est une `InstancedMesh` unique: une « super-silhouette » sur le squelette commun de 24 os (ADR 0021), clés de forme appliquées au repos, pièces masquables par instance (un sommet masqué est replié sur un point: triangle dégénéré, aucun point dessiné), animation cuite dans une texture de matrices d'os (marche, marche pressée, attente; une ligne par image du cycle), lue dans le nuanceur de sommets. Par instance: matrice (position, cap), silhouette (clés et masque), phase et cycle, trois teintes de la palette « foule » (`hautefonte/10` l.72 et l.193), numéro de pièce du contour. Une nouvelle variante `CROWD` du matériau encré (un programme de plus). **Un appel par passe**: scène, ombre du soleil, ombre de la lampe la nuit. L'ombre de la foule se dessine dans la passe d'ombre par un appel propre, avec un matériau de profondeur qui connaît la même animation (fait 7), sans quoi les ombres resteraient au repos. Repli si la variante C résiste au-delà de son lot: B (8 appels par passe), qui reste dans le budget de 200 appels.
2. **Simulation: option 2, fonction pure de l'heure.** `crowdAt(place, day, minutes, rect, out)` écrit dans un tableau réutilisé les passants des couloirs qui touchent `rect`, comme `trainPoses`. Entrées: contenu du lieu, jour, minute de l'état lissée comme celle des trains (fait 1), graine dérivée de l'identifiant du lieu et du couloir (jamais `Math.random`, jamais le pas d'image). Modèle: chaque couloir du plan a des **places** (nombre fixé par sa longueur et sa capacité); la place `k` part d'un bout à intervalles réguliers déphasés par hachage; à chaque départ, elle est occupée si le hachage `(couloir, k, cycle)` tombe sous la densité du quartier **à l'heure du départ**. Le passant marche alors jusqu'à l'autre bout à sa vitesse (1,6 à 1,9 m/s réelles, `hautefonte/10` l.71), converties en minutes par `secondsPerHour`. Conséquence voulue: un passant n'apparaît ni ne disparaît au milieu d'une rue, il entre et sort par un bout qui a une raison (porte, arrêt, commerce, bord de carte: `hautefonte/10` l.192).
3. **Ce que les deux écrans montrent pareil (« l'essentiel »)**:
   - mêmes passants (identifiant `couloir:place:cycle`), même silhouette, mêmes teintes, même couloir, même position de base à l'écart d'horloge près (la minute arrive par le canal rapide: 50 ms d'écart font 8 cm à 1,7 m/s);
   - différences admises, toutes locales et bornées: le pas de côté d'évitement (décision 5, 0,8 m au plus), l'élagage (chacun ne dessine que sa vue);
   - interdits: tirage aléatoire local, dépendance au rythme d'images (la position est calculée de l'heure, jamais intégrée sur `dt`), apparition décidée par la caméra.
4. **Ce qui reste un vrai habitant simulé**, tenu par l'hôte et transmis (32 au plus): les 20 habitants complets et les figures (A11, `decisions-cahier-0.5.md` l.171 à 178), et **tout personnage que le jeu doit retrouver d'une minute à l'autre**: cible de filature (`hautefonte/10` l.79), personnage d'une étape, quiconque s'arrête pour un joueur, se souvient ou change d'état. Les clients des mini-jeux (Midi pile, la Vitrine) sont des entités du mini-jeu tenues par l'hôte (`faisabilite-chapitres-2-3.md` 3.4), dessinées par la même `InstancedMesh` à partir de leur état. Un passant de foule peut répondre une réplique « par-dessus l'épaule » (`hautefonte/10` l.76): l'action vise son identifiant, l'hôte vérifie la distance sur la position de base et choisit la ligne par hachage et par les faits de l'histoire (« la ville apprend votre nom », l.78); rien n'est écrit dans l'état. Règle de promotion: un besoin de design qui demande qu'un passant s'arrête, suive ou soit suivi en fait une figure.
5. **Comment la foule évite joueurs, habitants et portes**:
   - **joueurs et habitants**: pas de côté latéral, calculé à l'image dans le rendu à partir des positions affichées des joueurs et des habitants proches, lissé, borné par la largeur libre du couloir; jamais de ralentissement (il décalerait l'horaire). La simulation ne lit jamais ce décalage. Un passant ne bloque jamais personne (aucune case d'obstacle). Fiacres et charrettes: voir l'amendement du 2026-12-29 (proposé), qui les fait céder.
   - **« Pardon ! »** (couper un flux en courant ralentit 0,5 s, `hautefonte/10` l.77): si le game-designer le garde, l'hôte le calcule sur les positions de base (pures, donc les mêmes chez l'invité, qui le prédit comme le reste de son geste, ADR 0020).
   - **portes**: les couloirs se tracent dans le plan et le contrôle les valide: axe à plus de 1,0 m de toute porte et de tout objet d'action, sauf le bout qui y entre; largeur libre de 2,5 m au moins (place pour le pas de côté); les groupes d'attente (file à l'arrêt, terrasse) ne se posent que dans des aires déclarées, hors des seuils (`doorstep` 0,6 m des habitants, `reglages.ts` l.105). Une règle `pnpm coherence` de plus: « foule devant une porte ».
6. **Trafic: option i pour ce qui a un horaire** (tram, rames); pour les fiacres et les charrettes, l'option ii est proposée par l'amendement du 2026-12-29, et rien ne roule avant son accord. Tram et rames de banlieue: pose calculée de l'heure par le code des trains (`poseOnTrack`, `trainMoment`), cases bloquantes, dégagement du joueur, annonce par `minutesToTrain`. Un « service » de ligne (intervalle par tranche horaire, arrêts, temps d'arrêt, vitesse dans les rues jouées de 6 à 8 m/s, `hautefonte/10` l.200) se déplie en départs virtuels, pour ne pas écrire un événement de calendrier par passage. Le tram ne cède pas: il sonne avant d'entrer dans la vue et sa marge avant grandit (déjà 3 m). Vélos, livreurs à pied, porteurs: des passants de la foule. Rien de plus grand qu'une personne ne circule sans bloquer, sinon il traverserait un joueur.
7. **Densité par zone et par heure, en données** (gabarit, aucun changement du moteur pour une ville de plus):
   - **dans le plan** (source, ADR 0024): `donnees-src/lieux/<lieu>/plan/dehors/foule.json`: couloirs (suite de nœuds du graphe, largeur, capacité, raison de chaque bout), aires d'attente et groupes de fond, chacun avec son `pourquoi`. `pnpm lieu` les fabrique dans `carte.json`.
   - **dans le lieu**: `donnees/lieux/<lieu>/foule.json`: par zone du plan (`zones.json`), des repères horaires de densité de 0 à 1 interpolés comme les repères de lumière (`lightKeys`, `src/rendu/reglages.ts` l.201 à 265), la part de silhouettes et d'accessoires (parapluies par temps de pluie), le plafond d'instances affichées.
   - **commun**: catalogue des silhouettes et des cycles, `donnees/commun/foule/`.
   - Une seule fonction `crowdDensity(place, zone, minutes)` sert la foule et la rumeur sonore (`hautefonte/10` l.103).
   - Gabarit commenté dans `donnees/_gabarits/foule/`, recette d'ajout de dix lignes, test court: un couloir factice ajouté par le test produit des passants sans autre changement.

### Budget par vue sur le PC de référence

Zoom de jeu de 18 m, vue la plus chargée (place de la Gare à 12 h 15), définition interne au départ d'un graphique intégré: 1 600 x 900 points (`src/rendu/encre/reglages.ts` l.559). Lectures par point d'après l'ADR 0023 (point 18): volumes 6,1, sol 10,9.

| Poste | Budget | Raisonnement |
|---|---|---|
| Passants dessinés | 40 visibles, plafond de 48 instances | A03: 14 aux pointes, marge pour les places; `faisabilite` 3.3 |
| Appels | 2 de jour, 3 de nuit (une par passe) | décision 1 |
| Triangles soumis | 60 000 par passe | 40 x 1 500 (corps 800 à 1 200, pièces masquables comprises; un triangle replié ne coûte que ses sommets) |
| Lectures par sommet | 12 à 24 (4 os x 3 lectures, une ou deux images du cycle) | 40 x 900 sommets x 24 = moins d'un million par passe, contre plus de 15 millions de lectures par point dans la scène |
| Points couverts | 8 % de l'image au plus (environ 115 000 points internes) | un passant: environ 1,3 m x 0,5 m à l'écran, rempli à moitié |
| Coût par point ajouté | moins de 1,2 million de lectures (115 000 x 10,9 au pire, si la foule est dessinée après le sol) | environ 7 % de la passe de scène |
| Temps du processeur graphique ajouté | 1,0 ms au plus (scène et ombres), mesuré par F9 foule allumée et éteinte | à recaler après la rue témoin |
| Temps du processeur central | 0,5 ms par image au plus, aucune allocation | évaluer les places des couloirs proches (index par tuile de 32 m, ADR 0022), élaguer, remplir les tampons |
| Programmes | +2 (scène `CROWD`, profondeur de la foule) | budget de 14; 11 à 12 mesurés (ADR 0023, budgets): marge nulle, à surveiller |
| Mémoire | moins de 1 Mo | texture des os: 24 os x 3 x 128 images, en flottants; atlas commun de 512 points |
| Trafic | 8 appels, 1 par modèle et par passe | tram de deux caisses et 4 véhicules (`faisabilite` 3.3) |

## Conséquences

- La foule ne coûte rien au réseau ni à l'hôte (les fiacres, si l'amendement est accepté, coûtent un peu aux deux), et se recalcule d'un coup après une nuit sautée, un chargement ou une reconnexion.
- Toute la vie « en plus » d'une ville est une donnée: une ville nouvelle (ou une fête à Aubrune) ajoute des couloirs dans son plan et des densités dans son dossier, sans code.
- Le passant n'a pas de mémoire: aucun design ne peut s'appuyer sur un passant identifié dans la durée sans le promouvoir en figure.
- Le tram n'attend pas: l'horaire est fiable pour le jeu (« être au bon endroit à la bonne minute », `hautefonte/10` l.107), au prix d'un tram qui écarte au lieu de céder.
- Le contour encré identifie les objets par leur numéro de pièce (6 bits, `src/rendu/encre/couches.ts` l.1 à 5): sans numéro par instance, deux passants qui se chevauchent ne seraient séparés que par l'écart de profondeur. Le numéro par instance est dans le lot F3.
- Deux programmes de plus sur un budget de 14 déjà presque plein: le lot F3 mesure les programmes avant tout le reste.

### À vérifier

- La texture d'os lue par sommet dans le matériau encré, sous ANGLE et Direct3D 11 (Intel UHD): non essayée ici. Essai d'un jour dans la rue témoin avant le lot F3 complet.
- Le compte de 5 appels par personnage complet (fait 5): lu, pas mesuré.
- Le tri des objets opaques de Three.js dessine-t-il la foule avant le sol ? Si oui, le coût par point ajouté baisse; F9 le dira.

## Lots de mise en oeuvre

Taille: S (moins de 2 jours), M (une semaine), L (plusieurs semaines). Rang: senior (Opus), junior (Sonnet).

| Lot | Contenu | Taille | Rang | Dépend de |
|---|---|---|---|---|
| F0 | Essai d'un jour dans la rue témoin (ADR 0027): 40 instances d'une seule silhouette, cycle de marche cuit, F9 sur le PC | S | senior (tech-artist) | rue témoin |
| F1 | Schémas et validation: `foule.json` du plan et du lieu, fabrication par `pnpm lieu`, règle de cohérence « foule devant une porte », gabarit, recette, test court | M | junior | rien |
| F2 | Simulation pure `crowdAt` et `crowdDensity` dans `src/simulation/foule/`, tableau réutilisé, index par tuile | M | senior | F1 |
| F3 | Rendu: super-silhouette sur le squelette commun, script qui cuit les cycles depuis les GLB, variante `CROWD` du matériau, appel d'ombre propre, numéro de pièce par instance, élagage | L | senior (tech-artist et dev-gameplay-3d) | F0, F2 |
| F4 | Évitement local (pas de côté) et, si gardé, « Pardon ! » chez l'hôte sur les positions de base | S | junior | F2, F3 |
| F5 | Service de ligne: départs virtuels, tram et rames, cases bloquantes, cloche et annonce | M | senior | `trains.ts` |
| F6 | Rumeur sonore pilotée par `crowdDensity` | S | junior (sound-designer et dev) | F2 |
| F7 | Réplique de foule visée par identifiant, validée par l'hôte | S | junior | F2 |

## Tests et mesures

- **Vitest** (courts): même entrée, même sortie, deux fois; la position à la minute `t` ne dépend pas du nombre de pas pour y arriver (un saut contre cent pas); un passant activé est au bout de son couloir à son départ; jamais plus d'instances que le plafond; courbe C5 sur un lieu factice (comptes aux six heures du critère, rapport pointe sur nuit d'au moins 5); aucun couloir à moins de 1,0 m d'une porte (validateur); gabarit: un couloir factice ajouté donne des passants; aucune allocation par image (compteur de tableaux créés pendant cent appels).
- **Playwright à deux contextes**: hôte et invité à la même minute sur la place témoin; mêmes identifiants visibles, positions de base à 0,3 m près.
- **F9 sur le PC de référence**, rue témoin puis place de la Gare, 18 m et 28 m de large, 12 h 15 et 22 h: foule allumée et éteinte (paramètre de banc); écarts de temps par passe (scène, ombres), appels (+2 de jour, +3 de nuit), triangles, programmes (14 au plus), images par seconde (30 au moins). Relevés collés au compte rendu de recette.

## Questions pour le client (via le manager)

- Le tram qui ne cède pas: il sonne et il faut s'écarter, comme le train d'Aubrune, au lieu de freiner pour les joueurs. Recommandation: accepter; l'horaire exact et sans réseau vaut plus que le freinage, et le dossier en fait déjà une règle de ville (« traverser derrière lui coûte quelques secondes »).

## Amendement proposé du 2026-12-29: les voitures cèdent, le tram non (troisième écriture)

Statut: **proposé**, réécrit après la relecture du 2026-12-29 (constats PI, PJ, PK), puis corrigé par le simulateur. Principe accepté par la session maître (l'hôte tient la place, la foule attend); une seconde relecture précède tout code du jeu. Il concerne les fiacres et les charrettes; le tram et les rames gardent la décision 6.

**Ce qui change par rapport au texte relu: il n'y a plus de retard.** Le texte précédent calculait la place d'une voiture de l'heure, puis la corrigeait d'un retard. Presque tous les défauts relevés venaient de là (voiture figée, saut au repos, demi-tour de ville entre deux instantanés, bond quand l'heure file, minuit). Personne ne lit l'horaire d'un fiacre: l'hôte garde donc simplement **la place de chaque voiture sur son tour**, et l'envoie.

**Ce qui est remplacé, pour ces véhicules seulement.**

| Où, dans cet ADR | Ce qui était écrit | Devient |
|---|---|---|
| Décision 3, « interdits » | position calculée de l'heure, jamais intégrée | la place est intégrée par l'hôte, à chaque pas de simulation, jamais à l'image; l'invité la reçoit |
| Décision 5 | rien ne s'arrête pour un joueur; un passant ne ralentit jamais | la voiture s'arrête pour un joueur; à l'affichage, un passant attend au bord qu'une voiture engagée passe, comme il le fait déjà pour un tram |
| Décision 6 | option i, cases bloquantes, le joueur est écarté sans arrêt | option ii: la voiture cède, un rectangle mobile remplace les cases |
| Conséquences | rien au réseau ni à l'hôte | vrai de la foule; chiffres des voitures aux points 3 et 12 |
| Budget, ligne « Trafic » | 8 appels, tram et quatre véhicules | tram inchangé; voitures: point 13 |

### L'état

1. **L'hôte tient, par véhicule**: sa place sur le tour (mètres depuis le départ du tour, qui ne reculent jamais), son allure du moment (0 à l'allure de sa fiche), et son service. L'état vit avec le lieu (`PlaceState.traffic`, ADR 0031), dans l'ordre de la fiche `circulation.json`. Il n'est pas sauvegardé.
2. **Le service** change au passage devant la place de repos, et là seulement: la voiture lit alors la table des heures (`world.minutes`), y rentre ou en sort, et garde sa réponse jusqu'au tour suivant.
3. **Ce qui est envoyé**: un nombre entier par véhicule, la place au centimètre et son état sur trois bits (roule, à l'arrêt, demande ou tient un passage, va repartir, au repos). Aucun nombre d'Hautefonte dans le réseau: la liste a la longueur de la fiche du lieu, 32 au plus, comme les habitants.
   - **Il part dans le message rapide, pas dans la tranche « lieu »**, dont il est retiré comme la position des habitants (`slowOfPlace`). La tranche « lieu » n'en porte donc pas un octet: elle est à 25 502 octets au pire sur 32 768 (mesuré), et ce qu'on y ajoute par ailleurs (tram, foule, environ 105 octets pour les silences de la musique) n'entre pas en concurrence avec les voitures.
   - **Message rapide**: 103 octets au pire pour treize véhicules, 236 pour trente-deux (calculé sur le JSON). Budget 3 072; il est à 231 dans l'essai au pire, avec un seul habitant, et on compte une trentaine d'octets par habitant, soit environ 1 200 avec trente-deux.
   - **Cadence**: celle du message rapide, à chaque pas de l'hôte, 30 fois par seconde, soit environ 3 Ko par seconde. Un message perdu ne se rattrape pas: le suivant dit tout.
4. **Chez l'invité, entre deux envois**: la place s'interpole **vers l'avant**, par le plus court chemin sur la boucle, entre les deux instantanés où il interpole déjà les personnages (2 à 10 pas de retard). Un écart de plus de 5 m est un replacement: il se pose, sans glisser.
   - **S'il ne reçoit plus rien**, il prolonge au plus 0,3 s à l'allure reçue, et **jamais au-delà du prochain endroit où elle peut s'arrêter**: arrêt, place de repos, entrée d'un bloc qu'elle ne tient pas. Une voiture qui n'est pas dans l'état « roule » ne se prolonge pas du tout. Puis elle attend.
   - Même borne pour la collision prédite (point 11).

### L'heure

5. **Une seule heure continue** pour la foule et les voitures, sur les deux machines: `gameTime` (`monde/trains-appeles.ts`) plus `dayStart`. Son reste modulo 1 440 est l'heure de l'horloge; elle ne revient pas en arrière à minuit. Aujourd'hui la foule utilise `jour x 1440 + minutes`, qui recule d'un jour à minuit, puisque le jour change à 6 h: ce lot la corrige aussi, avec son essai. Les voitures n'en tirent que leur place de départ.

| L'heure | La voiture |
|---|---|
| est figée (scène) | va jusqu'à son prochain arrêt, et y attend le dégel; un passant figé sur un passage l'arrête avant |
| file (8 ou 12 fois) | garde son allure |
| saute (plus de `maxClockGapMinutes`, 10 min), nuit sautée, voyage, chargement | se replace sous l'écran noir à la place que donne l'heure; à moins de 2 m d'un joueur, d'un habitant ou d'une autre, elle va à sa place de repos |
| passe minuit, ou l'aube | rien |

6. **L'ordre du pas.** Le système passe à son tour de système de lieu et lit l'heure et les positions de la **fin du pas précédent**. Un système qui avance l'heure de onze pas plus loin ne fait donc bondir aucune voiture: leur place ne dépend pas d'elle.

### Céder

7. **À qui, dans l'ordre**: joueur, véhicule devant (de n'importe quel tour), habitant, passage. Elle freine pour s'arrêter à 2 m. Derrière un joueur qui marche, elle suit à son pas.
8. **La patience** (décision de la session maître; toutes les valeurs en réglages):

| Depuis l'arrêt | Ce qui se passe |
|---|---|
| tout de suite | elle freine, le cocher sonne |
| 5 s | le cocher parle, une phrase, jamais deux fois la même dans la journée |
| 10 s (8 s si elle est déjà sur un passage, foule au bord) | elle sonne, attend 0,5 s, avance à son allure, à 1,5 m/s à moins de 4 m du joueur, au pas (0,6 m/s, cinq fois moins vite qu'un joueur qui court) quand elle le touche, et écarte doucement le joueur vers le côté libre: comme deux corps qui se frôlent, ni choc, ni chute, ni perte |

   Un seul compte par voiture, tous joueurs confondus. Il ne repart de zéro qu'à un arrêt, ou quand elle a roulé 4 m sans personne devant, et jamais au milieu d'un bloc: revenir se planter devant ne rachète rien. Le temps passé immobile compte, même quand le joueur s'écarte un instant; il garde au moins 4 s et un coup de sonnette, sauf devant une voiture qui attend depuis plus de 20 s. Une voiture qu'un joueur empêche d'entrer dans un bloc laisse passer les autres **sans perdre son rang**, et celle qui attend depuis 20 s garde son tour (sauf si le joueur est occupé). Un joueur arrêté jusqu'à 4 m après la sortie compte comme s'il y était: elle attend dehors, jamais la queue dans le carrefour. **Jamais pendant un dialogue, un geste ou une scène**: elle attend, sans reparler. Pour que cela n'arrête pas la ville, une voiture ne quitte pas un arrêt ou sa place de repos tant que, d'ici à son arrêt suivant, un joueur en arrête une autre depuis 3 s: la file reste où elle est belle à voir. Seul un joueur la retient ainsi: retenue pour toute autre cause, deux voitures pourraient s'attendre l'une l'autre. Un habitant immobile sur la file est écarté de la même façon.
9. **Passages et carrefours: on réserve tout, ou l'on attend dehors.** Un **bloc** réunit les zones et les passages trop proches pour qu'une voiture s'arrête entre eux. Elle n'y entre que si elle obtient d'un coup le bloc entier et la longueur libre à la sortie (la sienne plus 2 m). Chaque zone, chaque passage est rendu dès que sa queue l'a quitté.
   - **Attendre un trou dans la foule est impossible, mesuré**: part du temps où deux passages de suite sont libres assez longtemps pour un fiacre, au croisement: 4 % (boulevard) et 0 % (gare) à 8 h, 5 et 2 % à midi, 1 et 0 % à 18 h, 66 et 49 % à 22 h.
   - **La voiture demande donc le passage, et la foule le lui laisse.** Elle demande 5 s avant d'y être, en roulant. Les passants pas encore engagés s'arrêtent au bord, ceux qui traversent finissent (8 m à 1,6 m/s). Ils rattrapent ensuite leur heure en pressant le pas: le mécanisme du tram (`CrowdHold`, `rendu/tramway/passants.ts`), à l'affichage seulement. L'hôte n'a **aucun passant à chercher**. Le retard permis passe de 20 à 26 m pour les voitures.
   - **Deux voitures à la suite passent dans la même fermeture**, si elle dure moins de 14 s. Puis le passage est aux piétons, 5 s au moins. Sans ce relais, le croisement sature à 18 h (66 s d'attente).
   - **Les joueurs et les habitants de l'histoire ne sont pas des passants**: eux ne sont jamais tenus d'attendre. Un joueur sur le passage arrête la voiture, avec la patience du point 8. S'il y entre devant une voiture engagée, elle finit au pas en l'écartant; s'il est occupé, elle s'arrête.
   - **Un joueur occupé dans le bloc ou à sa sortie**: elle attend dehors, et sans prendre rang. Si elle le gardait, elle tiendrait derrière elle celles qui peuvent passer.
   - **Une voiture arrêtée par un joueur rend aussitôt le passage à la foule**, et le redemande pour repartir. Sans cela, un joueur planté tenait la foule 45 s au bord.
   - **Une seule zone à la Lampisterie**, au lieu de deux: le tour de la gare prend la file du boulevard dans le croisement même, à l'ouest du refuge. L'insertion plus haut disparaît, et l'arrêt « devant le primeur » recule dans la rue du Terminus. L'autre zone est la sortie de la place.
   - Premier arrivé, premier servi; seule la première d'une file compte. Une voiture qui rentre à sa place rend ce qu'elle avait réservé plus loin.
   - **Un arrêt en retrait ne sert qu'à une voiture**: s'il est pris, les suivantes passent. On n'en repart que si la file est libre.
   - **L'écart entre voitures d'un même tour se refait aux arrêts**, entre la moitié et le double du temps prévu. Sans horaire, c'est ce qui évite les grappes.
   - **La sonnette a sa règle**, sinon la place en entend 7 à 9 par minute: elle ne sonne que s'il y a quelqu'un au passage, une fois par minute au plus au même passage, et une fois par minute au plus pour une même voiture. Plafond, décidé par la session maître le 2026-12-29: **3 par minute** entendues du milieu de la place (mesuré sans joueur: 2,8 à 8 h, 2,7 à midi, 2,9 à 18 h, 0,9 à 23 h). Devant un joueur, elle sonne toujours. L'autre signe de la demande, muet: le cocher lève la main.
10. **Habitants** (tenus par l'hôte, eux): un habitant qui arrive au bord regarde si la voiture est engagée. Engagée, il attend; sinon il passe, et c'est elle qui attend. La voiture décide la première dans le pas: jamais d'attente mutuelle.

### Le corps

11. **Un rectangle orienté, jamais une case.** Le joueur glisse le long; tout mouvement qui l'en éloigne est permis, même s'il est dedans. Ce n'est pas une lisse: les lisses sont fixes, gardées d'un pas à l'autre, et sans effet sur un joueur immobile. Il se lit donc à part, à chaque pas.
    - **Chez l'invité, le rectangle est à l'heure où l'hôte jouera la commande.** La n-ième commande pas encore accusée sera jouée n pas après le dernier instantané: la prédiction la rejoue contre la voiture avancée de n pas à son allure, zéro si elle est à l'arrêt. `Predictor.walk` reçoit ce nombre de pas.
    - **Un départ s'annonce**: l'état « va repartir » précède le mouvement de 0,3 s. C'est aussi le temps de la sonnette.
    - **Ce qu'on voit est ce qu'on touche**: à moins de 6 m du joueur local, la voiture est dessinée à l'heure de la prédiction, au-delà de 10 m à celle des autres personnages, en fondu entre les deux.
    - **Critère**: contre un fiacre qui roule à 2,4 m/s, à 200 ms d'aller-retour, aucune correction de plus de 0,10 m; à 0 ms, aucune de plus de 0,02 m.
    - **Un joueur pris** entre la voiture et un mur: elle s'arrête si le côté libre manque, et il sort par où il veut, puisque s'éloigner est toujours permis.

### Le coût

12. **Chez l'hôte: 1 ms par pas au pire, aucune allocation.** Au simulateur, treize voitures et deux joueurs: 0,03 à 0,04 ms en moyenne, 99 pas sur 100 sous 0,13 ms. Des pointes de 1,6 à 6,9 ms y restent, sur une machine partagée où tournaient trois simulations à la fois: compilation et ramasse-miettes probables, pas démontrés. Les passants ne coûtent rien (point 9).
13. **Au rendu: 6 appels au plus** pour les voitures. L'essai actuel pose chaque fiacre au processeur, donc une géométrie et deux appels par voiture visible: dix pour cinq. **Décision proposée**: garder ses formules, les passer dans le nuanceur comme la marche des passants (une instance par voiture, la distance pour seul attribut): deux appels par modèle, scène et ombre. À montrer avant le branchement; à défaut, trois fiacres animés au plus, les plus proches, les autres figés aux arrêts.

14. **Système de lieu** « circulation » (ADR 0031): un lieu sans la fiche n'a pas de voitures et ne paie rien. Aucun jeu ne s'appuie sur l'heure d'un fiacre; il ne retient jamais l'horloge.

### Essais, avec leur seuil

| Essai | Seuil |
|---|---|
| Les blocages qui ont fait réécrire: douze journées, deux joueurs qui traînent aux jonctions | aucun arrêt de plus de 45 s hors arrêt, repos, et joueur occupé; aucun cycle d'attente |
| Veilleur: une journée sans joueur | ne sonne pas une fois |
| Joueur planté 10 min sur la file, puis parti | dépassé en moins de 25 s; toutes les autres ont roulé |
| Deux joueurs sur les troncs communs, 10 min | chaque voiture fait au moins un tour en 10 min |
| Joueur occupé (dialogue) sur la file, 5 min | jamais touché; les suivantes restent à leur arrêt ou au repos |
| Course dans le flanc, à 0 et à 200 ms | corrections de 0,02 et de 0,10 m au plus |
| Interpolation autour de la fin du tour, et autour d'une entrée et d'une sortie de service | jamais plus que l'allure entre deux images, jamais en arrière |
| Changement d'effectif pendant qu'une voiture est devant sa place, à cheval sur l'heure | elle finit ce qu'elle a commencé |
| L'heure file 12 fois; minuit; 6 h; une scène de 2 min | aucune voiture ne bouge de plus de 0,1 m par pas; à minuit et à 6 h, la foule non plus |
| Passants traversés, à l'affichage, une journée | moins de 10 s en tout; aucun retard de passant de plus de 26 m |
| Pointes de 8 h et de 18 h | aucun arrêt de plus de 20 s; aucun passant n'attend plus de 16 s au bord |
| Sonnettes entendues du milieu de la place | 3 par minute au plus |
| Sauvegarde, reprise, voyage, reconnexion pendant une scène | aucun champ écrit; personne sous une voiture |
| Budget | 1 ms au pire, aucune allocation, taille du message |

### Ce que dit le simulateur

`pnpm circulation` (`outils/circulation-sim/`), avec la vraie foule du jeu, cinq journées de suite. Chaque ligne donne le pire de cinq heures de jeu.

| Heure | Plus longue file | Plus long arrêt | Foule au bord, au pire | Attente d'un passant | Sonnettes par minute |
|---|---|---|---|---|---|
| 8 h | 2 voitures, 12 s, rue du Terminus | 16 s, boulevard | 28 au croisement, dont 7 au même coin | 15 s | 2,8 |
| 12 h | 2, 6 s, rue de la Compagnie | 12 s, rue du Terminus | 18, dont 6 | 15 s | 2,7 |
| 18 h | 2, 12 s, rue du Terminus | 18 s, rue du Terminus | 32, dont 10 | 15 s | 2,9 |
| 23 h | 1, 14 s, rue du Terminus | 17 s, rue du Terminus | 4, dont 2 | 14 s | 0,9 |

- **Place prise au bord**: 1,3 m d'un trottoir de 3 m au pire. C'est une estimation (0,4 m² par personne, 3 m de bordure par coin), pas une mesure.
- **Sans joueur**: aucun arrêt de plus de 45 s, aucune voiture ne se touche en cinq journées. Passants traversés pendant ces heures: 5,6 s en tout.
- **Deux joueurs qui se plantent tout le jour, 1 à 2 min à la fois**: 36 s d'arrêt au plus à ces quatre heures, 62 s sur les journées entières; 7 arrêts de plus de 45 s en cinq journées, tous rue du Terminus, à l'entrée de la Lampisterie; aucun blocage sans fin. L'essai « aucun arrêt de plus de 45 s » **n'est donc pas encore tenu**. À 18 h, un passant attend 34 s et on entend 3,1 sonnettes par minute, juste au-dessus du plafond.
- **Les mêmes en dialogue**: la borne en amont du point 8 est simulée. Quatre voitures en file au plus (cinq sans elle), aucune ne se touche. 223 attentes de plus de 45 s viennent du joueur, directement ou de proche en proche: 151 s au plus à ces quatre heures, et c'est voulu, on ne l'écarte pas. Le temps dû au joueur retiré, il en reste 5, de 59 s au plus, toutes au même endroit: place de la Gare, derrière une voiture à son arrêt. La borne garde les voitures à leur arrêt, mais n'empêche pas une queue derrière lui.
- **Pas simulé**: les habitants, la collision du joueur, l'invité, l'heure qui file ou se fige, les vraies rames du tram (la foule y suit son horaire de repli). Le nombre de passants au bord est exact; leur place les uns à côté des autres ne l'est pas.
