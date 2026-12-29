# Habitants

Un habitant vit si sa fiche a un bloc `life` (schéma `src/donnees/schemas/vie-habitant.ts`, gabarit commenté `donnees/_gabarits/habitant.jsonc`). Sans `life`, il reste planté à `stands`. Le moteur ne nomme aucun habitant.

| Fichier       | Rôle                                                                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`    | le système: présence, planning, marche, places assises, regard, bonjour, réactions; intention `give_gift`                                                |
| `planning.ts` | ligne en cours (heure, jour de la semaine, météo, saison, conditions d'histoire), but exact (point, place assise, devant ou derrière un meuble)          |
| `chemins.ts`  | trajet sur le graphe des chemins de la carte (`map.graph`: nœuds et arêtes du plan) ou, à défaut, A* sur la grille; d'une pièce à l'autre par les portes |
| `presence.ts` | regard, premier bonjour du jour, réactions déclarées, cadeaux                                                                                            |
| `rentrer.ts`  | rentrer chez soi (poste `indoors`, présence `inside`) et en ressortir sur le pas de sa porte                                                             |
| `lecture.ts`  | lecture pure pour le rendu, l'interface et les commerces: `villagerView`, `isShopOpen`, `hasSomethingFor`                                                |
| `valider.ts`  | contrôle au chargement (branché dans `donnees/valider.ts`)                                                                                               |
| `reglages.ts` | valeurs de jeu (marche 1,4 m/s, rayons, fréquences, points des cadeaux)                                                                                  |

## Règles

- **Planning**: la première ligne qui convient l'emporte. Les lignes sans filtre couvrent les 24 heures (contrôlé), et à 3 h il est chez lui (`home`). Le jour 1 est un lundi; une saison dure `clock.seasonDays` jours, en partant du printemps.
- **Jamais dans le vide**: une ligne se tient à un point de la carte, sur une place d'un meuble à brique `sit` (même placement que la brique), ou devant ou derrière un meuble. Deux personnages ne s'arrêtent jamais sur la même place: un point déjà tenu par un autre habitant, ou visé par un autre qui y marche encore (deux plannings au même point à la même heure), et il prend une place libre de la couronne autour (`spread`; test `tests/deux-au-meme-point.test.ts`).
- **Descente dégagée**: aucun poste à moins de `arrivalClearance` (2,2 m) du point d'arrivée des joueurs (`station.arrival`); un poste trop proche est repoussé sur ce cercle, dans son propre sens, ou derrière les joueurs s'il tombe sur le point même (première place libre parmi `arrivalClearanceSteps`).
- **Retour au poste**: à plus de `returnDistance` de son but sans trajet (mené ailleurs par une scène, poussé), il y retourne à pied à la relecture suivante du planning; jamais pendant une scène, une conversation ou assis.
- **Commerces**: une ligne `shop` ouvre le commerce quand le commerçant est arrivé à son poste (`isShopOpen`). Un commerçant sans `life` suit les heures du commerce.
- **Mémoire** (faits datés, lisibles par la condition `remembered`): `habitants.<id>.salut.j<n>` (bonjour du jour), `habitants.<id>.cadeau.j<n>` (dernier cadeau, valeur: l'objet), `habitants.<id>.cadeaux.j<n>` (compteur), `habitants.<id>.adore.j<n>`, `habitants.<id>.arrive`, `habitants.<id>.parti`. L'amitié passe par `dialogues/amitie.ts` (`addBond`).
- **Train**: `arrives` faux, il attend hors de la carte (`offstage`, ni visible ni visable); vrai, il descend au point d'arrivée de la gare et marche jusqu'à son poste. `leaves`: il monte dans sa rame, ou rentre à pied (plus bas).
- **Conversation**: on lui parle, il s'arrête et écoute; si sa ligne de planning change pendant ce temps, il reprend son trajet à la fin de la conversation (debout, `stand`, en attendant).
- **Économe**: à plus de `nearRadius` des deux joueurs, un pas sur `farEveryTicks`; le planning se relit tous les `planEveryTicks`. Chemins et minuteries ne sont pas dans l'état: à la reprise d'une sauvegarde ou au retour dans le lieu, chacun est posé à son poste du moment.

## Planning vers un intérieur (recette)

1. Le poste est un point ou un meuble d'un intérieur du lieu (`interieurs/<id>.json`): `{ "point": "<point>" }`, `{ "object": "<comptoir>", "side": "behind" }`, `{ "seat": "<chaise>" }`, ou `{ "bed": "<lit>" }` (brique `sleep`, posture `lie`).
2. Rien d'autre: `findRoute` découpe le trajet par pièce et franchit les portes (`lieux/traversee.ts`, même seuil que les joueurs); l'événement `villager_door` part à chaque porte.
3. La nuit au lit: `home` est un point de la même pièce que le lit (contrôlé à 3 h).
   - La nuit chez lui sans intérieur visitable (son logis est à l'étage, ou sa maison n'a pas d'intérieur): `{ "indoors": "<bâtiment>" }` et `home` nomment le même bâtiment de la carte. Il marche jusqu'au pas de sa porte (`doorstep` de la façade) et rentre: présence `inside`, hors de la carte comme un absent (ni dessiné, ni visable, ni à son comptoir, ni dans les bulles; son étage s'éclaire). Il ressort sur le pas de la porte à la ligne suivante (deux lignes de suite dans le même bâtiment: il reste dedans), quand il repart par le train, ou quand une scène le fait marcher (`rentrer.ts`). Rentré à la sauvegarde: posé à son poste à la reprise. Test court: `tests/planning-chez-soi.test.ts`.
4. Un joueur dans son lit ou sur sa chaise: l'habitant reste debout à côté.
5. Une scène qui le fait venir (`walk`) le sort d'abord par la porte; le coup d'œil des quêtes (`glanceTarget`) montre la porte à prendre quand le but est dans une autre pièce.
6. Test court: `tests/planning-interieur.test.ts` (chambre factice, facteur du gabarit).

## Attendre en regardant quelque part (recette)

1. Dans la ligne du planning: `"at": { "point": "quai", "facing": "north" }` (`north`, `east`, `south`, `west`). Sans `facing`, il garde le sens où il est venu.
2. Rien d'autre: il se tourne en arrivant, suit du regard un joueur qui passe, puis reprend son cap.
3. Test court: `tests/habitants-depart-et-regard.test.ts`.

Départ (`leaves`, `depart.ts`). Règle: un congé « train » exige une rame à quai ce jour-là, et `leaves` devient vrai trois à dix minutes de jeu avant qu'elle parte, le temps de marcher jusqu'au marchepied (Rosalie, le samedi: `leaves` à 14 h 36, la rame part à 14 h 40). Le chargement le contrôle sur une année de calendrier (`valider-depart.ts`): ni rame ni congé à pied, ou moins de `boardingMinutes` avant qu'elle parte, et le jeu refuse la fiche en nommant le jour et l'heure. Une rame appelée par une scène attend qui doit y monter.

- Rame à quai: il prend congé (`life.farewell`, sinon une phrase commune; `talk_ended` avec `farewell: 'train'`) et y monte.
- `farewell` et `leavesOnFoot.says` prennent une phrase, ou des variantes (`says`, `when` facultatif): la suivante à chaque départ (`habitants.<id>.departs`, `talk_ended.turn`), parmi celles dont `when` est vrai.
- Pas de rame ce jour-là (un soir de fête): il s'en va à pied vers `life.leavesOnFoot.at` (un bâtiment ou un point), avec sa phrase `says` (`farewell: 'foot'`). De même si la rame repart pendant qu'il marche vers elle.
- Il ne s'efface sur place que si l'heure a sauté (nuit dormie, partie rechargée) ou si aucun joueur n'est près.
- Pendant qu'il s'en va, on ne lui parle plus et il ne reçoit plus rien (`isLeaving`); la touche lui fait redire son congé, que lisent aussi les joueurs à moins de `farewellRadius` quand il est appelé (ni en conversation avec un autre, ni pendant une scène; caché par un écran ouvert, il se lit à sa fermeture); un guichet qu'il tient ferme dès l'appel.
- Partie rouverte: qui était là y reste jusqu'à son départ, même si sa rame est repartie. Tests: `tests/habitants-conge.test.ts`, `tests/habitants-reouverture.test.ts`.

## Pour le rendu (lecture seule, chez l'hôte et l'invité)

`villagerView(look, id)`: `visible`, `pose` (`stand`, `walk`, `sit`, `lie`: couché sur le meuble `seat`, comme un joueur sur la brique `sleep`), `activity`, `gesture` (clip en boucle à son poste), `emote` (onomatopée en cours), `gaze` (joueur 0 ou 1, ou identifiant d'un habitant: la tête suit). Position, cap et vitesse: `body`, canal rapide. Événements: `villager_greeted`, `villager_reacted`, `villager_gift`, `villager_door`, `villager_arrived`, `villager_left`.
