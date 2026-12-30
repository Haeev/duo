# Ce que la ferme coûterait (version 8.3)

## Tous les plafonds, tranche par tranche

Mesuré par `peser_ferme.py` sur la tête `93b9e135b`, où le plafond des données à 3,5 Mo, les normales en 16 bits, la sauvegarde compacte et le lot B sont entrés. Les bêtes du lot K ne le sont pas encore. Chaque tranche est posée sur une copie, la vraie chaîne refabrique Aubrune, le jeu est compilé, ses essais de taille tournent. En gras, ce qui dépasse ou frôle. Les chiffres sont cumulés. **Estimés, et non mesurés:** le code à écrire (ligne « démarrage ») et les modèles que l'artiste n'a pas pesés (80 octets par triangle).

| Plafond | Valeur | Marge aujourd'hui | Tranche 1 | 1 et 2 | 1 à 3 | Si la place manque |
|---|---|---|---|---|---|---|
| Données | 3 670 016 (3,5 Mo) | 333 287 | +78 814, reste **254 473** | +148 218, reste **185 069** | +158 351, reste **174 936** | tient. Compte 700 octets pour la fiche du trajet, à l'estime |
| Lot « fichiers » | 1 840 000 | 322 682 | +31 645 | +56 990 | +62 960 | tient |
| Démarrage | 2 700 000 | 88 294 | +5 251, reste 83 043 | +5 730, reste 82 564 | +6 830, reste 81 464 | tient: le code arrive avec le lieu, à l'estime 28 820 octets de plus dans son lot |
| Décors (modèles neufs) | 8 912 896 | 1 560 488 | +154 730, reste 1 405 758 | +178 913, reste 1 381 575 | +0 de plus | tient largement: les décors d'Aubrune sont passés aux normales en 16 bits. Rien à alléger |
| Sons | 1 887 436 | 795, et 10 fichiers sur 150 | +0 | +0 | +0 | aucun son neuf (décidé): la cloche fêlée et le jet de la pompe, déjà dans le jeu, servent aux vaches et au lait |
| Sauvegarde, lieux livrés | 524 288 | 219 836 | +1 602 | +12 349 | +12 303 | tient |
| Sauvegarde avec Hautefonte | 524 288 aux essais, 1 048 576 dans `duo-game.json` | 159 416 | +3 934 | +15 699 | +16 446 | tient, reste 142 970 |
| Sauvegarde, Hautefonte meublée jusqu'au plafond (essai de prévision) | 524 288 | 148 876 | +3 934, reste 144 942 | +15 699, reste 133 177 | +16 446, reste 132 430 | tient, depuis la sauvegarde compacte |
| Progression: qui a mis la main (garde d'essai) | 2 560 | 38 | +0 | +0 | +36, reste 2 | la quête a maigri: deux étapes au lieu de quatre. La garde ne bouge pas |
| Réseau, état du lieu | 32 768 par morceau | 148 759 en 15 morceaux | +2 578, 16 morceaux | +14 281, 17 morceaux | +14 329, 17 morceaux | tient: envoyé par morceaux |
| Réseau, message commun | 1 024, dont 15 % gardés libres | 818 | 818 | 818 | 818 | inchangé; « rentrées » est un fait, pas un champ du message |
| Meubles à briques (limite de 400) | 400 | 306 | 338 | 390 | 392 | tient, de peu; ta décision (ne compter que les meubles à état) n'est pas codée |
| dont à état | 400 | 173 | 204 | 254 | 254 | tient largement |

**Tout tient, et sans son neuf.**

**Ce que cela veut dire:** la tranche 1 peut se construire dès l'entrée des bêtes du lot K.

**Les décors.** La vache (33 299 octets), le veau (26 231) et les ruches (14 583) sont pesés pour de vrai, normales en 16 bits et en-têtes compris; le reste est à 80 octets par triangle. Les trois tranches demandent 178 913 octets sur 1 560 488. Le tas de fumier et les pigeons reviennent donc à la tranche 1. **Quatre emprunts restent,** parce qu'ils suffisent: le noisetier prend le buisson à baies nu, le trèfle les herbes fleuries, le saule et les poireaux leurs modèles du jeu.

**Le reste:** quatorze vignettes de sac à dessiner, 7 Ko pièce en moyenne aujourd'hui. **Selon les saisons,** le trèfle, le noisetier et le saule gardent une seule allure. La place existe désormais pour une seconde version de chacun; ce n'est pas compté.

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
| **Code** | deux morceaux. **La simulation** donne la place, le cap et le chemin parcouru de chaque bête à chaque heure, par une fonction pure de l'heure du jeu. **Le rendu,** environ 80 lignes dans `src/rendu/lieu/betes.ts`, la déplace et plie ses jambes par `allure.ts` | 5 620 octets, tous chargés avec le lieu: simulation 1 800, rendu 1 000, joueur poussé 300, vache qui attend 300, à l'estime; `allure.ts` 2 220, mesurés. **Aucun lieu ne s'en sert encore:** seule une page d'essai le fait. La loi du pas y est écrite. La tête et la queue (environ 90 lignes) sont comptées à part |
| **Données** | le trajet, le pas, l'arrêt: une fiche de lieu | environ 700 octets, comptés dans le tableau des plafonds |
| **Triangles** | aucun de plus: les mêmes quatre bêtes, ailleurs. À la barrière à 18 h 06, elles s'ajoutent à la vue | 49 678 triangles, en majorant |
| **Appels de dessin** | les jambes se plient dans le dessin du corps: aucun appel de plus; chaque vache garde ses trois pièces, scène et ombre | 101 sur 116, en majorant, les quatre à la barrière |
| **Pixels** | une vache couvre environ 20 000 pixels au cadre de 18 m; les quatre, 4 % de l'écran | rien de plus que devant l'étable |
| **Réseau, sauvegarde** | la place se déduit de l'heure du jeu, déjà partagée: même place chez les deux joueurs | 0; huit octets quand une vache attend |
| **Devant un joueur** | les bêtes ne s'effacent pas. Le joueur est poussé vers une case où l'on marche; sans case libre, la vache attend. Les quatre conditions sont dans `plan.md` | 600, compris plus haut |

**Ce que cela change au jeu:** foulée de 1,45 m, 1,2 m par seconde. Les 44 m de la barrière à l'étable prennent 37 s; avec le pré, l'arrêt à l'auge et l'espacement, 65,0 à 70,1 m par bête et 68,0 s réelles en tout. Le duo attend 25 et 29 s, contre 10 et 14 à 1,5 m par seconde. Chacune se trait dès qu'elle est à sa stalle, et les prix neufs montent un peu: la tournée reste à 98 %.

**Le repli, si l'architecte juge la marche trop chère:** barrière fermée aux tranches 1 et 2, le pan du passage livré à la tranche 3, un fondu à 18 h, et le texte de l'auge devient « L'eau monte. Comtesse lève la tête. » On perd la rentrée comme spectacle; les heures et l'économie ne bougent pas.

## Les prix neufs: des valeurs à rejouer

Lait 0,60 €, crémeux 3,00 €, miel 3,80 €, caillé 5,70 €, crème 5,50 €, goûter 6,00 €. **Acceptés comme valeurs du plan, pas comme valeurs tenues.** Ils sortent d'`economie_ferme.py`, avec des durées de gestes supposées. Le lot B les rejoue à la construction: la troisième pièce et l'étage doivent tomber aux mêmes jours qu'aujourd'hui, **25, 20 et 19** puis **41, 32 et 30** (duo tranquille, médian, appliqué), à un jour près. Ce sont les dates du calcul corrigé par le lot B (question 78): il ne compte une chose qu'à partir de l'acte où l'on peut l'atteindre. Sinon, ce sont ces prix qui bougent, aucun autre.

### Le réglage de la tranche 2: trois pots par banc

Avec le calcul corrigé, la semaine de la tranche 2 menait le duo tranquille à l'étage au jour 43, pour 41. **Un seul nombre change: un banc de ruches donne trois pots au lieu de deux,** un par cadre levé.

| Duo | Sans la ferme: pièce, étage | Tranche 2, deux pots | Tranche 2, trois pots |
|---|---|---|---|
| tranquille | 25 et 41 | 25 et **43** | 25 et 42 |
| médian | 20 et 32 | 20 et 32 | 20 et 32 |
| appliqué | 19 et 30 | 19 et 30 | 19 et 30 |

- **Ce que cela rapporte:** la semaine de printemps et d'été passe de 35,66 à 38,92 € par jour; 101 % pour le médian (99 avant), 103 % pour le tranquille (94 avant). L'automne et l'hiver ne bougent pas.
- **Pourquoi pas plus petit.** Quinze centimes de plus par semaine suffisaient, mais une demi-seconde de plus par soir et par joueur faisait rebasculer. Avec trois pots, chacun peut mettre sept secondes de plus par soir sans manquer la cible: les durées des gestes à coder sont encore des suppositions.
- **La ferme seulement glanée,** ni nourrie ni traite: le tranquille gagne un jour (24 et 40), les deux autres ne bougent pas.
- **À savoir:** tant que la correction du lot B n'est pas entrée, `economie_ferme.py` se lance avec l'ancien calcul et signale une cible manquée (la ferme glanée avance d'un jour l'étage du médian). `economie.json` est écrit avec le calcul corrigé, commit `02eb8e91c`.

## Le code à écrire

**La ferme se charge avec Aubrune, jamais au démarrage** (décision de la maître, ADR 0031): son moteur est un système de lieu. Restent au démarrage, parce que l'ADR le demande, les schémas, l'état sauvegardé, les événements, et le peu de dessin que la scène partage. Ce qui est marqué **écrite** est sur la branche `claude/aubrune-lot-k-1`, mesuré une fois compilé; le reste est estimé d'après les briques du jeu (`cueillir.ts` pèse 1 207 octets, un fichier de schémas 1 200 à 1 400). À revoir par l'architecte.

| Tranche | Code | Pour quoi | Avec le lieu | Au démarrage | Sans lui |
|---|---|---|---|---|---|
| 1 | **La porte du système « ferme »** | la recette de l'ADR 0031: Aubrune déclare `ferme`, son code arrive avec elle | 0 | 300 | tout le reste pèse au démarrage |
| 1 | **Robe par bête** | cinq vaches et un veau tirés de deux modèles. **Écrite** (`robes.ts`, 666 octets mesurés; `coat` et `neverFades` dans la fiche) | 0 | 670 | des vaches pareilles: ne pas livrer |
| 1 | **La vache vit et répond** | tête et queue. **Écrites** (`betes.ts`, 1 575 octets mesurés); reste à les brancher, et l'agitation: secouer la tête, piétiner sur place, fouetter de la queue (300) | 2 200 | 0 | on trait une statue: ne pas livrer |
| 1 | **La marche du pré à l'étable** | la simulation donne la place de chaque bête à chaque heure (1 800); `betes.ts` les y dessine (1 000) avec `allure.ts` (2 220, mesurés); un joueur sur leur route est poussé de côté (300), ou la vache attend (300) | 5 620 | 0 | elles sautent d'un coup: prendre alors le repli |
| 1 | **Le lait crémeux et la gourmandise** | la traite lit le repas du jour, donne l'autre lait et un de plus | 700 | 200 | nourrir ne sert à rien: ne pas livrer |
| 1 | **Nourrir une bête** | sans pigeons ni « Il te reconnaît », avec ses textes | 900 | 300 | des phrases fausses: ne pas livrer |
| 1 | **La brique « soigner »** | deux apparences (modèle, inclinaison ou pièce de plus), « fait aujourd'hui », ses phrases | 2 800 | 800 | des gestes qui ne se voient pas: ne pas livrer |
| 1 | **La brique « chacun son rôle »** | deux places, un signe que l'un des deux seul reçoit, trois temps; elle sert à la vache agitée, puis au rucher | 2 600 | 600 | la traite reste une récolte: ne pas livrer |
| 1 | **Le toit qui s'efface, le vantail décalé** | voir qui trait; le vantail sur son gond | 0 | 900 | le joueur disparaît sous le toit |
| 1 | **Le compte des soins** | jours de la semaine et soin le plus fait, pour le panier | 600 | 100 | pas de panier |
| 2 | **La corde** | un trait du piquet au licol | 500 | 0 | des bêtes immobiles sans raison |
| 2 | **Un champ, une culture** | le carré refuse autre chose que la betterave | 100 | 50 | un second potager: ne pas livrer |
| 2 | **Les abeilles, la fumée** | un rucher vivant; la fumée part du bec de l'enfumoir | 1 900 | 0 | un rucher mort |
| 3 | **La brique « sonner »** | un son placé, entendu à 70 m, que la quête attend | 1 200 | 300 | une cloche muette: ne pas livrer |
| 3 | **La rentrée** | barrière tenue, lecture réservée, tirage du soir, quatre indices, file, état « rentrées » | 9 700 | 800 | la tranche n'existe pas |
| | **Total** | tranche 1: 15 420 et 3 870; tranche 2: 2 500 et 50; tranche 3: 10 900 et 1 100 | **28 820** | **5 020** | |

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
| **Le petit panier** (linge, auge, ornière) | 4 271 octets, trois textes | 700 octets, le compte des soins | aucun | deux faits de plus |
| **La brique « chacun son rôle »** (tranche 1) | une fiche par geste, `gestes-a-deux/` | 3 200 octets, dont 600 au démarrage | | un état d'une vingtaine d'octets, le temps du geste |
| avec elle, **la vache agitée** (tranche 1) | 866 octets | compris | aucun: la tête et la queue sont déjà des pièces à part, le piétinement plie les jambes sans avancer. Aucun appel de dessin de plus | |
| avec elle, **le cadre de miel** (tranche 2) | 918 octets | 400 octets, la fumée | l'enfumoir (108 triangles, 8 840 octets) et un cadre (24, environ 2 000), famille des objets, où il reste plus d'un million d'octets; les trois toits à part, et 36 triangles pour le dessus ouvert | |

**Décidé: une brique, deux moments.** Tout est compté dans les tableaux de cette page et dans l'économie: dix secondes pour la vache agitée au lieu de 3,6, quinze par ruche au lieu de 4,8.

**Pour les trois autres vaches,** la règle est celle déjà en jeu: deux joueurs qui finissent ensemble la même récolte ont une fois et demie le butin. Elle n'oblige pas à se parler.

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
2. **Tranche 1,** en onze étapes et quatre lots: `tranche-1.md`. Les bêtes du lot K entrent avant.
3. **Tranche 2.** Elle comble l'est.
4. **Tranche 3,** dont le code arrive avec le lieu, comme le reste.

**Les trois tranches sont nécessaires.** À la caméra du jeu, la tranche 1 seule laisse 50,2 % des écrans sans rien à voir ni à faire. La deuxième descend à 10,6 %. La troisième n'y change rien: elle apporte le soir, à deux.

## Les sons

**Aucun son neuf** (décidé le 30 décembre 2026): il reste 795 octets et dix fichiers.

| Ce qu'on entend | Tranche | D'où il vient | Ce qu'on voit en même temps |
|---|---|---|---|
| une cloche au cou, une fois que la vache a fait un pas, jamais avant | 1 | `cloche-felee.ogg`, bas | la tête secoue, elle piétine, la queue fouette |
| le lait dans le seau | 1 | `eau-pompe.ogg`, plus aigu et plus bas; à écouter avant de promettre | le jet, et le seau qui monte |
| rien au rucher | 2 | | les abeilles montent |
| la cloche de la cour | 3 | `cloche-felee.ogg` | la cloche balance; dans la brume, ce sont les rubans qui guident |
| les cloches des vaches, à la file | 3 | la même, à quatre vitesses | trois traits d'encre au-dessus de celle qui est fêlée |

Meuglement et ronron: pas de place, et rien n'en dépend.

## Les modèles

Un fichier, `aubrune-ferme.glb`. En gras, les poids mesurés par l'artiste (en-têtes compris, normales en 16 bits); les autres sont des estimations. 1 932 triangles à la tranche 1, 308 à la tranche 2, aucun à la tranche 3.

| Modèle | Taille réelle | Triangles | Octets | Tranche |
|---|---|---|---|---|
| vache debout (`cow`) | 2,80 m du mufle à la queue, 1,37 m au garrot; quatre jambes, tête et queue mobiles; une robe = quatre teintes | 414 | **33 299** | 1 |
| étable (`cow-shed`) | 7 x 6 m, dans la largeur de la grange; 3 m au mur, 2,2 m sur deux poteaux au sud, à 2 m derrière les vaches; ouverte à l'est, à l'ouest et au sud; mangeoire de bois au mur nord, 6,8 m de long, 60 cm du sol, du foin dedans | 340 | 27 200 | 1 |
| veau (`calf`) | le veau de Biscotte, 1,5 m, 84 cm au garrot: un vrai petit, pas une vache réduite | 328 | **26 231** | 1 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 200 | 16 000 | 1 |
| quai aux bidons (`milk-stand`) | plate-forme de 1,8 m à 60 cm du sol, trois bidons de 65 cm | 130 | 10 400 | 1 |
| vantail (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 | 9 600 | 1 |
| tas de fumier (`dung-heap`) | 1,9 m, 90 cm de haut, paille sur le dessus, une fourche plantée | 100 | 8 000 | 1 |
| auge (`field-trough`) | auge de bois vide, 1,7 m, un anneau de mousse au fond | 90 | 7 200 | 1 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 | 7 200 | 1 |
| corde à linge nue (`clothesline-bare`) | deux poteaux et une corde nue, aux cotes de la corde à linge du jeu | 70 | 5 600 | 1 |
| ornière comblée (`wheel-rut-filled`) | l'ornière comblée, une pièce de terre claire | 20 | 1 600 | 1 |
| ornière (`wheel-rut`) | un creux boueux de 90 cm | 20 | 1 600 | 1 |
| eau de l'auge (`trough-water`) | l'eau de l'auge, à 5 cm du bord: une pièce de plus | 10 | 800 | 1 |
| banc de trois ruches (`beehives`) | banc de trois ruches, chacune sa couleur, entrées tournées de 45 degrés; chaque toit est une pièce à part, qui se pose contre le banc | 188 | **14 583** | 2 |
| piquet au ruban (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 | 4 800 | 2 |
| piquet et corde (`tether-stake`) | piquet de 60 cm, un tour de corde lovée au pied; la corde tendue est un trait dessiné par le jeu | 40 | 3 200 | 2 |
| butte des poireaux (`leek-mound`) | la terre remontée au pied des poireaux: une pièce de plus | 20 | 1 600 | 2 |

## Où vont les données

Les quatorze postes les plus lourds, les trois tranches posées. Le détail complet, tranche par tranche, est dans `poids.json`.

| Fichier | Octets |
|---|---|
| plan.json (objets) | 42 565 |
| carte.json (objets) | 32 154 |
| briques à coder: écart des fiches | 3 713 |
| manifeste des modèles | 3 096 |
| `lieux/aubrune/quetes/la-brume.json` | 2 369 |
| horaires (Léon, Margot, Paulin) | 1 700 |
| `lieux/aubrune/dialogues/margot-panier-linge-de-margot.json` | 1 432 |
| `lieux/aubrune/dialogues/paulin-panier-auge-a-remplir.json` | 1 426 |
| `lieux/aubrune/dialogues/leon-panier-epouvantail.json` | 1 419 |
| `lieux/aubrune/dialogues/paulin-panier-rang-de-poireaux.json` | 1 417 |
| `lieux/aubrune/dialogues/leon-panier-orniere.json` | 1 416 |
| `lieux/aubrune/dialogues/margot-panier-cageot.json` | 1 401 |
| `lieux/aubrune/dialogues/margot-panier-ruban.json` | 1 392 |
| `lieux/aubrune/dialogues/paulin-panier-cloture.json` | 1 391 |
| **Total des trois tranches** | **157 651** |
