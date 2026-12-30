# Ce que la ferme coûterait (version 5)

## Les données

Pesé à l'octet par `peser_ferme.py`: la vraie chaîne du jeu refabrique Aubrune sur une copie. Marge avant la ferme, mesurée sur la tête `cbdd6526`: **10 643 octets**.

| | Éléments | Octets ajoutés | Reste sous les 3,2 Mo | Aubrune: à briques | À état |
|---|---|---|---|---|---|
| **Petite** (14 touffes d'herbe retirées) | 14 | **3 073** | 7 570 | 320 | 185 |
| Petite, herbes gardées | 14 | 9 515 | 1 128 | 320 | 185 |
| **Pleine, étape 1** | 137 | **142 859** | dépasse de 132 215 | 397 | **260 sur 400** |
| Pleine, étapes 1 et 2 | 138 | 144 351 | dépasse de 133 707 | 398 | 260 sur 400 |

La pleine a grossi de 30 000 octets depuis la version 4: une vingtaine de gestes neufs, deux recettes, une douzaine de répliques, quatre zones d'insectes. **Elle ne tient que si Aubrune est allégée comme Hautefonte** (ADR 0029). Gain mesuré avec la pleine: environ 714 000 octets. La question 73 est chez le client.

**La limite de 400** (`PLACE_BRICK_OBJECTS_MAX`) garde sa valeur. **Décision du manager:** elle ne comptera que les meubles à état, ceux dont le jeu retient quelque chose (un stock, un siège pris, une récolte faite). Aubrune en a 173 aujourd'hui, 260 avec la ferme: large. Ce n'est pas encore codé; d'ici là, c'est le compte à briques qui vaut, et la ferme y tient tout juste. Elle en ajoute 91, un de plus à l'étape 2. Le compte par type est dans `poids.json`; ceux posés plusieurs fois: 8 banc-de-ferme, 4 trefle, 3 meule-a-foin, 3 ronces-de-la-ferme, 3 noisetier, 3 ruban-defait, 3 rang-de-poireaux, 3 orniere, 3 rang-de-choux, 3 branches, 3 pissenlits, 3 nichoir-des-champs, 3 feuilles-mortes, 3 saule-tetard, 2 pompe, 2 cloture-a-relier, 2 rang-a-biner, 2 plumes-de-heron, 2 banc-de-ruches.

## Le code à écrire

Tailles à l'estime, à revoir par l'architecte.

| Code | Étape | Pour quoi | Taille | Au rendu | Sans lui |
|---|---|---|---|---|---|
| **Robe et taille par bête** | 1 | neuf bêtes et un veau tirés de deux modèles | petite | aucun modèle de plus | des vaches pareilles: ne pas livrer |
| **Le lait crémeux** | 1 | nourrie la veille ou le jour même, la bête donne l'autre lait et l'autre texte | très petite: la récolte lit un fait et sa date | aucun | nourrir ne sert à rien: ne pas livrer |
| **Nourrir sans volée** | 1 | la brique `feed` dessine des pigeons quand elle ne connaît pas la volée | très petite | aucun | des pigeons autour de la vache: ne pas livrer |
| **Les textes des bêtes** | 1 | `feed` parle de pigeons: « Déjà nourris aujourd'hui » | très petite: des textes par fiche, liste ci-dessous | aucun | des phrases fausses: ne pas livrer |
| **Le second repas** | 1 | la même bête nourrie par les deux le même jour | très petite: un fait de plus | aucun | la seconde poignée est perdue |
| **La cloche de la cour** | 1 | « Sonner »: un son placé, entendu des deux jusqu'à 70 m | petite: une brique `ring`, une portée propre à ce son, et l'étape de quête qui attend un coup de moins de dix secondes | aucun | la soirée de brume se joue, mais la cloche est muette: rester auprès d'elle suffit |
| **La bête vous reconnaît** | 1 | lien 5: la tête se tourne. Lien 15: elle fait un pas | petite | la tête est une partie mobile: 1 appel par bête | rien ne change à vue; aucun texte ne le promet |
| **La vache répond et vit** | 1 | tête et queue, au repos et quand on la trait | petite | 1 à 2 appels par bête, 5 au plus par écran | on trait une statue: ne pas livrer |
| **La corde** | 1 | un trait du piquet au licol | très petite | 1 appel | des bêtes immobiles sans raison: ne pas livrer |
| **Du pré à l'étable** | 1 | à 8 h et 18 h 30, sortie à reculons comprise | un fondu: petite. Elles marchent: moyenne | les mêmes appels | elles sautent d'un coup: ne pas livrer |
| **Sortir un joueur d'une stalle** | 1 | une vache arrive sur lui | petite | aucun | un joueur bloqué |
| **Le toit qui s'efface** | 1 | voir qui trait dessous | très petite | aucun | le joueur disparaît: ne pas livrer |
| **Le vantail décalé** | 1 | ouvert, il tombe sur son gond | très petite | aucun | un écart de 70 cm |
| **Les abeilles, la fumée** | 1 | un rucher vivant | petite | 1 appel | un rucher mort: à éviter |
| **La rentrée des vaches** | 2 | le geste à deux | **grosse**, détail ci-dessous | des signes portés, 1 appel | un seul moment à deux |
| **Le saut de Léon, la traite de Paulin** | plus tard | deux animations | moyenne | aucun | ils restent immobiles, et rien ne dit le contraire |

**La rentrée, pièce par pièce:** la barrière tenue, qui s'ouvre quand on la tient et retombe sinon (petite); **la lecture réservée** à celui qui tient (très petite: l'écran de lecture est déjà par joueur); le tirage du soir et sa phrase (petite, règle éprouvée dans `ardoise.py`); les quatre indices: un ruban et une fleur (deux petits signes portés), une pose couchée (le modèle existe), une cloche fêlée que l'on n'entend que du pré (un son placé); les vaches appelées et la file (moyenne); l'état « rentrées ce soir », lu par la barrière, l'étable et la traite (petite); les deux textes de l'ardoise hors du geste (très petite).

### Les textes des bêtes

| Cas | Ce que dit le jeu aujourd'hui | Ce qu'il faut |
|---|---|---|
| nourrie, seul | une phrase de pigeons | « Elle mâche en te regardant. » |
| nourrie à deux, en moins de dix secondes | une phrase de pigeons | « Elle ne sait plus vers qui tourner la tête. » |
| le second, plus tard le même jour | « Déjà nourris » ou rien | « Encore ! Le panier de la semaine sera double. » |
| déjà nourrie par toi | « Déjà nourris aujourd'hui » | « Elle a eu sa poignée. Demain. » |
| rien à donner | « rien à donner » | « Il te faut de l'herbe, du foin ou un légume. » |

**La règle du second repas:** le lien monte d'un par jour, seul ou à deux. La seconde poignée n'est pas perdue: elle double le prochain panier de la semaine.

## L'ordre de livraison

1. **Une vache d'essai,** avec ses robes, regardée à la caméra du jeu. Rien n'est livré au client.
2. **Étape 1: la ferme.** Tout le code marqué 1. **À dire au client:** un seul moment y exige les deux joueurs, la soirée de brume, et il ne se joue qu'une fois.
3. **Étape 2: la rentrée des vaches.** L'ardoise, la réplique de Paulin et le geste arrivent ensemble: 1 492 octets, plus 2 000 à 4 000 estimés pour ses données.

## Les sons

Rien n'est à demander au client avant relecture. Il reste **12 279 octets** et 12 fichiers sous le budget des sons communs. Poids prévus d'après deux sons du jeu: 3 500 octets par fichier, plus 8 000 par seconde.

| Son | Étape | Fichiers | Poids prévu |
|---|---|---|---|
| le lait dans le seau, 1 s | 1 | 1 | 11 500 |
| un meuglement, deux variantes de 1,6 s | 1 | 2 | 32 600 |
| le ronron des ruches, en boucle de 3 s | 1 | 1 | 27 500 |
| la cloche de la cour | 1 | 0 | 0: `cloche-felee.ogg` est déjà dans le jeu, à écouter |
| quatre cloches de 0,8 s | 2 | 4 | 39 600 |
| **Total** | | 8 | **111 200**, soit 98 921 de trop |

## Les modèles

Triangles et poids estimés, à 80 octets par triangle; rien n'est fabriqué. Un fichier, `aubrune-ferme.glb`. **La place a encore baissé:** 266 984 octets libres sur `cbdd6526`, contre 283 120 à la version 4.

| Modèle | Taille réelle | Triangles | Petite | Pleine |
|---|---|---|---|---|
| vache au piquet (`cow-tethered`) | la même vache, son piquet et sa corde | 590 | 4 |  |
| poireaux (`leek-row`) | cinq poireaux en terre, sur 90 cm | 30 |  | 3 |
| choux (`cabbage-row`) | trois choux d'hiver, sur 90 cm | 40 |  | 3 |
| feuilles mortes (`dead-leaves`) | une nappe de feuilles, 90 cm | 30 |  | 3 |
| pissenlits (`dandelions`) | une rosette, trois fleurs | 30 |  | 3 |
| ornière (`wheel-rut`) | un creux boueux de 90 cm | 20 |  | 3 |
| piquet et corde (`tether-stake`) | piquet de 60 cm, un tour de corde lovée au pied; la corde tendue est un trait dessiné par le jeu | 40 |  | 6 |
| touffe de trèfle (`clover-tuft`) | touffe de 60 cm, têtes roses; sèche et blonde en hiver | 60 |  | 6 |
| vache debout (robes et tailles par bête) (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 520 |  | 10 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut, entrées tournées de 45 degrés | 450 | 1 | 2 |
| vache couchée (`cow-lying`) | 2,3 m de long, 1 m de haut, tête levée | 480 |  | 4 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 200 |  | 4 |
| piquet au ruban rouge (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 |  | 9 |
| croix de chemin (`wayside-cross`) | 1,9 m de haut sur deux marches de 95 cm | 130 |  | 1 |
| saule têtard (`pollard-willow`) | tronc de 1,6 m, tête ronde, brins de 1,2 m; brins nus et orangés en hiver | 170 |  | 3 |
| noisetier (`hazel`) | cépée de 2,2 m; chatons en hiver, noisettes en automne | 160 |  | 7 |
| tas de fumier (`dung-heap`) | 1,9 m, 90 cm de haut, paille sur le dessus, une fourche plantée | 100 |  | 1 |
| quai aux bidons (`milk-stand`) | plate-forme de 1,8 m à 60 cm du sol, trois bidons de 65 cm | 130 |  | 1 |
| cloche de Duchesse, à poser chez soi (`cow-bell-stand`) | cloche de 22 cm pendue à une potence de bois, à poser chez soi | 90 |  |  |
| étable (`cow-shed`) | 7 x 6 m, dans la largeur de la grange; 3 m au mur, 2,2 m sur deux poteaux au sud, à 2 m derrière les vaches; ouverte à l'est, à l'ouest et au sud | 340 |  | 1 |
| vantail de barrière (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 |  | 2 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 |  | 11 |

| | Triangles | Poids estimé | Place libre: 266 984 octets |
|---|---|---|---|
| Petite | 1 040 | 83 200 | tient |
| Pleine | 3 290 | 263 200 | tient, de 3 784 octets |

**C'est trop juste pour être sûr.** Le premier modèle trop lourd fait déborder. Sortent alors, dans l'ordre: la croix (130 triangles), les poireaux et les choux (70), la cloche de Duchesse (90). Repris du jeu: nichoir, ronces, rocher, bois mort, plumes, mare, corde à linge, cageot, cloche, baratte, cabane, lanterne.

Vignettes du sac à dessiner: lait, lait crémeux, miel, herbe, foin, osier, noisettes, goûter, caillé, crème, cloche, baratte.

## Ligne par ligne: petite

| Fichier | Octets |
|---|---|
| manifeste des modèles | 367 |
| `commun/meubles/banc-de-ruches.json` | 324 |
| `commun/meubles/vache.json` | 310 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/traite.json` | 643 |
| carte.json (objets) | 380 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 107 |
| plan.json (objets) | 78 |
| **Total** | **3 073** |

`carte.json` et `plan.json` sont des soldes: 14 éléments ajoutés, 14 touffes retirées.

## Ligne par ligne: pleine, étape 1

| Fichier | Octets |
|---|---|
| manifeste des modèles | 3 817 |
| `commun/meubles/auge-a-remplir.json` | 323 |
| `commun/meubles/banc-de-ruches.json` | 604 |
| `commun/meubles/baratte-de-paulin.json` | 364 |
| `commun/meubles/barriere-de-pre.json` | 262 |
| `commun/meubles/barriere-ouverte.json` | 263 |
| `commun/meubles/biscotte-a-traire.json` | 316 |
| `commun/meubles/biscotte.json` | 470 |
| `commun/meubles/bois-de-la-grange.json` | 341 |
| `commun/meubles/cabane-du-rucher.json` | 539 |
| `commun/meubles/cageot-a-remplir.json` | 501 |
| `commun/meubles/carre-prete.json` | 636 |
| `commun/meubles/cloche-de-duchesse.json` | 368 |
| `commun/meubles/cloche-de-la-cour.json` | 514 |
| `commun/meubles/cloture-a-relier.json` | 451 |
| `commun/meubles/cloture-de-pre.json` | 263 |
| `commun/meubles/comtesse.json` | 476 |
| `commun/meubles/croix-de-chemin.json` | 516 |
| `commun/meubles/duchesse-a-traire.json` | 316 |
| `commun/meubles/duchesse.json` | 470 |
| `commun/meubles/eau-des-abeilles.json` | 337 |
| `commun/meubles/epouvantail-des-delmas.json` | 347 |
| `commun/meubles/etable-ouverte.json` | 258 |
| `commun/meubles/feuilles-mortes.json` | 336 |
| `commun/meubles/grisette.json` | 476 |
| `commun/meubles/linge-de-margot.json` | 338 |
| `commun/meubles/lune-a-traire.json` | 308 |
| `commun/meubles/lune.json` | 464 |
| `commun/meubles/mare.json` | 302 |
| `commun/meubles/marquise.json` | 476 |
| `commun/meubles/meule-a-foin.json` | 528 |
| `commun/meubles/meule-de-foin.json` | 334 |
| `commun/meubles/nichoir-des-champs.json` | 436 |
| `commun/meubles/noisetier-en-haie.json` | 248 |
| `commun/meubles/noisetier.json` | 552 |
| `commun/meubles/noisette.json` | 470 |
| `commun/meubles/orniere.json` | 430 |
| `commun/meubles/panneau-du-rucher.json` | 482 |
| `commun/meubles/paquerette.json` | 477 |
| `commun/meubles/pigeons-du-toit.json` | 448 |
| `commun/meubles/piquet-a-ruban.json` | 267 |
| `commun/meubles/piquet-de-pature.json` | 266 |
| `commun/meubles/pissenlits.json` | 320 |
| `commun/meubles/quai-aux-bidons.json` | 790 |
| `commun/meubles/rang-a-biner.json` | 322 |
| `commun/meubles/rang-de-choux.json` | 322 |
| `commun/meubles/rang-de-poireaux.json` | 328 |
| `commun/meubles/reglisse-a-traire.json` | 317 |
| `commun/meubles/reglisse.json` | 471 |
| `commun/meubles/ronces-de-la-ferme.json` | 328 |
| `commun/meubles/ruban-defait.json` | 331 |
| `commun/meubles/saule-tetard.json` | 607 |
| `commun/meubles/tas-de-fumier.json` | 330 |
| `commun/meubles/tas-de-pierres.json` | 328 |
| `commun/meubles/trefle.json` | 310 |
| `commun/meubles/veau.json` | 461 |
| `commun/objets/baratte-de-paulin.json` | 180 |
| `commun/objets/caille-aux-mures.json` | 206 |
| `commun/objets/cloche-de-duchesse.json` | 183 |
| `commun/objets/creme-aux-noisettes.json` | 211 |
| `commun/objets/foin.json` | 135 |
| `commun/objets/gouter.json` | 343 |
| `commun/objets/herbe.json` | 136 |
| `commun/objets/lait-cremeux.json` | 152 |
| `commun/objets/lait.json` | 135 |
| `commun/objets/miel.json` | 135 |
| `commun/objets/noisette.json` | 132 |
| `commun/objets/osier.json` | 132 |
| `commun/plans/panier-d-osier.json` | 372 |
| `commun/recettes/caille-aux-mures.json` | 532 |
| `commun/recettes/creme-aux-noisettes.json` | 543 |
| `commun/recettes/gouter.json` | 571 |
| `commun/ressources/bois-de-la-grange.json` | 602 |
| `commun/ressources/eau-a-remplir.json` | 421 |
| `commun/ressources/epouvantail-des-delmas.json` | 601 |
| `commun/ressources/feuilles-mortes.json` | 593 |
| `commun/ressources/linge-de-margot.json` | 411 |
| `commun/ressources/mare.json` | 791 |
| `commun/ressources/noisetier.json` | 603 |
| `commun/ressources/pissenlits.json` | 585 |
| `commun/ressources/quai-aux-bidons.json` | 601 |
| `commun/ressources/rang-a-biner.json` | 516 |
| `commun/ressources/rang-de-choux.json` | 406 |
| `commun/ressources/rang-de-poireaux.json` | 415 |
| `commun/ressources/ronces-de-la-ferme.json` | 795 |
| `commun/ressources/ruban-defait.json` | 583 |
| `commun/ressources/ruches.json` | 594 |
| `commun/ressources/saule.json` | 780 |
| `commun/ressources/tas-de-fumier.json` | 587 |
| `commun/ressources/tas-de-pierres.json` | 599 |
| `commun/ressources/traite-cremeuse.json` | 658 |
| `commun/ressources/traite.json` | 643 |
| `commun/ressources/trefle.json` | 682 |
| carte.json (objets) | 31 182 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 359 |
| `lieux/aubrune/commerces/cour-des-delmas.json` | 57 |
| `lieux/aubrune/dialogues/leon-cadeau-genisses.json` | 866 |
| `lieux/aubrune/dialogues/leon-panier-printemps.json` | 2 292 |
| `lieux/aubrune/dialogues/leon-recette-lune.json` | 751 |
| `lieux/aubrune/dialogues/margot-biscotte-attend.json` | 881 |
| `lieux/aubrune/dialogues/margot-bol-maigre.json` | 510 |
| `lieux/aubrune/dialogues/margot-brume-claire.json` | 581 |
| `lieux/aubrune/dialogues/margot-brume-fin.json` | 466 |
| `lieux/aubrune/dialogues/margot-brume-levee.json` | 594 |
| `lieux/aubrune/dialogues/margot-brume.json` | 732 |
| `lieux/aubrune/dialogues/margot-cloche-de-duchesse.json` | 761 |
| `lieux/aubrune/dialogues/margot-fond-du-bidon.json` | 853 |
| `lieux/aubrune/dialogues/margot-panier-d-osier.json` | 714 |
| `lieux/aubrune/dialogues/margot-panier-ete.json` | 2 300 |
| `lieux/aubrune/dialogues/margot-panier-hiver.json` | 2 318 |
| `lieux/aubrune/dialogues/margot-recette-reglisse.json` | 763 |
| `lieux/aubrune/dialogues/margot-souvenir-lait.json` | 459 |
| `lieux/aubrune/dialogues/margot-veau.json` | 832 |
| `lieux/aubrune/dialogues/paulin-baratte.json` | 759 |
| `lieux/aubrune/dialogues/paulin-brume.json` | 927 |
| `lieux/aubrune/dialogues/paulin-cloche.json` | 631 |
| `lieux/aubrune/dialogues/paulin-panier-automne.json` | 2 296 |
| `lieux/aubrune/dialogues/paulin-recette-duchesse.json` | 750 |
| horaires (Léon, Margot, Martial, Paulin) | 1 118 |
| `lieux/aubrune/nature.json` | 685 |
| plan.json (objets) | 41 311 |
| `lieux/aubrune/quetes/un-soir-de-brume.json` | 3 592 |
| **Total** | **142 859** |
