# La ferme d'Aubrune remplie: des vaches au pré, du miel au rucher (version 4)

Proposition du 30 décembre 2026. **Rien n'est posé dans le jeu.** Réponse du client (question 65): « Garder l'étendue et la remplir: vaches au pré et miel au rucher ». Aucune haie ni aucun talus n'avance.

## Avis du manager, en attente du client

Les versions 1 à 3 ont été relues de près et corrigées. Celle-ci répond à la fournée 79 et attend sa relecture: elle n'est pas encore à montrer au client. Restent valables: bêtes dehors l'hiver aussi; mouvement de la tête et de la queue livré avec le troupeau; une vache d'essai regardée à la caméra du jeu avant le troupeau. La place dans les données (question 73) dépend du client.

## En bref

- **La pleine:** 136 éléments, dont 135 à l'étape 1. Quatre laitières, la vieille Comtesse, deux vaches sans lait, deux génisses, un veau un printemps, six ruches, une étable, une oseraie, une haie à mûres et noisettes.
- **Nourrir sert tous les jours:** une bête nourrie la veille ou le jour même donne un lait crémeux, seul bon pour le goûter. Les cadeaux s'étalent de 3 à 40 jours.
- **Un moment à deux dès l'étape 1:** « Un soir de brume ». L'un reste à la cloche, l'autre va au bout des rubans chercher Paulin.
- **Les écrans sans rien à faire,** au printemps à midi, sans compter ni fourrage ni sièges: 95,5 % aujourd'hui, 89,9 % avec la petite, 40,0 % avec la pleine.
- **La petite:** 14 éléments en 3 074 octets. La ferme reste vide pour l'essentiel.
- **La pleine demande du code neuf** (`couts.md`). Sans lui, on ne la livre pas.

Le dessin: `plan.png`, un midi d'été, tracé depuis `ferme.json`, seule source des positions.

## Les lieux, et pourquoi là

1. **Le pré des laitières.** Le plus près de l'étable. Duchesse, blanche à taches rousses; Réglisse, noire, une raie blanche sur le dos; Biscotte, toute rousse; Lune, toute blanche. Comtesse, grise, y reste jour et nuit.
2. **La barrière.** Ouverture de 4 m, gond au sud. Ouvert, le vantail tourne d'un quart et guide les bêtes vers le passage. La clôture va de l'eau à la haie du sud, avec trois portillons: un sur la rive, un près de la barrière, un au noyer.
3. **L'étable.** Dans la largeur de la grange, contre son pignon sud. Quatre vaches entrent droit, tête à la mangeoire, l'eau entre les têtes, un mètre au flanc. Le matin, elles sortent à reculons. Deux poteaux seulement, à 2 m derrière elles, dans l'axe des allées. **Le toit s'efface** quand un joueur est dessous.
4. **Le pré aux foins.** Le foin attend entre le chemin et la grange. Léon a sa meule et son tas de pierres. Le fumier est derrière l'étable, loin de la pompe.
5. **Le Gros Noyer.** Un banc face à Comtesse, un portillon.
6. **La sortie du gué.** Le premier écran de la ferme: le quai où le laitier du bourg prend les bidons, et son ardoise; les pierres qui restent du gué refait; un noisetier à la pointe des chemins.
7. **La cour.** L'étal de Margot au sud du chemin, elle derrière; la cloche, le linge, un banc, une lanterne. Les deux portes restent libres sur 2 m.
8. **Les champs de Paulin.** Six piquets au ruban rouge, un tous les 9 m, jusqu'à la cour. Des tas de pierres au bord du labour, là où la charrue les jette; la herse au bout, là où l'on dételle; trois touffes de liseron.
9. **L'oseraie.** Quatre saules têtards sur la rive: l'osier l'hiver, la feuillée pour les bêtes le reste de l'année.
10. **Le rucher.** Entrées au sud-est, des noisetiers à l'ouest en coupe-vent, dont le pollen nourrit les abeilles dès l'hiver. Rien de haut sur 7 m devant les ruches.
11. **Le pré bas.** Deux paires de bêtes, chacune à son piquet, l'eau au bord des deux cercles de corde.
12. **La haie du sud.** Sept trouées: trois de ronces, quatre de noisetiers.

## La table des heures

Une seule table, dans `ferme.json` (`horaires`). Les conditions des bêtes et de la barrière, les postes des habitants et ce document la lisent; le contrôle refuse une heure qui n'y est pas.

| De | À | Quoi |
|---|---|---|
| 7 h | 8 h | Paulin assis au flanc de Duchesse |
| 7 h | 20 h | Margot derrière son étal |
| 7 h | 14 h | Léon debout au pied de sa meule |
| 7 h 45 | 8 h 30 | barrière ouverte: elles sortent à 8 h |
| 8 h | 18 h 30 | les laitières au pré: on les nourrit |
| 8 h | 19 h | Paulin aux champs |
| 13 h 30 | 16 h 30 | Martial assis face à la croix |
| 15 h 30 | 18 h 15 | étape 2: la rentrée à deux, barrière tenue par un joueur |
| 18 h 15 | 19 h | barrière ouverte: elles rentrent à 18 h 30 |
| 18 h 30 | 8 h | les laitières à l'étable: on trait |
| 19 h | 20 h | Paulin assis au flanc de Duchesse |

**À l'étape 2,** la rentrée à deux ne dépend plus de l'horloge: file réussie, un fait « rentrées ce soir » met les vaches à l'étable et ouvre la traite tout de suite. 18 h 30 reste l'heure de secours. La fenêtre se ferme à 18 h 15: une file en cours est alors finie par les bêtes elles-mêmes, sans perte. Si l'un des joueurs se déconnecte, la barrière retombe et la file attend. Pas de version du matin.

**Ce que l'écran montre vraiment:** Léon est debout au pied de sa meule, il ne saute pas; Paulin est assis au flanc de Duchesse, mains immobiles. Deux répliques déjà en jeu disent autre chose, à réécrire à la pose: « Le matin, je saute dans le foin de la grange » (`leon-quotidien`) et « Le matin, je suis aux champs » (`paulin-quotidien`), fausse de 7 h à 8 h.

**Les soirs de fête,** Paulin et Margot sont au bourg jusqu'à 22 h. Les vaches rentrent seules et la traite est aux joueurs. Les bêtes n'apparaissent qu'une fois le gué refait.

## Le soir et la nuit

- **À l'étable:** quatre vaches à traire, à la lanterne.
- **Dehors:** Comtesse et les quatre bêtes du pré bas, à nourrir.
- **Cinq lanternes neuves à l'est et au sud:** au bout des rubans (Margot l'allume pour Paulin), près du rucher, au pré bas, au bout sud des rangs, à la passerelle. Avec celles de la cour et de l'étable, sept.
- **Au rucher:** l'oreille contre la planche, on entend ronfler les abeilles.

## Les vides

« Rien à faire »: la méthode de l'essai QC01, un écran de 14 m sur 10 m. « Rien à voir ni à faire »: l'écran du jeu, 18 m sur 13 m. Les habitants, la pêche, les insectes et le veau ne comptent pas. Une touffe qui met deux jours ou plus à revenir est tenue pour cueillie: elle ne compte jamais. La pleine est mesurée à l'étape 1.

| | Aujourd'hui, midi | Petite, midi | Pleine, midi | Pleine, 21 h |
|---|---|---|---|---|
| Printemps: **sans trèfle, liseron, foin ni sièges**, celle que l'on vise | 95,5 % | 89,9 % | 40,0 % | 42,1 % |
| Été: **sans trèfle, liseron, foin ni sièges**, celle que l'on vise | 95,5 % | 89,9 % | 38,3 % | 40,4 % |
| Automne: **sans trèfle, liseron, foin ni sièges**, celle que l'on vise | 96,6 % | 91,0 % | 38,4 % | 40,5 % |
| Hiver: **sans trèfle, liseron, foin ni sièges**, celle que l'on vise | 96,6 % | 91,0 % | 40,0 % | 42,2 % |
| Printemps: tout compté, touffes cueillies exclues | 93,8 % | 82,2 % | 32,3 % | 35,1 % |
| Été: tout compté, touffes cueillies exclues | 93,8 % | 82,2 % | 30,6 % | 33,4 % |
| Automne: tout compté, touffes cueillies exclues | 94,8 % | 83,1 % | 30,7 % | 33,5 % |
| Hiver: tout compté, touffes cueillies exclues | 94,8 % | 83,1 % | 32,4 % | 35,2 % |
| Printemps: la plus dure: ce qui se lit ou se regarde est retiré aussi | 95,5 % | 89,9 % | 62,0 % | 64,3 % |
| Été: la plus dure: ce qui se lit ou se regarde est retiré aussi | 95,5 % | 89,9 % | 59,7 % | 62,0 % |
| Automne: la plus dure: ce qui se lit ou se regarde est retiré aussi | 96,6 % | 91,0 % | 51,2 % | 53,3 % |
| Hiver: la plus dure: ce qui se lit ou se regarde est retiré aussi | 96,6 % | 91,0 % | 63,2 % | 65,4 % |
| Printemps: plus grand vide « rien à faire », même compte que la première ligne | 11 795 m² | 11 066 m² | 1 492 m² | 1 964 m² |
| Été: plus grand vide « rien à faire », même compte que la première ligne | 11 795 m² | 11 066 m² | 1 492 m² | 1 777 m² |
| Automne: plus grand vide « rien à faire », même compte que la première ligne | 11 938 m² | 11 209 m² | 1 500 m² | 1 777 m² |
| Hiver: plus grand vide « rien à faire », même compte que la première ligne | 11 938 m² | 11 209 m² | 1 500 m² | 1 964 m² |
| Printemps: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 728 m² | 137 m² | 137 m² |
| Été: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 728 m² | 137 m² | 137 m² |
| Automne: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 728 m² | 137 m² | 137 m² |
| Hiver: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 728 m² | 137 m² | 137 m² |

| Pleine, tout compté | Printemps | Été | Automne | Hiver |
|---|---|---|---|---|
| Nord-ouest, midi | 34,2 % | 34,2 % | 34,2 % | 34,2 % |
| Nord-est, midi | 28,2 % | 28,2 % | 28,4 % | 28,4 % |
| Sud-ouest, midi | 37,0 % | 33,5 % | 33,5 % | 37,0 % |
| Sud-est, midi | 31,6 % | 28,7 % | 28,7 % | 31,6 % |
| Nord-ouest, 21 h | 43,2 % | 43,2 % | 43,2 % | 43,2 % |
| Nord-est, 21 h | 28,2 % | 28,2 % | 28,4 % | 28,4 % |
| Sud-ouest, 21 h | 42,1 % | 38,5 % | 38,5 % | 42,1 % |
| Sud-est, 21 h | 31,6 % | 28,7 % | 28,7 % | 31,6 % |

**Lecture.**
- La cible de 45 % est tenue en toute saison, à midi et à 21 h, sans fourrage ni sièges. Les quatre quarts la tiennent aussi, tout compté. Le contrôle refuse désormais un plan qui la dépasse à midi.
- **La ligne la plus dure dit la limite:** sans ce qui ne fait que se lire ou se regarder, la moitié des écrans ou plus reste sans récolte ni travail. Onze noisetiers ne se secouent que l'automne; le reste de l'année, on les regarde.
- L'ardoise de l'étape 2 gagne moins d'un point.

**Vides gardés, et pourquoi.**
- Le plus grand, vers (274 ; 162): le chemin entre l'oseraie et le rucher. On y voit le panneau, les ruches et deux bancs; rien n'y est posé pour laisser le couloir de vol et le chemin libres.
- Le soir, le milieu du pré: les laitières sont rentrées.
- La sortie du gué n'est plus dans la liste.

## Ce qui manque dans le plus grand vide: pistes, rien n'est posé

**Ce que c'est.** Les 1 492 m² ne sont pas une place vide. Ce sont des bandes de quelques mètres entre les points, d'un seul tenant de la rive (x 215) au pré bas (x 321), avec le chemin des Champs au milieu. On y **voit** toujours quelque chose; ce qui manque, c'est une activité entre deux objets. Ajouter des objets un à un coûte cher et répète le même geste.

**Piste 1, la meilleure: des insectes.** Le jeu sait les faire vivre par zones, sans meuble à brique. Deux zones sont déjà à la ferme (`pre-aux-foins` et `pre-bas`), et les mesures ci-dessus ne les comptent pas. On en propose quatre: l'oseraie (berge: libellules), le rucher (pré: bourdons, papillons), le labour (potager: coccinelles) et la haie du sud (lisière).

**Piste 2: trois trouvailles que le jeu possède déjà,** là où la bande est la plus large: un creux d'eau dans le pré bas, avec ses coquilles (297,5 ; 174,5); du bois mort sous l'arbre du chemin (275,5 ; 161,5); les plumes du héron sur la rive (227,5 ; 142,5). Aucun modèle neuf.

| Printemps, midi | Sans fourrage ni sièges | Plus grand vide | Sans ce qui se lit ou se regarde |
|---|---|---|---|
| Version 4 | 40,0 % | 1 492 m² | 62,0 % |
| Avec les deux zones d'insectes déjà en place | 38,0 % | 1 326 m² | 59,5 % |
| Piste 1 | 34,5 % | 1 090 m² | 55,3 % |
| Piste 2 | 37,1 % | 799 m² | 59,0 % |
| **Les deux pistes** | **31,7 %** | **441 m²** | **52,2 %** |
| Les deux pistes, et onze objets à regarder sans brique | 39,4 % | 1 510 m² | 52,3 % |

**Coût des deux pistes:** 1 919 octets, trois meubles à briques, aucun modèle. Essayé sur une copie: les données se chargent si l'on libère d'abord des briques (`couts.md`), et les jours 19 et 32 du duo médian ne bougent pas. Un seul essai d'accès refuse les plumes du héron: faute de repère de chemin sur la rive, le jeu les rattache à l'autre berge. Il faudra ce repère à la pose.

**Limites.** Un insecte n'est pas toujours là: deux au plus par zone, il faut le filet, presque rien l'hiver, et le soir surtout l'été. Seul le cœur de chaque zone est compté. **Il reste plus de la moitié des écrans sans récolte ni travail,** même avec les deux pistes: au-delà, il faudrait davantage de choses qui vivent, pas davantage de choses posées.

## Les constats de la relecture

| Constat | Réponse, à vérifier dans `ferme.json` ou `fiches.json` |
|---|---|
| DQ05, la boucle s'éteint en cinq jours | **Corrigé ainsi:** lait crémeux chaque jour pour qui a nourri; cadeaux à 3, 5, 10, 20 et 40 jours, dont deux objets introuvables en boutique; réaction au repas à deux chiffrée. Trèfle de 25 touffes à 5, liseron de 10 à 3, foin de 11 meules à 3 |
| Mesures, le trèfle porte le résultat | **Corrigé ainsi:** nouvelle ligne sans fourrage ni sièges, c'est elle que l'on vise; touffes cueillies exclues; ligne au nom trompeur retirée |
| DP02, sortie du gué | **Corrigé ainsi:** quai aux bidons (178 ; 149,5), pierres (173,5 ; 157,5), noisetier (188,5 ; 150,5) |
| DP07, rive nord et bande sud | **Corrigé ainsi:** oseraie, taupinières, laisse de crue, haie à mûres et noisettes, herse |
| DQ01, DN02, ordres impossibles | **Corrigé ainsi:** `ardoise.py` tire l'ordre, puis choisit la phrase. Les 384 soirs possibles ont tous au moins deux phrases, chacune avec une solution et une seule. Les vaches sont nommées. La vache couchée change |
| DQ02, l'ardoise se lit à deux | **Corrigé ainsi:** elle ne se lit qu'en tenant la barrière; c'est chiffré dans `couts.md` |
| DP01, ardoise devant le portillon | **Corrigé ainsi:** portillon nord en (161,5 ; 162,5), ardoise en (162,5 ; 166,5); le contrôle vérifie les deux côtés de chaque portillon, étape 2 comprise |
| DQ03, DP06, DM03, les heures | **Corrigé ainsi:** une table, et « rentrées ce soir » à l'étape 2. La version du matin est retirée |
| DP04, piquets et cordes | **Corrigé ainsi:** quatre éléments `piquet-de-pature` et leur modèle; piquets à 6 et 7 m l'un de l'autre pour des cordes de 3 m; l'eau au bord. Dans la petite, le piquet fait partie du modèle de la vache |
| DN06, DQ04, le lien monte de deux | **Corrigé ainsi:** une bête, un lien, un seul meuble qui se nourrit; à l'étable on ne fait que traire. Essayé à deux sur trois jours: +1 par jour pour les neuf |
| DQ06, bonus à deux | **Corrigé ainsi:** calcul refait avec 1,5 (`gameplay.md`) |
| DQ07, pas d'histoire | **Corrigé ainsi:** « Un soir de brume », le veau, et une réplique qui ne promet plus rien. La réaction des bêtes selon le lien est chiffrée |
| DP03, étable plus large que la grange | **Corrigé ainsi:** 7 m, de x 185 à 192 |
| DP05, la clôture coupe la rive | **Corrigé ainsi:** portillon de la rive en (161,5 ; 146,5) |
| DP08, la nuit à l'est et au sud | **Corrigé ainsi:** cinq lanternes |
| DM01, poteaux trop près | **Corrigé ainsi:** deux poteaux, à 46 cm du flanc le plus proche et 2 m derrière les vaches |
| DM02, bout du vantail à 1 m du gond | **Corrigé ainsi:** vantail ouvert en travers, dessiné avec un décalage (`decal`) qui le pose sur le gond |
| DN03, aucun geste propre à deux à l'étape 1 | **Corrigé ainsi:** « Un soir de brume » exige les deux joueurs au même moment, à 58 m l'un de l'autre |
| DN05, bêtes sans suite, goûter sans miel | **Corrigé ainsi:** Marquise et Grisette donnent du lait crémeux de Margot à 15 jours. Le miel se garde: ce que l'on récolte l'été sert l'hiver |
| DQ08, modèles chers | **Corrigé ainsi:** sortent la charrette à foin (600 triangles), la haie neuve (280), la génisse à part (500) et la balançoire (100), avec son code |
| Le contrôle | **Corrigé ainsi:** dix-neuf erreurs de plus à refuser. Ce sont mes propres contrôles, durcis |
| Pesée, `poids.json` | **Corrigé ainsi:** écrit seulement avec `--json` |

## Contrôles

- `controler_ferme.py`: 0 faute sur les deux versions. `eprouver_ferme.py`: 45 erreurs refusées sur 45. `ardoise.py`: 384 soirs sur 384.
- **Sur une copie du jeu, à deux joueurs:** traite des quatre laitières depuis leur flanc; repas et liens des neuf bêtes; barrière ouverte à 8 h et 18 h 30, fermée à 7 h, 10 h, 17 h 30, 20 h et 23 h; saule, noisetier, fumier, taupinières, pierres, quai et cloche aux bonnes saisons; « Un soir de brume » joué du début à la fin.
- **Essais du jeu:** 80 sur chaque version (données, accès, commerces, verrous, cuisine, friche), plus les demandes, les fêtes, les habitants et les quêtes sur la pleine. Deux essais de quêtes et un de demandes dépassent leur délai quand plusieurs suites tournent ensemble; rejoués à part, ils passent. L'essai des habitants demande que l'on y déclare les faits `rue.lien.*`.
- **Regardé de près, au double de la taille:** le pré et le gond, l'étable et la cour, le rucher, les cordes du pré bas. Trouvés et corrigés: un saule et un tas de pierres sous un arbre déjà semé.

## Élément par élément

| Élément | Place (x ; y) | Sens | Taille (large x profond, haut) | Quand | Pourquoi là | Versions |
|---|---|---|---|---|---|---|
| Duchesse, blanche à taches rousses, au pré (`duchesse-au-pre`) | 153,5 ; 165,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | près de la barrière, vue du chemin | pleine |
| Réglisse, noire, une raie blanche sur le dos, au pré (`reglisse-au-pre`) | 153,5 ; 150,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | le mufle à l'auge de la pompe | pleine |
| Lune, toute blanche, au pré, couchée (`lune-au-pre`) | 138,5 ; 172,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | 8 h à 18 h 30 | contre la haie de l'ouest, à l'abri du vent | pleine |
| Biscotte, toute rousse, au pré (`biscotte-au-pre`) | 152,5 ; 177,5 | tête au sud | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | au sud du pré, vers le noyer | pleine |
| le veau de Biscotte (`veau`) | 150 ; 176,5 | tête à l'ouest | 1,3 x 0,4 m, 0,8 m | dès un printemps, une fois né | contre Biscotte, sa mère | pleine |
| Comtesse, la vieille vache grise, couchée (`comtesse`) | 149,5 ; 188,5 | tête à l'est | 2,3 x 1,1 m, 1,0 m | jour et nuit | sans lait, elle dort dehors: la barrière se ferme aussi la nuit | pleine |
| pompe à eau (`pompe-du-pre`) | 155,5 ; 150,5 | sud | 0,8 x 1,0 m, 1,2 m | toujours | l'eau de la nappe, à 8 m de la rivière | petite et pleine |
| banc de ferme (`banc-rive-ouest`) | 154 ; 146,5 | nord | 1,9 x 0,4 m, 0,5 m | toujours | face à la rivière, à 4 m de l'eau | petite et pleine |
| meule, on y prend du foin (`foin-du-pre`) | 138 ; 186 | sud | 1,9 x 1,8 m, 1,3 m | toujours | le foin de Comtesse et des laitières, toute l'année | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-1`) | 146,5 ; 170,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle repousse dans le pré | pleine |
| noisetier (`noisetier-pre-1`) | 140,5 ; 160,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | dans le pré, à l'ombre pour les bêtes | pleine |
| clôture de pré, 5 m (`cloture-1`) | 161,5 ; 143,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| portillon de jardin (`portillon-de-la-rive`) | 161,5 ; 146,5 | nord-sud | 1,0 x 0,1 m, 1,0 m | toujours | la clôture ne coupe plus la rive: on passe d'un banc à l'autre | pleine |
| clôture de pré, 5 m (`cloture-2`) | 161,5 ; 149,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-3`) | 161,5 ; 154,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-4`) | 161,5 ; 159,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| portillon de jardin (`portillon-nord`) | 161,5 ; 162,5 | nord-sud | 1,0 x 0,1 m, 1,0 m | toujours | on passe, les vaches non; à 4 m de l'ardoise | pleine |
| clôture (`cloture-courte-1`) | 161,5 ; 164 | nord-sud | 2,0 x 0,1 m, 1,1 m | toujours | du portillon à la barrière | pleine |
| clôture (`cloture-courte-2`) | 161,5 ; 166 | nord-sud | 2,0 x 0,1 m, 1,1 m | toujours | du portillon à la barrière | pleine |
| barrière de pré (`barriere-fermee`) | 161,5 ; 169 | nord-sud | 3,9 x 0,1 m, 1,2 m | le reste du temps | le gond au sud; fermée tant qu'une bête est au pré | pleine |
| la barrière, ouverte (`barriere-ouverte`) | 159 ; 171,5 | est-ouest | 3,9 x 0,1 m, 1,2 m | 7 h 45 à 8 h 30 et 18 h 15 à 19 h | le même vantail, tourné d'un quart sur son gond: il guide les bêtes vers le passage | pleine |
| clôture de pré, 5 m (`cloture-5`) | 161,5 ; 173,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| clôture de pré, 5 m (`cloture-6`) | 161,5 ; 178,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| clôture de pré, 5 m (`cloture-7`) | 161,5 ; 183,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| portillon de jardin (`portillon-sud`) | 161,5 ; 188,5 | nord-sud | 1,0 x 0,1 m, 1,0 m | toujours | du chemin au banc, au pied du noyer | pleine |
| clôture de pré, 5 m (`cloture-8`) | 161,5 ; 191,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| clôture de pré, 5 m (`cloture-9`) | 161,5 ; 196,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| clôture de pré, 5 m (`cloture-10`) | 161,5 ; 201,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| ardoise du troupeau (`ardoise-du-troupeau`) | 162,5 ; 166,5 | est | 0,8 x 0,7 m, 1,5 m | toujours | là où le vantail se ferme: on la lit en le tenant, et seulement ainsi | pleine, étape 2 |
| étable ouverte (`etable`) | 188,5 ; 175 | sud | 7,0 x 6,0 m, 3,0 m | toujours | collée au pignon sud de la grange, dans sa largeur: abri du nord, foin derrière le mur | pleine |
| Duchesse, à l'étable (`duchesse-a-l-etable`) | 185,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Réglisse, à l'étable (`reglisse-a-l-etable`) | 187,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Biscotte, à l'étable (`biscotte-a-l-etable`) | 189,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Lune, à l'étable (`lune-a-l-etable`) | 191,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| abreuvoir de pierre (`auge-de-l-etable-1`) | 186,5 ; 172,5 | sud | 1,0 x 0,8 m, 1,2 m | toujours | l'eau entre Duchesse et Réglisse | pleine |
| abreuvoir de pierre (`auge-de-l-etable-2`) | 190,5 ; 172,5 | sud | 1,0 x 0,8 m, 1,2 m | toujours | l'eau entre Biscotte et Lune | pleine |
| tabouret de ferme (`tabouret-de-traite`) | 186,5 ; 174,5 | ouest | 0,3 x 0,4 m, 0,5 m | toujours | au flanc de Duchesse, sous le toit: Paulin s'y assied | pleine |
| lanterne de quai (`lanterne-de-l-etable`) | 194,5 ; 177,5 | ouest | 0,5 x 1,0 m, 3,0 m | toujours | on trait à la lumière; une lanterne du quai, reprise par Paulin | pleine |
| tas de fumier (`tas-de-fumier`) | 175 ; 179 | sud | 1,9 x 1,9 m, 0,9 m | toujours | derrière l'étable, près du chemin qui mène aux champs, loin de la pompe | pleine |
| meule de Léon, où l'on s'assoit (`meule-de-leon`) | 168 ; 163 | sud | 1,9 x 1,8 m, 1,3 m | toujours | contre le chemin: celle de Léon | pleine |
| meule, on y prend du foin (`foin-de-la-grange`) | 175 ; 172 | sud | 1,9 x 1,8 m, 1,3 m | toujours | la prochaine à rentrer | pleine |
| banc de ferme (`banc-du-noyer`) | 156 ; 188 | ouest | 1,9 x 0,4 m, 0,5 m | toujours | à l'ombre, face à Comtesse | pleine |
| croix de chemin (`croix`) | 186,7 ; 194,5 | ouest | 0,9 x 0,9 m, 1,9 m | toujours | là où la vieille route continuait | pleine |
| banc de ferme (`banc-de-la-croix`) | 179,5 ; 195 | est | 1,9 x 0,4 m, 0,5 m | toujours | face à la croix: la place de Martial | pleine |
| clôture de pré, 5 m (`fin-de-la-route`) | 182,5 ; 200,5 | est-ouest | 5,0 x 0,1 m, 1,1 m | toujours | barre la vieille route là où elle s'arrête | pleine |
| quai aux bidons (`quai-aux-bidons`) | 178 ; 149,5 | sud | 1,8 x 0,9 m, 1,3 m | toujours | au bord de la route, au sortir du gué: le laitier du bourg y prend les bidons | pleine |
| banc de ferme (`banc-du-gue`) | 177 ; 146 | nord | 1,9 x 0,4 m, 0,5 m | toujours | face à la rivière, à côté du gué | petite et pleine |
| noisetier (`noisetier-du-gue`) | 188,5 ; 150,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | au coin des deux chemins, dans la pointe que personne ne fauche | pleine |
| tas de pierres du labour (`pierres-du-gue`) | 173,5 ; 157,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | les pierres plates qui restent du gué refait | pleine |
| table à manger (`etal-de-margot`) | 203 ; 162 | nord | 1,4 x 0,8 m, 0,8 m | toujours | tourné vers le chemin, hors du passage de la porte | pleine |
| cagette de légumes (`cageot-de-margot`) | 204,5 ; 162,5 | sud | 0,6 x 0,4 m, 0,3 m | toujours | au bout de l'étal | pleine |
| corde à linge (`corde-de-margot`) | 204 ; 167 | sud | 3,1 x 0,1 m, 1,9 m | toujours | au soleil, derrière l'étal | pleine |
| banc de ferme (`banc-de-la-cour`) | 207,5 ; 162 | ouest | 1,9 x 0,4 m, 0,5 m | toujours | face à l'étal et à la cour | pleine |
| lanterne de quai (`lanterne-de-la-cour`) | 200,5 ; 161,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | le soir, la cour reste le cœur de la ferme | pleine |
| cloche de la cour (`cloche-de-la-cour`) | 194,5 ; 163,5 | est | 1,0 x 1,0 m, 1,7 m | toujours | à l'entrée de la cour: elle appelle à la soupe et, par brume, elle ramène Paulin | pleine |
| piquet au ruban rouge (`piquet-1`) | 208,5 ; 161,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-2`) | 217,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-3`) | 226,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-4`) | 235,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-5`) | 244,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-6`) | 253,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| liseron en fleur dans le rang (`rang-1`) | 220,5 ; 182,5 | sud | 0,6 x 0,6 m, 0,3 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron en fleur dans le rang (`rang-2`) | 236,5 ; 170,5 | sud | 0,6 x 0,6 m, 0,3 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron en fleur dans le rang (`rang-3`) | 253,5 ; 182,5 | sud | 0,6 x 0,6 m, 0,3 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| épouvantail des Delmas (`epouvantail-champs`) | 237,5 ; 176,5 | sud | 1,0 x 0,4 m, 1,7 m | toujours | au centre du labour qu'il garde | pleine |
| banc de ferme (`banc-des-champs`) | 241 ; 193,5 | nord | 1,9 x 0,4 m, 0,5 m | toujours | sur la tournière, face aux rangs | petite et pleine |
| tas de pierres du labour (`pierres-du-labour-1`) | 212,5 ; 178,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | au bord du labour: ce que la charrue remonte se jette là | pleine |
| tas de pierres du labour (`pierres-du-labour-2`) | 262,5 ; 176,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | au bord du labour: ce que la charrue remonte se jette là | pleine |
| tas de pierres du labour (`pierres-du-labour-3`) | 226,5 ; 191,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | au bord du labour: ce que la charrue remonte se jette là | pleine |
| tas de pierres du labour (`pierres-du-labour-4`) | 252,5 ; 191,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | au bord du labour: ce que la charrue remonte se jette là | pleine |
| ronces à mûres (`ronces-du-sud-1`) | 148,5 ; 202,5 | sud | 1,3 x 1,2 m, 0,8 m | toujours | une trouée dans la haie du sud: les ronces ont pris la place | pleine |
| ronces à mûres (`ronces-du-sud-2`) | 238,5 ; 202,5 | sud | 1,3 x 1,2 m, 0,8 m | toujours | une trouée dans la haie du sud: les ronces ont pris la place | pleine |
| ronces à mûres (`ronces-du-sud-3`) | 274,5 ; 202,5 | sud | 1,3 x 1,2 m, 0,8 m | toujours | une trouée dans la haie du sud: les ronces ont pris la place | pleine |
| noisetier (`noisetier-du-sud-1`) | 172,5 ; 202,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | une trouée dans la haie du sud: un noisetier, jamais taillé | pleine |
| noisetier (`noisetier-du-sud-2`) | 216,5 ; 202,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | une trouée dans la haie du sud: un noisetier, jamais taillé | pleine |
| noisetier (`noisetier-du-sud-3`) | 256,5 ; 202,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | une trouée dans la haie du sud: un noisetier, jamais taillé | pleine |
| noisetier (`noisetier-du-sud-4`) | 300,5 ; 202,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | une trouée dans la haie du sud: un noisetier, jamais taillé | pleine |
| saule têtard (`saule-1`) | 251,5 ; 144,5 | sud | 1,8 x 1,8 m, 3,0 m | toujours | le pied au frais, à 4 m de l'eau: l'oseraie des paniers et des ruches | pleine |
| saule têtard (`saule-2`) | 254,5 ; 143,5 | sud | 1,8 x 1,8 m, 3,0 m | toujours | le pied au frais, à 4 m de l'eau: l'oseraie des paniers et des ruches | pleine |
| saule têtard (`saule-3`) | 257,5 ; 144,5 | sud | 1,8 x 1,8 m, 3,0 m | toujours | le pied au frais, à 4 m de l'eau: l'oseraie des paniers et des ruches | pleine |
| saule têtard (`saule-4`) | 265,5 ; 143,5 | sud | 1,8 x 1,8 m, 3,0 m | toujours | le pied au frais, à 4 m de l'eau: l'oseraie des paniers et des ruches | pleine |
| banc de ferme (`banc-rive-1`) | 236 ; 146,5 | nord | 1,9 x 0,4 m, 0,5 m | toujours | au nord du chemin, face à l'eau | petite et pleine |
| banc de ferme (`banc-rive-2`) | 272 ; 147 | nord | 1,9 x 0,4 m, 0,5 m | toujours | face à l'eau, à 5 m | petite et pleine |
| banc de ferme (`banc-passerelle`) | 321 ; 152,5 | nord | 1,9 x 0,4 m, 0,5 m | toujours | à côté de la passerelle, face à l'eau | petite et pleine |
| panneau du rucher (`panneau-du-rucher`) | 264,5 ; 161 | nord | 0,9 x 0,3 m, 2,6 m | toujours | tourné vers le chemin: il prévient avant les ruches | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rive-1`) | 291,5 ; 151,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord du chemin des Champs | pleine |
| laisse de crue (`laisse-de-la-rive`) | 298,5 ; 146,5 | sud | 0,9 x 0,8 m, 0,3 m | toujours | ce que la crue laisse au creux de la berge | pleine |
| banc de trois ruches (`ruches-1`) | 273,5 ; 174,5 | entrées au sud-est | 2,6 x 0,6 m, 1,1 m | toujours | entrées au sud-est, à 15 m du chemin | petite et pleine |
| banc de trois ruches (`ruches-2`) | 273,5 ; 179,5 | entrées au sud-est | 2,6 x 0,6 m, 1,1 m | toujours | le second banc, dans le même alignement | pleine |
| noisetier du coupe-vent (`noisetier-du-rucher-1`) | 270,5 ; 172,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | coupe-vent d'ouest, à 3 m dans le dos des ruches; son pollen nourrit les abeilles dès l'hiver | pleine |
| noisetier du coupe-vent (`noisetier-du-rucher-2`) | 270,5 ; 175,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | coupe-vent d'ouest, à 3 m dans le dos des ruches; son pollen nourrit les abeilles dès l'hiver | pleine |
| noisetier du coupe-vent (`noisetier-du-rucher-3`) | 270,5 ; 178,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | coupe-vent d'ouest, à 3 m dans le dos des ruches; son pollen nourrit les abeilles dès l'hiver | pleine |
| noisetier du coupe-vent (`noisetier-du-rucher-4`) | 270,5 ; 181,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | coupe-vent d'ouest, à 3 m dans le dos des ruches; son pollen nourrit les abeilles dès l'hiver | pleine |
| cabane à outils (`cabane-du-rucher`) | 274 ; 169 | sud | 1,7 x 1,7 m, 2,0 m | toujours | au nord des ruches: elle garde l'enfumoir | pleine |
| eau des abeilles (`eau-des-abeilles`) | 284 ; 172,5 | sud | 1,0 x 0,8 m, 1,2 m | toujours | dans le trèfle, à 10 m devant les ruches: une abeille boit aussi | pleine |
| banc de ferme (`banc-du-rucher`) | 278,5 ; 171 | ouest | 1,9 x 0,4 m, 0,5 m | toujours | au nord-est, hors du vol et sans rien devant: on voit les ruches de trois quarts | petite et pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rucher-1`) | 282,5 ; 180,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | la bande en fleurs des abeilles, plus bas que leur vol | pleine |
| pompe à eau (`pompe-pre-bas`) | 305,5 ; 165,5 | sud | 0,8 x 1,0 m, 1,2 m | toujours | entre les deux cercles de corde: chacune y boit, aucune ne s'y enroule | petite et pleine |
| Noisette, génisse rousse à taches blanches (`noisette`) | 301 ; 167,5 | tête à l'est | 1,9 x 0,6 m, 1,1 m | jour et nuit | au piquet, à portée de l'auge | pleine |
| piquet et corde de 3 m (`piquet-de-noisette`) | 302,5 ; 165,5 | sud | 0,4 x 0,4 m, 0,6 m | jour et nuit | tient Noisette, trois mètres de corde | pleine |
| Marquise, vache sans lait, beige, couchée (`marquise`) | 310,5 ; 163,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | jour et nuit | couchée, à portée de l'auge | pleine |
| piquet et corde de 3 m (`piquet-de-marquise`) | 308,5 ; 165,5 | sud | 0,4 x 0,4 m, 0,6 m | jour et nuit | tient Marquise, trois mètres de corde | pleine |
| abreuvoir de pierre (`auge-du-sud`) | 300,5 ; 189,5 | sud | 1,0 x 0,8 m, 1,2 m | toujours | Paulin la remplit au seau, depuis la pompe du pré bas | pleine |
| abreuvoir de pierre (`auge-du-sud-2`) | 301,5 ; 189,5 | sud | 1,0 x 0,8 m, 1,2 m | toujours | la seconde moitié: une auge de 2 m | pleine |
| seau (`seau-du-sud`) | 301,5 ; 188,5 | sud | 0,3 x 0,3 m, 0,4 m | toujours | le seau qui remplit l'auge, depuis la pompe du pré bas | pleine |
| Pâquerette, génisse blanche à taches noires (`paquerette`) | 296 ; 191,5 | tête à l'est | 1,9 x 0,6 m, 1,1 m | jour et nuit | au piquet, à portée de l'auge du sud | pleine |
| piquet et corde de 3 m (`piquet-de-paquerette`) | 297,5 ; 189,5 | sud | 0,4 x 0,4 m, 0,6 m | jour et nuit | tient Pâquerette, trois mètres de corde | pleine |
| Grisette, vache sans lait, grise à taches blanches, couchée (`grisette`) | 306,5 ; 188,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | jour et nuit | couchée, à portée de l'auge du sud | pleine |
| piquet et corde de 3 m (`piquet-de-grisette`) | 304,5 ; 189,5 | sud | 0,4 x 0,4 m, 0,6 m | jour et nuit | tient Grisette, trois mètres de corde | pleine |
| meule, on y prend du foin (`foin-pre-bas-1`) | 298 ; 177 | sud | 1,9 x 1,8 m, 1,3 m | toujours | le foin des bêtes attachées, entre les deux auges | pleine |
| banc de ferme (`banc-pre-bas`) | 295 ; 196,5 | nord | 1,9 x 0,4 m, 0,5 m | toujours | dos à la haie, face à Pâquerette | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-1`) | 313,5 ; 158,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-2`) | 310,5 ; 196,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| noisetier (`noisetier-pre-bas-1`) | 331,5 ; 164,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | au coin de la haie de l'est | pleine |
| noisetier (`noisetier-pre-bas-2`) | 318,5 ; 180,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | l'ombre des bêtes du pré bas | pleine |
| lanterne de quai (`lanterne-du-bout-des-rangs`) | 256,5 ; 161,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | au bout de la file des rubans: Margot l'allume pour Paulin | pleine |
| lanterne de quai (`lanterne-du-rucher`) | 287,5 ; 161,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | à mi-chemin de la passerelle | pleine |
| lanterne de quai (`lanterne-du-pre-bas`) | 305,5 ; 161,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | on abreuve les bêtes du soir | pleine |
| lanterne de quai (`lanterne-des-champs`) | 238,5 ; 191,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | au bout sud des rangs, près du banc | pleine |
| lanterne de quai (`lanterne-de-la-passerelle`) | 319,5 ; 154,5 | sud | 0,5 x 1,0 m, 3,0 m | toujours | on voit où poser le pied | pleine |
| taupinières, on y fouille (`taupinieres-de-la-rive`) | 279,5 ; 150,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | la terre légère de la rive: les taupes y remontent des tessons | pleine |
| taupinières, on y fouille (`taupinieres-du-chemin`) | 240,5 ; 150,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | entre le chemin et l'eau, là où l'on ne laboure pas | pleine |
| nichoir sur un piquet (`nichoir-du-chemin`) | 293,5 ; 160,5 | nord | 0,4 x 0,3 m, 1,7 m | toujours | au bord du chemin des Champs: les mésanges nettoient les noisetiers | pleine |
| tas de pierres du labour (`pierres-de-la-passerelle`) | 320,5 ; 157,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | les restes de la culée de la passerelle | pleine |
| noisetier (`noisetier-du-pigeonnier`) | 214,5 ; 146,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | derrière le pigeonnier, à l'abri du vent | pleine |
| tas de pierres du labour (`pierres-du-labour-5`) | 212,5 ; 191,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | au coin du labour: ce que la charrue remonte se jette là | pleine |
| herse de Paulin (`herse`) | 267 ; 194 | sud | 1,8 x 1,8 m, 0,5 m | toujours | au bout du labour, là où l'on dételle | pleine |
| nichoir sur un piquet (`nichoir-des-rangs`) | 241,5 ; 197,5 | nord | 0,4 x 0,3 m, 1,7 m | toujours | derrière le banc: les mésanges mangent les chenilles des poireaux | pleine |
| taupinières, on y fouille (`tessons-du-labour-1`) | 226,5 ; 176,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | dans un rang: la charrue et les taupes remontent des tessons | pleine |
| taupinières, on y fouille (`tessons-du-labour-2`) | 250,5 ; 175,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | dans un rang: la charrue et les taupes remontent des tessons | pleine |
| taupinières, on y fouille (`taupinieres-du-rucher`) | 281,5 ; 192,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | au sud du rucher, dans l'herbe rase | pleine |
| taupinières, on y fouille (`taupinieres-du-pre-bas`) | 324,5 ; 173,5 | sud | 0,7 x 0,8 m, 0,2 m | toujours | au milieu du pré bas, que personne ne laboure | pleine |
| nichoir sur un piquet (`nichoir-du-pre-bas`) | 317,5 ; 190,5 | nord | 0,4 x 0,3 m, 1,7 m | toujours | près des deux arbres | pleine |
| noisetier (`noisetier-de-l-est`) | 330,5 ; 192,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | au coin de la haie de l'est | pleine |
| tas de pierres du labour (`pierres-de-leon`) | 171,5 ; 166,5 | sud | 0,9 x 0,7 m, 0,5 m | toujours | le château de Léon, à quatre pas de sa meule | pleine |
| noisetier (`noisetier-pre-2`) | 139,5 ; 191,5 | sud | 1,6 x 1,6 m, 2,2 m | toujours | au coin des haies de l'ouest et du sud | pleine |
| vache au piquet, son piquet et sa corde dans le modèle (`laitiere-1`) | 151,5 ; 152,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet, son piquet et sa corde dans le modèle (`laitiere-2`) | 160,5 ; 152,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet, son piquet et sa corde dans le modèle (`laitiere-3`) | 301,5 ; 167,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet, son piquet et sa corde dans le modèle (`laitiere-4`) | 310,5 ; 163,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |

## Refaire

`controler_ferme.py`, `eprouver_ferme.py`, `ardoise.py`, `mesurer_ferme.py --json`, `peser_ferme.py --json`, puis `dessiner_ferme.py`, tous avec `python3 -I`. Les places sont dans `ferme.json`, les fiches dans `fiches.json`.

## Non vérifié

- Aucun modèle neuf n'existe: rien n'a été vu dans le jeu, ni de jour ni de nuit. L'essai `postes-habitants` attend le fichier des modèles.
- Le lait crémeux, les robes et les réactions sont du code: seules leurs données sont écrites.
- Les arbres semés sont relevés à un mètre près.
- Le jeu n'a pas de repère de chemin dans le pré ni sur la rive: à ajouter à la pose, sinon son essai d'accès rattache ces objets à l'autre rive.
