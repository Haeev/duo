# Aubrune: plan des ajouts (lot K, 28 décembre 2026)

Proposition à montrer au client avant toute construction. Rien ici n'est posé dans le jeu. Répond aux constats C30 à C36 de l'audit du 28 décembre 2026.

## Les planches

| Planche | Constats | Plus grand vide avant | après | Sol praticable avant | après |
|---|---|---|---|---|---|
| `secteur-voie.png` | C30 | 753 m² | 78 m² | 1 389 m² | 1 346 m² |
| `secteur-cimetiere.png` | C31 | 384 m² | 11 m² | 645 m² | 578 m² |
| `secteur-tunnel.png` (dehors), `secteur-tunnel-dedans.png` | C32 | 160 m² | 0 m² | 384 m² | 44 m² dehors, plus 170 m² environ dedans |
| `secteur-ligne-morte.png` | C33, C36 | 2 965 m² | 50 m² | 3 339 m² | 1 773 m² |
| `secteur-ferme-ouest.png` | C34, C35 | 2 321 m² | 62 m² | 3 729 m² | 2 834 m² |
| `secteur-ferme-est.png` | C34, C35 | 5 896 m² | 104 m² | 8 722 m² | 6 031 m² |

Chaque planche porte, à l'échelle, chaque élément à sa place et dans son sens, puis par lieu: à voir, à faire, à ramasser, quête ou texte, pourquoi là. La raison de chaque élément est dans `ajouts.json` (94 éléments, 23 lieux).

**La mesure.** Un vide est une surface d'où l'écran du jeu (18 m sur 13,2 m au sol, soit 238 m²) ne montre ni objet, ni bâtiment, ni repère, ni eau. Les arbres semés, les rails et les haies ne comptent pas. Avant, on pouvait marcher plus d'une minute sans rien voir; après, le plus grand vide tient dans moins d'un demi-écran.
**Hors du lot, relevé au passage**: la même mesure trouve un vide de 12 110 m² dans la Côte (C). Il est couvert de bois semé, que la mesure ne compte pas; à regarder à part.

Refaire: `python3 -I mesurer_vides.py --json`, puis `python3 -I dessiner_ajouts.py`.

## Trois choix à faire valider

1. **Le tunnel devient un intérieur sombre** (recommandé) plutôt qu'un coteau creusé dehors: il y fait vraiment noir, le jeu sait déjà le faire, et l'on ne dessine que la galerie. Un coteau creux demanderait un rendu neuf et le soleil y entrerait à midi.
2. **Des lisières avancées**: talus de part et d'autre de la ligne morte, haies de bocage autour des champs et du pré bas. Le sol où l'on marche perd 5 152 m² dehors dans ces deux zones (sur 15 790). Sans elles, il faudrait une quarantaine d'éléments de plus, sans raison d'être. Si le client préfère garder toute l'étendue, garder les lisières actuelles et refaire la mesure.
3. **Ni vaches ni miel** dans ce plan. Paulin parle de « ses bêtes » et le rucher n'est qu'à regarder: les animaux animés et une récolte de miel sont un chantier à part.

## Modèles neufs à fabriquer

Triangles: estimation, par comparaison avec les modèles livrés (balustrade de 50, guérite proche de la cabane à outils: 336, fourgon à bagages: 680). Appels: un par exemplaire posé et par passe.

| Modèle | Taille (m) | Exemplaires | Triangles l'un | Remarque |
|---|---|---|---|---|
| wagon oublié | 7 x 2,6 x 3,4 | 1 | 900 | partir du fourgon livré (`luggage-van`): lierre, porte ouverte, craie |
| dalle des Lacombe | 2 x 2,6 x 1,2 | 1 | 300 | cinq noms, place nue, dahlias |
| stèle (3 formes) | 1 x 2 x 1,1 | 16 | 100 | |
| guérite | 2,6 x 2,2 x 2,8 | 1 | 600 | porte ouverte, étagère garnie |
| signal carré | 1 x 1 x 4,5 | 1 | 200 | damier rouge et blanc rouillé |
| poteau télégraphique | 0,3 x 1,2 x 6 | 5 | 120 | bouts de fil compris |
| essieu | 1,6 x 1 x 1 | 2 | 180 | |
| borne (3 textes) | 0,5 x 0,4 x 0,8 | 3 | 60 | |
| balle de foin | 1,5 x 1,5 x 1,2 | 9 | 120 | |
| charrette à foin | 3,6 x 1,8 x 2 | 1 | 600 | brique s'asseoir, deux places |
| balançoire | 1,6 x 1 x 3 | 1 | 100 | brique s'asseoir |
| croix de chemin | 1,2 x 1,2 x 2,8 | 1 | 200 | |
| barrière de pré | 5 x 0,2 x 1,2 | 1 | 120 | |
| ruche | 0,6 x 0,6 x 1 | 5 | 90 | |
| édicule de l'escalier | 2,4 x 2,4 x 2,6 | 1 | 400 | réemploie `stair-door-chained` pour la porte |
| galerie: voie, arceaux, niche, éboulis, boîte d'Émile | 5 x 34 | 1 lot | 2 500 en tout | seule dans sa pièce |
| rang de blé | module 1 m | tuiles | 60 | fusionné par tuile, comme le labour |

**Face aux budgets.** Par vue: 350 000 triangles et 200 appels, toutes passes comprises (`src/rendu/encre/reglages.ts`).
- Triangles: un écran ajoute au plus 3 000 triangles environ (le cimetière: 17 tombes), soit 1 % du budget. La voie du poste est déjà au-dessus du budget (612 563 au point tw3 à la vue par défaut, constat C70, lot J): le wagon y ajoute 900, sans changer l'ordre de grandeur, mais il ne règle rien.
- Appels: le point chargé est le cimetière, 20 objets, donc une quarantaine d'appels avec l'ombre. À mesurer là en premier; si besoin, livrer les stèles par rang de quatre (4 modèles posés au lieu de 16).
- Poids: une vingtaine de modèles, 0,3 à 0,5 Mo estimés, à contrôler avec `tests/poids-paquet.test.ts`.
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

## Relecture croisée

Voir la fin de ce fichier une fois la relecture faite.
