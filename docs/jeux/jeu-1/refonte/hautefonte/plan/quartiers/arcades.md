# Les Arcades: plan détaillé

Planche: `arcades.png`. Données: `arcades.py`, `arcades-elements.json`. Méthode, poids, lots et incohérences: `README.md`.

## 1. Le parti

Un salon et ses couloirs. La place (50 x 40 m) est le seul grand espace: tout le reste est rue bordée, passage ou cour, pour qu'on y débouche à chaque fois.

- **Un axe**: le Bazar au nord, le bassin au milieu, Galtier au sud. Rien de haut dans cet axe: les deux sœurs se voient. Autour, quatre coins avec chacun son usage: marché et jeux à l'ouest (près des Halles), file de la Vitrine au nord-ouest, café sous Belair au nord-est, fiacres et cartons de Galtier au sud-est.
- **La place change dans la journée**: étals de 7 h à 13 h, dames et marelle l'après-midi, violettes, globes et vitrines allumées le soir. Elle n'est jamais nue.
- **Le tram au milieu de la rue**: quai central de 4 m, une voie de chaque côté, un terre-plein planté jusqu'à la rue Neuve. Au nord du terminus de la Rapide, 9 m libres pour les charrettes des Halles.
- **Trois bords qui ont un métier**: au nord, la falaise, avec des boutiques taillées dans la roche; au sud, le Rempart, une promenade au-dessus des trains (bancs, longues-vues, wagonnets de libraires); à l'ouest, la venelle des Cageots, livraison des Halles et entrée de la cave du cabaret.
- **Deux raccourcis couverts**: le passage du Fil-d'Or (place, cour des doreurs, rue des Abattoirs, face à l'entrée des Puces) et le passage de la Gantière (square, rue des Puces). Le square n'est plus un cul-de-sac.

## 2. Lieux nommés

<!-- genere:lieux:debut -->
| N° | Lieu | Adresse | Porte (x; y) | Fonction | Raison d’être |
|---|---|---|---|---|---|
| 24 | arrêt « Arcades » (quais 1 et 2) | rue des Tramways, quai central | 325; 200 | arrêt des deux lignes, correspondance de 3 minutes | les deux tracés du tram ne se touchent qu’ici; le quai au milieu dessert les deux voies |
| 25 | place des Arcades, fontaine | au cœur du quartier | 357; 192 | rendez-vous, marché du matin, jeux de l’après-midi, musique | le salon de la ville; tout s’y croise parce que quatre rues y débouchent |
| 26 | Halles (Raymonde) | 2 rue des Tramways, le pignon vitré | 318; 194 | primeur et crémerie de Raymonde, deux étals | à côté de la place pour garder le marché quand il pleut; livrées par la venelle à l’ouest |
| 27 | Bazar Pivoine (Odile) | 1 rue des Merciers, porte sur la place | 341; 172 | la Vitrine: accueil, réserve, vitrine; logement au-dessus | immeuble d’angle: le soleil sur la place, l’adresse chez les merciers |
| 28 | Grands Magasins Galtier | face sud de la place | 357; 212 | grand magasin, meubles, salon de thé au quatrième | bâti par Hortense en face du Bazar de son père, pour avoir quelque chose à regarder |
| 29 | Belair Promotion | 5 place des Arcades, premier étage | 382; 180 | bureau de Tarride, la maquette du quartier | l’étage le plus cher, au-dessus du café où tout le monde le voit |
| 30 | Puces, brocante de Marcel | 14 rue des Abattoirs, au fond de la cour | 436; 222 | brocante de Marcel, Puces du dimanche | une cour, des auvents, des crochets: un abattoir vide est un marché couvert |
| 31 | cabaret Le Moineau Gris | passage des Lampions; cave par la venelle | 306; 160 et 292; 158 | cabaret, scène, cave, loge où l’on dort | on y entre sans être vu, on en sort tard: un passage devant, une venelle derrière |
| 32 | square du Chardon, la Gantière | au bout de la rue Basse | 464; 158 | la Gantière, manège de pigeons, nuits de photo | la statue-enseigne y est restée quand la ganterie Chardon, sur le square, a fermé |
| 33 | pied des Escaliers | en haut de la montée des Escaliers | 372; 143 | 140 marches vers les Hauteurs | la vieille ville montait au moulin de la colline |
<!-- genere:lieux:fin -->

## 3. Façades, lot par lot

Faces « vues »: la caméra par défaut les montre de plein fouet, elles portent les vitrines. Faces « dos »: elles sortent une enseigne en drapeau et, dans la liste des poses, un étal, une caisse ou une ardoise. **Le quartier porte son nom**: les faces vues de la place (`a-bazar.s`, `a-belair.o`, `a-fontaine.o`) et de la rue de la Fontaine (`a-belair.s`) ont un rez-de-chaussée à arcs de pierre blonde, un arc par boutique, store rouge entre les piliers; balcon filant aux niveaux 2 et 5. Enseignes moutarde. Position: x pour une face nord ou sud, y pour une face est ou ouest.

<!-- genere:facades:debut -->
| Îlot | Face | Donne sur | Du nord ou de l’ouest: lot et sa position au milieu (m) |
|---|---|---|---|
| rocher-o | sud (vue) | rue Basse, boutiques taillées dans la falaise | caviste « La Roche qui Dort » (on y achète) 294,9; mur aveugle 299,2; champignons « Champignons du Rocher » (on y achète) 303,6; mur aveugle 308,5; sculpteur 313,4; tonnelier 319,1 |
| rocher-m | sud (vue) | rue Basse, falaise | affineur « La Cave Fauvel » (on y achète) 334,0; mur aveugle 339,0; brocheur 344,0; mur aveugle 349,5; cordonnier 355,0; ferblantier 361,0 |
| rocher-e | sud (vue) | rue Basse, falaise | mur aveugle 408,0; potier (on y achète) 415,5; mur aveugle 422,0; vannier 428,5; mur aveugle 437,0; source « fontaine de la Roche » 445,5; mur aveugle 455,0; chaisier 464,5; mur aveugle 473,0; luthier 481,5; mur aveugle 491,0; glaciere « glacière de la ville » 500,5; mur aveugle 507,0 |
| a-cabaret | nord (dos) | rue Basse | porte 293,0; fripier 297,1; remailleuse 303,4; herboriste 309,6; retameur 315,9 |
| a-cabaret | est (dos) | rue des Merciers | chapelier 149,0; mercerie 155,0; passage couvert « passage des Lampions » 160,0; porte 163,0; mercerie « Aux Mille Boutons » (on y achète) 168,0 |
| a-cabaret | ouest (vue) | venelle des Cageots | mur aveugle 151,0; cabaret « entrée de la cave du Moineau Gris » 158,0; mur aveugle 166,0 |
| halles | ouest (vue) | venelle | mur aveugle 179,5; livraison « quai des Halles » 192,0; mur aveugle 204,5 |
| halles | est (dos) | rue des Tramways | porte 173,0; boulangerie (on y achète) 176,8; vins 182,5; volailler 188,2; halles « Halles couvertes (pignon vitré) » (on y achète) 194,0; halles 200,8; halles 208,2 |
| a-neuve-o | est (dos) | rue des Tramways | porte 213,0; tailleur 217,1; cafe « Café des Deux Lignes » (on y achète) 223,2; porte cochère 228,0; horlogerie 232,8; tabac (on y achète) 238,9 |
| a-neuve-o | sud (vue) | rue Neuve | porte 293,0; malletier 297,0; journaux 303,0; cartes 309,0; pharmacie (on y achète) 315,0 |
| a-bazar | nord (dos) | rue Basse | porte 332,0; boulangerie (on y achète) 336,3; graineterie 342,9; luthier 349,5; encadreur 356,1; ficelier 362,7 |
| a-bazar | ouest (vue) | rue des Merciers, rail à 1,1 m | bazar 149,2; parapluies 155,8; jouets 162,2; lampisterie 168,8 |
| a-bazar | est (dos) | montée des Escaliers | porte 147,0; glacier 152,0; imagier 160,0; chapelier 168,0 |
| a-bazar | sud (vue) | place | bazar 334,2; bazar « Bazar Pivoine » (on y achète) 341,0; bazar « la grande vitrine » 347,2; porte 351,0; librairie (on y achète) 355,5; papetier 362,5 |
| a-escaliers | ouest (vue) | montée | porte 147,0; confiserie (on y achète) 151,0; estampes 157,0; chausseur 163,0; fleuriste 169,0 |
| a-escaliers | nord (dos) | rue Basse | porte cochère 379,8; porte 382,5; menuisier 386,9; imprimeur 393,6; repasseuse 400,4; cafe « Café du Bas » (on y achète) 407,1; rempailleur 413,9; serrurier 420,6 |
| a-escaliers | est (dos) | rue des Abattoirs | porte 147,0; boucherie (on y achète) 152,0; coutelier 160,0; cremerie 168,0 |
| galtier | nord (dos) | place | galtier 335,5; galtier 342,5; galtier 349,5; galtier « Grands Magasins Galtier » (on y achète) 357,0; galtier 364,5; galtier 371,5; galtier 378,5 |
| galtier | ouest (vue) | rue des Tramways | galtier 215,8; galtier 223,2; galtier 230,8; galtier 238,2 |
| galtier | sud (vue) | rue Neuve | porte 333,0; galtier 337,7; galtier 345,1; galtier 352,5; galtier 360,0; galtier 367,4; galtier 374,8; porte cochère « livraisons » 380,2 |
| a-belair | ouest (vue) | place | cafe « Café de la Fontaine » (on y achète) 174,5; belair « Belair Promotion (premier étage) » 180,0; porte 184,0; mur aveugle 185,5 |
| a-belair | sud (vue) | rue de la Fontaine | porte 383,0; banque 387,3; photographe (on y achète) 394,0; modiste 400,7; timbres 407,3; pharmacie 414,0; encadreur 420,7 |
| a-belair | est (dos) | rue des Abattoirs | porte 173,0; bouillon (on y achète) 177,0; fripier 183,0 |
| a-fontaine | ouest (vue) | place | fleuriste (on y achète) 200,0; passage couvert « passage du Fil-d’Or » 204,0; patisserie « Pâtisserie de la Place » (on y achète) 209,0 |
| a-fontaine | nord (dos) | rue de la Fontaine | porte 383,0; chausseur 387,3; lingerie 394,0; librairie (on y achète) 400,7; horlogerie 407,3; cremerie 414,0; tabac 420,7 |
| a-fontaine | est (dos) | rue des Abattoirs | porte 199,0; quincaillier 203,3; boucherie 210,0; primeurs 216,7; passage couvert « passage du Fil-d’Or (sortie est) » 222,0; porte 225,0; tapissier 230,0; peaussier 238,0 |
| a-fontaine | sud (vue) | rue Neuve | porte 383,0; tailleur 387,3; hotel « Hôtel du Rempart » 394,0; bains 400,7; cafe « Café du Rempart » (on y achète) 407,3; dentiste 414,0; notaire 420,7 |
| a-chardon-o | ouest (vue) | rue des Abattoirs | porte 147,0; boulangerie (on y achète) 151,3; sellier 158,0; cafe « Café des Abattoirs » (on y achète) 164,7; porte 169,0; epicerie (on y achète) 173,3; cordier 180,0; barbier 186,7 |
| a-chardon-o | nord (dos) | rue Basse | porte 437,0; relieur 441,5; plumassier 448,5 |
| a-chardon-o | sud (vue) | rue des Puces | brocante 440,0; serrurier 448,0 |
| a-chardon-o | est (dos) | square | porte 147,0; dentelliere 151,8; oiselier 159,5; cafe « le café du square » 167,2 |
| a-chardon-s | nord (dos) | square | ganterie « Ganterie Chardon (fermée) » 457,0; passage couvert « passage de la Gantière » 464,0; porte 467,0; matelassier 472,5 |
| a-chardon-s | sud (vue) | rue des Puces | porte 453,0; disquaire 458,0; passage couvert « passage de la Gantière » 464,0; porte 467,0; doreur 472,5 |
| a-chardon-e | ouest (vue) | square | musique « école de musique » 149,8; jouets 157,5; porte 162,3; gouter « Le Goûter du Square » (on y achète) 167,2 |
| a-chardon-e | nord (dos) | rue Basse | porte cochère 478,8; porte 481,5; blanchisseuse 486,2; lampisterie 493,6; tonnelier 500,9; cirier 508,3 |
| a-chardon-e | sud (vue) | rue des Puces | porte 478,0; antiquaire 482,3; pianos 488,9; empailleur 495,5; miroitier 502,1; horlogerie 508,7 |
| puces | nord (dos) | rue des Puces | porte 437,0; brocante (on y achète) 442,0; tapissier 450,0; ferrailleur 458,0; livres 466,0; porte cochère « porte cochère des Puces » 471,8; porte 474,5; cadres 479,1; faience 486,5; armurier 493,8; meubles 501,0; jouets 508,4 |
| puces | ouest (vue) | rue des Abattoirs | porte 203,0; cafe « Au Crochet » (on y achète) 208,0; ferrailleur 216,0; puces « entrée de la cour des Puces » 222,0; porte 225,0; cordier 230,0; maroquinier 238,0 |
| puces | sud (vue) | rue Neuve | porte 437,0; voyages 441,5; valises 448,5; porte 453,0; assurances 457,5; cinema « Cinéma des Abattoirs » 464,5; cinema 471,5; gymnase 478,5; porte 483,0; garnis 487,5; bouillon (on y achète) 494,5; coiffeur 501,5; armes 508,5 |
<!-- genere:facades:fin -->

## 4. Rues, tram, ouvrages

| Élément | Mesures | Pourquoi |
|---|---|---|
| Rue des Tramways | 14 m: trottoirs de 2,1 m contre les rails, voies en x 321,5 (Rapide, jusqu'à y 200) et 328,5 (Ceinture), entre elles 4,2 m | le quai central (x 323 à 327, y 192 à 208) sert les deux lignes; le terre-plein le prolonge |
| Rue des Merciers | 12 m; rail à 1,1 m de la façade est | toute la vie est à l'ouest: 7,6 m libres |
| Rue Neuve | 14 m: trottoir nord 3 m, chaussée 6 m avec le tram, promenade du Rempart 5 m | le mur de soutènement devient un but de promenade; interrompue de x 362 à 374 par le pont du Port |
| Rues de la Fontaine, des Abattoirs, des Puces, montée | 12 m: 3, 6, 3 | trame de la vieille ville |
| Rue Basse | 6 m, arcades au rez-de-chaussée | cachée par les immeubles de 3 niveaux: seules se voient la roche au-dessus de 4 m et les cinq trouées des rues; l'effacement de l'immeuble y travaille tout le temps |
| Escaliers | sept volées de 2 m, six paliers, 20 marches de 17 cm par volée (24 m en tout) | un banc par palier, une phrase gravée qui se lit en montant |
| Tunnel de la Colline | portail en (328,5; 140) | grille et avis 14 bis à côté: on n'y entre pas |

## 5. Trajets

<!-- genere:trajets:debut -->
| Trajet | À pied | Marche (réel) | Horloge du jeu | Confronté à l’horaire |
|---|---|---|---|---|
| visa du Bazar | 38 m | 25 s | 12 min | Bazar ouvert de 9 h à 18 h; Ceinture partie de la Gare à 8 h 36, arrêt à 8 h 56, porte à 9 h 08: la vitrine se compose avant le premier coup de feu de 10 h 30 |
| étape Tarride: Belair | 61 m | 41 s | 20 min | après le vote; bureau de 9 h à 17 h, lundi au vendredi: aucune contrainte |
| les deux sœurs: du Bazar à Galtier | 43 m | 29 s | 14 min | le salon de thé ferme à 18 h: quitter le Bazar vers 17 h; un quart d’heure au bras d’Odile |
| le cabaret par le passage | 59 m | 39 s | 19 min | dès 14 h par la cave; spectacle à 20 h; dernière Rapide pour la Gare à 21 h 40, donc on rentre par la Ceinture de 23 h 20 (partir à 23 h) |
| le cabaret par la cave | 172 m | 1 min 54 s | 55 min | dès 14 h; par la venelle, sans être vu |
| Marcel et les Puces, par le Fil-d’Or | 138 m | 1 min 32 s | 44 min | brocante de 14 h à 18 h; le passage couvert raccourcit et abrite de la pluie |
| la Gantière | 186 m | 2 min 04 s | 1 h 00 | filature: l’homme descend aux Arcades à 22 h 08, il est au square vers 23 h 05: juste après 23 h, l’heure de Philibert |
| du square au cabaret, la nuit | 188 m | 2 min 05 s | 1 h 00 | après la pose de 0 h 30 on arrive vers 1 h 30: le cabaret ferme à 1 h (incohérence A3) |
| les Escaliers: de la place au haut des marches | 211 m | 2 min 20 s | 1 h 08 | puis 86 m jusqu’à l’arrêt « Hauteurs »: 290 m, 1 h 33 (284 au plan d’ensemble) |
<!-- genere:trajets:fin -->

Correspondance: du quai 2 au quai 1, 4 m; les 3 minutes demandées tiennent.

## 6. Ce que voit la caméra par défaut

<!-- genere:vues:debut -->
|  | Point | (x; y) | Ce que montre la caméra par défaut | Compte à 12 h 15, hors foule | Façades de face |
|---|---|---|---|---|---|
| V1 | En descendant du tram, le quai central | 325; 200 | les deux abris, l’horloge, la file; derrière la verrière, les étals des Halles; à droite les premiers stands du marché | 10 à voir, 2 à faire, 7 à toucher (5 des 12 éléments vus immeubles pleins) | 0 m |
| V2 | L’angle du Bazar et la rame | 336; 176 | la façade de six niveaux au soleil, la grande vitrine, Aurore sur le trottoir, la file, les tilleuls du bassin | 7 à voir, 3 à faire, 4 à toucher (8 des 8 éléments vus immeubles pleins) | 20 m |
| V3 | La fontaine | 357; 192 | le bassin, l’accordéoniste, les bancs tournés vers chaque sœur, les globes, les pigeons | 6 à voir, 4 à faire, 8 à toucher (10 des 10 éléments vus immeubles pleins) | 0 m |
| V4 | Galtier, rue Neuve | 357; 246 | la grande façade de six niveaux au soleil, sa marquise, ses glaces; la Ceinture passe au ras du trottoir; les trains en bas de l’image | 6 à voir, 0 à faire, 3 à toucher (7 des 7 éléments vus immeubles pleins) | 15 m |
| V5 | Le passage des Lampions | 321; 160 | l’affiche de Zita, les lampions, les bancs, les caisses de rubans; en face, les glaces du Bazar derrière le rail | 13 à voir, 2 à faire, 8 à toucher (1 des 15 éléments vus immeubles pleins) | 6 m |
| V6 | Le pied des Escaliers | 372; 151 | le marchand de glaces, le panneau des 140 marches, les enfants; la falaise ferme l’image | 8 à voir, 3 à faire, 7 à toucher (6 des 10 éléments vus immeubles pleins) | 12 m |
| V7 | La rue de la Fontaine | 403; 192 | six vitrines au soleil au nord, enseignes et caisses au sud, lampions, gaufres, laveur de vitres | 7 à voir, 1 à faire, 5 à toucher (4 des 9 éléments vus immeubles pleins) | 7 m |
| V8 | Le square et la Gantière | 464; 157 | le manège de pigeons, la statue dans l’axe de la rue Basse, la gardienne, l’école de musique en façade | 3 à voir, 3 à faire, 6 à toucher (3 des 6 éléments vus immeubles pleins) | 0 m |
| V9 | La cour des Puces | 467; 222 | les caisses de Marcel, les crochets et leurs lustres, le brasero, les stands sous auvent | 7 à voir, 4 à faire, 6 à toucher (1 des 8 éléments vus immeubles pleins) | 0 m |
| V10 | Le Rempart, au-dessus des voies | 398; 251 | les bancs, les longues-vues, les wagonnets des libraires, l’hôtel et sa voiture | 5 à voir, 0 à faire, 6 à toucher (7 des 7 éléments vus immeubles pleins) | 0 m |
<!-- genere:vues:fin -->

La carte postale du quartier est V3 (le bassin). La grande façade de Galtier se voit rue Neuve (V4), avec sa marquise. Celles de la place tournent le dos à la caméra: leur vie est sur le trottoir (glaces éclairées, portier, étals), et elles se voient en tournant la caméra.

## 7. Les vides: mesure et ce qui a été ajouté

<!-- genere:mesure:debut -->
| Heure | Cadres (centres tous les 2 m) | Cadres sans rien | Sans rien de vu en jeu (l’immeuble devant le joueur s’estompe) | Éléments vus par cadre (médiane) |
|---|---|---|---|---|
| 8 h 15 | 3042 | 1 | 13 | 5 |
| 12 h 15 | 3042 | 0 | 6 | 6 |
| 15 h | 3042 | 0 | 7 | 6 |
| 18 h | 3042 | 17 | 61 | 5 |
| 22 h | 3042 | 55 | 116 | 4 |

| Heure | Type d’endroit | Plus grand vide (où); seuil | Surface creuse | Trajet sans rencontre; seuil | Centres qui tiennent les trois minimums |
|---|---|---|---|---|---|
| 8 h 15 | boulevard | 9,5 m (412; 256); 9 m | 17 m² | 4 m; 15 m | 14 % |
| 8 h 15 | cour d'îlot | 7,1 m (464; 160); 8 m | 5 m² | 2 m; 15 m | 71 % |
| 8 h 15 | place | 6,9 m (356; 180); 8 m | 4 m² | 1 m; 12 m | 36 % |
| 8 h 15 | rue commerçante | 6,7 m (330; 178); 6 m | 1 m² | 0 m; 8 m | 17 % |
| 8 h 15 | rue secondaire | 9,2 m (402; 206); 9 m | 21 m² | 5 m; 20 m | 54 % |
| 12 h 15 | boulevard | 8,5 m (326; 246); 9 m | 10 m² | 4 m; 15 m | 45 % |
| 12 h 15 | cour d'îlot | 6,7 m (394; 230); 8 m | 1 m² | 0 m; 15 m | 83 % |
| 12 h 15 | place | 6,2 m (364; 180); 8 m | 0 m² | 0 m; 12 m | 64 % |
| 12 h 15 | rue commerçante | 6,7 m (330; 178); 6 m | 1 m² | 0 m; 8 m | 44 % |
| 12 h 15 | rue secondaire | 6,9 m (376; 126); 9 m | 2 m² | 2 m; 20 m | 82 % |
| 22 h | boulevard | 12,7 m (322; 256); 9 m | 102 m² | 5 m; 15 m | 68 % |
| 22 h | cour d'îlot | 12,8 m (500; 230); 8 m | 87 m² | 6 m; 15 m | 50 % |
| 22 h | place | 13,2 m (338; 188); 8 m | 172 m² | 10 m; 12 m | 23 % |
| 22 h | rue commerçante | 9,1 m (332; 182); 6 m | 19 m² | 1 m; 8 m | 0 % |
| 22 h | rue secondaire | 9,2 m (402; 206); 9 m | 21 m² | 5 m; 20 m | 79 % |
<!-- genere:mesure:fin -->

Premier jet: 2 cadres vides et une place à 46 % de centres tenus. Ajouté ensuite: le sud-est de la place (dames, clientes, portraitiste), la promenade du Rempart à l'est de x 380, les paliers des Escaliers, le porche nord des Puces, la cour des doreurs, les croisements de la rue Neuve.

Vides voulus:

<!-- genere:vides-voulus:debut -->
| Vide voulu | Raison |
|---|---|
| venelle des Cageots | 2 m de large: on y passe à pied ou au diable, de nuit surtout; la porte de la cave et le chat suffisent (100 m, bordés par le talus) |
| traversées du tram, arrêt et place | la foule de l’arrêt passe entre deux rames: rien n’y est posé, on la remplit de jour |
| allée des vitrines de Galtier | on longe les vitrines animées: 3,5 m libres devant sept glaces de 7 m, bornés par les bacs et le portier |
| chaussée du tram | le tram passe: rien n’y est posé, rien n’y compte (cahier 4.1), 1,5 m de part et d’autre de l’axe |
<!-- genere:vides-voulus:fin -->

Les cours d'îlot non citées (Bazar, cabaret, Escaliers, Neuve ouest, Chardon est) sont fermées: porte cochère grillagée, on voit, on n'entre pas.
