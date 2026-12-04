# Revue visuelle d'Aubrune n° 2, 4 décembre 2026 (après les corrections du jour)

Directeur artistique. Rendu réel du jeu par l'Atelier (`pnpm atelier voir|planche`), acte 4, jour 1 de printemps, temps clair; caméra du jeu (18 m), vues libres de près (9 à 10 m), plan de dessus, 28 m pour la forge; 12 h, 18 h et 20 h 30; mêmes cibles que la revue n° 1 (`revue-visuelle-2026-12-04.md`). Images: `captures/revue-visuelle-2-2026-12-04/` (numéros entre crochets). Contrôles: niveaux de gris [44], deutéranopie et protanopie [45].

## Les 13 défauts de la revue n° 1

| # | Défaut | État | Preuve | Reste à faire |
|---|---|---|---|---|
| 1 | Ombres fantômes des intérieurs le soir | corrigé | [34][38][39] | |
| 2 | Jardins de la Rive nus | corrigé | [01][02] | portillons (voir N16) |
| 3 | Gué en plancher, buissons, pavés qui débordent | corrigé | [03][04][05] | dalles trop régulières (N17) |
| 4 | Berges en escalier (étang, bief, rivière) | corrigé | [06][09] | le chemin au sud du moulin est toujours en marches (N4) |
| 5 | Place: trois pavages, vide, fleurs géantes | partiel | [16][17][18] | tilleul, pompe, banc et réverbère au niveau; le pavage reste un damier à deux échelles (N1) |
| 6 | Hachures sur le bâtiment fondu | corrigé | [12] | |
| 7 | Embranchement de la remise en X | non | [19][21][22] | voir N3 |
| 8 | Foyer de la forge en aplat, sans lueur | corrigé en partie | [13][14][15] | la flaque chaude est là à 18 h; la porte reste un dégradé orange sans profondeur (N6) |
| 9 | Moulin et forge illisibles (arbre de roue, trémie, hotte, soufflet) | non | [32][33][40][41] | voir N5 |
| 10 | Jardin des cheminots épars, poteau fantôme | corrigé | [24] | |
| 11 | Pièces creuses | partiel | [33][39][42] | pension et étage du moulin garnis; l'étage de la maison du garde reste vide, même pièces restaurées (N9) |
| 12 | Porte d'entrée lue comme une caisse | corrigé | [41][38] | |
| 13 | Intérieurs sur fond noir | partiel | [38][41] | soubassement en pierre posé; le fond reste un dégradé brun-noir, sans sol du dehors |

## Défauts restants et nouveaux, par gêne pour le joueur

Gravité: A saute aux yeux en jouant, B se voit en s'arrêtant, C de près. Métier: pose (Atelier, level-designer), modèle (artiste 3D), rendu (tech-artist), plan (terrain, chemins et eaux: level-designer, hors de portée de `enregistrer`).

| N | Où | Ce qu'on voit | Pourquoi c'est faux | Correction | Qui | Gr. |
|---|---|---|---|---|---|---|
| 1 | Place (198-215, 110-125), parvis de l'église (255-265, 79-84) | le pavé alterne par carrés de 4 à 5 m entre deux tailles (environ 9 et 5 rangs par mètre): un damier net, encore plus visible le soir [17][18][25] | un pavage posé à la main n'a qu'un appareil; le damier se lit comme une erreur d'affichage | une seule échelle par sol; si la place doit se distinguer de la rue, un autre appareil (dalles de 50 cm) séparé par une bordure de pierre | rendu | A |
| 2 | Bief du moulin, sortie (147-152, 126-130) | le canal de fuite s'arrête en langue d'eau entre deux pontons, à 3 m de la rivière [10] | l'eau qui a fait tourner la roue doit rejoindre la rivière; un bief en cul-de-sac déborderait | prolonger le canal jusqu'à la rivière, le grand ponton devenant la passerelle au-dessus | plan | A |
| 3 | Embranchement de la remise (208-214, 94-98) | les deux voies se croisent en X, traverses mêlées [19][22] | une voie de garage part par un aiguillage, jamais par un croisement à niveau | modèle d'aiguillage (lames, cœur, contre-rails, traverses longues communes), levier de manœuvre posé au bord | modèle | A |
| 4 | Chemin au sud du moulin (125-145, 132-137); chemin du parvis (262-268, 80-84) | bords du chemin en marches d'escalier de 1 m [09][25] | même faute que les berges: un chemin de terre suit le pas des gens, pas la grille | lisser les bords de chemin comme les berges (courbe par-dessus la grille) | rendu | B |
| 5 | Moulin (intérieur) et forge (intérieur et façade) | moulin: aucun arbre de la roue (mur sud) vers les meules, rien à l'étage au-dessus des meules; forge: foyer sous un tuyau, ni hotte ni soufflet, aucune enclume dans l'atelier (elle est dehors, sous l'appentis) [32][33][40][41][15] | le métier d'un lieu se lit à son outil principal; une forge sans enclume ni soufflet n'est pas une forge | moulin: arbre de roue qui traverse le mur sud jusqu'au rouet, trappe et goulotte à l'étage au-dessus de la trémie; forge: hotte large, soufflet à droite du foyer, enclume sur billot entre foyer et porte, enseigne en fer forgé sur la façade | modèle, puis pose | A |
| 6 | Porte de la forge (266, 106) | un aplat dégradé orange, sans profondeur, même à midi [13][15] | une porte ouverte montre l'intérieur: on doit deviner le foyer | silhouette sombre de l'enclume et du foyer dans l'ouverture (carte peinte ou vrai intérieur derrière), le rougeoiement au fond seulement | rendu | B |
| 7 | Église (nef) | six bancs de jardin à pieds de fonte verts, les mêmes qu'au quai et sur la place; trois tapis tricolores de maison en pointillé dans l'allée [29][30] | des bancs d'église sont en bois, à dossier plein et agenouilloir, alignés serrés; 12 places pour 220 m² font une salle de gare | modèle de banc d'église (2,5 m), huit à dix rangs de part et d'autre de l'allée; un seul chemin de nef rouge uni | modèle, puis pose | B |
| 8 | Clocher (eglise-clocher, corde à 4,8, 2,5) | la corde pend au mur est, à 2 m de la cloche [31] | une corde tire le levier de la cloche: elle tombe à son aplomb | **tranché**: corde à 0,3 m du bâti, côté du levier (`deplacer clocher-corde --a-cote-de clocher-cloche`), modèle de corde qui descend du plafond, plus de crochet au mur | pose, modèle | B |
| 9 | Maison du garde, étage | 70 m² de plancher vide, une trappe au milieu, même pièces restaurées [39] | une pièce vide se lit comme un oubli | si c'est la pièce que les joueurs meublent: deux cartons, un drap sur une malle, une échelle de peintre; sinon la garnir | pose | B |
| 10 | Maison du garde, salle d'eau (2-5, 6-7) | douche à caillebotis ouverte sur la salle commune, sans cloison, ni rideau, ni porte [36][37] | une salle d'eau se ferme; la douche à pommeau étonne aussi dans une maison de garde-barrière de l'époque | cloison avec porte (ou rideau sur tringle); baquet ou tub, cuvette et broc sur une table de toilette plutôt qu'une douche | pose, modèle | B |
| 11 | Pièces du soir (maison, étage du moulin, forge, église à 20 h 30) | lumière égale partout, murs pêche uniformes, aucune flaque sous les lampes [30][34][38][41] | **tranché: oui, trop unies**; dehors, chaque réverbère fait sa flaque, dedans rien: le soir n'est pas lisible | flaque claire au sol sous chaque lampe allumée (décalque, comme dehors), coins 25 % plus sombres; coût par pixel faible pour l'UHD | rendu | B |
| 12 | Pavés de rue (Grand-Route, abords de la halte) | 6 rangs par mètre: à la caméra du jeu, environ 14 pixels par rang sur le PC; en gris, la rue a la même trame que les toits de lauzes [13][44] | le sol, qui ne sert qu'à marcher, porte plus de traits que les façades; il brouille les personnages | **tranché**: 4 rangs par mètre (pavés de 25 cm, environ 21 pixels), joints à mi-encre (plus clairs que les contours des bâtiments) | rendu | B |
| 13 | Gué (180-186, 130-135) | dalles de même taille, même ton, en grille de cinq colonnes aux joints égaux [04] | **tranché: trop régulières**; on lit un dallage noyé, pas des pierres posées dans le courant | tailles de 0,4 à 0,9 m, rangs décalés, deux ou trois manques, ton varié de plus ou moins 8 de L*, liseré d'écume côté amont | rendu (génération des sols) | B |
| 14 | Portillons des jardins de la Rive (257,5 et 261,5, 118-119,5) | portails à deux vantaux pleins, plus sombres et plus massifs que la clôture à lisses [01][02] | **tranché**: garder deux vantaux (allée de 2 m, passage de la brouette), mais un portillon de jardin est à claire-voie, de la hauteur de la clôture | modèle à lattes espacées, même bois et même valeur que la clôture, 1 m de haut; un vantail entrouvert | modèle | C |
| 15 | Logis de la ferme, `tonneaux-ferme` (196,5, 154,5) | un tonneau seul au milieu du chemin, à 3,5 m du mur [28] | son `pourquoi` dit « contre le logis » | le poser contre le pignon ouest, près de la porte de cave | pose | C |
| 16 | Moulin, étage | sol en dalles de pierre [33][34] | un étage porte un plancher | plancher de bois | rendu (sol de l'intérieur) | C |
| 17 | Parvis, `reverbere-parvis` (257,5, 81) | à la caméra du jeu, le réverbère se dessine devant le portail [25] | il masque l'entrée de l'église | 1 m plus à l'ouest (256,5, 81) | pose | C |
| 18 | Étang (236, 40) | grande nappe sans aucun repère, de jour comme le soir [06][07] | rien ne dit si l'eau est profonde ni où l'on pêche | nénuphars en deux taches, roseaux sur la rive nord, une barque ou un piquet d'amarrage | pose | C |
| 19 | Jardin du garde (172-180, 119-124) | grand rectangle de terre nue sans bordure [26] | si c'est la parcelle des joueurs, elle doit le dire | bordure en planches, une bêche plantée, un arrosoir | pose | C |

## Notes

| Zone | Revue 1 | Revue 2 | Ce qui tire vers le bas |
|---|---|---|---|
| Halte et quai | 8 | 8 | aiguillage (N3) |
| Place | 6,5 | 7,5 | damier de pavés (N1) |
| Grand-Route | 7 | 8,5 | porte de la forge (N6), trame des pavés (N12) |
| Moulin et bief | 7 | 7,5 | bief en cul-de-sac (N2), chemin en marches (N4) |
| Berge, rivière, gué | 6,5 | 8 | dalles régulières (N13) |
| Étang | 6 | 8 | nappe vide (N18) |
| Maison du garde | 7,5 | 7,5 | salle d'eau ouverte, étage vide (N9, N10) |
| Carrefour ouest | 6,5 | 8,5 | |
| Intérieurs (atelier de Basile 8, logis 8, pension 8, café 8, maison rdc 7,5, moulin-étage 7, église 6,5, moulin 6,5, forge 6,5, clocher 6,5, maison-étage 4) | 6,7 | 7,1 | outils de métier absents, soir uniforme |
| Lumière | 8 | 8 | intérieurs du soir (N11) |
| **Ensemble** | **7,0** | **7,8** | |

## Ce qui manque pour 9, précisément

1. Une seule échelle de pavé par sol, 4 rangs par mètre, joints à mi-encre (N1, N12): rendu, toute la ville gagne d'un coup.
2. Le métier lisible au premier regard: arbre de roue et goulotte au moulin, hotte, soufflet et enclume à la forge, enseigne et porte qui montre l'intérieur (N5, N6).
3. L'aiguillage de la remise (N3) et le bief rendu à la rivière (N2).
4. Le soir intérieur en flaques sous les lampes (N11).
5. L'église en vraie nef (N7) et la corde sous la cloche (N8).
6. Chemins lissés comme les berges, dalles du gué irrégulières (N4, N13).

Avec 1 à 4, Aubrune passe à 8,5; avec 5 et 6, et les points C, à 9.

Non vérifié: les deux joueurs avec leurs signes distinctifs (les témoins de l'Atelier n'en portent pas), la pulsation et les étincelles du foyer (images fixes), le rendu sur l'UHD du PC, les autres saisons et la pluie.
