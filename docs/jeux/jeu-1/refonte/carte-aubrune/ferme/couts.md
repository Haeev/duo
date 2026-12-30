# Ce que la ferme coûterait (version 4)

## Les données

Pesé à l'octet par `peser_ferme.py`: la vraie chaîne du jeu refabrique Aubrune sur une copie. Marge avant la ferme, à la version 4cac8b51: **7 413 octets**.

| | Éléments | Octets ajoutés | Reste sous les 3,2 Mo |
|---|---|---|---|
| **Petite** (14 touffes d'herbe retirées) | 14 | **3 074** | 4 339 |
| Petite, herbes gardées | 14 | 9 516 | dépasse de 2 102 |
| **Pleine, étape 1** | 135 | **111 672** | dépasse de 104 258 |
| Pleine, étapes 1 et 2 | 136 | 113 164 | dépasse de 105 750 |

La pleine a grossi de 30 000 octets depuis la version 3: plus d'éléments, la soirée de brume, les cadeaux, les fiches des bêtes nommées. **Elle ne tient que si Aubrune est allégée comme Hautefonte** (ADR 0029). Gain mesuré: 658 346 octets sans la ferme, environ 716 000 avec la pleine. La question 73 est chez le client.

**Une autre limite est presque atteinte:** un lieu admet 400 meubles avec lesquels on agit (`PLACE_BRICK_OBJECTS_MAX`). Aubrune en aurait **398** à l'étape 1 et 399 à l'étape 2. Il ne resterait qu'une ou deux places pour tous les autres lots d'Aubrune. Le manager étudie cette limite: rien n'est retiré, rien n'est relevé ici.

**La ferme en ajoute 92** à l'étape 1, un de plus à l'étape 2 (l'ardoise). La petite en ajoute 14. Aubrune en a 306 aujourd'hui.

| Ce que l'on y fait | Meubles à briques | Nombre |
|---|---|---|
| Nourrir | les neuf bêtes et le veau | 10 |
| Traire, récolter le miel | quatre vaches à l'étable, deux bancs de ruches | 6 |
| Cueillir, ramasser, couper, fouiller | 11 noisetiers, 8 tas de pierres, 6 taupinières, 5 trèfles, 4 saules, 3 liserons, 3 ronces, 3 meules, fumier, laisse de crue | 45 |
| S'asseoir | 11 bancs, tabouret, meule de Léon | 13 |
| Se débarbouiller | deux pompes | 2 |
| Lire, regarder, sonner | 6 piquets, 3 nichoirs, herse, croix, épouvantail, eau des abeilles, panneau, quai, cloche | 16 |

**Onze pourraient n'être que du décor,** sans brique: les 3 nichoirs, la herse, la croix, l'épouvantail, l'eau des abeilles, et 4 des 6 piquets (le premier et le dernier gardent leur phrase). On les verrait encore, on ne les lirait plus. Aubrune descendrait à 387. **Le prix:** 49,1 % d'écrans sans rien à faire au lieu de 40,0 %, mais 62,1 % au lieu de 62,0 % quand on ne compte pas la lecture: on perd des phrases, pas du jeu. Avec les pistes de `plan.md`, on revient à 39,4 %, pour 390 meubles.

**À garder:** le quai et la cloche (la sortie du gué, la soirée de brume), le panneau (il prévient avant les ruches), le dernier piquet (Paulin y attend).

## Le code à écrire

Tailles à l'estime, à revoir par l'architecte.

| Code | Étape | Pour quoi | Taille | Au rendu | Sans lui |
|---|---|---|---|---|---|
| **Robe et taille par bête** | 1 | neuf bêtes et un veau tirés de deux modèles | petite: trois zones peintes dans le modèle (fond, taches, raie), trois couleurs et une échelle par fiche | aucun modèle de plus | des vaches pareilles: ne pas livrer |
| **Le lait crémeux** | 1 | la bête nourrie la veille ou le jour même donne un autre lait | très petite: la brique de récolte lit un fait et sa date | aucun | nourrir ne sert plus après les cadeaux: ne pas livrer |
| **Nourrir sans volée** | 1 | la brique `feed` dessine des pigeons quand elle ne connaît pas la volée | très petite | aucun | des pigeons autour de la vache: ne pas livrer |
| **Le repas à deux** | 1 | nourrie par les deux en moins de 10 secondes, elle meugle et secoue sa cloche | très petite: le jeu le détecte déjà (`together`) | aucun | rien de propre au repas à deux |
| **La bête vous reconnaît** | 1 | lien 5: la tête se tourne vers toi. Lien 15: elle fait un pas | petite: lue du lien, calculée par chaque machine | la tête est une partie mobile: 1 appel par bête | rien ne change à vue: les textes n'en promettent rien |
| **La vache répond et vit** | 1 | tête et queue, au repos et quand on la trait | petite | 1 à 2 appels par bête, 5 bêtes au plus par écran | on trait une statue: ne pas livrer |
| **La corde** | 1 | un trait du piquet au licol | très petite | un lot de lignes, 1 appel | des bêtes immobiles sans raison: ne pas livrer |
| **Du pré à l'étable** | 1 | à 8 h et 18 h 30 | un fondu: petite. Elles marchent: moyenne, avec la sortie à reculons | les mêmes appels | elles sautent d'un coup: ne pas livrer |
| **Sortir un joueur d'une stalle** | 1 | une vache arrive sur lui | petite | aucun | un joueur bloqué |
| **Le toit qui s'efface** | 1 | voir qui trait dessous | très petite | aucun | le joueur disparaît: ne pas livrer |
| **Le vantail décalé** | 1 | ouvert, il tombe sur son gond | très petite: un décalage de dessin par fiche | aucun | un écart de 70 cm au gond |
| **Les abeilles, la fumée** | 1 | un rucher vivant | petite | 1 appel | un rucher mort: à éviter |
| **La cloche de la cour sonne** | 1 | un son au geste « Sonner » | très petite; la cloche du bourg existe déjà | aucun | un texte seul |
| **La rentrée des vaches** | 2 | le geste à deux | **grosse**, détail ci-dessous | un ruban, 1 appel | la ferme n'a que la soirée de brume |
| **Le saut de Léon, la traite de Paulin** | plus tard | deux animations | moyenne | aucun | ils restent immobiles, et rien ne dit le contraire |

**La rentrée des vaches, pièce par pièce:** la barrière tenue, qui s'ouvre quand on la tient et retombe sinon (petite); **la lecture réservée**, la bulle « Lire » n'existant que pour celui qui tient (très petite: l'écran de lecture est déjà par joueur); le tirage du soir et la phrase (petite, règle écrite et éprouvée dans `ardoise.py`); la pose couchée des quatre laitières (aucun modèle de plus, `cow-lying` suffit); les vaches appelées et la file (moyenne); le fait « rentrées ce soir », que lisent la barrière, l'étable et la traite (petite).

## L'ordre de livraison

1. **Une vache d'essai,** avec ses robes, regardée à la caméra du jeu. Rien n'est livré au client.
2. **Étape 1: la ferme.** Tout le code marqué 1. **À dire au client:** un seul moment y exige les deux joueurs, la soirée de brume, et il ne se joue qu'une fois. Le reste va plus vite à deux, sans plus.
3. **Étape 2: la rentrée des vaches.** L'ardoise, la réplique de Paulin et le geste arrivent ensemble: 1 492 octets, plus 2 000 à 4 000 estimés pour ses données.

## Les sons

Rien n'est à demander au client avant relecture. Il reste **12 279 octets** et 12 fichiers sous le budget des sons communs. Poids prévus d'après deux sons du jeu: 3 500 octets par fichier, plus 8 000 par seconde.

| Son | Étape | Fichiers | Poids prévu |
|---|---|---|---|
| le lait dans le seau, 1 s | 1 | 1 | 11 500 |
| un meuglement, deux variantes de 1,6 s | 1 | 2 | 32 600 |
| le ronron des ruches, en boucle de 3 s | 1 | 1 | 27 500 |
| quatre cloches de 0,8 s | 2 | 4 | 39 600 |
| **Total** | | 8 | **111 200**, soit 98 921 de trop |

## Les modèles

Triangles et poids estimés, à 80 octets par triangle; rien n'est fabriqué. Un fichier, `aubrune-ferme.glb`. Place libre: 283 120 octets, 276 Ko.

| Modèle | Taille réelle | Triangles | Petite | Pleine |
|---|---|---|---|---|
| vache au piquet (`cow-tethered`) | la même vache, son piquet et sa corde | 590 | 4 |  |
| piquet et corde (`tether-stake`) | piquet de 60 cm, un tour de corde lovée au pied; la corde tendue est un trait dessiné par le jeu | 40 |  | 4 |
| touffe de trèfle (`clover-tuft`) | touffe de 60 cm, têtes roses; sèche et blonde en hiver | 60 |  | 8 |
| vache debout (robes et tailles par bête) (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 550 |  | 10 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut, entrées tournées de 45 degrés | 450 | 1 | 2 |
| vache couchée (`cow-lying`) | 2,3 m de long, 1 m de haut, tête levée | 500 |  | 4 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 200 |  | 4 |
| piquet au ruban rouge (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 |  | 6 |
| croix de chemin (`wayside-cross`) | 1,9 m de haut sur deux marches de 95 cm | 150 |  | 1 |
| saule têtard (`pollard-willow`) | tronc de 1,6 m, tête ronde, brins de 1,2 m; brins nus et orangés en hiver | 200 |  | 4 |
| noisetier (`hazel`) | cépée de 2,2 m; chatons en hiver, noisettes en automne | 160 |  | 15 |
| tas de fumier (`dung-heap`) | 1,9 m, 90 cm de haut, paille sur le dessus, une fourche plantée | 100 |  | 1 |
| herse (`harrow`) | cadre de 1,8 m, vingt dents, posé à plat | 100 |  | 1 |
| quai aux bidons (`milk-stand`) | plate-forme de 1,8 m à 60 cm du sol, trois bidons de 65 cm | 150 |  | 1 |
| cloche de Duchesse, à poser chez soi (`cow-bell-stand`) | cloche de 22 cm pendue à une potence de bois, à poser chez soi | 90 |  |  |
| étable (`cow-shed`) | 7 x 6 m, dans la largeur de la grange; 3 m au mur, 2,2 m sur deux poteaux au sud, à 2 m derrière les vaches; ouverte à l'est, à l'ouest et au sud | 380 |  | 1 |
| vantail de barrière (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 |  | 2 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 |  | 11 |

| | Triangles | Poids estimé | Place libre: 276 Ko |
|---|---|---|---|
| Petite | 1 040 | 81 Ko | tient |
| Pleine | 3 400 | 266 Ko | tient, de 10 Ko |

- **Ce qui sort depuis la version 3** (DQ08): la charrette à foin, la haie neuve, la génisse à part, la balançoire et son code. 1 480 triangles, 116 Ko.
- **Ce qui est repris du jeu:** nichoir, ronces, rocher, terre fouillée, laisse de crue, cloche, baratte, clôture courte, lanterne.
- La marge est mince: si la vache d'essai dépasse 55 Ko, la herse et la croix sortent les premières.
- Vignettes du sac à dessiner: lait, lait crémeux, miel, herbe, foin, osier, noisettes, goûter, cloche, baratte.

## Ligne par ligne: petite

| Fichier | Octets |
|---|---|
| manifeste des modèles | 367 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/vache.json` | 310 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/traite.json` | 644 |
| carte.json (objets) | 380 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 107 |
| plan.json (objets) | 78 |
| **Total** | **3 074** |

`carte.json` et `plan.json` sont des soldes: 14 éléments ajoutés, 14 touffes retirées.

## Ligne par ligne: pleine, étape 1

| Fichier | Octets |
|---|---|
| manifeste des modèles | 3 091 |
| `commun/meubles/banc-de-ruches.json` | 604 |
| `commun/meubles/baratte-de-paulin.json` | 364 |
| `commun/meubles/barriere-de-pre.json` | 262 |
| `commun/meubles/barriere-ouverte.json` | 263 |
| `commun/meubles/biscotte-a-traire.json` | 316 |
| `commun/meubles/biscotte.json` | 470 |
| `commun/meubles/cloche-de-duchesse.json` | 368 |
| `commun/meubles/cloche-de-la-cour.json` | 514 |
| `commun/meubles/cloture-de-pre.json` | 263 |
| `commun/meubles/comtesse.json` | 476 |
| `commun/meubles/croix-de-chemin.json` | 511 |
| `commun/meubles/duchesse-a-traire.json` | 316 |
| `commun/meubles/duchesse.json` | 470 |
| `commun/meubles/eau-des-abeilles.json` | 490 |
| `commun/meubles/epouvantail-des-delmas.json` | 484 |
| `commun/meubles/etable-ouverte.json` | 258 |
| `commun/meubles/grisette.json` | 476 |
| `commun/meubles/herse.json` | 499 |
| `commun/meubles/lune-a-traire.json` | 308 |
| `commun/meubles/lune.json` | 464 |
| `commun/meubles/marquise.json` | 476 |
| `commun/meubles/meule-a-foin.json` | 528 |
| `commun/meubles/meule-de-foin.json` | 334 |
| `commun/meubles/nichoir-des-champs.json` | 553 |
| `commun/meubles/noisetier-en-haie.json` | 248 |
| `commun/meubles/noisetier.json` | 552 |
| `commun/meubles/noisette.json` | 470 |
| `commun/meubles/panneau-du-rucher.json` | 482 |
| `commun/meubles/paquerette.json` | 477 |
| `commun/meubles/piquet-a-ruban.json` | 602 |
| `commun/meubles/piquet-de-pature.json` | 266 |
| `commun/meubles/quai-aux-bidons.json` | 744 |
| `commun/meubles/rang-a-biner.json` | 322 |
| `commun/meubles/reglisse-a-traire.json` | 317 |
| `commun/meubles/reglisse.json` | 471 |
| `commun/meubles/saule-tetard.json` | 607 |
| `commun/meubles/tas-de-fumier.json` | 330 |
| `commun/meubles/tas-de-pierres.json` | 321 |
| `commun/meubles/taupinieres.json` | 322 |
| `commun/meubles/trefle.json` | 310 |
| `commun/meubles/veau.json` | 461 |
| `commun/objets/baratte-de-paulin.json` | 180 |
| `commun/objets/cloche-de-duchesse.json` | 183 |
| `commun/objets/foin.json` | 135 |
| `commun/objets/gouter.json` | 343 |
| `commun/objets/herbe.json` | 136 |
| `commun/objets/lait-cremeux.json` | 152 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/objets/noisette.json` | 132 |
| `commun/objets/osier.json` | 132 |
| `commun/plans/panier-d-osier.json` | 372 |
| `commun/recettes/gouter.json` | 571 |
| `commun/ressources/noisetier.json` | 603 |
| `commun/ressources/rang-a-biner.json` | 516 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/saule.json` | 780 |
| `commun/ressources/tas-de-fumier.json` | 587 |
| `commun/ressources/taupinieres.json` | 771 |
| `commun/ressources/traite-cremeuse.json` | 661 |
| `commun/ressources/traite.json` | 644 |
| `commun/ressources/trefle.json` | 682 |
| carte.json (objets) | 30 123 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 224 |
| `lieux/aubrune/commerces/cour-des-delmas.json` | 57 |
| `lieux/aubrune/dialogues/leon-cadeau-genisses.json` | 866 |
| `lieux/aubrune/dialogues/margot-brume-fin.json` | 466 |
| `lieux/aubrune/dialogues/margot-brume.json` | 664 |
| `lieux/aubrune/dialogues/margot-cloche-de-duchesse.json` | 761 |
| `lieux/aubrune/dialogues/margot-fond-du-bidon.json` | 853 |
| `lieux/aubrune/dialogues/margot-panier-d-osier.json` | 714 |
| `lieux/aubrune/dialogues/margot-souvenir-lait.json` | 459 |
| `lieux/aubrune/dialogues/margot-veau.json` | 832 |
| `lieux/aubrune/dialogues/paulin-baratte.json` | 759 |
| `lieux/aubrune/dialogues/paulin-brume.json` | 859 |
| `lieux/aubrune/dialogues/paulin-recette-comtesse.json` | 735 |
| horaires (Léon, Margot, Martial, Paulin) | 1 088 |
| plan.json (objets) | 39 924 |
| `lieux/aubrune/quetes/un-soir-de-brume.json` | 3 384 |
| **Total** | **111 672** |
