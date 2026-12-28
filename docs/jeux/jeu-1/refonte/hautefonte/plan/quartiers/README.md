# Hautefonte: les trois quartiers en plan détaillé (avant toute 3D)

Les Arcades, les Quais, les Hauteurs, au niveau de détail qui permet de construire sans deviner. Le plan d'ensemble (`../plan.md`, section 4) fait foi: îlots, corps, niveaux, rues, tram et lieux en viennent tels quels.

| Fichier | Contenu |
|---|---|
| `ensemble.png` | la ville entière, 3 px par mètre: quartiers détaillés, quatre visas, lots de construction |
| `arcades.png`, `quais.png`, `hauteurs.png` | une planche par quartier (5, 4 et 4 px par mètre, PNG doublé pour la netteté) |
| `arcades.md`, `quais.md`, `hauteurs.md` | parti, lieux et adresses, façades lot par lot, tram, trajets et horloge, points de vue, vides, incohérences |
| `*-elements.json` | chaque objet: type, x, y, orientation, heures, pourquoi; chaque lot de façade avec sa position |
| `*-vides.json` | la mesure des vides, aux cinq heures du cahier de densité |
| `arcades.py`, `quais.py`, `hauteurs.py` | les données à modifier (une ligne par pose, avec son pourquoi) |
| `dessiner_quartiers.py`, `ensemble.py` | contrôles, mesures, dessin |

```sh
python3 -I dessiner_quartiers.py            # tout, 30 s; « arcades --essai --dessin » pour un seul quartier, 5 s
for q in arcades quais hauteurs; do rsvg-convert -z 2 $q.svg -o $q.png; done; rsvg-convert -z 1.3 ensemble.svg -o ensemble.png
```

## 1. Contrôles (0 erreur)

Aucun objet dans un mur, sur l'eau, dans le gabarit du tram, devant une porte ou hors du sol marchable; aucune emprise qui en touche une autre; deux invites à 1,5 m au moins; chaque arête à pied reste sur le sol marchable; largeur de chaque boutique entre 3,6 et 11,5 m; étiquettes sans chevauchement. Une pose sans pourquoi arrête le script.

## 2. Les vides

**Méthode.** `mesurer_densite` du plan, appelée sans changement avec ses seuils (`../../12-densite.md`, 1.3 et 1.4): cadre de 18 x 13,2 m centré tous les 2 m sur le sol marchable; « plus grand vide » = distance d'une case à l'élément le plus proche; « surface creuse » = cases à plus de 6,6 m de tout élément. S'y ajoutent deux comptes: les cadres sans aucun élément (foule non comptée), et les mêmes en ne gardant que ce qui se voit en jeu (l'immeuble devant le joueur s'estompe, les autres cachent).

À 12 h 15:

<!-- genere:vides:debut -->
| Quartier | Cadres | Sans rien | Sans rien de vu en jeu | Plus grand vide (rayon) | Plus grande surface creuse | Trajet sans rencontre | Centres qui tiennent les trois minimums | À 22 h: sans rien; sans rien de vu |
|---|---|---|---|---|---|---|---|---|
| Les Arcades | 3042 | 0 | 6 | 8,5 m en (326; 246), boulevard | 10 m² | 4 m | 67 % | 55; 116 |
| Les Quais | 5739 | 0 | 11 | 9,4 m en (510; 430), berge et halage | 26 m² | 5 m | 53 % | 56; 84 |
| Les Hauteurs | 3894 | 0 | 0 | 7,5 m en (258; 120), parc | 4 m² | 0 m | 74 % | 0; 0 |
<!-- genere:vides:fin -->

**Ce que la mesure ne dit pas.** Elle compte ce plan comme s'il était entièrement produit: figures, vitrines garnies, étals, animaux. Les points de chute (losanges) n'y comptent pas: un seul est actif par jour; les bancs non plus dans FAIRE, alors que la règle du plan les y met (on peut y jouer un air). Elle ne compte pas non plus les arbres et les fourrés comme cachettes: les fourrés doivent rester sous 1,2 m à moins de 3 m du côté sud-ouest d'une allée. Aux mêmes règles, la zone construite de la Gare est à 5 % de centres tenus sur la place et 18 % dans les rues secondaires (`../plan.md`, 5.5). Aucun type d'endroit n'atteint le seuil de 95 % du cahier. Le plus loin est l'esplanade en semaine: la foire complète est réservée au dimanche et au Bal (section 8); on y voit donc des boules, le tir, le manège, deux baraques et la terrasse, sans cadre vide mais sans atteindre six choses à voir par cadre. Le détail par type est dans chaque document. La mesure ignore aussi l'aspect: un cadre peut tenir ses comptes et rester brouillon.

## 3. Les quatre visas et la suite principale

Départ du siège (`../../05-suite-principale.md`, étape `visas`); avant `visas-complets`, seule la Ceinture est ouverte.

<!-- genere:visas:debut -->
| Visa | À pied | Marche (réel) | Marche (jeu) | Déroulé | Contrainte |
|---|---|---|---|---|---|
| Léonce, brasserie | 131 m | 1 min 27 s | 42 min | 11 h 20 départ du siège; 12 h 02 à la porte (131 m) | service de 12 h à 14 h: partir du siège à 11 h 20 suffit |
| Mamadou, Bains | 267 m | 2 min 57 s | 1 h 25 | 8 h 40 départ du siège; 9 h 41 arrêt « Gare » (190 m); Ceinture de 9 h 48, 9 h 58 à l’arrêt « Port »; 10 h 23 à la porte (77 m) | avant midi, le temps de chercher Isma au dépôt des trams (à côté de l’arrêt « Gare ») |
| Odile, Bazar | 228 m | 2 min 31 s | 1 h 13 | 8 h 40 départ du siège; 9 h 41 arrêt « Gare » (190 m); Ceinture de 9 h 48, 10 h 08 à l’arrêt « Arcades »; 10 h 20 à la porte (38 m) | Bazar de 9 h à 18 h; pour le coup de feu de 10 h 30, partir avant 8 h 45 |
| Colombe, radio | 378 m | 4 min 12 s | 2 h 01 | 20 h 45 départ du siège; 21 h 46 arrêt « Gare » (190 m); Ceinture de 21 h 48, 22 h 18 à l’arrêt « Hauteurs »; 23 h 18 à la porte (189 m) | dernière rame utile à 22 h 00; on dort au studio, bulletin à 7 h |
<!-- genere:visas:fin -->

Les quatre visas ne tiennent pas dans une seule journée avec Midi pile: deux le jour (Bains le matin, Bazar l'après-midi) et la radio le soir, la brasserie le lendemain; ou bien on se partage la ville, ce que l'étape propose.

La suite principale entière, sur le graphe du plan d'ensemble (les distances des trois quartiers y sont confirmées au mètre près, sauf le belvédère, incohérence H2):

<!-- genere:actes:debut -->
| Acte | À pied | Marche (réel) | Horloge du jeu | Tronçons de tram |
|---|---|---|---|---|
| Acte 1, « Badge provisoire » | 1718 m | 19 min 05 s | 9 h 10 | 7 |
| Acte 2, « Le registre volé » | 1293 m | 14 min 21 s | 6 h 54 | 4 |
| Acte 3, « Les bonnes raisons » | 1691 m | 18 min 47 s | 9 h 01 | 1 |
| Acte 4, « Le comptable » | 1299 m | 14 min 25 s | 6 h 56 | 4 |
| Acte 5, « Le conseil » | 551 m | 6 min 07 s | 2 h 56 | 0 |
<!-- genere:actes:fin -->

Les étapes de chaque quartier, avec leur trajet et leur horaire, sont dans les trois documents (section « Trajets »).

## 4. Le poids face aux budgets

Aucun budget n'est touché. Relevé fait le 2026-12-28 sur la zone de la Gare déjà construite (42 tuiles montées dans Node comme `tests/rendu/tuiles-aubrune.ts`, copie de travail hors du dépôt): médiane 17 800 triangles par tuile, tuiles de rues 9 500 à 24 100, tuiles de voies ferrées jusqu'à **48 500 pour un budget de 50 000**; 8 appels par tuile au pire pour un budget de 12. Mobilier de la Gare: 416 objets, 30 au plus par tuile, 21 dans le pire cadre de 18 m, 36 dans le pire de 28 m, 133 000 triangles.

<!-- genere:poids:debut -->
| Quartier | Tuiles | Corps de bâtiment | Objets et figures posés | Par tuile | Pire tuile | Pire cadre à 18 m | Pire cadre à 28 m | Triangles des objets | Pire tuile (objets) |
|---|---|---|---|---|---|---|---|---|---|
| Les Arcades | 28 | 41 | 480 | 17,1 | 37 | 15 | 30 | 256 k | 22,2 k |
| Les Quais | 64 | 48 | 757 | 11,8 | 39 | 15 | 24 | 442 k | 28,0 k |
| Les Hauteurs | 60 | 10 | 767 | 12,8 | 34 | 13 | 24 | 337 k | 19,1 k |
<!-- genere:poids:fin -->

| Budget | Ce que le plan demande | Verdict |
|---|---|---|
| Tuile: 50 000 triangles, 12 appels | rues et façades du même kit que la Gare: 10 000 à 24 000 attendus; les voies sous le Rempart et derrière la cour des marchandises (rang de tuiles y 256 à 288): jusqu'à 48 500 | tient; ce rang de voies est le point chaud, à construire en ballast simplifié |
| Vue: 350 000 triangles, 200 appels | à 28 m: 6 à 9 tuiles (110 000 à 160 000 triangles, 70 appels au plus), une trentaine d'objets au pire (un appel chacun, 20 000 à 30 000 triangles), foule instanciée | tient, **si les figures sont instanciées** (section 5); en personnages complets (5 appels chacun), la place dépasse |
| Pixels | rien de transparent; verrières (Halles, Fil-d'Or, passage) opaques et peintes, vapeur et fumées comptées comme effets | à mesurer sur le PC (F9): place des Arcades à midi, esplanade à 18 h |
| Décors d'Hautefonte (ADR 0029): 2,5 Mo, 6 fichiers | un fichier de 2,02 Mo pour 81 modèles aujourd'hui, soit 25 Ko par modèle; les modèles neufs de la section 6 en pèseraient environ 2,4 Mo | **ne tient pas**: il manque environ 1,9 Mo. Décision à prendre avant le lot A2: revoir le budget du lieu, comme l'ADR le prévoit, ou alléger les textures |
| Bâtiments (`assets/lieux`): 34 fichiers, 33 pris | tous les bâtiments sont au gabarit `immeuble` (aucun fichier); cinq silhouettes gagneraient à être modelées: Halles, Galtier, Bains, tour de radio, maison de l'éclusier | 1 place libre pour 5: à décider |

## 5. Ce que la construction demandera au moteur

Par ordre d'arrivée dans les lots. Rien n'a été essayé: c'est une lecture du code et des fiches.

1. **Figures de métier instanciées** (A1). Les figures posées (compte en section 6) dépassent de loin ce que porte le système d'habitants; les habitants transmis sont plafonnés à 32 et coûtent 5 appels chacun (ADR 0026). Il faut des passants de foule à place fixe, avec pose, accessoire, heures et répliques.
2. **Tram dans la ville** (A1): rame à vitesse de rue à l'approche des arrêts, sur rail noyé; portails de tunnel.
3. **Passage couvert sous un immeuble** (A1 et A2: Lampions, Fil-d'Or, Gantière, porche des Puces, porche des Bains). Aujourd'hui, on coupe le corps en deux comme à la cour de la loge: possible, mais le front n'est plus continu.
4. **Sols à des niveaux différents** (A1): le relief est un affichage, la simulation reste plate. Chaque quartier peut se bâtir à plat; ne se voient d'un niveau à l'autre que les voies sous le Rempart (6 m) et la falaise de la rue Basse (24 m), à traiter en volumes. Les Escaliers et les terrasses du parc demandent des marches et des pentes affichées.
5. **Devantures: séparer le dessin et l'enseigne** (A1). 14 genres existent; le plan nomme bien plus de métiers. Une trentaine de dessins suffit si le nom peint vient de la donnée du lot.
6. **Vitrines de Galtier animées** et rideaux baissés qui se relèvent (rue des Merciers, suite 1).
7. **Galeries à arcs** au rez-de-chaussée des faces vues de la place et de la rue de la Fontaine: un rez-de-chaussée « arcades » du gabarit `immeuble` (dessiné en retrait d'abord, marchable ensuite); stores et balcons filants sur les faces vues.
8. **Zone de caméra**: sur la Corniche et au belvédère, la caméra se tourne vers la ville (toits des Arcades en contrebas).
9. **Objets qui changent selon l'heure** (A1): les étals du matin cèdent la place aux tables de jeu l'après-midi. Le plan donne les heures de chaque pose.
10. **Halle ouverte** (Q1): toit porté par des poteaux, on marche dessous, le toit s'estompe.
11. **Pont tournant et écluse** (Q1, Q2): pont qui pivote de 21 h 20 à 21 h 30, passerelle des portes ouverte de 7 h à 19 h, péniches.
12. **Commerces, jeux et briques**: `listen`, `gather` et `perform` sur ces nouveaux objets; un jeu de boules, des quilles, un tir à la ficelle.

## 6. Ordre de construction recommandé

**Les Arcades d'abord, en deux lots.** C'est le quartier le plus bâti (46 %, 28 tuiles), le plus « métropole », celui qui reprend le plus le kit de façade de la Gare, et le nœud des deux lignes; il porte la Vitrine, quatrième mécanique à produire (`../../02-gameplay-exclusif.md`). Les Quais ensuite (eau, péniches et pont sont un kit neuf), les Hauteurs en dernier (surtout de la végétation et du relief).

<!-- genere:lots:debut -->
| Lot | Contenu | Tuiles touchées | Objets et figures | Modèles neufs (au premier lot qui s’en sert) | Genres de vitrine neufs (faces vues) |
|---|---|---|---|---|---|
| A1 | place, arrêt, Halles, Bazar, Galtier, Merciers, Rempart ouest (12 tuiles) | 12 | 253 | 25: animal, balance-publique, bloc-de-pierre, cagettes, caisse-a-chiner, charrette-a-bras, coin-de-musique, enfants-au-jeu, etal-de-marche, figure, figure-vendeur, fil-de-lampions, file-d-attente, fontaine-des-arcades, grille-du-tram, kiosque-de-rue, longue-vue, mannequin, marquise, musicien, passant-pose, statue-de-pierre, table-de-jeu, terrasse-de-cafe, travail-en-cours | 21 |
| A2 | Fontaine, Fil-d’Or, Abattoirs, Puces, square, Rempart est (16 tuiles) | 16 | 272 | 11: bac-a-fleurs, bas-relief, cheval-de-halage, crochets-d-abattoir, faiences, fut-et-cordages, gantiere, jeu-de-rue, manege, pecheur, remise-a-toit-plat | 42 |
| Q1 | passerelle, Bains, école, friterie, pont tournant, halle, Tête-de-Pont | 20 | 265 | 10: bitte-d-amarrage, bottes-de-paille, cloche-de-cour, coin-de-peche, filets-a-secher, passerelle-de-peniche, peniche, roue-de-manoeuvre, triporteur, velo | 16 |
| Q2 | rue du Port, commissariat, esplanade, écluse | 20 | 260 | 16: balancoire, baraque-de-tir, baraque-foraine, barriere, cabane-de-jardin, cabestan, echeveaux, estrade-de-bal, grue-de-quai, mat-aux-lampions, passementiere, poneys, roulotte, stand-de-force, stand-des-anneaux, tour-de-l-ecluse | 17 |
| H1 | arrêt, Corniche, entrée du parc, simples, terrasse de l’Est | 16 | 300 | 13: affiche-de-theatre, arbre-a-cueillir, banc-circulaire, bassin-aux-voiliers, gloriette, glycine, papillons, parterre, pique-nique, plante-a-cueillir, ruches, table-d-orientation, toboggan | 3 |
| H3 | montée, tour, pigeonnier, belvédère, moulin, théâtre, verger | 24 | 185 | 10: banc-de-pierre, caisse-aux-lumignons, cascade, gradins-de-verdure, hauban, lampe-rouge, mat-d-antenne, moulin-ruine, scene-de-verdure, voliere | 4 |
| H2 | rue des Glycines, villa, jardins ouvriers | 15 | 140 | 4: fleurs-de-toussaint, grille-de-villa, potager-ouvrier, table-de-jardin | 5 |
| Q3 | imprimerie, rue des Marchandises, cour des marchandises | 32 | 145 | 0:  | 11 |
| Q4 | circuit des Tanneurs, chantier des portes | 10 | 116 | 4: barque, cheminee-d-usine, gradins-de-course, portes-de-rechange | 7 |
| H4 | cimetière, sentier du Rempart | 15 | 170 | 6: chapelle, cypres, grille-de-cimetiere, monument-du-rail, rang-de-tombes, tombe-a-lire | 1 |
<!-- genere:lots:fin -->

<!-- genere:figures:debut -->
Figures de métier et artisans: Les Arcades 53, Les Quais 90, Les Hauteurs 54. Modèles neufs en tout: 99, dont 61 de moins de 700 triangles. Genres de vitrine neufs sur les faces vues: 127.
<!-- genere:figures:fin -->

Si l'on préfère jouer l'acte 1 au plus vite, l'ordre est A1, Q1, puis H1 et H3: les quatre visas sont alors jouables, au prix de trois quartiers inachevés en même temps.

## 7. Incohérences trouvées

Dans le plan d'ensemble ou les dossiers; rien n'y a été réécrit. La colonne de droite dit ce que ces plans ont supposé.

| N° | Où | Constat | Variante la plus proche |
|---|---|---|---|
| P1 | plan 4.5, `TRAM` A4 | La seconde galerie part de l'avenue (x 290) en pente de 8,8 %: rail à 1,3 à 2,2 m sous le sol au droit de h-glycines-ne2, à 2,6 à 3,5 m sous h-glycines-ne; avec 4,5 m de gabarit, la voûte crève les deux rez-de-chaussée | h-glycines-ne2 devient la « Maison du Tunnel » (le tram traverse son rez-de-chaussée), la pension est posée sur un soubassement de 2 m; aucune emprise ne bouge. L'autre voie est de reprendre le tracé en pente plus tardive |
| P2 | plan 4.5, `TRAM` A3 | Même défaut à la montée: sous l'herboristerie, le rail est entre + 25,3 et + 27,0 pour un sol à + 30 | Tranchée de 22 m (x 324 à 346), bouche sous une butte de 2,5 m qui ferme le trottoir nord de x 346 à 357, herboristerie sur un perron de 1,6 m. Autre voie: reculer l'herboristerie de 8 m vers l'est (hors du tracé) |
| P3 | plan 4.2, graphe à pied | La rampe du pont du Port monte de 0 à 5,6 m entre y 360 et y 290 au milieu de la rue du Port: elle coupe la rue des Marchandises (rail à 2,6 à 3,4 m) | Une arche basse de 2,4 m pour les piétons, dans la moitié nord de la rue; les charrettes font le tour |
| P4 | plan 4.3, rue des Merciers | La Ceinture passe à 1,1 m de la façade du Bazar | Côté est de la rue: des glaces sans porte; le trottoir est à l'ouest |
| P5 | plan 4.3 et 8 bis, section 4.3 | Porte cochère des Puces sur la rue des Puces (4.3) ou des Abattoirs (repère) | Les deux: l'entrée du public sur la rue des Abattoirs, le porche des voitures sur la rue des Puces |
| P6 | plan 8 bis, `a-belair` | « 6 niveaux » en face ouest, mais les corps dessinés en ont 5 | Garder 5, ou porter le corps ouest à 6 à la construction |
| P7 | plan 4, terrain | Entre la Mirande et les Arcades (x 276 à 290, y 150 à 250), rien n'est défini, alors que le tram y sort de terre | Talus boisé de la colline, décor hors jeu |
| P8 | plan 4.2, pont tournant | Canal de 18 m, tablier de 10 m sur pivot central: ouvert, il laisse 4 m de chaque côté, une péniche de 5 m ne passe pas | Pivot sur la rive sud (350; 451), volée de 22 m rangée le long du quai des Tanneurs (x 351 à 373): 15 m d'eau libres |
| P9 | plan 4.2, écluse | Sas de 20 m pour des péniches de 26 | Sas de 28 m (x 452 à 480), bajoyers de 4 m, deux jeux de portes; bief aval 2 m plus bas |
| A1 | HF/06, `trois-poses` | « L'un du toit plat des Halles, l'autre du banc »: 150 m et trois rangs d'immeubles entre les Halles et le square, rien ne se voit | Le toit plat de la remise des jardiniers, basse (3 m), au coin sud-est du square, à 25 m de la statue; au game designer de trancher |
| A2 | HF/04 et 06, `philibert-avoue` | Philibert change la pose « pour la dernière rame », mais le tram ne passe pas au square | La Gantière au bord nord du square, dans l'axe de la rue Basse: Jo la voit 135 m plus loin en traversant la rue, juste avant le tunnel |
| A3 | HF/03, section 3 et HF/06 | Après la pose de 0 h 30, on rejoint la banquette du cabaret vers 1 h 30 (188 m); il ferme à 1 h | Zita laisse la porte de la cave ouverte et la lampe de la venelle allumée |
| Q1 | HF/03, 2.2 | La table donne l'esplanade à 72 m de l'arrêt, le plan à 85 m | Reporter 85 m |
| Q2 | HF/06, `l-aube` | L'aube se joue de 4 h 30 à 6 h, la première Ceinture n'est au Port qu'à 6 h 10 | On vient par le halage (1 h 31 de jeu, partir vers 3 h) ou l'on dort aux Quais: aucun lieu de sommeil n'y est prévu |
| H1 | HF/03, 2.4 | « Tour à 60 m au-dessus de l'arrêt » et 187 m de lacets: une pente de 32 %, un escalier continu | 15 m de colline et 45 m d'antenne: 60 m en tout, lacets à 12 % |
| H2 | plan 6, HF/03, HF/08 | Le chemin du belvédère est dessiné sur 102 m et compté 77: le belvédère est à 143 m de l'arrêt (46 min de jeu), pas à 116 ou 120 | Reporter 143 m |
| H3 | HF/03, 2.4 | Édith est « à deux maisons » d'Édouard: au plan, une maison les sépare (n° 7 et n° 11) | Rien à changer si l'on compte les portes |
| H4 | HF/06, `edith` | Clovis, descendu à 8 h 30, est chez Édith « vers 8 h 30 »: il y a 34 minutes de marche | Écrire « vers 9 h »; la Ceinture de 8 h 42 qu'il reprend (HF/04) devient celle de 9 h 42 ou d'après |
| H5 | HF/08, toast de minuit | La rame de 23 h 30 arrive trop tard (belvédère à 0 h 16) | Prendre la Ceinture de 22 h 00 à la Gare |

## 8. Relecture croisée

Deux membres qui n'ont pas dessiné ces plans: un level-designer (cohérence, distances, raisons d'être, vides), un directeur artistique (ressenti de métropole).

| Constats | Traitement |
|---|---|
| Pont tournant et écluse impraticables (4 bloquants) | repris: pivot, volée, arc vidé, sas, portes (P8, P9) |
| Lampions dans le gabarit du tram | retirés; le contrôle du gabarit les compte désormais |
| Tunnels des Hauteurs qui crèvent deux maisons | cotés, soubassements écrits, bouche, grille et devanture alignées; **le tracé reste à trancher** (P1, P2) |
| Poste haut des trois poses, Gantière hors de l'axe | remise basse posée; statue avancée à y 144,8: l'axe depuis le tunnel est libre |
| Escaliers, scène du théâtre, mât d'antenne, coins de pêche bouchés, heures du cabaret et des Bains, trajet au travers de la fontaine et du manège, grille de la rampe | corrigés |
| Relief du parc sans cotes | une cote par croisée d'allées (`COTES`), pentes contrôlées à 13 %, marches déclarées |
| Mesure flatteuse | points de chute sortis du compte; part des centres qui tiennent affichée sur la planche d'ensemble |
| Foire permanente, 83 guirlandes, 190 figures bavardes: kermesse et village | loterie, diseuse, canards, poneys, balançoires et stands le dimanche seulement; guirlandes réservées au passage, à l'esplanade, à la guinguette et au Bal; les figures de la seconde passe deviennent des passants muets instanciés |
| Pas de trafic, façade noble de Galtier jamais vue, pas de repère vertical aux Quais | trajets de fiacres, vélos, haquets et péniche; grande entrée et marquise rue Neuve, vue V4; cheminée de la tannerie |
| Vues sans façade de face | mètres de façade comptés par vue; V2 et V4 des Arcades, V2 des Quais recadrées |
| Les Arcades n'ont d'arcades que rue Basse; façades vues sans store ni balcon | règle écrite (`arcades.md`, section 3), demande au moteur (section 5) |
| De la Corniche, la caméra ne montre pas la ville | demande au moteur: zone où la caméra se tourne vers le sud |
| Objets sans nom sur les planches, couleurs de trajets confondues avec le tram | codes numérotés et liste sous chaque planche, couleurs changées |

**Gardé malgré l'avis**: la densité de la seconde passe (le directeur artistique en retirerait la moitié) et l'esplanade sans grand vide de sable, parce que le client demande l'inverse; les 60 objets de la rue Basse, à poser en dernier et à couper si l'effacement des immeubles ne les montre pas.

**Reste ouvert**: plus de trois éléments animés dans environ 4 % des cadres des Hauteurs (papillons, animaux); beaucoup de bancs et d'objets identiques d'un quartier à l'autre: une essence d'arbre et un banc par quartier (platane, orme, marronnier) les distingueraient, trois modèles de plus; courbes du tram encore à angle droit dans les données du plan d'ensemble.

## 9. Non vérifié

- Aucun rendu en 3D: la visibilité vient du calcul de masque du plan (volumes simples), pas de l'Atelier.
- Le poids des modèles neufs est estimé d'après les modèles existants; celui des tuiles d'après la Gare.
- La foule est comptée d'après des courbes horaires écrites ici, sur le modèle de `foule.json`; elles n'ont pas été simulées.
- Les textes des poses (noms de péniches, enseignes, répliques) sont des intentions, à relire par le game designer.
