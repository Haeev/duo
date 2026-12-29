# Ce que la ferme coûterait

Pesé à l'octet le 29 décembre 2026 par `peser_ferme.py`: les fiches et les places sont ajoutées à une copie du jeu, sa vraie chaîne (`outils/lieu.ts`) refabrique Aubrune, puis on compte comme `tests/poids-paquet.test.ts`. Aucune estimation dans les totaux, sauf mention.

| | Éléments posés | Octets de données ajoutés | Reste sous les 3,2 Mo |
|---|---|---|---|
| Aujourd'hui (cette branche) | | | 10 792 |
| **Petite version** (14 touffes d'herbe retirées) | 15 | **2 986** | 7 806 |
| Petite version, herbes gardées | 15 | 9 428 | 1 364 |
| **Version pleine** | 82 | **48 394** | dépasse de 37 601 |

Sur la tête du dépôt, la marge est de 11 767 octets (chiffre du manager): 975 de plus à ajouter à la dernière colonne. La conclusion ne change pas.

## Pourquoi un objet coûte si cher

Un objet posé pèse environ 470 octets: il est écrit deux fois, dans `plan.json` et dans `carte.json`, avec sa raison en toutes lettres. Une vache de plus coûte donc 470 octets, sa fiche déjà payée.

**La petite version tient par un échange.** Quatorze `herbes-hautes` de la ferme (sans geste, autour de la cour et de la berge) laissent leur place. Le jeu sème déjà des touffes partout: la perte devrait peu se voir, à vérifier dans l'Atelier.

## Faire tenir la version pleine sans toucher au plafond

**Livrer Aubrune comme Hautefonte.** Hautefonte ne reçoit que ce que le jeu lit de son plan, de sa carte et de ses pièces (ADR 0029, `outils/lieu/chaine.ts`); Aubrune reçoit encore tout, raisons comprises. Le même allègement, appliqué aux fichiers d'Aubrune sur la copie:

| | Entiers | Allégés |
|---|---|---|
| `plan.json` | 465 459 | 18 078 |
| `carte.json` | 273 384 | 131 204 |
| `interieurs/` | 107 222 | 38 437 |
| **Gain** | | **658 346 octets** |

Avec la version pleine et cet allègement, les données d'Aubrune passeraient de 3,19 Mo à 2,58 Mo environ. Le joueur ne télécharge déjà pas ces textes (`vite.config.ts` les ôte à la fabrication): c'est la mesure qui les compte. **À vérifier par l'architecte**: une dizaine d'essais et trois scripts lisent le plan entier d'Aubrune et devraient lire la copie du studio, comme pour Hautefonte.

## Les modèles à fabriquer

Triangles: estimés; vache et ruche d'après la chaîne des décors (vache 500 à 700, ruche 150 à 250), les autres par comparaison avec les modèles livrés. Aucun n'est fabriqué. Un seul fichier, `aubrune-ferme.glb`.

| Modèle | Taille réelle | Triangles (estimés) | Petite | Pleine |
|---|---|---|---|---|
| vache (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 600 | 6 | 8 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut | 600 | 1 | 2 |
| génisse et son piquet (`heifer`) | 2 m de long, 1,15 m au garrot, piquet et corde compris | 500 | aucune | 4 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut, un creux à 45 cm pour deux | 240 | aucune | 11 |
| piquet au ruban rouge (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 | aucune | 6 |
| charrue (`plough`) | 2,6 m de long mancherons compris, 1 m de haut | 320 | aucune | 1 |
| charrette à foin (`hay-cart`) | 3,6 x 1,8 m brancards compris, plateau à 80 cm | 600 | aucune | 1 |
| balançoire (`tree-swing`) | planche de 60 cm à 45 cm du sol, cordes de 2 m | 100 | aucune | 1 |
| croix de chemin (`wayside-cross`) | 1,9 m de haut sur deux marches de 95 cm | 200 | aucune | 1 |
| étable ouverte et sa mangeoire (`cow-shed`) | 7 x 4 m, 3 m sous le pignon, 2,2 m sur les poteaux | 520 | aucune | 1 |
| barrière de pré ouverte (`field-gate-open`) | 3,5 m de passage, 1,2 m de haut, montrée ouverte | 120 | aucune | 1 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 | aucune | 11 |
| vrai Gros Noyer, branche basse à l'est | 8 m de large, 7 m de haut | 1 200 | aucun | 1 |

- Dans la petite version, la vache a son piquet et sa corde: sans clôture, il faut dire pourquoi elle reste là.
- Déjà livrés, à poser: pompe, auge de pierre, banc de ferme, tabouret, cabane à outils, buisson, épouvantail, touffe d'herbe (`wild-herbs`).
- Images: au plus quatre bêtes par écran, soit 2 400 triangles sur les 350 000 permis, et 12 appels de dessin sur 200, ombres comprises (estimés).
- Vignettes du sac à dessiner: lait et miel, plus le lait chaud dans la pleine (famille « vignettes », hors données).

## Le poids des modèles, autre budget

Les décors d'Aubrune pèsent 8 539 080 octets pour 8,5 Mo permis: il reste 365 Ko. Compté à 80 octets par triangle, le rapport que donne la chaîne des décors (rien n'est fabriqué):

| | Poids estimé | Tient dans 365 Ko |
|---|---|---|
| Petite version: une vache, un banc de ruches | 95 Ko | oui |
| Pleine, les 12 modèles neufs, une seule pose de vache | 310 Ko | oui |
| Pleine, plus une seconde pose (vache couchée) | 355 Ko | tout juste |
| Pleine, plus la seconde pose et le vrai Gros Noyer | 450 Ko | **non** |

**Recommandation:** la seconde pose avant le Gros Noyer. Le chêne actuel reste, et la balançoire reçoit son portique de bois au lieu d'une branche.

- **La seconde pose coûte aussi des données:** une fiche et une ligne de manifeste, 480 octets environ (estimé), hors des totaux. Dans la petite version, il ne reste que 14 octets: il faudrait retirer un banc.
- **Un essai d'abord.** Ce serait la première grande bête de la chaîne. Fabriquer une vache debout, la regarder dans l'Atelier à la caméra du jeu, de face, de dos et à la vue large, puis décider du troupeau.

## Ligne par ligne: petite version

| Fichier | Octets |
|---|---|
| manifeste des modèles | 358 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/vache.json` | 300 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/ressources/ruches.json` | 614 |
| `commun/ressources/vache.json` | 514 |
| carte.json (objets) | 444 |
| plan.json (objets) | 162 |
| **Total** | **2 986** |

Les deux lignes « objets » sont le solde de 15 éléments ajoutés et de 14 touffes retirées.

## Ligne par ligne: version pleine

| Fichier | Octets |
|---|---|
| manifeste des modèles | 2 180 |
| `commun/meubles/balancoire.json` | 332 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/barriere-de-pre.json` | 268 |
| `commun/meubles/charrette-a-foin.json` | 341 |
| `commun/meubles/charrue.json` | 452 |
| `commun/meubles/cloture-de-pre.json` | 263 |
| `commun/meubles/croix-de-chemin.json` | 537 |
| `commun/meubles/etable-ouverte.json` | 258 |
| `commun/meubles/genisse.json` | 310 |
| `commun/meubles/meule-de-foin.json` | 334 |
| `commun/meubles/piquet-a-ruban.json` | 635 |
| `commun/meubles/rang-a-biner.json` | 330 |
| `commun/meubles/vache-au-pre.json` | 309 |
| `commun/meubles/vache.json` | 300 |
| `commun/objets/lait-chaud-au-miel.json` | 208 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/recettes/lait-chaud-au-miel.json` | 521 |
| `commun/ressources/caresse.json` | 339 |
| `commun/ressources/rang-a-biner.json` | 525 |
| `commun/ressources/ruches.json` | 614 |
| `commun/ressources/vache.json` | 514 |
| carte.json (objets) | 16 265 |
| plan.json (objets) | 21 965 |
| **Total** | **48 394** |

**Pas dans ce total** (estimé, 5 000 octets environ): trois dialogues (1 400 octets chacun en moyenne, soit 4 200), les lignes d'horaire de Paulin et de Margot et le point « étable » (600 à 800). La brique « mener les bêtes » est du code, pas des données.
