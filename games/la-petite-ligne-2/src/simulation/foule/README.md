# Foule d'ambiance (ADR 0026)

Les passants d'une ville: une fonction pure de l'heure, de la graine de la partie et du fichier `donnees/lieux/<lieu>/foule.json`. Rien n'est sauvegardé ni transmis; l'hôte et l'invité calculent les mêmes passants. La simulation ne les lit pas: ils ne bloquent personne.

- `crowdAt(plan, day, minutes, rect, out)`: les passants présents dans `rect`, dans un tableau réutilisé. `prepareCrowd` prépare le lieu une fois par graine.
- `crowdDensity(crowd, zone, minutes)`: la densité d'une zone, la même pour les passants et pour la rumeur sonore.
- Rendu: `src/rendu/foule/` (une seule `InstancedMesh`, pas de côté devant les personnages). Page d'essai: `src/rendu/demo-foule/index.html` (rue de 14 m, 40 passants, `?foule=0` pour comparer).

## Ajouter une foule à un lieu (aucun code)

1. Lieu fabriqué depuis un plan: copier `donnees/_gabarits/foule.jsonc` en `donnees-src/lieux/<lieu>/foule.json` (sans les commentaires). Autre lieu: `pnpm nouveau foule foule <lieu>` écrit `donnees/lieux/<lieu>/foule.json`.
2. Une zone de densité par quartier: repères `{ minute, density }` (pointes, midi, soirée, nuit), en boucle sur minuit.
3. Un couloir par flux: des noms de nœuds du graphe du plan (`graph` de `carte.json`), jamais de coordonnées; entre deux nœuds voisins du fichier, le couloir suit l'arête du plan ou son plus court chemin. Une largeur (elle borne la bande sur une place), des passants par sens, la raison de chaque bout (porte, arrêt, quai, bord), un `pourquoi`.
4. Les trottoirs se lisent de la carte à chaque fabrication et à chaque chargement (`carte.ts`, `trottoirs.ts`): la bordure où la chaussée finit, la façade, l'autre chaussée, les meubles solides (arbre, banc) qu'on laisse de côté. `sides` (pour tout le couloir ou par tronçon) choisit le trottoir quand un seul est libre. `roadway` et `sidewalk` n'imposent une chaussée que sur une carte sans terrain (essais).
5. Rails: une voie de tram noyée dans la chaussée se traverse sur une arête piétonne du plan posée sur la chaussée (le passage piéton), jamais en la longeant; une voie ferrée (rail posé sur le ballast, nature `voie`) jamais.
6. Facultatif: `kinds` (types et allures), `windows` (vitrines), `stops` (arrêt de tram ou quai à un bout). Chaque bout sans porte a ses places (attente, départ, arrivée), réparties entre les couloirs qui y finissent (chacun ses places, prises par numéro de départ).
7. `pnpm lieu <lieu>`: le contrôle nomme le couloir et le tronçon: nœud absent, tronçon sans chemin, aucun trottoir libre d'un côté, file dans un mur, un meuble, sur une voie ferrée ou le long d'une voie de tram hors d'un passage.
8. Regarder: `pnpm atelier voir <lieu> --vue libre --cible x,y --largeur 28 --heure 08:00`.
9. Tests: `pnpm exec vitest run tests/foule.test.ts tests/foule-ville.test.ts`.

Couloirs à trottoirs: `trottoirs.ts` (chaque passant suit sa file, tourne aux coins sur elle, change de file en biais, sort d'une porte par son seuil; sa place dans la file et aux bouts suit son numéro de départ). Le rendu écarte en plus chaque passant en marche de ceux qui sont sur sa ligne (`rendu/foule/evitement.ts`, `crowdSpacing`). Plafond: le rendu cherche jusqu'à `gatherLimit` passants dans la vue et dessine les `cap` plus proches du milieu.

## Terrasses de café (aucun code, aucune liste)

`terrasses.ts`: des clients viennent par les couloirs, s'assoient, restent et repartent. Même fonction pure de l'heure et de la graine: rien n'est transmis.

1. Poser une table (`placement.family: "table"`) et des chaises (famille `siege`, brique `sit`) tournées vers elle, à 12,5 m au plus d'un immeuble à boutiques. C'est tout: la terrasse se reconnaît à ses meubles, et la vitrine la plus proche devient un café (`indices` de `devantures/cafe.json`).
2. Il faut un couloir de `foule.json` à moins de 16 m, en ligne libre jusqu'à la chaise, avec un bout sans arrêt de tram. Sinon la chaise reste vide (une cour fermée, par exemple).
3. Heures d'ouverture (7 h à 23 h), affluence, durées: `TERRACE` (`reglages.ts`). Un lieu donne les siennes dans `foule.json`: `"terraces": { "opens": 480, "closes": 1320, "pourquoi": "..." }` (minutes du jour; `keys` facultatif pour l'affluence).
4. Un joueur ou un habitant qui prend une chaise occupée (place tenue dans l'état partagé): le client s'écarte du côté opposé et repart à pied; qui venait vers cette chaise fait demi-tour (`SeatYields`).
5. Test: `pnpm exec vitest run tests/terrasses.test.ts`.

## Pendant une scène

Une scène fige l'heure du jeu, pas la rue. Les passants marchent alors en avance sur elle (`src/rendu/foule/avance.ts`), puis ralentissent un peu le temps qu'elle les rattrape. `crowdAtTime` reçoit cette horloge en dernier paramètre: la densité, les montées et les descentes de tram se lisent à l'heure du jeu, la marche à l'heure montrée. Sans ce paramètre, tout est à l'heure du jeu.

Limites connues:

- Après une reconnexion ou un rechargement dans les minutes qui suivent une scène, les deux écrans peuvent montrer des passants différents pendant le rattrapage (cinq minutes réelles pour une scène de 60 s). L'état partagé ne garde pas la durée des scènes: un champ comme les pauses du tramway (`TramState.pauses`) la fermera. Les passants ne touchent pas les joueurs. L'écart est mesuré par `tests/rendu/foule-pendant-une-scene.test.ts`.
- Les clients des terrasses restent à l'heure du jeu: ceux qui marchent s'arrêtent pendant la scène.
