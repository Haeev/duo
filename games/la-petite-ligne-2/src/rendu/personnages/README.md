# Personnages (lot L6)

ADR 0021. Assemblage d'un personnage à partir de son `Look`: pièces du catalogue fusionnées en un seul maillage skinné sur le squelette commun de 24 os (un appel de dessin par personnage et par passe), couleurs des zones en couleurs de sommets, clips partagés.

## Aperçu de l'éditeur (« Ta photo d'identité »)

`apercu.ts` montre le personnage dans le rendu du jeu: en encre, un `InkKit` à lui (sans outil de mesure), les matériaux de `characterMaterials()`, l'ombre de contact encrée, l'ambiance de midi de la fiche `defaut`, caméra orthographique au lacet de départ du jeu (le soleil tombe comme en jeu) et trait compté sur la hauteur de la fenêtre. Fond uni de photo et cadrage: `PREVIEW_SETTINGS.ink`. Avec `?rendu=aplats`, l'ancien aperçu lisse. À la fermeture tout est libéré, sauf le contexte du canevas de l'éditeur, repris à l'ouverture suivante. Test: `tests/rendu/apercu-encre.test.ts`.

## Silhouette avant la photo

Tant que l'apparence d'un joueur n'est pas révélée (`lookRevealed`, `src/simulation/regles/apparence.ts`), la couche assemble pour lui `silhouetteLook` (`apparence.ts`): la même forme pour les deux joueurs (tête nue, volume d'une tenue, ni cheveux ni coiffe), dont tous les sommets sont peints d'une seule teinte sombre (`CHARACTER_SETTINGS.silhouette`). Même matériau et même programme que les autres personnages: une géométrie partagée de plus, rien d'autre. Dès que le fait est retenu, `ensure` refait le personnage avec son vrai look (composé, ou par défaut s'il n'a rien validé).

Couché (brique `sleep`, joueur ou habitant), le personnage est assemblé sans les emplacements de `CHARACTER_SETTINGS.lie.removes` (la coiffe: elle traverserait l'oreiller), par `withoutSlots` (`apparence.ts`); la coiffe revient au lever. Une coiffe qui aplatissait ou cachait les cheveux étant ôtée, les cheveux redeviennent libres. Rien ne nomme une pièce: c'est l'emplacement qui compte.

## Gestes d'activité (pêcher, cuisiner, scier, jouer, pomper)

`activites.ts` demande à chaque image « que fait ce joueur ? » à des briques d'activité nommées, lues dans ce que les deux machines reçoivent pareil: le geste d'une brique en cours (`gesture`), la place à bord et le balancier affiché (`ride`), la ligne de pêche de l'état (`fish`: lancer, attente, combat, épuisette du partenaire), et les événements de l'hôte pour ce qui vit hors de l'état (`cook`, `craft`, `perform`). Puis `GestureIndex` cherche le geste déclaré (`donnees/commun/gestes/`, schéma `schemas/geste.ts`): le plus précis gagne. La couche joue son clip (instant imposé par `at` pour le balancier) et montre son outil (`tool`, `null`: mains nues), retiré dès que l'activité cesse: aucun appel de dessin au repos. Témoin de l'Atelier: `--geste <clip>` montre l'outil du geste qui joue ce clip; `temoin <lieu> a-bord <véhicule> [place]` pose un témoin au balancier.

Ajouter un geste (aucun code):

1. `pnpm nouveau geste <id>`, remplir d'après `donnees/_gabarits/geste.jsonc` (activité, `match`, clip, outil, `pourquoi`).
2. Clip neuf: une boucle dans `ACTIVITES` de `assets-src/personnages/gestes.py` (première pose = dernière; `OPTIONS`: `base: "sit"` assis, `step` pour alléger), puis `bash assets-src/personnages/construire.sh` (ligne `GESTES`: reste des bras négatif = mains à portée).
3. Outil neuf: une entrée `[[outils]]` de `assets-src/objets/en_main.toml` (forme existante, ou son constructeur dans `en_main.py`), puis `bash assets-src/objets/construire_en_main.sh`.
4. Regarder: `pnpm atelier temoin <lieu> debout x,y cap --geste <clip> --instant s`, puis `voir --vue libre`: main sur l'outil, rien qui traverse.
5. `pnpm exec vitest run tests/rendu/gestes-activites.test.ts tests/rendu/gestes-personnages.test.ts tests/poids-paquet.test.ts`.
