# Ce que la ferme coûterait (version 2)

## Les données

Pesé à l'octet par `peser_ferme.py`: la vraie chaîne du jeu refabrique Aubrune sur une copie. Fiches, places, horaires de Léon, Martial et Paulin, et deux dialogues compris. Marge avant la ferme: 10 246 octets.

| | Éléments | Octets ajoutés | Reste sous les 3,2 Mo |
|---|---|---|---|
| **Petite** (14 touffes d'herbe retirées) | 14 | **2 809** | 7 437 |
| Petite, herbes gardées | 14 | 9 251 | 995 |
| **Pleine** | 101 | **67 767** | dépasse de 57 520 |

Un objet pèse environ 470 octets: il est écrit dans `plan.json` et dans `carte.json`, avec sa raison.

**La pleine ne tient que si Aubrune est allégée comme Hautefonte** (ADR 0029: ne livrer que ce que le jeu lit). Gain mesuré: 658 346 octets sur les fichiers d'aujourd'hui, 701 300 avec la ferme. Les données feraient alors 2,59 Mo environ. À valider par l'architecte: une dizaine d'essais lisent le plan entier. La question 73 est chez le client.

## Le code à écrire

La pleine n'est **pas** livrable sans code neuf. Tailles à l'estime, à revoir par l'architecte.

| Code | Pour quoi | Taille | Au rendu | Sans lui |
|---|---|---|---|---|
| **La vache répond** | une oreille, la queue, un pas de côté quand on la trait ou la caresse | petite: une réaction de plus dans les gestes | une partie mobile par bête: 1 à 2 appels de dessin de plus, ombre comprise | on trait une statue: ne pas livrer, même la petite version |
| **Tête et queue au repos** | elles broutent, elles ruminent | petite, avec la précédente | la bête sort des meubles fusionnés; au plus 5 par écran, donc 10 appels sur 200 | acceptable couchée ou à l'étable seulement |
| **Du pré à l'étable** | à 8 h et 18 h 30, elles changent de place | option A, un fondu: petite. Option B, elles marchent, calculées depuis l'heure comme les poules (`animalSpots`), sans rien sauvegarder: moyenne | les mêmes appels | elles sautent d'un coup, et peuvent apparaître sur un joueur: ne pas livrer |
| **Sortir un joueur d'une stalle** | une vache solide arrive sur lui | petite: le jeu sait déjà débloquer un joueur coincé, à brancher | aucun | un joueur bloqué |
| **Les abeilles** | des points qui volent autour des ruches | petite | un seul lot de points, 1 appel | un rucher mort: à éviter |
| **La bouffée de fumée** | l'enfumoir | très petite: une forme de particule de plus | aucun de plus | pas de fumée; le geste reste juste |
| **Le toit qui s'efface** | voir qui trait dessous | très petite, si la règle des grands meubles suffit; à vérifier | aucun | le joueur disparaît sous le toit: ne pas livrer |
| **Se balancer à deux** | la planche va et vient, l'un pousse | moyenne: brique neuve, réseau | une partie mobile | ne pas poser la balançoire |
| **La rentrée des vaches** | le geste à deux (`gameplay.md`) | grosse: brique neuve, état sauvegardé, réseau, et l'option B | les mêmes appels | la ferme n'a pas de vrai geste à deux |

**Ordre conseillé.**
1. Une vache d'essai qui bouge, regardée à la caméra du jeu, de face, de dos et de loin.
2. La réponse au geste, le repos, l'option B, le toit, le déblocage, les abeilles: c'est la pleine, sans balançoire ni rentrée.
3. La rentrée des vaches, puis la balançoire.

## Les sons

Il reste **12 Ko** et 12 fichiers sous le budget des sons d'Aubrune (1 875 157 octets sur 1 887 436; 138 fichiers sur 150). Un effet court pèse 8 à 15 Ko: **il y a la place d'un seul.**

| Son | Priorité | Poids estimé |
|---|---|---|
| le lait dans le seau | 1 | 8 à 12 Ko |
| un meuglement, deux variantes | 2 | 20 à 30 Ko |
| le ronron des ruches, en boucle | 3 | 15 à 25 Ko |
| quatre cloches pour la rentrée | 4 | 20 à 30 Ko |
| **Total** | | **65 à 95 Ko** |

Il faut donc 50 à 85 Ko de plus, à prendre sur d'autres sons ou à demander au client. La pompe a déjà le sien.

## Les modèles

Triangles et poids estimés, à 80 octets par triangle (chaîne des décors); rien n'est fabriqué. Un fichier, `aubrune-ferme.glb`.

| Modèle | Taille réelle | Triangles | Petite | Pleine |
|---|---|---|---|---|
| vache debout (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 600 | 4 | 7 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut, entrées tournées de 45 degrés | 600 | 1 | 2 |
| vache couchée (`cow-lying`) | 2,3 m de long, 1 m de haut, tête levée | 600 |  | 4 |
| génisse (`heifer`) | 1,9 m de long, 1,15 m au garrot, licol compris | 500 |  | 2 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches, et d'où un enfant saute; creux à 45 cm | 240 |  | 14 |
| piquet au ruban rouge (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 |  | 6 |
| charrette à foin (`hay-cart`) | 3,6 x 1,8 m brancards compris, plateau à 80 cm | 600 |  | 2 |
| balançoire et son portique (`tree-swing`) | planche de 1,2 m à 45 cm du sol, portique de bois de 2,4 m | 100 |  | 1 |
| croix de chemin (`wayside-cross`) | 1,9 m de haut sur deux marches de 95 cm | 200 |  | 1 |
| étable, stalles et mangeoires (`cow-shed`) | 7 x 5 m, 3 m au mur, 2,2 m sur les poteaux; quatre stalles, une mangeoire à chaque bout | 520 |  | 1 |
| vantail de barrière (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 |  | 2 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 |  | 12 |
| haie vive (`hedge-row-5`) | 5 m, 1,5 m de haut: cinq modules de la haie livrée | 280 |  | 2 |

| | Poids estimé | Place libre: 361 Ko |
|---|---|---|
| Petite: une vache, un banc de ruches | 94 Ko | tient |
| Pleine: 13 modèles, 4 510 triangles | 352 Ko | **tient de justesse** |

- Si la vache d'essai dépasse 55 Ko, retirer la haie vive neuve et poser les modules de haie déjà livrés.
- Le vrai Gros Noyer (94 Ko) n'entre pas: le chêne en place reste.
- Une vache debout sert au pré et à l'étable. Le piquet et sa corde font partie de la pose dans la petite version.
- Vignettes du sac à dessiner: lait, miel, lait chaud.

## Ligne par ligne: petite

| Fichier | Octets |
|---|---|
| manifeste des modèles | 358 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/vache.json` | 300 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/vache.json` | 643 |
| carte.json (objets) | 329 |
| plan.json (objets) | -9 |
| **Total** | **2 809** |

`carte.json` et `plan.json` sont des soldes: 14 éléments ajoutés, 14 touffes retirées.

## Ligne par ligne: pleine

| Fichier | Octets |
|---|---|
| manifeste des modèles | 2 363 |
| `commun/meubles/ardoise-du-troupeau.json` | 711 |
| `commun/meubles/balancoire.json` | 332 |
| `commun/meubles/banc-de-ruches.json` | 604 |
| `commun/meubles/barriere-de-pre.json` | 262 |
| `commun/meubles/charrette-a-foin.json` | 341 |
| `commun/meubles/cloture-de-pre.json` | 263 |
| `commun/meubles/croix-de-chemin.json` | 511 |
| `commun/meubles/eau-des-abeilles.json` | 490 |
| `commun/meubles/epouvantail-des-delmas.json` | 484 |
| `commun/meubles/etable-ouverte.json` | 258 |
| `commun/meubles/genisse.json` | 310 |
| `commun/meubles/haie-vive.json` | 246 |
| `commun/meubles/meule-de-foin.json` | 334 |
| `commun/meubles/panneau-du-rucher.json` | 482 |
| `commun/meubles/piquet-a-ruban.json` | 602 |
| `commun/meubles/rang-a-biner.json` | 330 |
| `commun/meubles/vache-au-pre.json` | 309 |
| `commun/meubles/vache-couchee.json` | 325 |
| `commun/meubles/vache.json` | 300 |
| `commun/objets/lait-chaud-au-miel.json` | 208 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/recettes/lait-chaud-au-miel.json` | 521 |
| `commun/ressources/caresse.json` | 404 |
| `commun/ressources/rang-a-biner.json` | 352 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/vache.json` | 643 |
| carte.json (objets) | 23 170 |
| `lieux/aubrune/dialogues/margot-souvenir-lait.json` | 459 |
| `lieux/aubrune/dialogues/paulin-souvenir-ardoise.json` | 463 |
| horaires (Léon, Martial, Paulin) | 353 |
| plan.json (objets) | 30 473 |
| **Total** | **67 767** |

Pas dans ce total: les données de « La rentrée des vaches » (son écran, ses répliques), 2 000 à 4 000 octets estimés.
