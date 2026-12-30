# Meubles

Une fiche par meuble (`<id>.json`, gabarit `donnees/_gabarits/meuble.jsonc`, recette générale dans `donnees/README.md`).

## Poser un objet sur un meuble (une lampe sur une table)

1. Le meuble porteur déclare la hauteur de son plateau en mètres depuis le sol: `"top": 0.75` dans sa fiche. Sans `top`, rien ne se pose dessus.
2. L'objet posé (`lampe-de-table`, `bocaux-de-confiture`, `pendule`...) est une fiche ordinaire sans brique et non solide.
3. Dans `objects` de la carte ou de l'intérieur, ajoute l'objet avec `"on": "<id du porteur>"` et un centre (x, y) qui tombe sur l'emprise du porteur.
4. Sans porteur à identifier (sur une cheminée, un rebord), `"on": 1.1` donne la hauteur directement, en mètres.
5. L'objet se dessine à cette hauteur, ne bloque pas, ne se vise pas (la touche d'action reste celle du porteur), disparaît avec son porteur s'il est conditionné (`when`), et sa lampe éclaire de sa vraie hauteur.
6. Une chaîne est permise (un livre sur un plateau sur une table), quatre niveaux au plus.
7. Le validateur refuse: porteur inconnu, porteur sans `top`, centre hors de l'emprise du porteur, objet posé à brique ou solide.
8. Le mode déco des joueurs garde sa propre règle `deco.surface` (`src/simulation/logement/pose.ts`). Au rendu, un meuble de la couche `top` posé par un joueur sur une surface se dessine sur le plateau du porteur (`top` de sa fiche, sinon la hauteur de son modèle), et sa lampe éclaire de là (`describeDynamic`, `src/rendu/lieu/description.ts`).
9. Test court: `tests/poses.test.ts` (une table et une lampe factices).

## La règle de pose d'un meuble (champ `placement`)

1. Chaque fiche dit sa famille: `"placement": { "family": "armoire" }`. La famille donne l'appui, le dégagement, le côté d'usage, ce vers quoi il se tourne, les pièces où il a du sens (`donnees-src/pose/familles.json`, 28 familles, chacune avec sa phrase `dit`).
2. Une exception s'écrit à côté de la famille, et seulement elle: `{ "family": "siege", "support": "side" }` pour une banquette qui se colle au mur. Vocabulaire commenté: `donnees/_gabarits/meuble.jsonc`; schéma: `src/donnees/schemas/placement.ts`.
3. Un meuble à plateau (`top`) précise son emprise réelle quand le modèle est plus étroit que ses cases: `"tabletop": { "width": 1.87, "depth": 0.62, "shift": -0.13 }` (`shift` négatif: plateau décalé vers le dos). Un objet posé précise son encombrement: `"extent": 0.4, "depth": 0.15`.
4. Une famille qui manque s'ajoute dans `familles.json` (une entrée, une phrase `dit`): aucun code à toucher. Une fiche qui nomme une famille inconnue est refusée.
5. Contrôle: `pnpm coherence aubrune` (ou `pnpm coherence aubrune <intérieur>`) dit ce qui est mal posé et propose la place correcte la plus proche. Règles, gravités et réglages: `donnees-src/pose/regles.json`.
6. Le jeu ne lit pas encore ce champ: il sert aux outils (contrôle, Atelier) et servira au mode déco.
7. Test court: `tests/coherence.test.ts` (un meuble factice créé depuis le gabarit hérite des défauts de sa famille).

## Un objet pendu au plafond (famille `suspendu`)

1. Fiche: `"placement": { "family": "suspendu", "extent": 0.2 }`, `"placeable": false` (le mode déco ne pend rien au plafond), `"solid": false`, sans section `deco`. `extent` (et `depth`) est son emprise au sol, à garder libre de meubles.
2. Modèle (`assets-src/decors/`): origine au milieu de l'objet, haut du modèle au point d'accroche, sans `appui = "mur"`. Le rendu accroche ce haut au plafond de la pièce où il est (`hungBase`, `src/rendu/lieu/description.ts`): la même corde pend juste sous 2,5 m comme sous 3,4 m.
3. Poser par l'Atelier: `pnpm atelier deplacer <id> --a-cote-de <voisin> --cote sud --ecart 0.2` (ni mur ni demi-case: un objet pendu garde sa place au centimètre).
4. Contrôle (`pnpm coherence <lieu>`, règle `suspendu`): rien au sol sous lui (un lit moins que tout), ni sur le seuil ni devant une porte ni dans le passage d'une cloison, il ne traîne pas au sol, et s'il a une brique son bas tombe dans `suspendu.main` de `donnees-src/pose/regles.json` (à portée de main).
5. Test court: `tests/suspendu.test.ts` (une suspension factice: posée juste, au-dessus d'un lit, devant la porte, trop longue, hors de portée; accrochée au plafond au rendu).

## Un décor flottant (champ `floats`)

1. Fiche: `"placement": { "family": "nature", "floats": true }`, `"solid": false`. Le modèle est dessiné à y = 0 (le dessous de la feuille ou de la coque à la ligne d'eau).
2. Posé sur une case d'eau de la carte, il est rendu à la surface de l'eau de cette case (`waterSurfaceAt` de `src/rendu/lieu/grand-lieu.ts`, le niveau de la nappe dessinée), pas sur le fond du relief. Sur une case de terre, il se pose sur le sol comme les autres.
3. Poser par l'Atelier sur une case d'eau du plan (`pnpm atelier poser <id> nenuphars --dans aubrune --x .. --y .. --pourquoi "..."`), puis regarder de près (`voir --vue libre --largeur 6`).
4. Test court: `tests/flottant.test.ts` (un décor flottant factice tiré du gabarit: à la surface sur l'eau, au sol sur la terre).

## Une bête (champs `neverFades` et `coat`)

1. Duplique la fiche d'une bête du même modèle, ou `pnpm nouveau meuble biscotte`: une fiche par bête, un seul modèle pour toutes.
2. `"neverFades": true`: elle ne s'efface jamais entre la caméra et un joueur (comme les habitants). Un décor plus haut que les épaules, lui, s'efface.
3. `"coat": { "#EFE8DA": "#38332F", "#B5602F": "#38332F" }`: sa robe. À gauche une teinte du modèle, à droite celle qui la remplace; une teinte absente de la liste reste celle du modèle. Les teintes d'un modèle sont dans sa source (`assets-src/decors/`, `[robes]` et `[teintes]`).
4. `"placeable": false`, obligatoire (le gabarit dit `true`): une bête ne se range pas dans un sac. La robe et les gestes se lisent sur les objets de la carte, pas sur ceux que les joueurs posent; une bête posable est refusée au chargement.
5. Pose-la par l'Atelier, avec son `pourquoi`.
6. Test court: `tests/bete-gabarit.test.ts` (des bêtes factices tirées du gabarit; il refuse aussi une robe qui nomme une teinte absente du modèle livré).

## Un siège (brique `sit`)

1. `{ "brick": "sit", "seats": 1, "restPerMinute": 6 }`: les places se partagent la largeur du meuble (`size.w`), corps tourné vers la façade.
2. Hauteur et avancée de l'assise au rendu, dans cet ordre: `height` et `front` de la brique (m, facultatifs), puis l'assise mesurée du modèle (`seat` de `decors.json`), puis le dessus du modèle et sa mi-profondeur. Un tabouret ou un banc sans réglage s'assoit donc sur son dessus, au milieu.
3. Test court: `tests/rendu/personnages.test.ts` (« assise sur le meuble »).

## Un élément de rue (lire, écouter, nourrir, attendre, regarder une vitrine)

1. `pnpm nouveau meuble colonne-du-marche`, puis remplace `bricks` par une brique de la rue (exemples commentés dans `_gabarits/meuble.jsonc`).
2. Lire: `title`, `texts` (au moins 7 variantes pour un élément de ville, 12-densite.md CA-H25), `rotation` (`day`, `week`, `season`), `notebook` facultatif (fait inscrit au carnet commun).
3. Écouter: `entry` est un air du carnet (`commun/carnet/`, source `tune`), `hours` ses heures ou `null`.
4. Nourrir: `accepts` (objets donnés), `clip` et `seconds` du geste (un clip qui a son retour dans `commun/gestes/retours/`), `flock` (groupe animé), `bond` facultatif.
5. Attendre: `what` (« la rame »), passages toutes les `every` minutes de `from` à `to`; ajoute `{ "brick": "sit", ... }` après elle pour un banc d'abri.
6. Vitrine: `shop` est un commerce du lieu où la vitrine est posée (le validateur le vérifie).
7. Pose-la par l'Atelier (`pnpm atelier poser`), avec son `pourquoi`; aucune ligne de code.
8. Ce qui paie dans la rue passe par `streetEarn` (`src/simulation/rue/gains.ts`): 10 € par jour pour le duo, tous éléments confondus.
9. Test court: `tests/briques-rue.test.ts` (cinq meubles factices tirés du gabarit, joués à deux, en réseau, sauvegardés).

## Ajouter un meuble obtenable (fabriqué, acheté ou reçu, puis posé chez soi)

1. `pnpm nouveau meuble-obtenable pouf-bleu` crée `commun/meubles/pouf-bleu.json` (le meuble posé) et `commun/objets/pouf-bleu.json` (l'objet du sac, dont le champ `prop` nomme la fiche). Gabarits commentés: `_gabarits/meuble-obtenable/`.
2. Fiche du meuble: nom, `model` (nœud de `assets/commun/decors/decors.json`; inconnu: forme simple), taille, briques, section `deco` (couche, surface, dedans ou dehors, confort). `placeable` reste à `true`.
3. Objet: nom, `family` `furniture`, `stack` 1. Deux couleurs: deux objets et deux fiches (ou deux objets vers la même fiche tant que le modèle teinté manque).
4. Pour le fabriquer: un plan (`pnpm nouveau plan pouf`) dont `makes` est `{ "kind": "furniture", "variants": [{ "color": "#4a6fa5", "item": "pouf-bleu" }] }`.
5. Pour le vendre: une ligne dans `sells` d'un commerce, `{ "item": "pouf-bleu", "price": 1200, "dailyStock": 1, "payment": "purse-or-chest" }` (`purse-or-chest`: payable au coffre commun).
6. Pour l'offrir: l'effet `give_item` d'un dialogue ou d'une étape de quête.
7. Vignette: `pnpm vignette` pour l'objet du sac (sans elle, vignette provisoire à initiales).
8. En jeu: l'objet arrive dans le sac; ouvrir le mode déco (B) chez soi, ou « Ranger à la maison » dans le Sac, le fait entrer dans l'inventaire de la maison; de là il se pose, et repris il y retourne.
9. Le validateur refuse: objet `furniture` sans `prop`, `prop` sur une autre famille, fiche inconnue ou non posable.
10. Tests courts: `tests/gabarits.test.ts` (le gabarit tel quel) et `tests/meubles-obtenables.test.ts` (fabriqué à l'établi, rangé, posé, repris, sauvegardé).
