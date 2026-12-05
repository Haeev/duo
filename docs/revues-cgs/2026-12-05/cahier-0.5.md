# Relecture indépendante du cahier des charges 0.5 (La Petite Ligne, refonte)

| Champ | Valeur |
|---|---|
| Relecteur | game-designer (relecture indépendante, n'a pas écrit le cahier) |
| Document relu | `docs/jeux/jeu-1/refonte/cahier-des-charges.md` v0.5, en entier (1158 lignes) |
| Méthode | `design-review` et `review-all-gdds` (méthode seulement, le manuel du studio prime); sondage contre `hautefonte/` (03, 05, 06, 10, `plan/plan.md`), `combe-veilleuse/` (05, 06), `decisions-cahier-0.5.md` (section 11), `economie-aubrune.md`, ADR 0026 et 0027, `revues-cgs/2026-12-05/equilibrage.md`, `donnees/lieux/aubrune/carte.json`; comparaison des sections 1 à 6.4 avec `git show 3b76fa19:...` (0.4.2) |
| Numéros de ligne | ceux du fichier du cahier tel que lu dans ce worktree |
| Le cahier n'a pas été modifié | oui |

## Verdict

**À corriger avant de confier H0 et H1 bis à une équipe; le prototype H1 (gare, parvis, rue, commerce, une étape) peut démarrer dès que les constats 1 et 3 ont une phrase de réponse.**

- Aubrune: aucune règle publiée n'est changée par mégarde. La comparaison 0.4.2 contre 0.5 des sections 1 à 6.4 ne montre que des changements annoncés (D26 à D31, D48 à D50, D52 savon 1,3 vers 1,25, D53 Échap, fiche 6.0, formules 4.13, tableau 4.1 bis). Un seul effet de bord à surveiller: la phrase « exceptions justifiées: le train, le repas spécial et les quatre scènes de dénouement » (0.4.2) est remplacée par le plafond ⚑ d'Aubrune à 2 (constat 12).
- Le gros du risque est ailleurs: le cahier mélange des chiffres de départ de trois dates (modèle d'économie ancien, modèle réparé du 5 décembre, plan de Hautefonte du 5 décembre) sans dire lequel prime. Deux trous bloquent un développeur ou un équilibrage de Hautefonte (constats 1 et 2). Les huit signaux de la métropole sont cohérents entre eux, mais trois n'ont aucun critère d'acceptation et un chiffre (quatre niveaux) contredit le plan (cinq).
- Compte: 2 bloquants, 9 importants, 9 mineurs.

---

## Bloquants

### 1. L'horloge ne laisse pas marcher dans Hautefonte: les horaires, les alibis et les rendez-vous du cahier sont faux à l'échelle du plan

- **Ligne du cahier**: 494 (lieu fermé, « un rendez-vous manqué est reporté au lendemain, même heure »), 726 (signal 7), 933 et 934 (CA-H01, CA-H02), 985 (H1); aussi 6.5 ligne 694 (« 28 à 32 journées »).
- **Preuve**: `hautefonte/plan/plan.md` section 2 et section 6: une minute de jeu fait 2,1 s réelles, soit 3,1 m de marche (125 s par heure, 1,5 m/s). Le dossier `03` compte « 90 m par minute » et range les trajets en minutes de jeu. Résultat mesuré au plan: halage 303 m = 1 h 37 de jeu (le dossier dit « 5 minutes »); porte de l'autorail à la consigne 13 min; hall au siège 27 min; Corbière « poste vers 6 h 55 et entre pour 7 h » (79 m) = 25 min; la nuit de la voie, 195 m = 1 h 02, départ à 4 h 05 et non 4 h 50. Les actes à pied: acte 1 = 8 h 53 de jeu de marche, acte 3 = 9 h 19 (plan section 7). Le plan relève 15 incohérences avec `03` (section 10 du plan) dont aucune n'est reprise dans le cahier, qui dit pourtant « le dossier fait foi pour le détail » (ligne 682).
- **Pourquoi c'est bloquant**: (a) CA-H02 (les trois alibis de l'étape 24 « se confrontent à la grille sans autre information ») ne tient que si les temps de marche des alibis sont comptés à l'horloge du jeu; le test de données ne vérifie que la grille du tram. (b) Avec 3 m par minute, une étape à horaire fixe ou un commerce qui ferme manquent presque à chaque fois, et la règle de la ligne 494 (reporter au lendemain) transforme la ville en file d'attente. (c) Le développeur de H1 bis ne sait pas s'il doit croire le plan ou le dossier 03. Le cahier ne tranche que par une cellule de tableau (signal 7, « recalés au plan »).
- **Correction proposée**: ajouter une règle générale en 4.11 ou 6.5: « tout trajet à pied se dit en mètres et en secondes réelles; tout horaire d'étape est calé sur le temps de marche mesuré du plan; le plan (`hautefonte/plan/plan.md`) prime sur `03` pour les distances et sur `05` pour les heures, la liste des 15 incohérences est reportée dans `03` et `05` avant H1 bis ». Ajouter à CA-H02 « et aux temps de marche du plan (test de données, trajets du graphe) » et à CA-H04 « un horaire de rendez-vous tient compte de la marche depuis le point précédent ». Décider aussi si la marche est elle-même un coût accepté (le plan dit qu'elle consomme 7 à 9 heures de jeu par acte: l'histoire s'étale sur plusieurs journées), ou si l'on raccourcit la ville.

### 2. Revenus, épargne et puits de Hautefonte: la cible est chiffrée avec une épargne qui n'existe pas à l'arrivée et ne se tient pas

- **Ligne du cahier**: 358 à 363 (revenu par joueur, ancien modèle), 394, 395 (cibles), 886 et 943 (CA-13, CA-H11), 1096 (Q10).
- **Preuves**:
  - La ligne 395 demande des puits de « 5 000 à 6 000 € » pour absorber « sur 25 à 30 jours le revenu plus l'épargne (environ 2 800 € après la maison) ». Or 150 à 190 € par jour sur 25 à 30 jours font déjà 3 750 à 5 700 €, plus 2 800 € = 6 550 à 8 500 €. Les deux bornes se contredisent d'environ 1 500 à 2 500 €.
  - Le 2 800 € vient de `equilibrage.md` I1: c'est le solde **inemployé des jours 34 à 56 d'Aubrune une fois la maison finie**. À l'arrivée à Hautefonte (fin de l'acte 3, jour 17 environ), le duo médian n'a pas fini la maison (étage au jour 34, troisième pièce au 21) et a donc nettement moins de liquide; il lui reste même 1 250 € de maison à payer à Aubrune (450 + 800), qui concurrencent les puits de la ville. La somme à absorber à l'arrivée est à recalculer, pas à reprendre.
  - Deux revenus de référence d'Aubrune coexistent sans réconciliation: 4.6 donne 39,50 à 41,10 € par joueur et par jour (soit 79 à 82 € pour le duo, lignes 358 à 363) et la ligne 394 donne 124 à 130 € pour le duo (modèle réparé). Écart de 50 %. La phrase de la ligne 380 (« le passage à l'euro divise tous les montants par dix sans changer les rapports: les jours du tableau sont les mêmes qu'en version 0.1 ») est périmée: les jours ont été recalculés le 5 décembre.
  - La simulation actuelle de Hautefonte donne 26,9 € par joueur et par jour (53,8 pour le duo), soit 2,4 fois moins qu'Aubrune (`decisions-cahier-0.5.md` ligne 29). Le cahier le dit, mais CA-H11 exige 1,2 à 1,5 fois sans dire quelle référence d'Aubrune (127 € par jour de jeu? par minute réelle? la nuit jouable compte-t-elle?). Les deux unités (« par minute réelle » ligne 392 et ligne 528, « par jour de jeu » ligne 394) ne sont pas équivalentes: un jour de jeu fait 30 minutes de jour plus 20 de nuit, et le duo ne joue pas la nuit de la même façon à Hautefonte (tram jusqu'à 23 h, bals).
- **Correction proposée**: écrire la cible en une seule unité (euros par heure réelle de jeu, duo médian, mesurés sur les mêmes profils et la même graine); fixer la référence d'Aubrune à une seule valeur (le modèle réparé, 124 à 130 € par jour de jeu, ou sa conversion en heure réelle) et supprimer ou marquer « archive » le tableau 358 à 363; remplacer « 2 800 € après la maison » par « épargne médiane mesurée à l'arrivée à Hautefonte, par la simulation, et maison d'Aubrune à moitié payée »; fixer la somme visée (revenu x durée + épargne mesurée) au lieu de la fourchette 5 000 à 6 000 €. À faire au jalon H0 avant d'écrire un prix.

---

## Importants

### 3. Angle de caméra et lecture de la rue: le cahier a deux textes contradictoires et un chiffre faux sur les niveaux

- **Ligne du cahier**: 722 (signal 3: « façades de quatre niveaux au moins »), 944 (CA-H12 « sous quatre niveaux »), 985 et 1097 (H1 et M1: « la rue témoin tranche l'angle », « 52 degrés dans `reglages.ts` »), 512 (4.12), 716 (6.5).
- **Preuves**: l'ADR 0027 (2026-12-05, proposée) mesure l'angle: **50 degrés** à 18 m et 28 m, 39,6 degrés à 8 m; le 52 est la hauteur de la lumière de nuit, pas la caméra. Le plan (section 2 et section 4) et l'ADR bâtissent les rues sur **cinq niveaux, corniche à 17 m**; quatre niveaux (13,8 m) ne « sortent » pas du cadre à 18 m (13,8 x 0,64 = 8,8 m d'image pour 10,1 m de haut), contrairement à ce que dit la phrase d'ouverture de 6.5 pour cinq niveaux. Toujours dans l'ADR: une façade de 17 m cache 14,3 m de sol; une rue de 14 à 18 m vue en travers est cachée à 80 à 100 % à tous les zooms. Le fondu actuel (décision du client du 11 novembre, « le meilleur », à ne pas remplacer par une ellipse) coûte +4,8 millions de lectures; la coupe pochée de l'ADR demande l'accord du client.
- **Pourquoi c'est important**: le cahier laisse croire qu'on peut encore changer l'angle et qu'une « rue témoin » le décidera; le développeur de H1 doit en réalité choisir entre trois traitements de l'occultation (fondu, coupe pochée, façades peintes) et le cahier ne dit pas qui décide ni sur quoi. La règle « les deux joueurs se retrouvent en moins de 2 s » (ligne 729) est en conflit direct avec l'ADR pour toute rue en travers.
- **Correction proposée**: fermer M1 par « 50 degrés mesurés (ADR 0027); l'angle n'est pas à l'ordre du jour, E rejetée »; remplacer « quatre niveaux » par « cinq niveaux, corniche à 17 m » aux lignes 722 et 944, ou garder quatre comme plancher et dire que le gabarit nominal est cinq; écrire en 6.5 la question réellement ouverte: « fondu (validé) contre coupe pochée (accord client), tranché par la rue témoin côte à côte (ADR 0027) »; ajouter un critère mesurable à CA-H13 sur la rue en travers (part de la rue lisible au zoom de jeu).

### 4. Arbitrage d'argent entre lieux: la règle des 1,5 fois a des trous qu'une boucle peut exploiter

- **Ligne du cahier**: 382 à 388, 527, 938 (CA-H06), 241 (Beau parleur), 313 (besoin du jour).
- **Preuves**: la formule `min(prix affiché, 1,5 x meilleur rachat du lieu d'origine)` ne dit pas: (a) si le **besoin du jour** (+50 %, ligne 313) et le bonus **Beau parleur** (+10 %, ligne 241) s'appliquent avant ou après le plafond: s'ils s'ajoutent après, un œuf d'Aubrune (1,00 € au fournil) peut atteindre 1,40 x 1,5 x 1,1 = 2,31 € à Hautefonte, soit 2,3 fois son meilleur prix d'origine; (b) ce qu'est un « lieu d'origine » pour un objet produit à plusieurs endroits (poisson, bûche, pierre, fleurs, œufs dans un lieu autre qu'Aubrune): CA-H06 est donc intestable faute d'un champ `origine` dans les fiches d'objets; (c) les **plafonds par commerçant et par jour de Hautefonte**, que la ligne 386 présente comme « la vraie borne », n'existent pas encore (les prix de HF/08 sont à refaire, ligne 395). Un trajet coûte 2 h de jeu, soit 4 minutes réelles seulement: un duo qui produit à Aubrune à bas coût et vend à 1,4 fois en ville gagne sur chaque aller-retour tant que les plafonds de ville ne sont pas écrits. Stratégie dominante probable une fois Hautefonte ouvert: produire à Aubrune (potager, poules, pêche) et vendre en ville.
- **Correction proposée**: ajouter à 4.13 « le plafond de 1,5 fois s'applique au prix final payé au joueur, besoin du jour et bonus compris »; ajouter à chaque fiche d'objet un champ `origine` (liste de lieux) et dire que la règle vaut pour le meilleur rachat parmi ses lieux d'origine; faire des plafonds par commerçant de Hautefonte une livraison obligatoire de H0 (liste jointe à la simulation), exprimés en euros par jour, au plus ceux d'un commerce comparable d'Aubrune multipliés par 1,5.

### 5. Les durées estimées de la version 1 de chaque lieu sont sous l'objectif de 15 heures

- **Ligne du cahier**: 19, 1058 (D38), 1099 (M3), 694 et 706 (6.5), 749 et 763 (6.6).
- **Preuves**: Hautefonte version 1 = suite principale 9 h 14 + les trois suites de la version 1 (Bazar 75 min, Aubier 90 min, feuilleton 75 min = 4 h, `hautefonte/06` ligne 25) = 13 h 14, avant mécaniques manquantes. Combe-Veilleuse version 1 = 7 h 20 + environ 4 h 23 à 4 h 53 de suites + le Dernier bal = 12 h 43 à 13 h 15 (`combe-veilleuse/06`); le 14 h 17 de M3 couvre les huit suites. Aucun des deux lieux n'atteint les 15 heures « au moins » en v1. D38 dit « rien n'est coupé ni allongé avant la mesure », mais la 1.0 d'un lieu est promise à 15 heures (ligne 19) et la difficulté 6.7 s'appuie dessus.
- **Correction proposée**: écrire en 6.5 et 6.6 « durée estimée de la version 1: 13 h 14 (Hautefonte) et environ 13 h (Combe); l'objectif de 15 heures vaut pour la 1.0 du lieu, après la Bêta et ses suites en plus », ou ajouter l'écart au volume d'écriture de la fiche d'ouverture (point 10). Le client lit aujourd'hui « 15 h par lieu » partout.

### 6. L'autorail de 5 h 12: règles contradictoires entre 4.1, 4.1 bis, 6.1 et 6.6

- **Ligne du cahier**: 142, 157 à 159, 594, 739, 788.
- **Preuves**: 6.1 (ligne 594): « le 5 h 12 ne s'arrête que dans une halte en service »; 6.6 (ligne 739): à Combe-Veilleuse « l'autorail crème passe sans s'arrêter: la halte n'est pas en service », et le fantasme de la ligne 737 repose sur « le train qui ne s'arrête jamais. Et un soir, il s'arrête ». Mais le tableau 4.1 bis (lignes 157 à 159) fait **arriver** le voyageur de Hautefonte à Combe par l'autorail de 5 h 12 à 6 h 30, dès le prologue, et la ligne 788 fait « repartir et s'effacer » l'autorail à l'arrivée. La durée « 2 h » de 4.1 et le trajet de nuit de 1 h 18 ne se raccordent que par la mention « quelle qu'elle soit », sans dire quel est l'horaire de passage de l'autorail à Combe la nuit. Le tableau dit aussi que l'autorail prend « toute halte en service » mais Combe n'est pas en service avant l'acte 5.
- **Correction proposée**: une phrase en 6.6: « le 5 h 12 de Combe est un train qui ne s'arrête pas à 5 h 12 (il passe en haut du col); l'autorail de voyage de 6 h 30 est un autre horaire, qui dépose et ne repart pas, et ne prend personne avant l'acte 5 » (ou l'inverse), et le même énoncé en 4.1 bis.

### 7. A06: la commande du lundi est dite « appliquée » alors que le cahier affirme ne pas toucher Aubrune

- **Ligne du cahier**: 160 (Omnibus dans le tableau 4.1 bis), 710, 1092 (A06), 1093 (A22), 1147 (historique 0.5: « aucune règle ni aucun chiffre d'Aubrune publiés ne change »).
- **Preuves**: 6.5 (ligne 710): la commande du Service des haltes du lundi, 3 à 5 lignes « à livrer à Aubrune », est « appliquée en attendant le client pour sa partie Aubrune ». 14.2: « appliquée par le manager ». Livrer à Aubrune demande un trajet de 2 h dans chaque sens, des répliques de Firmin, d'Odette et de Solange et l'Omnibus du samedi: tout cela est un changement d'Aubrune publiée. A22 dit pourtant « en attendant, aucun texte d'Aubrune ne change ».
- **Correction proposée**: choisir. Soit la commande du lundi est livrée à Hautefonte même (Service des haltes sur place, aucune ligne d'Aubrune touchée) en attendant A06; soit le cahier retire « appliquée » et dit « proposée ». Retirer aussi l'Omnibus du tableau 4.1 bis tant qu'A06 est ouverte, ou le marquer « proposé » dans la cellule.

### 8. « À deux » en pratique: décisions à deux, Rapprochements et perception des esprits contredisent « toute étape non ⚑ se franchit seul »

- **Ligne du cahier**: 93 à 98 (2.1), 481 (décisions à deux), 919 (CA-31), 933 à 945 (CA-H03, CA-H07), 743 (6.6 règle des deux).
- **Preuves**: (a) 4.10 dit « un choix que les deux doivent valider du même côté »; HF/05 section 9 en compte trois pour la suite principale de Hautefonte; ces choix ne sont ni ⚑ ni dotés d'une règle en solo (que se passe-t-il si l'autre est ailleurs, ou en retard?). La partie se fige si l'un part (ligne 93), donc ce n'est pas un blocage, mais un choix « du même côté » n'est défini que pour deux; (b) CA-H03: « une validation exige une sélection de chacun », alors que CA-H07 demande qu'un robot seul joue toutes les étapes non ⚑ de bout en bout. HF/02 ligne 209 donne la variante solo (passer d'un pupitre à l'autre, 20 secondes), mais CA-H03 ne la teste pas; (c) à Combe, « tout ce qui demande de percevoir un esprit se fait à deux » (ligne 743), toute scène de nuit avec un esprit demande les deux porteurs, et les 14 Veillées d'interprète le demandent aussi: le plafond de 20 étapes ⚑ ne compte donc pas ces cas et CA-31 (« chaque étape non ⚑ peut être franchie seul ») est faux pour Combe; CA-C07 teste « un robot à deux » seulement.
- **Correction proposée**: ajouter à 4.10 la règle solo des décisions à deux (par exemple: « le joueur présent choisit, l'autre confirme à son retour, ou la décision attend sa venue sans coût »); ajouter à CA-H03 la variante solo et sa durée; réécrire 2.1 pour Combe: « chaque scène ⚑ ou de perception est comptée dans les 20; hors perception, tout se joue seul ».

### 9. Critères d'acceptation incomplets, contradictoires ou non testables

- **Ligne du cahier**: 920 à 962 (CA-H, CA-C), 716 à 729 (les huit signaux).
- **Constats**:
  1. **Signaux sans critère**: les signaux 6 (anonymat: une réplique de foule sur trois ignore le joueur), 7 (échelle par le temps) et 8 (vue d'arrivée) n'ont aucun CA-H. Le signal 2 est couvert par CA-H08 mais le critère est trivialement vrai (la Ceinture part toutes les 12 minutes de jeu, soit toutes les 25 s réelles, `03` section 3, donc au moins deux trams par minute réelle à chaque arrêt): il ne discrimine rien. Proposition: CA-H14 (anonymat: sur 100 passants interrogés, 30 à 40 % de répliques qui ignorent le joueur, test de données), CA-H15 (le plus court trajet à pied entre deux quartiers dure plus de 3 minutes réelles, test sur le graphe du plan, déjà satisfait: 3 min 22 s et 3 min 09 s), CA-H16 (le premier matin, la scène d'arrivée enchaîne ses cinq plans dans le temps écrit); pour le signal 2, passer à « au moins 3 véhicules visibles par minute réelle sur la place de la Gare » (la mesure C4 de HF/10, ligne 173).
  2. **CA-H08** exige 14 passants à midi et à 18 h sur les deux places; HF/10 C3 (ligne 170) donne Arcades 12 à 20 à midi, et pour la Gare des pointes à 7 h 30 à 9 h et 17 h 30 à 19 h (« 8 à 14 au creux », donc à midi). Les deux textes se recouvrent mal: aligner CA-H08 sur C3 (par place et par heure) ou changer C3.
  3. **CA-C01 contre CA-C04**: C01 interdit à une entité de « se déplacer jamais vers un joueur »; C04 interdit seulement de se diriger vers un joueur « à plus de 1,5 m/s ». Ligne 786 et ligne 741 disent « jamais ». Supprimer la tolérance de C04.
  4. **CA-C05** renvoie à « un seuil fixé par le directeur artistique »: non testable tant qu'il n'est pas écrit. Le fixer dans le cahier ou dans la fiche d'ouverture de Combe et le citer.
  5. **CA-H06**: voir constat 4 (champ `origine`).
  6. **CA-H13** repose sur « un testeur qui ne connaît pas la capture » sans protocole (qui, combien, quel écran, quel codage de la réussite): écrire le protocole (5 captures, 1 testeur, 2 s au chronomètre, réponse écrite) en une ligne, comme le fait CA-H09 pour le F9.
  7. **CA-13** (ligne 886) nomme `refonte_besoins_economie.py` pour « les tableaux de 4.4 et 4.6 », mais les jours de la maison viennent de `economie_aubrune.py` (ligne 376): citer les deux.
  8. **Numérotation**: CA-34 et CA-35 viennent après CA-38 (lignes 928 et 929); CA-36 à CA-38 sont rangés dans « Narration ». Ranger par numéro ou renuméroter.

### 10. Préséance plan contre dossier, et ce que le plan a déjà fait bouger

- **Ligne du cahier**: 682, 733, 568 (6.0 point 2), 953 à 961.
- **Preuves**: le plan (`plan.md`) change des chiffres du dossier 03 (siège à 84 m du hall au lieu de 40 m, quai 9 bis 47 m au lieu de 110 m, Ceinture « dans le sens inverse des aiguilles », tour hertzienne et tour de l'Horloge placées autrement) et son statut est « version 1, papier, à relire par le manager puis à montrer au client ». Le cahier 6.5 ne le cite pas dans ses sources et dit « le dossier fait foi pour le détail ». La fiche d'ouverture (6.0, point 2 et 3) fixe l'ordre « budget F9 avant le plan », alors que le plan existe depuis le 5 décembre sans budget.
- **Correction proposée**: ajouter `hautefonte/plan/plan.md` aux sources (en-tête, ligne 10) et à 6.5 avec la règle « le plan prime sur 03 pour les lieux, les distances et les gabarits dès que le client l'a validé; en attendant, `03` reste en vigueur sauf aux 15 points listés en section 10 du plan »; réécrire 6.0 point 3 (« avant le plan » devient « avant la 3D »).

### 11. Tableau des jalons d'Aubrune: valeurs périmées et non monotones

- **Ligne du cahier**: 365 à 374, 380.
- **Preuves**: la ligne « Sac de 6 pour chaque joueur » donne 5 (tranquille), 7 (médian) et 3 (appliqué): le duo médian arrive **après** le duo tranquille, ce qui n'est pas possible dans un modèle où plus on joue, plus on gagne. La ligne « Sac de 10 pour chaque joueur » (23, 14, 11) contredit 4.5 (lignes 260 et 261): le sac à dos de 10 est **offert** en fin d'acte 3 par Solange et « la mercerie ne le vend pas »; et le sac de toile de 6 est offert en fin d'acte 2. Le tableau d'avancement date de l'ancien modèle où les sacs se payaient (la ligne 378 dit que les lignes « du sac et des outils » viennent de l'ancien modèle).
- **Correction proposée**: soit recalculer ces deux lignes avec le modèle réparé en tenant compte des cadeaux (sac de 6 acquis à la fin de l'acte 2, sac de 10 à la fin de l'acte 3), soit les retirer du tableau et dire pourquoi.

---

## Mineurs

### 12. Plafond ⚑ d'Aubrune et règle « hors plafond »

- **Ligne**: 93 à 98, 919. La 0.4.2 disait « exceptions justifiées: le train, le repas spécial et les quatre scènes de dénouement » (ancien CA-31: tout sauf le dénouement de l'acte 3). Le plafond de 0.5 pour Aubrune est « 2 (le dénouement de l'acte 3 et l'étape `depart`) », mais `depart` est une scène de train, que la ligne 98 met « hors plafond partout ». Même chose à Hautefonte pour `en-voiture-2`. Les deux étapes sont comptées dans le plafond alors que la règle les en exclut. Correction: dire « 1 (dénouement) plus le train » ou retirer le train de la ligne 98.

### 13. Hautefonte « 2 » compte trois étapes

- **Ligne**: 96 et 919. « Hautefonte, 2 (`conseil` et `classeur` comptés comme un seul dénouement, puis `en-voiture-2`) » et CA-H07 en énumère trois. Cohérent, mais le test automatique de CA-31 devra compter par dénouement et non par étape. Écrire la définition de « dénouement » (un ensemble contigu de scènes sans autre étape entre).

### 14. Dimensions d'Aubrune

- **Ligne**: 514 (« 384 m sur 256 m »), `plan.md` section 8 (« 384 x 208 m, 79 872 m² »). `carte.json` dit `width 384, height 256`; le plan d'Aubrune compte 208 m utiles. Les comparaisons du plan de Hautefonte (« deux fois la surface d'Aubrune ») prennent 208. Une phrase dans le cahier: « 384 x 256 de carte, 208 m utiles ».

### 15. J3 contre 4.9 sur le nombre d'habitants

- **Ligne**: 972 (« arrivées d'habitants (20 à la fin) ») contre 604 et 471 (« 21 à la fin », dont Rosalie et le Contrôleur). Aligner sur 21.

### 16. Hauteurs: plancher et plage

- **Ligne**: 720. Plancher de 3 passants hors des places contre « Hauteurs 2 à 6 »: déjà signalé (M2). Le contrat dit « au moins 3 hors de ces places »; HF/10 C3 admet 2. Trancher à la rue témoin, comme prévu, mais écrire dans CA-H08 la valeur retenue pour le test (aujourd'hui CA-H08 ne teste que les deux places).

### 17. Combe: décompte des suites de la version 1 ambigu

- **Ligne**: 763. Les « cinq à billet » incluent le Dernier bal (étage des Tilleuls), donc « les suites à billet et le Dernier bal, soit 6 suites sur 8 » compte la même suite deux fois, ou compte plusieurs suites par étage (« une des trois », « une des deux »). Lister les six noms.

### 18. Outils fins et repas spécial

- **Ligne**: 239, 300. « Mains sûres: les outils améliorés ne s'usent pas »: ne dit rien des outils fins de Hautefonte. Écrire « améliorés et fins ».

### 19. Mesure de l'espace de Hautefonte

- **Ligne**: 515, 690. La grille est « de 512 m au plus » (ADR 0022); le plan occupe 512 x 512 exactement, sans marge de sécurité, et ferme trois rues par des palissades au sud. Aucun problème de fond, mais le prototype du plan ne laisse aucune place pour un agrandissement par mise à jour. Une phrase dans 6.5.

### 20. Combe-Veilleuse: écarts connus à lever au jalon C0

- **Ligne**: 759, 786. Déjà signalés par le cahier lui-même (étapes ⚑ qui s'enchaînent aux actes 1, 3 et 5; corrections de CV/10 section 6: « houuu » du Cornet, squelette en carton, chuchotement « qui vous suit »). Rien à ajouter, sinon que ces écarts sont des violations actuelles de CA-C01 et de D24 dans le dossier fait foi: les lister dans la fiche d'ouverture C0 avec un propriétaire.

---

## Ce qui a été vérifié sans trouver d'écart

- Habitants d'Aubrune: 10 + 3 + 5 + Martial + Rosalie + Contrôleur = 21; « 11 habitants de plus » en fin d'acte 3 (3 + 5 + Martial + Rosalie + Contrôleur = 11, ligne 663).
- Fêtes: Aubrune jour 13 de la saison est un samedi, Hautefonte jour 14 un dimanche, Combe jour 7 un dimanche (les jours 7, 21, 35, 49 sont des dimanches); jamais le même jour.
- Formule de fenêtre: 1,5 x 1,15 = 1,725 (sous 1,75) et 0,8 (au-dessus de 0,6); outils fins: 180, 225, 300, 90, 120, 150 = 1,5 fois 120, 150, 200, 60, 80, 100.
- Durées de la maison: 4.6 (9, 8, 8; 15, 13, 13; 25, 21, 21; 42, 34, 34) concorde avec D17 et avec la chaîne recalculée de `equilibrage.md` I3.
- Liaisons: 2 h + 2 h = 4 h pour Hautefonte-Combe par Aubrune.
- Aubrune 0.4.2 contre 0.5, sections 1 à 6.4: aucun changement non annoncé.
- Le critère « 30 images par seconde » (CA-H09, CA-C10) n'est vérifiable que chez le client, ce que le cahier dit déjà.

## Ce que je n'ai pas pu vérifier

- Le contenu des dossiers `hautefonte/08` (prix) et `combe-veilleuse/08`, `09`, `10` en dehors des renvois du cahier: seules les lignes citées ont été lues.
- Les simulations (`simulation-economie-hautefonte.py`, `economie_aubrune.py`): non relancées (la consigne demande une relecture de document).
- La planche de la rue témoin: elle n'existe pas encore.

## Priorité de correction proposée (pour le manager)

1. Constat 1 (règle de la marche et préséance du plan), 3 (angle, niveaux) et 10 (sources): une demi-page dans 6.5, avant H1.
2. Constats 2, 4 et 5: dans la fiche H0 (économie), avant tout prix; le livrable de H0 devient la simulation avec l'unité unique et les plafonds de ville.
3. Constats 6, 7, 8, 9, 11: une passe d'édition du cahier 0.5.1.
4. Mineurs: au fil de la 0.5.1.
