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
   - **joueurs et habitants**: pas de côté latéral, calculé à l'image dans le rendu à partir des positions affichées des joueurs et des habitants proches, lissé, borné par la largeur libre du couloir; jamais de ralentissement (il décalerait l'horaire). La simulation ne lit jamais ce décalage. Un passant ne bloque jamais personne (aucune case d'obstacle).
   - **« Pardon ! »** (couper un flux en courant ralentit 0,5 s, `hautefonte/10` l.77): si le game-designer le garde, l'hôte le calcule sur les positions de base (pures, donc les mêmes chez l'invité, qui le prédit comme le reste de son geste, ADR 0020).
   - **portes**: les couloirs se tracent dans le plan et le contrôle les valide: axe à plus de 1,0 m de toute porte et de tout objet d'action, sauf le bout qui y entre; largeur libre de 2,5 m au moins (place pour le pas de côté); les groupes d'attente (file à l'arrêt, terrasse) ne se posent que dans des aires déclarées, hors des seuils (`doorstep` 0,6 m des habitants, `reglages.ts` l.105). Une règle `pnpm coherence` de plus: « foule devant une porte ».
6. **Trafic: option i.** Tram, rames de banlieue et tout véhicule plus grand qu'une personne: pose calculée de l'heure par le code des trains (`poseOnTrack`, `trainMoment`), cases bloquantes, dégagement du joueur, annonce par `minutesToTrain`. Un « service » de ligne (intervalle par tranche horaire, arrêts, temps d'arrêt, vitesse dans les rues jouées de 6 à 8 m/s, `hautefonte/10` l.200) se déplie en départs virtuels, pour ne pas écrire un événement de calendrier par passage. Le tram ne cède pas: il sonne avant d'entrer dans la vue et sa marge avant grandit (déjà 3 m). Vélos, livreurs à pied, porteurs: des passants de la foule. Rien de plus grand qu'une personne ne circule sans bloquer, sinon il traverserait un joueur.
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

- La foule ne coûte rien au réseau ni à l'hôte, et se recalcule d'un coup après une nuit sautée, un chargement ou une reconnexion.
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

## Amendement proposé du 2026-12-29: les voitures cèdent, le tram non (réécrit)

Statut: proposé, réécrit selon les décisions de la session maître (relecture de 15 h 01). Rien n'est branché. Il concerne les fiacres et les charrettes d'Hautefonte; le tram et les rames gardent la décision 6: horaire tenu, cases bloquantes, aucune cession.

**Phrases remplacées, pour ces véhicules seulement.**

| Où | Phrase | Devient |
|---|---|---|
| Décision 5, joueurs | un passant « ne ralentit jamais » et rien ne l'arrête | inchangé pour le passant; le véhicule, lui, s'arrête et l'attend |
| Décision 6 | « Trafic: option i », calculé de l'heure, écarte les joueurs | option ii: l'hôte tient un retard par véhicule, le véhicule cède |
| Conséquences | « ne coûte rien au réseau ni à l'hôte » | vrai de la foule; le trafic coûte 157 octets au pire par message rapide |
| Premier amendement | « rien n'est transmis », « les deux machines décident » | l'hôte seul décide, l'invité applique |

1. **L'hôte décide seul.** Une boucle, chez lui: les joueurs à chaque pas, les passants, les habitants et les files un pas sur six. Elle passe après la marche des joueurs et avant celle des habitants. L'invité lit le retard reçu: il ne décide ni ne prévoit rien.
2. **Sa place = son tour au temps `heure - retard`.** L'heure se compte en secondes réelles depuis le premier jour, jamais depuis minuit: le cycle de 156 s ne tombe pas juste dans une journée, et le compte continu évite un saut de 64 m. Le retard est signé, en secondes, au centième, ramené entre moins et plus un demi-cycle: jamais plus d'un demi-tour à rattraper.
3. **Où il vit.** Champ facultatif `traffic` de l'état du monde: une liste de `[rang du véhicule, retard]`, 16 entrées au plus, rang de 0 à 15, retard de -78 à 78. Seuls les retards non nuls y sont; la liste entière part à chaque message rapide, donc un véhicule absent de la liste a un retard nul. Au pire, 13 véhicules: 157 octets sur les 3 072 du canal, à ajouter à l'essai des tailles. Retiré avant la sauvegarde. L'invité interpole le retard entre les deux instantanés où il interpole l'heure, sinon le véhicule tremble.
4. **Remise à zéro** au chargement, à la nuit sautée, au voyage, et à tout saut de plus de 2 minutes de jeu. Un véhicule qui tomberait sur un joueur prend le retard qui le pose juste avant lui.
5. **Il repousse toujours le joueur**, en marche comme à l'arrêt: un rectangle orienté, hors de la grille, sur le modèle des lisses (`bars`), posé d'après l'heure et le retard connus, et lu par la marche chez l'hôte comme dans la prédiction de l'invité. On glisse le long, on n'entre pas. Aucune case ne se ferme, donc jamais sur un corps. La marge de côté tient compte de la vitesse du joueur.
6. **À qui il cède, dans l'ordre**: joueur, habitant, véhicule devant lui, passage. Il s'arrête à 2 m devant une personne.
7. **Passage**: il ne s'y engage que si le passage et sa sortie (sa longueur plus 2 m) sont libres, joueurs compris. La marche des passants se calcule de l'heure: il sait d'avance s'il aura le temps.
8. **Jonction de deux tours**: une zone et un ordre fixe, écrits dans `circulation.json`. Un seul véhicule dans la zone à la fois; à égalité, le tour cité le premier, puis le rang. Deux jonctions: le carrefour de la Lampisterie (gare, puis boulevard) et la sortie de la place (bureaux, puis gare). Un véhicule n'en dépasse jamais un autre de son tour.
9. **Il ne naît ni ne disparaît.** Hors service, il est à sa place au bord de la rue, visible, siège du cocher vide. Son service se lit quand son tour passe devant cette place: il en part ou il y rentre en avançant.
10. **Les quatre cas de l'heure.**

| L'heure | Le véhicule | Son retard |
|---|---|---|
| est figée (scène) | va jusqu'à son prochain arrêt et y attend; un passant figé sur un passage l'arrête avant | devient négatif, envoyé; au dégel il attend sur place que l'heure le rejoigne |
| file (8 ou 12 fois) | garde son allure réelle | absorbe l'écart, modulo le cycle |
| saute (plus de 2 min) | se replace d'un coup, sous l'écran noir | zéro |
| passe minuit | rien | inchangé |

11. **Système de lieu** « circulation » (ADR 0031): `moteur.ts`, `porte.ts`, la fiche `circulation.json` du lieu, son nom dans `systems`.
12. **Il ne retient jamais l'horloge.** Aucun jeu ne s'appuie sur l'heure d'un fiacre; le tram garde ce rôle.

**Essais à écrire avec le code**: deux hôtes aux mêmes entrées donnent le même retard; l'invité pose le véhicule à la même place; sauvegarde sans `traffic`, reprise à zéro; joueur qui court dans le flanc, des deux côtés, avec 0 et 200 ms; joueur planté 10 minutes, puis parti; reconnexion pendant une scène; heure qui file; minuit; 13 retards dans le budget; un veilleur qui relève tout véhicule arrêté plus de 30 s sans personne devant lui.

**Ce qui est mesuré, et ce qui ne l'est pas.** Mesuré avec le code du premier amendement, sur le tracé corrigé et la vraie foule:

- une journée sans joueur sur la chaussée: 113 attentes, 4,2 s en moyenne, 33 s au plus, 0,54 m au plus près; un seul passant frôlé, un instant (0,2 s);
- douze journées avec deux joueurs qui traînent sur la chaussée: **quatre blocages** où les tours s'attendent aux deux jonctions. C'est la raison du point 8. Tant que ces jonctions n'ont pas leur ordre, la mesure des passants traversés ne vaut rien sur ce tracé;
- sur l'ancien tracé, sans blocage, la règle du point 7 ramenait ces passants de 107 à 16 s en douze journées.

À refaire avec le code réécrit, simulateur versé au dépôt. Visé: quelques secondes en douze journées. Ce qui reste ne se cache pas: un joueur entre sur le passage alors que la voiture y est déjà.
