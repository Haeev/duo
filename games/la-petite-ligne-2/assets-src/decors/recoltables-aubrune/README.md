# Récoltables d'Aubrune: tout ce qu'on récolte et tout ce qui pousse dehors

Style encré validé (référence: la végétation de la scène d'essai, `src/rendu/demo-encre/vegetation.ts`), porté en modèles livrés. Identité du lieu: campagne, herbe tendre, terre blonde, bois miel. Un autre lieu aura son dossier, son nuancier et ses essences.

```text
bash games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/construire.sh     (tout, 10 s)
bash games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/planche/planche.sh (planche, 3 min)
```

Sorties, dans `assets/commun/decors/` (les fiches de meubles de `donnees/commun/` servent dans plusieurs lieux et `DecorModels` charge ce dossier une fois; le nom du fichier porte le lieu): `aubrune-arbres.glb`, `aubrune-recoltes.glb`, `aubrune-potager.glb`, et leurs entrées dans le manifeste commun `decors.json` (`source: "recoltables-aubrune"`, tables `materials` et `crops`). Le script finit par `VERIFICATION recoltables: ... 0 erreur(s)`.

## Ajouter un récoltable (aucun code)

1. Ouvre `recoltables.toml` et copie l'entrée `[[modeles]]` la plus proche (même `famille`: arbre, buisson, rocher, fleur, bois, repere, parcelle, culture).
2. Change `id` (anglais, minuscules, traits d'union) et `graine` (elle fixe la forme).
3. Arbre: choisis ou copie une `[essences.<nom>]` (fût, houppier, teintes, fruits). Culture: `culture` est l'identifiant de sa fiche `donnees/commun/cultures/`, dont le nombre de stades est lu.
4. Ajoute au besoin `variantes` (autres formes tirées à la pose) et `etats` (`stump`, `winter`, `bare`, `chipped`; pour un arbre semé, `far` et `shade`: ses versions allégées, réglées par `[allege.far]` et `[allege.shade]`, que le rendu pose loin du couloir de jeu et dont il fait les ombres portées).
   `pose = { cap = true, echelle = [a, b] }`: écarts de pose propres au modèle et à ses variantes, à la place de ceux de la famille (un modèle trop petit à la caméra de jeu se grossit ici, sans retoucher les formes).
5. Une teinte nouvelle: une ligne dans `[teintes]` (deux ou trois tons, une pièce tire le sien).
6. `bash construire.sh`: modèles, manifeste et contrôle (budget, sol, matériaux, états attendus par les fiches).
7. Branche la fiche: `"model": "<id>"` dans `donnees/commun/meubles/<meuble>.json`, ou `"model": "crop-<culture>"` dans la fiche de la culture.
8. Regarde-le: ajoute-le à une vue de `planche/monter.py`, puis `planche/planche.sh`.
9. `pnpm exec vitest run tests/rendu/recoltables.test.ts`: aucune ressource des données sans modèle.

## Ajouter une essence d'arbre (aucun code)

1. Dans `recoltables.toml`, copie le bloc `[essences.<nom>]` le plus proche (port voisin) sous un nouveau nom.
2. `fut`: hauteur jusqu'à la fourche, rayon au pied, pans, `sinuosite`, `penche`. `feuillage` et `ecorce`: deux lignes de `[teintes]` (en ajouter au besoin); `marques` pour des taches d'écorce, `fruits` s'il en porte.
3. `houppier`: `rayon` et `hauteur` de référence; `tete` (bord de la masse au bout de la flèche, son rayon); `etages`: masses du pourtour par étage (`masses`, plages `haut` et `rayon`, `ecart` au fût, `tour`). La silhouette se lit là: large et bas (chêne, pommier), haut en deux étages (frêne), étroit et étagé (bouleau).
4. `festons`, `segments`, `rangs`, `dome`, `dents`: le grain des masses. Le budget (1 200 triangles, 520 pour `far`, 220 pour `shade`) se règle d'abord par `segments` et `festons`.
5. Copie une entrée `[[modeles]]` d'arbre: `id`, `essence = "<nom>"`, `graine`, `variantes`, `etats` (`stump`, `winter`, `bare`, `far`, `shade`).
6. `bash construire.sh`: la charpente écarte seule les masses du fût et des branches (aucune pièce n'en traverse une autre, dans aucune version); le contrôle doit finir à 0 erreur.
7. Regarde-le à côté du mannequin (`planche/planche.sh`, vue `chenes` ou `frenes-bouleaux`) et à la caméra du jeu (`pnpm atelier voir`).

## Ce que le rendu lit

- **Modèle d'un meuble**: `model` de sa fiche (inchangé). `DecorModels.instantiate(model, clé, état)` tire la forme (`variants`), le cap et l'échelle (`jitter`) de la clé de l'exemplaire (son identifiant dans le lieu: la même forme chez les deux joueurs); l'état garde ce cap et cette échelle. Ce que le jeu lit dans l'état transmis: `src/rendu/lieu/recoltes.ts` (README du dossier).
- **États** (`decors-manifeste.ts`): `stateModel(model, état)` rend le modèle de `stump` (arbre abattu), `bare` (sans fruits, tas vide), `winter` (sans feuilles), `chipped` (rocher entamé), `tilled` et `watered` (case bêchée, arrosée, de 1 m, à poser sur le potager); `null`: il ne reste rien (`after: "gone"`).
- **Cultures**: `cropModel(crop.model, stade, à arroser)` rend le modèle d'une case (le stade `stages.length` est mûr). Les plants sont posés sur les billons: même origine que la case bêchée.
- **Matériaux** (table `materials` du manifeste, lue par `mergeNamed` de `decors.ts`): la couche de traits et la prise au vent viennent du NOM; la teinte de `COLOR_0`. Chaque modèle est fusionné au chargement en un seul maillage (un appel de dessin par exemplaire).

| Matériau    | Emploi                                 | Couche  | Vent                  |
| ----------- | -------------------------------------- | ------- | --------------------- |
| `feuillage` | touffes, feuilles des ronces           | `leaf`  | plie et frémit        |
| `ecorce`    | tronc et branches d'un arbre vivant    | `bark`  | plie avec le houppier |
| `bois`      | souche, bûche, piquet, branche morte   | `grain` |                       |
| `pierre`    | rochers, cailloux, éclats              | `face`  |                       |
| `mousse`    | plaques de mousse                      | `leaf`  |                       |
| `terre`     | friche, billons, mottes, flaques       | `dirt`  |                       |
| `tige`      | tiges, herbes, feuilles des plants     | `plain` | plie                  |
| `fruit`     | pommes, mûres, radis, tomates          | `plain` | plie                  |
| `fleur`     | corolles, ombelles, massettes, bouchon | `plain` | plie                  |
| `flamme`    | langues de flamme, verre des lampes    | `plain` | luit (`flame`)        |
| `braise`    | braises et lit de braise d'un feu      | `plain` | luit (`flame`)        |

Feux (`feu.py`, remarques du client du 2026-11-11: « le feu est mal fait, il doit être animé »): marmite, four, grand chaudron, brasero, poêle et lumignon brûlent d'un même foyer: bûches croisées (`bois`) qui reposent les unes sur les autres, lit de cendre, braises (`braise`), et des langues de flamme (`flamme`) de taille inégale, chacune une pièce à part (un morceau d'un seul tenant, pied enfoncé de 1 cm dans la braise ou dans le bois), la plus haute au milieu, jamais au-dessus du plafond (cul de la marmite, linteau du four). Rien n'est animé ici: le nuanceur du jeu peut animer les morceaux de `flamme`. Attention: `mergeNamed` fusionne le modèle et ne garde que la nature (`flame`) du matériau, commune à `flamme` et `braise`; pour animer les seules flammes, le rendu devra garder le nom (ou une nature à part). Un feu éteint (`vif = False`: four `bare`, grand chaudron `bare`) garde ses bûches noircies sur la cendre, sans braise ni flamme.

- **Vent**: le nuanceur du jeu plie ce qui est souple selon la hauteur au-dessus de l'origine du modèle (le pied). Il n'y a donc pas d'attribut de poids dans les GLB: l'origine au pied suffit.
- **Normales**: imposées. À plat pour la pierre et le bois; rayonnant du coeur de chaque touffe pour le feuillage (l'ombre dessine une masse); lissées pour la terre (pas d'arête tracée entre deux billons).
- **Faces absentes**: ni dessous ni UV (la caméra plonge de 35 à 50 degrés, la matière encrée projette ses traits).

## Raisons d'être

- Le houppier commence à la hauteur du fût (2,9 m pour le chêne, 2 m pour le pommier): on passe dessous. À 50 degrés de plongée il cache quand même le haut du personnage qui travaille au pied: l'effacement du rendu doit suivre `size` du manifeste (largeur réelle du houppier), pas la case du tronc.
- Un arbre (refait le 2026-12-04, `familles._charpente`): un fût qui monte jusque dans la masse de tête et y finit, des branches maîtresses qui partent du fût (leur pied dans le bois, à des hauteurs distinctes) et finissent au coeur de leur masse, des masses de feuillage fermées (`Atelier.masse`: dôme, bord en dents de feuilles, ventre), jamais des plaques. La charpente écarte chaque masse du fût, choisit la hauteur de départ d'une branche et la place des festons avec le critère même du contrôle des volumes, pour l'arbre entier et ses versions allégées; tous les états d'une forme (feuillu, sans fruits, hiver, `far`, `shade`) gardent la même charpente. En hiver, des rameaux nus naissent à des places distinctes du bout de chaque branche. Une branche allégée (`far`, `shade`) est un seul tronçon, et disparaît quand sa masse est déjà tenue par ses voisines.
- Une branche finit dans sa masse; une ronce retombe sur son fourré; les fruits sont posés sur le dessus des masses, là où la caméra les voit.
- Une case bêchée est une planche de terre relevée de 7 cm (plus haute que les bosses de la friche qu'elle recouvre) qui porte trois billons; les plants poussent sur les crêtes; l'eau brille au fond des sillons d'une case arrosée; une plante à arroser a les feuilles tombantes et jaunies, sur une terre claire.
- Le piquet d'un pied de tomate est planté dès la première vraie feuille et dépasse toujours la plante.
- Repères: la fouille se voit à ses éclats clairs sur une motte, la pêche à son bouchon rouge et blanc pendu au piquet, le coin à insectes à ses ombelles blanches, en touffe de fleurs des champs de 30 à 40 cm (une ombelle de 12 à 17 cm, pas plus: à 18 m de vue des ombelles de 30 cm se lisaient en « fleurs blanches géantes »).

## Fichiers

| Fichier                          | Rôle                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------- |
| `recoltables.toml`               | budgets, matériaux, nuancier, essences, modèles: la seule chose à modifier    |
| `formes.py`                      | atelier des formes (masse fermée, touffe, fût, galet, feuille), numpy, scipy  |
| `familles.py`                    | une fonction par famille, variantes et états                                  |
| `amenagements.py`                | haies, talus, rangs du labour, voie, meubles, ouvrages (repères)              |
| `plantes.py`                     | ports des cultures: carotte, poireau, pomme de terre, fleurs                  |
| `fetes.py`                       | décor des fêtes (meubles du dehors, lumières)                                 |
| `construire.py`, `construire.sh` | écriture des GLB par Blender, manifeste, puis contrôle                        |
| `elagage.py`                     | retrait des faces jamais vues (entrées `elaguer = true`: les trains)          |
| `verifier.py`                    | contrôle sans Blender (GLB, budgets, sol, fiches du jeu, volumes)             |
| `controle_volumes.py`            | trous vus de dos, pièces qui flottent, pièces qui en traversent une autre     |
| `feu.py`                         | foyer commun: bûches, braises, langues de flamme                              |
| `mobilier.py`                    | mobilier repris de l'ancienne chaîne (lits, armoire, pompe, voiture du train) |

## Une même forme en deux teintes (`repeint`)

Série campagne (meubles `-miel` et `-sauge`): copie l'entrée `[[modeles]]` de la forme, change `id`, et ajoute `repeint = { bois_meuble = "sauge_bois", bois_clair = "sauge_clair", bois_sombre = "sauge_sombre" }` (teinte que la forme demande = teinte du nuancier qui la remplace; `construire.py` lit le champ, `Contexte.repeint`). Les deux séries sont écartées en valeur autant qu'en teinte (`miel_*` clair et chaud, `sauge_*` foncé et froid, luminance du corps 0,45 contre 0,22): sur l'écran du PC, deux bois clairs voisins se confondent. Les vignettes des mêmes meubles (`assets-src/interface-encre/generer-meubles.py`, `MIEL` et `SAUGE`) prennent les mêmes tons, tirés du nuancier 0.2. Formes: `bibliotheque` (bibliothèque basse, dos au mur), `table-de-chevet`, tabouret et coffre de leurs entrées d'origine.

## Contrôle des volumes (ce que le client voit en tournant autour)

Le client regarde chaque modèle dans une visionneuse, de tous les côtés et de près. `verifier.py` lit chaque GLB et cherche (`controle_volumes.py`, numpy seul, deux processus):

- **trou**: d'un point de vue de côté (8 degrés) jusqu'à l'aplomb, le premier triangle touché est vu de dos (face manquante, plaque à simple face vue de derrière, bout de tube ouvert, dedans d'un volume ouvert). Pas compté: ce qui touche le sol (2 cm), les bouts d'un module de file, le dos d'un objet contre le mur (`appui = "mur"` dans l'entrée, ou couche `wall` de la fiche).
- **flotte**: une pièce (morceau d'un seul tenant) reliée au sol (au billon pour une culture, au mur pour un objet mural) par aucune chaîne de pièces distantes de moins d'un centimètre. Les bords libres sont refermés pour juger l'appui (un plateau sans dessous repose sur ses pieds).
- **traverse**: une pièce en perce une autre de part en part (une même arête entre et ressort, et passe à 5 mm au moins de sa surface): pied qui ressort d'un plateau, jambe de trépied à travers un chaudron. Une pièce posée, enfoncée ou accrochée par ses deux bouts (anse) ne compte pas.

Pièges vus: deux boîtes jointives au même plan (faces confondues) et le tremblé font de fausses percées; décaler de 1 à 2 mm (joint) ou enfoncer franchement. Un tube ouvert (`bouts`) se voit par son bout. Une boîte penchée sans dessous (`sans="y-"` par défaut de `s.box`) montre son dedans: `sans=""`.

`[volumes] a_reprendre` (dans `recoltables.toml`) liste les modèles dont les défauts sont connus et pas encore repris: leurs défauts s'affichent en `A REPRENDRE` sans faire échouer la construction; tout autre modèle doit être net. La liste ne fait que rétrécir.

Reprises du 2026-12-04 (119 modèles au relevé, 87 restants, 32 repris: objets d'intérieur, rangements muraux, bûches et tas de bois, tapis, cuisine, comptoirs, étals, lanternes, décor de fête). Les gestes qui reviennent: un objet mural a `appui = "mur"` dans son entrée (la fiche en couche `wall` suffit) et son dos est fermé (`sans=""`), jamais une boîte ou un disque ouvert sur le mur; un cercle de fer fait partie du volume du fût (`revolution` de `mobilier.py`, `cercles`), jamais un anneau ouvert posé autour; une étoffe à une face est `double=True`; une bûche couchée est un `rondin_z` posé sur le sol ou sur deux autres; un tapis est un volume de 12 mm dont la tranche touche le plancher; une chaîne, une patte ou un crochet relie tout ce qui pend. Arbres, buisson à baies et rocher moussu repris le même jour (44 modèles: houppiers en masses fermées, voir « Raisons d'être »; mousse en coussins assis au vrai dessus de la pierre). Cultures reprises le 2026-12-05 (25 modèles, voir « Cultures reprises »), puis les 18 derniers le même jour (voir « Derniers modèles repris »): il n'en reste aucun.

## Mobilier repris de l'ancienne chaîne (`mobilier.py`, `aubrune-mobilier.glb`)

Famille `mobilier`: les meubles que des fiches posent encore et qui venaient de l'ancienne chaîne arrondie (retirée, voir `../README.md`), refaits en style encré sous leurs identifiants: `bed-double`, `bed-single`, `chair-farm`, `table-farm`, `wardrobe`, `chest`, `bench-platform`, `tub`, `fence`, `platform-sign`, `water-pump`, la voiture du train de nuit (`train-*`), et les meubles du bourg `well` (puits), `barrel` (tonneau), `crate` (caisse), `log-pile` (tas de bûches), `bench-farm` (banc de ferme), `sink-stone` (abreuvoir et sa borne-fontaine); puis `crossing-gate` (lisse de passage à niveau, fiche `lisse-de-passage-a-niveau`) et `music-stand` (pupitre de fanfare, fiche `pupitre`). Le manifeste reçoit `seat` (assise: hauteur, bord avant), `bed` (couchage) et `top` (plateau). Ajouter: copier l'entrée de la même `sorte`, changer `id` et `graine`; une forme nouvelle est une branche de `_un_meuble`. Outils de forme: `revolution` (fût autour de y, cercles de fer pris dans le même volume), `bloc_arc` (pierre taillée en arc), `rondin_z` (bûche couchée), `_poutre_x` (poutre à bandes).

## Parties mobiles (nœuds enfants)

Un modèle peut avoir des parties que le jeu fait bouger: dans la forme, `with s.noeud("<nom>", pivot, axe="x", ...)` autour de ce qui bouge. `construire.py` en fait un nœud enfant du modèle dans le GLB, nommé, posé à son pivot (le maillage autour de ce pivot), et le manifeste reçoit `nodes` (`pivot` et les réglages donnés: axe, débattement). Le contrôle vérifie les enfants (noms, pivots) et juge les volumes au repos, parties mobiles comprises.

| Modèle          | Nœud                         | Pivot (m)                     | Mouvement                                    |
| --------------- | ---------------------------- | ----------------------------- | -------------------------------------------- |
| `draisine`      | `balancier`                  | (0; 1,54; 0)                  | bascule autour de x, plus ou moins 14 degrés |
| `draisine`      | `roue-avant`, `roue-arriere` | (0; 0,51; plus ou moins 0,80) | roulent autour de x (rayon 0,25)             |
| `crossing-gate` | `lisse`                      | (-1,95; 1,00; 0,19)           | autour de z: 0 baissée, +80 degrés levée     |

Attention, côté jeu: `mergeNamed` (`src/rendu/lieu/decors.ts`) fusionne tout le modèle en un seul maillage au chargement; les nœuds enfants y disparaissent (le modèle s'affiche entier, immobile). Pour animer ces parties, le rendu doit fusionner chaque nœud de `nodes` à part et le garder comme enfant nommé.

Draisine: même voie que les trains, les roues se posent sur le rail (dessus à 0,26 m): essieux à 0,51 m, plancher à 0,82 m (au-dessus des roues, boudin compris), bancs à 42 cm du plancher (1,24 m), pivot du balancier à 72 cm du plancher (1,54 m). La fiche `donnees/lieux/aubrune/vehicules/draisine.json` doit passer à `deck` 0,82 et `height` 1,7 (pieds des joueurs sur le plancher), avec les deux valeurs attendues de `tests/rendu/vehicules.test.ts` (0,62 et 0,5): à faire par le dev de la draisine.

| `planche/` | page de contrôle sur le rendu encré du jeu, captures, montage |

## Aménagements: haies, berges, labour, meubles, repères (`amenagements.py`)

Ce qui restait en blocs provisoires, dans la même chaîne (mêmes teintes, mêmes règles, même contrôle). Fichiers: `aubrune-lisieres.glb` (modules de file), `aubrune-meubles.glb`, `aubrune-ouvrages.glb`. Planche: `bash planche/provisoires.sh` (2 min 30), qui écrit `docs/jeux/jeu-1/refonte/planches/provisoires-aubrune.png`.

| Famille   | Modèles                                                                                                                                                                                 | Budget | Branché en jeu                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------- |
| `haie`    | `hedge` (et `-b`, `-c`), `hedge-end`, `hedge-corner`                                                                                                                                    | 60     | oui, en files fusionnées (voir plus bas)       |
| `talus`   | `bank` (et `-b`), `bank-end`, `bank-corner`, `bank-corner-inner`                                                                                                                        | 60     | oui, même chaîne                               |
| `rang`    | `field-row` (et `-b`): un mètre de rang du labour, le long de z                                                                                                                         | 60     | oui, même chaîne                               |
| `meuble`  | `four`, `cuisiniere`, `plan-de-travail`, `rechaud`, `comptoir` et `comptoir-*`, `ratelier` et `ratelier-forge`, `enclume`, `etabli`, `meule`, `poulailler`, `etal`, `miroir`, `marmite` | 600    | oui, par le champ `model` des fiches           |
| `ouvrage` | `water-tower`, `water-crane`, `semaphore`, `mill-wheel`, `tunnel-portal`, `dovecote`                                                                                                    | 2 500  | oui, sauf `water-crane` (pas de place au plan) |

Ajouter un meuble: copier l'entrée `[[modeles]]` de la même `sorte` (ou une garniture de comptoir: `buvette`, `epicerie`, `fournil`, `mercerie`, `cafe`), changer `id` et `graine`, `etats = ["bare"]` si la fiche a un stock qui se vide, puis `construire.sh` (il refuse un meuble qui sort des cases de sa fiche) et `"model": "<id>"` dans la fiche. Une forme nouvelle de meuble est une branche de `_meuble`.

### Ajouter une sorte de lampe (aucun code)

1. Dans `recoltables.toml`, copier une entrée `famille = "luminaire"` (`street-lantern`, `platform-lantern`, `door-lantern`), changer `id`, `graine`, `pourquoi`; `lumiere = { rayon = 5.0 }` (rayon de la flaque, m), au besoin `couleur = "#rrggbb"` et `force`. Le verre se peint en `flamme`: il luit quand la lampe est allumée.
2. `construire.sh`: le manifeste reçoit `light` (foyer calculé par la forme, rayon, couleur).
3. Copier une fiche `donnees/commun/meubles/reverbere.json`, changer `id`, `name` et `"model": "<id>"`.
4. Poser des meubles de ce type dans `carte.json` du lieu, chacun avec son `pourquoi` (où l'on passe la nuit).
5. Rendu (`src/rendu/encre/lumieres.ts`): au dehors, la lampe s'allume à son rang à la tombée du jour (`INK_SETTINGS.lamps`); contre une façade (`attachReach`), elle suit l'éclairage du bâtiment.
6. Fenêtres: un commerce s'éclaire à ses heures, une maison selon le planning de ses habitants; un bâtiment sans habitant déclare `eclairage` (plages `de`, `a`, `niveau`, `force`) dans sa fiche de `batiments/`.
7. Borne: les `MAX_LAMPS` (6) lampes et `MAX_WINDOWS` (8) fenêtres allumées les plus proches du point visé posent leur lumière; les autres gardent leur verre allumé.
8. Test: `tests/rendu/eclairage.test.ts`.

Modules de file (haie, talus, rang): chaque module court d'ouest en est sur exactement 1 m (le rang, du nord au sud), ses deux bouts ont le même profil, sans tremblé, et des normales tirées du profil seul: n'importe quelle suite de formes se raccorde. `bout` ferme la file à l'est, `angle` tourne de l'ouest vers le nord (haie), `angle` et `angle_rentrant` suivent l'eau au sud et à l'est (talus); le rendu les tourne d'un quart de tour pour les autres côtés. Le contrôle refuse un module qui ne commence pas à -0,5 m ou qui sort de sa case.

Branchement en jeu (`src/rendu/lieu/files.ts`, données dans `reglages-files.ts`, recette dans `src/rendu/lieu/README.md`):

- Haies, talus, rangs: une file par cases (`RUN_SORTS`), un module par case choisi d'après ses voisines (forme tirée de la case, bout, angle, quart de tour, miroir du bout de talus, côté de l'eau), chaque sorte fusionnée en un maillage par tuile, chaque file d'une seule pièce de contour.
- Repères: un modèle par nature (`LANDMARK_LOOKS`: `chateau-d-eau`, `signal`, `roue`, `portail`, `pigeonnier`), orienté par la voie ou le bief. La grue à eau `water-crane` n'est pas posée: le plan ne donne pas sa place (à ajouter au plan par le level designer, puis une nature de repère).

## Objets d'intérieur (`interieurs.py`, `aubrune-objets.glb`)

29 objets qui densifient les pièces (budget 150, 300 pour `coat-rack`, `dresser`, `wood-stove`, `vegetable-crate`), chacun avec sa fiche posable dans `donnees/commun/meubles/` (`deco.layer`). Origine au centre de l'emprise, avant vers +z; selon la couche: `floor` et `rug` au plancher, `top` à y = 0 sur le plateau qui le porte (le rendu doit l'élever au `top` du meuble porteur), `wall` contre le mur en z = -0,5 avec ses hauteurs réelles (cadre à 1,62 m, régulateur à 2 m). Lampes (`table-lamp`, `oil-lamp`, `wood-stove`): verre ou abat-jour en `flamme`, `lumiere` dans l'entrée, comme les lampes du dehors. Le contrôle refuse un objet qui sort des cases de sa fiche.

Ajouter un objet: copier l'entrée `famille = "objet"` la plus proche dans `recoltables.toml` (même `sorte`, ou `forme` pour un cadre, `groupe` pour les bocaux), changer `id` et `graine`, `construire.sh`, puis copier une fiche voisine (`lampe-de-table.json`, `cadre-portrait.json`) avec `"model": "<id>"`. Une forme nouvelle est une branche de `_objet`.

## Trains vus du dehors (`vehicules.py`, `aubrune-trains.glb`)

`railcar` (l'autorail du 5 h 12), et le train du samedi: `tank-engine`, `passenger-coach`, `luggage-van` (budget 2 500 par véhicule). Origine au centre du véhicule au niveau du ballast, longueur le long de z, avant vers +z; mesures de la voie du jeu: roues sur le rail (dessus à 0,26 m, rails à 0,72 m de l'axe), caisse de 2,7 m (15 cm de jeu au nez du quai à 1,5 m de l'axe), plancher à 1 m, deux marches de 29 cm sous chaque porte, portes des deux côtés. Les vitres des voyageurs sont en `vitrage` (verre qui s'allume avec les lampes, comme `flamme`): la nuit la caisse est éclairée; `lumiere` pose la flaque de la voiture sur le quai. Tampon contre tampon: autorail 14,52 m, locomotive 8,9 m (tampons de 4,46 m à l'avant et 4,61 m à l'arrière du centre), voiture 12,92 m, fourgon 9,92 m. Branchés par les données: le champ `train` d'un événement cite ses véhicules par identifiant (`donnees/lieux/aubrune/evenements/`), `src/rendu/lieu/trains.ts` les pose sur la voie. La scène du trajet du prologue (`src/rendu/voyage/`) montre `railcar` (`train` de ses réglages).

Planche: `bash planche/trains-interieurs.sh` (11 vues, environ 3 min), qui écrit `docs/jeux/jeu-1/refonte/planches/trains-et-interieurs.png`.

## Cultures, fêtes, voie (troisième lot)

Planche: `bash planche/cultures-fetes.sh` (9 vues, environ 3 min), qui écrit `docs/jeux/jeu-1/refonte/planches/cultures-fetes-reprises.png`.

- **Cultures** (`plantes.py`, ports à côté de `rosette` et `tuteur`): `fanes` (carotte), `eventail` (poireau), `touffe` (pomme de terre), `fleur` (les douze fleurs des collections). Une fleur se règle dans son entrée: `forme` (silhouette vue de haut: etoile, marguerite, capitule, pompon, pensee, coupe, cornet, collerette, frange, rose, grappe, clochettes), `feuillage` (lance, ronde, larges, fines, buisson), `fleurs` par plant, `rayon` d'une tête, teintes `corolle`, `coeur`, `feuille`. Ajouter une fleur: copier l'entrée la plus proche, changer `id`, `culture`, `graine` et les teintes, `construire.sh`, puis `"model": "crop-<id>"` dans sa fiche. Une culture sans fiche (`carotte`, `poireau`, `pomme-de-terre` aujourd'hui) donne `stades`: la fiche le remplace dès qu'elle existe. Têtes de 4 à 8 cm de rayon, un peu tournées vers le sud: plus petites, elles se perdent dans leur trait à la caméra de jeu.
- **Fêtes** (`fetes.py`, famille `fete`, `aubrune-fetes.glb`, budget 600): `festival-candle` (lumignon), `lampion-garland` (4 cases, poteau ouest; `lampion-pole` ferme la file à l'est), `bandstand` (4 x 3), `festival-cauldron` (2 x 2, état `bare`), `brazier`, `crossing-gate-flowered` (5 x 1, bras le long de x: tourner la fiche pour qu'il barre la route), `festival-banner` (4 x 1), `banquet-table` (3 x 1), `tapped-barrel`, `chalk-board`. Ce qui brûle est en `flamme`, avec `lumiere`. Fiches dans `donnees/commun/meubles/` (seul `lumignon` est posable par les joueurs); rien n'est posé sur les cartes.
- **Voie** (famille `voie`, `aubrune-lisieres.glb`): `rail-cutting` (et `-b`, tranchée: ballast, fossés d'eau, talus de 1,6 m et son revers) et `rail-bed` (au ras du pré), un mètre le long de z, sous les traverses du jeu. Posés par le moteur le long du tracé des voies (`TRACK_BED` de `src/rendu/lieu/reglages-files.ts`, `lits-de-voie.ts`).
- **Reprises** (revue visuelle du 2026-11-11): `tunnel-portal` porte son coteau modelé (crête à 9 m, flancs retenus par les murs en aile, rochers, arbustes, deux jeunes arbres); `comptoir-fournil` est une vitrine (bas de bois, caisse vitrée à cadre, pains visibles par le dessus); comptoirs de l'épicerie au vert des volets, de la mercerie à la tuile, du café en bois (nuancier-v02, `aubrune_jour`).

## Cultures reprises (2026-12-05)

Les 25 cultures de `a_reprendre` sont nettes (trou, flotte, traverse) et sortent de la liste. Les gestes qui reviennent, à garder pour toute nouvelle culture:

- Une pièce de plante se tient au pied par une chaîne de pièces à moins de 1 cm: pétiole (`brin`) sous une feuille ronde, foliole qui part de la nervure de sa fane (`_nervure`), fil de collerette posé dans le plan de l'étoile, cane de bois du rosier qui monte du billon et finit dans sa masse.
- Un coeur, un second disque ou des fils reprennent la matrice de la corolle (`_disque` la rend): la tête de fleur penchée emmène tout avec elle.
- Une fleur ou un fruit posé sur un feuillage s'enfonce un peu dedans (ou s'accroche au bord d'une masse); jamais à une hauteur calculée à côté.
- Une tige ne traverse pas une masse fermée: une clochette pend sous la hampe (la pointe contre elle), les fleurs de giroflée se tiennent de part et d'autre de la hampe, du côté opposé à l'autre hampe. Une tomate au piquet est faite de masses fermées (`masse`, dessous compris, donc rien à voir par en dessous) et de tronçons de piquet et de tige qui finissent DANS une masse et repartent de la suivante; les fruits s'accrochent au bord, à plus de 10 cm du piquet.
- Dessous d'une calotte vue de côté: `calotte(..., fond=...)` referme le dessous des touffes qui n'ont aucune tige à laisser passer (pomme de terre). Une calotte qu'une tige traverse reste ouverte.

Contrôle rapide sans tout reconstruire: `verifier.py <décors> <donnees> --seuls crop-tomate-3,...`. Le poids des décors est tenu: toute reprise est neutre ou plus légère (relevé: octets cumulés des GLB de `assets/commun/decors/`).

## Derniers modèles repris (2026-12-05): `a_reprendre` est vide

Les 18 derniers (4 véhicules, 7 ouvrages, 7 meubles et aménagements) sont nets; la liste `[volumes] a_reprendre` est vide et doit le rester. Planches avant et après: `bash planche/modeles-repris.sh <dossier>` (une fois sur les GLB d'avant, une fois sur ceux d'après), puis `python3 planche/modeles_repris.py planche <avant> <après> docs/jeux/jeu-1/refonte/captures/modeles-repris-2026-12-05`. Les gestes qui reviennent:

- Ce qui roule est porté: chaque essieu a son arbre entre les roues, bouts dans les moyeux (`essieu` de `vehicules.py`), et les roues tournent à 5 mm des longerons ou des plaques de garde qui les tiennent (`GARDE`, 0,785 m de l'axe; châssis intérieur de la locomotive à 0,655 m); une roue est fermée des deux côtés (sa face du dedans se voit sous la caisse).
- Poids tenu: les quatre trains ont `elaguer = true` (`elagage.py`, appelé par `construire.py`): les faces que l'on ne voit sous aucun angle au-dessus du sol (rendu au pas de 2 cm, 13 hauteurs, 24 caps) sont retirées. À réserver aux modèles faits de boîtes collées: un modèle dont une face ne se voit que par un joint de quelques millimètres (assises du château d'eau) ne s'élague pas, le joint montrerait le vide.
- Rien ne pend sans attache: une main courante, un rail de porte, une vitre se posent à 6 mm de la caisse (plaques à `DEMI_LARGE + 0,006`); des marches pendent à une joue de tôle sous le tablier; un feu de tête se pose sur la porte de la boîte à fumée; un cylindre se pend sous le tablier.
- Un arbre ou une traverse qui passerait à travers une pièce est coupé en tronçons qui finissent dedans (arbre de la roue du moulin dans ses moyeux, arbre de la meule dans la pierre, traverse du réverbère dans le fût); un collier autour d'un mât est un fourreau fermé dessus et ouvert dessous; un chapeau carré se tourne pour couvrir son boîtier carré.
- Une plaque ne se pose pas à cheval sur une pile à pans (les lits de l'assise la percent): contre le sommet du polygone, 2 mm devant; une plaque de pivot se pose devant l'arête du mât.
- Un arêtier est un chaperon assis sur les deux pans (ses bouts en dard jusqu'à l'arête), jamais une barre couchée dans l'arête.
- Un volume ouvert qui laisse un jour se ferme dessus: assises d'une pile (joint de 5 mm), cercles d'une cuve, socle, toit autour d'un poinçon, jupe d'une estrade sous ses planches, boîte à fumée derrière la chaudière, bouts d'un talus de voie (1 mm en retrait: le module voisin les cache).
- Ce qui est posé sur une terre bosselée prend sa hauteur sous lui (`sol_a` de `_friche`); une flaque s'écarte des mottes.
- Deux planches qui se touchent n'ont pas de tremblé (le tremblé croise les faces jointives); un pied se pose à 4 mm d'un plancher qui tremble de 2 mm.

## Livrés sans fiche de jeu (à brancher par le game designer et le level designer)

`berry-bush` (buisson à baies), `rock`, `rock-mossy`, `boulder`, `boulder-mossy` et leurs états `chipped` (aucune ressource de pierre à miner dans les données), `wild-herbs`. Les états `winter` attendent que le rendu lise la saison.

Branchés sans meuble: `fishing-spot` sur la berge de chaque coin de pêche de `lieu.json`, `insect-spot` dans les zones de `nature.json` (`markers` de `src/rendu/lieu/reglages-recoltes.ts`); `oak-tree`, `ash-tree`, `birch-tree` et `berry-bush-bare` pour la végétation semée par tuile (`semis`).

## Baquet, nichoir, poteau indicateur, boîte aux lettres, trouvailles de berge (2026-12-04)

Dans `mobilier.py` (sortes `baquet-rond`, `nichoir`, `poteau-indicateur`, `boite-aux-lettres`, `plumes-heron`, `coquilles-greve`, `mulettes`, `limnees`, `tessons`, `galets-veines`), fiches branchées: `baquet` et `baquet-de-lessive` (`wash-tub`, 0,9 x 0,9 x 0,45 m, une case, l'eau à 11 cm sous la lèvre; `tub` reste la baignoire), `nichoir` (1,66 m), `poteau-indicateur` (`fingerpost`, 2,39 m, bras à 1,48, 1,74 et 2,00 m) et `boite-aux-lettres` (`letter-box`, fente à 1,10 m): ces deux fiches sont neuves et non posées (le plan a ses `panneau-*` et `boite-*` sans type, à brancher par le level designer), et les six trouvailles de berge (`heron-feathers`, `shore-shells`, `river-mussels`, `pond-snails`, `laundry-shards`, `veined-pebbles`) à la place des cailloux et herbes d'attente. Les trouvailles sont agrandies de 25 à 40 % pour se lire à la caméra de jeu. La plage « nature » du contrôle des fiches descend à 1 cm de haut (`donnees-src/pose/mesures.json`): des éclats posés à plat sont légitimes.

## Tableau noir, autel, cloche, leviers d'aiguillage, meules (2026-12-04)

Dans `mobilier.py` (sortes `tableau-noir`, `autel`, `cloche`, `leviers`, `meules`), cinq meubles de lieu que le plan d'Aubrune attendait sans modèle. Fiches prévues (`solid`, pas `placeable`): `tableau-noir` (`blackboard`, 2 x 1, mural: bas du cadre à 0,88 m, haut à 2 m, 142 triangles), `autel` (`altar`, 2 x 1, 1,31 m avec la croix, 212), `cloche` (`bell`, 1 x 1, 1,74 m, 288), `leviers-d-aiguillage` (`lever-frame`, 2 x 1, 1,30 m, 210) et `meules-du-moulin` (`millstones`, 2 x 2, 1,88 m, 384; la fiche `meule` est la meule à aiguiser, intacte). Raisons d'être: la cloche est celle de la chambre des cloches (pendue à un joug de chêne dans un beffroi de deux montants, corde du sonneur qui descend au plancher), pas une cloche de quai; les meules sont vues de dessus (courante, oeillard, anille, rayons) sous une trémie portée par un cadre; deux des cinq leviers sont tirés. Les fiches `autel`, `leviers-d-aiguillage` et `meules-du-moulin` ne sont pas encore au dépôt: elles dépassent les plages de la famille `poste` (1,2 m de long, 1,4 m de haut) et leur règle de pose attend une décision du client; d'ici là le plan les pose par leur modèle, sans fiche.

## Pot de fleurs, jardinière de fenêtre, corde à linge, sacs de farine (2026-12-04)

Dans `decor_bourg.py` (sortes `pot-de-fleurs`, `jardiniere-de-fenetre`, `corde-a-linge`, `sacs-de-farine`, famille `mobilier`), pour le bourg qui change (`docs/jeux/jeu-1/refonte/bourg-qui-change.md`). Fiches non posables par les joueurs: `pot-de-fleurs` (`flower-pot`, 0,36 x 0,34 x 0,61 m, famille `exterieur`), `jardiniere-de-fenetre` (`window-box`, 0,9 m de large, fond à 1,0 m, murale, non solide, dos en z = -0,5), `corde-a-linge` (`clothesline`, 4 x 1 cases, poteaux de 1,85 m à 3 m d'écart, corde à 1,78 m, trois draps de 0,9 x 1,2 m), `sacs-de-farine` (`flour-sacks`, pile de trois sacs de 50 kg couchés, famille `appoint`). Le modèle d'essai `pot-de-fleurs-essai` est intact. Piège: une touffe (`s.touffe`) est inclinée au hasard: poser le feuillage au-dessus de la terre avec `laches=0` et essayer quelques `graine` jusqu'à ce que le contrôle des volumes soit net (`verifier.py ... --seuls <ids>`, 5 s au lieu de plusieurs minutes).

## Jardins de la Rive (2026-12-04): portillon, cabane, épouvantail, bordure

Famille `meuble` (`aubrune-meubles.glb`), sortes `portillon`, `cabane-outils`, `epouvantail`, `bordure-carre` (fonctions `_portillon`... de `amenagements.py`, table `OUVRAGES_JARDIN`). Fiches dans `donnees/commun/meubles/`, famille de pose `exterieur` (`structure` pour la bordure (basse de 15 cm et mince, elle sort des plages de `pose-au-sol`)). Rien n'est posé sur le plan.

| Modèle        | Fiche                 | Emprise | Mesures (le pourquoi)                                                                                              |
| ------------- | --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `garden-gate` | `portillon-de-jardin` | 1 x 1   | 1,00 m de haut; 90 cm entre les poteaux (un adulte passe de face avec un panier); non solide (on le franchit)     |
| `tool-shed`   | `cabane-a-outils`     | 2 x 2   | 1,5 x 1,2 m au sol, 2 m au faîte, porte de 1,55 m face au sud; l'emprise est plus large que la cabane (toit, pas) |
| `scarecrow`   | `epouvantail`         | 1 x 1   | 1,70 m (un homme), envergure de 1 m, face au sud                                                                   |
| `bed-border`  | `bordure-de-carre`    | 1 x 1   | module de 1 m, 15 cm de haut (18 avec les piquets, du côté -z: le côté terre); non solide, on l'enjambe            |

Tilleul (`linden-tree`, essence `tilleul`): 5,6 m, houppier de 5,8 m de large (le chêne: 4,6 m et 4,5 m), fût droit de 3 m. Mêmes états que le chêne (`stump`, `winter`, `far`, `shade`). Planche: `bash planche/jardins.sh` (captures WEBP dans `docs/jeux/jeu-1/refonte/captures/modeles-jardins-2026-12-04/`).

Pièges vus: un module de file (haie) a 60 triangles au plus, corps compris: une masse fermée à N pans en coûte 4 x N (un rang). Deux tubes de haie qui se croisent font une percée: l'angle est un seul corps coudé en onglet (`_haie_corps_angle`). Un manche, un poteau ou une traverse qui en traverse un autre fait « traverse »: les finir dans la pièce voisine (tunique, tête), pas à travers.

## Deuxième revue visuelle (2026-12-04): banc d'église, forge, moulin, aiguillage, portillon double

Dans `decors_revue2.py` (famille `mobilier`, sortes `banc-eglise`, `hotte-de-forge`, `soufflet-de-forge`, `arbre-de-roue`, `goulotte-du-moulin`, `levier-d-aiguille`, `portillon-double`), défauts N3, N5, N7 et N14 de la deuxième revue visuelle. Fiches dans `donnees/commun/meubles/`, rien n'est posé sur le plan. Les cotes et leur raison sont dans l'en-tête du fichier et dans le champ `pourquoi` de chaque fiche. Planche: `bash planche/revue2.sh` (28 vues, environ 10 min, WEBP dans `docs/jeux/jeu-1/refonte/captures/modeles-revue-2-2026-12-04/`).

| Modèle               | Fiche (famille de pose)                           | Emprise | Hauteur |
| -------------------- | ------------------------------------------------- | ------- | ------- |
| `church-pew`         | `banc-d-eglise` (banc)                            | 2 x 1   | 0,97 m  |
| `forge-hood`         | `hotte-de-forge` (mural, dos en z = -0,5)         | 2 x 1   | 2,55 m  |
| `forge-bellows`      | `soufflet-de-forge` (poste)                       | 1 x 1   | 1,28 m  |
| `mill-shaft`         | `arbre-de-roue` (structure, dos au mur en z = -1) | 1 x 2   | 2,38 m  |
| `mill-flume`         | `goulotte-du-moulin` (structure)                  | 6 x 3   | 7,58 m  |
| `switch-lever`       | `levier-d-aiguille` (exterieur)                   | 1 x 1   | 1,67 m  |
| `garden-gate-double` | `portillon-a-deux-vantaux` (exterieur)            | 2 x 1   | 1,10 m  |

Pas faits, et pourquoi: la trémie existe déjà (`millstones`, sous son cadre) et l'enclume sur billot aussi (`anvil`, fiche `enclume`); le rouet (grande roue dentée au bout de l'arbre) n'est pas modélisé. L'aiguillage complet (lames, coeur, contre-rails) n'est pas fait: les rails et les traverses sont dessinés par le rendu (`rail` de `src/rendu/lieu/reglages-tuiles.ts`: demi-écartement 0,72 m, rail de 8 cm sur 14 cm, traverses de 2,5 x 0,12 x 0,24 m tous les 65 cm), pas par un modèle; seul le levier est livré.

## Troisième revue visuelle (2026-12-04): coursier, forge, levier, étang, douche, tapis

Dans `decors_revue3.py` (sortes `coursier-encastre`, `foyer-de-forge`, `enseigne-de-forge`, `levier-a-contrepoids`, `roseaux-en-lames`, `nenuphars-petits`, `nenuphars-larges`, et la douche de `salle_d_eau.py`), défauts L1, L2, L3, L4, L7, L9 et N6 de `docs/jeux/jeu-1/refonte/revue-visuelle-3-2026-12-04.md`. Il remplace le coursier en auge et les roseaux de `decors_revue2b.py`, le levier à cible ronde de `decors_revue2.py` et le rideau crème de la douche (mêmes identifiants de modèle, mêmes fiches, mêmes emprises). Le chemin de couloir (`rug-runner`) prend la teinte `tresse_chemin` (brique et ocre). Rien n'est posé sur le plan. Cotes et raisons: en-tête du fichier et `pourquoi` des fiches. Captures: `docs/jeux/jeu-1/refonte/captures/modeles-revue-3-2026-12-04/`.

| Modèle               | Fiche (famille de pose)                                | Emprise | Hauteur |
| -------------------- | ------------------------------------------------------ | ------- | ------- |
| `mill-flume`         | `goulotte-du-moulin` (structure, origine: axe de roue) | 5 x 3   | 1,86 m  |
| `forge-hearth`       | `foyer-de-forge` (cuisson, comme `four`)               | 1 x 1   | 1,30 m  |
| `forge-sign`         | `enseigne-de-forge` (mural dehors, mur en z = -0,5)    | 1 x 1   | 2,85 m  |
| `switch-lever`       | `levier-d-aiguille` (exterieur)                        | 1 x 1   | 0,68 m  |
| `reeds`              | `roseaux` (nature)                                     | 1 x 1   | 1,73 m  |
| `water-lilies-small` | `nenuphars-petits` (nature, flottant)                  | 1 x 1   | 0,03 m  |
| `water-lilies-large` | `nenuphars-larges` (nature, flottant)                  | 2 x 2   | 0,08 m  |

## Quatrième revue visuelle (2026-12-05): coursier, enseigne de forge, étage du moulin

`decors_revue4.py` (sortes `tremie-du-moulin`, `trappe-a-sacs`) donne l'étage du moulin que réclame le manque n° 5 de `docs/jeux/jeu-1/refonte/revue-visuelle-4-2026-12-05.md`; le coursier (N1) et l'enseigne de forge (illisible à la caméra du jeu) sont retouchés dans `decors_revue3.py`, mêmes identifiants, mêmes fiches, mêmes emprises et origines. Rien n'est posé sur le plan. Captures: `docs/jeux/jeu-1/refonte/captures/modeles-revue-4-2026-12-05/`.

| Modèle          | Fiche (famille de pose)                                | Emprise | Hauteur |
| --------------- | ------------------------------------------------------ | ------- | ------- |
| `mill-flume`    | `goulotte-du-moulin` (structure, origine: axe de roue) | 5 x 3   | 1,70 m  |
| `forge-sign`    | `enseigne-de-forge` (mural dehors, mur en z = -0,5)    | 1 x 1   | 3,16 m  |
| `grain-hopper`  | `tremie-du-moulin` (poste)                             | 1 x 1   | 1,16 m  |
| `sack-trapdoor` | `trappe-a-sacs` (installation, grenier)                | 1 x 1   | 1,98 m  |

Piège vu: la roue qui tourne au pignon sud du moulin est la pièce `roue` du bâtiment (`batiments-aubrune`, 5 m, aubes de 0,29 à 1,31 m du nu du mur), pas le repère `mill-wheel` (masqué par le moulin: son `sink` n'a pas d'effet). Le coursier se cale donc sur la roue du bâtiment (cotes mesurées sur `moulin.glb`, constantes `ROUE_*` de `decors_revue3.py`). La vanne reste dans l'emprise de 5 m (x >= -2,5): elle est à 0,8 m en amont de l'entrée des aubes dans l'eau, sous le cercle des aubes (16 cm de jeu, vanne levée).

Revue n° 5 (N11): la joue court sur toute l'emprise (x = -2,49 à 2,49, soit 135,51 à 140,49 sur la carte) et son dallage passe de 9 cm sur l'assise `batiment` de la berge, arasé à 2,5 cm au-dessus d'elle: la terre que le relief remonte contre l'assise (tablier de 0,6 m) ne dépasse plus en bande brune entre les deux plateaux. Piège: les sols du plan sont rastérisés au mètre (`[135.5, 129, 5, 1]` donne 135 à 140), l'assise court donc de 135 à 141 et déborde de 0,5 m à chaque bout d'une joue de 5 m; l'aligner demande une emprise de 6 m (fiche et modèle), pas un réglage du modèle seul.

## Devanture: ardoise de boutique (`fetes.py`, sorte `ardoise-de-devanture`, famille `devanture`)

`shop-slate` (fiche `ardoise-de-boutique`, 130 triangles, budget 200, 0,55 x 0,62 x 0,93 m, dans `aubrune-fetes.glb`): chevalet de trottoir à deux pans, l'ardoise du besoin du jour devant un commerce. La face d'ardoise est le nœud `slate-face` (quadrilatère plan de 0,46 x 0,736 m, rapport 0,625, tourné vers +z, penché de 16 degrés), seul maillage de la chaîne à porter des UV (`uv: true` dans ses réglages de nœud du manifeste; `Atelier.cartes`, `verifier.py` les exige de 0 à 1): haut de l'ardoise en v = 0 (convention glTF, `flipY = false` pour une `CanvasTexture`), non miroir (vérifié par un rendu Blender du GLB avec une texture de test). Piège pour le rendu: `mergeNamed` retire les attributs hors position, normale, couleur et `aInk`, donc `uv` est perdu au chargement; le dev doit le garder pour le nœud `slate-face`. Rien n'est posé sur le plan.

## Verrous d'histoire (`verrous.py`, famille `verrou`, `aubrune-verrous.glb`)

Les obstacles des douze verrous d'Aubrune (`donnees-src/lieux/aubrune/plan/dehors/chemins.json`, clé `verrous`): un modèle fermé nommé comme le `modele` du verrou, et son état ouvert `<modele>-open` (manifeste: `states.open` et `stateOf`) quand quelque chose reste une fois le passage levé. Le rendu pose le modèle une fois, au pied du verrou (`src/rendu/lieu/verrous.ts`): origine au sol, au centre de l'emprise (`emprise.largeur` en x, `emprise.profondeur` en z), +z du côté où l'on bute; le modèle tient dans l'emprise. Gué (V3) et passerelle (V9): le sol ne dessine plus le tablier sous l'emprise, le modèle le montre (manque, poutres nues) puis le remet. Le paquet des décors est presque plein (8,35 Mo sur 8,5): boîtes sans faces cachées, tiges lissées, dessins plaqués plutôt que volumes répétés.

Ajouter un verrou: son entrée dans `chemins.json` (`modele`, `emprise`), sa paire de fonctions (fermé, ouvert) dans `verrous.py` inscrite dans `SORTES`, une entrée `famille = "verrou"` copiée dans `recoltables.toml` (`id` = le `modele`, `graine`, `pourquoi`, `pourquoi_ouvert`), puis `construire.sh`, `pnpm lieu aubrune` et la planche `planche/verrous.sh <dossier> <sortie.webp>`.
