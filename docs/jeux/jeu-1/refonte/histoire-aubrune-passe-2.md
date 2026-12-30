# Histoire d'Aubrune, passe 2 bis: jouer l'histoire au lieu de la lire

Auteur: game designer, 2026-12-30. **Proposition**: rien de ce fichier n'est dans le jeu, rien n'y entre sans l'accord du client. Cette version remplace la passe 2 et répond aux 52 constats de `histoire-aubrune-passe-2-contradiction.md` (annexe, en fin de fichier). Sources: `critique-histoire-2026-12-30.md`, les `ecriture-*.md`, le cahier 0.5.3 et les données de `games/la-petite-ligne-2/donnees/lieux/aubrune/`. Rien n'a été joué: les durées sont des estimations.

**Deux règles.** On demande à l'un ce que seul l'autre a vu. Et **on ajoute aux dialogues livrés, on ne les remplace pas**: chaque réplique touchée est au registre de la partie 3.10.

| Mesure (suites principales) | Aujourd'hui | Proposé |
|---|---|---|
| Étapes | 88 | 84 (81 anciennes, 3 neuves) |
| Étapes franchies en parlant à quelqu'un (condition `talked`, même définition des deux côtés) | 39, soit 44 % | 33, soit 39 %; s'y ajoutent les trois décisions, qui se disent aussi à quelqu'un |
| Étapes qui ne se résolvent ni seul ni par tâtonnement | 0 | 8 (3.1) |
| Décisions à deux | 0 | 4 |
| Bûches exigées | 31, en six étapes | 10, en trois étapes, dont 4 données sur place par les frênes |
| Étapes qui demandent les deux joueurs | 11 (le cahier en permet 2) | 18 (partie 8) |

La baisse des conversations est modeste, et je le dis: ce qui change surtout, c'est ce qu'on fait **entre** elles.

## 1. En une page

### Ce qui change pour les joueurs

**Acte 1, « Logement fourni ».** Au premier souper, Odette vous place à une table déjà mise. L'un voit une réservation sans nom, l'autre une date de 1987. Le billet du train porte un mot au crayon: « À déposer. Arrêt interdit. » Sous le toit, quelque chose manque au mur. La première nuit, l'un voit la lueur, l'autre voit Firmin sur le quai, en pantoufles. Au matin, première décision: qu'écrit-on à l'ardoise de la halte, « vent » ou « passé » ? Les services restent, car cet acte apprend les gestes (R27), mais ils pèsent moins: moins de bûches, les deux ventes en parallèle, la besace en cadeau et non en péage.

**Acte 2, « La minute d'écart ».** L'un écoute Firmin, l'autre Ambroise, personne n'entend les deux. Sous la pendule, Jeanne parie que vous ne trouverez pas qui ment. Vous trouvez avant qu'un adulte le dise. Honorine confirme et ajoute ce que nul ne pouvait deviner. Ambroise résiste. Seconde décision: la feuille de 1987, au tableau ou dans la pendule ?

**Acte 3, « Ceux qui partent ».** La cave s'ouvre sans couper huit bûches. L'un lit le registre, l'autre tient les papiers: vous reconnaissez la main vous-mêmes, puis vous décidez de le dire ou d'attendre. La photo ne peut se prendre que si l'un parle et l'autre tient. Le pot-au-feu se sert, un joueur par table. La nuit de 5 h 12 dérange la répétition: barrière coincée, lanterne qui éblouit, lettres échangées. Le train s'arrête toujours, jamais de la même façon. Dernière décision: qui lèvera la lanterne après vous ?

**Après.** Les réconciliations se voient dans les emplois du temps, et six petites situations s'ajoutent aux demandes du jour.

### Ce qui ne change pas

- L'intrigue, l'ordre des révélations, les personnages, le ton: tendre, drôle, sans punition ni échec définitif. Jusqu'à la nuit finale, tout a son explication (CA-36).
- Les scènes fortes: les leviers, la pendule qui repart, la dalle, « Faire connaissance », la main dans le sel, la draisine, la Baronne.
- Le secret d'Odette (les couverts réservés par Émile) et la sixième lettre: le premier souper montre l'étrange, il ne dit ni « Émile », ni « deux gardes ».
- Le sens du train livré: il arrive de l'ouest et repart à l'ouest.
- L'achat de la cuisine (D21). Le Contrôleur ne dit ni où est Émile, ni « pourquoi vous ».

### Réponse à chaque défaut « forte »

| Défaut relevé par la critique | Réponse | Où | Limite |
|---|---|---|---|
| Histoire: l'acte 1 est une suite de services | souper, billet, toit, première nuit, ardoise: le mystère touche 8 étapes sur 20 | 3.2, 3.9 | les services restent, allégés |
| Histoire: témoins, la vérité est toujours dite | la minute, la main du registre et la fenêtre se trouvent | 3.3, 3.4 | la fenêtre a un secours: Odette |
| Histoire: aucun choix ne compte | quatre décisions; celle du registre change ce qu'on joue, celle de la lanterne change le départ | 4 | |
| Fabrique: « va parler à X, puis à Y » | 39 étapes deviennent 33, et huit épreuves s'intercalent | 2, 3.1 | la boucle reste majoritaire |
| Fabrique: tous les gestes sont le même | deux gestes neufs: réponse jugée à deux, signal | 6.2 | |
| Fabrique: choix sans conséquence, aucun dans la suite principale | même réponse; au moins un par suite | 4 | |
| Fabrique: réconciliations invisibles | sept rendez-vous aux emplois du temps | 4.4 | |
| Jeu à deux: l'information séparée ne sert jamais | huit épreuves où elle est la seule clé; six phrases du narrateur qui parlaient à la place du couple disparaissent | 3.1, 3.9 | |
| Jeu à deux: entre les scènes, une histoire pour un joueur | **« chacun sa course »**: trois moments hors scène où chacun part de son côté et revient avec ce qui manque à l'autre | 3.8 | trois moments sur trois actes, pas davantage |

## 2. Les 88 étapes, une par une

Abréviations: `q1` = `quetes/le-train-de-5h12.json`, `q2` = `quetes/la-minute-d-ecart.json`, `q3` = `quetes/ceux-qui-partent.json`, `s/` = `scenes/`, `d/` = `dialogues/`, `h/` = `habitants/`. **T1, T2, T3**: la tranche. Une étape gardée garde son identifiant et ses faits, même quand son contenu change.

Par rapport à la première version, beaucoup de coupes sont abandonnées: une étape de passage (`tranchee`, `saule`, `guerite`, `tunnel`) ne coûte rien au joueur, et la couper coûte cher aux sauvegardes.

### 2.1 Acte 1 (19 étapes, 20 proposées)

| N° | Étape | Sort | Ce qu'on fait | Ce que chacun perçoit | Ce qui peut rater | Fichiers, tranche |
|---|---|---|---|---|---|---|
| 1 | quai | modifiée | la même scène, deux billets | A: « Terminus: Aubrune. » B: au dos, « À déposer. Arrêt interdit. » | rien | `s/firmin-en-pantoufles`, T1 |
| 2 | lettre | gardée | | | | |
| 3 | maison | gardée | | | | |
| 4 | pension | gardée | | | | |
| 5 | pompe | gardée | | | | |
| 6 | outils | gardée | | | | |
| 7 | debroussailler | gardée | | | | |
| 8 | besaces | modifiée | la même visite, mais elle ne retient plus ni les bûches ni la première nuit | | rien | `q1` (`after`), T3 |
| 9 | graines | gardée | toujours prises en journée | | | |
| 10 | potager | gardée | | | | |
| 11 | souper | modifiée | à deux le soir: la table mise (3.2). Seul, ou après 22 h: le bol d'aujourd'hui, qui valide aussi | A: le cahier. B: le rond de serviette | erreur commune: Odette cherche ses lunettes | `s/deux-couverts` (neuf), `d/odette-souper`, T1 |
| 12 | nuit-pension | gardée | | | | |
| 13 | abattre | modifiée | 4 bûches au lieu de 6 | | | `q1`, `d/basile-bois`, T1 |
| 14 | toit | modifiée | clouer au mot de l'autre (3.9) | A: le marteau. B: la planche qui glisse | clouer trop tôt: Basile la redresse | `s/le-toit`, T2 |
| 15 | poules | gardée | | | | |
| 16 | vente-odette | gardée | | | | |
| 17 | vente-achille | modifiée | ouverte en même temps que `vente-odette`: trois œufs chacun, deux portes | l'un entend 0,60 €, l'autre 1 € | rien | `q1` (`after`), T1 |
| 18 | premiere-nuit | modifiée | la sonnerie, vue de deux endroits (3.9) | A: la lueur. B: Firmin | rien | `s/la-sonnerie-de-5h12`, `h/firmin`, T1 |
| 19 | reponse | modifiée | raconter la nuit | seul B a vu Firmin | rien: il nie | `d/firmin-matin`, T1 |
| + | cahier-de-halte | **neuve** | décision: « vent » ou « passé » (4.1) | chacun propose | le désaccord attend | `q1`, `d/firmin-ardoise`, T2 |

### 2.2 Acte 2 (31 étapes, 30 proposées)

| N° | Étape | Sort | Ce qu'on fait | Ce que chacun perçoit | Ce qui peut rater | Fichiers, tranche |
|---|---|---|---|---|---|---|
| 1 | occupation | modifiée | un mot change: plus de « contre six bûches » | | | `d/firmin-occupation`, T1 |
| 2 | cuisine | modifiée | voir Basile sur son chantier; plus de bûches. La scène du règlement suit, inchangée | | | `q2`, `d/basile-cuisine`, T1 |
| 3 | article-7 | gardée | | | | |
| 4 | tranchee | gardée | | | | |
| 5 | wagon | gardée | la cabane de Jeanne et ses 41 bâtons, à elle | | | |
| 6 | frenes | gardée | | | | |
| 7 | hache-forgee | gardée | 3 pierres, 2 bûches: le tarif de la forge, que huit répliques citent | | | |
| 8 | degager | gardée | | | | |
| 9 | semaphore | gardée | | | | |
| 10 | bras | gardée | les 4 bûches que les frênes viennent de donner | | | |
| 11 | leviers | gardée | | | | |
| 12 | pendule | modifiée | Firmin ne cite plus l'article 22: c'est à Ambroise de le dire | | | `d/firmin-pendule`, T1 |
| 13 | version-ambroise | modifiée | un joueur écoute Ambroise (3.3) | B seul: la clé, l'article 22 | venir après Firmin: « Envoie-moi ta moitié » | `q2`, `d/ambroise-minute`, T1 |
| 14 | version-firmin | modifiée | l'autre écoute Firmin, en même temps | A seul: minuit, 5 h 11, quelqu'un resté à quai | même refus | `q2`, `d/firmin-minute`, T1 |
| 15 | odette-sait | modifiée | la déduction sous la pendule (3.3); Odette devient un secours | chacun répond sur ce que l'autre a entendu | erreur commune | `q2`, `s/la-minute-partagee` (neuf), `d/odette-minute`, T1 |
| 16 | oeuf | modifiée | trouver la fenêtre, puis l'œuf | | un jaune crevé, comme aujourd'hui | `q2`, `d/honorine-oeuf`, T1 |
| 17 | marthe-oeuf | modifiée | le texte de fin ne dit plus la réponse | le porteur seul voit Marthe | | `q2` (`doneText`), T1 |
| 18 | confidence | modifiée | Honorine interroge **celui qui n'a pas porté l'œuf** | il doit se faire raconter la scène | « Ça, ce n'est pas Marthe » | `d/honorine-confidence`, T1 |
| 19 | aveu-ambroise | modifiée | il se ferme; il faut demander à voir | | « Pourquoi »: il retourne à ses pendules | `d/ambroise-aveu`, T1 |
| 20 | aveu-firmin | modifiée | vient après Ambroise: lui faire lire la feuille | | | `q2`, `d/firmin-aveu`, T1 |
| 21 | lecon | gardée | | | | |
| 22 | saule | gardée | | | | |
| 23 | fosse | gardée | | | | |
| 24 | commande-jardin | modifiée | elle devient toute la commande | | | `d/firmin-commande`, T3 |
| 25 | commande-riviere | coupée | 3 goujons de moins | | | `q2`, T3 |
| 26 | commande-bois | coupée | 5 bûches de moins | | | `q2`, T3 |
| 27 | telegraphe | gardée | | | | |
| 28 | veille-du-train | gardée | | | | |
| 29 | le-train | gardée | | | | |
| 30 | rosalie | gardée | | | | |
| 31 | farce | gardée | | | | |
| + | ordre | **neuve** | décision: la feuille au tableau, ou dans la pendule (4.1) | chacun propose | le désaccord attend | `q2` (dernier chapitre), `d/firmin-ordre`, T2 |

### 2.3 Acte 3 (38 étapes, 34 proposées)

| N° | Étape | Sort | Ce qu'on fait | Ce que chacun perçoit | Ce qui peut rater | Fichiers, tranche |
|---|---|---|---|---|---|---|
| 1 | chambre | modifiée | Basile ne demande plus huit bûches | | | `d/basile-chambre`, T3 |
| 2 | coupe | coupée | plus de péage après « Il reste la cave » | | | `q3`, T3 |
| 3 | trappe | modifiée | lire, reconnaître, décider (3.4) | B: le registre. A: les papiers | erreur commune | `s/la-trappe`, T2 |
| 4 | registre | modifiée | voir Firmin, avec ou sans le registre | | | `d/firmin-registre`, T2 |
| 5 | lucie | gardée | | | | |
| 6 | pose-longue | modifiée | tenir, et lâcher au mot de l'autre (3.5) | A: le déclencheur. B: ce qui passe | trop court, trop long: la photo le montre | `s/la-pose-longue`, T2 |
| 7 | developpement | modifiée | la photo qu'on a vraiment prise | | | `d/lucie-photo`, T2 |
| 8 | tirage | modifiée | les répliques de `compte` suivent dans la même conversation | | | `d/firmin-photo`, T3 |
| 9 | compte | fusionnée dans `tirage` | | | | `q3`, T3 |
| 10 | nuit-du-train | gardée | | | | |
| 11 | train-des-cinq | gardée | | | | |
| 12 | gue | modifiée | 3 pierres au lieu de 6, et la dalle retournée (3.9) | | | `q3`, `d/paulin-gue`, `s/la-dalle-du-gue` (neuf), T3 |
| 13 | moulin | modifiée | la roue tourne; Berthe garde sa farine et sa signature en bulle | | | `q3`, T3 |
| 14 | farine | fusionnée dans `moulin` | | | | `q3`, T3 |
| 15 | leon | gardée | | | | |
| 16 | pari | modifiée | la leçon d'heure se joue (3.9) | A: le cadran. B: Léon | souffler faux | `s/midi-moins-dix`, `d/jeanne-pari`, T2 |
| 17 | registre-plein | gardée | | | | |
| 18 | lumignon | gardée | | | | |
| 19 | dalle | gardée | | | | |
| 20 | marthe-manque | gardée | | | | |
| 21 | honorine-prix | gardée | | | | |
| 22 | repas | modifiée | servir, un joueur par table (3.7) | A: la main de Firmin. B: la salière | pousser le sel trop tôt | `s/dos-a-dos`, T2 |
| 23 | le-train-d-honorine | gardée | | | | |
| 24 | jeanne | gardée | | | | |
| 25 | grille | gardée | | | | |
| 26 | guerite | modifiée | une ligne de plus: le rail brille déjà sous la grille | | | `s/la-guerite`, T1 |
| 27 | tunnel | gardée | | | | |
| 28 | cachette | modifiée | le narrateur ne parle plus à la place du couple | A: la boîte. B: le rail | | `s/la-cachette-d-emile`, T1 |
| 29 | belvedere | gardée | | | | |
| 30 | sertir | gardée | | | | |
| 31 | heure-juste | fusionnée dans `marthe-sonne` | Ambroise dit ses répliques sous la pendule, dans la scène | | | `q3`, T3 |
| 32 | marthe-sonne | modifiée | donner l'heure de vive voix, du quai au parvis (3.9) | A: l'aiguille. B: la corde | sonner à côté | `s/l-heure-par-les-toits` (neuf), T2 |
| 33 | saindoux | fusionnée dans `repetition` | Odette apporte son pot sur place, avec ses répliques | | | `q3`, T3 |
| 34 | repetition | modifiée | deux consignes différentes en plus des deux annonces (3.6) | A et B: chacun la sienne | rien | `s/la-repetition`, T2 |
| 35 | veillee | modifiée | la nuit (3.6) | A voit, B éclaire | trois arrivées | `s/l-autorail-creme`, un événement neuf, T1 puis T2 |
| 36 | matin | modifiée | une réplique selon la nuit | | | `d/firmin-apres`, T2 |
| 37 | troisieme-lettre | gardée | | | | |
| 38 | depart | modifiée | une réplique selon qui tient la lanterne; Firmin prête le registre | | | `s/en-voiture`, T2 |
| + | la-garde | **neuve** | décision: qui lève la lanterne après vous (4.1) | chacun propose | le désaccord attend, on peut partir quand même | `q3` (dernier chapitre), `d/firmin-garde`, T2 |

### 2.4 Durée (estimation, à mesurer)

Retiré: 21 bûches, 3 goujons, 3 pierres, trois conversations, environ 45 min. Ajouté: épreuves, aveux, nuit, décisions, environ 35 min. Solde: la durée ne monte pas. Aucune nuit d'attente de plus; le souper ne fait jamais attendre le lendemain.

## 3. Les scènes refaites

`(A)` ou `(B)`: seul ce joueur lit la ligne. Répliques de 150 signes au plus, options de 40 au plus. ✓: la bonne. « Livrée »: réplique déjà dans le jeu, reprise mot pour mot.

### 3.1 Les huit épreuves, et pourquoi elles tiennent

| Étape | Qui sait, qui agit | Pourquoi on ne peut pas seul | Pourquoi le tâtonnement ne marche pas | Tient si l'on regarde l'écran voisin ? |
|---|---|---|---|---|
| `souper` | chacun répond sur l'objet de l'autre | l'information n'est pas sur son écran | jugé à deux: 16 combinaisons, l'erreur ne dit pas qui se trompe | non, à voir en séance |
| `toit` | B voit la planche, A cloue | A ne la voit pas | rythme différent à chaque essai | oui, il faut agir au bon moment |
| `odette-sait` | chacun répond sur l'histoire de l'autre | les récits sont hors de portée, carnet compris | jugé à deux, 16 combinaisons | oui: les récits ne sont plus affichés |
| `trappe` | B a l'écriture, A les papiers | aucun des deux n'a les deux | jugé à deux, 16 combinaisons | non, à voir en séance |
| `pose-longue` | B voit passer, A tient | durée différente à chaque partie | une seule prise | oui |
| `repas` | A voit la main, B a le sel | B ne voit pas la main | rythme tiré; trois essais au plus | oui |
| `marthe-sonne` | A voit l'aiguille, B sonne | 70 m entre les deux | une seule sonnerie | oui |
| `veillee` | B voit la barrière, puis A voit la voie | deux fois l'inverse | barrière: un seul essai, qui compte; lanterne: deux au plus | oui pour la lanterne |

Cinq autres moments demandent de se parler sans être des épreuves: `leviers`, `confidence`, `pari`, l'échange des lettres et `aveu-ambroise`. Je ne les compte pas.

**Regarder l'écran de l'autre.** Les joueurs sont dans la même pièce, on ne l'empêchera pas, et ce n'est pas tricher: c'est se parler autrement. Mais les indices écrits **s'effacent une fois lus**, et la question vient après. Il n'y a pas de bouton « relire ». Au bout d'une minute, un habitant redonne à chacun son indice, dit autrement.

**Moins de questionnaires.** La première version posait environ seize questions à bonne réponse. Il en reste dix en dehors des leviers: souper 2, minute 2, registre 2, Honorine, Ambroise, barrière, leçon. Le toit, la cachette, la dalle et le repas n'en ont plus.

### 3.2 Le premier soir: « Deux couverts » (`s/deux-couverts`, étape `souper`)

De 18 h à 22 h, les deux sous la tonnelle (condition: les deux assis **et** les deux au point `pl-o`, car la posture seule ne dit pas à quelle table). Rôles tirés au sort. Hors de ces heures, le dialogue d'aujourd'hui, inchangé. À qui vient seul dans ces heures:

- ODETTE: Et ta moitié ? La table est mise pour deux.
- Choix: « Je vais la chercher. » ou « On mangera chacun son tour. » (le bol d'aujourd'hui, l'étape est faite)

La scène:

- ODETTE: À table ! Non, pas là. Là. Et toi, là. Ne me demandez pas pourquoi, c'est comme ça depuis longtemps.
- NARRATION (A): Près de ton assiette, le cahier des réservations. Tout est barré, sauf une ligne: « Deux couverts. » À la place du nom, rien.
- NARRATION (B): Ta serviette sort d'un rond de bois. Une date y est gravée au canif: « 14 octobre 1987 ».
- ODETTE: Quoi ? Vous avez vu une mouche ? Je n'ai pas mes lunettes. Dites-moi ce qu'il y a d'écrit.

| Joueur | Odette demande | Options, jugées à deux |
|---|---|---|
| A | « C'est pour quel soir, cette table ? » | « Ce soir. » / « Le 14 octobre 1987. » ✓ / « Le 5 décembre 1987. » / « Dimanche prochain. » |
| B | « Et c'est à quel nom ? » | « Au nom de Firmin. » / « Au nom de la Compagnie. » / « Il n'y a pas de nom. » ✓ / « Le nom est rayé. » |

- ODETTE (erreur): Non. Ce n'est pas ça qui est écrit. Je n'ai pas mes lunettes, mais j'ai ma mémoire.
- ODETTE: ... Ah. Cette ligne-là.
- ODETTE: Une réservation. Deux personnes, un soir. Elles ne sont pas venues. J'ai oublié de rayer, voilà tout.
- NARRATION (A): La page est de 1987. Les pages d'après sont toutes barrées, jusqu'à hier.
- NARRATION (B): Ta serviette est repassée de ce matin. Le pli est net.
- ODETTE: Mangez, ça refroidit. ... Vous êtes en retard, vous savez.

Puis le dialogue livré sert les deux bols. Qui avait réservé, et pour qui: son secret d'amitié et la sixième lettre le diront, inchangés.

### 3.3 La minute partagée

**Hors scène, chacun la sienne** (étapes ouvertes ensemble). Les répliques livrées restent; on ajoute à chacun un fait que l'autre n'a pas.

Firmin garde ses quatre répliques livrées et ses deux réponses. S'ajoute, après la première:

- FIRMIN: À minuit, j'avais fait ma ronde: la pendule et ma montre étaient d'accord. Il y a touché après. Il n'a jamais voulu dire pourquoi.
- FIRMIN (à qui sort de chez Ambroise): Tu sors de chez lui, ça se voit. Envoie-moi ta moitié: elle n'a pas encore d'avis.

Ambroise garde « Je l'ai réglée onze mille fois », « voleur de minute » et « On ne vole pas une minute. On la doit, ou on la donne. » S'ajoute, ensuite:

- AMBROISE: Le boîtier ferme à clé, et la clé ne quitte pas ma poche. Même moi, je n'y touche que sur ordre écrit. Article 22. Jamais sans papier.
- AMBROISE (à qui sort de chez Firmin): Tu as déjà sa version sur la figure. Envoie-moi ta moitié, je préfère les pages blanches.

Le carnet n'affiche la version de l'autre qu'une fois la déduction faite. Il dit à chacun: « Tu as une version. L'autre attend ta moitié. »

**La déduction** (`s/la-minute-partagee`), au pied de la pendule du quai, de 7 h à 20 h. A: qui a entendu Firmin. B: qui a entendu Ambroise.

- JEANNE: Vous avez des têtes de gens à qui on a raconté deux histoires. Parlez bas: Firmin est à dix mètres. Il compte les traverses.
- JEANNE: Je parie un caramel que vous trouvez pas lequel des deux ment.

| Joueur | Jeanne demande | Options, jugées à deux |
|---|---|---|
| A | « Pourquoi il y aurait touché, Ambroise ? » | « Pour se venger de Firmin. » / « Pour rattraper un retard. » / « Parce qu'on le lui a ordonné. » ✓ / « Parce qu'elle s'était arrêtée. » |
| B | « Et ça a changé quoi, une minute ? » | « Rien du tout. » / « Le train est arrivé trop tôt. » / « Firmin a perdu sa place. » / « Quelqu'un a raté le train. » ✓ |

- JEANNE (erreur): Non. Y a un morceau qui colle pas. Je dis pas lequel.
- JEANNE (après une minute, à A): Firmin, il t'a dit qui était pas dans le train ? Non ? Alors dis au moins qu'il manquait quelqu'un.
- JEANNE (après une minute, à B): Ambroise, il fait jamais rien sans un papier. Il te l'a pas dit ? Il le dit à tout le monde.
- JEANNE: Donc il a pas menti, l'un. Et il a pas menti, l'autre. ... J'ai perdu mon pari contre personne.
- JEANNE: Mais y en a un qui a gardé un bout pour lui. Un ordre de qui ?
- JEANNE: Et quelqu'un a tout vu, cette nuit-là. Forcément. Un train, ça se regarde.
- NARRATION (A): Tu lèves les yeux vers la rue. Des volets clos, partout. Presque partout.
- NARRATION (B): Au bout de la Grand-Route, un rideau vient de retomber.

Carnet: « Cette nuit-là, quelqu'un regardait la voie. D'où ? Cherche dans la Grand-Route, ou demande à Odette. » La touche G mène chez Odette, jamais à la réponse. Odette garde **toutes** ses répliques livrées, dites après la déduction: « ils ont raison, l'un comme l'autre. C'est bien ça, le malheur. Si l'un des deux avait tort, ce serait réglé depuis longtemps. » Elles ne vendent plus la mèche: elles donnent raison au duo.

**Honorine.** Si l'on vient par Odette, sa première réplique livrée. Si l'on a trouvé seul:

- HONORINE: Tiens, tiens. Personne ne t'envoie, toi. Ça se paie quand même, une fenêtre: un œuf au plat, le jaune entier.

Après l'œuf, au porteur:

- HONORINE: Toi, tu l'as vue. Je sais ce que tu vas dire. Envoie-moi l'autre: je veux savoir comment tu racontes.

À l'autre:

- HONORINE: Alors, ma sœur ? Quelle tête a-t-elle faite ?
- Choix: « Elle a dit: trop cuit. » / « Elle a dit: pas assez de sel. » ✓ / « Elle n'a rien dit. » / « Elle l'a donné au chat. »
- HONORINE (faux): Ça, ce n'est pas Marthe. On t'a mal raconté.

Puis toute la confidence livrée, sans une coupe: l'ordre de la Compagnie, « on l'a semé », « Jamais sur les gens qui partent », « Il a remis sa casquette », « À pied, sur la voie ».

**Les aveux.** Ambroise d'abord:

- AMBROISE: Je n'ai rien à te dire. J'ai quarante pendules.
- Choix: « Pourquoi as-tu fait ça ? » ou « Tu as gardé l'ordre ? »
- AMBROISE (pourquoi): Bonne journée.
- AMBROISE (l'ordre, livrée): Dans le boîtier de ma première pendule. On ne jette pas une faute: on la range.
- NARRATION: Une feuille pliée en quatre. « Avancer d'une minute. Exécution immédiate. » Un tampon, une date, une signature illisible.

Suivent ses répliques livrées: « ... Honorine. Évidemment. », « J'étais régleur, pas héros. », « Une minute d'obéissance. Je la regrette depuis trente ans. », et la clé dans sa poche. Le calcul des seize millions de minutes devient un souvenir, dit après le premier train, quand on a le droit d'en rire.

- AMBROISE: Porte-la-lui. Moi, devant lui, je ne retrouve que des mots de quatre lettres.

Firmin garde tout, du « mauvais bonhomme » à l'échelle (« On n'a pas besoin de se voir pour tenir une échelle. »). S'ajoute au milieu:

- NARRATION: Il lit. Il relit. Son doigt suit la ligne, s'arrête sur « une minute », et n'avance plus.

« Un ordre de qui ? » reste sans réponse à Aubrune: c'est voulu, la réponse appartient à Hautefonte (9.2).

### 3.4 Le registre de la cave (`s/la-trappe`, étapes `trappe` et `registre`)

Le début livré ne change pas, jusqu'à la lanterne sans verre. Ensuite:

- NARRATION (B): Le registre. Des années, une ligne par nuit, d'une main droite et sûre: « 5 h 12, passé. »
- NARRATION (B): Puis la nuit de la fermeture. Et après, une autre main. Six semaines, pas une nuit de manquée.
- NARRATION (B): Cette main-là barre ses sept. Et elle finit chaque heure par un point, bien appuyé.
- NARRATION (A): Dans tes poches, trois papiers du bourg. Celui qu'on a glissé avec les graines: des sept barrés, et pas un point.
- NARRATION (A): Celui qui était roulé dans un mètre: un point après chaque chiffre, et des sept tout nus.
- NARRATION (A): Celui de la caisse du quai: des sept barrés, et un point après « 10 h 04 ».
- BASILE: Sais. Dis rien. Vous d'abord.

A sait d'où vient chaque papier, mais ignore quels signes comptent. B connaît les signes, mais n'a aucun papier. Deux papiers sur trois ont un seul des deux signes.

| Joueur | Basile demande | Options, jugées à deux |
|---|---|---|
| B | « Seconde main. Qui ? » | « Odette. » / « Toi, Basile. » / « Firmin. » ✓ / « Émile, plus vieux. » |
| A | « Combien de nuits ? » | « Trente. » / « Trente-six. » / « Quarante-deux. » ✓ / « Soixante. » |

- BASILE (erreur): Non. Relisez. À deux.
- BASILE (après une minute, à A): Tes papiers. Deux signes. Pas un.
- BASILE (après une minute, à B): Six semaines. Compte.
- BASILE: Oui.
- BASILE: Et maintenant. On lui porte. Ou on repose la lame.

**Vote dans la scène**: « On le lui porte. » / « On repose la lame, et on attend. »

- BASILE (désaccord): Deux avis. J'ai une pipe.

Oui, un duo attentif soupçonne Firmin depuis la première nuit. Ce que la cave apporte, c'est la preuve, le nombre, et la question qui compte: pourquoi quarante-deux nuits, puis plus rien.

Firmin (`d/firmin-registre`) garde ses répliques livrées, y compris « J'écrivais. Je ne regardais pas. » et « J'ai fait dans l'ordre. » Seule l'entrée change si la lame a été reposée:

- FIRMIN (reposé): Vous avez de la poussière de cave aux genoux. ... Et vous ne me demandez rien.

Une réplique de plus, selon l'ardoise de l'acte 1:

- FIRMIN (« passé »): À l'ardoise, le premier matin, vous avez écrit « passé ». C'est le mot du registre. J'ai cru que vous saviez.
- FIRMIN (« vent »): À l'ardoise, le premier matin, vous avez écrit « vent ». Vous m'avez couvert sans savoir quoi. Personne ne l'avait fait.

**La décision change ce qu'on joue.** Porté: Firmin garde le registre au guichet et, un soir, vous tend la plume (scène courte, facultative):

- FIRMIN: Ce soir, c'est vous. L'un dicte, l'autre écrit. « 5 h 12. » Et le mot que vous voulez.

Reposé: un jeudi soir, on trouve Firmin dans la cave, la lampe allumée (scène courte, facultative):

- FIRMIN: Je ne fais que relire. ... Il y a un deuxième tabouret, si vous voulez. Je l'avais descendu. Je ne sais plus pour qui.

### 3.5 La pose longue (`s/la-pose-longue`)

Le compte de douze secondes se jouait seul: les deux connaissaient le chiffre. Le chiffre reste dans la bouche de Lucie; mais ce qui commande, c'est ce que B voit.

- LUCIE (livrée): Chut. J'ai le hoquet quand je chuchote. Hic.
- LUCIE: Douze secondes, c'est dans les livres. Cette nuit, on ferme quand c'est sorti du cadre. Ni avant, ni après.
- NARRATION (A): Sous le voile noir, tu ne vois rien. Tu as le déclencheur sous le doigt, et la voix de ta moitié.
- NARRATION (B): Deux piquets blancs marquent les bords du cadre. Toi, tu vois la voie. Dis « ouvre », puis dis « ferme ».
- NARRATION (livrée): Ding. Ding. Deux coups. La brume se lève sur la voie, exacte au rendez-vous.

Ce que B voit défiler, avec des durées tirées à chaque partie (9 à 15 s en tout): « La brume s'éclaire. » « **La lueur touche le premier piquet.** » « Elle traverse. » « Elle ralentit, au milieu. » « Elle traverse encore. » « **Elle passe le second piquet.** » « Plus rien. » A appuie, tient, relâche. Lucie lâche un « Hic ! » au milieu. Une seule prise.

| Résultat (`aubrune.photo.pose`) | A lit | B lit |
|---|---|---|
| `juste` | (livrée) Clac. Tu refermes. Tes doigts tremblent un peu. C'est le froid. | Ta voix a fait un drôle de bruit. C'est la brume. |
| `courte` | Clac. Sous le voile, il restait de la lumière. | Le second piquet s'éclaire encore, et ta moitié a déjà refermé. |
| `longue` | Clac. Tes doigts étaient tout seuls depuis un moment. | La voie est noire. Le déclencheur a claqué après. |

Le rire de Lucie, livré, clôt la scène. Au matin, `juste` donne ses répliques livrées; sinon, la première change:

- LUCIE (courte): Regarde ! Une traînée, et des carrés. Sept nets, deux coupés au bord. C'était trop long pour mon cadre. Trop long, une lueur ?
- LUCIE (longue): Regarde ! Neuf carrés, tout étirés. Une goutte, ça ne s'étire pas dans le même sens que les rails.

### 3.6 La nuit de 5 h 12 (`s/la-repetition`, `s/l-autorail-creme`)

**Le trajet, dit une fois pour toutes** (à confirmer par les trois chapitres). Le 5 h 12 vient de l'ouest, du côté de Hautefonte, traverse Aubrune et continue par le tunnel, vers Combe-Veilleuse: c'est la direction d'Émile, et c'est pourquoi le rail brille devant l'éboulis. La nuit où il s'arrête, il repart à l'ouest, avec vous pour prochains voyageurs. C'est ce que montrent déjà les événements livrés: rien à inverser.

**La répétition.** Tout le livré reste, « Voie gardée ! » et « Lanterne haute ! » compris. À partir de la tranche 3 (étape `saindoux` retirée), Odette arrive d'abord avec son pot, et ses répliques d'aujourd'hui. Puis deux consignes de plus:

- FIRMIN (A): De la barrière, on voit venir. Du quai, non. Tu seras les yeux: dis tout haut ce que tu vois passer, et dans quel ordre.
- FIRMIN (B): Une lanterne éblouit d'abord qui la porte. Lève-la quand il sort de la tranchée. Avant, il ne la voit pas. Après, il est passé.

La répétition écrit qui a tenu la lanterne; la nuit redonne à chacun **le même poste**.

**Temps 1, la barrière.** Un seul essai, et il compte.

- NARRATION (livrée): La nuit du 5 h 12. Au clocher, trois coups: pas un de plus, pas un de moins. Marthe est à l'heure, elle.
- NARRATION (A): La manivelle tourne, puis se bloque à mi-course. Dans le noir, tu ne vois que ta main. Il y a quatre endroits où tirer.
- NARRATION (B): Du quai, tu vois la lisse arrêtée en l'air. Une ficelle la retient: en bas, du côté de la voie.

| Options de A | |
|---|---|
| « En haut, côté route. » / « En haut, côté voie. » / « En bas, côté route. » / « En bas, côté voie. » ✓ | juste: la lisse descend d'un trait. Faux: elle descend de travers, et la suite va plus vite |

- NARRATION (juste): La ficelle du lumignon glisse et se remet droite. La lisse descend sans un bruit.
- NARRATION (faux): Ça craque, ça cède. La lisse descend, un peu de travers. Le lumignon se balance. Il reste moins de temps.
- NARRATION (A): Barrière baissée. Annonce-le comme à la répétition: « Voie gardée ! » Ta moitié ne voit pas ta main.

**Temps 2, la lanterne.**

- NARRATION (B): « Lanterne haute ! », ce sera à toi. Mais la flamme t'éblouit: plus de voie, plus de brume. Écoute ta moitié.
- NARRATION (A): À l'ouest, la brume s'éclaire. Dis ce que tu vois.

A voit, l'un après l'autre: « Une lueur, très loin, sous le bras du signal. » « Elle longe le wagon. » « **Elle sort de la tranchée.** » « Elle est sur toi. » Durées tirées, 3 à 6 s chacune, plus courtes si la barrière a craqué. Les repères sont à vérifier à la caméra du jeu, de nuit, avant de fixer les textes.

| Quand B lève (`aubrune.autorail.arret`) | Ce qui se passe |
|---|---|
| au bon moment: `juste` | (A): Les rails se mettent à chanter. (B, livrée): La flamme tient droit. Dans la brume, quelque chose ralentit. |
| trop tôt: `hesite` | (B): Un coup de vent. La flamme bleuit, tu la couvres de ta main. (A): Là-bas, la lueur s'est arrêtée. Puis elle repart, au pas. Un second essai: réussi, l'arrivée reste `hesite`; manqué, elle devient `tard` |
| trop tard: `tard` | (A): Neuf carrés jaunes te passent devant. Un souffle tiède. (B): Ça freine, longtemps, du côté du tunnel. Puis ça revient, en marche arrière |

À `tard`, la rame paraît donc de l'est: un second événement, identique, qui arrive de l'autre bout. Elle a une cabine de chaque côté.

- NARRATION (livrée): De la brume sort un vieil autorail crème, tout rond, neuf fenêtres jaunes. Il est tout ce qu'il y a de plus réel.
- Trois secondes sans texte. La porte reste fermée. Puis elle s'ouvre.
- ANATOLE (juste, livrée): Aubrune. Trente ans de retard, et des minutes. On va encore dire que c'est ma faute.
- ANATOLE (hesite): Aubrune. On m'a fait signe, puis on ne m'a plus fait signe. J'ai failli me vexer.
- ANATOLE (tard): Aubrune. Soixante mètres trop loin. Je note: « lanterne tardive ». ... Non. Je ne note pas.

**Temps 3, on quitte son poste.** À la répétition, on ne bougeait pas.

- ANATOLE: Vos lettres d'embauche. ... Non. Celle-ci n'est pas à toi. Et celle-là non plus.
- NARRATION (A): Le nom, en haut de ta lettre, est celui de ta moitié. Firmin les a gardées trop longtemps dans la même poche.
- NARRATION (B): Tu déplies la tienne sous la lanterne. Elle est au nom de ta moitié.
- ANATOLE: Je ne poinçonne qu'en main propre. Échangez.
- Attente: les deux à moins d'un mètre et demi l'un de l'autre, où ils veulent sur le quai, puis tenir ensemble 1,5 s.
- ANATOLE (livrée): Signature conforme. Tampon du jour.

Suivent les deux regards livrés (la casquette, les banquettes), puis les accrocs de logique:

- NARRATION (B): Il te demande ton vieux billet. « À déposer. Arrêt interdit. » Il raye la seconde phrase, à la règle.
- ANATOLE: Vous déposer, je pouvais. M'arrêter, non: il faut une halte. Maintenant, il y en a une.
- ANATOLE: D'ordinaire, je continue par le tunnel. ... Un éboulis ? Personne ne me l'a notifié. Cette nuit, je repars d'où je viens.

La fin livrée ne change pas: cartes, bureau 512, « Enfin, il attend », « Même trente ans après », la carte « tiède comme du pain ».

Au matin, Firmin garde tout, dont « j'ai entendu "Voie gardée" ». Une réplique de plus:

- FIRMIN (hesite): La mèche a brûlé d'un seul côté. Il y a eu du vent. ... Du vrai, cette fois.
- FIRMIN (tard): Les rails étaient chauds jusqu'à la grille. Un train de travaux, je suppose. Distrait.

### 3.7 Scène au choix no 1: « Dos à dos » (`s/dos-a-dos`, étape `repas`)

Elle reste muette. On entre, on sert, on se tait.

- COLETTE (livrée): Je les ai assis dos à dos. Même table, d'un certain point de vue.
- COLETTE: Toi, tu sers Firmin. Toi, Ambroise. Pas un mot. S'il faut quelque chose à l'un, c'est l'autre qui l'a.
- NARRATION (livrée, « par la vitre » en moins): Deux dos, deux serviettes au col, deux cuillères qui montent et descendent au même rythme.
- NARRATION (A): Firmin goûte. Ses doigts cherchent quelque chose sur la table, et ne le trouvent pas. Regarde sa main.
- NARRATION (B): La salière est devant toi, du côté d'Ambroise. Si tu la pousses au bon moment, il n'aura qu'à tendre le bras.

A voit: « Sa main est posée. » « Elle tapote la table. » « **Elle passe par-dessus son épaule, ouverte.** » « Elle revient, vexée. » B pousse. Raté, la main repart un peu plus tard; au troisième essai, Ambroise trouve le sel tout seul.

- NARRATION: Une main cherche le sel par-dessus une épaule. Une autre main le lui passe. Aucune tête ne tourne.
- COLETTE (livrée): Ils ont fini la marmite et se sont disputé le fond. Par gestes. Je crois que c'est le début d'une grande amitié.

### 3.8 « Chacun sa course »: l'histoire à deux entre les scènes

La réponse au dernier défaut « forte ». Trois fois, une par acte, le duo se sépare pour de bon, chacun rapporte ce que l'autre ne peut pas aller chercher, et la suite le demande.

| Acte | Qui va où | Ce que chacun rapporte | Où cela sert |
|---|---|---|---|
| 1, `reponse` | A voit Jeanne, B voit Firmin, le même matin | Jeanne ne montre son carnet qu'à qui a vu la lueur; Firmin ne parle de pantoufles qu'à qui l'a vu | l'ardoise: « vent » ou « passé », avec deux témoignages contraires |
| 2, `version-firmin`, `version-ambroise`, `marthe-oeuf`, `confidence` | l'un chez Firmin, l'autre chez Ambroise; l'un porte l'œuf, l'autre répond à Honorine | une version chacun, puis la tête de Marthe | la déduction, la confidence |
| 3, pendant `sertir` | l'un porte le verre à Mado, l'autre passe voir Honorine (une réplique ouverte au même moment, sans étape) | Honorine décrit le geste du garde; Mado dit jusqu'où tourner la mèche | la répétition: Firmin fait dire à chacun ce que l'autre a appris |

Répliques neuves:

- JEANNE (à qui a vu la lueur): Tu l'as vue ? Moi, je l'entends, c'est tout. Tu me la racontes ? Lentement. J'écris.
- JEANNE (à l'autre): Toi, t'as regardé le quai. J'ai besoin de quelqu'un qui a regardé la voie.
- FIRMIN (à qui l'a vu): Moi, sur le quai ? À 5 h 12, je dors. C'est à mon horaire. Tu as dû voir le vent.
- FIRMIN (à l'autre, livrée): Une sonnerie ? À 5 h 12 ? Le vent dans le fil de la sonnerie. Ça arrive. Souvent. Parfois.
- HONORINE: Le garde levait la lanterne d'un coup, puis il ne bougeait plus. Comme on salue. Va le dire à ta moitié, c'est pour elle.
- MADO: La mèche: un quart de tour. Pas plus, elle fume. Répète-le à ta moitié. Une flamme, ça se tient à deux.
- FIRMIN (répétition): Qui sait lever une lanterne ? ... Et qui sait la régler ? ... Bien. Ce n'est pas la même personne. C'est l'idée.

Si l'un fait tout, l'histoire ne se bloque pas à l'acte 1 ni à l'acte 3: les habitants le disent, et la réplique neutre d'aujourd'hui sert. Seul l'acte 2 exige vraiment les deux.

### 3.9 Scène au choix no 2, et petits raccords

**« La coulée »** (`s/la-coulee`), même geste « signal ». Tout le livré reste jusqu'aux consignes. A voit: « Rouge sombre. » « Orange. » (MARTHE: Maintenant !) « **Jaune paille.** » « Blanc. » (HONORINE: Maintenant !) B verse au mot de A. Raté une fois, on refond. Raté deux fois, on garde la cloche, et la dispute livrée sur le la laisse place à:

- MARTHE: C'est faux.
- HONORINE: C'est faux.
- NARRATION: Elles se regardent. Elles sont du même avis. Mado compte jusqu'à dix avant de respirer.
- MARTHE: On la garde.

**Le billet** (`s/firmin-en-pantoufles`):

- NARRATION (A, livrée): Dans ta poche, pourtant, un billet poinçonné. Terminus: Aubrune.
- NARRATION (B): Dans ta poche, pourtant, un billet poinçonné. Au dos, au crayon: « À déposer. Arrêt interdit. »

**Le toit** (`s/le-toit`): A cloue au mot de B, qui voit la planche glisser, se redresser, glisser encore. Trop tôt: « Tac. Non. Recommence. » Puis, sans question:

- NARRATION (A): D'en haut, tu vois un crochet de fer, côté voie. Il est usé d'un seul côté.
- NARRATION (B): D'en bas, tu vois un rond de suie sur le mur, à hauteur de tête.
- BASILE: Manque un truc, là. ... Pas à moi de dire.

**La première nuit** (`s/la-sonnerie-de-5h12`):

- NARRATION (A, livrée): Dans la brume, une lueur glisse au ras de la voie. Puis plus rien.
- NARRATION (B): Tu regardes le quai. Quelqu'un y est debout, la casquette à la main. Il porte des pantoufles.

Firmin n'est sur le quai **que cette nuit-là** (ligne d'emploi du temps bornée par l'étape ouverte, de 5 h à 5 h 45). Qui veille une autre nuit ne le voit pas, et entend la sonnerie comme aujourd'hui.

**La guérite** (`s/la-guerite`), une ligne de plus:

- NARRATION: La chaîne de la grille était rouillée. Le rail, dessous, ne l'était pas.

**La leçon de Léon** (`s/midi-moins-dix`, dont le titre affiché devient « La leçon de Léon »; l'identifiant ne change pas). Deux heures à lire à la suite, tirées parmi six; A voit les aiguilles décrites, B souffle. La fin livrée reste, avec « Midi moins... moins dix ! » pour dernière heure.

- LÉON (faux): Je le savais, que c'était pas ça. C'était pour voir.

**L'heure par les toits** (`s/l-heure-par-les-toits`). A sous la pendule avec Ambroise, B au parvis avec Marthe. Marthe dit ses répliques livrées de `marthe-heure`; Ambroise, celles de `ambroise-cloche`, à partir de la tranche 3 seulement (jusque-là, on les a entendues chez lui). Entre les deux:

- MARTHE (B): Un papier signé, je le range. L'heure, je veux l'entendre. Que ta moitié la crie: je tire à son mot.
- MARTHE (juste): Voilà. C'est donc à cette heure-là qu'il est l'heure.
- MARTHE (à côté): Quatre secondes. C'est mieux que quatre minutes. Je garde.

**La dalle du gué** (`s/la-dalle-du-gue`):

- NARRATION: La dalle du milieu n'est pas partie avec la crue. Elle s'est retournée. Dessous, au burin: « Delmas, 1931 ».
- PAULIN: Mon grand-père. Il racontait qu'il avait bâti un pont. ... C'était un gué. Il exagérait.

**Le narrateur se tait** (tranche 1). Six lignes livrées parlent à la place du couple:

| Scène | Ligne actuelle | Devient |
|---|---|---|
| `la-trappe` | « Vous comparez à voix haute. [...] » | « La première main est droite et sûre. La seconde s'applique, et tremble un peu. » (à B) |
| `la-cachette-d-emile` | « Vous échangez ce que vous avez vu. [...] » | « Jeanne écoute, pour une fois sans parier. » |
| `la-felee-sonne` | « Vous comparez à voix haute: [...] » | « Quelqu'un tire les ficelles. Au sens propre, peut-être. » |
| `le-sac-postal` | « Vous lisez à voix haute, une colonne par bouche. [...] » | « Ce courrier n'est jamais arrivé ici: il n'est jamais parti. Tout le bourg a écrit le même soir. » |
| `la-sixieme-lettre` | « Vous échangez à voix haute ce que vous tenez: [...] » | « Une clé, un merci. Il manque le milieu de l'histoire. » |
| `la-soupe-a-quatre-mains` | « Vous vous répétez tout, à voix haute, devant tout le bourg. [...] » | « Tout le bourg tend l'oreille. C'est fait exprès. » |

### 3.10 Registre des répliques livrées

Pour chaque texte touché: ce qui reste, ce qui bouge, ce qui part. **Tout ce qui n'est pas cité est gardé.**

| Fichier | Gardée | Déplacée (où) | Retirée (pourquoi) |
|---|---|---|---|
| `d/firmin-pendule` | tout, sauf un mot | « Article 22. » (dans `ambroise-minute`) | rien |
| `d/firmin-minute` | tout, dont le lapin | | rien |
| `d/ambroise-minute` | tout, dont « On ne vole pas une minute » | | rien |
| `d/odette-minute` | tout | toute la conversation, après la déduction | rien |
| `d/honorine-oeuf` | tout | | rien; une entrée de plus |
| `d/honorine-confidence` | tout | la première réplique, après la bonne réponse | rien |
| `d/ambroise-aveu` | tout, sauf une phrase | « Ça fait près de seize millions de minutes de regret. J'ai compté. » (souvenir neuf, après `le-train`) | l'option « Firmin doit le savoir. »: on lui demande maintenant de montrer. Sa réponse reste, à la fin |
| `d/firmin-aveu` | tout, dont l'échelle | | rien |
| `d/firmin-registre` | tout | | « ... Vous avez trouvé la trappe. », seulement si la lame est reposée |
| `d/firmin-matin` | tout | | rien |
| `d/odette-souper` | tout | | rien |
| `d/odette-secret-couverts` | tout | | rien |
| `d/lucie-photo` | tout | | première réplique, seulement pour une photo `courte` ou `longue` |
| `d/firmin-compte` | tout | les cinq répliques (fin de `firmin-photo`) | rien |
| `d/ambroise-cloche` | tout, sauf la dernière | dans `s/l-heure-par-les-toits` | « Porte-lui ceci: [...] Elle respecte les papiers. »: on crie l'heure au lieu de la porter |
| `d/marthe-heure` | tout | dans la même scène | rien |
| `d/odette-saindoux` | tout | dans `s/la-repetition` | « Tiens, ton pot. » devient « Tenez, mon pot. »: elle vient à vous |
| `d/berthe-farine`, `d/berthe-vanne` | tout | | rien |
| `d/jeanne-pari` | tout | | « à midi, il lit la pendule » devient « à la pendule du quai » |
| `d/firmin-occupation` | le reste | | « contre six bûches »: il n'y en a plus |
| `d/basile-cuisine` | « Recule. » | | « Six bûches. », « Lisière. Ça repousse. », « Six. Bien. »: même raison |
| `d/basile-bois` | « Deux chênes. Lisière. » | | « Six » devient « Quatre » |
| `d/basile-chambre` | le reste | | « Ma coupe. [...] Huit bûches. » devient « Barrière ouverte, là-haut. Mais d'abord: plancher. » |
| `d/basile-coupe` | | « Venez à deux. » (dans `basile-chambre`) | le reste: l'étape disparaît |
| `d/barnabe-souvenir-souches` | tout, sauf un mot | rattaché à `abattre` | « là-haut »: on a coupé à la lisière |
| `d/firmin-commande` | la seconde réplique | | « trois goujons, cinq bûches » |
| `d/paulin-gue` | le reste | | « Six » devient « Trois » |
| `s/la-sonnerie-de-5h12` | tout | la lueur, à A seul | rien |
| `s/le-toit` | tout | | rien |
| `s/la-pose-longue` | hoquet, sonnerie, « Clac », le rire | | « Compte douze secondes [...] », « exactement douze secondes à passer », « Douze. Tu as dit "top" »: elles affirment ce que les joueurs n'ont pas fait |
| `s/dos-a-dos` | tout | | « Par la vitre du café »: on est dedans |
| `s/la-repetition` | tout, dont les deux annonces | « le saindoux d'Odette fait des merveilles » reste juste | rien |
| `s/l-autorail-creme` | tout | | « Tu lèves... », remplacé par les trois issues, sauf à `juste` |
| `s/la-coulee` | tout | | la dispute du la, seulement si l'on a raté deux fois |
| `s/en-voiture` | tout | | rien |

## 4. Les choix à deux

### 4.1 Les quatre décisions

Les deux disent la même chose, aucune option n'est mauvaise, le désaccord attend sans rien bloquer. Trois passent par les décisions de dialogue livrées; celle du registre se vote dans la scène.

| Décision | Moment | Options | Trace visible | Ce que cela change |
|---|---|---|---|---|
| **L'ardoise** | fin de l'acte 1 | « vent » / « passé » | l'ardoise de la halte, pour toute la partie | deux aveux différents de Firmin, aussi tendres l'un que l'autre |
| **La feuille** | fin de l'acte 2 | au tableau / dans la pendule | punaisée au tableau, ou pliée derrière la vitre du cadran | le bourg sait, ou non |
| **Le registre** | acte 3, `la-trappe` | le porter / reposer la lame | le registre au guichet, ou en bas | **une scène différente** (3.4) |
| **La lanterne** | avant le départ | Firmin / Firmin et Ambroise | au départ et chaque nuit: une lumière, ou deux | **le dernier plan du chapitre** |

- FIRMIN (l'ardoise): Article 19: un incident s'écrit à l'ardoise, le jour même. « 5 h 12: ». Et après ? C'est aux gardes de le dire. À deux, et d'accord.
- FIRMIN (vent): « Vent. » Bien. C'est court, c'est propre. ... Merci.
- FIRMIN (passé): « Passé. » ... Bon. C'est un mot comme un autre.
- FIRMIN (désaccord): L'un écrit blanc, l'autre écrit noir. La craie attend.
- FIRMIN (la feuille): Et cette feuille ? Je ne la garde pas. Ma poche est pleine.
- FIRMIN (la feuille): Au tableau, tout le bourg la lira. Dans la pendule, on sera six à savoir, et Jeanne ne sait pas se taire. À vous deux.
- FIRMIN (au tableau): Avec quatre punaises. Qu'elle ne s'envole pas, celle-là.
- FIRMIN (dans la pendule): Derrière la vitre. Elle nous a pris une minute: qu'elle regarde passer les autres.
- FIRMIN (désaccord): Vous n'êtes pas du même avis. Prenez l'après-midi. Nous, on a pris plus.
- FIRMIN (la lanterne): Un jour, vous prendrez ce train. Il faudra bien que quelqu'un lève la lanterne.
- FIRMIN (la lanterne): Le règlement dit « deux gardes ». Mon oncle l'a levée seul, les dernières années. Je n'ai jamais demandé si c'était lourd.
- FIRMIN (toi, Firmin): Moi. ... Bien. Je cirerai mes souliers.
- FIRMIN (toi et Ambroise): Avec Pélissier ? Il va vouloir régler la lune. ... Dites-lui 5 h. Qu'il ait le temps d'arriver en avance.
- FIRMIN (désaccord): Réfléchissez. Il repasse toutes les nuits.

### 4.2 Leurs rappels à Aubrune, tous écrits

- JEANNE (vent, le lendemain): Le vent, il sait pas lire l'heure. J'ai ajouté un point d'interrogation. Petit.
- JEANNE (passé, le lendemain): J'aurais pas osé. Si, j'aurais osé. Mais on m'aurait fait effacer.
- FIRMIN (à la Veillée, vent): Et l'ardoise ? On laisse « vent ». Il a bien travaillé, ce vent-là.
- FIRMIN (à la Veillée, passé): Et l'ardoise ? On n'efface pas. On ajoutera « arrêté », dessous.
- ODETTE (au tableau): Tout le bourg a lu. On est tous très polis avec Ambroise, depuis. Il ne sait plus où se mettre.
- ROSALIE (au tableau): C'est quoi, cette feuille ? ... Une minute ? Pour ça ? Moi, j'en perds quatre rien qu'à dire bonjour.
- AMBROISE (dans la pendule): Elle est là, derrière la vitre. Je la vois tous les matins. Je préfère la voir que la savoir.
- MARTHE (registre reposé): Firmin descend chez vous le jeudi. Il remonte avec de l'encre aux doigts. Je n'ai rien vu.
- SOLANGE (registre porté): Firmin tient un livre, au guichet. Il tourne la page dès qu'on approche. Mauvais acteur.
- FIRMIN (départ, dans les deux cas): Le registre. Je vous le prête. J'ai laissé la dernière ligne en blanc: vous me direz.
- NARRATION (départ, Firmin seul): Au bout du quai, une lumière. Elle monte d'un coup, puis elle ne bouge plus.
- NARRATION (départ, à deux): Deux lumières: une au quai, une à la barrière. Elles ne montent pas ensemble. Ambroise était en avance.

### 4.3 À Hautefonte et à Combe-Veilleuse

À proposer aux auteurs de ces chapitres. Jamais requis, toujours avec la version neutre d'aujourd'hui.

| Ce qu'on a fait | Où | Réplique proposée |
|---|---|---|
| ardoise | Hautefonte, `ecriture-de-nuit`, un joueur à Aubier | « Chez nous, on écrit "passé". » ou « Nous, on avait écrit "vent". On a appris depuis. » |
| ardoise | Combe, Anatole (il passe chaque nuit) | « J'ai lu votre ardoise, en passant. L'orthographe était bonne. » |
| registre porté | Hautefonte, `ecriture-de-nuit` | « Dans une cave » devient « Au guichet de notre halte ». La passe 2 bis d'Hautefonte y fait tenir le registre en main: où qu'il soit resté, Firmin le prête au départ (`en-voiture`) |
| photo `courte` | Hautefonte, `piece-photo`, le mot de Lucie | « Je ris, mais bon. Il en manque deux morceaux: c'était plus long que mon cadre. » |
| photo `longue` | Hautefonte, `piece-photo`, le mot de Lucie | « Je ris, mais bon. C'est flou. Un reflet ne bouge pas. Ça, ça avançait. » |
| feuille au tableau | Hautefonte, `ecriture-de-nuit`, un joueur puis Aubier | « On a un ordre de 1987 au mur. La signature est illisible. » / AUBIER: « Cas fréquent. Je note: illisible, mais affichée. » |
| feuille dans la pendule | même étape | « On a un ordre de 1987 dans une pendule. La signature est illisible. » / AUBIER: « Dans une pendule. Cas rare. Je note l'heure. » |
| arrivée `hesite` ou `tard` | Hautefonte, `terminus-pour-vous`, Anatole | « Ici, pas besoin de lanterne. ... Je dis ça sans arrière-pensée. » |
| lanterne à deux | Combe, D-30, Firmin | « Ambroise garde la barrière. On ne se regarde pas: on regarde la voie. » |

Ces deux répliques sur la feuille ne disent ni que Corbière l'a écrite, ni qu'il la connaît. Émile ne sait rien de l'ardoise: Firmin et lui ne s'écrivent pas avant Combe.

### 4.4 Les réconciliations dans les emplois du temps

| Qui | Quand | Où | À partir de |
|---|---|---|---|
| Basile et Odette | dimanche, 12 h à 14 h | la table de l'arrière-boutique; épicerie et atelier fermés | `aubrune.lettres.odette` fait |
| Odette et Colette | jeudi, 19 h 30 à 21 h 30 | la cuisinière du café, ouvert; épicerie fermée plus tôt | `aubrune.soupe.fini` |
| Marthe et Honorine | jeudi, 15 h à 16 h 30 | la chambre des cloches | `aubrune.robe.fini` |
| Ambroise et Firmin | chaque matin, 9 h à 9 h 30 | sous la pendule, à deux mètres l'un de l'autre | `aubrune.halte.pendule` |
| Ambroise et Firmin | vendredi, 12 h à 13 h 30 | au café, dos à dos; à la même table une fois l'acte 3 fini | `aubrune.repas.dos-a-dos` |
| Jeanne et Léon | 11 h 45 à 12 h 05 | sous la pendule, le doigt en l'air | `pari` fait |
| Firmin | jeudi, 17 h 30 à 18 h | la dalle des Lacombe | dès le début: Marthe le dit, un duo curieux peut le voir avant |

Les répliques qui en parlent existent déjà (tourte du dimanche, cuisine du jeudi, clocher du jeudi, 17 h 40): le bourg se met simplement à faire ce qu'il dit. Les fêtes et les scènes d'histoire gardent la priorité.


## 5. Six petites situations

Les douze demandes d'objets **restent**. Six situations s'ajoutent, **chacune une seule fois par partie**: elle passe avant la demande d'objet du même habitant, puis celle-ci reprend sa place. Même plafond (3 €, 12 points), au plus une demande par jour, sans pénalité.

**1. Ambroise, « Deux pendules ».** A est à la pendule du quai, B chez Ambroise, le doigt sur le balancier. Geste « signal ».
- AMBROISE: Celle-ci s'est arrêtée cette nuit. Il me faut l'heure du quai, à la seconde. Et donc une voix qui porte.
- AMBROISE (juste): Hm. À la seconde. Ne le répète pas, je n'ai plus rien à redire.
- AMBROISE (à côté): Deux secondes. Je corrigerai quand tu auras le dos tourné.
- AMBROISE (lendemain): Elle marche. Elle s'arrêtera sans doute encore. J'aime bien la visite.

**2. Mado et Barnabé, « Le tas de bois ».** Chacun entend un époux; puis Mado interroge celui qui n'a pas vu Barnabé.
- MADO: Mon tas de bois a bougé de trois mètres. Barnabé dit que c'est « pour la lumière ». Il ment très mal. Trouvez-moi pourquoi.
- BARNABÉ: Il y a un hérisson dessous. Il dort. Ne le dis pas à Mado: elle voudrait lui forger une niche.
- Choix, devant Mado: « Un hérisson dort dessous. » / « C'est vraiment pour la lumière. »
- MADO (vérité): Un hérisson ! Il lui faut une niche. En fer. Avec un heurtoir.
- MADO (secret gardé): Toi aussi, tu mens très mal. Bon. Le tas reste où il est.
- BARNABÉ (lendemain, vérité): Il a une niche en fer. Il dort devant.
- BARNABÉ (lendemain, secret): Mado a posé une gamelle près du tas. Elle dit que c'est pour la lumière.

**3. Margot, « Retenir Paulin ».** A fait parler Paulin à la barrière du champ; B passe derrière avec le gâteau.
- MARGOT: Quinze ans de mariage aujourd'hui. Il ne le sait pas. L'un le retient, l'autre passe avec le gâteau. Il dira non à tout.
- PAULIN: Non. ... Quoi ?
- Trois répliques pour le garder de face; « Tu as raison, Paulin. » le fait rentrer aussitôt.
- PAULIN (retenu): Bon. J'ai perdu dix minutes à te dire non. Je rentre. ... Pourquoi ça sent le gâteau ?
- MARGOT (raté): Il a tout vu. Il a dit non. Puis il s'est assis. Traduction: merci.
- PAULIN (lendemain): Quinze ans. Je le savais. J'attendais de voir si elle, elle s'en souvenait.

**4. Armand, « Cent lignes ».** Une ardoise à deux faces indique un banc du bourg parmi quatre. A lit le dos, B le devant.
- ARMAND: Pardon. J'ai trouvé une vieille ardoise. Un dessin devant, une phrase derrière. Je n'ose pas fouiller tout seul.
- NARRATION (A): Au dos: « Là où l'on s'assoit pour ne rien attendre. »
- NARRATION (B): Devant, un banc à la craie, et trois vagues dessous.
- NARRATION (mauvais banc): Un vieux ticket, une noisette. Pas de trésor.
- ARMAND: Une punition. « Je ne taperai plus sur le radiateur. » Cent fois. Elle s'arrête à quarante. C'est signé... Mado Cazals.
- MADO (lendemain): Il m'en manquait soixante. J'en ai fait une hier soir, pour voir. Ça détend. J'ai tapé sur l'enclume après.

**5. Barnabé, « Le geai ».** A, à la lisière, voit d'où il part; B, sur la place, voit où il se pose. Trois toits possibles.
- BARNABÉ: Le geai m'a encore pris mon pain. Je veux savoir où il habite. Il faut quelqu'un en haut et quelqu'un en bas.
- NARRATION (A): Il file plein sud, par-dessus la voie, le pain en travers du bec.
- NARRATION (B): Un geai se pose, le bec vide. Il a l'air de quelqu'un qui vient de ranger.
- BARNABÉ: Mon pain, et trois boutons de Firmin. C'est un collectionneur. On lui laisse les boutons ?
- FIRMIN (lendemain): On m'a rendu un bouton. Il en manque deux. Je ne porte pas plainte.

**6. Colette, « La table du fond ».** A entend Berthe, B entend Achille; les deux ont réservé la même table. Décision à deux.
- COLETTE: J'ai promis la même table à deux personnes. Allez les voir, chacun la sienne. Et dites-moi laquelle je vexe.
- BERTHE: La table du fond, c'est la seule qui ne branle pas. J'y fais mes comptes. En silence. Ma meule parle toute la semaine.
- ACHILLE: La table du fond. Il y a du soleil jusqu'à trois heures. J'y ferme les yeux. Je ne dérange personne.
- Choix: « La même table, pour les deux. » / « Berthe au fond, Achille au soleil. »
- COLETTE (lendemain, ensemble): Elle a compté, il a dormi. Ils n'ont pas dit un mot. Ils reviennent dimanche. Ensemble.
- COLETTE (lendemain, séparés): Achille a dormi, Berthe a compté. Tout le monde est content. C'est dommage, j'aurais voulu voir.

## 6. Ce que cela demande au moteur

### 6.1 Ce qui existe et suffit

| Besoin | Brique livrée |
|---|---|
| textes par joueur, faits par joueur | `to: a` ou `b`; `of: actor`, `other`; `readHint: false` |
| attendre dans une scène autre chose qu'un lieu | toute condition de quête; ici `posture` avec `reach`, et `together` pour l'échange des lettres |
| décision hors scène, rappel au carnet | `decision`, `choose`, `decision_is` |
| trace dans le décor | meuble conditionné par un fait (`quand` dans le plan) |
| rendez-vous des habitants, variantes de dialogue | emplois du temps; nœud `branch` |

J'écarte l'écran des Rapprochements: c'est la mécanique propre à Hautefonte, et sa première leçon y est écrite.

### 6.2 Ce qui est neuf

**Données seules**: rien à coder. **Petit code**: une retouche locale et son test. **Moteur**: une brique neuve, visible chez les deux. L'état partagé des scènes est presque plein (855 octets au pire pour 870, chiffre de l'équipe du moteur): aucune brique n'y ajoute de champ, tout résultat s'écrit comme un fait.

| Id | Brique | Pour | Classe | Tranche |
|---|---|---|---|---|
| M0 | rôle donné d'après un fait par joueur (« a entendu Firmin », « a tenu la lanterne ») | minute, nuit | petit code | 1 |
| M1 | **réponse jugée à deux**: deux `choose` dans une attente, acquis seulement si les deux sont justes; une erreur commune; options rebattues | souper, minute, registre | moteur | 1 |
| M1 bis | **vote** (il faut la même) et **essai unique** (la réponse compte, juste ou non); le résultat est un fait | registre, barrière | petit code, après M1 | 2 |
| M2 | **signal**: des textes minutés chez l'un, un appui **ou un relâchement** de l'autre jugé contre le texte du moment. Il remplace le geste « lâcher au top » de la première version | toit, pose, repas, cloche, nuit, coulée | moteur | 2 |
| M4 | **`when` sur un temps de scène**, sauté si faux | toutes les variantes | petit code | 2 |
| M5 | demande « situation », une fois par partie | partie 5 | moteur | 3 |
| M6 | carnet: cacher à l'autre une conversation tant qu'un fait manque | minute | petit code | 1 |
| M7 | **format de sauvegarde suivant** et sa migration (6.4) | parties en cours | petit code, délicat | 1, puis un cran à chaque tranche |
| M8 | **suivre l'acte suivant**: quand une suite de la même histoire s'ouvre ou se ferme, le carnet et la touche G passent à la suite principale ouverte | décisions en fin d'acte | petit code | 2 |
| M9 | contrôle au chargement: tout fait d'étape **lu** doit être **écrit** par une donnée, dans les dialogues, boutiques, scènes et emplois du temps | coupes | à vérifier: le chargement contrôle déjà une partie des conditions | 1 |

**Défaut du moteur à corriger avec M1** (constat A32, vérifié dans `lecture.ts`, `noteOf`): quand deux choix sont faux dans la même attente, l'écran ne montre que l'effet du premier. Avec une erreur commune, le cas disparaît, mais il faut le test.

**Aide.** M2 élargit ses durées de 25 ou 50 %, au cran le plus généreux des deux (D42). C'est à brancher, donc à compter dans M2.

### 6.3 Ce que coûte chaque changement

| Changement | Scènes et dialogues | Données | Moteur | Tranche |
|---|---|---|---|---|
| billet, première nuit, guérite, narrateur qui se tait | 9 scènes retouchées, 1 dialogue | 1 ligne pour Firmin | M7 | 1 |
| premier souper | 1 scène neuve, 1 dialogue | étape `souper` | M1 | 1 |
| minute, Honorine, aveux | 1 scène neuve, 8 dialogues complétés | 8 étapes | M0, M1, M6 | 1 |
| nuit: lettres échangées et logique | 1 scène | rien | M7 | 1 |
| bûches en moins sans coupe d'étape | 3 dialogues | `abattre`, `cuisine` | rien | 1 |
| réconciliations | 0 | une quinzaine de lignes, huit habitants | rien | 1 |
| toit, pose, repas, cloche, coulée, leçon | 1 scène neuve, 5 modifiées, 2 dialogues | étapes `pari`, `marthe-sonne` | M2, M4 | 2 |
| registre, vote et ses deux suites | 3 scènes, 1 dialogue | 2 meubles, 1 ligne pour Firmin | M1 bis | 2 |
| nuit: barrière, lanterne, répétition | 2 scènes, 1 dialogue | 1 événement neuf | M0, M1 bis, M2, M4 | 2 |
| ardoise, feuille, lanterne et rappels | 3 dialogues neufs, une dizaine de rappels | 3 étapes neuves, 4 meubles, 2 emplois du temps | M8 | 2 |
| « chacun sa course », actes 1 et 3 | 5 dialogues complétés | faits par joueur | M0 | 2 |
| sept étapes retirées, besace facultative | 8 dialogues, 2 retirés | `q1`, `q2`, `q3` | M7, M9 | 3 |
| gué, situations | 1 scène, 6 fiches et leurs dialogues | 6 fiches ajoutées | M5 | 3 |

Tests à adapter au moins: `acte-1-aubrune`, `actes-2-3-aubrune`, `blocages-aubrune`, `commerces-aubrune`, `hygiene-et-reponses-aubrune`, `scenes-choisir`, `scenes-gestes-histoire`, `scenes-trains`, `scenes-file-oubliee`, `auteurs-a-deux`, `histoire-a-deux-aubrune`, `textes-avis-aubrune`, `musique-scenes`, `sauvegarde-0-24-scenes`, le robot d'histoire, et la démonstration `src/interface/demo/demo.ts`.

### 6.4 Les parties en cours

**La règle de la première version, « retirer une étape est sans danger », était fausse.** Une étape écrit un fait `aubrune.acteN.<étape>` (« ouvert », puis « fait »), et ce fait ouvre des dialogues, un article de boutique, une scène. La nouvelle règle: **on ne retire une étape que si chaque lecteur de ses faits a été rattaché, et si les parties arrêtées dessus sont réparées**.

#### Les sept étapes retirées: ce que lisent leurs faits

Relevé par recherche de chaque clé dans toutes les données et dans `src/`.

| Étape | Lecteurs hors de sa suite | Danger si l'on ne fait rien | Correction |
|---|---|---|---|
| `commande-riviere` | `d/firmin-commande` | arrêté dessus: le fait reste « ouvert », Firmin redemande la commande pour toujours et ses souvenirs se taisent | `firmin-commande` ne lit plus que `commande-jardin` |
| `commande-bois` | `d/firmin-commande` | le même | le même |
| `coupe` | `d/basile-coupe`, `d/barnabe-souvenir-souches` | arrêté dessus: Basile réclame huit bûches pour toujours, avant même d'ouvrir sa boutique | `basile-coupe` retiré; le souvenir lit `abattre` |
| `compte` | `d/firmin-compte` | arrêté dessus: Firmin recompte pour toujours | `firmin-compte` retiré, ses répliques dans `firmin-photo`; qui a déjà passé `tirage` les entend au train des cinq, qui compte jusqu'à vingt |
| `farine` | `d/berthe-farine` | **partie neuve: plus jamais de farine** | `moulin` écrit `farine` = « fait » en se finissant |
| `heure-juste` | `d/ambroise-cloche` | arrêté dessus: Ambroise répète la cloche pour toujours | `ambroise-cloche` retiré, ses répliques dans la scène |
| `saindoux` | `d/odette-saindoux` | arrêté dessus: Odette offre du saindoux pour toujours, avant sa boutique | `odette-saindoux` retiré, ses répliques dans la répétition |

Le nom de `coupe` figure aussi dans le plan de la carte (`plan.json`, trajets de quête) et dans la démonstration de l'interface: à retirer des deux.

#### Les étapes déplacées ou changées: leurs faits restent écrits

| Étape | Lecteurs | Pourquoi rien ne casse |
|---|---|---|
| `besaces` | mercerie (`sac-de-toile`), `s/les-arrosoirs-d-emile`, quatre dialogues | **l'étape reste**: elle cesse seulement d'en retenir d'autres. Les arrosoirs attendent toujours besace et graines |
| `graines`, `potager` | arrosoirs, `odette-graines`, `odette-graines-encore` | inchangées |
| `vente-odette`, `vente-achille` | un dialogue chacune | les deux étapes restent; `vente-achille` s'ouvre après `poules`, et `premiere-nuit` attend les deux |
| `souper` | `d/odette-souper` | même fait de fin (`soupe-servie`) |
| `cuisine` | `d/basile-cuisine`, suite « La cuisine d'Émile » | l'étape reste, son effet aussi; seule la remise devient une conversation |
| `odette-sait` | `d/odette-minute` | le dialogue lit désormais le fait de la déduction. **Dans une partie où l'étape est faite sans déduction, Odette a déjà parlé: rien à rejouer** |
| `version-*`, `marthe-oeuf`, aveux | un ou deux dialogues chacune | étapes gardées, dialogues complétés |
| `trappe`, `cachette`, `repetition` | la démonstration, « La fanfare » | étapes gardées; elles partiront d'un déclencheur de lieu (ci-dessous) |
| `marthe-sonne` | « La robe et la cloche » | étape gardée |
| `repas`, `moulin`, `pari` | boutiques, suites, souvenirs | étapes gardées |

#### Cinq autres pièges

1. **Une étape neuve dans un chapitre déjà passé fait reculer l'histoire** (`currentChapter`, `moteur.ts`). Les trois neuves sont dans un acte à un seul chapitre, ou dans le dernier chapitre. Une suite finie ne se rouvre pas: une partie déjà au-delà ne se voit jamais proposer la décision, et garde les répliques neutres d'aujourd'hui.
2. **Une décision ne bloque rien** (CA-39). L'acte 2 attend donc `reponse` et non l'acte 1 entier; l'acte 3 et la Baronne attendent `farce`. Mais l'acte suivant s'ouvre alors que le précédent est encore suivi, et le carnet perdrait le fil: d'où M8, dans la même tranche.
3. **Quatre scènes partent à l'ouverture d'une étape** (`leviers`, `trappe`, `cachette`, `repetition`). Si l'étape s'ouvre toute seule parce que la précédente a disparu, la scène ne part jamais. Seraient bloquées: une partie arrêtée sur `coupe` (la trappe) ou sur `saindoux` (la répétition). Arrêtée sur `heure-juste`, elle passe à la scène de la cloche, qui a déjà son déclencheur. Ces scènes doivent partir d'un déclencheur de lieu, comme `la-pendule-repart`.
4. **Une scène interrompue** garde un numéro de réplique, sans dire de quelle version. Il faut donc passer le format à 4: la migration, jouée une seule fois sur une partie d'avant, efface la scène en cours et les scènes rangées dont le contenu a changé. Celles à déclencheur repartent d'elles-mêmes; celles lancées par une étape sont **remises en file**, sinon l'étape attendrait pour toujours.
5. **Le fait d'une étape retirée reste « ouvert »** dans une partie arrêtée dessus. La migration de la tranche 3 le passe à « fait ». Le format monte donc d'un cran **à chaque tranche** qui change des scènes ou retire des étapes: 4, puis 5, puis 6.

#### Sûreté, tranche par tranche

| | Partie neuve | Partie en cours |
|---|---|---|
| **Tranche 1**: aucune étape ajoutée ni retirée | tous les faits restent écrits: vérifié clé par clé ci-dessus | format 4; pour chaque étape changée, tableau suivant |
| **Tranche 2**: trois étapes ajoutées, aucune retirée | M8 obligatoire | pièges 1, 2 et 4, format 5 |
| **Tranche 3**: sept étapes retirées | sept corrections ci-dessus, M9 | pièges 3, 4 et 5, format 6 |

Tranche 1, partie arrêtée sur une étape changée:

| Arrêtée sur | À la reprise |
|---|---|
| `quai`, `premiere-nuit`, `guerite`, `cachette`, `veillee` | la scène se joue dans sa version neuve; interrompue, elle repart du début |
| `souper` | à deux entre 18 h et 22 h, la scène; sinon le bol d'aujourd'hui |
| `abattre`, avec 4 ou 5 bûches en poche | Basile les accepte |
| `cuisine`, avec ou sans bûches | on parle à Basile, on garde ses bûches |
| `vente-odette` | `vente-achille` s'ouvre aussi; trois œufs vendus restent vendus |
| `vente-achille` | rien ne change |
| `version-ambroise` | `version-firmin` s'ouvre en même temps |
| `version-firmin` | Ambroise a déjà parlé sans qu'on sache à qui: Firmin parle à qui vient, et la déduction accepte le duo tel quel |
| `odette-sait` | la déduction se joue. Si l'on ne sait pas qui a entendu quoi, les rôles se tirent, et Jeanne redonne d'abord à chacun sa moitié (ses deux répliques d'aide) |
| `oeuf`, `marthe-oeuf` | rien ne change |
| `confidence` | on ne sait pas qui a porté l'œuf: Honorine parle à qui vient, avec sa première réplique livrée |
| `aveu-ambroise` et `aveu-firmin` ouverts | Ambroise d'abord; Firmin se referme jusque-là |
| `aveu-ambroise` ouvert, `aveu-firmin` fait | Ambroise parle; la feuille reste dans sa pendule |
| `aveu-firmin` ouvert, `aveu-ambroise` fait | Firmin lit la feuille: « Ambroise te l'a laissée » |
| toute autre étape | rien ne change |

**Condition de publication**, pour chaque tranche: 88 sauvegardes de référence, une par étape de la version publiée, plus une par scène interrompue, rouvertes puis finies par le robot. Tant que ce test n'est pas vert, rien ne part chez le client. **Rien de cette partie n'a été exécuté**: c'est une lecture du code et des données.

## 7. Trois tranches

**Tranche 1, « Deux récits ».** Aucune étape ajoutée ni retirée. Le billet, le premier souper, la première nuit, la minute partagée avec de vraies réponses à deux, Honorine et les aveux, l'échange des lettres et les trois répliques de logique, le narrateur qui se tait, les réconciliations, 8 bûches de moins. Moteur: M0, M1, M6, M7, M9. **Séance d'essai**: une partie neuve pour le souper, et une sauvegarde préparée au début de l'acte 2 pour la minute. Si l'on veut plus petit encore, le souper et la minute seuls suffisent à juger l'idée.

**Tranche 2, « Une nuit qui peut hésiter ».** Le geste « signal » et tout ce qui s'en sert, le registre et son vote, la nuit complète, les quatre décisions, « chacun sa course ». Moteur: M1 bis, M2, M4, M7 (format 5), M8.

**Tranche 3, « Moins de courses ».** Les sept étapes retirées, la besace facultative, le gué, les six situations. Moteur: M5, M7 (format 6). C'est la plus risquée pour les sauvegardes et la moins visible: elle vient en dernier, et peut attendre.

La tranche 1 n'est pas « presque toute en données »: elle demande cinq retouches du moteur. C'est le prix pour que le client juge la vraie idée.

## 8. Le cahier: les lignes à changer, mot pour mot

### 8.1 Le plafond des étapes à deux

**Section 2.1, texte actuel:** « Plafond par lieu, trains non compris: Aubrune, 1 (le dénouement de l'acte 3), plus l'étape `depart`, qui est un train; »

**Proposé:** « Plafond par lieu, trains non compris: Aubrune, 15 dans la suite principale (liste nommée en 6.3), plus ses trois trains (`le-train`, `train-des-cinq`, `depart`); »

**Section 2.1, texte actuel:** « Un **dénouement** est un ensemble contigu de scènes ⚑ sans autre étape entre elles; il compte pour une seule ⚑ dans le plafond. » **Inchangé.**

**Section 12, CA-31, texte actuel:** « Aubrune: seuls le dénouement de l'acte 3 et l'étape `depart` (un train, hors plafond) demandent les deux joueurs; »

**Proposé:** « Aubrune: seules les étapes de la liste de 6.3 demandent les deux joueurs, trains à part; »

La liste, à montrer au client:

| Étape | Déjà publiée à deux ? | Ce que fait l'un | Ce que fait l'autre |
|---|---|---|---|
| `quai` | oui | lit son billet | lit le sien |
| `toit` | oui | cloue | tient et regarde |
| `leviers` | oui | tire | voit |
| `le-train` (train) | oui | l'échelle | la clé |
| `trappe` | oui | le levier, les papiers | la lampe, le registre |
| `pose-longue` | oui | tient | regarde |
| `train-des-cinq` (train) | oui | accueille | accueille |
| `cachette` | oui | la boîte | la lampe |
| `repetition` | oui | la barrière | la lanterne |
| `veillee` | oui | la barrière | la lanterne |
| `depart` (train) | oui | monte | monte |
| `version-firmin` | **ajoutée** | écoute Firmin | |
| `version-ambroise` | **ajoutée** | | écoute Ambroise |
| `odette-sait` | **ajoutée** | répond | répond |
| `confidence` | **ajoutée** | a porté l'œuf | répond à Honorine |
| `pari` | **ajoutée** | lit le cadran | souffle à Léon |
| `repas` (repas spécial, hors plafond au cahier) | **ajoutée** | sert Firmin | sert Ambroise |
| `marthe-sonne` | **ajoutée** | crie l'heure | la fait sonner |

Total: **18, dont 11 déjà publiées**. Le cahier en permet 2: le jeu livré le dépasse donc déjà. `souper` n'y est pas: il se fait aussi seul. `version-firmin`, `version-ambroise` et `odette-sait` se suivent: c'est voulu, c'est une seule séquence.

### 8.2 Les autres passages

| Section | Texte actuel | À écrire |
|---|---|---|
| 2.2, ligne « Scènes asymétriques » | « chacun voit la moitié de l'information: l'un lit les étiquettes des leviers, l'autre voit le signal » | ajouter: « et, pour les deux versions de la minute, n'entend que la sienne, carnet compris, jusqu'à la déduction » |
| 2.4 | « elle élargit les fenêtres des mini-jeux (pêche, cuisine, filet, musique) » | ajouter « signal » à la liste |
| 4.9, Petites demandes | « signalée par une bulle (R69), jamais obligatoire » | ajouter: « six d'entre elles sont de petites situations, une seule fois par partie » |
| 4.10 | « la page « Histoire » du carnet dit toujours quoi faire ensuite, en une phrase » | ajouter: « sans donner la réponse d'une énigme » |
| 4.10 | « une étape franchie par l'un l'est pour les deux; l'autre [...] retrouve la scène au carnet, à relire » | ajouter: « sauf une version à raconter, qui s'ouvre une fois l'énigme résolue » |
| 4.10, Décisions | « le joueur présent propose son choix; l'autre le voit au carnet » | ajouter: « dans une scène où les deux sont présents, ils votent sur place » |
| 6.1, Pourquoi le train | « ailleurs, il ne fait que déposer ses voyageurs » | inchangé; ajouter le trajet (3.6), une fois confirmé par les trois chapitres |
| 6.3, acte 1 | « Première nuit à la pension d'Odette (dormir), toilette à la pompe [...], souper (faim). » | ajouter la table mise, le billet, l'ardoise |
| 6.3, acte 2 | « la confidence d'Honorine [...] révèle qu'ils ont raison tous les deux » | « le duo trouve qu'ils ont raison tous les deux; Honorine révèle l'ordre de la Compagnie et le départ d'Émile » |
| 6.3, acte 2 | « **La commande**: légumes du potager, œufs, poissons [...], planches. » | « légumes du potager et œufs » (tranche 3) |
| 6.3, acte 3 | « L'un baisse la barrière, l'autre lève la lanterne. » | ajouter: « rien ne se passe comme à la répétition; le train s'arrête toujours, de trois façons » |
| 12, CA-39 | « ne bloque aucune autre étape » | ajouter le vote en scène |
| 12, critères neufs | | CA-41: aucun texte n'affirme que les joueurs se sont parlé. CA-42: une partie arrêtée sur n'importe quelle étape ou scène de la version publiée se reprend et se finit. CA-43: les trois issues de la photo et de la nuit mènent à la fin |
| 14.1, 15 | | une décision par point validé, une ligne d'historique |

Ne change pas: 4.1 (sens et horaire du 5 h 12), 6.4, CA-19 (prix des œufs), CA-21, CA-36.

## 9. Ce que je n'ai pas tranché

1. **Les 150 € de cuisine avant le récit d'Honorine** (D21). *Recommandation*: ne pas y toucher, demander en séance si l'attente a gêné.
2. **Le nom sur la feuille de 1987.** Illisible à Aubrune (décision de la conversation maître): Hautefonte doit répondre à « Un ordre de qui ? ». Or sa passe 2 bis (commit 1d1b814b80d6) ne parle nulle part de l'ordre d'avancer la pendule: Corbière y avoue la suppression du train, pas la minute. *Recommandation*: une réplique dans son aveu, ou un autre nom, avant de produire l'un des deux chapitres. Sinon, la question reste en l'air.
3. **Le trajet du 5 h 12** (3.6): à confirmer par les auteurs des trois chapitres avant d'écrire la réplique d'Anatole sur le tunnel.
4. **Ouvrir « Les lettres en retard » dès l'acte 2.** *Recommandation*: non, dans cette passe. La sixième lettre a besoin de la cave, et le souper en prépare déjà l'effet.
5. **Donner un passé aux deux joueurs**: Odette demanderait à chacun ce qu'il a laissé, et le répéterait à l'autre. *Recommandation*: en parler au client; cela touche à leurs personnages, pas à l'intrigue.
6. **Voir Firmin sur le quai dès la première nuit.** On sait tôt qu'il ment; on ne sait pas pourquoi. *Recommandation*: garder, et l'observer à la première séance.
7. **Les repères de la nuit** (signal, wagon, tranchée) sont choisis sur le plan, pas vus à la caméra. *Recommandation*: une planche de nuit avant d'écrire la tranche 2.
8. **Hors de cette passe**: le moule des quatre fêtes, les tics de voix déjà livrés, les achats présentés comme des quêtes.

## Annexe: réponse aux 52 constats

| N° | Réponse | Où, ou pourquoi |
|---|---|---|
| A01 | corrigé | les bâtons sont à Jeanne; plus aucun lien avec Firmin (2.2, 3.4) |
| A02 | corrigé | réplique d'Émile retirée; Anatole a lu l'ardoise (4.3) |
| A03 | corrigé | sens livré gardé, Honorine garde « sur la voie », trajet écrit (3.6). À confirmer par les autres chapitres (9.3) |
| A04 | corrigé | la grille ne sert plus de passage; indice du rail (3.9, la guérite) |
| A05 | corrigé en partie | réplique coupée, trois papiers dont les signes se recoupent (3.4). Gardé: on soupçonne Firmin tôt, la cave apporte la preuve |
| A06 | corrigé | le souper ne dit plus ni Émile, ni gardes; les lettres ne sont pas avancées (3.2, 9.4) |
| A07 | corrigé ici, à finir à Hautefonte | signature illisible, « Un ordre de qui ? » gardé, plus rien n'attribue la feuille à Corbière (3.3, 4.3). La réponse manque encore à Hautefonte (9.2) |
| A08 | corrigé, à vérifier | repères de l'ouest; planche à la caméra requise (3.6, 9.7) |
| A09 | corrigé | première nuit vague comme aujourd'hui; plus de question à la cachette |
| A10 | corrigé | Firmin accuse un geste, pas une maladresse (3.3) |
| A11 | corrigé | présence bornée à une nuit (3.9) |
| A12 | corrigé | mot de Lucie selon la photo, remarque d'Anatole (4.3); le conseil d'Hautefonte, récrit, n'emploie plus la photo |
| A13 | corrigé | 39 devient 33, même définition; liste en 2 |
| A14 | corrigé | B seul voit quand fermer, durée tirée (3.5) |
| A15 | corrigé | texte de fin changé, Honorine interroge l'autre (2.2, 3.3); pas compté dans les huit |
| A16 | corrigé | titre changé, heures tirées (3.9); pas compté dans les huit |
| A17 | corrigé | quatre endroits sans cause, un seul essai, avec un effet (3.6) |
| A18 | corrigé | la nuit reprend les postes de la répétition (M0) |
| A19 | corrigé | M1 et M6 passent en tranche 1 |
| A20 | corrigé | dix questions au lieu de seize, un signal dès l'acte 1 (3.1) |
| A21 | corrigé | question supprimée |
| A22 | corrigé | colonne « écran voisin », indices qui s'effacent, relecture retirée (3.1) |
| A23 | corrigé | « Vous m'avez couvert sans savoir quoi » (3.4) |
| A24 | corrigé | le registre ouvre deux scènes différentes, la lanterne change le départ (3.4, 4.2) |
| A25 | corrigé | les deux versions comptées: 18 (8.1) |
| A26 | corrigé en partie | toit refait. Refusé pour les prix: faire monter l'offre d'Achille toucherait CA-19; la vente reste une leçon |
| A27 | corrigé | `vente-odette` reste une étape (6.4) |
| A28 | corrigé | `besaces` reste une étape; règle réécrite (6.4) |
| A29 | corrigé | inventaire complet des sept étapes retirées et des étapes changées (6.4), contrôle M9 |
| A30 | corrigé | format 4 et migration, en tranche 1 (6.4) |
| A31 | corrigé | M8, tranche 2, avec les décisions |
| A32 | corrigé | compté dans M1, tranche 1 (6.2) |
| A33 | corrigé | bol d'aujourd'hui hors des heures ou seul; graines en journée (3.2) |
| A34 | corrigé | 18, liste nommée, 11 déjà publiées; la règle « jamais deux de suite » est retirée (8.1) |
| A35 | corrigé | « lâcher au top » devient une partie de M2, classée moteur, aide comprise |
| A36 | corrigé | `guerite` et `tunnel` restent; les arrêts dangereux sont recomptés; graines inchangées (6.4) |
| A37 | corrigé | tranche 1 sans étape ajoutée ni retirée; coupes en dernier (7) |
| A38 | corrigé | posture et lieu ensemble (3.2) |
| A39 | corrigé | registre des répliques (3.10); on ajoute au lieu de remplacer |
| A40 | corrigé | les deux annonces restent, à la répétition et la nuit (3.6) |
| A41 | corrigé | « chacun sa course », écrit (3.8); l'œuf rendu vrai, les ventes retirées de l'argument |
| A42 | corrigé | le narrateur ne nomme plus la fenêtre; le carnet pose une question (3.3) |
| A43 | corrigé | « Cent lignes », et c'est Mado: Barnabé n'a pas grandi à Aubrune (5) |
| A44 | corrigé | une seule fois par partie, la demande d'objet reste (5) |
| A45 | corrigé | scène muette, fin livrée, plus de mensonge ni de commentaire (3.7) |
| A46 | corrigé | six lignes, en tranche 1 (3.9) |
| A47 | corrigé | tous les rappels sont écrits (4.2) |
| A48 | corrigé | phrases de conclusion coupées (3.2, 3.4, 3.6) |
| A49 | corrigé | Firmin et Honorine: répliques livrées gardées, article 22 déplacé (3.3) |
| A50 | corrigé | toit et cachette sans question; huit épreuves et non douze (3.1) |
| A51 | corrigé en partie | doublons retirés, « trente ans » rare dans les ajouts. À relire à voix haute avant production |
| A52 | corrigé | les dix répliques citées sont retirées ou refaites; celle d'Odette est la livrée |
