# Ce qu'on fait à la ferme

Deux gestes nouveaux, vrais et courts: **traire** et **récolter le miel**. Le reste occupe les mains en passant. Rien n'est obligatoire, rien ne meurt, rien ne se perd si l'on ne vient pas.

## Les gestes

| Geste | Où, quand | Comment | Ce que ça donne | Version |
|---|---|---|---|---|
| **Traire** | petite: au pré, de 8 h à 18 h 30. Pleine: à l'étable, de 18 h 30 à 8 h | 6 coups accroupi, mains nues; une fois par jour et par vache | 1 lait | les deux |
| **Récolter le miel** | au rucher, printemps et été | 8 coups, un nuage gris d'enfumoir à chaque coup; tous les 7 jours et par banc | 2 miels | les deux |
| Caresser une bête | au pré, le jour | 1 coup, une fois par jour | rien: « Elle rumine, contente » | pleine |
| Biner un rang | dans le labour, toute l'année | 3 coups, tous les 3 jours | 1 grain, pour les poules | pleine |
| Lire un piquet, la charrue, la croix | partout | une carte de lecture | une phrase | pleine |
| S'asseoir | meules, charrette, balançoire, bancs | on y reste | du repos, une vue | bancs: les deux |
| Se rafraîchir | aux deux pompes neuves | comme à la pompe de la place | de l'hygiène | les deux |

**À deux.** Les coups des deux joueurs s'additionnent déjà: une vache se trait en 3 coups chacun au lieu de 6. Finir ensemble multiplie la récolte par 1,5, règle en place depuis les arbres. C'est une raison d'aller au rucher ensemble, jamais une obligation.

**Essayé** dans la vraie simulation, sur une copie du jeu portant les fiches: une vache donne 1 lait puis refuse; un banc de ruches donne 2 miels seul, 3 à deux; la nuit, le pré est vide. Les 72 essais lancés sur chaque version passent (données, accès, commerces, verrous, cuisine, friche).

## Pourquoi ce lait est à toi

Les bêtes sont aux Delmas. Paulin et Margot font l'autre traite; celle que tu fais t'est payée d'un bol. Une réplique de Margot suffit à le dire (pleine). Ton de Paulin: « Non. ... Bon. Elle se laisse faire. Prends le bol. »

Les piquets au ruban rouge viennent de l'histoire (Margot les noue, Paulin n'en parle pas): leurs textes ne disent jamais qui fait le nœud, c'est un secret à découvrir.

## Ce que ça rapporte

**Pas un centime.** Le lait, le miel et le lait chaud au miel ne se vendent nulle part, comme le pot-au-feu ou la tartine.

| Objet | À quoi il sert | Faim |
|---|---|---|
| Lait | se boit, se cuisine, s'offre | 1 |
| Miel | se mange, se cuisine, s'offre | 2 |
| Lait chaud au miel (pleine): 2 laits et 1 miel, au réchaud, pour deux | rend le souffle, comme le pain | 3 |

## La maison ne va pas plus vite

Le cahier dit désormais 19 (troisième pièce) et 32 (étage), décision du client du 29 décembre. (Le fichier du cahier, sur cette branche, écrit encore 21 et 34.) Recalculé par `economie_aubrune.py --avec-cueillette --jeu <copie>`, duo médian:

| | Troisième pièce | Étage |
|---|---|---|
| Aujourd'hui | 19 | 32 |
| Avec la petite version | 19 | 32 |
| Avec la pleine | 19 | 32 |

Le duo tranquille (24 et 41) et l'appliqué (19 et 30) ne bougent pas non plus.

**Le vrai risque est la faim, pas la vente.** Le script ne voit pas qu'un lait gratuit remplace un pain acheté. Essai à part, en baissant le pain dans le modèle:

| Pains économisés par jour, à deux | Troisième pièce | Étage |
|---|---|---|
| 0,6 | 19 | 32 |
| 0,7 | 19 | **31** |

D'où des aliments très peu nourrissants. Au mieux (tout récolté à deux, chaque jour), ils remplacent 0,4 pain par jour dans les deux versions. **Ne pas monter la faim du lait au-dessus de 1** sans refaire ce calcul. Vendre le lait est à écarter aussi: 2 € de plus par jour suffisent à avancer l'étage au jour 31.

## Avec quelles briques

Tout ce qui précède marche avec l'existant: `harvest` (traire, miel, caresser, biner), `sit`, `read`, `relieve`, et la condition d'heure `time_is` pour les vaches du jour et du soir.

**Ce qui manque, si on le veut:**

| Manque | Aujourd'hui | Ce qu'il faudrait |
|---|---|---|
| **Mener les bêtes** | elles changent de place à l'heure dite | une brique neuve: les vaches suivent un trajet donné quand un joueur marche derrière, un second tient la barrière. C'est le vrai jeu à deux, et le plus gros morceau (code, réseau, sauvegarde) |
| **Ouvrir et fermer la barrière** | la brique `open` est déclarée mais n'a aucun comportement | l'écrire dans `simulation/briques/`; elle servira à toutes les portes |
| **L'enfumoir en main** | aucun outil de ce genre (`TOOL_KINDS`) | ajouter un outil au schéma, son objet et sa prise en main. En attendant, la fumée est un effet du geste |
| **Une vache qui marche et broute** | la basse-cour calcule où sont ses bêtes (`animalSpots`), mais aucun rendu ne les dessine dehors | brancher ce calcul au rendu, avec une animation |
| **Nourrir une vache** | la brique `feed` fait venir des oiseaux | un groupe « vache » dans le rendu |

## Ce qui peut rester immobile

Le mouvement de la tête et de la queue est au rendu. Sans lui, les vaches ne bougent pas du tout.

| Situation | Immobile, acceptable ? | Pourquoi |
|---|---|---|
| Vache couchée, au pré | **oui** | une vache qui rumine bouge à peine: c'est la pose à préférer |
| Vaches de l'étable, le soir | **oui** | tête à la mangeoire, sous le toit, vues de dos |
| Vache debout qui broute, vue en passant | oui, une ou deux par écran | à la vue du jeu, on la croise en quelques secondes |
| Vache que l'on trait ou caresse | **non** | on la touche, elle doit répondre: au moins une oreille ou la queue à la fin du geste |
| Plusieurs bêtes debout, même pose, même sens | **non** | cela se lit comme des statues. Le plan varie déjà les sens; il faut aussi varier les poses |
| Vache debout regardée depuis un banc | **non** | on reste, on regarde, rien ne vient: le banc du noyer fait face au pré |
| Changement de place à 8 h et 18 h 30 | **non**, si un joueur regarde | attendre qu'aucun joueur ne voie la bête, ou un fondu |
| Ruches | oui | mais il faut des abeilles: quelques points qui volent, au rendu |

**Recommandation.** Le mouvement de la tête et de la queue vient avec le troupeau, pas après. S'il n'est pas prêt, poser la moitié des bêtes couchées et garder debout celles que l'on voit en passant.

**Pourquoi pas la brique `shelter` du poulailler ?** Elle loge, nomme et nourrit des bêtes, mais dans un écran: rien ne se verrait au pré, et son enclos ne dépasse pas 20 m. Elle ne remplit donc pas la ferme.

**Recommandation:** livrer d'abord sans brique neuve. « Mener les bêtes » vient ensuite, si le client aime le lieu.
