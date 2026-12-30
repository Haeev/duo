# Ce qu'on fait à la ferme (version 2)

Deux gestes simples, **traire** et **récolter le miel**, et un vrai moment à deux, **la rentrée des vaches**. Rien n'est obligatoire et rien ne meurt.

## La rentrée des vaches: le geste à deux

Le soir, de 17 h à 18 h 30, on peut rentrer le troupeau soi-même.

1. **L'un tient la barrière.** Elle retombe si on la lâche: il ne peut pas aller au pré. Au poteau, une ardoise que lui seul lit: « Ce soir: d'abord celle qui a une oreille noire, puis la tachetée, puis la têtue, puis l'autre. »
2. **L'autre est au pré.** Il voit les vaches de près, leurs taches, leurs oreilles, leur humeur, mais pas l'ordre. Il en touche une: elle part vers la barrière.
3. **Ils se parlent.** « L'oreille noire, laquelle c'est ? » « Celle qui te tourne le dos. »
4. **Mauvaise vache:** elle s'arrête, regarde les deux joueurs, et retourne brouter. On recommence avec une autre. Ni chronomètre, ni punition.
5. **Bon ordre:** chaque vache a une cloche d'une note. Rentrées dans l'ordre, elles jouent un petit air en marchant vers l'étable.

**Pourquoi il faut être deux:** celui qui sait ne peut pas bouger, celui qui peut bouger ne sait pas. **Pourquoi c'est plaisant:** on se décrit des vaches à voix haute, on se trompe, et la réussite s'entend. L'ordre change chaque soir.

Rien à gagner, sinon l'air et le plaisir. Si personne ne vient, les vaches rentrent seules à 18 h 30. **C'est du code neuf** (`couts.md`). Avant lui, l'ardoise se lit déjà: c'est une promesse, à ne poser qu'avec le geste.

## Les autres gestes

| Geste | Où, quand | Comment | Ce que ça donne |
|---|---|---|---|
| **Traire** | pleine: à l'étable, 18 h 30 à 8 h. Petite: au pré, toute heure | 6 coups au flanc, une fois par jour et par vache; des gouttes blanches | 1 lait. « Un bol pour toi, le reste à Paulin » |
| **Récolter le miel** | au rucher, printemps et été | 8 coups, tous les 7 jours et par banc | 2 miels |
| Écouter les ruches | pleine: quand il n'y a rien à récolter, l'hiver aussi | un appui | une phrase: « Un ronron, tout bas » |
| Caresser une bête | pleine: au pré et au pré bas, jour et nuit | un coup, une fois par jour | « Elle rumine, contente » |
| Biner | pleine: dans le labour, sauf l'hiver | 3 coups, tous les 3 jours | un rang propre, rien d'autre |
| Lire | pleine: piquets, panneau, épouvantail, croix, eau des abeilles | un appui | une phrase |
| S'asseoir | bancs, meules, charrettes | on y reste | une vue, toujours nommée dans le plan |
| Se débarbouiller | aux deux pompes neuves | comme à la pompe de la place | de l'hygiène. L'auge de la pompe est pour les bêtes; le joueur ne la remplit pas |
| Se balancer | pleine, plus tard | deux places, l'un pousse | du code neuf: pas de balançoire avant lui |

Traire et récolter vont plus vite à deux: les coups s'additionnent, et finir ensemble multiplie la récolte par 1,5. C'est agréable, mais on peut le faire seul.

## Ce qui peut rester immobile

| Situation | Immobile ? | Pourquoi |
|---|---|---|
| vache couchée | **oui** | une vache qui rumine bouge à peine: quatre bêtes sur neuf dehors sont couchées |
| vache debout, vue en passant | une ou deux par écran | on la croise en quelques secondes |
| vache que l'on trait ou caresse | **non** | elle doit répondre |
| vache regardée depuis un banc | **non**, sauf couchée | le banc du noyer regarde une vache couchée |
| changement de place sous les yeux | **non** | elles marchent, ou un fondu |
| ruches | oui | mais avec des abeilles |

## Ce que ça rapporte, et la maison

**Pas un centime.** Lait (1 point de faim), miel (2) et lait chaud au miel (3, et du souffle) ne se vendent nulle part. Biner ne donne plus de grain.

| Duo médian, cueillette comprise | Troisième pièce | Étage |
|---|---|---|
| Décision du client | 19 | 32 |
| Avec la petite | 19 | 32 |
| Avec la pleine | 19 | 32 |

Le script ne voit pas qu'un aliment gratuit remplace du pain. Essai à part: jusqu'à 0,6 pain économisé par jour à deux, rien ne bouge; à 0,7, l'étage passe au jour 31. Au mieux, tout récolté à deux chaque jour, la ferme économise moins de 0,4 pain. **Ne pas nourrir davantage** sans refaire ce calcul.

## Les briques

- **Existantes:** `harvest`, `read`, `sit`, `relieve`, et les conditions d'heure, de saison et d'histoire. Les fiches écrites avec elles se chargent sans erreur.
- **Manquantes:** la réaction et le mouvement des bêtes, leur trajet, la barrière tenue, la balançoire, les abeilles, la bouffée de fumée, l'enfumoir en main. Détail et taille dans `couts.md`.
- **Pas la brique `shelter`** du poulailler: ses bêtes vivent dans un écran, rien ne se verrait au pré.
