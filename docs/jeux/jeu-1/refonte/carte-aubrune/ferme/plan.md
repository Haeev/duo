# La ferme d'Aubrune remplie: des vaches au pré, du miel au rucher (version 3)

Proposition du 30 décembre 2026. **Rien n'est posé dans le jeu.** Réponse du client (question 65): « Garder l'étendue et la remplir: vaches au pré et miel au rucher ». Aucune haie ni aucun talus n'avance.

## Avis du manager, en attente du client

Les versions 1 et 2 ont été relues de près et corrigées. Celle-ci répond à la fournée 77 et attend sa relecture. Restent valables: bêtes dehors l'hiver aussi; mouvement de la tête et de la queue livré avec le troupeau; une vache d'essai regardée à la caméra du jeu avant le troupeau. La place dans les données (question 73) dépend du client. Le budget des sons lui sera demandé.

## En bref

- **La pleine:** 120 éléments, dont 118 à la première livraison. Quatre laitières que l'on reconnaît à leur robe, la vieille Comtesse, deux vaches sans lait, deux génisses, six ruches, une étable, une cour.
- **On y fait quelque chose.** 25 touffes de trèfle et 11 meules donnent de quoi nourrir les bêtes; les bêtes nourries mènent à une recette et à des cadeaux; le lait, le miel et le goûter se vendent. Les sièges passent de 35 à 16.
- **La petite:** 14 éléments en 2 966 octets. Quatre vaches au piquet, trois ruches, sept bancs. La ferme reste vide pour l'essentiel.
- **Les écrans sans rien à faire,** au printemps, la saison la plus creuse à midi: 93,8 % aujourd'hui, 82,4 % avec la petite, 31,6 % avec la pleine (42,6 % sans compter les sièges).
- **La pleine demande du code neuf** (`couts.md`). Sans lui, on ne la livre pas.

Le dessin: `plan.png`, un midi d'été, tracé depuis `ferme.json`, seule source des positions.

## Les lieux, et pourquoi là

1. **Le pré des laitières.** Le plus près de l'étable: elles font le trajet deux fois par jour. Duchesse, blanche à taches rousses; Réglisse, noire, une raie blanche sur le dos; Biscotte, toute rousse; Lune, toute blanche. Comtesse, grise, y reste jour et nuit.
2. **La barrière.** Ouverture de 4 m, vantail de 3,9 m, gond au sud. Ouverte au seul passage des bêtes, de 7 h 45 à 8 h 30 et de 18 h 15 à 19 h. Fermée le reste du temps, la nuit aussi, puisque Comtesse dort là. La clôture va de l'eau à la haie du sud. Deux portillons laissent passer les joueurs.
3. **L'étable.** Collée au pignon sud de la grange: abri du nord, foin derrière le mur. Quatre stalles ouvertes au sud: la vache entre droit, sans tourner. Entre deux vaches, un mètre. L'eau est entre les têtes. Un pan de bois à l'ouest, rien à l'est ni au sud. **Le toit s'efface** quand un joueur est dessous: à inscrire au rendu.
4. **Le pré aux foins.** Le foin attend entre le chemin et la grange. La meule du chemin est celle de Léon: on s'y assoit.
5. **Le Gros Noyer.** Un banc face à Comtesse, un portillon. La balançoire vient à l'étape 3.
6. **La croix de chemin.** Martial est assis sur son banc, la croix en face. Un pan de clôture barre la vieille route.
7. **La cour.** L'étal est au sud du chemin, hors du passage de la porte; Margot est derrière, à 1,5 m. La charrette devant la grange, le linge, un banc, une lanterne.
8. **Les champs de Paulin.** Six piquets au ruban rouge, un tous les 9 m. Le premier est à l'entrée de la cour: la file ramène jusqu'au logis. Dix touffes de liseron à biner.
9. **La rive.** Du trèfle au bord du chemin toute l'année, deux meules après la fenaison, trois bancs face à l'eau, une charrette, le panneau des ruches tourné vers le chemin.
10. **Le rucher.** Entrées au sud-est, 10 m de haie vive à l'ouest, la cabane au nord. Du trèfle autour, une pierre d'eau. Le banc est au nord-est, hors du vol, sans haie devant.
11. **Le pré bas.** Deux génisses et deux vaches sans lait, chacune à une corde de 3 m, à portée d'une auge.

## Le soir et la nuit

- **À l'étable:** quatre vaches à traire, à la lanterne, de 18 h 30 à 8 h.
- **Dehors:** Comtesse, les deux vaches sans lait et les deux génisses, à nourrir.
- **Au rucher:** l'oreille contre la planche, on entend ronfler les abeilles, toute l'année.
- **Dans la cour:** la lanterne, l'étal, le banc.
- **Ce qui manque:** le pré des laitières n'a plus qu'une bête. C'est voulu: elles sont rentrées, et cela se voit.

## Qui s'en occupe, et quand

| Heure | Qui | Ce que l'écran montre vraiment | Changement |
|---|---|---|---|
| 7 h à 8 h | Paulin | assis sur le tabouret, au flanc de Duchesse, mains immobiles | un poste neuf, sur le siège |
| 7 h à 20 h | Margot | debout derrière son étal | un point neuf, à 1,5 m de l'étal |
| 7 h à 14 h | Léon | debout au pied de sa meule. **Il ne saute pas** | un point neuf |
| 8 h à 19 h | Paulin | aux champs | horaire raccourci |
| 13 h 30 à 16 h 30 | Martial | assis face à la croix | son poste devient le banc |
| 19 h à 20 h | Paulin | comme le matin. **Il ne trait pas à l'écran** | le même poste |

Le jeu n'a ni geste de traite ni saut pour les habitants. Les deux animations sont chiffrées dans `couts.md`; jusque-là, aucun texte n'annonce ce que l'écran ne montre pas.

**Les soirs de fête,** Paulin et Margot sont au bourg jusqu'à 22 h. Les vaches rentrent seules et la traite est aux joueurs. Les bêtes n'apparaissent qu'une fois le gué refait et la ferme habitée.

## Les vides

« Rien à faire »: la méthode de l'essai QC01, un écran de 14 m sur 10 m. « Rien à voir ni à faire »: l'écran du jeu, 18 m sur 13 m. Les habitants, la pêche et les insectes ne comptent pas. **La pleine est mesurée à sa première livraison:** ni l'ardoise ni la balançoire ne comptent.

| | Aujourd'hui, midi | Petite, midi | Pleine, midi | Pleine, 21 h |
|---|---|---|---|---|
| Printemps: écrans sans rien à faire | 93,8 % | 82,4 % | 31,6 % | 33,5 % |
| Été: écrans sans rien à faire | 93,8 % | 82,4 % | 28,2 % | 30,2 % |
| Automne: écrans sans rien à faire | 94,8 % | 83,3 % | 28,2 % | 30,2 % |
| Hiver: écrans sans rien à faire | 94,8 % | 83,3 % | 34,1 % | 36,0 % |
| Printemps: le même, sans piquets, touffes ni panneaux | 93,8 % | 82,4 % | 42,4 % | 44,4 % |
| Été: le même, sans piquets, touffes ni panneaux | 93,8 % | 82,4 % | 39,0 % | 41,0 % |
| Automne: le même, sans piquets, touffes ni panneaux | 94,8 % | 83,3 % | 40,0 % | 41,9 % |
| Hiver: le même, sans piquets, touffes ni panneaux | 94,8 % | 83,3 % | 40,0 % | 41,9 % |
| Printemps: plus grand vide « rien à faire » | 11 591 m² | 10 145 m² | 575 m² | 863 m² |
| Été: plus grand vide « rien à faire » | 11 591 m² | 10 145 m² | 575 m² | 799 m² |
| Automne: plus grand vide « rien à faire » | 11 704 m² | 10 259 m² | 575 m² | 799 m² |
| Hiver: plus grand vide « rien à faire » | 11 704 m² | 10 259 m² | 792 m² | 799 m² |
| Printemps: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 770 m² | 162 m² | 187 m² |
| Été: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 770 m² | 68 m² | 127 m² |
| Automne: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 770 m² | 68 m² | 127 m² |
| Hiver: plus grand vide « rien à voir ni à faire » | 8 217 m² | 6 770 m² | 224 m² | 224 m² |
| Printemps: sans les sièges (bancs, charrettes, meule de Léon) | 95,5 % | 90,0 % | 42,6 % | 43,9 % |
| Été: sans les sièges (bancs, charrettes, meule de Léon) | 95,5 % | 90,0 % | 39,1 % | 40,4 % |
| Automne: sans les sièges (bancs, charrettes, meule de Léon) | 96,6 % | 91,1 % | 39,1 % | 40,5 % |
| Hiver: sans les sièges (bancs, charrettes, meule de Léon) | 96,6 % | 91,1 % | 45,0 % | 46,4 % |

| Pleine, écrans sans rien à faire | Printemps | Été | Automne | Hiver |
|---|---|---|---|---|
| Nord-ouest, midi | 47,4 % | 44,7 % | 44,7 % | 45,0 % |
| Nord-est, midi | 28,1 % | 22,5 % | 22,6 % | 26,5 % |
| Sud-ouest, midi | 33,5 % | 33,5 % | 33,5 % | 33,7 % |
| Sud-est, midi | 23,7 % | 19,7 % | 19,7 % | 34,5 % |
| Nord-ouest, 21 h | 54,1 % | 51,4 % | 51,4 % | 51,7 % |
| Nord-est, 21 h | 28,1 % | 22,5 % | 22,6 % | 26,5 % |
| Sud-ouest, 21 h | 36,8 % | 36,8 % | 36,8 % | 37,0 % |
| Sud-est, 21 h | 23,7 % | 19,7 % | 19,7 % | 34,5 % |

**Étape par étape,** à midi:

| Pleine | Printemps | Été | Automne | Hiver |
|---|---|---|---|---|
| Étape 1, tout sauf ce qui suit | 31,6 % | 28,2 % | 28,2 % | 34,1 % |
| Étape 2, avec l'ardoise | 31,2 % | 27,8 % | 27,8 % | 33,7 % |
| Étape 3, avec la balançoire | 30,9 % | 27,5 % | 27,6 % | 33,4 % |

**Lecture.** La cible de 45 % est tenue sur l'ensemble en toute saison, à midi comme à 21 h. Elle ne l'est pas au nord-ouest: 47,4 % au printemps à midi, 51 à 54 % le soir. Sans les sièges, l'ensemble dépasse 45 % l'hiver à 21 h seulement (46,4 %). Le vide du printemps, 1 862 m² en version 2, tombe à 575 m².

**Vides gardés, et pourquoi.**
- 575 m² entre le gué et la cour: c'est le carrefour des chemins. On y passe, on voit le gué, le logis et la grange.
- L'hiver, 792 m² au bord du labour: il dort sous la neige, on ne bine pas.
- Le soir, 799 à 863 m² au milieu du pré: les laitières sont rentrées.
- Devant les ruches, personne ne s'assoit: c'est le couloir de vol.

## Les constats de la relecture

### Le plan

| Constat | Réponse, à vérifier dans `ferme.json` |
|---|---|
| DM01, poteau dans l'allée, vaches qui ne tournent pas, Paulin | **Corrigé ainsi:** étable de 8 x 5 m ouverte au sud, quatre vaches tête au nord à x 186,5, 188,5, 190,5 et 192,5: elles entrent droit. Poteaux à x 185,1, 189 et 192,97, jamais devant une vache (`poteaux`). Paulin est assis **sur** `tabouret-de-traite` (187,5 ; 174,5) |
| DM02, vantail hors de son gond | **Corrigé ainsi:** gond à (161,5 ; 171). `barriere-ouverte` est à (160,5 ; 173), rangée contre la clôture depuis ce gond |
| DM03, barrière fermée quand les bêtes passent | **Corrigé ainsi:** conditions `barriere-ouverte` (7 h 45 à 8 h 30, 18 h 15 à 19 h) et `barriere-fermee` (le reste). Essayé sur une copie: un joueur passe à 8 h et à 18 h 30, pas à 7 h, 10 h, 20 h ni 23 h |
| FM01, pré ouvert la nuit autour de la vieille vache | **Corrigé ainsi:** fermé toute la nuit; ouvert, il ne l'est qu'au passage du troupeau |
| DM05, bancs face à une meule absente au printemps | **Corrigé ainsi:** plus aucun banc ne regarde une meule. Eau, Comtesse, croix, étal, labour, ruches ou génisse (`regarde`), présents en toute saison |
| DM06, étal dans le passage, Margot à 3 m | **Corrigé ainsi:** étal à (203 ; 162), Margot à (203 ; 163,5), au sud du chemin |
| DM04, vide de 1 862 m² au printemps | **Corrigé ainsi:** 25 touffes de trèfle toute l'année et des meules à foin; il reste 575 m², justifiés plus haut |
| LP06, mufle trop loin, pas d'eau à l'étable | **Corrigé ainsi:** Réglisse à (153,5 ; 150,5), mufle au bord de l'auge; deux auges à l'étable, à (187,5 ; 172,5) et (191,5 ; 172,5) |
| Mineur, file de piquets | **Corrigé ainsi:** de (253,5 ; 162,5) à (208,5 ; 161,5), à l'entrée de la cour |
| Mineur, banc du rucher et panneau | **Corrigé ainsi:** banc à (278,5 ; 171) tourné vers les ruches, sans haie entre eux; panneau tourné vers le nord, vers le chemin |
| Mineur, banc de la cour | **Corrigé ainsi:** (207,5 ; 162), droit face à l'étal |
| Mineur, le dessin | **Corrigé ainsi:** un midi d'été, écrit dans le titre; vaches de nuit et étapes 2 et 3 en pâle; saison écrite sous chaque vignette; textes et dessin comptent les mêmes bancs |
| Le contrôle ne mordait pas | **Corrigé ainsi:** `eprouver_ferme.py` casse le plan de 26 façons (barrière ôtée, gond, nuit, saison et heure des vues, eau, poteaux, robes); les 26 sont refusées |

### Le jeu

| Constat | Réponse |
|---|---|
| DN01, robes et « la têtue » | **Corrigé ainsi:** quatre robes que l'on nomme de loin (`couleur`, `tache`, `motif`), couchée ou debout. « La têtue » disparaît. Le coût est dans `couts.md` |
| DN02, le geste ne fait pas parler | **Corrigé ainsi:** l'ardoise donne des règles, pas des noms; une partie de la réponse est au pré (qui porte le ruban, qui est couchée); celui qui tient voit arriver les vaches (`gameplay.md`) |
| DN03, promesses en avance | **Corrigé ainsi:** l'ardoise et la réplique de Paulin portent l'étape 2, la balançoire l'étape 3 (`etape`); les vides sont mesurés sans elles |
| DN04, trop de sièges | **Corrigé ainsi:** 16 au lieu de 35. Mesure « sans les sièges » ci-dessus: 42,6 % au printemps à midi |
| DN05, gestes sans suite | **Corrigé ainsi:** chaque geste donne un objet, un pas vers un cadeau ou une vente; seuls quelques textes et sièges restent pour le plaisir. Les jours 19 et 32 ne bougent pas (`gameplay.md`) |
| DN06, une caresse refuse l'autre | **Corrigé ainsi:** nourrir compte par joueur. Essayé: les deux nourrissent la même bête le même jour, le lien monte d'un |
| DN07, fenêtre trop courte | **Corrigé ainsi:** 15 h 30 à 18 h 30, soit 6 min 15 réelles, et la sortie du matin, 6 h 30 à 8 h 30, 4 min 10 |
| Léon « saute », Paulin « trait » | **Corrigé ainsi:** le tableau des habitants dit ce que l'on voit: l'un debout, l'autre assis, sans geste |

## Contrôles

- `controler_ferme.py`: 0 faute, sur les deux versions. `eprouver_ferme.py`: 26 erreurs refusées sur 26.
- Sur une copie du jeu: les quatre laitières se traient depuis leur flanc, seul et à deux, le soir; les bêtes se nourrissent au pré, Comtesse et une vache sans lait à 23 h aussi; les ruches se récoltent au printemps et en été, et s'écoutent en automne et en hiver; foin et trèfle se cueillent en toute saison, la meule du pré nord seulement après la fenaison.
- 80 essais ciblés du jeu passent sur chaque version (données, accès, commerces, verrous, cuisine, friche); ceux des demandes et des habitants passent sur la pleine, à deux réserves près. Un essai des demandes dépasse son délai quand la machine est chargée, et passe seul. L'essai des habitants demande qu'on lui déclare les faits `rue.lien.*`, que le jeu écrit déjà.
- **Regardé de près, au double de la taille:** le pré (le gond, les deux positions du vantail, le mufle de Réglisse), l'étable et la cour, le rucher et le pré bas. Trouvé et corrigé: le pan de bois de l'est traversait le flanc de Lune.

## Élément par élément

| Élément | Place (x ; y) | Sens | Taille (large x profond, haut) | Quand | Pourquoi là | Versions |
|---|---|---|---|---|---|---|
| Duchesse, blanche à taches rousses (`duchesse-au-pre`) | 153,5 ; 165,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | près de la barrière, vue du chemin | pleine |
| Réglisse, noire, une raie blanche sur le dos (`reglisse-au-pre`) | 153,5 ; 150,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | le mufle à l'auge de la pompe | pleine |
| Lune, couchée (`lune-au-pre`) | 138,5 ; 172,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | 8 h à 18 h 30 | contre la haie de l'ouest, à l'abri du vent | pleine |
| Biscotte, toute rousse (`biscotte-au-pre`) | 152,5 ; 177,5 | tête au sud | 2,5 x 0,8 m, 1,4 m | 8 h à 18 h 30 | au sud du pré, vers le noyer | pleine |
| Comtesse, la vieille vache grise, couchée (`comtesse`) | 149,5 ; 188,5 | tête à l'est | 2,3 x 1,1 m, 1,0 m | jour et nuit | sans lait, elle dort dehors: la barrière se ferme aussi la nuit | pleine |
| pompe (`pompe-du-pre`) | 155,5 ; 150,5 | sud | 0,8 x 1 m, 1,25 m | toujours | l'eau de la nappe, à 8 m de la rivière | petite et pleine |
| banc (`banc-rive-ouest`) | 154 ; 146,5 | nord | 2 m, deux places | toujours | face à la rivière, à 4 m de l'eau | petite et pleine |
| meule, on y prend du foin (`foin-du-pre`) | 138 ; 186 | sud | 1,9 x 1,8 m, 1,3 m | toujours | le foin de Comtesse et des laitières, toute l'année | pleine |
| meule, on y prend du foin (`foin-du-pre-nord`) | 141 ; 160 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | la réserve, à l'autre bout du pré | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-1`) | 145,5 ; 157,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle repousse dans le pré | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-2`) | 146,5 ; 170,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle repousse dans le pré | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-3`) | 141,5 ; 195,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle repousse dans le pré | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-4`) | 153,5 ; 197,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle repousse dans le pré | pleine |
| clôture de pré, 5 m (`cloture-1`) | 161,5 ; 143,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-2`) | 161,5 ; 148,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-3`) | 161,5 ; 153,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-4`) | 161,5 ; 158,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| clôture de pré, 5 m (`cloture-5`) | 161,5 ; 163,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | clôt le pré à l'est, depuis l'eau | pleine |
| portillon (`portillon-nord`) | 161,5 ; 166,5 | nord-sud | 1 m, 1 m | toujours | on passe, les vaches non | pleine |
| barrière de pré (`barriere-fermee`) | 161,5 ; 169 | nord-sud | 3,9 x 0,1 m, 1,2 m | le reste du temps | le gond au sud; fermée tant qu'une bête est au pré | pleine |
| barrière de pré (`barriere-ouverte`) | 160,5 ; 173 | nord-sud | 3,9 x 0,1 m, 1,2 m | 7 h 45 à 8 h 30, 18 h 15 à 19 h | le même vantail, tourné sur son gond et rangé contre la clôture | pleine |
| clôture de pré, 5 m (`cloture-6`) | 161,5 ; 173,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| clôture de pré, 5 m (`cloture-7`) | 161,5 ; 178,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| clôture de pré, 5 m (`cloture-8`) | 161,5 ; 183,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du gond au Gros Noyer, qui sert de poteau | pleine |
| portillon (`portillon-sud`) | 161,5 ; 188,5 | nord-sud | 1 m, 1 m | toujours | de la balançoire au banc, au pied du noyer | pleine |
| clôture de pré, 5 m (`cloture-9`) | 161,5 ; 191,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| clôture de pré, 5 m (`cloture-10`) | 161,5 ; 196,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| clôture de pré, 5 m (`cloture-11`) | 161,5 ; 201,5 | nord-sud | 5,0 x 0,1 m, 1,1 m | toujours | du portillon à la haie du sud | pleine |
| ardoise (`ardoise-du-troupeau`) | 162,5 ; 166,5 | est | 1 case | toujours | du côté où le vantail se ferme: on la lit en le tenant | pleine, étape 2 |
| étable ouverte (`etable`) | 189 ; 174,5 | sud | 8,0 x 5,0 m, 3,0 m | toujours | collée au pignon sud de la grange: abri du nord, foin derrière le mur | pleine |
| Duchesse, blanche à taches rousses (`duchesse-a-l-etable`) | 186,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Réglisse, noire, une raie blanche sur le dos (`reglisse-a-l-etable`) | 188,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Biscotte, toute rousse (`biscotte-a-l-etable`) | 190,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| Lune, toute blanche (`lune-a-l-etable`) | 192,5 ; 174,5 | tête au nord | 2,5 x 0,8 m, 1,4 m | 18 h 30 à 8 h | entre droit du sud, tête à la mangeoire; un mètre libre au flanc | pleine |
| auge de pierre (`auge-de-l-etable-1`) | 187,5 ; 172,5 | sud | 1 x 0,8 m, 0,85 m | toujours | l'eau entre Duchesse et Réglisse | pleine |
| auge de pierre (`auge-de-l-etable-2`) | 191,5 ; 172,5 | sud | 1 x 0,8 m, 0,85 m | toujours | l'eau entre Biscotte et Lune | pleine |
| tabouret (`tabouret-de-traite`) | 187,5 ; 174,5 | ouest | une place | toujours | au flanc de Duchesse, sous le toit: Paulin s'y assied | pleine |
| lanterne (`lanterne-de-l-etable`) | 195,5 ; 177,5 | ouest | 3 m de haut | toujours | on trait à la lumière; une lanterne du quai, reprise par Paulin | pleine |
| meule de Léon, où l'on s'assoit (`meule-de-leon`) | 168 ; 163 | sud | 1,9 x 1,8 m, 1,3 m | toujours | contre le chemin: celle de Léon | pleine |
| meule, on y prend du foin (`foin-de-la-grange`) | 175 ; 172 | sud | 1,9 x 1,8 m, 1,3 m | toujours | la prochaine à rentrer | pleine |
| balançoire à deux places (`balancoire-du-noyer`) | 165 ; 187,5 | sud | 1,6 x 0,4 m, 2,4 m | toujours | à l'ombre, du côté du chemin | pleine, étape 3 |
| banc (`banc-du-noyer`) | 156 ; 188 | ouest | 2 m, deux places | toujours | à l'ombre, face à Comtesse | pleine |
| croix de chemin (`croix`) | 186,7 ; 194,5 | ouest | 0,9 x 0,9 m, 1,9 m | toujours | là où la vieille route continuait | pleine |
| banc (`banc-de-la-croix`) | 179,5 ; 195 | est | 2 m, deux places | toujours | face à la croix: la place de Martial | pleine |
| clôture de pré, 5 m (`fin-de-la-route`) | 182,5 ; 200,5 | est-ouest | 5,0 x 0,1 m, 1,1 m | toujours | barre la vieille route là où elle s'arrête | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-croix-1`) | 173,5 ; 191,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le long de la vieille route | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-croix-2`) | 193,5 ; 201,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord de la haie du sud | pleine |
| banc (`banc-du-gue`) | 177 ; 146 | nord | 2 m, deux places | toujours | face à la rivière, à côté du gué | petite et pleine |
| table de l'étal (`etal-de-margot`) | 203 ; 162 | nord | 1,4 x 0,8 m, 0,75 m | toujours | tourné vers le chemin, hors du passage de la porte | pleine |
| cageot (`cageot-de-margot`) | 204,5 ; 162,5 | sud | 0,6 x 0,4 m | toujours | au bout de l'étal | pleine |
| charrette à foin (`charrette`) | 194 ; 164 | est | 3,6 x 1,8 m, 2,0 m | toujours | devant la porte de la grange, sans la boucher | pleine |
| corde à linge (`corde-de-margot`) | 204 ; 167 | sud | 3 m, 1,85 m | toujours | au soleil, derrière l'étal | pleine |
| banc (`banc-de-la-cour`) | 207,5 ; 162 | ouest | 2 m, deux places | toujours | face à l'étal et à la cour | pleine |
| lanterne (`lanterne-de-la-cour`) | 200,5 ; 161,5 | sud | 3 m de haut | toujours | le soir, la cour reste le cœur de la ferme | pleine |
| meule, on y prend du foin (`foin-de-la-cour`) | 206 ; 199 | sud | 1,9 x 1,8 m, 1,3 m | toujours | la réserve de l'étable, à l'abri de la haie | pleine |
| piquet au ruban rouge (`piquet-1`) | 208,5 ; 161,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-2`) | 217,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-3`) | 226,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-4`) | 235,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-5`) | 244,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| piquet au ruban rouge (`piquet-6`) | 253,5 ; 162,5 | sud | 0,3 x 0,1 m, 1,3 m | toujours | à 9 m du suivant: la file part du bout des rangs et finit à la cour | pleine |
| liseron à biner (`rang-1`) | 219,5 ; 169,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-2`) | 230,5 ; 172,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-3`) | 241,5 ; 168,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-4`) | 253,5 ; 171,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-5`) | 220,5 ; 181,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-6`) | 231,5 ; 184,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-7`) | 243,5 ; 180,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-8`) | 255,5 ; 183,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-9`) | 225,5 ; 176,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| liseron à biner (`rang-10`) | 247,5 ; 175,5 | sud | 0,5 m | sauf hiver | dans un rang du labour, là où le liseron revient | pleine |
| épouvantail (`epouvantail-champs`) | 237,5 ; 176,5 | sud | 1 m, 1,7 m | toujours | au centre du labour qu'il garde | pleine |
| banc (`banc-des-champs`) | 241 ; 193,5 | nord | 2 m, deux places | toujours | sur la tournière, face aux rangs | petite et pleine |
| meule, on y prend du foin (`foin-des-champs`) | 256 ; 198 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | au bout de la tournière du sud | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-champs-1`) | 214,5 ; 195,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | sur la tournière, que la charrue ne touche pas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-champs-2`) | 228,5 ; 194,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | sur la tournière, que la charrue ne touche pas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-champs-3`) | 251,5 ; 192,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | sur la tournière, que la charrue ne touche pas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-champs-4`) | 265,5 ; 189,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | sur la tournière, que la charrue ne touche pas | pleine |
| banc (`banc-rive-1`) | 236 ; 146,5 | nord | 2 m, deux places | toujours | au nord du chemin, face à l'eau | petite et pleine |
| meule, on y prend du foin (`foin-rive-1`) | 251 ; 151 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | le regain de la rive, au bord du chemin | pleine |
| banc (`banc-rive-2`) | 272 ; 147 | nord | 2 m, deux places | toujours | face à l'eau, à 5 m | petite et pleine |
| meule, on y prend du foin (`foin-rive-2`) | 295 ; 150,5 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | le regain de la rive | pleine |
| banc (`banc-passerelle`) | 321 ; 152,5 | nord | 2 m, deux places | toujours | à côté de la passerelle, face à l'eau | petite et pleine |
| panneau (`panneau-du-rucher`) | 264,5 ; 161 | nord | 1 case | toujours | tourné vers le chemin: il prévient avant les ruches | pleine |
| charrette à foin (`charrette-de-regain`) | 281 ; 161 | sud | 3,6 x 1,8 m, 2,0 m | toujours | au bord du chemin des Champs: on charge le regain | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rive-1`) | 247,5 ; 154,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord du chemin des Champs | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rive-2`) | 263,5 ; 152,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord du chemin des Champs | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rive-3`) | 285,5 ; 148,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord du chemin des Champs | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rive-4`) | 302,5 ; 151,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | au bord du chemin des Champs | pleine |
| banc de trois ruches (`ruches-1`) | 273,5 ; 174,5 | entrées au sud-est | 2,6 x 0,6 m, 1,1 m | toujours | entrées au sud-est, à 15 m du chemin | petite et pleine |
| banc de trois ruches (`ruches-2`) | 273,5 ; 179,5 | entrées au sud-est | 2,6 x 0,6 m, 1,1 m | toujours | le second banc, dans le même alignement | pleine |
| haie vive, 5 m (`haie-des-ruches-1`) | 270,5 ; 173,5 | nord-sud | 5,0 x 0,8 m, 1,5 m | toujours | coupe-vent d'ouest, à 3 m dans le dos des ruches | pleine |
| haie vive, 5 m (`haie-des-ruches-2`) | 270,5 ; 178,5 | nord-sud | 5,0 x 0,8 m, 1,5 m | toujours | la suite du coupe-vent | pleine |
| cabane à outils (`cabane-du-rucher`) | 274 ; 169 | sud | 1,5 x 1,2 m, 2 m | toujours | au nord des ruches: elle garde l'enfumoir | pleine |
| eau des abeilles (`eau-des-abeilles`) | 284 ; 172,5 | sud | 1 x 0,8 m, 0,85 m | toujours | dans le trèfle, à 10 m devant les ruches: une abeille boit aussi | pleine |
| banc (`banc-du-rucher`) | 278,5 ; 171 | ouest | 2 m, deux places | toujours | au nord-est, hors du vol et sans haie devant: on voit les ruches de trois quarts | petite et pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rucher-1`) | 281,5 ; 179,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | la bande en fleurs des abeilles | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rucher-2`) | 288,5 ; 169,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | la bande en fleurs des abeilles | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rucher-3`) | 276,5 ; 187,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | la bande en fleurs des abeilles | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-rucher-4`) | 289,5 ; 186,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | la bande en fleurs des abeilles | pleine |
| pompe (`pompe-pre-bas`) | 305,5 ; 165,5 | sud | 0,8 x 1 m, 1,25 m | toujours | son auge abreuve les deux bêtes attachées | petite et pleine |
| génisse (`genisse-1`) | 302 ; 166,5 | tête à l'est | 1,9 x 0,6 m, 1,2 m | jour et nuit | au piquet, à portée de l'auge | pleine |
| vache sans lait, couchée (`sans-lait-1`) | 310,5 ; 164,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | jour et nuit | couchée, à portée de l'auge | pleine |
| auge de pierre (`auge-du-sud`) | 300,5 ; 189,5 | sud | 1 x 0,8 m, 0,85 m | toujours | Paulin la remplit au seau, depuis la pompe du pré bas | pleine |
| auge de pierre (`auge-du-sud-2`) | 301,5 ; 189,5 | sud | 1 x 0,8 m, 0,85 m | toujours | la seconde moitié: une auge de 2 m | pleine |
| seau (`seau-du-sud`) | 301,5 ; 188,5 | sud | 30 cm | toujours | le seau qui remplit l'auge, depuis la pompe du pré bas | pleine |
| génisse (`genisse-2`) | 297 ; 190,5 | tête à l'est | 1,9 x 0,6 m, 1,2 m | jour et nuit | au piquet, à portée de l'auge du sud | pleine |
| vache sans lait, couchée (`sans-lait-2`) | 306,5 ; 189,5 | tête à l'ouest | 2,3 x 1,1 m, 1,0 m | jour et nuit | couchée, à portée de l'auge du sud | pleine |
| meule, on y prend du foin (`foin-pre-bas-1`) | 298 ; 177 | sud | 1,9 x 1,8 m, 1,3 m | toujours | le foin des bêtes attachées, entre les deux auges | pleine |
| meule, on y prend du foin (`foin-pre-bas-2`) | 320 ; 176 | sud | 1,9 x 1,8 m, 1,3 m | toujours | la provision du pré bas, qui tient jusqu'à l'été | pleine |
| meule, on y prend du foin (`foin-pre-bas-3`) | 326 ; 163 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | au coin nord-est du pré | pleine |
| meule, on y prend du foin (`foin-pre-bas-4`) | 317 ; 199 | sud | 1,9 x 1,8 m, 1,3 m | été à hiver | au bas du pré, la dernière montée | pleine |
| banc (`banc-pre-bas`) | 296 ; 196,5 | nord | 2 m, deux places | toujours | dos à la haie, face à la génisse | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-1`) | 313,5 ; 158,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-2`) | 321,5 ; 168,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-3`) | 308,5 ; 181,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-4`) | 327,5 ; 187,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-5`) | 283,5 ; 198,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-6`) | 307,5 ; 201,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| touffe de trèfle (herbe sèche l'hiver) (`trefle-pre-bas-7`) | 326,5 ; 201,5 | sud | 0,6 x 0,6 m, 0,3 m | toujours | le trèfle du pré bas | pleine |
| vache au piquet (`laitiere-1`) | 151,5 ; 150,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet (`laitiere-2`) | 160,5 ; 151,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet (`laitiere-3`) | 301,5 ; 166,5 | tête à l'est | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |
| vache au piquet (`laitiere-4`) | 310,5 ; 164,5 | tête à l'ouest | 2,5 x 0,8 m, 1,4 m | jour et nuit | au piquet, à portée de l'auge | petite |

## Refaire

`controler_ferme.py`, `eprouver_ferme.py`, `mesurer_ferme.py --json`, `peser_ferme.py`, puis `dessiner_ferme.py`, tous avec `python3 -I`. Les places sont dans `ferme.json`, les fiches dans `fiches.json`.

## Non vérifié

- Aucun modèle n'existe: rien n'a été vu dans le jeu. L'essai qui cherche un corps traversant un meuble (`postes-habitants`) attend le fichier des modèles.
- Atteindre les flancs est contrôlé par cases, pas en marchant.
- Les arbres semés sont relevés à un mètre près: revoir chaque voisin d'un arbre à la pose.
