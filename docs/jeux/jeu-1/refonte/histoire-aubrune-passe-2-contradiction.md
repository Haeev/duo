# Histoire d'Aubrune, passe 2: la contradiction

Document de la maître, du 30 décembre 2026. Il juge la proposition `histoire-aubrune-passe-2.md` (branche `claude/histoire-aubrune-1`, commit b5ee5cea54bc), qui n'est pas dans la branche de la session et ne change rien au jeu. Aubrune est livré: le cahier des charges est le contrat, et rien de cette proposition n'entre sans l'accord du client.

Méthode: la maître a lu l'ouverture, le tableau des mesures et les points à décider. Quatre relecteurs indépendants ont lu la proposition en entier sous quatre angles (intrigue, jeu à deux, moteur et sauvegardes, ton et écriture) et l'ont confrontée aux données du jeu. Aucun n'a joué quoi que ce soit.

Verdict de la maître: le principe est le bon (« on demande à l'un ce que seul l'autre a vu »), le premier souper et la minute partagée transforment une lecture en enquête. Elle n'est pas prête à être montrée au client: quatre faits de l'histoire sont faux, sa règle sur les sauvegardes est fausse et bloquerait l'acte 1, et elle retire sans le dire des répliques que le client connaît et aime. Une passe 2 bis est demandée à la même équipe.

Décisions de la maître pour la passe 2 bis:

1. Aucune réplique livrée ne disparaît en silence: pour chaque dialogue réécrit, un tableau « gardée, déplacée (où), retirée (pourquoi) ». Les répliques citées par le relecteur reviennent.
2. Les faits se corrigent sur les données du jeu: les 41 bâtons sont ceux de Jeanne; Firmin n'écrit pas à Émile; le sens du train de 5 h 12 est celui que le jeu livré montre; la grille.
3. La section 6.4 se refait: pour chaque étape coupée, fusionnée ou déplacée, la liste des faits qu'elle écrit et de tout ce qui les lit (dialogues, boutiques, scènes). La tranche 1 ne se propose que si elle est sûre pour une partie neuve ET pour une partie en cours, étape par étape. Le client a une partie en cours.
4. Sur les douze étapes annoncées « l'autre a la réponse », huit au moins ne doivent pas pouvoir se résoudre seul ni par tâtonnement, et ni le narrateur ni le carnet ne soufflent la réponse.
5. La mesure « 39 étapes de conversation deviennent 29 » se recompte avec la même définition avant et après.
6. Le plafond du cahier (2.1, CA-31) est porté au client par la maître: la proposition cite mot pour mot les lignes à changer.
7. Le ton d'Aubrune ne bouge pas: tendre, drôle, sans punition.

Les 52 constats, par angle. Les numéros A01 à A52 servent à y répondre.

## Angle: intrigue (note 5.5/10)

La minute partagée et le premier souper transforment vraiment une lecture en enquête, le compte des étapes est exact, et aucune des trois issues de la nuit n'empêche d'atteindre Hautefonte ni Combe. Mais la chronologie se casse à quatre endroits: les 41 bâtons de Jeanne attribués à Firmin, une lettre de Firmin à Émile que Combe interdit, le sens du 5 h 12, et la grille fermée qu'il traverse depuis l'acte 1. Le coupable du registre et l'origine du train sont en outre donnés dès l'acte 1: à corriger sur le papier avant toute production, y compris celle de la tranche 1.

**A01** [bloquant] a2.md l.89 (étape wagon), l.340 et l.360 (3.3, narration et Firmin)

- Constat: Les 41 bâtons du wagon deviennent un indice sur Firmin en 1987, alors que ce sont ceux de Jeanne, dix ans, qui compte les nuits où elle a entendu la sonnerie cette année. L'indice central du registre est faux, et le jeu livré le dit au joueur.
- Preuve: dialogues/jeanne-wagon.json l.18 et 25: « C'est ma cabane. Tu as compté les bâtons ? », « Quarante et un. Un par nuit où j'ai entendu la sonnerie. » dialogues/jeanne-secret-carnet.json l.23: « Quarante et une nuits. Quarante fois 5 h 12. Et une fois, 5 h 13. » La critique d'origine fait la même confusion dans « Ce que le critique avait manqué » (Histoire principale); la proposi
- Piste: Retirer les deux lignes et la mention « servent enfin ». Le 42 se déduit déjà de « Six semaines, pas une nuit de manquée ». Si l'on veut un écho, le donner à Jeanne: « Lui quarante-deux, moi quarante et un. Il m'en manque une. »

**A02** [bloquant] a2.md l.637 (4.2, L'ardoise, colonne Combe-Veilleuse)

- Constat: Émile dit au thé: « Firmin m'a écrit ce que vous aviez mis à l'ardoise. » Or à ce moment Firmin et Émile n'ont aucun échange, et leurs nouvelles par les joueurs, puis leurs retrouvailles, reposent là-dessus.
- Preuve: combe-veilleuse/07-dialogues.md, D-10 (acte 3, le thé): « On ne me répond pas. » D-30 (acte 4, donc après): les joueurs annoncent « Émile est vivant » et Firmin demande « Il va bien? ». 04-esprits-et-vivants.md l.444: « Je n'ai pas voulu écrire à Firmin. »
- Piste: Supprimer cette réplique. Faire porter le rappel par les joueurs (« Chez nous, on a écrit "passé" ») ou par Anatole, qui passe chaque nuit et peut avoir lu l'ardoise.

**A03** [bloquant] a2.md l.289 (Honorine), l.478 et l.485 (3.5, « Pourquoi l'est »), l.823

- Constat: Le sens du train se contredit. Honorine voit Émile partir « derrière » le dernier train, « vers le tunnel », donc vers l'est; la proposition fixe le 5 h 12 d'est en ouest. Le train s'éloigne ainsi du tunnel, et « ceux qui partent », qui montent à Aubrune, rouleraient à l'opposé du terminus où ils attendent.
- Preuve: carte-aubrune/plan.md l.125 et 353: Hautefonte à l'ouest, le tunnel mène à l'est vers Combe, Émile est parti par là. Le texte livré évitait le conflit: « À pied, sur la voie » (honorine-confidence.json l.75). Cahier 6.1: les partants attendent au terminus de Combe.
- Piste: Fixer le trajet une fois pour les trois chapitres. Le plus cohérent: le 5 h 12 de 1987 allait d'ouest en est, vers Combe; celui qui vient chercher les gardes revient du terminus et repart à l'ouest, et Anatole le dit en une phrase. À défaut, garder « sur la voie ».

**A04** [important] a2.md l.146 (étape grille), l.438 et l.485, face à l.559 (première nuit)

- Constat: La grille est présentée comme le passage que les joueurs ouvrent au train (« c'est par là qu'il passera »). Or le 5 h 12 vient du tunnel dès la première nuit de l'acte 1 et passe à la pose longue, toutes deux avant l'ouverture. Il franchit donc une grille fermée chaque nuit, et l'ouvrir ne sert à rien.
- Preuve: carte-aubrune/plan.md l.158: V8, « la grille de la Compagnie en travers de la voie », x 298, acte 3, donc entre le tunnel et le quai (x 204). Dans ceux-qui-partent.json, pose-longue est au chapitre « la-lueur », grille au chapitre « la-halte-de-nuit », deux chapitres plus tard.
- Piste: En faire un indice voulu: à l'ouverture, les joueurs trouvent la chaîne rouillée mais les rails brillants sous la grille, et Jeanne le relève. Ou retirer la phrase et n'utiliser la grille que comme repère visuel.

**A05** [important] a2.md l.560 (Firmin en pantoufles), l.610 (« Qui t'a appris à l'écrire comme ça ? »), l.324 à 334 (réponse croisée)

- Constat: « Seconde main. Qui ? » n'est plus une énigme. Firmin a été vu sur le quai à 5 h 12 à l'acte 1, puis s'est trahi sur le mot « passé ». Dans la cave, la solution est donnée mot pour mot aux deux joueurs: sept barrés et point final chez B, sept barrés et point final chez A, avec le nom de Firmin sur le papier.
- Preuve: L.323 à 327: B lit « Les sept sont barrés » et « un point bien appuyé »; A lit « Le bon de commande de Firmin: les sept sont barrés, et chaque heure finit par un point ». Les leurres de l.334 sont Odette, Basile et Émile, dont deux écritures sont déjà écartées à l.326.
- Piste: Garder le quai, mais couper « Qui t'a appris à l'écrire comme ça ? ». Donner à A trois papiers sans nom, décrits par des traits qui se recoupent en partie, et déplacer la question vers ce qui reste inconnu: pourquoi quarante-deux nuits, et pourquoi il s'est arrêté.

**A06** [important] a2.md l.201 (Odette, premier soir) et l.845 (point 9.3)

- Constat: Le premier souper révèle qu'un homme de la Compagnie attendait deux gardes le 14 octobre 1987, avec les initiales « É. L. ». C'est le rebondissement final des « Lettres en retard ». La proposition le brûle dès le jour 1, puis recommande d'avancer cette suite comme « suite forte », sans signaler la perte.
- Preuve: cahier-des-charges.md 6.4: la sixième lettre est adressée « aux deux nouveaux gardes de la halte », datée d'il y a trente ans. scenes/la-sixieme-lettre.json l.69: « Il attendait des remplaçants, il a écrit d'avance, personne n'est venu. »
- Piste: Au souper, ne montrer que l'étrange: la date gravée, « deux couverts », la serviette repassée. Garder « deux gardes attendus par Émile » pour la lettre, ou réécrire la lettre pour qu'elle apprenne autre chose (pourquoi deux, pourquoi ce soir-là).

**A07** [important] a2.md l.638 (4.2, La feuille) face à l.844 (point 9.2) et l.271 (« Un ordre de qui ? »)

- Constat: Le point 9.2 refuse de faire de Corbière l'auteur de l'ordre d'avancer la pendule, mais la réplique de 4.2 le fait parler de la feuille comme de la sienne (« C'est sa place », « enfin à l'heure »). Et Jeanne pose la question « Un ordre de qui ? » sans qu'aucun chapitre y réponde.
- Preuve: hautefonte/07-dialogues.md, la-nuit-de-la-voie: Corbière n'avoue que la suppression du train (« Je l'ai supprimé par une feuille d'ordre »), jamais la minute. La feuille d'Aubrune passe de « signé, tamponné, daté » (ambroise-aveu.json l.26) à « Aucun nom lisible » (l.298).
- Piste: Trancher avant la tranche 1. Soit Corbière avoue aussi la minute, et les initiales se lisent à Aubrune; soit un autre signataire est nommé à Hautefonte. Sinon, retirer « Un ordre de qui ? » et la réplique de Corbière.

**A08** [important] a2.md l.411 et l.438 (la nuit, ce que voit A)

- Constat: A doit annoncer « Une lueur, à la sortie du tunnel », puis « Elle glisse devant la guérite ». Depuis la barrière, le plan dit que la courbe cache le tunnel. Firmin le dit lui-même dans la scène: « on voit la voie jusqu'à la courbe ». Les deux premiers repères décrivent ce que A ne peut pas voir.
- Preuve: carte-aubrune/plan.md l.62: « La courbe de la ligne morte cache le tunnel jusqu'à la guérite, puis le montre d'un coup. » Barrière à x 184,5, guérite à x 326: 140 m, de nuit, dans la brume. L'événement ne fait paraître la rame qu'à 100 m (autorail-de-la-veillee.json, arrival.distance).
- Piste: Choisir des repères visibles de la barrière: la brume qui s'éclaire dans la courbe, la grille, la fenêtre d'Honorine, le bout du quai. Vérifier chacun à la caméra du jeu avant d'écrire les délais.

**A09** [important] a2.md l.564 à 568 (la cachette), face à l.559 et l.289

- Constat: La question de Jeanne, « Il vient d'où, ton train de 5 h 12 ? », n'a plus rien à faire trouver: A a lu dès la première nuit « Elle vient de l'est, du côté du tunnel », et Honorine a envoyé Émile « vers le tunnel ». L'indice du rail brillant, dit « enfin payé », arrive deux actes après sa réponse.
- Preuve: L.77 confirme que la lueur « vient du tunnel » est voulue dès l'étape 18 de l'acte 1. La scène livrée restait vague: « une lueur glisse au ras de la voie. Puis plus rien » (la-sonnerie-de-5h12.json l.46).
- Piste: Rendre la première nuit indécise, comme aujourd'hui, ou faire se contredire les deux regards (A croit l'est, B croit l'ouest). La cachette tranche alors vraiment, et l'option « De l'ouest, comme Rosalie » redevient tentante.

**A10** [moyen] a2.md l.221 et l.225 (Firmin, 3.2)

- Constat: Firmin se contredit dans la même conversation. Il a constaté à minuit que la pendule était juste à la seconde, puis conclut qu'Ambroise « l'a mal réglée », une « faute de tournevis ». Une pendule juste à minuit n'est pas mal réglée: quelqu'un y a touché dans la nuit. L'homme le plus pointilleux du bourg tenait la preuve depuis trente ans.
- Preuve: L.221: « la pendule et elle étaient d'accord. À la seconde. » L.225: « Il l'a mal réglée. [...] pour une faute de tournevis. » La déduction de Jeanne (l.249 à 2
- Piste: Firmin doit accuser un geste et non une maladresse: « Il y a touché après minuit. Il n'a jamais voulu me dire pourquoi. » Sa rancune devient logique, et le duo n'a plus à trouver que le pourquoi.

**A11** [moyen] a2.md l.556 (« une ligne d'emploi du temps »), l.413 et l.77

- Constat: La présence de Firmin sur le quai à 5 h 12 n'est bornée ni dans le temps ni par une condition. Permanente, elle le met sous les yeux du duo à chaque veille, à la pose longue, et la nuit où il annonce qu'il ne viendra pas. Elle vide aussi le choix final « Firmin lèvera la lanterne », dont la trace est sa silhouette au quai.
- Preuve: habitants/firmin.json: il dort de 21 h à 7 h (1260 à 420), sans exception hors fêtes. L.413: « Je ne viendrai pas: un chef de halte dort, la nuit. » Trace de la
- Piste: Écrire la condition: seulement tant que l'étape premiere-nuit est ouverte. Puis dire ce que le duo voit s'il veille une autre nuit avant la fin.

**A12** [moyen] a2.md l.440 (fait aubrune.autorail.arret) et l.631 à 640 (4.2)

- Constat: Les trois issues de la nuit et les trois photos ne cassent pas la suite, mais elles n'y laissent rien: seule une réplique de Firmin au matin les rappelle. Or la photo est une pièce à conviction de Hautefonte, où un adversaire plaide le reflet. Une photo « baveuse, étirée » devrait y peser autrement qu'une photo nette.
- Preuve: Le tableau 4.2 ne liste que les quatre décisions. hautefonte/05-suite-principale.md l.66 et 405: D18, « traînée claire, carrés réguliers », contre « Un reflet s
- Piste: Ajouter deux lignes au tableau 4.2: une variante de la manche 2 du conseil pour les photos courte et longue, et une remarque d'Anatole sur le quai de Hautefonte pour l'arrivée tardive ou hésitante.


## Angle: jeu-a-deux (note 6/10)

Le principe est le bon, et trois moments peuvent se jouer vraiment à deux: la minute partagée, l'heure donnée à Marthe et la lanterne de 5 h 12. Mais sur les 12 étapes annoncées « l'autre a la réponse », au moins cinq se résolvent seul ou sont soufflées par le jeu (tête de Marthe, leçon d'heure, cachette, barrière, pose longue), et la baisse de 39 à 29 conversations vient surtout d'un changement de définition. En l'état, une partie du « va parler à X » devient « réponds au questionnaire de X »: il faut moins de questions, des indices qui ne fuient pas, et essayer d'abord avec le client une scène où le tâtonnement ne marche plus.

**A13** [important] Tableau l. 10 (39 étapes d'écoute ramenées à 29) et l. 43

- Constat: La baisse des conversations vient surtout d'un changement de définition. Avec la mesure de la critique (étape franchie en parlant à quelqu'un), il en reste 32 ou 33 sur 77, soit environ 43 %, contre 44 % aujourd'hui.
- Preuve: Les 39 sont les étapes à condition `talked` (3, 15 et 21; critique-histoire-2026-12-30.md l. 312). D'après les tableaux 2.1 à 2.3, en sortent `frenes`, `compte`, `farine`, `saindoux` (fusionnées), `odette-sait`, `pari`, `marthe-sonne` (jouées): reste 32, et 33 si `hache-forgee`, devenue « une visite à Mado » (l. 91), se franchit en parlant. Pour arriver à 29, il faut retirer au
- Piste: Donner les deux chiffres avec la même définition avant et après, et nommer les 29 étapes. Puis transformer pour de bon quatre ou cinq visites de l'acte 3 (`tirage`, `sertir`, `heure-juste`, `registre-plein`, `honorine-prix`) en une action ou en une rencontre sur le chemin.

**A14** [important] 3.4, pose longue, l. 369 à 390

- Constat: La scène vitrine peut se réussir seul. B n'a aucun geste jugé, et A connaît la cible de douze secondes: il peut compter dans sa tête. Après 4 secondes, B n'a plus aucune information que A n'ait pas. B sert surtout à annoncer le départ.
- Preuve: L. 369: « le jeu mesure le temps entre l'appui et le relâchement de A ». L. 372: Lucie dit « à douze secondes » aux deux. L. 388: « chez B, la montre s'efface à 4 s ». Les « Hic ! » arrivent chez les deux.
- Piste: Donner à B une information que A n'a pas jusqu'au bout: B voit la lueur (ou les fenêtres qui passent) et dit « top » quand elle sort du cadre, avec une durée différente de l'essai à blanc. Ou faire appuyer B au « top » et juger l'écart entre ses deux gestes et ceux de A.

**A15** [important] 2.2 l. 101 et 102, 3.2 l. 282 à 284, réponse à la critique l. 47 (« tête de Marthe »)

- Constat: La question d'Honorine sur la tête de Marthe n'a rien d'une épreuve à deux, et le jeu en affiche la réponse aux deux joueurs. Celui qui a porté l'œuf peut répondre lui-même. L'autre a lu la réponse dans l'avis d'étape.
- Preuve: `marthe-oeuf` est « gardée ». Or son texte de fin est « Pour Honorine : Marthe dit qu'il manquait de sel. » (games/la-petite-ligne-2/donnees/lieux/aubrune/quetes/la-minute-d-ecart.json, étape `marthe-oeuf`, champ `doneText`), et le cahier 4.10 fait lire l'étape franchie à l'autre (cahier-des-charges.md, 4.10, « Deux joueurs, une histoire »). La bonne option est mot pour mot: « 
- Piste: Changer ce `doneText` (« Marthe a mangé l'œuf. Quelle tête ! ») et faire répondre celui qui n'a pas porté l'œuf. Relire tous les `doneText` des étapes à secret, dont `version-firmin` et `version-ambroise`. Sinon, retirer cette étape du compte des 12.

**A16** [important] 3.8, leçon d'heure, l. 570 à 573 (étape `pari`)

- Constat: La réponse est le titre de la scène, affiché aux deux joueurs quand elle commence. L'épreuve est morte avant la première question.
- Preuve: donnees/lieux/aubrune/scenes/midi-moins-dix.json l. 4: titre « Midi moins dix ». src/interface/histoire/bandeau.ts l. 291 à 296 affiche `model.title` au début de chaque scène. De plus, les trois options (« Dix heures douze », « Midi dix », « Midi moins dix ») se devinent en deux essais, et l'horloge du HUD donne une autre heure dès que la scène se joue à un autre moment.
- Piste: Renommer la scène (« La leçon de Léon »), ou changer l'heure à lire à chaque partie. Poser deux heures de suite, avec quatre options proches dont aucune ne figure dans un titre ou un objectif.

**A17** [important] 3.5, temps 1, la barrière, l. 417 à 429

- Constat: Les options donnent à A ce que seul B devait voir. « Dégager la ficelle, côté route » et « Souffler le lumignon » nomment l'obstacle: A peut choisir sans rien demander. Un mauvais choix ne coûte rien et ne change rien à la nuit.
- Preuve: L. 421: A croit que « tout a l'air normal »; l. 422: B seul voit la ficelle. L. 429 affiche pourtant la ficelle chez A. Dans le moteur, une option fausse se note et on rechoisit aussitôt (src/simulation/scenes/lecteur.ts, `sceneChoose`; schemas/scene.ts: « Une autre ne coûte rien »). C'est le défaut déjà reproché aux leviers (critique l. 154).
- Piste: Des options qui ne disent pas la cause: quatre endroits où mettre la main (côté route, côté voie, contrepoids, manivelle), que seul B peut départager. Ou un effet léger: chaque erreur retarde la lanterne et raccourcit le temps 2.

**A18** [important] 3.5, répétition l. 410 et 411, puis nuit l. 415

- Constat: Rien ne garde les rôles entre la répétition et la nuit. Celui à qui Firmin a dit « lève-la quand il est à la grille » peut se retrouver à la barrière. Il voit alors les repères et connaît le bon: il dit « maintenant », et l'autre n'a plus qu'à appuyer. Le joueur à la lanterne, lui, n'a jamais reçu la consigne.
- Preuve: `la-repetition` est lancée par l'étape, donc A est le joueur qui l'ouvre. `l-autorail-creme` part d'un déclencheur « les deux près de la barrière », sans tirage: à égalité, `fittingRoleA` rend le joueur 0, l'hôte (src/simulation/scenes/lecteur.ts l. 691 à 703). La brique M0 (l. 730) n'est prévue que pour la minute.
- Piste: Étendre M0: la répétition écrit qui a tenu la lanterne, la nuit reprend ce fait. Même contrôle pour tout savoir porté d'une scène à l'autre.

**A19** [important] 7, tranche 1, l. 802 à 804

- Constat: Le client jugera l'idée sur sa version la plus faible. En tranche 1, la minute et le registre se jouent avec le geste « choisir » actuel, donc par essais libres, chaque joueur sachant s'il a juste. Et la version de l'autre se lit encore au carnet.
- Preuve: L. 804: « on peut encore tâtonner ». M1 et M6 (« la cacher au carnet de l'autre ») sont en tranche 2 (l. 808). Or le carnet a une page « Déjà raconté », où « celui qui n'a pas entendu une conversation la retrouve » (src/interface/carnet/recits.ts l. 1 à 5). Le joueur qui a écouté Firmin peut y lire Ambroise au moment où Jeanne l'interroge.
- Piste: Mettre M1 et M6 dans la tranche 1, quitte à repousser le registre ou les rendez-vous d'habitants. La première séance d'essai doit contenir une vraie réponse croisée.

**A20** [important] Section 3 entière, et l. 44 (« les gestes à deux sont tous le même geste »)

- Constat: « Appuie et tiens » est remplacé par un questionnaire. La suite principale poserait environ 16 questions à choix où il y a une bonne réponse, plus les deux leviers existants. À cette dose, chaque habitant fait passer une interrogation: c'est là que le soir devient un devoir.
- Preuve: Marques ✓ des sections 3.1 à 3.8 hors suites secondaires: souper 2, minute 4, Honorine 1, Ambroise 1, registre 2, barrière 1, sel 1, toit 1, cachette 1, leçon 1, dalle 1. Le joueur y lit une ligne puis presse 1 à 4. Sur les trois gestes neufs annoncés, la réponse croisée est encore un questionnaire. Le signal et la pose n'apparaissent dans la suite principale qu'à trois étapes,
- Piste: Garder les questions là où elles paient (souper, minute, registre) et retirer celles du toit, de la cachette et de la dalle, ou les jouer avec les mains: montrer le crochet du doigt, poser le bon objet, marcher jusqu'à la bonne fenêtre. Avancer un geste « signal » dans l'acte 1 ou 2.

**A21** [moyen] 3.8, cachette, l. 564 à 568

- Constat: A connaît déjà la réponse. La question « d'où vient ton train ? » se résout sans l'indice du rail.
- Preuve: Dès la première nuit, un joueur lit « Elle vient de l'est, du côté du tunnel » (l. 559). À la cachette, A est lui-même « devant l'éboulis » (scenes/la-cachette-
- Piste: Demander à A un détail que seule la lampe montre (quel rail brille, de quel côté de l'éboulis), ou supprimer la question et laisser les deux textes se compléter.

**A22** [moyen] Principe l. 5, section 3 et M6 l. 737

- Constat: Le document ne parle jamais du regard sur l'écran de l'autre, alors que tout repose sur des textes secrets dans une même pièce. Il ajoute même la relecture de sa version pendant la question: un coup d'œil remplace la conversation.
- Preuve: Aucune ligne du document n'évoque ce cas (recherche sur « écran » et « regarder »). Cahier l. 93: les deux joueurs sont « toujours dans la même pièce ». Les ind
- Piste: Classer chaque épreuve: tient même si l'on regarde (signal, pose refaite) ou non. Pour les autres, faire disparaître l'indice une fois lu, le rendre visible seulement en tenant une touche, ou le mettre dans le décor. Vérifier en séance comm

**A23** [moyen] 4.1, l'ardoise, l. 597, 609, 610, et 3.3 l. 358 et 359

- Constat: Le premier choix à deux a une mauvaise réponse, contre la règle posée juste au-dessus. Qui écrit « vent » est remercié le jour même, puis se voit reprocher son choix à l'acte 3. Qui écrit « passé » est félicité deux fois.
- Preuve: L. 597: « aucune option n'est mauvaise ». L. 359: « À l'ardoise, vous avez écrit "vent". Je vous en ai voulu. » L. 358: « C'est son mot. J'ai cru que vous savie
- Piste: Donner à « vent » sa propre valeur: « Vous avez écrit "vent". Vous m'avez couvert, sans savoir quoi. Personne ne l'avait fait. » Les deux choix disent alors deux choses vraies sur le couple.

**A24** [moyen] 4.1, tableau l. 599 à 604, et étape `la-garde` l. 160

- Constat: Les quatre décisions laissent un accessoire et une ou deux répliques, mais ne changent rien à ce que l'on fait ensuite. La dernière, présentée comme la plus belle, a une trace presque invisible: une ou deux silhouettes à 5 h 12, heure où le couple dort, juste avant le départ.
- Preuve: Trace de `la-garde`: « chaque nuit à 5 h 12: une silhouette au bout du quai, ou deux » (l. 604). L'étape est dans le dernier chapitre et « Le départ n'attend pa
- Piste: Donner à une décision au moins une suite jouée différente. Exemple: registre porté, une courte veille au guichet avec Firmin; registre reposé, on le surprend à la cave un jeudi soir. Proposer la lanterne juste avant le départ et montrer sa 

**A25** [moyen] 8, l. 820, comparé à 3.2 l. 216

- Constat: Le total de 16 étapes à deux oublie les deux versions de la minute, que le document déclare pourtant impossibles à faire seul. C'est le seul endroit où un joueur peut bloquer l'autre hors scène, et le client doit trancher sur un compte exact.
- Preuve: L. 216: « c'est la seule étape hors scène qui demande vraiment les deux ». L. 820 n'ajoute que `souper`, `cuisine`, `odette-sait`, `pari` et `marthe-sonne`. Cah
- Piste: Compter `version-firmin` et `version-ambroise`, annoncer 18, et montrer au client la liste nommée avec ce que fait chacun. Prévoir au carnet la phrase qui dit à l'un que l'histoire attend l'autre.

**A26** [moyen] 2.1, acte 1, l. 76 à 78 et 73

- Constat: L'acte 1 reste surtout une suite de services, et deux de ses étapes « à deux » ne demandent rien. Comparer 0,60 € et 1 € ne sert à rien ensuite. Au toit, B tient la planche puis regarde A répondre.
- Preuve: Restent `pompe`, `outils`, `debroussailler`, `potager`, `abattre`, `poules` et `vente-achille`. L. 76: ce qui peut rater, « rien; un seul joueur peut faire les 
- Piste: Faire servir les prix: Achille ou Odette demande combien paie l'autre, et la réponse de la moitié fait monter l'offre. Au toit, poser la question à B sur ce que A voit en haut, ou retirer la question.


## Angle: moteur-et-sauvegardes (note 5/10)

Le document a vu le vrai piège des sauvegardes (l'étape neuve dans un chapitre passé) et le plafond réseau tient. Mais sa règle « retirer une étape est sans danger » est fausse: les faits écrits par les étapes coupées ouvrent des dialogues, un article de boutique et une scène, si bien qu'appliqué à la lettre il bloque l'acte 1 (vente des œufs chez Odette) et supprime les besaces et les arrosoirs. La tranche 1 n'est donc pas « presque toute en données »: il faut un inventaire des faits orphelins, M7 avec une montée de version, le suivi du carnet et le double choix avant tout report sur la partie du client.

**A27** [bloquant] 2.1 lignes 16 et 17 (`vente-odette` fusionnée dans `vente-achille`, fichiers: `q1` seul)

- Constat: Dans une partie neuve, Odette n'achète plus jamais les œufs de l'histoire. L'étape fusionnée ne peut donc pas se finir, et avec elle la première nuit et tout l'acte 1.
- Preuve: donnees/lieux/aubrune/dialogues/odette-vente.json exige `aubrune.acte1.vente-odette` = `ouvert`. Ce fait n'est écrit que par le `onStart` de l'étape supprimée (quetes/le-train-de-5h12.json). Ce dialogue est le seul à écrire `aubrune.acte1.vendu-odette`, que la vente à deux portes doit attendre. Le tableau 2.1 ne cite aucun dialogue à modifier.
- Piste: Faire porter à `vente-achille` l'ouverture des deux dialogues (condition d'odette-vente sur `vente-achille` = `ouvert`), attendre les deux faits `vendu-*`, et citer le fichier au tableau.

**A28** [bloquant] 2.1 ligne 8 (`besaces` coupée, « `d/solange-besaces` inchangé ») et 6.4 point 2 (« Retirer une étape est sans danger »)

- Constat: Couper l'étape sans toucher au dialogue fait disparaître le cadeau, au lieu de le laisser « chez Solange, en bulle ». Le sac de toile ne se débloque plus à la mercerie, et la scène des arrosoirs d'Émile ne se joue plus. Dans une partie arrêtée sur `besaces`, le fait reste à `ouvert` pour toujours: même perte du sac et des arrosoirs.
- Preuve: solange-besaces.json exige que le fait `aubrune.acte1.besaces` existe; seule l'étape l'écrit. commerces/mercerie-merigot.json: `sac-de-toile`, `unlock` sur `besaces` = `fait`. scenes/les-arrosoirs-d-emile.json lignes 15 à 24: `besaces` = `fait` ET `graines` = `fait`, et c'est elle qui donne un arrosoir à chacun. S'y ajoutent solange-besaces-encore, solange-souvenir-besace et je
- Piste: Remplacer la règle par: « retirer une étape oblige à rattacher chaque lecteur de ses faits ». Écrire ces faits depuis `outils` ou `souper`, et pour les parties en cours les poser à la reprise.

**A29** [important] 2.3 lignes 14, 27 et 2.1 ligne 9; 6.3 première ligne (« 5 retouches »)

- Constat: Même défaut sur d'autres étapes coupées: l'inventaire des faits orphelins n'est pas fait. Le document n'en cite qu'un (`barnabe-souvenir-souches`).
- Preuve: berthe-farine.json exige `aubrune.acte3.farine`, écrit par la seule étape supprimée: « la farine reste un cadeau, en bulle » est faux tel quel. jeanne-don-lampe.json exige `aubrune.acte3.tunnel` = `fait`. odette-graines-encore.json, le secours contre un potager sans graines, exige `days_since aubrune.acte1.graines`. firmin-commande.json lit `commande-riviere` et `commande-bois`
- Piste: Joindre à la proposition la liste, étape par étape, de tous les lecteurs de `aubrune.acteN.<étape>` (dialogues, scènes, commerces), avec leur nouveau fait, et un contrôle automatique « fait lu, jamais écrit ».

**A30** [important] 6.2, M7 (« petit code », « la liste des scènes changées est dans le code de reprise ») et 6.4 dernière ligne (« la versi

- Constat: M7 ne peut pas marcher comme décrit. Rien dans la sauvegarde ne dit si la scène a commencé avant ou après la mise à jour. Avec une simple liste, une scène neuve interrompue repartirait du début à chaque réouverture, même dans une partie écrite par la nouvelle version.
- Preuve: `SceneRunSchema` (src/donnees/schemas/scene.ts) ne porte que `id`, `place`, `beat`, `since`, etc.: aucune version de contenu. La seule marque de version est `DATA_SCHEMA = 3` (src/etat/monde.ts:13). Le correctif existant (scenes/reprise.ts) s'en sort parce qu'un champ manquait dans les anciennes parties, ce qui n'est pas le cas ici.
- Piste: Décider tout de suite la montée à `DATA_SCHEMA = 4`, avec une migration qui remet à zéro `scene` et `paused` pour les scènes changées, et une sauvegarde de référence. L'inscrire dans le coût de la tranche 1.

**A31** [important] 6.4 point 4 (l'acte 2 attend `reponse`, l'acte 3 attend `farce`) et 2.1, 2.2 (étapes `cahier-de-halte` et `ordre`)

- Constat: Le carnet et la touche G perdent le fil au passage d'acte. L'acte suivant s'ouvre pendant que le précédent est encore suivi, donc il n'est pas suivi d'office. Quand la décision clôt l'ancien acte, plus rien n'est suivi et la nouvelle histoire n'a plus de repère.
- Preuve: moteur.ts:119 à 123: une suite qui s'ouvre n'est suivie que si le joueur ne suit rien ou suit une suite d'un autre lieu. moteur.ts:243 à 244: à la fin d'une suite, `tracked` passe à `null`, sans reprise d'une autre. lecture.ts:577 à 578: `glanceTarget` rend `null` si rien n'est suivi. Aujourd'hui cela marche parce que l'acte finit avant que le suivant s'ouvre.
- Piste: Ajouter au moteur une règle: à la fin d'une suite, ou à l'ouverture de l'acte suivant de la même saga, suivre d'office la suite principale ouverte. La compter en tranche 1 avec son test.

**A32** [important] 3.1 (« Moteur: rien de neuf »), 6.1 première ligne et tranche 1 (« deux questions à la fois »)

- Constat: Deux `choose` dans la même attente ne sont que partiellement gérés. Quand les deux joueurs se trompent, l'écran ne montre que l'effet de l'erreur de A, aux deux. Celui qui répond en B ne voit rien de sa propre erreur.
- Preuve: src/simulation/scenes/lecture.ts, `noteOf` (vers 113 à 131): la boucle rend la note de la première partie ratée et s'arrête. La seule scène livrée qui emploie `choose` (les-leviers) n'a jamais qu'une partie par attente. « Deux couverts », la minute et le registre reposent tous sur ce cas dès la tranche 1.
- Piste: Classer le double choix en « petit code »: une note par partie, un ordre d'affichage, un test à deux erreurs simultanées. L'ajouter au moteur de la tranche 1.

**A33** [important] 2.1 ligne 11 et 3.1 (`souper`: de 18 h à 22 h, les deux à table) et 2.4 (« Aucune étape neuve n'ajoute de nuit d'attente

- Constat: `souper` commande presque tout l'acte 1. Lui donner une fenêtre du soir et deux présents transforme un dialogue libre en péage: un duo qui rate 22 h attend le lendemain 18 h. Le potager, faisable le premier après-midi, passe lui aussi derrière ce rendez-vous.
- Preuve: quetes/le-train-de-5h12.json: `nuit-pension` après `souper`, `abattre` après `nuit-pension`, `toit` après `abattre`, `poules` après `nuit-pension`. Le dialogue odette-souper.json n'a aucune condition d'heure. Aujourd'hui `potager` ne dépend que de `graines`, elle-même après `debroussailler`.
- Piste: Laisser `graines` ouvertes en journée (dialogue inchangé), et prévoir un repli après 22 h: la version à un joueur ou le bol d'aujourd'hui valide l'étape.

**A34** [important] 8, ligne 2.1 (« on arrive à 16 », « jamais plus de deux de suite ») et 9.8

- Constat: Le compte de 16 est trop bas et la règle proposée est déjà violée par la proposition. `version-firmin` et `version-ambroise` demandent les deux joueurs mais ne sont pas comptées. Avec `odette-sait`, cela fait trois étapes à deux de suite. `quai` n'est pas comptée non plus alors que sa scène est `together`. On est à 18 ou 19, pour un contrat qui en permet 1.
- Preuve: Le document écrit lui-même en 3.2: « c'est la seule étape hors scène qui demande vraiment les deux ». Cahier 2.1: « Une étape qui demande les deux joueurs est donc toujours marquée ⚑, sans exception », plafond d'Aubrune: 1, plus `depart`. CA-31 (cahier ligne 943) veut qu'un robot seul joue chaque étape non marquée. scenes/firmin-en-pantoufles.json: `together: true`.
- Piste: Donner au client le vrai chiffre et le tableau complet des étapes à deux, distinguer « déjà publié » (10, ou 11 avec `quai`) et « ajouté », et soit marquer les deux versions, soit permettre à un seul d'entendre les deux.

**A35** [moyen] 6.2, M3 « lâcher au top » classée « petit code (une à deux heures) » et M1 bis

- Constat: Le classement contredit la définition donnée juste au-dessus (« Moteur: une brique neuve, visible chez les deux joueurs »). M3 demande un nouveau type de geste, un résultat à trois issues écrit en fait, une montre qui s'efface sur l'écran de l'autre et un branchement de l'aide.
- Preuve: `GestureSchema` (schemas/scene.ts) n'a que `hold`, `press`, `stand`, `choose`. `hold` est réussi dès `elapsed >= seconds` et n'évalue rien au relâchement (lecte
- Piste: Reclasser M3 en « moteur ». Chiffrer à part l'affichage de la montre et le branchement de l'aide pour M2 et M3.

**A36** [moyen] 6.4 point 5 (« arrêtée sur `coupe`, `tunnel` ou `saindoux` ») et tableau de reprise

- Constat: La liste des arrêts dangereux est incomplète. Une partie arrêtée sur `guerite` se bloque aussi: `guerite` et `tunnel` disparaissent ensemble et `cachette` s'ouvre sans sa scène. Une partie qui a soupé sans avoir pris les graines voit s'ouvrir `potager` sans graines, et le secours d'Odette ne répond pas si `graines` n'a jamais été ouverte.
- Preuve: quetes/ceux-qui-partent.json: ordre `grille`, `guerite`, `tunnel`, `cachette`, et `play_scene` dans le `onStart` de `cachette`. quetes/le-train-de-5h12.json: `s
- Piste: Ajouter `guerite` à la liste (le déclencheur de lieu la répare aussi) et une ligne « soupé, sans graines »: Odette les donne tant que `graines-recues` manque et que `potager` est ouvert.

**A37** [moyen] 7, tranche 1 (« presque toute en données »; moteur: M0, M7 et les déclencheurs)

- Constat: La tranche annoncée comme la plus légère touche les trois suites, une vingtaine de scènes et dialogues, la reprise des sauvegardes et le sens d'arrivée du train, dans un jeu en cours de partie. Le moteur réellement nécessaire y est sous-compté.
- Preuve: Aux trois briques avouées s'ajoutent, constats ci-dessus: le double choix, le suivi de suite, la migration de format et les faits orphelins. Le document demande
- Piste: Couper la tranche 1 en deux: d'abord les scènes récrites sans toucher aux étapes (billet, toit, première nuit, aveux), puis les coupes et fusions, livrées seulement avec le test des 88 reprises vert.

**A38** [mineur] 6.1, ligne « attendre dans une scène autre chose qu'un lieu » (« assis tous les deux à la table d'Odette (`posture`) »)

- Constat: La brique livrée ne sait pas à quelle table on est assis: deux joueurs assis n'importe où dans le lieu la satisfont.
- Preuve: src/donnees/schemas/quete.ts:53 à 56: `posture` n'a que `posture` et `who`, aucun meuble.
- Piste: L'associer à un `reach` des deux sur la tonnelle, et l'écrire dans la fiche de scène, ou ajouter le meuble à la condition.


## Angle: ton-et-ecriture (note 6.5/10)

La passe est bien écrite, les voix tiennent et la moitié des scènes neuves (premier soir, pose longue, registre, nuit qui hésite) valent mieux que l'existant, sans perdre le ton tendre et drôle d'Aubrune. Mais elle efface sans le dire une dizaine des meilleures répliques déjà livrées, laisse le narrateur et le carnet donner les réponses qu'elle prétend faire trouver, et sa réponse au dernier défaut « forte » (une histoire pour un joueur) est contredite par ses propres tableaux. À ne pas produire telle quelle: restaurer les répliques perdues, couper les phrases qui concluent, remplacer la demande des billes, trop proche du film Amélie Poulain, puis valider la tranche 1.

**A39** [bloquant] Section 3.2, l. 220 à 309; section 1, l. 28 à 34

- Constat: La réécriture de la minute supprime sans le signaler plusieurs des plus belles répliques déjà livrées. « Ce qui ne change pas » ne cite que l'intrigue et des scènes; le client validerait sans savoir ce qu'il perd. Seule la réplique des seize millions est déclarée déplacée, et son nouvel emplacement n'est pas écrit (l. 309).
- Preuve: Absentes de la proposition et présentes dans donnees/lieux/aubrune/dialogues/: odette-minute.json l. 26 (« Si l'un des deux avait tort, ce serait réglé depuis longtemps », que le contradicteur demandait d'ajouter aux répliques mémorables); ambroise-minute.json l. 25 et 32 (« voleur de minute », « On ne vole pas une minute. On la doit, ou on la donne »); honorine-confidence.json
- Piste: Ajouter un tableau « répliques livrées: gardée, déplacée (où), retirée (pourquoi) » pour chaque dialogue réécrit. Remettre au minimum ces répliques: celle d'Odette après la déduction (elle ne vend plus la mèche), celle d'Honorine dans la confidence, l'échelle en entier l. 307.

**A40** [important] Section 3.5, l. 408 à 413 et 431; l. 480 à 483

- Constat: La nouvelle répétition n'apprend plus « Voie gardée ! » ni « Lanterne haute ! », et la nuit ne les fait plus dire. Or Firmin, au matin, garde sa réplique qui repose dessus. Le plus bel aveu du matin devient une phrase sans objet.
- Preuve: Aucune occurrence de « Voie gardée » dans la proposition. Existant: scenes/la-repetition.json l. 80 et 89, scenes/l-autorail-creme.json l. 93 et 102, et dialogues/firmin-apres.json l. 31: « à 5 h 12, j'ai entendu "Voie gardée". Et que personne n'avait dit ça depuis mon oncle. » La proposition n'ajoute à ce dialogue qu'« une réplique de plus » (l. 480).
- Piste: Garder les deux annonces réglementaires en plus des deux consignes neuves. L. 431: « La barrière est baissée. Annonce-le, comme à la répétition: "Voie gardée !" Ta moitié ne voit pas ta main. »

**A41** [important] Tableau des défauts, l. 48; étapes 16 à 18 de l'acte 1 et 2 (l. 76, 100 à 102)

- Constat: La réponse au défaut « entre les scènes, une histoire pour un joueur » est fausse sur deux de ses trois exemples: « les ventes, l'oeuf et sa réponse demandent les deux ».
- Preuve: L. 76, pour les ventes: « rien; un seul joueur peut faire les deux portes ». Pour l'oeuf, celui qui le porte à Marthe peut aller répondre lui-même à Honorine: l. 102 dit seulement « la réponse est chez celui qui a porté l'oeuf ». De plus le carnet du duo l'écrit déjà: quetes/la-minute-d-ecart.json, étape marthe-oeuf, doneText « Marthe dit qu'il manquait de sel ».
- Piste: Soit corriger le tableau, soit le rendre vrai: Honorine pose sa question à celui qui n'a pas porté l'oeuf, et le doneText devient « Marthe a goûté. Honorine voudra savoir quelle tête elle a faite. »

**A42** [important] Section 3.2, l. 272, 275 et 281

- Constat: La déduction s'arrête au moment de payer: le narrateur désigne lui-même la fenêtre, son unicité, son emplacement et ses fleurs. Honorine félicite ensuite les joueurs d'une recherche qu'ils n'ont pas faite. C'est exactement le défaut « la vérité est toujours dite », corrigé seulement en apparence.
- Preuve: L. 272: « De tout le bourg, une seule fenêtre donne sur la voie, là-bas, au bout de la rue. Des géraniums. » L. 281: « Vous avez cherché d'où l'on voyait. » L. 43 vante pourtant un carnet qui « ne nomme plus la personne », ce qui ne vaut que pour cette étape; la touche G y mène (l. 275).
- Piste: Laisser la question de Jeanne (l. 271) seule, puis A: « Tu lèves les yeux. Des volets clos, partout. Presque partout. » et B: « Au bout de la rue, un rideau vient de retomber. » Carnet: « Cette nuit-là, quelqu'un regardait la voie. D'où ? »

**A43** [important] Section 5, demande 4 « L'ardoise de personne », l. 682 à 688

- Constat: Ressemblance reconnaissable avec Le Fabuleux Destin d'Amélie Poulain: une cachette d'écolier retrouvée, avec des billes, rendue discrètement à l'adulte qu'est devenu l'enfant, qui retrouve d'un coup ses dix ans. Le cadre français et tendre accentue le rapprochement.
- Preuve: L. 687: « Des billes. Et un prénom, "Barnabé". ... Je les pose sur le bureau. Il passera peut-être par hasard. » L. 688: « J'ai eu dix ans pendant une minute. » Dans le film, la boîte à trésors de Bretodeau, billes comprises, lui est rendue de façon anonyme et le bouleverse. CLAUDE.md, « Création originale », l'exclut. C'est la seule ressemblance nette que je relève.
- Piste: Garder l'énigme à deux faces du banc et changer la trouvaille: une punition jamais rendue, « Je ne parlerai plus aux nuages », cent lignes, arrêtées à quarante. Barnabé le lendemain: « Le maître m'a rendu mes lignes. Il en manque soixante. Il dit que rien ne presse. »

**A44** [important] Section 5, l. 658 à 703

- Constat: Les six situations racontent des événements uniques dans un tiroir qui se rejoue. Au second passage, le charme devient une erreur: Margot fête encore ses quinze ans de mariage, on redécouvre le hérisson et le prénom sous le banc.
- Preuve: L. 675: « Quinze ans de mariage aujourd'hui. » Les demandes reviennent: demandes/README.md, « elle ne ressort pas avant 28 jours », donc elle ressort ensuite. L. 658 garde les mêmes règles et ne prévoit ni passage unique ni variante. L'effort d'écriture porte sur 30 répliques.
- Piste: Marquer chaque situation « une seule fois par partie », l'ancienne demande d'objet reprenant la place ensuite, ou écrire une seconde version par fiche.

**A45** [important] Section 3.6, l. 505 à 519

- Constat: « Dos à dos » était forte parce que muette et vue par la vitre; la critique la range dans les scènes « dont on se souvient, drôles et émouvantes sans appuyer ». La version neuve ajoute un quiz sur le mensonge, quatre options, puis trois répliques qui commentent le geste du sel aussitôt après l'avoir montré.
- Preuve: Existant: scenes/dos-a-dos.json l. 28 et 37, deux narrations sans une parole des deux hommes, puis Colette l. 46: « Ils ont fini la marmite et se sont disputé le fond. Par gestes. » Proposition: narration l. 516, puis l. 517 « Il en manquait, en effet, Lacombe », l. 518 « Mangez, Pélissier », l. 519 « Ils savaient. Depuis la première cuillère ». La liste l. 31 des scènes intouc
- Piste: Entrer dans la salle et servir, oui, mais finir sur l. 516, puis la réplique actuelle de Colette sur le fond de la marmite. Retirer 517, 518 et 519: les joueurs comprendront seuls qu'ils savaient.

**A46** [important] L. 5, 47 et CA-41 (l. 836)

- Constat: La promesse « plus aucune phrase "vous comparez" » n'est pas tenue pour le chapitre: au moins quatre scènes livrées parlent encore à la place du couple et n'apparaissent dans aucune liste de modifications. Le critère CA-41 échouerait dès sa première lecture.
- Preuve: scenes/la-felee-sonne.json l. 94 (« Vous comparez à voix haute »), scenes/le-sac-postal.json l. 136 (« Vous lisez à voix haute »), scenes/la-sixieme-lettre.json l. 60 (« Vous échangez à voix haute »), scenes/la-soupe-a-quatre-mains.json l. 86 (« Vous vous répétez tout, à voix haute »). La ligne de la-cachette-d-emile.json l. 127 n'est pas non plus déclarée supprimée en 3.8.
- Piste: Ajouter ces cinq répliques à la tranche 1, avec leur remplacement: une donnée seule. Exemple pour la-felee-sonne: « Quelqu'un tire les ficelles. Au sens propre, peut-être. »

**A47** [moyen] Section 4.1, l. 599 à 604 et 623 à 629

- Constat: Le document promet pour chaque décision « un rappel plus tard » (l. 42), mais plusieurs rappels ne sont pas écrits, et celui du registre n'en est pas un.
- Preuve: Annoncés sans texte: la Veillée pour l'ardoise (l. 601), Rosalie au train pour la feuille (l. 602), la variante « Firmin seul » du départ (l. 159 dit « une répl
- Piste: Écrire les trois répliques manquantes et donner au registre un vrai écho. Exemple, Marthe si reposé: « Firmin descend chez vous le jeudi. Il remonte avec de l'encre aux doigts. Je n'ai rien vu. »

**A48** [moyen] L. 204, 340, 360, 463

- Constat: Le narrateur et les personnages tirent la conclusion que le joueur allait tirer, alors que l. 207 et 365 se félicitent du contraire. C'est le tic de la petite phrase qui conclut, et parfois le thème dit tout haut.
- Preuve: L. 204: « On ne repasse pas une serviette oubliée. » L. 340 relie pour les joueurs les 42 nuits et les 41 bâtons, puis Firmin l'explique encore l. 360; la criti
- Piste: Couper la dernière phrase de l. 204, le rappel du wagon l. 340 (Firmin suffit, l. 360) et la phrase de thème l. 463.

**A49** [moyen] L. 286 et l. 220 à 225

- Constat: Deux répliques contredisent leur personnage. Honorine laisse entendre qu'elle aurait menti sur Émile, alors que ne jamais mentir là-dessus est sa règle. Et Firmin sait que la pendule était juste à minuit, tout en croyant à une « faute de tournevis »: il aurait eu trente ans pour faire la déduction que Jeanne fait en deux minutes.
- Preuve: L. 286: « ça m'économise un mensonge », contre honorine-confidence.json l. 44: « Jamais sur les gens qui partent. » L. 221: « À minuit [...] d'accord. À la seco
- Piste: L. 225: « Il y a touché dans la nuit. Trente ans qu'il refuse de dire pourquoi. Et moi, trente ans que je refuse de demander. » Retirer l'article 22 de firmin-pendule. L. 286: voir les réécritures.

**A50** [moyen] L. 47, étapes toit et cachette; l. 550 à 553, 564 à 567, 582

- Constat: Parmi les « 12 étapes » où l'autre a la clé, plusieurs questions se répondent seul: la clé est donnée à celui qui répond, ou les mauvaises options sont absurdes.
- Preuve: Toit: A lit « comme par une anse qu'on raccroche tous les soirs » (l. 550), puis choisit entre chaudron, cage, lanterne et cloche; la suie de B ne sert pas. Cac
- Piste: Toit: A ne lit que « Un crochet de fer, côté voie. Usé d'un seul côté. » et B garde la suie. Cachette: options « Par la grille », « Par l'escalier du belvédère », « Par l'éboulis ». Ramener le chiffre de 12 à ce qui résiste à l'essai.

**A51** [moyen] L. 266, 428, 460, 512, 531, 573, 611, 626, 662 et 663, 702 et 703

- Constat: Des tics de fabrication reviennent, alors que l. 851 renvoie les tics à une autre passe tout en en ajoutant: l'objet doté d'un caractère, la chute en « presque », « j'ai connu des... », « Enfin », et « trente ans » en refrain.
- Preuve: Même blague deux fois: « La craie attend. Elle a l'habitude » (l. 611) et « Ce n'est que du bronze, il a l'habitude » (l. 531), déjà faite dans scenes/en-voitur
- Piste: Une seule occurrence de chaque trouvaille dans la passe. Réserver « trente ans » à Odette (l. 211), Firmin (l. 306) et Anatole à l'ouverture de la porte; l. 477 finit à « l'heure, c'est l'heure ».

**A52** [moyen] Dix répliques à récrire: l. 204, 270, 277, 286, 306, 340, 463, 573, 611, 663

- Constat: Ce sont les dix répliques les plus faibles ou les plus coûteuses pour le ton: conclusion offerte, bon mot de trop, ou perte d'une meilleure ligne livrée.
- Preuve: Citées dans l'ordre: « On ne repasse pas une serviette oubliée »; « C'est nul, comme bagarre »; « La minute ! Je comptais ma caisse... »; « ça m'économise un me
- Piste: 204: « Ta serviette est repassée de ce matin. Le pli est net. » 270: « Donc il a pas menti, l'un. Et il a pas menti, l'autre. ... J'ai perdu mon pari contre personne. » 277: « Ils ont raison tous les deux ? C'est bien ça, le malheur. Si l'u
