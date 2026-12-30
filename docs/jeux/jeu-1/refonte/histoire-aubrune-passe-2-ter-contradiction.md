# Aubrune, passe 2 ter de l'histoire: le troisième contrôle

Document de la maître, du 30 décembre 2026. Il juge la passe 2 ter de `histoire-aubrune-passe-2.md` (commit a4b09767912e), qui répond aux 30 constats de `histoire-aubrune-passe-2-bis-contradiction.md`. Il contient les secrets du chapitre: le client, qui est aussi l'un des deux joueurs, ne le lit pas sans l'avoir demandé.

Méthode: deux relecteurs indépendants ont relu le texte en entier et vérifié les réponses dans le texte, dans les données et dans le code du jeu livré (sauvegardes et moteur; intrigue, jeu à deux et ton), puis un contradicteur par relecteur a tenté de démentir chaque constat important. Notes: 7 et 7 sur 10, contre 6, 7 et 7 à la passe 2 bis. Les 11 constats soumis aux contradicteurs sont tous confirmés, aucun démenti. Aucun bloquant cette fois. Personne n'a joué quoi que ce soit.

Verdict de la maître: le blocage de l'acte 3 (B11) est levé, vérifié dans les dialogues réels; le relevé des étapes retirées est juste; les grands chiffres se recomptent. Aubrune est livré et joué: c'est le texte où une erreur coûte le plus, parce qu'elle touche une partie en cours. Le texte n'entre pas en production tel quel.

Décisions de la maître pour la passe 2 quater, la dernière sur papier:

1. D20: la tranche 1 se réduit (souper, minute, Honorine, aveux, billet, première nuit, bûches, narrateur). L'échange des lettres et la logique du train passent en tranche 2. But: garder le format de sauvegarde actuel en tranche 1, donc un retour arrière simple. L'auteur dit si c'est possible, étape par étape.
2. D01: si un changement de format reste nécessaire un jour, la copie durable de la partie d'avant est un travail à faire dans Duo (l'ADR 0030 dit déjà qu'elle n'existe pas). Il se compte dans la tranche concernée, avec son essai. Sans lui, rien ne part chez le client.
3. D02 et D07: toute table de numéros part du jeu publié (0.24.0), pas du code en cours.
4. D03 et D04: la liste complète des `after` changés s'écrit; « qui a entendu » ne se lit plus sur l'ouverture d'une conversation.
5. D05: les parties d'essai se listent une par ligne de la table de reprise, fabriquées avec le jeu publié.
6. D11: le 5 h 12 ne repart PAS par l'est. La règle de la ligne vaut ici comme à Combe: il est à 5 h 12 partout, sans durée de trajet. L'arrivée et le départ par l'ouest livrés restent. La recommandation de 9.3 est retirée.
7. D12: les trois écritures se posent dans la cave même. Aucun papier inventé dans les poches.
8. D13: on trouve une chose de moins à la déduction; le mot « ordre » reste à Honorine. Odette s'accorde avec Jeanne.
9. D14: Firmin, la nuit, a une réponse unique et muette; son dialogue du matin ne s'ouvre qu'à partir de 7 h. L'image de la scène se regarde.
10. D16: l'option « au tableau » ne met personne au pilori. Le ton d'Aubrune est tendre, jamais cruel.
11. D15: le point 9.2 est retiré, Hautefonte a répondu (étape 31).
12. D19: la définition d'une étape à deux dans le cahier (« les deux au même endroit ») est une ligne du contrat d'Aubrune: elle ne change que par le client. L'auteur écrit la phrase proposée; la maître pose la question.
13. Les autres constats (D06, D08 à D10, D17, D18) se corrigent comme proposé, ou l'auteur dit pourquoi non. Le repère `coupe` reste: c'est un vrai lieu du bourg.

Après cette passe, plus de relecture générale sur papier. En premier, une fiche d'une page de la tranche 1 réduite (ce qui change pour les joueurs, les retouches du moteur, les parties d'essai à fabriquer, ce qu'une séance doit juger, ce qui fait renoncer). Rien n'entre dans le jeu livré sans le oui du client (question 82), et aucune partie en cours ne doit cesser de se rouvrir.

Les 20 constats, par angle. Les numéros D01 à D20 servent à y répondre.

## Angle: sauvegardes-et-moteur (note 7/10)

Net progrès. Le blocage de l'acte 3 (B11) est bien levé, et je l'ai vérifié dans les dialogues réels. Le relevé des sept étapes retirées est juste: aucun lecteur oublié dans donnees ni dans src. Les grands chiffres se recomptent (88 étapes, 39 parlées, 31 bûches, 38 puis 36 puis 32 parlées, 23 puis 10 bûches, 11 étapes à deux). Il manque pourtant quatre choses avant de construire la tranche 1. La copie durable avant le nouveau format n'existe pas dans Duo: l'ADR 0030 le dit déjà, il n'y a rien « à vérifier ». Le passage au format 4 compte les répliques sur le code en cours, pas sur la version 0.24.0 du client, dont les scènes n'ont pas les mêmes numéros. L'étape « odette-sait » doit attendre les deux versions, et ce n'est écrit nulle part. Enfin, le fait « entendu » s'écrit dès qu'on ouvre la conversation, refus compris: il ne dit donc pas qui a vraiment entendu. Rien de cela ne remet l'histoire en cause. Ce sont des corrections courtes dans les parties 6.2 et 6.4.

Anciens constats vérifiés dans le texte: 12. Corrigés: B03, B11, B12, B13, B15, B18, B19, B20, B29. Restent en partie ou non corrigés:

- B14: en partie. Les neuf scènes lancées par une ouverture d'étape (ligne 863) sont exactes, je les ai recomptées. Mais la table de la tranche 1 oublie `le-reglement-retrouve`, qui reçoit « Recule. » en ouverture (ligne 577): ses numéros se décalent. Elle ignore aussi que les numéros diffèrent déjà entre la 0.24.0 et le code en cours.
- B16: en partie. Lignes 879 à 885: migration, chaîne 2-3-4, deux machines et retour arrière sont décrits. Mais la copie durable reste « à vérifier » (ligne 883), et la réponse est non: ADR 0030, point 1, trois sauvegardes précédentes, au-delà « seule une sauvegarde précédente de la même partie s'efface ». HEAD_LIMITS.previous = 3.
- B17: en partie. Le cas du même joueur est traité (table de reprise). Mais les rôles reposent sur le fait « entendu », que `startTalk` écrit dès l'ouverture de la conversation (`hear`, conversation.ts), même si elle est fermée aussitôt ou si l'habitant refuse.

**D01** [important] 6.4, « Retour arrière », ligne 883; annexe B16

- Constat: La copie de la partie avant le nouveau format n'existe pas. Le texte laisse le point « à vérifier », alors que l'ADR 0030 donne déjà la réponse: non. La dernière sauvegarde à l'ancien format devient une simple « précédente », et elle s'efface après quelques sauvegardes automatiques. Si la tranche déplaît au bout d'une soirée, il n'y a plus rien à reprendre.
- Preuve: ADR 0030, point 1: « Trois sauvegardes précédentes [...] Au-delà, seule une sauvegarde précédente de la même partie s'efface ». apps/duo/src/main/data/save-head.ts: `HEAD_LIMITS.previous: 3`. La seule exception protège les révisions écrites par Duo 0.4: elle peut couvrir la tranche 1 si Duo passe en 0.5 au même moment, jamais les tranches 2 et 3. Aucune règle de Duo ne réagit à un changement de `dataSchema`.
- Correction proposée: Écrire que c'est un travail à faire dans Duo: quand le format monte, l'ancienne tête est mise de côté (comme `replaced`) et va dans `anciennes/` sur les deux machines. Le compter dans la tranche 1, avec son test, et amender l'ADR 0030. Sans cela, la tranche 1 ne part pas chez le client.
- Contradicteur: confirmé. Texte, 6.4, « Retour arrière » (l. 883): « à vérifier que la première écriture d'un nouveau format en crée une qui ne s'efface pas »; annexe B16 (l. 1083): « À vérifier: la copie automatique de Duo ». La réponse est non. ADR 0030, point 1: « Trois sauvegardes précédentes [...] Au-delà, seule une sauvegarde précédente de la même partie s'efface ». save-head.ts: `previous: 3`, et `nextHead` range l'ancienne tête avec la raison `previous` par défaut. Dans apps/duo/src/main/data, `dataSchema` est seulement recopié: aucune règle ne réagit à son changement. L'exception existe (« Aucune révision écrite par Duo 0.4 n'est jamais effacée ») et ne joue qu'au passage depuis Duo 0.4. Nuance: une copie reprise exprès par les joueurs (`kept`) est rangée dans `anciennes/`, mais rien ne le fait seul à la montée de format.

**D02** [important] 6.4, table des scènes de la tranche 1 (lignes 863 à 871) et format 4 (ligne 879)

- Constat: La migration est pensée sur les scènes du code en cours, pas sur celles du jeu publié. Entre la 0.24.0 et aujourd'hui, plusieurs scènes ont changé de nombre de temps, sans migration. Un numéro venu d'une partie du client (format 2) n'a donc pas le même sens qu'un numéro du format 3. « Même nombre de temps, rien à faire » est faux pour lui, et le décalage de l'autorail s'applique à un mauvais numéro. Je n'ai pas trouvé de perte: au pire, on relit des répliques. Mais la règle annoncée ne tient pas.
- Preuve: Comparaison du commit 523a3587f (0.24.0) et du code actuel: `l-autorail-creme` 18 temps puis 25, `la-trappe` 12 puis 13, `la-cachette-d-emile` 11 puis 14, `les-leviers` 13 puis 14. Le temps 9 de l'autorail était « Aubrune. Trente ans [...] » (Anatole); c'est aujourd'hui « De la brume sort un vieil autorail crème ». `MIGRATIONS[2]` (`onlyNewFields`) ne touche à aucun numéro.
- Correction proposée: Donner deux tables de numéros: 0.24.0 vers aujourd'hui (dans `MIGRATIONS[2]`, tant que le format 3 n'est pas publié), puis aujourd'hui vers la tranche 1 (`MIGRATIONS[3]`). Refaire la colonne « Reprise » avec les numéros de la version publiée.
- Contradicteur: confirmé. Comptes refaits entre 523a3587f (0.24.0) et HEAD: l-autorail-creme 18 puis 25 temps, la-trappe 12 puis 13, la-cachette-d-emile 11 puis 14, les-leviers 13 puis 14. Mêmes comptes anciens au commit a8a240a, celui des parties d'essai. Temps 9 de l'autorail: « Aubrune. Trente ans et quatre minutes de retard » (Anatole), devenu « De la brume sort un vieil autorail crème ». format.ts: `onlyNewFields` ne fait que `{ ...data, schema: 3 }`. Le texte dit pourtant « même nombre de temps, rien à faire » (6.4, table des scènes) pour `la-trappe` et `la-cachette-d-emile`, et « Tout le reste s'accorde sans migration » (format 4), alors qu'il note lui-même que le jeu publié écrit le format 2. Nuance: sauvegarde-0-24-scenes.test.ts attend que l'autorail (temps 2 et 9) et les leviers (temps 7) aillent au bout. Je n'ai pas lancé ce test. Cela va dans le sens de « pas de perte », pas contre le constat.

**D03** [important] 2.2 lignes 13 à 15, 3.3 (« étapes ouvertes ensemble »), 6.4 et annexe B13

- Constat: L'étape `odette-sait` doit attendre les deux versions, et ce n'est écrit nulle part. Sans `after`, elle suit seulement l'étape d'avant, `version-firmin`. Si l'on écoute Firmin en premier, la déduction s'ouvre alors que personne n'a entendu Ambroise. L'annexe affirme même qu'en tranche 1 « aucun autre `after` n'est resserré », ce qui est faux.
- Preuve: la-minute-d-ecart.json: `version-ambroise`, `version-firmin` et `odette-sait` n'ont pas de `after`. moteur.ts, `prerequisites`: sans `after`, l'étape précédente seule. Le texte ne donne les `after` neufs que pour `vente-achille` et `premiere-nuit`.
- Correction proposée: Ajouter à 6.4 la liste complète des `after` changés en tranche 1: `version-firmin` = [pendule], `odette-sait` = [version-ambroise, version-firmin], `vente-achille` = [poules], `premiere-nuit` avec `vente-odette`. Corriger la réponse B13.
- Contradicteur: confirmé. la-minute-d-ecart.json: `version-ambroise`, `version-firmin` et `odette-sait` n'ont pas de `after`. moteur.ts, `prerequisites`: sans `after`, seule l'étape précédente compte, donc `version-firmin` pour `odette-sait`. Le texte ouvre les deux versions ensemble (l. 224 et l. 897), mais ne dit nulle part que `odette-sait` attend les deux. Le tableau 2.2 (n° 13 à 15) cite seulement `q2`, sans « (`after`) », contrairement à `vente-achille` (l. 79). B13 (l. 1080): « En tranche 1, aucun autre `after` n'est resserré ». C'est faux: `odette-sait` doit l'être, et `premiere-nuit` aussi (aujourd'hui ['toit','besaces','vente-achille'], elle doit attendre les deux ventes, l. 831). Nuance: le besoin se devine, car la scène donne ses rôles à « qui a entendu Firmin » et « qui a entendu Ambroise »; mais la condition n'est pas écrite.

**D04** [important] 6.2, M0 (ligne 762) et 6.4, lignes « le jeu sait qui a entendu » (ligne 903 pour Marthe)

- Constat: « Le jeu écrit déjà qui a entendu quoi: rien de neuf à enregistrer » est faux. Le fait « entendu » s'écrit à l'ouverture de la conversation. Celui qu'Ambroise renvoie (« Envoie-moi ta moitié ») est donc noté comme l'ayant entendu, si le refus est dans le même dialogue, ce que la table laisse penser. Dans une partie neuve, le jeu croit alors que le même joueur a les deux versions, et Jeanne raconte à l'autre ce qu'il sait déjà. Même piège pour l'œuf: parler à Marthe les mains vides compte comme l'avoir entendue.
- Preuve: conversation.ts, `startTalk`: `hear(sim, player, dialogue)` avant la première réplique, sauf refus d'hygiène ou poches pleines. marthe-oeuf.json: la branche sans œuf (« Tu as quelque chose pour moi ? Non ? ») est dans le même dialogue que la remise. Le bon fait existe déjà pour l'œuf: `remises.la-minute-d-ecart.marthe-oeuf`, écrit au nom de qui a remis (`deliveryKey`, moteur.ts).
- Correction proposée: Pour la minute: un fait par joueur écrit au dernier nœud de chaque version, ou des refus dans des dialogues à part. Pour l'œuf: lire le fait de remise. Garder « entendu » seulement pour les parties déjà en cours, et dire quoi faire quand les deux joueurs l'ont.
- Contradicteur: confirmé. Texte, 6.2, M0: « rien de neuf à enregistrer pour la minute et l'œuf ». conversation.ts, `startTalk` (l. 769): `hear(...)` est appelé à l'ouverture, avant `enter`. `unhear` n'efface ce fait que pour l'hygiène ou les poches pleines. La table des déclencheurs (6.4) met bien le refus dans `firmin-minute` et `ambroise-minute` (« leur étape franchie; le refus vaut tant que... »): celui qu'on renvoie serait donc noté comme ayant entendu. marthe-oeuf.json: la branche sans œuf (n1, « Tu as quelque chose pour moi ? Non ? ») est dans le même dialogue que la remise. Preuve de plus: commande-apres.json, commande-pendant.json et nuit-du-train.json ont tous les trois `entendu.aubrune.marthe-oeuf.j0` ET `.j1`, pour une seule étape de remise. Le fait de remise existe bien: moteur.ts, l. 237, `remember(sim, deliveryKey(line.id, step.id), true, giver)`.

**D05** [important] 6.4, ligne 916 (« Il faut en fabriquer deux ») et condition de publication (ligne 918)

- Constat: Deux parties d'essai ne suffisent pas, et « une sauvegarde par étape » non plus. Les cas délicats de la table de reprise sont des combinaisons: un aveu fait et l'autre non, dans les deux sens; Marthe entendue par un seul ou par les deux; `version-firmin` ouverte avec une seule version entendue. Une sauvegarde par étape n'en montre qu'une forme.
- Preuve: Les fichiers de tests/donnees ne contiennent aucune partie arrêtée à `version-firmin`, `odette-sait`, `oeuf`, `confidence` ou aux aveux. Les trois qui ont les deux versions sont bien toutes au-delà, et tout y est entendu par le joueur 0. Le README du dossier 0.24.0 demande de ne pas les refaire avec le code actuel.
- Correction proposée: Lister les parties à fabriquer avec le code 0.24.0, une par ligne de la table de reprise: au moins huit pour l'acte 2, et l'autorail arrêté avant, entre et après chaque ajout. Prévoir ce travail dans la tranche 1.
- Contradicteur: confirmé. Texte, l. 916: « Il faut en fabriquer deux »; condition de publication: « une sauvegarde par étape de la version publiée (88) ». La table de reprise distingue pourtant des combinaisons: aveux dans les deux sens, Marthe entendue par un ou par deux, versions entendues par un ou par deux. J'ai relu toutes les parties de tests/donnees: aucune n'est arrêtée à `version-ambroise`, `version-firmin`, `odette-sait`, `oeuf`, `confidence` ou aux aveux. Les trois qui portent les deux versions (commande-pendant, commande-apres, nuit-du-train) ont déjà franchi `odette-sait`. Le README du dossier 0.24.0 interdit bien de les refaire avec le code actuel. Deux nuances: les deux versions y sont entendues par le joueur 0, mais Marthe l'est par les deux joueurs. Et la condition demande déjà « une par scène interrompue à chacun de ses temps », ce qui couvre l'autorail: le manque porte sur les combinaisons de l'acte 2. Le chiffre de huit est une estimation du relecteur.

**D06** [moyen] 3.10, ligne 577 face à la ligne 586; 6.4, ligne 863

- Constat: « Recule. » passe au début de `le-reglement-retrouve`. C'est un temps ajouté en tête, donc tous les numéros se décalent, en tranche 1. Or la règle dit « ne jamais décaler », la table des scènes changées ne cite pas cette scène, 6.3 non plus, et la ligne 586 la dit intacte.
- Preuve: La scène a 9 temps et commence par « Scie. Cloue. Cuisine. ». Elle n'a pas de déclencheur, l'étape `cuisine` la lance. La partie d'essai `commande-avant.json` est justement arrêtée dans cette scène, au temps 0.
- Correction proposée: Mettre « Recule. » dans la première réplique (« Recule. Scie. Cloue. Cuisine. »): même nombre de temps, rien à migrer. Corriger les lignes 586 et 6.3.
- Contradicteur: non contredit (constat moyen).

**D07** [moyen] 6.4, ligne 871 et format 4 (ligne 879): « le point d'insertion »

- Constat: Le texte parle d'un seul point d'insertion dans l'autorail. Il y en a au moins deux: l'échange des lettres coupe en deux une réplique livrée, puis les répliques de logique viennent après les deux regards. Un seul décalage ne suffit donc pas. Il manque aussi le sort d'une partie arrêtée sur la réplique coupée.
- Preuve: Temps 14 actuel: « Vos lettres d'embauche. ... Signature conforme. Tampon du jour. », en un seul bloc. Le texte 3.6 en fait deux, avec une attente au milieu. Les regards sont aux temps 15 et 16, et « Vous déposer, je pouvais » vient après eux.
- Correction proposée: Écrire la table ancien numéro vers nouveau numéro, les 25 temps, dans la partie 6.4. Le temps 14 reprend à la première moitié.
- Contradicteur: non contredit (constat moyen).

**D08** [moyen] 6.4, « Retour arrière » (ligne 883): « republier le jeu d'avant sous un numéro plus haut »

- Constat: Ce remède va contre la règle de Duo. Duo compare les numéros de version du jeu, pas les formats. Un ancien jeu republié plus haut passe pour plus récent: Duo laisse lancer la partie neuve, c'est le jeu qui la refuse et l'on revient au salon. Rien n'est perdu, mais le joueur voit un refus sans l'avertissement prévu.
- Preuve: ADR 0030, point 11: « un format de sauvegarde neuf vient toujours avec une version du jeu plus haute. Duo protège [...] en comparant les versions du jeu, pas les formats ». platform.ts: `compareVersions(slot.head.gameVersion, version) > 0`.
- Correction proposée: Décrire les gestes exacts des joueurs dans ce cas: reprendre d'abord la copie au salon, puis lancer. Ou prévoir un retour qui garde la lecture du format 4 et retire seulement le contenu.
- Contradicteur: non contredit (constat moyen).

**D09** [moyen] Tête du fichier (ligne 15), 3.1 (ligne 192) et 8.1 (ligne 973)

- Constat: Deux chiffres annoncés sont trop bas. Les trois étapes de décision demandent la réponse des deux joueurs et ne sont pas dans la liste. Or `version-firmin` et `version-ambroise` y sont, alors qu'elles ne demandent pas non plus d'être ensemble. À règle égale: 21 et non 18. Et les « dix questions à bonne réponse » oublient celle de la mèche: c'est onze, douze si la leçon de Léon compte ses deux heures.
- Preuve: 2.1 à 2.3 ajoutent `cahier-de-halte`, `ordre` et `la-garde`, en « le désaccord attend ». Ligne 485: « Un quart de tour. » (la bonne) / « Un demi-tour. » / « Un tour entier. ». Le compte de la ligne 192 (souper 2, minute 2, registre 2, Honorine, Ambroise, barrière, leçon) fait dix sans elle.
- Correction proposée: Dire ce que compte la liste (« demande les deux », ou « ensemble »), puis ajouter les trois décisions ou les dire à part, une bonne fois. Passer les questions à onze ou douze.
- Contradicteur: non contredit (constat moyen).

**D10** [moyen] 6.4, ligne 823 (le nom de `coupe` à retirer du plan)

- Constat: Le texte demande de retirer `coupe` de `plan.json`. C'est un fichier fabriqué, qu'on ne modifie pas à la main. Et ce n'est pas un trajet de quête, mais un repère du lieu. Il est aussi dans la carte. Le retirer sans raison enlèverait un vrai endroit du bourg.
- Preuve: donnees-src/lieux/aubrune/plan/dehors/reperes.json, ligne 62: « la coupe de Basile (bois) », type « activite », acte 3. Le même nom est un point de `carte.json` et est cité par tests/musique-soirees.test.ts.
- Correction proposée: Garder le repère: la coupe reste un lieu où l'on va. Changer seulement la démonstration (src/interface/demo/demo.ts, ligne 156). S'il faut le retirer, le faire dans reperes.json puis refabriquer le lieu.
- Contradicteur: non contredit (constat moyen).

## Angle: intrigue-jeu-a-deux-ton (note 7/10)

Net progrès. Les quatre faits faux de mon angle ont une vraie correction: Firmin tourne le dos à la voie, la dalle est de Cornu, 5 h 11 est dit, Jeanne admet qu'un des deux a menti. Le texte n'est pas encore à 8, pour cinq raisons.
(a) Le trajet écrit en 3.6 contredit une règle déjà posée à Combe et crée le « trou » de 9.3.
(b) L'énigme de la cave repose sur trois papiers que les joueurs n'ont jamais reçus.
(c) La déduction de l'acte 2 donne l'ordre avant Honorine, puis Odette contredit Jeanne.
(d) Firmin en pantoufles reste sur le quai, où on peut lui parler, au moment même qu'il nie.
(e) Le point 9.2 est périmé: Hautefonte a déjà répondu.

ÉPREUVES. Aucune des six ne se passe seul. Mais « ni par tâtonnement » ne tient bien que pour `toit`, `marthe-sonne` et `veillee`. La minute se devine à peu près trois fois sur quatre. La pose longue a une réponse aveugle, 12 secondes. `repas` dépend d'une durée qui n'est pas écrite.

ÉTAPES À DEUX. 18 est juste, trains compris (11 livrées, vérifiées dans les données et les scènes). Les trois décisions neuves n'ont pas à y entrer (cahier, l.95).

TON. Trois répliques qui le tiennent:
- Odette, « Vous êtes en retard, vous savez. » (l.218)
- Anatole, « Je note: "lanterne tardive". ... Non. Je ne note pas. » (l.421)
- Léon, « Je le savais, que c'était pas ça. C'était pour voir. » (l.524)
Trois qui le ratent:
- Odette, « On est tous très polis avec Ambroise, depuis. Il ne sait plus où se mettre. » (l.650, une honte publique)
- Mado, « Une flamme, ça se tient à deux. » (l.484, une morale, et Mado se moque justement de la littérature)
- Jeanne, « C'est un ordre qu'on lui a donné, et quelqu'un est resté sur le quai. » (l.250, elle récite la solution)

GAIN PAR TRANCHE.
- Tranche 1: une épreuve, une conversation de moins, 8 bûches de moins, contre six retouches du moteur et un format de sauvegarde sans retour simple. Le souper et la minute valent ce risque, l'ensemble non. Je retirerais l'échange des lettres et la logique du train, seule cause de la migration.
- Tranche 2: c'est le vrai gain (cinq épreuves, quatre décisions, la nuit).
- Tranche 3: elle allège les courses, mais c'est la plus risquée.

Un prototype papier du souper et de la minute peut partir après correction des constats sur la déduction et sur Firmin. Je n'ai rien joué ni exécuté.

Anciens constats vérifiés dans le texte: 20. Corrigés: B01, B03, B05, B07, B08, B09, B10, B24, B25, B26, B27, B28, B29. Restent en partie ou non corrigés:

- B02: en partie. Le compte passe à six (3.1) et `souper` en sort. `toit` a deux essais, `repas` un seul: vrai. Mais « 3 sur 16 » pour `odette-sait` (l.180) et « faible » pour `pose-longue` (l.181) sont trop flatteurs. Voir mes constats sur ces deux épreuves.
- B04: en partie. 3.11 récrit les avis et M6 cache la conversation de Marthe. Mais l'avis neuf d'`odette-sait` (« La pendule avançait, sur ordre ») donne l'ordre avant Honorine. Les objectifs ne sont pas écrits (« suivent »): celui livré dit encore « Odette sait tout: demande-lui. »
- B06: en partie. 8.1: liste nommée, 18 dont 3 trains, exacte. `repas` est tranché. Les passages cités sont justes. Il manque la l.94 du cahier: ⚑ veut dire « les deux au même endroit », avec « Plus tard ».
- B21: en partie. Les frênes sont traités (l.377 à 379) et la ligne 125 de carte-aubrune/plan.md est signalée. Mais le « trou » d'après le départ reste ouvert, et le trajet lui-même heurte une règle de Combe et du cahier 4.1 bis. Voir mon constat.
- B22: en partie. L.514: « le dos tourné à la voie, le nez sur sa montre ». L'accord avec « J'écrivais. Je ne regardais pas. » (firmin-registre.json) est bon. Mais on peut lui parler sur place cette nuit-là. Voir mon constat.
- B23: en partie. L.253: « Y en a un qui a menti. ... Mais pas pour lui. » Juste face à ambroise-minute.json. Mais Odette répond ensuite « ils ont raison, l'un comme l'autre », et 8.2 (l.987) garde « le duo trouve qu'ils ont raison tous les deux ».
- B30: en partie. La lueur est comptée comme un effet (6.3). Mais à `tard` (l.413), A lit « tu ne vois rien passer » juste après avoir lu « Elle sort de la tranchée » puis « Elle est sur toi » (l.407).

**D11** [important] 3.6 l.375 (« Le trajet ») et 9.3 l.1000

- Constat: Le trajet physique contredit une règle déjà écrite pour la ligne. Le même autorail est à 5 h 12 dans chaque halte, sans durée de trajet. Un train qui vient de l'ouest, traverse Aubrune et file à Combe ne peut pas y passer aussi à 5 h 12, encore moins après un arrêt de 33 minutes. Le « trou » de 9.3 n'existe que parce que 3.6 a écrit ce trajet. Le remède (repartir par l'est ces nuits-là) ferait passer un train réel par une grille et un éboulis, sans rien régler.
- Preuve: combe-veilleuse/09-ponts-et-questions.md, point 7: « Le même autorail est donc à 5 h 12 à chaque halte (« un train de conte: on ne demande pas comment ») ». Même fichier, 2.1 et 2.2: « l'autorail est à 5 h 12 partout, sans durée de trajet ». Cahier 4.1 bis: arrêt à Aubrune de 5 h 12 à 5 h 45, et passage à Combe à 5 h 12. evenements/autorail-de-5h12.json: « L'autorail vient de l'ouest, seul côté ouvert de la ligne ». La passe 2 de Combe fait aussi passer le train au quai à 5 h 12 chaque nuit.
- Correction proposée: Remplacer « Le trajet » par la règle de Combe: il est à 5 h 12 partout. Garder les indices du rail qui brille, sans dire où va le train. Garder l'arrivée et le départ par l'ouest livrés, y compris après `depart`. Supprimer la recommandation de 9.3. Il ne reste à corriger que la ligne 125 du plan.
- Contradicteur: confirmé. Texte 3.6, « Le trajet »: le train « traverse Aubrune et continue par le tunnel, vers Combe-Veilleuse ». Point 9.3 (l.1000): après le départ, « il n'irait plus jamais à Combe-Veilleuse ». Or combe-veilleuse/09-ponts-et-questions.md, l.27, dit: « Le même autorail est donc à 5 h 12 à chaque halte (« un train de conte: on ne demande pas comment ») ». Même fichier, l.49 et l.59: « à 5 h 12 partout, sans durée de trajet ». Le cahier va dans ce sens: l.143 et l.166 (arrêt à Aubrune de 5 h 12 à 5 h 45, passage à Combe la même nuit, « c'est le même autorail »). Le trou vient donc bien du trajet écrit en 3.6. La donnée livrée (autorail-de-5h12.json) dit « L'autorail vient de l'ouest, seul côté ouvert de la ligne », avec `comesFrom` et `leavesTo` à « start ». La ligne 125 du plan (« c'est de là que vient le 5 h 12 ») est bien à corriger. Nuance: 3.6 et 9.3 se présentent comme « à confirmer par les trois chapitres », ce n'est pas une décision ferme.

**D12** [important] 3.4 l.303 à 305 (`la-trappe`, les papiers de A)

- Constat: Les trois papiers de A n'existent pas. Aucune donnée livrée ne donne de papier glissé avec les graines, ni roulé dans un mètre, ni sorti de la caisse du quai. La passe 2 ter ne les fait donner nulle part non plus. Le joueur apprend à la cave qu'il a dans ses poches trois objets jamais vus. Le document s'appuie pourtant dessus: « A sait d'où vient chaque papier ».
- Preuve: Recherche dans donnees/ (dialogues, scènes, quêtes, lettres, commun). odette-graines.json ne donne que des graines et deux répliques. basile-outils.json: « Hache. Bêche. Prêtées. » « 10 h 04 » n'est dit que par Firmin, de vive voix, dans firmin-telegraphe.json. Dans le document, ces papiers n'apparaissent qu'en 3.4, 8.1 et A05.
- Correction proposée: Faire voir les écritures avant la cave: un mot avec les graines à l'acte 1, une étiquette sur la caisse du quai à l'acte 2, une cote de Basile. Compter ces ajouts, et prévoir les parties déjà passées. Plus simple: poser les trois écritures dans la cave (un bon, une cote sur une planche, une étiquette), visibles de A seul.
- Contradicteur: confirmé. Texte l.303 à 305: « Dans tes poches, trois papiers du bourg », puis l.308: « A sait d'où vient chaque papier ». Données lues: odette-graines.json ne donne que des graines (`give_item`) et des répliques, sans mot. basile-outils.json: « Hache. Bêche. Prêtées. », sans mètre ni papier. « 10 h 04 » est dit de vive voix par Firmin (firmin-telegraphe.json); la seule autre mention lisible est la lettre de la Compagnie (compagnie-la-halte-rouvre.json), pas une étiquette de caisse. Ma recherche dans donnees/ (dialogues, scènes, lettres, meubles) n'a trouvé aucun de ces papiers. Dans le texte, ils n'apparaissent que dans le résumé (l.27), le tableau (l.127), 3.4, 8.1 (l.958) et A05 (l.1015). Aucune étape antérieure ne les fait donner ni voir.

**D13** [important] 3.3 l.242 à 259 et 3.11 (`odette-sait`), face à 8.2 l.987

- Constat: La déduction vole la révélation d'Honorine, puis se fait contredire par Odette. La bonne réponse de A est déjà « Parce qu'on le lui a ordonné ». Honorine, deux étapes plus loin, annonce comme un secret ce que le duo a coché et ce que l'avis d'étape a affiché. Entre les deux, Odette dit que ni l'un ni l'autre n'a tort, alors que Jeanne vient de dire qu'un des deux a menti.
- Preuve: honorine-confidence.json: « la Compagnie a envoyé un ordre à Ambroise: avancer la pendule d'une minute. » Avis proposé: « La pendule avançait, sur ordre. » L.253: « Y en a un qui a menti. » odette-minute.json, gardé: « ils ont raison, l'un comme l'autre [...] Si l'un des deux avait tort, ce serait réglé ». 8.2 l.987: « le duo trouve qu'ils ont raison tous les deux; Honorine révèle l'ordre ». Les trois textes ne racontent pas la même découverte.
- Correction proposée: Faire trouver une chose de moins: la pendule avançait, et Ambroise n'y a pas touché pour nuire (« Il n'a pas choisi. »). Garder le mot « ordre » pour Honorine. Avis: « La pendule avançait. Quelqu'un a tout vu. » Accorder Odette avec une réplique d'entrée: « Il a menti, oui. Et il a raison quand même. » Récrire la ligne de 8.2.
- Contradicteur: confirmé. Texte 3.3, table de la déduction: réponse juste de A, « Parce qu'on le lui a ordonné. » ✓. Jeanne, à la troisième erreur: « C'est un ordre qu'on lui a donné ». Avis d'étape proposé en 3.11 pour `odette-sait`: « La pendule avançait, sur ordre. » honorine-confidence.json, n2, l'annonce ensuite comme neuf: « la Compagnie a envoyé un ordre à Ambroise: avancer la pendule d'une minute. » Jeanne dit « Y en a un qui a menti », puis Odette, gardée mot pour mot: « ils ont raison, l'un comme l'autre [...] Si l'un des deux avait tort, ce serait réglé depuis longtemps ». 8.2 (l.987) fait trouver « qu'ils ont raison tous les deux » et laisse l'ordre à Honorine: c'est un autre partage. Nuance: Honorine garde du neuf (la Compagnie, Émile semé, parti à pied), et passer par Odette est facultatif. Le mot « vole » est donc un peu fort, mais la contradiction est réelle.

**D14** [important] 3.9 l.514 et 516 (première nuit), 3.8 (`firmin-matin`), tranche 1

- Constat: Firmin est un habitant à qui l'on peut parler. Un duo qui veille peut donc l'aborder en pantoufles sur le quai. La sonnerie finie, l'étape `reponse` s'ouvre aussitôt et son dialogue du matin devient jouable sur place. Il dirait alors, debout sur le quai à 5 h 13: « Moi, sur le quai ? À 5 h 12, je dors. » L'effet tombe et le mensonge devient absurde. De plus, la caméra de la scène montre le passage à niveau aux deux joueurs, pas le quai que B est censé regarder.
- Preuve: le-train-de-5h12.json: `premiere-nuit` se finit par `scene_seen`, `reponse` suit sans `after`. firmin-matin.json: seule condition, `aubrune.acte1.reponse` = « ouvert », sans heure. la-sonnerie-de-5h12.json: `camera` sur `pn-s` pendant 4 s. Dans schemas/scene.ts, ce temps n'a pas de destinataire. Le plan met `pn_s` à x 182,5 et le quai à x 204.
- Correction proposée: Borner `firmin-matin` à partir de 7 h (l'heure où il dit être pâle). Pendant la nuit, donner à Firmin une réponse unique et muette: il range sa montre et rentre. Cadrer un point qui prend à la fois la barrière et le quai, ou régler une vue plus large, et regarder l'image. Ajouter le cas au tableau de reprise.
- Contradicteur: confirmé. Texte l.514 et 516: Firmin est sur le quai par une « ligne d'emploi du temps bornée par l'étape ouverte, de 5 h à 5 h 45 ». Rien n'est écrit pour qui lui parle à ce moment. Quête livrée: `premiere-nuit` finit par `scene_seen` de la-sonnerie-de-5h12, et `reponse` suit sans `after`, en posant `aubrune.acte1.reponse` = « ouvert ». firmin-matin.json n'a que cette condition, sans heure, et `startTalk` (conversation.ts, l.741) n'en contrôle pas non plus. La réplique neuve, l.481, serait donc jouable sur place: « Moi, sur le quai ? À 5 h 12, je dors. » Caméra: la scène vise `pn-s` pendant 4 s, sans destinataire (schemas/scene.ts, l.114: « chaque machine s'y tourne »). La carte met `pn-s` à x 182,5 et `quai` à x 204, soit 21,5 m, pour une vue de 14 m par défaut (rendu/reglages.ts, l.97). Firmin serait hors cadre. Nuance: le premier point ne touche qu'un duo qui veille dehors; celui de la caméra touche tout le monde. Je l'ai lu dans le code, pas joué.

**D15** [important] 9.2 l.999, annexe A07 l.1017

- Constat: Une des décisions présentées comme ouvertes est déjà réglée. Le texte affirme que Hautefonte ne parle pas de l'ordre d'avancer la pendule, en citant une version dépassée. Le client serait interrogé sur un problème qui n'existe plus.
- Preuve: 9.2 cite le commit 1d1b814b80d6 (12 h 52). La passe 2 ter de Hautefonte (b4d0f9e29, 13 h 27) précède celle d'Aubrune (a4b097679, 13 h 38). hautefonte/13-passe-2-histoire.md, 4.5, l.447 à 450, Corbière: « J'ai signé très vite, pour qu'on ne puisse pas la lire. [...] C'est de moi aussi. », « Une minute. J'ai cherché ce que je pouvais trouver de plus petit. » Et l.859: la réponse à « Un ordre de qui ? » est donnée là.
- Correction proposée: Remplacer 9.2 par une ligne: réponse donnée à Hautefonte, étape 31, par Corbière. Corriger A07. Citer dans les sources la version ter de Hautefonte.
- Contradicteur: confirmé. Texte l.999: la passe 2 bis de Hautefonte (commit 1d1b814b80d6) « ne parle nulle part de l'ordre d'avancer la pendule ». A07 (l.1017): « La réponse manque encore à Hautefonte ». Or hautefonte/13-passe-2-histoire.md, l.447 à 450, donne la réponse. Un joueur: « Il y avait un ordre. La signature ne se lit pas. » Corbière: « J'ai signé très vite, pour qu'on ne puisse pas la lire. [...] C'est de moi aussi. », puis « Une minute. J'ai cherché ce que je pouvais trouver de plus petit. » L.859: la réponse « n'est donnée qu'ici, à l'étape 31 ». Ces lignes sont déjà dans le commit b4d0f9e29 (13 h 27), avant celui d'Aubrune a4b097679 (13 h 38). Le texte cite bien une version dépassée.

**D16** [important] 4.1 l.634 et 4.2 l.650 (la feuille au tableau)

- Constat: L'option « au tableau » met un homme au pilori. Ambroise confie sa faute à Firmin, en privé. Les joueurs la font punaiser devant tout le bourg, sans qu'on demande son avis à l'intéressé, et le rappel montre sa gêne comme une plaisanterie. C'est la seule trace un peu cruelle du texte. Elle contredit « aucune option n'est mauvaise »: l'autre choix est clairement plus gentil.
- Preuve: ambroise-aveu.json: « On ne jette pas une faute: on la range. » et « Moi, devant lui, je ne retrouve que des mots de quatre lettres. » Proposé, Odette: « On est tous très polis avec Ambroise, depuis. Il ne sait plus où se mettre. » Aucune réplique d'Ambroise n'est prévue pour ce choix.
- Correction proposée: Faire dire à Firmin qu'Ambroise est d'accord dans les deux cas (« Il a dit: où ils voudront. »). Changer le rappel pour qu'il le soulage: AMBROISE: « Tout le bourg l'a lue. Solange m'a apporté un savon. Personne ne m'a demandé l'heure. » La faute au tableau devient celle de la Compagnie, pas la sienne.
- Contradicteur: confirmé. Texte l.650, Odette: « On est tous très polis avec Ambroise, depuis. Il ne sait plus où se mettre. » L.634: « Au tableau, tout le bourg la lira. » Je n'ai trouvé aucune réplique où Ambroise donne son accord, ni aucune réaction de lui pour ce choix; il n'en a une que pour l'autre (l.652: « Je préfère la voir que la savoir »). ambroise-aveu.json: « On ne jette pas une faute: on la range. » Cela contredit la phrase de 4.1 « aucune option n'est mauvaise ». Nuances: « pilori » est trop fort et la gravité tient plutôt du moyen. La feuille montre un ordre tamponné de la Compagnie, ce qui excuse en partie Ambroise, et Rosalie dédramatise (l.651: « Une minute ? Pour ça ? »). Il remet aussi la feuille lui-même, mais pour Firmin, pas pour le bourg. Le manque (son accord, un rappel qui le soulage) est réel.

**D17** [moyen] 3.1 l.180 et 181 (chances au hasard), 3.3, 3.5 l.355 et 360

- Constat: Deux des six épreuves cèdent mieux au hasard qu'annoncé. Pour la minute, la réponse de B est évidente: tout le chapitre dit qu'Émile a manqué son train. Il reste quatre réponses chez A et trois essais, soit environ trois chances sur quatre. Pour la photo, Lucie souffle le bon nombre: A qui compte douze secondes vise le milieu de l'intervalle tiré, sans écouter B.
- Preuve: L.180: « 3 sur 16 ». Options de B: « Rien du tout. », « Le train est arrivé trop tôt. », « Firmin a perdu sa place. » (il est toujours chef de halte), « Quelqu'un a raté le train. » L.355: « Douze secondes, c'est dans les livres. » L.360: « 9 à 15 s en tout ». La largeur du bon moment n'est écrite nulle part, ni ici, ni pour `repas`, ni pour `toit`.
- Correction proposée: Deux essais pour la minute, et des leurres crédibles pour B (« Le signal est resté fermé. », « Émile est parti une minute trop tôt. »). Pour la photo, tirer de 7 à 18 secondes, avec le milieu évité. Écrire pour chaque signal la durée du bon moment en secondes, puis recalculer la colonne.
- Contradicteur: non contredit (constat moyen).

**D18** [moyen] 3.10 l.571 à 573 et 596, 2.2 l.108 à 110 (tranche 3), 3.9 l.528

- Constat: Le registre n'est pas encore complet. Des répliques « déplacées » perdent leur question ou leur sens, et une raison de quête disparaît sans être dite. (1) Les options des joueurs chez Odette, Ambroise et Marthe n'ont pas de place dans une scène, et rien ne le signale. (2) En tranche 3, Marthe parle d'« un papier signé » que plus personne ne lui porte. (3) Sans `commande-riviere`, la leçon de pêche n'a plus de but. (4) « Vos lettres d'embauche. ... Signature conforme. » est coupée en deux sans ligne au registre.
- Preuve: odette-saindoux.json: « De la graisse ? Pour la barrière ? » répond à une demande que personne ne fait plus. Options « C'est pour le règlement. » et « Tu le sauras la première. ». marthe-heure.json: « Quatre minutes ? Depuis 1962 ? » répond à une nouvelle que B n'a pas encore. la-minute-d-ecart.json, `lecon`: « La commande veut du poisson. », étape dite « gardée » alors que les goujons partent. `gue` et `marthe-sonne` ont aussi des objectifs périmés, absents de 3.11.
- Correction proposée: Ajouter une colonne « répliques des joueurs perdues ». Écrire les entrées en scène d'Odette et de Marthe. Donner une autre raison à `lecon` (la perche, un souper) et l'inscrire en 3.11. Ajouter les étapes de tranche 3 à ce tableau, objectifs compris.
- Contradicteur: non contredit (constat moyen).

**D19** [moyen] 8.1 l.936 à 948, face au cahier l.94

- Constat: Le compte de 18 est bon, mais la définition de l'étape à deux reste fausse. Le cahier dit qu'une étape ⚑ réunit les deux au même endroit et offre « Plus tard ». Or `version-firmin`, `version-ambroise` et `confidence` séparent les joueurs, exprès. Cette ligne n'est pas citée parmi les passages à changer. Le test de CA-31 s'appuierait sur une définition que la liste contredit.
- Preuve: Cahier l.94: « Une étape d'histoire peut être marquée ⚑: les deux au même endroit. Chacune offre « Plus tard », sans coût, et reste ouverte. » L.95: toute étape qui demande les deux est ⚑ « sans exception ». 3.8: « le duo se sépare pour de bon ». « Plus tard » n'est cité pour aucune étape neuve.
- Correction proposée: Citer la l.94 et proposer: « les deux au même endroit, ou chacun à son poste ». Dire pour les sept étapes ajoutées comment on remet à plus tard. Écrire aussi que les trois décisions neuves restent hors liste, par la l.95.
- Contradicteur: non contredit (constat moyen).

**D20** [moyen] 6.4 l.871 et 879, 7 (tranche 1)

- Constat: Le plus gros risque de la tranche 1 vient de son plus petit morceau. Le changement de format sert surtout à décaler une réplique dans la scène de l'autorail, pour l'échange des lettres et trois phrases de logique. En échange, la partie du client ne se rouvre plus avec le jeu d'avant. Et ce morceau se joue à la fin de l'acte 3, loin de ce que la séance d'essai doit juger. La phrase de Jeanne sur les frênes a un autre défaut: rien ne l'empêche d'être dite après leur coupe.
- Preuve: L.879: « `MIGRATIONS[3]` fait une seule chose: décaler le numéro de `l-autorail-creme` interrompue [...] Tout le reste s'accorde sans migration. » « Une partie écrite au format 4 ne se rouvre plus avec le jeu d'avant ». La partie 7 admet que « le souper et la minute seuls suffisent à juger l'idée ». jeanne-wagon.json: seule condition `aubrune.acte2.wagon-vu`, sans fin, alors que la réplique dit « Ils sont couchés dessus ».
- Correction proposée: Tranche 1 réduite: souper, minute, Honorine, aveux, billet, première nuit, bûches, narrateur. Passer l'échange des lettres et la logique du train en tranche 2, où la scène est de toute façon récrite. Vérifier alors si le format peut rester le même, pour garder un retour arrière simple. Lier la phrase des frênes à `degager` non franchie.
- Contradicteur: non contredit (constat moyen).
