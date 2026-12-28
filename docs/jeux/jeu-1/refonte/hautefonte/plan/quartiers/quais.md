# Les Quais: plan détaillé

Planche: `quais.png`. Données: `quais.py`, `quais-elements.json`. Méthode, poids, lots et incohérences: `README.md`.

## 1. Le parti

Une rue d'eau. Le canal est la grande perspective du quartier; tout le reste s'y accroche en peigne.

- **La rive nord est la promenade**: façades au soleil, chemin de halage libre, ormes, péniches. Un repère tous les 30 m environ, de la passerelle à l'octroi: vapeur des Bains, école, friterie et pont, arrêt, esplanade, Marguerite, écluse.
- **La rive sud travaille**: Tête-de-Pont, criée, tannerie, circuit, chantier des portes de l'écluse.
- **L'esplanade (65 x 46 m) est le plus grand vide possible du quartier**: elle est donc tenue sur ses quatre côtés. Au nord, l'estrade et les baraques, face à la caméra; à l'ouest, le tir et la terrasse; à l'est, le manège et la roulotte; au sud, les étals du quai. En semaine, trois baraques gardent leurs volets fermés; la foire entière est du dimanche et du Bal. Au milieu, trois jeux de boules sur le sable qui devient la piste du Bal des quais.
- **On tourne en rond**: la passerelle des portes de l'écluse ferme la boucle des deux rives (284 m) aux heures d'Éloi. Sans elle, l'est des Tanneurs serait un cul-de-sac.
- **Le nord est l'arrière**: rue des Marchandises entre les voûtes du talus et les entrepôts, puis la cour des marchandises, sa grue, ses wagons.

## 2. Lieux nommés

<!-- genere:lieux:debut -->
| N° | Lieu | Adresse | Porte (x; y) | Fonction | Raison d’être |
|---|---|---|---|---|---|
| 12 | arrêt « Port » | quai aux Ormes, au pied de la rue du Port | 368; 418 | arrêt de la Ceinture (un seul sens) | le tram longe le canal avant de monter: il s’arrête où la rue, le pont et le quai se rejoignent |
| 13 | commissariat des Quais (Aubier) | 13 rue du Port | 375; 390 | enquêtes, plaintes, Colonel le perroquet | près de l’eau, des péniches et de la fête: là où il se passe le plus de petites histoires |
| 14 | Bains du Port | 2 quai aux Ormes | 291; 412 | hygiène, visa, rendez-vous d’Isma à midi | à la prise d’eau du canal, l’eau la plus claire; le charbon arrive par la péniche d’en face |
| 15 | Friterie du Pont-Tournant | 20 quai aux Ormes, au coin du pont | 352; 412 | friture, repas spécial | on frit là où l’on pêche, et l’on mange pendant que le pont tourne |
| 16 | écluse Sainte-Barbe, cabane des pêcheurs | au bout du quai aux Ormes | 473; 412 | maison d’Éloi, pêche, Société des pêcheurs | les péniches entrent par l’est, par la plus ancienne écluse |
| 17 | halle au poisson | 5 quai des Tanneurs | 331; 463 | criée du matin, vente des prises | on vend le poisson où on le sort; halle ouverte pour l’air |
| 18 | imprimerie, garage des triporteurs | 24 rue de l’Imprimerie | 342; 354 | Gazette, garage des triporteurs, départ de la Tournée | la brique porte les presses; le papier arrive par la rue des Marchandises, derrière |
| 19 | atelier de passementerie | 31 rue de l’Imprimerie | 401; 354 | rubans d’Odile, second commerce en déclin | de la place pour les métiers et un loyer bas |
| 20 | esplanade de la foire | entre le commissariat et l’écluse | 424; 389 | tir, manège, boules, Bal des quais | le canal élargi a laissé une grande place; elle sert à la fête et, la semaine, aux boules |
| 21 | circuit des Tanneurs | autour de l’ancienne tannerie | 360; 463 | course des triporteurs, entraînement | une ruelle en boucle de 274 m: on l’a laissée aux livreurs |
| 22 | rue du Port: logements, école | 18 rue du Port; école, 10 quai aux Ormes | 361; 391 et 317; 412 | logements de Prudence et de Nanou, école d’Isma | on loge ici quand on travaille à la Gare sans pouvoir payer les Arcades |
| 23 | quai aux Ormes, péniches | quai aux Ormes | 276 à 450; 424 | péniches, bancs, pêche, promenade | un quai planté d’ormes: l’ombre du canal |
| 45 | cour des marchandises (décor, nouveau) | au nord de la rue des Marchandises | 462; 300 | décor habité: wagons, grue, bascule | l’ancienne gare des marchandises: les entrepôts ont un pied sur le rail et l’autre sur la rue |
<!-- genere:lieux:fin -->

Logements du dossier 04 placés: Prudence et Nanou au 18 rue du Port, Philibert quai aux Ormes, Clémence Aubier sur la péniche voisine de celle d'Éloi.

## 3. Façades, lot par lot

Brique, 3 à 5 niveaux. Faces « vues »: la caméra par défaut les montre de plein fouet. Position: x pour une face nord ou sud, y pour une face est ou ouest.

<!-- genere:facades:debut -->
| Îlot | Face | Donne sur | Du nord ou de l’ouest: lot et sa position au milieu (m) |
|---|---|---|---|
| talus | sud (vue) | rue des Marchandises, voûtes sous le talus des voies | mur aveugle 278,0; tonnelier 284,1; charbon « Charbons du Port » (on y achète) 292,4; mur aveugle 300,6; chiffonnier 308,7; mur aveugle 315,9; marechal 323,0; voilier 331,3; mur aveugle 339,4; remorques 347,6; cycles (on y achète) 355,9; mur aveugle 363,0 |
| q-imprimerie | nord (dos) | rue des Marchandises | porte 277,0; papier « bobines de la Gazette » 282,1; porte cochère 287,9; encre 293,8; reliure 301,9; porte 307,0; cartonnier 312,1; caracteres 320,2; porte 325,3; etiquettes 330,4; lithographe 338,6; porte 343,7; serrurier 348,8; ferblantier 356,9 |
| q-imprimerie | est (dos) | rue du Port, le long de la rampe | porte 328,0; journaux « le guichet de la Gazette » (on y achète) 334,8; porte 341,5; tabac (on y achète) 348,2 |
| q-imprimerie | sud (vue) | rue de l’Imprimerie | porte 277,0; cafe « Café du Halage » (on y achète) 282,2; typographe 290,6; porte 295,8; epicerie (on y achète) 301,0; tampons 309,4; cordonnier « le cordonnier Lasnier » (on y achète) 317,8; gazette 326,1; triporteurs 334,4; gazette « Gazette des Quais et garage des triporteurs » 342,0; porte cochère 347,2; porte 350,0; gazette 356,0 |
| q-passementerie | ouest (vue) | rue du Port | porte 328,0; bouillon (on y achète) 334,8; porte 341,5; coiffeur 348,2 |
| q-passementerie | nord (dos) | rue des Marchandises | porte 376,0; cordier 380,9; savonnier 388,8; porte cochère 394,4; teinturier 400,1; porte 405,0; boutons 409,9; caisses 417,8; porte 422,7; plumes 427,6; tonnelier 435,4; porte 440,3; balances 445,2; menuisier 453,1 |
| q-passementerie | sud (vue) | rue de l’Imprimerie | porte 376,0; lingerie 380,1; fil 386,2; porte 390,3; teinturier 394,4; passementerie « Atelier de passementerie » 401,0; galons 408,2; porte 413,0; boulangerie (on y achète) 417,8; laitier 425,2; porte cochère 430,8; lavoir 436,2; porte 441,0; cafe « Café des Métiers » (on y achète) 445,8; bourrelier 453,2 |
| q-passementerie | est (dos) | rue de l’Écluse | porte 328,0; voilier 334,4; cordes 345,1; porte cochère 352,2 |
| q-ecluse-n | ouest (vue) | rue de l’Écluse | porte 328,0; charbon 333,2; forge 341,5; cordes 349,8 |
| q-ecluse-n | nord (dos) | rue des Marchandises | porte cochère 468,8; grains 475,4; sucre 485,3; porte 491,2; vins 497,2; huiles 507,1 |
| q-ecluse-n | sud (vue) | rue de l’Imprimerie | porte 468,0; grains 473,7; cafe « Buvette des Mariniers » (on y achète) 483,1; porte cochère 489,5; garnis « chambres des mariniers » 495,9; porte 501,6; epicerie (on y achète) 507,3 |
| q-bains | nord (dos) | rue de l’Imprimerie | porte 277,0; blanchisseuse 282,5; porte 288,0; savons 293,5; lingerie 302,5; menuisier 311,5; passage couvert « porche de la cour des Bains » 318,0; porte 321,0; plombier 326,6; charbon 335,9; porte 341,5; primeurs (on y achète) 347,1; vins 356,4 |
| q-bains | est (dos) | rue du Port | porte 367,0; primeurs (on y achète) 372,0; porte 377,0; lingerie 382,0; mercerie 390,0; porte 395,0; tabac (on y achète) 400,0; friture 408,0 |
| q-bains | sud (vue) | quai aux Ormes | porte 277,0; bains 282,8; bains « Bains du Port » 291,0; bains 299,2; porte 305,0; ecole 309,8; ecole « école communale » 317,0; porte 321,5; peche « Au Bon Ferrage » (on y achète) 325,5; philibert « chez Philibert Moineau » 331,5; cafe « Café des Ormes » (on y achète) 337,5; porte 341,5; marine 345,5; friterie « Friterie du Pont-Tournant » (on y achète) 352,0; friterie 358,2 |
| q-commissariat | ouest (vue) | rue du Port | porte 367,0; pharmacie (on y achète) 372,0; porte 377,0; ecrivain 382,0; commissariat « commissariat des Quais » 390,0; porte 395,0; horlogerie 399,5; porte 404,0; tailleur 408,5 |
| q-commissariat | est (dos) | esplanade | porte 367,0; limonade (on y achète) 371,6; porte 376,2; jouets (on y achète) 380,8; porte 385,4; loterie 390,0; porte 394,6; cafe « Café de l’Esplanade » (on y achète) 399,2; porte 403,8; gaufres (on y achète) 408,4 |
| q-commissariat | sud (vue) | quai aux Ormes | porte 376,0; marine 380,8; tabac (on y achète) 388,2 |
| q-commissariat | nord (dos) | rue de l’Imprimerie | porte 376,0; vins 380,8; barbier 388,2 |
| q-ecluse | nord (dos) | rue de l’Imprimerie | porte 468,0; cordier 472,6; porte 477,1; huiles 481,6; porte cochère 486,9; sel 492,2; porte 496,8; toiles 501,4; rames 508,4 |
| q-ecluse | ouest (vue) | rue de l’Écluse | porte 367,0; cafe « Au Sas » (on y achète) 372,6; porte 378,1; accastillage (on y achète) 383,7; porte cochère 390,0; forge 396,3; porte 401,9; voilier 407,4 |
| q-ecluse | sud (vue) | quai aux Ormes | mur aveugle 468,2; ecluse « maison de l’éclusier » 473,0; porte cochère 478,2; grains 484,3; porte 489,7; vins 495,0; porte 500,3; octroi « bureau de l’octroi » 505,7; mur aveugle 511,0 |
| q-entrepots-1 | sud (vue) | rue des Marchandises | porte cochère 377,8; entrepot 383,8; porte cochère 389,8; entrepot 395,8; porte 401,0; transports 406,2; porte cochère 412,2; entrepot 418,2; porte cochère 424,2; laines 430,2; porte 435,5; entrepot 440,8; porte cochère 446,8; epices 452,8 |
| q-entrepots-1 | nord (dos) | quai de la voie des marchandises | porte cochère 377,8; quai 383,5; porte cochère 389,3; quai 395,1; porte cochère 400,9; quai 406,7; porte cochère 412,5; quai 418,2; porte cochère 424,0; quai 429,8; porte cochère 435,6; quai 441,4; porte cochère 447,2; quai 453,0 |
| q-entrepots-1 | est (dos) | cour des marchandises | porte cochère 289,8; douane 296,2; mur aveugle 307,5 |
| q-entrepots-2 | ouest (vue) | cour des marchandises | porte cochère 289,8; pesage 296,2; mur aveugle 307,5 |
| q-entrepots-2 | sud (vue) | rue des Marchandises | porte cochère 468,8; entrepot 474,8; porte 480,0; vins 485,2; porte cochère 491,2; entrepot 497,2; porte 502,5; charbon 507,8 |
| q-tete-de-pont | nord (dos) | place de la Tête-de-Pont | porte 277,0; cafe « Café du Dernier Pont » (on y achète) 282,3; porte 287,7; bourrelier 293,0; boulangerie (on y achète) 301,7 |
| q-tete-de-pont | est (dos) | venelle du Tan | porte 487,0; vannier 491,7; porte 496,3; sabotier 501,0; tonnelier 508,3 |
| q-halle | ouest (vue) | venelle du Tan | porte 484,0; saleur 489,2; porte 494,3; glace 499,5; mareyeur 507,8 |
| q-halle | est (dos) | circuit des Tanneurs | porte 484,0; cycles « Au Pignon Fixe » (on y achète) 489,2; porte 494,3; sellier 499,5; vins 507,8 |
| q-tannerie | nord (dos) | quai des Tanneurs | porte 366,0; corroyeur 370,9; porte 375,8; gantier 380,8; sellier 388,6; porte cochère 394,2; tannerie 399,9; tannerie 407,8; porte 412,7; malles 417,6; courroies 425,4; porte 430,3; tannerie 435,2; pinceaux 443,1 |
| q-tannerie | ouest (vue) | circuit | porte 469,0; malles 474,9; soufflets 484,8; porte cochère 491,4; colle 498,1 |
| q-tannerie | sud (vue) | circuit | porte 366,0; sechoir 371,3; porte cochère 377,4; sechoir 383,4; ecorce 392,1; porte 397,4; colle 402,7; sechoir 411,3; porte cochère 417,4; tannerie 423,4; porte 428,8; ecorce 434,1; crin 442,7 |
| q-tannerie | est (dos) | circuit | porte 469,0; gradins 474,9; porte cochère 481,6; chronos 488,2; crin 498,1 |
| q-entrepots-3 | nord (dos) | quai des Tanneurs | porte cochère 468,8; filets 474,8; porte 480,0; sel 485,2; porte 490,5; barques 495,8; porte cochère 501,8; toiles 507,8 |
| q-entrepots-3 | ouest (vue) | chantier des portes | porte 464,0; charpente 468,8; porte cochère 474,4; goudron 479,9; porte 484,7; avirons 489,5; porte cochère 495,1; cordier 500,6; ferrures 508,2 |
<!-- genere:facades:fin -->

## 4. Rues, tram, ouvrages

| Élément | Mesures | Pourquoi |
|---|---|---|
| Quai aux Ormes | 12 m de façade à bordure, puis 7 m de bord à quai; bande du halage de 2,4 m libre (y 416,8 à 419,2) | les chevaux, la Tournée et la promenade ne se gênent pas |
| Péniches | 26 x 5 m, amarrées en y 431,5 à 436,5; il reste 12 m d'eau; rien entre x 338 et 377 | la volée du pont tournant et l'approche restent libres |
| Pont tournant | 10 m: tram 3 m au milieu, un trottoir de 3,5 m de chaque côté | on le passe à pied; il pivote de 21 h 20 à 21 h 30 sur la rive sud (350; 451) et se range le long du quai des Tanneurs |
| Arrêt « Port » | quai x 369,5 à 372,5, y 410 à 426 | au pied de la rue du Port, à cheval sur le quai |
| Rampe du pont du Port | murs de 4 m de large au milieu de la rue, de y 352 à 317; rail à 0,6 m puis 3,4 m; grille 14 bis au pied | deux passages de 5 m de chaque côté; arche basse de 2,4 m au droit de la rue des Marchandises |
| Rue de l'Imprimerie, au croisement du tram | rail au niveau du sol de y 360 à 366 | un homme abaisse une chaîne quand le tram monte |
| Quai des Tanneurs | 10 m, tram de x 310 à 350, 4 m de bord à quai | la halle ouvre sur le quai, au nord |
| Écluse | sas porté à 28 m (x 452 à 480), 10 m d'eau, bajoyers de 4 m, portes aux deux bouts, bief aval 2 m plus bas; passerelle sur les portes amont | cabestans aux deux bouts, tourelle à feux |
| Place de la Tête-de-Pont | courbe du tram de 20 m de rayon, bordée | tout ce qui se touche est de part et d'autre, à 1,9 m au moins du rail |

## 5. Trajets

<!-- genere:trajets:debut -->
| Trajet | À pied | Marche (réel) | Horloge du jeu | Confronté à l’horaire |
|---|---|---|---|---|
| visa des Bains | 77 m | 51 s | 25 min | avant midi: Isma descend de la Ceinture (partie de la Gare à 11 h 00, au Port à 11 h 10), aux Bains à 11 h 35: 25 minutes de marge |
| interrogatoire: commissariat | 28 m | 19 s | 9 min | commissariat de 8 h à 20 h: aucune contrainte |
| la Tournée jusqu’à la passerelle | 176 m | 1 min 57 s | 56 min | départ vers 6 h 13, en triporteur; le reste du chemin est à la Gare (395 m en tout, boîte jaune à 6 h 55) |
| Casimir et Hector: arrêt, imprimerie | 84 m | 56 s | 27 min | Hector tire à 11 h: Ceinture de 10 h 12 à la Gare, Port à 10 h 22, porte à 10 h 49 |
| fournisseurs: arrêt, passementerie | 91 m | 1 min 00 s | 29 min | avant 17 h: des Arcades, 18 minutes de tram plus l’attente, puis 29 de marche: quitter le Bazar avant 15 h 30 |
| chaussures: arrêt, Marguerite | 70 m | 47 s | 22 min | fouille à toute heure; l-aube de 4 h 30 à 6 h: aucun tram avant 6 h 10, on vient donc par le halage |
| le poisson: arrêt, halle | 75 m | 50 s | 24 min | halle de 6 h à 13 h |
| le tour du canal par l’écluse | 284 m | 3 min 09 s | 1 h 31 | passerelle des portes ouverte de 7 h à 19 h, aux heures d’Éloi |
<!-- genere:trajets:fin -->

## 6. Ce que voit la caméra par défaut

<!-- genere:vues:debut -->
|  | Point | (x; y) | Ce que montre la caméra par défaut | Compte à 12 h 15, hors foule | Façades de face |
|---|---|---|---|---|---|
| V1 | L’arrivée par la passerelle | 282; 419 | la vapeur des Bains, le plan sous verre, les canards, la péniche de charbon; la brique monte à quatre niveaux au soleil | 5 à voir, 0 à faire, 4 à toucher (5 des 5 éléments vus immeubles pleins) | 12 m |
| V2 | La friterie et le pont tournant | 347; 416 | la file de Thuy, le tram qui prend le pont, la cabine du garde-pont | 5 à voir, 5 à faire, 6 à toucher (8 des 8 éléments vus immeubles pleins) | 15 m |
| V3 | L’arrêt « Port » et le commissariat | 371; 407 | l’abri, la file, les lanternes bleues, le perroquet à sa fenêtre | 5 à voir, 0 à faire, 5 à toucher (6 des 7 éléments vus immeubles pleins) | 11 m |
| V4 | Le guichet de la Gazette au pied de la rampe | 364; 341 | la plieuse, les présentoirs, le mur de la rampe et ses affiches | 5 à voir, 2 à faire, 6 à toucher (2 des 8 éléments vus immeubles pleins) | 0 m |
| V5 | Devant l’imprimerie | 340; 359 | les triporteurs rangés, Clovis, les ballots; la façade de quatre niveaux | 3 à voir, 1 à faire, 2 à toucher (5 des 5 éléments vus immeubles pleins) | 15 m |
| V6 | L’esplanade, les boules et l’estrade | 420; 385 | trois jeux de boules sur la piste du bal, l’estrade au fond, les lampions | 5 à voir, 2 à faire, 5 à toucher (7 des 7 éléments vus immeubles pleins) | 0 m |
| V7 | Le tir et la terrasse | 402; 396 | la baraque, sa file, les tables longues, le café | 3 à voir, 2 à faire, 4 à toucher (1 des 4 éléments vus immeubles pleins) | 0 m |
| V8 | L’écluse | 462; 424 | Éloi, les cabestans, la tourelle et ses feux, la Marguerite à gauche | 4 à voir, 0 à faire, 3 à toucher (5 des 5 éléments vus immeubles pleins) | 0 m |
| V9 | La halle au poisson et le pont | 333; 458 | les étals sous la halle ouverte, les filets, le tram sur le quai | 2 à voir, 2 à faire, 3 à toucher (1 des 3 éléments vus immeubles pleins) | 0 m |
| V10 | Le circuit, dernier virage | 447; 504 | les gradins, les bottes de paille, la chronométreuse; au fond le chantier des portes | 4 à voir, 0 à faire, 0 à toucher (3 des 4 éléments vus immeubles pleins) | 9 m |
| V11 | La cour des marchandises | 462; 300 | la grue, la bascule, un piano en l’air, les wagons à quai | 8 à voir, 0 à faire, 3 à toucher (2 des 8 éléments vus immeubles pleins) | 22 m |
| V12 | La Tête-de-Pont | 298; 474 | la courbe du tram, la Batelière, le café, les pigeons | 5 à voir, 1 à faire, 4 à toucher (3 des 6 éléments vus immeubles pleins) | 0 m |
<!-- genere:vues:fin -->

La carte postale du quartier est V2 (la friterie, le tram, le pont).

## 7. Les vides: mesure et ce qui a été ajouté

<!-- genere:mesure:debut -->
| Heure | Cadres (centres tous les 2 m) | Cadres sans rien | Sans rien de vu en jeu (l’immeuble devant le joueur s’estompe) | Éléments vus par cadre (médiane) |
|---|---|---|---|---|
| 8 h 15 | 5739 | 5 | 16 | 4 |
| 12 h 15 | 5739 | 0 | 11 | 5 |
| 15 h | 5739 | 12 | 22 | 5 |
| 18 h | 5739 | 23 | 46 | 4 |
| 22 h | 5739 | 56 | 84 | 3 |

| Heure | Type d’endroit | Plus grand vide (où); seuil | Surface creuse | Trajet sans rencontre; seuil | Centres qui tiennent les trois minimums |
|---|---|---|---|---|---|
| 8 h 15 | berge et halage | 9,9 m (404; 414); 12 m | 76 m² | 18 m; 25 m | 63 % |
| 8 h 15 | cour d'îlot | 6,8 m (336; 400); 8 m | 1 m² | 0 m; 15 m | 48 % |
| 8 h 15 | place | 9,7 m (454; 390); 8 m | 73 m² | 9 m; 12 m | 3 % |
| 8 h 15 | rue commerçante | 6,8 m (374; 342); 6 m | 1 m² | 0 m; 8 m | 2 % |
| 8 h 15 | rue secondaire | 8,8 m (440; 364); 9 m | 36 m² | 5 m; 20 m | 48 % |
| 12 h 15 | berge et halage | 9,4 m (510; 430); 12 m | 26 m² | 2 m; 25 m | 68 % |
| 12 h 15 | cour d'îlot | 6,8 m (336; 400); 8 m | 1 m² | 0 m; 15 m | 48 % |
| 12 h 15 | place | 8,1 m (442; 368); 8 m | 16 m² | 5 m; 12 m | 19 % |
| 12 h 15 | rue commerçante | 8,1 m (366; 328); 6 m | 5 m² | 0 m; 8 m | 23 % |
| 12 h 15 | rue secondaire | 8,8 m (440; 364); 9 m | 21 m² | 5 m; 20 m | 58 % |
| 22 h | berge et halage | 11,1 m (452; 418); 12 m | 144 m² | 29 m; 25 m | 75 % |
| 22 h | cour d'îlot | 8,4 m (338; 392); 8 m | 29 m² | 2 m; 15 m | 72 % |
| 22 h | place | 10,1 m (456; 390); 8 m | 73 m² | 9 m; 12 m | 16 % |
| 22 h | rue commerçante | 8,2 m (366; 328); 6 m | 6 m² | 1 m; 8 m | 0 % |
| 22 h | rue secondaire | 11,3 m (324; 480); 9 m | 79 m² | 7 m; 20 m | 75 % |
<!-- genere:mesure:fin -->

Premier jet: 68 cadres vides, l'esplanade à 13 % de centres tenus, un creux de 165 m² au départ de la rive sud. Ajouté ensuite: la rangée nord de la foire, les postes de la rive sud tous les 10 m (filets, barques, pêcheurs), le tablier du pont, les quais de chargement, les coins de la rue des Marchandises.

Vides voulus:

<!-- genere:vides-voulus:debut -->
| Vide voulu | Raison |
|---|---|
| passerelle des portes | on traverse sur les vantaux de l’écluse, un mètre de planches et l’eau des deux côtés: rien à y poser, tout à y regarder |
| chemin de halage du triporteur | la Tournée et les chevaux y passent: 2,4 m libres d’un bout à l’autre, bordés à 2 m par les bancs, les pêcheurs et les péniches |
| volée du pont, rive nord | le pont pivote de 21 h 20 à 21 h 30: le bout du tablier balaie ce coin; la cabine et le garde-pont sont hors de l’arc |
| volée du pont, rive sud | le tablier ouvert se range ici, le long du quai: ni banc, ni filet |
| arche basse de la rue des Marchandises | on passe sous la rampe du tram, 2,4 m de haut: un passage, lu par sa plaque |
| chaussée du tram | le tram passe: rien n’y est posé, rien n’y compte (cahier 4.1), 1,5 m de part et d’autre de l’axe |
<!-- genere:vides-voulus:fin -->

Les cours des îlots d'ateliers et d'entrepôts sont fermées (porte cochère, on voit, on n'entre pas).
