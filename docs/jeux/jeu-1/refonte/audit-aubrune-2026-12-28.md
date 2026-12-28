# Audit d'Aubrune, 28 décembre 2026

Version auditée: La Petite Ligne 0.24.0. Douze dimensions examinées; chaque constat a été repris par un contrôleur. Ce rapport ne rassemble que leurs résultats: aucun test n'a été relancé pour l'écrire. Sauf mention contraire, les chemins sont relatifs à `games/la-petite-ligne-2/`; ceux qui commencent par `apps/`, `packages/` ou `docs/`, et `CREDITS.md`, partent de la racine du dépôt. Les chemins en `/tmp/` sont des sorties de travail, non versionnées.

## 1. En bref

| Gravité | Constats confirmés |
|---|---|
| Bloquant | 0 |
| Important | 43 |
| Mineur | 33 |
| **Total après fusion** | **76** |

- **Bloquants: aucun.** Le contrôle n'a retenu ni impasse définitive ni constat classé bloquant. Les plus lourds de conséquence, sans être bloquants, touchent la partie enregistrée: C14 (201e meuble posé, très peu probable), C16, C17 et C18.
- 82 constats confirmés au départ, 76 après fusion de six doublons (C02, C09, C11, C12, C26, C56). Aucun constat sans verdict, 11 réfutés.
- À traiter en premier selon le contrôle, parmi les constats d'économie: C09 (l'arrosoir introuvable), à livrer avec C39.
- À corriger avant de publier Duo 0.5: C65 (menu pendant les quilles), aujourd'hui hors d'atteinte du joueur, qui deviendra important; et la partie « menu du jeu » de C25.

| Dimension | Importants | Mineurs |
|---|---|---|
| quêtes | 6 | 3 |
| textes | 2 | 5 |
| économie | 2 | 3 |
| réseau | 4 | 2 |
| sauvegarde | 5 | 0 |
| simulation, vie quotidienne | 3 | 5 |
| simulation, monde | 2 | 3 |
| interface | 2 | 2 |
| rendu | 1 | 5 |
| audio | 2 | 4 |
| monde | 8 | 1 |
| plaisir de jeu | 6 | 0 |

Un constat fusionné est compté une fois, dans la dimension de la fiche gardée comme principale.

## 2. Constats confirmés

Triés par gravité, puis par dimension. La remarque du contrôleur prime sur la preuve quand les deux diffèrent.

### Importants (43)

#### Quêtes

##### C01. Fêtes: fermer la conversation juste après le vote à deux bloque la suite pour un an

- **Effet pour le joueur**: Le duo a voté d'accord, mais le carnet demande toujours de décider et l'habitant n'en parle plus. L'étape finale de la fête et ses récompenses (recette, plan de lanterne, 10 euros, tourte, amitié) ne viennent pas cette année. Il faut attendre la fête suivante, 56 jours de jeu plus tard.
- **Preuve**: Dans les quatre suites de fête, l'étape du vote (la-fete-des-barrieres-fleuries.json:81 « passage », et de même « pour-qui », « louche », « devise ») exige la décision prise ET le nœud « fin » du dialogue affiché. Or ce dialogue n'est proposé que si la décision n'est PAS prise (« not decision_is agreed » dans le when de honorine-premier-passage, marthe-pour-qui, honorine-louche, firmin-devise). Entre le choix et « fin » il y a une réplique (dit-*). Simulation avec le vrai moteur, sur les quatre fêtes: le second joueur vote, puis touche Retour (talk_close) sur dit-enfants, dit-reviennent, dit-moulin, dit-de-la-place. Résultat: décision prise = true, étapes passées = [ouverture] seulement, et huit conversations suivantes des deux joueurs ne rejouent jamais le dialogue. Sorties T2 de /tmp/claude-0/s/262238632332/scratchpad/audit/quetes/out.txt.
- **Fichiers à corriger**: `donnees/lieux/aubrune/quetes/la-fete-des-barrieres-fleuries.json`, `donnees/lieux/aubrune/quetes/la-nuit-des-lumignons.json`, `donnees/lieux/aubrune/quetes/le-concours-de-la-soupe.json`, `donnees/lieux/aubrune/quetes/la-veillee-d-hiver.json`
- **Correction proposée**: Retirer la condition « talked ... fin » de ces quatre étapes: la décision prise suffit. Ajouter au validateur le refus d'une étape qui attend un nœud de dialogue que sa propre décision rend injouable, et un test qui ferme la conversation après le vote.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: Reproduit sur les quatre fêtes (T2 relancé, et mon essai C1): après le vote du second joueur, Retour sur la réplique dit-* laisse l'étape ouverte, alors que « not decision_is agreed » rend le dialogue injouable. Ma simulation va plus loin: la scène de clôture se joue quand même, mais l'étape « levee » et ses récompenses ne passent pas. L'an 2, la décision se rouvre et la suite se termine normalement. Le blocage dure donc 56 jours de jeu sur une suite secondaire, sans partie perdue ni impasse définitive: important plutôt que bloquant.

##### C02. Une scène à deux en attente d'un lieu bloque toutes les autres scènes, y compris le train de 5 h 12 et le départ

- **Fusion**: trouvé aussi par la dimension simulation, monde.
- **Effet pour le joueur**: Le carnet dit « à deux sur le parvis, de 22 h à 1 h »; les joueurs y sont à la bonne heure et rien ne se déclenche, parce qu'une autre suite attend ailleurs. Aucun texte du carnet ne fait le lien. Les rendez-vous à heure fixe (5 h 12, guets de nuit, fêtes) sont manqués. Les joueurs veillent jusqu'à 5 h 12 à la barrière comme l'objectif le demande, et rien ne se passe, sans explication. Nuit perdue, à refaire chaque nuit tant qu'ils n'ont pas l'idée d'aller finir l'étape d'une suite secondaire. Le départ d'Aubrune (en-voiture) est bloqué de la même façon.
- **Preuve (quêtes)**: src/simulation/scenes/lecteur.ts: le temps « await » n'a aucun délai ni abandon, et stepScenes ne regarde les déclencheurs que si aucune scène n'est en cours. Plusieurs scènes démarrent dès que les joueurs sont à moins de 6 m l'un de l'autre, où qu'ils soient, puis attendent un lieu lointain: la-draisine (remise), la-cachette-d-emile (fond du tunnel), les-leviers (poste), la-robe-dans-le-clocher. Simulation T5: la-sixieme-lettre finie auprès de Lucie, la-draisine démarre aussitôt; le duo va au parvis à 22 h 10 pour le guet de la Fêlée, 60 s sur place, rien ne se passe (scène en cours: la-draisine, temps 0; étape guet non passée). Simulation U6: la-cachette-d-emile ouverte, le duo sur la place à midi pour le concours de soupe, 60 s, rien.
- **Preuve (simulation, monde)**: src/simulation/scenes/lecteur.ts: `stepScenes` n'appelle `checkTriggers` que si aucune scène n'est en cours, et il n'y a qu'une place (`story.scene`). Or plusieurs scènes lancées par `play_scene` à l'ouverture d'une étape commencent par une attente de lieu sans limite de temps: la-draisine (point n2), la-robe-dans-le-clocher (clocher-vue), la-cachette-d-emile (tu3), les-leviers; la-repetition, la-trappe, le-toit et le-sac-postal font de même au 2e ou 3e temps. Elles démarrent dès que les deux joueurs sont ensemble, n'importe où. Essai t6.test.ts (jour 3, fait aubrune.acte3.veillee ouvert, les deux joueurs à pn-s dès 5:08): sans autre scène, « l-autorail-creme » part à 05:12. Avec la-draisine en attente, à 06:44 elle n'est toujours pas partie, et la scène en cours reste « la-draisine, temps 0 ». Le cas est atteignable: la suite secondaire « les-lettres-en-retard » (la-draisine) s'ouvre dès l'étape « registre » de l'acte 3, et « la-robe-et-la-cloche » dès « marthe-sonne », donc en même temps que l'histoire principale. Même chemin de code pour le-train-des-cinq, la-pose-longue, en-voiture et les scènes de fête.
- **Fichiers à corriger**: `src/simulation/scenes/lecteur.ts`, `donnees/lieux/aubrune/scenes/la-draisine.json`, `donnees/lieux/aubrune/scenes/la-cachette-d-emile.json`, `donnees/lieux/aubrune/scenes/les-leviers.json`, `donnees/lieux/aubrune/scenes/la-robe-dans-le-clocher.json`, `donnees/lieux/aubrune/scenes/la-repetition.json`
- **Correction proposée**: Voie conseillée ici, car elle ne touche pas aux fichiers de quêtes: une scène arrêtée sur une attente de lieu cède sa place à une autre prête, et retourne en file avec son temps en cours. Autre voie proposée: remplacer le « play_scene » à l'ouverture de l'étape par un déclencheur « reach » à deux, sur place. Test: une scène en attente de lieu n'empêche pas l-autorail-creme de partir à 5 h 12.
- **Taille**: vrai morceau. **Lot**: A
- **Remarque du contrôleur (quêtes)**: Lu dans lecteur.ts: « await » n'a ni délai ni abandon, et stepScenes ne lit les déclencheurs que si aucune scène n'est en cours. T5 et U6 relancés: le guet de 22 h et le concours de midi ne démarrent pas. Les quatre scènes citées commencent bien par un « await » lointain et n'ont pas de déclencheur propre. Nuance: la fiche de consigne de la scène en attente (sceneCardModel, « Va à la remise... ») reste à l'écran, donc le joueur sait quoi finir. Rien ne lui dit toutefois que cette attente empêche le rendez-vous, qui est manqué et à reprendre plus tard.
- **Remarque du contrôleur (simulation, monde)**: Reproduit en appliquant les vrais effets onStart de l'étape « remise » (les-lettres-en-retard), les deux joueurs à pn-s à partir de 5:00. Sans la suite, l-autorail-creme part à 05:12. Avec elle, elle n'est toujours pas partie à 05:28 et la scène en cours reste la-draisine. Le code le confirme: une seule place (story.scene), et checkTriggers n'est lu que si elle est vide. Aucune limite de temps sur await. L'ordre est atteignable: la suite requiert seulement l'étape « registre » de l'acte 3. Pas bloquant: aller finir l'étape de la remise libère la place. À nuancer: la consigne de la draisine fait partie de la scène en cours, donc le jeu n'est pas totalement muet, mais rien ne relie cette consigne au train manqué.

##### C03. Tant que le pot-au-feu n'est pas livré, Colette ne parle plus d'aucune autre quête

- **Effet pour le joueur**: Le carnet envoie voir Colette pour l'appât de la Baronne ou pour sa lettre; elle répète la réplique du pot-au-feu. Deux suites secondaires sont arrêtées sans explication tant que le chantier de la cuisine n'est pas payé, ce qui peut prendre plusieurs jours de jeu.
- **Preuve**: dialogues/colette-repas.json: priorité 60, rejouable, condition unique « aubrune.acte3.repas = ouvert ». colette-recette (Les lettres en retard), colette-baronne et colette-epilogue (La Baronne) sont à 55. pickDialogue ne garde que la plus haute priorité. L'étape repas (ceux-qui-partent.json:780) demande d'abord la cuisine à 150 euros, 4 planches et 4 pierres. Simulation T1, avec les étapes repas, baronne/appat et lettres/colette ouvertes ensemble: six conversations de suite, une fois colette-legumes-du-repas puis cinq fois colette-repas; appat et colette restent ouvertes.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/colette-repas.json`
- **Correction proposée**: Passer la réplique d'attente de colette-repas sous 55 (à 52, comme les autres étapes d'attente) et ne garder 60 que lorsque le pot-au-feu est dans le sac et la cuisine faite, plus une première écoute à 60 pour la recette. Contrôle à ajouter: une réplique rejouable d'étape à remettre ne doit pas masquer une étape « talked » d'une autre suite.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Vérifié: colette-repas est à 60, rejouable, avec pour seule condition l'étape repas ouverte. colette-recette, colette-baronne et colette-epilogue sont à 55, et pickDialogue ne garde que la plus haute priorité. T1 relancé: cinq fois colette-repas de suite, appat et colette toujours ouvertes. Les suites peuvent se chevaucher (La Baronne s'ouvre à la fin de l'acte 2, les lettres au registre de l'acte 3). Cela contredit economie-aubrune.md ligne 213, qui affirme que les suites secondaires indépendantes du repas restent ouvertes.

##### C04. Le premier train et le train du concert n'existent pas à l'image

- **Effet pour le joueur**: Au sommet de l'acte 2, la caméra cadre le quai et le texte annonce « Le train de Rosalie entre en gare d'Aubrune et, pour la première fois en trente ans, il s'arrête »: la voie est vide. Même vide pour l'arrivée des cinq habitants (hors samedi) et pour la fanfare qui joue « face à la locomotive ».
- **Preuve**: Une rame n'est affichée que par un événement du calendrier portant « train » (src/simulation/monde/trains.ts, src/rendu/lieu/trains.ts). Le seul événement qui amène le train de Rosalie est train-du-samedi.json (le samedi, et seulement après aubrune.acte2.fini). Les scènes la-pendule-repart et le-concert-du-quai écrivent « aubrune.train.en-gare », que ni le rendu ni la carte ne lisent. Simulation U1 (out3.txt), scène jouée de bout en bout: la-pendule-repart mercredi et samedi: rames vues []; le-concert-du-quai mercredi et samedi à 15 h: []; le-train-des-cinq mercredi: []. Témoin: l-autorail-creme voit bien « autorail-de-la-veillee:stopped », car cet autorail a reçu son propre événement.
- **Fichiers à corriger**: `donnees/lieux/aubrune/evenements/`, `donnees/lieux/aubrune/scenes/la-pendule-repart.json`, `donnees/lieux/aubrune/scenes/le-train-des-cinq.json`, `donnees/lieux/aubrune/scenes/le-concert-du-quai.json`
- **Correction proposée**: Donner à ces trois scènes leur rame, comme pour l'autorail: des événements conditionnés à l'étape ouverte, ou mieux une arrivée de rame déclenchée par la scène, puisque leur heure est libre (8 h à 13 h, ou 8 h à 19 h).
- **Taille**: vrai morceau. **Lot**: A
- **Remarque du contrôleur**: Le rendu (src/rendu/lieu/trains.ts) ne pose que les rames données par trainEvents et trainPoses, donc par un événement du calendrier. Le fait « aubrune.train.en-gare » n'est lu que par Rosalie, un de ses dialogues et une photo. U1 relancé: aucune rame pour la-pendule-repart (mercredi et samedi), pour le-concert-du-quai à 15 h, ni pour le-train-des-cinq hors samedi. L'autorail témoin est bien vu. Le texte annonce pourtant l'entrée en gare pendant que la caméra cadre le quai. Seule exception: le samedi vers 10 h, la rame du samedi peut couvrir le-train-des-cinq.

##### C05. Le final de 5 h 12 peut se jouer après le départ de l'autorail, devant une voie vide (titre corrigé d'après le contrôle)

- **Effet pour le joueur**: D'après le contrôle: si les deux joueurs sortent de la maison dans les 24 secondes environ qui suivent le réveil de 6 h, ou sont présents vers 5 h 52, le moment le plus attendu du chapitre se lance sans aucune rame, et le texte décrit un autorail qui n'est pas là. La scène ne se rejoue pas.
- **Preuve**: (essais d'origine faussés, voir la remarque) scenes/l-autorail-creme.json: heure 312 avec 60 minutes de tolérance (triggerLateMinutes, src/simulation/quetes/reglages.ts) et les deux joueurs à moins de 25 m de pn-s (ligne 22). La maison du garde (hd) est à 13,5 m de pn-s. evenements/autorail-de-la-veillee.json: la rame repart à 5 h 45 (hours to 345). Simulation T6 et U5: étape veillee ouverte, les deux joueurs à la maison (hd), saut de nuit. À 6 h 00 la scène l-autorail-creme démarre, rames présentes: []. Le défaut était déjà relevé dans robot-histoire.md section 5 (« scène jouée au réveil, au lit »); pose-longue a été corrigée (rayon 8), veillee non.
- **Fichiers à corriger**: `donnees/lieux/aubrune/scenes/l-autorail-creme.json`, `donnees/lieux/aubrune/evenements/autorail-de-la-veillee.json`
- **Correction proposée**: Exiger la présence sur place dès le déclencheur (les deux à 8 m de pn-s, comme la-pose-longue) et borner l'heure par un time_is de 312 à 340, pour que la scène n'existe que tant que la rame est à quai; sinon elle attend la nuit suivante. À accorder avec le constat sur les trois veilles de 5 h 12 (réveil à 5 h).
- **Taille**: petite tâche. **Lot**: A
- **Remarque du contrôleur**: Le défaut existe, mais la preuve et le titre sont à corriger. T6 et U5 sont faussés: l'étape est ouverte avant dayAt, qui passe par 6 h 10 avec les joueurs à 21 m de pn-s, donc la scène part avant le coucher. Le vrai lit est à (23; 214), loin des 25 m exigés. Mon essai propre: rien ne démarre au lit. En revanche, si les deux sortent de la maison avant 6 h 12 (environ 24 s après le réveil), la scène démarre à la porte à 6 h 06, sans aucune rame. Même chose pour un duo présent vers 5 h 52: scène lancée, voie vide. La scène est unique (« once »), donc le final est gâché pour de bon. La correction proposée (rayon 8 et heure bornée) reste juste.

##### C06. « Va dormir »: l'étape passe sans nuit, sur la sieste d'un seul ou dès le petit matin

- **Effet pour le joueur**: « Les deux marmites mijotent dehors toute la nuit » puis, dans la même minute, « Au matin, Odette hurle sous sa tonnelle ». De même « le train est annoncé pour demain » arrive le jour même, et le concert « pour demain » s'ouvre à 10 h. Le récit se contredit et l'autre joueur n'a rien fait.
- **Preuve**: Trois étapes ont pour seule condition « sommeil >= 95 », vraie dès qu'UN des deux l'atteint: ceux-qui-partent/nuit-du-train, la-guerre-de-la-soupe/nuit (ligne 160), la-fanfare-de-la-halte/nuit (ligne 220). Simulation T3: truite remise à Colette à 7 h 05 avec 98 et 97 de sommeil: truite ET nuit franchies à 7 h 06, le même jour. Simulation U2: à 9 h 00, un seul joueur couché, sommeil de 80 à 95 en 151 s: les trois étapes passent à 10 h 13, jour inchangé, l'autre joueur à 76.
- **Fichiers à corriger**: `donnees/lieux/aubrune/quetes/ceux-qui-partent.json`, `donnees/lieux/aubrune/quetes/la-guerre-de-la-soupe.json`, `donnees/lieux/aubrune/quetes/la-fanfare-de-la-halte.json`
- **Correction proposée**: Remplacer la jauge par un changement de jour: days_since sur le fait « ouvert » de l'étape, atLeast 1 (condition déjà utilisée par colette-truite-patience).
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Les trois étapes ont pour seule condition « sleep >= 95 », avec together à false, et stepActor l'accepte dès qu'un joueur la remplit. T3 relancé: truite et nuit franchies à 7 h 06, le même jour. La sieste d'un seul (U2) découle du même code, non relancée. Le studio a déjà classé ce comportement en défaut majeur (D7, recette-jalon-1.md) et l'a corrigé dans le prologue, et robot-histoire.md relève le même cas à l'acte 2. Aucune exception écrite pour ces trois étapes. Rien ne se bloque, mais le récit se contredit nettement.

#### Textes

##### C07. Les répliques du quotidien nient l'histoire déjà jouée (trains, brouille, fantôme, brioche)

- **Effet pour le joueur**: Après les grands moments (le train revient, les vieux se réconcilient, le mystère est résolu), les habitants font comme si rien n'avait eu lieu, à tour de rôle et indéfiniment. L'impression d'un bourg qui change est cassée.
- **Preuve**: Les dialogues *-quotidien ont « when: [] » et tournent selon le seul compteur aubrune.tour.<habitant>. firmin-quotidien.json:107, 126 et 305 (« Le train de 8 h 40 ne passera pas », « deux trains qui ne viennent pas ») restent dits après la réouverture du samedi. ambroise-quotidien.json:145 (« Si tu vois Firmin, ne lui dis pas bonjour ») et :277 (« Toutes. Sauf une ») restent après la poignée de main et la pendule repartie. berthe-quotidien.json:87 (« De la farine disparaît ») reste après le fantôme résolu. barnabe-quotidien.json:87 (« Je ne sais pas de quoi tu parles ») reste après l'aveu, alors que barnabe-souvenir-brioche dit « Je peux le dire, maintenant ». jeanne-quotidien.json:305 (« les trains qui ne passent pas »). mado-secret-fers.json:23 (« Mon Barnabé bûcheronne dans le haut pays ») n'est conditionné qu'à acte1.fini et au lien 200, donc peut tomber après son arrivée.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/firmin-quotidien.json`, `donnees/lieux/aubrune/dialogues/ambroise-quotidien.json`, `donnees/lieux/aubrune/dialogues/berthe-quotidien.json`, `donnees/lieux/aubrune/dialogues/barnabe-quotidien.json`, `donnees/lieux/aubrune/dialogues/jeanne-quotidien.json`, `donnees/lieux/aubrune/dialogues/mado-secret-fers.json`
- **Correction proposée**: Ajouter à ces nœuds une branche « remembered » (acte2.fini, réconciliation, fantôme résolu), avec une réplique d'après, sur le modèle déjà en place (jeanne x-ecole, rosalie samedi, leon gue). Pour mado-secret-fers, ajouter une condition « Barnabé pas encore arrivé » ou une variante. Vérifier aussi leon-quotidien.json:68 (« Je sais lire l'heure ») à conditionner à la leçon apprise.
- **Taille**: vrai morceau. **Lot**: G
- **Remarque du contrôleur**: Vérifié: les fiches *-quotidien citées ont when vide, once nul et priorité 0, et tournent sur le seul compteur aubrune.tour.<habitant>; aucune autre fiche répétable de basse priorité ne les remplace après l'histoire chez Firmin, Ambroise, Berthe ou Barnabé. Cas francs: Ambroise:145 et :277 après la poignée de main et la pendule repartie (scène la-pendule-repart); Berthe:87 après le fantôme démasqué chez elle; Barnabé:87 après barnabe-souvenir-brioche; mado-secret-fers:23, sans condition sur l'arrivée de Barnabé (le-train-des-cinq). Cas faibles, à ne pas compter comme faux: Firmin « 8 h 40 » et « deux trains qui ne viennent pas », et Jeanne le soir, car seul le train du samedi à 10 h 04 est revenu. Répété sans fin après l'histoire: important.

##### C08. Accords au masculin adressés à une joueuse (balise [[féminin|masculin]] oubliée ou mal posée)

- **Effet pour le joueur**: La joueuse est traitée au masculin, ou le joueur au féminin, alors que le reste du jeu accorde correctement.
- **Preuve**: Le genre choisi est appliqué par simulation/dialogues/accords.ts, mais il manque la balise : odette-souvenir-pluie.json:44 « Toi, tu es plus dur à lire » ; achille-absence.json:44 « Tu es plus net que dans le rêve » ; achille-don-pain-perdu.json:19 « Tu n'es pas apprenti ». À l'inverse, colette-souvenir-tenue.json:18 « Alors tu es juste belle » est au féminin pour tout le monde (déclenché par le port de la robe dress-sunday).
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/odette-souvenir-pluie.json`, `donnees/lieux/aubrune/dialogues/achille-absence.json`, `donnees/lieux/aubrune/dialogues/achille-don-pain-perdu.json`, `donnees/lieux/aubrune/dialogues/colette-souvenir-tenue.json`
- **Correction proposée**: Écrire [[dure|dur]], [[nette|net]], [[apprentie|apprenti]] et [[belle|beau]].
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Les quatre répliques sont exactes et sans balise: « plus dur à lire », « plus net », « pas apprenti », « juste belle ». L'heuristique d'accords.ts ne les voit pas: ses terminaisons ne couvrent pas dur, net ni belle, et « tu n'es pas » n'est pas dans ses tournures. La robe est offerte sans condition de genre (honorine-cadeau-robe) et le cahier (l.81) rend toutes les pièces portables par tous: un joueur « homme » peut donc lire « belle ». Cela enfreint la règle l.82 et le critère CA-37 (aucun accord au joueur hors balise).

#### Économie

##### C09. L'arrosoir est introuvable à Aubrune, alors que le jeu demande d'arroser

- **Fusion**: trouvé aussi par la dimension plaisir de jeu.
- **Effet pour le joueur**: Odette dit « arrose toujours » (odette-graines.json:51) et Mado se moque de « ton arrosoir » puis vend l'arrosoir de cuivre 30 € (mado-plan-arrosoir.json:19), mais le duo n'en a jamais. Seule la pluie arrose. Avec la vraie météo d'Aubrune (400 graines de partie, printemps), une case de radis rapporte 0,31 € net par jour au lieu de 1,90 €, et le radis croquant ne sort que 12 fois sur 100. La carotte tombe de 1,00 à 0,28 €. L'amélioration en cuivre est impossible. Deux joueurs peuvent chercher un outil qui n'existe pas.
- **Preuve (économie)**: Recherche de "arrosoir" entre guillemets dans tout donnees/ et src/: deux fichiers seulement, donnees/commun/objets/arrosoir.json:3 (la fiche) et donnees/commun/plans/arrosoir-cuivre.json:7 ("from": "arrosoir"). Aucun commerce, dialogue, quête, scène, demande, lettre, brique gather ou butin ne le donne; la barre d'outils de départ est vide (src/simulation/noyau/monde.ts:81). Basile ne donne que hache et bêche (dialogues/basile-outils.json, basile-outils-encore.json). Les deux arrosoirs visibles sur la carte (arrosoir-potager-garde en 178,5;123,5 et arrosoir-mado) sont du décor inerte: meubles/arrosoir-de-zinc.json, "bricks": []. Or src/simulation/cultures/potager.ts:234 exige un outil de type "can" en main pour arroser. Un calcul d'accessibilité de tous les objets, fait depuis les données, classe arrosoir et arrosoir-cuivre non obtenables. Le test tests/recolte.test.ts:346 met l'arrosoir en main de force, d'où l'absence d'alerte.
- **Preuve (plaisir de jeu)**: La recherche de « arrosoir » dans donnees/lieux/aubrune, donnees/commun et src ne trouve l'outil que dans sa fiche (donnees/commun/objets/arrosoir.json), dans le plan d'amélioration qui l'exige déjà (donnees/commun/plans/arrosoir-cuivre.json, from: arrosoir) et dans du décor (arrosoir-de-zinc.json, sans brique). Aucun commerce, dialogue, scène ni lettre ne le donne, et la barre de départ est vide (src/simulation/noyau/monde.ts:81). Basile ne prête que la hache et la bêche (dialogues/basile-outils.json). Pourtant Odette dit « arrose toujours » (dialogues/odette-graines.json:51), l'interface affiche « Il faut un arrosoir » (src/interface/textes.ts:105) et Mado propose d'améliorer « ton arrosoir » (dialogues/mado-plan-arrosoir.json:19). Le test de récolte pose l'outil dans la main (tests/recolte.test.ts:346) et le robot n'arrose jamais: personne ne l'a vu.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/odette-graines.json`, `donnees/lieux/aubrune/commerces/forge-cazals.json`, `donnees/commun/objets/arrosoir.json`, `donnees/commun/meubles/arrosoir-de-zinc.json`, `donnees/lieux/aubrune/dialogues/basile-outils.json`, `donnees/lieux/aubrune/dialogues/mado-plan-arrosoir.json`
- **Correction proposée**: Donner un arrosoir à chaque joueur avec les graines d'Odette (acte 1), le vendre aussi chez Mado (8 €, comme hache et bêche), prévoir un rattrapage pour les parties en cours sur le modèle de basile-outils-encore, et ajouter un test: chaque outil exigé et tout « from » d'une amélioration a une source dans le lieu. À livrer avec la correction des radis croquants.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur (économie)**: Vérifié. Dans donnees/, src/ et tests/, l'identifiant "arrosoir" n'apparaît que dans sa fiche et dans le "from" du plan en cuivre. Aucun commerce, dialogue, quête, butin ni intérieur ne le donne; la barre de départ est vide (monde.ts:81); les arrosoirs de la carte sont des arrosoir-de-zinc sans brique. potager.ts:234 exige un outil "can" en main. Chiffres du potager rejoués à l'identique: radis 0,31 € net par case et par jour sous la pluie seule contre 1,90 € arrosé. L'amélioration vantée par Mado (30 €) est donc inaccessible. Pas bloquant: rien ne meurt, un jour sec compte 1 point de pousse, la récolte simple sort toujours et l'histoire demande des radis simples. Il n'y a ni impasse ni perte de partie. À corriger en premier dans cette liste.
- **Remarque du contrôleur (plaisir de jeu)**: Vérifié par recherche dans donnees et src: l'objet « arrosoir » n'existe que dans sa fiche, dans le plan arrosoir-cuivre qui l'exige et dans du décor sans brique. Aucun commerce, dialogue, scène, lettre ni départ (toolbar vide dans monde.ts) ne le donne; basile-outils ne donne que hache et bêche. Odette dit « arrose toujours », Mado vend l'amélioration d'un outil introuvable, et la recette client 0.21.0 (point 11) demande d'arroser. Ramené de bloquant à important: aucune impasse, car une culture sèche pousse quand même (1 point par jour) et la commande se franchit (robot, J7).

##### C10. La commande du samedi demande des poissons et des plats hors saison, qui restent bloqués des semaines

- **Effet pour le joueur**: L'hiver, plus d'une commande sur deux réclame un poisson ou un plat que rien ne permet d'obtenir. La ligne reste au carnet jusqu'au retour de la saison, prend la place d'une ligne faisable et ne dit pas pourquoi. Pour qui débute, cela ressemble à un échec incompréhensible.
- **Preuve**: commandes/peche.json: les 10 lignes ont "when": []. Or chevesne ne mord qu'au printemps et en été, tanche en été et automne, truite et vairon jamais l'hiver, brochet jamais au printemps (champ seasons de commun/prises/*.json). Même absence de saison dans commandes/cuisine.json pour compotee-de-mures, tomates-farcies, salade-de-radis et truite-grillee. De plus le tirage se fait au départ du train, dès le samedi précédent (src/simulation/commandes/index.ts, renewOrder: eligible lit la saison du jour du tirage): les samedis tombant les jours 6 et 13 de chaque saison de 14 jours, une commande sur deux est tirée avec la saison qui finit le lendemain. Les lignes non livrées sont reportées sans fin et prennent une place. Moteur réel, 150 graines, 24 semaines, tous les objets connus, légumes achetables comptés possibles: 54 % des commandes du second samedi d'hiver ont au moins une ligne impossible, 31 % au premier, 41 % au second samedi du printemps, contre 7 à 13 % l'été; gain moyen 46,6 € au lieu de 57 €. Exemple, graine 7: chevesne demandé au jour 48, en hiver, encore reporté au jour 55.
- **Fichiers à corriger**: `donnees/lieux/aubrune/commandes/peche.json`, `donnees/lieux/aubrune/commandes/cuisine.json`, `src/simulation/commandes/index.ts`
- **Correction proposée**: Ajouter season_is aux lignes de poissons et de plats de saison. Évaluer les conditions à la date de livraison plutôt qu'au jour du tirage. Au renouvellement, retirer sans pénalité une ligne reportée dont la condition est devenue fausse. Test: aucune ligne tirée n'est impossible dans la saison de sa livraison.
- **Taille**: petite tâche. **Lot**: F
- **Remarque du contrôleur**: Vérifié. Les 10 lignes de peche.json et les 13 de cuisine.json ont "when": [], alors que potager.json porte season_is partout et l'écrit comme règle (« on ne demande pas de tomates en hiver »). C'est donc un oubli, pas un choix. renewOrder évalue les conditions au jour du tirage et reporte les lignes sans revoir leur condition. Simulation rejouée (150 graines), mêmes résultats: 54 % des commandes du second samedi d'hiver ont une ligne impossible, 31 % au premier, 7 à 13 % l'été. Exemple confirmé: chevesne demandé au jour 48, en hiver, encore reporté au jour 55. Deux nuances: la mesure suppose tous les objets déjà connus du duo et aucun poisson mis de côté; le report est sans pénalité. La perte est d'environ 10 € par semaine et une place occupée, sans explication.

#### Réseau

##### C11. Repas à deux: une première part finie puis abandonnée bloque la recette dans toute autre cuisine

- **Fusion**: trouvé aussi par la dimension simulation, vie quotidienne. L'autre dimension le classait mineur; la gravité la plus haute est gardée.
- **Effet pour le joueur**: Si l'un finit sa part au café et que le duo part faire autre chose, le pot-au-feu ne peut plus se cuisiner à la maison, ni ce jour-là ni les suivants. Les bulles disent « Pas le bon poste » ou « Cuisine déjà prise » alors que personne ne cuisine. Il faut finir la seconde part au café ou relancer la partie (cet état n'est pas sauvegardé).
- **Preuve (réseau)**: src/simulation/cuisine/index.ts: `kitchen.done` garde la part finie; `freePart` et `firstPartTarget` la relisent, mais rien ne l'efface (`cancel` et `stepKitchen` ne touchent que `cooks`). Essai sur le vrai contenu d'Aubrune: le joueur 0 finit la part 1 du pot-au-feu-du-dimanche au plan de travail du café (cook_part_done). Jour avancé de 5, à la maison, les deux joueurs sont refusés: maison-plan donne `wrong-station`, maison-cuisiniere donne `other-kitchen`. Même mécanisme pour tourte-du-quai, l'autre recette à deux parts.
- **Preuve (simulation, vie quotidienne)**: src/simulation/cuisine/index.ts: `kitchen.done` n'est effacé que lorsque les deux parts sont finies (ligne 222); `freePart` impose alors la part 2, donc refus 'wrong-station' au plan de travail (138) et 'other-kitchen' si la cuisinière est loin du poste d'origine ou si ce poste n'existe plus (145). Essais avec le pot-au-feu du dimanche. 1) Part 1 finie, trois jours de jeu plus tard, autre cuisine complète: plan de travail 'wrong-station', cuisinière 'other-kitchen'. 2) Plan de travail retiré puis reposé au même endroit avec un nouvel identifiant (simulé dans l'état, comme après un rangement en mode déco): mêmes deux refus, dans la même cuisine.
- **Fichiers à corriger**: `src/simulation/cuisine/index.ts`, `src/interface/textes.ts`
- **Correction proposée**: Oublier la part en attente quand son auteur quitte la cuisine (rayon `kitchenRadius`), quand son poste n'existe plus, au changement de jour ou après un délai réglé dans `reglages.ts`, avec un événement pour prévenir l'autre. Laisser refaire la part 1, qui remplace l'ancienne. Tests: abandon, changement de cuisine, meuble reposé.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur (réseau)**: Vérifié par lecture de src/simulation/cuisine/index.ts et de la sortie d'essai du collègue (non relancée). Rien n'efface `kitchen.done` hors de la seconde part réussie: ni `cancel`, ni `stepKitchen`, ni le changement de jour. `freePart` impose alors la part 2 partout et `firstPartTarget` refuse toute autre cuisine à plus de 6 m, donc `wrong-station` au plan de travail et `other-kitchen` à la cuisinière de la maison. Les textes affichés (« Pas le bon poste », « Cuisine déjà prise ») trompent. Le pot-au-feu est exigé par l'étape `repas` de la quête ceux-qui-partent, donc le cas touche l'histoire. Pas une impasse: finir la seconde part au premier poste, seul ou à deux, ou relancer la partie débloque. Gravité importante maintenue.
- **Remarque du contrôleur (simulation, vie quotidienne)**: Refus reproduits: 'wrong-station' au plan de travail et 'other-kitchen' à la cuisinière, dans une autre cuisine trois jours plus tard comme après un plan de travail reposé. kitchen.done n'expire jamais. Aubrune a bien plusieurs cuisines complètes (café, logis de la ferme, maison du garde). Gravité baissée: ce n'est pas une impasse. Le plan et la cuisinière de la maison sont des objets fixes de la carte, et retourner à la cuisinière de la cuisine d'origine permet toujours de finir le plat, ou vide l'état si les ingrédients manquent. Le blocage complet n'arrive qu'avec un plan de travail posé par le joueur puis rangé.

##### C12. Dons d'histoire répétables (œufs, graines, soupes d'Odette): fermer après le choix, ou lire à deux en même temps, redonne les objets

- **Fusion**: trouvé aussi par la dimension quêtes. L'autre dimension le classait mineur; la gravité la plus haute est gardée.
- **Effet pour le joueur**: En quittant la conversation après le choix puis en reparlant à Odette, on reçoit 6 œufs à chaque fois, sans limite: ils se mangent et se vendent, l'économie du début est faussée. À deux devant elle, le cadeau unique tombe deux fois.
- **Preuve (réseau)**: donnees/lieux/aubrune/dialogues/odette-poules.json (`once: null`): l'option « On les prend ! » donne 6 œufs, mais l'étape `poules` de quetes/le-train-de-5h12.json n'est faite qu'au nœud `fin`, deux répliques plus loin. src/interface/dialogue.ts envoie `talk_close` sur la touche retour. Essai seul (talk_next, talk_choose oui, talk_close, trois fois): 6, puis 12, puis 18 œufs. Essai à deux, dialogue ouvert en même temps: 6 œufs chacun pour odette-poules, 6 graines de radis chacun pour odette-graines, 2 soupes chacun pour odette-souper. `when` n'est évalué qu'à l'ouverture (src/simulation/dialogues/conversation.ts, `isPlayable`), jamais au moment des effets. Les poules, elles, sont protégées par leur nom (`adoptStoryAnimal`).
- **Preuve (quêtes)**: dialogues/odette-poules.json: le choix « On les prend ! » donne six œufs puis passe par la réplique « pondu » (lignes 57, 109 et 120) avant « fin », seul nœud qui valide l'étape; le dialogue est rejouable. Simulation T4: choix puis Retour sur « pondu », quatre fois de suite: 6, 12, 18, 24 œufs, étape toujours ouverte. Les deux poules, elles, ne sont pas doublées (contrôle par nom dans elevage/abri.ts).
- **Fichiers à corriger**: `src/simulation/dialogues/conversation.ts`, `donnees/lieux/aubrune/dialogues/odette-poules.json`, `donnees/lieux/aubrune/dialogues/odette-graines.json`, `donnees/lieux/aubrune/dialogues/odette-souper.json`, `donnees/lieux/aubrune/quetes/le-train-de-5h12.json`
- **Correction proposée**: Passer ces dialogues en `once: 'duo'` (déjà refusé à l'autre pendant la lecture, reprise au nœud atteint), ou retenir un fait du duo dans les effets du don et réévaluer `when` avant d'appliquer des effets d'échange. Ajouter au validateur: un dialogue `once: null` qui donne un objet sans contrepartie doit écrire un fait que son `when` exclut. Relire aussi margot-legumes, margot-panier et odette-pommes, bâtis de la même façon. Pour les poules, autre voie proposée: valider l'étape sur le fait écrit par le choix (aubrune.poules.nombre = 2) au lieu du nœud « fin ».
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur (réseau)**: Reproduit avec la vraie touche d'action devant Odette. Ouvrir, choisir, `talk_close`, trois fois de suite: 6, 12 puis 18 œufs; 6, 12 puis 18 graines de radis; 2, 4 puis 6 soupes. À deux, dialogue ouvert ensemble: 6 et 6 œufs, 6 et 6 graines, 2 et 2 soupes. src/interface/dialogue.ts envoie bien `talk_close` sur la touche retour à la réplique qui suit le don, et l'étape de quête n'attend que le nœud `fin`. `when` n'est pas réévalué au moment des effets. L'œuf se revend (70 à 100 centimes au café et au fournil).
- **Remarque du contrôleur (quêtes)**: T4 relancé: 6, 12, 18 puis 24 œufs en fermant sur « pondu », étape toujours ouverte. Le choix donne les œufs tout de suite, le dialogue est rejouable et seul « fin » valide l'étape. L'épicerie rachète l'œuf 60 centimes, soit 3,60 euros par passage. L'exploitation répétée est surtout volontaire et la correction est simple: mineur.

##### C13. Quilles: un joueur assis à la terrasse qui rejoint la partie garde sa chaise et joue en posture assise sur la piste

- **Effet pour le joueur**: Cas naturel: l'un attend assis au café, l'autre lance une partie, il accepte l'invitation. Son personnage est affiché assis dans le vide derrière la ligne et pendant ses lancers, et sa chaise vide répond « place prise » à l'autre.
- **Preuve**: src/simulation/quilles/index.ts: `join` (l. 382 à 396) ne contrôle que la distance, et `placePlayers` (l. 165 à 179) déplace le corps sans `standUp`. Les chaises cafe-terrasse-chaise-o (257,5; 111,5) et cafe-terrasse-chaise-s (256,5; 112,5) sont à 1 m du tronc, dans le rayon d'invitation de 6 m. Essai (café ouvert, Colette forcée à son poste): le joueur 1 s'assoit, le joueur 0 lance, `skittles_join` est accepté. Le joueur 1 est alors en (256,5; 112,75) puis en (256; 112) à la ligne de lancer, toujours avec la posture `sit` sur cafe-terrasse-chaise-o. src/rendu/personnages/couche.ts:632 lit ces places pour choisir la pose.
- **Fichiers à corriger**: `src/simulation/quilles/index.ts`, `src/simulation/briques/postures.ts`
- **Correction proposée**: Dans `join` (et au départ, dans `placePlayers`), relever le joueur avec `standUp` avant de le placer. Ajouter le test: invité assis sur une chaise de la terrasse, puis partie rejointe, posture attendue `null`.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur**: Reproduit sur le contenu d'Aubrune, café ouvert, Colette forcée à son poste: joueur 1 assis sur cafe-terrasse-chaise-o, invité puis `skittles_join` accepté. Il est placé en (256,5; 112,75) sur la piste avec la posture `sit` toujours tenue sur la chaise. Dans couche.ts, `playerPosture` rend la pose assise avant tout geste, donc le lancer lui-même n'est pas animé. L'écran des quilles capture le clavier, donc le joueur n'a pas de direction pour se relever pendant la partie. Les chaises sont à côté du tonneau: situation naturelle à deux.

##### C14. Aucune limite de meubles posés côté règles, alors que la sauvegarde et le réseau refusent tout le lieu au 201e

- **Effet pour le joueur**: Une maison très décorée (petits objets, tapis, cadres) finit par figer le lieu chez l'invité: il ne voit plus aucun changement de meuble, de coffre ou d'objet au sol, sans message. La partie enregistrée dans cet état est ensuite déclarée abîmée à l'ouverture.
- **Preuve**: src/etat/lieu.ts:71: `placed` a `maxLength(200)`, mais `deco_drop` (src/simulation/logement/index.ts, l. 608 et suivantes) ajoute sans contrôler le nombre. Essai avec 200 meubles déjà posés: la pose d'une chaise est acceptée (201), puis `PlaceSlowSchema` et `WorldSchema` refusent l'état (« Expected <=200 but received 201 »). Côté invité, src/reseau/par-cles.ts:244 à 246 renvoie `null` sans journal ni alerte. À la lecture d'une partie, src/sauvegarde/format.ts:96 à 104 classe alors le fichier `damaged`. Probabilité faible (200 objets posés, essai fait en remplissant la liste), conséquence lourde.
- **Fichiers à corriger**: `src/simulation/logement/index.ts`, `src/etat/lieu.ts`, `src/reseau/par-cles.ts`, `src/sauvegarde/format.ts`
- **Correction proposée**: Exporter la borne (par exemple `PLACED_MAX`), la contrôler dans `deco_drop` avec un refus clair (« La maison est pleine »), et l'utiliser dans le schéma. Dans l'assembleur, journaliser une révision refusée avec le chemin du champ fautif, pour qu'un gel de l'invité se voie.
- **Taille**: petite tâche. **Lot**: E
- **Remarque du contrôleur**: Vérifié par lecture: `maxLength(200)` dans src/etat/lieu.ts, aucun contrôle dans `deco_drop` ni dans `placementVerdict`, l'assembleur invité rend `null` sans journal, `readSave` classe le fichier `damaged` et une partie neuve commence. La sortie d'essai du collègue montre la pose du 201e acceptée puis les deux schémas en refus. L'ADR 0019 cite la borne de 200 meubles, mais rien ne la fait respecter en jeu. Atteignable en théorie: sept pièces plus un jardin de 20 x 8, plusieurs couches de pose, petits meubles dès 4 euros. Très peu probable en pratique, mais la conséquence est la perte de la partie: ni bloquant ni mineur.

#### Sauvegarde

##### C15. Le prénom choisi à la photo est remplacé par le pseudo de Duo à chaque reprise

- **Effet pour le joueur**: Un joueur qui tape un prénom différent de son pseudo Duo le perd dès la deuxième séance. Coup d'œil, scènes, messages « ton partenaire... » et futurs records de quilles affichent le pseudo. Il doit le retaper au miroir à chaque soirée.
- **Preuve**: src/sauvegarde/reprise.ts, seatMembers: `player.name = current.name.slice(0, 40)` pour chaque joueur reconnu, à chaque chargement. Or l'éditeur demande un « Prénom » (src/interface/editeur/textes.ts:63) et l'envoie par set_look, rangé dans `actor.name` (src/simulation/noyau/pas.ts, coreIntent). Essai par les vraies fonctions (brouillon nom.essai.ts): set_look « Marguerite », snapshotOf, JSON, restoreWorld: avant « Marguerite », après « Ada » (pseudo Duo). Aucun test ne compare le prénom avant et après reprise.
- **Fichiers à corriger**: `src/sauvegarde/reprise.ts`, `src/simulation/noyau/pas.ts`, `src/interface/editeur/editeur.ts`
- **Correction proposée**: Ne rafraîchir le nom depuis Duo que si le personnage n'est pas encore créé (`player.look === null`). Garder le nom sauvegardé sinon. Ajouter un test: set_look avec un autre prénom, sauvegarde, reprise, prénom inchangé.
- **Taille**: petite tâche. **Lot**: H
- **Remarque du contrôleur**: Reproduit avec les vraies fonctions: set_look « Marguerite », snapshotOf, JSON, restoreWorld donne « Ada ». Dans reprise.ts, seatMembers réécrit player.name pour tout membre reconnu, à chaque chargement. L'éditeur demande bien un « Prénom » libre (textes.ts:63) et l'envoie par set_look, rangé dans actor.name (pas.ts:69). Le commentaire « rafraîchit les pseudos (ils peuvent avoir changé) » montre une intention, mais elle ignore que ce champ se modifie en jeu; aucune décision du cahier ne la couvre. Les tests n'utilisent que « Ada », égal au pseudo, donc ils ne voient rien. Limite: aucun effet si le joueur garde le pseudo prérempli.

##### C16. La partie n'existe que sur l'ordinateur qui a hébergé: si l'autre héberge, tout repart de zéro

- **Effet pour le joueur**: Le soir où l'autre joueur ouvre le salon, seule « Nouvelle partie » est proposée, sans dire que la partie est sur l'autre ordinateur. S'ils jouent quand même, deux parties divergent sans se rejoindre. Si l'ordinateur hôte tombe en panne, toute la partie est perdue.
- **Preuve**: apps/duo/src/main/data/local-saves.ts:1-2: « un emplacement par jeu, sur la machine qui héberge, sans réplication (le lot L9 apporte les duos...) ». platform.ts, onSaveWrite: `if (running?.role !== 'host') return 'refused'`. platform.ts, openSalon: le choix « continuer » vient des seuls résumés locaux, sinon `saveChoice: 'new'`. L'ADR 0009 (point 6) demande l'envoi immédiat à l'autre machine. L'aide du manifeste promet pourtant: « Tu reprends ta partie où tu en étais » (duo-game.json, saves.help).
- **Fichiers à corriger**: `apps/duo/src/main/data/local-saves.ts`, `apps/duo/src/main/platform.ts`, `duo-game.json`
- **Correction proposée**: Livrer la partie réplication du lot L9 (révision puis tête envoyées à l'invité après chaque écriture). En attendant, afficher dans le salon et dans l'aide que la partie se reprend sur l'ordinateur qui l'a hébergée, et signaler à l'hôte que l'autre machine a une sauvegarde.
- **Taille**: vrai morceau. **Lot**: H
- **Remarque du contrôleur**: Vérifié dans le code: LocalSaves est purement local, onSaveWrite rend « refused » hors de l'hôte, openSalon met saveChoice à « new » sans résumé local, et le salon n'affiche alors que « Nouvelle partie ». Le report de la réplication au lot L9 est écrit (local-saves.ts, ADR 0009, précision du 2026-11-11), donc ce n'est pas une découverte. Mais c'est un report et non un renoncement, et rien ne prévient le joueur: l'aide promet « Tu reprends ta partie où tu en étais » (duo-game.json:82). Correction immédiate raisonnable: le dire dans le salon et dans l'aide. La réplication reste le chantier L9.

##### C17. Une partie neuve écrase la seule sauvegarde accessible, sans confirmation ni retour possible

- **Effet pour le joueur**: Un clic sur la mauvaise ligne, ou un fichier abîmé, et des dizaines d'heures de partie ne sont plus accessibles depuis Duo après cinq minutes. Dans le cas du fichier illisible, les joueurs se retrouvent au prologue sans explication.
- **Preuve**: Trois chemins mènent à une partie neuve. (1) Bouton radio « Nouvelle partie » du salon (salon.tsx, SaveBlock): aucun avertissement. (2) Refus de restoreWorld (abîmée, plus récente, autre duo, lieu inconnu): session.ts crée un monde neuf puis branche quand même `duo.saves.provide`. (3) Révision illisible: LocalSaves.read rend null, loadSave rend null, la partie neuve démarre sans message, `loaded === null` ne donnant aucune `notice`. L'emplacement unique est ensuite réécrit au premier coucher, à la pause, après 300 s ou à la sortie. Les versions précédentes sont nommées dans `head.previous`, mais aucun code ne les relit (recherche de `previous` dans apps/duo/src/main: seulement son écriture). Essai (ecrase.essai.ts): fichier courant abîmé, le salon affiche toujours « bonne partie, jour 40 », la lecture rend null alors qu'une version précédente saine est citée. L'ADR 0009 exige un repli sur la révision précédente (point 5) et une copie de secours au remplacement. Le texte du refus `newer` promet: « Mets le jeu à jour pour la reprendre », ce qui devient faux après la première écriture.
- **Fichiers à corriger**: `apps/duo/src/main/data/local-saves.ts`, `apps/duo/src/main/platform.ts`, `apps/duo/src/renderer/screens/salon.tsx`, `src/session.ts`, `src/sauvegarde/textes.ts`
- **Correction proposée**: LocalSaves.read: essayer les empreintes de `previous` quand la courante est illisible, et le dire. Demander confirmation avant « Nouvelle partie » quand une sauvegarde existe. Garder l'ancienne partie en copie `replaced` avec un moyen de la restaurer. Après un refus, ne rien écrire avant l'accord des joueurs. Au passage, supprimer les révisions que la tête ne cite plus (essai: 22 fichiers sur le disque pour 4 cités).
- **Taille**: vrai morceau. **Lot**: H
- **Remarque du contrôleur**: Les trois chemins sont vérifiés. (1) salon.tsx: simple bouton radio, sans la confirmation M-33 exigée par l'ADR 0009 (remplacer) et CA-PF-123. (2) session.ts: après un refus de restoreWorld, un monde neuf est créé et saves.provide est branché quand même, contre CA-PF-124 (« ne l'écrase jamais ») pour une sauvegarde plus récente. (3) Reproduit: révision courante tronquée, le résumé affiche encore « bonne partie, jour 40 », read rend null alors que la tête cite une version précédente, et loadSave rend null sans aucun message. Le champ previous n'est relu nulle part. Pas bloquant: « Continuer » est choisi par défaut et les anciens fichiers restent sur le disque (22 pour 4 cités dans l'essai), donc récupérables à la main.

##### C18. Un échec de sauvegarde est muet, et l'écran de fin peut annoncer « Progression enregistrée » à tort

- **Effet pour le joueur**: Disque plein, dossier protégé ou antivirus qui bloque: les joueurs continuent toute la soirée sans le savoir. Si une seule sauvegarde automatique a réussi au début, l'écran de fin confirme l'enregistrement alors que celui de la sortie a échoué.
- **Preuve**: Jeu: src/sauvegarde/declencheur.ts, attempt: un statut autre que `ok` ne fait que `options.warn` (journal). src/main.ts:198 `void session.saveNow()` jette le statut. SDK: connect.ts, saveFromProvider: seulement `log.warn`. Plateforme: platform.ts, onSaveWrite: `too-large` sort sans rien, `write-error` va au journal, aucun message affiché. De plus `running.savedDuringStop = true` est posé à chaque écriture réussie de la séance, pas seulement à l'arrêt. finishRunning en déduit `saved: true`, et app.tsx:70 affiche « Progression enregistrée. » (textes.ts:386). Le critère M-22 (écriture impossible, dite à la machine concernée) n'est pas rempli.
- **Fichiers à corriger**: `apps/duo/src/main/platform.ts`, `src/sauvegarde/declencheur.ts`, `src/main.ts`, `packages/sdk/src/connect.ts`
- **Correction proposée**: Notification de Duo au premier échec d'écriture (cause simple, « la partie continue, la dernière sauvegarde date de... »). Calculer `saved` sur le résultat de l'écriture de moment `exit`, remise à faux au début de l'arrêt.
- **Taille**: petite tâche. **Lot**: H
- **Remarque du contrôleur**: Lu et confirmé sur toute la chaîne: declencheur.ts et connect.ts (saveFromProvider) ne font que journaliser, main.ts jette le statut de saveNow, et onSaveWrite rend « too-large » ou « write-error » sans toast ni notice. savedDuringStop passe à true à chaque écriture réussie de la séance et n'est jamais remis à false à l'arrêt. finishRunning en déduit saved: true, et app.tsx affiche « Progression enregistrée. » même si l'écriture de sortie a échoué. Le message M-22 est prévu par criteres-acceptation.md (ligne 140 et scénario ligne 553) et n'existe pas. Non joué en Electron, mais la logique est sans ambiguïté. L'échec d'écriture est rare, ses conséquences sont lourdes.

##### C19. Le score cumulé demandé par le client n'existe nulle part dans Duo

- **Effet pour le joueur**: Les joueurs ne voient ni le nombre de séances, ni le temps passé ensemble, ni le total des étapes et des trouvailles. Au-delà de trois séances, l'historique est écrit sur le disque mais invisible.
- **Preuve**: Recherche de « cumul » et « score » dans apps/duo/src (ts et tsx): aucun résultat. Le salon montre seulement les trois dernières séances (platform.ts:67 `HISTORY_SHOWN = 3`, local-history.ts `recent`). ADR 0009, précision du 2026-11-11: « pas d'écran Historique ni de score cumulé encore ». CLAUDE.md: « sauvegardes, historique et score cumulé, demandés dès le premier jeu ». Le README de src/sauvegarde affirme pourtant que la plateforme reprend `progress` « dans l'historique et le score cumulé ».
- **Fichiers à corriger**: `apps/duo/src/main/data/local-history.ts`, `apps/duo/src/main/platform.ts`, `apps/duo/src/renderer/screens/salon.tsx`, `src/sauvegarde/README.md`
- **Correction proposée**: Ajouter une fonction pure sur l'historique local (nombre de séances, durée totale, dernière progression, parties interrompues écartées comme le dit l'ADR 0009), une ligne de cumul dans le bloc historique du salon, et un accès à toutes les entrées. Corriger le README.
- **Taille**: vrai morceau. **Lot**: H
- **Remarque du contrôleur**: Confirmé: aucun calcul ni affichage de cumul dans apps/duo/src, et le salon ne montre que trois entrées (HISTORY_SHOWN = 3). CLAUDE.md dit « sauvegardes, historique et score cumulé, demandés dès le premier jeu »: une règle du manuel n'est donc pas tenue. L'ADR 0009 (précision du 2026-11-11) reconnaît le manque (« pas encore ») et le reporte au lot L9 sans y renoncer. Le README de src/sauvegarde affirme à tort que progress nourrit le score cumulé, et l'inventaire du 5 décembre (3.10) note « code fait » alors que seul l'historique local existe. Manque connu, sans perte de données: les entrées sont sur le disque et le cumul pourra être calculé après coup.

#### Simulation, vie quotidienne

##### C20. Potager à deux: chaque coup de bêche efface l'avance de l'autre joueur, aucune case ne se finit

- **Effet pour le joueur**: Les deux joueurs bêchent côte à côte dès l'acte 1, chacun sa case: s'ils alternent leurs coups, rien ne se creuse, alors que faim et hygiène baissent. À deux, on va moins vite que seul, sans aucun message.
- **Preuve**: src/simulation/cultures/potager.ts:282-284: un seul `field.work` par potager ({cell, points}); un coup sur une autre case repart de 0 et écrase l'avance en cours. La bêche de base demande 2 coups par case. Essai (graine 7, deux bêches de base, joueurs sur deux cases différentes qui frappent en alternance): 39 coups, 0 case bêchée, hygiène du joueur 1 de 70,0 à 49,6. Témoin seul: 2 coups, 1 case.
- **Fichiers à corriger**: `src/simulation/cultures/potager.ts`
- **Correction proposée**: Garder l'avance par case (table cellule vers points, ou une avance par joueur) au lieu d'un seul `work` par potager, avec reprise des sauvegardes. Ajouter un test: deux joueurs, deux cases, coups alternés, deux cases bêchées après 4 coups.
- **Taille**: petite tâche. **Lot**: E
- **Remarque du contrôleur**: Code relu: dans potager.ts, till() garde un seul field.work {cell, points} par potager et repart de 0 dès que la case change. Le travail demande 6 points et la bêche de base en donne 3, donc 2 coups par case. Essai relancé: 39 coups alternés, 0 case bêchée, hygiène de 70,0 à 49,6; seul, 2 coups font 1 case. Aubrune n'a qu'un potager ('potager'), partagé par les deux joueurs. La bêche forgée (6 points) n'est pas touchée. Il faut que les coups alternent; deux coups de suite du même joueur suffisent à finir une case.

##### C21. Plat en main, la touche d'action ne fait pas manger, même affamé à 0

- **Effet pour le joueur**: Affamé, le joueur marche à moitié vitesse et lit « Trop faim, mange d'abord ». Il prend son pain en main, appuie sur Espace et rien ne se passe. Il doit deviner qu'il faut ouvrir le carnet.
- **Preuve**: Le cahier 4.4 dit qu'à 0 de faim « la touche d'action ne sert plus qu'à manger », et interface.md lignes 49 et 110 prévoit « avec un plat en main et sans cible: manger ». Dans tout src, l'intention `eat` n'est envoyée qu'à un endroit: src/interface/carnet.ts:751, depuis l'onglet du sac. Essai: pain sélectionné dans la barre, faim 0 (palier 'blocked'), aucune cible, touche d'action: aucun événement, le pain reste là, la faim reste à 0.
- **Fichiers à corriger**: `src/simulation/besoins/index.ts`, `src/simulation/briques/index.ts`, `src/interface/carnet.ts`
- **Correction proposée**: Quand `act` arrive sans cible et que la case en main porte un aliment, traiter l'action comme `eat` sur cette case, et montrer « Manger » dans la bulle d'action.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: Écart net au contrat: le cahier (tableau des touches, ligne 558) dit « avec un plat en main et sans cible: manger », CA-09 dit « sur un plat, elle mange », et interface.md (49 et 110) le répète. Dans src, 'eat' n'est envoyé que par carnet.ts:751. Essai relancé: pain en main, faim à 0, sans cible, touche d'action: aucun événement, le pain reste. La matrice note CA-09 couvert, mais le test unitaire envoie directement l'intention 'eat' et ne passe pas par la touche. Contournement: manger depuis le carnet.

##### C22. Basse-cour: impossible d'avoir plus de deux poules, les agrandissements à 6 et 8 places ne servent à rien

- **Effet pour le joueur**: Le joueur garde deux poules toute la partie. Il voit des cases « + » qui ne répondent pas, et l'agrandissement annoncé par Margot n'a aucun effet. Il ne peut pas non plus renommer ses poules.
- **Preuve**: Le cahier (4.7, ligne 431) prévoit « 4 poules, puis 6, puis 8 ». Le poulailler livré part vide (`starters: []`, donnees/commun/meubles/poulailler.json:26). La seule source de poules des données livrées est donnees/lieux/aubrune/dialogues/odette-poules.json, qui en donne deux (Pimprenelle et Capucine). Les intentions `animal_buy` et `animal_rename` existent dans src/simulation/elevage, mais aucun écran livré ne les envoie: la recherche ne trouve que src/interface/basse-cour/demo/demo.ts. L'écran livré (src/interface/basse-cour/ecran.ts, fonction `act`) n'envoie que remplir, ramasser et caresser, tout en dessinant une carte « + » par place libre. Margot annonce pourtant « deux places de plus » (dialogues/margot-potager.json).
- **Fichiers à corriger**: `src/interface/basse-cour/ecran.ts`, `src/simulation/elevage/intentions.ts`, `donnees/lieux/aubrune/dialogues/margot-potager.json`
- **Correction proposée**: Rendre les cartes « + » sélectionnables dans l'écran (acheter une poule, avec son prix et les refus existants) et ajouter « Renommer » sur une poule. La simulation est déjà prête.
- **Taille**: vrai morceau. **Lot**: E
- **Remarque du contrôleur**: Vérifié: animal_buy et animal_rename ne sont envoyés que par la démonstration. act() dans ecran.ts n'envoie que remplir, ramasser et caresser, et les cartes « + » ne sont pas dans les zones sélectionnables. Dans les données, les poules ne viennent que d'odette-poules.json (deux par branche) et aucune boutique n'en vend. Or poule.json fixe un prix de 800 centimes, le cahier prévoit 4, 6 puis 8 poules, et Margot annonce « deux places de plus ». L'audit du 11 novembre supposait à tort un achat possible à l'écran du poulailler.

#### Simulation, monde

##### C23. Des scènes à deux se jouent sans leur personnage principal, resté à son poste dans un intérieur

- **Effet pour le joueur**: À la coulée de la cloche et à la répétition de la fanfare, deux temps forts des suites, la forgeronne et le chef d'orchestre parlent sans être là. Le joueur à qui l'on dit de regarder la baguette d'Armand ne voit personne.
- **Preuve**: Essai t5.test.ts: chaque scène déclenchée au bon point, horloge figée 200 s pour que chacun soit à son poste, distance de celui qui parle au joueur 0 mesurée à chaque réplique. « la-coulee » (point mado-enclume, dehors): Mado parle à 203 m, dans l'intérieur de la forge (poste forge-foyer, 07:00-20:00), alors que le texte dit « Mado frappe le bord de son marteau » et « Mado vous fait signe ». « la-repetition-de-la-fanfare » (gr5, devant l'école): Armand parle à 164 m, dans la classe, alors que le texte dit « toi, tu vois la baguette » et « regardez comme il se tient ». « le-geant-pale » et « la-main-dans-la-pate » (guet-moulin): Berthe à 110 m, au lit, alors qu'elle dit éternuer dans la cachette et regarder la brioche. Cause: ces scènes n'ont aucun temps `walk` pour ce personnage, et son planning n'a pas de ligne pour l'étape. Armand en a pour fanfare.trac, lavoir et concert, pas pour repetition; Barnabé, lui, en a une. Même défaut lu, non simulé: « les-pas-blancs » (Mado, au point gr6).
- **Fichiers à corriger**: `donnees/lieux/aubrune/scenes/la-coulee.json`, `donnees/lieux/aubrune/scenes/la-repetition-de-la-fanfare.json`, `donnees/lieux/aubrune/scenes/le-geant-pale.json`, `donnees/lieux/aubrune/scenes/la-main-dans-la-pate.json`, `donnees/lieux/aubrune/scenes/les-pas-blancs.json`, `donnees/lieux/aubrune/habitants/armand.json`, `donnees/lieux/aubrune/habitants/mado.json`, `donnees/lieux/aubrune/habitants/berthe.json`
- **Correction proposée**: Ajouter un temps `walk` en tête de ces scènes (Mado vers mado-enclume, Armand vers gr5, Berthe vers la cachette, Mado vers gr6), ou une ligne de planning liée à l'étape ouverte. Ajouter un test de données: à chaque réplique d'une scène déclenchée, celui qui parle est à moins de 12 m du point, sauf exception écrite avec sa raison.
- **Taille**: petite tâche. **Lot**: A
- **Remarque du contrôleur**: Reproduit à 15:00 et à d'autres heures. La-coulee: Mado reste à 203 m du début à la fin. La-repetition-de-la-fanfare: Armand à 164 m pendant toutes ses répliques, à 12:00 comme à 15:00. Le-geant-pale: Berthe à 108-114 m, puis couchée. Les scènes n'ont aucun walk pour eux et leurs plannings n'ont pas de ligne pour ces étapes. Les documents ne prévoient pas d'exception: carte-aubrune/plan.md ne parle que des deux sœurs au carrefour, et ecriture-suites-secondaires.md (paragraphe 7) prévoit Barnabé à la répétition sans rien dire d'Armand. Les textes les donnent présents (baguette visible, Mado qui fait signe). La-main-dans-la-pate et les-pas-blancs: vérifiés par lecture seulement (pas de walk, planning au lit ou à la forge).

##### C24. Un habitant quitte la scène en pleine réplique quand son planning change d'heure

- **Effet pour le joueur**: Au milieu d'une scène, l'un des personnages tourne le dos et s'en va, et sa voix continue sans lui. Une minute de scène vaut environ une demi-heure de jeu: toute scène proche d'une heure de changement (7 h, 12 h, 14 h, 18 h, 19 h) est touchée.
- **Preuve**: src/simulation/habitants/index.ts, `liveOne`: `currentEntry` puis `head` s'appliquent sans regarder si une scène se joue; seul `strayed` a cette garde. Le commentaire de lecteur.ts (`walk`) promet pourtant « Le planning lui rend son poste et son geste après la scène ». Essai t2.test.ts. « la-coulee » lancée à 18:51: Marthe arrive près des joueurs à 18:53. À 19:00 (son changement de ligne), pendant sa propre réplique « Trop rouge », elle s'en va vers re1 et se retrouve à 14 m, avant le geste à deux et toutes ses répliques suivantes. « des-fenetres » lancée à 11:57: à 12:00, Jeanne et Lucie partent en marchant pendant leurs répliques. La fenêtre de la-coulee (8 h à 19 h) finit justement à l'heure où Marthe change de poste.
- **Fichiers à corriger**: `src/simulation/habitants/index.ts`, `src/simulation/scenes/lecteur.ts`
- **Correction proposée**: Dans `liveOne`, tant qu'une scène se joue, ne pas relire le planning ni avancer le trajet des habitants de sa distribution (`sceneCast` existe déjà dans demandes/lecture.ts). Relire la ligne à la fin de la scène. Test: la-coulee à 18:50, Marthe reste à moins de 6 m jusqu'à la fin.
- **Taille**: petite tâche. **Lot**: A
- **Remarque du contrôleur**: Reproduit: la-coulee lancée à 18:45, Marthe est à 5 m jusqu'à 19:00, puis marche pendant sa propre réplique (« Un la. ») et finit à 14 m, d'où elle dit ses deux répliques suivantes. Dans liveOne, le changement de ligne appelle head sans regarder story.scene; seul strayed a cette garde. Le commentaire de walk dans lecteur.ts annonce le retour au planning après la scène, donc ce n'est pas voulu. Une scène dure 15 à 35 minutes de jeu: en croiser une est courant. Limite: seuls les habitants dont la ligne change à cette heure sont touchés, et la scène va à son terme.

#### Interface

##### C25. Pêche : le menu du jeu et le carnet partagent leurs touches avec la ligne à l'eau

- **Effet pour le joueur**: Poisson ferré, on ouvre le menu ou le carnet : fermer par Retour arrière annule la pêche et l'appât est engagé pour rien. Espace dans le menu ou le carnet ferre, mouline ou relance la ligne. Z, Q, S, D du carnet tirent aussi sur la canne ou changent l'appât.
- **Preuve**: src/interface/peche/index.ts:224-270 : écouteur posé directement sur le clavier, sans regard sur le menu ni sur le carnet ('act' appelle game.press(), 'back' appelle game.cancel(), ligne 251 lance la ligne). src/interface/index.ts:916 ouvre le carnet par C sans tester fishing.capturing() ; index.ts:925 ne liste pas la pêche, donc Échap ouvre le menu par-dessus. Établi par lecture du code.
- **Fichiers à corriger**: `src/interface/peche/index.ts`, `src/interface/index.ts`
- **Correction proposée**: Donner à la pêche une condition blocked() (menu du jeu ou carnet ouvert) qui ignore les appuis et relâche keys.left, right et space ; ou refuser C, G et B tant que fishing.capturing() est vrai.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: La moitié « carnet » touche le joueur dès aujourd'hui. onKey (interface/index.ts:880-920) ne teste jamais fishing.capturing(): C ouvre le carnet ligne à l'eau. L'écouteur de peche/index.ts:224-270 est posé sur le même clavier, sans condition sur le carnet. Retour arrière ferme donc le carnet et appelle aussi game.cancel(). Essai sur createLocalFishing: après le lancer, cancel() envoie bien fish_cancel. L'hôte retire l'appât dès le ferrage (simulation/peche/index.ts:403), et fish_cancel (ligne 417) ne le rend pas: seul le rechargement le rend. Espace, Q, D et S du carnet agissent aussi sur la ligne. La partie « menu du jeu » est exacte dans le code, mais ne s'activera qu'avec Duo 0.5 (la release publiée est la v0.4.0, sans pont 1.2).

##### C26. La qualité graphique, comme tous les réglages du carnet, est oubliée à chaque lancement

- **Fusion**: trouvé aussi par la dimension rendu. L'autre dimension le classait mineur; la gravité la plus haute est gardée.
- **Effet pour le joueur**: Sur le PC, qui choisit « Basse » ou « Moyenne » retrouve « Auto » à la séance suivante, sans message. D'après le contrôle, le volume du jeu, la taille, l'aide, la vibration et le mouvement réduit sont perdus de même.
- **Preuve (interface)**: src/rendu/options.ts:190 et 198 définissent loadGraphicsOptions et saveGraphicsOptions ; une recherche dans src ne trouve aucun appel (seulement la réexportation de rendu/index.ts:39-40). src/main.ts:72-77 crée le rendu sans option 'graphics' et main.ts:118-120 (set) appelle renderer.setGraphics sans rien enregistrer, alors que les autres réglages le sont (main.ts:128).
- **Preuve (rendu)**: main.ts l.114-119: le port `graphics` ne fait que `renderer?.setGraphics(options)`; seul l'autre rappel, celui des réglages d'interface, appelle `saveUiSettings`. Le schéma gardé (memoire.ts, `StoredSchema`) n'a aucun champ graphique. main.ts l.72-77: `createRenderer` est appelé sans `graphics`, donc moteur.ts l.741 repart de `DEFAULT_GRAPHICS_OPTIONS` (Auto). Les commentaires promettent l'inverse: carnet/options.ts l.6-7 (« gardés d'une séance à l'autre ») et rendu/options.ts l.4 (« `main.ts` (qui les mémorise) »).
- **Fichiers à corriger**: `src/main.ts`, `src/rendu/options.ts`, `src/interface/carnet/memoire.ts`
- **Correction proposée**: Correction revue par le contrôle: la première proposition (enregistrer les options et les relire dans le stockage du navigateur) ne marcherait pas chez le joueur, car Duo efface ce stockage à la fin de chaque partie. Il faut un stockage de réglages par machine offert par le SDK et Duo, ou une autre voie durable, pour tous les réglages du carnet; puis relire les options graphiques avec `parseGraphicsOptions` et les passer à `createRenderer`.
- **Taille**: annoncée petite tâche; à compter comme un vrai morceau, puisque le contrôle demande un stockage offert par le SDK et Duo. **Lot**: I
- **Remarque du contrôleur (interface)**: L'effet est vrai, mais la cause et la correction sont à reprendre. Vérifié: loadGraphicsOptions et saveGraphicsOptions n'ont aucun appelant, et main.ts crée le rendu sans option graphics. En revanche, il est faux que les autres réglages soient gardés dans Duo. Les jeux tournent dans la partition « duo-jeux », sans préfixe persist:, et game-host.ts appelle clearStorageData() à la fin de chaque partie (déjà le cas dans la v0.4.0 publiée). L'ADR 0004 et le commentaire de options.ts le disent aussi. Donc le localStorage de carnet/memoire.ts est effacé: volume du jeu, taille, aide, vibration et mouvement réduit sont perdus de même. La correction proposée (passer storage) ne marcherait pas chez le joueur, et ne correspond pas au type GraphicsStorage (read et write). Il faut un stockage de réglages par machine offert par le SDK et Duo, ou une autre voie durable, pour tous les réglages du carnet.
- **Remarque du contrôleur (rendu)**: Vérifié. main.ts l.114-119: set ne fait que renderer.setGraphics. StoredSchema (memoire.ts l.31-39) n'a aucun champ graphique, et createRenderer est appelé sans graphics, donc le jeu repart en Auto. loadGraphicsOptions et saveGraphicsOptions existent mais ne sont appelés nulle part dans src. L'en-tête de carnet/options.ts promet pourtant que les réglages sont gardés d'une séance à l'autre. Gravité baissée: le réglage se refait en un geste, rien n'est perdu, et sur le PC Auto, Haute et Moyenne donnent la même taille d'image.

#### Rendu

##### C27. Le sol de secours (la table) est calculé sur presque tout l'écran à chaque image dehors, puis entièrement recouvert

- **Effet pour le joueur**: Sur le PC (Intel UHD), environ 36 % des points opaques calculés dehors ne servent à rien: jusqu'à 1,4 million de points par image, avec le nuanceur de sol (une douzaine de lectures de texture ou plus par point, compté dans le code). C'est autant de marge perdue avant que l'échelle interne descende et que l'image devienne plus floue. Le gain en millisecondes reste à relever avec F9.
- **Preuve**: moteur.ts l.693-715: la table (600 x 600 m) prend `ink.volume` et n'a pas de `renderOrder`; l.1462: visible dès qu'on est dehors. Three trie les opaques par `material.id` avant la profondeur (WebGLRenderLists.js l.1-32), et `ink.volume` est créé avant les matériaux des tuiles (grand-lieu.ts l.348-371 et 543): la table passe donc avant le sol. Mesure par tampon de profondeur logiciel (480 x 270, Aubrune entière avec ses vrais modèles, 26 endroits, vues de 14 et 28 m): la table occupe en moyenne 0,98 écran, pour 2,68 à 2,70 écrans de points opaques calculés. Dessinée en dernier, elle calcule 0 point aux 26 endroits et le total tombe à 1,70 à 1,72. Sans elle, aucun trou aux 26 endroits. Mesure sans personnages; chiffres dans /tmp/claude-0/s/262238632332/scratchpad/audit/rendu/surdessin.txt.
- **Fichiers à corriger**: `src/rendu/moteur.ts`, `src/rendu/lieu/grand-lieu.ts`
- **Correction proposée**: Donner à la table un `renderOrder` supérieur à celui de tous les volumes opaques (par exemple `this.table.renderOrder = 2`): le test de profondeur l'écarte partout où une tuile la couvre, et elle bouche toujours les trous. L'image ne doit pas changer. Ajouter un test court qui vérifie que la table passe après les tuiles, et relever la passe de scène avec F9 avant et après.
- **Taille**: petite tâche. **Lot**: J
- **Remarque du contrôleur**: Vérifié. moteur.ts l.699 et 710-715: la table prend ink.volume, sans renderOrder. ink.volume est créé dans InkKit, avant les matériaux des tuiles, et le tri opaque de Three passe par material.id avant la profondeur. Aucun tri particulier n'est posé, et je n'ai trouvé ni discard ni gl_FragDepth dans matiere.ts: dessinée en dernier, la table serait bien écartée. La hauteur de la table dans l'essai (-0,7 m) est celle du jeu sur un sol en relief (reglages-relief.ts l.539). Essai relancé: table 0,975 et 0,980 écran, total de 2,68 et 2,70 ramené à 1,70 et 1,72. Le gain en millisecondes sur le PC n'est pas mesuré, et le client dit la version PC fluide. Gravité gardée: le manuel compte le budget en pixels d'abord, c'est un plein écran de nuanceur de sol perdu à chaque image, et la correction est minime.

#### Audio

##### C28. Le réglage « Volume » du carnet ne touche pas la musique, et rien d'autre ne permet de la baisser

- **Effet pour le joueur**: À 0 %, les effets se taisent mais la musique, les jingles et l'air joué à l'instrument continuent au même niveau. Pendant une longue soirée, on ne peut ni baisser ni couper la musique.
- **Preuve**: src/main.ts:126-128 : le curseur appelle seulement sound.setSettings({ master }). Une recherche de « music.setSettings » dans src ne donne aucun appel. La musique a son propre gain (src/audio/musique/regie.ts:135-138) branché sur le bus music. apps/duo/src/main/platform.ts:1069-1072 envoie volumes { master: 1, music: 1 } en dur (« pas encore d'écran de réglages »). Le panneau « Réglages » ouvert depuis le menu du jeu (apps/duo/src/renderer/screens/match.tsx:147-166) ne contient que les commandes et le plein écran.
- **Fichiers à corriger**: `src/main.ts`, `src/interface/carnet/options.ts`, `src/audio/musique/regie.ts`
- **Correction proposée**: Au minimum, faire aussi passer le curseur sur la musique : music.setSettings({ music: défaut x volume, muted: volume === 0 }). Appliquer la valeur au démarrage. Mieux : deux lignes dans le carnet, « Musique » et « Sons ».
- **Taille**: petite tâche. **Lot**: I
- **Remarque du contrôleur**: Vérifié : main.ts:126-128 n'appelle que sound.setSettings({ master }), et aucun appel à music.setSettings n'existe dans src. La régie de musique a son propre gain, branché sur le bus music. L'application envoie des volumes fixes à 1 (platform.ts, gameSettings : « pas encore d'écran de réglages »). interface.md:215 prévoit pourtant un volume pour la musique, les sons et le babil, et son.md:180 un volume de musique séparé. À 0 %, la musique et les jingles continuent, sans autre réglage en jeu que le volume du système.

##### C29. Le morceau de la rivière ne joue jamais : la zone du joueur n'est pas transmise à la musique

- **Effet pour le joueur**: Au bord de la rivière, on entend toujours l'air du bourg. Le morceau composé pour ce lieu (son.md ligne 192, 70 s, 656 Ko livrés) est inaudible dans le jeu.
- **Preuve**: src/main.ts:90-97 : createGameMusic est appelé sans zoneAt. src/audio/musique/regie.ts, contextNow() : zone = options.zoneAt?.(…) ?? null. Les règles « riviere » et « riviere-la-nuit » de musique.json exigent zones ["riviere"], et choix.ts listed() refuse une zone null. Dans donnees/lieux/aubrune/carte.json, les zones s'appellent b, r, v, c, m, f, t (r = « La rivière et le bief »), pas « riviere ».
- **Fichiers à corriger**: `src/main.ts`, `src/audio/musique/donnees/musique.json`
- **Correction proposée**: Passer zoneAt à createGameMusic, calculé à partir des polygones de zones de la carte. Faire nommer « r » par les deux règles (ou traduire r en riviere). Ajouter un test sur le branchement réel.
- **Taille**: petite tâche. **Lot**: I
- **Remarque du contrôleur**: Vérifié : createGameMusic est appelé sans zoneAt (main.ts:90-97), donc la zone vaut toujours null et listed() refuse les règles « riviere » et « riviere-la-nuit ». Ce sont les seules règles qui jouent ce morceau. La carte livrée nomme la zone « r » et non « riviere » : passer zoneAt seul ne suffirait pas. Le README de la musique laissait ce branchement en attente « quand la carte d'Aubrune nommera ses zones » : c'est un oubli, pas une exception. Le test existant injecte la zone à la main et ne voit rien. La demande du client (réponse 72 : un air différent selon les lieux) n'est pas tenue à Aubrune.

#### Monde

##### C30. Le wagon oublié n'existe pas : la quête « Va voir » mène à des rails vides

- **Effet pour le joueur**: Acte 2 : l'objectif dit « Un wagon dort sur la voie de garage », la caméra se pose sur une aiguille nue, le narrateur décrit le lierre, la porte coulissante et les bâtons à la craie, puis Jeanne dit « Tu es entré dans mon wagon ». Il n'y a rien.
- **Preuve**: donnees-src/lieux/aubrune/plan/dehors/mobilier.json:65 (wagon-oublie, type null, modele wagon-old) ; outils/lieu/assembler.ts:212 et 325-334 (un meuble sans type connu est écarté) ; aucun objet wagon-oublie dans donnees/lieux/aubrune/carte.json et aucun modèle wagon-old dans assets/commun/decors/decors.json ; quetes/la-minute-d-ecart.json:172 ; scenes/le-wagon-oublie.json (la caméra vise tw3 pendant 3 s) ; images /tmp/claude-0/s/262238632332/scratchpad/audit/monde/v/tw3.png (toute l'image) et v/wagon.png (la cible 69 ; 93,5 ne montre que la voie).
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `outils/lieu/assembler.ts`, `assets-src/decors/recoltables-aubrune/recoltables.toml`
- **Correction proposée**: Fabriquer le modèle du wagon (porte côté ligne) avec sa fiche de meuble solide, renseigner son type dans le plan, puis refabriquer. Faire échouer « pnpm lieu » quand un meuble du plan est écarté faute de type, au lieu de le taire.
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Vérifié. mobilier.json:65 a le type null; assembler.ts écarte le meuble; aucun objet wagon-oublie dans carte.json, objet le plus proche à 18 m. J'ai refait le rendu à (69 ; 93,5), monde-controle/wagon.png: la vue ne liste aucun objet, et la vignette du collègue au même point ne montre que les deux voies. La quête la-minute-d-ecart (l.172) et la scène le-wagon-oublie (caméra 3 s sur tw3) décrivent bien un wagon. Pas bloquant: l'étape se valide par simple arrivée au point.

##### C31. Le cimetière n'a ni tombes ni dalle des Lacombe

- **Effet pour le joueur**: Acte 3 : le joueur monte lire la dalle et arrive dans un pré vide. Les répliques sur les noms et les fleurs ne correspondent à rien.
- **Preuve**: Image /tmp/claude-0/s/262238632332/scratchpad/audit/monde/v/cimetiere.png (cible 283 ; 73 : herbe, allée et grille seulement). carte.json : 193 cases de terrain « cimetiere » (x 272 à 289, y 67 à 79), aucun objet hors lumignons de fête ; aucun modèle de tombe ni de dalle dans decors.json. quetes/ceux-qui-partent.json:673 « lis la dalle des Lacombe » ; scenes/la-dalle-des-lacombe.json (« Une dalle grise, des dahlias frais... Cinq Lacombe, gravés ») ; mobilier.json:269 parle du lumignon « entre les tombes ».
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `assets-src/decors/recoltables-aubrune/recoltables.toml`, `donnees/commun/meubles/`
- **Correction proposée**: Créer des modèles de stèles (3 ou 4 variantes) et la dalle des Lacombe fleurie au point ci (284 ; 73), poser les rangées le long des allées, vérifier à la planche.
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Vérifié par un nouveau rendu à (280 ; 72), monde-controle/cim.png: allée, herbe, haie et grille, aucune stèle. Près de (284 ; 73), carte.json n'a que des lumignons de fête. L'étape « dalle » (ceux-qui-partent.json:673) envoie pourtant lire une dalle décrite gravée et fleurie. Aucune exception écrite trouvée.

##### C32. Le tunnel est à ciel ouvert : au « fond du tunnel », une voie en plein jour entre les arbres

- **Effet pour le joueur**: Le sommet de l'acte 3, joué à deux avec une lampe, se passe dans une clairière ensoleillée où la voie file librement, sans boîte, sans mur, sans niche.
- **Preuve**: v/tunnel-dessus.png : le tunnel se réduit à la butte (environ x 350 à 377, y 35 à 56) ; au nord la voie continue à l'air libre jusqu'au bord de la carte, alors que le rail ligne-tunnel est marqué tunnel: true dans carte.json. v/tu3.png et v/n-tunnel.png (point tu3, 364 ; 18) : ni voûte, ni niche, ni éboulis. quetes/ceux-qui-partent.json:966 et 1002 ; scenes/la-cachette-d-emile.json (« devant l'éboulis », « la dernière niche », « dans le creux du mur », « Derrière les pierres, la voie continue »).
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/reperes.json`, `donnees-src/lieux/aubrune/plan/dehors/zones.json`, `src/rendu/lieu/lits-de-voie.ts`
- **Correction proposée**: Plan d'abord : faire du tunnel un lieu couvert (intérieur sombre à parois, niches, éboulis au bout) ou prolonger le coteau sur tout le tracé avec une coupe qui découvre les joueurs, et ne plus dessiner la voie au nord de l'éboulis.
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Vérifié sur les images de dessus et au point tu3, et dans les données: ligne-tunnel va de (362 ; 52) à (364 ; 0) avec tunnel: true, mais la butte ne couvre qu'une courte partie. Les points tu1 (y 36) et tu3 (y 18) sont dehors, sans voûte, niche ni éboulis, et la voie file vers le nord. Dans le rendu, l'indicateur tunnel ne sert qu'à supprimer le ballast et à placer la tranchée: rien ne couvre le lieu. La scène la-cachette-d-emile décrit l'inverse.

##### C33. La guérite du cantonnier n'existe pas

- **Effet pour le joueur**: Le joueur suit le marqueur le long de la courbe, atteint un endroit nu et lit la description d'une cabane absente.
- **Preuve**: v/guerite.png (cible 326 ; 90,5 : friche rocheuse et rails). Objet le plus proche du point te2 : un réverbère à 21,4 m. plan/dehors/reperes.json:76 ; quetes/ceux-qui-partent.json:930 « jusqu'à la guérite du cantonnier » ; scenes/la-guerite.json (« Une guérite de cantonnier. Sur l'étagère, une gamelle, un sifflet... Au mur, la consigne »).
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `assets-src/decors/recoltables-aubrune/recoltables.toml`
- **Correction proposée**: Créer la guérite (petit abri de pierre, porte ouverte, étagère) et la poser au bord de la courbe en (326 ; 91), hors du ballast.
- **Taille**: petite tâche. **Lot**: K
- **Remarque du contrôleur**: Vérifié: aucun objet à moins de 21,5 m de (326 ; 90,5), aucun modèle de guérite, image de la friche et des rails nus. L'objectif de quête (ceux-qui-partent.json:930) et la scène la-guerite décrivent un abri avec étagère, gamelle et consigne au mur.

##### C34. Lieux nommés du plan sans aucun décor : balles de foin, ruches, croix de chemin, et une route qui finit en plein pré

- **Effet pour le joueur**: Martial part s'asseoir à une croix qui n'existe pas, la route sud ne mène à rien, et la ferme n'offre ni foin ni ruches à découvrir.
- **Preuve**: plan/dehors/reperes.json:54 (foin), 58 (ruches), 61 (croix_p). Images p1.png sous v/.. : /tmp/claude-0/s/262238632332/scratchpad/audit/monde/p1.png, vignettes « foin », « ruches » (chemin et herbe seuls) et « croix » (la vieille route s'arrête net dans le pré, sans croix ni barrière). chemins.json:91 promet une croix et une barrière de pré ; dialogues/martial-quotidien.json:405 (« je descends à la croix de chemin... Je m'assois »). Objet le plus proche : 23 m (foin), 27,5 m (ruches), 11 m (croix).
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `donnees-src/lieux/aubrune/plan/dehors/reperes.json`
- **Correction proposée**: Poser la croix de pierre avec sa barrière de pré et un siège, des balles de foin au pré fs3 et un rucher au bord du chemin des Champs ; ou retirer le repère et la réplique.
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Vérifié: objets les plus proches à 23 m (foin), 27,5 m (ruches) et 11 m (croix); la route pavée s'arrête net dans le pré. Le cas de la croix porte la gravité: outre la réplique de Martial (martial-quotidien.json:405), une carte postale du carnet la décrit (donnees/commun/carnet/carte-croix-de-chemin.json) et la barrière promise dans chemins.json manque. Foin et ruches seuls seraient mineurs: ce ne sont que des noms de repères, et l'audit du 11 novembre recommandait de retirer l'activité des balles de foin.

##### C35. Grands vides à la ferme : des cadres entiers d'herbe unie, sans rien à voir ni à faire

- **Effet pour le joueur**: En acte 3, traverser la rive sud donne des écrans successifs identiques d'herbe, pendant des dizaines de secondes de marche (1,5 m/s).
- **Preuve**: /tmp/claude-0/s/262238632332/scratchpad/audit/monde/m1.png, vignettes 273_182, 310_165, 151_179 et 220_190 ; p4.png « noyer2 » (au pied du Gros Noyer). Comptage sur carte.json hors objets conditionnels : rectangle x 262 à 334, y 150 à 204 (3 888 m²) : 0 objet ; rectangle x 130 à 182, y 160 à 204 (2 288 m²) : 1 objet (gros chêne). La caméra montre environ 18 x 13 m. Règle CLAUDE.md « Grandes mais jamais vides » (2026-12-05) enfreinte, aucun vide voulu écrit.
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `donnees-src/lieux/aubrune/plan/dehors/nature.json`, `donnees-src/lieux/aubrune/plan/dehors/sols.json`
- **Correction proposée**: Sur le plan, meubler le pré bas et le pré aux foins (haies de parcelle, meules, abreuvoir, charrette, bêtes, ruches, trouvailles) avec au moins une chose par cadre de 18 x 13 m, ou réduire la zone praticable.
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Recalculé: 0 objet dans le rectangle x 262 à 334, y 150 à 204, et 1 dans x 130 à 182, y 160 à 204. Mon passage du script sans les repères invisibles donne environ 8 190 cases accessibles d'un seul tenant sans objet dans le cadre. Rendu refait à (298 ; 175): herbe et deux arbres en bordure. Règle « Grandes mais jamais vides » enfreinte, aucun vide voulu écrit trouvé pour Aubrune. À nuancer: le calcul ignore les arbres d'habillage, les insectes et les fleurs, et les vignettes 151_179 et 220_190 montrent des arbres ou un champ; 273_182 et 310_165 suffisent à la preuve.

##### C36. Ligne morte et abords du tunnel : de grandes plages de gravier sans rien

- **Effet pour le joueur**: Le long de la courbe de l'acte 3, le joueur peut s'écarter dans une étendue nue où l'écran ne montre que du gravier.
- **Preuve**: m1.png vignette 370_84 et m2.png vignette 317_73 (aplat beige sur tout le cadre) ; p5.png « bord-est ». Rectangle x 318 à 384, y 58 à 100 (2 772 m², praticable d'après le parcours en largeur depuis le quai) : un seul objet, un point de fouille. Règle « Grandes mais jamais vides » enfreinte.
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/zones.json`, `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`
- **Correction proposée**: Resserrer la zone praticable autour de la voie (talus, éboulis) et poser le long de la courbe les restes de la Compagnie prévus (poteaux, traverses empilées, signal carré rouillé, qui manque aussi au point te4).
- **Taille**: vrai morceau. **Lot**: K
- **Remarque du contrôleur**: Recalculé: un seul objet (fouille-courbe) dans x 318 à 384, y 58 à 100, dont 2 379 cases de friche rocheuse. Le parcours en largeur depuis le quai, verrous levés, atteint deux poches vides de 946 et 749 cases. Les vignettes 370_84 et 317_73 montrent un aplat de gravier. Le signal carré du point te4 manque aussi. La zone se trouve sur le trajet de l'acte 3, sans vide voulu écrit.

##### C37. La pendule du quai est sur le mur opposé au quai, cachée contre le fournil

- **Effet pour le joueur**: La pendule au coeur de l'histoire (arrêtée, puis réparée) ne se voit pas depuis le quai : on donne rendez-vous au pied d'un objet invisible.
- **Preuve**: donnees/lieux/aubrune/batiments/halte.json : option piece « pendule », facade « est » (la raison écrite dit « côté quai »). La halte est en x 215 à 225 et le quai s'arrête à son côté ouest ; le fournil commence en x 229. v/est270.png : le cadran n'apparaît que dans la fente de 4 m entre halte et fournil. v/pendule.png (caméra du jeu au point « pendule arrêtée sur 5 h 12 », 212 ; 100,5) et halte-90 dans p7.png : aucun cadran visible. quetes/la-minute-d-ecart.json:1008 « sur le quai, à deux, au pied de la pendule ».
- **Fichiers à corriger**: `donnees/lieux/aubrune/batiments/halte.json`, `assets-src/decors/batiments-aubrune/`
- **Correction proposée**: Passer la pendule sur la façade ouest (côté quai, au-dessus ou à côté de l'auvent) ou la monter sur un mât au bout du quai, puis régénérer le modèle et regarder aux quatre angles.
- **Taille**: petite tâche. **Lot**: K
- **Remarque du contrôleur**: Vérifié: halte.json pose la pendule sur la façade est alors que le quai (x 185 à 212) est à l'ouest de la halte (x 215 à 225); la raison écrite « côté quai » est fausse. Le cadran n'apparaît que dans la fente entre halte et fournil (est270.png). Rendus refaits depuis le quai, au lacet normal et à 225 degrés: aucun cadran, et aucun autre objet pendule dehors sur le quai. Tourner la caméra n'y change rien, alors que l'objectif du dénouement donne rendez-vous au pied de la pendule.

#### Plaisir de jeu

##### C38. L'acte 2 s'arrête pendant plus d'une journée sur six radis que rien n'a annoncés

- **Effet pour le joueur**: L'histoire se fige pour les deux joueurs en même temps. Une case oubliée ou un radis vendu ajoute jusqu'à 4 jours de jeu, soit plus d'une heure réelle si on ne dort pas tôt.
- **Preuve**: quetes/la-minute-d-ecart.json:829 (commande-jardin) exige 6 radis. L'étape de semis de l'acte 1 (quetes/le-train-de-5h12.json:403, potager) se valide avec une seule case semée (count: 1) et ne parle pas de la suite. Sans eau, un radis met 4 jours et donne 1 radis (donnees/commun/cultures/radis.json, stages 2+2, part arrosée 0): les 6 graines donnent 6 radis pile. Aucun commerce n'en vend: l'épicerie les achète seulement (commerces/epicerie-ferrand.json, bloc buys, ligne 160). Journal du robot (.atelier/robot/journal.txt, lignes 123, 132, 140, 153): commande lue J5 11 h 53, « 0 radis sur 6 » J5 18 h 24 et J6 9 h 18, franchie J7 9 h 31. Aucune étape d'histoire le jour 6. À 125 s par heure de jeu, cela fait au moins 26 minutes réelles, même en se couchant dès 15 h. Firmin dit pourtant « Ce qui manque partira au train suivant » (dialogues/firmin-commande.json).
- **Fichiers à corriger**: `donnees/lieux/aubrune/quetes/la-minute-d-ecart.json`, `donnees/lieux/aubrune/quetes/le-train-de-5h12.json`, `donnees/commun/cultures/radis.json`
- **Correction proposée**: Demander dès l'acte 1 « Sème les six graines, il en faudra six » (count: 6) et ramener la commande à 4 radis pour garder une marge. Avec l'arrosoir, l'attente tombe à 2 jours.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Vérifié: étape potager validée avec count 1, commande-jardin exige 6 radis, stades 2+2 (4 jours à sec) avec 1 radis par case, aucun commerce n'en vend. Le journal montre la commande lue J5 11 h 53 et franchie J7 9 h 31, sans autre étape principale ouverte. robot-histoire.md (section 5) signalait déjà cette « attente sans rien à faire » et demandait de prévenir dès l'étape potager: rien n'a été fait. Nuance: le duo peut employer ce temps à gagner les 150 € de la cuisine, et les graines se rachètent à 0,20 €. Ce n'est pas une impasse.

##### C39. Un potager parfaitement arrosé bloque la commande: les radis croquants ne comptent pas comme radis

- **Effet pour le joueur**: Le duo qui soigne le mieux ses radis, ou qui a de la pluie du semis à la maturité, arrive chez Firmin les bras pleins et rien ne se passe. Il doit ressemer en arrosant moins bien. Rare aujourd'hui faute d'arrosoir, ce sera courant dès que l'arrosoir existera.
- **Preuve**: donnees/commun/cultures/radis.json, qualities: une part arrosée de 1 donne 2 radis-croquant, un autre objet que radis. src/simulation/quetes/conditions.ts:57-63 (case deliver) compte l'objet exact avec countHeld(c.item). L'étape commande-jardin (quetes/la-minute-d-ecart.json:829-838) demande radis. Même exigence exacte dans dialogues/odette-radis-merci.json:14 (4 radis, avec les carottes pour secours).
- **Fichiers à corriger**: `donnees/commun/cultures/radis.json`, `src/simulation/quetes/conditions.ts`, `donnees/lieux/aubrune/quetes/la-minute-d-ecart.json`, `donnees/lieux/aubrune/dialogues/odette-radis-merci.json`
- **Correction proposée**: Quand un objet est demandé, accepter aussi sa version de belle qualité (règle générale dans deliver et item_in_bag, lien déclaré dans la fiche de l'objet), avec un test sur une récolte entièrement arrosée.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Vérifié: qualityOf (potager.ts:253) donne radis-croquant quand tous les jours sont arrosés, et le cas deliver (conditions.ts) compte l'objet exact radis. Aucun autre chemin n'accepte le croquant. C'est possible dans le jeu livré: la pluie marque toutes les cases, et deux jours pluvieux de suite suffisent à la maturité (2 points par jour), donc les six radis deviennent croquants ensemble. Rare sans arrosoir, mais la commande principale est alors refusée sans explication et il faut ressemer. À corriger avec l'arrosoir, sinon le défaut devient courant.

##### C40. Premier jour: 13 minutes réelles sans rien à faire pour les deux joueurs

- **Effet pour le joueur**: Dès le premier quart d'heure, l'objectif dit d'aller dormir alors qu'il fait grand jour et que les lits sont refusés. Les deux joueurs tournent dans le village sans outil, au moment où ils décident si le jeu leur plaît.
- **Preuve**: Journal du robot: arrivée J2 8 h 00, étape nuit-pension lue J2 8 h 44 (ligne 32), coucher permis à 15 h (donnees/commun/reglages.json:19, sleepFrom 900). 6 h 16 de jeu x 125 s = 783 s, soit 13 minutes. À ce moment il n'y a ni outil (étape outils placée après la nuit, quetes/le-train-de-5h12.json:210), ni canne, ni petite demande (demandes.json, firstDay 3), ni autre étape ouverte. L'objectif « Va souper » (ligne 155) tombe à 8 h 37 du matin. Le lendemain, premiere-nuit est lue à 10 h 19 (ligne 59 du journal, étape ligne 531): 4 h 41, soit 9,8 minutes, sans autre étape. Aucune commande ne fait avancer l'heure. Détail: nuit-pension se valide par need_at_least sleep 95 (ligne 187 et suivantes), donc une sieste d'environ 2 minutes d'un seul joueur la franchit le matin même, sans que le jeu le dise.
- **Fichiers à corriger**: `donnees/lieux/aubrune/quetes/le-train-de-5h12.json`, `donnees/commun/reglages.json`, `donnees/lieux/aubrune/demandes.json`
- **Correction proposée**: Ouvrir l'étape outils de Basile dès le premier matin, en parallèle du souper et de la nuit, et permettre le coucher à deux sans heure minimale quand une étape demande de dormir.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Vérifié pour le premier jour: nuit-pension lue J2 8 h 44, coucher à deux permis à 15 h, étape outils placée après la nuit, demandes à partir du jour 3, aucune autre étape ouverte: 783 s. L'objectif « Va souper » tombe bien à 8 h 37 du matin. La sieste débloque l'étape en 2 minutes environ (6 points par minute réelle, seuil 95), mais le texte annonce 15 h. Trois exagérations à corriger: les lits ne sont pas refusés le jour (sieste permise); on peut visiter, cueillir et acheter un filet; le lendemain à 10 h 19 le duo a outils, besace, potager et demandes possibles, donc ce second creux n'est pas « sans rien à faire ». Seul le premier jour justifie la gravité.

##### C41. Trois scènes de 5 h 12 font veiller tout le monde dans un village endormi, sans dire qu'on peut dormir

- **Effet pour le joueur**: Le duo qui suit la consigne attend 17 minutes dans le noir, trois fois. Celui qui dort a 25 secondes pour arriver, sans le savoir: s'il traîne, la scène est remise au lendemain.
- **Preuve**: quetes/ceux-qui-partent.json: lignes 206 (« Veille jusqu'à 5 h 12 »), 1255 (« soyez debout ») et 1361 (« à 5 h 12 »). Journal du robot: pose-longue lue J7 10 h 48 (ligne 179), veillee J10 18 h 49 (267), depart J11 9 h 40 (279), soit 38, 22 et 41 minutes réelles d'attente au plus jusqu'à 5 h 12. De 21 h à 5 h 12, habitants couchés et commerces fermés (épicerie 21 h, café 22 h): 8 h 12 x 125 s = 17 minutes par nuit, 51 minutes sur trois nuits. Le code admet pourtant 60 minutes de retard (src/simulation/quetes/reglages.ts:46, src/simulation/scenes/lecteur.ts:440-443) et le coucher à deux réveille à 6 h (src/simulation/noyau/horloge.ts:48-51): il reste 12 minutes de jeu, 25 secondes réelles, pour rejoindre le point (45 m de l'épicerie à la barrière). Aucun texte d'objectif ne le dit.
- **Fichiers à corriger**: `donnees/lieux/aubrune/quetes/ceux-qui-partent.json`, `src/simulation/noyau/horloge.ts`, `src/simulation/quetes/reglages.ts`
- **Correction proposée**: Quand une scène de 5 h 12 est attendue, le coucher à deux réveille à 5 h 00, et l'objectif le dit: « Couchez-vous, le réveil sonnera à 5 h ». Veiller reste possible.
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: Vérifié: les trois scènes ont un déclencheur à 312 avec reach des deux joueurs, la tolérance est de 60 minutes et skipToMorning réveille à 360, donc la scène reste jouable de 6 h 00 à 6 h 12 (25 s réelles). Les objectifs disent « Veille jusqu'à 5 h 12 » et « soyez debout »; aucun ne parle de dormir. Le robot a veillé trois fois (« nuit blanche »). Nuances: guetter est voulu par le cahier et la nuit se joue (pêche, café jusqu'à 22 h); depuis la maison, le trajet est court (13,5 m jusqu'à la barrière, 34 m jusqu'au quai), donc 25 s suffisent si on le sait. Le défaut réel est l'attente imposée trois fois par la consigne.

##### C42. Les scènes à deux de l'histoire principale n'ont aucun geste à deux, et les leviers n'ont aucun choix

- **Effet pour le joueur**: Les moments écrits pour le couple se regardent au lieu de se jouer. Remonter le toit ou aiguiller la voie revient à se tenir au bon endroit, et l'énigme où il fallait se parler se résout toute seule.
- **Preuve**: Script de lecture sur donnees/lieux/aubrune/scenes: les 7 scènes avec attente des deux joueurs mais sans aucun champ gesture sont le-toit, les-leviers, la-pendule-repart, la-trappe, la-cachette-d-emile, la-repetition et l-autorail-creme, toutes de l'histoire principale. Elles attendent seulement que chacun soit à un point. Dans le-toit.json (lignes 30 et 42) et la-trappe.json (lignes 30 et 42), les deux rôles ont le même point, hd. Dans les-leviers.json, les attentes (lignes 13 et 96) demandent d'être à po ou pg0, puis deux fois à po; aucun levier n'est à choisir et le narrateur donne la solution, alors que le cahier 6.3 annonce une combinaison à trouver en se parlant. Les suites secondaires et les fêtes utilisent déjà gesture.
- **Fichiers à corriger**: `donnees/lieux/aubrune/scenes/les-leviers.json`, `donnees/lieux/aubrune/scenes/le-toit.json`, `donnees/lieux/aubrune/scenes/la-trappe.json`, `donnees/lieux/aubrune/scenes/la-pendule-repart.json`, `donnees/lieux/aubrune/scenes/l-autorail-creme.json`
- **Correction proposée**: Ajouter aux données un geste tenu ou simultané par rôle dans ces 7 scènes (le moteur sait le faire). Dans un second temps, donner un vrai choix aux leviers: dehors on voit le bras, dedans on tire, une erreur fait seulement rire.
- **Taille**: vrai morceau. **Lot**: A
- **Remarque du contrôleur**: Vérifié dans les 7 scènes: les attentes ne contiennent que des reach, sans gesture; le-toit et la-trappe donnent le même point hd aux deux rôles. Dans les-leviers, le narrateur tire les leviers à la place du joueur, alors que le cahier 6.3 veut qu'on se parle « pour trouver la bonne combinaison ». ecriture-actes-2-3.md (section 8, point 1) l'expliquait par une limite du moteur; elle est levée (scene.ts:108) et les suites secondaires utilisent ce champ. Nuance: les rôles reçoivent bien des répliques différentes. L'écart au contrat est net pour les leviers et l'autorail, plus léger pour les autres scènes.

##### C43. Une conversation d'histoire n'est vue que par un joueur, et l'autre ne peut pas la relire au carnet

- **Effet pour le joueur**: Si les joueurs se répartissent les tâches, celui qui n'a pas parlé reçoit une ligne « Étape franchie » et perd une partie de l'intrigue. Pour tout suivre, il doit marcher derrière l'autre et n'a alors rien à faire.
- **Preuve**: Script de lecture des trois quêtes principales: sur 42 conditions talked, 38 portent sur un dialogue lié à une étape « ouverte », soit 190 répliques. Dès que l'un finit, la mémoire passe à « fait » pour le duo et le dialogue ne se propose plus à l'autre (exemple: honorine-confidence, 8 répliques, la vérité sur Émile). Chaque joueur ne voit que sa propre conversation (src/interface/index.ts:245, talkView du joueur local). Le cahier-des-charges.md:497 et CA-32 (ligne 942) promettent que l'autre « retrouve la scène au carnet, à relire ». La fonction seenScenes (src/simulation/quetes/lecture.ts:217) existe mais n'est appelée que par tests/quetes.test.ts:121; rien dans src/interface ne l'utilise, et elle ne couvre que les scènes, pas les dialogues.
- **Fichiers à corriger**: `src/simulation/quetes/lecture.ts`, `src/interface/carnet/quetes.ts`, `src/interface/index.ts`
- **Correction proposée**: Ajouter à l'onglet Quêtes une rubrique « Déjà raconté » qui réaffiche les scènes vues et les dialogues d'histoire terminés par l'un ou l'autre.
- **Taille**: vrai morceau. **Lot**: C
- **Remarque du contrôleur**: Recompté: 42 conditions talked, 38 sur un dialogue « ouvert », 190 répliques. honorine-confidence a once null et se ferme dès que l'étape passe à « fait »; talkView ne lit que le joueur local. seenScenes n'est appelée nulle part dans src/interface et aucun onglet du carnet ne propose de relecture. CA-32 et cahier 4.10 promettent la scène « relisible au carnet »; la matrice des critères note cette relecture comme jamais testée, en réalité elle n'existe pas. Nuance: la promesse écrite vise les scènes, l'étendre aux dialogues est une lecture raisonnable de la même phrase (« une étape franchie par l'un »).

### Mineurs (33)

#### Quêtes

##### C44. Jouer le concert un samedi fait partir Rosalie alors que son train est à quai

- **Effet pour le joueur**: La locomotive reste à quai jusqu'à 14 h 40 sans sa mécanicienne. Ce samedi-là on ne peut plus lui acheter le pot de confiture que demandent Honorine et Léon; hors été et automne, sans mûres, ces deux étapes attendent une semaine de plus.
- **Preuve**: scenes/le-concert-du-quai.json met « aubrune.train.en-gare » à false à la fin; habitants/rosalie.json la fait partir sur cette valeur. Le même fait est tenu par train-du-samedi (10 h 04 à 14 h 40). Simulation T8, samedi, concert commencé peu après 10 h 10: avant, en-gare true et Rosalie présente; après, à 10 h 28, en-gare false, Rosalie absente, alors que l'événement train-du-samedi est toujours en cours.
- **Fichiers à corriger**: `donnees/lieux/aubrune/scenes/le-concert-du-quai.json`
- **Correction proposée**: Donner au concert son propre fait de présence, ou n'écrire false que si le train du samedi n'est pas en cours.
- **Taille**: petite tâche. **Lot**: A
- **Remarque du contrôleur**: T8 relancé: samedi, après le concert, en-gare passe à false à 10 h 28 et Rosalie est absente, alors que train-du-samedi est toujours en cours (rame à quai jusqu'à 14 h 40). La scène écrit bien false à la fin et rosalie.json la fait partir sur cette valeur. La vente de confiture (rosalie-confiture) est donc perdue ce jour-là. Cas étroit, sans blocage: mineur.

##### C45. Fête manquée ou inachevée: le carnet demande toute l'année une chose impossible

- **Effet pour le joueur**: Les joueurs vont à un rendez-vous annoncé au présent et ne trouvent personne, ou portent des fleurs à un Firmin muet, pendant 55 jours de jeu, et cela pour jusqu'à quatre suites à la fois.
- **Preuve**: Les suites de fête s'ouvrent à 10 h même si personne n'y va, et restent ouvertes. Simulation T7: fête du 13 printemps manquée; le 6 de l'été le carnet affiche encore « C'est la fête des barrières fleuries: retrouve ta moitié au passage à niveau, Firmin vous y attend ». Simulation U4: ouverture jouée, le lendemain avec 3 coquelicots et 3 radis en poche: le carnet dit « porte trois coquelicots à Firmin », Firmin et Honorine n'en parlent pas et rien n'est pris (leurs dialogues exigent la fête commencée). Le retour l'an suivant est voulu (ecriture-fetes.md:11), mais aucun texte ne le dit au joueur.
- **Fichiers à corriger**: `src/simulation/quetes/lecture.ts`, `donnees/lieux/aubrune/quetes/la-fete-des-barrieres-fleuries.json`, `donnees/lieux/aubrune/quetes/la-nuit-des-lumignons.json`, `donnees/lieux/aubrune/quetes/le-concours-de-la-soupe.json`, `donnees/lieux/aubrune/quetes/la-veillee-d-hiver.json`
- **Correction proposée**: Ajouter aux suites liées à un événement un texte de repos affiché par journal() hors de la fête (« La fête est passée: elle revient le 13 du printemps ») et ne plus les proposer au suivi entre-temps.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: T7 relancé: une semaine après la fête, le carnet dit encore « C'est la fête des barrières fleuries: retrouve ta moitié... ». journal() affiche l'objectif brut des étapes ouvertes, sans regarder l'événement. Les dialogues de fête exigent « event_is begun », donc Firmin et Honorine n'en parlent plus. ecriture-fetes.md prévoit bien que la suite reprenne l'an suivant, mais aucun texte affiché au joueur ne le dit. Consigne trompeuse, sans perte: mineur.

##### C46. Le livre de cuisine de Colette peut être perdu alors que l'étape est validée

- **Effet pour le joueur**: Colette prend les deux œufs et le cadeau n'arrive jamais. Avec les poches pleines, elle promet même de le garder. Il reste à l'acheter 12 euros chez Odette, sans savoir qu'on aurait dû le recevoir.
- **Preuve**: dialogues/colette-oeufs-merci.json: le don est au nœud a2, après la réplique a1, mais l'étape oeufs (les-lettres-en-retard.json:316) se valide dès qu'on parle à Colette avec deux œufs, et le dialogue n'est plus jouable ensuite. Simulation T1b: cas normal, livre reçu 1; fermeture à a1: étape validée, livre 0; poches pleines: Colette dit garder le don (nœud don-sans-place), livre 0, et il n'est plus proposé dans les conversations suivantes; étape repas ouverte en même temps: colette-repas parle à la place, les œufs sont pris, livre 0.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/colette-oeufs-merci.json`, `donnees/lieux/aubrune/quetes/les-lettres-en-retard.json`
- **Correction proposée**: Déplacer le give_item du livre dans le onDone de l'étape oeufs: le moteur y attend déjà qu'il y ait de la place. Contrôle à ajouter: aucun don dans un dialogue rejouable ouvert par une étape « deliver ».
- **Taille**: petite tâche. **Lot**: B
- **Remarque du contrôleur**: T1b relancé: livre reçu en cas normal, 0 livre si l'on ferme sur a1, si les poches sont pleines (Colette dit garder le don, jamais reproposé), ou si colette-repas (60) masque colette-oeufs-merci (57) pendant que l'étape prend les œufs. Ce dernier cas ne demande aucune fausse manœuvre. L'étape donne tout de même la recette de la tarte, et le livre reste en vente à l'épicerie: mineur.

#### Textes

##### C47. Des euros dans un courrier de 1987 (dette de Marthe et reçu d'Honorine)

- **Effet pour le joueur**: L'euro n'existait pas en 1987. L'anachronisme saute aux yeux au milieu de la quête des lettres en retard, dont le ressort est justement la date du courrier.
- **Preuve**: donnees/lieux/aubrune/dialogues/marthe-dette.json:19 (« Mon enveloppe. Et mes quatre euros vingt ») ; honorine-interets-merci.json:48 et honorine-interets-sinon-confiture.json:56 (« quatre euros vingt ») ; honorine-interets.json n1 (« quatre, et vingt. Le compte y est. Pour 1987. »). L'enveloppe dort dans le sac plombé depuis le 14 octobre 1987 (scène le-sac-postal), et le même jeu parle de francs et de centimes pour cette époque (firmin-consigne « franc de garde », firmin-photo « Dix centimes »).
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/marthe-dette.json`, `donnees/lieux/aubrune/dialogues/honorine-interets.json`, `donnees/lieux/aubrune/dialogues/honorine-interets-merci.json`, `donnees/lieux/aubrune/dialogues/honorine-interets-sinon-confiture.json`, `docs/jeux/jeu-1/refonte/cahier-des-charges.md`
- **Correction proposée**: Remplacer par « quatre francs vingt » dans les dialogues (et « Le compte y est. En francs. »), puis à la ligne 695 du cahier. Vérifier les sources d'écriture avant de refabriquer.
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Relu: marthe-dette n1 (« mes quatre euros vingt »), les deux reçus d'Honorine et honorine-interets n1 (« Le compte y est. Pour 1987. »). Le sac est daté du 14 octobre 1987 (le-sac-postal.json:67). La même quête exige un « franc de garde », une pièce « d'époque » (firmin-consigne) que Firmin date de 1987 (firmin-consigne-merci:24): la contradiction est donc interne au jeu. Réserve: la ligne 695 du cahier validé écrit « quatre euros vingt », mais sans raison donnée, donc ce n'est pas une exception motivée; la corriger passe par le manager et l'historique du cahier. Aucun effet sur la quête, d'où mineur.

##### C48. Paulin dit avoir signé le registre à son arrivée, alors que la quête consiste à le faire signer

- **Effet pour le joueur**: Le couple a livré six pierres pour obtenir cette signature, et Paulin raconte l'inverse à la Veillée.
- **Preuve**: paulin-fete-premier-train.json:100 « On a signé le registre en arrivant, Margot et moi. Lignes dix-huit et dix-neuf. » Or la quête ceux-qui-partent, étape gue, dit « Paulin ne signera pas tant que sa charrette ne passe pas le gué » ; scène le-train-des-cinq « Reste à les faire signer » ; paulin-gue a2 « Ton registre, par contre: donne. »
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/paulin-fete-premier-train.json`
- **Correction proposée**: Réécrire : « On a signé après le gué. Pas avant. Margot sur la ligne dix-huit, moi la dix-neuf... »
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Relu: paulin-fete-premier-train l3 (« On a signé le registre en arrivant ») contredit paulin-gue (« Six pierres plates, des grèves, et je signe ton papier. Pas avant. » puis « Ton registre, par contre: donne. ») et la fin de le-train-des-cinq (« Reste à les faire signer »). À la même fête, Margot s'étonne que le duo ait fait signer Paulin (margot-fete-premier-train:81). Réplique d'ambiance, sans effet sur le jeu.

##### C49. Achille, 38 ans, parle comme s'il pétrissait depuis trente ans

- **Effet pour le joueur**: Contradiction d'âge visible pour qui vient de lui rendre sa lettre d'enfant.
- **Preuve**: achille-souvenir-tenue.json:18 « Le mien a la farine de trente ans dedans » ; achille-fete-premier-train.json:81 « Je pétris à cette heure-là, dos à la voie. Trente ans que je le rate d'un dos. » Sa lettre au Père Noël (achille-noel, « 8 ans », dans le sac du 14 octobre 1987) et le cahier des charges ligne 629 (38 ans) en font un enfant de 8 ans il y a trente ans.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/achille-souvenir-tenue.json`, `donnees/lieux/aubrune/dialogues/achille-fete-premier-train.json`
- **Correction proposée**: « la farine de quinze ans dedans » ; « Toutes les nuits, je le rate d'un dos. »
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Relu: achille-souvenir-tenue:18 et achille-fete-premier-train:81. Le cahier lui donne 38 ans et sa lettre au Père Noël, du sac de 1987, est signée « Achille, 8 ans ». Pétrir la nuit depuis trente ans le ferait commencer à 8 ans; achille-apprenti:33 dit d'ailleurs chercher un apprenti « depuis quinze ans ». Le tablier seul pourrait être hérité, la réplique de la fête non. Détail discret: mineur.

##### C50. Le sifflet du samedi n'a pas la même mélodie au carnet et dans la bouche de Rosalie

- **Effet pour le joueur**: Rosalie offre l'air, et la fiche du carnet ouverte juste après la contredit.
- **Preuve**: donnees/commun/carnet/air-sifflet-du-samedi.json:11 « Deux coups de sifflet, une note longue » ; rosalie-don-sifflet.json:24 « Trois coups et un long: le sifflet du samedi. »
- **Fichiers à corriger**: `donnees/commun/carnet/air-sifflet-du-samedi.json`, `donnees/lieux/aubrune/dialogues/rosalie-don-sifflet.json`
- **Correction proposée**: Correction inversée par le contrôle: garder le carnet, qui est conforme à son.md, et changer rosalie-don-sifflet.json: « Deux coups et un long ».
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Contradiction confirmée: carnet « Deux coups de sifflet, une note longue », Rosalie « Trois coups et un long ». Mais la correction proposée est à l'envers: docs/jeux/jeu-1/refonte/son.md:229 décrit l'air livré comme « deux brèves et une longue, que le sifflet double ». Le carnet est donc juste (air non réécouté); c'est rosalie-don-sifflet.json:24 qu'il faut changer: « Deux coups et un long ».

##### C51. Faute de français chez Armand : « cent millions d'ans »

- **Effet pour le joueur**: Faute visible, dans la bouche de l'instituteur.
- **Preuve**: armand-quotidien.json:88 « Elle a cent millions d'ans. » (ailleurs le même personnage dit « Cent cinquante millions d'années », armand-souvenir-adore).
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/armand-quotidien.json`
- **Correction proposée**: « Elle a cent millions d'années. »
- **Taille**: petite tâche. **Lot**: G
- **Remarque du contrôleur**: Texte exact à armand-quotidien.json:88, réplique qui revient dans la tournante. L'usage demande « cent millions d'années », et le même Armand dit « Cent cinquante millions d'années » dans armand-souvenir-adore:27. Rien dans la réplique n'indique un effet voulu. Tournure maladroite plus que faute lourde: mineur.

#### Économie

##### C52. Panier de légumes de Margot sans limite pendant « La guerre de la soupe »: argent infini par simple conversation

- **Effet pour le joueur**: En laissant les deux soupes non livrées, 27 conversations de quelques répliques remplissent le plafond de Colette (85 € par jour), chaque jour: plus de la moitié de l'étage de la maison en une semaine, sans pêcher ni cultiver. Un duo peut le découvrir sans le chercher, puisque Margot redonne un panier dès qu'un légume manque.
- **Preuve**: dialogues/margot-legumes.json: "once": null, ouvert tant que l'étape legumes, soupe-colette ou soupe-odette est ouverte. Il redonne 1 carotte, 1 poireau et 1 pomme de terre dès qu'il manque un des trois dans le sac du joueur (nœud tri). Vérifié dans le moteur: six conversations le même jour, en retirant à chaque fois la seule pomme de terre du sac (à confier à l'autre joueur ou à poser dans un coffre): 6 carottes et 6 poireaux, revendus 13,80 € à Colette. Chaque passage vaut 3,20 € au café (1,10 + 1,20 + 0,90) et la suite n'a pas de date limite. Le test « rien de gratuit ne se revend » (tests/commerces-aubrune.test.ts:327) ne contrôle que les étals et les dialogues payants. margot-panier.json (concours de la soupe) a la même forme, avec la carotte comme seul verrou, limitée au jour de fête.
- **Fichiers à corriger**: `donnees/lieux/aubrune/dialogues/margot-legumes.json`, `donnees/lieux/aubrune/dialogues/margot-panier.json`, `tests/commerces-aubrune.test.ts`
- **Correction proposée**: Retenir un fait daté par joueur (un panier par joueur et par jour, avec days_since pour la suite de la soupe si elle est ratée ou mangée), ou envoyer vers l'étal après le premier panier. Étendre le test à tout dialogue répétable qui donne un objet rachetable sans écrire de fait qui le referme.
- **Taille**: petite tâche. **Lot**: F
- **Remarque du contrôleur**: Vérifié et rejoué dans le moteur: six conversations le même jour donnent 6 carottes et 6 poireaux, revendus 13,80 € à Colette. margot-legumes.json a "once": null et aucun fait ne le referme tant qu'une des deux soupes n'est pas livrée. Le test « rien de gratuit ne se revend » ignore bien les dialogues sans paiement. Gravité baissée: il faut retarder exprès la livraison des soupes et enchaîner environ 27 conversations par jour, le plafond de Colette (85 €) borne le gain, et personne n'est lésé dans un jeu coopératif. margot-panier est encore plus borné (jour de fête seulement). La correction doit garder le rattrapage voulu: Margot dit « si la soupe rate, reviens ».

##### C53. La moitié des plats commandés paient moins que leurs ingrédients livrés crus, au contraire de la règle écrite dans la table

- **Effet pour le joueur**: Le duo pêche une perche et deux goujons, réussit un mini-jeu de 20 s, puis touche 9,00 € là où les poissons crus en valaient 11,80 le jour même au café. Les recettes les plus élaborées, tirées d'un livre à 12 €, sont celles qui font perdre de l'argent.
- **Preuve**: commandes/cuisine.json:5 affirme « Un plat rapporte plus que ses ingrédients livrés crus, pour que cuisiner paie ». Calcul par portion, ingrédients au meilleur prix entre commande et comptoir (achat pour farine et bœuf): matelote 9,00 € contre 14,70 € (11,80 € au café), tomates farcies 4,50 contre 5,50, gratin 4,20 contre 4,60, tarte aux pommes 2,20 contre 4,50, soupe 2,30 contre 4,00, compotée 2,50 contre 2,60. Six plats sur treize perdent en réussite simple; tarte, avec 4,40 € pour deux parts, perd encore quand elle est bien réussie. Au comptoir, la tarte vaut 1,70 € chez Achille pour 3,90 € d'ingrédients (3 pommes, farine, œuf), 3,40 € les deux. Matelote, gratin, tomates farcies et compotée n'ont aucun acheteur au comptoir. Les tests (tests/commande-du-samedi.test.ts:462) ne vérifient que l'absence de boucle, jamais que cuisiner paie.
- **Fichiers à corriger**: `donnees/lieux/aubrune/commandes/cuisine.json`, `donnees/lieux/aubrune/commerces/fournil-pradel.json`, `tests/commande-du-samedi.test.ts`
- **Correction proposée**: Matelote à 16,00 € environ (le poisson ne s'achète pas: aucune boucle), à laisser sous la valeur double en réussite parfaite si l'on veut la borner. Pour gratin, tomates farcies, tarte et compotée, viser 1,1 fois les ingrédients crus dans la limite du garde-fou d'achat. Où le garde-fou l'interdit (soupe), corriger la phrase de la table. Ajouter un test « plat simple au moins égal aux ingrédients crus » avec exceptions écrites.
- **Taille**: petite tâche. **Lot**: F
- **Remarque du contrôleur**: Calcul refait depuis les recettes et les prix: matelote 9,00 € contre 14,70 € en commande et 11,80 € au café, tomates farcies 4,50 contre 5,50, gratin 4,20 contre 4,60, tarte 2,20 contre 4,50, soupe 2,30 contre 4,00, compotée 2,50 contre 2,60. Six plats sur treize contredisent bien la phrase de cuisine.json:5. À nuancer: soupe et tarte sont un garde-fou voulu et écrit (economie-aubrune.md, 6.1: tous leurs ingrédients s'achètent), la compotée ne perd que 0,10 €, et une réussite parfaite double la portion (matelote 18 €, gratin 8,40 €, tomates 9 €), ce qui repasse au-dessus du cru. Le vrai défaut est la matelote, puis les tomates farcies et le gratin, en réussite simple.

##### C54. L'étal « de saison » de Margot vend la giroflée en automne et en hiver, alors qu'elle ne se sème qu'au printemps

- **Effet pour le joueur**: Le joueur achète la graine marquée « Du jour » à l'étal de saison, rentre au potager et lit « Pas la saison »; il peut attendre jusqu'à 28 jours de jeu, et Odette la vendait 0,40 € toute l'année.
- **Preuve**: commerces/cour-des-delmas.json:108: graines-giroflee à 0,50 €, seasons ["autumn","winter"], sous un rayon dont la raison dit « les graines de la saison ». commun/cultures/giroflee.json: seasons ["spring"]. Semer hors saison est refusé, src/simulation/cultures/potager.ts:244 (refus wrong-season, « Pas la saison »). Au printemps, la seule saison utile, Margot ne la propose plus.
- **Fichiers à corriger**: `donnees/lieux/aubrune/commerces/cour-des-delmas.json`, `donnees/commun/cultures/giroflee.json`
- **Correction proposée**: Mettre la ligne giroflée au printemps, ou ouvrir la culture à l'automne (semis d'automne, floraison au printemps). Ajouter au contrôle du rayon tournant: une graine n'est proposée que dans une saison où elle se sème.
- **Taille**: petite tâche. **Lot**: F
- **Remarque du contrôleur**: Vérifié. cour-des-delmas.json:108 propose graines-giroflee à 0,50 € en automne et en hiver; cultures/giroflee.json n'admet que le printemps; potager.ts refuse le semis avec wrong-season (« Pas la saison »). draisine-et-rayon.md:50 prévoit bien ces saisons pour l'étal, mais sous la raison « les graines de la saison », et collections-aubrune.md:92 donne la giroflée au printemps: c'est une contradiction entre documents, pas une exception assumée. L'autre graine du rayon d'hiver, la pensée, se sème bien en automne et en hiver. Perte faible: 0,50 €, et la graine se garde jusqu'au printemps.

#### Réseau

##### C55. Repas à deux: les ingrédients du premier ne sont ni réservés ni recontrôlés, le second fait tout son mini-jeu pour rien

- **Effet pour le joueur**: Pendant que l'autre cuisine sa part, le premier donne, range ou vend un ingrédient. Le second réussit tout, on lui dit qu'il manque des ingrédients alors qu'il a les siens, et le travail des deux est perdu.
- **Preuve**: src/simulation/cuisine/index.ts: `start` ne contrôle que les ingrédients de la part de celui qui démarre, et `finishDish` contrôle ceux des deux parts à la toute fin, après `kitchen.done.delete(recipe.id)`. Essai: le joueur 0 finit la part 1, puis n'a plus ses carottes. Le joueur 1 démarre la part 2 sans avertissement, réussit ses trois étapes à la note 3, puis reçoit `refused missing-ingredients` avec pour cible `cafe-plan`. Aucun plat n'est donné et la part finie du joueur 0 est effacée.
- **Fichiers à corriger**: `src/simulation/cuisine/index.ts`
- **Correction proposée**: Prélever les ingrédients de chaque part quand elle se finit (et les rendre si la part est abandonnée), ou contrôler au `cook_start` de la seconde part que le premier a toujours les siens, avec un refus qui nomme le joueur concerné. En cas d'échec final, garder les parts finies.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur**: Vérifié par lecture: `start` ne contrôle que `def.inputs` de celui qui démarre, et `kitchen.done.delete` précède `finishDish`, qui refuse `missing-ingredients` au second et perd les deux parts. La sortie d'essai du collègue le montre. Le retrait à la fin seulement est voulu (cuisine.md: « quitter ne coûte rien »), mais pas l'absence de contrôle au départ de la seconde part ni la perte de la part finie. Gravité baissée: il faut que le premier se défasse de ses ingrédients entre les deux parts, aucun ingrédient n'est perdu, et on ne refait qu'un mini-jeu d'environ une minute.

##### C56. Mode déco: on peut s'asseoir sur le meuble que l'autre déplace, puis rester assis dans le vide

- **Fusion**: trouvé aussi par la dimension simulation, vie quotidienne.
- **Effet pour le joueur**: Pendant que l'un déplace une chaise, l'autre peut s'y asseoir. À la pose, la chaise part à 2 m et le personnage reste assis en l'air, chez les deux joueurs, jusqu'à ce qu'il donne une direction.
- **Preuve (réseau)**: src/simulation/logement/index.ts: `inUse` est contrôlé dans `deco_grab` (l. 524 et suivantes) et `deco_store`, pas dans `deco_drop` (l. 608 et suivantes). src/simulation/briques/asseoir.ts: `refuse` ne regarde que les places libres, jamais `housing.held`. Essai dans la maison du garde: le joueur 0 saisit la chaise pose-1 en (22,5; 212,5), le joueur 1 s'y assoit (`brick_used sit`, accepté), le joueur 0 la pose en (20,5; 213,5), accepté. Résultat: chaise en (20,5; 213,5), joueur 1 resté en (22,5; 212,5) avec la posture `sit` sur pose-1.
- **Preuve (simulation, vie quotidienne)**: src/simulation/logement/index.ts: `inUse` n'est contrôlé qu'aux lignes 538 et 683, pas dans `deco_drop` (608-636). Rien ne refuse non plus de s'asseoir sur un meuble tenu. Essai: le joueur 1 attrape la chaise 'pose-0' en (29,5; 8,5), le joueur 2 s'assoit dessus (accepté), le joueur 1 la repose en (28,5; 6,5) (accepté). Résultat: chaise en (28,5; 6,5), joueur 2 toujours en posture 'sit' sur 'pose-0' mais avec le corps en (29,5; 8,5).
- **Fichiers à corriger**: `src/simulation/logement/index.ts`, `src/simulation/briques/asseoir.ts`, `src/simulation/briques/dormir.ts`
- **Correction proposée**: Refuser les briques d'un meuble tenu par un joueur (contrôle commun dans briques/index.ts, avec `deco-held-by-other`), et recontrôler `inUse` dans `deco_drop`, y compris pour ce qui est posé dessus. Ajouter un test à deux dans mode-deco.
- **Taille**: petite tâche. **Lot**: E
- **Remarque du contrôleur (réseau)**: Reproduit avec la vraie touche d'action: joueur 0 tient la chaise pose-1, joueur 1 s'y assoit (accepté), `deco_drop` accepté. Trois secondes plus tard la chaise est en (20,5; 213,5) et le joueur 1 reste en (22,5; 212,5), posture `sit` sur pose-1. `inUse` manque bien dans `deco_drop` et `asseoir.ts` ignore `held`. Gravité baissée: défaut visuel passager, qui demande de s'asseoir pendant que l'autre tient le meuble, et la première direction donnée relève le joueur; rien n'est perdu.
- **Remarque du contrôleur (simulation, vie quotidienne)**: Reproduit: chaise attrapée par le joueur 1, le joueur 2 s'y assoit sans refus, elle est reposée en (28,5; 6,5), et le joueur 2 reste en posture 'sit' sur 'pose-0' avec le corps en (29,5; 8,5). inUse est contrôlé dans deco_grab et deco_store, pas dans deco_drop, et sitBehaviour.refuse ne regarde que les places libres. Défaut visuel, corrigé dès que le joueur bouge.

#### Simulation, vie quotidienne

##### C57. Matin sec après une nuit de pluie: le potager est marqué arrosé pour la journée

- **Effet pour le joueur**: Certains matins sans pluie, le potager est déjà arrosé: la plante gagne sans raison un jour arrosé, qui compte double et monte la qualité, et l'arrosage du matin ne sert à rien.
- **Preuve**: src/simulation/noyau/systemes.ts:98 et 104: `cropSystem` passe avant `worldTimeSystem`. Au premier pas du nouveau jour, `growFields` (src/simulation/cultures/pousse.ts:48-55) lit donc encore la météo de la nuit. Essai avec le climat réel d'Aubrune posé sur la gare d'essai, 20 graines, 13 aubes chacune: sur 217 matins secs, 39 (18 %) laissent un radis marqué arrosé. Exemple: graine 1, jour 13, nuit 'rain', matin 'overcast' (météo attendue: 'overcast'), plante {watered: true, days: 1}.
- **Fichiers à corriger**: `src/simulation/noyau/systemes.ts`, `src/simulation/cultures/pousse.ts`
- **Correction proposée**: Mettre la météo à jour avant les cultures dans l'ordre des systèmes, ou calculer dans `growFields` la météo du jour et de l'heure avec `weatherAt`. Test: nuit de pluie, matin sec, plante non arrosée.
- **Taille**: petite tâche. **Lot**: E
- **Remarque du contrôleur**: Ordre des systèmes confirmé: cropSystem passe avant worldTimeSystem, donc growFields lit la météo de la veille au changement de jour. Essai relancé: 39 matins secs sur 217 laissent la plante arrosée, météo du matin 'overcast' vérifiée. Gravité baissée: l'erreur est toujours en faveur du joueur (un arrosage offert), ne fait rien perdre et paraît plausible après une nuit de pluie.

##### C58. Pêche: une ombre prise dans un coin fait disparaître celle de même rang dans les autres coins

- **Effet pour le joueur**: Pêcher ou effrayer un poisson au ponton vide aussi la vanne, l'étang, l'aval et l'île pour la demi-heure de jeu en cours. Deux joueurs qui pêchent à deux endroits se retirent leurs poissons, et changer de coin ne donne pas de nouvelles ombres.
- **Preuve**: src/simulation/peche/ombres.ts:111-112: l'identifiant d'ombre est `vague-rang`, sans le coin de pêche, et la liste `fishing.taken` est commune à tout le lieu (src/simulation/peche/index.ts:65 et 81). Essai sur les six coins réels d'Aubrune, jour 3, 10 h: ponton 3 ombres, aval 2, fosse 3, saule-ile 2, vanne 1, etang 4. Après la prise de l'ombre 116-0 au ponton: ponton 2, aval 1, fosse 3 (pas d'ombre de rang 0), saule-ile 1, vanne 0, etang 3.
- **Fichiers à corriger**: `src/simulation/peche/ombres.ts`, `src/simulation/peche/index.ts`
- **Correction proposée**: Mettre l'identifiant du coin dans celui de l'ombre en gardant la vague en préfixe (le nettoyage de peche/index.ts:447-449 en dépend). Test: une prise au ponton ne change pas le nombre d'ombres de l'étang.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur**: Identifiant 'vague-rang' sans le coin, et liste taken commune au lieu: confirmé dans ombres.ts et peche/index.ts. Essai relancé sur les six coins d'Aubrune: après la prise de 116-0 au ponton, la vanne passe de 1 à 0, l'aval de 2 à 1, l'étang de 4 à 3. Gravité baissée: l'effet dure au plus une vague de 30 minutes de jeu, soit environ une minute réelle, puis les ombres reviennent. Les coins sont éloignés les uns des autres et aucune prise n'est perdue.

##### C59. Manger le ventre plein détruit le plat pour rien, sans avertissement

- **Effet pour le joueur**: Un appui de trop sur Entrée dans le sac fait disparaître un plat cuisiné sans aucun gain.
- **Preuve**: src/simulation/besoins/index.ts:133-146 (`onIntent`): `takeOne` puis `relieveNeed`, sans regarder la jauge, qui plafonne à 100. L'interface ne protège pas: src/interface/carnet.ts:289 et 751 proposent et envoient « Manger » dès que l'objet est comestible. Essai: faim à 100, un gratin (60 points): événement `ate`, case vide, faim à 99,9 après 2 secondes.
- **Fichiers à corriger**: `src/simulation/besoins/index.ts`, `src/interface/carnet.ts`
- **Correction proposée**: Refuser `eat` avec une raison claire (« Tu n'as plus faim ») quand la faim est pleine et que l'aliment n'apporte pas d'endurance, et griser le bouton dans la fiche du sac.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: Reproduit: à 100 de faim, le gratin est consommé (événement 'ate', case vide) et la jauge reste à son plafond. onIntent ne regarde pas la jauge, et le carnet propose « Manger » pour tout objet comestible, sans condition. Aucun document du cahier trouvé ne présente cela comme voulu. Perte limitée à un plat, sur un appui volontaire.

##### C60. Le bonus de sommeil du confort de la maison ne donne rien après une nuit sautée à deux

- **Effet pour le joueur**: Meubler la maison pour monter le confort n'apporte pas le repos annoncé par les règles du logement (README du module) quand on dort à deux, ce qui est la façon normale de passer la nuit.
- **Preuve**: src/simulation/logement/index.ts:370-385 (`stepSleep`) ajoute palier x 4 points, plafonnés à 100. Or les lits posables de la maison réveillent déjà à 100: `wakeAt: 100` dans donnees/commun/meubles/lit-simple.json:17 et lit-double.json:17. La seule autre fiche à dormir, la banquette (85), n'est pas posable. Essai, deux joueurs couchés à 30 de sommeil dans un lit double: confort palier 0, réveil à 100,000; palier 4, réveil à 100,000.
- **Fichiers à corriger**: `src/simulation/logement/index.ts`, `src/simulation/logement/reglages.ts`
- **Correction proposée**: Faire porter le bonus sur une valeur qui n'est pas déjà pleine: par exemple moins de faim ou d'hygiène perdue au réveil, ou une perte de sommeil ralentie le matin. Choix à confier au game designer.
- **Taille**: petite tâche. **Lot**: E
- **Remarque du contrôleur**: Reproduit: réveil à 100,000 au palier 0 comme au palier 4. Les lits posables ont wakeAt 100 et stepSleep plafonne à 100. La règle est bien voulue (README du logement, economie-aubrune.md ligne 188, audit du 11 novembre qui la note « fait ») et le niveau de confort est affiché en mode déco. Gravité mineure: aucun texte du jeu ne promet ce bonus au joueur, et le cahier demande déjà 100 au réveil. C'est une récompense sans effet, pas une perte.

##### C61. Cuisiner très vite fait refuser le plat après la dernière étape

- **Effet pour le joueur**: Un joueur pressé qui martèle les touches termine toutes les étapes, puis lit « Trop vite » et n'a pas de plat, au lieu d'un plat simple. Les ingrédients restent, mais tout est à refaire.
- **Preuve**: src/simulation/cuisine/index.ts:204-207: sous 40 % de la durée prévue (`minFraction: 0.4`, cuisine/reglages.ts:50), la part est refusée 'too-fast' une fois toutes les étapes jouées. Le cahier 4.7 dit « jamais de plat perdu ». Essai sur le vrai mini-jeu, un appui toutes les 0,2 s, 40 graines par recette: refus 40 fois sur 40 pour omelette aux herbes (6,0 s contre 6,7 s exigées), pain perdu (6,0 contre 7,0), perche meunière (7,7 contre 9,2), sandre meunière (7,5 contre 8,6), truite grillée (8,7 contre 9,1), seconde part du pot-au-feu et première part de la tourte. En jeu soigné et réglages normaux, aucun refus relevé.
- **Fichiers à corriger**: `src/simulation/cuisine/index.ts`, `src/simulation/cuisine/reglages.ts`
- **Correction proposée**: Au lieu de refuser, servir le plat en qualité simple (toutes les notes à 1) quand la part est finie trop vite.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur**: Reproduit avec mon propre essai de martelage, sans l'aide du robot: à un appui toutes les 0,2 s, 7 préparations sont refusées 40 fois sur 40 (omelette 6,2 s contre 6,7 s exigées, perche 7,8 contre 9,2). La perche est encore refusée à 0,3 s. Le seuil de 40 % est écrit dans cuisine.md comme garde de l'hôte, mais il touche ici un joueur honnête et contredit « jamais de plat perdu » (cahier 4.7). Les ingrédients restent et il suffit de recommencer: mineur.

#### Simulation, monde

##### C62. Les petites demandes du jour sont tirées pour des habitants pas encore arrivés au bourg

- **Effet pour le joueur**: Pendant les actes 1 et 2, plus de la moitié des jours prévus avec une demande n'en ont en fait aucune. Quand Colette, Margot ou Léon arrivent, leur demande peut rester indisponible jusqu'à 28 jours de jeu.
- **Preuve**: src/simulation/demandes/index.ts, `eligible`: le test `request.villager in here` est toujours vrai, car un habitant absent a déjà son état (presence « away »). Les fiches armand-galet, barnabe-pain, colette-pommes, leon-goujon et margot-pierre ont `when: []`, alors que ces habitants n'arrivent qu'avec aubrune.acte2.train ou aubrune.acte3.train2. Essai t9.test.ts (40 graines, tirages des jours 2 à 8, histoire avant le train de l'acte 2): 139 demandes tirées, dont 86 (62 %) pour un habitant absent. lecture.ts:47 masque alors la demande (`isOffstage`), mais le jour est consommé et la fiche est marquée vue pour 28 jours (`repeatAfterDays`).
- **Fichiers à corriger**: `src/simulation/demandes/index.ts`, `donnees/lieux/aubrune/demandes`
- **Correction proposée**: Dans `eligible`, écarter l'habitant dont la présence est « away » ou « leaving », ou dont les conditions `arrives` ne sont pas remplies (« inside » reste permis, le tirage se fait à 6 h). Test: avant le train de l'acte 2, aucune demande tirée ne vise un habitant absent.
- **Taille**: petite tâche. **Lot**: F
- **Remarque du contrôleur**: Reproduit avec d'autres graines (100 à 129) et les jours 3 à 10, avant le train de l'acte 2: 136 demandes tirées sur 240 jours, dont 86 (63 %) pour un habitant absent, et openRequest rend null. Les cinq fiches ont when vide, le test « in here » ne regarde pas la présence, et la fiche est marquée vue pour 28 jours. Contraire à la règle écrite (six jours sur dix portent une demande). Gravité baissée: le joueur ne perd rien de visible, il a seulement moins de petites demandes facultatives. La proportion diminue après le train de l'acte 2 (il ne reste que Léon, Margot et Barnabé absents), donc « plus de la moitié » ne vaut pas pour tout l'acte 2.

##### C63. Quilles: celui qui invite puis s'éloigne est ramené de force à la planche et paie la partie

- **Effet pour le joueur**: Si l'autre ne répond pas et que l'on part faire autre chose, on est téléporté devant les quilles quelques secondes plus tard, 2 € en moins, dans une partie que l'on ne voulait plus.
- **Preuve**: src/simulation/quilles/index.ts, `step`, phase « inviting »: au bout de 6 s plus 1,5 s de grâce, `begin` prélève la mise et `placePlayers` place le joueur, sans vérifier sa distance ni s'il est occupé. La règle `leaveRadius` ne vaut qu'en phase « playing ». `join` vérifie la distance de l'invité, pas celle de l'inviteur. L'interface ne retient pas l'inviteur: `capturing()` (src/interface/quilles/index.ts) n'est vrai que pour l'invité. Essai t4.test.ts: le joueur 0 lance à deux, puis s'éloigne vers l'ouest. Il est en (251,3; 112,5) avec 10,00 € juste avant la fin du délai, puis en (256,0; 112,0) avec 8,00 €, partie commencée.
- **Fichiers à corriger**: `src/simulation/quilles/index.ts`
- **Correction proposée**: En phase « inviting », annuler sans frais (`refund`) dès que l'inviteur s'éloigne au-delà de `SKITTLES.invite.radius` ou entre en conversation, et refaire ce contrôle juste avant `begin`, y compris dans `join`. Test court: l'inviteur s'éloigne, aucune pièce prélevée, position inchangée.
- **Taille**: petite tâche. **Lot**: D
- **Remarque du contrôleur**: Reproduit: le joueur 0 invite puis court vers l'ouest, il est en (251,3; 112,5) avec 10,00 € pendant l'attente. À la 8e seconde il est replacé vers la planche (relevé à x 255,0 alors qu'il court déjà de nouveau), avec 8,00 €, partie en cours. En phase inviting, step appelle begin sans contrôle de distance, et capturing() ne retient pas l'inviteur. La conception prévoit que A joue seul sans réponse, mais pas qu'il soit ramené s'il est parti. Mineur: 2 € au plus, et quitter avant la première boule rend la mise.

##### C64. Les scènes d'ouverture des fêtes partent à 10 h 00 pile, avant que ceux qui parlent soient arrivés

- **Effet pour le joueur**: Des joueurs ponctuels, venus attendre la fête annoncée la veille, voient la scène d'ouverture se jouer sur une place presque vide. Elle ne revient pas avant un an de jeu.
- **Preuve**: Les plannings de fête commencent à 10:00, la même minute que la fenêtre des scènes d'ouverture (`time_is` à partir de 600). Essai t7.test.ts, les deux joueurs attendant au point de la fête: « les-lisses-en-fleurs » (jour 13) part à 10:00, avec Firmin à 22 m, Honorine à 98 m et Marthe à 64 m au moment de leurs répliques. « les-marmites-de-la-place » (jour 41): Honorine à 77 m, Odette à 183 m (encore dans son épicerie), Berthe à 20 m. « l-appel-du-registre » (jour 55): Ambroise à 58 m. Vers 10:21, Honorine est encore à 48 m de la barrière. Une fois tout le monde en place, les mêmes scènes montrent chacun à 7 m au plus.
- **Fichiers à corriger**: `donnees/lieux/aubrune/scenes/les-lisses-en-fleurs.json`, `donnees/lieux/aubrune/scenes/les-marmites-de-la-place.json`, `donnees/lieux/aubrune/scenes/l-appel-du-registre.json`
- **Correction proposée**: Faire commencer la fenêtre des scènes d'ouverture vers 10:45 (le plus long trajet mesuré est d'environ 110 m, soit 37 minutes de jeu), ou ajouter un `walk` pour chaque personnage qui parle.
- **Taille**: petite tâche. **Lot**: A
- **Remarque du contrôleur**: Reproduit, joueurs sur place à 9:55. Les-lisses-en-fleurs part à 10:00: Firmin à 22 m, Honorine à 103 m et Marthe à 78 m à leurs répliques. Les-marmites-de-la-place: Honorine à 88 m à l'ouverture et encore à 53 m à sa dernière réplique, Berthe à 48 m. L-appel-du-registre: non rejoué, mais même fenêtre à partir de 600 et même planning à 10:00. La documentation des fêtes dit que les commerçants sont à la fête dès 10 h, donc l'intention est contredite. Mineur: il faut être sur place à l'heure pile, et la scène se termine normalement.

#### Interface

##### C65. Pendant les quilles, le menu du jeu (Échap) laisse les touches agir sur la partie dessous

- **Effet pour le joueur**: En pleine partie, Échap ouvre le menu. Retour arrière pour le refermer quitte aussi les quilles. Espace sur « Reprendre » lance une boule au relâchement. Z et S pour naviguer changent l'annonce. Sur la carte de fin, Retour ferme la carte en même temps.
- **Preuve**: src/interface/index.ts:925 (closableOpen ne liste pas les quilles : Échap ouvre donc le menu par-dessus au lieu de fermer l'écran) ; index.ts:883 (le menu ne bloque que le chemin onKey) ; index.ts:983 (skittles.frame tourne toujours) ; src/interface/quilles/index.ts:504-548 lit input.isDown directement : 'back' envoie skittles_quit, 'act' dose puis lance, 'up'/'down' changent la quille annoncée. Établi par lecture du code, non rejoué en jeu.
- **Fichiers à corriger**: `src/interface/index.ts`, `src/interface/quilles/index.ts`
- **Correction proposée**: Tant que le menu du jeu est ouvert, ne plus lire les entrées des quilles (option blocked() passée à createSkittlesOverlay, avec mise à jour de 'previous' pour éviter un faux front à la fermeture). Ajouter un test : menu ouvert, Retour arrière n'envoie pas skittles_quit.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: Le défaut est réel dans le code de la 0.24.0, mais le joueur ne peut pas encore l'atteindre. Vérifié: closableOpen (interface/index.ts:925) omet les quilles, le menu ne bloque que onKey (ligne 883), skittles.frame tourne toujours, et handleInput lit input.isDown sans regarder le menu. Essai avec le vrai createInput du SDK et le manifeste: même avec preventDefault par le jeu, Retour arrière, Espace, Z et S restent lus comme back, act, up et down (écouteur du SDK en capture sur window). Donc skittles_quit, lancer au relâchement et changement d'annonce sont exacts. Gravité baissée: le menu n'existe que si duo.platform.available (pont 1.2). La dernière release de Duo est la v0.4.0 du 11 novembre, et son commit ne contient pas 12e0c619 (Échap donnée au jeu). Aujourd'hui, Échap ouvre donc la pause de Duo. À corriger avant de publier Duo 0.5: le défaut s'activera alors sans nouvelle version du jeu et deviendra important. Écran complet non rejoué.

##### C66. « Mouvement réduit » n'atteint jamais le rendu 3D

- **Effet pour le joueur**: Un joueur sensible au mouvement coche l'option (ou l'a réglée dans Duo ou dans son système) et le monde 3D continue de s'animer comme avant.
- **Preuve**: src/main.ts:72-77 : createRenderer ne reçoit pas reducedMotion, alors que rendu/moteur.ts:683, 719, 735, 1017-1019 et 1762 s'en servent (effets de pose et de geste, animations de la rue, transitions de porte, feu). Le réglage du carnet (« Mouvement réduit », interface/carnet/textes.ts) ne sert qu'à l'interface HTML et à la vibration (interface/index.ts, reduced() ; main.ts:136-137). Aucun matchMedia n'est lu par le moteur.
- **Fichiers à corriger**: `src/main.ts`, `src/rendu/moteur.ts`
- **Correction proposée**: D'abord, correction simple relevée par le contrôle: passer `duo.ui.reducedMotion` et `matchMedia` à la création du rendu. Ensuite, un `setReducedMotion` appelé quand le réglage du carnet change.
- **Taille**: vrai morceau. **Lot**: I
- **Remarque du contrôleur**: Preuve exacte. main.ts appelle createRenderer avec canvas, view, playerColors et skittles seulement. Or RenderOptions.reducedMotion existe (« réglage de Duo ou de l'ordinateur ») et sert à moteur.ts:683, 719, 735, 1017-1019 et 1762. Le moteur ne lit aucun matchMedia et n'a pas de setter: ces branches ne servent jamais en jeu, même avec le réglage de Duo. Gravité baissée: l'option agit déjà sur l'interface, la vibration d'écran et, pour le réglage de Duo, les vignettes d'objets. Il reste des mouvements modestes (rebond de pose, surbrillance, rue, portes, feu, passage de caméra du mode déco). Rien n'indique que l'un des deux joueurs utilise l'option. Une première correction simple existe: passer duo.ui.reducedMotion et matchMedia à la création.

#### Rendu

##### C67. Le sol des tuiles est calculé avant les arbres qui le cachent

- **Effet pour le joueur**: Environ 13 % de points opaques en trop en moyenne, et environ 30 % dans les bois serrés, là où la scène est déjà la plus lourde pour le PC.
- **Preuve**: tuile.ts l.1303-1331: les maillages du sol partagent `materials.ground` et n'ont pas de `renderOrder`. Ce matériau est créé avant ceux de la végétation (grand-lieu.ts l.348, puis l.543-544), donc le tri par `material.id` dessine le sol d'abord. Même mesure logicielle, table déjà mise en dernier: placer aussi le sol après les volumes fait passer la moyenne de 1,70 à 1,49 écran (14 m) et de 1,72 à 1,48 (28 m). Dans le bois (60,60) en vue de 14 m: de 2,85 à 1,95, le sol calculé tombant de 1,00 à 0,09 écran. Mesure sans personnages.
- **Fichiers à corriger**: `src/rendu/lieu/tuile.ts`
- **Correction proposée**: Donner au sol des tuiles (maillages `userData.ground`) un `renderOrder` de 1, entre les volumes (0) et la table (2). À faire avec le constat précédent, puis comparer les images avant et après, eau et rives comprises.
- **Taille**: petite tâche. **Lot**: J
- **Remarque du contrôleur**: Vérifié. tuile.ts l.1303-1331: sol sans renderOrder, avec le matériau ground créé (grand-lieu.ts l.348) avant ceux de la végétation. Essai relancé: 1,70 ramené à 1,49 écran (14 m) et 1,72 à 1,48 (28 m), une fois la table passée en dernier. Coût réel mais modéré, sans effet mesuré sur la fluidité: mineur.

##### C68. L'image se fige à l'arrivée du train et à la première sortie d'une pièce après un chargement: les tuiles se construisent d'un bloc

- **Effet pour le joueur**: À l'arrivée à Aubrune, l'image se fige au moment où le bourg apparaît: 0,6 à 1,2 s mesurées ici pour la seule construction des maillages, sans l'envoi à la carte graphique. Même construction d'un bloc, d'après le code, quand on reprend une partie dans une maison et qu'on en sort. La durée exacte sur le PC et le Mac reste à relever.
- **Preuve**: grand-lieu.ts l.1223-1227: la limite `buildMsPerFrame` ne s'applique pas aux tuiles à portée de vue (`urgent`). `TiledPlace.update` n'est appelé qu'à un endroit (moteur.ts l.1536), seulement dehors: ni pendant le trajet (l.1359: `drawTrip` fait sortir de la fonction), ni dans une pièce (l.1531). Le lieu est pourtant déjà chargé pendant le trajet, qui dure au moins 10 s (donnees/commun/reglages.json l.50). Mesure du premier appel à `update` au quai d'Aubrune, sous Node dans l'environnement cloud: 774 et 1172 ms en vue de 14 m (2 et 4 tuiles), 602 et 739 ms en vue de 28 m (4 tuiles). L'image suivante: 0,1 à 10 ms.
- **Fichiers à corriger**: `src/rendu/moteur.ts`, `src/rendu/lieu/grand-lieu.ts`
- **Correction proposée**: Construire les tuiles d'avance, dans la limite existante par image: pendant `drawTrip` autour du quai d'arrivée (les 10 s du trajet y suffisent largement), et dans une pièce autour de sa porte de sortie. Il faut une méthode de préparation qui ne traite aucune tuile comme urgente. Test court: après la préparation, le premier `update` au quai ne construit plus rien.
- **Taille**: vrai morceau. **Lot**: J
- **Remarque du contrôleur**: Vérifié. grand-lieu.ts l.1226-1227: une tuile en vue échappe à la limite de 4 ms. TiledPlace.update n'est appelé qu'en moteur.ts l.1536, après le retour anticipé de drawTrip et seulement hors d'une pièce. Le début du jeu passe bien par ce chemin: train-de-nuit, quête terminus, travel_to aubrune, puis phase travel. Essai relancé: 292 à 907 ms au premier update, contre 0,1 à 18 ms au suivant. Les durées varient beaucoup d'un passage à l'autre (292 et 316 ms à 28 m, contre 602 et 739 annoncées) et viennent de Node, pas du PC. L'exception pour les tuiles en vue est écrite (éviter un trou à l'écran), mais elle n'accepte pas le gel. Gravité baissée: un gel unique, au changement de scène, où un fondu au noir de 0,35 s est déjà prévu, quelques fois par partie au plus.

##### C69. Les niveaux de « Qualité graphique » ne changent presque rien au coût ni à la finesse sur le PC

- **Effet pour le joueur**: Si le jeu rame, passer en Basse retire la pluie et la fumée mais n'allège la scène que d'environ 8 % des points, et l'ombre du soleil (carte de 2048 x 2048) reste redessinée à chaque image. Haute et Moyenne sont identiques sur le PC.
- **Preuve**: moteur.ts l.1008-1022: en rendu encré, `shadows` est toujours faux et le commentaire dit « un seul niveau », donc le niveau d'ombres n'agit pas, alors que options.ts annonce Basse « sans ombres » et Haute « ombres fines ». moteur.ts l.1683: `measure` sort aussitôt en encre, donc le repli automatique d'un cran (`safety`) n'agit pas non plus. Tailles calculées avec les fonctions du jeu pour 1536 x 864 à 125 %: Auto, Haute et Moyenne donnent toutes 1920x1080, ramené au départ à 1600x900 internes par le plafond des puces Intel (1,44 million de points); Basse donne 1536x864 (1,33 million), soit 8 % de moins. Basse coupe en plus la fumée, la pluie, la neige et les petits effets. Sortie: /tmp/claude-0/s/262238632332/scratchpad/audit/rendu/taille.txt.
- **Fichiers à corriger**: `src/rendu/moteur.ts`, `src/rendu/options.ts`, `src/rendu/encre/index.ts`, `src/interface/carnet/options.ts`
- **Correction proposée**: Correction revue par le contrôle: simplifier le menu (retirer les niveaux sans effet), ou amender l'ADR 0023. Relier les ombres aux niveaux, comme proposé d'abord, irait contre cet ADR.
- **Taille**: vrai morceau. **Lot**: I
- **Remarque du contrôleur**: Tient en partie. Tailles recalculées à l'identique: Auto, Haute et Moyenne à 1920x1080, plafonnées à 1,44 million de points; Basse à 1536x864, soit 8 % de moins. Mais les ombres sans effet sont un choix écrit: ADR 0023, « Préréglages d'ombres et mode léger des options graphiques: sans effet en encre (un seul niveau) ». La coupure des précipitations en Basse y est aussi déjà relevée comme écart. Relier les ombres aux niveaux irait donc contre l'ADR. Reste un défaut pour le joueur: le carnet propose des niveaux identiques sur le PC, et Basse retire pluie, neige et fumée pour un gain faible. La correction à retenir est de simplifier le menu, ou d'amender l'ADR. L'échelle adaptative (jusqu'à 70 %) protège la fluidité à part: mineur.

##### C70. Budget de 350 000 triangles par vue dépassé sur la voie et l'île à l'ouest; aucun test ne le contrôle par vue

- **Effet pour le joueur**: Le long de la voie et sur l'île à l'ouest, le PC traite jusqu'à deux fois les triangles prévus, à l'endroit où le surdessin est aussi le plus fort. L'effet sur la fluidité n'est pas mesuré: sur cette machine, les points pèsent plus que les triangles.
- **Preuve**: Budget: encre/reglages.ts l.591, ombres comprises, repris par le cahier des charges l.832. Compte fait avec le vrai tri du jeu (`StageSort`) sur 167 points de la carte, scène et ombre du soleil, sans personnages, une seule orientation et un seul soleil: 65 vues sur 167 dépassent le budget à 28 m, 18 sur 167 à 14 m. Pires cas: point `tw5` (44 ; 97,5) à 28 m, 453 557 + 262 436 = 715 993 triangles, dont 332 046 de végétation dans la scène; point `tw3` (63 ; 97,5) à 14 m, 612 563. Les tests de budget-tuiles.test.ts ne comptent que par tuile (`it` l.31 à 76). Le dépassement par tuile est déjà déclaré; celui par vue ne l'est pas dans les documents consultés. Détail: /tmp/claude-0/s/262238632332/scratchpad/audit/rendu/vue.txt.
- **Note du 2026-12-28 (JR08)**: comptes pris à 35 et 30 degrés de plongée au lieu de 50, avec toutes les tuiles porteuses d'ombre: ils sont surestimés. Relevé refait: `lot-j-rendu-2026-12-28.md`.
- **Fichiers à corriger**: `src/rendu/lieu/reglages-recoltes.ts`, `tests/rendu/budget-tuiles.test.ts`
- **Correction proposée**: Relever d'abord F9 en `tw3` et `tw5`. Si le coût se confirme, alléger la végétation à l'ouest: arbres allégés plus près du couloir (`semis.light.beyond`), ombres simplifiées pour davantage d'arbres. Ajouter un test par vue sur ces quelques points, avec un plafond qui ne peut que descendre.
- **Taille**: vrai morceau. **Lot**: J
- **Remarque du contrôleur**: Vérifié. Le budget par vue est dans le cahier (l.532, 832 et 874) et dans encre/reglages.ts l.591, toutes passes comprises. Compte relancé, en masquant cette fois les meubles des pièces comme le fait le jeu: mêmes chiffres, 65 vues sur 167 à 28 m et 18 à 14 m, tw5 à 453 557 + 262 436 triangles. budget-tuiles.test.ts ne contrôle que par tuile, et le dépassement déclaré dans le relevé du 5 décembre est aussi par tuile. Effet sur la fluidité non mesuré, et les triangles pèsent moins que les pixels sur cette machine: mineur.

##### C71. Un appel de dessin par meuble fixe: le budget de 200 appels est dépassé au centre du bourg

- **Effet pour le joueur**: Travail du processeur et du pilote en trop à chaque image sur la place et près des jardins, là où se tiennent aussi les habitants. Durée non mesurée; aucun dépassement en vue de 14 m.
- **Preuve**: lieu.ts (`PlaceScene`): chaque meuble fixe a son propre maillage, jamais regroupé, même quand tous partagent `ink.volume`. Compte avec le vrai tri du jeu, vue de 28 m: point `gr6` (259,5 ; 108) 124 appels en scène + 104 dans l'ombre = 228; `legumes-jardins` 223; `siege-banc-berge` 214; `mado-enclume` 203. Au total, 5 vues sur 167 dépassent 200 (budget: encre/reglages.ts l.591), avant les personnages, qui ajoutent 2 maillages chacun. Dans un compte voisin (surdessin.txt), 77 des 123 appels de scène en `gr6` sont des meubles.
- **Fichiers à corriger**: `src/rendu/lieu/lieu.ts`
- **Correction proposée**: Fusionner par tuile les meubles fixes sans état, sans interaction et trop bas pour s'effacer devant le joueur, comme la végétation. Garder à part ceux que l'on vise ou qui changent. Commencer par les plus répétés autour de la place.
- **Taille**: vrai morceau. **Lot**: J
- **Remarque du contrôleur**: Vérifié. J'ai cherché un faux positif: l'essai ne masquait pas les meubles des pièces. Relancé avec showWhere et Spaces comme dans le jeu, le résultat est identique: 5 vues sur 167 au-dessus de 200 à 28 m, gr6 à 124 + 104 = 228 appels, avant les personnages. Aucun dépassement à 14 m, la vue par défaut. Le budget de 200 appels par vue est au cahier (l.832). Dépassement faible (14 % au pire), limité au zoom le plus large, sans gêne mesurée: mineur, à traiter après les constats sur les pixels.
- **Note du 2026-12-28 (JR08)**: comptes pris à 35 et 30 degrés de plongée au lieu de 50, avec toutes les tuiles porteuses d'ombre: ils sont surestimés. Relevé refait: `lot-j-rendu-2026-12-28.md`.

#### Audio

##### C72. La musique des fêtes est perdue après une reprise de partie, et l'invité qui rejoint ne l'entend pas

- **Effet pour le joueur**: On charge une partie un jour de fête (ou la compagne rejoint en cours de journée) : la musique ordinaire joue à la place de celle de la fête. Les deux joueurs peuvent entendre des musiques différentes. Cela touche les fêtes, les veillées et le train du samedi.
- **Preuve**: La régie ne connaît les fêtes que par les événements calendar_started qu'elle a vus (regie.ts, ensemble « calendar » ; main.ts ne passe pas activeEvents). tick() fait calendar.clear() quand lastPlace change, et lastPlace vaut null au premier tick, 0,5 s après le départ. Or l'hôte réémet calendar_started dès son premier pas après une reprise (simulation/monde/index.ts:52-60 et 125-135). Essai (/tmp/claude-0/s/262238632332/scratchpad/audit/audio/fete.mjs, vraie régie, contexte factice, fête des barrières à 15 h) : annonce avant le premier tick : règle = bourg-apres-midi ; aucune annonce : bourg-apres-midi ; annonce après le premier tick : fete-barrieres-jour.
- **Fichiers à corriger**: `src/audio/musique/regie.ts`, `src/main.ts`
- **Correction proposée**: Déduire les événements en cours de l'état partagé et du calendrier (option activeEvents, déjà prévue), au lieu de les accumuler. À défaut, ne pas vider l'ensemble au tout premier tick, et couvrir le cas de l'invité.
- **Taille**: petite tâche. **Lot**: I
- **Remarque du contrôleur**: Reproduit avec la vraie régie sur contexte factice, à 15 h : annonce avant le premier tick ou jamais reçue, règle bourg-apres-midi ; annonce après le premier tick, fete-barrieres-jour. tick() vide l'ensemble au premier passage (lastPlace null), et main.ts ne fournit pas activeEvents. L'hôte n'émet calendar_started qu'une fois par événement en cours : un invité qui arrive ensuite ne le reçoit pas. Gravité baissée : il faut reprendre ou rejoindre pendant l'événement lui-même (fête à partir de 10 h, veillée de 18 h 30 à 22 h, train du samedi de 10 h 04 à 14 h 40). Seule l'ambiance sonore est touchée, et elle se rétablit à l'événement suivant.

##### C73. Ouvrir un coffre joue deux sons, et le son de fermeture du rangement n'est jamais joué

- **Effet pour le joueur**: Le coffre s'ouvre avec deux sons superposés (bois et carnet) et se referme avec un bruit de carnet.
- **Preuve**: src/interface/index.ts:508-509 ouvre le carnet en mode « store » sur store_opened. L'événement joue rangement-ouvre (evenements.json), puis index.ts:992-995 envoie aussi « carnet-ouvre », et « carnet-ferme » à la fermeture. Une recherche de « rangement-ferme » dans src/interface ne donne rien. son.md lignes 27-28 prévoit rangement-ouvre à l'ouverture et rangement-ferme à la fermeture.
- **Fichiers à corriger**: `src/interface/index.ts`, `src/interface/carnet.ts`
- **Correction proposée**: Faire dire au carnet s'il est en mode rangement. Dans ce cas, ne pas envoyer « carnet-ouvre » et envoyer « rangement-ferme » à la fermeture.
- **Taille**: petite tâche. **Lot**: C
- **Remarque du contrôleur**: Vérifié : store_opened joue rangement-ouvre (evenements.json:219) et appelle notebook.openStore. isOpen() devient alors vrai (mode « store »), donc interface/index.ts:992-995 envoie aussi carnet-ouvre, puis carnet-ferme à la fermeture. Le signal rangement-ferme n'est émis nulle part dans src, alors que son.md:28 le prévoit et que le fichier est livré.

##### C74. Niveaux des pas inégaux : plus de 6 LU d'écart dans la même famille

- **Effet pour le joueur**: En passant de l'herbe à la terre, les pas deviennent presque deux fois moins forts à l'oreille. Sur la terre, un pas sur trois ressort nettement.
- **Preuve**: Mesure ffmpeg ebur128 (momentanée maximale, fichier complété par du silence, sons tous plus courts que 0,4 s) plus volumeDb de sons.json. pas-herbe-2 : -17,7 - 14 = -31,7. pas-terre-3 : -26,8 - 13 = -39,8, soit 8,1 LU d'écart. À l'intérieur du seul pas-terre : -34,0 (variante 2) contre -39,8 (variante 3), soit 5,8 LU, en plus des 1,5 dB de variation aléatoire.
- **Fichiers à corriger**: `assets/commun/son/effets/pas-terre-1.ogg`, `assets-src/son/generer.py`, `src/audio/donnees/sons.json`
- **Correction proposée**: Égaliser les variantes à la génération (même sonie à 1 LU près), puis régler volumeDb de chaque surface pour que les moyennes tiennent dans 3 LU. Ajouter ce contrôle à controler.py.
- **Taille**: petite tâche. **Lot**: I
- **Remarque du contrôleur**: Mesures refaites et identiques, aussi dans mesures.csv : pas-terre -25,7, -21,0 et -26,8 ; pas-herbe -19,4, -17,7 et -17,9. Avec volumeDb, l'écart extrême est de 8,1 LU entre herbe et terre, et de 5,8 LU entre deux variantes de terre. son.md:75 explique que la crête limite les sons courts, mais n'accepte pas ces écarts, et volumeDb ne les compense pas (la terre n'a qu'1 dB de plus que l'herbe). Nuance : en moyenne, l'écart herbe-terre est d'environ 5 LU, donc « presque deux fois moins forts » est exagéré. Le défaut le plus net est la variante 2 de la terre, 4,7 à 5,8 dB au-dessus des deux autres. L'effet à l'oreille reste à confirmer en jeu.

##### C75. La licence MIT de la banque FluidR3_GM n'est pas livrée avec le jeu

- **Effet pour le joueur**: Rien à l'écran. L'obligation que le studio s'est donnée dans CREDITS.md n'est pas tenue dans le paquet livré, sur un dépôt public.
- **Preuve**: CREDITS.md lignes 15-16 : « MIT (texte de la licence à livrer avec le jeu) » pour le babil, les musiques et les jingles de La Petite Ligne. Dans games/la-petite-ligne-2, les seuls textes de licence trouvés sont les trois OFL des polices (src/interface/polices/). Aucun fichier de licence FluidR3 ni dans assets ni dans public.
- **Fichiers à corriger**: `CREDITS.md`, `assets/commun/son`
- **Correction proposée**: Ajouter le texte de la licence (LICENCE-FluidR3_GM.txt) à côté des sons et vérifier qu'il est bien embarqué dans le paquet.
- **Taille**: petite tâche. **Lot**: I
- **Remarque du contrôleur**: Vérifié : CREDITS.md exige le « texte de la licence à livrer avec le jeu » pour le babil et les musiques de games/la-petite-ligne-2. Aucun fichier de licence n'existe dans assets, public ni dist, et ni FluidR3 ni Frank Wen n'apparaissent dans le code construit ou dans l'application. Aucun script de publication trouvé n'ajoute de licence. Le joueur ne subit rien : c'est une obligation écrite du studio qui n'est pas tenue.

#### Monde

##### C76. Panneau de gare, caisse de la commande et croix de Saint-André du plan disparus à la fabrication

- **Effet pour le joueur**: La halte n'affiche pas son nom, la caisse du samedi n'est pas sur le quai et le second passage à niveau traverse la voie sans aucun signal.
- **Preuve**: plan/dehors/mobilier.json : panneau-gare (l.8, 196 ; 99,6), caisse-commande (207,5 ; 101,5), croix-pn-eglise (l.27, 256,8 ; 95), tous type null et absents de carte.json (script sur les 4 meubles sans type : 4 absents sur 4). Les modèles crate et platform-sign existent, crossing-sign n'existe pas. Images v/commande.png (aucune caisse près du point « caisse de la commande du samedi »), v/quai-pn.png, v/pn-eglise.png (passage de la rue de l'Église sans aucune signalisation).
- **Fichiers à corriger**: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `outils/lieu/assembler.ts`
- **Correction proposée**: Donner un type de meuble (fiche) au panneau et à la caisse ; créer le modèle et la fiche de la croix de Saint-André ; refabriquer et regarder les trois endroits.
- **Taille**: petite tâche. **Lot**: K
- **Remarque du contrôleur**: Les trois meubles ont le type null dans le plan et sont absents de carte.json; les images du quai et du passage de la rue de l'Église le confirment. Nuances: le modèle platform-sign est déjà posé sur le quai (poteau-quai, 205,5 ; 102,5), mais sa plaque n'est qu'un trait sombre sans nom lisible (monde-controle/sign.png); la commande de la semaine a son propre panneau conditionnel. Le manque le plus net est donc la croix du passage non gardé.

## 3. Lots de correction

Découpage proposé par ce rapport. Aucun fichier cité n'appartient à deux lots (contrôlé par script sur les listes ci-dessous). Deux règles pour que cela tienne: chaque lot écrit ses nouveaux tests dans des fichiers neufs, et un lot qui a besoin d'un fichier d'un autre l'écrit dans son compte rendu au lieu d'y toucher. En particulier, `src/interface/textes.ts` appartient au lot C, qui pose les textes demandés par les autres.

| Lot | Sujet | Importants | Mineurs | Rang conseillé |
|---|---|---|---|---|
| A | Scènes et habitants | 6 | 2 | senior |
| B | Quêtes de l'histoire, dons et arrosoir | 8 | 1 | senior |
| C | Fêtes, carnet et touches | 4 | 4 | senior |
| D | Cuisine à deux, quilles et pêche | 2 | 4 | junior, relu par un senior |
| E | Maison, potager et basse-cour | 3 | 3 | junior, relu par un senior |
| F | Économie et demandes du jour | 1 | 4 | junior |
| G | Textes et dialogues | 2 | 5 | junior |
| H | Sauvegardes, historique et Duo | 5 | 0 | senior |
| I | Réglages et son | 3 | 5 | senior pour C26, junior pour le reste |
| J | Performances du rendu | 1 | 4 | senior |
| K | Monde et décors | 8 | 1 | senior pour le plan (tunnel, vides, lieux), junior pour les modèles et poses |

### Lot A: Scènes et habitants (senior)

Commencer par la place unique des scènes (lecteur.ts). Pour elle, prendre la voie du moteur: l'autre demanderait de modifier les fichiers de quêtes, qui sont au lot B.

- C02 (important, vrai morceau): Une scène à deux en attente d'un lieu bloque toutes les autres scènes, y compris le train de 5 h 12 et le départ
- C04 (important, vrai morceau): Le premier train et le train du concert n'existent pas à l'image
- C05 (important, petite tâche): Le final de 5 h 12 peut se jouer après le départ de l'autorail, devant une voie vide (titre corrigé d'après le contrôle)
- C23 (important, petite tâche): Des scènes à deux se jouent sans leur personnage principal, resté à son poste dans un intérieur
- C24 (important, petite tâche): Un habitant quitte la scène en pleine réplique quand son planning change d'heure
- C42 (important, vrai morceau): Les scènes à deux de l'histoire principale n'ont aucun geste à deux, et les leviers n'ont aucun choix
- C44 (mineur, petite tâche): Jouer le concert un samedi fait partir Rosalie alors que son train est à quai
- C64 (mineur, petite tâche): Les scènes d'ouverture des fêtes partent à 10 h 00 pile, avant que ceux qui parlent soient arrivés

Fichiers: `src/simulation/scenes/lecteur.ts`, `donnees/lieux/aubrune/scenes/la-draisine.json`, `donnees/lieux/aubrune/scenes/la-cachette-d-emile.json`, `donnees/lieux/aubrune/scenes/les-leviers.json`, `donnees/lieux/aubrune/scenes/la-robe-dans-le-clocher.json`, `donnees/lieux/aubrune/scenes/la-repetition.json`, `donnees/lieux/aubrune/evenements/`, `donnees/lieux/aubrune/scenes/la-pendule-repart.json`, `donnees/lieux/aubrune/scenes/le-train-des-cinq.json`, `donnees/lieux/aubrune/scenes/le-concert-du-quai.json`, `donnees/lieux/aubrune/scenes/l-autorail-creme.json`, `donnees/lieux/aubrune/evenements/autorail-de-la-veillee.json`, `donnees/lieux/aubrune/scenes/la-coulee.json`, `donnees/lieux/aubrune/scenes/la-repetition-de-la-fanfare.json`, `donnees/lieux/aubrune/scenes/le-geant-pale.json`, `donnees/lieux/aubrune/scenes/la-main-dans-la-pate.json`, `donnees/lieux/aubrune/scenes/les-pas-blancs.json`, `donnees/lieux/aubrune/habitants/armand.json`, `donnees/lieux/aubrune/habitants/mado.json`, `donnees/lieux/aubrune/habitants/berthe.json`, `src/simulation/habitants/index.ts`, `donnees/lieux/aubrune/scenes/le-toit.json`, `donnees/lieux/aubrune/scenes/la-trappe.json`, `donnees/lieux/aubrune/scenes/les-lisses-en-fleurs.json`, `donnees/lieux/aubrune/scenes/les-marmites-de-la-place.json`, `donnees/lieux/aubrune/scenes/l-appel-du-registre.json`.

### Lot B: Quêtes de l'histoire, dons et arrosoir (senior)

Ce lot est seul à modifier le validateur de quêtes et de dialogues, y compris le contrôle demandé par C01. Arrosoir, radis croquants et commande de radis partent ensemble. Accorder le réveil de C41 avec la fenêtre d'heure de C05 (lot A).

- C03 (important, petite tâche): Tant que le pot-au-feu n'est pas livré, Colette ne parle plus d'aucune autre quête
- C06 (important, petite tâche): « Va dormir »: l'étape passe sans nuit, sur la sieste d'un seul ou dès le petit matin
- C12 (important, petite tâche): Dons d'histoire répétables (œufs, graines, soupes d'Odette): fermer après le choix, ou lire à deux en même temps, redonne les objets
- C09 (important, petite tâche): L'arrosoir est introuvable à Aubrune, alors que le jeu demande d'arroser
- C38 (important, petite tâche): L'acte 2 s'arrête pendant plus d'une journée sur six radis que rien n'a annoncés
- C39 (important, petite tâche): Un potager parfaitement arrosé bloque la commande: les radis croquants ne comptent pas comme radis
- C40 (important, petite tâche): Premier jour: 13 minutes réelles sans rien à faire pour les deux joueurs
- C41 (important, petite tâche): Trois scènes de 5 h 12 font veiller tout le monde dans un village endormi, sans dire qu'on peut dormir
- C46 (mineur, petite tâche): Le livre de cuisine de Colette peut être perdu alors que l'étape est validée

Fichiers: `donnees/lieux/aubrune/dialogues/colette-repas.json`, `donnees/lieux/aubrune/quetes/ceux-qui-partent.json`, `donnees/lieux/aubrune/quetes/la-guerre-de-la-soupe.json`, `donnees/lieux/aubrune/quetes/la-fanfare-de-la-halte.json`, `src/simulation/dialogues/conversation.ts`, `donnees/lieux/aubrune/dialogues/odette-poules.json`, `donnees/lieux/aubrune/dialogues/odette-graines.json`, `donnees/lieux/aubrune/dialogues/odette-souper.json`, `donnees/lieux/aubrune/quetes/le-train-de-5h12.json`, `donnees/lieux/aubrune/commerces/forge-cazals.json`, `donnees/commun/objets/arrosoir.json`, `donnees/commun/meubles/arrosoir-de-zinc.json`, `donnees/lieux/aubrune/dialogues/basile-outils.json`, `donnees/lieux/aubrune/dialogues/mado-plan-arrosoir.json`, `donnees/lieux/aubrune/quetes/la-minute-d-ecart.json`, `donnees/commun/cultures/radis.json`, `src/simulation/quetes/conditions.ts`, `donnees/lieux/aubrune/dialogues/odette-radis-merci.json`, `donnees/commun/reglages.json`, `donnees/lieux/aubrune/demandes.json`, `src/simulation/noyau/horloge.ts`, `src/simulation/quetes/reglages.ts`, `donnees/lieux/aubrune/dialogues/colette-oeufs-merci.json`, `donnees/lieux/aubrune/quetes/les-lettres-en-retard.json`.

### Lot C: Fêtes, carnet et touches (senior)

Les fêtes sont ici parce qu'elles partagent leurs fichiers de quête et lecture.ts avec le carnet. C65 est à corriger avant la publication de Duo 0.5.

- C01 (important, petite tâche): Fêtes: fermer la conversation juste après le vote à deux bloque la suite pour un an
- C21 (important, petite tâche): Plat en main, la touche d'action ne fait pas manger, même affamé à 0
- C25 (important, petite tâche): Pêche : le menu du jeu et le carnet partagent leurs touches avec la ligne à l'eau
- C43 (important, vrai morceau): Une conversation d'histoire n'est vue que par un joueur, et l'autre ne peut pas la relire au carnet
- C45 (mineur, petite tâche): Fête manquée ou inachevée: le carnet demande toute l'année une chose impossible
- C59 (mineur, petite tâche): Manger le ventre plein détruit le plat pour rien, sans avertissement
- C65 (mineur, petite tâche): Pendant les quilles, le menu du jeu (Échap) laisse les touches agir sur la partie dessous
- C73 (mineur, petite tâche): Ouvrir un coffre joue deux sons, et le son de fermeture du rangement n'est jamais joué

Fichiers: `src/interface/textes.ts`, `donnees/lieux/aubrune/quetes/la-fete-des-barrieres-fleuries.json`, `donnees/lieux/aubrune/quetes/la-nuit-des-lumignons.json`, `donnees/lieux/aubrune/quetes/le-concours-de-la-soupe.json`, `donnees/lieux/aubrune/quetes/la-veillee-d-hiver.json`, `src/simulation/besoins/index.ts`, `src/simulation/briques/index.ts`, `src/interface/carnet.ts`, `src/interface/peche/index.ts`, `src/interface/index.ts`, `src/simulation/quetes/lecture.ts`, `src/interface/carnet/quetes.ts`, `src/interface/quilles/index.ts`.

### Lot D: Cuisine à deux, quilles et pêche (junior, relu par un senior)

Le texte des refus de C11 est posé par le lot C, propriétaire de src/interface/textes.ts.

- C11 (important, petite tâche): Repas à deux: une première part finie puis abandonnée bloque la recette dans toute autre cuisine
- C13 (important, petite tâche): Quilles: un joueur assis à la terrasse qui rejoint la partie garde sa chaise et joue en posture assise sur la piste
- C55 (mineur, petite tâche): Repas à deux: les ingrédients du premier ne sont ni réservés ni recontrôlés, le second fait tout son mini-jeu pour rien
- C61 (mineur, petite tâche): Cuisiner très vite fait refuser le plat après la dernière étape
- C63 (mineur, petite tâche): Quilles: celui qui invite puis s'éloigne est ramené de force à la planche et paie la partie
- C58 (mineur, petite tâche): Pêche: une ombre prise dans un coin fait disparaître celle de même rang dans les autres coins

Fichiers: `src/simulation/cuisine/index.ts`, `src/simulation/quilles/index.ts`, `src/simulation/briques/postures.ts`, `src/simulation/cuisine/reglages.ts`, `src/simulation/peche/ombres.ts`, `src/simulation/peche/index.ts`.

### Lot E: Maison, potager et basse-cour (junior, relu par un senior)

Pour C56, poser le refus dans asseoir.ts et dormir.ts et non dans briques/index.ts, qui est au lot C. C60 demande d'abord un choix du game designer.

- C14 (important, petite tâche): Aucune limite de meubles posés côté règles, alors que la sauvegarde et le réseau refusent tout le lieu au 201e
- C20 (important, petite tâche): Potager à deux: chaque coup de bêche efface l'avance de l'autre joueur, aucune case ne se finit
- C22 (important, vrai morceau): Basse-cour: impossible d'avoir plus de deux poules, les agrandissements à 6 et 8 places ne servent à rien
- C56 (mineur, petite tâche): Mode déco: on peut s'asseoir sur le meuble que l'autre déplace, puis rester assis dans le vide
- C57 (mineur, petite tâche): Matin sec après une nuit de pluie: le potager est marqué arrosé pour la journée
- C60 (mineur, petite tâche): Le bonus de sommeil du confort de la maison ne donne rien après une nuit sautée à deux

Fichiers: `src/simulation/logement/index.ts`, `src/etat/lieu.ts`, `src/reseau/par-cles.ts`, `src/sauvegarde/format.ts`, `src/simulation/cultures/potager.ts`, `src/interface/basse-cour/ecran.ts`, `src/simulation/elevage/intentions.ts`, `donnees/lieux/aubrune/dialogues/margot-potager.json`, `src/simulation/briques/asseoir.ts`, `src/simulation/briques/dormir.ts`, `src/simulation/noyau/systemes.ts`, `src/simulation/cultures/pousse.ts`, `src/simulation/logement/reglages.ts`.

### Lot F: Économie et demandes du jour (junior)

Données surtout, plus deux fonctions de tirage (commande du samedi, demandes du jour) et les tests des commerces et de la commande.

- C10 (important, petite tâche): La commande du samedi demande des poissons et des plats hors saison, qui restent bloqués des semaines
- C52 (mineur, petite tâche): Panier de légumes de Margot sans limite pendant « La guerre de la soupe »: argent infini par simple conversation
- C53 (mineur, petite tâche): La moitié des plats commandés paient moins que leurs ingrédients livrés crus, au contraire de la règle écrite dans la table
- C54 (mineur, petite tâche): L'étal « de saison » de Margot vend la giroflée en automne et en hiver, alors qu'elle ne se sème qu'au printemps
- C62 (mineur, petite tâche): Les petites demandes du jour sont tirées pour des habitants pas encore arrivés au bourg

Fichiers: `donnees/lieux/aubrune/commandes/peche.json`, `donnees/lieux/aubrune/commandes/cuisine.json`, `src/simulation/commandes/index.ts`, `donnees/lieux/aubrune/dialogues/margot-legumes.json`, `donnees/lieux/aubrune/dialogues/margot-panier.json`, `tests/commerces-aubrune.test.ts`, `donnees/lieux/aubrune/commerces/fournil-pradel.json`, `tests/commande-du-samedi.test.ts`, `donnees/lieux/aubrune/commerces/cour-des-delmas.json`, `donnees/commun/cultures/giroflee.json`, `src/simulation/demandes/index.ts`, `donnees/lieux/aubrune/demandes`.

### Lot G: Textes et dialogues (junior)

La correction du cahier des charges (C47) passe par le manager et l'historique du cahier. Vérifier les sources d'écriture avant de refabriquer.

- C07 (important, vrai morceau): Les répliques du quotidien nient l'histoire déjà jouée (trains, brouille, fantôme, brioche)
- C08 (important, petite tâche): Accords au masculin adressés à une joueuse (balise [[féminin|masculin]] oubliée ou mal posée)
- C47 (mineur, petite tâche): Des euros dans un courrier de 1987 (dette de Marthe et reçu d'Honorine)
- C48 (mineur, petite tâche): Paulin dit avoir signé le registre à son arrivée, alors que la quête consiste à le faire signer
- C49 (mineur, petite tâche): Achille, 38 ans, parle comme s'il pétrissait depuis trente ans
- C50 (mineur, petite tâche): Le sifflet du samedi n'a pas la même mélodie au carnet et dans la bouche de Rosalie
- C51 (mineur, petite tâche): Faute de français chez Armand : « cent millions d'ans »

Fichiers: `donnees/lieux/aubrune/dialogues/firmin-quotidien.json`, `donnees/lieux/aubrune/dialogues/ambroise-quotidien.json`, `donnees/lieux/aubrune/dialogues/berthe-quotidien.json`, `donnees/lieux/aubrune/dialogues/barnabe-quotidien.json`, `donnees/lieux/aubrune/dialogues/jeanne-quotidien.json`, `donnees/lieux/aubrune/dialogues/mado-secret-fers.json`, `donnees/lieux/aubrune/dialogues/odette-souvenir-pluie.json`, `donnees/lieux/aubrune/dialogues/achille-absence.json`, `donnees/lieux/aubrune/dialogues/achille-don-pain-perdu.json`, `donnees/lieux/aubrune/dialogues/colette-souvenir-tenue.json`, `donnees/lieux/aubrune/dialogues/marthe-dette.json`, `donnees/lieux/aubrune/dialogues/honorine-interets.json`, `donnees/lieux/aubrune/dialogues/honorine-interets-merci.json`, `donnees/lieux/aubrune/dialogues/honorine-interets-sinon-confiture.json`, `docs/jeux/jeu-1/refonte/cahier-des-charges.md`, `donnees/lieux/aubrune/dialogues/paulin-fete-premier-train.json`, `donnees/lieux/aubrune/dialogues/achille-souvenir-tenue.json`, `donnees/lieux/aubrune/dialogues/achille-fete-premier-train.json`, `donnees/lieux/aubrune/dialogues/rosalie-don-sifflet.json`, `donnees/lieux/aubrune/dialogues/armand-quotidien.json`.

### Lot H: Sauvegardes, historique et Duo (senior)

Porte aussi le côté Duo et SDK du stockage des réglages demandé par C26, à livrer avant sa partie jeu (lot I). Pour C18, le correctif se fait côté Duo, SDK et déclencheur, sans toucher src/main.ts, qui est au lot I.

- C15 (important, petite tâche): Le prénom choisi à la photo est remplacé par le pseudo de Duo à chaque reprise
- C16 (important, vrai morceau): La partie n'existe que sur l'ordinateur qui a hébergé: si l'autre héberge, tout repart de zéro
- C17 (important, vrai morceau): Une partie neuve écrase la seule sauvegarde accessible, sans confirmation ni retour possible
- C18 (important, petite tâche): Un échec de sauvegarde est muet, et l'écran de fin peut annoncer « Progression enregistrée » à tort
- C19 (important, vrai morceau): Le score cumulé demandé par le client n'existe nulle part dans Duo

Fichiers: `apps/duo/src/main/game-host/game-host.ts`, `src/sauvegarde/reprise.ts`, `src/simulation/noyau/pas.ts`, `src/interface/editeur/editeur.ts`, `apps/duo/src/main/data/local-saves.ts`, `apps/duo/src/main/platform.ts`, `duo-game.json`, `apps/duo/src/renderer/screens/salon.tsx`, `src/session.ts`, `src/sauvegarde/textes.ts`, `src/sauvegarde/declencheur.ts`, `packages/sdk/src/connect.ts`, `apps/duo/src/main/data/local-history.ts`, `src/sauvegarde/README.md`.

### Lot I: Réglages et son (senior pour C26, junior pour le reste)

Seul lot à modifier src/main.ts. C66: la correction simple se fait ici; le réglage à chaud, qui touche moteur.ts, attend la fin du lot J. C69: s'en tenir à la simplification du menu.

- C26 (important, vrai morceau): La qualité graphique, comme tous les réglages du carnet, est oubliée à chaque lancement
- C28 (important, petite tâche): Le réglage « Volume » du carnet ne touche pas la musique, et rien d'autre ne permet de la baisser
- C29 (important, petite tâche): Le morceau de la rivière ne joue jamais : la zone du joueur n'est pas transmise à la musique
- C66 (mineur, vrai morceau): « Mouvement réduit » n'atteint jamais le rendu 3D
- C69 (mineur, vrai morceau): Les niveaux de « Qualité graphique » ne changent presque rien au coût ni à la finesse sur le PC
- C72 (mineur, petite tâche): La musique des fêtes est perdue après une reprise de partie, et l'invité qui rejoint ne l'entend pas
- C74 (mineur, petite tâche): Niveaux des pas inégaux : plus de 6 LU d'écart dans la même famille
- C75 (mineur, petite tâche): La licence MIT de la banque FluidR3_GM n'est pas livrée avec le jeu

Fichiers: `src/main.ts`, `src/rendu/options.ts`, `src/interface/carnet/memoire.ts`, `src/interface/carnet/options.ts`, `src/audio/musique/regie.ts`, `src/audio/musique/donnees/musique.json`, `assets/commun/son/effets/pas-terre-1.ogg`, `assets-src/son/generer.py`, `src/audio/donnees/sons.json`, `CREDITS.md`, `assets/commun/son`.

### Lot J: Performances du rendu (senior)

Commencer par C27 et C67 (petites tâches, coût en pixels). Relever F9 sur le PC avant et après.

- C27 (important, petite tâche): Le sol de secours (la table) est calculé sur presque tout l'écran à chaque image dehors, puis entièrement recouvert
- C67 (mineur, petite tâche): Le sol des tuiles est calculé avant les arbres qui le cachent
- C68 (mineur, vrai morceau): L'image se fige à l'arrivée du train et à la première sortie d'une pièce après un chargement: les tuiles se construisent d'un bloc
- C70 (mineur, vrai morceau): Budget de 350 000 triangles par vue dépassé sur la voie et l'île à l'ouest; aucun test ne le contrôle par vue
- C71 (mineur, vrai morceau): Un appel de dessin par meuble fixe: le budget de 200 appels est dépassé au centre du bourg

Fichiers: `src/rendu/moteur.ts`, `src/rendu/lieu/grand-lieu.ts`, `src/rendu/lieu/tuile.ts`, `src/rendu/lieu/reglages-recoltes.ts`, `tests/rendu/budget-tuiles.test.ts`, `src/rendu/lieu/lieu.ts`.

### Lot K: Monde et décors (senior pour le plan (tunnel, vides, lieux), junior pour les modèles et poses)

Presque tout passe par mobilier.json, et le lieu se refabrique d'un bloc: missions l'une après l'autre dans ce lot, jamais en parallèle. Plan vu du dessus d'abord, planche regardée ensuite.

- C30 (important, vrai morceau): Le wagon oublié n'existe pas : la quête « Va voir » mène à des rails vides
- C31 (important, vrai morceau): Le cimetière n'a ni tombes ni dalle des Lacombe
- C32 (important, vrai morceau): Le tunnel est à ciel ouvert : au « fond du tunnel », une voie en plein jour entre les arbres
- C33 (important, petite tâche): La guérite du cantonnier n'existe pas
- C34 (important, vrai morceau): Lieux nommés du plan sans aucun décor : balles de foin, ruches, croix de chemin, et une route qui finit en plein pré
- C35 (important, vrai morceau): Grands vides à la ferme : des cadres entiers d'herbe unie, sans rien à voir ni à faire
- C36 (important, vrai morceau): Ligne morte et abords du tunnel : de grandes plages de gravier sans rien
- C37 (important, petite tâche): La pendule du quai est sur le mur opposé au quai, cachée contre le fournil
- C76 (mineur, petite tâche): Panneau de gare, caisse de la commande et croix de Saint-André du plan disparus à la fabrication

Fichiers: `donnees-src/lieux/aubrune/plan/dehors/mobilier.json`, `outils/lieu/assembler.ts`, `assets-src/decors/recoltables-aubrune/recoltables.toml`, `donnees-src/lieux/aubrune/plan/dehors/reperes.json`, `donnees-src/lieux/aubrune/plan/dehors/zones.json`, `src/rendu/lieu/lits-de-voie.ts`, `donnees-src/lieux/aubrune/plan/dehors/nature.json`, `donnees-src/lieux/aubrune/plan/dehors/sols.json`, `donnees/lieux/aubrune/batiments/halte.json`, `assets-src/decors/batiments-aubrune/`, plus les nouvelles fiches de meubles et les fichiers fabriqués du lieu (`donnees/lieux/aubrune/carte.json`).

Ordre à respecter entre lots: le stockage des réglages du lot H avant C26 (lot I); le réglage à chaud de C66 après le lot J. Les autres lots peuvent avancer en parallèle.

## 4. Constats sans verdict

Aucun: tous les constats ont reçu un verdict.

## 5. Constats réfutés

- **Dialogues joués une seule fois: une dernière réplique passée trop vite laisse l'étape ouverte sans moyen de la rejouer** (quêtes): faiblesse réelle du moteur, mais rater « fin » demande deux appuis distincts en 167 ms au plus. Non prouvé en jeu réel. À garder comme durcissement (avec « animations réduites », un seul appui suffit).
- **Les petites demandes s'épuisent: 3 jours sur 10 en portent une, contre 6 sur 10 annoncés** (économie): la rareté est voulue par le cahier, avec 28 jours de repos écrits. Seule la phrase « six jours sur dix » de demandes.json est inexacte.
- **Le modèle de revenu qui justifie les prix de la maison ne suit pas les règles du jeu** (économie): vise un script et un document hors du jeu livré; prix gardés par décision du client (Q55). Recaler le script quand l'arrosoir existera.
- **Une séance finie parce que l'hôte ferme Duo n'est inscrite dans aucun historique** (sauvegarde): limite acceptée par écrit (ADR 0009, prévue au lot L9). À part, point mineur lu et non joué: après un plantage du jeu, la machine qui a planté n'inscrit pas la séance (onGameFailure).
- **Quitter pendant une partie de quilles fait perdre la mise, même avant la première boule** (sauvegarde): cas écrit et accepté dans reconnexion-activites.md; perte de 1 € par joueur.
- **Au-delà de 80 piles au sol, la plus ancienne est détruite sans un mot, même un outil amélioré** (simulation, vie quotidienne): limite écrite et voulue; rien ne montre qu'une partie réelle y arrive.
- **Mode déco sur Mac : « Ranger » demande la touche Suppr, absente des claviers Apple compacts** (interface): clavier du Mac inconnu; le clic droit marche et s'affiche, fn + delete aussi, et la touche est réaffectable. À demander au client.
- **Échap ne fait rien dans la création du personnage et sur l'écran de fin de chapitre : ni menu, ni pause, ni quitter** (interface): faux avec le Duo publié (v0.4.0), où Échap ouvre la pause. Avec Duo 0.5, l'appui bref serait muet mais l'appui tenu ouvre la pause: petit écart à noter pour ce lot.
- **La « salle des transmissions » du poste n'a aucun appareil** (monde): règle écrite du studio (« rien n'est attendu » dans un local technique) et aucun texte n'y promet un appareil: c'est une envie d'enrichissement.
- **L'acte 2 enchaîne des allers-retours de messager: 500 m pour la pendule, 1 000 m pour la voie** (plaisir de jeu): distances justes à peu près, mais aller-retour voulu par le cahier (6.3) et plan.md.
- **Les petites demandes s'épuisent: une tous les cinq jours environ après l'histoire** (plaisir de jeu): même raison que pour l'économie: espacement écrit et voulu. Simulation du collègue non refaite.

## 6. Ce que l'audit n'a pas couvert

D'après le compte rendu de chaque dimension:

- **Quêtes**: présence et accès de chaque habitant heure par heure pour toutes les étapes; reprise d'une vraie sauvegarde en pleine scène ou en pleine conversation (lecture du code seulement); demandes du jour, commandes de la semaine et pêche de la Baronne de bout en bout. Aucune partie en réseau réel ni rendu regardé: l'absence de rame est prouvée par la simulation et par le code du rendu, pas par une image. Les simulations partent d'états montés à la main (étape ouverte directement), pas d'une partie jouée depuis le prologue. Scripts et sorties: /tmp/claude-0/s/262238632332/scratchpad/audit/quetes/ (sonde.test.ts, sonde2.test.ts, sonde3.test.ts, out.txt, out2.txt, out3.txt).
- **Textes**: débordement des textes à l'écran (aucune capture d'interface), disposition réelle des libellés de touches en jeu (vérifié seulement dans le code), écrans du socle Duo hors du jeu, textes de Hautefonte et de sa série de meubles (exclus), et pas de correcteur orthographique automatique (relecture à l'oeil).
- **Économie**: quilles (gains réels selon l'adresse), rentabilité des appâts et de la pêche unique, prix des meubles et des tenues au-delà du contrôle achat et revente, temps réels en séance (les durées de gestes du script restent des hypothèses), poules achetées dans le détail. Les taux de commandes impossibles supposent que le duo connaît tous les objets et n'a pas de stock d'avance. Scripts et sorties: /tmp/claude-0/s/262238632332/scratchpad/audit/economie/ (eco.test.ts, sortie.txt, calc.py, revenu.py, effets.txt).
- **Réseau**: Non prouvé, donc non rendu: ouvrage d'établi gardé par un joueur parti, geste interrompu qui se finit plus tard, pêche à deux après une pause, départ en train avec un meuble en main ou à bord de la draisine. Budget d'événements par pas mesuré sur environ 8 000 pas, sans dépassement (357 octets au plus). Non couvert: deux vraies machines, pare-feu et Wi-Fi, parcours Playwright (interdits ici), rendu à l'écran des postures fautives (déduit du code, pas vu en image). Essais dans /tmp/claude-0/s/262238632332/scratchpad/audit/reseau/a.essai.ts.
- **Sauvegarde**: Non joué en vrai: Electron, coupure de courant, disque plein, Windows. Les constats sur la plateforme viennent de la lecture du code et d'un essai de LocalSaves, sans partie lancée. Les parcours e2e ont été lus en partie seulement, pas exécutés. Dépôt git en copie partielle: les contenus de 0.21, 0.22, 0.23 et 0.24 ont été comparés, pas les versions plus anciennes. Contrôlé sans défaut trouvé: l'état du monde a été validé contre WorldSchema pendant 27 fichiers de tests (pêche, cuisine, actes 1 à 3, fêtes, déco, draisine, musique), sans aucun état invalide; écriture atomique correcte (safe-write.ts); aucun identifiant de quête, d'objet ou de meuble perdu entre 0.22 et 0.24 sans être déjà couvert par un test; trajet, pêche, déco et gestes en cours sont repris proprement.
- **Simulation, vie quotidienne**: Essais faits en simulation pure sur la gare d'essai (données réelles d'Aubrune pour le climat, la pêche, les recettes et les meubles), sans jeu à deux par le réseau ni écran réel. Fabrication, collections et élevage (journées, rattrapage) relus dans le code sans essai dédié, aucun défaut prouvé. Non prouvés donc non rendus: temps de cuisine et d'atelier comptés en pas de l'hôte sur une machine lente, stock du tas de bois au passage de minuit, pêche à deux quand l'autre lance sa propre ligne.
- **Simulation, monde**: le code de la foule (src/simulation/foule), les détails de musique (poste, local, lecture), le jeu réel à deux machines, les longues parties, et tout ce qui touche Hautefonte. Lu sans rien trouver de prouvable: draisine et ses courses, météo et changement de jour, commandes du samedi, vote du voyage (aucun embarquement par quai depuis Aubrune). Boutiques contrôlées par simulation sur les jours 3, 6 et 7: vendeur à son poste au plus tard 6 minutes de jeu après l'ouverture affichée. Les essais partent d'un état d'après l'histoire fabriqué (faits et suites écrits à la main), pas d'une partie jouée de bout en bout. Scripts et sorties dans /tmp/claude-0/s/262238632332/scratchpad/audit/simulation-monde/.
- **Interface**: débordements de texte à 1536 x 864 et contrastes mesurés (aucune image des écrans d'interface sans serveur ni Playwright), rejeu en jeu des conflits de touches (établis par lecture du code, aucun test lancé), écrans de Duo hors jeu et essai sur un vrai clavier Mac ou PC.
- **Rendu**: Aucune durée réelle sur l'Intel UHD ni sur le M1 (tout est lu dans le code ou compté par simulation sous Node, à confirmer avec F9); pas de capture de l'Atelier ni d'essai des corrections; coût de la 3D rendue sous le carnet et les menus, mémoire graphique sur une longue séance et ombres de lampe de nuit non mesurés; l'animation des 21 habitants, mesurée à moins de 1 ms par image ici, n'est pas retenue comme défaut.
- **Audio**: écoute à l'oreille et lecture réelle dans Chromium ou sur les deux machines, spectrogrammes, niveaux du babil et de la musique jouée en situation, raccords après rééchantillonnage, et le détail des nombreux événements sans son (élevage, filet à insectes, artisanat), que je n'ai pas vérifiés en jeu.
- **Monde**: habitants à leur poste, témoins assis ou couchés, saisons et météo, décors de fête posés, interface en jeu et performances sur le PC ; les intérieurs n'ont été regardés que de jour (la cave à plusieurs heures), et la Côte seulement par sondage. La session de l'Atelier lancée pour l'audit s'éteint seule après 30 minutes ; je ne l'ai pas arrêtée, car d'autres agents peuvent la partager. git status ne montre aucune modification.
- **Plaisir de jeu**: Aucune partie réelle ni test lancé: les attentes viennent du journal du robot du 5 décembre 2026 (qui ne se perd pas, lit instantanément et n'arrose pas), les trajets du graphe de la carte, et le réveil à 6 h suivi de la scène de 5 h 12 est déduit du code sans avoir été rejoué. Non évalués: sensations des mini-jeux, ergonomie des panneaux, son, performances, détail des suites secondaires et des fêtes. Le prix de la cuisine, décidé par le client, est laissé de côté.
