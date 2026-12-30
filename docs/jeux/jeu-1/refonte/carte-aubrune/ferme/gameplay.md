# Ce qu'on fait à la ferme (version 8.3)

Nourrir, traire, cuisiner, et tenir la ferme. Rien n'est obligatoire et rien ne meurt. Trois journées racontées ouvrent `plan.md`.

## La boucle de la tranche 1

1. **On nourrit** une vache avant le soir: herbe, foin, carotte, pomme, radis (et betterave à la tranche 2). Chacun une fois par jour et par bête.
2. **À 18 h, elles rentrent en marchant,** la barrière tenue par Paulin. On les accompagne, ou l'on fait ses soins. Chacune se trait dès qu'elle est à sa stalle.
3. **Le soir même, elle rend.** « Bol crémeux: elle a bien mangé. » Sinon: « Bol maigre: elle a le ventre creux. » Seul le repas du jour compte. À deux au même flanc, la traite donne une fois et demie, en moyenne.
4. **On cuisine le crémeux.** Une fournée par soir est le cas normal.
5. **On tient la ferme:** le linge, l'auge, l'ornière. Chacun change de tête une fois fait, jusqu'au lendemain. Quatre jours de soins dans la semaine, et un petit panier attend.

### Chaque vache a sa gourmandise

| Vache | Ce qu'elle aime | Où |
|---|---|---|
| Duchesse | la pomme | le pommier du chemin, l'automne; elle se garde au coffre |
| Réglisse | la carotte | votre potager |
| Biscotte | le radis, puis la betterave | votre potager, le carré prêté |
| Lune | l'herbe fraîche | le trèfle du pré, sauf l'hiver |

Une gourmandise donne **un crémeux de plus** le soir. Le jeu ne la dit pas: « Elle ferme les yeux. C'était ça. » Seul celui qui a donné le lit; à lui de le dire à l'autre. Margot y pousse: « Chacune a son faible. Duchesse, ce n'est pas l'herbe. Je ne dis rien: essaie, et dis-le à l'autre. »

**La leçon du bol maigre part de la traite:** Margot ne parle que si l'on a trait à l'étable, et que le sac n'a que du lait maigre. Le bol du quai seul ne la déclenche plus.

### Les recettes: cuisiner rapporte plus que vendre

| Recette | Tranche | Ce qu'il faut | Prix | Vendu tel quel | Fournée ordinaire: 2 plats | Parfaite: 3 plats | En moyenne | Qui la donne |
|---|---|---|---|---|---|---|---|---|
| **Caillé aux mûres** | 1 | 3 crémeux, 2 mûres | 5,70 € | 10,00 € | 11,40 € | 17,10 € | **+4,25 €** | Margot, quand Réglisse a mangé 3 jours |
| **Crème aux noisettes** | 1 | 3 crémeux, 3 noisettes | 5,50 € | 9,60 € | 11,00 € | 16,50 € | **+4,15 €** | Léon, quand Lune a mangé 3 jours |
| **Goûter de la ferme** | 2 | 2 crémeux, 1 miel, 1 farine | 6,00 € | 10,60 € | 12,00 € | 18,00 € | **+4,40 €** | Paulin, quand Duchesse a mangé 3 jours |

« Vendu tel quel »: le crémeux à 3,00 €, et les autres ingrédients à leur meilleur prix. Même une fournée ordinaire vaut mieux que la vente. Une fournée parfaite donne un plat de plus, comme les autres plats du jeu. Au premier printemps, il n'y a ni mûres ni noisettes: on vend le crémeux les quatre premiers jours. Le calcul ci-dessous, lui, compte une fournée dès le premier jour: il avantage la ferme de quelques euros au départ. Ensuite, le coffre fait le lien d'une saison à l'autre.

### Le panier de la semaine

**Quatre jours de soins** dans la semaine, et un panier attend. Celui qui le tend nomme le soin que vous avez le plus fait. Jamais deux paniers en sept jours. À la tranche 1, trois paniers: le linge, les auges, les ornières. Les cinq autres, et l'eau des abeilles qui compte avec les auges, arrivent à la tranche 2.

| Le soin le plus fait | Qui | Ce qu'il dit | Le panier |
|---|---|---|---|
| le linge | Margot | « Le linge, presque toute la semaine ! Mes draps n'ont jamais été aussi droits. Tiens, des œufs. Le panier, tu le ramènes. » | 4 œufs |
| les auges | Paulin | « L'auge était pleine. Presque tous les soirs. Je l'ai noté. ... Des noisettes. Elles étaient là. Prends le panier. » | 9 noisettes |
| les ornières | Léon | « J'ai pris le chemin sans me casser une dent. Les ornières, c'est toi. Enfin, c'est plus elles. Tiens, des œufs. J'en ai cassé un. Deux. » | 3 œufs |
| les rubans | Margot | « Mes rubans tiennent. Tu fais un double nœud, j'ai vu. Il ne faut pas le dire à Paulin. Tiens, pour les goûters. » | 1 miel |
| les poireaux | Paulin | « Les poireaux sont buttés. Bien. ... Trois pour toi. Ils ont le pied blanc. C'est tout ce que je dirai. » | 3 poireaux |
| l'épouvantail | Léon | « L'épouvantail tient debout toute la semaine, maintenant. Avant, on se ressemblait. Tiens, des œufs. Il ne les a pas vus partir. » | 3 œufs |
| le cageot | Margot | « Le laitier ne veut plus repartir sans ton cageot. Il a laissé des carottes du bourg en échange. Il rougit, tu sais. » | 5 carottes |
| la clôture | Paulin | « La clôture. Droite. ... J'ai cherché un piquet penché, je n'en ai pas trouvé. Prends les noisettes. » | 9 noisettes |

**« Dans la semaine »** veut dire les sept derniers jours, aujourd'hui compris, et depuis le dernier panier. Un jour compte une fois, quel que soit le nombre de soins. C'est le moteur qui le compte, après chaque soin et à 6 h (`rue.soin.jours`). « Jamais deux en sept jours » est tenu, lui, par la réplique du panier (`days_since`, dans sa fiche).

**Qui gagne à égalité ?** C'est le cas normal: la tournée fait les trois soins chaque jour.

1. Le soin fait le plus de jours dans cette semaine.
2. À égalité, **celui dont le panier a été reçu il y a le plus longtemps;** jamais reçu passe d'abord.
3. Encore à égalité, au tout début: un tirage par la graine de la partie, le même chez les deux joueurs.

**En chiffres,** les trois soins faits tous les jours: au 4e jour, 4, 4 et 4, aucun panier reçu, le tirage donne par exemple les ornières (Léon). Au 11e jour, 7, 7 et 7: restent le linge et les auges, le tirage donne le linge (Margot). Au 18e, les auges (Paulin). Au 25e, on reprend aux ornières. **Les trois paniers tournent,** un par semaine. Un jour de soins sur trois ne donne jamais de panier: trois jours sur sept, au plus. `panier_ferme.py` rejoue ces cas et refuse une règle qui dépendrait de l'ordre du code.

### Chacun son rôle: deux moments vraiment à deux

Décidé le 30 décembre 2026. Une seule brique neuve sert les deux: l'un tient et reçoit un signe que l'autre n'a pas, l'autre agit. **Le signe se voit, sur l'écran de celui qui tient et sur le sien seul;** le son l'accompagne et ne dit rien de plus, car l'autre l'entend aussi.

#### La vache agitée, chaque soir (tranche 1)

Chaque soir, le jeu tire une des quatre laitières: elle ne tient pas en place.

1. **L'un la calme, à la tête.** Lui seul voit qu'elle va bouger: **elle secoue la tête, piétine sur place, la queue fouette.** Calme, elle a la tête basse et la queue lente. Sur l'écran de l'autre, elle reste tranquille. Une cloche tinte tout bas, chez les deux, quand elle a bougé, jamais avant. Les oreilles ne sont qu'un détail, de près.
2. **L'autre trait.** Il ne voit que son seau.
3. **Ils se parlent.** « Vas-y. ... Attends, attends. ... Vas-y. » Trois temps calmes, et le seau est plein.
4. **Un raté** ne casse rien: elle fait un pas, et l'on reprend. Après deux ratés, elle donne un seul bol, sans la moitié en plus de la traite à deux.
5. **Seul,** on la trait comme les autres, avec un seul bol.

Le geste dure une dizaine de secondes et ne rapporte rien de plus que la traite à deux: le temps en plus est payé par le prix du crémeux. Il fait exister l'écran de l'autre dès le premier soir, et il prépare l'ardoise de la tranche 3, qui repose sur la même règle.

#### Le cadre de miel, tous les trois jours (tranche 2)

Une seule ruche s'ouvre par banc et par visite, chacune son tour: ce n'est jamais la même deux fois de suite.

| Temps | Qui enfume | Qui lève |
|---|---|---|
| **La place** | derrière le banc, à l'ouest, un pas au nord de la ruche ouverte. Les abeilles sortent au sud-est: personne n'est dans leur vol | derrière la même ruche, face à elle |
| **1. Le toit** | l'enfumoir dans la **main droite**, bras tendu vers la ruche; la gauche ne tient rien | prend **le toit à deux mains,** le soulève, l'appuie contre le pied du banc, à sa droite |
| **2. La fumée** | trois bouffées sur le dessus ouvert. **Lui seul voit les abeilles monter** au-dessus du toit ouvert: posées sur les cadres, elles sont calmes; en colonne, elles s'énervent | attend, mains vides |
| **3. Le cadre** | dit « doucement », « stop », « vas-y »; une bouffée si ça monte | tire **un cadre à deux mains,** droit, jusqu'à la poitrine. Il ne voit que le cadre et les abeilles dessus |
| **4. Refermer** | range l'enfumoir | repose le cadre, puis le toit; les pots sont dans les sacs |

- **Trois cadres,** l'un après l'autre, puis le toit. Une quinzaine de secondes.
- **Un raté:** les abeilles se fâchent, on repose le cadre, on attend un souffle. Personne n'est piqué. Après deux ratés, un pot de moins.
- **Seul,** on récolte comme aujourd'hui, le toit fermé.
- **L'hiver,** on n'ouvre pas: on s'arrête, et l'on lit ce que l'on entend, l'oreille contre la planche.
- **L'enfumoir** se prend à la cabane du rucher, au nord des ruches, et y retourne.

**Ce que l'artiste prévoit dès maintenant:**

| Pièce | Ce qu'il faut |
|---|---|
| `beehives-toit-1`, `-2`, `-3` | chaque toit est une pièce à part, son origine au milieu de son dessous. Aucun triangle de plus |
| le dessus de chaque ruche, toit enlevé | un creux sombre et trois têtes de cadre: 12 triangles par ruche, 36 en tout; les ruches passent de 188 à 224, pour un budget de 240 |
| `hive-frame` | un cadre de 42 cm sur 25, bois et cire, environ 24 triangles; tenu par les deux bouts de sa barre du haut |
| `bee-smoker` | son origine dans la poignée, le bec vers l'avant; la fumée part du bec |

**Où l'on est à deux, lieu par lieu**

| Lieu | Ce qu'on y fait à deux |
|---|---|
| L'étable | la vache agitée, chaque soir; les trois autres se traient l'un avec l'autre, une fois et demie le lait |
| Le rucher | le cadre de miel, tous les trois jours |
| La barrière, le pré | tranche 3: l'ardoise et la file |
| La cour, les rubans | tranche 3: la cloche et la brume, une fois |
| Partout ailleurs | on se partage le travail, et l'on se retrouve à 18 h |

## La ferme paie son temps

`economie_ferme.py` chronomètre la tournée sur la grille du plan: de la porte de la maison et retour, à la course, au plus court. Pour chacun, 269 et 268 m, 37,5 et 38,0 s de gestes; plus une fournée et la vente. Elle comprend les ronces, le quai, le foin, les quatre vaches, les trois soins, la traite et la vache agitée. Puis le simulateur du jeu, inchangé, refait la journée avec ce temps en moins **et la caisse du café déjà entamée.** Le rapport est ce que rapporte la ferme, sur ce que ce temps et cette caisse auraient rapporté ailleurs.

| La tournée | Par jour | Temps, à deux | Rapport, médian | Tranquille: pièce, étage | Médian | Appliqué |
|---|---|---|---|---|---|---|
| **sans la ferme** | | | | 25 et 41 | 20 et 32 | 19 et 30 |
| **une gourmandise, une fournée (le cas normal)** | 28,85 € | 164 s | 98 % | 25 et 42 | 20 et 32 | 19 et 30 |
| les quatre premiers jours: ni recette ni gourmandise | 20,60 € | 154 s | 86 % | 26 et 44 | 20 et 33 | 19 et 30 |
| partis une demi-heure trop tôt | 28,85 € | 227 s | 83 % | 27 et 47 | 20 et 33 | 19 et 31 |
| aucune gourmandise | 25,85 € | 164 s | 93 % | 25 et 43 | 20 et 33 | 19 et 30 |
| quatre gourmandises | 37,85 € | 164 s | 105 % | 24 et 39 | 20 et 32 | 19 et 30 |
| aucune fournée | 23,60 € | 154 s | 92 % | 26 et 43 | 20 et 33 | 19 et 30 |
| deux fournées | 34,10 € | 174 s | 102 % | 24 et 41 | 20 et 32 | 19 et 30 |
| crème aux noisettes | 28,35 € | 164 s | 98 % | 25 et 42 | 20 et 32 | 19 et 30 |
| goûter (tranche 2) | 32,60 € | 166 s | 102 % | 24 et 41 | 20 et 32 | 19 et 30 |
| chacun de son côté, sans traire à deux | 22,85 € | 164 s | 88 % | 26 et 44 | 20 et 33 | 19 et 30 |
| en deux voyages | 28,85 € | 200 s | 89 % | 26 et 44 | 20 et 33 | 19 et 30 |
| sans nourrir | 6,20 € | 152 s | 37 % | 29 et 50 | 21 et 34 | 19 et 31 |
| tranche 2, une semaine: printemps, été | 38,92 € | 202 s | 101 % | 25 et 42 | 20 et 32 | 19 et 30 |
| tranche 2, une semaine: automne, hiver | 29,15 € | 184 s | 94 % | 25 et 42 | 20 et 32 | 19 et 30 |
| tranche 3: la file réussie | 40,85 € | 204 s | 102 % | 24 et 41 | 20 et 32 | 19 et 30 |
| glanée en passant, ni nourrie ni traite avec soin | | | | 24 et 40 | 20 et 32 | 19 et 30 |

**Lecture.**
- **Les quatre premiers jours** (du 11e au 14e jour de la partie), il n'y a ni recette, ni gourmandise connue, ni mûres: 20,60 €, soit 86 % pour le duo médian et 73 % pour le tranquille. Le premier soir, sans avoir nourri, 37 %.
- **Quitter la maison vers 17 h 39.** Il faut 38 et 44 s pour nourrir avant 18 h. Les vaches marchent ensuite 60,4 s; vos soins en prennent 35 et 31, il reste 25 et 29 s d'attente, comptées dans la tournée. Partis une demi-heure trop tôt: 83 %.
- **La bûche et la pierre** prises en chemin (2,00 €) sont comptées: elles se vendent en ville, pas au café; les compter dans sa caisse défavorise la ferme.
- **La cible est tenue** pour le duo médian: entre 90 et 110 % dans chaque tranche. La pêche rapporte 9,2 centimes par seconde de joueur, vente comprise; la tournée normale, 8,8.
- **Aucun prix existant n'a bougé.** Les leviers sont le lait crémeux (3,00 € au lieu de 0,90), les trois plats et la portion de plus d'une fournée parfaite. Aucune durée de geste n'a été raccourcie.
- **Ce qui ne paie pas:** traire sans avoir nourri (37 %, et la maison attend un ou deux jours chez le médian, quatre à neuf chez le tranquille). C'est voulu: le jeu l'enseigne dès le premier soir. Deux voyages au lieu d'un non plus (89 %).
- **Le duo tranquille** paie l'étage un jour plus tard avec la tournée de tous les jours, à la tranche 1 comme à la tranche 2. Avec les quatre gourmandises, il gagne un jour sur la pièce et deux sur l'étage.
- **Le duo appliqué** garde ses dates, même en glanant ce qui se ramasse; l'étage n'attend un jour que s'il part trop tôt ou ne nourrit pas.
- **Le carré prêté** prend 4,2 s par jour à deux, donne trois betteraves par jour et ne se revend pas: il ne peut plus servir de second potager.

## Tranche 2: le rucher et les champs

- **Le miel:** deux bancs, trois pots chacun, tous les trois jours, au printemps et en été; deux visites par semaine, les deux joueurs au même banc. 3,80 € le pot, ou le goûter.
- **Quatre bêtes sans lait** au pré bas: Noisette, Pâquerette, Marquise, Grisette.
- **Le carré prêté:** de la betterave, pour les bêtes. Paulin donne la graine.
- **L'osier,** l'hiver, aux saules: huit brins et un établi font un panier à poser chez soi.
- **Six soins de plus,** qui donnent leurs propres paniers: rubans, poireaux, épouvantail, clôture, cageot, eau des abeilles. Ils se répondent: le ruban donne la ficelle, la ficelle relie la clôture; le fumier et l'épouvantail donnent le grain des nichoirs et des pigeons.

## Tranche 3: le soir

### La rentrée des vaches, à deux

De 15 h 30 à 17 h 45, soit 4 min 41 réelles. La file elle-même demande 38,6 s, et les vaches 53,6 s de plus jusqu'à leur stalle.

1. **L'un tient le vantail ouvert,** à son bout, côté chemin. L'ardoise est à un pas. Lâché, le vantail retombe. De là, il ne voit aucune laitière au pré, à aucun zoom.
2. **L'autre est au pré.** Il voit les vaches et leurs signes; l'ardoise ne lui est pas lisible.
3. **Deux indices sur quatre, tirés chaque soir:** un ruban au cou, une fleur derrière la corne, de la paille sur le dos, une cloche fêlée au cou. **Les quatre se voient:** la cloche fait paraître trois traits d'encre à chaque tintement. Aucune bête ne porte l'un d'eux d'office. « Des quatre laitières. La première: celle à la fleur. Réglisse avant Duchesse. Celle à la cloche fêlée juste avant Biscotte. »
4. **Aucun des deux n'a la réponse.** `ardoise.py` essaie les 2 304 soirs possibles: une solution, une seule.
5. **La vache appelée se range près de la barrière,** dans l'écran de celui qui tient. Mauvaise file: la première mal placée retourne brouter.
6. **Bonne file:** la traite s'ouvre tout de suite, et chaque vache nourrie donne **un crémeux de plus.** À jeun, la file n'ouvre que la traite: elle ne remplace pas le repas.

### La brume: une histoire, une fois

Quand Paulin a dit « Je me perds » (200 points d'amitié), un jour de brume, entre 15 h et 16 h 30.

1. Margot, à son étal: « Paulin n'est pas rentré. Avec cette brume. ... Il ne faut pas dire que je te l'ai dit. »
2. **L'un sonne la cloche, l'autre part de ruban en ruban,** sans repère à l'écran. Ce sont les rubans qui le guident; la cloche accompagne, et les deux l'entendent.
3. Paulin est au dernier: « Je ne suis pas perdu. Je regarde le champ. ... On ne le voit pas, non. »
4. Tous à la cloche. Margot: « La soupe est chaude. Vous restez, tous les deux ? Il restait justement cinq assiettes. »

Si la brume se lève, Paulin rentre seul, Margot le dit, et l'histoire reprend à la brume suivante. Jouée jusqu'au bout sur une copie. La cloche demande la brique « sonner »: sans elle, la tranche ne se livre pas.

## Les étapes, jusqu'au 80e jour

| Jours nourris | Qui | Ce qui arrive | Tranche |
|---|---|---|---|
| 3 | Réglisse, Lune, Duchesse | une recette chacune (Duchesse: à la tranche 2) | 1, 2 |
| 5 | Noisette et Pâquerette | trois œufs | 2 |
| 10 | Duchesse | **les pots de sa première crème:** « Pots de Duchesse », avec la craie de Margot et de Paulin dessus | 1 |
| 15 | Marquise et Grisette | quatre crémeux, « le fond du bidon » | 2 |
| 15, l'hiver venu | Biscotte | la nouvelle: au printemps, on sera un de plus | 1 |
| 20, au printemps | Biscotte | **un veau.** Paulin refuse de lui donner un nom. Il l'appelle Grelot | 1 |
| 40 | Comtesse | **la baratte de la mère de Paulin,** introuvable en boutique | 1 |
| **60** | Duchesse | **le tabouret de traite de Paulin:** « Celui-là a pris ta forme. » Un objet à lui, « Tabouret de Paulin », gravé dessous; celui de Basile, à 6 €, ne l'est pas | 1 |
| **vers 80** | le veau, 30 jours | **Grelot est grand.** Il quitte le flanc de sa mère, et cela se voit au pré | 1 |

## Les briques

- **Existantes:** `harvest`, `gather`, `feed`, `read`, `sit`, `relieve`, `field`, les quêtes, les recettes, les conditions.
- **À coder:** « soigner » (`care`), « chacun son rôle » (`duo` sur la récolte, et une fiche `gestes-a-deux/`), « sonner » (`ring`), et trois champs neufs sur `feed`, `harvest` et `field`. Tailles dans `couts.md`.
