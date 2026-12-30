# Hautefonte: instruction de l'étendue de la ville (2026-12-28)

Question: comment faire tenir la métropole entière (512 x 512 m, quatre quartiers) dans le jeu, alors que seul le quartier de la Gare est construit et que la construction des Arcades a buté sur l'origine du lieu, le contrôle d'accès à pied, le plafond de 512 m et le poids du lot. Trois membres ont instruit chacun une option, preuves dans le code, en lecture seule; deux juges ont comparé.

**Décision du manager (2026-12-28): option A, telle que les deux juges l'amendent.** Un seul lieu `hautefonte` au repère du plan de la ville, dehors de 512 x 512 m, annexe de 48 m sous le dehors, `MAP_MAX_SIDE` à 576; la Gare décalée une seule fois de +280 en y, avant toute livraison; le tram déclaré comme une liaison entre deux arrêts, dans une liste à part, et non comme une arête du graphe. C'est aussi ce que l'ADR 0022 et la décision D43 du cahier avaient retenu. Les limites listées par les juges sont des travaux à faire avant les Quais et les Hauteurs.

Attention: deux prémisses de la question étaient fausses et sont corrigées par les dossiers: la ville occupe toute la largeur (x 0 à 512), et deux passages à pied existent (le halage entre Gare et Quais, les Escaliers entre Arcades et Hauteurs).

## Jugement: architecte technique

### Classement

- 1. un-lieu, corrigé: une seule carte de 512 x 512 m. Le tram est une table « liaisons » séparée, et non une classe d'arête du graphe (paires d'arrêts, idée du dossier 3).
- 2. un-lieu-en-secteurs: seulement dans sa variante à coordonnées globales, et seulement si une mesure sur le PC l'impose après les Arcades. Les origines locales sont à écarter: toute comparaison de distance qui oublie le secteur casse sans erreur.
- 3. lieux-par-quartier: B1 refait le noyau partagé avec Aubrune pour retrouver ce qu'un lieu unique donne déjà. B2 retire la séparation des joueurs, ressort du chapitre. Les deux coupent le halage et les Escaliers.

### Choix

Option « un-lieu », avec quatre précisions.
1. `hautefonte` garde une seule carte, au repère du plan de la ville: dehors 512 x 512, annexe de 48 m sous le dehors (carte de 512 x 560), MAP_MAX_SIDE à 576. La Gare descend de 280 m une seule fois, maintenant, avant toute livraison.
2. Le tram est déclaré dans une table `liaisons` de dehors/chemins.json (deux nœuds, ligne, verrou éventuel). Ce n'est PAS une arête: il n'entre ni dans `aretes` ni dans `graph.edges`.
3. Le lieu se charge en entier pendant le trajet en train. Pas de chargement par quartier.
4. Le trajet en tram par joueur est un chantier à part: il est nécessaire pour jouer les Arcades, pas pour les construire.
À écrire dans un ADR qui amende l'ADR 0022 (point 1, côté de 512) et l'ADR 0029 (contrôle de la foule à l'arrivée, budget du lot).

### Raisons

**Le modèle est déjà le bon.** L'ADR 0022 a comparé les trois mêmes options et retenu une grille en tuiles. Ses Conséquences disent que « les deux joueurs peuvent être aux deux bouts du lieu ». La décision D43 (docs/jeux/jeu-1/refonte/cahier-des-charges.md:1094) et 02-gameplay-exclusif.md, section 4, l'appliquent à Hautefonte. Les blocages 1 à 3 viennent de l'outillage; le quatrième est un budget de poids et de chargement.

**Faits vérifiés dans le code**
- Plafond de 512: MAP_MAX_SIDE n'est lu qu'à src/donnees/schemas/lieu.ts:467 et 468. Aucun autre usage dans src, outils ni tests.
- Accès: le remplissage part du seul nœud `quai` (outils/plan-vers-lieu.ts:859 à 862). Le même départ unique existe dans `eprouverVerrous` (outils/lieu/assembler.ts:618). Ajouter des départs ne change rien pour un plan sans liaison, donc rien pour Aubrune.
- Rendu: l'anneau de tuiles suit la position reçue (src/rendu/lieu/grand-lieu.ts, `update`). La foule écarte les couloirs hors de la vue (src/simulation/foule/index.ts:391 à 398). Le coût en pixels, goulot du PC, ne dépend donc pas de la surface. Exception confirmée: PlaceScene construit tous les volumes du lieu (src/rendu/lieu/lieu.ts:190).
- Foule: le contrôle fait à la fabrication (outils/lieu/chaine.ts, `fabriquerFoule`) est refait au chargement (src/donnees/charger.ts:320). Le sortir du chargement ne perd aucune garantie si la fabrication reste obligatoire.

**Pourquoi une table et non une arête « tram ».** Une arête est lue par au moins neuf endroits: plan-vers-lieu.ts:686, 704 et 915, assembler.ts:432 et 638, terrain-rendu.ts:321, bords-de-ville.ts:427, calques.ts:914, interface/carnet/carte.ts:200, plus la foule et `graphRoute`. `graphRoute` n'écarte que « porte » et « interieur »: un habitant marcherait en ligne droite à travers la ville. Il faudrait une exception partout, et un oubli ne se verrait qu'à l'écran. Avec une table, seuls les lecteurs qui en ont besoin la lisent.

**Risque pour Aubrune.** Le premier lot ne touche aucun code de simulation, de réseau, de sauvegarde ni de rendu: une constante de schéma et des outils. La preuve attendue est simple: `pnpm lieu aubrune --verifier` ne change aucun fichier. L'option 3 change la forme de PlaceContent.map, l'état et les messages; B1 touche tout le noyau.

**Dette.** Décaler maintenant ne coûte aucune migration, car le lieu n'est pas dans donnees/lieux. Après la première partie jouée, il faudrait migrer positions, objets au sol et intérieurs.

### Faits des dossiers trouvés faux ou non prouvés

- OUBLI DES TROIS DOSSIERS, le plus important: décaler la Gare « par un script jetable » (dossier 1) ne tient pas. Sept fichiers de sa source (batiments, eau-et-rail, sols, zones, chemins, nature, reperes) sont fabriqués par docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_plan.py, avec LIEU_DY = 280 (l.2287) et LIEU_CADRE = (0, 280, 224, 168) (l.2288). Le prochain `--prototype` annulerait le décalage. Ce script écrit aussi des poses générées du mobilier.
- SUITE DU MÊME OUBLI: des identifiants contiennent la coordonnée y du lieu (`tilleul-bd-o-%d` l.3359, `reverbere-rue-...` l.2721, `ville-...` l.3132). Mettre LIEU_DY à 0 sans précaution renommerait ces objets et casserait les références. Des contrôles comparent aussi des coordonnées du lieu à la taille du cadre (l.3592, 3649, 3975).
- Énoncé du blocage: « les quartiers ne sont reliés que par le tramway » est faux pour la ville finie. plan.md (« En bref ») donne deux passages à pied: le halage (Gare et Quais) et les Escaliers (Arcades et Hauteurs). C'est vrai entre Gare et Arcades.
- « Environ 594 Ko » pour la Gare: non prouvé. Le relevé versionné du lot fiches-hautefonte est de 514 811 octets (vite.config.ts et ADR 0029, 2026-12-28). L'écart vient peut-être de l'essai décalé ou d'une autre façon de compter. À relever de nouveau avant de fixer un budget.
- « Cinq fois plus » et « 0,6 à 0,9 Mo sans les notes »: deux extrapolations, aucune fabrication. Seul le gain sur les notes est vérifié: mobilier de la Gare, 102 190 octets avec `pourquoi`, 37 401 sans (recalculé); carte d'Aubrune compactée, 176 150 contre 119 343.
- Dossier 1, plafond de 400 meubles à briques présenté comme à relever dès le socle: le calcul est juste, la date non. J'ai recompté 223 à la Gare (142 dehors, 81 dedans) et 89 aux Arcades, soit 312. Le plafond tient pour les Arcades avec 88 places de marge (hors modèles neufs et intérieurs) et casse aux Quais (434).
- Dossiers 1 et 3, tests à coordonnées en dur: seuls foule-ville et terrasses se voient à la lecture. Je n'ai trouvé aucune coordonnée de la Gare en dur dans arrivee, siege, consigne, service, service-rythme, visa-brasserie, lots-lieux ni atelier-enregistrer-diff. Les trois autres tests cassés par l'essai ont donc peut-être une autre cause: à diagnostiquer, pas à recaler.
- ADR 0022, point 6 (A* dans une fenêtre de 64 m): non réalisé. gridRoute alloue quatre tableaux de la taille de la carte à chaque appel (src/simulation/habitants/chemins.ts:136 à 152). Les dossiers 1 et 3 ont raison sur ce point.
- Les efforts des dossiers (10,5 jours, 47 jours, 1,5 jour) ne sont pas dans la même unité: le troisième compte du temps d'agent. Ils ne se comparent pas et ne fondent pas ce choix.
- Durées sur le PC (chargement de la ville, temps par image avec environ 2 700 objets): aucune mesure n'existe.

### Première étape

**Lot « socle de la ville »: outils et données seulement, aucun code de simulation, de réseau ni de rendu.** Chemins depuis games/la-petite-ligne-2, sauf mention.

1. **Repère de la ville, à la source.** Dans docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_plan.py:
   - LIEU_DY passe à 0. LIEU_CADRE reste (0, 280, 224, 168): il dit ce que ce script exporte de la Gare, et rien des autres quartiers.
   - Les contrôles qui comparent à (0, 0, largeur, hauteur) du cadre utilisent ses vraies bornes (l.3592, 3649, 3975 et ce qui en dépend).
   - Les identifiants gardent leur ancien nombre (y - 280 pour le nom seul), afin qu'aucun ne change.
   - Avant de relancer `--prototype`, vérifier qu'il redonne la source actuelle à l'identique. S'il a divergé, translater les fichiers et réparer le script dans le même lot.

2. **Données.** Dans donnees-src/lieux/hautefonte/plan/:
   - lieu.json: taille 512 x 512, annexe 48, annotation repere_ville avec dy 0.
   - dehors/*.json: y + 280, y compris le mobilier posé à la main (aucun mètre de différence avec aujourd'hui).
   - interieurs/{brasserie,siege,siege-cinquieme}.json: annexe.y de 171 à 515, place définitive.
   - dehors/zones.json: ajouter la règle « E|hors »: grille. Elle manque, donc la grille des voies deviendrait une palissade.
   - Chercher les autres coordonnées écrites en dur hors du plan (README, scripts de docs).

3. **Plafond.** src/donnees/schemas/lieu.ts:35: MAP_MAX_SIDE 512 devient 576. Ne pas toucher PLACE_BRICK_OBJECTS_MAX dans ce lot.

4. **Liaisons.**
   - outils/lieu/schema.ts, CheminsSchema: `liaisons` facultatif, liste de { id, a, b, ligne, verrou, pourquoi }.
   - outils/lieu/composer.ts et le type Plan de outils/plan-vers-lieu.ts: la transmettre.
   - outils/lieu/valider.ts: nœuds existants et différents, verrou connu.
   - outils/plan-vers-lieu.ts, `flood` (l.843): quand un bout d'une liaison est atteint, l'autre devient un départ, jusqu'à stabilité. Une liaison à verrou ne passe pas dans le remplissage « verrous fermés ».
   - outils/lieu/assembler.ts, `eprouverVerrous` (l.618): même règle, sur le graphe et sur la grille.
   - donnees-src/_gabarits/plan/: exemple commenté.
   - Ne pas l'écrire dans carte.json pour l'instant: aucun lecteur en jeu avant le lot du tram.

5. **Tests courts** (tests/plan-vers-lieu.test.ts, tests/lieu-plan.test.ts): quartier relié accepté; quartier sans liaison toujours refusé; liaison verrouillée non franchie; carte de 512 x 560 acceptée.

**Preuves de sortie**
- `pnpm lieu aubrune --verifier` sans aucun changement.
- `pnpm lieu hautefonte`: 0 erreur, mêmes nombres d'objets, de nœuds et mêmes identifiants qu'avant.
- `pnpm coherence hautefonte` sans erreur nouvelle.
- Planches de l'Atelier aux quatre bords de la Gare, comparées avant et après: hors des zones, le sol « hors-jeu » plante des arbres (src/rendu/lieu/reglages-tuiles.ts:88).
- Temps de fabrication et de chargement relevés avant et après.

Le lot A1 des Arcades (place, arrêt, Halles, Bazar, Galtier) peut alors commencer: ses nœuds aux coordonnées du plan, plus une liaison entre l'arrêt « Gare » et l'arrêt « Arcades ». Une seule sous-session à la fois sur dehors/*.json.

### Autorisations dans les tests existants

**Autorisé: ajouter 280 aux seules coordonnées y (ou minY, maxY) de la Gare écrites en dur, ou les lire depuis un nœud ou un meuble nommé du plan.** Les x ne bougent pas.

Lignes repérées à la lecture:
- tests/foule-ville.test.ts, l.26 (PLACE_VIEW): minY 70 devient 350, maxY 98 devient 378.
- même fichier, l.230 et l.292: minY 118 devient 398, maxY 132 devient 412.
- même fichier, l.249: minY 105 devient 385, maxY 140 devient 420.
- même fichier, l.262 (stopRect): minY 76 devient 356, maxY 96 devient 376.
- tests/terrasses.test.ts, l.93 à 95: y 103, 102 et 104 deviennent 383, 382 et 384.

Pour les autres tests cassés par l'essai (je ne les ai pas identifiés): même droit, si et seulement si l'échec vient d'une coordonnée y de la Gare en dur ou d'un annexe.y (171 devient 515). Le compte rendu donne ligne, ancienne valeur, nouvelle valeur.

**Interdit dans ce lot**
- Changer un seuil, un compte attendu, une tolérance, une durée limite, une graine, une minute, un pas d'échantillonnage ou la taille d'un rectangle.
- Supprimer, sauter ou assouplir une assertion.
- Relever un budget de vite.config.ts ou de tests/poids-paquet.test.ts.
- Relever PLACE_BRICK_OBJECTS_MAX ou PLACE_OBJECTS_STATE_BYTES.
- Accepter une exception de cohérence nouvelle pour cause de décalage.

**Si un test échoue encore après la translation**, c'est un défaut à expliquer: code qui dépend de la position absolue, bordure changée, arrondi, limite de temps due à la carte plus grande. Il remonte au manager avec sa cause. Une translation pure ne doit changer aucun compte de passants ni de clients.

Seul plafond changé par ce lot: MAP_MAX_SIDE (512 vers 576), par l'ADR, et non pour faire passer un test.

### Limites

**Pendant les Arcades, avant de les livrer ou de les faire jouer**
- Trajet en tram par joueur: état, horaire, scène, réseau. Il n'existe pas. Le voyage actuel est commun aux deux joueurs.
- Porter les liaisons dans carte.json et les faire lire par trois systèmes. (a) src/simulation/noyau/deblocage.ts: aujourd'hui `isStuck` juge coincé tout joueur non relié au quai et le ramène à la Gare, à la reprise comme en marche (appels dans pas.ts et deplacement.ts). (b) src/simulation/lieux/zones.ts:93, `fillReach`: les Arcades compteraient comme fermées. (c) src/simulation/habitants/chemins.ts: sans lien, l'habitant finit en ligne droite à travers les murs. D'ici là, aucun habitant ne change de quartier.
- Poids: retirer `pourquoi` à la fabrication du jeu, dans carte.json et interieurs/ seulement, où le champ est facultatif. Les fichiers sources et fabriqués les gardent (`pnpm pourquoi` et l'Atelier les lisent). Puis refaire le relevé et poser le budget selon l'ADR 0029, une fois A1 fini.
- Contrôle de la foule: le sortir du chargement d'un lieu fabriqué, le garder à la fabrication et dans les tests.

**Avant les Quais**
- Plafond de 400 meubles à briques: 434 attendus avec les seuls types existants. Le relever avec la mesure de la tranche au pire (64 Kio, src/reseau/canaux.ts:63) et ne plus créer d'état vide par objet (src/simulation/noyau/monde.ts:39 à 43).
- Ranger les volumes de PlaceScene et leurs boîtes d'occultation par tuile. C'est le vrai coût par image d'une grande ville, et il touche Aubrune: lot séparé, avec ses planches.
- Empreinte des obstacles calculée sur tous les objets (src/simulation/noyau/obstacles.ts, `signatureOf`): la limiter à ceux qui s'ouvrent. Donner à l'A* sa fenêtre de 64 m.
- Relevé F9 chez le client, place des Arcades à midi: temps par image et temps de chargement. Au-delà de 8 s de chargement ou du budget processeur, rouvrir la variante à secteurs en coordonnées globales.
- Budget des décors: il manque environ 1,9 Mo pour les 99 modèles neufs (plan/quartiers/README.md, section 4). Décision nécessaire avant le lot A2.
- Découper mobilier.json par quartier si deux sous-sessions doivent travailler en parallèle.

**Avant les Hauteurs**
- Trancher l'ADR 0028 (relief, encore proposée). Les Arcades et les Quais se bâtissent à plat. Les Hauteurs (+30 m), les Escaliers et les galeries du tram ne doivent pas commencer sans cette décision.
- Les Escaliers et le halage créent des chemins à pied: vérifier alors les verrous sur la ville entière, à pied et par le tram.

**Non vérifié**: lecture seule, rien n'a été fabriqué, testé ni mesuré. La place définitive de l'annexe (48 m de haut sur 512 de large) paraît large pour les intérieurs à venir, mais leur liste n'a pas été chiffrée. MAP_MAX_SIDE à 576 laisse 16 m de réserve sous l'annexe, sans déplacer ce qui y est déjà.

## Jugement: game designer

### Classement

- 1. un-lieu: une seule grande carte de 512 x 512 m, quartiers en zones, tram en liaison
- 2. un-lieu-en-secteurs: repli seulement si une mesure F9 sur le PC l'impose, et alors dans sa variante à coordonnées globales
- 3. lieux-par-quartier: B1 refait à grand prix ce que le lieu unique donne déjà; B2 supprime la séparation des joueurs, donc le ressort du chapitre

### Choix

Option « un-lieu », amendée sur trois points.
1. Hautefonte reste UN lieu, à sa taille définitive tout de suite: dehors de 512 x 512 m, annexe de 48 m dessous, MAP_MAX_SIDE à 576. La Gare est décalée une seule fois de +280 en y.
2. Le tram est une LIAISON entre deux arrêts, dans une liste à part (« liaisons » dans le plan, champ facultatif dans la carte), et non une nouvelle classe d'arête du graphe des chemins. Le dossier propose l'arête; je préfère la liste. Une arête est aujourd'hui peinte au sol (plan-vers-lieu.ts:686), suivie par les habitants (chemins.ts, graphRoute n'écarte que « porte » et « interieur ») et par la foule (foule/carte.ts:240 n'écarte que « voie »): il faudrait l'exclure de chaque lecteur, et un oubli ferait marcher quelqu'un tout droit à travers les voies. Avec une liste à part, seul ce qui en a besoin la lit. L'architecte-technique confirme la forme.
3. Repris des secteurs: l'idée de paire d'arrêts, sur le modèle des paires de portes, pour le déblocage du joueur et les zones atteintes. Rien d'autre des secteurs, et pas de lot découpé par quartier.

### Raisons

SE SÉPARER ET SE RETROUVER. Les Correspondances veulent une ville « où l'on est séparés par des minutes et réunis par la parole », avec une seule horloge (02-gameplay-exclusif.md, section 4). Rendez-vous à une minute près, filature (l'un dans le tram, l'autre à l'arrêt), rendez-vous doubles à 11 h: tout suppose deux joueurs dans deux quartiers de la même simulation. Le lieu unique le donne d'office (ADR 0022, Conséquences: « les deux joueurs peuvent être aux deux bouts du lieu »). B2 l'interdit. B1 le retrouve en touchant tout le noyau, donc Aubrune.

RYTHME. Une ville chargée une fois, pendant le train de nuit, ne fait plus attendre personne. La scène du tram (15 à 25 s) reste alors un moment de charme qu'on peut raccourcir, comme le cahier l'écrit (« jamais obligatoire »). Avec des lieux ou des secteurs, elle devient un écran de chargement, et un PC lent ferait rater un rendez-vous pendant que l'horloge tourne.

GRANDE ET JAMAIS VIDE. Le coût d'image suit la vue, pas la surface: chaque machine ne charge que les tuiles autour de son joueur (ADR 0022, points 1 et 2). On garde le Rempart qui regarde les voies, le tram qu'on voit partir avec l'autre à bord, et les deux promenades à pied (halage, Escaliers) que CA-H15 mesure. Quatre lieux les couperaient.

COHÉRENCE. C'est déjà la décision du cahier (D43, 4.12) et de l'ADR 0022. Les blocages constatés sont des limites d'outil. Les trois dossiers, même ceux des options B et C, concluent au lieu unique.

LE PRIX. Un premier chargement plus lourd, jamais mesuré sur le PC. C'est le seul point qui pourrait me faire changer d'avis.

### Faits des dossiers trouvés faux ou non prouvés

- FAUX (brief): « les quartiers ne sont reliés que par le tramway ». Le halage relie Gare et Quais, les Escaliers relient Arcades et Hauteurs, 283 à 284 m chacun (03-quartiers-et-lieux.md, « Deux passages à pied »; plan.md, « En bref »). La ville finie forme deux ensembles à pied. L'affirmation reste vraie pour Gare et Arcades.
- FAUX (brief): « x 140 à 512 ». La Gare occupe x 0 à 249 (plan.md, 4.1) et les Hauteurs x 140 à 512 (4.4). La ville prend toute la largeur: aucune place à côté pour l'annexe.
- À NUANCER (un-lieu): les 400 meubles à briques comme « vrai blocage caché » à traiter dans le premier lot. Recompté sur les données: Gare 142 dehors et 81 dedans, soit 223; Arcades 89, soit 312. Les Arcades passent, avec 88 de marge pour leurs intérieurs et leurs modèles neufs. Le plafond casse avec les Quais (434), puis les Hauteurs (553). À relever avant les Quais, pas maintenant.
- À NUANCER (un-lieu): « l'essai compte 5 tests touchés, les 3 autres sont à prendre dans son relevé ». Les cinq se retrouvent à la lecture: quatre cas de tests/foule-ville.test.ts (l.113, 226, 244, 290) et un de tests/terrasses.test.ts (l.91 environ, « gabarit »). Il n'y a pas trois autres fichiers à chercher. Déduit du code, non exécuté.
- INCOMPLET (les secteurs): le retour forcé à la Gare n'arrive pas qu'à la reprise. src/simulation/lieux/index.ts:90 à 103 appelle freePlayer pour les deux joueurs dès qu'un objet conditionnel paraît ou disparaît. Un joueur aux Arcades serait donc renvoyé à la Gare en pleine partie. Le dossier un-lieu ne signale pas ce piège du tout.
- TROP LARGE (un-lieu et secteurs): « retirer les pourquoi des fiches livrées ». Le champ est ignoré pour les objets de la carte, mais OBLIGATOIRE dans foule.ts (l.36, 62, 81, 96, 168, 183) et vehicule.ts (l.84, 98). Un retrait général ferait refuser le chargement: le limiter aux objets de la carte et des intérieurs.
- NON COMPARABLES: les efforts. Le dossier secteurs compte 1,5 jour en temps d'agent, les deux autres 10,5 et 47 jours dans l'unité des ADR. Ne pas lire les secteurs comme sept fois moins chers: leur propre dossier les estime 4 à 5 fois plus chers que la grande carte.
- NON PROUVÉ: le poids final. Les dossiers donnent 2,5 à 3 Mo ou 0,6 à 0,9 Mo pour la même ville. De même, le brief dit 594 Ko pour la Gare, vite.config.ts:45 et l'ADR 0029 relèvent 514 811 octets. Seule une fabrication tranchera.
- NON PROUVÉ: tous les temps sur le PC (chargement, 2 400 à 2 700 objets montés, bords de sol). Ce sont des extrapolations.
- CONFIRMÉ, pour écarter le doute: MAP_MAX_SIDE n'est lu qu'aux lignes 467 et 468 de src/donnees/schemas/lieu.ts, et aucun test ne cite la constante; l'A* n'a pas la fenêtre de 64 m promise par l'ADR 0022, point 6 (chemins.ts, gridRoute); la règle de bordure « E|hors » manque bien dans zones.json, donc la grille des voies deviendrait une palissade; les objets de PlaceScene sont tous construits à l'entrée (src/rendu/lieu/lieu.ts:190).

### Première étape

Un seul lot, « socle de la ville », sans aucun contenu des Arcades. Chemins depuis /home/user/duo/games/la-petite-ligne-2.

A. DÉCALAGE (script jetable, jamais à la main)
- donnees-src/lieux/hautefonte/plan/lieu.json: taille 512 x 512, annexe 48, repere_ville dy à 0, note et statut mis à jour.
- donnees-src/lieux/hautefonte/plan/dehors/{chemins,eau-et-rail,reperes,batiments,sols,nature,mobilier,zones}.json: +280 sur chaque y absolu, x inchangé. Attention aux polygones, rails et parcelles; ne pas décaler une dimension.
- dehors/zones.json: ajouter « E|hors »: « grille ».
- plan/interieurs/{brasserie,siege,siege-cinquieme}.json: annexe.y de 171 à 515 (même marge de 3 m sous le dehors), x inchangé. Leurs coordonnées internes ne bougent pas.
- foule.json et les fiches d'histoire nomment des points: je n'y ai pas vu de coordonnée à décaler.

B. PLAFOND
- src/donnees/schemas/lieu.ts: MAP_MAX_SIDE 512 vers 576. Rien d'autre.

C. LIAISON DE TRAM (données et outils)
- outils/lieu/schema.ts, outils/lieu/composer.ts, outils/lieu/valider.ts: « liaisons » facultatives (id, arrêt a, arrêt b, ligne); les deux nœuds doivent exister et différer.
- src/donnees/schemas/lieu.ts: champ facultatif correspondant dans la carte.
- outils/plan-vers-lieu.ts (l.843 à 880): flood part du quai puis repart de l'autre bout de chaque liaison atteinte, jusqu'à stabilité. Un nœud sans liaison ni chemin reste une erreur: le contrôle n'est pas affaibli.
- donnees-src/_gabarits/plan/: un exemple commenté.

D. DEUX LECTEURS DU MOTEUR
- src/simulation/noyau/deblocage.ts: connected suit les liaisons comme les paires de portes. Sans cela, un joueur aux Arcades est ramené à la Gare.
- src/simulation/lieux/zones.ts: fillReach repart aussi des arrêts liés.

E. TESTS
- tests/foule-ville.test.ts et tests/terrasses.test.ts: voir « autorisations ».
- Cas neufs, courts, dans tests/plan-vers-lieu.test.ts et tests/grands-lieux.test.ts: quartier relié par liaison accepté; même quartier sans liaison refusé; joueur dans le quartier relié non déplacé par freePlayer; carte de 512 x 560 acceptée.

CRITÈRES DE SORTIE
1. pnpm lieu hautefonte: 0 erreur.
2. pnpm lieu aubrune --verifier: aucun fichier modifié.
3. pnpm coherence hautefonte: aucune erreur nouvelle.
4. Planches de l'Atelier avant et après aux quatre bords de la Gare. Bord nord à regarder de près: le faisceau du plan monte jusqu'à y 235, or les voies construites s'arrêtent à y 280; la nature hors jeu ne doit pas planter d'arbres sur leur suite.

HORS DE CE LOT, dans l'ordre:
- pendant les Arcades: bande de voies y 235 à 280 vue du Rempart, objets rangés par tuile (src/rendu/lieu/lieu.ts), contrôle de foule sorti du chargement, poids du lot. Ce poids ne bloque pas la construction, car le lieu fabriqué n'est pas livré (statut de lieu.json); il bloque le montage dans le jeu;
- avant qu'un habitant change de quartier: saut par la liaison dans src/simulation/habitants/chemins.ts. D'ici là, aucun planning ne doit traverser: sinon l'habitant finit en ligne droite dans les murs;
- avant de JOUER les Arcades: le trajet en tram par joueur (chantier à part);
- eprouverVerrous (outils/lieu/assembler.ts:618): inutile tant qu'Hautefonte n'a aucun verrou (0 aujourd'hui), obligatoire au premier.

### Autorisations dans les tests existants

Autoriser UNIQUEMENT une translation de +280 sur les y absolus de la Gare, dans deux fichiers. Les x ne bougent pas.

tests/foule-ville.test.ts
- l.26, PLACE_VIEW: minY 70 vers 350, maxY 98 vers 378.
- l.230, rue de la Lampisterie: minY 118 vers 398, maxY 132 vers 412.
- l.249, vitrines: minY 105 vers 385, maxY 140 vers 420.
- l.262, arrêt « Gare »: minY 76 vers 356, maxY 96 vers 376.
- l.292, évitement: minY 118 vers 398, maxY 132 vers 412.
- l.228 et 229, commentaire: y 116 vers 396, y 133 à 147 vers 413 à 427.

tests/terrasses.test.ts
- l.93: y 103 vers 383; l.94: y 102 vers 382; l.95: y 104 vers 384.

Forme admise aussi, et préférable si elle reste courte: lire l'origine depuis un nœud nommé du plan, avec les mêmes largeurs et hauteurs de cadre.

INTERDIT: changer la taille d'un cadre, un seuil (14 passants, 60 au plus, rapport de 5, 100, 0,7, 4,3 m, 2 en file...), une heure, un jour, une graine, un délai, un nombre attendu, ou retirer, sauter ou assouplir un cas.

RÈGLE D'ARRÊT: une translation pure ne change ni la foule ni les terrasses. Si un de ces cas échoue encore après +280, ou si un autre test échoue, c'est le décalage ou le moteur qui est fautif: s'arrêter et le remonter au manager avec le message, ne pas toucher au test.

Les plafonds de poids (vite.config.ts, tests/poids-paquet.test.ts), PLACE_BRICK_OBJECTS_MAX et PLACE_OBJECTS_STATE_BYTES ne sont pas couverts par cette autorisation. MAP_MAX_SIDE à 576 est un changement de moteur assumé, à noter dans un amendement de l'ADR 0022.

### Limites

AVANT DE JOUER LES ARCADES À DEUX
- Le trajet en tram par joueur n'existe pas. Le voyage actuel est commun aux deux et arrête l'horloge: inutilisable ici. Sans lui, les Arcades se construisent et se regardent, mais ne se visitent pas. À lancer en parallèle de la construction.
- La scène du tram doit couvrir le montage des tuiles à l'arrivée, même raccourcie: prévoir un fondu minimal.
- Mesure de décision, Arcades montées: temps de chargement et F9 sur le PC, place des Arcades à midi. Au-delà de 8 s de chargement (budget de l'ADR 0018), rouvrir le découpage du lot.

AVANT LES QUAIS
- Plafond de 400 meubles à briques: 434 avec les seuls types existants. Le relever avec une mesure de la tranche réseau (64 Kio) et ne plus créer d'état pour un meuble sans brique.
- Objets rangés par tuile et contrôle de foule sorti du chargement: à finir avant, pas après.
- Budget des décors: il manque environ 1,9 Mo (plan/quartiers/README.md, section 4). Décision du manager, déjà due avant le lot A2.
- Figures de métier instanciées: 197 dans les trois quartiers, contre 32 mobiles transmis. Sans elles, la métropole paraît vide ou l'image dépasse son budget.
- Halage: une fois la rive des Quais reliée à pied, vérifier CA-H15 sur les données du lieu.
- Eau, péniches, pont tournant et écluse demandent un kit et des règles de passage neufs.

AVANT LES HAUTEURS
- Trancher l'ADR 0028 (relief), encore « proposée ». Les Hauteurs sont à + 30 m et l'escarpement en fait 24; les bâtir à plat puis les relever ferait refaire planches, murs et occultation. Arcades et Quais peuvent se bâtir à plat.
- Trancher les tracés de tunnel P1 et P2 (plan/quartiers/README.md, section 7).
- Marge d'habitants: 29 prévus pour 32 places. Aucun ajout sans relever le canal rapide.
- Fenêtre de 64 m de l'A* (promise par l'ADR 0022, absente): chaque recherche alloue des tableaux de toute la carte, bien plus chers à 512 x 560.

ORGANISATION
- Un seul plan et un seul mobilier.json: deux sous-sessions ne peuvent pas construire deux quartiers en même temps. Un quartier à la fois, ou découper la source par quartier avant.
- L'emplacement des intérieurs dans l'annexe ne doit plus bouger après la première partie jouée à Hautefonte: les positions seront dans les sauvegardes.

NON VÉRIFIÉ: lecture seule, donc ni test, ni fabrication, ni image. Poids, durées et mémoire viennent des dossiers ou des ADR.

## Option A: un seul lieu, une seule grande carte (effort estimé: 10.5 jours)

### Résumé

1. Hautefonte reste un lieu unique. La source du plan prend tout de suite sa taille définitive (512 x 512 m, repère du plan d'ensemble): la Gare est décalée une seule fois de +280 en y, avant toute livraison. Le lieu n'est pas dans donnees/lieux, donc aucune sauvegarde de joueur n'est à migrer.
2. L'annexe des intérieurs reste sous le dehors: MAP_MAX_SIDE passe de 512 à 576 et l'annexe fait 48 m, soit une carte de 512 x 560. Il n'y a PAS 128 m libres à côté: le plan occupe toute la largeur (Gare x 0 à 249, autres quartiers jusqu'à x 512).
3. Une classe d'arête « tram » relie deux arrêts dans le graphe. Elle ne peint aucun sol. Le contrôle d'accès repart de l'arrêt d'en face dès que le premier est atteint, et les habitants la franchissent par un saut, comme une porte.
4. Le rendu ne construit déjà que les tuiles autour du joueur LOCAL de chaque machine: deux joueurs dans deux quartiers ne coûtent pas plus cher à chacune. Reste à ranger par tuile les meubles et objets, aujourd'hui tous montés d'un coup.
5. Le lieu se charge en entier pendant le trajet en train, par le chargement anticipé existant, avec un budget de lot relevé et le contrôle de la foule fait à la fabrication. Effort: 10,5 jours pour l'option, hors trajet en tram (environ 5 jours, dus dans toutes les options) et hors relief (17 jours estimés par l'ADR 0028).

### Faits vérifiés

- PRÉMISSE À CORRIGER: le plan est une grille de 512 x 512 m, pas 384 x 512 (docs/jeux/jeu-1/refonte/hautefonte/plan/plan.md:51). La Gare va de x 0 à 249 (plan.md:194), les Hauteurs de x 140 à 512 (plan.md:254). Mettre l'annexe à côté en x est donc impossible sans dépasser 512.
- Le cahier a déjà choisi cette option: « Hautefonte est un seul lieu dont les quartiers sont des zones (ADR 0022): le tram relie des zones, il ne charge pas des lieux séparés » (docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md:94, aussi :30).
- Les quartiers ne sont pas tous coupés à pied: le halage relie Gare et Quais, les Escaliers relient Arcades et Hauteurs (plan.md:52). Il y a donc deux ensembles à pied, et un seul second départ suffit une fois la ville finie.
- Un seul lieu est simulé et rendu: common.place est unique (src/simulation/voyage/index.ts:1-11, ADR 0018 point 1). Deux joueurs dans deux lieux casseraient cette décision; dans un seul lieu, c'est prévu (ADR 0022, Conséquences: « les deux joueurs peuvent être aux deux bouts du lieu »).
- MAP_MAX_SIDE = 512 (src/donnees/schemas/lieu.ts:35) n'est lu qu'à deux endroits, lieu.ts:467 et 468. Je n'ai trouvé aucun codage binaire qui dépende de 512: le relever est un changement de constante. La clé CROWN_KEY = 1 << 16 (src/rendu/lieu/grand-lieu.ts:216) multiplie un numéro de tuile, sans lien avec le côté.
- L'annexe est imposée SOUS le dehors: outils/lieu/valider.ts:102-109 (annexe.y > hauteur), outils/plan-vers-lieu.ts:839 (mur de séparation) et la hauteur calculée taille + annexe. Le moteur, lui, demande seulement que l'intérieur soit hors du rectangle outdoor (src/donnees/valider.ts:634).
- Grilles, calcul: 512 x 560 = 286 720 cases, contre 41 664 pour la Gare seule (224 x 186) et 98 304 pour Aubrune (384 x 256): 6,9 fois la Gare, 2,9 fois Aubrune.
- Collisions: deux Uint8Array de la taille de la carte (src/simulation/noyau/obstacles.ts, placeBlockers), soit 0,57 Mo. La marche lit seulement les cases sous le corps (grille.ts, bodyCollides): son coût ne dépend pas de la surface.
- placeBlockers recalcule une empreinte sur TOUS les objets de la carte à chaque appel (obstacles.ts:98). Il est appelé par le déplacement, la prédiction, la visée, les portes et les habitants: environ 2 700 objets au lieu de 581 aujourd'hui.
- Recherche de chemin: l'A* n'a pas la fenêtre de 64 m promise par l'ADR 0022 (point 6). Il alloue quatre tableaux de la taille de la carte à chaque appel (src/simulation/habitants/chemins.ts:140-152), 21 octets par case: 6 Mo par trajet dans une pièce. Dehors, le graphe passe d'abord (chemins.ts:355-357).
- Piège: sans arête entre Gare et Arcades, graphRoute rend null, l'A* explore tout le quartier puis rend une ligne droite « en dernier recours » (chemins.ts:357): un habitant qui change de quartier traverserait les murs et les voies.
- Foule: le calcul écarte les couloirs hors du rectangle de la vue (src/simulation/foule/index.ts:391-398), donc le coût par image ne suit pas la ville. En revanche la grille d'analyse est à 0,25 m (src/simulation/foule/carte.ts:105-107): 4,6 Mo pour la ville contre 0,67 Mo pour la Gare.
- Le contrôle de la foule prend à lui seul environ 1,6 s à l'arrivée, par tranches de 5 ms (ADR 0029, amendement du 2026-12-28). Chaque point sondé parcourt tous les segments de rail et toutes les portes (src/donnees/valider-foule.ts:154-159, atDoor; carte.ts, railGap): il croît plus vite que la surface.
- Ce contrôle est DÉJÀ fait à la fabrication, avec le même code (outils/lieu/chaine.ts, fabriquerFoule), puis refait au chargement (src/donnees/charger.ts:320).
- Tranche réseau: la limite de 32 Kio de l'ADR 0019 ne s'applique plus à l'état du lieu. Il part par différences et par morceaux sur le canal 5 (src/reseau/etat-lieu.ts:1-15), morceaux de 12 288 octets et envoi complet tous les 900 pas (src/reseau/reglages.ts:80). La borne de test des meubles est de 64 Kio (src/reseau/canaux.ts:63).
- Chaque objet de la carte reçoit une entrée d'état, même sans brique (src/simulation/noyau/monde.ts:39-43). Relevé sur le plan: 581 objets à la Gare, 18,4 Ko au départ, dont 423 entrées vides. Extrapolé à environ 2 700 objets: 80 à 90 Ko.
- BLOCAGE NON SIGNALÉ: 400 meubles à briques au plus par lieu (lieu.ts:44, contrôlé dans src/donnees/valider.ts:656). La Gare en a déjà 223 (142 dehors, 81 dedans). Les trois quartiers en ajoutent 330 rien qu'avec les types existants (Arcades 89, Quais 122, Hauteurs 119), soit 553, sans compter 128 « sol qui scintille » ni les modèles neufs.
- Habitants: 32 mobiles au plus sur le canal rapide (canaux.ts:100). Le chapitre en écrit 25, plus 4 secondaires (04-habitants.md:3 et :46), soit 29: cela tient, avec 3 de marge. Les figures de métier (197) ne peuvent pas être des habitants.
- Sauvegarde: plafond de 1 048 576 octets (duo-game.json:79). Les sauvegardes d'essai d'Aubrune pèsent 25 à 38 Ko (tests/donnees/sauvegardes-0.22.0). Avec 80 à 90 Ko de plus, on reste vers 12 % du plafond.
- Rendu des tuiles: TiledPlace.update reçoit la position du joueur local et charge les tuiles à rayon de vue + 8 m, décharge à + 32 m (src/rendu/lieu/grand-lieu.ts:1162-1171, src/rendu/lieu/tuiles.ts:56-57). Chaque machine ne tient que son anneau.
- Exception: les meubles et objets ne sont PAS par tuile. PlaceScene construit un objet 3D par volume du lieu entier à l'entrée (src/rendu/lieu/lieu.ts:190) et l'occultation parcourt toutes les boîtes à chaque image (src/rendu/occultation.ts:257). Les géométries et matériaux sont partagés, donc c'est du processeur, pas de la mémoire graphique.
- Une tuile en vue échappe à la limite de 4 ms par image (grand-lieu.ts:1226-1227): une arrivée en tram construit plusieurs tuiles d'un coup, il faut un écran de trajet pour le couvrir.
- Poids: 594 Ko pour la Gare (relevé fourni, non refait). Lot fiches-hautefonte plafonné à 600 000 octets (vite.config.ts:45). Les notes « pourquoi », ignorées du moteur (lieu.ts, MapObjectSchema), font 42 % du texte des objets d'Aubrune (49 032 caractères sur 116 119).
- Le contenu d'un lieu est immuable une fois arrivé: « Rien de ce qui y est ne change pendant une partie » (charger.ts:152-154). Une dizaine de caches sont indexés sur PlaceContent ou MapDef (obstacles, chemins, portes, zones, seuils, présences, trains, foule), et TiledPlace fige la carte à la construction.
- Relief: l'ADR 0028 est « proposée », non réalisée. Aucune altitude dans le schéma de carte ni dans la chaîne. Un niveau de profil est borné à 2 m (src/rendu/lieu/relief.ts:110). La simulation est en plan, donc chaque quartier peut se bâtir à plat dès maintenant (plan/quartiers/README.md, section 5, point 4).
- Contrôle d'accès: départ unique au nœud « quai » (outils/plan-vers-lieu.ts:859), remplissage par flood (:843), nœuds hors d'atteinte (:878) qui deviennent des erreurs (outils/lieu/chaine.ts). Le même départ unique existe dans eprouverVerrous (outils/lieu/assembler.ts:618 et :656).
- Chaque arête du plan peint son sol et étend son acte (plan-vers-lieu.ts:686 et :704): une arête de tram ordinaire dessinerait un chemin en travers de la ville. Le rendu des bords de ville lit aussi toutes les arêtes (src/rendu/lieu/bords-de-ville.ts:427) et la foule n'exclut que la classe « voie » (foule/carte.ts:240).
- Bordures de la Gare: les règles citent « E|bord », mais pas « E|hors » (donnees-src/lieux/hautefonte/plan/dehors/zones.json:8). Une fois la carte agrandie, l'emprise des voies ne touche plus le bord: sa grille de fer deviendrait la palissade par défaut.
- Le trajet en tram n'existe pas dans la simulation: le voyage actuel est commun aux deux joueurs (common.phase, voyage/index.ts:1-11) et le rendu du trajet en dépend (src/rendu/moteur.ts:1358).
- Aubrune a déjà payé un grand format: 60 à 90 ms de calcul des bords de sol à l'entrée, texture 769 x 513 (src/rendu/lieu/README.md:213).

### Changements

- `games/la-petite-ligne-2/donnees-src/lieux/hautefonte/plan/lieu.json et plan/dehors/*.json`: Taille 512 x 512, annexe 48, y + 280 sur nœuds, meubles, bâtiments, rails, zones, sols, repères et nature; repère dy ramené à 0. Dans zones.json, ajouter la règle « E|hors »: grille. Par un script jetable, jamais à la main.
- `games/la-petite-ligne-2/donnees-src/lieux/hautefonte/plan/interieurs/{brasserie,siege,siege-cinquieme}.json`: annexe.y à 514 (sous 512), une fois pour toutes: cette place ne doit plus bouger après la première partie jouée (outils/lieu/schema.ts:513).
- `games/la-petite-ligne-2/src/donnees/schemas/lieu.ts`: MAP_MAX_SIDE 512 vers 576; PLACE_BRICK_OBJECTS_MAX 400 vers 1 000; classe « tram » dans EDGE_KINDS (l.262).
- `games/la-petite-ligne-2/outils/plan-vers-lieu.ts`: Ne pas peindre ni étendre l'acte pour une arête « tram » (l.686 et 704). flood accepte plusieurs départs et boucle: quand un bout d'arête tram est atteint, l'autre bout devient un départ, sauf si son verrou est fermé dans le remplissage « verrous fermés ». Ainsi un quartier jamais relié reste une erreur: le contrôle n'est pas affaibli.
- `games/la-petite-ligne-2/outils/lieu/assembler.ts`: eprouverVerrous (l.618-675): mêmes départs multiples sur la grille, sinon les verrous des Arcades et des Hauteurs ne seraient jamais éprouvés.
- `games/la-petite-ligne-2/outils/lieu/valider.ts, outils/lieu/schema.ts, donnees-src/_gabarits/plan/`: Contrôler qu'une arête tram relie deux arrêts existants; gabarit commenté de l'arête. Aucun changement à la règle de l'annexe.
- `games/la-petite-ligne-2/src/simulation/habitants/chemins.ts`: graphRoute: franchir une arête tram par un point « jump », comme une porte. gridRoute: tableaux limités à une fenêtre autour du trajet (la fenêtre de 64 m de l'ADR 0022).
- `games/la-petite-ligne-2/src/simulation/foule/carte.ts`: Exclure « tram » des couloirs piétons (l.240). Ranger rails et portes par secteur, pour que le contrôle croisse comme la surface.
- `games/la-petite-ligne-2/src/rendu/lieu/bords-de-ville.ts et src/atelier/calques.ts`: Ignorer les arêtes tram au sol; les montrer en trait distinct dans l'Atelier.
- `games/la-petite-ligne-2/src/donnees/charger.ts`: Au chargement d'un lieu fabriqué, garder les schémas et sauter crowdChecks, déjà passé à la fabrication; le garder dans les tests et les outils.
- `games/la-petite-ligne-2/src/simulation/noyau/monde.ts, src/simulation/noyau/obstacles.ts, src/sauvegarde/reprise.ts`: Ne créer un état que pour les meubles qui ont une mémoire; empreinte des obstacles calculée sur les seuls objets qui s'ouvrent. À vérifier lecteur par lecteur: certains systèmes peuvent compter sur une entrée vide.
- `games/la-petite-ligne-2/src/reseau/canaux.ts`: PLACE_OBJECTS_STATE_BYTES relevée (environ 128 Kio), sur mesure « au pire » à 1 000 meubles. Aucun message plus gros: les morceaux restent à 16 Kio au plus.
- `games/la-petite-ligne-2/src/rendu/lieu/lieu.ts et src/rendu/moteur.ts`: Ranger les volumes fixes du dehors dans un groupe par tuile (byTile existe déjà, src/donnees/carte.ts), montré avec l'anneau; boîtes d'occultation ajoutées et retirées avec la tuile; matrices figées pour le décor fixe.
- `games/la-petite-ligne-2/outils/lots-lieux.ts, vite.config.ts, docs/plateforme/decisions/0029`: Retirer les « pourquoi » des fiches livrées; budget de fiches-hautefonte revu à chaque quartier selon la règle de l'ADR (relevé + 15 %). Ordre de grandeur final: 2,5 à 3 Mo, moins sans les notes.
- `games/la-petite-ligne-2/tests/{foule-ville,terrasses}.test.ts`: Coordonnées de la Gare en dur vues à la lecture: foule-ville (rectangle y 118 à 132) et terrasses (meubles d'essai en y 102 à 104). Les lire depuis les nœuds du plan. L'essai cité compte 5 tests touchés: je n'ai pas relancé la suite, les 3 autres sont à prendre dans son relevé.
- `games/la-petite-ligne-2/tests/{grands-lieux,etat-lieu,habitants,tailles,plan-vers-lieu,lieu-plan,lots-lieux,poids-paquet}.test.ts`: Nouveaux plafonds; cas neufs: arête tram atteinte, tram verrouillé, quartier non relié refusé, habitant qui change de quartier, carte de 512 x 560, meubles par tuile.
- `Trajet en tram (toutes options): src/etat/joueur.ts, nouveau src/simulation/tram/, src/reseau (prédiction), src/rendu/voyage, donnees/lieux/<lieu>/lignes`: État « en tram » par joueur, horaire en données, corps retiré du monde puis replacé à l'arrêt, scène de trajet locale à une machine. Environ 5 jours, non comptés dans effort_jours.

### Risques

- Plafond de 400 meubles à briques: dépassé avant la fin de la ville même avec les seuls types existants. Sans le relever, la fabrication du deuxième ou troisième quartier s'arrêtera.
- Temps de contrôle à l'arrivée: si l'on garde le contrôle de foule au chargement, une extrapolation grossière donne plus de 10 s sous Node pour la ville entière, donc au-delà des 8 s de l'ADR 0018 sur le PC. Le retirer du chargement est la condition de l'option.
- Images saccadées si les 2 700 objets restent montés d'un coup: coût processeur par image non mesuré sur le PC. À faire avant le deuxième quartier.
- Décalage de la Gare après publication: les positions des joueurs, des objets au sol et des intérieurs sont dans les sauvegardes. Le faire maintenant est gratuit, plus tard il faudra une migration.
- Agrandir la carte change ce qu'on voit aux bords de la Gare: au-delà des palissades, la nature « hors-jeu » plante des arbres (reglages-tuiles.ts, GROUND_LOOKS). Planches de l'Atelier obligatoires aux quatre bords.
- Ce qui pourrait casser Aubrune: PlaceScene par tuile (visée, états de récolte, portes, lampes posées), états de meubles supprimés quand ils sont vides, fenêtre de l'A* dans les pièces, retrait des « pourquoi ». La constante MAP_MAX_SIDE, l'arête tram et les départs multiples ne changent rien à Aubrune: sa carte doit sortir identique à l'octet (pnpm lieu aubrune --verifier).
- Découpage du lot par quartier chargé à l'approche: possible, mais il remplace PlaceContent en cours de partie, vide tous les caches, refait TiledPlace et demande un accord des deux machines avant d'ouvrir le quartier. 6 à 8 jours et des pannes à deux difficiles à reproduire. À ne pas faire sans mesure qui l'impose.
- Relief: un quartier bâti à plat puis relevé de 24 à 30 m plus tard redemandera les planches, l'occultation et les murs. Les Escaliers sont le seul endroit où deux niveaux se rejoignent à pied; les tunnels du tram passent sous des maisons, donc en décor ou en scène seulement (règle « un seul sol praticable par case », ADR 0028).
- Un plan unique pour quatre quartiers: deux sous-sessions ne peuvent pas modifier mobilier.json en même temps. Construire un quartier à la fois, ou découper les fichiers source par quartier.
- Budget des décors d'Hautefonte: porté à 5 Mo pour la ville entière (décision du client du 2026-12-29, ADR 0029 amendé). Les 99 modèles neufs y tiendraient de justesse, quelle que soit l'option (plan/quartiers/README.md, section 4).

### Coût sur la machine

Rien n'a été mesuré sur le PC: les octets sont calculés, les durées extrapolées.
Mémoire centrale: collisions 0,6 Mo, grille des habitants 1,5 à 2,5 Mo, foule 4,6 Mo, terrain, relief et bords de sol quelques Mo; environ 15 à 25 Mo en tout pour la ville. Pic de 6 Mo par recherche de chemin sur grille tant que la fenêtre manque.
Mémoire graphique: inchangée pour les tuiles (6 à 9 dans la vue large selon le plan, quelques-unes de plus dans la marge). Deux textures de la taille du lieu: environ 1,1 Mo et 2,3 Mo.
Par image: pixels et tuiles identiques à aujourd'hui, car chaque machine ne dessine que son quartier (17 800 triangles en médiane par tuile, 8 appels au pire selon le relevé du plan). Le surcoût est au processeur: parcours d'environ 2 700 objets et de leurs boîtes d'occultation, ramené à quelques centaines une fois rangés par tuile.
Hôte: simulation d'un seul lieu, 29 habitants au plus, dont ceux à plus de 28 m des joueurs un pas sur 15. Avec deux joueurs séparés, deux groupes proches au lieu d'un; budget de 2 ms par pas à vérifier.
Chargement: lecture locale de 2,5 à 3 Mo de fiches, bords de sol estimés à 0,2 à 0,3 s sur la machine du relevé (2,9 fois Aubrune), davantage sur le PC. Avec le contrôle de foule retiré, le tout devrait tenir dans les 10 s minimales du trajet en train; à mesurer après les Arcades.
Réseau: canal rapide inchangé (32 mobiles). État du lieu d'environ 80 à 90 Ko en 7 ou 8 morceaux à l'arrivée et toutes les 30 s, soit environ 3 Ko/s en moyenne; bien moins si les états vides disparaissent.
Sauvegarde: environ 120 Ko au plus, pour 1 Mo permis.

### Ce que le jeu y perd

Presque rien, et c'est le principal argument. On garde deux joueurs dans deux quartiers, le halage et les Escaliers à pied, la filature et les rendez-vous, une seule horloge, des habitants qui changent de quartier.
Ce qu'on perd: un premier chargement de la ville plus lourd, même pour qui ne verra que la Gare; la possibilité de livrer un quartier comme un paquet indépendant; et, tant que le relief n'est pas fait, les dénivelés réels entre quartiers (Arcades à +6 m, Hauteurs à +30 m), seulement suggérés par des volumes et des bords.

### Avis de l'instructeur

Oui, c'est la bonne option, à trois conditions. Des lieux séparés obligeraient à simuler, transmettre et rendre deux lieux à la fois (ADR 0018, option C écartée) ou interdiraient aux joueurs de se séparer, ce qui est le ressort du chapitre; ils couperaient aussi le halage et les Escaliers. Les quatre blocages constatés sont des limites d'outillage, pas de modèle.

Conditions:
1. Passer tout de suite à la taille définitive (512 x 512, annexe 48, MAP_MAX_SIDE 576) et décaler la Gare avant toute publication.
2. Traiter dans le même lot le vrai blocage caché, le plafond de 400 meubles à briques, et sortir le contrôle de foule du chargement.
3. Ranger les objets par tuile avant le deuxième quartier.

Je déconseille le découpage du lot par quartier chargé à l'approche: il complique le code qui fait autorité pour gagner un temps déjà couvert par la scène du train. Ne le rouvrir que si une mesure sur le PC, ville entière, dépasse 8 s.

Ordre proposé: a) socle, environ 4,5 jours (décalage 1, annexe 0,5, arête tram dans les outils, les habitants et la foule 2, plafonds et états vides 1): il débloque la construction des Arcades. b) Pendant les Arcades, 4,5 jours (contrôle de foule 1,5, objets par tuile 2, fenêtre de l'A* 0,5, budgets de lot 0,5). c) 1,5 jour de mesures et de planches, dont un relevé F9 chez le client. Le trajet en tram (environ 5 jours) est un chantier à part, nécessaire pour jouer les Arcades mais pas pour les construire.

Relief: bâtir les Arcades et les Quais à plat, et trancher l'ADR 0028 avant de commencer les Hauteurs, pas après. Il tient dans un lieu unique, puisque la simulation reste en plan.

Limites de cet avis: lecture seule, aucun test ni fabrication lancés; les 594 Ko, 1,8 s et 5 tests cassés viennent du constat transmis. À consigner dans un ADR si le manager retient l'option.

## Option B: un lieu par quartier (effort estimé: 47 jours)

### Résumé

1. La ville devient quatre lieux (Gare, Arcades, Quais, Hauteurs), chacun avec son repère, son annexe et ses lots. Les quatre blocages tombent sans décaler la Gare ni toucher au plafond de 512.
2. Le tram réutilise le voyage du train: scène de 17 à 21 s, chargement derrière, arrivée à l'arrêt.
3. B1 (deux lieux actifs): chaque joueur a son lieu, l'hôte simule les deux, l'invité ne reçoit que la tranche du sien. La conception est respectée. Environ 47 jours.
4. B2 (tram pris à deux, comme le train): ADR 0018 inchangé, environ 20 jours, mais la mécanique des Correspondances est vidée et deux critères du cahier tombent (CA-31, CA-H07).
5. Dans les deux cas, il faut créer une notion de « ville » au-dessus du lieu: quêtes, météo, fêtes et habitants sont aujourd'hui rangés lieu par lieu.

### Faits vérifiés

- CORRECTION DU BRIEF: les quartiers ne sont pas reliés que par le tram. Deux passages à pied existent: le halage (Gare et Quais, 284 m) et les Escaliers (Arcades et Hauteurs, 283 m): docs/jeux/jeu-1/refonte/hautefonte/03-quartiers-et-lieux.md:199 à 208, plan/plan.md:52. Le critère CA-H15 (cahier-des-charges.md:975) les mesure. Quatre lieux les coupent en leur milieu.
- Un lieu unique est déjà une décision écrite: D43 (cahier-des-charges.md:1094), 4.12 (cahier:533), 02-gameplay-exclusif.md:94, 05-suite-principale.md:15. Le cahier 0.5 a même retiré l'ancien découpage en quatre quartiers (cahier:1185). L'option B, B1 comme B2, renverse D43.
- L'ADR 0018 a écarté « un lieu par joueur » (option C: deux lieux simulés, deux tranches, prédiction sur une autre carte) comme « non demandé ». La conception le demande maintenant.
- L'ADR 0022, lignes 22 à 25, a déjà écarté pour Aubrune la coupe en lieux (« casse un seul lieu actif dès qu'ils se séparent ») et les sous-lieux (« deux tranches de lieu, plus les transferts »). L'ADR 0028 (proposée), option C1, écarte un lieu par étage à Combe-Veilleuse pour la même raison.
- Un seul champ dit où l'on joue: common.place (src/etat/commun.ts:36). common.place et currentPlace() apparaissent 344 fois dans 136 fichiers de src, dont environ 55 dans src/interface (24 fichiers) et 34 dans src/rendu (17 fichiers). 75 fichiers de test citent common.place.
- La phase et le voyage sont communs aux deux joueurs (src/etat/commun.ts:11 et 36). Pendant « travel », l'horloge s'arrête (src/simulation/noyau/horloge.ts:43) et le système des habitants ne tourne plus (src/simulation/habitants/index.ts, fonction step). Un joueur seul dans le tram figerait donc l'autre.
- Une soixantaine de boucles de la simulation parcourent les deux joueurs, dans 34 fichiers, sans savoir s'ils sont dans le même lieu.
- playersTogether compare seulement x et y (src/simulation/quetes/conditions.ts:32), rayon 6 m (src/simulation/quetes/reglages.ts:43): avec un repère par quartier, deux joueurs dans deux quartiers pourraient être jugés « ensemble ».
- Les mémoires hors état sont gardées par monde et remises à zéro quand le lieu change: habitants (src/simulation/habitants/index.ts:53 à 61), lieux (src/simulation/lieux/index.ts:44), monde (src/simulation/monde/index.ts:66). Alterner deux lieux dans le même monde effacerait les trajets des habitants à chaque pas.
- Réseau: l'invité n'a que le lieu courant (src/reseau/invite.ts:308) et jette tout instantané d'un autre lieu (invite.ts:222 et 288). Le canal rapide porte un seul identifiant de lieu et 32 habitants au plus (src/reseau/canaux.ts:94 et 100), budget 3 072 octets (canaux.ts:45).
- Quêtes: seules celles du lieu courant avancent (src/simulation/quetes/moteur.ts:221 à 224), et une étape ne peut viser qu'un habitant ou un point de son propre lieu (src/simulation/quetes/valider.ts:146, 229 à 237, 464 à 467). La suite « le-bureau-512 », qui traverse les quatre quartiers, serait refusée au chargement.
- Météo tirée avec l'identifiant du lieu (src/simulation/monde/meteo.ts:71 à 76): il pourrait pleuvoir aux Arcades et faire beau à la Gare, même heure, même ville. Les fêtes se lisent aussi dans le seul lieu courant (src/simulation/regles/conditions.ts:211).
- Un lieu n'a qu'une station: un point d'arrivée (src/simulation/voyage/arrivee.ts:34) et un quai (voyage/index.ts:35). En l'état, revenir à la Gare en tram déposerait les joueurs sur le quai 9 bis, pas à l'arrêt.
- Le départ par le quai n'est permis que de 6 h à 20 h (donnees/commun/reglages.json:52 et 53, voyage/index.ts:78) et coûte 2 h de jeu (reglages.json:49). La Ceinture roule jusqu'à 23 h et coûte 10 minutes par tronçon (HF/03, section 3).
- Un habitant qui arrive descend au point d'arrivée du train et repart par le quai du train (src/simulation/habitants/index.ts:339 et 353). Un habitant présent dans deux lieux existe déjà: Anatole a une fiche à Aubrune et une à Hautefonte.
- Une série de meubles n'appartient qu'à un lot: sinon la fabrication s'arrête (« déjà dans le lot de », outils/lots-lieux.ts:72). La série « ville » (81 fiches, 37 Ko compactées, comptées ici) ne peut donc pas servir à quatre quartiers.
- Le chargement d'un lieu relance les contrôles de tout le jeu (src/donnees/charger.ts:497), par tranches de 5 ms (src/donnees/lieux-a-la-demande.ts:13). La foule prend à elle seule environ 1,6 s (ADR 0029, amendement).
- Le plafond de 512 (src/donnees/schemas/lieu.ts:35) n'est utilisé qu'aux lignes 467 et 468 du même fichier, d'après une recherche dans src, outils et tests.
- La sauvegarde garde déjà tous les lieux visités (src/etat/monde.ts, champ places). Le format est contrôlé strictement: un champ « lieu du joueur » facultatif évite de changer DATA_SCHEMA.
- Ce qui exige deux quartiers à la fois: visa-bains (Bains et dépôt, 05:126), alibis (05:251), trois-guichets (siège et imprimerie à 11 h, 05:277), la-filature (06:76), fournisseurs (Bazar et Quais, 06:37), plus le partage libre des quatre visas (05:108) et la journée type (01-vision.md:55).
- Ce qui ne l'exige pas: Midi pile (deux postes dans la même brasserie, 02 section 3) et les Rapprochements (deux pupitres voisins dans les Archives, 02 section 6).
- CA-31 et CA-H07 (cahier:941 et 967): un joueur seul doit pouvoir jouer toutes les étapes sauf conseil, classeur et le train. Un tram pris obligatoirement à deux les contredit.

### Changements

- `COMMUN B1 et B2: donnees-src/lieux/hautefonte-*/ (plan, histoire, lot.json, lieu-du-jeu.json)`: Découper la ville en quatre dossiers. La Gare garde ses coordonnées; décider si elle garde l'identifiant « hautefonte », car les faits d'histoire commencent par ce nom. 2 jours, hors dessin des quartiers.
- `COMMUN: outils/lots-lieux.ts, vite.config.ts, tests/poids-paquet.test.ts, src/donnees/lots.ts`: Lot partagé d'une ville (série « ville », portraits vus dans plusieurs quartiers), budgets par quartier. 1 jour.
- `COMMUN: src/donnees/schemas/lieu.ts, src/simulation/voyage/{index,arrivee,brique}.ts, src/simulation/noyau/monde.ts, donnees/commun/reglages.json`: Plusieurs arrêts par lieu, point d'arrivée selon la ligne, horaires et durée par ligne, ticket, sens unique. Champs facultatifs pour ne pas toucher Aubrune. 3 jours.
- `COMMUN: src/rendu/voyage/{scene,sequence,reglages}.ts`: Scène de tram à la place du train. Travail à faire dans toutes les options, puisque le trajet se joue en scène. 2 jours.
- `COMMUN: src/simulation/quetes/{moteur,conditions,valider,lecture}.ts, src/simulation/regles/conditions.ts, src/simulation/monde/{meteo,index,agenda}.ts, src/donnees/valider.ts`: Notion de « ville » (groupe de lieux): suites qui traversent les quartiers, étapes visant un lieu nommé, météo et fêtes communes. 4 jours.
- `COMMUN: src/simulation/habitants/{index,planning}.ts, src/donnees/schemas/vie-habitant.ts`: Un habitant, un planning, plusieurs quartiers: il monte au tram, disparaît du quartier et apparaît dans l'autre à l'heure dite. Contrôle: jamais présent deux fois. 2 jours.
- `COMMUN: passages du halage et des Escaliers`: Les couper par une porte entre lieux avec chargement, ou les fermer et réécrire CA-H15 et la tournée de Clovis (395 m des Quais à la Gare). 1,5 jour.
- `COMMUN: tests, ADR, recette « ajouter un lieu »`: Tests de ville et de voyage, ADR qui remplace D43. La recette gagne trois étapes: groupe de ville, arrêts et lignes, lot partagé. 2,5 jours.
- `B2 seulement: docs/jeux/jeu-1/refonte/hautefonte/{02,03,05,06}, cahier-des-charges.md`: Passer en variante scène les étapes qui séparent les joueurs, amender CA-31, CA-H07 et CA-H15. 2 jours de game-designer. TOTAL B2: 20 jours.
- `B1 seulement: src/etat/{commun,joueur,monde}.ts`: Lieu, phase et trajet par joueur; météo lue par lieu. 2 jours.
- `B1 seulement: src/simulation/noyau/{pas,systemes,deplacement,obstacles,prediction}.ts et les dossiers de src/simulation`: Séparer les systèmes en « une fois par pas » (horloge, besoins, quêtes) et « une fois par lieu actif », avec une vue du monde par lieu qui ne contient que les joueurs présents. Relire la soixantaine de boucles sur les deux joueurs. 9 jours.
- `B1 seulement: src/reseau/{hote,invite,tranches,canaux,prediction}.ts`: L'hôte envoie la tranche du lieu de l'invité, pas du sien. Lieu de chaque joueur dans le canal rapide, bascule par joueur, événements marqués de leur lieu. 3 jours.
- `B1 seulement: src/rendu, src/interface, src/audio, src/main.ts, src/session.ts`: Lire le lieu du joueur local, ne pas dessiner ni entendre le partenaire absent, dire où il est dans le carnet. 5 jours.
- `B1 seulement: src/simulation/{quetes,scenes}`: Étapes et scènes jouées dans deux lieux à la même minute (rendez-vous double, filature). 3 jours.
- `B1 seulement: src/simulation/briques/dormir.ts, src/simulation/rue/index.ts, src/simulation/quetes/conditions.ts, src/simulation/regles/a-deux.ts`: Actions à deux: dormir dans deux quartiers fait sauter la nuit (cahier:200), « ensemble » exige le même lieu. 1,5 jour.
- `B1 seulement: src/sauvegarde/{sauvegarde,reprise}.ts`: Reprise avec un lieu par joueur, trajet en cours par joueur. 1,5 jour.
- `B1 seulement: tests`: Relire les 75 fichiers qui citent common.place, tests hôte et invité dans deux lieux, coupure et reprise pendant un tram. 4 jours. TOTAL B1: 18 communs plus 29, soit 47 jours.

### Risques

- Les efforts sont des estimations de lecture, dans l'unité des ADR du studio. Rien n'a été essayé. Le champ effort_jours donne B1; B2 vaut 20.
- B1, le plus grave: un système oublié qui lit encore le lieu de l'autre joueur. Rien ne le signale à la compilation, le défaut se verrait en séance (objet pris à distance, habitant qui parle à un absent).
- B1 et Aubrune: tout le noyau est touché, donc Aubrune, déjà jouée, est exposée aux régressions même si elle n'a qu'un lieu actif. Garde-fou: même empreinte d'état avant et après sur une partie d'Aubrune.
- B2 et Aubrune: risque faible si les champs de station et de lignes sont facultatifs. Les deux machines devront avoir la même version, les schémas de messages changeant.
- B1: l'hôte doit charger et contrôler le quartier où part l'invité pendant que son propre joueur joue, par tranches de 5 ms. Sur le PC, des à-coups sont possibles.
- B1: si le chargement dépasse la scène de 17 à 21 s, le joueur arrive en retard sur l'horaire et peut rater un rendez-vous à une minute près. En B2, l'horloge arrêtée protège de ce cas.
- Habitants qui traversent la ville: Clovis, Isma, Valcourt, Philibert, Casimir et Tarride changent de quartier chaque jour (04-habitants.md, « Journée »). En B2, un quartier dormant n'est pas simulé: il faut poser chacun à sa place selon l'heure à l'arrivée. Le moteur sait déjà poser un habitant selon son planning au retour dans un lieu.
- B2: la filature suppose de voir le suspect monter à un arrêt pendant que l'autre guette ailleurs. Seule la variante scène reste possible.
- Quatre lieux ferment la porte aux vues et aux marches d'un quartier à l'autre, et tout agrandissement futur repose la question de la coupure.
- Le budget des décors d'Hautefonte manque de 1,9 Mo (plan/quartiers/README.md, section 4). L'option B n'y change rien: le mobilier de ville est commun aux quartiers.

### Coût sur la machine

Rien n'a été mesuré sur le PC.
Poids par quartier (estimation: environ 2,4 Mo pour les trois quartiers neufs, d'après le facteur cinq du brief, répartis selon le nombre d'objets du plan, 480, 757 et 767): Gare 594 Ko (relevé du brief), Arcades environ 570 Ko, Quais et Hauteurs environ 900 Ko chacun. Le plafond de 600 Ko ne tient donc que pour la Gare et les Arcades. Avec la règle de l'ADR 0029 (relevé plus 15 %), il faut environ 1,05 Mo pour les Quais et autant pour les Hauteurs.
Chargement: 1,8 s sous Node pour la Gare, donc environ 2 à 3 s par quartier à la première visite; durée inconnue sur le PC. Budget: 8 s, couvert par la scène du tram. Ensuite, les fiches restent en mémoire et seul le rendu se reconstruit, à chaque trajet.
Mémoire: un seul lieu rendu par machine en B1 comme en B2, donc pas de doublement en mémoire vidéo. Les fiches des quartiers visités s'accumulent.
Coût par image: inchangé en pixels et en triangles, car le rendu suit la vue. La foule est calculée localement, pour le seul lieu affiché.
Processeur de l'hôte: B2 inchangé. B1 simule deux lieux, jusqu'à 64 habitants au lieu de 32: au pire le double du budget de 2 ms par pas, à mesurer.
Réseau: B2 inchangé. B1 presque inchangé, contrairement à la crainte de l'ADR 0018: l'invité n'a besoin que de la tranche de son lieu. Seul s'ajoute le lieu de chaque joueur. Chaque trajet renvoie une tranche complète, comme aujourd'hui en train.
Gain propre à l'option B: les plafonds de 400 meubles à briques et de 32 habitants comptent par quartier, pas pour toute la ville.

### Ce que le jeu y perd

B1: la continuité à pied. Le halage et les Escaliers deviennent des coupures avec chargement, et la tournée de Clovis est coupée en deux. Le reste de la conception est gardé.

B2, en plus: le cœur des Correspondances (02, section 4), « une ville où l'on est séparés par des minutes et réunis par la parole ».
- Rendez-vous: chacun à un endroit à la même minute, impossible d'un quartier à l'autre.
- Filatures: l'un dans le tram, l'autre à l'arrêt, impossible.
- Étapes à passer en variante scène: visa-bains, alibis, trois-guichets, la-filature, fournisseurs. Elles ont presque toutes déjà une variante écrite, donc l'histoire reste jouable de bout en bout.
- Partage des quatre visas et de la journée type: perdu. Les visas ne tiennent pas en une journée sans se partager la ville (plan/quartiers/README.md, section 3).
- Jeu libre: aucun des deux ne peut changer de quartier sans l'autre. C'est la perte la plus sensible au quotidien.

Ce que B2 garde: Midi pile et les Rapprochements en entier (deux postes dans un même bâtiment), l'énigme de l'Indicateur et des horaires, la Vitrine, le Poste.

### Avis de l'instructeur

Non, l'option B n'est pas la bonne pour la ville entière.

B1 fait payer environ 47 jours, et un risque sur Aubrune, pour retrouver ce qu'un lieu unique donne déjà: deux joueurs éloignés, une seule simulation, une seule tranche. B2 est abordable (20 jours), mais retire à Hautefonte le ressort que le plan nomme lui-même: « se séparer pour de bon » (plan.md:64).

Je recommande de garder un seul lieu (ADR 0022, D43) et de lever les blocages un par un:
- relever le plafond de hauteur pour loger l'annexe: il n'est utilisé qu'à un endroit du code;
- accepter dans l'outil du plan plusieurs départs à pied, un par arrêt de tram;
- décaler la Gare une fois pour toutes et corriger les 5 tests;
- découper le lot de fiches par quartier.
Il restera à écrire un trajet en tram par joueur, nécessaire aussi en B1. Je n'ai ni chiffré ni vérifié cette voie en détail: c'est l'objet des autres options. Le point à prouver en premier est le temps de chargement de la ville entière sur le PC.

Si le lieu unique échouait, le meilleur repli n'est pas quatre lieux mais deux, coupés vers y 256: ville basse (Gare et Quais) et ville haute (Arcades et Hauteurs), avec le tram à deux entre les moitiés. Le halage et les Escaliers restent entiers, et les joueurs peuvent encore se séparer dans une moitié: visa-bains et trois-guichets restent jouables comme écrits. Seraient perdus: alibis, la-filature et fournisseurs. À vérifier: le poids, environ 1,5 Mo par moitié, et un petit décalage de la Gare.

Pour montrer les Arcades vite au client, un lieu de prototype séparé (zone H1b) reste une bonne idée: le plan le recommande déjà (plan.md:1055), à condition de le dire provisoire.

## Option C: un lieu découpé en secteurs chargés à la demande (effort estimé: 1.5 jours)

### Résumé

1. « hautefonte » reste un seul lieu: un état, une horloge, une liste d'habitants, une tranche réseau. Sa carte, ses objets, ses intérieurs et sa foule sont rangés en quatre secteurs (Gare, Arcades, Quais, Hauteurs), chacun avec sa fiche de secteur, son origine et son lot `fiches-hautefonte-<secteur>`.
2. Chaque joueur et chaque habitant porte un champ `sector`. L'hôte garde chargés les secteurs des deux joueurs, plus une version légère (graphe, points nommés) des autres pour les trajets d'habitants. Chaque machine ne dessine que le secteur de son joueur.
3. Le tram est la porte: monter demande le lot du secteur visé, la scène de 15 à 25 s couvre le chargement, puis le joueur est posé sur le quai d'arrivée avec le nouveau `sector`. Un habitant fait de même, sans scène, par un saut de trajet comme ceux des portes.
4. Un secteur sans joueur est libéré: rendu par ResourceTracker (existe), grilles et contenu par un déchargement de `content` (n'existe pas).
5. Variante moins chère: garder des coordonnées globales à la ville et déduire le secteur de la position, comme `interiorAt` le fait pour les pièces. Aucun `sector` dans l'état, mais il ne reste alors guère plus que la grande carte avec un chargement partiel.

### Faits vérifiés

- DÉJÀ TRANCHÉ. L'ADR 0022 a comparé cette option (sa colonne C, « Sous-lieux chargés à la volée, chacun sa grille ») et l'a écartée au profit d'une grille et de tuiles de rendu: docs/plateforme/decisions/0022, tableau l.19 à 26, décision l.29. Raison écrite: deux joueurs éloignés donnent deux sous-lieux actifs, deux tranches de lieu et des transferts aux coutures. Le cahier du tram s'appuie dessus: « le tram relie des zones, il ne charge pas des lieux séparés » (docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md:94).
- CARTE UNIQUE, contenu: `PlaceContent.map` est une seule `MapDef`, « une seule grille pour tout le moteur » (games/la-petite-ligne-2/src/donnees/charger.ts:103). Dans src/, `common.place` apparaît 336 fois, pages de démonstration comprises; hors démonstrations, 79 fichiers de simulation, 17 d'interface, 12 de rendu, 4 de réseau, 4 d'audio, 2 de sauvegarde et 2 d'entrées le lisent.
- CARTE UNIQUE, collisions: `placeBlockers` alloue deux grilles largeur x hauteur par PlaceContent (src/simulation/noyau/obstacles.ts, l.170 à 205) et `currentBlockers` rend une seule grille pour les deux joueurs (l.246 à 251). `movePlayers` la prend une fois pour les deux (src/simulation/noyau/deplacement.ts, vers l.142). Deux secteurs veulent deux grilles par pas.
- CARTE UNIQUE, distances: `separateBodies` et `nudge` écartent joueurs et habitants d'après leurs seuls x, y (src/simulation/noyau/deplacement.ts:182 et 212 à 234). Avec de vraies origines locales, deux personnes aux mêmes coordonnées dans deux quartiers se pousseraient. Même défaut pour `nearRadius`, `greetRadius` et `noticeRadius` des habitants (src/simulation/habitants/reglages.ts) et pour la visée (src/simulation/briques/visee.ts, l.191 et suivantes). C'est l'argument technique le plus fort contre les origines locales.
- CARTE UNIQUE, chemins: l'A* alloue Float64Array x 2, Int32Array et Uint8Array de la taille de toute la carte à chaque appel (src/simulation/habitants/chemins.ts:136 à 152); le graphe passe d'abord (l.156 et 157). Un trajet sans liaison finit en repli de grille puis en ligne droite (l.166). Rien ne relie deux quartiers aujourd'hui.
- CARTE UNIQUE, foule: `crowdGround` couvre toute la carte au quart de mètre, soit 16 octets par case (src/simulation/foule/carte.ts:54, 55 et 104 à 115), et la graine d'un couloir vient de l'identifiant du lieu (src/simulation/foule/index.ts:201). Bon point pour les deux options: c'est une fonction pure de l'heure, sans état ni réseau (en-tête d'index.ts).
- CARTE UNIQUE, zones: le masque « rejoint à pied » part du seul point d'arrivée du lieu (src/simulation/lieux/zones.ts:93). Un quartier atteint par le tram compterait comme fermé.
- PIÈGE COMMUN À TOUTES LES OPTIONS, absent de la liste des blocages: `isStuck` tient pour coincé tout joueur hors des cases reliées au quai d'arrivée (src/simulation/noyau/deblocage.ts:40 à 83), et `createSim` appelle `freePlayer` à la reprise (src/simulation/noyau/pas.ts, l.42 à 46). Une sauvegarde faite aux Arcades ramènerait donc le joueur vers la Gare. La même fonction suit déjà les paires de portes (l.48 à 68): déclarer le tram comme une paire de portes corrige ce cas.
- CARTE UNIQUE, rendu: `loadPlace` monte un seul `TiledPlace` et un seul `PlaceScene` par lieu (src/rendu/moteur.ts:1120 et 1146) et ne reconstruit que si l'identifiant du lieu change (l.1331). Sol, relief et lisières sont calculés pour toute la carte dans le constructeur (src/rendu/lieu/grand-lieu.ts:343, 378 et 389).
- FAUX AMI DES TUILES: sol, bâtiments et végétation sont par tuiles, PAS les objets. `PlaceScene` construit un Object3D par objet de la carte, dès l'entrée et pour tout le lieu (src/rendu/lieu/lieu.ts:190). Avec environ 2 400 objets et figures, c'est là que la grande carte coûterait par image. `byTile` existe déjà pour les ranger (src/donnees/carte.ts:98).
- CARTE UNIQUE, caméra et intérieurs: `Spaces` ne connaît qu'un rectangle de dehors (src/rendu/lieu/espaces.ts:27). Les intérieurs sont fusionnés à la carte par décalage (src/donnees/carte.ts:117), sous le dehors dans la chaîne (outils/lieu/valider.ts, l.101 à 109).
- RÉSEAU: une seule tranche de lieu et un seul `place` par instantané (src/reseau/canaux.ts, FastSchema l.81 à 101; src/reseau/invite.ts:308). Les habitants partent sans identifiant, dans l'ordre des données, 32 au plus (canaux.ts:100). Un `sector` par joueur et par habitant change FastSchema, l'interpolation et la réconciliation.
- SAUVEGARDE: `createPlaceState` crée l'état de tous les objets de la carte à la première visite (src/simulation/noyau/monde.ts:42), `completeMapObjects` les relit tous (src/sauvegarde/reprise.ts:74 à 88) et la reprise charge tous les lieux déjà visités (src/sauvegarde/sauvegarde.ts:98). Sans refonte de ces trois points, une reprise rechargerait toute la ville.
- CE QUI EXISTE ET S'Y PRÊTE: chargement par tranches de 5 ms (src/donnees/lieux-a-la-demande.ts, SLICE_MS; src/donnees/etapes.ts), lots par lieu déclarés en données (outils/lots-lieux.ts), demande anticipée (`foreseenPlaces`, src/simulation/voyage/index.ts), ResourceTracker et anneau de tuiles autour du joueur local (src/rendu/lieu/tuiles.ts).
- CE QUI MANQUE: `PlaceLoader` n'a que request, load, busy et check, donc aucun déchargement (src/donnees/lieux-a-la-demande.ts). `placeSteps` rejoue `allChecks` sur le jeu entier à chaque arrivée (src/donnees/charger.ts:497): quatre secteurs, quatre passages.
- PASSAGE PAR LE TRAM, l'existant: `passDoor` déplace UN joueur sans toucher à l'autre et émet `door_passed` (src/simulation/lieux/portes.ts:130). Le rendu détecte le saut et fait un fondu (src/rendu/moteur.ts:989). Les habitants savent enchaîner des portes par des points `jump` (src/simulation/lieux/traversee.ts:70; chemins.ts). Le voyage en train, lui, exige les deux joueurs et change le lieu commun (`depart`, src/simulation/voyage/index.ts): il ne convient pas.
- DÉCORS: tous les GLB du manifeste sont chargés au démarrage, quel que soit le lieu (src/rendu/lieu/decors.ts:235 et 236). Des secteurs n'y gagnent rien sans un chargement des décors par lieu, travail séparé et utile aux deux options.
- POIDS, cause principale: les notes `pourquoi`, « ignorées du moteur » (src/donnees/schemas/lieu.ts, MapObjectSchema), sont embarquées. Mobilier de la Gare dans la source: 102 167 octets avec, 37 378 sans (-63 %, calcul en lecture seule).
- POIDS, seconde cause: le lot prend tous les JSON du dossier du lieu (outils/lots-lieux.ts:119), dont `plan.json`. Or le carnet n'en lit ni `mobilier` ni `interieurs` (PlanSchema, src/interface/carnet/plan.ts). À Aubrune, ces deux champs font 197 Ko sur 299 Ko compactés.
- TEMPS DE CONTRÔLE: sur 1,8 s annoncées, l'ADR 0029 (l.65) en attribue environ 1,6 à la foule, dans l'environnement de production. La chaîne du plan calcule déjà la foule à la fabrication (outils/lieu/chaine.ts, `fabriquerFoule`).
- DEUX PLAFONDS QUI TOUCHENT AUSSI L'OPTION C, l'état restant unique. (a) 400 meubles à briques par lieu (src/donnees/valider.ts:656): Gare dehors 142, plus 89 Arcades, 122 Quais et 119 Hauteurs parmi les seuls types déjà fichés, soit 472 sans les intérieurs ni les modèles neufs. (b) 64 Kio d'état des meubles (src/reseau/canaux.ts:63): chaque objet, même sans brique, reçoit une entrée vide; les trois quartiers en ajoutent environ 48 Ko.
- PLAFOND DE 512: `MAP_MAX_SIDE` n'est lu que par deux lignes de schéma (src/donnees/schemas/lieu.ts:467 et 468). Je n'ai trouvé aucun autre usage dans src, outils ni tests.
- PRÉCISION SUR L'EMPRISE: la largeur utile n'est pas x 140 à 512. La Gare va de x 0 à 249 (plan.md, 4.1) et son plan fait 224 x 168 avec 18 m d'annexe (donnees-src/lieux/hautefonte/plan/lieu.json). La ville entière demande 512 de large et environ 530 de haut.
- RÉSERVE: `donnees/lieux/hautefonte/` n'est pas dans le dépôt. Il est apparu puis a disparu pendant ma lecture (autre session). La carte de 224 x 186 et 200 688 octets vient de ce passage; je n'ai pas pu y refaire le détail du lot.

### Changements

- `src/donnees/schemas/lieu.ts`: Schéma de secteur (origine, taille, arrêts), carte par secteur, points et quêtes nommés `secteur/point`. Aubrune garde un secteur unique implicite.
- `src/donnees/charger.ts, carte.ts, valider.ts, valider-foule.ts, lieux.ts, seuils.ts, poses.ts`: `PlaceContent.map` devient une table de secteurs, `placeSteps` par secteur. Contrôles qui croisent les secteurs (quêtes, plannings, points) déplacés à la fabrication, la ville n'étant plus jamais entière en mémoire.
- `src/donnees/lieux-a-la-demande.ts, lots.ts, modules-lots.d.ts, src/main.ts, src/session.ts`: Demande et attente par secteur, déchargement (neuf), file d'attente quand l'autre joueur part ailleurs.
- `outils/lots-lieux.ts, vite.config.ts, tests/poids-paquet.test.ts`: Un lot de fiches par secteur et un lot commun à la ville (habitants, dialogues, quêtes), avec leurs budgets.
- `src/etat/joueur.ts, habitants.ts, lieu.ts, monde.ts, src/sauvegarde/reprise.ts, sauvegarde.ts`: `sector` sur chaque corps, objet au sol et meuble posé. État des objets créé secteur par secteur. Migration des sauvegardes d'Aubrune et changement de DATA_SCHEMA.
- `src/simulation/noyau/{obstacles,deplacement,deblocage,monde,prediction,pas}.ts`: Grille par joueur, distances seulement dans un même secteur, déblocage vers l'arrêt du secteur.
- `src/simulation/habitants/{index,chemins,planning,presence,lecture}.ts, src/simulation/lieux/{portes,passage,traversee,chemins,zones,verrous,presents,index}.ts`: Trajets entre secteurs par le tram, habitants d'un secteur non chargé simulés sur graphe seul, zones et masque par secteur.
- `src/simulation/foule/{index,carte,trottoirs,terrasses}.ts, src/simulation/monde/{trains,barrieres,agenda}.ts, src/simulation/vehicules/*`: Foule, rails et rames par secteur. Une rame visible dans deux secteurs doit garder un horaire unique.
- `src/simulation/ (les autres des 79 fichiers qui lisent common.place: briques, quêtes, scènes, commerces, service, logement, pêche, courses, cuisine, élevage, collections, demandes...)`: Passer du lieu au secteur de l'acteur. Relecture un par un; la plupart sont de petites retouches derrière une fonction `sectorOf(world, player)`.
- `src/simulation/tram/ (neuf), src/simulation/voyage/index.ts, src/etat/joueur.ts, src/simulation/noyau/{entrees,evenements,systemes}.ts`: État de tram par joueur (à bord, arrivée prévue), horaire, montée et descente, attente du secteur. Nécessaire dans TOUTES les options, hors l'attente du secteur.
- `src/reseau/{canaux,tranches,invite,hote,interpolation,prediction,reglages}.ts`: Secteur dans FastSchema et dans les tranches, coupure de l'interpolation et de la prédiction au changement de secteur, purge des instantanés du seul joueur local.
- `src/rendu/moteur.ts, src/rendu/lieu/{lieu,grand-lieu,espaces,description,recoltes}.ts, rendu/foule, personnages, signes, rue, service, gestes`: Clé de construction lieu + secteur, échange de secteur pendant la scène du tram, personnages d'un autre secteur non dessinés.
- `src/interface/carnet/{carte,plan,lectures}.ts, hud, deco, rue, service; src/audio/{sol,espace,tenus}.ts`: Carte de la ville assemblée depuis quatre plans, position du partenaire dans un autre secteur, sons limités au secteur local.
- `outils/plan-vers-lieu.ts, outils/lieu.ts, outils/lieu/{schema,source,valider,composer,assembler,chaine,coherence,operations,immeubles}.ts, donnees-src/lieux/hautefonte/plan/`: Un sous-plan par secteur, remplissage depuis l'arrêt de chaque secteur, contrôle des liaisons de tram, annexe par secteur. La Gare garde ses coordonnées: c'est le seul gain net pour la chaîne.
- `src/atelier/{donnees,monde,main,places,calques,planche}.ts, outils/atelier/{pilote,serveur,enregistrement,controle,journee,graphe}.ts, outils/coherence.ts, outils/analyse/*`: Choix du secteur dans les commandes, écriture dans le bon sous-plan, planche de la ville assemblée.
- `tests/ (neufs et repris), docs/plateforme/decisions/ (nouvel ADR)`: Deux joueurs dans deux secteurs avec un invité lent, dix allers-retours sans fuite, reprise dans un secteur, tailles réseau, Aubrune inchangée. L'ADR doit remplacer le point 1 de l'ADR 0022.

### Risques

- Les origines locales cassent en silence tout calcul de distance qui oublie de comparer les secteurs (se pousser, saluer, viser, agir à deux). Un oubli ne plante pas: il se voit en partie, à deux.
- L'hôte ne profite pas du découpage quand les joueurs sont séparés, cas voulu par le cahier: il tient deux grilles et les habitants de toute la ville. Si le PC héberge, la machine la plus faible porte ce cas.
- Fuites et chargements en pleine partie: chaque trajet de tram libère et reconstruit un quartier. Le relevé du README du rendu pour Aubrune (60 à 90 ms de lisières, 30 à 90 ms de rives) laisse attendre un à-coup de l'ordre de 100 ms par trajet, à cacher sous la scène. La grande carte ne le paie qu'une fois, à l'arrivée du train.
- Scène du tram sautée ou machine lente: le joueur attend son quartier alors que l'horloge commune avance. Les rendez-vous se jugent à une minute de jeu près.
- Filatures: un suspect monte dans un secteur et descend dans un autre. Sa position doit rester juste chez l'hôte même si aucun des deux secteurs n'est dessiné.
- Vues entre quartiers: le Rempart regarde les voies de la Gare, la Corniche et le belvédère regardent les Arcades. Avec des secteurs séparés, il faut un décor peint ou un doublon du voisin.
- CE QUI CASSERAIT AUBRUNE: le changement de forme de `PlaceContent.map`, de l'état des joueurs et du message rapide touche tout le jeu livré. Parades: secteur unique implicite, migration des sauvegardes 0.22.0, carte fabriquée identique à l'octet, invités et hôtes à la même version.
- Contrôles de contenu affaiblis au chargement: une quête qui cite un point d'un quartier absent ne peut plus être vérifiée en jeu, seulement à la fabrication.
- Le blocage de la reprise au quai de la Gare (`isStuck`), les 400 meubles à briques et les 64 Kio d'état restent à traiter: les secteurs ne les règlent pas.

### Coût sur la machine

Aucune mesure neuve et aucun relevé F9 d'Hautefonte n'existe. Ce qui suit est calculé d'après le code, sauf mention « relevé ».

PROCESSEUR GRAPHIQUE, le vrai goulot du PC: gain nul ou presque. Le coût suit les pixels (ADR 0023, relevé F9: contour 12,8 ms et scène 10,8 ms avec 25 000 triangles). Les deux options montrent la même vue et les mêmes 6 à 9 tuiles (relevé des quartiers: 110 000 à 160 000 triangles pour un budget de 350 000).

PROCESSEUR CENTRAL PAR IMAGE: gain réel, mais accessible sans secteurs. La grande carte ferait tenir environ 2 400 objets dehors dans la scène, contre 480 à 800 par secteur. Aubrune en porte 784, intérieurs compris, et le client l'a dite fluide. Ranger les objets par tuile donne le même effet. S'y ajoutent les empreintes qui parcourent tous les objets (`signatureOf` à chaque demande d'obstacles, `harvestSignature` à chaque image): plusieurs parcours de 2 400 objets par pas, à mettre en cache une fois par pas dans le budget de 2 ms.

MÉMOIRE: environ 110 octets par case (foule 16, lisières et rives 70 environ, divers). Ville 512 x 530: 271 000 cases, soit environ 30 Mo. Un secteur: 40 000 à 55 000 cases, soit 5 à 6 Mo. Gain d'environ 25 Mo, moitié moins chez l'hôte si les joueurs sont séparés. Les textures de sol de la ville font environ 3 Mo. Les décors ne changent pas: tous les GLB se chargent au démarrage.

CHARGEMENT: sol et relief de la ville, 0,25 à 0,5 s une seule fois (Aubrune relevée à 90 à 180 ms pour 98 000 cases). Contrôle de la foule: 1,6 s pour la Gare, donc plusieurs secondes pour la ville si rien ne change, mais presque rien s'il passe à la fabrication. Le trajet en train dure 10 s au moins.

POIDS: les cinq fois annoncées (environ 3 Mo) comptent les notes et le plan de travail. Sans `pourquoi` et avec un `plan.json` réduit à ce que lit le carnet, j'estime la ville entière entre 0,6 et 0,9 Mo, à confirmer par une fabrication. C'est l'ordre de grandeur du lot de la Gare seule aujourd'hui.

RÉSEAU: aucun gain, état unique et 32 habitants au plus dans les deux cas; quelques octets de plus par instantané pour le secteur.

### Ce que le jeu y perd

- La continuité: on ne voit plus d'un quartier à l'autre (Rempart vers les voies, Corniche et belvédère vers les toits des Arcades), sauf décor de remplacement.
- Une future liaison à pied entre quartiers (les 140 marches des Escaliers, par exemple) deviendrait une coupure au lieu d'un chemin.
- Le tram qu'on suit des yeux d'un quartier au suivant, et qu'un joueur dehors verrait passer avec l'autre à bord, s'arrête au bord du secteur.
- Le choix de sauter la scène du tram quand la machine n'a pas fini de charger.
- Du temps de production: ce chantier passe avant le premier quartier visible et ne montre rien de neuf aux joueurs.
Le jeu ne perd pas l'essentiel: être dans deux quartiers différents, les rendez-vous et les filatures restent possibles. Mais la grande carte les permet déjà, sans rien ajouter au réseau.

### Avis de l'instructeur

Non, l'option C n'est pas la bonne aujourd'hui. Je recommande UNE SEULE GRANDE CARTE, avec quelques corrections ciblées. C'est la décision déjà prise par l'ADR 0022, et rien de ce que j'ai lu ne la contredit.

Pourquoi: le secteur apporte environ 25 Mo de mémoire et moins d'objets dans la scène, mais rien sur les pixels, qui limitent le PC. Le gain sur les objets s'obtient en les rangeant par tuile. En échange, C touche la forme de la carte, l'état, le réseau, la sauvegarde et une centaine de fichiers, dont tout Aubrune.

À faire à la place, dans cet ordre:
1. Porter `MAP_MAX_SIDE` à 576 et décaler la Gare de +280 maintenant: Hautefonte n'est pas livrée, aucune sauvegarde de joueur n'en dépend. Faire lire aux 5 tests les points nommés plutôt que des coordonnées.
2. Déclarer le tram comme une liaison: paires d'arrêts sur le modèle des portes et arêtes `tram` du graphe, suivies par `plan-vers-lieu.ts`, `deblocage.ts`, `zones.ts` et les trajets d'habitants. Cela lève le blocage 2 et le retour forcé à la Gare à la reprise.
3. Alléger le lot: retirer `pourquoi`, réduire `plan.json` à ce que lit le carnet, passer le contrôle de la foule à la fabrication. Puis reposer le plafond de l'ADR 0029 sur un relevé.
4. Ranger les objets de `PlaceScene` par tuile, calculer les empreintes une fois par pas, ne plus créer d'état pour un objet sans brique, revoir le plafond de 400 meubles à briques.
5. Écrire le tram par joueur: même travail dans toutes les options, non compté ici.

Effort: 1,5 jour pour C contre environ un tiers de jour pour les points 1 à 4, soit 4 à 5 fois moins. C'est mon temps de travail d'agent, estimé, essais et relances de tests compris; ce ne sont pas des jours-homme. La construction des quartiers et les relevés chez le client n'y sont pas.

Quand revenir à C: si un relevé F9 sur le PC, avec les Arcades construites et les points 3 et 4 faits, montre encore un temps processeur ou une mémoire hors budget. Dans ce cas, prendre la variante à coordonnées globales, jamais les origines locales. Construire la grande carte ne ferme pas cette porte: ses quartiers sont déjà des zones séparées dans le plan.

Non vérifié: aucun test, aucune fabrication ni mesure (consigne de lecture seule). Les deux chiffres à confirmer en premier sont le poids du lot allégé et le temps par image avec 2 400 objets.

