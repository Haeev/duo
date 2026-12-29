# La ferme d'Aubrune remplie: des vaches au pré, du miel au rucher

Proposition du 29 décembre 2026, à montrer au client. **Rien n'est posé dans le jeu.** Réponse du client (question 65): « Garder l'étendue et la remplir: vaches au pré et miel au rucher ». Aucune haie ni aucun talus n'avance; la limite de la ferme ne bouge pas.

## Avis du manager, en attente du client

Rien ne se construit avant la réponse du client.

- **La version:** la pleine.
- **L'allègement des données d'Aubrune:** dépend du client, à qui la question du plafond est posée.
- **« Mener les bêtes » à deux:** après, si le lieu plaît.
- **L'hiver:** les bêtes sortent aussi.
- **Les vaches:** le mouvement de la tête et de la queue est livré avec le troupeau. Avant lui, une vache d'essai regardée à la caméra du jeu.

Le dessin: `plan.png` (source `plan.svg`). À lire avec `gameplay.md` (ce qu'on y fait) et `couts.md` (les modèles et les octets).

## En bref

- **Deux versions.** La pleine: 82 éléments, dont 4 vaches (posées deux fois: au pré le jour, à l'étable le soir), 4 génisses, 6 ruches et une étable. La petite, qui tient dans 3 000 octets: 15 éléments, dont 6 vaches au piquet et 3 ruches.
- **Les vides.** Aujourd'hui 94,8 % des écrans d'hiver n'ont rien à faire. Avec la petite version: 79,4 %. Avec la pleine: 41,3 %.
- **La petite version ne remplit pas la ferme.** Elle amène les vaches et le miel, et laisse encore un vide de 3 082 m². Seule la pleine répond à « grandes mais pas vides ».

## L'existant, regardé avant de dessiner

Vrai rendu du jeu, le 29 décembre, midi, printemps (images de travail, non versionnées):

| Vue de l'Atelier | Ce qu'on y voit |
|---|---|
| dessus, 210 m de large, centrée en (232 ; 172) | un grand pré uni, un labour, 22 arbres semés; tout le mobilier est autour du logis |
| planche de la cour, (200 ; 165), rayon 14 m | grange et logis bien placés; un carré d'herbe libre au sud de la grange |
| jeu, pré aux foins (156 ; 167) | de l'herbe, un bout de chemin, deux fleurs |
| jeu, pré bas (292 ; 171), et sud-est (300 ; 195) | de l'herbe et rien d'autre |
| jeu, labour (238 ; 176) | des rangs à perte de vue, aucun geste |
| jeu, rucher (266 ; 168) | le repère s'appelle « les ruches »: il n'y en a pas |
| jeu, Gros Noyer (161 ; 188), chemin (280 ; 157), grange (188 ; 172) | l'arbre effacé sur l'herbe; un chemin sans étape; le toit de la grange |

## Les lieux, et pourquoi là

1. **Le pré des laitières (ouest, 31 m sur 60).** Le plus près de l'étable: une laitière fait le trajet deux fois par jour. Il est déjà fermé sur trois côtés (haie, rivière, haie). Il ne manque que l'est: 11 pans de clôture et une barrière. Le Gros Noyer sert de poteau.
2. **La pompe et l'auge.** L'eau arrive par la nappe, à 8 m de la rivière. L'auge est sous le bec: on pompe, elles boivent.
3. **La barrière.** En face du chemin qui vient de l'étable, à 45 m. Dessinée ouverte, rabattue contre la clôture: le jeu ne sait pas encore l'ouvrir et la fermer (`gameplay.md`).
4. **L'étable ouverte.** Un appentis de 7 m sur 4 contre le pignon sud de la grange: abrité du nord, au soleil, le foin derrière le mur, le logis à 25 m, la pompe de la ferme à 16 m pour rincer les seaux.
5. **Le pré aux foins.** Entre le chemin et la grange, hors de la clôture: les bêtes ne mangent pas le foin de l'hiver. Léon y saute déjà le matin.
6. **Le Gros Noyer.** Une balançoire du côté du chemin, un banc du côté des bêtes. Elle pend à la branche de l'est d'un vrai noyer, ou à son portique de bois si le modèle du noyer ne tient pas dans le budget (`couts.md`).
7. **La croix de chemin.** Au bout de la vieille route, avec le banc de Martial en face. Elle manquait déjà (constat C34).
8. **La cour.** Deux bancs et un tabouret de traite, rien de plus: elle est déjà meublée.
9. **Les champs.** Douze touffes dans les rangs, à biner; l'épouvantail au centre; la charrue posée au bout des sillons, là où on dételle.
10. **La rive.** Trois bancs face à l'eau et deux meules de regain: le chemin des Champs fait 120 m, il lui faut des étapes.
11. **Le rucher.** Deux bancs de trois ruches, ouverts au sud-est (soleil du matin). Le vent d'ouest est coupé par la cabane et trois buissons. À 15 m du chemin: on les voit sans se faire piquer. À côté: le pré bas en fleurs et la tournière aux coquelicots.
12. **Le pré bas.** Quatre génisses au piquet. On ne les trait pas, donc elles peuvent être loin de l'étable. Le piquet évite 105 m de clôture. Le reste est fauché: quatre meules.

## Qui s'en occupe, et quand

| Heure | Qui | Quoi | Ce que l'horaire du jeu dit aujourd'hui |
|---|---|---|---|
| 7 h à 8 h | Paulin et Margot | traite du matin à l'étable | Paulin est aux champs et Margot à son étal dès 7 h: une ligne à ajouter à chacun |
| 8 h | Paulin | mène les vaches au pré | à ajouter |
| 7 h à 14 h | Léon | garde les vaches depuis le pré aux foins | inchangé: il est déjà en (164 ; 160), à 13 m d'elles |
| 9 h à 18 h | Paulin | aux champs | inchangé |
| 13 h 30 à 16 h 30 | Martial | assis à la croix | déjà écrit; le banc lui manquait |
| 18 h 30 | Paulin | rentre les vaches; les génisses dorment dans la grange | à ajouter |
| 19 h à 20 h | Paulin et Margot | traite du soir | à ajouter |
| un samedi sur deux, printemps et été | Margot | visite les ruches, avec l'enfumoir | à ajouter |
| 20 h | tous | souper au logis | inchangé |

Dans la petite version, aucun horaire ne change: Paulin est aux champs, Léon près des vaches. La nuit, les bêtes sont dans la grange, portes fermées: on ne les voit pas. L'hiver, elles sortent aussi (climat doux); les garder à l'étable viderait le pré trois mois.

## Les vides, avant et après

**Rien à faire.** Méthode de l'essai QC01 (`tests/friche-du-tunnel.test.ts`): à chaque case où l'on marche, un cadre de 14 m sur 10,28 m, tourné de 45 degrés. Il est vide s'il ne contient aucun objet avec un geste possible en cette saison, à midi. Quarts coupés en x 214 et y 172. Les habitants, l'étal de Margot, la pêche et les insectes ne comptent pas.

| Cadres sans rien à faire (avant / petite / pleine) | Printemps | Été | Automne | Hiver |
|---|---|---|---|---|
| Nord-ouest | 95,8 / 76,5 / 47,1 % | 95,8 / 76,5 / 47,1 % | 95,8 / 76,5 / 47,1 % | 95,8 / 76,5 / 47,1 % |
| Nord-est | 93,0 / 73,2 / 43,0 % | 93,0 / 73,2 / 43,0 % | 96,2 / 77,5 / 44,7 % | 96,2 / 77,5 / 44,7 % |
| Sud-ouest | 84,5 / 71,6 / 33,8 % | 84,5 / 71,6 / 33,8 % | 84,5 / 71,6 / 33,8 % | 84,5 / 71,6 / 33,8 % |
| Sud-est | 100,0 / 85,5 / 35,6 % | 100,0 / 85,5 / 35,6 % | 100,0 / 88,2 / 39,9 % | 100,0 / 88,2 / 39,9 % |
| Toute la ferme | 93,8 / 77,3 / 39,5 % | 93,8 / 77,3 / 39,5 % | 94,8 / 79,4 / 41,3 % | 94,8 / 79,4 / 41,3 % |
| À vol d'oiseau, au plus loin d'une chose à faire | 83,8 / 39,6 / 18,5 m | 83,8 / 39,6 / 18,5 m | 86,2 / 39,6 / 18,5 m | 86,2 / 39,6 / 18,5 m |

La cible de la friche est de 45 % au plus par quart. La pleine la tient dans trois quarts. Le nord-ouest est à 47,1 %: c'est la cour, où sont Margot, son étal et les portes, que la mesure ne compte pas. Écart à accepter, ou un banc de plus à poser.

**Rien à voir ni à faire.** Méthode de `../ajouts-2026-12-28/mesurer_vides.py`: le cadre par défaut du jeu (18 m sur 13,2 m), sans aucun objet, bâtiment, repère ni eau. Même résultat aux quatre saisons.

| Sans rien à voir ni à faire (cadre de 18 m) | Avant | Petite | Pleine |
|---|---|---|---|
| Plus grande surface d'un seul tenant | 8 217 m², vers (239 ; 180) | 3 082 m², vers (248 ; 181) | 120 m², vers (135 ; 198) |
| Total, et part de la ferme | 8 218 m², 66,5 % | 5 466 m², 44,5 % | 781 m², 6,5 % |
| Sol où l'on marche | 12 354 m² | 12 292 m² | 12 090 m² |

**À savoir.** Dans la pleine, 6 piquets et 12 touffes comptent autant qu'une vache. Ce sont de petits gestes: ils ferment les trous, ils ne font pas l'intérêt du lieu.

## Le cadre de la caméra

Six écrans du jeu (18 m sur 13 m) sont posés sur le dessin, en bleu: le pré, l'étable, le labour, le rucher, le pré bas, la rive. Chacun montre quelque chose à faire: de deux à six éléments du plan, un seul à la rive (une meule), où l'eau fait le reste.

## Relecture, élément par élément

La question posée à chacun: bon endroit, bon sens, bonne taille, pourquoi ? Corrigé en relisant:

- la charrette était sur le chemin: elle est passée au sud, sur l'herbe;
- l'étable mordait d'un mètre sur la vieille route: ramenée à 7 m de large;
- les vaches du soir tournaient le dos à la mangeoire;
- les ruches regardaient le nord-est: tournées au sud-est;
- deux bancs et un piquet étaient refusés par l'essai d'accès du jeu: déplacés de quelques mètres.

Contrôle: `controler_ferme.py` (82 éléments, 0 faute: ni eau, ni mur, ni chemin, ni arbre, ni chevauchement non voulu).

| Élément | Place (x ; y) | Sens | Taille (large x profond, haut) | Pourquoi là | Petite |
|---|---|---|---|---|---|
| vache au pré (`vache-1`) | 151 ; 164 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | au milieu du pré, vue du chemin | oui |
| vache au pré (`vache-2`) | 140 ; 160 | tête au sud | 2,5 x 0,8 m, 1,4 m | vers l'eau, au nord du pré | oui |
| vache au pré (`vache-3`) | 137 ; 173 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | contre la haie de l'ouest, à l'abri du vent | oui |
| vache au pré (`vache-4`) | 152 ; 177 | tête au sud | 2,5 x 0,8 m, 1,4 m | au sud du pré, vers le noyer | oui |
| pompe (`pompe-du-pre`) | 155,5 ; 150,5 | sans | 1 x 1 m | l'eau de la nappe, à 8 m de la rivière | oui |
| auge de pierre (`auge-du-pre`) | 154,5 ; 150,5 | sans | 0,96 x 0,81 m, 85 cm | sous le bec de la pompe: on pompe, elles boivent |  |
| banc (`banc-rive-ouest`) | 154 ; 146,5 | nord | 2 m, deux places | face à la rivière, à 4 m de l'eau |  |
| étable ouverte (appentis) (`etable`) | 188,5 ; 174,5 | sud | 7,0 x 4,0 m, 3,0 m | adossée au pignon sud de la grange: à l'abri du nord, près du foin, à 25 m du logis |  |
| vache (`vache-1-soir`) | 186,1 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | sa place sous l'appentis, tête à la mangeoire |  |
| vache (`vache-2-soir`) | 187,7 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | sa place sous l'appentis, tête à la mangeoire |  |
| vache (`vache-3-soir`) | 189,3 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | sa place sous l'appentis, tête à la mangeoire |  |
| vache (`vache-4-soir`) | 190,9 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | sa place sous l'appentis, tête à la mangeoire |  |
| barrière de pré, ouverte (`barriere-du-pre`) | 160,5 ; 169 | sud | 3,6 x 0,3 m, 1,2 m | en face du passage de la grange; ouverte, rabattue contre la clôture |  |
| clôture de pré, 5 m (`cloture-pre-1`) | 161,5 ; 145,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | clôt le pré à l'est, de la rivière à la barrière |  |
| clôture de pré, 5 m (`cloture-pre-2`) | 161,5 ; 150,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | clôt le pré à l'est, de la rivière à la barrière |  |
| clôture de pré, 5 m (`cloture-pre-3`) | 161,5 ; 155,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | clôt le pré à l'est, de la rivière à la barrière |  |
| clôture de pré, 5 m (`cloture-pre-4`) | 161,5 ; 160,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | clôt le pré à l'est, de la rivière à la barrière |  |
| clôture de pré, 5 m (`cloture-pre-5`) | 161,5 ; 165,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | clôt le pré à l'est, de la rivière à la barrière |  |
| clôture de pré, 5 m (`cloture-pre-6`) | 161,5 ; 173,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | de la barrière au Gros Noyer, qui sert de poteau |  |
| clôture de pré, 5 m (`cloture-pre-7`) | 161,5 ; 178,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | de la barrière au Gros Noyer, qui sert de poteau |  |
| clôture de pré, 5 m (`cloture-pre-8`) | 161,5 ; 183,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | de la barrière au Gros Noyer, qui sert de poteau |  |
| clôture de pré, 5 m (`cloture-pre-9`) | 161,5 ; 191 | nord-sud | 5,0 x 0,1 m, 1,1 m | du Gros Noyer à la haie du sud |  |
| clôture de pré, 5 m (`cloture-pre-10`) | 161,5 ; 196 | nord-sud | 5,0 x 0,1 m, 1,1 m | du Gros Noyer à la haie du sud |  |
| clôture de pré, 5 m (`cloture-pre-11`) | 161,5 ; 201 | nord-sud | 5,0 x 0,1 m, 1,1 m | du Gros Noyer à la haie du sud |  |
| balançoire (`balancoire-du-noyer`) | 164,5 ; 187,5 | sud | 1,6 x 0,4 m, 2,4 m | pendue à la branche de l'est, du côté du chemin |  |
| banc (`banc-du-noyer`) | 156 ; 188,5 | ouest | 2 m, deux places | à l'ombre du noyer, face aux bêtes |  |
| meule de foin (`meule-du-noyer`) | 138 ; 186 | sud | 1,9 x 1,8 m, 1,3 m | le foin d'appoint, au fond du pré |  |
| piquet au ruban rouge (`piquet-sud-ouest`) | 147,5 ; 196,5 | sans | 0,3 x 0,1 m, 1,3 m | borne au sud-ouest du pré |  |
| meule de foin (`meule-1`) | 172 ; 163 | sud | 1,9 x 1,8 m, 1,3 m | entre le chemin et la grange: la prochaine à rentrer; celle où saute Léon |  |
| meule de foin (`meule-2`) | 173,5 ; 175 | sud | 1,9 x 1,8 m, 1,3 m | second andain, à 12 m du premier |  |
| charrette à foin (`charrette`) | 175,5 ; 158,5 | sud | 3,6 x 1,8 m, 2,0 m | entre le chemin et la vieille route, brancards vers la grange |  |
| croix de chemin (`croix`) | 186,7 ; 194,5 | ouest | 0,9 x 0,9 m, 1,9 m | là où la vieille route continuait, à 1,7 m de la chaussée |  |
| banc (`banc-de-la-croix`) | 177,5 ; 195,5 | est | 2 m, deux places | face à la croix: la place de Martial | oui |
| piquet au ruban rouge (`piquet-cour`) | 206 ; 176 | sans | 0,3 x 0,1 m, 1,3 m | limite de la cour et du labour |  |
| meule de foin (`meule-du-bout`) | 200 ; 197,5 | sud | 1,9 x 1,8 m, 1,3 m | au sud de la pompe de la ferme, pour les bêtes de passage |  |
| mauvaises herbes dans le rang (`rang-1`) | 219,5 ; 169,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-2`) | 230,5 ; 172,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-3`) | 241,5 ; 168,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-4`) | 253,5 ; 171,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-5`) | 220,5 ; 181,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-6`) | 231,5 ; 184,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-7`) | 243,5 ; 180,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| mauvaises herbes dans le rang (`rang-8`) | 255,5 ; 183,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |
| épouvantail (`epouvantail-champs`) | 237,5 ; 176,5 | sud | 1,7 m | au centre du labour qu'il garde |  |
| charrue (`charrue`) | 228 ; 194 | sud | 2,6 x 0,8 m, 1,0 m | au bout des sillons, sur la tournière du sud |  |
| banc (`banc-des-champs`) | 241 ; 193,5 | nord | 2 m, deux places | sur la tournière, face aux rangs | oui |
| piquet au ruban rouge (`piquet-champ-ouest`) | 214,5 ; 197,5 | sans | 0,3 x 0,1 m, 1,3 m | coin sud-ouest du labour |  |
| meule de foin (`meule-des-champs`) | 256 ; 198 | sud | 1,9 x 1,8 m, 1,3 m | au bout de la tournière du sud |  |
| banc (`banc-rive-1`) | 236 ; 146,5 | nord | 2 m, deux places | au nord du chemin, face à l'eau | oui |
| meule de foin (`meule-rive-1`) | 253 ; 151 | sud | 1,9 x 1,8 m, 1,3 m | le regain de la rive, au bord du chemin |  |
| banc (`banc-rive-2`) | 272 ; 147 | nord | 2 m, deux places | face à l'eau, à 5 m | oui |
| meule de foin (`meule-rive-2`) | 294 ; 151 | sud | 1,9 x 1,8 m, 1,3 m | le regain de la rive |  |
| banc (`banc-passerelle`) | 321 ; 152,5 | nord | 2 m, deux places | à côté de la passerelle, face à l'eau |  |
| banc de trois ruches (`ruches-1`) | 273,5 ; 174,5 | sud-est | 2,6 x 0,6 m, 1,1 m | ouvertes au sud-est, à 15 m du chemin | oui |
| banc de trois ruches (`ruches-2`) | 273,5 ; 179,5 | sud-est | 2,6 x 0,6 m, 1,1 m | le second banc, dans le même alignement |  |
| cabane à outils (`cabane-du-rucher`) | 269,5 ; 170 | sud | 1,5 x 1,2 m, 2 m | au nord-ouest des ruches: elle coupe le vent et garde l'enfumoir |  |
| buisson (`buisson-rucher-1`) | 270,5 ; 174,5 | sans | 1 m | coupe-vent d'ouest, dans le dos des ruches |  |
| buisson (`buisson-rucher-2`) | 270,5 ; 177 | sans | 1 m | coupe-vent d'ouest, dans le dos des ruches |  |
| buisson (`buisson-rucher-3`) | 270,5 ; 179,5 | sans | 1 m | coupe-vent d'ouest, dans le dos des ruches |  |
| génisse au piquet (`genisse-1`) | 298 ; 170 | tête à l'ouest | 2,0 x 0,6 m, 1,2 m | au piquet, au milieu du pré bas | oui |
| génisse au piquet (`genisse-2`) | 313 ; 177 | tête au sud | 2,0 x 0,6 m, 1,2 m | au piquet, à l'est |  |
| génisse au piquet (`genisse-3`) | 298 ; 186 | tête à l'ouest | 2,0 x 0,6 m, 1,2 m | au piquet, au sud | oui |
| génisse au piquet (`genisse-4`) | 325 ; 181 | tête à l'ouest | 2,0 x 0,6 m, 1,2 m | au piquet, vers la haie de l'est |  |
| pompe (`pompe-pre-bas`) | 309,5 ; 161,5 | sans | 1 x 1 m | l'eau près de la rivière, au bord du chemin | oui |
| auge de pierre (`auge-pre-bas`) | 308,5 ; 161,5 | sans | 0,96 x 0,81 m, 85 cm | sous le bec de la pompe |  |
| meule de foin (`meule-pre-bas-1`) | 284 ; 167 | sud | 1,9 x 1,8 m, 1,3 m | premier andain du pré bas |  |
| meule de foin (`meule-pre-bas-2`) | 281 ; 190 | sud | 1,9 x 1,8 m, 1,3 m | au sud du rucher, hors du vol des abeilles |  |
| meule de foin (`meule-pre-bas-3`) | 326 ; 164 | sud | 1,9 x 1,8 m, 1,3 m | au coin nord-est du pré |  |
| meule de foin (`meule-pre-bas-4`) | 309 ; 197 | sud | 1,9 x 1,8 m, 1,3 m | au bas du pré |  |
| banc (`banc-pre-bas`) | 293 ; 198 | nord | 2 m, deux places | dos à la haie du sud: tout le pré devant soi | oui |
| piquet au ruban rouge (`piquet-sud-est`) | 325,5 ; 196,5 | sans | 0,3 x 0,1 m, 1,3 m | la dernière borne de la ferme |  |
| piquet au ruban rouge (`piquet-champ-est`) | 268,5 ; 199,5 | sans | 0,3 x 0,1 m, 1,3 m | entre le labour et le pré bas |  |
| tabouret (`tabouret-de-traite`) | 193,5 ; 177,5 | ouest | 1 place | le siège de la traite, au sec sous le bord du toit, face aux bêtes |  |
| banc (`banc-de-la-grange`) | 189 ; 160,5 | nord | 2 m, deux places | contre le pignon nord de la grange, à l'ombre, face au gué |  |
| mauvaises herbes dans le rang (`rang-9`) | 225,5 ; 165,5 | sans | 50 cm | en tête de rang, près du chemin |  |
| mauvaises herbes dans le rang (`rang-10`) | 236,5 ; 167,5 | sans | 50 cm | en tête de rang, près du chemin |  |
| mauvaises herbes dans le rang (`rang-11`) | 259,5 ; 167,5 | sans | 50 cm | en tête de rang, près du chemin |  |
| banc (`banc-du-rucher`) | 266 ; 162,5 | sud | 2 m, deux places | on voit le rucher sans s'en approcher | oui |
| banc (`banc-du-gue`) | 177 ; 146 | est | 2 m, deux places | au bord de la vieille route, face au gué: on voit qui arrive du bourg |  |
| banc (`banc-de-la-cour`) | 206,5 ; 163 | ouest | 2 m, deux places | au bord est de la cour, face à la grange et à l'étal de Margot |  |
| piquet au ruban rouge (`piquet-ouest`) | 135,5 ; 166,5 | sans | 0,3 x 0,1 m, 1,3 m | borne à l'ouest du pré |  |
| mauvaises herbes dans le rang (`rang-12`) | 225,5 ; 176,5 | sans | 50 cm | dans un rang du labour, là où l'herbe revient |  |

## Refaire

`python3 -I controler_ferme.py`, `mesurer_ferme.py --json`, `peser_ferme.py`, puis `dessiner_ferme.py`. La source est `ferme.json` (les places) et `fiches.json` (les fiches que le jeu recevrait). La pesée travaille sur une copie temporaire.

## Non vérifié

- Le rendu: aucun modèle n'existe. L'effet d'un pré de vaches immobiles à la caméra reste à voir dans l'Atelier.
- Les 22 arbres semés ont été relevés à l'œil sur l'image du dessus (à un mètre près). À la pose, vérifier chaque objet proche d'un arbre.
- Les vaches changent de place à 8 h et à 18 h 30 d'un coup, sans marcher. Un joueur qui les regarde à cette minute le verra.
