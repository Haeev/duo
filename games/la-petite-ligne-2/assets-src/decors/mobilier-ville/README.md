# Mobilier de ville (Hautefonte, lot H0k)

Modèles légers scriptés, dans le style encré des récoltables d'Aubrune (même atelier de formes, mêmes matériaux nommés), pour ce qu'une grande ville a dans ses rues et que le bourg n'a pas. Nuancier: celui de la bible pour Hautefonte (pierre blonde, fonte verte, zinc, accents rouges et moutarde), dans `[teintes]` de `mobilier-ville.toml`.

```text
bash games/la-petite-ligne-2/assets-src/decors/mobilier-ville/construire.sh   (2 s)
```

Sortie: `assets/commun/decors/ville-mobilier.glb` et ses entrées du manifeste commun `decors.json` (`source: "mobilier-ville"`). Les entrées des autres chaînes, la table `materials` et les cultures ne changent pas: les modèles d'Aubrune restent identiques à l'octet. Le script finit par `CONSTRUCTION mobilier-ville: N modèles, T triangles, 0 erreur(s)`; il échoue sur un budget dépassé, un modèle qui sort de ses cases, un matériau inconnu du manifeste ou un modèle qu'aucune fiche ne cite.

| Fichier                | Rôle                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mobilier-ville.toml`  | gabarits: une entrée par modèle (`id`, `sorte`, `graine`, `cases`, `budget`, `pourquoi`, au besoin `lumiere`, `assise`, `motrice`, `poste`) et le nuancier |
| `ville.py`             | les formes (numpy seul), une fonction par `sorte`                                                                                                          |
| `grands_interieurs.py` | la suite des formes: brasserie de gare et hall d'administration (mêmes règles, mêmes outils)                                                               |
| `construire_ville.py`  | l'écriture en GLB par Blender (`duo-python`), les contrôles et le manifeste                                                                                |

## Les modèles et leur budget

Triangles comptés au manifeste (`triangles`), budget de l'entrée entre parenthèses. Une vue de jeu de 18 x 13 m en montre une dizaine au plus: moins de 5 000 triangles, un appel par exemplaire et par passe.

| Fiche (`donnees/commun/meubles/`) | Modèle                           | Triangles             | Ce qu'il est, pourquoi                                                                                                                          |
| --------------------------------- | -------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `colonne-d-affiches`              | `advertising-column`             | 302 (360)             | colonne de 3,5 m à dôme, affiches en deux rangs: remplace le chevalet de 1,5 m                                                                  |
| `candelabre`                      | `triple-candelabra`              | 408 (480)             | candélabre de place à trois lanternes (4,1 m), une seule lampe (rayon 7 m)                                                                      |
| `fiacre`                          | `hackney-cab`                    | 1 098 (1 100)         | fiacre fermé et son cheval attelé, tête au sud; statique, la bouche du cheval au bout sud de l'emprise pour la brique nourrir                   |
| `abri-de-tram`                    | `tram-shelter`                   | 306 (560)             | abri de fonte et de verre, banc, horaires, ouvert vers la voie                                                                                  |
| `tram-motrice`, `tram-remorque`   | `tram-motor-car`, `tram-trailer` | 561 et 500 (900, 800) | les deux caisses d'une rame de la Compagnie (7,8 m chacune, une fiche ne dépasse pas 8 cases), bout à bout; vitres allumées la nuit (`vitrage`) |
| `banc-de-ville`                   | `city-bench`                     | 250 (300)             | fonte et lattes, assise à 0,45 m (brique `sit`)                                                                                                 |
| `fontaine-de-ville`               | `drinking-fountain`              | 504 (520)             | fontaine à boire de forme originale (vasque octogonale, colonne à quatre becs et gobelets, lanterne à côtes)                                    |
| `grille-d-arbre`                  | `tree-grate`                     | 106 (160)             | grille de fonte de 1,6 m à fleur du pavé, centrée sur le tronc                                                                                  |
| `bouche-d-egout`                  | `storm-drain`                    | 26 (60)               | avaloir dans la bordure et grille au fil d'eau                                                                                                  |
| `boite-aux-lettres-de-ville`      | `pillar-letter-box`              | 126 (200)             | boîte jaune sur pied, fente vers le trottoir                                                                                                    |
| `poste-a-pigeons`                 | `pigeon-spot`                    | 400 (420)             | miettes, fientes et trois pigeons posés: le repère de la brique `feed`, à fleur de sol                                                          |
| `banc-de-quai`                    | `station-bench`                  | 264 (360)             | banc de quai de gare (2 m), plus haut que le banc de ville, plaque émaillée de la Compagnie                                                     |
| `etal-des-quatre-saisons`         | `market-barrow`                  | 578 (800)             | charrette à bras: cagettes de saison, auvent rayé au fond                                                                                       |
| `manchette-du-kiosque`            | `headline-stand`                 | 158 (220)             | chevalet à la manchette du jour et pile de journaux                                                                                             |
| `chariot-a-bagages`               | `luggage-cart`                   | 369 (450)             | chariot à deux roues et timon, deux malles sanglées                                                                                             |
| `enseigne-de-consigne`            | `cloakroom-sign`                 | 120 (150)             | enseigne « CONSIGNE » sur deux pieds; lettres dans `LETTRES` (`ville.py`)                                                                       |
| `butoir-de-voie`                  | `buffer-stop`                    | 166 (200)             | fin de voie: traverse rouge et deux tampons face à la voie (sud)                                                                                |
| `bidon-d-huile`                   | `oil-can`                        | 196 (240)             | bidon, burette et tache; on marche à côté                                                                                                       |
| `cales-de-roue`                   | `wheel-chocks`                   | 54 (80)               | deux cales et leur chaîne, à fleur de pas                                                                                                       |
| `pile-de-traverses`               | `sleeper-stack`                  | 130 (180)             | traverses neuves en trois lits (3 x 2 cases)                                                                                                    |
| `etabli-de-depot`                 | `depot-workbench`                | 202 (260)             | établi du dépôt, pur décor (aucune brique)                                                                                                      |
| `guichet-d-accueil`               | `service-counter`                | 172 (500)             | guichet à tablette (0,98 m) et grilles de laiton, milieu ouvert                                                                                 |
| `avis-de-l-ascenseur`             | `lift-notice`                    | 35 (150)              | avis encadré au mur, flèche vers l'escalier                                                                                                     |
| `plan-du-cinquieme`               | `floor-plan`                     | 52 (260)              | plan d'étage au mur                                                                                                                             |
| `tableau-du-personnel`            | `staff-board`                    | 52 (300)              | tableau à fiches et jetons, au mur                                                                                                              |
| `reglement-du-siege`              | `house-rules`                    | 40 (160)              | règlement sous verre, au mur                                                                                                                    |
| `comptoir-de-brasserie`           | `brasserie-counter`              | 414 (450)             | zinc à 1 m: pompe et égouttoir côté serveur (nord), repose-pieds de laiton côté clients (sud)                                                   |
| `passe-plat`                      | `serving-hatch`                  | 237 (300)             | tablette nue à 0,94 m, quatre faces finies, sonnette au coin de la cuisine; quatre assiettes en carré sans la toucher                           |
| `plonge`                          | `scullery-sink`                  | 406 (450)             | grès émaillé, un bac de mousse et un d'eau claire, égouttoir, col de cygne; dos au mur                                                          |
| `crochet-a-tabliers-salle`        | `apron-rack-dining`              | 318 (420)             | tablette à casquettes et tabliers blancs, au mur; sorte `crochet-tabliers`, `poste = "salle"`                                                   |
| `crochet-a-tabliers-cuisine`      | `apron-rack-kitchen`             | 330 (420)             | le même au poste `cuisine`: tabliers bleus à bavette et poche                                                                                   |

### Grands intérieurs (lot H0w)

49 modèles de plus pour la Brasserie du Terminus et le hall du siège, formes dans `grands_interieurs.py`; triangles, budget et raison d'être de chacun: `mobilier-ville.toml` et le manifeste. Ce qu'il faut savoir avant de les poser:

- **Contre un mur du devant** (sud, ouest), la caméra voit le dos: banquette, banc de hall, vestiaire, casier et vitrine ont le leur fini; un objet mural n'y va jamais (le mur est coupé bas).
- **`zinc-de-bar` et `zinc-de-bar-a-pompe`** s'alignent bout à bout (2 m), arrière-bar un mètre derrière.
- **Lumière**: `lampadaire-a-globes`, `zinc-de-bar-a-pompe`, `desserte-de-salle` et `horloge-sur-pied` portent une lampe (`lumiere`). Le rendu garde les six plus proches du point visé, appliques comprises: les répartir, ne pas les grouper.
- **Rien ne pend au plafond**: la caméra ne le montre jamais, un lustre se lit comme un objet qui flotte (revue du directeur artistique). La lumière monte du sol, d'un comptoir ou d'un mur.
- **Hauteurs réglées sur le plafond du style de pièce** (3,8 m pour `administration`): `colonne-de-marbre`, `pilastre-de-marbre`, `poste-pneumatique` (`hauteur` dans le gabarit).
- **`table-de-brasserie`**: plateau à 0,75 m comme `table-a-manger`, lampe au milieu; les assiettes du service se posent aux quatre places, jamais au centre.

## Ajouter un meuble de ville (aucun code moteur)

1. Dans `mobilier-ville.toml`, copier l'entrée `[[modeles]]` la plus proche (même `sorte`), changer `id` (anglais, traits d'union) et `graine`.
2. `cases`: l'emprise de sa fiche (largeur, profondeur); `budget`: ses triangles au plus; `pourquoi`: sa raison d'être.
3. Une forme nouvelle: une fonction dans `ville.py` (ou `grands_interieurs.py`) et son nom dans `SORTES` (origine au pied, façade vers +z, matériaux de la table du manifeste).
4. Copier une fiche voisine de `donnees/commun/meubles/` (série `ville`), changer `id`, `name`, `"model": "<id>"`, `size`, `pourquoi`.
5. `bash construire.sh`: 0 erreur.
6. `pnpm exec vitest run tests/rendu/gare-et-voirie.test.ts` (chaque fiche de la série `ville` a son modèle, sous son budget, dans ses cases).
7. Regarder de près: le poser par l'Atelier (`pnpm atelier poser`), puis `pnpm atelier voir <lieu> --vue libre --cible x,y --largeur 8`.

## Poser dans Hautefonte (level designer)

Les fiches sont prêtes; la pose est celle du plan (`dehors/mobilier.json`, par l'Atelier). À remplacer quand le plan le décide: `panneau-d-affichage` des colonnes par `colonne-d-affiches`, `reverbere` des candélabres de la place par `candelabre`, `banc` de la place et du parvis par `banc-de-ville`, `boite-aux-lettres` jaune par `boite-aux-lettres-de-ville`, `pompe` de la borne-fontaine par `fontaine-de-ville`, `arret-banc` par `abri-de-tram`; fiacres à la station du terre-plein (2 x 6 cases, tête vers le porche), une rame (`tram-motrice` puis `tram-remorque` à l'est, sur la même voie) à l'arrêt, grilles sous les tilleuls, bouches d'égout contre les bordures.
