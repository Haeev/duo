# Revue de performance (statique), 2026-12-05

Rôle: performance-analyst, méthode perf-profile adaptée. Aucune mesure possible ici: tout ce qui suit est une lecture de code, à confirmer par F9 chez le client. Aucun fichier de code modifié.

Cible: PC, Intel UHD Ice Lake (Direct3D 11 par ANGLE), fenêtre 1536x864 points à 125 %, soit 1920x1080 pixels physiques (2,07 millions). Budget visé par le projet: 33,4 ms par image, 30 images par seconde (`encre/reglages.ts`, `resolution.budgetMs`).

## Verdict d'ensemble

Rendu sain et déjà pensé pour ce PC: échelle interne adaptative, ombres en profondeur seule, masque de trait au quart de la définition, triangle plein écran, compteurs par passe, outil de mesure. Aucun défaut bloquant lu. Le risque principal est ailleurs: la passe de scène est la seule dont le coût est fixe et par pixel plein (nuanceur de matière lourd, cible à deux sorties dont une en virgule flottante 64 bits), et le seul levier automatique est l'échelle interne, plafonnée à 70 % du côté (49 % des pixels). Si la scène seule dépasse 33 ms à 49 % des pixels, aucun repli n'existe dans le style encré. Verdict: PLAUSIBLE sans inquiétude majeure, mais non démontré sans F9.

## Constats par gravité (gain attendu décroissant)

### 1. Importante: passe de scène à pleine résolution avec cible à sortie multiple en virgule flottante

- `encre/contour.ts` ~l.487-510: la cible `WebGLRenderTarget(width, height, { count: 2, depthTexture UnsignedIntType })` porte une couleur RGBA8 et une sortie auxiliaire `RGFormat` + `FloatType` (8 octets par point), plus la profondeur 32 bits. `encre/index.ts` ~l.531-535 le compte: 16 octets par point (20 si mise à l'échelle). À 1920x1080: environ 33 Mo écrits par image avant relecture, sur une mémoire partagée avec le processeur, donc un risque de bande passante sur Ice Lake.
- La sortie auxiliaire pourrait tenir en `RGBA8` (pièce, morceau, normale en octets) ou `RG16F`; gain potentiel élevé sur UHD, mais touche au format `AUX_PACKING` (précision de la profondeur). À étudier par l'architecte avant tout changement.
- Mesure F9: durée de la passe 2 (scène) et ses pixels (`meter.end(2, ...)`, `encre/index.ts` ~l.813-814); comparer avec `?echelle=0.7` fixé: si la durée suit les pixels, le coût est par pixel et ce constat prime.

### 2. Importante: dans le style encré, l'échelle interne est le seul repli, et son plancher est de 70 %

- `encre/reglages.ts` l.505-510: `steps [1, 0.85, 0.75, 0.7]`. À 0,7, la scène coûte 49 % des pixels. Au-delà, rien ne descend: les ombres de Three.js sont déjà dormantes en encre (`moteur.ts` l.980), le mode léger (`qualite.ts`) est celui de Three.js, pas du rendu encré.
- Les paliers de `RENDER_SETTINGS.dynamicResolution` (`reglages.ts` l.66, 1 / 0,9 / 0,8 / 0,75) ne servent qu'à l'ancien style `aplats`. À 1920x1080 avec dpr 1,25, `minCrispRatio 1,5` et `maxPhysicalPixels 1920*1080` rendent `ratio = max(min(1,25;1,5); 1,25 * scale) = 1,25` pour tout palier: tous égaux, un seul palier utile. Le commentaire de `qualite.ts` l.71 ne cite que le 1366x768; la machine de référence est maintenant 1920x1080, mais le résultat est le même. Sans effet en encre (l'échelle encrée passe par `InkScale`), à clarifier dans le commentaire.
- Proposition: prévoir un repli de dernier recours (par exemple coupe de l'ombre de lampe, ou palier 0,6) déclenché après N secondes à 0,7 encore trop lent; à décider seulement si F9 montre l'épuisement des paliers.
- Mesure F9: journal de l'échelle (`scale`, `scaleChanges`, `encre/index.ts` l.388-391) après deux minutes à Aubrune par temps de pluie et de nuit; si l'échelle reste à 0,7 et que la moyenne dépasse 33 ms, ce constat devient bloquant.

### 3. Importante: nuanceur de matière à charge variable par point

- `encre/matiere.ts` l.58-59: `MAX_LAMPS = 6`, `MAX_WINDOWS = 8`; boucle sur les lampes (l.748) et sur les fenêtres (l.658); ombre du soleil à 5 lectures de comparaison (l.621-630), ombre de lampe à 5 lectures (l.642-649), deux à quatre lectures de bruit (l.726-727, l.822-823), carte d'abri (l.870). Dans une rue de nuit avec lampes et fenêtres allumées, le pire cas par point est de l'ordre de 20 lectures plus 14 itérations de boucle avec racines et normalisations.
- Les ombres sont filtrées en 5 lectures `sampler2DShadow` (comparaison matérielle, donc bilinéaire gratuite): coût acceptable, mais la lecture sans fin dépend du dernier niveau de débordement des lampes.
- Proposition: mesurer d'abord; si la passe 2 est la plus chère de nuit, réduire `MAX_LAMPS` effectifs par tuile ou sauter la boucle de fenêtres hors zone de portée, avant de toucher aux filtres.
- Mesure F9: comparer la passe 2 de jour (soleil seul), de nuit en rue (lampes et fenêtres) et dans un intérieur éclairé; l'écart donne le coût de la boucle de lumières.

### 4. Moyenne: trait de contour calculé par point dans la bande masquée

- `encre/contour.ts` l.246-310 (`probe`, `stroke`): par point masqué, 4 directions x 2 lectures `texelFetch` de la sortie auxiliaire, plus 2 lectures de bruit, plus lecture de profondeur: environ 11 lectures et un calcul trigonométrique (`cos`, `sin` par direction, l.248) à chaque point. Seuls les points dont le carré de 4x4 est dans le masque étalé le paient (`texelFetch(tMask, here >> 2)` l.325), ce qui limite le coût aux arêtes.
- Risque: sur les scènes très détaillées (bois, hachures), le masque couvre une grande part de l'écran, car `uReach` croît avec l'épaisseur du trait (l.425). `spread()` (l.205-219) lit alors `(reach+1)^2` points au quart de définition, peu coûteux.
- Proposition: précalculer les quatre décalages trigonométriques en constantes du nuanceur (gain faible, sans risque). Plus utile: mesurer la part de points masqués.
- Mesure F9: passe 3 (contour) en ms et part de masque (`maskPixels`, `encre/index.ts` l.832) sur une scène de bois et sur une rue.

### 5. Moyenne: deux cartes d'ombre redessinées à chaque image

- `encre/reglages.ts` l.110: soleil 2048x2048 (4 Mpixels de profondeur, soit 2 fois les pixels de l'écran); `lampShadow.size = 512`. `encre/ombres.ts` ~l.285-310: `SunShadow.update` redessine toute la scène à chaque image, même si le soleil et la caméra n'ont pas bougé de plus d'un texel (le calage sur les texels rend l'image identique tant que la position calée ne change pas).
- Gain attendu: élevé quand le joueur est immobile (cas fréquent), car on peut sauter la passe si la matrice, la direction du soleil et le jeu de volumes n'ont pas changé. Risque: faible si la clé de cache inclut les volumes animés (portes, bonshommes, vent sur les arbres).
- Mesure F9: durée de la passe 0 (soleil) et 1 (lampe) et leurs pixels; si la passe 0 dépasse 3 ms, le cache d'ombre prime sur les autres allègements.

### 6. Moyenne: allocations par image dans le moteur

- `moteur.ts` l.865: `[...place.volumes()].filter(this.volumeShown)` crée un tableau par appel; lu à un chemin de changement de lieu ou d'espace, probablement hors boucle, à confirmer. Les autres `map`/`filter` repérés (l.1051, 1077, 1091) sont à l'entrée d'un lieu, pas par image.
- Le moteur réutilise ses `Vector3`, `Color` (l.541-577), bon réflexe. Je n'ai pas lu les 1869 lignes en entier: non vérifié pour `characters`, `trains`, `smoke`, `poseFx` appelés par image (l.1329-1522).
- Mesure F9: courbe de mémoire JavaScript sur 5 minutes de marche (outil `soak-test`); un dent de scie de plus de 20 Mo trahit une allocation par image.

### 7. Mineure: tampon de canevas et rééchantillonnage

- `moteur.ts` l.1011-1013: `setPixelRatio(1)` et `setSize(size.width, size.height)`; `qualite.ts` l.313-323 garde la taille physique exacte quand elle concorde (évite le flou à 125 %). Bon. En encre, `antialias` est coupé (`moteur.ts` l.652): bon aussi.
- Seul point à vérifier: la mise à l'échelle finale (`pass.scaled`, `index.ts` l.535) ajoute une passe plein écran à chaque palier sous 1, filtrée en bicubique à 5 lectures (`contour.ts` l.150-165). Coût marginal, mais il s'ajoute au moment où l'on est déjà en difficulté.

### 8. Idée: budgets de triangles non tenus mais sans effet probable ici

- `docs/jeux/jeu-1/refonte/budget-tuiles-2026-12-05.md` l.51: 21 tuiles dépassent 50 000 triangles (pire 64 312); le budget d'appels est tenu. Sur Ice Lake le coût par pixel pèse plus que ce dépassement (350 000 triangles par vue autorisés, `reglages.ts` l.588). Ne pas y consacrer de temps tant que F9 ne l'indique pas.

## Ce qui est bien et ne doit pas bouger

- Masque de trait au quart de la définition, en deux temps, avec 36 points lus en 9 lectures filtrées (`contour.ts` l.176-203): bon rapport coût/qualité, explicité en commentaire.
- Rejet par le masque avant le calcul du trait (`contour.ts` l.325): le coût du contour est proportionnel aux arêtes, pas à l'écran.
- Triangle plein écran unique, sans quad, sans passe de flou (`contour.ts` ~l.540-545).
- Cartes d'ombre en profondeur seule, comparaison matérielle, calage sur les texels (`ombres.ts`): stable et peu coûteux.
- Tri des volumes qui écarte les ombres inutiles (`StageSort`, `encre/reglages.ts` l.117-125) et test qui tient les 12 appels par tuile (`tests/rendu/budget-tuiles.test.ts`).
- Échelle interne adaptative à hystérésis (`echelle.ts`: descente à 1,04 x budget, remontée prédictive `predicted`), figeable par `?echelle=` pour la recette.
- Compteurs par passe et panneau F9 (`encre/mesure.ts`, `panneau-mesure.ts`): l'outil pour répondre aux questions ci-dessus existe déjà.
- Taille physique exacte du tampon à 125 % (`qualite.ts`), contre le flou de rééchantillonnage.

## Hypothèses

- Les lignes citées pour `encre/index.ts` (806-835), `ombres.ts` (285-310) et `contour.ts` (246-340) sont celles lues le 2026-12-05; elles peuvent glisser.
- Le lecteur F9 existe et affiche les durées par passe (`meter.begin/end(0..3)`); je n'ai pas relu `mesure.ts` en entier.
- Les boucles de simulation (`src/simulation`) n'ont pas été lues en détail: aucune boucle par image lourde repérée, les habitants et commandes sont traités par événements. Non vérifié.
- Option la plus prudente retenue: aucun changement proposé sans mesure préalable.

## À tester chez le client (touche F9)

1. Aubrune, midi, place du bourg, 2 minutes immobile: durées des quatre passes (soleil, lampe, scène, contour), échelle interne finale, moyenne d'image.
2. Même endroit de nuit sous la pluie, rue éclairée: comparer à la mesure 1 (coût des lampes, fenêtres, précipitations).
3. Bois hors jeu (grande densité de masque): passe 3 et part de masque.
4. Forcer `?echelle=1` puis `?echelle=0.7`: la durée de la passe 2 doit suivre les pixels (confirme le coût par pixel).
5. Marche de 5 minutes avec la courbe de mémoire: dent de scie du ramasse-miettes.
6. Intérieur éclairé (forge d'Aubrune, foyer allumé, fond `hearthRoom` peint par le nuanceur): coût de la scène plein écran pour les baies.

## Contrôle des constats

| Constat | Verdict | Raison |
|---|---|---|
| Cible de scène à deux sorties dont une RG32F, pleine résolution | confirmé | `contour.ts` l.490-508: `count: 2`, sortie auxiliaire `RGFormat` + `FloatType`, profondeur `UnsignedIntType`; `index.ts` l.532-535 compte bien 16 à 20 octets par point; le coût réel sur Ice Lake reste à mesurer (F9, `?echelle=`). |
| Plancher de l'échelle interne à 0,7 et aucun repli ensuite en style encré | confirmé | `encre/reglages.ts` l.511 donne `[1, 0.85, 0.75, 0.7]` (l.511 et non l.505-510), `moteur.ts` l.980 laisse dormir les ombres Three.js en encre, et la recherche n'a trouvé aucun repli d'ombre propre à l'encre; le commentaire de `qualite.ts` l.70-73 parle de 1366x768 alors que la machine de référence est en 1920x1080 mis à l'échelle, donc il est à clarifier. |
| Nuanceur de matière: boucles lampes et fenêtres, lectures d'ombre | incertain | Les constantes (`matiere.ts` l.59-60), les boucles (l.658, l.748) et les 3 à 5 lectures d'ombre (l.621-630, l.642-649) existent, mais les boucles sautent les emplacements vides (`continue` l.659, `radius > 0.0` l.751), donc le chiffre d'environ 20 lectures par point est un maximum non mesuré; il manque la mesure de la passe 2 de jour, de nuit et en intérieur. |
| Carte d'ombre du soleil 2048x2048 redessinée à chaque image | confirmé (réserve) | `ombres.ts` l.317 appelle `renderDepth` à chaque `update` et la taille est 2048 (`encre/reglages.ts` l.110); la passe est déjà sautée quand `sunShadow` est nul (`index.ts` l.778-785, intérieurs), donc le gain ne vaut que dehors, et il n'est pas établi que le jeu de volumes soit stable image à image (habitants et objets animés sur `SUN_LAYER`), ce que la clé de cache devra gérer. |
