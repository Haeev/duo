# Catalogue des meubles de La Petite Ligne

Index produit par `pnpm atelier catalogue --index` (dans `games/la-petite-ligne-2`): ne pas retoucher à la main, un test vérifie qu'il est à jour. Outil C2 de l'Atelier (`docs/production/atelier.md`). Planches à l'échelle: `pnpm atelier catalogue --famille <famille>`, une fiche: `pnpm atelier catalogue --fiche <identifiant>`.

- 407 fiches de `donnees/commun/meubles/`, rangées par famille de pose (`donnees-src/pose/familles.json`).
- Modèle: largeur le long de la façade x profondeur x hauteur, en mètres, mesurées sur le modèle livré (`assets/commun/decors/decors.json`).
- Emprise: cases de 1 m déclarées par la fiche (largeur x profondeur), façade au sud.
- Poses: exemplaires posés dans Aubrune (carte, intérieurs, mobilier de départ des logements).
- Constats: nombre de constats du contrôle des fiches (`pnpm atelier catalogue --controle`).

| Identifiant | Nom | Famille | Modèle (m) | Emprise | Briques | Poses | Constats |
|---|---|---|---|---|---|---|---|
| `banquette-de-train` | Banquette de train | siege | 1 x 0,64 x 1,22 | 1 x 1 | sit | 0 | 0 |
| `chaise` | Chaise | siege | 0,43 x 0,42 x 0,92 | 1 x 1 | sit | 22 | 0 |
| `chaise-bistrot` | Chaise de bistrot | siege | 0,41 x 0,43 x 0,91 | 1 x 1 | sit | 0 | 0 |
| `chaise-essai` | Chaise paillée | siege | sans modèle | 1 x 1 | sit | 0 | 2 |
| `poste-de-cireur` | Poste du cireur | siege | 1,18 x 0,93 x 1,18 | 2 x 1 | sit | 0 | 0 |
| `tabouret-de-bar` | Tabouret de bar | siege | 0,38 x 0,4 x 0,6 | 1 x 1 | sit | 0 | 0 |
| `tabouret-de-ferme` | Tabouret de ferme | siege | 0,34 x 0,36 x 0,46 | 1 x 1 | sit | 6 | 0 |
| `tabouret-miel` | Tabouret miel | siege | 0,34 x 0,36 x 0,46 | 1 x 1 | sit | 0 | 0 |
| `tabouret-sauge` | Tabouret sauge | siege | 0,34 x 0,36 x 0,46 | 1 x 1 | sit | 0 | 0 |
| `banc` | Banc | banc | 1,7 x 0,53 x 0,88 | 2 x 1 | perform, sit | 17 | 0 |
| `banc-d-eglise` | Banc d'église | banc | 2 x 0,86 x 0,97 | 2 x 1 | sit | 14 | 0 |
| `banc-de-ferme` | Banc de ferme | banc | 1,86 x 0,36 x 0,45 | 2 x 1 | sit | 7 | 0 |
| `banc-de-hall` | Banc de hall | banc | 1,94 x 0,61 x 0,98 | 2 x 1 | sit | 0 | 0 |
| `banc-de-quai` | Banc de quai | banc | 2,03 x 0,61 x 1,1 | 2 x 1 | wait, sit | 0 | 1 |
| `banc-de-table` | Banc de table | banc | 1,6 x 0,32 x 0,46 | 2 x 1 | sit | 4 | 0 |
| `banc-de-ville` | Banc de ville | banc | 1,9 x 0,58 x 0,86 | 2 x 1 | sit | 0 | 0 |
| `banquette-de-moleskine` | Banquette de moleskine | banc | 1,96 x 0,72 x 0,98 | 2 x 1 | sit | 0 | 0 |
| `bureau-ministre` | Bureau ministre | table | 1,9 x 0,84 x 0,75 | 2 x 1 | - | 0 | 0 |
| `depot-de-pain` | Dépôt de pain | table | 1,41 x 0,8 x 0,75 | 2 x 1 | shop | 0 | 0 |
| `depot-de-presse` | Dépôt de presse | table | 1,2 x 0,56 x 0,57 | 2 x 1 | shop | 0 | 1 |
| `etal-de-lampes` | Étal de lampes | table | 1,41 x 0,8 x 0,75 | 2 x 1 | shop | 0 | 0 |
| `gueridon-de-marbre` | Guéridon de marbre | table | 0,74 x 0,76 x 0,75 | 1 x 1 | - | 0 | 0 |
| `gueridon-du-cafe` | Table du café | table | 0,74 x 0,76 x 0,75 | 1 x 1 | shop | 0 | 0 |
| `table-a-manger` | Table à manger | table | 1,41 x 0,8 x 0,75 | 2 x 1 | - | 11 | 0 |
| `table-de-banquet` | Table du banquet | table | 2,88 x 0,89 x 0,97 | 3 x 1 | - | 2 | 0 |
| `table-de-brasserie` | Table de brasserie | table | 1,42 x 0,8 x 0,98 | 2 x 1 | - | 0 | 0 |
| `table-de-preparation` | Table de préparation | table | 2,84 x 0,84 x 1,04 | 3 x 1 | - | 0 | 0 |
| `table-essai` | Table de ferme | table | sans modèle | 2 x 1 | - | 0 | 1 |
| `tablette` | Tablette | table | 0,45 x 0,55 x 0,75 | 1 x 1 | - | 1 | 0 |
| `table-de-chevet-miel` | Table de chevet miel | chevet | 0,48 x 0,61 x 0,75 | 1 x 1 | - | 1 | 0 |
| `table-de-chevet-sauge` | Table de chevet sauge | chevet | 0,48 x 0,61 x 0,75 | 1 x 1 | - | 0 | 0 |
| `armoire` | Armoire | armoire | 0,99 x 0,61 x 1,95 | 1 x 1 | store | 7 | 0 |
| `arriere-bar` | Arrière-bar | armoire | 2 x 0,54 x 2,1 | 2 x 1 | - | 0 | 0 |
| `cabine-de-telephone` | Cabine de téléphone | armoire | 0,96 x 1,01 x 2,09 | 1 x 1 | read | 0 | 0 |
| `chambre-froide` | Chambre froide | armoire | 1,96 x 0,77 x 2,02 | 2 x 1 | read | 0 | 0 |
| `coffre-fort` | Coffre-fort | armoire | 0,9 x 0,73 x 1,56 | 1 x 1 | - | 0 | 0 |
| `confessionnal` | Confessionnal | armoire | 1,2 x 0,93 x 1,99 | 2 x 1 | - | 1 | 0 |
| `etagere-a-casseroles` | Étagère à casseroles | armoire | 1,92 x 0,44 x 1,88 | 2 x 1 | - | 0 | 0 |
| `etagere-miel` | Étagère miel | armoire | 0,88 x 0,35 x 1,45 | 1 x 1 | - | 0 | 0 |
| `etagere-sauge` | Étagère sauge | armoire | 0,88 x 0,35 x 1,45 | 1 x 1 | - | 1 | 0 |
| `fichier-a-tiroirs` | Fichier à tiroirs | armoire | 1,96 x 0,61 x 1,76 | 2 x 1 | - | 0 | 0 |
| `garde-manger-grillage` | Garde-manger grillagé | armoire | 0,94 x 0,52 x 1,85 | 1 x 1 | - | 0 | 0 |
| `porte-manteau-perroquet` | Porte-manteau perroquet | armoire | 0,67 x 0,53 x 1,91 | 1 x 1 | - | 0 | 0 |
| `vaisselier` | Vaisselier | armoire | 1,38 x 0,5 x 2,1 | 2 x 1 | - | 1 | 0 |
| `vestiaire-de-brasserie` | Vestiaire | armoire | 1,92 x 0,44 x 1,86 | 2 x 1 | - | 0 | 0 |
| `buffet-essai` | Buffet bas | coffre | sans modèle | 2 x 1 | - | 0 | 1 |
| `coffre` | Coffre | coffre | 0,86 x 0,48 x 0,57 | 1 x 1 | store | 11 | 0 |
| `coffre-a-linge-miel` | Coffre à linge miel | coffre | 0,86 x 0,48 x 0,57 | 1 x 1 | store | 0 | 0 |
| `coffre-a-linge-sauge` | Coffre à linge sauge | coffre | 0,86 x 0,48 x 0,57 | 1 x 1 | store | 0 | 0 |
| `coffre-deco-essai` | Coffre de chêne | coffre | sans modèle | 1 x 1 | store | 0 | 1 |
| `malle-de-voyage` | Malle de voyage | coffre | 0,97 x 0,55 x 0,51 | 1 x 1 | store | 1 | 0 |
| `meuble-en-chantier` | Meuble en chantier | coffre | 1 x 0,53 x 0,9 | 1 x 1 | - | 1 | 0 |
| `cuisiniere` | Cuisinière | cuisson | 0,86 x 0,68 x 2,06 | 1 x 1 | cook | 4 | 0 |
| `four` | Four | cuisson | 0,92 x 0,94 x 1,95 | 1 x 1 | cook | 1 | 0 |
| `foyer-de-forge` | Foyer de forge | cuisson | 0,99 x 0,92 x 1,3 | 1 x 1 | - | 1 | 0 |
| `rechaud` | Réchaud | cuisson | 0,66 x 0,58 x 0,9 | 1 x 1 | cook | 2 | 0 |
| `poele` | Poêle à bois | chauffage | 0,56 x 0,77 x 2,42 | 1 x 1 | - | 4 | 1 |
| `etabli` | Établi | plan-de-travail | 1,91 x 0,82 x 0,97 | 2 x 1 | craft | 1 | 0 |
| `plan-de-travail` | Plan de travail | plan-de-travail | 1,87 x 0,62 x 0,98 | 2 x 1 | cook | 5 | 0 |
| `plonge` | Plonge | plan-de-travail | 0,96 x 0,73 x 1,09 | 1 x 1 | - | 0 | 1 |
| `bascule-de-meunier` | Bascule de meunier | poste | 0,92 x 0,64 x 1,2 | 1 x 1 | - | 1 | 0 |
| `billot-de-boucher` | Billot de boucher | poste | 0,65 x 0,61 x 0,98 | 1 x 1 | - | 0 | 0 |
| `chevalet-de-sciage` | Chevalet de sciage | poste | 1 x 0,54 x 0,76 | 1 x 1 | - | 2 | 0 |
| `enclume` | Forge | poste | 0,68 x 0,67 x 0,86 | 1 x 1 | craft | 1 | 0 |
| `enclume-de-travail` | Enclume | poste | 0,68 x 0,67 x 0,86 | 1 x 1 | - | 1 | 0 |
| `fonts-baptismaux` | Fonts baptismaux | poste | 0,8 x 0,8 x 1 | 1 x 1 | - | 1 | 0 |
| `meule` | Meule | poste | 0,6 x 0,75 x 1,04 | 1 x 1 | craft | 0 | 0 |
| `pupitre` | Pupitre de musique | poste | 0,5 x 0,41 x 1,26 | 1 x 1 | perform | 0 | 0 |
| `soufflet-de-forge` | Soufflet de forge | poste | 1 x 0,54 x 1,28 | 1 x 1 | - | 1 | 0 |
| `tremie-du-moulin` | Trémie du moulin | poste | 0,99 x 0,7 x 0,77 | 1 x 1 | - | 0 | 0 |
| `trophee-recettes` | Pupitre de recettes | poste | 0,5 x 0,4 x 1,17 | 1 x 1 | - | 0 | 0 |
| `autel` | Autel | installation | 1,97 x 0,97 x 1,31 | 2 x 1 | - | 1 | 0 |
| `cagettes-de-legumes` | Cagettes de légumes | installation | 1,87 x 0,54 x 0,7 | 2 x 1 | - | 0 | 0 |
| `casier-a-bouteilles` | Casier à bouteilles | installation | 1,9 x 0,52 x 0,95 | 2 x 1 | - | 0 | 0 |
| `desserte-de-salle` | Desserte de salle | installation | 1,96 x 0,55 x 1,42 | 2 x 1 | - | 0 | 0 |
| `fourneau-de-brasserie` | Fourneau à marmites | installation | 1,94 x 0,92 x 1,33 | 2 x 1 | - | 0 | 0 |
| `invendus-d-hier` | Ficelle des invendus, servez-vous | installation | 1,24 x 0,52 x 0,75 | 2 x 1 | harvest | 0 | 0 |
| `leviers-d-aiguillage` | Leviers d'aiguillage | installation | 1,88 x 0,8 x 1,3 | 2 x 1 | - | 1 | 0 |
| `meules-du-moulin` | Meules du moulin | installation | 1,92 x 1,93 x 1,88 | 2 x 2 | - | 1 | 0 |
| `presentoir-a-journaux` | Présentoir à journaux | installation | 1,2 x 0,56 x 0,57 | 2 x 1 | read | 0 | 0 |
| `trappe-a-sacs` | Trappe à sacs | installation | 0,9 x 0,87 x 1,98 | 1 x 1 | - | 1 | 0 |
| `vitrine-de-la-maquette` | Vitrine de la maquette | installation | 1,94 x 0,85 x 1,43 | 2 x 1 | read | 0 | 0 |
| `buvette-de-quai` | Buvette de quai | comptoir | 1,9 x 0,69 x 1,28 | 2 x 1 | shop | 0 | 0 |
| `comptoir-buvette` | Comptoir de buvette | comptoir | 1,9 x 0,69 x 1,28 | 2 x 1 | shop | 0 | 0 |
| `comptoir-cafe` | Comptoir du café | comptoir | 0,92 x 0,63 x 1,25 | 1 x 1 | shop | 1 | 0 |
| `comptoir-de-brasserie` | Comptoir de la brasserie | comptoir | 0,97 x 0,81 x 1,3 | 1 x 1 | desk | 0 | 0 |
| `comptoir-du-cafe-de-ville` | Comptoir du café | comptoir | 0,92 x 0,63 x 1,25 | 1 x 1 | shop | 0 | 0 |
| `comptoir-epicerie` | Comptoir de l'épicerie | comptoir | 1,9 x 0,68 x 1,23 | 2 x 1 | shop | 1 | 0 |
| `comptoir-fournil` | Comptoir du fournil | comptoir | 1,91 x 0,68 x 1,19 | 2 x 1 | shop | 1 | 0 |
| `comptoir-mercerie` | Comptoir de la mercerie | comptoir | 1,9 x 0,68 x 1,08 | 2 x 1 | shop | 1 | 0 |
| `guichet-d-accueil` | Guichet d'accueil | comptoir | 1,96 x 0,68 x 1,8 | 2 x 1 | desk | 0 | 2 |
| `guichet-de-halte` | Guichet de la halte | comptoir | 1,9 x 0,69 x 1,28 | 2 x 1 | - | 1 | 0 |
| `passe-plat` | Passe-plat | comptoir | 0,95 x 0,95 x 1,02 | 1 x 1 | - | 0 | 0 |
| `zinc-de-bar` | Zinc de bar | comptoir | 2 x 0,81 x 1,29 | 2 x 1 | - | 0 | 0 |
| `zinc-de-bar-a-pompe` | Zinc à pompe | comptoir | 2 x 0,81 x 1,3 | 2 x 1 | - | 0 | 0 |
| `zinc-de-caisse` | Zinc à caisse | comptoir | 0,99 x 0,81 x 1,3 | 1 x 1 | - | 0 | 0 |
| `etal-bache` | Étal bâché | etal | 1,82 x 1,04 x 1,12 | 2 x 1 | - | 0 | 0 |
| `etal-de-haches` | Râtelier de haches | etal | 0,93 x 0,43 x 1,45 | 1 x 1 | gather | 2 | 0 |
| `etal-de-haches-forgees` | Râtelier de haches forgées | etal | 0,93 x 0,43 x 1,45 | 1 x 1 | gather | 0 | 0 |
| `etal-de-l-epicerie` | Étal de l'épicerie | etal | 1,85 x 1,04 x 1,68 | 2 x 1 | - | 1 | 1 |
| `etal-de-la-boulangerie` | Étal de la boulangerie | etal | 0,84 x 0,65 x 0,99 | 1 x 1 | shop | 0 | 0 |
| `etal-de-soupe` | Marmite de soupe | etal | 0,69 x 0,66 x 0,87 | 1 x 1 | gather | 0 | 0 |
| `etal-de-tourte` | Étal de tourte | etal | 0,84 x 0,65 x 0,99 | 1 x 1 | gather | 0 | 0 |
| `etal-de-tourtes` | Étal de tourtes | etal | 0,84 x 0,65 x 0,99 | 1 x 1 | shop | 0 | 0 |
| `etal-des-quatre-saisons` | Étal des quatre-saisons | etal | 1,85 x 1,04 x 1,68 | 2 x 1 | browse | 0 | 1 |
| `etal-du-marche` | Étal du marché | etal | 1,85 x 1,04 x 1,68 | 2 x 1 | browse | 0 | 1 |
| `ratelier-de-la-forge` | Râtelier de la forge | etal | 0,93 x 0,43 x 1,45 | 1 x 1 | shop | 1 | 0 |
| `banquette` | Couchette | lit | 1 x 2 x 1,15 | 1 x 2 | sleep | 0 | 0 |
| `lit-double` | Lit double | lit | 1,51 x 2 x 0,95 | 2 x 2 | sleep, alarm | 2 | 0 |
| `lit-double-essai` | Lit double | lit | sans modèle | 2 x 2 | sleep | 0 | 1 |
| `lit-simple` | Lit simple | lit | 1 x 2,01 x 0,95 | 1 x 2 | sleep, alarm | 6 | 0 |
| `baignoire` | Baignoire sur pieds | toilette | 1,5 x 0,72 x 0,81 | 2 x 1 | relieve | 0 | 0 |
| `baquet` | Baquet | toilette | 0,9 x 0,82 x 0,45 | 1 x 1 | relieve | 2 | 0 |
| `baquet-de-lessive` | Baquet de lessive | toilette | 0,9 x 0,82 x 0,45 | 1 x 1 | - | 3 | 0 |
| `baquet-essai` | Baquet | toilette | sans modèle | 1 x 1 | relieve | 0 | 1 |
| `douche` | Douche | douche | 0,88 x 0,91 x 2,06 | 1 x 1 | relieve | 1 | 0 |
| `miroir` | Miroir sur pied | miroir | 0,85 x 0,47 x 1,64 | 1 x 1 | mirror | 2 | 0 |
| `applique` | Applique | mural | 0,14 x 0,17 x 1,66 | 1 x 1 | - | 0 | 0 |
| `arbre-de-roue` | Arbre de roue | mural | 0,4 x 0,9 x 2,38 | 1 x 1 | - | 0 | 0 |
| `ardoise-du-jour` | Ardoise du jour | mural | 0,92 x 0,06 x 2,12 | 1 x 1 | read | 0 | 0 |
| `cadre-essai` | Cadre du quai | mural | sans modèle | 1 x 1 | - | 0 | 1 |
| `cadre-ovale` | Médaillon ovale | mural | 0,38 x 0,06 x 1,88 | 1 x 1 | - | 2 | 0 |
| `cadre-paysage` | Paysage encadré | mural | 0,67 x 0,04 x 1,81 | 1 x 1 | - | 5 | 0 |
| `cadre-portrait` | Portrait encadré | mural | 0,37 x 0,04 x 1,86 | 1 x 1 | - | 6 | 0 |
| `crochet-a-tabliers-cuisine` | Crochet à tabliers de la cuisine | mural | 0,96 x 0,24 x 1,79 | 1 x 1 | apron | 0 | 0 |
| `crochet-a-tabliers-salle` | Crochet à tabliers de la salle | mural | 0,96 x 0,24 x 1,79 | 1 x 1 | apron | 0 | 0 |
| `echelle-de-meunier` | Échelle de meunier | mural | 0,54 x 0,52 x 2,5 | 1 x 1 | - | 1 | 0 |
| `enseigne-de-forge` | Enseigne de forge | mural | 0,12 x 0,98 x 3,16 | 1 x 1 | - | 1 | 0 |
| `etagere-murale` | Étagère garnie | mural | 0,84 x 0,22 x 1,72 | 1 x 1 | - | 20 | 0 |
| `grand-miroir` | Grand miroir de salle | mural | 1,84 x 0,06 x 2,38 | 2 x 1 | - | 0 | 0 |
| `grande-horloge` | Grande horloge du hall | mural | 1,9 x 0,17 x 3,04 | 2 x 1 | - | 0 | 0 |
| `horloge-murale` | Horloge murale | mural | 0,36 x 0,13 x 2,25 | 1 x 1 | - | 8 | 0 |
| `horloge-qui-hesite` | Horloge qui hésite | mural | 0,36 x 0,13 x 2,25 | 1 x 1 | - | 0 | 0 |
| `hotte-de-forge` | Hotte de forge | mural | 1,5 x 0,8 x 2,55 | 3 x 1 | - | 1 | 0 |
| `jardiniere-de-fenetre` | Jardinière de fenêtre | mural | 0,9 x 0,26 x 1,46 | 1 x 1 | - | 4 | 0 |
| `lanterne-de-porte` | Lanterne de porte | mural | 0,38 x 0,53 x 2,62 | 1 x 1 | - | 4 | 0 |
| `patere` | Patère et manteaux | mural | 0,94 x 0,32 x 1,75 | 1 x 1 | - | 13 | 0 |
| `pateres-de-salle` | Patères de salle | mural | 0,94 x 0,25 x 1,83 | 1 x 1 | - | 0 | 0 |
| `pilastre-de-marbre` | Pilastre de marbre | mural | 0,62 x 0,18 x 3,6 | 1 x 1 | - | 0 | 0 |
| `plaque-501` | Plaque du bureau 501 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-502` | Plaque du bureau 502 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-503` | Plaque du bureau 503 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-504` | Plaque du bureau 504 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-505` | Plaque du bureau 505 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-506` | Plaque du bureau 506 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-507` | Plaque du bureau 507 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-508` | Plaque du bureau 508 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-509` | Plaque du bureau 509 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-510` | Plaque du bureau 510 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `plaque-511` | Plaque du bureau 511 | mural | 0,62 x 0,03 x 1,9 | 1 x 1 | - | 0 | 0 |
| `porte-bagages` | Porte-bagages | mural | 2,6 x 0,4 x 2,02 | 3 x 1 | - | 0 | 0 |
| `porte-bagages-vide` | Porte-bagages | mural | 2,6 x 0,4 x 2,02 | 3 x 1 | - | 0 | 0 |
| `reglement-du-siege` | Règlement affiché | mural | 0,62 x 0,06 x 1,94 | 1 x 1 | read | 0 | 0 |
| `rideau-de-porte` | Rideau de passage | mural | 0,96 x 0,09 x 2,13 | 1 x 1 | - | 0 | 0 |
| `tableau-des-services` | Tableau des services | mural | 1,86 x 0,06 x 2,35 | 2 x 1 | read | 0 | 0 |
| `tableau-noir` | Tableau noir | mural | 1,9 x 0,13 x 2 | 2 x 1 | - | 1 | 0 |
| `trophee-cartes-postales` | Cadre de cartes postales | mural | 0,7 x 0,04 x 1,85 | 1 x 1 | - | 0 | 0 |
| `trophee-insectes` | Boîte à papillons | mural | 0,4 x 0,06 x 1,75 | 1 x 1 | - | 0 | 0 |
| `trophee-poissons` | Truite sur planchette | mural | 0,5 x 0,05 x 1,73 | 1 x 1 | - | 0 | 0 |
| `corde-de-cloche` | Corde de cloche | suspendu | 0,09 x 0,13 x 2,4 | 1 x 1 | - | 1 | 0 |
| `bocaux-de-confiture` | Confitures | objet-pose | 0,36 x 0,23 x 0,15 | 1 x 1 | - | 3 | 0 |
| `boites-a-provisions` | Boîtes à provisions | objet-pose | 0,33 x 0,11 x 0,2 | 1 x 1 | - | 5 | 0 |
| `bouquet` | Bouquet des champs | objet-pose | 0,26 x 0,23 x 0,53 | 1 x 1 | - | 5 | 0 |
| `corbeille-de-pain` | Corbeille de pain | objet-pose | 0,43 x 0,32 x 0,17 | 1 x 1 | - | 5 | 0 |
| `journal` | Journal | objet-pose | 0,34 x 0,27 x 0,01 | 1 x 1 | - | 6 | 0 |
| `lampe-a-petrole` | Lampe à pétrole | objet-pose | 0,17 x 0,14 x 0,38 | 1 x 1 | - | 10 | 0 |
| `lampe-de-table` | Lampe de table | objet-pose | 0,32 x 0,32 x 0,44 | 1 x 1 | - | 4 | 0 |
| `lampe-essai` | Lampe à pétrole | objet-pose | sans modèle | 1 x 1 | - | 0 | 1 |
| `machine-a-ecrire` | Machine à écrire | objet-pose | 0,46 x 0,33 x 0,36 | 1 x 1 | - | 0 | 0 |
| `pendule` | Pendule | objet-pose | 0,41 x 0,17 x 0,41 | 1 x 1 | - | 1 | 0 |
| `pile-de-livres` | Pile de livres | objet-pose | 0,26 x 0,2 x 0,19 | 1 x 1 | - | 8 | 0 |
| `pots-de-gres` | Pots de grès | objet-pose | 0,38 x 0,28 x 0,24 | 1 x 1 | - | 4 | 0 |
| `quille-d-honneur` | Quille d'honneur | objet-pose | 0,3 x 0,2 x 0,43 | 1 x 1 | - | 0 | 0 |
| `tronc-a-fente` | Tronc à fente | objet-pose | 0,2 x 0,27 x 0,23 | 1 x 1 | - | 0 | 0 |
| `tronc-des-quilles` | Tronc des quilles | objet-pose | 0,45 x 0,3 x 0,17 | 1 x 1 | - | 1 | 0 |
| `trophee-fleurs` | Vase des quatre saisons | objet-pose | 0,25 x 0,21 x 0,43 | 1 x 1 | - | 0 | 0 |
| `trophee-musiques` | Boîte à musique | objet-pose | 0,26 x 0,2 x 0,15 | 1 x 1 | - | 0 | 0 |
| `trophee-tresors` | Vitrine de fossiles | objet-pose | 0,4 x 0,25 x 0,2 | 1 x 1 | - | 0 | 0 |
| `caillebotis-de-cuisine` | Caillebotis de cuisine | tapis | 2,88 x 0,8 x 0,04 | 3 x 1 | - | 0 | 0 |
| `mosaique-de-la-compagnie` | Mosaïque de la Compagnie | tapis | 2,92 x 2,92 x 0,01 | 3 x 3 | - | 0 | 0 |
| `tapis-de-passage` | Tapis de passage | tapis | 1,6 x 1,7 x 0,02 | 2 x 2 | - | 0 | 0 |
| `tapis-essai` | Tapis tressé | tapis | sans modèle | 2 x 2 | - | 0 | 1 |
| `tapis-long` | Chemin de couloir | tapis | 2,72 x 0,72 x 0,01 | 3 x 1 | - | 4 | 0 |
| `tapis-rond` | Tapis rond tressé | tapis | 1,8 x 1,8 x 0,01 | 2 x 2 | - | 5 | 0 |
| `balai` | Balai | appoint | 0,24 x 0,24 x 1,4 | 1 x 1 | - | 13 | 0 |
| `baratte-a-beurre` | Baratte à beurre | appoint | 0,38 x 0,39 x 0,9 | 1 x 1 | - | 1 | 0 |
| `buches-d-interieur` | Bûches rangées | appoint | 0,5 x 0,6 x 0,31 | 1 x 1 | - | 13 | 0 |
| `cagette-de-fruits-taches` | Fruits tachés, pour qui veut | appoint | 0,62 x 0,42 x 0,33 | 1 x 1 | harvest | 0 | 0 |
| `caisse` | Caisse | appoint | 0,74 x 0,54 x 0,6 | 1 x 1 | - | 20 | 0 |
| `caisse-a-un-euro` | Caisse à fouiller | appoint | 0,56 x 0,42 x 0,49 | 1 x 1 | harvest | 0 | 0 |
| `caisse-de-legumes` | Cagette de légumes | appoint | 0,63 x 0,43 x 0,27 | 1 x 1 | - | 13 | 0 |
| `cartons-d-archives` | Cartons d'archives | appoint | 0,93 x 0,73 x 0,87 | 1 x 1 | - | 0 | 0 |
| `palmier-en-pot` | Palmier en pot | appoint | 0,86 x 0,84 x 1,42 | 1 x 1 | - | 0 | 0 |
| `panier-a-linge` | Panier à linge | appoint | 0,44 x 0,44 x 0,45 | 1 x 1 | - | 14 | 0 |
| `panier-de-bobines` | Bouts de bobine, pour recoudre | appoint | 0,56 x 0,42 x 0,49 | 1 x 1 | harvest | 0 | 0 |
| `porte-cierges` | Porte-cierges | appoint | 0,52 x 0,55 x 1,11 | 1 x 1 | - | 1 | 0 |
| `porte-parapluies` | Porte-parapluies | appoint | 0,43 x 0,44 x 1,04 | 1 x 1 | read | 0 | 0 |
| `porte-serviette` | Porte-serviette | appoint | 0,49 x 0,28 x 1 | 1 x 1 | - | 1 | 0 |
| `poubelles-de-cuisine` | Poubelles de cuisine | appoint | 0,85 x 0,71 x 0,74 | 1 x 1 | - | 0 | 0 |
| `radiateur-de-fonte` | Radiateur de fonte | appoint | 0,92 x 0,31 x 0,82 | 1 x 1 | - | 0 | 0 |
| `sacs-de-farine` | Sacs de farine | appoint | 0,87 x 0,75 x 0,4 | 1 x 1 | - | 10 | 0 |
| `seau` | Seau | appoint | 0,31 x 0,3 x 0,41 | 1 x 1 | - | 24 | 0 |
| `tas-de-bois` | Tas de bois | appoint | 0,85 x 0,46 x 0,78 | 1 x 1 | gather | 3 | 0 |
| `tas-de-buches` | Tas de bûches | appoint | 0,74 x 0,86 x 0,54 | 1 x 1 | - | 4 | 0 |
| `tonneau` | Tonneau | appoint | 0,59 x 0,62 x 0,85 | 1 x 1 | - | 4 | 0 |
| `tonneau-d-eau` | Tonneau d'eau | appoint | 0,59 x 0,62 x 0,85 | 1 x 1 | - | 5 | 0 |
| `tonneau-de-fins-de-serie` | Fins de série, une par jour | appoint | 0,49 x 0,49 x 0,86 | 1 x 1 | harvest | 0 | 0 |
| `tonneau-des-quilles` | Tonneau des quilles | appoint | 0,59 x 0,62 x 0,85 | 1 x 1 | skittles | 1 | 0 |
| `tonnelet` | Tonnelet | appoint | 0,48 x 0,49 x 0,46 | 1 x 1 | - | 16 | 0 |
| `ardoise-a-craie` | Ardoise à craie | panneau | 0,76 x 0,69 x 1,47 | 1 x 1 | - | 2 | 0 |
| `ardoise-de-boutique` | Ardoise de boutique | panneau | 0,55 x 0,62 x 0,93 | 1 x 1 | - | 7 | 1 |
| `ardoise-de-cafe` | Ardoise de café | panneau | 0,55 x 0,62 x 0,93 | 1 x 1 | read | 0 | 1 |
| `ardoise-de-chantier` | Ardoise de chantier | panneau | 0,76 x 0,69 x 1,47 | 1 x 1 | worksite | 7 | 0 |
| `ardoise-de-lessive` | Ardoise de lessive | panneau | 0,55 x 0,62 x 0,93 | 1 x 1 | read | 0 | 1 |
| `ardoise-de-magasin` | Ardoise de magasin | panneau | 0,55 x 0,62 x 0,93 | 1 x 1 | read | 0 | 1 |
| `ardoise-de-marche` | Ardoise de marché | panneau | 0,55 x 0,62 x 0,93 | 1 x 1 | read | 0 | 1 |
| `manchette-du-kiosque` | Manchette du kiosque | panneau | 0,76 x 0,74 x 1,17 | 1 x 1 | read | 0 | 0 |
| `presentoir-de-cartes` | Présentoir de cartes | panneau | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `trophee-tenues` | Mannequin de couture | panneau | 0,5 x 0,5 x 1,6 | 1 x 1 | - | 0 | 0 |
| `avis-de-belair` | Avis de Belair | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-de-l-ascenseur` | Avis de l'ascenseur | avis | 0,66 x 0,06 x 1,93 | 1 x 1 | read | 0 | 0 |
| `avis-de-la-compagnie` | Avis de la Compagnie | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-de-la-cour` | Avis de la cour | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-de-la-derniere-rame` | Avis de la dernière rame | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-de-la-ville` | Avis de la ville | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-des-tramways` | Avis des Tramways | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-du-bourg` | Avis du bourg | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 1 | 0 |
| `avis-du-dortoir` | Avis du dortoir | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `avis-du-tram` | Avis de la voie du tram | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `buste-du-fondateur` | Buste du fondateur | avis | 0,68 x 0,68 x 1,82 | 1 x 1 | read | 0 | 0 |
| `combe-affiche-du-bal` | Affiche du dernier bal | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `combe-affiche-reunion` | Affiche de la réunion publique | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `combe-avis-de-la-placette` | Avis de la placette | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `combe-horaire-du-quai` | Horaire du quai | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `combe-tableau-des-habitants` | Tableau des habitants | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `liste-du-guichet` | Liste des objets trouvés | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `panneau-d-affichage` | Panneau d'affichage | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | - | 2 | 0 |
| `plan-du-cinquieme` | Plan de l'étage | avis | 1,04 x 0,06 x 1,85 | 1 x 1 | read | 0 | 0 |
| `plaque-du-carillon` | Plaque du carillon | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `tableau-des-trains` | Tableau des trains | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `tableau-du-personnel` | Tableau du personnel | avis | 1,04 x 0,06 x 1,96 | 1 x 1 | read | 0 | 0 |
| `tarifs-de-la-consigne` | Tarifs de la consigne | avis | 0,76 x 0,69 x 1,47 | 1 x 1 | read | 0 | 0 |
| `angle-de-caisse` | Angle de caisse | structure | 0,14 x 0,14 x 2,15 | 1 x 1 | - | 0 | 0 |
| `arche-du-porche` | Arche du porche | structure | 7,16 x 0,31 x 6,62 | 8 x 1 | - | 0 | 0 |
| `ascenseur-a-grille` | Ascenseur à grille | structure | 1,94 x 0,8 x 2,81 | 2 x 1 | - | 0 | 0 |
| `bordure-de-carre` | Bordure de carré | structure | 1 x 0,07 x 0,18 | 1 x 1 | - | 23 | 0 |
| `bouche-de-tunnel` | Sortie du tunnel | structure | 5 x 0,8 x 1,25 | 5 x 1 | passage | 1 | 0 |
| `cloche` | Cloche | structure | 1 x 1 x 1,74 | 1 x 1 | - | 1 | 0 |
| `colonne-de-marbre` | Colonne de marbre | structure | 0,8 x 0,8 x 3,6 | 1 x 1 | - | 0 | 0 |
| `eboulis-du-tunnel` | Éboulis | structure | 4,8 x 3,95 x 2,17 | 5 x 4 | - | 1 | 0 |
| `goulotte-du-moulin` | Coursier du moulin | structure | 4,99 x 2,98 x 1,7 | 5 x 3 | - | 1 | 0 |
| `grille-anti-pietons` | Grille de voie | structure | 3,32 x 1 x 0,06 | 4 x 1 | read | 0 | 0 |
| `horloge-sur-pied` | Horloge sur pied | structure | 0,76 x 0,76 x 2,95 | 1 x 1 | - | 0 | 0 |
| `lampadaire-a-globes` | Lampadaire à globes | structure | 0,63 x 0,63 x 2,09 | 1 x 1 | - | 0 | 0 |
| `niche-de-l-escalier` | Niche | structure | 1,84 x 0,48 x 2,04 | 3 x 1 | - | 1 | 0 |
| `niche-de-l-escalier-ouverte` | Niche | structure | 2,06 x 0,5 x 2,04 | 3 x 1 | - | 1 | 0 |
| `niche-de-la-boite` | Niche | structure | 1,64 x 0,32 x 1,92 | 2 x 1 | - | 1 | 0 |
| `niche-de-tunnel` | Niche | structure | 1,64 x 0,32 x 1,92 | 2 x 1 | - | 1 | 0 |
| `paroi-a-fenetre` | Paroi à fenêtre | structure | 1 x 0,14 x 2,15 | 1 x 1 | - | 0 | 0 |
| `paroi-au-plan-de-ligne` | Paroi au plan de la ligne | structure | 1 x 0,14 x 2,15 | 1 x 1 | - | 0 | 0 |
| `paroi-de-voiture` | Paroi de voiture | structure | 1 x 0,14 x 2,15 | 1 x 1 | - | 0 | 0 |
| `pile-de-l-arche` | Pile de l'arche | structure | 0,5 x 0,9 x 6,66 | 1 x 1 | - | 0 | 0 |
| `plaque-de-tunnel` | Plaque de cheminot | structure | 0,68 x 0,06 x 1,4 | 1 x 1 | - | 1 | 0 |
| `portail-du-tram` | Portail du tram | structure | 4 x 2,17 x 2,16 | 4 x 3 | - | 0 | 0 |
| `porte` | Porte | structure | sans modèle | 1 x 1 | passage | 0 | 1 |
| `porte-de-voiture` | Porte de voiture | structure | 1 x 0,14 x 2,15 | 1 x 1 | - | 0 | 0 |
| `poste-pneumatique` | Poste pneumatique | structure | 0,9 x 0,56 x 3,6 | 1 x 1 | read | 0 | 0 |
| `potelets-a-cordon` | Potelets à cordon | structure | 1,95 x 0,26 x 0,98 | 2 x 1 | - | 0 | 0 |
| `abreuvoir-de-pierre` | Abreuvoir de pierre | exterieur | 0,96 x 0,81 x 1,17 | 1 x 1 | - | 2 | 0 |
| `abri-de-tram` | Abri de tram | exterieur | 2,98 x 1,63 x 2,73 | 3 x 2 | wait, sit | 0 | 2 |
| `arrosoir-de-zinc` | Arrosoir de zinc | exterieur | 0,25 x 0,8 x 0,47 | 1 x 1 | - | 4 | 0 |
| `beche-plantee` | Bêche plantée | exterieur | 0,33 x 0,23 x 1,1 | 1 x 1 | - | 2 | 0 |
| `bidon-d-huile` | Bidon d'huile | exterieur | 0,74 x 0,54 x 0,74 | 1 x 1 | - | 0 | 0 |
| `boite-a-livres` | Boîte à livres, servez-vous | exterieur | 0,92 x 0,51 x 1,26 | 1 x 1 | harvest | 0 | 0 |
| `boite-aux-lettres` | Boîte aux lettres | exterieur | 0,38 x 0,34 x 1,39 | 1 x 1 | - | 2 | 0 |
| `boite-aux-lettres-de-ville` | Boîte aux lettres | exterieur | 0,42 x 0,27 x 1,45 | 1 x 1 | - | 0 | 0 |
| `borne-kilometrique` | Borne kilométrique | exterieur | 0,48 x 0,26 x 0,8 | 1 x 1 | - | 1 | 0 |
| `brasero-eteint` | Brasero éteint | exterieur | 0,79 x 0,8 x 0,91 | 1 x 1 | - | 1 | 0 |
| `butee-de-quilles` | Fond de piste des quilles | exterieur | 1 x 1,5 x 0,33 | 1 x 2 | - | 1 | 0 |
| `butoir-de-voie` | Butoir de voie | exterieur | 1,96 x 0,92 x 0,94 | 2 x 1 | - | 0 | 0 |
| `cabane-a-outils` | Cabane à outils | exterieur | 1,7 x 1,68 x 2 | 2 x 2 | - | 1 | 0 |
| `cabane-des-poseurs` | Cabane des poseurs | exterieur | 1,7 x 1,68 x 2 | 2 x 2 | read | 1 | 0 |
| `cales-de-roue` | Cales de roue | exterieur | 1,07 x 0,46 x 0,2 | 1 x 1 | - | 0 | 0 |
| `candelabre` | Candélabre | exterieur | 0,97 x 0,55 x 4,04 | 1 x 1 | - | 0 | 1 |
| `chariot-a-bagages` | Chariot à bagages | exterieur | 1,77 x 1 x 1,13 | 2 x 1 | - | 0 | 0 |
| `charrette-de-livraison` | Charrette de livraison | exterieur | 2,63 x 1,08 x 1,2 | 3 x 1 | - | 0 | 0 |
| `cloture` | Clôture | exterieur | 2 x 0,14 x 1,1 | 2 x 1 | - | 38 | 0 |
| `coeur-de-jambage` | Jambage | exterieur | 0,86 x 0,96 x 1,2 | 1 x 1 | - | 2 | 0 |
| `coeur-de-muret` | Muret | exterieur | 0,7 x 0,2 x 0,8 | 1 x 1 | - | 2 | 0 |
| `colonne-d-affiches` | Colonne d'affiches | exterieur | 1,04 x 1,04 x 3,62 | 1 x 1 | read | 0 | 1 |
| `combe-boite-de-la-gare` | Boîte aux lettres de la gare | exterieur | 0,38 x 0,34 x 1,39 | 1 x 1 | read | 0 | 0 |
| `combe-boite-de-la-poste` | Boîte aux lettres de la poste | exterieur | 0,38 x 0,34 x 1,39 | 1 x 1 | read | 0 | 0 |
| `combe-borne-de-la-porte-basse` | Borne de la Porte basse | exterieur | 0,48 x 0,26 x 0,8 | 1 x 1 | read | 0 | 0 |
| `combe-brasero-froid` | Brasero froid | exterieur | 0,79 x 0,8 x 0,91 | 1 x 1 | harvest | 0 | 0 |
| `combe-malle-du-depart` | Malle du départ | exterieur | 0,97 x 0,55 x 0,51 | 1 x 1 | harvest | 0 | 0 |
| `combe-poulailler-fouille` | Poulailler fouillé | exterieur | 2,97 x 1,95 x 1,52 | 3 x 2 | - | 0 | 0 |
| `combe-poulailler-vide` | Poulailler vide | exterieur | 2,97 x 1,95 x 1,52 | 3 x 2 | harvest | 0 | 0 |
| `combe-veilleuse-eteinte` | Veilleuse éteinte | exterieur | 0,09 x 0,13 x 3,05 | 1 x 1 | harvest | 0 | 1 |
| `corde-a-linge` | Corde à linge | exterieur | 3,08 x 0,09 x 1,85 | 4 x 1 | - | 1 | 0 |
| `croix-de-saint-andre` | Croix de Saint-André | exterieur | 0,99 x 0,31 x 2,75 | 1 x 1 | - | 1 | 0 |
| `dallage-de-courette` | Marches de pierre | exterieur | 1,1 x 2,68 x 0,06 | 3 x 3 | - | 1 | 2 |
| `dalle-des-lacombe` | Dalle des Lacombe | exterieur | 1,97 x 2,55 x 0,76 | 2 x 3 | - | 1 | 0 |
| `enseigne-de-consigne` | Enseigne de la consigne | exterieur | 1,9 x 0,25 x 2,26 | 2 x 1 | - | 0 | 0 |
| `epouvantail` | Épouvantail | exterieur | 0,99 x 0,42 x 1,7 | 1 x 1 | - | 2 | 0 |
| `essieu-perdu` | Essieu de wagon | exterieur | 1,66 x 0,8 x 1,01 | 2 x 1 | read | 2 | 0 |
| `etabli-de-depot` | Établi du dépôt | exterieur | 1,84 x 0,83 x 1,13 | 2 x 1 | - | 0 | 0 |
| `etal-de-marche` | Étal de marché | exterieur | 2,92 x 1,8 x 2,42 | 3 x 2 | - | 0 | 0 |
| `fiacre` | Fiacre | exterieur | 1,64 x 4,82 x 2,18 | 2 x 6 | read | 0 | 0 |
| `fiacre-au-loin` | Fiacre au loin | exterieur | 1,64 x 4,82 x 2,18 | 2 x 6 | - | 0 | 0 |
| `fontaine-de-ville` | Fontaine | exterieur | 1,66 x 1,66 x 2,68 | 2 x 2 | relieve | 0 | 0 |
| `fontaine-des-arcades` | Fontaine des Arcades | exterieur | 5,34 x 5,34 x 2,94 | 6 x 6 | - | 0 | 0 |
| `guerite-du-cantonnier` | Guérite du cantonnier | exterieur | 2,95 x 1,95 x 2,57 | 3 x 2 | read | 1 | 0 |
| `heurtoir` | Heurtoir | exterieur | 1,96 x 0,92 x 0,94 | 2 x 1 | - | 1 | 0 |
| `lanterne-de-quai` | Lanterne de quai | exterieur | 0,53 x 0,96 x 3 | 1 x 1 | - | 3 | 0 |
| `levier-d-aiguille` | Levier d'aiguille | exterieur | 0,96 x 0,44 x 0,68 | 1 x 1 | - | 2 | 0 |
| `lisse-de-passage-a-niveau` | Lisse de passage à niveau | exterieur | 4,4 x 0,46 x 1,68 | 5 x 1 | barrier | 2 | 0 |
| `lorry-au-ballast` | Lorry et ballast | exterieur | 2,99 x 1,86 x 0,66 | 3 x 2 | read | 1 | 0 |
| `muret` | Muret de pierre | exterieur | 1 x 0,46 x 1 | 1 x 1 | - | 8 | 0 |
| `muret-d-angle` | Muret de pierre, angle | exterieur | 0,73 x 0,73 x 1 | 1 x 1 | - | 4 | 0 |
| `muret-de-3-m` | Muret de pierre, 3 m | exterieur | 3 x 0,46 x 1 | 3 x 1 | - | 10 | 0 |
| `muret-de-5-m` | Muret de pierre, 5 m | exterieur | 5 x 0,46 x 1 | 5 x 1 | - | 4 | 0 |
| `nichoir` | Nichoir | exterieur | 0,36 x 0,32 x 1,66 | 1 x 1 | - | 0 | 0 |
| `obstacle-de-verrou` | Obstacle | exterieur | 2 x 0,14 x 1,1 | 2 x 1 | passage | 37 | 0 |
| `oratoire-de-la-source` | Oratoire de la source | exterieur | 1,24 x 0,98 x 1,98 | 2 x 1 | - | 1 | 0 |
| `palissade-aux-affiches` | Palissade aux affiches | exterieur | 2 x 0,23 x 1,9 | 2 x 1 | - | 0 | 0 |
| `palissade-de-chantier` | Palissade de chantier | exterieur | 2 x 0,23 x 1,9 | 2 x 1 | - | 0 | 0 |
| `panneau-de-gare` | Panneau de gare | exterieur | 0,98 x 0,17 x 2,79 | 1 x 1 | - | 1 | 0 |
| `pierre-levee` | La Pierre Levée | exterieur | 1,57 x 1,4 x 2,67 | 2 x 2 | - | 1 | 0 |
| `pile-de-traverses` | Pile de traverses | exterieur | 2,73 x 1,21 x 0,61 | 3 x 2 | - | 0 | 0 |
| `pompe` | Pompe à eau | exterieur | 0,81 x 0,95 x 1,25 | 1 x 1 | relieve | 4 | 0 |
| `portillon-a-deux-vantaux` | Portillon à deux vantaux | exterieur | 1,99 x 0,52 x 1,1 | 2 x 1 | - | 2 | 0 |
| `portillon-de-jardin` | Portillon de jardin | exterieur | 1 x 0,1 x 1 | 1 x 1 | - | 2 | 0 |
| `poste-a-pigeons` | Pigeons de la place | exterieur | 1,28 x 1,4 x 0,43 | 2 x 2 | feed | 0 | 0 |
| `pot-de-fleurs` | Pot de fleurs | exterieur | 0,36 x 0,34 x 0,61 | 1 x 1 | read | 2 | 0 |
| `pot-de-fleurs-essai` | Pot de fleurs | exterieur | sans modèle | 1 x 1 | - | 0 | 1 |
| `poteau-de-quai` | Poteau de quai | exterieur | 0,98 x 0,17 x 2,79 | 1 x 1 | travel | 1 | 0 |
| `poteau-de-rue` | Poteau de rue | exterieur | 0,92 x 0,35 x 2,62 | 1 x 1 | read | 0 | 0 |
| `poteau-des-fiacres` | Poteau des fiacres | exterieur | 0,92 x 0,35 x 2,62 | 1 x 1 | read | 0 | 0 |
| `poteau-du-telegraphe` | Poteau du télégraphe | exterieur | 0,97 x 0,44 x 6 | 1 x 1 | - | 5 | 1 |
| `poteau-indicateur` | Poteau indicateur | exterieur | 0,92 x 0,35 x 2,62 | 1 x 1 | - | 6 | 0 |
| `poulailler` | Poulailler | exterieur | 2,97 x 1,95 x 1,52 | 3 x 2 | shelter | 1 | 0 |
| `poulailler-d-essai` | Poulailler d'essai | exterieur | 2,97 x 1,95 x 1,52 | 3 x 2 | shelter | 0 | 0 |
| `puits` | Puits | exterieur | 1,64 x 1,52 x 2,36 | 2 x 2 | - | 0 | 0 |
| `reverbere` | Réverbère | exterieur | 0,6 x 0,44 x 3,28 | 1 x 1 | - | 10 | 0 |
| `seau-de-bleuets` | Fleurs d'hier: des bleuets | exterieur | 0,42 x 0,43 x 0,69 | 1 x 1 | harvest | 0 | 1 |
| `seau-de-violettes` | Fleurs d'hier: des violettes | exterieur | 0,42 x 0,43 x 0,69 | 1 x 1 | harvest | 0 | 1 |
| `signal-carre` | Signal carré | exterieur | 0,98 x 0,76 x 4,5 | 1 x 1 | read | 1 | 1 |
| `terre-cultivable` | Terre cultivable | exterieur | 5,99 x 3,98 x 0,28 | 6 x 4 | field | 1 | 0 |
| `tete-d-escalier` | Escalier de service | exterieur | 2,82 x 2,78 x 2,25 | 3 x 3 | - | 1 | 0 |
| `tombe-a-croix` | Tombe à croix | exterieur | 0,85 x 1,87 x 1,12 | 1 x 2 | - | 5 | 0 |
| `tombe-a-stele-arrondie` | Tombe à stèle arrondie | exterieur | 0,85 x 1,88 x 0,96 | 1 x 2 | - | 5 | 0 |
| `tombe-a-stele-droite` | Tombe à stèle droite | exterieur | 0,85 x 1,87 x 0,96 | 1 x 2 | - | 6 | 0 |
| `tram-motrice` | Motrice de tram | exterieur | 8,04 x 2,36 x 5,49 | 8 x 3 | - | 0 | 1 |
| `tram-remorque` | Remorque de tram | exterieur | 8,04 x 2,36 x 3 | 8 x 3 | - | 0 | 1 |
| `traverses-empilees` | Traverses empilées | exterieur | 2,73 x 1,21 x 0,61 | 3 x 2 | - | 3 | 0 |
| `wagon-oublie` | Wagon oublié | exterieur | 6,45 x 2,8 x 3,31 | 7 x 3 | - | 1 | 0 |
| `bouche-d-egout` | Bouche d'égout | pose-au-sol | 0,9 x 0,58 x 0,16 | 1 x 1 | - | 0 | 0 |
| `grille-d-arbre` | Grille d'arbre | pose-au-sol | 1,6 x 1,6 x 0,03 | 2 x 2 | - | 0 | 0 |
| `planche-de-jardin` | Planche de jardin | pose-au-sol | 3 x 2 x 0,38 | 3 x 2 | - | 1 | 1 |
| `planche-de-quilles` | Planche de quilles | pose-au-sol | 4,8 x 1,41 x 0,07 | 5 x 2 | - | 1 | 0 |
| `voie-de-tunnel` | Voie ferrée | pose-au-sol | 2,41 x 4 x 0,09 | 3 x 4 | - | 8 | 0 |
| `banderole` | Banderole | fete | 3,93 x 0,13 x 3,2 | 4 x 1 | - | 2 | 0 |
| `brasero` | Brasero | fete | 0,79 x 0,8 x 1,1 | 1 x 1 | relieve | 1 | 0 |
| `estrade-de-fanfare` | Estrade de la fanfare | fete | 3,8 x 2,99 x 2,55 | 4 x 3 | perform | 1 | 0 |
| `grande-marmite` | Grande marmite | fete | 1,69 x 1,66 x 2,46 | 2 x 2 | - | 2 | 0 |
| `guirlande-de-lampions` | Guirlande de lampions | fete | 3,96 x 0,2 x 3,05 | 4 x 1 | - | 3 | 0 |
| `lisse-fleurie` | Lisse fleurie | fete | 4,88 x 0,49 x 1,15 | 5 x 1 | - | 2 | 0 |
| `lumignon` | Lumignon | fete | 0,19 x 0,19 x 0,16 | 1 x 1 | - | 42 | 0 |
| `poteau-de-guirlande` | Poteau de guirlande | fete | 0,09 x 0,13 x 3,05 | 1 x 1 | - | 1 | 0 |
| `tonneau-en-perce` | Tonneau en perce | fete | 0,69 x 0,79 x 1,11 | 1 x 1 | - | 2 | 0 |
| `bois-echoue` | Bois échoué | nature | 0,93 x 0,89 x 0,16 | 1 x 1 | - | 2 | 0 |
| `bouleau` | Bouleau | nature | 2,6 x 2,31 x 5,98 | 1 x 1 | harvest | 1 | 0 |
| `branches` | Branches mortes | nature | 0,89 x 0,95 x 0,26 | 1 x 1 | harvest | 4 | 0 |
| `buisson` | Buisson | nature | 1,16 x 1,12 x 0,78 | 1 x 1 | - | 24 | 0 |
| `caillou` | Caillou | nature | 0,61 x 0,46 x 0,19 | 1 x 1 | harvest | 11 | 0 |
| `caniveau` | Caniveau | nature | 0,72 x 0,78 x 0,21 | 1 x 1 | harvest | 0 | 0 |
| `chene` | Chêne | nature | 4,54 x 4,75 x 4,6 | 1 x 1 | harvest | 11 | 0 |
| `coquelicots` | Coquelicots | nature | 0,59 x 0,68 x 0,54 | 1 x 1 | harvest | 5 | 0 |
| `coquilles-de-greve` | Coquilles sur la grève | nature | 0,68 x 0,63 x 0,09 | 1 x 1 | harvest | 3 | 0 |
| `frene` | Frêne | nature | 3,59 x 3,82 x 6,64 | 1 x 1 | harvest | 0 | 0 |
| `fruitier` | Arbre fruitier | nature | 4,26 x 4,3 x 3,17 | 1 x 1 | harvest | 0 | 0 |
| `galets-veines` | Galets veinés | nature | 0,76 x 0,59 x 0,12 | 1 x 1 | harvest | 2 | 0 |
| `girolles` | Girolles | nature | 0,73 x 0,7 x 0,37 | 1 x 1 | harvest | 2 | 0 |
| `gravats-du-chantier` | Gravats | nature | 0,72 x 0,78 x 0,21 | 1 x 1 | harvest | 0 | 0 |
| `gros-chene` | Gros chêne | nature | 6,29 x 6,59 x 5,81 | 2 x 2 | harvest | 2 | 0 |
| `gros-rocher` | Gros rocher | nature | 1,42 x 1,42 x 0,96 | 2 x 2 | - | 2 | 0 |
| `gros-rocher-moussu` | Gros rocher moussu | nature | 1,45 x 1,43 x 0,86 | 2 x 2 | - | 4 | 0 |
| `herbes-hautes` | Herbes hautes | nature | 0,73 x 0,7 x 0,37 | 1 x 1 | - | 48 | 0 |
| `laisse-de-crue` | Laisse de crue | nature | 0,91 x 0,81 x 0,26 | 1 x 1 | harvest | 3 | 0 |
| `limnees-de-l-etang` | Escargots d'eau vides | nature | 0,68 x 0,64 x 0,12 | 1 x 1 | harvest | 2 | 0 |
| `mulettes-du-bief` | Mulettes de l'anse | nature | 0,62 x 0,61 x 0,06 | 1 x 1 | harvest | 2 | 0 |
| `nenuphars` | Nénuphars | nature | 0,96 x 0,96 x 0,07 | 1 x 1 | - | 3 | 0 |
| `nenuphars-larges` | Tache de nénuphars | nature | 1,85 x 1,85 x 0,08 | 2 x 2 | - | 2 | 0 |
| `nenuphars-petits` | Nénuphars épars | nature | 0,88 x 0,82 x 0,03 | 1 x 1 | - | 2 | 0 |
| `planche-du-cantonnier` | Planche envahie | nature | 0,85 x 0,69 x 0,38 | 1 x 1 | harvest | 1 | 0 |
| `plumes-de-heron` | Plumes au bord de l'eau | nature | 0,88 x 0,82 x 0,35 | 1 x 1 | harvest | 3 | 0 |
| `point-de-fouille` | Sol qui scintille | nature | 0,72 x 0,78 x 0,21 | 1 x 1 | harvest | 6 | 0 |
| `pommier` | Pommier | nature | 4,26 x 4,3 x 3,17 | 1 x 1 | gather | 0 | 0 |
| `pommier-d-automne` | Pommier | nature | 4,26 x 4,3 x 3,17 | 1 x 1 | harvest | 2 | 0 |
| `rocher` | Rocher | nature | 0,93 x 0,7 x 0,48 | 1 x 1 | - | 9 | 0 |
| `rocher-moussu` | Rocher moussu | nature | 0,96 x 0,88 x 0,5 | 1 x 1 | - | 7 | 0 |
| `ronces` | Ronces à mûres | nature | 1,3 x 1,17 x 0,75 | 1 x 1 | harvest | 7 | 0 |
| `ronces-maison` | Ronces | nature | 1,3 x 1,17 x 0,73 | 1 x 1 | harvest | 2 | 0 |
| `roseaux` | Roseaux | nature | 0,78 x 0,73 x 1,73 | 1 x 1 | - | 4 | 0 |
| `saule` | Saule | nature | 4,44 x 4,44 x 3,82 | 1 x 1 | - | 3 | 0 |
| `tessons-du-lavoir` | Tessons au fond de la rigole | nature | 0,78 x 0,58 x 0,03 | 1 x 1 | harvest | 2 | 0 |
| `tilleul` | Tilleul | nature | 5,81 x 5,74 x 5,57 | 1 x 1 | - | 3 | 0 |
