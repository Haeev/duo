# Ce que la ferme coûterait (version 7)

## Tous les plafonds, tranche par tranche

Mesuré par `peser_ferme.py` sur la tête `61adfc15e`: chaque tranche est posée sur une copie, la vraie chaîne refabrique Aubrune, le jeu est compilé, ses essais de taille tournent. En gras, ce qui dépasse ou frôle. Les chiffres sont cumulés. **Estimés, et non mesurés:** le code à écrire (ligne « démarrage »), les modèles (80 octets par triangle) et les sons (3 500 octets par fichier et 8 000 par seconde).

| Plafond | Valeur | Marge aujourd'hui | Tranche 1 | 1 et 2 | 1 à 3 | Si la place manque |
|---|---|---|---|---|---|---|
| **Données** | 3 355 443 | 7 970 | **+68 847** | **+135 325** | **+146 444** | question 73: alléger Aubrune comme Hautefonte libère 714 308 octets. Sans cela, **aucune tranche ne tient** |
| Lot « fichiers » | 1 840 000 | 338 639 | +28 905 | +53 845 | +60 305 | tient |
| **Démarrage** | 2 700 000 | 38 777 | +13 386 | +15 965 | +27 965, reste 10 812 | le code de la tranche 3 peut se charger à l'arrivée au lieu (ADR 0031): il sort alors du démarrage |
| **Décors (modèles neufs)** | 8 912 896 | 178 056 | +141 600, reste 36 456 | **+175 200, reste 2 856** | +0 de plus | sortent dans l'ordre: la butte des poireaux (20 triangles), le piquet à ruban (60), un banc de ruches plus simple. Au-delà, la tranche 2 attend qu'un modèle d'Aubrune soit allégé |
| **Sons** | 1 887 436 | 12 279, et 12 fichiers sur 150 | **+44 100** | **+71 600** | +0 de plus | reste le lait dans le seau (11 500). Meuglement et ronron sortent; la cloche fêlée du jeu sert à la cour et, à quatre vitesses, aux vaches |
| Sauvegarde, lieux livrés | 524 288 | 93 972 | +1 853 | +12 719 | +12 758 | tient |
| Sauvegarde avec Hautefonte | 524 288 aux essais, 1 048 576 dans `duo-game.json` | 25 190 | +5 279 | +17 956 | +19 864 | tient, reste 5 326 |
| Progression: qui a mis la main (garde d'essai) | 2 560 | 38 | +0 | +0 | **+69, dépasse de 31** | la progression entière tient (31 891 sur 32 768). La garde ne bouge pas (décidé): la quête maigrira à la construction, détail dans `plan.md` |
| Réseau, état du lieu | 32 768 par morceau | 148 743 en 15 morceaux | +2 468, 16 morceaux | +14 149, 17 morceaux | +14 197, 17 morceaux | tient: envoyé par morceaux |
| Réseau, message commun | 1 024, dont 15 % gardés libres | 818 | 818 | 818 | 818 | inchangé; « rentrées » est un fait, pas un champ du message |
| Meubles à briques (limite de 400) | 400 | 306 | 337 | 389 | 391 | tient, de peu; ta décision (ne compter que les meubles à état) n'est pas codée |
| dont à état | 400 | 173 | 203 | 253 | 253 | tient largement |

**La question 73 ne règle que la première ligne.** Répondre oui rend les données confortables; cela ne donne ni un octet de démarrage, ni un modèle, ni un son.

**Ce que cela veut dire:** la tranche 1 tient partout sauf aux données et aux sons. La tranche 2 remplit la famille des décors: le premier modèle plus lourd que prévu en fait sortir un autre. Le code de la tranche 3 tient au démarrage de 10 812 octets, sur une estimation: s'il grossit, il se charge à l'arrivée au lieu.

**Les décors, honnêtement.** 80 octets par triangle est une moyenne: les fichiers du jeu vont de 57 à 90. La tranche 1 tient dans tous les cas (à 90, elle prend 159 300). Les trois ensemble tiennent jusqu'à 81,3 octets par triangle, pas au-delà. **Trois emprunts** le permettent: le noisetier prend le buisson à baies nu, le saule et les poireaux leurs modèles du jeu. Et la vache couchée est sortie: 480 triangles pour une pose.

**Le reste:** douze vignettes de sac à dessiner, 7 Ko pièce en moyenne aujourd'hui. **Selon les saisons,** le trèfle, le noisetier et le saule gardent une seule allure: une seconde version de chacun ne tiendrait pas dans les décors.

## Triangles et appels de dessin, vue par vue

Vue de 28 m, le zoom le plus large. **Aujourd'hui:** le pire d'un tour complet de caméra, compté par le jeu (`buildPlaceView`), ombre comprise. **Avec la ferme:** en plus, tout ce que le plan pose à moins de 18 m, dessiné en entier dans la scène et dans l'ombre, sans aucun tri. C'est un majorant. Cible du décor à Aubrune: 180 000 triangles; plafond: 200 000, et 116 appels.

| Vue | Heure | Bêtes | Triangles aujourd'hui | Avec la ferme | Appels aujourd'hui | Avec la ferme |
|---|---|---|---|---|---|---|
| étable | 12 h | 0 | 44 403 | 51 137 | 34 | 66 |
| étable | 18 h 30 | 4 | 45 270 | **56 164** | 34 | 90 |
| barrière | 12 h | 0 | 35 296 | 41 658 | 34 | 78 |
| barrière | 18 h 30 | 0 | 39 288 | 45 650 | 33 | 77 |
| cour | 12 h | 0 | 67 364 | 73 250 | 44 | 88 |
| cour | 18 h 30 | 1 | 67 627 | 74 553 | 45 | 95 |
| pré | 12 h | 6 | 32 211 | 40 799 | 39 | 107 |
| pré | 18 h 30 | 3 | 37 340 | 42 808 | 38 | 88 |
| rucher | 12 h | 0 | 29 370 | 34 502 | 37 | 73 |
| rucher | 18 h 30 | 0 | 32 072 | 37 204 | 37 | 73 |
| pré bas | 12 h | 3 | 22 411 | 27 923 | 38 | 84 |
| pré bas | 18 h 30 | 3 | 23 597 | 29 109 | 38 | 84 |
| labour | 12 h | 0 | 71 191 | 75 795 | 37 | 61 |
| labour | 18 h 30 | 0 | 75 156 | 79 760 | 41 | 65 |

**L'étable à 18 h 30, les quatre laitières rentrées,** reste loin des bornes. La vue la plus chargée en appels est le pré à midi: 107 sur 116, en majorant. Les appels supposent deux matières par modèle et trois pièces par vache animée (corps, tête, queue).

## Le code à écrire

Estimé d'après les briques du jeu une fois compilées: `cueillir.ts` pèse 1 207 octets, `rue/briques.ts` 3 244, un fichier de schémas 1 200 à 1 400. À revoir par l'architecte.

| Tranche | Code | Pour quoi | Octets au démarrage | Sans lui |
|---|---|---|---|---|
| 1 | **Robe et taille par bête** | neuf vaches et un veau tirés d'un seul modèle | 800 | des vaches pareilles: ne pas livrer |
| 1 | **Le lait crémeux et la gourmandise** | la traite lit le repas du jour, donne l'autre lait et un de plus | 900 | nourrir ne sert à rien: ne pas livrer |
| 1 | **Nourrir une bête** | sans pigeons ni « Il te reconnaît », avec ses textes | 1 200 | des phrases fausses: ne pas livrer |
| 1 | **La brique « soigner »** | deux apparences (modèle, inclinaison ou pièce de plus), « fait aujourd'hui », ses phrases | 3 600 | des gestes qui ne se voient pas: ne pas livrer |
| 1 | **La vache vit et répond** | tête et queue, au repos et à la traite | 2 500 | on trait une statue: ne pas livrer |
| 1 | **Du pré à l'étable** | un fondu à 8 h et 18 h 30; un joueur dans une stalle est poussé dehors | 1 400 | elles sautent d'un coup |
| 1 | **Le toit qui s'efface, le vantail décalé** | voir qui trait; le vantail sur son gond | 900 | le joueur disparaît sous le toit |
| 2 | **La corde** | un trait du piquet au licol | 500 | des bêtes immobiles sans raison |
| 1 | **Le compte des soins** | jours de la semaine et soin le plus fait, pour le panier | 700 | pas de panier |
| 2 | **Un champ, une culture** | le carré refuse autre chose que la betterave | 150 | un second potager: ne pas livrer |
| 2 | **Les abeilles, la fumée** | un rucher vivant | 1 500 | un rucher mort |
| 3 | **La brique « sonner »** | un son placé, entendu à 70 m, que la quête attend | 1 500 | une cloche muette: ne pas livrer |
| 3 | **La rentrée** | barrière tenue, lecture réservée, tirage du soir, quatre indices, file, état « rentrées » | 10 500 | la tranche n'existe pas |
| | **Total** | tranche 1: 12 000; tranche 2: 2 150; tranche 3: 12 000 | **26 150** | |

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

### Les deux ajouts à deux de la tranche 1

| | Données | Code au démarrage | Modèles | Sauvegarde et réseau |
|---|---|---|---|---|
| **Le petit panier** (linge, auge, ornière), compté dans la tranche 1 | 3 830 octets, trois textes | 700 octets, le compte des soins, avancé de la tranche 2 | aucun | deux faits de plus |
| **La vache agitée,** proposée, **non comptée** plus haut | 1 500 octets à l'estime: six phrases et ses réglages | 3 200 octets à l'estime: tirage du soir, geste de calmer, oreilles, rythme de la traite | aucun: les oreilles sont deux pièces mobiles du modèle de vache; 4 appels de plus | un état d'une vingtaine d'octets, le temps de la traite |

**Avec la vache agitée,** le démarrage prendrait 16 586 octets à la tranche 1, et 31 165 pour les trois, contre 38 777 libres.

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
| plan.json (objets) | 41 486 |
| carte.json (objets) | 31 382 |
| `lieux/aubrune/quetes/la-brume.json` | 3 584 |
| manifeste des modèles | 3 100 |
| `lieux/aubrune/dialogues/margot-panier-linge-de-margot.json` | 1 282 |
| `lieux/aubrune/dialogues/paulin-panier-auge-a-remplir.json` | 1 277 |
| `lieux/aubrune/dialogues/leon-panier-orniere.json` | 1 274 |
| `lieux/aubrune/dialogues/leon-panier-epouvantail.json` | 1 273 |
| `lieux/aubrune/dialogues/paulin-panier-rang-de-poireaux.json` | 1 266 |
| `lieux/aubrune/dialogues/margot-panier-cageot.json` | 1 260 |
| `lieux/aubrune/dialogues/margot-panier-ruban.json` | 1 252 |
| `lieux/aubrune/dialogues/paulin-panier-cloture.json` | 1 249 |
| horaires (Léon, Margot, Paulin) | 1 121 |
| `lieux/aubrune/dialogues/paulin-graines.json` | 1 038 |
| **Total des trois tranches** | **146 444** |
