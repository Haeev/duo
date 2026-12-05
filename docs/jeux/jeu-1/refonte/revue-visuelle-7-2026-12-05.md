# Revue visuelle d'Aubrune n° 7, 5 décembre 2026 (obstacles d'histoire et corrections de la revue n° 6)

Directeur artistique. Images faites par moi avec l'Atelier (`voir`, caméra du jeu en 960 x 540 et 1536 x 864, plans de dessus avec calques `verrous`, `chemins`, `collisions`, vues libres de près). Obstacles fermés en `--acte 1` (en `--acte 4` l'histoire les a déjà levés), levés en `--acte 4 --verrous tous`. Retours de gestes: page d'essai `src/rendu/gestes/demo/` capturée par moi. Images: `captures/revue-7-2026-12-05/` (numéros entre crochets). Même grille que la revue n° 6. Gravité: A bloquant, B à corriger avant la 1.0 d'Aubrune, C plus tard.

## Note

**8,9 sur 10** (revue 6: 8,9). Les trois gestes demandés pour 9 sont faits et justes à l'image: ardoises visibles [07], baie de la forge qui rougeoie le jour [08], porte du pigeonnier libre [12]. Mais les douze obstacles, gros ajout du lot, apportent cinq défauts B, et les feuilles du geste « secouer » sortent orange. Le gain et la perte s'annulent.

## 1. Les obstacles, un par un [01 fermés][02 levés]

- **V1 saule couché (174; 127)**: se lit comme un arbre tombé en travers du chemin, bien posé. La couronne est une boule gris-vert pâle qui se lit comme un rocher (C). Levé: billes débitées au bord, juste.
- **V2 ronces (163; 97,5)**: rangée de buissons à tiges arquées sur toute la voie, lisible. Levé: voie nette.
- **V2b frênes (51; 97,5)**: trois troncs d'un talus à l'autre, le meilleur des douze. Levé: billes empilées au bord, juste.
- **V3 gué (182,5; 136)** [03]: soupçon confirmé. Le gué est une dalle de 5 x 7 m à joints réguliers qui se lit comme un mur de briques couché, à côté d'une rangée de vraies pierres de gué. Deux gués côte à côte, et le vrai n'est pas celui qu'on croit. Levé, les trois dalles remises sont crème vif et font rustines.
- **V4 portail de la cour (145,5; 110)**: barre bien la ruelle entre la haie et le pilier. Levé, les deux vantaux s'ouvrent en sens contraires (l'un vers la cour, l'autre vers le chemin) (C).
- **V4 portillon de la berge (145; 124,5)** [04]: soupçon confirmé. C'est le même portail de 4 m posé dans un passage de 2,4 m entre le mur du moulin et la haie: le pilier est se dresse dans le pré au-delà de la haie, le vantail traverse la haie. Levé, les vantaux s'ouvrent encore en sens contraires et l'un mord la haie.
- **V5 barrière forestière (182,5; 83)**: barre rouge et blanche, panneau, poteaux: parfaite, et lisible en gris comme en deutéranopie [12]. Levée: barre dressée, juste.
- **V6 raidillon (217,5; 81)** [06]: soupçon confirmé. L'emprise est à 1 m à l'ouest du sentier (moitié sur l'herbe, le trait du chemin passe sur son bord est). Le « raviné » est une butte de terre claire, de la même valeur que le sentier: il disparaît en gris [12] et se lit comme une botte de paille. Levé: trois rondins en marches, lisibles.
- **V7 porte du cimetière (281; 63,5)**: grille entre deux piliers et la haie, juste fermée et ouverte.
- **V8 grille de la Compagnie (296,5; 97,5)** [05]: soupçons confirmés. La grille se tient sur le bord est de son emprise (environ 0,5 m), son poteau sud bute contre le mur du poste. Levée, le vantail nord se range sur les bouts des traverses (il mord la voie), le vantail sud se plaque contre le mur du poste devant la fenêtre grillagée, derrière la clôture qu'il traverse.
- **V9 passerelle (316; 142,8)**: poutres nues et une planche lâche, puis tablier complet. Très lisible.
- **V10 escalier de service (356,5; 30,5)** [06]: un bout de mur avec une porte, seul sur le gravier. L'emprise ferme bien le passage entre deux masses de collision, mais ces masses ne se voient pas: à l'œil on peut contourner la porte. Et rien ne dit « escalier ».
- **V11 portillon du poste (31,2; 104,5)**: barrière basse et portillon entre l'escalier du poste et la haie, juste dans les deux états.

## 2. Ce qui a changé depuis la revue 6

- **Ardoises (N12, levé)** [07]: épicerie (194,5; 122,5) à l'angle sud-est, mercerie (230,5; 111,5) contre la façade ouest, Basile et café: les quatre se voient de loin à la caméra du jeu en 1536 x 864. L'épicerie est à 7 m de sa porte et la mercerie à 4 m, mais chacune est collée à sa maison: on lit « cette boutique demande quelque chose ». Lisible.
- **Forge (N8, levé)** [08]: le fond de la baie montre une gueule de foyer rougeoyante à 12 h et 18 h, la braise à 21 h. La flaque de lueur sur le pavé à midi en plein soleil est un peu forte (C, N17).
- **Pluie** [09]: luminance moyenne à 18 h 29,3 % contre 29,5 % par temps clair, à 22 h 20,8 % contre 21,6 %. Pas trop sombre; les flaques de lumière des fenêtres et du réverbère restent lues la nuit.
- **Neige** [10]: feuillage vert sourd sous des calottes blanches, pas trop vif. Juste.
- **Gestes** [11]: les mottes de « bêcher » (brun sur terre claire) sont justes. Les feuilles de « secouer » sortent orange (#C7812C relevé à l'image) alors que la fiche `shake.json` donne des verts (#6f8f3a, #93a84a, #55762f): la couleur de la fiche n'arrive pas telle quelle dans le rendu encré (B).

## 3. Restes classés C de la revue 6 [12]

N6 trémie: toujours vraie (2,5; 4,5), meules à (3; 4) avec leur propre trémie. N11 coursier: inchangé (aucune modification depuis). N15 « Bûche » à côté du tas: toujours vrai [08]. N16 tomate: non revue (l'Atelier ne plante pas).

## Constats

| N | Où | Gr. | Correction proposée |
|---|---|---|---|
| N18 | V3 gué (182,5; 136) | B | remplacer la dalle continue par une file de 7 à 9 pierres plates séparées par l'eau, dans l'axe du chemin, avec trois trous; retirer la rangée de pierres voisine (ou en faire le gué); pierres remises de la même teinte que les autres, un ton plus clair au plus |
| N19 | V4 portillon de la berge (145; 124,5) | B | modèle de portillon à un vantail de 1,2 m entre le mur du moulin et le bout de la haie, sans traverser la haie; vantail ouvert vers le pré |
| N20 | V8 grille (296,5; 97,5) | B | centrer le modèle sur l'emprise; reculer la grille de 2 m vers l'est (x 298,5) pour quitter le mur du poste; poteaux à 0,6 m au-delà des bouts des traverses; vantaux ouverts vers l'est, rangés le long de la haie et de la clôture, hors du ballast |
| N21 | V10 escalier (356,5; 30,5) | B | faire de la porte la façade d'un petit édicule de pierre (toit, 2 x 2 m) ou la sertir dans un muret qui court jusqu'aux masses de collision des deux côtés; chaîne visible sur la grille |
| N22 | V6 raidillon (217,5; 81) | B | caler l'emprise sur le sentier (x 218,4); remplacer la butte par une ravine creusée plus sombre que le sentier (terre humide, cailloux, racines), lisible en gris |
| N23 | geste « secouer » | B | faire arriver les couleurs de fiche au rendu encré (contrôle: une feuille verte capturée à moins de 10 % de son hexadécimal) |
| N24 | V4 portail de la cour, V4 portillon, levés | C | les deux vantaux d'un même portail s'ouvrent du même côté |
| N25 | V1 couronne du saule | C | feuillage du saule (vert tendre, masses tombantes) au lieu de la boule gris-vert |
| N17 | forge, seuil à midi | C | lueur du seuil réduite de moitié en plein jour |
| N6, N11, N15, N16 | voir revue 6 | C | inchangés |

Aucun A. Rien d'autre ne flotte ni ne traverse sur les vues examinées.

## Notes

| Zone | Revue 6 | Revue 7 | Ce qui tire vers le bas |
|---|---|---|---|
| Halte et quai | 9 | 9 | V2, V2b, V11 justes |
| Place | 9 | 9 | |
| Grand-Route | 8,75 | 8,75 | baie et ardoise gagnées; grille V8 (N20) |
| Moulin et bief | 9 | 8,75 | portillon de la berge (N19) |
| Berge, rivière, gué | 8 | 8 | pigeonnier gagné; gué en briques (N18) |
| Étang et côte | 9 | 8,75 | raidillon (N22) |
| Maison du garde | 8 | 8 | (non revue) |
| Carrefour ouest | 8,5 | 8,75 | ardoise de Basile, barrière V5 |
| Intérieurs | 7,8 | 7,8 | trémie (N6) |
| Lumière | 9 | 9 | pluie et neige justes; feuilles orange (N23) |
| **Ensemble** | **8,9** | **8,9** | |

## Ce qui manque pour 9,0

1. Gué V3 refait en file de pierres (N18). 2. Portillon de la berge à sa taille (N19). 3. Grille V8 centrée, déplacée, vantaux hors voie (N20). 4. Porte V10 sertie dans un édicule ou un muret (N21). 5. Raidillon V6 calé et creusé (N22). 6. Couleurs des retours de gestes fidèles aux fiches (N23).

Non vérifié: tomate en place; rendu sur l'UHD du PC; obstacles de nuit et sous la pluie; les deux joueurs avec leurs signes.
