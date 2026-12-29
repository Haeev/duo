# Briques et touche d'action (lot L2 pour le registre; L3 pour `relieve`)

Le moteur ne connaît aucun meuble. La touche d'action vise un objet visible (un meuble et ses briques de `donnees/commun/meubles/`, un objet au sol, un habitant) et appelle le comportement inscrit dans `registre.ts`.

| Fichier                                | Rôle                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `types.ts`                             | contrat: `BrickBehaviour` (`verb`, `gesture?`, `refuse`, `use`), `EntityBehaviour`, `Aim`, `Look`  |
| `registre.ts`                          | `BRICK_BEHAVIOURS` (par brique) et `ENTITY_BEHAVIOURS` (`pickup`, `talk`)                          |
| `visee.ts`                             | `aimOf(look, player)`: la cible, son verbe et son refus éventuel, fonction pure de l'état transmis |
| `geste.ts`                             | geste d'une action, lu sans rien modifier (lancement chez l'hôte, prédiction chez l'invité)        |
| `index.ts`                             | le système: intentions `act`, `use_brick`, `store_put`, `store_take`; fin des gestes; `player.aim` |
| `asseoir.ts`, `dormir.ts`, `ranger.ts` | briques `sit`, `sleep`, `store`                                                                    |
| `reveil.ts`                            | brique `alarm` d'un lit: couché, mettre ou couper le réveil d'un train d'avant l'aube              |
| `guichet.ts`                           | brique `desk`: parler par-dessus un guichet à qui le tient (test: `tests/guichet-tenu.test.ts`)    |
| `ramasser.ts`, `parler.ts`             | actions `pickup` (objet au sol, avec geste) et `talk` (habitant)                                   |
| `postures.ts`, `piles.ts`              | places assises ou couchées; piles dans des cases                                                   |

## Ajouter une brique

1. Schéma dans `src/donnees/schemas/briques.ts` et état dans `src/etat/briques.ts` (L0).
2. Un fichier ici qui exporte un `BrickBehaviour`: `refuse` est pur et ne lit que `Look` (il sert aussi à montrer la cible avant l'appui et à la prédiction de l'invité); `use` modifie l'état, appelle `sim.touch` pour chaque tranche touchée et émet ses événements; `gesture` rend un clip et une durée si l'effet doit attendre la fin d'un geste.
3. Une ligne dans `registre.ts`, un test court dans `tests/`.

Une brique déclarée sans comportement est inerte: son meuble n'est pas une cible. Intentions et événements propres à une brique: dans `intentions.ts` et `evenements.ts` de ce dossier.

## Règles de la visée

Portée et cône dans `reglages.json` (`reach`). À portée et dans le cône: d'abord ce qui sert l'outil en main (champ `tool` ou `tools` de la brique), puis ce qui peut servir, enfin ce qui est refusé (l'interface montre ce qui manque); à rang égal, le plus proche de l'axe du regard. Jamais de cible derrière un mur, ni sans objet. Assis, couché, en geste, en dialogue ou sur le marchepied: pas de cible, sauf couché son propre lit quand sa brique `alarm` a un réveil à proposer.

## L'appui: ce que l'écran montrait décide

- L'écran envoie sa cible (`target`), ce que la bulle proposait (`verb`) et le pas qu'il montrait (`tick`). `target: null`: aucune bulle. `target` absent: il ne peut rien en dire (son propre geste). Jugement: `appui.ts`.
- Un appui ne consomme jamais par surprise ce que l'on tient. Sans bulle, le plat en main ne se mange pas si une cible est là chez l'hôte, y sera au pas suivant ou y était il y a moins de `gestures.pickGraceSeconds` (0,3 s, comme pour un objet au sol), même si c'est elle qui a bougé. La bulle « Manger » clignote alors, comme pour tout appui perdu devant elle; passé ce délai, un appui neuf mange. Un appui daté sans cible (l'écran joue un geste que l'hôte a démenti) ne mange pas non plus. Un plat d'histoire, ou qu'une étape en cours attend et que l'habitant prendrait aujourd'hui (`quetes/attendus.ts`; les plats pris par un dialogue se lisent dans les fiches, `quetes/plats-attendus.ts`: rien à déclarer), ne se mange jamais à la touche: le refus dit « L'histoire en a besoin », tout de suite, puisqu'il n'a pas de bulle « Manger » à faire clignoter. Il se mange depuis le sac, dont le bouton « Manger » reste ouvert avec cette même raison dessous. La première fois sur une machine, un avis le dit: « Tu peux le manger depuis le sac. » (`interface/astuce-plat-garde.ts`). Une suite de fête au repos n'attend rien. La garde vaut aussi pour un œuf ou un radis ordinaire, mais seulement pendant l'étape d'histoire qui en demande un (décision du 2026-12-29). Ventre plein, c'est « plus faim » qui est dit, pas « gardé »: le sac refuserait aussi.
- Les petites demandes (le pain de Barnabé, les pommes de Colette, les mûres de Martial) ne gardent pas le plat (décision du 2026-12-29). Raison: elles sont facultatives, sans pénalité, et finissent à l'aube; garder un repas courant pour elles bloquerait la touche toute la journée, alors qu'un pain mangé se rachète.
- Un appui donné pendant son propre geste se perd, chez l'hôte comme chez l'invité, même reçu après la fin du geste.
- Après un geste de service (Midi pile), un appui neuf donné pendant le verrou de 300 ms se joue à sa fin (`entrees/commandes.ts`), si le joueur tient encore son poste et si la bulle (cible et mot) est restée la même. Écart voulu (2026-12-29): la cuisine de la maison garde l'ancienne règle, l'appui y est avalé. Son mini-jeu finit sur une carte de résultat: un appui retenu serait celui qui ferme la carte, et rouvrirait les fourneaux.
