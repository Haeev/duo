# Analyse des quêtes d'Aubrune

Relevé de l'analyse statique des quêtes (`pnpm analyser quetes aubrune --releve`, outil E1 de l'Atelier). L'outil lit les données du jeu avec les chargeurs et les schémas du jeu, sans lancer de partie. Il cherche, étape par étape, ce qui empêcherait le duo d'avancer. Recette d'emploi: `games/la-petite-ligne-2/outils/README.md`. Règles et gravités: `games/la-petite-ligne-2/donnees-src/analyse/regles.json`.

## Comment le lire

- Une **erreur** bloque ou casse la suite principale du lieu. Une **alerte** est un défaut probable, ou un défaut d'une suite secondaire. Une **information** est à relire, sans défaut supposé (les étapes à deux, par exemple).
- Chaque constat dit la quête et l'étape, ce qui ne va pas, pourquoi, et comment corriger.
- Les jours sont des jours **au plus tôt**: c'est ce que ferait un duo qui sait tout d'avance, sans perdre une minute. Un vrai duo arrive plus tard, et souvent à une autre saison. La règle `saison-variable` sert à cela: elle dit le pire cas quand l'étape demande un objet de saison.
- L'outil calcule deux chronologies. L'une suit le vrai calendrier. L'autre suppose que les saisons et la météo sont toujours favorables. Quand une étape attend plus longtemps dans la première, l'attente vient du calendrier: c'est la règle `saison`.

## Ce qu'il faut retenir (relevé du 2026-12-04)

- **Aucune erreur.** Les trois suites principales (« Le train de 5 h 12 », « La minute d'écart », « Ceux qui partent ») se déroulent jusqu'au bout. Elles finissent le même jour dans les deux chronologies, donc le calendrier ne les retient pas. Les écarts de la chronologie sur les fêtes (lumignons, veillée, concours de la soupe) sont voulus: chaque fête a sa date au calendrier.
- **Les mûres de Léon et d'Honorine.** Les étapes `le-fantome-du-moulin / mures` et `les-lettres-en-retard / interets` demandent chacune 4 mûres. Les mûres ne viennent que des trois « Ronces à mûres » de la tranchée, en été et en automne. Aucun commerce n'en vend: la vente n'existe qu'au rachat. Les deux suites s'ouvrent au plus tôt le jour 4, au printemps, puis attendent l'été, au jour 15 (11 jours).
  - Rien d'autre n'est bloqué. Ce sont deux suites secondaires, et aucune suite principale n'en dépend.
  - Seule la fin de chacune de ces deux suites est retardée. Dans « Les lettres en retard », ce sont les étapes qui suivent `interets` (`recu`, `colette`, `oeufs`, `firmin`, `achille`). Dans « Le fantôme du moulin », ce sont les étapes qui suivent `mures`.
  - Un duo qui arrive à ces étapes en été ou en automne n'attend pas. En hiver ou au printemps, il attend l'été.
  - Choix à faire par le game design: assumer l'attente et la dire dans l'objectif, ou donner une source de toute saison (bocaux, vente).
- **Quatre alertes `saison-variable`.** Elles portent sur le radis (`la-guerre-de-la-soupe / radis`, `la-minute-d-ecart / commande-jardin`, et le semis de `le-train-de-5h12 / potager`), qui ne vient qu'au printemps et en automne. Elles portent aussi sur la truite (`la-guerre-de-la-soupe / truite`), absente l'hiver. Au plus tôt, ces étapes tombent en saison. Selon le rythme du duo, elles peuvent attendre jusqu'à 14 jours.
  - Le semis du potager est sur la suite principale. Il s'ouvre au jour 2, au printemps. Un duo lent qui y arrive en été attendrait l'automne.
- Les 35 informations `a-deux` sont les étapes qui demandent les deux joueurs (scène à deux, décision, `together`). Elles sont à relire pour vérifier que l'objectif dit où se retrouver. Aucune ne pose de problème connu.

## Vérification de l'outil sur les défauts connus

L'outil a été rejoué sur les données d'avant le correctif `9cf02063` : la suite principale du 2026-11 et le dialogue de Basile de l'époque. Il y retrouve les trois défauts de données signalés par le client:

- le débroussaillage des ronces au printemps (`saison`, erreur, 13 jours d'attente);
- « Dors à la pension », dont le repère `pl-o` n'est près d'aucun lit (`cible`, erreur);
- le « Je repasserai » de Basile, qui ferme son dialogue sans les outils (`porte-fermee`, erreur).

Il trouve aussi le même motif dans le dialogue des besaces de Solange de l'époque. Le quatrième défaut signalé, des outils posés au sol quand les poches étaient pleines, venait du moteur, qui a été corrigé depuis. Ce défaut sort du champ d'une analyse des données. La règle `place` tient compte des objets d'histoire et des outils que le joueur garde sûrement en poche.

Chaque constat du relevé ci-dessous a été vérifié à la main dans les données: sources des mûres, du radis et de la truite, saisons des ressources, commerces, et jours d'ouverture des suites. Aucun faux positif n'a été trouvé. Pendant la mise au point, deux faux positifs ont été corrigés dans l'outil:

- une pompe à 5 m du repère: le seuil est passé à 6 m, et le meuble est cherché dans la même pièce;
- la pierre à aiguiser de Mado, qui s'achète aussi au commerce.

## Limites (ce que l'outil ne voit pas)

- **Jours optimistes.** L'histoire se joue en quelques jours au plus tôt. Le jour réel dépend du rythme du duo, d'où la règle `saison-variable`.
- **Conditions supposées favorables**: `not`, argent, liens avec les habitants, météo (seulement dans la chronologie sans saisons), heures du jour. Un fait lu hors des familles connues est supposé vrai, de même qu'un fait écrit par une donnée que l'outil ne sait pas dater. La liste figure en fin de relevé.
- **Poches.** L'outil ne connaît pas le contenu réel des poches. Il ne compte que les cases sûrement occupées par les objets d'histoire et les outils reçus avant, et les sacs exigés par une étape.
- **Déplacements.** Les portes sont supposées s'ouvrir: leurs conditions `opens` ne sont pas lues. Les intérieurs sont supposés praticables partout. Les conditions de départ (`leaves`) des habitants sont ignorées. L'accessibilité tolère 2 cases autour d'une cible.
- **Dialogues.** Un dialogue masqué n'est détecté que si le dialogue plus prioritaire n'a aucune condition et se rejoue. Les masquages qui dépendent d'une condition ne sont pas vus.
- **Seuils.** Les seuils viennent de `regles.json`: horizon de 112 jours, repère à 10 m du lieu de l'étape, 6 m du meuble visé.
- **Aucune donnée n'est corrigée par l'outil.** Il ne fait que dire, et le relevé ne remplace pas une partie jouée.

<!-- relevé produit par pnpm analyser quetes: début (ne pas retoucher à la main) -->

Relevé produit par `pnpm analyser quetes aubrune --releve`: **0 erreurs**, **6 alertes**, 35 informations, en 375 ms. Arrivée au plus tôt dans le lieu: jour 2; horizon: 112 jours.

### Par règle

| Règle | Ce qu’elle vérifie | Erreurs | Alertes | Infos |
|---|---|---|---|---|
| `obtenable` | tout objet qu'une étape exige (en main, livré, repris) a au moins une source dans le jeu | 0 | 0 | 0 |
| `saison` | aucune étape n'attend une autre saison (ou une météo absente de la saison) pour se franchir, l'histoire commençant au jour 1 du printemps | 0 | 2 | 0 |
| `saison-variable` | un objet exigé qui ne s'obtient qu'à certaines saisons: selon le jour réel d'ouverture, l'étape peut attendre (pire cas en jours) | 0 | 4 | 0 |
| `outil` | l'outil qu'exige une récolte ou un geste d'étape s'obtient avant que l'étape s'ouvre | 0 | 0 | 0 |
| `cible` | toute cible citée existe, est présente à ce moment, s'atteint à pied depuis l'arrivée, et le repère mène là où l'étape se fait | 0 | 0 | 0 |
| `habitant` | l'habitant à qui parler est arrivé, se tient au moins une fois par jour à un endroit atteignable, et le dialogue cité a un chemin dont les conditions peuvent être vraies | 0 | 0 | 0 |
| `place` | un don tient dans des poches vides à ce moment (barre et plus petit sac assuré), et un outil d'histoire va à chacun des deux joueurs | 0 | 0 | 0 |
| `fait-orphelin` | tout fait lu est écrit quelque part; toute étape a une sortie satisfiable; toute suite a un déclencheur atteignable | 0 | 0 | 0 |
| `porte-fermee` | un dialogue joué une fois n'a pas de sortie qui consomme l'occasion sans donner ce qu'il donne ailleurs, sauf rattrapage | 0 | 0 | 0 |
| `a-deux` | étapes qui exigent les deux joueurs au même endroit, avec le texte affiché (à relire) | 0 | 0 | 35 |

### Chronologie au plus tôt

Jour où chaque suite s’ouvre et se finit au plus tôt (jour 1: premier jour du printemps), puis le même calcul quand saisons et météo sont toujours favorables. Un écart entre les deux dernières colonnes est une attente de saison.

| Suite | Sorte | Étapes | Ouverte | Finie | Finie sans saisons |
|---|---|---|---|---|---|
| `ceux-qui-partent` (Ceux qui partent) | main | 38 | 4 | 4 | 4 |
| `la-baronne` (La Baronne) | side | 7 | 4 | 4 | 4 |
| `la-fanfare-de-la-halte` (La fanfare de la halte) | side | 10 | 4 | 4 | 4 |
| `la-fete-des-barrieres-fleuries` (La fête des barrières fleuries) | side | 4 | 13 | 13 | 13 |
| `la-guerre-de-la-soupe` (La guerre de la soupe) | side | 13 | 4 | 4 | 4 |
| `la-minute-d-ecart` (La minute d'écart) | main | 31 | 2 | 4 | 4 |
| `la-nuit-des-lumignons` (La Nuit des lumignons) | side | 4 | 27 | 27 | 13 |
| `la-robe-et-la-cloche` (La robe et la cloche) | side | 10 | 4 | 4 | 4 |
| `la-veillee-d-hiver` (La Veillée du premier train) | side | 4 | 55 | 55 | 13 |
| `le-concours-de-la-soupe` (Le Concours de la soupe) | side | 4 | 41 | 41 | 13 |
| `le-fantome-du-moulin` (Le fantôme du moulin) | side | 11 | 4 | 15 | 4 |
| `le-train-de-5h12` (Le train de 5 h 12) | main | 19 | 2 | 2 | 2 |
| `les-lettres-en-retard` (Les lettres en retard) | side | 17 | 4 | 15 | 4 |

### Erreurs (0)

Aucune.

### Alertes (6)

**`saison`** (2)

- `saison`, **le-fantome-du-moulin / mures**: l'étape, ouverte au plus tôt jour 4 (printemps), attend 11 jour(s) une autre saison (au plus tôt jour 15 (été)). *Pourquoi*: remettre 4 Mûres (`mures`) à leon, possible au plus tôt jour 15 (été); sources: Mûres (`mures`): ressource Ronces à mûres (ronces-tranchee-1, aubrune), en été et en automne (jour 15 (été)); ressource Ronces à mûres (ronces-tranchee-2, aubrune), en été et en automne (jour 15 (été)); ressource Ronces à mûres (ronces-tranchee-3, aubrune), en été et en automne (jour 15 (été)). *Corriger*: si l'attente est voulue, ouvrir la suite à la bonne saison (`season_is` dans `requires`); sinon, une source valable à la saison où elle s'ouvre.
- `saison`, **les-lettres-en-retard / interets**: l'étape, ouverte au plus tôt jour 4 (printemps), attend 11 jour(s) une autre saison (au plus tôt jour 15 (été)). *Pourquoi*: remettre 4 Mûres (`mures`) à honorine, possible au plus tôt jour 15 (été); sources: Mûres (`mures`): ressource Ronces à mûres (ronces-tranchee-1, aubrune), en été et en automne (jour 15 (été)); ressource Ronces à mûres (ronces-tranchee-2, aubrune), en été et en automne (jour 15 (été)); ressource Ronces à mûres (ronces-tranchee-3, aubrune), en été et en automne (jour 15 (été)). *Corriger*: si l'attente est voulue, ouvrir la suite à la bonne saison (`season_is` dans `requires`); sinon, une source valable à la saison où elle s'ouvre.

**`saison-variable`** (4)

- `saison-variable`, **la-guerre-de-la-soupe / radis**: l'étape demande Radis (`radis`), qu'on n'obtient qu'au printemps et en automne: ouverte en été, elle attendrait jusqu'à 14 jours. *Pourquoi*: au plus tôt elle s'ouvre jour 4 (printemps), en saison; mais le jour réel dépend du rythme des joueurs. *Corriger*: si l'étape peut tomber hors saison, ajouter une source de toute saison (vente au commerce, conserve, don), ou le dire dans l'objectif.
- `saison-variable`, **la-guerre-de-la-soupe / truite**: l'étape demande Truite fario (`truite`), qu'on n'obtient qu'au printemps, en été et en automne: ouverte en hiver, elle attendrait jusqu'à 14 jours. *Pourquoi*: au plus tôt elle s'ouvre jour 4 (printemps), en saison; mais le jour réel dépend du rythme des joueurs. *Corriger*: si l'étape peut tomber hors saison, ajouter une source de toute saison (vente au commerce, conserve, don), ou le dire dans l'objectif.
- `saison-variable`, **la-minute-d-ecart / commande-jardin**: l'étape demande Radis (`radis`), qu'on n'obtient qu'au printemps et en automne: ouverte en été, elle attendrait jusqu'à 14 jours. *Pourquoi*: au plus tôt elle s'ouvre jour 2 (printemps), en saison; mais le jour réel dépend du rythme des joueurs. *Corriger*: si l'étape peut tomber hors saison, ajouter une source de toute saison (vente au commerce, conserve, don), ou le dire dans l'objectif.
- `saison-variable`, **le-train-de-5h12 / potager**: l'étape demande les semis de Radis, qu'on n'obtient qu'au printemps et en automne: ouverte en été, elle attendrait jusqu'à 14 jours. *Pourquoi*: au plus tôt elle s'ouvre jour 2 (printemps), en saison; mais le jour réel dépend du rythme des joueurs. *Corriger*: si l'étape peut tomber hors saison, ajouter une source de toute saison (vente au commerce, conserve, don), ou le dire dans l'objectif.


### Étapes à deux, à relire (35)

| Étape | Pourquoi à deux | Objectif affiché |
|---|---|---|
| ceux-qui-partent / trappe | scène à deux `la-trappe` | « À deux dans la chambre: Basile lève le vieux plancher. » |
| ceux-qui-partent / train-des-cinq | scène à deux `le-train-des-cinq` | « En matinée, à deux sur le quai: le deuxième train amène cinq âmes. » |
| ceux-qui-partent / cachette | scène à deux `la-cachette-d-emile` | « Au fond du tunnel, à deux: la cachette d'Émile. » |
| ceux-qui-partent / repetition | scène à deux `la-repetition` | « Répétition générale, à deux: une personne à la barrière, l'autre au bout du quai, lanterne en main. » |
| ceux-qui-partent / veillee | scène à deux `l-autorail-creme` | « Cette nuit, à 5 h 12: une personne à la barrière, l'autre à la lanterne. Ne dormez pas trop loin. » |
| ceux-qui-partent / depart | scène à deux `en-voiture` | « Quand vous serez prêts: sur le quai, à deux, à 5 h 12, cartes de ligne en poche. Le train s'arrête. » |
| la-baronne / decision | décision à deux `baronne` | « La Baronne attend dans l'épuisette. Décidez à deux, puis dis à Achille: à l'eau, ou au café ? » |
| la-fanfare-de-la-halte / trombone | scène à deux `le-trombone-du-bief` | « Le trombone dort au fond de la fosse du bief depuis 1986: allez-y à deux, de jour, canne en main. » |
| la-fanfare-de-la-halte / repetition | scène à deux `la-repetition-de-la-fanfare` | « Répétition devant l'école, à deux, pendant la classe: Armand distribue triangle et cymbales. » |
| la-fanfare-de-la-halte / concert | scène à deux `le-concert-du-quai` | « En journée, à deux sur le quai: le train entre en gare, et la fanfare l'attend. » |
| la-fete-des-barrieres-fleuries / ouverture | scène à deux `les-lisses-en-fleurs` | « C'est la fête des barrières fleuries: retrouve ta moitié au passage à niveau, Firmin vous y attend pour baisser les lisses. » |
| la-fete-des-barrieres-fleuries / passage | décision à deux `premier-passage` | « Qui passera en premier sous la barrière fleurie ? Décidez à deux, puis dis votre choix à Honorine. » |
| la-fete-des-barrieres-fleuries / levee | scène à deux `la-barriere-se-leve` | « À partir de 17 h, à deux au passage à niveau: relevez les lisses fleuries. La belle saison attend dessous. » |
| la-guerre-de-la-soupe / concours | scène à deux `la-soupe-a-quatre-mains` | « Entre 11 h et 15 h, à deux sur la place: les deux marmites sortent, et tout le bourg a faim. » |
| la-minute-d-ecart / leviers | scène à deux `les-leviers` | « À deux au poste d'aiguillage: une personne aux leviers, l'autre au pied du signal. » |
| la-minute-d-ecart / le-train | scène à deux `la-pendule-repart` | « Le grand jour: en matinée, sur le quai, à deux, au pied de la pendule. » |
| la-nuit-des-lumignons / ouverture | scène à deux `la-cire-et-la-meche` | « C'est la Nuit des lumignons: retrouve ta moitié sur le parvis, Marthe vous y attend avec la cire et les coquilles. » |
| la-nuit-des-lumignons / pour-qui | décision à deux `lumignon-des-gardes` | « Pour qui brûlera le lumignon de la barrière ? Décidez à deux, puis dis votre choix à Marthe. » |
| la-nuit-des-lumignons / allumage | scène à deux `le-lumignon-de-la-barriere` | « À la nuit, dès 20 h 30, à deux au passage à niveau: allumez votre lumignon à la lanterne du garde. » |
| la-robe-et-la-cloche / guet | scène à deux `la-felee-sonne` | « Cette nuit, de 22 h à 1 h, à deux sur le parvis: la Fêlée sonne toute seule, et Marthe veut un constat. » |
| la-robe-et-la-cloche / clocher | scène à deux `la-robe-dans-le-clocher` | « Au jour, à deux: par la nef et l'échelle du sonneur, jusqu'à la chambre des cloches. » |
| la-robe-et-la-cloche / coulee | scène à deux `la-coulee` | « En journée, à deux à l'enclume de la forge: une personne au soufflet, l'autre à la louche. Les sœurs donnent la note. » |
| la-veillee-d-hiver / ouverture | scène à deux `l-appel-du-registre` | « C'est la Veillée du premier train: retrouve ta moitié sur le quai, Firmin vous y attend pour l'appel du registre. » |
| la-veillee-d-hiver / devise | décision à deux `devise-de-la-halte` | « Quelle devise sous la ligne de 5 h 12 ? Décidez à deux, puis dis votre choix à Firmin. » |
| la-veillee-d-hiver / lanterne | scène à deux `la-lanterne-et-la-cloche` | « À partir de 19 h, à deux sur le quai: levez la lanterne et sonnez la cloche, comme les gardes d'autrefois. » |
| le-concours-de-la-soupe / ouverture | scène à deux `les-marmites-de-la-place` | « C'est le Concours de la soupe: retrouve ta moitié sur la place, deux marmites et une doyenne vous y attendent. » |
| le-concours-de-la-soupe / louche | décision à deux `louche-des-gardes` | « À qui la louche des gardes ? Vous n'avez pas goûté la même marmite: racontez-vous, décidez à deux, puis dis-le à Honorine. » |
| le-concours-de-la-soupe / palmares | scène à deux `tous-premiers` | « À partir de 17 h, à deux sur la place: Honorine proclame le palmarès, et le grand chaudron attend quatre bras. » |
| le-fantome-du-moulin / premier-guet | scène à deux `le-geant-pale` | « Cette nuit, de 23 h à 2 h, à deux dans la cour du moulin, à la cachette de Léon. Pas un bruit. » |
| le-fantome-du-moulin / second-guet | scène à deux `la-main-dans-la-pate` | « Cette nuit, de 23 h à 2 h, retour au moulin à deux: une personne à la porte, l'autre au portillon. En douceur. » |
| le-train-de-5h12 / quai | scène à deux `firmin-en-pantoufles` | « Réveille-toi sur le quai: quelqu'un arrive en courant. » |
| le-train-de-5h12 / toit | `together` | « Rejoins Basile à la maison avec les huit planches: le toit, à deux. » |
| les-lettres-en-retard / sac | scène à deux `le-sac-postal` | « À deux dans la halte, au guichet: une personne au casier, l'autre au registre. Le sac attend depuis trente ans. » |
| les-lettres-en-retard / mains-propres | scène à deux `la-sixieme-lettre` | « Rejoins ta moitié auprès de Lucie: la sixième lettre se remet en mains propres, les quatre. » |
| les-lettres-en-retard / remise | scène à deux `la-draisine` | « La clé ouvre la remise, au bout du quai: allez-y à deux, la draisine se pompe à quatre bras. » |

Faits lus que l’analyse suppose vrais (écrits par le moteur hors des données: souvenirs, cadeaux, rencontres): 190. Faits écrits par une donnée que l’analyse ne sait pas dater: `aubrune.acte1.abattre`, `aubrune.acte1.besaces`, `aubrune.acte1.debroussailler`, `aubrune.acte1.fini`, `aubrune.acte1.graines`, `aubrune.acte1.lettre`, `aubrune.acte1.outils`, `aubrune.acte1.pension`, `aubrune.acte1.poules`, `aubrune.acte1.premiere-nuit`, `aubrune.acte1.reponse`, `aubrune.acte1.souper`, `aubrune.acte1.toit`, `aubrune.acte1.vendu-achille`, `aubrune.acte1.vente-achille`, `aubrune.acte1.vente-odette`, `aubrune.acte2.article-7`, `aubrune.acte2.aveu-ambroise`, `aubrune.acte2.aveu-firmin`, `aubrune.acte2.bras`, `aubrune.acte2.commande-bois`, `aubrune.acte2.commande-jardin`, `aubrune.acte2.commande-riviere`, `aubrune.acte2.confidence`, `aubrune.acte2.cuisine`, `aubrune.acte2.farce`, `aubrune.acte2.fini`, `aubrune.acte2.fosse`, `aubrune.acte2.frenes`, `aubrune.acte2.hache-forgee`, `aubrune.acte2.le-train`, `aubrune.acte2.lecon`, `aubrune.acte2.marthe-oeuf`, `aubrune.acte2.occupation`, `aubrune.acte2.odette-sait`, `aubrune.acte2.oeuf`, `aubrune.acte2.pendule`, `aubrune.acte2.rosalie`, `aubrune.acte2.telegraphe`, `aubrune.acte2.train`, `aubrune.acte2.version-ambroise`, `aubrune.acte2.version-firmin`, `aubrune.acte2.wagon-vu`, `aubrune.acte3.cachette`, `aubrune.acte3.chambre`, `aubrune.acte3.compte`, `aubrune.acte3.coupe`, `aubrune.acte3.dalle`, `aubrune.acte3.depart`, `aubrune.acte3.developpement`, `aubrune.acte3.farine`, `aubrune.acte3.fini`, `aubrune.acte3.gue`, `aubrune.acte3.heure-juste`, `aubrune.acte3.honorine-prix`, `aubrune.acte3.jeanne`, `aubrune.acte3.le-train-d-honorine`, `aubrune.acte3.leon`, `aubrune.acte3.lucie`, `aubrune.acte3.lumignon`, `aubrune.acte3.marthe-manque`, `aubrune.acte3.marthe-sonne`, `aubrune.acte3.matin`, `aubrune.acte3.moulin`, `aubrune.acte3.pari`, `aubrune.acte3.pose-longue`, `aubrune.acte3.registre`, `aubrune.acte3.registre-plein`, `aubrune.acte3.repas`, `aubrune.acte3.saindoux`, `aubrune.acte3.sertir`, `aubrune.acte3.tirage`, `aubrune.acte3.train-des-cinq`, `aubrune.acte3.train2`, `aubrune.acte3.troisieme-lettre`, `aubrune.acte3.tunnel`, `aubrune.acte3.veillee`, `aubrune.autorail.en-gare`, `aubrune.baronne.affut`, `aubrune.baronne.appat`, `aubrune.baronne.decision`, `aubrune.baronne.epilogue`, `aubrune.baronne.fini`, `aubrune.baronne.goujons`, `aubrune.baronne.heure`, `aubrune.baronne.legende`, `aubrune.barrieres.bouquet`, `aubrune.barrieres.garniture`, `aubrune.barrieres.levee`, `aubrune.barrieres.passage`, `aubrune.cloche.juste`, `aubrune.concours.laureate`, `aubrune.concours.louche`, `aubrune.concours.marmite`, `aubrune.concours.palmares`, `aubrune.decor.ecole-ouverte`, `aubrune.decor.gue-refait`, `aubrune.decor.moulin-tourne`, `aubrune.decor.veillee`, `aubrune.draisine.aller`, `aubrune.draisine.sortie`, `aubrune.fanfare.boutons`, `aubrune.fanfare.bugle`, `aubrune.fanfare.caisse`, `aubrune.fanfare.concert`, `aubrune.fanfare.fini`, `aubrune.fanfare.idee`, `aubrune.fanfare.repetition`, `aubrune.fanfare.trac`, `aubrune.fanfare.trombone`, `aubrune.fantome.apprenti`, `aubrune.fantome.brioche`, `aubrune.fantome.farine`, `aubrune.fantome.fini`, `aubrune.fantome.jeanne`, `aubrune.fantome.leon`, `aubrune.fantome.mado`, `aubrune.fantome.mures`, `aubrune.fantome.parrain`, `aubrune.fantome.premier-guet`, `aubrune.fantome.second-guet`, `aubrune.fantome.tablier`, `aubrune.halte.devise`, `aubrune.halte.signal`, `aubrune.lanterne.verre`, `aubrune.lettres.achille`, `aubrune.lettres.basile`, `aubrune.lettres.colette`, `aubrune.lettres.consigne`, `aubrune.lettres.fini`, `aubrune.lettres.firmin`, `aubrune.lettres.franc`, `aubrune.lettres.interets`, `aubrune.lettres.marthe`, `aubrune.lettres.odette`, `aubrune.lettres.oeufs`, `aubrune.lettres.recu`, `aubrune.lettres.remise`, `aubrune.lettres.sixieme`, `aubrune.lumignons.allumage`, `aubrune.lumignons.coquilles`, `aubrune.lumignons.pour`, `aubrune.lumignons.pour-qui`, `aubrune.maison.cave`, `aubrune.maison.chambre`, `aubrune.maison.cuisine`, `aubrune.maison.premiere-piece`, `aubrune.maison.rechaud`, `aubrune.premier-train.devise`, `aubrune.premier-train.lanterne`, `aubrune.premier-train.pommes`, `aubrune.repas.dos-a-dos`, `aubrune.robe.bois`, `aubrune.robe.coulee`, `aubrune.robe.felee`, `aubrune.robe.fini`, `aubrune.robe.guet`, `aubrune.robe.honorine`, `aubrune.robe.jeanne`, `aubrune.robe.mot-honorine`, `aubrune.robe.mot-marthe`, `aubrune.robe.version`, `aubrune.secret-2.armand`, `aubrune.soupe.aveu`, `aubrune.soupe.concours`, `aubrune.soupe.defi`, `aubrune.soupe.fini`, `aubrune.soupe.guet`, `aubrune.soupe.legumes`, `aubrune.soupe.radis`, `aubrune.soupe.sel-colette`, `aubrune.soupe.sel-odette`, `aubrune.soupe.soupe-colette`, `aubrune.soupe.soupe-odette`, `aubrune.soupe.truite`, `aubrune.soupe.vexee`, `aubrune.tour-fete.achille`, `aubrune.tour-fete.ambroise`, `aubrune.tour-fete.anatole`, `aubrune.tour-fete.armand`, `aubrune.tour-fete.barnabe`, `aubrune.tour-fete.basile`, `aubrune.tour-fete.berthe`, `aubrune.tour-fete.colette`, `aubrune.tour-fete.firmin`, `aubrune.tour-fete.honorine`, `aubrune.tour-fete.jeanne`, `aubrune.tour-fete.leon`, `aubrune.tour-fete.lucie`, `aubrune.tour-fete.mado`, `aubrune.tour-fete.margot`, `aubrune.tour-fete.marthe`, `aubrune.tour-fete.martial`, `aubrune.tour-fete.odette`, `aubrune.tour-fete.paulin`, `aubrune.tour-fete.rosalie`, `aubrune.tour-fete.solange`, `aubrune.tour.achille`, `aubrune.tour.ambroise`, `aubrune.tour.anatole`, `aubrune.tour.armand`, `aubrune.tour.barnabe`, `aubrune.tour.basile`, `aubrune.tour.berthe`, `aubrune.tour.colette`, `aubrune.tour.firmin`, `aubrune.tour.honorine`, `aubrune.tour.jeanne`, `aubrune.tour.leon`, `aubrune.tour.lucie`, `aubrune.tour.mado`, `aubrune.tour.margot`, `aubrune.tour.marthe`, `aubrune.tour.martial`, `aubrune.tour.odette`, `aubrune.tour.paulin`, `aubrune.tour.rosalie`, `aubrune.tour.solange`, `aubrune.train.en-gare`, `train-de-nuit.prologue.chariot`, `train-de-nuit.tour.controleur`.

<!-- relevé produit par pnpm analyser quetes: fin -->
