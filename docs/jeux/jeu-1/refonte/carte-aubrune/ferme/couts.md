# Ce que la ferme coûterait (version 8)

## Tous les plafonds, tranche par tranche

Mesuré par `peser_ferme.py` sur la tête `9b0e40508`: chaque tranche est posée sur une copie, la vraie chaîne refabrique Aubrune, le jeu est compilé, ses essais de taille tournent. En gras, ce qui dépasse ou frôle. Les chiffres sont cumulés. **Estimés, et non mesurés:** le code à écrire (ligne « démarrage »), les modèles (80 octets par triangle) et les sons (3 500 octets par fichier et 8 000 par seconde).

| Plafond | Valeur | Marge aujourd'hui | Tranche 1 | 1 et 2 | 1 à 3 | Si la place manque |
|---|---|---|---|---|---|---|
| **Données** | 3 355 443 | 20 756 | **+71 428** | **+138 597** | **+149 716** | question 73: alléger Aubrune comme Hautefonte libère 657 288 octets, mesuré sans la ferme. Sans cela, **aucune tranche ne tient** |
| Lot « fichiers » | 1 840 000 | 324 616 | +29 206 | +54 212 | +60 672 | tient |
| **Démarrage** | 2 700 000 | 27 522 | +16 186 | +18 765 | **+30 765, dépasse de 3 243** | le code de la tranche 3 peut se charger à l'arrivée au lieu (ADR 0031): il sort alors du démarrage |
| **Décors (modèles neufs)** | 8 912 896 | 150 116 | +141 600, reste 8 516 | **+175 200, il manque 25 084** | +0 de plus | **la tranche 2 ne tient pas.** Alléger les quatre dessins de ronces du jeu (4 988 triangles) de 7 %, ou attendre |
| **Sons** | 1 887 436 | 12 279, et 12 fichiers sur 150 | **+44 100** | **+71 600** | +0 de plus | reste le lait dans le seau (11 500). Meuglement et ronron sortent; la cloche fêlée du jeu sert à la cour et, à quatre vitesses, aux vaches |
| Sauvegarde, lieux livrés | 524 288 | 93 938 | +1 845 | +13 020 | +12 930 | tient |
| Sauvegarde avec Hautefonte | 524 288 aux essais, 1 048 576 dans `duo-game.json` | 24 178 | +5 497 | +18 200 | +19 351 | tient, reste 4 827 |
| **Sauvegarde, Hautefonte meublée jusqu'au plafond** (essai de prévision) | 524 288 | 13 238 | +5 497, reste 7 741 | **+18 200, dépasse de 4 962** | **+19 351, dépasse de 6 113** | **nouveau:** l'essai compte 400 meubles à état en ville, 179 aujourd'hui. À trancher avant la tranche 2 |
| Progression: qui a mis la main (garde d'essai) | 2 560 | 38 | +0 | +0 | **+69, dépasse de 31** | la progression entière tient (31 891 sur 32 768). La garde ne bouge pas (décidé): la quête maigrira à la construction, détail dans `plan.md` |
| Réseau, état du lieu | 32 768 par morceau | 148 743 en 15 morceaux | +2 528, 16 morceaux | +14 231, 17 morceaux | +14 279, 17 morceaux | tient: envoyé par morceaux |
| Réseau, message commun | 1 024, dont 15 % gardés libres | 818 | 818 | 818 | 818 | inchangé; « rentrées » est un fait, pas un champ du message |
| Meubles à briques (limite de 400) | 400 | 306 | 338 | 390 | 392 | tient, de peu; ta décision (ne compter que les meubles à état) n'est pas codée |
| dont à état | 400 | 173 | 204 | 254 | 254 | tient largement |

**La question 73 ne règle que la première ligne.** Répondre oui rend les données confortables; cela ne donne ni un octet de démarrage, ni un modèle, ni un son.

**Ce que cela veut dire:** la tranche 1 tient partout sauf aux données et aux sons. **La tranche 2 ne tient pas dans les décors** tant qu'un modèle du jeu n'est pas allégé de 25 084 octets. La tranche 3 demande de sortir son code du démarrage.

**Les décors, honnêtement.** 80 octets par triangle est une moyenne: les fichiers du jeu vont de 57 à 90. La tranche 1 tient jusqu'à 84,8 octets par triangle, donc de peu; à 90, elle prendrait 159 300. Les trois ensemble demandent 175 200, pour 150 116 libres. **Trois emprunts** ont déjà été faits: le noisetier prend le buisson à baies nu, le saule et les poireaux leurs modèles du jeu. Et la vache couchée est sortie: 480 triangles pour une pose.

**Le reste:** douze vignettes de sac à dessiner, 7 Ko pièce en moyenne aujourd'hui. **Selon les saisons,** le trèfle, le noisetier et le saule gardent une seule allure: une seconde version de chacun ne tiendrait pas dans les décors.

## Triangles et appels de dessin, vue par vue

Vue de 28 m, le zoom le plus large. **Aujourd'hui:** le pire d'un tour complet de caméra, compté par le jeu (`buildPlaceView`), ombre comprise. **Avec la ferme:** en plus, tout ce que le plan pose à moins de 18 m, dessiné en entier dans la scène et dans l'ombre, sans aucun tri. C'est un majorant. Cible du décor à Aubrune: 180 000 triangles; plafond: 200 000, et 116 appels.

| Vue | Heure | Bêtes | Triangles aujourd'hui | Avec la ferme | Appels aujourd'hui | Avec la ferme |
|---|---|---|---|---|---|---|
| étable | 12 h | 0 | 44 403 | 51 137 | 34 | 66 |
| étable | 18 h 30 | 4 | 45 270 | **56 164** | 34 | 90 |
| barrière | 12 h | 0 | 35 296 | 42 026 | 34 | 78 |
| barrière | 18 h 30 | 0 | 39 288 | 46 018 | 33 | 77 |
| cour | 12 h | 0 | 67 364 | 73 250 | 44 | 88 |
| cour | 18 h 30 | 1 | 67 627 | 74 553 | 45 | 95 |
| pré | 12 h | 6 | 32 211 | 40 799 | 39 | 107 |
| pré | 18 h 30 | 3 | 37 340 | 42 808 | 38 | 88 |
| rucher | 12 h | 0 | 29 370 | 34 502 | 37 | 73 |
| rucher | 18 h 30 | 0 | 32 072 | 37 204 | 37 | 73 |
| pré bas | 12 h | 3 | 22 411 | 27 923 | 38 | 84 |
| pré bas | 18 h 30 | 3 | 23 597 | 29 109 | 38 | 84 |
| labour | 12 h | 0 | 71 191 | 75 795 | 37 | 61 |
| labour | 18 h 30 | 0 | 74 925 | 79 529 | 41 | 65 |

**L'étable à 18 h 30, les quatre laitières rentrées,** reste loin des bornes. La vue la plus chargée en appels est le pré à midi: 107 sur 116, en majorant. Les appels supposent deux matières par modèle et trois pièces par vache animée (corps, tête, queue).

## La marche des laitières

Décision de la maître: elle se chiffre. **Mon avis: le coût est raisonnable, on la garde.**

| | Ce qu'il faut | Coût |
|---|---|---|
| **Code** | lire le trajet, placer quatre bêtes selon l'heure, l'arrêt à l'auge, le balancement des pattes, écarter un joueur | 4 200 octets à l'estime, au lieu de 1 400 pour le fondu. Le jeu sait déjà le faire pour ses voitures à bras: `trace.ts` et `horaire.ts` pèsent 1 702 et 2 876 octets une fois compilés, virages et contretemps compris |
| **Données** | le trajet, le pas, l'arrêt: une fiche de lieu | environ 700 octets, à compter en plus des données de la tranche 1 |
| **Triangles** | aucun de plus: les mêmes quatre bêtes, ailleurs. À la barrière à 18 h 06, elles s'ajoutent à la vue | 50 178 triangles, en majorant |
| **Appels de dessin** | deux paires de pattes mobiles par bête, dans la scène seulement | 109 sur 116, en majorant: **c'est le point serré.** Au besoin, les pattes restent fixes et le corps se balance |
| **Pixels** | une vache couvre environ 20 000 pixels au cadre de 18 m; les quatre, 4 % de l'écran | rien de plus que devant l'étable |
| **Réseau, sauvegarde** | la place se déduit de l'heure, chez l'un comme chez l'autre | 0 |

**Ce que cela change au jeu:** 65,0 à 70,1 m par bête, 55,7 s réelles en tout. Premier essai, à 1,2 m par seconde et la traite ouverte pour toutes à la fois: 36 et 39 s d'attente, et la tournée tombait à 82 %. D'où les deux choix: le pas du joueur, pour marcher à côté d'elles, et chacune traite dès qu'elle est à sa stalle.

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
| 1 | **La marche du pré à l'étable** | matin et soir, calculée sur l'heure le long du trajet, arrêt à l'auge, pattes qui vont; un joueur sur leur passage est écarté | 4 200 | elles sautent d'un coup: prendre alors le repli |
| 1 | **Le toit qui s'efface, le vantail décalé** | voir qui trait; le vantail sur son gond | 900 | le joueur disparaît sous le toit |
| 2 | **La corde** | un trait du piquet au licol | 500 | des bêtes immobiles sans raison |
| 1 | **Le compte des soins** | jours de la semaine et soin le plus fait, pour le panier | 700 | pas de panier |
| 2 | **Un champ, une culture** | le carré refuse autre chose que la betterave | 150 | un second potager: ne pas livrer |
| 2 | **Les abeilles, la fumée** | un rucher vivant | 1 500 | un rucher mort |
| 3 | **La brique « sonner »** | un son placé, entendu à 70 m, que la quête attend | 1 500 | une cloche muette: ne pas livrer |
| 3 | **La rentrée** | barrière tenue, lecture réservée, tirage du soir, quatre indices, file, état « rentrées » | 10 500 | la tranche n'existe pas |
| | **Total** | tranche 1: 14 800; tranche 2: 2 150; tranche 3: 12 000 | **28 950** | |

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
| avec elle, **le cadre de miel** (tranche 2) | 1 200 octets | 400 octets: la fumée du jeu, posée sur une ruche | un enfumoir en main, 60 triangles, famille des objets | |

**Une brique, deux moments.** Avec les deux, le démarrage prendrait 19 386 octets à la tranche 1, et 34 365 pour les trois, contre 27 522 libres.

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

1. **Une vache d'essai,** avec ses quatre robes, regardée à la caméra du jeu. Rien n'est livré au client.
2. **Tranche 1.** Elle demande l'allègement des données (question 73).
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

Un fichier, `aubrune-ferme.glb`. 1 770 triangles à la tranche 1, 420 à la tranche 2, aucun à la tranche 3.

| Modèle | Taille réelle | Triangles | Tranche |
|---|---|---|---|
| vache debout (`cow`) | 2,5 m du mufle à la queue, 1,35 m au garrot | 520 | 1 |
| étable (`cow-shed`) | 7 x 6 m, dans la largeur de la grange; 3 m au mur, 2,2 m sur deux poteaux au sud, à 2 m derrière les vaches; ouverte à l'est, à l'ouest et au sud; mangeoire de bois au mur nord, 6,8 m de long, 60 cm du sol, du foin dedans | 340 | 1 |
| meule de foin (`haystack`) | 1,9 m de large, 1,3 m de haut: ce qu'on monte à deux fourches; creux à 45 cm | 200 | 1 |
| quai aux bidons (`milk-stand`) | plate-forme de 1,8 m à 60 cm du sol, trois bidons de 65 cm | 130 | 1 |
| vantail (`field-gate`) | vantail de 3,9 m, 1,2 m de haut | 120 | 1 |
| tas de fumier (`dung-heap`) | 1,9 m, 90 cm de haut, paille sur le dessus, une fourche plantée | 100 | 1 |
| auge (`field-trough`) | auge de bois vide, 1,7 m, un anneau de mousse au fond | 90 | 1 |
| clôture de pré (`field-fence-5`) | 5 m, trois lisses, 1,1 m de haut | 90 | 1 |
| corde à linge nue (`clothesline-bare`) | deux poteaux et une corde nue, aux cotes de la corde à linge du jeu | 70 | 1 |
| touffe de trèfle (`clover-tuft`) | touffe de 60 cm, têtes roses; la même toute l'année | 60 | 1 |
| ornière comblée (`wheel-rut-filled`) | l'ornière comblée, une pièce de terre claire | 20 | 1 |
| ornière (`wheel-rut`) | un creux boueux de 90 cm | 20 | 1 |
| eau de l'auge (`trough-water`) | l'eau de l'auge, à 5 cm du bord: une pièce de plus | 10 | 1 |
| banc de trois ruches (`beehives`) | 3 ruches de 50 x 50 cm sur un banc de 2,6 m, 1,05 m de haut, entrées tournées de 45 degrés | 300 | 2 |
| piquet au ruban (`ribbon-stake`) | 1,3 m de haut, 8 cm de diamètre | 60 | 2 |
| piquet et corde (`tether-stake`) | piquet de 60 cm, un tour de corde lovée au pied; la corde tendue est un trait dessiné par le jeu | 40 | 2 |
| butte des poireaux (`leek-mound`) | la terre remontée au pied des poireaux: une pièce de plus | 20 | 2 |

## Où vont les données

Les quatorze postes les plus lourds, les trois tranches posées. Le détail complet, tranche par tranche, est dans `poids.json`.

| Fichier | Octets |
|---|---|
| plan.json (objets) | 42 390 |
| carte.json (objets) | 31 974 |
| `lieux/aubrune/quetes/la-brume.json` | 3 584 |
| manifeste des modèles | 3 100 |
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
| **Total des trois tranches** | **149 716** |
