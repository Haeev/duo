# Ce que la ferme coûterait (version 8, complétée)

## Tous les plafonds, tranche par tranche

Mesuré par `peser_ferme.py` sur la branche, après fusion de `950b52be3`: chaque tranche est posée sur une copie, la vraie chaîne refabrique Aubrune, le jeu est compilé, ses essais de taille tournent. En gras, ce qui dépasse ou frôle. Les chiffres sont cumulés. **Estimés, et non mesurés:** le code à écrire (ligne « démarrage »), les modèles que l'artiste n'a pas pesés (80 octets par triangle) et les sons (3 500 octets par fichier et 8 000 par seconde).

| Plafond | Valeur | Marge aujourd'hui | Tranche 1 | 1 et 2 | 1 à 3 | Si la place manque |
|---|---|---|---|---|---|---|
| Données | 3 670 016 (3,5 Mo) | 335 329 | +69 573, reste **265 756** | +139 288, reste **196 041** | +150 407, reste **184 922** | **tient, au plafond relevé par la question 73.** Compte 700 octets pour la fiche du trajet, à l'estime |
| Lot « fichiers » | 1 840 000 | 324 616 | +28 108 | +54 211 | +60 671 | tient |
| **Démarrage** | 2 700 000 | 22 907 | +16 177 | +18 861 | **+30 861, dépasse de 7 954** | le code de la tranche 3 peut se charger à l'arrivée au lieu (ADR 0031): il sort alors du démarrage |
| **Décors (modèles neufs)** | 8 912 896 | 150 116 | +146 730, reste 3 386 | **+178 913, il manque 28 797** | +0 de plus | tranche 1: de justesse. **La tranche 2 ne tient pas:** alléger les ronces du jeu (4 988 triangles) de 8 %, ou attendre |
| **Sons** | 1 887 436 | 12 279, et 12 fichiers sur 150 | **+44 100** | **+71 600** | +0 de plus | reste le lait dans le seau (11 500). Meuglement et ronron sortent; la cloche fêlée du jeu sert à la cour et, à quatre vitesses, aux vaches |
| Sauvegarde, lieux livrés | 524 288 | 93 938 | +1 715 | +13 020 | +12 930 | tient |
| Sauvegarde avec Hautefonte | 524 288 aux essais, 1 048 576 dans `duo-game.json` | 23 635 | +5 146 | +18 462 | +19 723 | tient, reste 3 912 |
| **Sauvegarde, Hautefonte meublée jusqu'au plafond** (essai de prévision) | 524 288 | 12 695 | +5 146, reste 7 549 | **+18 462, dépasse de 5 767** | **+19 723, dépasse de 7 028** | **nouveau:** l'essai compte 400 meubles à état en ville, 179 aujourd'hui. À trancher avant la tranche 2 |
| Progression: qui a mis la main (garde d'essai) | 2 560 | 38 | +0 | +0 | **+69, dépasse de 31** | la progression entière tient (31 891 sur 32 768). La garde ne bouge pas (décidé): la quête maigrira à la construction, détail dans `plan.md` |
| Réseau, état du lieu | 32 768 par morceau | 148 759 en 15 morceaux | +2 388, 16 morceaux | +14 231, 17 morceaux | +14 279, 17 morceaux | tient: envoyé par morceaux |
| Réseau, message commun | 1 024, dont 15 % gardés libres | 818 | 818 | 818 | 818 | inchangé; « rentrées » est un fait, pas un champ du message |
| Meubles à briques (limite de 400) | 400 | 306 | 336 | 390 | 392 | tient, de peu; ta décision (ne compter que les meubles à état) n'est pas codée |
| dont à état | 400 | 173 | 202 | 254 | 254 | tient largement |

**Le plafond des données est relevé à 3,5 Mo** (décision du client, question 73). Le jeu qui l'écrit est au commit `28f2fda24`, pas encore dans cette branche: d'ici là, l'essai du jeu mesure encore contre 3,2 Mo.

**Ce que cela veut dire:** **la tranche 1 tient partout, sauf un son sur deux:** le lait dans le seau entre, pas le meuglement. **La tranche 2 ne tient pas dans les décors** tant qu'un modèle du jeu n'est pas allégé de 28 797 octets. La tranche 3 demande de sortir son code du démarrage.

**Les décors, honnêtement.** La vache (33 299 octets), le veau (26 231) et les ruches (14 583) sont pesés pour de vrai, normales en 16 bits et en-têtes compris. **Les normales en 16 bits sont donc une condition:** sans elles, la tranche 1 prend 7 176 octets de plus et n'entre plus. Le reste est à 80 octets par triangle: la tranche 1 tient jusqu'à 83,1, alors que la vache en fait 84 avant allègement. La marge est de 3 386 octets: **chaque modèle se pèse avant d'entrer.** Si l'un déborde, le veau attend la tranche 2 et rend 26 231 octets; il n'est de toute façon né qu'après vingt jours de soins. Les trois tranches demandent 178 913 octets pour 150 116. **Quatre emprunts:** le noisetier prend le buisson à baies nu, le trèfle les herbes fleuries, le saule et les poireaux leurs modèles du jeu.

**Le reste:** douze vignettes de sac à dessiner, 7 Ko pièce en moyenne aujourd'hui. **Selon les saisons,** le trèfle, le noisetier et le saule gardent une seule allure: une seconde version de chacun ne tiendrait pas dans les décors.

## Triangles et appels de dessin, vue par vue

Vue de 28 m, le zoom le plus large. **Aujourd'hui:** le pire d'un tour complet de caméra, compté par le jeu (`buildPlaceView`), ombre comprise. **Avec la ferme:** en plus, tout ce que le plan pose à moins de 18 m, dessiné en entier dans la scène et dans l'ombre, sans aucun tri. C'est un majorant. Cible du décor à Aubrune: 180 000 triangles; plafond: 200 000, et 116 appels.

| Vue | Heure | Bêtes | Triangles aujourd'hui | Avec la ferme | Appels aujourd'hui | Avec la ferme |
|---|---|---|---|---|---|---|
| étable | 12 h | 0 | 44 558 | 51 292 | 34 | 66 |
| étable | 18 h 30 | 4 | 45 425 | **55 471** | 34 | 90 |
| barrière | 12 h | 0 | 35 371 | 42 349 | 34 | 78 |
| barrière | 18 h 30 | 0 | 39 388 | 46 366 | 33 | 77 |
| cour | 12 h | 0 | 67 483 | 73 369 | 44 | 88 |
| cour | 18 h 30 | 1 | 67 717 | 74 431 | 45 | 95 |
| pré | 12 h | 6 | 32 376 | 39 768 | 39 | 107 |
| pré | 18 h 30 | 3 | 37 505 | 42 413 | 38 | 88 |
| rucher | 12 h | 0 | 29 575 | 34 755 | 37 | 73 |
| rucher | 18 h 30 | 0 | 32 227 | 37 407 | 37 | 73 |
| pré bas | 12 h | 3 | 22 496 | 27 372 | 38 | 84 |
| pré bas | 18 h 30 | 3 | 23 682 | 28 558 | 38 | 84 |
| labour | 12 h | 0 | 71 326 | 76 178 | 37 | 61 |
| labour | 18 h 30 | 0 | 75 035 | 79 887 | 41 | 65 |

**L'étable à 18 h 30, les quatre laitières rentrées,** reste loin des bornes. La vue la plus chargée en appels est le pré à midi: 107 sur 116, en majorant. Les appels supposent deux matières par modèle et trois pièces par vache animée (corps, tête, queue).

## La marche des laitières

Décision de la maître: elle se chiffre. **Mon avis: le coût est raisonnable, on la garde.**

| | Ce qu'il faut | Coût |
|---|---|---|
| **Code** | suivre le trajet selon l'heure, l'arrêt à l'auge, écarter un joueur; les jambes sont déjà écrites | 4 300 octets à l'estime: `allure.ts` en pèse 2 169, mesurés une fois compilés, et n'est aujourd'hui chargé que par la démo; la loi du pas (un pied au sol les trois quarts du temps, contre la moitié au trot) environ 300, le placement et l'arrêt 1 800 |
| **Données** | le trajet, le pas, l'arrêt: une fiche de lieu | environ 700 octets, comptés dans le tableau des plafonds |
| **Triangles** | aucun de plus: les mêmes quatre bêtes, ailleurs. À la barrière à 18 h 06, elles s'ajoutent à la vue | 49 678 triangles, en majorant |
| **Appels de dessin** | les jambes se plient dans le dessin du corps: aucun appel de plus; chaque vache garde ses trois pièces, scène et ombre | 101 sur 116, en majorant, les quatre à la barrière |
| **Pixels** | une vache couvre environ 20 000 pixels au cadre de 18 m; les quatre, 4 % de l'écran | rien de plus que devant l'étable |
| **Réseau, sauvegarde** | la place se déduit de l'heure, chez l'un comme chez l'autre | 0 |

**Ce que cela change au jeu:** foulée de 1,45 m, 1,2 m par seconde. Les 44 m de la barrière à l'étable prennent 37 s; avec le pré, l'arrêt à l'auge et l'espacement, 65,0 à 70,1 m par bête et 68,0 s réelles en tout. Le duo attend 20 et 25 s, contre 10 et 14 à 1,5 m par seconde. Chacune se trait dès qu'elle est à sa stalle, et les prix neufs montent un peu: la tournée reste à 96 %.

**Le repli, si l'architecte juge la marche trop chère:** barrière fermée aux tranches 1 et 2, le pan du passage livré à la tranche 3, un fondu à 18 h, et le texte de l'auge devient « L'eau monte. Comtesse lève la tête. » On perd la rentrée comme spectacle; les heures et l'économie ne bougent pas.

## Le code à écrire

Estimé d'après les briques du jeu une fois compilées: `cueillir.ts` pèse 1 207 octets, `rue/briques.ts` 3 244, un fichier de schémas 1 200 à 1 400. À revoir par l'architecte.

| Tranche | Code | Pour quoi | Octets au démarrage | Sans lui |
|---|---|---|---|---|
| 1 | **Robe et taille par bête** | cinq vaches et un veau tirés de deux modèles | 800 | des vaches pareilles: ne pas livrer |
| 1 | **Le lait crémeux et la gourmandise** | la traite lit le repas du jour, donne l'autre lait et un de plus | 900 | nourrir ne sert à rien: ne pas livrer |
| 1 | **Nourrir une bête** | sans pigeons ni « Il te reconnaît », avec ses textes | 1 200 | des phrases fausses: ne pas livrer |
| 1 | **La brique « soigner »** | deux apparences (modèle, inclinaison ou pièce de plus), « fait aujourd'hui », ses phrases | 3 600 | des gestes qui ne se voient pas: ne pas livrer |
| 1 | **La vache vit et répond** | tête et queue, au repos et à la traite | 2 500 | on trait une statue: ne pas livrer |
| 1 | **La marche du pré à l'étable** | matin et soir, calculée sur l'heure le long du trajet, arrêt à l'auge; un joueur sur leur passage est écarté. `allure.ts` (2 169 octets, déjà écrit, réservé à la démo) plie les jambes | 4 300 | elles sautent d'un coup: prendre alors le repli |
| 1 | **Le toit qui s'efface, le vantail décalé** | voir qui trait; le vantail sur son gond | 900 | le joueur disparaît sous le toit |
| 2 | **La corde** | un trait du piquet au licol | 500 | des bêtes immobiles sans raison |
| 1 | **Le compte des soins** | jours de la semaine et soin le plus fait, pour le panier | 700 | pas de panier |
| 2 | **Un champ, une culture** | le carré refuse autre chose que la betterave | 150 | un second potager: ne pas livrer |
| 2 | **Les abeilles, la fumée** | un rucher vivant | 1 500 | un rucher mort |
| 3 | **La brique « sonner »** | un son placé, entendu à 70 m, que la quête attend | 1 500 | une cloche muette: ne pas livrer |
| 3 | **La rentrée** | barrière tenue, lecture réservée, tirage du soir, quatre indices, file, état « rentrées » | 10 500 | la tranche n'existe pas |
| | **Total** | tranche 1: 14 900; tranche 2: 2 150; tranche 3: 12 000 | **29 050** | |

### La brique « soigner »

Un soin a un état, « fait aujourd'hui », remis à zéro à 6 h; deux apparences; ses phrases à lui. Il n'emprunte jamais la brique qui nourrit.

| Soin | Tranche | Avant | Ce que le jeu dit une fois fait | Prend | Donne |
|---|---|---|---|---|---|
| étendre, linge de Margot | 1 | le modèle « corde à linge nue » | « Trois draps au vent. Margot fait un signe. » |  |  |
| remplir, auge | 1 | sans « eau de l'auge » | « L'eau monte. Elles boiront en rentrant. » |  |  |
| combler, ornière | 1 | le modèle « ornière » | « Une pelletée, un coup de talon. La charrette passera. » |  |  |
| resserrer, ruban défait | 2 | penché de 15 degrés | « Un double nœud, comme Margot. » |  | une ficelle |
| remplir, eau des abeilles | 2 | sans « eau de l'auge » | « Une abeille se pose au bord, tout de suite. » |  |  |
| redresser, épouvantail | 2 | penché de 18 degrés | « Il tient. Pour ce soir. » |  | un grain |
| butter, poireaux | 2 | sans « butte des poireaux » | « La terre remonte. Ils auront le pied blanc. » |  |  |
| relier, piquet de clôture | 2 | penché de 22 degrés | « Droit comme Paulin le dimanche. » | une ficelle |  |
| remplir, cageot du laitier | 2 | le modèle « cageot vide » | « Le laitier le prendra ce soir, avec les bidons. » | un légume |  |

- **Son coût en modèles:** 210 triangles à la tranche 1, 20 à la tranche 2. L'épouvantail, le ruban et le piquet se penchent; le cageot vide et le cageot plein sont déjà dans le jeu.
- **Dans la sauvegarde:** le jour du dernier soin, une trentaine d'octets par objet, dix-sept objets au plus. Mesuré comme une récolte, un peu plus lourde: c'est donc un majorant.
- **Sur le réseau:** une différence d'état par geste, sur le canal du lieu; rien de continu, rien dans le message commun.
- **Sortis faute de place:** les choux et la croix à fleurir.

### Les ajouts à deux

| | Données | Code au démarrage | Modèles | Sauvegarde et réseau |
|---|---|---|---|---|
| **Le petit panier** (linge, auge, ornière), compté dans la tranche 1 | 3 830 octets, trois textes | 700 octets, le compte des soins | aucun | deux faits de plus |
| **La brique « chacun son rôle »,** proposée, **non comptée** | | 3 200 octets à l'estime: deux places, un signe que l'un des deux seul reçoit, trois temps | | un état d'une vingtaine d'octets, le temps du geste |
| avec elle, **la vache agitée** (tranche 1) | 1 500 octets | compris | aucun: les oreilles sont deux pièces du modèle de vache; 4 appels | |
| avec elle, **le cadre de miel** (tranche 2) | 1 200 octets | 400 octets: la fumée du jeu, posée sur une ruche | l'enfumoir (108 triangles, 8 840 octets) et un cadre (24, environ 2 000), famille des objets, où il reste plus d'un million d'octets; les trois toits sont déjà dans les 188 triangles des ruches, plus 36 pour le dessus ouvert | |

**Une brique, deux moments.** Avec les deux, le démarrage prendrait 19 377 octets à la tranche 1, et 34 461 pour les trois, contre 22 907 libres.

**Avec les briques d'aujourd'hui,** il n'y a que la règle déjà en jeu: deux joueurs qui finissent ensemble la même récolte ont une fois et demie le butin. Elle sert à la traite et aux ruches, et n'oblige pas à se parler.

### Les textes des bêtes

| Cas | Ce qu'il faut |
|---|---|
| nourrie, seul | « Elle mâche en te regardant. » |
| nourrie à deux, en moins de dix secondes | « Elle ne sait plus vers qui tourner la tête. » |
| sa gourmandise | « Elle ferme les yeux. C'était ça. » |
| déjà nourrie par toi | « Elle a eu sa poignée. Demain. » |
| rien à donner | « Il te faut de l'herbe, du foin ou un légume. » |

## L'ordre de livraison

1. **Une vache d'essai,** regardée à la caméra du jeu. Rien n'est livré.
2. **Tranche 1,** en dix étapes: `tranche-1.md`. Le plafond des données doit être entré avant la troisième.
3. **Tranche 2.** Les modèles de la tranche 1 sont alors pesés pour de vrai: on sait ce qui entre.
4. **Tranche 3.** Son code se charge à l'arrivée au lieu.

## Les sons

| Son | Tranche | Poids prévu | Tient ? |
|---|---|---|---|
| le lait dans le seau, 1 s | 1 | 11 500 | oui, il reste 779 octets |
| un meuglement, deux variantes | 1 | 32 600 | non |
| le ronron des ruches, en boucle | 2 | 27 500 | non |
| la cloche de la cour | 3 | 0 | oui: `cloche-felee.ogg` est dans le jeu |
| quatre cloches de vache | 3 | 0 | la même, jouée à quatre vitesses; à écouter avant de promettre |

## Les modèles

Un fichier, `aubrune-ferme.glb`. En gras, les poids mesurés par l'artiste (en-têtes compris, normales en 16 bits); les autres sont des estimations. 1 832 triangles à la tranche 1, 408 à la tranche 2, aucun à la tranche 3.

| Modèle | Taille réelle | Triangles | Octets | Tranche |
|---|---|---|---|---|
| vache debout (`cow`) | 2,64 m du mufle à la queue, 1,37 m au garrot; quatre jambes, tête et queue mobiles; une robe = quatre teintes | 414 | **33 299** | 1 |
| étable (`cow-shed`) | 7 x 6 m, dans la largeur de la grange; 3 m au mur, 2,2 m sur deux poteaux au sud, à 2 m derrière les vaches; ouverte à l'est, à l'ouest et au sud; mangeoire de bois au mur nord, 6,8 m de long, 60 cm du sol, du foin dedans | 340 | 27 200 | 1 |
| veau (`calf`) | le veau de Biscotte, 1,5 m, 84 cm au garrot: un vrai petit, pas une vache réduite | 328 | **26 231** | 1 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 200 | 16 000 | 1 |
| quai aux bidons (`milk-stand`) | plate-forme de 1,8 m à 60 cm du sol, trois bidons de 65 cm | 130 | 10 400 | 1 |
| vantail (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 | 9 600 | 1 |
| auge (`field-trough`) | auge de bois vide, 1,7 m, un anneau de mousse au fond | 90 | 7 200 | 1 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 | 7 200 | 1 |
| corde à linge nue (`clothesline-bare`) | deux poteaux et une corde nue, aux cotes de la corde à linge du jeu | 70 | 5 600 | 1 |
| ornière comblée (`wheel-rut-filled`) | l'ornière comblée, une pièce de terre claire | 20 | 1 600 | 1 |
| ornière (`wheel-rut`) | un creux boueux de 90 cm | 20 | 1 600 | 1 |
| eau de l'auge (`trough-water`) | l'eau de l'auge, à 5 cm du bord: une pièce de plus | 10 | 800 | 1 |
| banc de trois ruches (`beehives`) | banc de trois ruches, chacune sa couleur, entrées tournées de 45 degrés; chaque toit est une pièce à part, qui se pose contre le banc | 188 | **14 583** | 2 |
| tas de fumier (`dung-heap`) | 1,9 m, 90 cm de haut, paille sur le dessus, une fourche plantée | 100 | 8 000 | 2 |
| piquet au ruban (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 | 4 800 | 2 |
| piquet et corde (`tether-stake`) | piquet de 60 cm, un tour de corde lovée au pied; la corde tendue est un trait dessiné par le jeu | 40 | 3 200 | 2 |
| butte des poireaux (`leek-mound`) | la terre remontée au pied des poireaux: une pièce de plus | 20 | 1 600 | 2 |

## Où vont les données

Les quatorze postes les plus lourds, les trois tranches posées. Le détail complet, tranche par tranche, est dans `poids.json`.

| Fichier | Octets |
|---|---|
| plan.json (objets) | 42 385 |
| carte.json (objets) | 31 974 |
| `lieux/aubrune/quetes/la-brume.json` | 3 584 |
| manifeste des modèles | 3 097 |
| horaires (Léon, Margot, Paulin) | 1 505 |
| `lieux/aubrune/dialogues/margot-panier-linge-de-margot.json` | 1 282 |
| `lieux/aubrune/dialogues/paulin-panier-auge-a-remplir.json` | 1 277 |
| `lieux/aubrune/dialogues/leon-panier-orniere.json` | 1 274 |
| `lieux/aubrune/dialogues/leon-panier-epouvantail.json` | 1 273 |
| `lieux/aubrune/dialogues/paulin-panier-rang-de-poireaux.json` | 1 266 |
| `lieux/aubrune/dialogues/margot-panier-cageot.json` | 1 260 |
| `lieux/aubrune/dialogues/margot-panier-ruban.json` | 1 252 |
| `lieux/aubrune/dialogues/paulin-panier-cloture.json` | 1 249 |
| `lieux/aubrune/commerces/cafe-de-la-halte.json` | 1 156 |
| **Total des trois tranches** | **149 707** |
