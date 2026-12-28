# Les Hauteurs: plan détaillé

Planche: `hauteurs.png`. Données: `hauteurs.py`, `hauteurs-elements.json`. Méthode, poids, lots et incohérences: `README.md`.

## 1. Le parti

La ville qui respire, sans cesser d'être une ville. C'est le quartier le moins bâti (6 %): le risque est la pelouse vide. Le plan n'y laisse donc aucune étendue: le parc est un fourré dans lequel on a ouvert des allées et une douzaine de clairières, chacune avec son usage.

- **La Corniche**: l'avenue finit en balcon au-dessus des toits. Arbre, banc, massif, arbre, sur 180 m, une ligne de candélabres qui se voit d'en bas. Au bout, une guinguette plutôt qu'un mur.
- **Le parc en terrasses**: 30 m à l'avenue, 45 m au sommet. En montant: simples, pelouse au chêne, bassin, gloriette, pigeonnier, carrière et sa source, quatre lacets, la tour. À l'est, le théâtre de verdure, le verger, la roseraie, la base du moulin qui a donné sa raison aux Escaliers.
- **La rue des Glycines**: la glycine court d'une maison à l'autre; Édith lit à sa fenêtre le matin, la machine d'Édouard tape la nuit. Au sud, derrière les maisons, les jardins ouvriers.
- **Le tram disparaît sous une maison** (Maison du Tunnel): la seule façon de garder les tracés du plan (incohérence P1), et l'image du quartier.
- **Deux boucles, pas de cul-de-sac**: Glycines, cimetière, sentier du Rempart, belvédère, parc (509 m); avenue, verger, moulin, tour.

Le fourré n'est pas marchable: arbustes et rochers, peu d'arbres. Aux densités du bois d'Aubrune, une tuile de bois dépasserait le budget (64 000 triangles relevés pour 50 000).

## 2. Lieux nommés

<!-- genere:lieux:debut -->
| N° | Lieu | Adresse | Porte (x; y) | Fonction | Raison d’être |
|---|---|---|---|---|---|
| 34 | arrêt « Hauteurs » | avenue du Parc, quai nord | 322; 111 | arrêt de la Ceinture (un seul sens) | le tram sort de la colline au pied du parc: il faut grimper pour le reste |
| 35 | tour hertzienne, Radio Hautefonte | au sommet, bout des lacets | 437; 36 | studio A, régie, bruitages, discothèque; le canapé où l’on dort | une antenne doit être haute: on a bâti les studios dessous, à la place du moulin |
| 36 | parc de la Colline, gloriette | de l’avenue au sommet | 335; 104 | papillons, simples, musique, jeux, pique-nique | la ville a fait un parc de ce que la carrière ne voulait plus |
| 37 | pigeonnier (Cyprien) | allée haute | 395; 68 | pigeons bagués, photo, poste de guet de Cyprien | à mi-pente, à l’abri du vent, d’où l’on voit l’avenue et le coin des Glycines |
| 38 | belvédère, table d'orientation | au bout des lacets et du sentier du Rempart | 292; 34 | point de vue, photo, toast de minuit | le bord ouest de la colline: la Gare d’un côté, le front de taille de l’autre |
| 39 | rue des Glycines, villa de Saint-Vallier | 10 rue des Glycines | 240; 117 | Éléonore dans son jardin, de 10 h à 12 h | la plus grande maison, jardin au sud, en contrebas |
| 40 | herboristerie, jardin des simples | 2 avenue du Parc | 363; 103 | savons, sachets, graines de balcon | on vend les simples à côté du jardin qui les donne |
| 41 | maison de Valcourt | 1 avenue du Parc | 309; 103 | Valcourt, le soir et le dimanche | à quelques pas de l’arrêt: il rentre par la Ceinture |
| 42 | Édith, Édouard, Corbière (pavillons) | 3, 7 et 11 rue des Glycines | 171, 195 et 219; 107 | Corbière, Édouard Lamy, Édith Sauvage | pavillons d’employés: ceux qui se parlent par lettres |
| 43 | boîte aux lettres jaune (soir) | coin de la rue des Glycines et de la Corniche | 288; 117 | le courrier du soir du manteau gris | au virage, sous un réverbère: on y passe en rentrant du tram |
| 44 | cimetière de la Colline (décor, nouveau) | allée du Cimetière | 150; 80 | promenade, épitaphes, carré du Rail | dans la carrière haute, à l’écart et au calme |
<!-- genere:lieux:fin -->

## 3. Façades

<!-- genere:facades:debut -->
| Îlot | Face | Donne sur | Du nord ou de l’ouest: lot et sa position au milieu (m) |
|---|---|---|---|
| h-glycines-n | sud (vue) | rue des Glycines | porte « n° 1 » 157,0; mur aveugle 163,2; corbiere « n° 3 Corbière » 171,0; mur aveugle 177,5; porte « n° 5 » 182,5; mur aveugle 188,0; lamy « n° 7 Édouard Lamy » 195,0; mur aveugle 201,5; porte « n° 9 » 206,5; mur aveugle 212,0; edith « n° 11 Édith Sauvage » 219,0; mur aveugle 224,8 |
| h-glycines-ne | sud (vue) | rue des Glycines | mur aveugle 238,5; pension « pension des Glycines » 246,0; mur aveugle 253,5 |
| h-glycines-ne2 | sud (vue) | rue des Glycines, tranchée du tram | tunnel « la Maison du Tunnel (bouche) » 275,0 |
| h-glycines-s | nord (dos) | rue des Glycines | mur aveugle 164,5; porte « n° 4 » 170,0; mur aveugle 176,5; epicerie « l’épicerie des Glycines » (on y achète) 186,5; mur aveugle 196,5; porte « n° 8 » 203,0; mur aveugle 210,0 |
| saint-vallier | nord (dos) | rue des Glycines | mur aveugle 230,5; villa « villa de Saint-Vallier » 240,0; mur aveugle 249,5 |
| h-glycines-s2 | nord (dos) | rue des Glycines | mur aveugle 260,5; porte « n° 12 » 264,0; mur aveugle 269,5 |
| valcourt | sud (vue) | avenue du Parc | mur aveugle 304,2; valcourt « maison de Valcourt » 309,0; mur aveugle 313,8 |
| herbo | sud (vue) | avenue du Parc | herbo 359,5; herbo « herboristerie du parc » (on y achète) 366,5 |
| radio | sud (vue) | parvis de la tour | antenne 428,3; radio « Radio Hautefonte » 437,0; regie 445,7 |
| pigeonnier | sud (vue) | allée haute | mur aveugle 391,3; pigeonnier « pigeonnier » 395,1; mur aveugle 398,8 |
| guinguette | sud (vue) | terrasse de l’Est | guinguette « Au Bout du Monde » (on y achète) 479,5; guinguette 486,5 |
| logis | sud (vue) | cimetière | gardien « logis du gardien » 167,5 |
<!-- genere:facades:fin -->

## 4. Rues, tram, ouvrages, relief

| Élément | Mesures | Pourquoi |
|---|---|---|
| Avenue du Parc | 14 m: trottoir du parc 3 m, chaussée 8 m, puis la Corniche, 5,6 m jusqu'au garde-corps | la seule grande voie; à l'est de l'arrêt, elle n'a plus de tram |
| Arrêt « Hauteurs » | quai nord x 316 à 332, y 104,5 à 107,5 | contre l'entrée du parc |
| Tranchée est | x 324 à 346; rail de 0 à 2 m sous l'avenue, puis bouche sous une butte de 2,6 m | la montée depuis les Arcades (incohérence P2) |
| Tranchée ouest et Maison du Tunnel | x 290 à 273; rail à 1,6 m sous la rue à l'entrée de la maison, passage de 4,5 m dans son rez-de-chaussée | la descente vers la Gare; la rue des Glycines passe au sud, 5 m libres |
| Allées du parc | 4 m sablés pour les principales, 3 à 3,6 m pour les autres, accotements de 1,2 m | pente de 13 % au plus; marches entre bassin et gloriette, moulin et verger, dernier lacet et parvis |
| Relief | avenue + 30 m; simples + 31; bassin + 32; pelouse + 33; pigeonnier + 35; gloriette + 36; carrière + 37 à 40; belvédère + 41; sommet + 45. Cote de chaque croisée d'allées: `COTES` dans `hauteurs.py`; cimetière + 32 à 38, jardins ouvriers + 27 à 30 | murets et marches entre les terrasses; l'antenne de 45 m culmine à 60 m au-dessus de l'arrêt (incohérence H1) |
| Rue des Glycines | 8 m | pavillons au nord, face vue; villa et maisons au sud |
| Bord ouest | garde-corps sur l'ancienne carrière, 30 m | le front de taille se voit du belvédère |

## 5. Trajets

<!-- genere:trajets:debut -->
| Trajet | À pied | Marche (réel) | Horloge du jeu | Confronté à l’horaire |
|---|---|---|---|---|
| visa de la radio: la tour | 189 m | 2 min 05 s | 1 h 00 | Ceinture de 22 h 00 à la Gare, arrêt à 22 h 30, tour vers 23 h 35; on dort au studio, bulletin à 7 h |
| le pigeonnier (variante du plan) | 87 m | 58 s | 28 min | de 7 h à 19 h: dernière rame utile: 18 h 00 à la Gare, 18 h 30 à l’arrêt, porte à 18 h 58 |
| la boîte jaune du soir | 36 m | 24 s | 12 min | l’homme descend à 22 h 18, poste vers 22 h 30; Cyprien, qui ferme la grille du parc (335; 104), le suit des yeux sur 45 m d’avenue éclairée |
| Éléonore: jardin de la villa | 87 m | 58 s | 28 min | de 10 h à 12 h: arrêt à 9 h 42 ou 9 h 54, on arrive vers 10 h 15 |
| Édith | 108 m | 1 min 11 s | 34 min | Clovis: Ceinture de 8 h 10 au Port, arrêt à 8 h 30, porte à 9 h 04 (incohérence H4) |
| Valcourt | 13 m | 9 s | 4 min | quelques pas: 13 m |
| le toast de minuit: belvédère | 143 m | 1 min 35 s | 46 min | dernière rame à 23 h 30: belvédère vers 0 h 15, trop tard (incohérence H5); prendre la Ceinture de 22 h 00 |
| la boucle calme: Glycines, cimetière, belvédère, parc | 509 m | 5 min 39 s | 2 h 43 | grille du cimetière fermée au coucher; aucune contrainte d’histoire |
| haut des Escaliers à l’arrêt | 86 m | 57 s | 28 min | fin de la montée depuis les Arcades |
<!-- genere:trajets:fin -->

La lampe de Valcourt se voit de l'avenue et de l'entrée du parc (dossier 03): sa façade est tournée vers la caméra. De son pigeonnier, Cyprien voit l'avenue, pas la boîte jaune (117 m, un fourré entre les deux): il a vu l'homme en fermant la grille du parc, à 45 m, et le raconte au pigeonnier.

## 6. Ce que voit la caméra par défaut

<!-- genere:vues:debut -->
|  | Point | (x; y) | Ce que montre la caméra par défaut | Compte à 12 h 15, hors foule | Façades de face |
|---|---|---|---|---|---|
| V1 | L’arrêt et l’entrée du parc | 328; 108 | l’abri, la file, le plan du parc, la butte du tunnel; la grille et ses glycines au fond | 6 à voir, 1 à faire, 5 à toucher (7 des 7 éléments vus immeubles pleins) | 0 m |
| V2 | La Corniche | 366; 117 | l’avenue, les bancs, les arbres, le fiacre; la caméra regarde le parc: la vue sur la ville se prend à la longue-vue ou caméra tournée | 7 à voir, 1 à faire, 5 à toucher (8 des 8 éléments vus immeubles pleins) | 0 m |
| V3 | Le haut des Escaliers | 402; 114 | le glacier, la table d’orientation, les patins, la colonne | 3 à voir, 1 à faire, 3 à toucher (3 des 3 éléments vus immeubles pleins) | 0 m |
| V4 | Le jardin des simples | 356; 85 | les huit carrés, Cyprien, le puits, les ruches | 11 à voir, 10 à faire, 12 à toucher (9 des 12 éléments vus immeubles pleins) | 0 m |
| V5 | La grande pelouse et son chêne | 390; 86 | les nappes, le chêne et son banc, le cerf-volant | 5 à voir, 4 à faire, 7 à toucher (7 des 7 éléments vus immeubles pleins) | 0 m |
| V6 | La gloriette et le bassin | 421; 87 | la gloriette de fer, les voiliers, la loueuse | 4 à voir, 3 à faire, 5 à toucher (6 des 6 éléments vus immeubles pleins) | 0 m |
| V7 | Le parvis de la tour | 437; 41 | la lampe rouge, les haubans, la voix de Colombe; l’antenne sort de l’image | 4 à voir, 2 à faire, 6 à toucher (8 des 8 éléments vus immeubles pleins) | 9 m |
| V8 | Le belvédère | 292; 33 | la table d’orientation, les jumelles, le vieux monsieur; caméra tournée au nord-ouest, le front de taille | 8 à voir, 2 à faire, 9 à toucher (11 des 11 éléments vus immeubles pleins) | 0 m |
| V9 | Chez Édith et Édouard | 207; 111 | la glycine d’une maison à l’autre, la fenêtre où l’on lit, le banc | 5 à voir, 0 à faire, 4 à toucher (4 des 6 éléments vus immeubles pleins) | 19 m |
| V10 | La Maison du Tunnel | 280; 112 | le tram disparaît sous une maison, la garde, le chien, la boîte jaune à droite | 5 à voir, 0 à faire, 4 à toucher (5 des 7 éléments vus immeubles pleins) | 7 m |
| V11 | L’allée centrale du cimetière | 200; 48 | la chapelle, les cyprès, les épitaphes, un chat | 5 à voir, 0 à faire, 4 à toucher (5 des 5 éléments vus immeubles pleins) | 0 m |
| V12 | Les jardins ouvriers | 197; 138 | les carrés, les cabanes, l’épouvantail en uniforme | 4 à voir, 2 à faire, 3 à toucher (4 des 4 éléments vus immeubles pleins) | 0 m |
<!-- genere:vues:fin -->

La carte postale du quartier est V10 (le tram sous la maison). De la Corniche, la caméra par défaut regarde le parc: la vue sur la ville se prend en tournant la caméra ou à la longue-vue.

## 7. Les vides: mesure et ce qui a été ajouté

<!-- genere:mesure:debut -->
| Heure | Cadres (centres tous les 2 m) | Cadres sans rien | Sans rien de vu en jeu (l’immeuble devant le joueur s’estompe) | Éléments vus par cadre (médiane) |
|---|---|---|---|---|
| 8 h 15 | 3894 | 0 | 0 | 5 |
| 12 h 15 | 3894 | 0 | 0 | 5 |
| 15 h | 3894 | 0 | 0 | 5 |
| 18 h | 3894 | 0 | 0 | 5 |
| 22 h | 3894 | 0 | 0 | 4 |

| Heure | Type d’endroit | Plus grand vide (où); seuil | Surface creuse | Trajet sans rencontre; seuil | Centres qui tiennent les trois minimums |
|---|---|---|---|---|---|
| 8 h 15 | boulevard | 8,8 m (470; 112); 9 m | 41 m² | 8 m; 15 m | 13 % |
| 8 h 15 | parc | 8,1 m (478; 34); 15 m | 7 m² | 2 m; 30 m | 71 % |
| 8 h 15 | rue secondaire | 6,4 m (252; 116); 9 m | 0 m² | 0 m; 20 m | 85 % |
| 12 h 15 | boulevard | 7,2 m (476; 106); 9 m | 4 m² | 0 m; 15 m | 50 % |
| 12 h 15 | parc | 7,5 m (258; 120); 15 m | 2 m² | 0 m; 30 m | 81 % |
| 12 h 15 | rue secondaire | 6,4 m (252; 116); 9 m | 0 m² | 0 m; 20 m | 85 % |
| 22 h | boulevard | 8,8 m (466; 112); 9 m | 53 m² | 10 m; 15 m | 42 % |
| 22 h | parc | 8,4 m (158; 72); 15 m | 13 m² | 7 m; 30 m | 91 % |
| 22 h | rue secondaire | 7,8 m (162; 116); 9 m | 8 m² | 1 m; 20 m | 90 % |
<!-- genere:mesure:fin -->

Premier jet: 16 cadres vides (bout ouest de l'avenue, haut de la pelouse, abords du belvédère). Ajouté ensuite: massifs de la Corniche, flèches et fougères des lacets, bornes du sentier du Rempart, vélos et paniers, rangs de tombes du haut du cimetière (d'abord écrit en vide voulu de 2 600 m², puis meublé: un cimetière de ville est serré).

Vides voulus:

<!-- genere:vides-voulus:debut -->
| Vide voulu | Raison |
|---|---|
| chaussée du tram | le tram passe: rien n’y est posé, rien n’y compte (cahier 4.1), 1,5 m de part et d’autre de l’axe |
<!-- genere:vides-voulus:fin -->
