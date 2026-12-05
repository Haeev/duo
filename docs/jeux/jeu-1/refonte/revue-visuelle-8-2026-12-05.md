# Revue visuelle d'Aubrune n° 8, 5 décembre 2026 (contre-revue de N18 à N25)

Directeur artistique. Images faites par moi: Atelier `voir` (caméra du jeu 960 x 540 et 1536 x 864, vues libres de près, dessus avec `verrous`, `chemins`, `collisions`), fermé en `--acte 1`, levé en `--acte 4 --verrous tous`; geste « secouer » capturé par moi dans `src/rendu/gestes/demo/` au printemps et à l'automne; passage en gris. Images: `captures/revue-8-2026-12-05/` (numéros entre crochets). Même grille que la revue n° 7. Gravité: A bloquant, B avant la 1.0 d'Aubrune, C plus tard.

## Note

**8,95 sur 10** (revue 7: 8,9). Six constats sur huit sont levés et bien levés. Il reste la porte de V10, qu'on croit toujours pouvoir contourner, et un défaut que la fermeture du saule a fait apparaître: une haie coupe le potager des joueurs en deux.

## N18 à N25, un par un

- **N18 gué V3, levé** [01]. Un seul gué, une nappe d'eau claire et peu profonde, des pierres plates irrégulières séparées par l'eau, et une brèche de trois rangs nette à la caméra du jeu. Une fois levé, les pierres remises ont la même teinte que les autres et ne font plus rustines. Le gué se lit encore en gris [08]. C: le champ de pierres est plus large qu'une file (5 m); on pourra l'alléger d'un tiers plus tard.
- **N19 portillon de la berge V4, levé** [02]. Le portillon de 3 m tient entre un pilier contre l'angle du moulin et un pilier au muret qui rejoint la haie, sans rien traverser. Le muret bute proprement contre la haie, le pilier contre l'angle du moulin, sans mordre ses fenêtres. Une fois levé, le vantail se range contre le mur du moulin, côté cour, et le passage est net.
- **N20 grille V8, levé en partie** [03]. La grille est centrée sur son emprise. Elle barre la voie du poteau de la haie au pignon du poste, et le vantail nord se range sur la bande d'herbe, hors du ballast. Le poteau sud, ancré au mur du poste, passe pour un gond scellé (juste). Reste C: une fois ouvert, le vantail sud se plaque entre la clôture et le mur et masque le bas de la fenêtre grillagée. Correction: décaler son gond de 1 m vers l'est (vantail nord élargi d'autant), pour que le vantail ouvert s'arrête avant la fenêtre.
- **N21 porte de l'escalier V10, encore vrai en partie (B)** [04]. L'édicule de pierre couvert est beau et se lit comme un ouvrage. Mais il reste posé seul au bout du gravier: au sud s'étendent du gravier clair et de l'herbe ouverte sous une masse de collision invisible, et au nord une encoche de collision de 0,8 m relie l'édicule aux arbres. À l'œil, on en fait toujours le tour. Ouvert, la baie ne montre que du noir: rien ne dit « escalier ». Correction: deux murets du même appareil, de 1 m de haut, du pignon nord jusqu'aux arbres (y 27,6) et du pignon sud jusqu'au bout de la masse sud (y 35, au pied du talus), et deux ou trois marches qui descendent, visibles dans la baie ouverte.
- **N22 raidillon V6, levé** [05][08]. L'emprise est calée sur le sentier, entre les deux bouts de haie. La ravine est sombre et creusée, et en gris elle reste lisible (valeur 0,38 contre 0,62 pour le sentier). Une fois levé, les trois rondins clairs se lisent comme des marches. C: les bords de la ravine sont droits comme une tranchée faite à la bêche; deux encoches et quelques cailloux sur les lèvres la rendraient naturelle.
- **N23 feuilles du geste « secouer », levé** [07]. Au printemps, les feuilles tombent vertes du pommier vert. À l'automne, les feuilles rousses tombent d'un pommier roux. La couleur suit l'arbre: c'est juste.
- **N24 vantaux du portail de la cour V4, levé** [02, dernière vue]: les deux vantaux s'ouvrent du même côté, vers le chemin. Le portillon n'a qu'un vantail.
- **N25 couronne du saule V1, levé en partie (C)** [06]. Le vert est tendre et ne se lit plus comme un rocher. Mais la couronne reste une boule de 1,5 m, petite pour un saule dont le tronc fait 5 m, et sans masses tombantes. Une couronne de 3 à 4 m, étalée au sol en longues masses retombantes, est à prévoir.

## Défaut nouveau

- **N26 haie de fermeture du saule à travers le potager des joueurs (B, A si la quête des 24 cases bute)** [06]. Pour qu'on ne contourne pas le saule par le jardin, une haie de 1 m d'épaisseur part de la couronne (x 173,5) et monte jusqu'à la façade sud de la maison du garde, contre la fenêtre du milieu et sa jardinière (173,5; 119,5). Elle coupe en deux le potager de 6 x 4 cases (x 171 à 177), qui doit grandir jusqu'à 24 cases. Les planches de bordure en x 171 encadrent une bande de 2,5 m isolée à l'ouest, et une colonne de cases se retrouve sous la haie. La haie reste là une fois le saule levé. Elle croise aussi en T la haie de la berge, et la couronne du saule repose sur ce carrefour. Correction: faire passer la fermeture par le bord ouest du potager (x 170,5, le long des bordures), en clôture basse de jardin, de la haie de la berge jusqu'au pignon, hors de toute fenêtre. Décaler V1 de 3 m vers l'ouest pour que sa couronne vienne contre cette clôture, puis retirer la haie de x 173,5. À trancher avec le level designer. Le QA doit vérifier que les 24 cases restent bêchables.

## Notes

| Zone | Revue 7 | Revue 8 | Ce qui tire vers le bas |
|---|---|---|---|
| Halte, quai, place | 9 | 9 | |
| Grand-Route | 8,75 | 9 | vantail sud de V8 devant la fenêtre (C) |
| Moulin et bief | 8,75 | 9 | |
| Berge, rivière, gué | 8 | 8,75 | couronne du saule (C) |
| Étang et côte | 8,75 | 9 | |
| Maison du garde | 8 | 7,75 | haie dans le potager (N26) |
| Tunnel, escalier | (non noté) | 8,5 | édicule contournable à l'œil (N21) |
| Intérieurs, lumière | 7,8 et 9 | 7,8 et 9 | trémie (N6); geste juste |
| **Ensemble** | **8,9** | **8,95** | |

## Ce qui manque pour 9,0

1. N21: murets de l'édicule de V10 jusqu'aux masses de collision, et marches visibles dans la baie ouverte. 2. N26: fermeture du saule sortie du potager, potager de 24 cases d'un seul tenant. Les C (N20 vantail sud, N22 lèvres, N25 couronne, N6, N11, N15, N16, N17) ne bloquent pas 9,0.

Non vérifié: rendu sur l'UHD du PC; obstacles de nuit et sous la pluie; bêchabilité réelle des 24 cases (QA); les deux joueurs avec leurs signes.

## Contre-revue du 5 décembre (N21, N26)

Mes images (Atelier `voir`: caméra du jeu 1536 x 864, vues libres de près, dessus avec `collisions`, passage en gris), fermé en `--acte 1` et levé en `--acte 4 --verrous tous`: `contre-1.webp` (N26), `contre-2.webp` (N21).

- **N26, levé.** Le potager de 6 x 4 cases est d'un seul tenant dans sa bordure, la fenêtre du milieu et sa jardinière sont dégagées. Le saule en x 167,5 barre le chemin de la berge, souche côté rivière, couronne affaissée contre le bout de haie: on lit un arbre tombé dans la haie. Rien ne flotte ni ne se traverse. Levé, il reste des billes et une touffe de couronne contre la haie; l'étendoir (acte 3) tient sur la pelouse à 3 m, le poulailler n'est pas touché. En gris, tronc sombre et couronne claire se détachent du chemin.
- **N21, levé en partie (B).** Le muret sud court du pignon au pied du talus, se lit à la caméra du jeu et en gris (chaperon clair); le muret nord ferme le pignon contre les arbres (caché par l'édicule à la caméra du jeu, mais les arbres suffisent). On ne croit plus contourner. Les trois marches se voient dans la baie ouverte, et le pictogramme d'escalier au linteau dit la fonction. Échelle juste (muret de 1 m contre l'édicule). Reste: la pelouse au sud-est (x 357 à 360, y 32 à 35), vue en arrivant par l'est, est une pelouse ouverte que la masse de collision ferme sans rien montrer.
- **N27 masse invisible sur la pelouse sud-est de V10 (B).** Correction: réduire la masse sud à l'emprise du muret (x 356,25 à 356,75, y 32 à 35); la pelouse devient un recoin praticable, fermé par le muret à l'ouest et le talus au sud. Si le level designer doit la garder fermée, la fermer à l'œil (buissons du talus le long de x 360 et y 32).
- **N28 coude de la haie de la berge (C).** Le bout de haie contre le saule (x 165,2 à 166,8, y 125,2 à 125,8) est décalé de 0,5 m au nord de la haie principale (fin en x 164,8, y 126,1 à 126,85), avec un jour de 0,4 m: vu de dessus, deux haies, pas une. Correction: un massif de raccord de 0,5 x 1 m en x 165, y 125,5 à 126,5, pour un coude franc.
- **N29 restes du saule et du muret (C).** Levé, les billes sont posées au milieu du chemin (y 128 à 129,5): les rouler sur l'accotement sud, contre la souche. Le premier module du muret sud est plus bas que les deux autres (redan sans pente): même hauteur pour les trois. Marches de la baie: nez de marche plus clair pour qu'elles se lisent à la caméra du jeu.
- **Notes.** Maison du garde 7,75 vers 8,75 (N28, N29). Tunnel, escalier 8,5 vers 8,75 (N27). **Ensemble 8,97**: 9,0 dès que N27 est levé, les C ne le bloquent pas.

Non vérifié: collision réelle du coude de haie (jour de 0,4 m, à faire tester par le QA); rendu sur l'UHD du PC.
