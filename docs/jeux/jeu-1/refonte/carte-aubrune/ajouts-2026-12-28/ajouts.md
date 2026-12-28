# Aubrune: plan des ajouts (lot K, 28 décembre 2026)

Proposition à montrer au client avant toute construction. Rien ici n'est posé dans le jeu. Répond aux constats C30 à C36 de l'audit du 28 décembre 2026.

## Les planches

| Planche | Constats | Plus grand vide avant | après | Sol praticable avant | après |
|---|---|---|---|---|---|
| `secteur-voie.png` | C30 | 753 m² | 78 m² | 1 389 m² | 1 346 m² |
| `secteur-cimetiere.png` | C31 | 384 m² | 11 m² | 645 m² | 578 m² |
| `secteur-tunnel.png` (dehors), `secteur-tunnel-dedans.png` | C32 | 160 m² | 0 m² | 384 m² | 44 m² dehors, plus 170 m² environ dedans |
| `secteur-ligne-morte.png` | C33, C36 | 2 965 m² | 50 m² | 3 339 m² | 1 775 m² |
| `secteur-ferme-ouest.png` | C34, C35 | 2 321 m² | 132 m² | 3 729 m² | 2 838 m² |
| `secteur-ferme-est.png` | C34, C35 | 5 896 m² | 125 m² | 8 722 m² | 6 037 m² |

Chaque planche porte, à l'échelle, chaque élément à sa place et dans son sens, puis par lieu: à voir, à faire, à ramasser, quête ou texte, pourquoi là. La raison de chaque élément est dans `ajouts.json` (90 éléments, 23 lieux).

**La mesure.** Un vide est une surface d'où l'écran du jeu (18 m sur 13,2 m au sol, soit 238 m²) ne montre ni objet, ni bâtiment, ni repère, ni eau. Les arbres semés, les rails et les haies ne comptent pas. Avant, on pouvait marcher plus d'une minute sans rien voir; après, le plus grand vide fait un peu plus d'un demi-écran (132 m²).

Trois réserves:
- le gain vient pour beaucoup des lisières avancées: avec les mêmes objets et les lisières actuelles, il resterait 2 759 m² vides à l'est de la ferme, 813 sur la ligne morte et 755 à l'ouest de la ferme;
- une bêche compte autant qu'un wagon: sans les petits objets (bêche, coquelicots, bornes, points de fouille), le vide de l'est de la ferme remonte à 813 m². C'est le secteur le plus maigre;
- les trois points du tunnel (tu1, tu2, tu3) sortent du dehors: ils passent dans la galerie.

**Hors du lot, relevé au passage**: la même mesure trouve un vide de 12 110 m² dans la Côte (11 634 après ces ajouts), 272 m² vers (121 ; 110) et 207 m² vers (33 ; 122). La Côte est couverte de bois semé, que la mesure ne compte pas; à regarder à part.

Refaire: `python3 -I mesurer_vides.py --json`, puis `python3 -I dessiner_ajouts.py`.

## Trois choix à faire valider

1. **Le tunnel devient un intérieur sombre** (recommandé) plutôt qu'un coteau creusé dehors: il y fait vraiment noir, le jeu sait déjà le faire, et l'on ne dessine que la galerie. Un coteau creux demanderait un rendu neuf et le soleil y entrerait à midi.
2. **Des lisières avancées**: talus de part et d'autre de la ligne morte, haies de 2 à 3 m autour des champs et du pré bas, avec le champ voisin en décor derrière. Le sol où l'on marche perd 5 140 m² dehors dans ces deux zones (sur 15 790). Sans elles, il faudrait bien plus d'objets, sans raison d'être. Si le client préfère garder toute l'étendue, garder les lisières actuelles et refaire la mesure.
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
| essieu | 1,6 x 1 x 1 | 2 | 180 | |
| borne (2 textes) | 0,5 x 0,4 x 0,8 | 2 | 60 | |
| balle de foin | 1,5 x 1,5 x 1,2 | 9 | 120 | |
| charrette à foin | 3,6 x 1,8 x 2 | 1 | 600 | brique s'asseoir, deux places |
| balançoire | 1,6 x 1 x 3 | 1 | 100 | brique s'asseoir |
| croix de chemin | 1,2 x 1,2 x 2,8 | 1 | 200 | |
| barrière de pré | 5 x 0,2 x 1,2 | 1 | 120 | |
| ruche | 0,6 x 0,6 x 1 | 5 | 90 | |
| galerie: voie, arceaux, niche, éboulis, boîte d'Émile | 5 x 34 | 1 lot | 2 500 en tout | seule dans sa pièce |
| rang de blé | module 1 m | tuiles | 60 | fusionné par tuile, comme le labour |

**Face aux budgets.** Par vue: 350 000 triangles et 200 appels, toutes passes comprises (`src/rendu/encre/reglages.ts`).
- Triangles: un écran ajoute au plus 3 000 triangles environ (le cimetière: 17 tombes), soit 1 % du budget. La voie du poste est déjà au-dessus du budget (612 563 au point tw3 à la vue par défaut, constat C70, lot J): le wagon y ajoute 900, sans changer l'ordre de grandeur, mais il ne règle rien.
- Appels, mesurés dans l'Atelier, vue de 28 m: cimetière complet 53 puis 93, wagon 47 puis 49, pour 200. Les stèles se posent donc une par une.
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
| `donnees/commun/carnet/carte-croix-de-chemin.json` | les blés à l'épaule de la croix | oui |
| `dialogues/paulin-*.json` | « mes bêtes » | non: aucun animal |
| `dialogues/rosalie-quotidien.json` (l. 169) | « les vaches du haut » | non |
| `dialogues/leon-quotidien.json` | sauter dans le foin de la grange | non: la grange n'a pas d'intérieur |

## À régler au temps 2

- La caméra de la scène du wagon vise tw3 (63 ; 97,5): le wagon est au bord de l'image. Viser (69 ; 95): fichier des scènes, donc à la maître.
- Les saisons: blé, balles de foin et coquelicots toute l'année, ou selon la saison ?
- Les deux points de fouille du ballast portent la fiche `fouille-ballast`; celui du labour, une table à choisir.
- Le frêne du pré bas se pose sans récolte, sinon le repère se fait couper.

## Relecture croisée

Faite le 28 décembre par un level-designer qui n'a pas dessiné ces plans. Calculé sur la première version: aucun élément dans l'eau, un bâtiment ou un chemin, aucun chevauchement. Ses 9 corrections sont appliquées: édicule en double retiré, escalier remis dans la deuxième niche, signal tourné vers le sud, levier et heurtoir dans leur sens, promesses que rien ne tenait retirées (roue vue du banc, pierre à prendre, caisse à gravir), une seule borne kilométrique. Quatre objets sans rôle ont été retirés, les haies réduites à une bande, le point d'eau rentré dans l'enclos, les planches nommées et agrandies. La version corrigée a été remesurée et regardée, mais pas relue une seconde fois.
