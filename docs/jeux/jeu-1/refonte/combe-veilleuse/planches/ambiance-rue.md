# Planche d'ambiance: la même rue de Combe-Veilleuse, quatre moments

Auteur: directeur-artistique, 2026-12-05. Répond à la question 2 de `../10-ressenti-lugubre.md` (« jusqu'où le lugubre ? ») avant toute production. Illustration vectorielle, pas un rendu du jeu: elle fixe les valeurs et les signes, pas la finition.

Fichiers (dans ce dossier):
- `ambiance-rue.png`: quatre vignettes légendées de 940 x 470 px (une vignette = 18 m de large à la caméra du jeu, 50 degrés de plongée, soit 52,2 px par mètre).
- `ambiance-rue.svg`: la source rendue, produite par `ambiance_rue.py` (aucun fichier externe; un seul dégradé radial par vignette, la vignette d'ambiance; tout le reste en aplats et traits d'encre `#10181A`).
- `ambiance_rue.py`: génère le SVG. `python3 ambiance_rue.py --decor DOSSIER` écrit aussi, par moment, le décor seul, le décor brut (masque du ciel) et la vignette complète, pour la mesure.
- `mesurer_ambiance_rue.py`: mesure les L* sur les images rendues (Pillow, numpy).
- PNG: `rsvg-convert ambiance-rue.svg -o ambiance-rue.png`.

## La rue et ce qu'elle raconte

Une ruelle de 2,5 m entre trois maisons de pierre au nord (façades à z = 4,5 m, toits à pente avant) et un muret de jardin au sud. Même géométrie dans les quatre vignettes (le bougé des traits est calculé à partir des coordonnées: rien ne « bouge » d'une vignette à l'autre). Chaque élément a sa raison:
- **Toit crevé** (maison de gauche et maison de droite): trou franc d'encre, deux chevrons, une ronce qui sort du trou. Vu à 50 degrés, c'est le signe numéro un.
- **Volets** dans leurs trois états (fermé, entrouvert de guingois, pendu à un gond), vitres noires, une fenêtre cassée en étoile, porte ouverte sur le noir (gauche), porte condamnée en croix (droite, une seule), enseigne « FRUITI » à moitié lisible, gouttière décrochée, peinture écaillée en aplats.
- **Herbes en V** qui sortent des joints (seuils, pied des murs, pavés, muret) et brèche dans le muret.
- **Objets laissés en plan**: charrette à bras sans roue (la roue couchée à côté), chaise dehors face à la rue (dos au mur, côté maison de droite), étendoir avec une seule pince, vélo d'enfant couché dans l'herbe, boîte à lettres de la maison du milieu (cible d'action).
- Les deux joueurs au milieu de la rue; le joueur 1 porte la lanterne (la Veilleuse d'Émile, objet partagé). Joueur 1: corps `#FFA877`, anneau au sol rond, écusson rond. Joueur 2: corps `#FFF0A0`, anneau triangulaire, écusson triangulaire. Le signe distinctif (forme) double l'écart de clarté.
- La nuit, trois calques de souvenir (pâle `#C2EFC6`, contour d'encre): une femme au balai devant sa porte, un enfant au seuil de la ruelle qui fait signe à une fenêtre, un vieil homme assis sur la chaise. Tous immobiles, à plus de 4 m des joueurs (CA-C01: jamais à moins de 1,5 m, jamais dirigés vers eux). Choix faute de réponse à A01 (décisions-cahier-0.5): j'ai dessiné les esprits visibles la nuit, comme le cahier 6.6; si A01 tranche « aucun fantôme », il suffit de retirer `spirit(...)` dans le script, la vignette reste juste.

## Ce que chaque vignette doit faire ressentir

1. **Jour blafard**: déserté. Rien ne menace, personne n'est là, la lumière ne vient de nulle part (voile `#8C9894` à 30 %, ombre `#4A5654` en bande longue au pied des maisons, aucune flaque de soleil). On cherche les signes de départ (volets, toits, herbes) et l'on tombe sur deux seules taches chaudes: eux deux. Mot: « vide ».
2. **Crépuscule**: en suspens. Voile `#5E5A66` à 55 %, brume basse (aplats ondulés, `#8C8E9A`), première flaque de lanterne et du second joueur. L'heure la plus lugubre et la plus courte: la lumière baisse, la compagnie compte. Mot: « attente ».
3. **Nuit avec la lanterne**: seul au monde, mais à deux. Voile `#3E4A48` à 65 %, brume `#5C6B6A` (L* 47 mesuré, plus sombre que la lanterne `#FFC264` à 82-85), flaque ambre de 2 m autour du porteur, flaque plus petite de l'autre, esprits pâles à l'écart. Triste et tendre, pas effrayant: personne ne vient vers les joueurs. Mot: « veille ».
4. **Rallumée**: la tristesse s'est retournée en soin. Fenêtres ambrées, fumées de deux cheminées, volets droits repeints, pots fleuris sous les fenêtres, charrette remise en état (roues, légumes), linge à l'étendoir, herbe tondue. Mais **la maison de gauche garde son toit crevé, ses volets pendus et sa porte ouverte** (cicatrice voulue, `10 §P1`: un tiers des maisons reste à l'abandon): le village revit sans effacer ce qu'il a perdu. Mot: « tendre ». La palette de cette vignette est une proposition de la planche (hors nuancier), à valider.

## Valeurs mesurées (L*, sur l'image rendue, 1x)

Mesure par `mesurer_ambiance_rue.py` (rendu rsvg-convert, L* CIE D65, Pillow + numpy). « Décor » = rendu sans joueurs, flaques, esprits, lanterne ni brume, ciel exclu par masque; voile et vignette inclus.

| Moment | L* moyen de l'image | Décor moyen / p99 / max | Part du décor au-dessus de 66 | Joueur 1 | Joueur 2 | Brume | Lanterne |
|---|---|---|---|---|---|---|---|
| Jour | 46,1 | 45,0 / 64,5 / 66,5 | 0,00 % | 76 | 94 | - | 94 (éteinte, métal pâle) |
| Crépuscule | 38,7 | 37,0 / 51,4 / 51,4 | 0,00 % | 76 | 94 | 46 | 85 |
| Nuit | 33,7 | 31,3 / 43,3 / 43,3 | 0,00 % | 76 | 94 | 47 | 85 (esprits: 84) |
| Rallumée | 51,1 | 48,9 / 82,7 / 90,8 | 6,98 % (les fenêtres allumées) | 76 | 94 | - | 85 |

- Les deux joueurs sont au-dessus de 75 (76 et 94) à tout moment; leur écart de clarté entre eux est de 18 points. Contre le sol non éclairé (3 m à côté): joueur 1 de +24 (jour) à +39 (nuit), +20 en rallumée; joueur 2 de +42 à +63. Objets de jeu (boîte, lanterne): 85 à 94.
- Daltonisme (matrices de Machado, appliquées aux couleurs des deux joueurs): deutéranopie L* 79 / 95 (écart de teinte dE76 de 16), protanopie 72 / 93 (dE76 de 22). La forme (rond / triangle) fait le reste; vérifiée à l'oeil sur le PNG, non automatisée.
- Esprit `#C2EFC6` (L* 90) contre la brume de nuit (47): 37 points d'écart.

## Ce qui ne marche pas encore

- **Jour à 46,1 de L* moyen**: au-dessus de la cible 35-45 (CA-C05, `10 §5.1`). Le jour reste moins sombre que souhaité; à tester: voile à 20 % ou toits à `#2E333B` plus présents, sans toucher la lisibilité.
- **Décor de jour à 66,5 au maximum** (p99 64,5): quelques pixels de pierre claire dépassent le plafond de 66. Descendre le ton clair des murs à `#949D8E`.
- **Rallumée: 7 % du décor au-dessus de 66**, toutes des fenêtres allumées (sources de lumière, tolérées). Mais les murs, volets et pots de cette vignette sont des teintes proposées hors nuancier: à faire entrer dans le nuancier avant production.
- **Écart joueur 1 / joueur 2 de 18 points seulement**: il fallait monter le joueur 1 au-dessus de 75 (règle de valeurs), ce qui a resserré l'écart. Il faudra choisir entre « joueur 1 plus sombre mais sous 75 » et cette solution; la bible dit que la forme porte la distinction, donc je recommande de garder cette version.
- **Les esprits sont schématiques** (forme de quille, pas de croquis): c'est un repère de valeur et de placement, pas le dessin final des calques de souvenir. La vignette ne dit pas encore le geste habituel de chacun.
- **Brume de nuit en aplats ondulés**: lisible, mais la bande masque le bas des murs (portes, seuils) et paraît « collée »; en jeu la brume de hauteur du matériau fera mieux, à vérifier par le tech-artist.
- **Le toit de la maison de droite** est crevé aussi (deux toits sur trois): légèrement chargé à cette échelle; en production une seule maison par rue aurait un trou franc.
- **Légendes en DejaVu Sans** (police du poste, planche de travail): le lettrage de l'enseigne « FRUITI » aussi; ni l'un ni l'autre n'est le lettrage du studio.
- Non évalué ici: le coût de rendu (la planche est vectorielle), les ombres portées des joueurs, la fumée animée, le son.
