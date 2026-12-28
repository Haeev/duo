# Aubrune: plan des ajouts (lot K, 28 décembre 2026)

Proposition au client. **Posés dans le jeu le 28 décembre 2026** (voir « Posé » plus bas): la voie de garage, le cimetière, le tunnel et les objets de la ligne morte. En attente de la réponse du client: les talus de la ligne morte et toute la ferme. Répond aux constats C30 à C36 de l'audit du 28 décembre 2026.

## Les planches

| Planche | Constats | Plus grand vide avant | après | Sol praticable avant | après |
|---|---|---|---|---|---|
| `secteur-voie.png` | C30 | 753 m² | 78 m² | 1 389 m² | 1 346 m² |
| `secteur-cimetiere.png` | C31 | 384 m² | 7 m² | 645 m² | 517 m² |
| `secteur-tunnel.png` (dehors), `secteur-tunnel-dedans.png` | C32 | 160 m² | 0 m² | 384 m² | 44 m² dehors, plus 170 m² environ dedans |
| `secteur-ligne-morte.png` | C33, C36 | 2 965 m² | 50 m² | 3 339 m² | 1 775 m² |
| `secteur-ferme-ouest.png` | C34, C35 | 2 321 m² | 132 m² | 3 729 m² | 2 810 m² |
| `secteur-ferme-est.png` | C34, C35 | 5 896 m² | 209 m² | 8 722 m² | 6 039 m² |

## Posé: la voie de garage et le cimetière

| Secteur | Plus grand vide avant | prévu | construit | Sol praticable construit |
|---|---|---|---|---|
| Voie de garage | 753 m² | 78 m² | 73 m² | 1 349 m² |
| Cimetière | 384 m² | 7 m² | 3 m² | 546 m² |

Mesuré sur la carte du jeu, meubles solides fermés au pas. Le plus grand vide de la voie est au sud des rails, vers (83 ; 101): le talus de la ligne, sans raison d'y aller.

**Pas posé: le point de fouille du ballast** (61,5 ; 89,5). Un septième point ajoute 1 € par jour au revenu calculé par `simulations/economie_aubrune.py`: la troisième pièce de la maison tombe au jour 20, le cahier validé dit 21 (test CA-13). Décision de la maître: on s'en passe, ici et à la ligne morte (même effet). Retiré du plan et de la planche.

Écarts avec le plan: positions ajustées de moins de 1,5 m; le mur fait 1 m de haut (le `muret` livré) et non 80 cm; quatre pièces d'angle ajoutées, car deux pans droits laissaient 25 cm de jour à chaque coin; le mur de l'est et celui de l'ouest font 5 + 5 + 3 m. Les planches montrent le plan, le jeu fait foi: `../../captures/2026-12-28-aubrune-lot-k/`.

| Vue (1536x864, sans habitants) | Appels avant | après | Triangles avant | après |
|---|---|---|---|---|
| Cimetière, 18 m | 71 | 71 | 172 386 | 172 834 |
| Cimetière, 28 m | 53 | 137 | 265 599 | 270 937 |
| Voie de garage, 18 m | 44 | 50 | 423 151 | 427 374 |
| Voie de garage, 28 m | 47 | 60 | 427 218 | 433 766 |

## Posé: la ligne morte (sans talus), le tunnel, la Côte

| Secteur | Plus grand vide avant | construit | Remarque |
|---|---|---|---|
| Ligne morte | 2 965 m² | 812 m² vers (372 ; 82), puis 462 vers (317 ; 72) | objets seuls; les deux vides restants sont ceux que les talus fermeraient (50 m² avec eux) |
| Tunnel, dehors | 160 m² | 0 m² | la tranchée à ciel ouvert au nord du portail n'existe plus |
| Côte | 11 106 m² d'un seul tenant | 10 561 m² | voir plus bas |

**Le tunnel** est une pièce de 5 m sur 36, sans bâtiment, reliée au dehors par deux passages: la bouche et l'escalier de service (gabarit: `donnees-src/_gabarits/plan/passage.jsonc`, recette dans `donnees-src/README.md`). Les points tu1, tu2 et tu3 gardent leur nom et leurs distances: quêtes, scène et poste de Jeanne n'ont pas changé. Trois niches sur le mur est, une lampe chacune: la première, la deuxième (la porte de l'escalier de service, avec sa plaque aux trois marches), la dernière avec la boîte d'Émile. L'escalier tourne par-dessus la voûte et sort par la bouche de pierre de la courette, derrière la porte à la chaîne. V10 ferme les deux: le verrou de l'escalier, dans la niche, et la porte du belvédère. Restent trois appliques du style « cave » entre les niches: elles partiront avec un style de pièce `tunnel` (rendu). La brume de l'éboulis n'est pas faite: le rendu n'en a pas dans une pièce. La voie au nord de la butte est retirée du plan, sans toucher à `lits-de-voie.ts`.

**La ligne morte**: guérite et banc, cinq poteaux, signal carré, borne, deux piles de traverses, essieu, rocher, ronces. La guérite est reculée à (325,5 ; 88) pour ne pas mordre sur le ballast.

**La Côte: un vide voulu.** C'est un bois de coteau: chaque écran y est plein d'arbres semés, que la mesure ne compte pas. Le silence du bois se garde; ce qui manquait, ce sont les choses aux lieux qui portent un nom. Cinq éléments posés:

| Élément | Place | Pourquoi |
|---|---|---|
| Pierre Levée (modèle neuf) | (119 ; 23) | on y fouille « à la Pierre Levée », il n'y avait pas de pierre |
| Oratoire de la source (modèle neuf) | (240 ; 16,5) | le plan dit « la source et l'oratoire », là où naît le ru |
| Rocher | (266 ; 50) | la roche aux fossiles, à deux pas de sa fouille |
| Chevalet de sciage | (163,5 ; 56,5) | la coupe de Basile, où l'on abat huit bûches |
| Auge de pierre | (272,5 ; 23,5) | les prés du Haut, où montaient les bêtes |

| Vue (1536x864, sans habitants) | Appels avant | après | Triangles avant | après |
|---|---|---|---|---|
| Guérite, 18 m / 28 m | 60 / 53 | 60 / 58 | 152 086 / 192 665 | 152 086 / 197 371 |
| Signal, 18 m / 28 m | 43 / 51 | 49 / 58 | 135 345 / 165 248 | 131 614 / 161 951 |
| Portail, 18 m / 28 m | 41 / 48 | 47 / 54 | 118 942 / 153 759 | 117 603 / 142 300 |
| Belvédère, 18 m / 28 m | 41 / 44 | 40 / 43 | 134 551 / 187 242 | 130 515 / 181 406 |
| Pierre Levée, 18 m / 28 m | 29 / 38 | 29 / 38 | 97 131 / 140 882 | 96 780 / 140 531 |
| Source, 18 m / 28 m | 31 / 38 | 33 / 41 | 99 035 / 132 955 | 99 350 / 133 255 |
| Dans le tunnel | | 25 au plus | | 5 543 au plus |

Rien de plus à poser au quai, à ses abords ni au bourg: leurs constats (C37, C76) sont traités depuis le temps 1.

## Lire les planches

Chaque planche porte, à l'échelle, chaque élément à sa place et dans son sens, puis par lieu: à voir, à faire, à ramasser, quête ou texte, pourquoi là. La raison de chaque élément est dans `ajouts.json` (108 éléments, 24 lieux).

**La mesure.** Un vide est une surface d'où l'écran du jeu (18 m sur 13,2 m au sol, soit 238 m²) ne montre ni objet, ni bâtiment, ni repère, ni eau. Les arbres semés, les rails et les haies ne comptent pas. Avant, on pouvait marcher plus d'une minute sans rien voir; après, le plus grand vide reste sous un écran (209 m², à l'est de la ferme).

Quatre réserves:
- le gain vient pour beaucoup des lisières avancées: avec les mêmes objets et les lisières actuelles, il resterait 2 959 m² vides à l'est de la ferme, 813 sur la ligne morte et 758 à l'ouest de la ferme;
- **ces chiffres supposent les balles de foin dehors toute l'année.** Si elles suivent la saison, il reste sans elles 938 m² vides à l'ouest de la ferme et 474 m² à l'est (681 si les coquelicots passent aussi). Recommandation: des balles toute l'année, Paulin les laisse au pré; sinon, un objet permanent au milieu de chaque pré;
- une bêche compte autant qu'un wagon: sans les petits objets (bêche, coquelicots, bornes, point de fouille), le vide de l'est de la ferme remonte à 813 m². C'est le secteur le plus maigre;
- les trois points du tunnel (tu1, tu2, tu3) sortent du dehors: ils passent dans la galerie.

**Hors du lot, relevé au passage**: la même mesure trouve un vide de 12 110 m² dans la Côte (11 634 après ces ajouts), 272 m² vers (121 ; 110) et 207 m² vers (33 ; 122). La Côte est couverte de bois semé, que la mesure ne compte pas; à regarder à part.

Refaire: `python3 -I mesurer_vides.py --json`, puis `python3 -I dessiner_ajouts.py`.

## Trois choix à faire valider

1. **Le tunnel devient un intérieur sombre** (recommandé) plutôt qu'un coteau creusé dehors: il y fait vraiment noir, le jeu sait déjà le faire, et l'on ne dessine que la galerie. Un coteau creux demanderait un rendu neuf et le soleil y entrerait à midi.
2. **Des lisières avancées**: talus de part et d'autre de la ligne morte, haies de 2 à 3 m autour des champs et du pré bas, avec le champ voisin en décor derrière. Le sol où l'on marche perd 5 166 m² dehors dans ces deux zones (sur 15 790). Sans elles, il faudrait bien plus d'objets, sans raison d'être. Si le client préfère garder toute l'étendue, garder les lisières actuelles et refaire la mesure.
3. **Ni vaches ni miel** dans ce plan. Paulin parle de « ses bêtes » et le rucher n'est qu'à regarder: les animaux animés et une récolte de miel sont un chantier à part.

## Modèles neufs à fabriquer

Triangles: estimation, par comparaison avec les modèles livrés (clôture: 50, cabane à outils: 336, fourgon à bagages: 680). Appels: un par exemplaire posé et par passe.

| Modèle | Taille (m) | Exemplaires | Triangles l'un | Remarque |
|---|---|---|---|---|
| wagon oublié | 6,5 x 2,8 x 3,3 | 1 | 1 074 (mesuré) | fabriqué: `forgotten-wagon` |
| dalle des Lacombe | 2 x 2,6 x 0,8 | 1 | 250 (mesuré) | fabriquée: LACOMBE se lit, les cinq prénoms sont des blocs |
| tombe (3 formes) | 0,85 x 1,9 x 1,1 | 16 | 72 à 88 (mesuré) | fabriquées, une par une: les appels tiennent |
| guérite | 2,6 x 2,2 x 2,8 | 1 | 600 | porte ouverte, étagère garnie |
| signal carré | 1 x 1 x 4,5 | 1 | 200 | damier rouge et blanc rouillé |
| poteau télégraphique | 0,3 x 1,2 x 6 | 5 | 120 | bouts de fil compris |
| essieu | 1,6 x 0,8 x 0,8 | 2 | 250 (mesuré) | fabriqué: `lost-axle`, un posé |
| borne (2 textes) | 0,5 x 0,4 x 0,8 | 2 | 60 | |
| balle de foin | 1,5 x 1,5 x 1,2 | 9 | 120 | |
| charrette à foin | 3,6 x 1,8 x 2 | 1 | 600 | brique s'asseoir, deux places |
| balançoire | 1,6 x 1 x 3 | 1 | 100 | brique s'asseoir |
| croix de chemin | 1,2 x 1,2 x 1,9 | 1 | 200 | bras à 1,35 m, deux marches |
| barrière de pré | 5 x 0,2 x 1,2 | 1 | 120 | |
| ruche | 0,6 x 0,6 x 1 | 5 | 90 | |
| galerie: voie, arceaux, niche, éboulis, boîte d'Émile | 5 x 34 | 1 lot | 2 500 en tout | seule dans sa pièce |
| Gros Noyer | 8 x 8 x 7 | 1 | 1 200 | un vrai noyer: branche basse à l'est (2,4 m du sol, 3,8 m de long), sans tirage de cap ni de taille; remplace le chêne |
| muret de cimetière (3 m, 5 m, angle) | 0,46 x 1 de haut | 18 | 20 et 36 (mesuré) | fabriqués; 4 bouts de 1 m avec le `muret` livré |
| rang de blé, 1,3 m de haut | module 1 m | tuiles | 60 | fusionné par tuile, comme le labour |

**Face aux budgets.** Par vue: 350 000 triangles et 200 appels, toutes passes comprises (`src/rendu/encre/reglages.ts`).
- Triangles: un écran ajoute au plus 3 000 triangles environ (le cimetière: 17 tombes), soit 1 % du budget. La voie du poste est déjà au-dessus du budget (612 563 au point tw3 à la vue par défaut, constat C70, lot J): le wagon y ajoute 900, sans changer l'ordre de grandeur, mais il ne règle rien.
- Appels, mesurés dans l'Atelier, vue de 28 m: cimetière complet, mur compris, 53 puis 137; wagon 47 puis 60, pour 200. Les stèles se posent donc une par une.
- Poids: 16 modèles et le lot de la galerie, 0,3 à 0,5 Mo estimés, à contrôler avec `tests/poids-paquet.test.ts`.
- Pixels: rien de transparent ni d'éclairé en plus dehors. Les trois lampes du tunnel sont dans une pièce seule.

## Ordre de construction recommandé

1. **Le wagon et la voie de garage** (C30): l'acte 2 y passe, premier manque rencontré.
2. **La dalle et le cimetière** (C31).
3. **La guérite, le signal, le fil** et les talus de la ligne morte (C33, C36): une seule reprise des contours de la zone T.
4. **Le tunnel** (C32): le plus gros morceau; il touche les contours, le graphe, le verrou V10 et `lits-de-voie.ts`. Après l'étape 3, qui fixe la zone.
5. **La croix de chemin** (C34), puis **la ferme** ouest et est (C34, C35), haies d'abord, meubles ensuite.
6. Refaire la mesure des vides sur la carte construite.

À ajouter au temps 2: **la pendule du quai repart** (scène `la-pendule-repart`, étape de la quête `la-minute-d-ecart`). Aujourd'hui elle montre 5 h 12 pour toujours, même réparée.

## Textes qui promettent un lieu

| Texte | Promesse | Dans ce plan |
|---|---|---|
| `scenes/le-wagon-oublie.json` | wagon, lierre, porte, bâtons à la craie | oui |
| `scenes/la-dalle-des-lacombe.json`, `dialogues/marthe-don-rosier.json` | dalle, dahlias, place nue | oui |
| `scenes/la-guerite.json` | étagère, gamelle, sifflet, calendrier, consigne | oui |
| `scenes/la-cachette-d-emile.json` | niches, éboulis, brume, escalier | oui |
| `dialogues/martial-quotidien.json` (l. 384 et 405) | arroser au cimetière, s'asseoir à la croix | le décor, oui; ses postes sont aux habitants (lot A) |
| `donnees/commun/carnet/carte-croix-de-chemin.json` | les blés à l'épaule de la croix | oui: le blé (1,3 m) touche le pied de la croix et arrive aux bras |
| `dialogues/paulin-*.json` | « mes bêtes » | non: aucun animal |
| `dialogues/rosalie-quotidien.json` (l. 169) | « les vaches du haut » | non |
| `dialogues/leon-quotidien.json` | sauter dans le foin de la grange | non: la grange n'a pas d'intérieur |

## Si le client veut des vaches et du miel (rien n'est dessiné)

1. **Vaches, modèle**: une vache animée (broute, marche, se couche, rumine), environ 1 500 triangles, deux robes; plus une barrière d'étable à la grange.
2. **Vaches, ce qui existe**: la basse-cour (`src/simulation/elevage/`) sait déjà loger, nommer, caresser une fois par jour et promener une espèce entre l'enclos et l'abri. Une vache est une espèce de plus et la grange un abri de plus.
3. **Vaches, à vérifier**: la promenade est réglée pour un petit enclos de poules; une bête de 2 m demande ses distances et ses obstacles.
4. **Le geste, brosser**: c'est la caresse existante avec une animation à soi. Petit.
5. **Le geste, rentrer le soir**: neuf. Ouvrir la barrière, marcher derrière à deux, refermer. C'est le vrai jeu à deux, et le plus gros morceau.
6. **Le lait**: un produit par jour, comme l'oeuf; un objet, deux ou trois recettes, un prix: lot économie.
7. **Miel**: la brique `gather` (geste, objet rendu, stock qui revient) suffit. Une ruche ouverte, un objet « miel », un enfumoir au besoin. Petit.
8. **Vides, haies retirées et étendue gardée** (mesuré, est de la ferme): 2 959 m² sans vache, 2 587 avec deux, 2 323 avec trois, une position chacune.
9. **Donc les vaches ne remplissent pas l'étendue à elles seules**: il faut aussi leur monde (abreuvoir au pré, râtelier, clôtures, étable), ou une partie des haies.
10. **Recommandation**: trois vaches au pré bas agrandi vers le sud, avec leur mobilier, le miel au rucher, et la haie des champs gardée.

## À régler au temps 2

- La caméra de la scène du wagon vise tw3 (63 ; 97,5): le wagon est au bord de l'image. Viser (69 ; 95): fichier des scènes, donc à la maître.
- Les saisons: blé, balles de foin et coquelicots toute l'année, ou selon la saison ? Voir les chiffres des deux cas plus haut.
- Les fiches `butoir-de-voie` et `pile-de-traverses` ne se chargent qu'à Hautefonte (série « ville », ADR 0029). Aubrune a ses fiches `heurtoir` et `traverses-empilees`.
- Le point de fouille du labour (ferme) aurait le même effet sur l'économie que ceux du ballast, retirés: à remplacer si la ferme se construit.
- Le frêne du pré bas se pose sans récolte, sinon le repère se fait couper.

## Relecture croisée

Faite le 28 décembre par un level-designer qui n'a pas dessiné ces plans. Calculé sur la première version: aucun élément dans l'eau, un bâtiment ou un chemin, aucun chevauchement. Ses 9 corrections sont appliquées: édicule en double retiré, escalier remis dans la deuxième niche, signal tourné vers le sud, levier et heurtoir dans leur sens, promesses que rien ne tenait retirées (roue vue du banc, pierre à prendre, caisse à gravir), une seule borne kilométrique. Quatre objets sans rôle ont été retirés, les haies réduites à une bande, le point d'eau rentré dans l'enclos, les planches nommées et agrandies. La version corrigée a été remesurée et regardée, mais pas relue une seconde fois.

Seconde relecture, par la maître (`docs/jeux/jeu-1/refonte/revues-aubrune-lots-2026-12-28.md`, KR05 à KR10): les deux cas des balles mesurés, un vrai noyer pour la balançoire, l'édicule tourné vers l'ouest, deux bancs rapprochés de ce qu'ils promettent, un mur au cimetière, le blé au pied de la croix.
