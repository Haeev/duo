# Budget des tuiles d'Aubrune (2026-12-05)

Relevé complet des 96 tuiles de 32 m d'Aubrune, avant et après allègement. Budget déclaré par tuile (technique 3.10, `TILE_SETTINGS.budget`): 50 000 triangles, 12 appels de dessin par passe.

## Mesure

- Les tuiles sont construites dans Node comme le moteur les monte (vraie carte, vrais modèles de végétation et de bâtiments, emprises des meubles): `tests/rendu/tuiles-aubrune.ts`, 3 s pour les 96.
- « Dessinés »: triangles et appels de la passe principale (`TileView.triangles`, `calls`). « Ombre »: maillages qui ne portent qu'une ombre et ne se dessinent jamais à l'écran (`shadowTriangles`, `shadowCalls`). Avant ce lot, les deux étaient additionnés dans `triangles` et `calls`.
- Ce sont des triangles construits par tuile, pas ce qu'une image dessine: la vue n'en montre qu'une partie.

## Résultats

| Mesure (96 tuiles)                         | Avant                  | Après                  |
| ------------------------------------------ | ---------------------- | ---------------------- |
| Pire tuile, triangles dessinés             | 90 495 (tuile 60)      | 64 312 (tuile 37)      |
| Pire tuile, dessinés et ombre additionnés  | 127 467 (tuile 60)     | 100 645 (tuile 60)     |
| Médiane, triangles dessinés                | 38 671                 | 33 711                 |
| Total, triangles dessinés                  | 3 920 990              | 3 146 128              |
| Total, triangles d'ombre seule             | 1 112 956              | 1 139 364              |
| Tuiles au-dessus de 50 000 triangles       | 32                     | 21                     |
| Pire tuile, appels dessinés                | 63                     | 12                     |
| Médiane, appels dessinés                   | 33                     | 4                      |
| Pire tuile, appels d'ombre seule           | 28                     | 1                      |
| Pire tuile, maillages                      | 86                     | 12                     |
| Tuiles au-dessus de 12 appels              | 69                     | 0                      |

Pires tuiles (triangles dessinés, avant puis après; appels dessinés entre parenthèses):

| Tuile | Où                              | Avant         | Après        |
| ----- | ------------------------------- | ------------- | ------------ |
| 60    | bois hors jeu, sud-ouest        | 90 495 (62)   | 63 673 (5)   |
| 37    | bois de la voie du poste        | 79 992 (56)   | 64 312 (7)   |
| 25    | bois hors jeu, ouest            | 78 709 (63)   | 59 241 (6)   |
| 61    | bois hors jeu, sud-ouest        | 77 422 (53)   | 53 051 (4)   |
| 24    | bois hors jeu, ouest            | 77 068 (53)   | 54 630 (4)   |
| 11    | bois hors jeu, nord-est         | 75 345 (56)   | 59 524 (5)   |

## Ce qui a changé

1. **Végétation regroupée par tuile** (`semis.batch`, `reglages-recoltes.ts`): tout ce qui se montre en un `BatchedMesh` (un appel; chaque arbre hors du champ est écarté, les autres triés d'avant en arrière, ce qui épargne des pixels), toutes les ombres en un autre, jamais dessiné. Avant: un maillage instancié par modèle et par morceau de 8 m (jusqu'à 56 par tuile, plus 19 pour les ombres). Les programmes encrés (volume, aplat, profondeur) lisent la pose de chaque exemplaire; chaque houppier reste effaçable devant le joueur.
2. **Faces que la caméra du jeu ne voit jamais** (`semis.minPitchDeg`, 24 degrés): la caméra ne descend pas sous 28 degrés; une face dont la normale plonge de plus de 66 degrés sous l'horizon ne lui fait jamais face, quel que soit le cap. Un tiers des faces d'un arbre allégé, un cinquième d'un arbre entier. Les ombres gardent les modèles entiers. L'Atelier garde toutes les faces (`allFaces`), pour ses vues basses.
3. **Sol en relief d'un seul morceau par tuile** (`mesh.chunk` de 16 à 32 m, `reglages-relief.ts`): trois appels de moins par tuile du bourg (tuile 43: 15 appels avant, 12 après), pour quelques milliers de triangles qui ne sont plus écartés hors du champ.

## Ce qui n'a pas été retenu

- **`semis.light.beyond` de 3 à 2 ou 1** (arbres allégés plus près des sentiers): pire tuile 61 555 (2) ou 58 291 (1), mais l'arbre allégé se voit à deux cases d'un sentier (bouleau de la voie du poste, capture `voie-poste-beyond-2-refuse.webp`). Gardé à 3.
- **Faces enfouies d'une touffe dans une autre**: aucune trouvée sur les arbres allégés (les modèles sont déjà propres).

## Écart restant

Le budget d'appels est tenu partout. Le budget de triangles ne l'est pas: 21 tuiles de bois dépassent 50 000, la pire de 29 % (64 312). Dans les tuiles du bois hors jeu, 160 à 170 arbres, tous déjà allégés (environ 300 triangles chacun après retrait des faces cachées), font à eux seuls 48 000 triangles. Aller plus bas change l'image:

- densité du bois hors jeu (`trees.near` de `hors-jeu`, 0,16): essayée à 0,11 (non retenue), pire tuile 50 608 et 2 tuiles au-dessus du budget (la 43, au bourg: sol en relief et cinq bâtiments; la 37, à 50 373). Le bois se clairsème au bord de la carte, et c'est un choix de direction artistique;
- une troisième forme d'arbre plus légère au fond du bois (environ 200 triangles): la caméra est orthographique, un arbre du fond est aussi grand à l'écran qu'un arbre proche, ses festons se verraient.

Le test (`tests/rendu/budget-tuiles.test.ts`) tient les 12 appels et borne les triangles à la valeur mesurée (64 312), sans relever le budget déclaré.

## Captures

Dossier `captures/budget-tuiles-2026-12-05/` (captures « après » prises avec les faces retirées, comme en jeu): caméra du jeu à sa largeur la plus grande (28 m), 1536 x 864, midi, quatre endroits (sentier de la Côte, boucle de la Côte, voie du poste, place), avant et après, chacune avec un détail agrandi deux fois. Les silhouettes des arbres, leurs ombres et le sol sont les mêmes. Les petits écarts (épaisseur des traits, hachures, balancement) se retrouvent entre deux captures du même code (`bruit-entre-deux-captures-identiques.webp`): l'Atelier ne fige ni le vent ni l'échelle adaptative. `vue-basse-8-degres-faces-retirees-ou-non.webp`: même à 8 degrés de plongée, bien sous la caméra du jeu, les arbres sans leurs faces cachées (à gauche) ne se distinguent pas des arbres entiers (à droite).
