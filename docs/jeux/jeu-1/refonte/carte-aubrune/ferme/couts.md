# Ce que la ferme coûterait (version 3)

## Les données

Pesé à l'octet par `peser_ferme.py`: la vraie chaîne du jeu refabrique Aubrune sur une copie. Fiches, places, horaires de Léon, Margot, Martial et Paulin, dialogues et prix de rachat compris. Marge avant la ferme, à la version 4cac8b51: **7 413 octets**.

| | Éléments | Octets ajoutés | Reste sous les 3,2 Mo |
|---|---|---|---|
| **Petite** (14 touffes d'herbe retirées) | 14 | **2 966** | 4 447 |
| Petite, herbes gardées | 14 | 9 408 | dépasse de 1 994 |
| **Pleine, étape 1** | 118 | **80 403** | dépasse de 72 989 |
| Pleine, toutes les étapes | 120 | 83 004 | dépasse de 75 590 |

Un objet pèse environ 470 octets: il est écrit dans `plan.json` et dans `carte.json`, avec sa raison.

**La pleine ne tient que si Aubrune est allégée comme Hautefonte** (ADR 0029: ne livrer que ce que le jeu lit). Gain mesuré: 658 346 octets sans la ferme, 707 787 avec la pleine. À valider par l'architecte: une dizaine d'essais lisent le plan entier. La question 73 est chez le client.

## Le code à écrire

Tailles à l'estime, à revoir par l'architecte. L'étape est celle où le code devient indispensable.

| Code | Étape | Pour quoi | Taille | Au rendu | Sans lui |
|---|---|---|---|---|---|
| **Des robes par bête** | 1 | Duchesse, Réglisse, Biscotte, Lune | petite: trois zones peintes dans le même modèle (fond, taches, raie), trois couleurs par bête | aucun modèle de plus | quatre vaches pareilles: ne pas livrer. Quatre modèles coûteraient 141 Ko de plus, hors budget |
| **Une taille par bête** | 1 | la génisse est la vache à 77 % | très petite | 39 Ko gagnés | un modèle de génisse, hors budget |
| **La vache répond** | 1 | une oreille, la queue, un pas de côté | petite: une réaction de plus dans les gestes | 1 à 2 appels de dessin de plus par bête | on trait une statue: ne pas livrer, même la petite |
| **Tête et queue au repos** | 1 | elles broutent, elles ruminent | petite, avec la précédente | au plus 5 bêtes par écran, 10 appels sur 200 | acceptable couchée ou à l'étable seulement |
| **Nourrir sans volée** | 1 | la brique `feed` dessine des pigeons quand elle ne connaît pas la volée | très petite: une volée « aucun » | aucun | des pigeons autour de la vache: ne pas livrer |
| **Du pré à l'étable** | 1 | à 8 h et 18 h 30, elles changent de place | un fondu: petite. Elles marchent, calculées depuis l'heure comme les poules: moyenne | les mêmes appels | elles sautent d'un coup: ne pas livrer |
| **Sortir un joueur d'une stalle** | 1 | une vache arrive sur lui | petite: le jeu sait déjà débloquer un joueur | aucun | un joueur bloqué |
| **Le toit qui s'efface** | 1 | voir qui trait dessous | très petite | aucun | le joueur disparaît: ne pas livrer |
| **Les abeilles** | 1 | des points autour des ruches | petite | 1 appel | un rucher mort: à éviter |
| **La bouffée de fumée** | 1 | l'enfumoir | très petite | aucun | pas de fumée; le geste reste juste |
| **La traite de Paulin** | plus tard | ses mains bougent, assis | une animation, puis une ligne dans son horaire | aucun | il est assis, immobile: le texte ne dit rien d'autre |
| **Le saut de Léon** | plus tard | il saute dans sa meule | une animation et un trajet court | aucun | il reste debout: le texte ne dit rien d'autre |
| **La rentrée des vaches** | 2 | le geste à deux | grosse: barrière tenue, ordre du soir, ruban, vaches appelées, état sauvegardé, réseau; elle exige que les vaches marchent | un ruban, 1 appel | la ferme n'a pas son vrai geste à deux |
| **Se balancer à deux** | 3 | la planche va et vient, l'un pousse | moyenne: brique neuve, réseau | une partie mobile | ne pas poser la balançoire |

**Deux essais du jeu à compléter à la pose:** celui des habitants doit connaître les faits `rue.lien.*`; celui du poids, le budget des modèles.

## L'ordre de livraison

1. **Une vache d'essai** qui bouge, avec ses quatre robes, regardée à la caméra du jeu, de face, de dos et de loin. Rien n'est livré au client.
2. **Étape 1: la ferme.** Les 118 éléments, le code marqué 1, nourrir, traire, le miel, la recette, les cadeaux et les ventes. Rien n'y parle de l'ardoise ni de la balançoire. 80 403 octets.
3. **Étape 2: la rentrée des vaches.** L'ardoise, la réplique de Paulin et le geste arrivent **ensemble**.
4. **Étape 3: la balançoire,** avec son mouvement.

L'ardoise, la balançoire, leurs fiches et la réplique pèsent 2 601 octets; s'y ajoutent 2 000 à 4 000 octets estimés pour les données de la rentrée. Les vides de chaque étape sont dans `plan.md`.

## Les sons

Il reste **12 279 octets** et 12 fichiers sous le budget des sons communs (1 875 157 octets sur 1 887 436; 138 fichiers sur 150). Le poids suit deux sons du jeu, mesurés: 3 500 octets par fichier, plus 8 000 par seconde.

| Son | Étape | Fichiers | Durée | Poids prévu |
|---|---|---|---|---|
| le lait dans le seau | 1 | 1 | 1 s | 11 500 |
| un meuglement, deux variantes | 1 | 2 | 1,6 s | 2 x 16 300 = 32 600 |
| le ronron des ruches, en boucle | 1 | 1 | 3 s | 27 500 |
| **Étape 1** | | 4 | | **71 600** |
| quatre cloches, une par vache | 2 | 4 | 0,8 s | 4 x 9 900 = 39 600 |
| **Total** | | 8 | | **111 200** |

**À demander au client: 100 000 octets de plus** (98 921 au juste), dont 60 000 pour l'étape 1 (59 321 au juste). Le nombre de fichiers tient: 146 sur 150. Sans accord, seul le lait entre.

## Les modèles

Triangles et poids estimés, à 80 octets par triangle; rien n'est fabriqué. Un fichier, `aubrune-ferme.glb`. **La place a baissé** depuis la version 2: 8 629 776 octets sur 8 912 896, il reste 276 Ko.

| Modèle | Taille réelle | Triangles | Petite | Pleine |
|---|---|---|---|---|
| touffe de trèfle (`clover-tuft`) | touffe de 60 cm, têtes roses; sèche et blonde en hiver | 60 |  | 25 |
| vache debout (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 600 | 4 | 7 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut, entrées tournées de 45 degrés | 600 | 1 | 2 |
| vache couchée (`cow-lying`) | 2,3 m de long, 1 m de haut, tête levée | 600 |  | 4 |
| génisse (`heifer`) | 1,9 m de long, 1,15 m au garrot, licol compris | 500 |  | 2 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 240 |  | 12 |
| piquet au ruban rouge (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 |  | 6 |
| charrette à foin (`hay-cart`) | 3,6 x 1,8 m brancards compris, plateau à 80 cm | 600 |  | 2 |
| balançoire et son portique (`tree-swing`) | planche de 1,2 m à 45 cm du sol, portique de bois de 2,4 m | 100 |  | 1 |
| croix de chemin (`wayside-cross`) | 1,9 m de haut sur deux marches de 95 cm | 200 |  | 1 |
| étable et mangeoires (`cow-shed`) | 8 x 5 m, 3 m au mur, 2,2 m sur trois poteaux au sud; pan de bois au nord et à l'ouest, rien à l'est ni au sud: la dernière vache a son flanc libre | 520 |  | 1 |
| vantail de barrière (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 |  | 2 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 |  | 12 |
| haie vive (`hedge-row-5`) | 5 m, 1,5 m de haut: cinq modules de la haie livrée | 280 |  | 2 |

| | Poids estimé | Place libre: 276 Ko |
|---|---|---|
| Petite: une vache, un banc de ruches | 94 Ko | tient |
| Pleine, tous les modèles ci-dessus: 4 570 triangles | 357 Ko | **dépasse de 81 Ko** |
| Pleine, étape 1 resserrée: 3 440 triangles | 269 Ko | tient, de 7 Ko |

**Resserrée ainsi:** la génisse est la vache en plus petit (500 triangles gagnés); la haie du rucher reprend les modules de haie livrés (280); les ruches passent à 450 (150) et la charrette à 500 (100); la balançoire attend l'étape 3 (100, soit 8 Ko). C'est la version à fabriquer. Si la vache d'essai dépasse 55 Ko, il faut un budget plus large.

La haie en modules remplace 2 éléments par une dizaine: environ 4 000 octets de données de plus, non pesés.

Vignettes du sac à dessiner: lait, miel, herbe, foin, goûter.

## Ligne par ligne: petite

| Fichier | Octets |
|---|---|
| manifeste des modèles | 358 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/vache.json` | 301 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/traite.json` | 644 |
| carte.json (objets) | 353 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 107 |
| plan.json (objets) | 15 |
| **Total** | **2 966** |

`carte.json` et `plan.json` sont des soldes: 14 éléments ajoutés, 14 touffes retirées.

## Ligne par ligne: pleine, étape 1

| Fichier | Octets |
|---|---|
| manifeste des modèles | 2 363 |
| `commun/meubles/banc-de-ruches.json` | 604 |
| `commun/meubles/barriere-de-pre.json` | 262 |
| `commun/meubles/biscotte.json` | 536 |
| `commun/meubles/charrette-a-foin.json` | 341 |
| `commun/meubles/cloture-de-pre.json` | 263 |
| `commun/meubles/comtesse.json` | 476 |
| `commun/meubles/croix-de-chemin.json` | 511 |
| `commun/meubles/duchesse.json` | 536 |
| `commun/meubles/eau-des-abeilles.json` | 490 |
| `commun/meubles/epouvantail-des-delmas.json` | 484 |
| `commun/meubles/etable-ouverte.json` | 258 |
| `commun/meubles/genisse.json` | 472 |
| `commun/meubles/haie-vive.json` | 246 |
| `commun/meubles/lune-couchee.json` | 472 |
| `commun/meubles/lune.json` | 524 |
| `commun/meubles/meule-a-foin.json` | 528 |
| `commun/meubles/meule-de-foin.json` | 334 |
| `commun/meubles/panneau-du-rucher.json` | 482 |
| `commun/meubles/piquet-a-ruban.json` | 602 |
| `commun/meubles/rang-a-biner.json` | 322 |
| `commun/meubles/reglisse.json` | 537 |
| `commun/meubles/trefle.json` | 310 |
| `commun/meubles/vache-sans-lait.json` | 489 |
| `commun/objets/foin.json` | 135 |
| `commun/objets/gouter.json` | 343 |
| `commun/objets/herbe.json` | 136 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/recettes/gouter.json` | 563 |
| `commun/ressources/rang-a-biner.json` | 516 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/traite.json` | 689 |
| `commun/ressources/trefle.json` | 682 |
| carte.json (objets) | 25 997 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 163 |
| `lieux/aubrune/dialogues/leon-cadeau-genisses.json` | 759 |
| `lieux/aubrune/dialogues/margot-cadeau-troupeau.json` | 1 030 |
| `lieux/aubrune/dialogues/margot-souvenir-lait.json` | 459 |
| `lieux/aubrune/dialogues/paulin-recette-comtesse.json` | 735 |
| horaires (Léon, Margot, Martial, Paulin) | 384 |
| plan.json (objets) | 34 506 |
| **Total** | **80 403** |
